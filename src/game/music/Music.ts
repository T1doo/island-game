import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Anim } from '../../player/character/Animator';
import { addHeld, Held } from '../held';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { arrange, GUITAR, hold, muted, romance, UKULELE, type Neck, type Score } from './frets';
import { Fretted } from './fretted';
import { Mallets, twoHanded, type Bar, type Part } from './mallets';
import { Board } from './panel';
import { Sampler, type Temper } from './sampler';
import { Strings, type NeckPlan } from './strings';
import { tunes } from './tunes';

export type Kind = 'guitar' | 'ukulele' | 'marimba' | 'pan';
/** An instrument that stands somewhere: `yaw` is the way its player looks; `front` the way a rack shows what it holds (left out: the same). With `seat` one sits down there to play. */
export interface MusicSpot { kind: Kind; x: number; z: number; /** height of the floor, where that is not the ground */ y?: number; yaw: number; front?: number; seat?: { x: number; y: number; z: number; yaw: number } }

/** Where an instrument is held, from the middle of the hips: to the left, up, forward; the way its neck points, and its front. */
interface Hold { at: [number, number, number]; neck: [number, number, number]; face: [number, number, number]; bow: number }
interface Def {
  name: string; verb: string; sound: Temper; tunes: [string, number][]; rows: number[];
  neck?: { strings: Neck; swing: [number, number]; pluckY: number; strumY: number; by: string; wound: number[]; stand: string; chords: string[]; hold: Record<'chair' | 'floor' | 'stand', Hold>; upright: boolean; /** how far up its neck one's own eyes rest */ eyes: number };
  bars?: { mallet: string; long: number; round: number; steep: number; roll: number; back: number; lie: [number, number, number, number][] };
}

const DEFS: Record<Kind, Def> = {
  guitar: {
    name: '吉他', verb: '弹', sound: { gain: 0.95, dull: 700, damp: 0.09, room: 0.13 }, rows: [72, 60, 48],
    tunes: [['romance', 0], ['sleeves', -12], ['farewell', -5], ['fair', -5], ['river', -7], ['jasmine', -5], ['auld', -5]],
    neck: {
      strings: GUITAR, swing: [0.0024, 0.0013], pluckY: -0.052, strumY: -0.02, by: 'pppima', wound: [0, 1, 2], stand: 'guitar_stand', chords: ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'D'], upright: false, eyes: 0.24,
      hold: {
        chair: { at: [-0.10, 0.225, 0.262], neck: [0.90, 0.40, 0.16], face: [-0.10, 0.10, 1], bow: 0.10 },
        floor: { at: [-0.10, 0.215, 0.262], neck: [0.90, 0.40, 0.16], face: [-0.10, 0.10, 1], bow: 0.10 },
        stand: { at: [-0.08, 0.20, 0.262], neck: [0.88, 0.44, 0.16], face: [-0.10, 0.06, 1], bow: 0.03 },
      },
    },
  },
  ukulele: {
    name: '尤克里里', verb: '弹', sound: { gain: 0.85, dull: 1100, damp: 0.08, room: 0.1 }, rows: [72, 60],
    tunes: [['susanna', 0], ['river', 0], ['saints', 0], ['twinkle', 0], ['jingle', 0], ['auld', 0], ['joy', 0]],
    neck: {
      strings: UKULELE, swing: [0.0013, 0.0011], pluckY: -0.012, strumY: 0.018, by: 'ppim', wound: [], stand: 'uke_stand', chords: ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'D7'], upright: true, eyes: 0.12,
      hold: {
        chair: { at: [-0.04, 0.27, 0.225], neck: [0.90, 0.38, 0.20], face: [-0.16, 0.10, 1], bow: 0.05 },
        floor: { at: [-0.04, 0.27, 0.225], neck: [0.90, 0.38, 0.20], face: [-0.16, 0.10, 1], bow: 0.05 },
        stand: { at: [-0.05, 0.25, 0.225], neck: [0.90, 0.38, 0.20], face: [-0.16, 0.08, 1], bow: 0.0 },
      },
    },
  },
  marimba: {
    name: '木琴', verb: '敲', sound: { gain: 1.0, dull: 1200, damp: 0.12, room: 0.14 }, rows: [72, 60, 48],
    tunes: [['susanna', 0], ['jasmine', 5], ['joy', 0], ['jingle', 0], ['sleeves', 0], ['saints', 5], ['twinkle', 0]],
    bars: { mallet: 'mallet_yarn', long: 0.300, round: 0.017, steep: 0.42, roll: 0.95, back: 0.76, lie: [[-0.05, 0.900, 0.16, 1.35], [0.09, 0.900, 0.17, 1.50]] },
  },
  pan: {
    name: '钢鼓', verb: '敲', sound: { gain: 0.72, dull: 2400, damp: 0.16, room: 0.16 }, rows: [84, 72, 60],
    tunes: [['saints', 0], ['susanna', 5], ['river', 5], ['joy', 5], ['farewell', 2], ['jingle', 5], ['twinkle', 0]],
    bars: { mallet: 'mallet_pan', long: 0.116, round: 0.0095, steep: 0.62, roll: 0.8, back: 0.61, lie: [[-0.03, 0.780, 0.05, 1.2], [0.04, 0.780, 0.07, 1.9]] },
  },
};
/** Half the width, half the depth and the height of what stands there. */
const SOLID: Record<Kind, [number, number, number]> = { guitar: [0.17, 0.17, 0.9], ukulele: [0.13, 0.13, 0.7], marimba: [0.98, 0.36, 0.9], pan: [0.3, 0.3, 0.9] };
const PORTABLE: Kind[] = ['guitar', 'ukulele'];
/** Poses one can go on holding with an instrument in the arms, and what becomes of them. */
const SEATED: Record<string, { stance: 'chair' | 'floor'; as: Anim }> = {
  chair: { stance: 'chair', as: 'chair' }, chairTable: { stance: 'chair', as: 'chair' }, sit: { stance: 'floor', as: 'e_meditate' }, e_hug: { stance: 'floor', as: 'e_meditate' }, e_meditate: { stance: 'floor', as: 'e_meditate' },
};

