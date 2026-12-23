import './home.css';
import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Chip } from '../../ui/TalkPanel';
import type { AtlasSite } from '../../ui/atlas/sites';
import type { Weather } from '../../world/Weather';
import type { World } from '../../world/World';
import type { Build } from '../build/Build';
import { FRAME_KINDS, GIFT_KINDS, type GiftKind, type ItemKind } from '../build/catalog';
import { floorCell, type Item } from '../build/Plan';
import type { Offer } from '../Interact';
import type { Islanders } from '../npc/Islanders';
import type { Npc } from '../npc/Npc';
import type { Talk } from '../npc/Talk';
import { callIt, type Pantry } from '../Pantry';
import type { Album } from '../photo/Album';
import type { Models } from '../play/kit';
import type { Synth } from '../play/Synth';
import { FrameUi } from './FrameUi';
import { away, houseOf, inside, type House } from './house';
import { MailUi, type Letter } from './MailUi';
import { Pictures } from './Pictures';
import { Prints } from './Prints';
import { Visit, type VisitHost } from './Visit';
import { holds } from '../npc/facts';
import { MISSED, PRESENTS, VISIT } from './visitLines';

export interface HomeHost {
  build: Build; world: World; player: Player; camera: THREE.PerspectiveCamera; npcs: Islanders; talk: Talk; album: Album; bag: Pantry;
  synth: Synth; audio: AudioSystem; weather: Weather; models: Models;
  hour(): number; notify(text: string): void; words(text: string): string;
  /** bring out the camera */
  photo(): void;
  /** give the mouse to the page, and take it back */
  release(): void; capture(): void;
  mobile: boolean; persist: boolean;
}

/** `since`: written after a story of theirs was over (visitLines.ts) */
interface Note { from: string; kind: 'thanks' | 'missed'; day: number; read: boolean; since?: boolean }
interface Save {
  v: 1; name: string;
  /** the bed that was slept in last, and how many nights */
  bed: [number, number, number] | null; nights: number;
  guests: Record<string, { n: number; day: number }>;
  notes: Note[]; gifts: GiftKind[];
  /** who has said they will come, and since when */
  asked: { id: string; day: number }[];
  /** the day somebody last came by unasked */
  drop: number;
}
const KEY = 'island.home.v1', NAMELESS = '我的家';
/** The most guests at a time, and how many days an invitation holds. */
const TOGETHER = 3, HOLDS = 2;
const LOOK = new THREE.Matrix4(), AXIS = new THREE.Matrix4();
/** the pivot of the flag on the letter box, and where the pendulum hangs (tools/blender/home_items.py) */
const FLAG = [0.13, 1.06, 0.06] as const, BOB = -0.12;

/**
 * What makes a home of a house that the player has built: the bed they sleep in, pictures on the walls, a letter box, a clock,
 * and residents who come to visit. The house itself is Build's.
 */
export class Home {
  readonly prints: Prints;
  private pictures: Pictures;
  private frames: FrameUi;
  private mail: MailUi;
  private data: Save = { v: 1, name: NAMELESS, bed: null, nights: 0, guests: {}, notes: [], gifts: [], asked: [], drop: 0 };
  private visits: Visit[] = [];
  private host_: VisitHost;
  private cached: { house: House | null; stale: boolean } = { house: null, stale: true };
  private late = 0; private indoors = 0; private look = 0; private pause = 0;
  private time = 0;
  private timers: { at: number; what: () => void }[] = [];
  private struck = -1;
  private flag = 0; private sway = { t: null as Item | null, a: 0, v: 0 };
  private quilt: THREE.Group; private quiltOn: Item | null = null;
  private inBed: Item | null = null;
  private tidied = false;

