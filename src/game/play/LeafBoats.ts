import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import { ROCKS } from '../../world/RiverTrip';
import type { Offer } from '../Interact';
import { Knees, LEFT } from '../turtles/kneel';
import { smooth, type PlayCtx, type Toy } from './kit';

/** At the way out of the pool: the flat stone the leaf lies on, where it is set on the water, and which way one kneels. */
const BANK = { stone: { x: 24.13, z: -40.45, yaw: 0.5 }, water: { x: 24.0, z: -40.86 }, yaw: -1.75 };
/** The log at the hamlet where the nets are mended: the first of the row, from its middle, and how far apart they stand. */
const LOG = { x: 253.5, z: 275.0, first: 0.42, gap: 0.115 }, KEPT = 5;
/** Seconds: the hands close round it, over the water, on the water, a push, up again. */
const TAKE = 0.9, OVER = 1.9, DOWN = 2.5, PUSH = 3.0, END = 4.0;
/** How deep the keel lies. */
const DRAFT = 0.012;
const V = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/**
 * Leaf boats: a leaf with a twig for a mast lies on a stone by the plunge pool. Set on the water it goes down the brook and
 * the whole river. The morning after, it stands on a log far below, in a row with those that came before it.
 */
export class LeafBoats implements Toy {
  private knees: Knees; private boat: THREE.Group; private row: THREE.Group[] = []; private stone: THREE.Group;
  private lies = new THREE.Vector3(); private wet: number;
  /** the river from the pool to the sea, every half metre: x, height of the water, z, half its width */
  private way: Float32Array; private rocks: [number, number, number][];
  private mode: 'stone' | 'hand' | 'sail' | 'gone' = 'stone';
  private s = 0; private off = 0; private v = 0; private yaw = 0; private gone = 0; private tick = 0;

  constructor(private ctx: PlayCtx, private today: () => number) {
    const w = ctx.world, m = ctx.models, b = BANK.stone;
    this.knees = new Knees(ctx);
    this.boat = m.spawn('leafBoat'); this.stone = m.spawn('stepStoneB'); this.boat.rotation.order = 'YXZ';
    // it stands in the shallows, its top a hand above the water
    this.wet = w.waterAt(BANK.water.x, BANK.water.z, 0);
    this.stone.rotation.y = b.yaw; this.stone.scale.set(0.5, 1.1, 0.5);
    this.stone.position.set(b.x, this.wet + 0.07 - new THREE.Box3().setFromObject(this.stone).max.y, b.z);
    ctx.group.add(this.stone, this.boat);
    this.lies.set(b.x, this.wet + 0.09, b.z);
    for (let i = 0; i < KEPT; i++) {
      const g = m.spawn('leafBoat'), x = LOG.x + LOG.first + i * LOG.gap;
      g.position.set(x, w.groundAt(x, LOG.z, w.terrainAt(x, LOG.z) + 1) + 0.022, LOG.z + 0.015 * Math.sin(i * 2.3)); g.rotation.y = Math.PI + 0.12 * Math.sin(i * 4.1); g.scale.setScalar(0.94 + 0.05 * Math.sin(i * 7));
      g.visible = false; ctx.group.add(g); this.row.push(g);
    }
    this.way = this.course();
    this.rocks = ROCKS.map(([s, o, r]) => { const p = w.river.beside(s, o); return [p.x, p.z, r]; });
    this.lay(); this.shelf();
  }

