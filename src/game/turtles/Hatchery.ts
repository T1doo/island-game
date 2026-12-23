import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import { into, NESTS, out, PEN, SHORE, TABLE, WALK, YAW } from '../../world/turtles/plan';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx } from '../play/kit';
import type { Baby, Hatchlings } from './Hatchlings';
import { AHEAD, Knees, LEFT, UP } from './kneel';
import type { Mother } from './Mother';
import { Pit } from './Pit';

/** Days until a clutch hatches; how many nests the wardens keep filled by themselves; the day is stored with this added, so that 0 is none. */
const READY = 2, KEPT = 7, PLUS = 10;
const FLAGS = [0xf3ead2, 0xe8b23c, 0xd8482f];
/** Moving a handful from one place to another: when it begins, how long one takes, how many. */
const FIRST = 0.75, TURN = 1.15, TURNS = 3;
/** The rim of the basket from its middle, and its height. */
const RIM = 0.262, HIGH = 0.075;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), H = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');

export const hatching = (h: number): boolean => h >= 16.6 || h < 8;
type Load = 'none' | 'empty' | 'eggs' | 'babies';
interface Nest { x: number; y: number; z: number; age: number; babies: Baby[]; count: number; woke: number }

/** The hatchery and the flat basket: clutches are taken from the mother and buried here, hatchlings are lifted out and carried down to the sand. */
export class Hatchery {
  load: Load = 'none';
  readonly nests: Nest[];
  private tray: THREE.Group; private eggs: THREE.Group; private handful: THREE.Group; private hole = new Pit(0.62); private set: THREE.Group = new THREE.Group();
  private rings: THREE.InstancedMesh[]; private flags: THREE.InstancedMesh[];
  private carried: Baby[] = []; private from = -1;
  private lift = 0; private day = -1; private down: THREE.Vector3 | null = null; private tilt = 0;
  private table: { x: number; y: number; z: number };
  private grow = { nest: -1, k: 1 };

  constructor(private ctx: PlayCtx, private babies: Hatchlings, private mother: Mother, private knees: Knees, private today: () => number, group: THREE.Group) {
    const { world, models } = ctx, [tx, tz] = out(TABLE.u - 0.24, TABLE.w);
    this.table = { x: tx, y: WALK.y - 0.15 + 0.754 + 0.072, z: tz };
    this.nests = NESTS.map(([u, w], i) => { const [x, z] = out(u, w); return { x, y: world.terrainAt(x, z), z, age: -1, babies: [], count: 10 + ((i * 7 + 3) % 5), woke: 0 }; });
    this.tray = models.spawn('turtleTray'); this.eggs = models.spawn('turtleEggs'); this.handful = models.spawn('turtleEggs');
    this.eggs.visible = this.handful.visible = false; this.handful.scale.setScalar(0.5);
    this.rings = models.spawnMany('turtleRing', NESTS.length); this.flags = models.spawnMany('turtleFlag', NESTS.length);
    this.set.add(...this.rings, ...this.flags);
    this.tray.rotation.order = 'YXZ';
    group.add(this.tray, this.eggs, this.handful, this.hole.mesh, this.set);
    this.rest(); this.tend();
  }

  get ready(): number { return this.nests.filter((n) => n.age >= READY).length; }
  get filled(): number { return this.nests.filter((n) => n.age >= 0).length; }
  get carrying(): boolean { return this.load !== 'none'; }

  private key(i: number): string { return `turtle.nest${i}`; }