  constructor(private host: HomeHost) {
    if (host.persist) this.load();
    this.prints = new Prints(host.persist);
    this.pictures = new Pictures(this.prints, host.mobile, () => this.data.name);
    host.build.group.add(this.pictures.mesh);
    this.quilt = host.models.spawn('bQuilt');
    this.quilt.visible = false;
    host.build.group.add(this.quilt);
    const closed = () => host.capture(), sound = (name: 'page' | 'pop' | 'click') => host.audio.play(name, { volume: name === 'page' ? 0.45 : 0.3, rate: name === 'pop' ? 1.5 : 1.1 });
    this.frames = new FrameUi({
      album: host.album, prints: this.prints, closed, sound, words: (t) => host.words(t),
      changed: () => { this.pictures.sync(host.build.plan.items); host.build.keep(); },
      photo: () => host.photo(),
    });
    this.mail = new MailUi({
      letters: () => this.letters(), read: (id) => { const n = this.data.notes.find((q) => this.idOf(q) === id); if (n) { n.read = true; this.save(); } },
      name: () => this.data.name, rename: (name) => { this.data.name = name || NAMELESS; this.save(); this.pictures.sync(host.build.plan.items); },
      guests: () => this.guests(), day: () => host.weather.day, closed, sound,
    });
    host.build.living = { use: (t) => this.use(t), bed: (t) => { this.inBed = t; } };
    host.build.onChange = () => { this.cached.stale = true; this.late = 0.35; };
    this.pictures.sync(host.build.plan.items);
    this.prints.onGift = (p) => host.notify(`收到一幅画：${p.name ?? '画'} · 可以挂进家里的相框`);
    this.host_ = {
      world: host.world, player: host.player, build: host.build, npcs: host.npcs, audio: host.audio, talk: host.talk,
      hour: () => host.hour(), day: () => host.weather.day, house: () => this.house, later: (s, what) => { this.timers.push({ at: this.time + s, what }); },
      pictured: (t, id) => !!t.f?.some((s) => s && this.prints.info(s.p)?.who.some((w) => w.id === id)),
      known: (id) => !!this.data.guests[id], came: (id) => this.came(id), missed: (id) => this.note(id, 'missed'),
    };
  }

