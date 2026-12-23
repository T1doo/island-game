import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import { at, BED, LOW, MID, PICKS, SHED, TOP, TREES, TROUGH, UPPER, LOWER } from '../../world/garden/plan';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from '../play/kit';
import type { Puffs } from '../vehicles/fx';
import { AHEAD, Knees, LEFT } from '../turtles/kneel';
import { Beds, SOIL, type Bed } from './Beds';
import { Cooking } from './Cooking';
import { AGAIN, CROPS, FRUITS, RAW, RIPE, type Produce } from './crops';
import { Scarecrow } from './Scarecrow';
import { ahead, left, Upright } from './upright';

const UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), F = new THREE.Vector3(), L = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
const mix = THREE.MathUtils.lerp;
/** So many beds are watered with one can. */
const CAN = 4;
export const NAMES: Record<Produce, [string, string]> = Object.fromEntries([...CROPS.map((c) => [c.id, [c.name, c.one]]), ...Object.values(FRUITS).map((f) => [f.id, [f.name, f.one]])]) as Record<Produce, [string, string]>;

interface Hang { tree: number; x: number; y: number; z: number; what: Produce; name: string; one: string; /** hour it was picked in */ gone: number }

/** Work in 半亩园: loosen the soil, sow, fetch water, pick; fruit from the trees; the kitchen is Cooking.ts. */
export class KitchenGarden implements Toy {
  readonly beds: Beds; readonly cooking: Cooking; readonly scarecrow: Scarecrow;
  private group = new THREE.Group(); private knees: Knees; private up: Upright;
  private hoe: THREE.Group; private can: THREE.Group; private bag: THREE.Group; private basket: THREE.Group; private stream: THREE.Mesh; private pool: THREE.Mesh;
  /** beds that can still be watered, and the kind of seed in the hand (-1: none) */
  private water = 0; private seed = -1;
  private hangs: Hang[] = []; private hung: THREE.BatchedMesh | null = null;
  /** a fruit in the hand, and the seconds until it goes into the basket */
  private hold: { what: Produce; left: number } | null = null;
  private near = false; private tick = 0; private spout: THREE.Vector3; private at: { x: number; y: number; z: number };