  /** The same curve that the water is drawn along, from where the boat is set down. */
  private course(): Float32Array {
    const line = this.ctx.world.meta.river, at = BANK.water, pts = [[at.x, this.wet, at.z, 2.5], [22.6, this.wet, -39.6, 3.2], ...line.slice(2)], raw: number[][] = [], out: number[] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
      for (let q = 0; q < 8; q++) { const t = q / 8; raw.push([0, 1, 2, 3].map((k) => k === 1 || k === 3 ? b[k] + (c[k] - b[k]) * t : 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
    }
    let walked = 0, next = 0;
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1], b = raw[i], l = Math.hypot(b[0] - a[0], b[2] - a[2]);
      while (next <= walked + l) { const t = (next - walked) / (l || 1); out.push(...a.map((u, k) => (u + (b[k] - u) * t) * (k === 3 ? 0.5 : 1))); next += 0.5; }
      walked += l;
    }
    // as high as the water is drawn there
    const top = this.ctx.world.brook;
    for (let i = 0, k = 0; i < out.length && top.length; i += 4) {
      const far = (j: number): number => (top[j * 3] - out[i]) ** 2 + (top[j * 3 + 2] - out[i + 2]) ** 2;
      while ((k + 2) * 3 < top.length && far(k + 1) < far(k)) k++;
      const j = k > 0 && far(k - 1) < far(k + 1) ? k - 1 : k, ax = top[j * 3], az = top[j * 3 + 2], bx = top[j * 3 + 3] - ax, bz = top[j * 3 + 5] - az, t = Math.min(1, Math.max(0, ((out[i] - ax) * bx + (out[i + 2] - az) * bz) / (bx * bx + bz * bz || 1)));
      const y = top[j * 3 + 1] + (top[j * 3 + 4] - top[j * 3 + 1]) * t;
      out[i + 1] = i < 40 ? out[i + 1] + (y - out[i + 1]) * i / 40 : y;
    }
    return new Float32Array(out);
  }
  private get end(): number { return this.way.length / 8 - 12; }
  private at(s: number, k: number): number { const f = Math.min(this.way.length / 4 - 1.001, Math.max(0, s * 2)), i = Math.floor(f), a = this.way[i * 4 + k]; return a + (this.way[i * 4 + 4 + k] - a) * (f - i); }

  get busy(): boolean { return this.knees.busy; }

  private lay(): void { this.mode = 'stone'; this.boat.visible = true; this.boat.position.copy(this.lies); this.boat.rotation.set(0, 2.2, 0); }

  /** Those that have come down by this morning stand in the row; he keeps the last five. */
  private shelf(near = true): void {
    const st = this.ctx.store, sent = st.get('leaf.sent'), day = this.today(), late = st.get('leaf.day') === day + 1 ? st.get('leaf.late') : 0, n = near ? Math.min(KEPT, sent - late) : 0;
    if (n > 0 && !st.get('leaf.kept')) st.set('leaf.kept', 1);
    this.row.forEach((g, i) => { g.visible = i < n; });
  }

