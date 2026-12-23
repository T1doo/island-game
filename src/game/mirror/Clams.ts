import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import type { Puffs } from '../vehicles/fx';
import { crab } from '../../sea/faunaModels';
import { spiralShell, starfish } from '../../sea/floraModels';
import { rgb } from '../../sea/geo';
import type { Mirror } from '../../world/mirror/Mirror';
import { BENCH, CLOCK, FLAT, FLOOR, HUT, LEVEL, out, PIER, RACK, rim, STOVE, SWING, TABLE, TIDE, VIEW, WALK, YAW } from '../../world/mirror/plan';
import type { Offer } from '../Interact';
import { mulberry, smooth, type PlayCtx, type Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { AHEAD, Knees, LEFT, UP, type Work } from '../turtles/kneel';
import { Pit } from '../turtles/Pit';
import { StarWhale } from './StarWhale';

export interface MirrorHost { film: Mirror; puffs: () => Puffs; /** where the paws of the player's animals are */ paws: () => readonly { x: number; z: number }[] }

type Kind = 'razor' | 'clam' | 'star' | 'whelk' | 'crab';
interface Hole { x: number; y: number; z: number; kind: Kind; turn: number; /** 0 not there … 1 there */ up: number; /** seconds until there is a new one elsewhere, while it is gone */ gone: number; ring: number; /** raked away */ sunk: number; /** clams under it */ n: number }

const HOLES = 13, NEAR = 1.5;
/** How long the razor clam stays up, and how long until it dares a second time. */
const WINDOW = 1.35, AGAIN = 1.7;
/** From how many on a pot is worth lighting the fire for, how many go into it, seconds until it is done, and shells in one dish. */
const POT = 4, MOST = 14, BOIL = 13, DISH = 6, BITE = 2.5;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), H = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const FINDS: Record<'star' | 'whelk' | 'crab', { name: string; learn: string }> = {
  star: { name: '海星', learn: '一只海星！翻过来看，几百只小管足在慢慢地动。轻轻放回水里' },
  whelk: { name: '海螺', learn: '海螺躲在壳里，把小门关上了。放回去，它会自己钻进沙子' },
  crab: { name: '小螃蟹', learn: '小螃蟹举起两只钳子吓唬你。放下以后，一溜烟钻回沙里了' },
};
const TASTE = ['蛤蜊鲜甜，汤里全是海的味道', '蛏子又嫩又弹，再喝一口汤', '自己挖的，怎么吃都香', '热乎乎的一碗，配着眼前的海'];
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
/** A place in the hut, from its own axes. */
const inHut = (x: number, z: number): [number, number] => out(HUT.u + x, HUT.w + z);

/**
 * What there is to do on 镜海滩: every step sends rings over the mirror; at low tide breathing holes show where something lives
 * in the sand. Salt brings the razor clams up for a moment, a small rake turns out the clams; the catch goes into a pail, from
 * the pail into the pot in the hut, and is eaten at the table there. And the tide clock, and sitting down until the sea is gone.
 */
export class Clams implements Toy {
  private group = new THREE.Group(); private knees: Knees; private walk: Walkup; private rnd = mulberry(Math.floor(Math.random() * 1e6));
  private holes: Hole[] = []; private mounds: THREE.InstancedMesh[];
  private bucket: THREE.Group; private heap: THREE.Group; private razors: THREE.Group; private rake: THREE.Group; private salt: THREE.Group;
  private one: THREE.Group; private long: THREE.Group; private dug: THREE.InstancedMesh[]; private finds: Record<'star' | 'whelk' | 'crab', THREE.Group>;
  private pit = new Pit(0.42); private grains: THREE.Points; private fall: { v: THREE.Vector3; t: number }[] = [];
  private pot: THREE.Group; private soup: THREE.Group; private lid: THREE.Group; private dish: THREE.Group; private open: THREE.InstancedMesh[]; private empty: THREE.InstancedMesh[]; private bit: THREE.Group;
  private dials: THREE.Group[]; private whale = new StarWhale();
  /** the pail is in the hand; how far it has come there; where it stands meanwhile */
  private carried = false; private lift = 0; private down: THREE.Vector3 | null = null; private tip = 0;
  /** the razor clam that is up right now can be caught */
  private chance = false; private caught = false;
  private boil = -1; private cooked = 0; private clouds = 0; private rattle = 0;
  private stove: { t: number; what: 'fill' | 'serve' } | null = null;
  private meal: { left: number; bite: number; x: number; z: number } | null = null; private waiting = 0;
  private phase = 0; private was = 'ground'; private paw: { x: number; z: number }[] = []; private stood = 0; private night = -1;
  private readonly mid = out(4, 16);

