import * as THREE from 'three';
import type { Character } from '../../player/Character';
import type { Player } from '../../player/Player';
import { HAUL } from '../../world/HaulBeach';
import * as held from '../held';
import type { Offer } from '../Interact';
import type { Islanders } from '../npc/Islanders';
import type { Npc } from '../npc/Npc';
import { ROOM, type Pantry } from '../Pantry';
import { FISH, fishName } from '../play/fishes';
import { mulberry, smooth, type PlayCtx, type Toy } from '../play/kit';
import { AHEAD, Knees, LEFT } from '../turtles/kneel';
import { BAG, Net } from './Net';

/** Who comes, and where each of them pulls: which rope (0 or 1) and how many places from the front. The first place of the first rope is the player's. */
const CREW: readonly { id: string; side: 0 | 1; at: number }[] = [
  { id: 'qiuyi', side: 0, at: 1 }, { id: 'doudou', side: 0, at: 2 }, { id: 'dapeng', side: 1, at: 0 }, { id: 'agui', side: 1, at: 1 }, { id: 'yuer', side: 1, at: 2 },
];
/** 陈伯 does not pull any more: he stands between the ropes and calls the time. */
const CALLER = { id: 'chenbo', x: HAUL.x + 1.1, z: HAUL.front - 1.2 };
/** Places round the corner that somebody from the far end of the island comes running from. */
const CORNERS = [[281, 279.5], [270.5, 278.4], [313.5, 281], [262, 277.9], [318, 293], [250, 280]] as const;
/** Hours in which they come; how long one round of both hands takes at an easy pace; the rope a hand brings in; how far the body stands from the rope. */
const DAY = [5.4, 20.3] as const, ROUND = 1.95, ARM = 0.72, BESIDE = 0.2;
/** When in the round the call comes on which everybody pulls together, and how far off it a press still counts. */
const CALL = 0.5, EARLY = 0.1, LATE = 0.2;
/** Blowing the conch: seconds until it is at the lips, until it is taken away, until it hangs again. */
const HORN = { up: 0.9, blow: 1.15, down: 5.2, end: 6.2 };
/** Fish as long as this are kept; the smaller ones go back. One is moved in so many seconds; how many the player takes. */
const KEEP = 30, MOVE = 1.35, SHARE = 3, FIRST = 0.8;
/** The two baskets, from the mouth of the net on the beach. */
const BASKETS = [[-0.74, -0.6], [0.76, -0.7]] as const;

type State = 'out' | 'horn' | 'gather' | 'haul' | 'land' | 'sort' | 'over';
interface Hand { npc: Npc; side: 0 | 1; at: number; x: number; z: number; body: number; there: boolean }
interface Catch { id: string; cm: number; mesh: THREE.Group; t: number; u: number; turn: number; seed: number; state: 'net' | 'hand' | 'basket' | 'away' | 'gone'; clock: number; from: THREE.Vector3; to: THREE.Vector3; back?: boolean; drawn?: number; mine?: boolean }

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
const SEA = new THREE.Vector3(0, 0, 1), GRIP = { L: new THREE.Vector3(-0.62, -0.62, 0.48).normalize(), R: new THREE.Vector3(0.62, -0.62, 0.48).normalize() }, ELBOW = { L: new THREE.Vector3(0.9, -0.55, -0.3), R: new THREE.Vector3(-0.9, -0.55, -0.3) };
const wrap = (a: number): number => ((a % 1) + 1) % 1;
/** How much of its pull a hand has done, `u` 0..1 through its half of the round: it takes hold softly and pulls through. */
const drawn = (u: number): number => u - (0.55 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);

/**
 * The big net: a blast on the conch, and people come running from all over the hamlet. Two ropes, three pairs of hands on each,
 * and 陈伯 calls 嘿, 哟. Whoever pulls on the 哟 pulls for two. What comes ashore is shared out: the big ones into the basket,
 * the small ones back into the sea.
 */
export class BigNet implements Toy {
  readonly net: Net;
  crew: Islanders | null = null;
  pantry: Pantry | null = null;
  private state: State = 'out';
  private t = 0;
  private hands: Hand[] = [];
  private caller: Npc | null = null;
  /** rounds of the hands since the pulling began; how hard everybody pulls, 0..1; the calls the player hit */
  private round = 0; private force = 0.4; private hits = 0; private calls = 0; private pressed = -1;
  /** the player has hold of the rope */
  private on = false;
  private catch: Catch[] = []; private pool = new Map<string, THREE.Group[]>();
  private conch: THREE.Group; private baskets: THREE.InstancedMesh[]; private crab: THREE.InstancedMesh[]; private crabAt = -1;
  private knees: Knees; private job: { what: 'keep' | 'free'; list: Catch[] } | null = null;
  private walkers: Npc[] = [];
  private away = 0; private lone = 0; private splashAt = 0; private said = 0; private leaping: { t: number; x: number; z: number; mesh: THREE.Group }[] = [];
  private near = false;
  private readonly peg: THREE.Vector3;