interface Stand { spot: MusicSpot; y: number; group: THREE.Group; thing: THREE.Object3D; mallets: THREE.Object3D[]; mat: THREE.Matrix4 }
interface InHand { kind: Kind; def: Def; stand: Stand | null; stance: 'chair' | 'floor' | 'stand'; pose: Anim; fretted: Fretted | null; mallets: Mallets | null; obj: THREE.Group; props: Record<'L' | 'R', Held> | null; w: number }

const V = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);

/**
 * Instruments to pick up and play: on their stands E takes them, E again plays a piece (and the next one), R plays by oneself. Guitar and
 * ukulele come along afterwards: I brings them out anywhere, sitting or standing. What is heard is what the hands are seen to do.
 */
export class Music implements Toy {
  private stands: Stand[] = [];
  private samplers = new Map<Kind, Sampler>();
  private players = new Map<Kind, Fretted | Mallets>();
  private things = new Map<Kind, THREE.Group>();
  private hand: InHand | null = null;
  private walk: Walkup;
  private board = new Board();
  private loading: Promise<void> | null = null;
  private ready = false;
  private songNo: Partial<Record<Kind, number>> = {};
  private own = false;
  private clock = 0;
  private looked = false;
  /** what one's own eyes rest on while playing */
  private stare = new THREE.Vector3();
  /** how far the camera has come in, as at the piano */
  close = 0;
  /** Whether somebody else sits there; set by the game. */
  taken: (x: number, z: number) => boolean = () => false;
  /** Compiles what was loaded before it is seen; set by the game. */
  warmer: (o: THREE.Object3D) => Promise<void> = () => Promise.resolve();

  constructor(private ctx: PlayCtx, private spots: MusicSpot[]) {
    for (const s of spots) {          // nobody walks through them
      const y = s.y ?? ctx.world.terrainAt(s.x, s.z), [w, d, h] = SOLID[s.kind], turned = Math.abs(Math.sin(s.yaw)) > 0.7, a = turned ? d : w, b = turned ? w : d;
      ctx.world.addBlock({ minX: s.x - a, maxX: s.x + a, minZ: s.z - b, maxZ: s.z + b, y0: y - 0.1, y1: y + h });
    }
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
  }

