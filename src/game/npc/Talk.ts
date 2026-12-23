import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { TalkPanel, type Chip } from '../../ui/TalkPanel';
import type { World } from '../../world/World';
import type { Offer } from '../Interact';
import { callIt, type Fish, type Pantry } from '../Pantry';
import { CAST, type Topic } from './cast';
import { makeMind, nextLine, topicFor } from './chat/brains';
import { PLACES, placeIn, wayTo } from './chat/places';
import { LIMITS, type ChatTurn } from './chat/types';
import { COMMON } from './common';
import { holds, learn } from './facts';
import { FAVOURITES, FISH_GIFT, GRILL, GRILL_NONE } from './fishtalk';
import type { Islanders } from './Islanders';
import { NEWS } from './news';
import { fondly } from '../stories/tales';
import type { Npc } from './Npc';

export interface Goal { id: string; name: string; x: number; z: number }
export interface TalkHost {
  world: World; player: Player; npcs: Islanders; touch: boolean; persist: boolean;
  hour: () => number;
  /** what the player carries and could give away */
  bag: Pantry;
  /** how often something has happened (the play store), for NEWS */
  happened: (what: string) => number;
  /** what can be had where the player stands (a drink at the stall) */
  service: () => Offer | null;
  /** more that this person has to offer, put first */
  extra?: (n: Npc) => Chip[];
  /** fish on a grill, heard where they stand */
  sizzle: (n: Npc) => void;
  count: (what: string) => void;
  setGoal: (goal: Goal) => void;
  notify: (text: string) => void;
  /** give the mouse back to the page, and take it again afterwards */
  release: () => void; capture: () => void;
}

interface Memory { met: Record<string, number>; told: Record<string, string[]>; gifts: number; /** news that has been passed on: person and what it was after */ news: string[] }
const STORE = 'island.npc.v1';
const WHERE = /怎么走|怎么去|在哪|哪里|哪儿|哪边|往哪|路线|方向|多远|带我去|想去/;
const E = new THREE.Vector3(), AT = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

/** Written behind what is said (see common.ts). */
const aside = (line: string, what: string): string => { const [first, ...rest] = line.split('|'); return [`${first}（${what}）`, ...rest].join('|'); };

/** A conversation between the player and one islander: what is offered, what is answered, and where the camera stands. */
export class Talk {
  readonly panel: TalkPanel;
  readonly mind = makeMind();
  private npc: Npc | null = null;
  private turns: ChatTurn[] = [];
  private memory: Memory = { met: {}, told: {}, gifts: 0, news: [] };
  private blend = 0;
  private cam = { pos: new THREE.Vector3(), at: new THREE.Vector3() };
  private stop: AbortController | null = null;
  private goal: Goal | null = null;
  private places: Goal[] | null = null;
  /** picking a fish: to give away, or for 阿贵's grill */
  private fish: 'give' | 'grill' | null = null;
  private left = 0;
  /** in the middle of something of their own (stories/): what can be said back then, and where typed words go */
  private only: { chips: Chip[]; typed?: (text: string) => void } | null = null;

  constructor(private host: TalkHost) {
    this.panel = new TalkPanel(host.touch, LIMITS.playerChars);
    if (host.persist) { try { this.memory = { ...this.memory, ...JSON.parse(localStorage.getItem(STORE) ?? '{}') }; } catch { /* starts afresh */ } }
    this.panel.onPage = (mark, line) => { const n = this.npc; if (!n) return 0; if (mark) n.gesticulate(mark); return host.npcs.speak(n, line); };
    this.panel.ready = (line) => !this.npc || host.npcs.voices.atHand(this.npc.def.id, line);
    this.panel.onSay = (text) => this.ask(text);
    this.panel.onLeave = () => this.end();
    host.npcs.onTalk = (n) => this.start(n);
  }

  get isOpen(): boolean { return this.npc !== null; }

  /** How many times the player has talked with somebody. */
  met(id: string): number { return this.memory.met[id] ?? 0; }

  private save(): void { if (this.host.persist) { try { localStorage.setItem(STORE, JSON.stringify(this.memory)); } catch { /* private window */ } } }

  start(n: Npc): void {
    if (this.npc) return;
    const { player, npcs } = this.host, id = n.def.id, met = this.memory.met[id] ?? 0;
    npcs.hushAll(); npcs.met(n);
    this.npc = n; n.talking = true; n.lookAt = null;
    player.frozen = true;
    player.vel.set(0, 0, 0);
    this.host.release();
    this.turns = []; this.goal = null; this.places = null; this.fish = null; this.only = null;
    this.frame(n);
    this.panel.open(n.persona.name, n.persona.role);
    this.memory.met[id] = met + 1; this.save();
    this.answer(met ? this.greeting(n) : nextLine(`${id}.hello`, n.persona.hello));
  }