  // ------------------------------------------------------------------ the save
  private load(): void {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
      if (d?.v !== 1) return;
      const s = this.data, num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0), list = <T>(v: unknown): T[] => (Array.isArray(v) ? v as T[] : []);
      if (typeof d.name === 'string' && d.name) s.name = d.name.slice(0, 8);
      if (Array.isArray(d.bed) && d.bed.length === 3 && d.bed.every(Number.isFinite)) s.bed = d.bed;
      s.nights = num(d.nights); s.drop = num(d.drop);
      for (const [id, g] of Object.entries(d.guests ?? {})) if (VISIT[id] && g) s.guests[id] = { n: num(g.n), day: num(g.day) };
      s.notes = list<Note>(d.notes).filter((n) => n && VISIT[n.from] && (n.kind === 'thanks' || n.kind === 'missed')).map((n) => ({ from: n.from, kind: n.kind, day: num(n.day), read: !!n.read, since: !!n.since }));
      s.gifts = GIFT_KINDS.filter((k) => list<GiftKind>(d.gifts).includes(k));
      s.asked = list<Save['asked'][0]>(d.asked).filter((a) => a && VISIT[a.id]).map((a) => ({ id: a.id, day: num(a.day) }));
    } catch { /* starts afresh */ }
  }
  private save(): void { if (this.host.persist) try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private window */ } }

  // ------------------------------------------------------------------ which house it is
  /** The bed that makes the home: the one slept in last, or else any that stands in a house. */
  private get bed(): Item | null {
    const { plan } = this.host.build, b = this.data.bed, beds = plan.items.filter((t) => t.k === 'bed' && plan.housed(t));
    return (b && beds.find((t) => Math.hypot(t.x - b[0], t.z - b[2]) < 0.4 && Math.abs(t.y - b[1]) < 1.5)) ?? beds[0] ?? null;
  }
  get house(): House | null {
    if (this.cached.stale) {
      const { plan } = this.host.build, bed = this.bed, f = bed && plan.floor(floorCell(bed)[0], floorCell(bed)[1], bed.y);
      this.cached = { house: f ? houseOf(plan, f) : null, stale: false };
    }
    return this.cached.house;
  }
  get name(): string { return this.data.name; }
  get nights(): number { return this.data.nights; }
  /** Where it stands on the map. */
  site(): Omit<AtlasSite, 'rank'>[] {
    const h = this.house;
    return h ? [{ id: 'veh-home', name: this.data.name, kind: 'home', x: (h.minX + h.maxX) / 2, z: (h.minZ + h.maxZ) / 2, blurb: this.data.nights ? '自己盖的房子，床铺好了，灯也留着' : '自己盖的房子，里面有一张床' }] : [];
  }
  /** Is this wall piece the player's: has a guest brought it? */
  owns(k: ItemKind): boolean { return this.data.gifts.includes(k as GiftKind); }
  /** How many pictures hang on the walls. */
  get hung(): number { return this.host.build.plan.items.reduce((n, t) => n + (t.f?.filter(Boolean).length ?? 0), 0); }
  guests(): { id: string; name: string; n: number }[] { return Object.entries(this.data.guests).map(([id, g]) => ({ id, name: this.host.npcs.byId(id)?.persona.name ?? id, n: g.n })).sort((a, b) => b.n - a.n); }

  /** Something of this has the screen. */
  get isOpen(): boolean { return this.frames.isOpen || this.mail.isOpen; }
  close(): void { this.frames.close(); this.mail.close(); }
  /** Call before anything else reads the keys. */
  control(input: Input): void { this.frames.update(input); this.mail.update(input); }
  warm(): () => void { return this.pictures.warm(); }

  // ------------------------------------------------------------------ things to use
  private use(t: Item): Offer | null {
    const { host } = this, at = (h: number) => ({ x: t.x, y: t.y + h, z: t.z });
    if (FRAME_KINDS.includes(t.k)) return { text: t.f?.some(Boolean) ? '看看照片' : t.k === 'photoLine' ? '夹上照片' : '挂上照片', at: at(-0.05), act: () => { host.release(); this.frames.open(t); } };
    if (t.k === 'mailbox') return { text: this.unread ? `看信 · ${this.unread} 封新的` : '打开信箱', at: at(1.0), act: () => { host.release(); this.mail.open(); } };
    if (t.k === 'clock') return { text: '看看时间', at: null, act: () => host.notify(`现在是${spokenHour(host.hour())}`) };
    if (t.k === 'wreath') return { text: '碰一碰花环', at: at(-0.1), act: () => {
      this.sway = { t, a: this.sway.t === t ? this.sway.a : 0, v: 2.2 };
      for (let n = 0; n < 5; n++) this.host_.later(0.25 + n * 0.09 + Math.random() * 0.05, () => host.synth.clack(t.x, t.y, t.z, 1.7 + Math.random() * 0.6, 0.22));
    } };
    return null;
  }

  // ------------------------------------------------------------------ letters
  private idOf(n: Note): string { return `${n.from}.${n.kind}.${n.day}`; }
  /** (a letter written in the evening is there the next morning) */
  private get come(): Note[] { const d = this.host.weather.day; return this.data.notes.filter((n) => n.day <= d); }
  private get unread(): number { return this.come.filter((n) => !n.read).length; }
  private letters(): Letter[] {
    const name = (id: string) => this.host.npcs.byId(id)?.persona.name ?? id;
    return this.come.slice().reverse().sort((a, b) => b.day - a.day).map((n) => ({ id: this.idOf(n), from: n.from, day: n.day, read: n.read, title: n.kind === 'thanks' ? `${name(n.from)}的信` : `${name(n.from)}留的字条`, text: n.kind === 'thanks' ? (n.since && VISIT[n.from].since?.letter) || VISIT[n.from].letter : `${MISSED}\n${name(n.from)}` }));
  }
  private note(from: string, kind: Note['kind'], day = this.host.weather.day): void {
    this.data.notes = this.data.notes.filter((n) => !(n.from === from && n.kind === kind));
    const since = VISIT[from]?.since;
    this.data.notes.push({ from, kind, day, read: false, since: !!since && holds(since.fact) });
    this.save();
  }

  // ------------------------------------------------------------------ guests
  private came(id: string): void {
    const g = (this.data.guests[id] ??= { n: 0, day: 0 }), present = PRESENTS[id], { bag, notify } = this.host, who = this.host.npcs.byId(id)?.persona.name ?? '';
    g.n++; g.day = this.host.weather.day;
    if (g.n === 1) {
      this.note(id, 'thanks', g.day + 1);
      this.host_.later(3.2, () => {
        this.host.player.gesture('take', 0.8);
        if ('wall' in present) { if (!this.data.gifts.includes(present.wall)) this.data.gifts.push(present.wall); this.save(); notify(`${who}送了你${present.wall === 'clock' ? '一只老摆钟' : '一个贝壳花环'} · 按 K，在「挂墙」里挂起来`); }
        else if ('coconut' in present) { bag.coconut += present.coconut; notify(`${who}送的椰子 +${present.coconut}`); }
        else if ('banana' in present) { bag.banana += present.banana; notify(`${who}送的香蕉 +${present.banana}`); }
        else { const f = { id: present.fish, cm: present.cm, cook: 'perfect' as const }; notify(bag.put(f) ? `${who}送的香烤${callIt(f)}放进了鱼篓` : '鱼篓满了，烤鱼只好先放在厨台上'); }
      });
    }
    this.save();
  }

  /** More to say to somebody: an invitation, or what can be done while they are here. */
  chips(n: Npc): Chip[] {
    const id = n.def.id, here = this.visits.find((v) => v.npc === n), h = this.house;
    if (here) return here.chips();
    if (!VISIT[id] || !h || this.data.asked.some((a) => a.id === id) || this.data.guests[id]?.day === this.host.weather.day) return [];
    return [{ kind: 'do', text: '来我家坐坐吧', act: () => {
      this.data.asked = this.data.asked.filter((a) => a.id !== id).concat({ id, day: this.host.weather.day });
      this.save();
      this.host.talk.reply('来我家坐坐吧！', VISIT[id].yes);
      this.host.notify(`${n.persona.name}答应了 · 你到家以后，过一会儿就会来敲门`);
      this.pause = Math.max(this.pause, 5);
    } }];
  }

  private invite(id: string): void {
    const n = this.host.npcs.byId(id);
    if (!n || !this.house) return;
    this.data.asked = this.data.asked.filter((a) => a.id !== id); this.save();
    this.visits.push(new Visit(n, this.host_));
  }

  /** Who comes, and when: those who were asked, soon after the player is at home; now and then somebody by themselves. */
  private receive(dt: number, h: House): void {
    const { player, weather, npcs } = this.host, day = weather.day, hour = this.host.hour(), home = inside(this.host.build.plan, h, player.pos);
    this.indoors = home ? this.indoors + dt : away(h, player.pos) < 10 ? this.indoors : 0;
    this.pause -= dt;
    if ((this.look -= dt) > 0) return;
    this.look = 1;
    for (const a of [...this.data.asked]) if (day > a.day + HOLDS) { this.data.asked = this.data.asked.filter((q) => q !== a); this.note(a.id, 'missed'); }
    if (this.indoors < 6 || this.pause > 0 || hour < 7 || hour > 20.8 || this.visits.length >= TOGETHER || this.host.build.active) return;
    const free = (id: string) => { const n = npcs.byId(id); return !!n && !n.talking && !n.cue && !n.carried && !n.taken && !this.visits.some((v) => v.npc === n); };
    const next = this.data.asked.find((a) => free(a.id));
    if (next) { this.pause = 9 + Math.random() * 8; this.invite(next.id); return; }
    if (this.indoors < 50 || this.data.drop === day || !Object.keys(this.data.guests).length || weather.pouring || this.visits.length || hour > 19.5) return;
    this.data.drop = day; this.save();
    if (Math.random() > 0.65) return;
    const like = Object.keys(VISIT).filter((id) => free(id) && this.host.talk.met(id) > 1 && this.data.guests[id]?.day !== day);
    if (like.length) this.invite(like[Math.floor(Math.random() * like.length)]);
  }

  // ------------------------------------------------------------------ nights
  /** In the dark, while the player sleeps in one of their own beds. Everybody goes home. */
  asleep(night: boolean): void {
    for (const v of this.visits) v.end(true);
    this.visits.length = 0;
    if (!night || !this.inBed) return;
    this.data.bed = [this.inBed.x, this.inBed.y, this.inBed.z]; this.data.nights++; this.cached.stale = true;
    this.save();
  }
  /** What there is to say on waking up. */
  morning(night: boolean): string {
    if (!night) return this.host.hour() > 16 ? '睡醒了，太阳快下山了' : '睡醒了';
    const w = this.host.weather, h = this.host.hour(), to = w.plan.spells.filter((s) => (s.until ?? s.at + 2) > h && s.at < 19), rain = to.find((s) => s.kind === 'shower' || s.kind === 'storm');
    const sky = w.mode === 'clear' ? '外面是个大晴天' : to.some((s) => s.kind === 'mist' && s.at <= h) ? '外面起了晨雾' : rain ? `今天${rain.at < 12 ? '上午' : '下午'}会下雨` : to.some((s) => s.kind === 'cloudy') ? '今天云有点多' : '外面是个大晴天';
    const post = this.unread && this.house?.items.some((t) => t.k === 'mailbox') ? '，信箱里有信' : '';
    return this.data.nights === 1 ? `在自己家里醒来的第一个早晨，${sky}${post}` : `早上好，${sky}${post}`;
  }

  // ------------------------------------------------------------------ every frame
  update(dt: number): void {
    const { build, camera, player } = this.host, items = build.plan.items, cam = camera.position;
    this.time += dt;
    if (this.timers.length) { const due = this.timers.filter((q) => q.at <= this.time); if (due.length) { this.timers = this.timers.filter((q) => q.at > this.time); for (const q of due) q.what(); } }
    if (this.late > 0 && (this.late -= dt) <= 0) this.pictures.sync(items);
    this.pictures.update(cam);
    if (!this.tidied && this.time > 25) { this.tidied = true; this.tidy(); }
    const h = this.house;
    for (const v of this.visits) v.update(dt);
    if (this.visits.some((v) => v.over)) this.visits = this.visits.filter((v) => !v.over);
    if (h) this.receive(dt, h);
    this.moving(dt, items, cam);
    // the quilt over whoever lies in their own bed
    const on = player.posing === 'bed' && this.inBed && items.includes(this.inBed) ? this.inBed : null;
    if (on !== this.quiltOn) {
      this.quiltOn = on; this.quilt.visible = !!on;
      if (on) { this.quilt.position.set(on.x, on.y, on.z); this.quilt.rotation.y = on.a; tintLike(this.quilt, build.colour(on)); }
    }
    if (this.inBed && player.state !== 'pose') this.inBed = null;
  }

  /** Clock hands, the flag of the letter box, the wreath. */
  private moving(dt: number, items: readonly Item[], cam: THREE.Vector3): void {
    const { build, synth } = this.host, hour = this.host.hour(), full = Math.floor(hour), up = this.unread ? 1 : 0;
    this.flag += (up - this.flag) * (1 - Math.exp(-dt * 5));
    let near: Item | null = null;
    for (const t of items) {
      const far = Math.hypot(t.x - cam.x, t.y - cam.y, t.z - cam.z);
      if (t.k === 'clock' && far < 22) {
        build.view.stir(t, LOOK.makeRotationZ(-(hour % 12) / 12 * Math.PI * 2), 'solid-hour');
        build.view.stir(t, LOOK.makeRotationZ(-(hour % 1) * Math.PI * 2), 'solid-minute');
        build.view.stir(t, LOOK.makeTranslation(0, BOB, 0).multiply(AXIS.makeRotationZ(0.13 * Math.sin(this.time * Math.PI))).multiply(AXIS.makeTranslation(0, -BOB, 0)), 'solid-swing');
        if (far < 14) near = t;
      } else if (t.k === 'mailbox' && far < 60) build.view.stir(t, LOOK.makeTranslation(...FLAG).multiply(AXIS.makeRotationX(this.flag * Math.PI / 2)).multiply(AXIS.makeTranslation(-FLAG[0], -FLAG[1], -FLAG[2])), 'solid-flag');
    }
    if (this.struck >= 0 && full !== this.struck && near && Math.abs(hour - this.struck) < 1.3) synth.ding(near.x, near.y, near.z, 0.62, 0.16);
    this.struck = full;
    const s = this.sway;
    if (s.t) {
      s.v += (-60 * s.a - 2.6 * s.v) * dt; s.a += s.v * dt;
      if (!items.includes(s.t) || Math.abs(s.a) + Math.abs(s.v) < 0.01) { if (items.includes(s.t)) build.view.stir(s.t, LOOK.identity()); s.t = null; } else build.view.stir(s.t, LOOK.makeRotationZ(s.a));
    }
  }

  /** Prints that hang nowhere any more, in neither the house nor the copy of its save, need not be kept. */
  private tidy(): void {
    if (!this.host.persist) return;
    let texts = '';
    try { texts = (localStorage.getItem('island.build.v1') ?? '') + (localStorage.getItem('island.build.v1.bak') ?? '') + (localStorage.getItem('island.build.v1.bad') ?? ''); } catch { return; }
    texts += JSON.stringify(this.host.build.plan);
    void this.prints.tidy((id) => texts.includes(JSON.stringify(id)));
  }
}

const TINT = new THREE.Color();
function tintLike(g: THREE.Group, colour: number): void {
  TINT.setHex(colour);
  g.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.userData.tinted && m.instanceColor) { m.setColorAt(0, TINT); m.instanceColor.needsUpdate = true; } });
}
const DIGITS = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
/** The hour as one says it. */
function spokenHour(h: number): string {
  const part = h < 5 ? '夜里' : h < 8 ? '清早' : h < 11.5 ? '上午' : h < 13 ? '中午' : h < 17.5 ? '下午' : h < 19.5 ? '傍晚' : h < 23 ? '晚上' : '夜里', q = Math.floor((h % 1) * 4), n = Math.floor(h) % 12 || 12;
  return `${part}${DIGITS[n]}点${['', '一刻', '半', '三刻'][q]}`;
}