  offer(player: Player): Offer | null {
    if (this.busy || this.mode !== 'stone') return null;
    const p = player.pos;
    if (Math.abs(p.y - this.lies.y) > 1 || Math.hypot(p.x - this.lies.x, p.z - this.lies.z) > 1.7) return null;
    return { text: '把叶子小船放进水里', act: () => this.launch() };
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { if (this.busy) hint(this.knees.hint); }

  private launch(): void {
    const at = BANK.water, water = new THREE.Vector3(at.x, this.wet + DRAFT, at.z), yaw = BANK.yaw, eyes = this.lies.clone(), here = new THREE.Vector3(), first = this.boat.rotation.y, bow = yaw + 0.5, own = this.ctx.player.character.headless;
    const where = (t: number): THREE.Vector3 => {
      const k = smooth(TAKE, OVER, t), d = smooth(OVER, DOWN, t);
      here.copy(this.lies).lerp(V.copy(water).setY(Math.max(water.y, this.lies.y) + 0.16), k); here.y += 0.14 * Math.sin(k * Math.PI);
      return here.lerp(water, d).addScaledVector(W.set(Math.sin(bow), 0, Math.cos(bow)), 0.1 * smooth(DOWN, PUSH, t));
    };
    // a hand on either side of the hull
    const hold = (side: number) => (t: number, c: Contact): boolean => {
      if (t > PUSH + 0.15 || (side < 0 && t < TAKE + 0.15)) return false;
      const open = 0.05 * smooth(PUSH - 0.1, PUSH + 0.1, t);
      c.at.copy(where(t)).addScaledVector(LEFT, side * (0.052 + open)); c.at.y += 0.012;
      c.into.copy(LEFT).multiplyScalar(-side); c.fingers.set(Math.sin(yaw), -0.25, Math.cos(yaw)); c.curl = 0.35; c.fist = false;
      return true;
    };
    this.knees.start({
      at: { x: at.x, y: this.wet, z: at.z }, yaw, seconds: END, far: own ? 0.4 : 0.42, bow: [0.98, 0.6], eyes, hint: '轻轻放下，推它一把…', hands: { L: hold(1), R: hold(-1) },
      run: (t, was) => {
        if (this.mode === 'stone' && t > TAKE) this.mode = 'hand';
        const p = where(t); eyes.copy(p); if (own && was === 0) this.ctx.player.gaze = eyes;      // (right down at it)
        if (this.mode === 'hand') { this.boat.position.copy(p); this.boat.rotation.set(0.05 * Math.sin(t * 5) * smooth(OVER, DOWN, t), first + (Math.atan2(Math.sin(bow - first), Math.cos(bow - first))) * smooth(TAKE, OVER, t), 0); }
        if (was < DOWN && t >= DOWN) this.ctx.audio.playAt('splash_small', p.x, p.y, p.z, 0.12, 2, 15);
        if (was < PUSH && t >= PUSH) this.sail(p);
      },
      done: (ok) => { if (this.ctx.player.gaze === eyes) this.ctx.player.gaze = null; if (!ok && this.mode === 'hand') this.lay(); },
    });
  }

  private sail(p: THREE.Vector3): void {
    this.mode = 'sail'; this.s = 0.1; this.off = 0; this.v = 0.3; this.yaw = this.boat.rotation.y; this.boat.position.copy(p);
    const st = this.ctx.store, day = this.today() + 1;
    st.set('leaf.late', st.get('leaf.day') === day ? st.get('leaf.late') + 1 : 1); st.set('leaf.day', day); st.add('leaf.sent');
  }

  /** With the current: quick where it falls, round the boulders, turning a little to and fro. */
  private drift(dt: number, time: number): void {
    const s = this.s, fall = Math.max(0, (this.at(s - 0.8, 1) - this.at(s + 0.8, 1)) / 1.6), want = Math.min(3.6, 0.55 + 0.6 * smooth(4, 14, s) + 4.4 * Math.sqrt(fall));
    this.v += (want - this.v) * (1 - Math.exp(-dt * 1.2)); this.s += this.v * dt;
    const x = this.at(s, 0), z = this.at(s, 2), dx = this.at(s + 0.6, 0) - this.at(s - 0.6, 0), dz = this.at(s + 0.6, 2) - this.at(s - 0.6, 2), l = Math.hypot(dx, dz) || 1, half = this.at(s, 3);
    let side = smooth(6, 20, s) * Math.min(1, half * 0.3) * Math.sin(s * 0.17);
    for (const [rx, rz, r] of this.rocks) {
      const ahead = ((rx - x) * dx + (rz - z) * dz) / l, o = (-(rx - x) * dz + (rz - z) * dx) / l;
      if (ahead > -1.6 && ahead < 3 && Math.abs(side - o) < r + 0.3) side = o + (o > 0 ? -1 : 1) * (r + 0.3);
    }
    this.off += (side - this.off) * (1 - Math.exp(-dt * 1.1));
    const g = this.boat, rough = Math.min(1, fall * 5), y = this.at(s, 1);
    g.position.set(x - dz / l * this.off, y + DRAFT + 0.006 * Math.sin(time * 2.3) + 0.03 * rough * Math.sin(time * 9), z + dx / l * this.off);
    const to = Math.atan2(dx, dz) + 0.45 * Math.sin(time * 0.6) * (1 - rough), d = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw));
    this.yaw += d * (1 - Math.exp(-dt * 1.3));
    g.rotation.set(Math.atan2(this.at(s - 0.3, 1) - this.at(s + 0.3, 1), 0.6) + 0.12 * rough * Math.sin(time * 8), this.yaw, 0.05 * Math.sin(time * 1.9) + 0.14 * rough * Math.sin(time * 7 + 1));
  }

  update(dt: number, time: number): void {
    this.knees.update(dt);
    const p = this.ctx.player.pos, c = this.ctx.camera.position, near = (q: THREE.Vector3, r: number) => Math.hypot(c.x - q.x, c.z - q.z) < r;
    this.stone.visible = near(this.lies, 60);
    if (this.mode === 'stone') this.boat.visible = near(this.lies, 40);
    else if (this.mode === 'sail') {
      this.drift(dt, time);
      this.boat.visible = near(this.boat.position, 70);
      if (this.s > this.end || Math.hypot(p.x - this.boat.position.x, p.z - this.boat.position.z) > 130) { this.mode = 'gone'; this.gone = 0; this.boat.visible = false; }
    } else if (this.mode === 'gone') { this.gone += dt; if (this.gone > 20 && !near(this.lies, 45)) this.lay(); }
    if ((this.tick -= dt) < 0) { this.tick = 1.5; const d = Math.hypot(c.x - LOG.x, c.z - LOG.z); if (d > 25) this.shelf(d < 60); }
  }
}