  private greeting(n: Npc): string {
    const heard = this.memory.news, news = NEWS.find((x) => x.who === n.def.id && !heard.includes(`${x.who}.${x.after}`) && this.host.happened(x.after) >= 1);
    if (news) { heard.push(`${news.who}.${news.after}`); this.save(); return news.line; }
    const dear = fondly(n.def.id);
    if (dear) return dear;
    const h = this.host.hour(), g = n.persona.greet, now = h < 5 ? g.night : h < 10.5 ? g.morning : h < 14.5 ? g.noon : h < 17 ? undefined : h < 21 ? g.evening : g.night;
    return now && Math.random() < 0.6 ? nextLine(`${n.def.id}.${h < 12 ? 'am' : 'pm'}`, now) : nextLine(`${n.def.id}.any`, g.any);
  }

  /** The player says something that another part of the game has the answer to (see `TalkHost.extra`). */
  reply(said: string, line: string): void { this.turns.push({ from: 'player', text: said }); this.answer(line); }

  /** Say goodbye: the words hang over their head while the player walks off. */
  end(quietly = false): void {
    const n = this.npc;
    if (!n) return;
    this.stop?.abort(); this.stop = null;
    this.npc = null; n.talking = false; n.speaking = false;
    this.panel.close();
    this.host.player.frozen = false;
    this.host.npcs.met(n);
    if (!quietly) {
      const line = nextLine(`${n.def.id}.bye`, n.persona.bye);
      this.host.npcs.call(n, line.replace(/\[[^\]]\]/g, '').split('|')[0], 3.2, 1);
      n.gesticulate('挥');
    }
    this.left = 0.4;
    this.host.capture();
  }

  // ---------------------------------------------------------------- what is said
  /** A finished line of theirs. */
  private answer(line: string): void {
    this.turns.push({ from: 'npc', text: line.replace(/\[[^\]]\]|\|/g, '').slice(0, LIMITS.npcChars) });
    this.panel.offer(this.choices());
    this.panel.say(line);
  }

  /** The player says something that belongs to a story, and this is the answer. With `only` there is nothing else to say back for now; `typed` then takes what is typed. */
  tell(said: string, line: string, only?: Chip[], typed?: (text: string) => void): void {
    if (!this.npc) return;
    this.places = null; this.fish = null; this.goal = null;
    this.only = only ? { chips: only, typed } : null;
    if (said) this.turns.push({ from: 'player', text: said });
    this.answer(line);
  }

  /** Something the player typed or tapped; anything may come. */
  private ask(text: string): void {
    const n = this.npc!;
    if (this.only?.typed) { this.only.typed(text); return; }
    this.only = null;
    this.places = null; this.fish = null; this.goal = null;
    this.turns.push({ from: 'player', text });
    if (this.turns.length > LIMITS.turns) this.turns.splice(0, this.turns.length - LIMITS.turns);
    // the way somewhere is known exactly, so it is never left to a model to guess
    const way = this.wayIn(text);
    if (way) { this.answer(way); return; }
    const stop = this.stop = new AbortController();
    const topic = n.persona.topics.find((t) => t.q === text) ?? topicFor(n.persona, text, true);
    this.panel.begin();
    let said = '';
    const p = this.host.player.pos;
    this.mind.reply({ npc: n.def.id, turns: [...this.turns], hour: this.host.hour(), x: p.x, z: p.z, met: (this.memory.met[n.def.id] ?? 1) - 1 }, (bit) => { if (!stop.signal.aborted) { said += bit; this.panel.more(bit); } }, stop.signal).then(() => {
      if (stop.signal.aborted) return;
      this.turns.push({ from: 'npc', text: said.replace(/\[[^\]]\]|\|/g, '').slice(0, LIMITS.npcChars) || '……' });
      if (topic) { const t = this.memory.told[n.def.id] ??= []; if (!t.includes(topic.id)) { t.push(topic.id); this.save(); } if (topic.tells) learn(topic.tells); }
      this.panel.offer(this.choices());
      this.panel.done();
    });
  }

  private wayIn(text: string): string | null {
    if (!WHERE.test(text)) return null;
    const n = this.npc!;
    const who = CAST.find((c) => text.includes(c.name));
    if (who) {
      if (who.id === n.def.id) return COMMON.me[0];
      const o = this.host.npcs.byId(who.id);
      if (!o || o.hidden) return aside(COMMON.asleep[0], who.name);
      this.goal = { id: `npc-${who.id}`, name: who.name, x: o.pos.x, z: o.pos.z };
      const w = wayTo(n.pos, o.pos), near = this.nearest(o.pos);
      return w.metres < 25 ? aside(COMMON.beside[0], who.name) : aside(COMMON.there[0], `${who.name}在${near}，${w.text}`);
    }
    const place = placeIn(text);
    return place ? this.wayLine(place) : null;
  }

  private wayLine(place: Goal & { blurb?: string }): string {
    const w = wayTo(this.npc!.pos, place);
    if (w.metres < 25) return aside(COMMON.arrived[0], place.name);
    this.goal = { id: place.id, name: place.name, x: place.x, z: place.z };
    return aside(COMMON.way[0], `${place.name}在${w.text}`) + (place.blurb ? `|${aside(COMMON.worth[0], place.blurb.split(/[，：]/)[0])}` : '');
  }

  private nearest(p: { x: number; z: number }): string {
    return PLACES.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b)).name;
  }

  private choices(): Chip[] {
    const n = this.npc!, out: Chip[] = [], told = this.memory.told[n.def.id] ?? [];
    if (this.places) {
      for (const p of this.places) out.push({ kind: 'way', text: p.name, act: () => { this.places = null; this.turns.push({ from: 'player', text: `${p.name}怎么走？` }); this.answer(this.wayLine(p)); } });
      out.push({ kind: 'back', text: '聊点别的', act: () => { this.places = null; this.panel.offer(this.choices()); } });
      return out;
    }
    if (this.fish) {
      const grill = this.fish === 'grill', of = this.host.bag;
      for (const f of of.best(grill ? of.raw : undefined).slice(0, 7)) out.push({ kind: 'do', text: `${callIt(f)}（${f.cm}厘米）`, act: () => { this.fish = null; if (grill) this.grill(f); else this.giveFish(f); } });
      out.push({ kind: 'back', text: '算了，聊点别的', act: () => { this.fish = null; this.panel.offer(this.choices()); } });
      return out;
    }
    if (this.only) return this.only.chips;
    out.push(...(this.host.extra?.(n) ?? []));
    if (this.goal) { const g = this.goal; out.push({ kind: 'way', text: '在地图上标出来', act: () => { this.host.setGoal(g); this.goal = null; this.host.notify(`已在地图上标出：${g.name}`); this.answer(COMMON.marked[0]); } }); }
    const serve = this.host.service();
    if (serve) out.push({ kind: 'do', text: serve.text, act: () => { this.end(true); serve.act(); } });
    // news comes before everything else, a question about something not yet seen after the rest
    const all = n.persona.topics.filter((t) => holds(t.when)), fresh = all.filter((t) => !told.includes(t.id)), old = all.filter((t) => told.includes(t.id)), news = (t: Topic) => +(!!t.when && t.when[0] !== '!');
    for (const t of [...fresh.sort((a, b) => news(b) - news(a)), ...old].slice(0, 4)) out.push({ kind: told.includes(t.id) ? 'told' : 'topic', text: t.q, act: () => this.ask(t.q) });
    out.push({ kind: 'way', text: '附近有什么好去处？', act: () => this.showPlaces() });
    for (const [what, word] of [['coconut', '椰子'], ['banana', '香蕉']] as const) if (this.host.bag[what] > 0) out.push({ kind: 'do', text: `送一个${word}`, act: () => this.give(what, word) });
    if (this.host.bag.fish.length) out.push({ kind: 'do', text: '送一条鱼', act: () => this.pickFish('give') });
    if (n.def.id === 'agui') out.push({ kind: 'do', text: '帮我烤条鱼吧', act: () => { if (this.host.bag.raw.length) this.pickFish('grill'); else { this.turns.push({ from: 'player', text: '帮我烤条鱼吧。' }); this.answer(GRILL_NONE); } } });
    return out;
  }

  private pickFish(what: 'give' | 'grill'): void { this.fish = what; this.panel.offer(this.choices()); }

  private giveFish(f: Fish): void {
    const n = this.npc!, loves = FAVOURITES[n.def.id];
    if (!this.host.bag.take(f)) return;
    this.memory.gifts++; this.save(); this.host.count('fish.given');
    this.turns.push({ from: 'player', text: `（送出一条${callIt(f)}，${f.cm}厘米）这条鱼给你！` });
    if (f.cook === 'burnt') this.answer(nextLine('fish.burnt', FISH_GIFT.burnt));
    else if (loves?.fish.includes(f.id)) this.answer(f.cook ? loves.roasted : loves.lines[f.id]);
    else if (f.cook) this.answer(nextLine('fish.roasted', FISH_GIFT.roasted));
    else this.answer(f.cm >= 70 ? FISH_GIFT.big[0] : nextLine('fish.raw', FISH_GIFT.raw));
  }

  /** 阿贵 roasts it: it comes back golden, whatever its size. */
  private grill(f: Fish): void {
    const { bag } = this.host;
    if (!bag.take(f)) return;
    bag.put({ id: f.id, cm: f.cm, cook: 'perfect' });
    this.turns.push({ from: 'player', text: `（递过一条${callIt(f)}，${f.cm}厘米）帮我烤条鱼吧。` });
    this.host.sizzle(this.npc!); this.host.count('fish.grilled');
    this.answer(GRILL[f.id] ?? GRILL.tilapia);
    this.host.notify(`香烤${callIt(f)}放进了鱼篓`);
  }

  private showPlaces(): void {
    const n = this.npc!, d = (p: Goal) => Math.hypot(p.x - n.pos.x, p.z - n.pos.z);
    this.turns.push({ from: 'player', text: '附近有什么好去处？' });
    this.places = PLACES.filter((p) => d(p) > 28).sort((a, b) => d(a) - d(b)).slice(0, this.host.touch ? 7 : 6);
    this.answer(nextLine('places', COMMON.places));
  }

  private give(what: 'coconut' | 'banana', word: string): void {
    this.host.bag[what]--;
    this.memory.gifts++; this.save();
    this.turns.push({ from: 'player', text: `（送出一个${word}）这个给你！` });
    this.answer(nextLine('gift', COMMON.gift));
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number): void {
    const n = this.npc, { player } = this.host;
    if (this.left > 0) this.left -= dt;
    if (n) {
      this.panel.update(dt);
      n.speaking = this.panel.speaking || this.host.npcs.voices.speaker === n.def.id;
      n.face(dt, player.pos);
      const yaw = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z);
      player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw)) * (1 - Math.exp(-dt * 8));
      if (player.state !== 'ground') this.end(true);              // swept off by something
    }
    this.blend += ((n ? 1 : 0) - this.blend) * (1 - Math.exp(-dt * (n ? 4.5 : 6)));
    if (!n && this.blend < 0.004) this.blend = 0;
  }

  /** Choose where to look from: over the player's shoulder, on the side where nothing is in the way. */
  private frame(n: Npc): void {
    const { player, world, touch } = this.host, size = n.height / 1.7;
    n.headAt(E);
    const to = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z), far = 1.15 + 0.75 * size, feet = E.y - 0.35;
    let best = -1e9;
    for (const turn of [0.5, -0.5, 0.8, -0.8, 0.2, -0.2]) for (const reach of [far, far * 0.8, far * 1.2]) {
      const a = to + turn, sx = Math.sin(a), sz = Math.cos(a);
      let score = -Math.abs(Math.abs(turn) - 0.5) - Math.abs(reach - far) * 0.3;
      for (let k = 1; k <= 5; k++) if (world.blocked(n.pos.x + sx * reach * (0.35 + 0.13 * k), n.pos.z + sz * reach * (0.35 + 0.13 * k), 0.12, feet)) score -= 3;
      const x = n.pos.x + sx * reach, z = n.pos.z + sz * reach;
      if (Math.hypot(x - player.pos.x, z - player.pos.z) < 0.42) score -= 1.2;
      if (score > best) { best = score; this.cam.pos.set(x, Math.max(E.y + 0.06, world.groundAt(x, z, feet) + 0.5), z); }
    }
    // the box covers the lower part of the picture: keep the face above it
    this.cam.at.set(E.x, E.y - (touch ? 0.44 : 0.36) * (0.55 + 0.45 * size), E.z);
  }

  /** Move the camera from where the player's own view has it to the conversation. Call after the camera rig. */
  view(camera: THREE.PerspectiveCamera): void {
    if (this.blend === 0) return;
    const k = this.blend * this.blend * (3 - 2 * this.blend);
    Q.setFromRotationMatrix(M.lookAt(this.cam.pos, this.cam.at, UP));
    camera.position.lerp(this.cam.pos, k);
    camera.quaternion.slerp(Q, k);
    AT.copy(camera.position); P.copy(this.host.player.pos).setY(AT.y);
    // the player's own head must not fill the picture
    if (AT.distanceTo(P) < 0.62) this.host.player.character.root.visible = false;
  }
}