  /** What the wardens do overnight: new clutches from the beach into free places, and always one that is about to hatch. */
  private tend(): void {
    const { store } = this.ctx, day = this.today(), last = store.get('turtle.tended') - PLUS, put = (i: number, age: number) => store.set(this.key(i), day - age + PLUS);
    this.day = day;
    if (last < -5) { for (const [i, age] of [[1, 2], [6, 2], [4, 1], [2, 1], [11, 0], [9, 1]]) put(i, age); } else if (day !== last) {
      const free = () => NESTS.findIndex((_, k) => !store.get(this.key((k * 5) % NESTS.length)));
      for (const [i] of NESTS.entries()) { const v = store.get(this.key(i)); if (v && day - (v - PLUS) >= READY + 2) store.set(this.key(i), 0); }
      for (let k = Math.min(3, day - last); k > 0; k--) { const f = free(), n = NESTS.filter((_, i) => store.get(this.key(i))).length; if (f >= 0 && n < KEPT) put((f * 5) % NESTS.length, k - 1); }
      const ages = NESTS.map((_, i) => { const v = store.get(this.key(i)); return v ? day - (v - PLUS) : -1; });
      if (!ages.some((a) => a >= READY)) { let i = ages.indexOf(Math.max(...ages)); if (ages[i] < 0) i = 6; put(i, READY); }
    }
    store.set('turtle.tended', day + PLUS);
    this.read();
  }
  private read(): void {
    this.nests.forEach((n, i) => {
      const v = this.ctx.store.get(this.key(i));
      n.age = v ? Math.max(0, this.day - (v - PLUS)) : -1;
      if (n.age < READY && n.babies.length && this.from !== i) { for (const b of n.babies) b.mode = 'off'; n.babies = []; }
    });
    this.dress();
  }
  private dress(): void {
    const color = new THREE.Color();
    this.nests.forEach((n, i) => {
      const k = n.age < 0 ? 0 : this.grow.nest === i ? Math.max(0.001, this.grow.k) : 1;
      for (const m of this.rings) m.setMatrixAt(i, M.compose(A.set(n.x, n.y - 0.2 * (1 - k), n.z), Q.setFromAxisAngle(UP, i * 1.3), S.setScalar(k ? 1 : 0)));
      for (const m of this.flags) {
        m.setMatrixAt(i, M.compose(A.set(n.x, n.y - 0.7 * (1 - k), n.z).add(B.set(0.4 * Math.cos(YAW + 2.4), 0, -0.4 * Math.sin(YAW + 2.4))), Q.setFromAxisAngle(UP, YAW + 0.4 + ((i * 7) % 5) * 0.16), S.setScalar(k ? 1 : 0)));
        if (m.userData.tinted) m.setColorAt(i, color.setHex(FLAGS[Math.min(2, Math.max(0, n.age))]));
      }
    });
    for (const m of [...this.rings, ...this.flags]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
  }
  /** The basket back on the table. */
  private rest(): void { this.load = 'none'; this.down = null; this.tray.position.set(this.table.x, this.table.y, this.table.z); this.tray.rotation.set(0, YAW, 0); this.eggs.visible = this.handful.visible = false; }

  // ------------------------------------------------------------------ what can be done
  offer(): Offer | null {
    const p = this.ctx.player.pos, [u, w] = into(p.x, p.z), t = Math.hypot(p.x - this.table.x, p.z - this.table.z);
    if (this.load === 'none' && t < 1.35) return { text: '拿一只竹盘', at: { x: this.table.x, y: this.table.y + 0.05, z: this.table.z }, act: () => this.take() };
    if (this.load === 'empty' && t < 1.35) return { text: '把竹盘放回去', at: null, act: () => { this.rest(); this.ctx.audio.playAt('bag', this.table.x, this.table.y, this.table.z, 0.3, 3, 18, 1.2); } };
    // the mother: from behind, while she lays
    if (this.mother.laying && !this.mother.taken) {
      const h = this.mother.hole, d = Math.hypot(h.x - p.x, h.z - p.z), behind = (p.x - this.mother.x) * Math.sin(this.mother.yaw) + (p.z - this.mother.z) * Math.cos(this.mother.yaw) < 0;
      if (d < 1.7 && behind) {
        if (this.load === 'empty') return { text: '跪下来，接住龟蛋', at: null, act: () => this.collect() };
        if (this.load === 'none') return { text: '看她下蛋', at: null, act: () => this.ctx.notify('乒乓球一样的蛋，一颗接一颗。孵化场门口的桌上有竹盘，拿来就能把蛋接走') };
      }
    }
    if (u > PEN.u0 && u < PEN.u1 && w > PEN.w0 && w < PEN.w1) {
      let best: Nest | null = null, d = 1.45;
      for (const n of this.nests) { const r = Math.hypot(n.x - p.x, n.z - p.z); if (r < d && (this.load === 'eggs' ? n.age < 0 : n.age >= 0)) { d = r; best = n; } }
      if (best) {
        const n = best;
        if (this.load === 'eggs') return { text: '把龟蛋埋在这里', at: null, act: () => this.bury(n) };
        if (n.babies.length && this.load === 'empty') return { text: '把小海龟捧进竹盘', at: null, act: () => this.scoop(n) };
        if (this.load === 'babies') return null;
        return { text: n.babies.length ? '看看出壳的小海龟' : '看看这一窝', at: null, act: () => this.ctx.notify(n.babies.length ? '它们急着去大海。去门口桌上拿只竹盘来接它们' : n.age >= READY ? '沙面塌下去一点，太阳快下山时就要出壳了' : n.age === READY - 1 ? '蛋在沙子里睡得很暖和，明天傍晚出壳' : '刚埋下的蛋，再过两天出壳') };
      }
    }
    if (this.load === 'babies') {
      const y = this.ctx.world.terrainAt(p.x, p.z);
      if (w > 5 && w < SHORE - 1 && y > 0.12 && Math.abs(p.y - y) < 0.3) return { text: '让小海龟自己爬向大海', at: null, act: () => this.release() };
    }
    return null;
  }

  private take(): void {
    this.load = 'empty'; this.lift = 0;
    this.ctx.player.yaw = Math.atan2(this.table.x - this.ctx.player.pos.x, this.table.z - this.ctx.player.pos.z);
    this.ctx.audio.playAt('bag', this.table.x, this.table.y, this.table.z, 0.35, 3, 18, 1.2);
    const out_ = this.nests.some((n) => n.babies.length);
    this.ctx.notify(out_ ? '插小红旗的那几窝出壳了，去把小海龟捧进竹盘' : this.ready ? '插小红旗的那几窝，太阳快下山时出壳' : '夜里有海龟上岸下蛋时，用它来接蛋');
  }

  /** Both hands together, hollow, under what they carry: at H. `free`: how far they are opened. */
  private cup(s: 1 | -1, c: Contact, open: number): void {
    c.fist = false; c.at.copy(H).addScaledVector(LEFT, s * (0.052 + 0.05 * open)).addScaledVector(AHEAD, -0.02); c.into.copy(UP).addScaledVector(LEFT, -s * (0.55 - 0.3 * open)).normalize();
    c.fingers.copy(AHEAD).addScaledVector(LEFT, -s * 0.35); c.curl = 0.42 - 0.25 * open; c.weight = 1;
  }
  /** The way of the hands between `a` and `b`, there full and back empty. Returns how far along it is: 0 at a, 1 at b. */
  private carryOver(t: number, a: THREE.Vector3, b: THREE.Vector3): { k: number; turn: number; full: boolean } {
    const q = (t - FIRST) / TURN, turn = Math.min(TURNS - 1, Math.max(0, Math.floor(q))), f = q < 0 ? 0 : q >= TURNS ? 1 : q - turn;
    const k = q >= TURNS ? 1 : f < 0.62 ? smooth(0.2, 0.58, f) : turn === TURNS - 1 ? 1 : 1 - smooth(0.7, 0.98, f);
    H.lerpVectors(a, b, k); H.y += 0.27 * Math.sin(Math.PI * k);
    return { k, turn, full: q >= 0 && q < TURNS && f > 0.12 && f < 0.6 };
  }

  /** Where the basket stands beside the work: at the left hand. */
  private beside(at: { x: number; y: number; z: number }): THREE.Vector3 {
    const x = at.x + LEFT.x * 0.62 - AHEAD.x * 0.14, z = at.z + LEFT.z * 0.62 - AHEAD.z * 0.14;
    return new THREE.Vector3(x, this.ctx.world.terrainAt(x, z) + 0.005, z);
  }

  /** The empty basket is put down for a moment, beside what the hands are needed for. */
  aside(at: { x: number; y: number; z: number } | null): void {
    if (this.load !== 'empty') return;
    if (!at) { this.down = null; this.lift = 0; } else this.down ??= this.beside(at);
  }

  private collect(): void {
    const h = this.mother.hole, { notify, audio, store } = this.ctx;
    this.mother.hold(true);
    let spot: THREE.Vector3 | null = null, was_ = -1;
    const a = new THREE.Vector3(h.x, h.y + 0.02, h.z), hand = (s: 1 | -1) => (t: number, c: Contact) => { if (!spot) return false; const m = this.carryOver(t, a, B.copy(spot).addScaledVector(UP, 0.1)); this.cup(s, c, m.full ? 0 : 0.6); return true; };
    this.knees.start({ at: h, yaw: this.mother.yaw, seconds: FIRST + TURN * TURNS + 0.7, hint: '蛋软软的，一捧一捧放进竹盘…', hands: { R: hand(-1), L: hand(1) }, far: 0.6,
      run: (t) => {
        spot ??= this.beside(h); this.down = spot;
        const m = this.carryOver(t, a, B.copy(spot).addScaledVector(UP, 0.1)), n = m.turn + (m.k > 0.9 && !m.full ? 1 : 0);
        this.handful.visible = m.full; this.handful.position.copy(H).addScaledVector(UP, 0.012);
        if (n !== was_) { was_ = n; if (n) audio.playAt('bag', spot.x, spot.y, spot.z, 0.2, 2, 12, 1.5); }
        this.eggs.visible = n > 0; this.eggs.scale.set(0.7 + 0.1 * n, 0.4 + 0.2 * n, 0.7 + 0.1 * n);
      },
      done: (ok) => {
        this.down = null; this.handful.visible = false; this.mother.hold(false);
        if (!ok) { this.eggs.visible = false; return; }
        this.load = 'eggs'; this.lift = 0; this.mother.taken = true; this.eggs.scale.setScalar(1);
        const k = 90 + Math.floor(Math.random() * 40);
        notify(store.get('turtle.buried') ? `接住了 ${k} 颗蛋，快送到孵化场埋好` : `接住了 ${k} 颗蛋！端平走到孵化场，找一个没插旗的空位埋好`);
      } });
  }

  private bury(n: Nest): void {
    const { audio, world } = this.ctx, i = this.nests.indexOf(n), COVER = 3.9, a = new THREE.Vector3(n.x, n.y - 0.03, n.z);
    let spot: THREE.Vector3 | null = null;
    const hand = (s: 1 | -1) => (t: number, c: Contact) => {
      if (!spot) return false;
      if (t < 2.1) {         // digging: in turns, towards the knees
        const f = Math.sin(t * 7 + (s > 0 ? 0 : Math.PI));
        c.fist = false; c.at.copy(a).addScaledVector(LEFT, s * 0.085).addScaledVector(AHEAD, 0.08 * f).addScaledVector(UP, 0.05 + 0.07 * Math.max(0, Math.cos(t * 7 + (s > 0 ? 0 : Math.PI)))); c.into.copy(AHEAD).multiplyScalar(-0.7).addScaledVector(UP, -0.7).normalize(); c.fingers.copy(AHEAD).multiplyScalar(0.4).addScaledVector(UP, -1); c.curl = 0.5; c.weight = 1;
      } else if (t < COVER) { H.copy(this.handful.position); this.cup(s, c, t < 2.5 || t > COVER - 0.35 ? 0.7 : 0); } else {
        const b = Math.max(0, Math.sin((t - COVER) * 7.6 + (s > 0 ? 0 : Math.PI)));
        c.fist = false; c.at.set(n.x, n.y + 0.04 + 0.07 * b, n.z).addScaledVector(LEFT, s * (0.12 + 0.03 * Math.sin((t - COVER) * 2))).addScaledVector(AHEAD, -0.04); c.into.copy(UP).multiplyScalar(-1).addScaledVector(LEFT, -s * 0.2).normalize(); c.fingers.copy(AHEAD).addScaledVector(LEFT, -s * 0.4); c.curl = 0.12; c.weight = 1;
      }
      return true;
    };
    this.knees.start({ at: n, seconds: 6.6, hint: '挖个深坑，把蛋放进去，再用沙子盖好…', hands: { R: hand(-1), L: hand(1) },
      run: (t, was) => {
        spot ??= this.beside(n); this.down = spot;
        this.hole.at(n.x, n.y, n.z, smooth(0.6, 2, t) * (1 - smooth(COVER + 0.3, COVER + 1.4, t)));
        const k = smooth(2.35, COVER - 0.45, t);
        this.handful.visible = t > 2.1 && t < COVER + 0.7; this.handful.scale.setScalar(0.58);
        this.handful.position.copy(B.copy(spot).addScaledVector(UP, 0.05)).lerp(A.set(n.x, n.y - 0.05, n.z), k); this.handful.position.y += 0.24 * Math.sin(Math.PI * k) - 0.14 * smooth(COVER - 0.2, COVER + 0.6, t);
        this.eggs.visible = t < 2.2;
        for (const q of [0.9, 1.35, 1.8]) if (was < q && t >= q) audio.playAt('step_sand', n.x, n.y, n.z, 0.5, 3, 18, 0.9);
        for (const q of [COVER + 0.4, COVER + 0.85, COVER + 1.3, COVER + 1.75]) if (was < q && t >= q) audio.playAt('step_sand', n.x, n.y, n.z, 0.4, 3, 18, 0.75);
        if (was < 5.2 && t >= 5.2) { this.ctx.store.set(this.key(i), this.day + PLUS); this.grow = { nest: i, k: 0 }; this.load = 'empty'; this.read(); audio.playAt('twig', n.x, n.y, n.z, 0.35, 3, 16, 1.2); }
        if (t >= 5.2) { this.grow.k = smooth(5.2, 6.1, t); this.dress(); }
      },
      done: (ok) => {
        this.down = null; this.handful.visible = this.hole.mesh.visible = false; this.handful.scale.setScalar(0.5); this.grow.nest = -1; this.lift = 0; this.dress();
        if (this.load === 'eggs') this.eggs.visible = true;
        if (ok) { const c = this.ctx.store.add('turtle.buried'); this.ctx.notify(c === 1 ? '埋好了，插上了小白旗。过两天的傍晚来接它们出壳吧' : `埋好了，这是你救下的第 ${c} 窝蛋`); }
      } });
    void world;
  }

  private scoop(n: Nest): void {
    const i = this.nests.indexOf(n), a = new THREE.Vector3(n.x, n.y + 0.055, n.z);
    while (n.babies.length < n.count) { const b = this.babies.hatch(i); if (!b) break; this.seat(b, n.babies.length); n.babies.push(b); }
    const list = [...n.babies], per = Math.ceil(list.length / TURNS);
    let spot: THREE.Vector3 | null = null;
    const over = () => B.copy(spot!).addScaledVector(UP, 0.12), hand = (s: 1 | -1) => (t: number, c: Contact) => { if (!spot) return false; const m = this.carryOver(t, a, over()); this.cup(s, c, m.full ? 0 : 0.6); return true; };
    this.knees.start({ at: n, seconds: FIRST + TURN * TURNS + 0.6, hint: '一捧一捧，轻轻的…', hands: { R: hand(-1), L: hand(1) },
      run: (t, was) => {
        spot ??= this.beside(n); this.down = spot; this.from = i;
        const m = this.carryOver(t, a, over());
        list.forEach((b, k) => {
          const g = Math.floor(k / per);
          if (n.babies.includes(b) && (m.turn > g || (m.turn === g && m.full))) {
            if (m.turn === g && m.full) { const q = k * 2.4; b.x = H.x + 0.035 * Math.cos(q); b.z = H.z + 0.045 * Math.sin(q); b.y = H.y + 0.012 + 0.014 * (k % 3); b.row = 1; b.stroke += 0.25; b.t = -1; } else { n.babies.splice(n.babies.indexOf(b), 1); this.carried.push(b); }
          } else if (n.babies.includes(b) && m.turn === g && b.t === -1) { b.t = 0; n.babies.splice(n.babies.indexOf(b), 1); this.carried.push(b); }
        });
        for (let g = 0; g < TURNS; g++) { const q = FIRST + TURN * (g + 0.6); if (was < q && t >= q) this.ctx.audio.playAt('step_sand', spot.x, spot.y, spot.z, 0.25, 2, 12, 1.5); }
      },
      done: (ok) => {
        for (const b of n.babies.splice(0)) if (ok) this.carried.push(b); else b.mode = 'off';
        this.down = null; this.lift = 0;
        if (!this.carried.length) { this.from = -1; return; }
        this.load = 'babies';
        this.ctx.notify(this.ctx.store.get('turtle.sent') ? `${this.carried.length} 只小海龟，端到沙滩上放它们走吧` : `${this.carried.length} 只小海龟！端到海边的沙滩上，在离水几步远的地方放下，让它们自己爬过去`);
      } });
  }

  private release(): void {
    const { player: pl, world, store } = this.ctx, x = pl.pos.x + Math.sin(YAW) * 0.62, z = pl.pos.z + Math.cos(YAW) * 0.62, y = world.terrainAt(x, z), first = !store.get('turtle.sent'), n = this.carried.length, step = 0.2;
    let gone = 0;
    const hand = (s: 1 | -1) => (_t: number, c: Contact) => {
      // on the two sides of the rim, which is a little lower towards the sea
      c.fist = false; c.at.copy(this.tray.position).addScaledVector(LEFT, s * (RIM + 0.016)).addScaledVector(AHEAD, -0.05).addScaledVector(UP, HIGH * 0.75 + 0.05 * this.tilt); c.into.copy(LEFT).multiplyScalar(-s).addScaledVector(UP, 0.15).normalize(); c.fingers.copy(AHEAD).addScaledVector(UP, -0.35); c.curl = 0.14; c.weight = 1;
      return true;
    };
    this.knees.start({ at: { x, y, z }, yaw: YAW, seconds: 1.3 + n * step + 1.1, hint: '大海就在前面，去吧…', hands: { R: hand(-1), L: hand(1) },
      run: (t) => {
        this.down = A.set(x, y + 0.01, z).clone(); this.tilt = 0.24 * smooth(0.6, 1.1, t);
        while (gone < n && t > 1.2 + gone * step) {
          const b = this.carried.shift();
          if (!b) break;
          const side = ((gone * 5) % 7 - 3) / 3;
          b.x = x + Math.sin(YAW) * 0.29 + Math.cos(YAW) * side * 0.12; b.z = z + Math.cos(YAW) * 0.29 - Math.sin(YAW) * side * 0.12; b.yaw = YAW + side * 0.5; b.bias = side * 0.35 + (Math.random() - 0.5) * 0.5;
          this.babies.free(b);
          // one or two will need a hand on the way
          if (first ? gone === 3 : Math.random() < 0.13) b.trod = -(1.2 + Math.random() * 1.6);
          gone++;
        }
      },
      done: () => {
        this.down = null; this.tilt = 0; this.lift = 0;
        for (const b of this.carried.splice(0)) { b.x = x + (Math.random() - 0.5) * 0.4; b.z = z + (Math.random() - 0.5) * 0.4; this.babies.free(b); }
        this.load = 'empty';
        if (this.from >= 0) { store.set(this.key(this.from), 0); this.from = -1; this.read(); }
      } });
  }

  // ------------------------------------------------------------------ every frame
  /** One of the crowd in a nest: k-th place, half in the sand. */
  private seat(b: Baby, k: number): void { const n = this.nests[b.nest], a = k * 2.4 + b.nest, r = 0.23 * Math.sqrt((k + 0.4) / 14); b.bias = a; b.trod = r; b.x = n.x + Math.cos(a) * r; b.z = n.z + Math.sin(a) * r; b.y = n.y - 0.07; b.yaw = a; }

  update(dt: number, near: number): void {
    const { player: pl, hour } = this.ctx;
    if (this.day !== this.today() && !this.knees.busy) this.tend();
    this.set.visible = this.tray.visible = near < 110;
    // the ones that are due come up through the sand
    const now = hatching(hour()) && near < 60;
    this.nests.forEach((n, i) => {
      if (now && n.age >= READY && this.from !== i) {
        n.woke += dt;
        if (n.babies.length < Math.min(8, n.count) && n.woke > n.babies.length * 0.7) { const b = this.babies.hatch(i); if (b) { this.seat(b, n.babies.length); n.babies.push(b); } }
      } else if (n.babies.length && !this.knees.busy && this.from !== i) { for (const b of n.babies.splice(0)) b.mode = 'off'; n.woke = 0; }
      for (const b of n.babies) {
        if (b.t === -1) continue;
        b.t += dt; b.stroke += dt * (4 + 5 * b.row); b.row = 0.35 + 0.5 * Math.max(0, Math.sin(b.t * 1.3 + b.bias)); b.head = 0.5 * Math.sin(b.t * 1.1 + b.bias * 3);
        const a = b.bias + 0.12 * Math.sin(b.t * 0.5 + b.bias), r = b.trod + 0.02 * Math.sin(b.t * 0.8);
        b.x = n.x + Math.cos(a) * r; b.z = n.z + Math.sin(a) * r; b.yaw += dt * 0.5 * Math.sin(b.t * 0.6 + b.bias * 5); b.y = n.y + 0.008 - 0.075 * (1 - smooth(0, 3.5, b.t)) + 0.012 * (b.trod < 0.12 ? 1 : 0); b.tilt = -0.25 * (1 - smooth(1.5, 4.5, b.t));
      }
    });
    if (this.load === 'none') return;
    const ch = pl.character, k = ch.height / 1.7, root = ch.root, busy = this.knees.busy;
    if (!busy) {
      const far = Math.hypot(pl.pos.x - this.table.x, pl.pos.z - this.table.z) > 78;
      if (far || (pl.state !== 'ground' && pl.state !== 'air')) { this.drop(); return; }
    }
    this.lift = Math.min(1, this.lift + dt * 1.8);
    if (this.down && this.knees.down) {
      const q = 1 - Math.exp(-dt * 9);
      this.tray.position.lerp(this.down, q); Q.setFromEuler(E.set(this.tilt, pl.yaw, 0)); this.tray.quaternion.slerp(Q, q);
    } else {
      root.updateWorldMatrix(true, false);
      const bob = 0.01 * Math.sin((ch.gaitPhase || 0) * Math.PI * 4);
      root.localToWorld(ch.headless ? A.set(0, (1.1 + bob) * k, 0.52 * k) : A.set(0, (0.99 + bob) * k, 0.38 * k));
      const u = smooth(0, 1, this.lift);
      this.tray.position.lerp(A, this.lift < 1 ? 1 - (1 - u) ** (dt * 14) : 1);
      this.tray.quaternion.slerp(root.quaternion, this.lift < 1 ? Math.min(1, dt * 9) : 1);
      AHEAD.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)); LEFT.set(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw));
      for (const s of ['L', 'R'] as const) {
        const e = s === 'L' ? 1 : -1, w = Math.min(1, this.lift * 2.5);
        C.copy(this.tray.position).addScaledVector(LEFT, e * (RIM + 0.014)).addScaledVector(AHEAD, -0.03).addScaledVector(UP, HIGH * 0.62);
        ch.reach(s, C, { palm: true, stick: S.copy(UP).addScaledVector(LEFT, e * 0.5).normalize(), knuckles: AHEAD, weight: w, idle: true }); ch.fingers(s, 0.16, w);
      }
    }
    const T = this.tray;
    if (this.load === 'eggs' || this.eggs.visible) { this.eggs.position.copy(A.set(0, 0.03, 0).applyQuaternion(T.quaternion).add(T.position)); this.eggs.quaternion.copy(T.quaternion); }
    // the hatchlings in it climb over each other towards the rim
    this.carried.forEach((b, i) => {
      b.t += dt; b.row = 0.6 + 0.3 * Math.sin(b.t * 1.9 + i); b.stroke += dt * 9; b.head = 0.6 * Math.sin(b.t * 1.4 + i * 2);
      const a = i * 2.4 + 0.25 * Math.sin(b.t * 0.6 + i), r = 0.185 * Math.sqrt((i + 0.6) / 14) + 0.015 * Math.sin(b.t * 1.1 + i * 3);
      A.set(Math.cos(a) * r, 0.036 + (i % 5 === 4 ? 0.022 : 0), Math.sin(a) * r).applyQuaternion(T.quaternion).add(T.position);
      const q = Math.min(1, dt * 12 + (b.t > 0.6 ? 1 : 0));
      b.x += (A.x - b.x) * q; b.y += (A.y - b.y) * q; b.z += (A.z - b.z) * q; b.yaw = pl.yaw + Math.atan2(Math.cos(a), Math.sin(a)) + 0.5 * Math.sin(b.t * 0.8 + i); b.tilt = -0.12;
    });
  }

  /** The hands are needed for something else, or the player has gone away: everything finds its way back. */
  private drop(): void {
    const had = this.load;
    if (had === 'babies') { for (const b of this.carried.splice(0)) b.mode = 'off'; this.from = -1; this.ctx.notify('小海龟先送回孵化场了，它们还在等你'); }
    if (had === 'eggs') { const i = NESTS.findIndex((_, k) => this.nests[k].age < 0); if (i >= 0) { this.ctx.store.set(this.key(i), this.day + PLUS); } this.ctx.notify('龟蛋已经替你埋进孵化场了'); }
    this.rest(); this.read();
  }
}