  constructor(private ctx: PlayCtx) {
    const { models, world } = ctx, { post, boat } = HAUL;
    this.net = new Net(world, models);
    this.knees = new Knees(ctx);
    this.conch = models.spawn('haulConch');
    this.peg = new THREE.Vector3(post.x + 0.12 * Math.sin(post.yaw), world.terrainAt(post.x, post.z) + 1.36, post.z + 0.12 * Math.cos(post.yaw));
    this.baskets = models.spawnMany('haulBasket', BASKETS.length);
    BASKETS.forEach(([x, z], i) => { const bx = HAUL.x + x, bz = HAUL.front + HAUL.in + z; for (const im of this.baskets) { im.setMatrixAt(i, M.compose(A.set(bx, world.terrainAt(bx, bz) - 0.015, bz), Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, 0.4 + i * 1.1), ONE)); im.computeBoundingSphere(); im.frustumCulled = true; } });
    this.crab = models.spawnMany('crab', 1);
    // the net in the boat, as the boat lies
    const c = Math.cos(boat.yaw), s = Math.sin(boat.yaw), a = world.terrainAt(boat.x + s * 1.05, boat.z + c * 1.05), b = world.terrainAt(boat.x - s * 1.45, boat.z - c * 1.45);
    this.net.folded.position.set(boat.x, a + (b - a) * 0.42 - 0.03, boat.z); this.net.folded.rotation.set(Math.atan2(b - a, 2.5), boat.yaw, 0, 'YXZ');
    ctx.group.add(this.net.group, this.net.folded, this.conch, ...this.baskets, ...this.crab);
    this.hang();
  }

  get busy(): boolean { return this.on || this.state === 'horn'; }
  private laneX(side: 0 | 1): number { return HAUL.x + (side ? 1 : -1) * HAUL.half; }

  // ------------------------------------------------------------------ what can be done
  /** Asked before the people standing about are: with the rope in front of one, one takes the rope. */
  first(player: Player): Offer | null {
    const p = player.pos;
    if (this.state === 'gather' || (this.state === 'haul' && !this.on)) {
      const x = this.laneX(0) - BESIDE;
      if (Math.hypot(p.x - x, p.z - HAUL.front) < 2.2) return { text: '拉住绳子', at: null, act: () => this.take(), hint: this.state === 'gather' && !this.ready ? '大家正在赶来' : undefined };
    }
    if (this.state === 'sort' && !this.knees.busy) {
      const m = this.net.mouth;
      if (Math.hypot(p.x - m.x, p.z - m.z - 0.4) > 3.1) return null;
      const big = this.left('big'), small = this.left('small');
      if (big.length && !this.pantry?.full) return { text: `挑 ${Math.min(SHARE, big.length)} 条大鱼装进鱼篓`, at: null, act: () => this.sort('keep', big.slice(0, SHARE)) };
      if (small.length) return { text: '把小鱼放回海里', at: null, act: () => this.sort('free', small) };
    }
    return null;
  }

  offer(player: Player): Offer | null {
    const p = player.pos, { post } = HAUL;
    if (Math.hypot(p.x - post.x, p.z - post.z) > 1.9 || Math.abs(p.y - this.peg.y + 1.3) > 0.8) return null;
    if (this.state === 'out') {
      const h = this.ctx.hour();
      if (h < DAY[0] || h > DAY[1]) return { text: '看看海螺', at: null, act: () => this.ctx.notify('大家都睡了。天亮以后吹响它，就有人来拉网') };
      return { text: '吹响海螺，喊大家来拉网', at: this.peg, act: () => this.blow() };
    }
    if (this.state === 'over') return { text: '看看海螺', at: null, act: () => this.ctx.notify('网刚收上来，正晾在船上。过一阵大家会再把它放下海') };
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.state === 'haul' && this.on) {
      const f = wrap(this.round);
      offer(f > CALL - EARLY && f < CALL + LATE ? '哟！ 用力拉' : '嘿……', () => this.heave());
      hint(this.hits < 2 ? '听陈伯喊号子，喊到「哟」的时候一起使劲 · 按移动键松手' : `网离沙滩还有 ${Math.max(0, Math.round(this.net.far - HAUL.in))} 米`);
    } else if (this.on) hint('拉住了，等大家站好');
    else if (this.knees.hint) hint(this.knees.hint);
  }

  // ------------------------------------------------------------------ the conch
  private hang(): void { this.conch.position.copy(this.peg); this.conch.rotation.set(1.15, HAUL.post.yaw + 0.5, 0.2, 'YXZ'); }

  private blow(): void {
    const pl = this.ctx.player;
    this.state = 'horn'; this.t = 0;
    // facing the sea; they come from behind
    pl.startPose('idle', { yaw: 0, lock: true });
    this.ctx.face(0, 0.12, 1.1);
    pl.touch.start({ seconds: HORN.end, eyes: null, bow: 0.1, R: (t, c) => this.finger(t, c, -1), L: (t, c) => (t > 0.3 && t < HORN.end - 0.5 ? this.finger(t, c, 1) : false) });
  }
  /** Where the conch is while it is taken from its peg, blown and hung back, and the hand on that side of it. */
  private finger(t: number, c: { at: THREE.Vector3; into: THREE.Vector3; fingers: THREE.Vector3; curl: number; weight: number; fist: boolean }, s: 1 | -1): void {
    const pl = this.ctx.player;
    this.carry(t);
    c.at.set(0, 0, s < 0 ? 0.13 : 0.2).applyQuaternion(this.conch.quaternion).add(this.conch.position);
    c.at.x += s * 0.052 * 1; c.at.y -= 0.02;
    c.into.set(-s, 0.35, 0); c.fingers.set(-s * 0.1, 0.35, 1); c.curl = 0.42; c.weight = 1; void pl;
  }
  private carry(t: number): void {
    const pl = this.ctx.player, k = smooth(0.3, HORN.up, t) * (1 - smooth(HORN.down, HORN.end - 0.45, t));
    // the mouthpiece at the lips, the bell raised towards the sea
    pl.character.root.updateWorldMatrix(true, false);
    const head = pl.character.bone('Head');
    if (head) head.getWorldPosition(A); else A.set(pl.pos.x, pl.pos.y + pl.character.height * 0.9, pl.pos.z);
    A.y += pl.character.height * 0.012; A.z += pl.character.height * 0.083;
    this.hang(); B.copy(this.conch.position); Q.copy(this.conch.quaternion);
    this.conch.position.lerpVectors(B, A, k); this.conch.position.y += 0.1 * Math.sin(Math.PI * k);
    this.conch.quaternion.slerpQuaternions(Q, new THREE.Quaternion().setFromEuler(E.set(-0.24, 0, 0.5)), k);
  }

  /** They have heard it: whoever is near comes at once, the others come round the corner a little later. */
  private call(): void {
    const crew = this.crew, seen = (x: number, z: number) => { const c = this.ctx.camera; A.set(x, this.ctx.world.terrainAt(x, z) + 1, z).project(c); return A.z < 1 && Math.abs(A.x) < 1.1 && Math.abs(A.y) < 1.2; };
    this.hands = []; this.caller = null;
    if (!crew) return;
    const corners = [...CORNERS].map(([x, z]) => ({ x, z })).sort((a, b) => Number(seen(a.x, a.z)) - Number(seen(b.x, b.z)));
    let k = 0;
    const come = (id: string, x: number, z: number, act: 'stand' | 'behind', yaw = 0): Npc | null => {
      const n = crew.byId(id);
      if (!n || n.away || n.staged || n.led || n.carried || n.welcome) return null;
      const far = n.hidden || Math.hypot(n.pos.x - x, n.pos.z - z) > 75;
      const from = far ? corners[k % 2] : null;
      if (from) { const o = k++; from && n.summon({ spot: { x, z, yaw }, act }, { x: from.x - 0.9 * Math.floor(o / 2), z: from.z - 0.7 * (o % 3) }); } else n.summon({ spot: { x, z, yaw }, act }, null);
      return n;
    };
    for (const c of CREW) {
      // one to the left of the rope, the next to its right
      const x = this.laneX(c.side) + (c.at % 2 ? 1 : -1) * BESIDE, z = HAUL.front - c.at * HAUL.step, npc = come(c.id, x, z, 'stand');
      if (npc) this.hands.push({ npc, side: c.side, at: c.at, x, z, body: 1, there: false });
    }
    this.caller = come(CALLER.id, CALLER.x, CALLER.z, 'behind', -0.25);
    this.walkers = [];
  }

  private get ready(): boolean { return this.t > 50 || this.hands.filter((h) => h.there).length >= Math.min(3, this.hands.length) && this.hands.some((h) => h.there && h.side === 1); }

  // ------------------------------------------------------------------ pulling
  private take(): void {
    const pl = this.ctx.player;
    pl.startPose('n_haul', { x: this.laneX(0) - BESIDE, z: HAUL.front, yaw: 0 });
    if (pl.state !== 'pose') return;
    this.on = true; pl.poseSpeed = 0;
    this.ctx.face(0, 0.2, 0.75);
    this.ctx.audio.playAt('rustle', pl.pos.x, pl.pos.y + 0.8, pl.pos.z, 0.4, 2, 14);
  }

  private begin(): void {
    this.state = 'haul'; this.t = 0; this.round = 0; this.force = 0.45; this.hits = this.calls = 0; this.pressed = -1; this.lone = 0;
    this.fill();
    this.speak(this.caller, '都站稳喽！跟着我喊：嘿——哟！');
  }

  /** The player's pull: on the call it counts for two. */
  private heave(): void {
    const n = Math.round(this.round - CALL), off = this.round - CALL - n;
    if (this.pressed === n) return;
    this.pressed = n;
    if (off > -EARLY && off < LATE) {
      this.hits++; this.force = Math.min(1, this.force + 0.3); this.net.tug = 1;
      const p = this.ctx.player.pos;
      this.ctx.audio.playAt('creak', p.x, p.y + 0.9, p.z + 1, 0.5, 2, 20, 1.15);
      this.ctx.synth.drum(p.x, p.y + 0.4, p.z + 0.6, 0, 0.35);
    } else this.force = Math.max(0.15, this.force - 0.12);
  }

  /** A hand's place on the rope: hand over hand towards the body, and out again through the air. */
  private grip(ch: Character, side: 0 | 1, x: number, z: number, size: number, which: 'L' | 'R', weight: number): void {
    const u = wrap(this.round - (which === 'L' ? 0 : 0.5)) * 2, on = u < 1, k = on ? drawn(u) : 1 - smooth(1, 2, u), arm = ARM * size;
    const at = z + (0.1 + (1 - k)) * arm * 0.92 + 0.02;
    P.set(this.laneX(side), this.net.heldAt(side, at), at);
    const lifted = on ? 0 : Math.sin((u - 1) * Math.PI);
    P.y += 0.07 * lifted; P.x += (x > P.x ? 1 : -1) * 0.05 * lifted;
    ch.reach(which, P, { stick: SEA, knuckles: GRIP[which], bend: ELBOW[which], weight });
    ch.fingers(which, on ? 1 : 0.35, weight);
  }

  private pulling(dt: number, time: number): void {
    const { ctx, net } = this, pl = ctx.player, before = this.round;
    if (!this.on) { this.lone += dt; }
    const strength = this.on ? 0.62 + 0.62 * this.force : 0.55;
    const start = Math.min(1, this.t / 1.6), rate = strength * start / ROUND;
    this.round += dt * rate;
    this.force = Math.max(0.12, this.force - dt * 0.13);
    net.tug = Math.max(0, net.tug - dt * 2.6);
    // the rope that comes in is what the pulling hand has drawn
    const drawnAt = (r: number) => (Math.floor(r * 2) + drawn(wrap(r * 2))) * ARM * 0.92;
    net.pull(drawnAt(this.round) - drawnAt(before));
    const passed = (at: number) => Math.floor(this.round - at) > Math.floor(before - at);
    if (passed(0)) this.shout(this.caller, '嘿——');
    if (passed(CALL)) {
      this.calls++;
      const list = this.hands.filter((h) => h.there), h = list[this.calls % Math.max(1, list.length)];
      if (h) this.shout(h.npc, '哟！');
      const p = pl.pos; ctx.synth.drum(p.x + 2, p.y + 0.3, p.z - 1, 1, 0.14);
      net.tug = Math.max(net.tug, 0.55);
      ctx.audio.playAt('step_sand', this.laneX(0), p.y, HAUL.front - 1, 0.4, 3, 18); ctx.audio.playAt('creak', this.laneX(1), p.y + 0.9, HAUL.front, 0.28, 3, 20, 0.85 + 0.2 * Math.random());
    }
    // the fish feel the ground come up: the water over the bag begins to boil, one or the other leaps
    const m = net.mouth, left = 1 - net.hauled / net.whole;
    if (left < 0.55 && time > this.splashAt) {
      this.splashAt = time + (0.25 + 1.3 * left) * (0.6 + 0.8 * Math.random());
      const x = m.x + (Math.random() - 0.5) * 1.8, z = m.z + Math.random() * BAG, wl = ctx.world.waterAt(x, z, time);
      if (wl > ctx.world.terrainAt(x, z) + 0.06) {
        ctx.audio.playAt(Math.random() < 0.4 ? 'splash_mid' : 'splash_small', x, wl, z, 0.35, 5, 45);
        const f = this.catch.find((c) => c.cm < 45 && !this.leaping.some((l) => l.mesh === c.mesh));
        if (f && this.leaping.length < 3) this.leaping.push({ t: 0, x, z, mesh: f.mesh });
      }
    }
    if (net.hauled >= net.whole - 1e-3) this.ashore();
  }

  private ashore(): void {
    const { ctx } = this, pl = ctx.player;
    this.state = 'land'; this.t = 0; this.leaping = [];
    if (this.on) { this.on = false; pl.character.climbAt(null); if (pl.posing === 'n_haul') { if (pl.character.headless) pl.endPose(); else pl.startPose('cheer', { duration: 1.7 }); } }
    for (const h of this.hands) { h.npc.work = null; h.npc.character.climbAt(null); if (h.there) h.npc.cue = { clip: 'cheer' }; }
    const big = this.catch.reduce((a, b) => (b.cm > a.cm ? b : a)), st = ctx.store, old = st.get('haul.best');
    st.add('haul.times'); st.add('haul.fish', this.catch.length);
    if (big.cm > old) st.set('haul.best', big.cm);
    ctx.notify(`一网拉上来 ${this.catch.length} 条鱼，最大的是 ${big.cm} 厘米的${fishName(big.id)}${big.cm > old && old ? '，新纪录！' : ''}`);
    this.speak(this.caller, this.hits > 8 ? '好力气！这一网，沉！' : '上来喽！上来喽！');
    const m = this.net.mouth;
    ctx.audio.playAt('splash_mid', m.x, 0.3, m.z + 2, 0.6, 5, 45); ctx.audio.playAt('slide', m.x, 0.4, m.z, 0.5, 4, 30);
  }

  /** The net is unlaced and everybody sits down round it. */
  private spread(): void {
    this.state = 'sort'; this.t = 0; this.away = 0; this.crabAt = 0;
    const m = this.net.mouth, round: Record<string, [number, number]> = { qiuyi: [-1.75, 0.9], dapeng: [1.75, 1.0], agui: [1.85, 2.2], doudou: [-1.7, 2.3], yuer: [0.9, -1.55] };
    for (const h of this.hands) {
      const [x, z] = round[h.npc.def.id] ?? [2.4, 0];
      h.npc.cue = null;
      h.npc.invite({ spot: { x: m.x + x, z: m.z + z, yaw: Math.atan2(-x, 1.4 - z) }, act: h.npc.def.id === 'agui' ? 'look' : 'dig' });
    }
    this.caller?.invite({ spot: { x: m.x - 1.5, z: m.z - 1.7, yaw: 0.6 }, act: 'behind' });
  }

  // ------------------------------------------------------------------ the catch
  private model(id: string): THREE.Group {
    const free = this.pool.get(id)?.pop();
    if (free) { free.visible = true; return free; }
    const g = new THREE.Group(), f = held.fish(id); g.add(f);
    this.ctx.group.add(g);
    return g;
  }
  private put(c: Catch): void { if (c.back) return; c.back = true; c.mesh.visible = false; const l = this.pool.get(c.id) ?? []; l.push(c.mesh); this.pool.set(c.id, l); }

  /** What is in the net this time; more, and bigger, the better they pull together (added to on the way in). */
  private fill(): void {
    this.clear();
    const r = mulberry(1 + Math.floor(Math.random() * 1e9)), kinds = FISH.sea, n = 11 + Math.floor(r() * 4);
    this.catch = [];
    const pick = (): (typeof kinds)[number] => { let w = r() * kinds.reduce((s, k) => s + (k.id === 'tuna' ? 0.4 : k.weight), 0); for (const k of kinds) { w -= k.id === 'tuna' ? 0.4 : k.weight; if (w <= 0) return k; } return kinds[0]; };
    for (let i = 0; i < n; i++) {
      const k = pick(), cm = Math.round(k.min + (k.max - k.min) * r() ** 1.6);
      this.catch.push({ id: k.id, cm, mesh: this.model(k.id), t: 0, u: 0, turn: r() * Math.PI * 2, seed: r() * 100, state: 'net', clock: 0, from: new THREE.Vector3(), to: new THREE.Vector3() });
    }
    // always something for the basket and something to set free
    if (this.catch.filter((c) => c.cm >= KEEP).length < SHARE + 1) for (let i = 0; i < SHARE + 1; i++) { this.swap(this.catch[i], 'bream', 33 + Math.round(r() * 12)); }
    if (this.catch.filter((c) => c.cm < KEEP).length < 3) for (let i = 0; i < 3; i++) this.swap(this.catch[n - 1 - i], 'croaker', 14 + Math.round(r() * 10));
    // the big ones lie by the mouth, where one kneels
    this.catch.sort((a, b) => b.cm - a.cm);
    this.catch.forEach((c, i) => { c.t = 0.17 + 0.62 * (i / n) + 0.05 * (r() - 0.5); c.u = ((i * 0.618) % 1) * 1.5 - 0.75; c.mesh.scale.setScalar(held.fishScale(c.cm)); });
  }
  private swap(c: Catch, id: string, cm: number): void { this.put(c); c.id = id; c.cm = cm; c.mesh = this.model(id); c.back = false; }

  private left(what: 'big' | 'small'): Catch[] { return this.catch.filter((c) => c.state === 'net' && (what === 'big' ? c.cm >= KEEP : c.cm < KEEP)); }

  private sort(what: 'keep' | 'free', list: Catch[]): void {
    const pl = this.ctx.player, m = this.net.mouth, at = { x: m.x, y: this.ctx.world.terrainAt(m.x, m.z + 0.35), z: m.z + 0.35 }, step = what === 'keep' ? MOVE : 0.8;
    const n = Math.min(list.length, what === 'keep' ? SHARE : 6);
    this.job = { what, list };
    this.knees.start({
      at, yaw: 0, bow: [0.95, 0.5], eyes: pl.character.headless ? new THREE.Vector3(m.x, at.y + 0.1, at.z + (what === 'keep' ? 0.22 : 0.5)) : undefined, seconds: FIRST + n * step + 0.5, hint: what === 'keep' ? '大的装进鱼篓' : '小的放回海里，明年再见',
      hands: { R: (t, c) => this.reach(t, c, -1, step, n), L: (t, c) => this.reach(t, c, 1, step, n) },
      run: (t, was) => this.moving(t, was, step, n),
      done: () => this.sorted(),
    });
  }

  /** Where the hands are at `t`: down on the fish, over with it, back for the next. */
  private path(t: number, step: number, n: number, out: THREE.Vector3): { fish: Catch | null; k: number } {
    const job = this.job!, i = THREE.MathUtils.clamp(Math.floor((t - FIRST) / step), 0, n - 1), f = (t - FIRST - i * step) / step, c = job.list[i], next = job.list[Math.min(n - 1, i + 1)], m = this.net.mouth;
    this.lies(c, A);
    if (job.what === 'keep') B.set(m.x - 0.4, 0, m.z + 0.12); else B.set(m.x + 0.12 * Math.sin(i * 2), 0, m.z + 0.74);
    B.y = this.ctx.world.terrainAt(B.x, B.z) + 0.46;
    const k = f < 0 ? 0 : smooth(0.12, 0.62, f), back = i < n - 1 ? smooth(0.7, 1, f) : 0;
    out.lerpVectors(A, B, k); out.y += 0.22 * Math.sin(Math.PI * k);
    if (back > 0) { this.lies(next, C); out.lerp(C, back); out.y += 0.1 * Math.sin(Math.PI * back); }
    return { fish: f > 0.12 && f < 0.66 ? c : null, k };
  }
  private reach(t: number, c: { at: THREE.Vector3; into: THREE.Vector3; fingers: THREE.Vector3; curl: number; weight: number; fist: boolean }, s: 1 | -1, step: number, n: number): void {
    this.path(t, step, n, P);
    // from both sides under it, the thumbs on top
    c.fist = false; c.at.copy(P).addScaledVector(LEFT, s * 0.075); c.at.y += 0.02;
    c.into.copy(LEFT).multiplyScalar(-s).setY(0.25).normalize(); c.fingers.copy(AHEAD).setY(-0.45); c.curl = 0.4; c.weight = 1;
  }
  private moving(t: number, was: number, step: number, n: number): void {
    const job = this.job; if (!job) return;
    for (let i = 0; i < n; i++) { const go = FIRST + i * step; job.list[i].drawn = smooth(go - 1.1, go + 0.06, t); }
    const { fish } = this.path(t, step, n, P);
    for (let i = 0; i < n; i++) {
      const c = job.list[i], go = FIRST + (i + 0.12) * step, end = FIRST + (i + 0.64) * step;
      if (was < go && t >= go) { c.state = 'hand'; this.ctx.audio.playAt('slide', P.x, P.y, P.z, 0.25, 2, 12, 1.5); }
      if (c.state === 'hand' && c === fish) { c.mesh.position.copy(P); c.mesh.rotation.set(1.35 + 0.25 * Math.sin(t * 38 + i), 0.35 + 0.2 * Math.sin(t * 21), 0, 'YXZ'); this.centre(c); }
      if (was < end && t >= end) { if (job.what === 'keep') this.drop(c); else this.release(c, i); }
    }
  }
  private sorted(): void {
    const job = this.job; this.job = null;
    if (!job) return;
    for (const c of job.list) if (c.state === 'hand') { if (job.what === 'keep') this.drop(c); else this.release(c, 0); }
    if (job.what === 'keep') {
      const n = job.list.filter((c) => c.mine).length;
      if (n) this.ctx.notify(`${n} 条大鱼进了你的鱼篓（${this.pantry?.fish.length ?? 0}/${ROOM}），剩下的归大家`);
      // the others share out the rest
      this.left('big').forEach((c, i) => this.toss(c, 1, 0.3 + i * 0.45));
      this.speak(this.hands.find((h) => h.npc.def.id === 'dapeng')?.npc ?? null, '大的归锅里，小的归海里。');
    } else {
      this.left('small').forEach((c, i) => this.release(c, i, 0.25 + i * 0.35));      // the children help with those that are left
      if (job.list.length) this.ctx.store.add('haul.freed', job.list.length);
    }
  }
  private drop(c: Catch): void {
    c.mine = true; this.pantry?.put({ id: c.id, cm: c.cm });
    this.toss(c, 0, 0);
  }
  /** Through the air into a basket. */
  private toss(c: Catch, basket: number, after: number): void {
    if (c.state === 'hand') c.from.copy(c.mesh.position); else this.lies(c, c.from);
    c.state = 'away'; c.clock = -after;
    const m = this.net.mouth, x = m.x + BASKETS[basket][0], z = m.z + BASKETS[basket][1];
    c.to.set(x, this.ctx.world.terrainAt(x, z) + 0.2, z);
  }
  /** Over the wet sand into the shallow water, and off. */
  private release(c: Catch, i: number, after = 0): void {
    const m = this.net.mouth; c.state = 'away'; c.clock = -after;
    if (after) this.lies(c, c.from); else c.from.copy(c.mesh.position);
    let z = m.z + BAG + 0.6; while (z < m.z + 14 && this.ctx.world.terrainAt(m.x, z) > -0.12) z += 0.3;
    c.to.set(m.x + (((i * 0.618) % 1) - 0.5) * 3, -0.05, z + 0.4);
  }

  /** Where a fish lies in the bag; the net is drawn up so that those further off slide to the hands. */
  private lies(c: Catch, out: THREE.Vector3): THREE.Vector3 { const k = c.drawn ?? 0; return this.net.inside(THREE.MathUtils.lerp(c.t, 0.19, k), THREE.MathUtils.lerp(c.u, c.u * 0.3, k), out); }
  /** The model has its mouth at the origin: move it so that the middle of the fish is where its place is. */
  private centre(c: Catch): void { c.mesh.position.addScaledVector(A.set(1, 0, 0).applyQuaternion(c.mesh.quaternion), 0.45 * c.mesh.scale.x); }

  private fishes(dt: number, time: number): void {
    const { world, audio } = this.ctx, wetBag = this.net.far > HAUL.in + 5;
    for (const c of this.catch) {
      if (c.state === 'basket' || c.state === 'gone' || c.state === 'hand') continue;
      const o = c.mesh;
      if (c.state === 'net') {
        const leap = this.leaping.find((l) => l.mesh === o);
        if (leap) continue;
        o.visible = !wetBag || this.net.far < 24;
        const dry = 1 - smooth(HAUL.in + 0.5, HAUL.in + 5, this.net.far), tired = this.state === 'sort' ? Math.max(0.18, Math.exp(-this.t / 25)) : 1, beat = Math.max(0, Math.sin(time * 1.7 + c.seed) - 0.55) * 2.2 * tired;
        this.lies(c, o.position);
        const swim = 1 - dry, bed = o.position.y;
        o.position.y = bed + c.cm / 100 * 0.075 + 0.06 * beat * dry + swim * (0.12 + 0.1 * Math.sin(time * 2 + c.seed)) + 0.05 * (1 - this.net.open) * this.pile(c);
        o.position.x += swim * 0.2 * Math.sin(time * 1.6 + c.seed);
        o.rotation.set(dry * (1.42 + 0.3 * beat * Math.sin(time * 31)), c.turn + 0.22 * beat * Math.sin(time * 26 + 1) + swim * 0.5 * Math.sin(time * 1.3 + c.seed), dry * 0.18 * beat * Math.sin(time * 29), 'YXZ');
        this.centre(c);
      } else {
        c.clock += dt;
        if (c.clock < 0) continue;
        const sea = c.to.y < 0, long = sea ? 1.15 : 0.6, k = Math.min(1, c.clock / long), hops = sea ? 3 : 1;
        o.visible = true;
        o.position.lerpVectors(c.from, c.to, k);
        const g = world.terrainAt(o.position.x, o.position.z), arc = Math.abs(Math.sin(Math.PI * k * hops));
        o.position.y = sea ? Math.max(g, world.waterAt(o.position.x, o.position.z, time) - 0.08) + 0.06 + 0.26 * arc * (1 - 0.4 * k) : o.position.y + 0.7 * arc;
        const way = Math.atan2(-(c.to.z - c.from.z), c.to.x - c.from.x);
        o.rotation.set(0.5 * Math.sin(time * 30 + c.seed), way + 0.35 * Math.sin(time * 27 + c.seed), 0.5 * Math.cos(Math.PI * k * hops), 'YXZ');
        this.centre(c);
        if (k >= 1 && !sea) {          // it stands head down in the basket
          c.state = 'basket'; if (c.mine) this.put(c);
          audio.playAt('bag', c.to.x, c.to.y, c.to.z, 0.35, 3, 20);
          o.position.set(c.to.x + 0.09 * Math.sin(c.seed), c.to.y + 0.02, c.to.z + 0.09 * Math.cos(c.seed)); o.rotation.set(c.seed, c.seed * 3, -1.25, 'YXZ');
        } else if (k >= 1) { c.state = 'gone'; this.put(c); audio.playAt('splash_small', c.to.x, 0, c.to.z, 0.5, 4, 35); }
      }
    }
    // those that leap over the floats on the way in
    for (const l of [...this.leaping]) {
      l.t += dt / 0.85;
      const y = Math.max(-0.4, world.waterAt(l.x, l.z, time)), d = Math.sin(l.x * 7) > 0 ? 1 : -1;
      l.mesh.visible = true;
      l.mesh.position.set(l.x + d * (l.t - 0.5) * 1.1, y - 0.15 + 0.85 * 4 * l.t * (1 - l.t), l.z + 0.2 * l.t);
      l.mesh.rotation.set(0.6 * Math.sin(time * 28), d > 0 ? 0 : Math.PI, 1.1 * Math.cos(Math.PI * l.t), 'YXZ');
      if (l.t >= 1) { this.leaping.splice(this.leaping.indexOf(l), 1); audio.playAt('splash_small', l.x, y, l.z, 0.45, 5, 45); }
    }
  }
  private pile(c: Catch): number { return (Math.sin(c.seed * 9) + 1) * 0.9 * this.net.load; }

  /** One guest that nobody wanted in the net walks off by itself, sideways, claws up. */
  private scuttle(dt: number, time: number): void {
    if (this.crabAt < 0) { for (const im of this.crab) im.visible = false; return; }
    this.crabAt += dt;
    const t = this.crabAt, m = this.net.mouth, go = Math.max(0, t - 2.2), walk = Math.min(go, 1.6) + Math.max(0, go - 3), x = m.x + 0.5 + walk * 0.42, z = m.z + 1.2 + walk * 0.72, y = this.ctx.world.terrainAt(x, z);
    const moving = go > 0 && (go < 1.6 || go > 3), on = y > -0.35;
    for (const im of this.crab) { im.visible = on; im.setMatrixAt(0, M.compose(A.set(x, y + 0.03 + (moving ? 0.008 * Math.abs(Math.sin(time * 22)) : 0), z), Q.setFromEuler(E.set(moving ? 0 : -0.18, -0.52 + (moving ? 0.08 * Math.sin(time * 17) : 0.4 * Math.sin(go)), 0)), C.setScalar(0.85))); im.instanceMatrix.needsUpdate = true; }
    if (!on) this.crabAt = -1;
  }

  // ------------------------------------------------------------------ afterwards
  private home(): void {
    for (const n of [...this.hands.map((h) => h.npc), ...(this.caller ? [this.caller] : [])]) { n.cue = null; n.work = null; n.character.climbAt(null); this.walkers.push(n); }
    this.hands = []; this.caller = null;
  }
  /** They go back to what they were at; those from far away only once nobody looks. */
  private dismiss(): void {
    const c = this.ctx.camera, at = c.position;
    for (const n of [...this.walkers]) {
      const local = n.def.id === 'chenbo' || n.def.id === 'qiuyi';
      A.copy(n.pos).setY(n.pos.y + 1).project(c);
      const seen = A.z < 1 && Math.abs(A.x) < 1.1 && Math.abs(A.y) < 1.2, far = Math.hypot(n.pos.x - at.x, n.pos.z - at.z);
      if (!local && far < 90 && (seen || far < 14)) continue;
      n.invite(null);
      if (!local) n.warp(this.ctx.hour());
      this.walkers.splice(this.walkers.indexOf(n), 1);
    }
  }

  private speak(n: Npc | null, line: string): void { if (n && this.crew) this.crew.call(n, line, 2.6); }
  private shout(n: Npc | null, line: string): void { if (n && this.crew) this.crew.call(n, line, 0.7, 1); }

  update(dt: number, time: number): void {
    const { ctx, net } = this, pl = ctx.player, cam = ctx.camera.position, d = Math.hypot(cam.x - HAUL.x, cam.z - 305), was = this.t;
    this.near = d < 190;
    this.t += dt;
    this.knees.update(dt);
    if (this.walkers.length) this.dismiss();
    const s = this.state;
    if (s === 'horn') {
      if (pl.posing !== 'idle') { this.state = 'out'; this.hang(); }
      else {
        if (was < HORN.blow && this.t >= HORN.blow) { ctx.audio.playAt('foghorn', pl.pos.x, pl.pos.y + 1.6, pl.pos.z + 0.3, 0.55, 6, 200, 1.9); this.call(); }
        if (this.t >= HORN.end) { pl.endPose(); this.hang(); this.state = 'gather'; this.t = 0; ctx.notify('海螺响了，大家往这边来了。左边那条绳子的最前头，是留给你的'); }
      }
    }
    if (s === 'gather' || s === 'haul') {
      for (const h of this.hands) {
        const n = h.npc;
        if (!h.there && n.mode === 'stay' && Math.hypot(n.pos.x - h.x, n.pos.z - h.z) < 0.5) { h.there = true; if (s === 'gather' && h.at === 0) this.speak(n, '来了来了！绳子给我！'); }
        if (h.there && s === 'haul' && !n.work) {
          n.cue = { clip: 'n_haul' };
          const size = n.height / 1.75;
          n.work = (ch) => { this.grip(ch, h.side, h.x, h.z, size, 'L', h.body); this.grip(ch, h.side, h.x, h.z, size, 'R', h.body); };
        }
        if (n.work) n.character.climbAt(wrap(this.round));
      }
      net.lift += ((s === 'haul' || this.on ? 1 : 0) - net.lift) * (1 - Math.exp(-dt * 4));
      if (this.on && pl.posing !== 'n_haul') { this.on = false; }
      if (s === 'gather' && this.on && this.ready) this.begin();
      // nobody took the rope: they pull it in without the player; and if the player has left, they do not keep at it before nobody
      if (s === 'gather' && !this.on && this.ready && this.t > 45 && this.hands.length > 0) this.begin();
      if (d > 150) this.fold();
    }
    if (this.state === 'haul') this.pulling(dt, time);
    if (this.on) {
      // the clip keeps step with the hands of the others
      const lag = wrap(this.round - pl.character.climbPhase + 0.5) - 0.5, goal = this.state === 'haul' ? THREE.MathUtils.clamp(lag / Math.max(dt, 1e-3), -1, 3) : 0;
      pl.poseSpeed = goal;
      for (const h of ['L', 'R'] as const) this.grip(pl.character, 0, pl.pos.x, pl.pos.z, pl.character.height / 1.75, h, smooth(0.05, 0.4, net.lift));
    }
    if (s === 'land') { net.load = 1; if (this.t > 2) { net.open = smooth(2, 3.4, this.t); if (this.t > 3.4) this.spread(); } if (this.t > 1.7) for (const h of this.hands) if (h.npc.cue) h.npc.cue = null; }
    if (s === 'sort') {
      net.lift = Math.max(0, net.lift - dt * 1.5);
      const p = pl.pos; this.away = Math.hypot(p.x - HAUL.x, p.z - 309) > 14 ? this.away + dt : 0;
      const gone = !this.catch.some((c) => c.state === 'net' || c.state === 'away' || c.state === 'hand');
      if (!gone && this.away > 6 && !this.knees.busy && !this.catch.some((c) => c.state === 'away')) { this.left('big').forEach((c, i) => this.toss(c, 1, i * 0.4)); this.left('small').forEach((c, i) => this.release(c, i, 0.2 + i * 0.35)); }
      if (gone) { if (!this.said) { this.said = this.t; const small = this.hands.find((h) => h.npc.def.id === 'yuer'); this.speak(small?.npc ?? null, '拜拜小鱼，快点长大！'); } if (this.t > this.said + 5) { this.said = 0; this.home(); this.state = 'over'; this.t = 0; } }
    }
    if ((s === 'sort' || s === 'land') && d > 150) this.fold();
    if (this.state === 'over') {
      // the net is folded into the boat and taken out again, each while nobody looks this way
      const away = d > 70 || (d > 24 && !this.looks());
      if (net.group.visible && this.near && this.t > 8 && !this.folding && away) { this.folding = true; this.clear(); }
      if (this.t > 240 && away && d > 45) { this.state = 'out'; this.folding = false; net.cast(); this.t = 0; }
    }
    const show = this.near && !this.folding;
    if (show) this.fishes(dt, time);
    this.scuttle(dt, time);
    net.update(dt, time, show, this.state !== 'out');
    net.folded.visible = this.near && this.folding;
    const close = d < 90; this.conch.visible = d < 60; for (const im of this.baskets) im.visible = close;
  }
  private folding = false;
  private clear(): void { for (const c of this.catch) this.put(c); this.catch = []; }
  private looks(): boolean { A.set(HAUL.x, 1, 306).project(this.ctx.camera); return A.z < 1 && Math.abs(A.x) < 1.5 && Math.abs(A.y) < 1.6; }
  /** The player has gone off in the middle of it. */
  private fold(): void { this.home(); this.clear(); this.leaping = []; this.on = false; this.state = 'over'; this.t = 0; this.folding = true; }
}