  // ---------------------------------------------------------------- what stands about
  /** The models come once somebody is near an instrument, or brings one out. */
  load(): Promise<void> {
    return (this.loading ??= (async () => {
      await addHeld(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), `${import.meta.env.BASE_URL}models/music.glb`);
      const all = new THREE.Group();
      for (const spot of this.spots) all.add(this.stand(spot).group);
      for (const kind of PORTABLE) { const t = this.thing(kind); t.visible = true; all.add(t); }
      for (const s of this.stands) for (const m of s.mallets) all.add(m);
      await this.warmer(all);
      for (const s of this.stands) this.ctx.group.add(s.group, ...s.mallets);
      for (const kind of PORTABLE) { const t = this.thing(kind); t.removeFromParent(); }
      this.ready = true;
    })().catch((e) => { console.warn('instruments', e); this.loading = null; }));
  }

  private stand(spot: MusicSpot): Stand {
    const def = DEFS[spot.kind], y = spot.y ?? this.ctx.world.terrainAt(spot.x, spot.z), group = new THREE.Group();
    group.position.set(spot.x, y, spot.z); group.rotation.y = def.neck ? spot.front ?? spot.yaw : spot.yaw + Math.PI;
    let thing: THREE.Object3D; const mallets: THREE.Object3D[] = [];
    if (def.neck) {
      const rack = new Held(def.neck.stand), seat = JSON.parse(rack.children[0].userData.seat as string) as { y: number; z: number; lean: number };
      thing = this.build(spot.kind); thing.position.set(0, seat.y, seat.z); thing.rotation.x = -seat.lean;
      group.add(rack, thing);
    } else {
      thing = new Held(spot.kind); group.add(thing);
      group.updateMatrixWorld(true);
      for (const [x, h, z, turn] of def.bars!.lie) {
        const m = new Held(def.bars!.mallet);
        m.matrixAutoUpdate = false; m.userData.lie = new THREE.Matrix4().multiplyMatrices(group.matrixWorld, M.compose(V.set(x, h, z), Q.setFromEuler(new THREE.Euler(Math.PI / 2, turn, 0, 'YXZ')), ONE).clone());
        m.matrix.copy(m.userData.lie as THREE.Matrix4); mallets.push(m);
      }
    }
    group.updateMatrixWorld(true);
    const s: Stand = { spot, y, group, thing, mallets, mat: group.matrixWorld.clone() };
    this.stands.push(s);
    return s;
  }
  /** An instrument with a neck, strung. */
  private build(kind: Kind): THREE.Group {
    const h = new Held(kind), plan = JSON.parse(h.children[0].userData.neck as string) as NeckPlan;
    h.add(new Strings(plan, DEFS[kind].neck!.wound));
    return h;
  }
  /** The one the player carries. */
  private thing(kind: Kind): THREE.Group { let t = this.things.get(kind); if (!t) { t = this.build(kind); t.matrixAutoUpdate = false; this.things.set(kind, t); } return t; }
  private sampler(kind: Kind): Sampler { let s = this.samplers.get(kind); if (!s) this.samplers.set(kind, (s = new Sampler(this.ctx.audio.engine, kind, DEFS[kind].sound))); return s; }
  private player(kind: Kind): Fretted | Mallets {
    let p = this.players.get(kind);
    if (!p) {
      const def = DEFS[kind];
      if (def.neck) p = new Fretted(def.neck.strings, this.thing(kind).children.find((c) => c instanceof Strings) as Strings, this.sampler(kind), def.neck);
      else {
        const notes = JSON.parse(new Held(kind).children[0].userData.notes as string) as Record<string, number[]>, bars = new Map<number, Bar>();
        for (const [k, [x, y, z, nx, ny, nz]] of Object.entries(notes)) bars.set(Number(k), { at: new THREE.Vector3(x, y, z), up: new THREE.Vector3(nx, ny, nz) });
        p = new Mallets(bars, this.sampler(kind), def.bars!);
      }
      this.players.set(kind, p);
    }
    return p;
  }

  // ---------------------------------------------------------------- taking up and putting down
  offer(player: Player): Offer | null {
    if (!this.ready || this.hand || this.walk.busy) return null;
    const p = player.pos;
    for (const s of this.stands) {
      if (Math.abs(s.y - p.y) > 1.2 || Math.hypot(s.spot.x - p.x, s.spot.z - p.z) > (DEFS[s.spot.kind].bars ? 1.45 : 1.3)) continue;
      const def = DEFS[s.spot.kind];
      return { text: `${def.verb}${def.name}`, at: null, act: () => this.go(s) };
    }
    return null;
  }

  private go(s: Stand): void {
    const { x, z, yaw, kind, seat } = s.spot, front = s.spot.front ?? yaw, def = DEFS[kind], p = this.ctx.player;
    this.sampler(kind).prepare();
    if (def.bars) { const b = def.bars.back; this.walk.start({ x: x - Math.sin(yaw) * b, z: z - Math.cos(yaw) * b, yaw, y: s.y }, () => { p.startPose('idle', { y: p.pos.y, yaw }); this.take(kind, s, 'stand', 'idle'); }); return; }
    // reach for it, then settle down with it
    this.walk.start({ x: x + Math.sin(front) * 0.55, z: z + Math.cos(front) * 0.55, yaw: front + Math.PI, y: s.y }, () => {
      if (seat && !this.taken(seat.x, seat.z)) { p.sitOn(seat.x, seat.z, seat.y, seat.yaw); this.take(kind, s, 'chair', 'chair'); }
      else if (def.neck!.upright) { p.startPose('idle', { y: p.pos.y, yaw }); this.take(kind, s, 'stand', 'idle'); }
      else { p.startPose('e_meditate', { yaw, align: 0.6 }); this.take(kind, s, 'floor', 'e_meditate'); }
    });
  }

  private take(kind: Kind, stand: Stand | null, stance: InHand['stance'], pose: Anim): void {
    const def = DEFS[kind], who = this.player(kind), store = this.ctx.store;
    who.rest();
    this.sampler(kind).prepare();
    this.hand = { kind, def, stand, stance, pose, fretted: who instanceof Fretted ? who : null, mallets: who instanceof Mallets ? who : null, obj: def.neck ? this.thing(kind) : (stand!.group), props: stand?.mallets.length ? { L: stand.mallets[0] as Held, R: stand.mallets[1] as Held } : null, w: 0 };
    if (def.neck) { this.hand.obj.visible = false; this.ctx.group.add(this.hand.obj); if (stand) stand.thing.visible = false; }
    this.looked = false; this.clock = 0;
    this.ctx.player.character.calm = true;
    if (PORTABLE.includes(kind) && !store.get(`music.${kind}`)) { store.set(`music.${kind}`, 1); this.ctx.notify(`${def.name}归你了：以后随时按 I 拿出来弹`); }
  }

  /** Everything back where it was. */
  private put(): void {
    const h = this.hand;
    if (!h) return;
    this.stopOwn();
    this.sampler(h.kind).hush(0.25); (h.fretted ?? h.mallets)!.rest();
    if (h.def.neck) { h.obj.removeFromParent(); if (h.stand) h.stand.thing.visible = true; }
    if (h.props) for (const m of [h.props.L, h.props.R]) { m.matrix.copy(m.userData.lie as THREE.Matrix4); m.matrixWorldNeedsUpdate = true; }
    const p = this.ctx.player, c = p.character; c.calm = false; c.face({});
    if (p.gaze === this.stare) p.gaze = null;
    this.hand = null;
  }

  /** The key I: the instrument one carries, then the next one, then none. */
  private bring(): void {
    const p = this.ctx.player, mine = PORTABLE.filter((k) => this.ctx.store.get(`music.${k}`));
    if (!mine.length) { this.ctx.notify('还没有乐器：营地的篝火旁有一把吉他，沙滩上有一把尤克里里'); return; }
    if (this.hand && !this.hand.def.neck) return;
    if (!this.ready) { void this.load(); this.ctx.notify('正在取乐器…'); return; }
    const was = this.hand, next = was ? mine[(mine.indexOf(was.kind) + 1) % mine.length] : mine[Math.max(0, mine.indexOf(this.last))];
    const seat = p.posing ? SEATED[p.posing] : undefined;
    if (was) { this.put(); if (next === this.first) { if (p.posing === 'idle' && !p.poseLock) p.endPose(); return; } }
    else this.first = next;
    this.last = next;
    const def = DEFS[next];
    if (seat) { p.poseSwap(seat.as); this.take(next, null, seat.stance, seat.as); }
    else if (p.state === 'ground' || (p.posing === 'idle' && !p.poseLock)) {
      if (p.sliding || p.busy) return;
      if (def.neck!.upright) { p.startPose('idle', { y: p.pos.y }); this.take(next, null, 'stand', 'idle'); } else { p.startPose('e_meditate', { align: 0.6 }); this.take(next, null, 'floor', 'e_meditate'); }
    } else this.ctx.notify('先站稳或者坐下来，再拿乐器');
  }
  private last: Kind = 'guitar';
  private first: Kind = 'guitar';

  // ---------------------------------------------------------------- playing
  /** An instrument is in hand, and nobody plays it on the board: R is free to begin. */
  get idle(): boolean { return !!this.hand && !this.own; }
  /** For the button on the phone: sitting with nothing in hand, or with one of two in hand. */
  get swap(): string {
    const mine = PORTABLE.filter((k) => this.ctx.store.get(`music.${k}`)).length, p = this.ctx.player;
    if (this.own || this.walk.busy) return '';
    return this.hand ? (mine > 1 && this.hand.def.neck ? '换乐器' : '') : mine && p.posing && SEATED[p.posing] && !p.poseLock ? '拿乐器' : '';
  }
  /** The board has the keyboard. */
  get busy(): boolean { return this.own; }
  get kind(): Kind | null { return this.hand?.kind ?? null; }
  private get playing(): Score | Part | null { return this.hand ? (this.hand.fretted ?? this.hand.mallets)!.playing : null; }
  private piece(kind: Kind): { id: string; by: number; name: string } { const all = DEFS[kind].tunes, [id, by] = all[(this.songNo[kind] ?? 0) % all.length]; return { id, by, name: id === 'romance' ? '爱的罗曼史' : tunes()[id].name }; }

  begin(): void {
    const h = this.hand!, { id, by } = this.piece(h.kind);
    this.songNo[h.kind] = (this.songNo[h.kind] ?? 0) + 1; this.sway = 3.5;
    if (h.fretted) h.fretted.begin(id === 'romance' ? romance() : arrange(h.fretted.neck, tunes()[id], by));
    else h.mallets!.begin(twoHanded(tunes()[id], by, h.mallets!.bars, h.def.bars!.roll));
    this.look();
  }
  /** For those who stand round about (npc/react.ts). */
  private shown(name: string): void { this.ctx.player.emote = { name, at: performance.now() / 1000 }; }
  private look(): void {
    if (this.looked) return;
    this.looked = true;
    const h = this.hand!, p = this.ctx.player;
    if (h.def.neck) p.gaze ??= this.stare.set(0, h.def.neck.eyes, 0).applyMatrix4(h.obj.matrix);
    this.ctx.face(p.yaw, h.def.bars ? 0.5 : 0.2, h.def.bars ? 2.2 : 2.65);
  }

  startOwn(): void {
    const h = this.hand!, f = h.fretted, m = h.mallets, n = h.def.neck;
    (f ?? m)!.free(); this.sampler(h.kind).hush(0.1);
    this.own = true; this.look();
    let chord = n?.chords[0] ?? '';
    this.board.show({
      title: `自己${h.def.verb}${h.def.name}`, verb: h.def.verb, rows: h.def.rows, can: (key) => (m ? m.bars.has(key) : n!.strings.open.some((o) => key >= o && key - o <= 12)),
      note: (key) => { this.ctx.audio.duck(0.04, 1.5); if (f) f.note(key); else m!.note(key); },
      ...(f && n ? {
        chords: n.chords, strings: n.strings.open.length,
        chord: (name: string) => { chord = name; f.hold(hold(n.strings, name)); },
        strum: (dir: 'down' | 'up') => { this.ctx.audio.duck(0.04, 1.5); f.strum(dir, (s) => muted(n.strings, chord, s)); },
        string: (s: number) => { this.ctx.audio.duck(0.04, 1.5); f.string(s); },
      } : {}),
      done: () => this.stopOwn(),
    });
  }
  private stopOwn(): void {
    if (!this.own) return;
    this.own = false; this.board.close();
    if (this.hand?.fretted) this.hand.fretted.held = [];
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const h = this.hand;
    if (!h || this.walk.busy) return;
    if (this.own) { hint(''); return; }
    const s = this.playing, up = this.piece(h.kind), v = h.def.verb;
    offer(s ? `换一首《${up.name}》` : `${v}《${up.name}》`, () => this.begin());
    hint(s ? `正在${v}《${s.name}》· ${s.by} · 按 R 自己${v} · 按移动键收起来` : `按 E ${v}一首曲子 · 按 R 自己${v} · 按移动键收起来`);
  }

  // ---------------------------------------------------------------- every frame
  private wait = 0;
  private sway = 0;
  update(dt: number, _time: number, input: Input | null): void {
    this.board.asleep = !input;
    const p = this.ctx.player, cam = this.ctx.camera.position;
    this.walk.update(dt);
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.4;
      if (!this.loading && this.spots.some((s) => Math.hypot(s.x - p.pos.x, s.z - p.pos.z) < 85)) void this.load();
      for (const s of this.stands) { const d = Math.hypot(s.spot.x - cam.x, s.spot.z - cam.z), on = d < 90 && Math.abs(s.y - cam.y) < 60; s.group.visible = on; for (const m of s.mallets) m.visible = d < 25; if (d < 12) this.sampler(s.spot.kind).prepare(); }
    }
    if (input?.hit('KeyI') && !this.own && !this.walk.busy) this.bring();
    const h = this.hand, near = !h ? 0 : this.own ? 1 : h.def.bars ? 0.6 : 0.8;
    this.close = Math.abs(near - this.close) < 0.004 ? near : this.close + (near - this.close) * (1 - Math.exp(-dt * 3));
    if (!h) return;
    if (p.posing !== h.pose) { this.put(); return; }
    if (this.own === false && input?.hit('KeyR')) this.startOwn();
    const was = this.playing, on = (h.fretted ?? h.mallets)!.run(dt);
    if (on) this.ctx.audio.duck(0.04, 1.5);
    if (was && !on) { this.ctx.notify(`《${was.name}》${h.def.verb}完了`); this.shown('played'); }
    else if (on && (this.sway -= dt) <= 0) { this.sway = 8; this.shown('playing'); }
    this.clock += dt;
    // sitting down comes first, then the arms go round it
    const settle = h.stance === 'floor' ? 0.75 : 0.35;
    h.w = smooth(settle, settle + 0.5, this.clock);
    this.body(h, dt);
  }

  private body(h: InHand, dt: number): void {
    const p = this.ctx.player, c = p.character, size = c.scale / 0.94, beat = this.playing ? Math.sin(this.clock * 2.6) : 0;
    c.face({ smile: 0.35 + 0.1 * beat, blink: this.clock % 3.7 < 0.13 ? 1 : 0 });
    if (h.fretted) {
      const where = h.def.neck!.hold[h.stance];
      if (this.clock > 0.3) h.obj.visible = true;
      c.bow(((c.headless ? where.bow - 0.26 * (h.stance === 'chair' ? 1 : 0.4) : where.bow) + 0.018 * beat) * h.w);
      if (!c.headless) c.turnHead(0.30 * h.w, -0.10 * h.w + 0.025 * beat);
      c.root.updateWorldMatrix(true, false); c.root.getWorldQuaternion(Q);
      const hip = c.bone('pelvis');
      if (!hip) return;
      hip.updateWorldMatrix(true, false); V.setFromMatrixPosition(hip.matrixWorld);
      // through one's own eyes: a little further off and with the strings turned up, or one would see nothing but its edge
      const own = c.headless ? 1 : 0;
      V.add(X.fromArray(where.at).add(Y.set(own * 0.02, own * 0.025, own * 0.075)).multiplyScalar(size).applyQuaternion(Q));
      Y.fromArray(where.neck).normalize(); Z.fromArray(where.face).add(X.set(0, own * (h.stance === 'floor' ? 0.72 : 0.55), 0)).addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
      h.obj.matrix.makeBasis(X.applyQuaternion(Q), Y.applyQuaternion(Q), Z.applyQuaternion(Q)).setPosition(V); h.obj.matrixWorldNeedsUpdate = true;
      if (p.gaze === this.stare) this.stare.set(0, h.def.neck!.eyes, 0).applyMatrix4(h.obj.matrix);
      h.fretted.strings.update(dt);
      h.fretted.hands(dt, c, h.obj.matrix, h.w, size);
    } else if (h.mallets && h.props) {
      c.bow((0.10 + 0.012 * beat) * h.w);
      if (h.w > 0.02) h.mallets.hands(dt, c, h.stand!.mat, h.props, h.w, size);
    }
  }
}