  constructor(private ctx: PlayCtx, private host: MirrorHost, private today: () => number) {
    const m = ctx.models, add = (o: THREE.Object3D): void => { this.group.add(o); };
    m.add('findStar', () => starfish(1, true)); m.add('findWhelk', () => spiralShell(1, true)); m.add('findCrab', () => crab(rgb(0x8a5a3a), rgb(0xe8d8b8), rgb(0xc8643a)));
    this.mounds = m.spawnMany('sandHole', HOLES); this.dug = m.spawnMany('clam', 5); this.open = m.spawnMany('clamOpen', DISH); this.empty = m.spawnMany('clamShell', DISH);
    const one = (name: string): THREE.Group => { const g = m.spawn(name); g.rotation.order = 'YXZ'; add(g); return g; };
    this.bucket = one('clamBucket'); this.heap = m.spawn('clamHeap'); this.razors = m.spawn('razorHeap'); this.bucket.add(this.heap, this.razors);
    this.rake = one('clamRake'); this.salt = one('saltShaker'); this.one = one('clam'); this.long = one('razorClam'); this.bit = one('clamOpen');
    this.finds = { star: m.spawn('findStar', 0xe87a3c, true), whelk: m.spawn('findWhelk', 0xf0dcc0, true), crab: m.spawn('findCrab') };
    for (const [k, o] of Object.entries(this.finds)) { o.rotation.order = 'YXZ'; o.visible = false; o.scale.setScalar(k === 'crab' ? 0.55 : k === 'star' ? 0.8 : 0.9); add(o); }
    this.pot = one('clamPot'); this.soup = one('clamSoup'); this.lid = one('clamLid'); this.dish = one('clamDish');
    this.dials = [1, -1].map((s) => { const g = one('tideHand'), [x, z] = out(CLOCK.u, CLOCK.w + s * (CLOCK.face + 0.034)); g.position.set(x, ctx.world.terrainAt(...out(CLOCK.u, CLOCK.w)) + CLOCK.y, z); g.rotation.y = YAW + (s < 0 ? Math.PI : 0); return g; });
    for (const im of [...this.mounds, ...this.dug, ...this.open, ...this.empty]) { add(im); for (let i = 0; i < im.count; i++) im.setMatrixAt(i, NONE); }
    add(this.pit.mesh); add(this.whale.mesh);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3).fill(-99), 3));
    this.grains = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.008, transparent: true, opacity: 0.9 })); this.grains.frustumCulled = false; this.grains.visible = false; add(this.grains);
    for (let i = 0; i < 60; i++) this.fall.push({ v: new THREE.Vector3(), t: 9 });
    const [px, pz] = inHut(STOVE.x, STOVE.z);
    this.pot.position.set(px, FLOOR + STOVE.y - 0.045, pz); this.soup.position.set(px, FLOOR + STOVE.y + 0.075, pz); this.pot.rotation.y = this.soup.rotation.y = YAW + 0.5;
    for (const o of [this.rake, this.salt, this.one, this.long, this.bit, this.soup, this.dish]) o.visible = false;
    this.knees = new Knees(ctx); this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    for (let i = 0; i < HOLES; i++) { const h: Hole = { x: 0, y: 0, z: 0, kind: 'razor', turn: 0, up: 0, sunk: 0, gone: 0, ring: this.rnd() * 2, n: 3 }; this.holes.push(h); this.dig(h, i); }
    ctx.group.add(this.group);
    this.rest(); this.cover(0); this.fill();
  }

  get busy(): boolean { return this.knees.busy || this.walk.busy || !!this.stove; }
  private get clams(): number { return this.ctx.store.get('mirror.clams'); }
  private get longs(): number { return this.ctx.store.get('mirror.razors'); }
  private get catch(): number { return this.clams + this.longs; }

  /** A new hole somewhere on the flat, away from what stands there and from the others; every one of the first few is of another kind. */
  private dig(h: Hole, i = -1): void {
    const p = this.ctx.player.pos;
    for (let k = 0; k < 80; k++) {
      // most of them not far from the boards
      const w = 14.5 + 38 * this.rnd() ** 1.25, u = (this.rnd() - 0.5) * 2 * (12 + 26 * this.rnd()), [x, z] = out(u, w);
      if (rim(x, z) > 0.86 || (Math.abs(u) < 4.2 && w < WALK.wd + 2) || Math.hypot(u - SWING.u, w - SWING.w) < 4.5 || (Math.abs(u - PIER.u) < 3.2 && Math.abs(w - PIER.w) < 14)) continue;
      const y = this.ctx.world.terrainAt(x, z);
      if (y < 0.16 || y > 0.26 || Math.hypot(x - p.x, z - p.z) < 5 || this.holes.some((o) => o !== h && Math.hypot(o.x - x, o.z - z) < 4.2 - k * 0.02)) continue;
      h.x = x; h.y = y; h.z = z; break;
    }
    const r = this.rnd();
    h.kind = i >= 0 ? (['razor', 'clam', 'razor', 'star', 'clam', 'razor', 'crab', 'clam', 'razor', 'whelk', 'clam', 'razor', 'razor'] as const)[i] : r < 0.46 ? 'razor' : r < 0.82 ? 'clam' : r < 0.88 ? 'star' : r < 0.94 ? 'whelk' : 'crab';
    h.turn = this.rnd() * 6.28; h.up = 0; h.sunk = 0; h.n = 2 + Math.floor(this.rnd() * 3); h.gone = 0;
  }

  // ------------------------------------------------------------------ what can be done
  offer(player: Player): Offer | null {
    if (this.busy || player.state !== 'ground') return null;
    const p = player.pos;
    if (Math.abs(p.x - FLAT.x) > 75 || Math.abs(p.z - FLAT.z) > 75) return null;
    const near = (x: number, z: number): number => { const [a, b] = inHut(x, z); return Math.hypot(p.x - a, p.z - b); };
    if (Math.abs(p.y - FLOOR) < 0.5) {
      const stove = near(STOVE.x, STOVE.z + 0.5);
      if (stove < 1.35) {
        if (this.cooked > 0) return { text: '盛一碗，端到桌边坐下', at: null, act: () => this.serve() };
        if (this.boil < 0 && this.catch >= POT && this.carried) return { text: '把挖到的倒进锅里煮', at: null, act: () => this.cook() };
        return this.boil >= 0 ? null : { text: '看看锅里', at: null, act: () => this.ctx.notify(this.carried ? `桶里才 ${this.catch} 个，凑够 ${POT} 个再开火` : '锅是空的。门口架子上有小桶，退潮时去沙滩上挖些回来') };
      }
      const [bx, bz] = inHut(RACK.x, RACK.z);
      if (near(RACK.x + 0.4, RACK.z) < 1.25) return this.carried ? { text: '把小桶放回架子上', at: null, act: () => { this.rest(); this.ctx.audio.playAt('bag', bx, FLOOR + 0.5, bz, 0.3, 3, 16, 1.4); } } : { text: '提上小桶去赶海', at: { x: bx, y: FLOOR + RACK.y + 0.33, z: bz }, knob: true, act: () => this.take() };
    }
    const [cx, cz] = out(CLOCK.u, CLOCK.w);
    if (Math.hypot(p.x - cx, p.z - cz) < 1.7) return { text: '看看潮汐钟', at: null, act: () => this.ctx.notify(this.tidings()) };
    if (TIDE.value > 0.15) return null;
    let best: Hole | null = null, d = NEAR;
    for (const h of this.holes) { const r = Math.hypot(h.x - p.x, h.z - p.z); if (h.up > 0.6 && !h.gone && r < d) { d = r; best = h; } }
    if (!best) return null;
    const h = best;
    if (h.kind === 'razor' || h.kind === 'clam') {
      if (!this.carried) return { text: '看看沙上的小洞', at: null, act: () => this.ctx.notify('有东西在下面吐泡泡！去沙滩边的小棚里拿小桶、耙子和盐来') };
      if (this.catch >= 40) return { text: '看看沙上的小洞', at: null, act: () => this.ctx.notify('小桶满了，先回小棚煮一锅吧') };
      return h.kind === 'razor' ? { text: '往小洞里撒点盐', at: null, act: () => this.lure(h) } : { text: '用耙子刨开沙子', at: null, act: () => this.comb(h) };
    }
    return { text: '看看沙里露出来的是什么', at: null, act: () => this.look(h) };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const pl = this.ctx.player;
    if (this.knees.down) {
      if (this.chance) offer('快抓住它！', () => { if (this.chance) this.caught = true; });
      if (this.knees.hint) hint(this.knees.hint);
      return;
    }
    if (pl.state !== 'pose' || !pl.posing?.startsWith('chair')) return;
    if (this.meal) {
      if (this.meal.bite < 0 && this.meal.left) offer(this.meal.left === DISH ? '吃一个尝尝' : '再吃一个', () => { this.meal!.bite = 0; });
      hint(this.meal.left ? '趁热吃 · 按移动键起身' : '一碗吃光了 · 按移动键起身');
      return;
    }
    const [vx, vz] = out(0, VIEW.w);
    if (Math.hypot(pl.pos.x - vx, pl.pos.z - vz) < 1.6) {
      const g = this.goal();
      if (this.waiting) hint(`${g.why} · 按移动键停下`); else { offer(g.text, () => { this.waiting = 0.01; }); hint('按移动键起身'); }
    }
  }

  /** What one can wait for on the bench by the sea: the next low tide, or while it is low the sun on the water. */
  private goal(): { at: number; text: string; why: string } {
    const h = this.ctx.hour(), low = TIDE.value < 0.05, to = (a: number) => (a - h + 24) % 24;
    if (!low) { const at = to(2.7) < to(14.8) ? 2.7 : 14.8; return { at, text: '坐着等海水退下去', why: '海水一点一点退下去…' }; }
    if (h > 14 && h < 17.4) return { at: 17.55, text: '坐着等日落', why: '太阳慢慢落下来…' };
    if (h > 2 && h < 5.9) return { at: 6.15, text: '坐着等日出', why: '天边一点一点亮起来…' };
    return h > 12 ? { at: 20.6, text: '坐着等星星出来', why: '星星一颗一颗亮起来…' } : { at: 14.8, text: '坐着等下一次退潮', why: '海水涨起来，又退下去…' };
  }

  private tidings(): string {
    const h = this.ctx.hour() % 12, low = h > 2.5 && h < 9.5, left = low ? 9.5 - h : (2.5 - h + 12) % 12, say = left < 0.75 ? '不到一小时' : `大约 ${Math.round(left)} 小时`;
    return low ? `指针在沙子上：现在退潮，沙滩像镜子一样，还能走${say}` : `指针在海水上：现在涨潮，再过${say}才退。栈道尽头有长凳，可以坐着等`;
  }

  private take(): void {
    this.carried = true; this.lift = 0;
    const [x, z] = inHut(RACK.x, RACK.z);
    this.ctx.audio.playAt('ting', x, FLOOR + 0.6, z, 0.18, 3, 16, 0.8);
    this.ctx.notify(TIDE.value > 0.15 ? '现在还涨着潮，去看看潮汐钟，或在栈道尽头坐着等退潮' : '小耙子和盐都在桶里。沙上冒涟漪的小洞下面，住着蛏子和花蛤');
  }

  /** Back on its rack, with whatever is in it. */
  private rest(): void { const [x, z] = inHut(RACK.x, RACK.z); this.carried = false; this.down = null; this.tip = 0; this.bucket.position.set(x, FLOOR + RACK.y, z); this.bucket.rotation.set(0, 0.4, 0); }

  /** How full the pail is. */
  private fill(): void {
    const c = Math.min(1, this.clams / 16), r = Math.min(1, this.longs / 7);
    this.heap.visible = c > 0; this.heap.position.y = 0.018 + 0.1 * c; this.heap.scale.set(0.82 + 0.3 * c, 0.75 + 0.5 * c, 0.82 + 0.3 * c);
    this.razors.visible = r > 0; this.razors.position.y = 0.09 + 0.09 * Math.max(c, 0.5 * r); this.razors.scale.setScalar(0.8 + 0.35 * r);
  }

  // ------------------------------------------------------------------ on the sand
  /** Where the pail stands beside the work: at the left hand. */
  private beside(h: Hole): THREE.Vector3 { const x = h.x + LEFT.x * 0.6 - AHEAD.x * 0.06, z = h.z + LEFT.z * 0.6 - AHEAD.z * 0.06; return new THREE.Vector3(x, this.ctx.world.terrainAt(x, z), z); }

  private closed(c: Contact, at: THREE.Vector3): void { c.fist = true; c.at.copy(at); c.into.copy(UP).addScaledVector(AHEAD, 0.35).normalize(); c.fingers.copy(AHEAD).addScaledVector(LEFT, 0.25).normalize(); c.curl = 0.9; c.weight = 1; }

  /** Salt into the hole; up it comes; quick now. */
  private lure(h: Hole): void {
    const { audio, player: pl, store, notify } = this.ctx, top = new THREE.Vector3(h.x, h.y + 0.02, h.z), SHAKE = 2.1;
    let pop = SHAKE + 0.7 + Math.random() * 1.1, tries = 0, got = -1, k = 0;
    const work: Omit<Work, 'at'> & { seconds: number } = {
      seconds: 14, most: 14, hint: '往洞里撒点盐，盯住了…',
      hands: { R: (t: number, c: Contact) => {
        c.weight = 1;
        if (got >= 0) {      // down to the shell, up with it, over to the pail
          const g = t - got, a = smooth(0, 0.16, g), up = smooth(0.32, 0.75, g), over = smooth(0.7, 1.15, g), away = smooth(1.3, 1.7, g);
          A.copy(top).addScaledVector(UP, 0.075 + 0.2 * (1 - a)); B.copy(top).addScaledVector(UP, 0.33).addScaledVector(AHEAD, -0.08);
          H.lerpVectors(A, B, up); if (this.down) H.lerp(C.copy(this.down).addScaledVector(UP, 0.36), over); H.addScaledVector(LEFT, -0.2 * away);
          this.closed(c, H); return true;
        }
        const s = smooth(0.45, 0.85, t), shake = smooth(0.8, 1, t) * (1 - smooth(SHAKE - 0.25, SHAKE, t)), ready = smooth(SHAKE, SHAKE + 0.45, t);
        H.copy(top).addScaledVector(UP, 0.29 + 0.03 * Math.sin(t * 21) * shake).addScaledVector(AHEAD, -0.05 - 0.1 * ready).addScaledVector(LEFT, -0.03 - 0.14 * ready);
        this.closed(c, H);
        // the shaker turned over, its lid to the hole
        c.into.copy(UP).multiplyScalar(1 - 1.9 * s * (1 - ready)).addScaledVector(AHEAD, 0.75).normalize();
        if (ready > 0.6) { c.fist = false; c.into.copy(UP).negate(); c.fingers.copy(AHEAD); c.curl = 0.35; }
        return true;
      } },
      held: () => {
        const ch = pl.character;
        if (got >= 0 && got + 0.16 < k && k < got + 1.28) { ch.hand('R', this.long.position); this.long.rotation.set(0.25, pl.yaw, 0.1); this.long.position.y += 0.012; this.long.visible = true; } else if (got >= 0) this.long.visible = k < got + 1.28;
        this.salt.visible = k > 0.15 && k < SHAKE + 0.3 && got < 0;
        if (this.salt.visible) { ch.hand('R', this.salt.position); ch.handAxes('R', A, B); this.salt.quaternion.setFromUnitVectors(UP, A); }
      },
      run: (t, was) => {
        k = t;
        if (t > 0.95 && t < SHAKE - 0.1 && Math.floor(t * 16) !== Math.floor(was * 16)) { this.salt.localToWorld(A.set(0, 0.08, 0)); this.sprinkle(A, 3); if (Math.floor(t * 5) !== Math.floor(was * 5)) audio.playAt('pebbles', h.x, h.y, h.z, 0.1, 1.5, 8, 2.4); }
        if (got >= 0) {
          if (was < got + 0.32 && t >= got + 0.32) { audio.playAt('pop', h.x, h.y, h.z, 0.4, 2, 14, 0.9); this.host.film.touch(h.x, h.z, 1.2); }
          if (was < got + 1.28 && t >= got + 1.28) { this.add('razors', 1); audio.playAt('ting', h.x, h.y + 0.2, h.z, 0.15, 2, 14, 1.3); }
          return;
        }
        // it waits, comes up with a squirt, stands there wondering, and goes
        const q = t - pop, high = smooth(0, 0.13, q) * (1 - smooth(WINDOW, WINDOW + 0.16, q));
        if (was < pop && t >= pop) { audio.playAt('pop', h.x, h.y, h.z, 0.55, 2, 16, 1.3); audio.playAt('splash_small', h.x, h.y, h.z, 0.16, 2, 12, 1.8); this.host.film.touch(h.x, h.z, 1); work.hint = '冒出来了！'; }
        this.chance = q > 0.06 && q < WINDOW;
        this.long.visible = high > 0.01; this.long.position.set(h.x, h.y - 0.075 + 0.105 * high, h.z); this.long.rotation.set(0.05 * Math.sin(t * 17), h.turn, 0.07 * Math.sin(t * 13) * high);
        if (t < pop && t > SHAKE && Math.floor(t * 2.4) !== Math.floor(was * 2.4)) this.host.film.touch(h.x, h.z, 0.5);
        if (this.caught) { got = t; this.chance = false; work.seconds = t + 1.9; work.hint = '抓住了！'; return; }
        if (q >= WINDOW && was - pop < WINDOW) {
          tries++;
          if (tries < 2) { pop = t + AGAIN + Math.random() * 0.8; work.hint = '缩回去了！别急，它还会出来…'; } else { work.seconds = t + 0.7; work.hint = '溜走了…'; }
          audio.playAt('bubbles', h.x, h.y, h.z, 0.2, 2, 12, 1.4);
        }
      },
      done: () => {
        this.leave(h);
        if (got < 0) { if (tries > 1) notify('它钻到深处去了，换一个洞试试'); return; }
        const n = store.add('mirror.razors.all'); if (n === 1) notify('抓到第一只蛏子！盐一咸，它就以为又涨潮了'); else if (n % 10 === 0) notify(`你已经抓了 ${n} 只蛏子`);
        this.ready();
      },
    };
    this.kneel(h, work);
  }

  /** Down to the hole; the work may change while it goes on. */
  private kneel(h: Hole, w: Omit<Work, 'at'>): void {
    const run = w.run, done = w.done, live = w as Work; live.at = h; live.far = 0.6; live.steep = 1.34;
    live.run = (t, was, dt) => { if (this.carried) this.down ??= this.beside(h); run?.(t, was, dt); };
    live.done = (ok) => { this.tidy(); done?.(ok); };
    this.knees.start(live);
  }
  private tidy(): void {
    this.down = null; this.lift = 0; this.chance = this.caught = false;
    for (const o of [this.rake, this.salt, this.one, this.long, ...Object.values(this.finds)]) o.visible = false;
    this.pit.mesh.visible = false;
    for (const im of this.dug) { for (let i = 0; i < im.count; i++) im.setMatrixAt(i, NONE); im.instanceMatrix.needsUpdate = true; }
  }

  /** Four strokes with the rake, then the clams one after the other into the pail. */
  private comb(h: Hole): void {
    const { audio, player: pl, store, notify } = this.ctx, n = h.n, FIRST = 0.8, STROKE = 0.62, END = FIRST + 4 * STROKE, EACH = 0.72, at = (i: number, o: THREE.Vector3) => { const a = h.turn + i * 2.3, r = 0.05 + 0.03 * (i % 3); return o.set(h.x + Math.cos(a) * r, h.y + 0.028, h.z + Math.sin(a) * r); };
    let k = 0;
    this.kneel(h, {
      seconds: END + 0.35 + n * EACH + 0.4, hint: '顺着一个方向，慢慢刨…',
      hands: { R: (t: number, c: Contact) => {
        if (t < END) {
          const s = Math.max(0, t - FIRST) / STROKE, f = s - Math.floor(s), pull = smooth(0.12, 0.75, f), up = f < 0.12 ? 1 - f / 0.12 : smooth(0.78, 1, f);
          H.set(h.x, h.y, h.z).addScaledVector(AHEAD, (t < FIRST ? 0 : 0.03 - 0.19 * pull * (1 - smooth(0.8, 1, f))) - 0.13).addScaledVector(LEFT, 0.05 * Math.sin(Math.floor(s) * 2.1)).addScaledVector(UP, 0.105 + 0.07 * (t < FIRST ? 1 : up));
          c.fist = true; c.at.copy(H); c.into.copy(AHEAD).addScaledVector(UP, -0.28).normalize(); c.fingers.copy(UP).negate().addScaledVector(LEFT, 0.5).normalize(); c.curl = 0.9; c.weight = 1; return true;
        }
        const q = (t - END - 0.35) / EACH, i = Math.max(0, Math.min(n - 1, Math.floor(q))), f = q < 0 ? 0 : q >= n ? 1 : q - i, over = smooth(0.42, 0.78, f) * (1 - (q >= n - 1 ? 0 : smooth(0.88, 1, f)));
        at(i, A).addScaledVector(UP, 0.02 + 0.1 * (1 - smooth(0.1, 0.3, f)) * (q < 0 ? 1 : 0.6)); if (this.down) A.lerp(B.copy(this.down).addScaledVector(UP, 0.3), over); A.y += 0.1 * Math.sin(Math.PI * over);
        c.fist = false; c.at.copy(A); c.into.copy(UP).negate().addScaledVector(AHEAD, 0.2).normalize(); c.fingers.copy(AHEAD); c.curl = 0.6; c.weight = 1; return true;
      } },
      held: () => {
        const ch = pl.character;
        this.rake.visible = k > 0.15 && k < END;
        if (this.rake.visible) { ch.hand('R', this.rake.position); ch.handAxes('R', A, B); this.rake.quaternion.setFromUnitVectors(S.set(0, 0, 1), A); }
        const q = (k - END - 0.35) / EACH, i = Math.floor(q), f = q - i;
        this.one.visible = q >= 0 && i < n && f > 0.3 && f < 0.8;
        if (this.one.visible) { ch.hand('R', this.one.position, true); this.one.position.y -= 0.02; this.one.rotation.set(0, h.turn + i, 0); }
      },
      run: (t, was) => {
        k = t;
        const s = (t - FIRST) / STROKE;
        h.sunk = smooth(0.2, 2.6, s);
        this.pit.at(h.x - AHEAD.x * 0.04, h.y - 0.004, h.z - AHEAD.z * 0.04, 0.9 * smooth(0.3, 3.6, s));
        for (let q = 0; q < 4; q++) { const a = FIRST + STROKE * (q + 0.2); if (was < a && t >= a) { audio.playAt('step_sand', h.x, h.y, h.z, 0.4, 2, 14, 1.15 + 0.1 * q); audio.playAt('pebbles', h.x, h.y, h.z, 0.12, 2, 12, 1.5); this.host.film.touch(h.x, h.z, 0.7); } }
        const q = (t - END - 0.35) / EACH, gone = q < 0 ? 0 : Math.floor(q) + (q % 1 > 0.3 ? 1 : 0);
        for (const im of this.dug) { for (let i = 0; i < im.count; i++) { const show = i < n && i >= gone ? smooth(1.4 + i * 0.5, 2 + i * 0.5, s) : 0; im.setMatrixAt(i, show > 0 ? M.compose(at(i, A).addScaledVector(UP, -0.05 * (1 - show)), Q.setFromEuler(E.set(0.5 * Math.sin(i * 3), h.turn + i * 1.9, 0.4 * Math.cos(i * 2))), S.setScalar(0.95 + 0.1 * (i % 3))) : NONE); } im.instanceMatrix.needsUpdate = true; }
        for (let i = 0; i < n; i++) { const a = END + 0.35 + EACH * (i + 0.8); if (was < a && t >= a) { this.add('clams', 1); audio.playAt('ting', h.x, h.y + 0.2, h.z, 0.13, 2, 14, 1.1 + 0.12 * i); } }
      },
      done: (ok) => {
        this.leave(h);
        if (!ok) return;
        const all = store.add('mirror.clams.all', n); if (all === n) notify(`挖到 ${n} 只花蛤！太小的我们都留在沙里了`); else if (Math.floor(all / 25) !== Math.floor((all - n) / 25)) notify(`你已经挖了 ${all} 只花蛤`);
        this.ready();
      },
    });
  }

  /** Something that is only looked at: up to the eyes, and back into the water. */
  private look(h: Hole): void {
    const kind = h.kind as 'star' | 'whelk' | 'crab', o = this.finds[kind], { audio, player: pl, store, notify } = this.ctx, low = new THREE.Vector3(h.x, h.y + 0.035, h.z);
    let k = 0;
    const rise = (t: number) => smooth(1, 1.7, t) * (1 - smooth(3.9, 4.6, t));
    this.kneel(h, {
      seconds: 5.2, hint: '轻轻捧起来看看…',
      hands: {
        R: (t: number, c: Contact) => { H.copy(low).addScaledVector(UP, 0.3 * rise(t)).addScaledVector(AHEAD, -0.12 * rise(t)); c.fist = false; c.at.copy(H).addScaledVector(LEFT, -0.035).addScaledVector(UP, -0.012); c.into.copy(UP).addScaledVector(LEFT, 0.45).normalize(); c.fingers.copy(AHEAD).addScaledVector(LEFT, 0.35); c.curl = 0.3; c.weight = 1; return true; },
        L: (t: number, c: Contact) => { H.copy(low).addScaledVector(UP, 0.3 * rise(t)).addScaledVector(AHEAD, -0.12 * rise(t)); c.fist = false; c.at.copy(H).addScaledVector(LEFT, 0.035).addScaledVector(UP, -0.012); c.into.copy(UP).addScaledVector(LEFT, -0.45).normalize(); c.fingers.copy(AHEAD).addScaledVector(LEFT, -0.35); c.curl = 0.3; c.weight = 1; return true; },
      },
      held: () => { o.visible = true; const r = rise(k); o.position.copy(low).addScaledVector(UP, 0.3 * r + 0.004).addScaledVector(AHEAD, -0.12 * r); o.rotation.set(-0.35 * r, h.turn + 0.4 * r, (kind === 'crab' ? 0.06 * Math.sin(k * 14) : 0) * r); },
      run: (t, was) => {
        k = t;
        if (was < 1.05 && t >= 1.05) { audio.playAt('splash_small', h.x, h.y, h.z, 0.22, 2, 12, 1.5); this.host.film.touch(h.x, h.z, 0.9); }
        if (was < 2 && t >= 2) { const f = FINDS[kind], first = store.add(`mirror.find.${kind}`) === 1; notify(first ? f.learn : `又是一只${f.name}，看一眼，放回水里`); }
        if (was < 4.5 && t >= 4.5) { audio.playAt('splash_small', h.x, h.y, h.z, 0.2, 2, 12, 1.3); this.host.film.touch(h.x, h.z, 0.9); }
      },
      done: () => this.leave(h),
    });
  }

  private add(what: 'clams' | 'razors', n: number): void { this.ctx.store.add(`mirror.${what}`, n); this.fill(); }
  private leave(h: Hole): void { h.gone = 25 + 20 * Math.random(); }
  /** Once, when there is enough for a pot. */
  private ready(): void { if (this.catch >= POT + 2 && !this.ctx.store.get('mirror.told')) { this.ctx.store.set('mirror.told', 1); this.ctx.notify('够煮一锅了！回小棚倒进锅里，或者再挖一些'); } }

  private sprinkle(at: THREE.Vector3, n: number): void {
    const p = this.grains.geometry.attributes.position as THREE.BufferAttribute;
    this.fall.forEach((g, i) => { if (g.t > 0.6 && n-- > 0) { g.t = 0; g.v.set((Math.random() - 0.5) * 0.18, -0.2, (Math.random() - 0.5) * 0.18); p.setXYZ(i, at.x + (Math.random() - 0.5) * 0.02, at.y, at.z + (Math.random() - 0.5) * 0.02); } });
  }

  // ------------------------------------------------------------------ in the hut
  /** The lid: 0 on the pot, 1 held aside. */
  private cover(k: number): void {
    const [px, pz] = inHut(STOVE.x, STOVE.z), [qx, qz] = inHut(STOVE.x + 0.33, STOVE.z + 0.2);
    this.lid.position.set(px + (qx - px) * k, FLOOR + STOVE.y + 0.142 + 0.16 * Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.62), pz + (qz - pz) * k); this.lid.rotation.set(0, YAW, -0.5 * k);
  }

  /** First person: the eyes go to the work, until the player looks elsewhere. */
  private seen = new THREE.Vector3();
  private watch(x: number, y: number, z: number): void { this.ctx.player.gaze = this.seen.set(x, y, z); }
  private rested(): void { const p = this.ctx.player; if (p.gaze === this.seen) p.gaze = null; }

  private toStove(what: 'fill' | 'serve'): void {
    const [x, z] = inHut(STOVE.x, STOVE.z + 0.64);
    this.ctx.face(Math.PI / 2, 0.3, 0.7);
    this.walk.start({ x, z, yaw: Math.PI / 2, y: FLOOR }, () => { const pl = this.ctx.player; pl.startPose('idle', { yaw: Math.PI / 2, lock: true }); if (pl.state === 'pose') this.stove = { t: 0, what }; });
  }
  private cook(): void { this.toStove('fill'); }
  private serve(): void { this.toStove('serve'); }

  private atStove(dt: number): void {
    const s = this.stove!, { player: pl, audio, store } = this.ctx, ch = pl.character, was = s.t, t = (s.t += dt), passed = (a: number) => was < a && t >= a, [px, pz] = inHut(STOVE.x, STOVE.z), y = FLOOR + STOVE.y + 0.14;
    if (pl.state !== 'pose') { this.rested(); this.stove = null; this.tip = 0; this.down = null; this.cover(0); if (s.what === 'fill') this.lift = 0; return; }
    AHEAD.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)); LEFT.set(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw));
    const aside = smooth(0.45, 0.95, t) * (1 - smooth(2.4, 2.95, t)), hold = smooth(0.05, 0.45, t) * (1 - smooth(3, 3.4, t));
    this.cover(aside);
    if (was === 0) this.watch(px, y, pz);
    ch.bow((0.62 - 0.36 * aside) * hold);
    this.lid.localToWorld(A.set(0, 0.1, 0));
    ch.reach('R', A, { weight: hold, stick: LEFT, knuckles: S.copy(UP).negate().addScaledVector(AHEAD, 0.5).normalize() }); ch.fingers('R', 0.8, hold);
    if (passed(0.45) || passed(2.95)) audio.playAt('ting', px, y, pz, 0.12, 3, 16, 0.6);
    if (s.what === 'fill') {
      // the pail comes over the pot and is turned out
      const k = smooth(0.7, 1.2, t) * (1 - smooth(2.05, 2.5, t));
      this.tip = 2 * smooth(1.1, 1.55, t) * (1 - smooth(1.95, 2.35, t));
      this.down = k > 0.01 ? new THREE.Vector3(px, y + 0.2 + 0.1 * k, pz).addScaledVector(LEFT, 0.2).addScaledVector(AHEAD, -0.02) : null;
      if (passed(1.45)) {
        const n = Math.min(MOST, this.catch), r = Math.min(this.longs, Math.ceil(n * 0.4)), c = Math.min(this.clams, n - r); store.set('mirror.razors', this.longs - r); store.set('mirror.clams', this.clams - c); this.fill();
        this.soup.visible = true; this.boil = 0; audio.playAt('pebbles', px, y, pz, 0.45, 3, 18, 0.8); audio.playAt('splash_small', px, y, pz, 0.35, 3, 18, 1.1);
      }
      if (t > 3.45) { this.rested(); this.stove = null; this.tip = 0; this.down = null; this.lift = 0.4; pl.endPose(); this.ctx.notify('添了柴，盖上盖子，等锅里咕嘟起来'); }
    } else {
      // a dish in the left hand, filled, and off to the table with it
      const k = smooth(0.3, 0.6, t), up = 1 - smooth(0.6, 1.2, t);
      A.set(px, y + 0.16 - 0.24 * up, pz).addScaledVector(LEFT, 0.3 + 0.03 * up).addScaledVector(AHEAD, -0.24 - 0.3 * up);
      this.dish.visible = t > 0.6; this.dish.position.copy(A); this.dish.rotation.set(0, pl.yaw, 0);
      ch.reach('L', B.copy(A).addScaledVector(UP, 0.015).addScaledVector(LEFT, 0.07), { palm: true, stick: S.copy(LEFT).negate().addScaledVector(UP, 0.5).normalize(), knuckles: AHEAD, weight: k }); ch.fingers('L', 0.4, k);
      if (passed(1.7)) { this.shells(DISH); audio.playAt('pour', px, y, pz, 0.35, 2.5, 14, 1.2); this.cooked = Math.max(0, this.cooked - 1); }
      if (t > 1.7) this.lay();
      if (passed(2.6) && !this.cooked) { this.soup.visible = false; this.boil = -1; }
      if (t > 3.45) { this.rested(); this.stove = null; this.seat(); }
    }
  }

  /** Round to the bench and down on it, the dish before one on the table. */
  private seat(): void {
    const i = 2, pl = this.ctx.player, [x, z] = inHut(BENCH.x[i], BENCH.z - 0.42), [sx, sz] = inHut(BENCH.x[i], BENCH.z);
    this.ctx.face(YAW, 0.16, 0.5);
    this.walk.start({ x, z, yaw: YAW, y: FLOOR }, () => {
      pl.sitOn(sx, sz, FLOOR + BENCH.y, YAW);
      const [dx, dz] = inHut(BENCH.x[i], TABLE.z - 0.1);
      this.dish.position.set(dx, FLOOR + TABLE.y, dz); this.lay();
      this.ctx.audio.playAt('plate', dx, FLOOR + 0.8, dz, 0.35, 3, 16);
      if (pl.state !== 'pose') { this.clear(); return; }
      this.meal = { left: DISH, bite: -1, x: sx, z: sz };
      this.watch(dx, FLOOR + TABLE.y + 0.05, dz);
    });
  }

  private full = 0;
  /** How many are still in the dish, and how many empty shells lie beside it. */
  private shells(n: number): void { this.full = n; this.lay(); }
  private lay(): void {
    const d = this.dish.position, bite = this.meal && this.meal.bite >= 0 ? this.meal.bite : -1, eaten = this.meal ? DISH - this.meal.left - (bite > 1.9 ? 0 : bite >= 0 ? 1 : 0) : 0;
    for (let i = 0; i < DISH; i++) {
      const a = i * 2.4 + 0.6, r = 0.05 * Math.sqrt((i + 0.3) / DISH) * 1.25;
      M.compose(A.set(d.x + Math.cos(a) * r, d.y + 0.05 + 0.007 * (i % 3), d.z + Math.sin(a) * r), Q.setFromEuler(E.set(0.2 * Math.sin(i * 4), a, 0.7)), S.setScalar(0.92));
      for (const im of this.open) im.setMatrixAt(i, i < this.full && this.dish.visible ? M : NONE);
      // in a little heap to the right of the dish
      const [ex, ez] = [d.x + Math.cos(i * 1.9) * 0.045, d.z - 0.19 + Math.sin(i * 1.9) * 0.045];
      M.compose(A.set(ex, d.y + 0.006 + 0.008 * Math.floor(i / 3), ez), Q.setFromEuler(E.set(0.15 * Math.sin(i * 3), i * 2.2, 0.1)), S.setScalar(0.92));
      for (const im of this.empty) im.setMatrixAt(i, i < eaten && this.dish.visible ? M : NONE);
    }
    for (const im of [...this.open, ...this.empty]) im.instanceMatrix.needsUpdate = true;
  }
  private clear(): void { this.rested(); this.meal = null; this.dish.visible = this.bit.visible = false; this.shells(0); }

  private eating(dt: number): void {
    const m = this.meal!, { player: pl, audio, store } = this.ctx, ch = pl.character;
    if (pl.state !== 'pose' || !pl.posing?.startsWith('chair') || Math.hypot(pl.pos.x - m.x, pl.pos.z - m.z) > 1.2) { this.clear(); ch.face({}); return; }
    if (m.bite < 0) return;
    const was = m.bite, t = (m.bite += dt), passed = (a: number) => was < a && t >= a, d = this.dish.position, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
    const up = smooth(0.55, 1.05, t) * (1 - smooth(1.35, 1.85, t)), w = smooth(0, 0.3, t) * (1 - smooth(2.05, 2.45, t));
    const own = ch.headless ? 1 : 0; ch.mouth(C); C.x += fx * (0.05 + 0.2 * own); C.z += fz * (0.05 + 0.2 * own); C.y -= 0.03 + 0.17 * own;      // (through one's own eyes: a little before them)
    A.set(d.x, d.y + 0.1, d.z); if (t > 1.3) A.set(d.x, d.y + 0.07, d.z - 0.17);
    ch.bow(0.16 * w * (1 - up));
    H.lerpVectors(A, C, up); H.y += 0.03 * Math.sin(Math.PI * up);
    ch.reach('R', H, { weight: w }); ch.fingers('R', 0.75, w);
    if (passed(0.45)) { m.left--; this.shells(m.left); audio.playAt('ting', d.x, d.y, d.z, 0.07, 2, 12, 1.6); }
    this.bit.visible = t > 0.45 && t < 1.2;
    if (this.bit.visible) { ch.hand('R', this.bit.position); ch.handAxes('R', A, B); this.bit.position.addScaledVector(B, 0.035).addScaledVector(A, 0.02); this.bit.rotation.set(0, pl.yaw + Math.PI, 0.9); }
    if (passed(1.18)) { ch.mouth(C); audio.playAt('munch', C.x, C.y, C.z, 0.45, 2, 12, 1.1); }
    if (passed(1.65)) audio.playAt('munch', C.x, C.y, C.z, 0.28, 2, 12, 1.2);
    if (passed(1.9)) { this.lay(); audio.playAt('ting', d.x, d.y, d.z, 0.1, 2, 12, 1.9); }
    ch.face({ jaw: 0.6 * up * (t < 1.2 ? 1 : 0), chew: smooth(1.2, 1.4, t) * (1 - smooth(2.1, 2.4, t)), smile: smooth(1.3, 1.8, t) * 0.7 });
    if (t >= BITE) {
      m.bite = -1; ch.face({});
      if (!m.left) { const n = store.add('mirror.meals'); this.ctx.notify(n === 1 ? '自己挖、自己煮、自己吃，这一碗最鲜' : pick(TASTE)); } else if (m.left === DISH - 1) this.ctx.notify(pick(TASTE));
    }
  }

  // ------------------------------------------------------------------ every frame
  update(dt: number, time: number): void {
    const { camera, player: pl, world, hour, store } = this.ctx, film = this.host.film, near = Math.hypot(camera.position.x - this.mid[0], camera.position.z - this.mid[1]);
    this.group.visible = near < 190;
    this.knees.update(dt); this.walk.update(dt);
    if (near > 210) { if (this.carried && !this.busy) this.rest(); return; }
    this.steps(dt);
    if (this.stove) this.atStove(dt);
    if (this.meal) this.eating(dt);
    if (this.dish.visible && this.walk.busy && !this.stove) {          // on the way to the table with it
      const ch = pl.character, k = ch.height / 1.7, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
      this.dish.position.set(pl.pos.x + fx * 0.36, pl.pos.y + 1.02 * k, pl.pos.z + fz * 0.36); this.lay();
      for (const s of ['L', 'R'] as const) { const e = s === 'L' ? 1 : -1; ch.reach(s, A.set(this.dish.position.x + fz * e * 0.092, this.dish.position.y + 0.03, this.dish.position.z - fx * e * 0.092), { palm: true, stick: S.set(-fz * e, 0.7, fx * e).normalize(), knuckles: B.set(fx, 0, fz), idle: true }); ch.fingers(s, 0.35, 1); }
    } else if (this.dish.visible && !this.meal && !this.stove) this.clear();
    if (this.carried) { this.bear(dt); this.ctx.player.character.laden = true; }       // no stretching with a pail in the hand

    // sitting until the tide is out
    if (this.waiting) {
      if (pl.state !== 'pose' || !pl.posing?.startsWith('chair')) this.waiting = 0; else {
        const g = this.waitFor ??= this.goal(), left = (g.at - hour() + 24) % 24;
        this.waiting += dt;
        if (left < 0.04 || left > 23) { this.waiting = 0; this.waitFor = null; } else this.ctx.hurry(Math.min(left, dt * Math.min(1.5, 0.35 + left * 0.8) * smooth(0, 1.4, this.waiting)));
      }
    }
    if (!this.waiting) this.waitFor = null;

    // the clock
    const a = (hour() % 12) / 12 * Math.PI * 2;
    for (const d of this.dials) d.rotation.z = -a;

    // the holes breathe while the flat is dry
    const low = TIDE.value < 0.15;
    let moved = false;
    this.holes.forEach((h, i) => {
      const was = h.up;
      if (h.gone > 0) { h.up = Math.max(0, h.up - dt * 3); if ((h.gone -= dt) <= 0) this.dig(h); } else h.up = Math.min(1, Math.max(0, h.up + (low ? dt * 0.8 : -dt)));
      if (h.up !== was || h.sunk > 0 || h.up > 0 && h.ring < 0) moved = true;
      if (h.up > 0.9 && (h.ring -= dt) < 0) { h.ring = 1.3 + Math.random() * 2.2; if (Math.hypot(h.x - pl.pos.x, h.z - pl.pos.z) < 17) film.touch(h.x, h.z, 0.75); }
      M.compose(A.set(h.x, h.y - 0.08 * (1 - h.up) - 0.05 * h.sunk, h.z), Q.setFromAxisAngle(UP, h.turn), h.up > 0 && h.sunk < 0.98 ? S.set(1.3, 2.4 - 1.6 * h.sunk, 1.3) : S.setScalar(0));
      for (const im of this.mounds) im.setMatrixAt(i, M);
    });
    if (moved || !this.placed) { this.placed = true; for (const im of this.mounds) { im.instanceMatrix.needsUpdate = true; im.visible = low || this.holes.some((h) => h.up > 0); } }

    // salt in the air
    let any = false; const p = this.grains.geometry.attributes.position as THREE.BufferAttribute;
    this.fall.forEach((g, i) => { if (g.t > 0.6) return; any = true; g.t += dt; g.v.y -= 9 * dt; if (g.t > 0.6 || p.getY(i) < LEVEL.film - 0.03) { g.t = 9; p.setY(i, -99); } else p.setXYZ(i, p.getX(i) + g.v.x * dt, p.getY(i) + g.v.y * dt, p.getZ(i) + g.v.z * dt); });
    if (any) p.needsUpdate = true; this.grains.visible = any;

    // the pot
    if (this.boil >= 0) {
      const was = this.boil, b = (this.boil += dt), q = this.pot.position, k = smooth(3, BOIL, b);
      if (was < BOIL && b >= BOIL) { this.cooked = 3; if (near < 60) { this.ctx.notify('锅盖咕嘟咕嘟地跳，煮好了！'); this.ctx.audio.playAt('chime', q.x, q.y, q.z, 0.25, 4, 22); } }
      if (!this.stove) { const hop = k * Math.max(0, Math.sin(time * 23) * Math.sin(time * 5.3)); this.cover(0); this.lid.position.y += 0.012 * hop; this.lid.rotation.x = 0.04 * k * Math.sin(time * 19) * hop; }
      if ((this.rattle -= dt) < 0 && b > 2) { this.rattle = 1 + Math.random(); this.ctx.audio.playAt('bubbles', q.x, q.y, q.z, 0.12 + 0.14 * k, 2.5, 16, 0.8 + Math.random() * 0.3); }
      if ((this.clouds -= dt) < 0) {
        this.clouds = 0.24 - 0.12 * k;
        const a_ = Math.random() * 6.28;
        this.host.puffs().emit(q.x + Math.cos(a_) * 0.2, q.y + 0.2, q.z + Math.sin(a_) * 0.2, 0.03, 0.35 + 0.25 * Math.random(), 0.02, 0.05, 0.2, 1.7, 0.95, 0.95, 0.94, 0.05 + 0.1 * k, 0.5);
        const [fx, fz] = inHut(STOVE.x, STOVE.z + 0.42); this.host.puffs().emit(fx + (Math.random() - 0.5) * 0.04, FLOOR + 0.13, fz + (Math.random() - 0.5) * 0.14, -0.02, 0.25, 0, 0.05, 0.02, 0.45, 1, 0.5, 0.14, 0.75, 0.9, -0.6);
      }
    }

    // the one that is only in the water
    const h = hour(), dark = h > 20.1 && h < 21.3 || h > 2.7 && h < 4.5, on = low && rim(pl.pos.x, pl.pos.z) < 0.95 && pl.pos.y < 0.8;
    this.stood = dark && on && !this.busy ? this.stood + dt : 0;
    if (this.stood > 14 && !this.whale.here && this.night !== this.today() + (h < 12 ? 0 : 0.5)) {
      this.night = this.today() + (h < 12 ? 0 : 0.5);
      if (!store.get('mirror.whale') || Math.random() < 0.55) { store.add('mirror.whale'); this.whale.come(pl.pos.x, pl.pos.z, this.ctx.camYaw() + Math.PI); this.ctx.synth.hum(pl.pos.x - 20, 2, pl.pos.z, 0.42, 0.5, 5); this.ctx.synth.later(7, () => this.ctx.synth.hum(pl.pos.x - 24, 2, pl.pos.z + 12, 0.56, 0.4, 5)); }
    }
    this.whale.update(dt, this.ctx.viewHeight(), h > 19.8 || h < 5);
  }
  private placed = false; private waitFor: { at: number; text: string; why: string } | null = null;

  /** Every step on the film sends a ring over it, those of the animals too. */
  private steps(dt: number): void {
    const { player: pl, audio } = this.ctx, film = this.host.film, g = pl.character.gaitPhase, p = pl.pos, wet = TIDE.value < 0.5 && p.y < LEVEL.film + 0.06 && rim(p.x, p.z) < 1.08;
    if (g === g) {
      const foot = Math.floor(g * 2), side = foot ? 1 : -1;
      if (wet && pl.state === 'ground' && pl.speed > 0.4 && foot !== this.phase) {
        const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), k = Math.min(1, 0.45 + pl.speed / 7);
        film.touch(p.x + fx * 0.22 + fz * 0.1 * side, p.z + fz * 0.22 - fx * 0.1 * side, 0.9 * k);
        audio.playAt('step_water', p.x, p.y, p.z, 0.16 + 0.2 * k, 3, 20, 1.25 + Math.random() * 0.15);
      }
      this.phase = foot;
    }
    if (wet && this.was === 'air' && pl.state === 'ground') { film.touch(p.x, p.z, 2); audio.playAt('splash_small', p.x, p.y, p.z, 0.4, 3, 24, 1.1); }
    this.was = pl.state;
    if (wet || Math.abs(p.x - FLAT.x) < 60) this.host.paws().forEach((q, i) => { const o = (this.paw[i] ??= { x: q.x, z: q.z }); if (Math.hypot(q.x - o.x, q.z - o.z) > 0.55) { o.x = q.x; o.z = q.z; film.touch(q.x, q.z, 0.4); } });
  }

  /** The pail in the left hand, or beside the knees. */
  private bear(dt: number): void {
    const { player: pl } = this.ctx, ch = pl.character, k = ch.height / 1.7, b = this.bucket;
    if (!this.busy && ((pl.state !== 'ground' && pl.state !== 'air') || Math.hypot(pl.pos.x - this.mid[0], pl.pos.z - this.mid[1]) > 85)) { this.rest(); this.ctx.notify('小桶先放回小棚的架子上了'); return; }
    this.lift = Math.min(1, this.lift + dt * 2);
    if (this.down && this.knees.down) { b.position.lerp(this.down, 1 - Math.exp(-dt * 10)); b.rotation.set(0, pl.yaw + 0.5, 0); return; }
    ch.root.updateWorldMatrix(true, false);
    const g = (ch.gaitPhase || 0) * Math.PI * 2, go = Math.min(1, pl.speed / 4), first = ch.headless;
    if (this.down) H.copy(this.down); else ch.root.localToWorld(first ? H.set(0.32 * k, (0.86 + 0.012 * Math.sin(g * 2)) * k, 0.42 * k) : H.set(0.3 * k, (0.76 + 0.012 * Math.sin(g * 2) * go) * k, (0.05 + 0.07 * go * Math.sin(g)) * k));
    AHEAD.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)); LEFT.set(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw));
    ch.reach('L', H, { stick: AHEAD, knuckles: S.copy(UP).negate(), weight: Math.min(1, this.lift * 2.5 + (this.down ? 1 : 0)), idle: true }); ch.fingers('L', 0.9, 1);
    ch.hand('L', A);
    // hanging from the hand by its grip, turned out over the pot about it
    E.set(0, pl.yaw - Math.PI / 2, 0); Q.setFromEuler(E); b.quaternion.copy(Q).multiply(this.turned.setFromAxisAngle(S.set(1, 0, 0), this.tip * -1 + 0.08 * go * Math.sin(g + 0.6)));
    A.addScaledVector(B.set(0, 1, 0).applyQuaternion(b.quaternion), -0.36);
    b.position.lerp(A, this.lift < 1 ? 1 - (1 - smooth(0, 1, this.lift)) ** (dt * 16) : 1);
  }
  private turned = new THREE.Quaternion();
}