  constructor(private ctx: PlayCtx, today: () => number, private puffs: () => Puffs) {
    // hours since the first morning; the day begins at six
    const now = () => 1000 + today() * 24 + (ctx.hour() + 18) % 24, m = ctx.models, [cx, cz] = at(0, 0);
    this.now = now; this.at = { x: cx, y: TOP, z: cz };
    this.beds = new Beds(ctx, now); this.knees = new Knees(ctx); this.up = new Upright(ctx);
    this.hoe = m.spawn('farmHoe'); this.can = m.spawn('farmCan'); this.bag = m.spawn('farmSeeds'); this.basket = m.spawn('farmBasket');
    for (const o of [this.hoe, this.can, this.bag, this.basket]) o.visible = false;
    this.cooking = new Cooking(ctx, this.beds, this.knees, this.up, puffs, this.group, (w) => this.taste(w));
    this.scarecrow = new Scarecrow(ctx);
    // the water of the trough and what runs into it
    const wet = new THREE.MeshStandardMaterial({ color: 0x4fb3ad, transparent: true, opacity: 0.42, roughness: 0.06, metalness: 0, depthWrite: false }), t = (x: number, y: number, z: number) => { const s = Math.sin(TROUGH.yaw), c = Math.cos(TROUGH.yaw), [wx, wz] = at(TROUGH.x + x * c + z * s, TROUGH.z - x * s + z * c); return new THREE.Vector3(wx, TOP + y, wz); };
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.54).rotateX(-Math.PI / 2), wet); this.pool.position.copy(t(0, 0.52, 0)); this.pool.rotation.y = TROUGH.yaw;
    this.spout = t(0.42, 0.965, 0.03);
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.007, 0.45, 8).translate(0, -0.225, 0), wet); this.stream.position.copy(this.spout);
    for (const w of [this.pool, this.stream]) { w.renderOrder = 2; w.receiveShadow = true; }
    this.group.add(this.beds.mesh, this.hoe, this.can, this.bag, this.basket, this.pool, this.stream);
    this.fruit();
    ctx.group.add(this.group, this.scarecrow.group);
  }
  private now: () => number;

  get busy(): boolean { return this.knees.busy || this.up.busy || this.cooking.busy; }
  /** What has been picked and not eaten yet. */
  private have(what: Produce, add = 0): number { const s = this.ctx.store, n = Math.max(0, s.get(`garden.have.${what}`) + add); if (add) { s.set(`garden.have.${what}`, n); this.cooking.stocked(); } return n; }

  // ---------------------------------------------------------------- what can be done
  offer(player: Player): Offer | null {
    if (this.busy || !this.near) return null;
    const p = player.pos, X = p.x - MID.x, Z = p.z - MID.z;
    if (this.hold) { const h = this.hold; return { text: `尝一口${NAMES[h.what][0]}`, at: null, act: () => this.eat(h.what) }; }
    if (Math.abs(p.y - TOP) < 0.6 && Math.abs(X) < UPPER.x) {
      const c = this.cooking.offer(p.x, p.z); if (c) return c;
      if (Math.hypot(X - SHED.x - 0.1, Z - SHED.z) < 1.35) {
        const next = (this.seed + 1) % CROPS.length, take = () => this.pickSeed(next);
        return this.seed < 0 ? { text: '拿一包种子', at: this.shelf(next), act: take } : { text: `换一包（现在是${CROPS[this.seed].name}）`, at: this.shelf(next), act: take };
      }
      if (this.water < CAN && Math.hypot(p.x - this.spout.x, p.z - this.spout.z) < 1.5) return { text: '用洒水壶接水', at: null, act: () => this.fill() };
      return this.bedOffer(p);
    }
    if (Math.abs(p.y - LOW) < 0.7) {
      let best: Hang | null = null, d = 1.35;
      for (const h of this.hangs) { const r = Math.hypot(h.x - p.x, h.z - p.z); if (!h.gone && r < d) { d = r; best = h; } }
      if (best) { const h = best; return { text: `摘一${h.one}${h.name}`, at: null, act: () => this.pluck(h) }; }
    }
    return null;
  }

  private bedOffer(p: THREE.Vector3): Offer | null {
    let b: Bed | null = null, d = 0.95;
    for (const q of this.beds.list) { const r = Math.hypot(Math.max(0, Math.abs(p.x - q.x) - BED.lx), Math.max(0, Math.abs(p.z - q.z) - BED.lz)); if (r < d) { d = r; b = q; } }
    if (!b) return null;
    const bed = b, c = bed.crop;
    if (!bed.dug) return { text: '用锄头翻土', at: null, act: () => this.dig(bed) };
    if (!c) return this.seed < 0 ? { text: '土已经松了，去工具棚拿种子', at: null, act: () => this.ctx.notify('种子在工具棚的架子上，每包底下的颜色就是果实的颜色') } : { text: `种${CROPS[this.seed].name}`, at: null, act: () => this.sow(bed) };
    const pour = (): Offer => (this.water > 0 ? { text: `给${c.name}浇水`, at: null, act: () => this.pour(bed) } : { text: '壶里没水了，去石槽边接水', at: null, act: () => this.ctx.notify('石槽在菜园西边，竹管里一直流着山泉') });
    if (!bed.since) return pour();
    if (this.beds.anyReady(bed) && !this.within(bed, p.z < bed.z ? -1 : 1).length) return { text: `这边${c.whole ? '拔' : '摘'}完了，另一边还有`, at: null, act: () => this.ctx.notify('绕到这块地的另一边去吧') };
    if (this.beds.anyReady(bed)) return { text: `${c.whole ? '拔' : '摘'}${c.name}`, at: null, act: () => this.pick(bed) };
    if (this.beds.age(bed) < RIPE && !this.beds.damp(bed)) return pour();
    if (this.beds.age(bed) >= RIPE) return this.seed >= 0 ? { text: '翻掉重新种', at: null, act: () => this.dig(bed) } : { text: '看看还要多久', at: null, act: () => this.ctx.notify(`${c.name}刚摘过，再过 ${Math.max(1, Math.ceil(AGAIN - (this.now() - bed.last)))} 小时又会结满`) };
    return { text: '看看长得怎么样', at: null, act: () => { const h = Math.max(1, Math.ceil(RIPE - this.beds.age(bed))); this.ctx.notify(`${c.name}长得很好，再过 ${h} 小时就能${c.whole ? '拔' : '摘'}了`); } };
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const h = this.knees.down ? this.knees.hint : this.up.hint;
    if (h) hint(h);
  }

  private shelf(k: number): { x: number; y: number; z: number } { const s = Math.sin(SHED.yaw), c = Math.cos(SHED.yaw), lx = -0.7 + 0.2 * k, lz = -0.82, [x, z] = at(SHED.x + lx * c + lz * s, SHED.z - lx * s + lz * c); return { x, y: TOP + 1.26, z }; }
  private pickSeed(k: number): void {
    this.seed = k;
    this.ctx.audio.playAt('bag', this.ctx.player.pos.x, TOP + 1, this.ctx.player.pos.z, 0.3, 3, 14, 1.5);
    this.ctx.notify(`${CROPS[k].name}种子。找一块翻松的空地种下去`);
  }

  /** Where one stands before a bed, on the side one comes from: in front of the place nearest to them. */
  private before(b: Bed, off: number, room = 1.3): { x: number; z: number; yaw: number; y: number; side: number } {
    const p = this.ctx.player.pos, side = p.z < b.z ? -1 : 1;
    return { x: THREE.MathUtils.clamp(p.x, b.x - room, b.x + room), z: b.z + side * (BED.lz + off), yaw: side < 0 ? 0 : Math.PI, y: TOP, side };
  }
  private sound(name: string, x: number, y: number, z: number, v = 0.5, rate = 1): void { this.ctx.audio.playAt(name as never, x, y, z, v, 3, 22, rate * (0.95 + Math.random() * 0.1)); }

  // ---------------------------------------------------------------- loosen the soil
  private dig(b: Bed): void {
    const st = this.before(b, 0.34, 0.9), N = 4, BEAT = 1.12, END = N * BEAT + 0.35, fwd = ahead(st.yaw, new THREE.Vector3()), lf = left(st.yaw, new THREE.Vector3()), butt = new THREE.Vector3(), shaft = new THREE.Vector3();
    const place = (t: number) => {
      const n = Math.min(N - 1, Math.floor(t / BEAT)), f = t / BEAT - n, high = t < N * BEAT ? smooth(0, 0.42, f) * (1 - smooth(0.46, 0.6, f)) : 0, drag = smooth(0.64, 0.9, f) * (n < N ? 1 : 0), swing = [-0.3, 0.12, 0.34, -0.08][n] * smooth(0, 0.3, f) + ([0, -0.3, 0.12, 0.34][n]) * (1 - smooth(0, 0.3, f));
      const el = mix(-0.545 + 0.06 * drag, 0.6, high);
      D.copy(fwd).multiplyScalar(Math.cos(swing)).addScaledVector(lf, Math.sin(swing));
      shaft.copy(D).multiplyScalar(Math.cos(el)).addScaledVector(UP, Math.sin(el)).normalize();
      butt.set(st.x, TOP + 0.93 + 0.14 * high + 0.04 * drag, st.z).addScaledVector(D, 0.2 - 0.07 * drag - 0.05 * high).addScaledVector(lf, -0.13);
      this.hoe.position.copy(butt).addScaledVector(shaft, 0.4);
      const z = B.copy(UP).multiplyScalar(-1).addScaledVector(shaft, shaft.y).normalize();
      this.hoe.quaternion.setFromRotationMatrix(M.makeBasis(A.crossVectors(shaft, z), shaft, z));
    };
    const hand = (s: 1 | -1) => (t: number, c: Contact) => {
      place(t);
      c.fist = true; c.at.copy(butt).addScaledVector(shaft, s < 0 ? 0.04 : 0.31); c.into.copy(shaft); c.fingers.copy(lf).multiplyScalar(-s * 0.85).addScaledVector(UP, -0.6); c.curl = 1; c.weight = 1;
      return true;
    };
    this.up.start({
      stand: st, seconds: END, hint: '一锄一锄，把土翻松…', eyes: new THREE.Vector3(st.x, SOIL, b.z), bow: this.ctx.player.character.headless ? 0.4 : 0.8, hands: { R: hand(-1), L: hand(1) },
      run: (t, was) => {
        place(t); this.hoe.visible = t < END - 0.1;
        for (let k = 0; k < N; k++) if (was < (k + 0.6) * BEAT && t >= (k + 0.6) * BEAT) {
          A.copy(butt).addScaledVector(shaft, 1.14);
          this.sound('step_gravel', A.x, SOIL, A.z, 0.55, 0.7); this.sound('step_mud', A.x, SOIL, A.z, 0.3, 0.8);
          for (let i = 0; i < 9; i++) this.puffs().emit(A.x + (Math.random() - 0.5) * 0.15, SOIL + 0.02, A.z + (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 1.1, 0.7 + Math.random() * 0.9, (Math.random() - 0.5) * 1.1, 0.022 + 0.02 * Math.random(), 0, 0.5, 0.1, 0.055, 0.03, 1, 0.4, 7);
          if (k === 1) { b.dug = true; b.crop = null; b.since = b.wet = b.picked = 0; this.beds.save(b); this.beds.refresh(); }
        }
      },
      done: (ok) => { this.hoe.visible = false; if (ok) this.ctx.notify(this.seed < 0 ? '土松好了，去工具棚拿一包种子吧' : `土松好了，可以种${CROPS[this.seed].name}了`); },
    });
  }

  // ---------------------------------------------------------------- sow
  private sow(b: Bed): void {
    const own = this.ctx.player.character.headless, crop = CROPS[this.seed], st = this.before(b, 0, 1.2), y = SOIL, SPOTS = own ? [-0.22, -0.02, 0.2] : [-0.42, 0, 0.42],       // (all within sight of one's own eyes)
      T0 = 0.9, STEP = 1.15, END = T0 + 3 * STEP + 0.4, z = b.z + st.side * 0.42, bag = new THREE.Vector3();
    const where = () => bag.set(st.x, y + 0.27, z).addScaledVector(LEFT, 0.16).addScaledVector(AHEAD, own ? 0.1 : -0.16);
    this.knees.start({
      at: { x: st.x, y, z }, yaw: st.yaw, seconds: END, far: 0.44, bow: [0.75, 0.25], eyes: new THREE.Vector3(st.x, y + 0.1, z).addScaledVector(ahead(st.yaw, new THREE.Vector3()), own ? 0.26 : 0.1), hint: '一粒一粒撒进沟里，再盖上土…',
      hands: {
        L: (_t, c) => { where(); c.fist = false; c.at.copy(bag).addScaledVector(LEFT, 0.045); c.into.copy(LEFT).multiplyScalar(-1).addScaledVector(UP, 0.2).normalize(); c.fingers.copy(AHEAD).addScaledVector(UP, 0.3); c.curl = 0.62; return true; },
        R: (t, c) => {
          const n = Math.min(2, Math.max(0, Math.floor((t - T0) / STEP))), f = (t - T0) / STEP - n, dip = t < T0 ? 1 : 1 - smooth(0.05, 0.3, f) + smooth(0.85, 1, f);
          where();
          A.copy(bag).addScaledVector(UP, 0.075); B.set(st.x, y + 0.14 + 0.02 * Math.sin(f * 20) * (1 - dip), z).addScaledVector(LEFT, -SPOTS[n]).addScaledVector(AHEAD, (own ? 0.24 : 0.1) + 0.12 * smooth(0.3, 0.8, f));
          c.fist = false; c.at.copy(B).lerp(A, Math.min(1, dip)); c.into.copy(UP).multiplyScalar(-1); c.fingers.copy(AHEAD).addScaledVector(LEFT, 0.35).addScaledVector(UP, -0.4); c.curl = 0.55; c.weight = 1;
          return true;
        },
      },
      run: (t, was) => {
        where(); this.bag.visible = t > 0.25 && t < END - 0.35; this.bag.position.copy(bag); this.bag.rotation.set(0.25, st.yaw, 0);
        for (let k = 0; k < 3; k++) if (was < T0 + (k + 0.45) * STEP && t >= T0 + (k + 0.45) * STEP) {
          this.sound('step_sand', st.x, y, z, 0.35, 1.5);
          for (let i = 0; i < 6; i++) { A.set(st.x, y + 0.1, z).addScaledVector(LEFT, -SPOTS[k]).addScaledVector(AHEAD, 0.15); this.puffs().emit(A.x + (Math.random() - 0.5) * 0.08, A.y, A.z + (Math.random() - 0.5) * 0.08, 0, -0.2, 0, 0.011, 0, 0.22, 0.75, 0.6, 0.32, 1, 0, 6); }
        }
      },
      done: (ok) => {
        this.bag.visible = false;
        if (!ok) return;
        b.crop = crop; b.since = b.wet = b.picked = 0; this.seed = -1; this.beds.save(b); this.beds.refresh(); this.ctx.store.add('garden.sown');
        this.ctx.notify(this.water > 0 ? `${crop.name}种下了，浇点水就会发芽` : `${crop.name}种下了，去石槽接一壶水来浇`);
      },
    });
  }

  // ---------------------------------------------------------------- water
  private fill(): void {
    const s = Math.sin(TROUGH.yaw), c0 = Math.cos(TROUGH.yaw), sp = this.spout, yaw = TROUGH.yaw + Math.PI, st = { x: sp.x + s * 0.6, z: sp.z + c0 * 0.6, yaw, y: TOP }, lf = left(yaw, new THREE.Vector3()), fw = ahead(yaw, new THREE.Vector3()), END = 3.6, grip = new THREE.Vector3();
    const pose = (t: number) => { const k = smooth(0.2, 0.8, t) * (1 - smooth(END - 0.9, END - 0.35, t)); grip.set(st.x, TOP + 0.95, st.z).addScaledVector(fw, 0.4).addScaledVector(lf, -0.16); A.set(sp.x, TOP + 0.83, sp.z).addScaledVector(fw, -0.045); grip.lerp(A, k); };
    this.up.start({
      stand: st, seconds: END, hint: '山泉慢慢灌满水壶…', eyes: new THREE.Vector3(sp.x, TOP + 0.7, sp.z), bow: this.ctx.player.character.headless ? 0.6 : 0.95,
      hands: { R: (t, c) => { pose(t); c.fist = true; c.at.copy(grip); c.into.copy(lf); c.fingers.copy(fw).addScaledVector(UP, -0.45); c.curl = 1; return true; } },
      run: (t, was) => {
        pose(t); this.can.visible = t < END - 0.15; this.can.position.copy(grip); this.can.rotation.set(0, yaw + Math.PI / 2, 0);
        this.stream.scale.y = t > 0.75 && t < END - 0.95 ? 0.36 : 1;
        if (was < 0.8 && t >= 0.8) this.sound('pour', sp.x, sp.y, sp.z, 0.5, 1.1);
        if (was < 2 && t >= 2) this.sound('pour', sp.x, sp.y, sp.z, 0.4, 1.35);
      },
      done: (ok) => { this.can.visible = false; this.stream.scale.y = 1; if (ok) { this.water = CAN; this.ctx.notify('壶满了，够浇四块地'); } },
    });
  }

  private pour(b: Bed): void {
    const st = this.before(b, 0.36, 0.6), END = 3.8, fwd = new THREE.Vector3(), lf = new THREE.Vector3(), grip = new THREE.Vector3(), pl = this.ctx.player, rose = new THREE.Vector3(), first = !b.since;
    const pose = (t: number) => {
      const yaw = st.yaw + 0.62 * Math.sin((t - 0.6) * 1.9) * smooth(0.5, 1, t) * (1 - smooth(END - 0.8, END - 0.3, t)), tip = smooth(0.45, 0.85, t) * (1 - smooth(END - 0.85, END - 0.45, t));
      ahead(yaw, fwd); left(yaw, lf);
      if (pl.state === 'pose') pl.yaw = yaw;
      grip.set(st.x, TOP + 1.0 + 0.16 * tip, st.z).addScaledVector(fwd, 0.4 + 0.05 * tip).addScaledVector(lf, -0.12);
      this.can.position.copy(grip); this.can.quaternion.setFromEuler(new THREE.Euler(0.62 * tip, yaw, 0, 'YXZ'));
      return tip;
    };
    this.up.start({
      stand: st, seconds: END, hint: '细细地浇一遍…', eyes: new THREE.Vector3(st.x, SOIL + 0.1, b.z), bow: this.ctx.player.character.headless ? 0.12 : 0.3,
      hands: {
        R: (t, c) => { const tip = pose(t); c.fist = true; c.at.copy(grip); c.into.copy(fwd).addScaledVector(UP, -0.7 * tip); c.fingers.copy(lf).multiplyScalar(0.5).addScaledVector(UP, -0.8).addScaledVector(fwd, 0.3); c.curl = 1; return true; },
        L: (t, c) => { c.weight = pose(t); c.fist = false; this.can.updateMatrixWorld(); c.at.set(0.0, -0.25, -0.03).applyMatrix4(this.can.matrixWorld).addScaledVector(lf, 0.122); c.into.copy(lf).multiplyScalar(-1).addScaledVector(UP, 0.3).normalize(); c.fingers.copy(fwd); c.curl = 0.16; return true; },
      },
      run: (t, was) => {
        const tip = pose(t);
        this.can.visible = t > 0.1 && t < END - 0.12;
        if (tip > 0.75) {
          this.can.updateMatrixWorld(); rose.set(0, -0.055, 0.32).applyMatrix4(this.can.matrixWorld);
          for (let i = 0; i < 4; i++) this.puffs().emit(rose.x + (Math.random() - 0.5) * 0.06, rose.y + (Math.random() - 0.5) * 0.03, rose.z + (Math.random() - 0.5) * 0.06, fwd.x * 0.75 + (Math.random() - 0.5) * 0.35, 0.25 + Math.random() * 0.2, fwd.z * 0.75 + (Math.random() - 0.5) * 0.35, 0.014, 0, 0.5, 0.75, 0.9, 1, 0.8, 0.1, 8.5);
        }
        for (const q of [0.8, 1.7, 2.5]) if (was < q && t >= q) this.sound('pour', b.x, SOIL, b.z, 0.3, 1.6);
        if (was < 1.9 && t >= 1.9) {
          const now = this.now();
          if (first) { b.since = now; this.beds.sprouted(b); } else if (this.beds.age(b) < RIPE) b.since -= 3;       // a second and a third drink makes them grow faster
          b.wet = now; this.beds.save(b); this.beds.refresh();
        }
      },
      done: (ok) => { this.can.visible = false; if (!ok) return; this.water--; this.ctx.notify(first ? `看，${b.crop?.name ?? ''}发芽了！明天这个时候就能收` : '喝饱了水，长得更快了'); },
    });
  }

  // ---------------------------------------------------------------- pick
  /** What is ripe and within reach from this side: the row in the middle and the nearer one. */
  private within(b: Bed, side: number): { k: number; s: THREE.Vector3 }[] { return b.crop!.plants.map((_, k) => k).filter((k) => this.beds.ready(b, k) && b.crop!.plants[k][1] * side > -0.1).map((k) => ({ k, s: this.beds.spot(b, k, new THREE.Vector3()) })); }
  private pick(b: Bed): void {
    const crop = b.crop!, p = this.ctx.player.pos, tall = crop.grip > 0.8, big = crop.id === 'Pumpkin' || crop.id === 'Cabbage', st = this.before(b, tall ? 0.3 : 0, 1.7);
    const list = this.within(b, st.side).sort((u, v) => Math.abs(u.s.x - p.x) - Math.abs(v.s.x - p.x)), near = list[0], way0 = (list[1]?.s.x ?? near.s.x) < near.s.x ? -1 : 1;
    // one after the other along the bed, up to three; standing, one
    const go = tall ? [near] : [near, ...list.slice(1).filter((q) => (q.s.x - near.s.x) * way0 > 0)].slice(0, 3), STEP = 1.6, T0 = 0.5, END = T0 + go.length * STEP + 0.35, SHIFT = 0.27;
    const fwd = ahead(st.yaw, new THREE.Vector3()), lf = left(st.yaw, new THREE.Vector3()), turn = new THREE.Quaternion(), goal = new THREE.Vector3(), rim = new THREE.Vector3(), into = new THREE.Vector3(), edge = b.z + st.side * BED.lz, pl = this.ctx.player;
    const now = (t: number) => { const n = Math.min(go.length - 1, Math.max(0, Math.floor((t - T0) / STEP))); return { n, f: (t - T0) / STEP - n, q: go[n] }; };
    /** along the bed: on to the next plant at the beginning of each */
    const along = (t: number) => { const { n, f, q } = now(t); return n ? mix(go[n - 1].s.x, q.s.x, smooth(0, SHIFT, f)) : q.s.x; };
    const grab = (q: (typeof go)[0]) => goal.copy(q.s).setY(SOIL + crop.grip).addScaledVector(fwd, tall ? -0.06 : crop.whole ? 0 : -0.1);
    /** where the thing in the hand is, `f` 0..1 through one of them: at the plant, up, over the basket at their right */
    const way = (t: number, out: THREE.Vector3) => {
      const { f, q } = now(t), lift = smooth(0.5, 0.62, f), over = smooth(0.62, 0.86, f);
      rim.set(along(t), TOP + 0.02, edge + st.side * 0.2).addScaledVector(lf, -0.4);
      grab(q); out.copy(goal); out.y += lift * (crop.whole ? 0.24 : 0.07); out.addScaledVector(fwd, -0.1 * lift);
      if (tall) into.set(st.x, TOP + 0.95, st.z).setX(q.s.x).addScaledVector(lf, -0.3).addScaledVector(fwd, 0.12); else into.copy(rim).setY(TOP + 0.36);
      return out.lerp(into, over);
    };
    const eyes = new THREE.Vector3(), own = pl.character.headless;
    const run = (t: number, was: number) => {
      const { n, f, q } = now(t), w = now(was), carry = f > 0.5 && f < 0.93 && t > T0 && t < END;
      way(t, B); pl.pos.x = along(t); eyes.set(pl.pos.x, SOIL + 0.1, q.s.z).addScaledVector(fwd, own ? 0.08 : 0);
      this.basket.visible = !tall && t > 0.15 && t < END - 0.1; this.basket.position.copy(rim); this.basket.rotation.y = 1.2;
      if (carry) { B.addScaledVector(UP, crop.whole ? -0.02 : -0.045); turn.setFromAxisAngle(lf, crop.id === 'Corn' ? 0.5 : crop.id === 'Carrot' ? 0.25 * Math.sin(f * 9) : 0); }
      this.beds.item(0, carry ? crop.id : null, B, turn);
      if ((w.n < n || (w.n === n && w.f < 0.5)) && f >= 0.5 && t > T0 && !(b.picked >> q.k & 1)) {
        b.picked |= 1 << q.k; b.last = this.now(); this.beds.save(b); this.beds.refresh();
        this.sound(crop.whole ? 'step_mud' : 'twig', q.s.x, SOIL + 0.3, q.s.z, 0.4, crop.whole ? 1.1 : 1.5); this.sound('rustle', q.s.x, SOIL + 0.3, q.s.z, 0.25, 1.3);
        this.have(crop.id, 1);
      }
      // what is in the basket already comes along with it
      if (!tall) for (let k = 0; k < 3; k++) this.beds.item(1 + k, (k < n || (k === n && f >= 0.93)) && this.basket.visible ? crop.id : null, A.copy(rim).addScaledVector(lf, [0.05, -0.06, 0][k]).addScaledVector(fwd, [0.03, 0.02, -0.06][k]).addScaledVector(UP, crop.id === 'Pumpkin' ? 0.2 + 0.05 * k : 0.13 + 0.02 * k), Q.setFromAxisAngle(D.set(Math.cos(k * 2), 0, Math.sin(k * 2)), 1.25), big ? 0.72 : 1);
    };
    const R = (t: number, c: Contact) => {
      const { n, f } = now(t), closed = smooth(0.36, 0.48, f) * (1 - smooth(0.88, 0.97, f));
      way(t, c.at);
      if (n && f < 0.42) c.at.lerp(A.copy(rim).setY(TOP + 0.36), 1 - smooth(0, 0.34, f));                 // back from the basket
      if (t < T0 || f < 0.42) c.at.addScaledVector(fwd, -0.14 * (1 - smooth(0.2, 0.4, t < T0 ? 0 : f)));
      c.fist = false; c.at.addScaledVector(lf, big ? -0.13 : -0.035).addScaledVector(UP, big ? 0.02 : 0.01); c.into.copy(lf).addScaledVector(fwd, 0.25).addScaledVector(UP, crop.whole ? -0.5 : 0.1).normalize(); c.fingers.copy(fwd).addScaledVector(UP, crop.whole ? -0.75 : -0.15); c.curl = mix(0.25, big ? 0.4 : 0.72, closed); c.weight = 1;
      return true;
    };
    /** the left hand holds the stalk, helps with what is big, and rests on the edge of the bed in between */
    const Lh = (t: number, c: Contact) => {
      const { f } = now(t);
      c.fist = false; c.weight = 1;
      if (tall) { way(t, c.at); c.at.copy(goal).addScaledVector(lf, 0.09).addScaledVector(UP, -0.12); c.into.copy(lf).multiplyScalar(-1); c.fingers.copy(fwd).addScaledVector(UP, 0.4); c.curl = 0.6; return true; }
      const help = big ? smooth(0.24, 0.38, f) * (1 - smooth(0.6, 0.72, f)) : 0;
      A.set(along(t), TOP + 0.3, edge - st.side * 0.01).addScaledVector(lf, 0.24);
      if (help > 0) { way(t, B); B.addScaledVector(lf, 0.13).addScaledVector(UP, 0.02); A.lerp(B, help); }
      c.at.copy(A); c.into.copy(UP).multiplyScalar(help - 1).addScaledVector(lf, -help).normalize(); c.fingers.copy(fwd).addScaledVector(lf, 0.3); c.curl = 0.35;
      return true;
    };
    const done = (ok: boolean) => {
      this.basket.visible = false; for (let k = 0; k < 4; k++) this.beds.item(k, null);
      if (crop.whole && crop.plants.every((_, k) => b.picked >> k & 1)) { b.crop = null; b.dug = false; b.since = b.wet = b.picked = 0; this.beds.save(b); this.beds.refresh(); }
      if (ok) this.ctx.notify(`菜篮里有 ${this.have(crop.id)} ${crop.one}${crop.name}了${this.ctx.store.get('garden.cooked') ? '' : '，可以拿到东边的灶台煮汤'}`);
      this.ctx.store.add('garden.picked', go.length);
    };
    const hint = crop.whole ? '握住叶子根部，往上拔…' : '托住果子，轻轻一拧…';
    if (tall) this.up.start({ stand: { x: near.s.x, z: st.z, yaw: st.yaw, y: TOP }, seconds: END, hands: { R, L: Lh }, hint, eyes: new THREE.Vector3(near.s.x, SOIL + crop.grip, near.s.z), run, done });
    else this.knees.start({ at: { x: near.s.x, y: SOIL + crop.grip * 0.6, z: b.z + st.side * 0.34 }, yaw: st.yaw, far: 0.52, bow: [0.95, 0.5], eyes, seconds: END, hint, hands: { R, L: Lh }, run, done });
  }

  // ---------------------------------------------------------------- the trees
  /** The fruit that hangs low, one batch of its own. */
  private fruit(): void {
    const s = this.ctx.store, m = this.ctx.models;
    TREES.forEach((t, i) => {
      const f = FRUITS[t.kind];
      for (const [a, r, y] of PICKS[t.kind]) {
        const X = Math.cos(a) * r * t.size, Z = Math.sin(a) * r * t.size, c = Math.cos(t.yaw), q = Math.sin(t.yaw), [x, z] = at(t.x + X * c + Z * q, t.z - X * q + Z * c);
        this.hangs.push({ tree: i, x, y: LOW - 0.03 + y * t.size, z, what: f.id, name: f.name, one: f.one, gone: Math.min(this.now(), s.get(`garden.fruit${this.hangs.length}`)) });
      }
    });
    const kinds = ['Orange', 'Mango', 'Lychee'], parts = kinds.map((k) => m.parts(`item${k}`)[0].lods[0]), look = m.look(m.parts('itemOrange')[0]);
    const b = (this.hung = new THREE.BatchedMesh(this.hangs.length, parts.reduce((n, g) => n + g.getAttribute('position').count, 0), parts.reduce((n, g) => n + g.index!.count, 0), look.mat)), ids = parts.map((g) => b.addGeometry(g.clone()));
    b.castShadow = b.receiveShadow = true; b.sortObjects = false; b.frustumCulled = false; if (look.depth) b.customDepthMaterial = look.depth;
    this.hangs.forEach((h, i) => { const n = b.addInstance(ids[kinds.indexOf(h.what)]); b.setMatrixAt(n, M.makeRotationY(i * 2.4).setPosition(h.x, h.y - (h.what === 'Orange' ? 0.04 : 0.055), h.z)); b.setColorAt(n, new THREE.Color(1, 1, 1)); b.setVisibleAt(n, !h.gone); });
    this.group.add(b);
  }

  private pluck(h: Hang): void {
    const p = this.ctx.player.pos, yaw = Math.atan2(h.x - p.x, h.z - p.z), far = this.ctx.player.character.headless ? 0.42 : 0.3, st = { x: h.x - Math.sin(yaw) * far, z: h.z - Math.cos(yaw) * far, yaw, y: LOW }, fwd = ahead(yaw, new THREE.Vector3()), lf = left(yaw, new THREE.Vector3()), END = 2.3, i = this.hangs.indexOf(h), low = h.what === 'Orange' ? 0.04 : 0.055, o = new THREE.Vector3();
    const pose = (t: number) => { const down = smooth(1.05, 1.75, t); o.set(h.x, h.y - low - 0.05 * smooth(0.75, 0.95, t) * (1 - down), h.z); this.inFront(A); o.lerp(A, down); };
    this.up.start({
      stand: st, seconds: END, hint: '伸手够到它，拧一下…', eyes: new THREE.Vector3(h.x, h.y - 0.05, h.z), bow: 0.1,
      hands: { R: (t, c) => { pose(t); c.fist = false; c.at.copy(o).addScaledVector(lf, -0.03).addScaledVector(UP, -0.03); c.into.copy(lf).addScaledVector(UP, 0.8).normalize(); c.fingers.copy(fwd).addScaledVector(UP, 0.7); c.curl = mix(0.2, 0.66, smooth(0.45, 0.7, t)); return true; } },
      run: (t, was) => {
        pose(t);
        if (was < 1.02 && t >= 1.02) {
          h.gone = this.now(); this.ctx.store.set(`garden.fruit${i}`, h.gone); this.hung!.setVisibleAt(i, false);
          this.sound('twig', h.x, h.y, h.z, 0.45, 1.3); this.sound('rustle', h.x, h.y, h.z, 0.4, 1);
          for (let k = 0; k < 4; k++) this.puffs().emit(h.x + (Math.random() - 0.5) * 0.3, h.y + 0.15, h.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, -0.1, (Math.random() - 0.5) * 0.3, 0.035, 0, 1.6, 0.16, 0.34, 0.07, 1, 1.5, 1.2);
        }
        if (t > 1.02) this.beds.item(0, h.what, o);
      },
      done: () => { if (!h.gone) return; this.hold = { what: h.what, left: 6 }; if (this.ctx.player.character.headless) this.ctx.face(yaw, 0.3); },
    });
  }
  /** Before the chest, where something small is held to look at. */
  private inFront(out: THREE.Vector3): THREE.Vector3 { const ch = this.ctx.player.character, k = ch.height / 1.7; return ch.root.localToWorld(ch.headless ? out.set(-0.13 * k, 1.36 * k, 0.42 * k) : out.set(-0.13 * k, 1.16 * k, 0.32 * k)); }

  /** Three bites, straight from the hand. */
  private eat(what: Produce): void {
    const pl = this.ctx.player, yaw = pl.yaw, st = { x: pl.pos.x, z: pl.pos.z, yaw, y: pl.pos.y }, fwd = ahead(yaw, new THREE.Vector3()), lf = left(yaw, new THREE.Vector3()), BITES = [0.85, 1.85, 2.75], END = 3.5, o = new THREE.Vector3(), say = RAW[what] ?? ['好吃'];
    this.hold = null;
    const pose = (t: number) => { const up = Math.max(...BITES.map((b) => smooth(b - 0.45, b - 0.08, t) * (1 - smooth(b + 0.12, b + 0.5, t)))); this.inFront(o); pl.character.mouth(B).addScaledVector(fwd, 0.055).addScaledVector(UP, -0.03); o.lerp(B, up); return up; };
    this.up.start({
      stand: st, seconds: END, eyes: this.inFront(new THREE.Vector3()), bow: 0,
      hands: { R: (t, c) => { pose(t); c.fist = false; c.at.copy(o).addScaledVector(lf, -0.03).addScaledVector(UP, -0.03); c.into.copy(lf).addScaledVector(UP, 0.7).addScaledVector(fwd, -0.4).normalize(); c.fingers.copy(fwd).addScaledVector(UP, 0.8); c.curl = 0.66; return true; } },
      run: (t, was) => {
        const up = pose(t), n = BITES.filter((b) => t >= b).length;
        BITES.forEach((b) => { if (was < b && t >= b) this.sound('munch', o.x, o.y, o.z, 0.6, 1); if (was < b + 0.45 && t >= b + 0.45) this.sound('munch', o.x, o.y, o.z, 0.3, 1.15); });
        pl.character.face({ jaw: up * (BITES.some((b) => Math.abs(t - b) < 0.1) ? 0.2 : 0.7), chew: t > BITES[0] && up < 0.3 ? 1 : 0, smile: smooth(1, 1.6, t) });
        this.beds.item(0, n < 3 ? what : null, o, undefined, [1, 0.82, 0.6][n]);
      },
      done: (ok) => { this.beds.item(0, null); pl.character.face({}); if (ok) this.ctx.notify(say[Math.floor(Math.random() * say.length)]); },
    });
  }
  /** Something from the basket on the counter, eaten as it is. */
  private taste(what: Produce): void { this.have(what, -1); this.eat(what); }

  // ----------------------------------------------------------------
  update(dt: number): void {
    const pl = this.ctx.player, X = pl.pos.x - MID.x, Z = pl.pos.z - MID.z;
    this.knees.update(dt); this.up.update(dt);
    this.near = Math.abs(X) < LOWER.x + 4 && Z > UPPER.z0 - 6 && Z < LOWER.z1 + 4;
    const seen = this.beds.update(dt);
    this.pool.visible = this.stream.visible = this.hung!.visible = seen;
    this.scarecrow.update(dt, seen);
    if (!seen) return;
    this.cooking.update(dt);
    if (this.near && Math.random() < dt * 9) this.puffs().emit(this.spout.x + (Math.random() - 0.5) * 0.04, TOP + 0.53, this.spout.z + (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.5, 0.35 + 0.3 * Math.random(), (Math.random() - 0.5) * 0.5, 0.014, 0, 0.22, 0.8, 0.92, 1, 0.6, 0.1, 6);
    this.stream.rotation.y += dt * 3; this.stream.scale.x = this.stream.scale.z = 1 + 0.12 * Math.sin(this.stream.rotation.y * 7);
    if ((this.tick -= dt) <= 0) {
      this.tick = 1.5;
      const now = this.now();
      this.hangs.forEach((h, i) => { if (h.gone && now - h.gone > AGAIN) { h.gone = 0; this.ctx.store.set(`garden.fruit${i}`, 0); this.hung!.setVisibleAt(i, true); } });
    }
    if (!this.near && this.seed >= 0) { this.seed = -1; this.ctx.notify('种子包放回架子上了'); }
    // a fruit just picked: held up for a moment, then it goes into the basket
    const h = this.hold;
    if (!h || this.busy) return;
    const ch = pl.character;
    h.left -= dt;
    if (h.left <= 0 || (pl.state !== 'ground' && pl.state !== 'air')) {
      this.hold = null; this.beds.item(0, null); const n = this.have(h.what, 1);
      this.sound('bag', pl.pos.x, pl.pos.y + 1, pl.pos.z, 0.3, 1.3); this.ctx.notify(`放进菜篮了，一共 ${n} ${NAMES[h.what][1]}${NAMES[h.what][0]}`);
      return;
    }
    ch.root.updateWorldMatrix(true, false); this.inFront(A); this.beds.item(0, h.what, A);
    ahead(pl.yaw, F); left(pl.yaw, L);
    ch.reach('R', B.copy(A).addScaledVector(L, -0.03).addScaledVector(UP, -0.03), { palm: true, stick: D.copy(F).multiplyScalar(-0.3).addScaledVector(L, -0.8).addScaledVector(UP, 0.6).normalize(), knuckles: F, weight: Math.min(1, h.left * 3), idle: true });
    ch.fingers('R', 0.66, 1);
  }
}
