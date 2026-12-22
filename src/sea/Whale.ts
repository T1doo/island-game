import * as THREE from 'three';
import { GLSL_COMMON, G } from '../render/globals';
import { ISLES } from '../world/Bay';
import type { World } from '../world/World';
import { hash2 } from './noise';
import { SKIN_GAIN } from './skins';
import { Marks, Spray } from './whaleWater';
import { whale, WHALE, whaleSkin } from './whaleModel';

const N = 24, CRUISE = 2.1;
const clamp = THREE.MathUtils.clamp, sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Smooth through points [time, value]. */
const along = (keys: [number, number][], t: number): number => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const [a, x] = keys[i - 1], [b, y] = keys[i]; return x + (y - x) * sm(a, b, t); }
  return keys[keys.length - 1][1];
};

// ---- What it does, in seconds from the first swell under the surface.
/** it comes up to breathe (the middle of its back is highest then) */
const BREATHS = [6, 33];
/** it lies on its side and holds a flipper into the air */
const ROLL = { from: 15.5, up: 19, down: 23, to: 26.5 };
/** it goes down for good: from here on the tail comes up */
const DIVE = 35;
const TAIL = { up: DIVE + 5, gone: DIVE + 13.5 };
const END = DIVE + 62;
/** the nose of the whale at time t: how deep */
const depthAt = (t: number): number => {
  let y = -4.6;
  for (const b of BREATHS) { const u = clamp(Math.abs(t - b) / 6.6, 0, 1); y = Math.max(y, -4.6 + 4.05 * Math.pow(Math.cos(u * Math.PI / 2), 2)); }
  return Math.max(y, -4.6 + 3.7 * sm(ROLL.from - 1.5, ROLL.up, t) * (1 - sm(ROLL.to, ROLL.to + 4, t)));
};
// The dive: the angles (degrees, down) of the front and the back of the body, of the flukes against it, and how deep its middle is.
const FRONT: [number, number][] = [[0, 6], [3.6, 50], [7.2, 80]], BACK: [number, number][] = [[1, -2], [3.8, 12], [7.4, 66], [10.5, 86]], FLUKES: [number, number][] = [[2.5, 0], [6, -34], [8.2, -6], [10.5, 14]];
const MIDDLE: [number, number][] = [[0, -0.6], [2.6, -0.3], [4.6, -1.3], [7.3, -4.7], [9.3, -5.7], [11.5, -10.5], [15, -24], [19, -42]];

/** Where somebody stands who can see far over the sea, and how far off the whale may be from there. */
export interface Lookout { near: number; far: number; /** how large it is, against a whale of fifteen metres: the farther away, the larger */ size: number; /** and at the far end, if it is to be larger there */ farSize?: number; vx?: number; vz?: number; /** what stands close by and covers a strip of the sea: the lamp of the lighthouse, the player's own back */ posts?: { x: number; z: number; r: number }[] }

export interface WhaleHost {
  hour: () => number;
  camera: THREE.PerspectiveCamera;
  /** a place with a view, or null */
  lookout: () => Lookout | null;
  /** nothing covers the picture: no menu, map or book */
  watching: () => boolean;
  /** has the player ever seen it, and what happens when they have */
  known: () => boolean; seen: () => void;
  /** the breath and the slap of a flipper, heard from afar */
  sound: (what: 'blow' | 'slap', x: number, y: number, z: number) => void;
}

/** The stone islands off the bay as columns: x, z, radius. */
const STONES = ISLES.flatMap((i) => i.rocks.map(([x, z, r]) => [i.x + Math.cos(i.yaw) * x + Math.sin(i.yaw) * z, i.z - Math.sin(i.yaw) * x + Math.cos(i.yaw) * z, r])), STONE_TOP = 44;
const P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
interface Step { x: number; z: number; yaw: number }

/**
 * A whale that passes far out on some evenings. Nothing announces it and nothing holds the player: somebody who stands on
 * the summit, on the lighthouse or on the ship and looks out to sea may see it blow, roll over and lift its tail.
 */
export class Whale {
  readonly group = new THREE.Group();
  private body: THREE.Mesh;
  private spray = new Spray(420);
  private marks: Marks;
  /** along the body from nose to tail: where the middle line runs, and which way it points (down, sideways, rolled) */
  private line = Array.from({ length: N }, () => new THREE.Vector3());
  private turn = Array.from({ length: N }, () => new THREE.Vector3());
  private root = new THREE.Vector3();
  private swell = 0;
  private path: Step[] = [];
  /** its size; everything about the body is reckoned for a length of fifteen metres and then multiplied */
  private k = 1; private chosen = 1;
  /** seconds since it began; negative: nothing going on */
  private t = -1;
  private evening = false; private tonight = false; private wait = 0; private ready = 0; private look = 0;
  private caught = 0; private tailCaught = 0; private clear = false; private check = 0;
  private due = { foam: 0, drops: 0, blow: 0, slapped: false, pooled: 0 };
  private heard: { at: number; what: 'blow' | 'slap'; x: number; y: number; z: number }[] = [];
  private seed = 1;

  constructor(private world: World, foam: THREE.Texture, private host: WhaleHost) {
    this.marks = new Marks(72, foam);
    this.body = new THREE.Mesh(whale(), this.material());
    this.body.frustumCulled = false; this.body.name = 'far-swimmer';
    this.group.add(this.body, this.marks.mesh, this.spray.mesh);
    this.group.visible = false;
  }

  /** Is it there at the moment? */
  get about(): boolean { return this.t >= 0; }
  /** for tests: seconds since it began, where its tail is */
  get at(): { t: number; x: number; y: number; z: number; caught: number; tail: number } { const e = this.point(N - 1, A); return { t: this.t, x: e.x, y: e.y, z: e.z, caught: this.caught, tail: this.tailCaught }; }

  private point(i: number, out: THREE.Vector3): THREE.Vector3 { return out.copy(this.line[i]).multiplyScalar(this.k).add(this.root); }

  private rnd(): number { return hash2(this.seed++, 77, 5); }

  update(dt: number, time: number, cam: THREE.Vector3): void {
    if (dt <= 0) return;
    const h = this.host.hour(), eve = h > 15.9 && h < 18.6;
    if (eve !== this.evening) { this.evening = eve; if (eve) this.tonight = !this.host.known() || Math.random() < 0.22; }
    if (this.t < 0) {
      if (eve && this.tonight && G.uUnderwater.value < 0.5) this.seek(dt, h, cam);
      return;
    }
    this.t += dt;
    if (this.t > END) { this.t = -1; this.group.visible = false; return; }
    this.swim(dt, time);
    this.water(dt, time);
    for (let i = this.heard.length - 1; i >= 0; i--) if (time >= this.heard[i].at) { const s = this.heard[i]; this.host.sound(s.what, s.x, s.y, s.z); this.heard.splice(i, 1); }
    if (this.t > TAIL.gone || this.host.watching()) this.witness(dt, cam);
  }

  /** Wait until somebody stands where the sea can be seen and looks at a piece of it that is deep and open enough. */
  private seek(dt: number, hour: number, cam: THREE.Vector3): void {
    const from = this.host.watching() ? this.host.lookout() : null;
    if (!from || hour > 17.15) { this.wait = this.ready = 0; return; }
    this.wait += dt; this.look -= dt;
    if (this.wait < 4 || this.look > 0) return;
    this.look = 0.4;
    const way = this.choose(from, cam);
    if (!way) { this.ready = 0; return; }
    if ((this.ready += 0.4) < 1.5) return;
    this.begin(way, this.chosen);
  }

  /** The best way through the picture, or null. */
  private choose(from: Lookout, cam: THREE.Vector3): Step[] | null {
    const c = this.host.camera, d = c.getWorldDirection(A), head = Math.atan2(d.x, d.z), sun = Math.atan2(G.uSunDisc.value.x, G.uSunDisc.value.z);
    const half = Math.atan(Math.tan((c.fov * Math.PI) / 360) * c.aspect), ox = cam.x + (from.vx ?? 0) * 24, oz = cam.z + (from.vz ?? 0) * 24;
    let best: Step[] | null = null, top = -1e9; const scope = c.fov < 25, rings = scope ? 12 : from.farSize ? 6 : 4;       // through a telescope it swims straight away, so that it stays in the small picture
    for (let i = -4; i <= 4; i++) for (let k = 0; k < rings; k++) {
      const off = (i / 4) * Math.min(0.62 * half, 0.5), a = head + off, r = from.near + ((from.far - from.near) * k) / (rings - 1), size = from.size + ((from.farSize ?? from.size) - from.size) * k / (rings - 1);
      const x = ox + Math.sin(a) * r, z = oz + Math.cos(a) * r;
      P.set(x, 0, z).project(c);
      if (P.z > 1 || Math.abs(P.x) > (scope ? 0.35 : 0.72) || P.y < -0.8 || P.y > 0.85) continue;
      const glare = Math.abs(Math.atan2(Math.sin(a - sun), Math.cos(a - sun)));
      const score = -k * 0.5 - Math.abs(Math.abs(off) - (scope ? 0 : 0.16)) * 1.6 - Math.abs(clamp(glare, 0, 1.6) - 0.35) * 0.7;
      if (score <= top) continue;
      // across the picture towards its middle, and slowly away, or the other way round where something would cover its tail
      let way: Step[] | null = null;
      for (const side of off > 0 ? [-1, 1] : [1, -1]) {
        const w = this.lay(x, z, a, scope ? side * 0.28 : side, size), end = w?.[(TAIL.up + 3 - WHALE.length / CRUISE) * 4 | 0];
        if (!w || !end || this.behind(from, cam, end.x, end.z)) continue;
        P.set(end.x, 0, end.z).project(c);
        if (Math.abs(P.x) < (scope ? 0.42 : 0.8) && this.inView(cam, end.x, 3, end.z, 3) && this.inView(cam, w[56].x, 2, w[56].z, 3)) { way = w; break; }
      }
      if (!way || !this.inView(cam, way[28].x, 3, way[28].z) || this.behind(from, cam, way[28].x, way[28].z)) continue;       // where it breathes first
      top = score; best = way; this.chosen = size;
    }
    return best;
  }

  /** Is it hidden by something close by? With room to spare on both sides, since people move their heads. */
  private behind(from: Lookout, cam: THREE.Vector3, x: number, z: number): boolean {
    const a = Math.atan2(x - cam.x, z - cam.z), s = Math.sin(a), c = Math.cos(a);
    return !!from.posts?.some((p) => { const px = p.x - cam.x, pz = p.z - cam.z, l = px * s + pz * c; return l > 0 && Math.abs(px * c - pz * s) < p.r + 0.02 * l; });
  }

  /** Its way as a list of places a quarter of a second apart, or null where the sea is too shallow for it. */
  private lay(x: number, z: number, away: number, side: number, size: number): Step[] | null {
    const way: Step[] = [], dt = 0.25, need = Math.min(size, 1.6);
    for (let i = 0; i <= 84 * 4; i++) {
      const t = i * dt, yaw = away + side * (1.35 - 0.95 * sm(10, DIVE - 3, t));
      if (i % 24 === 0 && (this.world.surfaceTerrainAt(x, z) > (t > DIVE - 10 ? -17 : -11) * need || (t < 50 && this.world.surfaceTerrainAt(x + Math.sin(yaw) * 22, z + Math.cos(yaw) * 22) > -11 * need))) return null;
      way.push({ x, z, yaw });
      x += Math.sin(yaw) * CRUISE * size * dt; z += Math.cos(yaw) * CRUISE * size * dt;
    }
    return way;
  }

  private inView(cam: THREE.Vector3, x: number, y: number, z: number, need = 2): boolean {
    const d = Math.hypot(x - cam.x, z - cam.z), n = Math.ceil(d / 14);
    // what is built close by: boards, posts, the lamp of the lighthouse. A thin post does not hide it, so two of three lines will do, but its way is chosen clear of them.
    const ex = (x - cam.x) / d, ez = (z - cam.z) / d; let open = 0;
    B.set(x - cam.x, y - cam.y, z - cam.z).normalize();
    for (const o of [0, 0.45, -0.45]) if (this.world.sight(A.set(cam.x + ez * o, cam.y, cam.z - ex * o), B, 13) > 12.9) open++;
    if (open < need) return false;
    for (const [sx, sz, r] of STONES) { const l = (sx - cam.x) * ex + (sz - cam.z) * ez; if (l > 0 && l < d && Math.abs((sx - cam.x) * ez - (sz - cam.z) * ex) < r + 3 && cam.y + ((y - cam.y) * l) / d < STONE_TOP) return false; }
    for (let i = 1; i < n; i++) { const k = i / n; if (this.world.surfaceTerrainAt(cam.x + (x - cam.x) * k, cam.z + (z - cam.z) * k) > cam.y + (y - cam.y) * k - 0.3) return false; }
    return true;
  }

  private begin(way: Step[], size: number): void {
    this.path = way; this.k = size; this.body.scale.setScalar(size); this.root.set(way[0].x, 0, way[0].z);
    this.t = 0; this.tonight = false; this.wait = this.ready = 0; this.caught = this.tailCaught = 0; this.swell = 0;
    this.due = { foam: 0, drops: 0, blow: 0, slapped: false, pooled: 0 }; this.heard.length = 0;
    this.spray.clear(); this.marks.clear();
    this.body.position.copy(this.root); this.group.visible = true;
  }

  /** For tests: have it come now, seen from the camera. */
  call(from: Lookout): boolean { const way = this.choose(from, this.host.camera.position); if (way) this.begin(way, this.chosen); return !!way; }

  private step(t: number): Step { const p = this.path, k = clamp(t * 4, 0, p.length - 1.001), i = k | 0, u = k - i, a = p[i], b = p[i + 1]; S.x = a.x + (b.x - a.x) * u; S.z = a.z + (b.z - a.z) * u; S.yaw = a.yaw + (b.yaw - a.yaw) * u; return S; }

  /** Lay the body along its way: every part of it passes where the nose has been, until it dives and bends of its own accord. */
  private swim(dt: number, time: number): void {
    const t = this.t, gap = WHALE.length / (N - 1), u = t - DIVE, own = sm(0, 2.6, u), mid = WHALE.hinge;
    const here = this.step(t - mid / CRUISE), hx = here.x, hz = here.z, yaw = here.yaw;
    const w = this.world, lift = (w.seaAt(hx, hz, time) + w.seaAt(hx + Math.sin(yaw) * 5 * this.k, hz + Math.cos(yaw) * 5 * this.k, time) + w.seaAt(hx - Math.sin(yaw) * 5, hz - Math.cos(yaw) * 5, time)) / 3 / this.k;
    this.swell += (lift - this.swell) * (1 - Math.exp(-dt * 1.8));
    const rolled = 1.42 * sm(ROLL.from, ROLL.up, t) * (1 - sm(ROLL.down, ROLL.to, t)), beat = 1 - own;
    for (let i = 0; i < N; i++) {
      const s = i * gap, p = this.step(t - s / CRUISE), y0 = depthAt(t - s / CRUISE), y1 = depthAt(t - s / CRUISE + 0.25);
      // a slow beat of the tail, stronger towards the end
      const wag = Math.sin(t * 1.25 - s * 0.33) * 0.26 * Math.pow(s / WHALE.length, 2.2) * beat * (y0 < -1.5 ? 1 : 0.45);
      this.line[i].set((p.x - this.root.x) / this.k, y0 + this.swell + wag, (p.z - this.root.z) / this.k);
      this.turn[i].set(-Math.atan2(y1 - y0, CRUISE * 0.25), p.yaw, rolled * (1 - 0.25 * sm(9, 15, s)));
    }
    if (own > 0) {
      const D = Math.PI / 180, front = along(FRONT, u) * D, back = along(BACK, u) * D, flukes = along(FLUKES, u) * D, my = along(MIDDLE, u) + this.swell * (1 - sm(9, 14, u));
      const slow = Math.min(u, 5) * 0.75, drift = this.step(Math.min(t, DIVE + 5 - slow * 0.2) - mid / CRUISE), dx = (drift.x - this.root.x) / this.k, dz = (drift.z - this.root.z) / this.k, dyaw = drift.yaw, sx = Math.sin(dyaw), cz = Math.cos(dyaw);
      const pitch = (s: number) => front + (back - front) * sm(1, 12, s) + flukes * sm(12.4, 13.9, s);
      // from the middle outwards, forwards and back
      const lay = (from: number, to: number, sign: number) => {
        let y = my, f = 0;
        for (let s = from, i = sign > 0 ? Math.ceil(from / gap) : Math.floor(from / gap); i >= 0 && i < N && s !== to;) {
          const next = i * gap, a = pitch((s + next) / 2), l = s - next;      // l > 0: towards the nose
          y -= Math.sin(a) * l; f += Math.cos(a) * l; s = next;
          A.set(dx + sx * f, y, dz + cz * f);
          this.line[i].lerp(A, own);
          this.turn[i].set(this.turn[i].x + (pitch(s) - this.turn[i].x) * own, this.turn[i].y + (dyaw - this.turn[i].y) * own, this.turn[i].z * (1 - own));
          i += sign;
        }
      };
      lay(mid, WHALE.length + 1, 1); lay(mid, -1, -1);
    }
  }

  /** A place on the body: `s` behind the nose, `x` to the side and `y` above its middle line. */
  private spot(s: number, x: number, y: number, out: THREE.Vector3): THREE.Vector3 {
    const k = clamp((s / WHALE.length) * (N - 1), 0, N - 1.001), i = k | 0, u = k - i, p = out.lerpVectors(this.line[i], this.line[i + 1], u), t = B.lerpVectors(this.turn[i], this.turn[i + 1], u);
    const cr = Math.cos(t.z), sr = Math.sin(t.z), X = x * cr - y * sr, Y = x * sr + y * cr, sy = Math.sin(t.y), cy = Math.cos(t.y), sp = Math.sin(t.x), cp = Math.cos(t.x);
    p.x += cy * X + sy * sp * Y; p.y += cp * Y; p.z += -sy * X + cy * sp * Y;
    return p.multiplyScalar(this.k).add(this.root);
  }

  /** Breath, white water, drops off the tail and the still pool that is left. */
  private water(dt: number, time: number): void {
    const t = this.t, due = this.due, w = this.world, rnd = () => this.rnd() * 2 - 1;
    // ---- it breathes out as the blowhole comes up
    if (due.blow < BREATHS.length && t > BREATHS[due.blow] + WHALE.blowhole / CRUISE - 1.1) {
      due.blow++;
      const p = this.spot(WHALE.blowhole, 0, 0.8, P), y = Math.max(p.y, w.seaAt(p.x, p.z, time) + 0.1), yaw = this.turn[4].y, big = due.blow === 1 ? 1.12 : 1;
      // a hard jet that opens like a tree: what leaves first flies highest, what follows hangs lower and thinner
      for (let i = 0; i < 96; i++) {
        const k = i / 96, crown = this.rnd(), up = (14.8 * (1 - 0.8 * Math.pow(k, 1.6)) * (0.78 + 0.26 * crown)) * big, lean = rnd(), out = (0.5 + 1.5 * (1 - k) * (0.4 + 0.6 * crown)) * (i % 2 ? 1 : -1) * Math.abs(lean) + rnd() * 0.45, ahead = 0.6 + 0.9 * rnd() * (1 - 0.5 * k);
        this.fling(p.x + rnd() * 0.12, y, p.z + rnd() * 0.12, time + k * 1.05, Math.cos(yaw) * out + Math.sin(yaw) * ahead, up, -Math.sin(yaw) * out + Math.cos(yaw) * ahead, 2.6 + 4.6 * this.rnd() * this.rnd() + 1.2 * (1 - k), 0.26 + 0.24 * k, 1.5 + 1.7 * crown, 0, 0.5 - 0.16 * k);
      }
      for (let i = 0; i < 22; i++) this.fling(p.x, y, p.z, time + this.rnd() * 0.5, rnd() * 1.5, 6 + this.rnd() * 5, rnd() * 1.5, 1.6, 0.07 + 0.06 * this.rnd(), 0, 1, 0.7);
      this.hear('blow', p.x, y + 2, p.z, time);
    }
    // ---- white water where the body cuts the surface
    if (t < TAIL.gone + 0.5 && (due.foam -= dt) <= 0) {
      due.foam = 0.3;
      let was = false;
      for (let i = 0; i < N; i++) {
        const p = this.point(i, P), up = p.y - w.seaAt(p.x, p.z, time), fat = Math.sin(Math.PI * Math.min(1, 0.12 + (i / N) * 0.95)) * 1.35, out = up / this.k + fat > 0 && up / this.k - fat < 0.4;
        if (out && (!was || i % 3 === 0 || i === N - 1)) { const side = i % 2 ? 1 : -1, yaw = this.turn[i].y; this.mark(p.x + Math.cos(yaw) * side * fat * 0.7 * this.k, p.z - Math.sin(yaw) * side * fat * 0.7 * this.k, time, was ? 4.5 : 6.5, 0.7 + fat * 0.45, was ? 1 : 1.9, false, was ? 0.7 : 1); }
        was = out;
      }
    }
    // ---- the flipper in the air drips, and falls back with a slap
    if (t > ROLL.up - 1.5 && t < ROLL.to) {
      const tip = this.spot(WHALE.flipper + 1.7, 5.4, -1.4, P), sea = w.seaAt(tip.x, tip.z, time);
      if (tip.y > sea + 0.6 && this.rnd() < dt * 22) { const k = this.rnd(), q = this.spot(WHALE.flipper + 0.9 * k + 0.4, 1.6 + 3.8 * k, -0.9 - 0.5 * k, P); this.fling(q.x, q.y, q.z, time, rnd() * 0.3, 0, rnd() * 0.3, 1, 0.07 + 0.05 * this.rnd(), 0.05, 1, 0.75); }
      if (!due.slapped && t > ROLL.down + 0.8 && tip.y < sea + 0.5) {
        due.slapped = true;
        for (let i = 0; i < 46; i++) { const k = this.rnd(), q = this.spot(WHALE.flipper + 1.2 * k + 0.3, 1.8 + 3.7 * k, -1, P), heavy = i % 3 ? 0.25 : 1; this.fling(q.x, sea + 0.1, q.z, time + this.rnd() * 0.12, rnd() * 2.6, 2.2 + 3.6 * this.rnd(), rnd() * 2.6, 1.5 + this.rnd(), heavy === 1 ? 0.1 : 0.3, heavy === 1 ? 0 : 0.7, heavy, 0.6); }
        for (let i = 0; i < 4; i++) { const q = this.spot(WHALE.flipper + 1, 2.2 + i, -1, P); this.mark(q.x, q.z, time, 7, 1.1, 1.4, false); }
        this.hear('slap', tip.x, sea, tip.z, time);
      }
    }
    // ---- water runs off the flukes in a curtain
    if (t > TAIL.up - 1.5 && t < TAIL.gone) {
      due.drops += dt * 62 * (1 - 0.55 * sm(TAIL.up + 2, TAIL.gone - 1, t));
      while (due.drops > 1) {
        due.drops--;
        const x = rnd() * 2.4, q = this.spot(14.3 + 0.5 * this.rnd(), x, 0, P);
        if (q.y < w.seaAt(q.x, q.z, time) + 0.3) continue;
        const mist = this.rnd() < 0.3;
        this.fling(q.x, q.y, q.z, time, rnd() * 0.4, mist ? -0.6 : 0.2, rnd() * 0.4, mist ? 1.5 : 1.05, mist ? 0.2 : 0.035 + 0.05 * this.rnd(), mist ? 0.5 : 0, mist ? 0.3 : 1, mist ? 0.2 : 0.7);
      }
    }
    // ---- and when it has slipped under, the water closes over it, smooth as glass
    if (due.pooled < 3 && t > TAIL.gone - 1.6 + due.pooled * 1.3) {
      const q = this.spot(14.2, 0, 0, P), k = due.pooled++;
      this.mark(q.x + rnd() * 1.5, q.z + rnd() * 1.5, time, 40 - k * 5, 2.4, 6.5 - k * 1.2, true, 1);
      this.mark(q.x + rnd() * 2, q.z + rnd() * 2, time, 8, 1.6, 2.6, false, 1);
    }
    this.spray.flush(); this.marks.flush();
  }

  /** Spray and white water in the measure of the whale. */
  private fling(x: number, y: number, z: number, time: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, heavy: number, strength: number): void { const k = this.k; this.spray.throw(x, y, z, time, vx * k, vy * k, vz * k, life, size * k, grow * k, heavy, strength); }
  private mark(x: number, z: number, time: number, life: number, size: number, grow: number, pool: boolean, strength = 1): void { this.marks.add(x, z, time, life, size * this.k, grow * this.k, pool, strength); }

  /** Sound takes its time over the water. */
  private hear(what: 'blow' | 'slap', x: number, y: number, z: number, time: number): void { this.heard.push({ at: time + this.host.camera.position.distanceTo(P.set(x, y, z)) / 343, what, x, y, z }); }

  /** Has the player really had it in sight? Only the tail makes them sure. */
  private witness(dt: number, cam: THREE.Vector3): void {
    if (this.t > TAIL.gone) {
      if (this.caught >= 0) { if (this.tailCaught > 1.5 || this.caught > 14) this.host.seen(); else if (!this.host.known()) this.tonight = this.host.hour() < 17.15; this.caught = -1; }
      return;
    }
    const tail = this.t > TAIL.up, p = this.point(tail ? N - 2 : 6, P);
    if ((this.check -= dt) <= 0) { this.check = 0.3; this.clear = this.inView(cam, p.x, Math.max(p.y, 1), p.z); }
    if (!this.clear || p.y < -2.2) return;
    p.project(this.host.camera);
    if (p.z < 1 && Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95) { this.caught += dt; if (tail) this.tailCaught += dt; }
  }

  private material(): THREE.MeshLambertMaterial {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: whaleSkin(), side: THREE.DoubleSide });
    mat.userData.lampLit = true;                 // no lamp reaches this far
    mat.onBeforeCompile = (shader) => {
      const own = ['uTime', 'uCamPos', 'uSunDir', 'uSunColor', 'uSunDisc', 'uMoonDir', 'uAmbient', 'uSkyZenith', 'uSkyHorizon', 'uSkyGlow', 'uFogColor', 'uFogDensity', 'uDay', 'uWind', 'uHeightTex', 'uSplatTex', 'uAuxTex', 'uNoiseTex', 'uWorldSize', 'uHeightN', 'uCamDepth'] as const;
      for (const n of own) shader.uniforms[n] = G[n];
      shader.uniforms.uLine = { value: this.line }; shader.uniforms.uTurn = { value: this.turn };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */ `#include <common>
          uniform float uTime;
          uniform vec3 uLine[${N}]; uniform vec3 uTurn[${N}];
          attribute vec2 aSway;
          varying vec3 vWh; varying vec3 vWhN; varying vec3 vWhO;
          vec3 whTurn(vec3 v, vec3 t) {      // roll about the body, tip it down, turn it round
            float c = cos(t.z), s = sin(t.z); v.xy = vec2(v.x * c - v.y * s, v.x * s + v.y * c);
            c = cos(t.x); s = sin(t.x); v.yz = vec2(v.y * c - v.z * s, v.y * s + v.z * c);
            c = cos(t.y); s = sin(t.y); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
          }
          void whLine(float s, out vec3 p, out vec3 t) {
            float k = clamp(s / ${WHALE.length.toFixed(1)}, 0.0, 1.0) * ${(N - 1).toFixed(1)}; int i = min(int(k), ${N - 2}); float u = k - float(i);
            // the middle line is a curve, not a string of straight pieces
            vec3 a = uLine[i], b = uLine[i + 1], a0 = uLine[max(i - 1, 0)], b1 = uLine[min(i + 2, ${N - 1})];
            vec3 ma = 0.5 * (b - a0), mb = 0.5 * (b1 - a); float u2 = u * u, u3 = u2 * u;
            p = (2.0 * u3 - 3.0 * u2 + 1.0) * a + (u3 - 2.0 * u2 + u) * ma + (3.0 * u2 - 2.0 * u3) * b + (u3 - u2) * mb;
            t = mix(uTurn[i], uTurn[i + 1], u);
          }`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          vec3 whP, whT; whLine(-position.z, whP, whT);
          vec3 objectNormal = whTurn(normal, whT);`)
        .replace('#include <begin_vertex>', /* glsl */ `
          vec3 whV = vec3(position.xy, 0.0);
          whV.y += aSway.x * aSway.x * (0.45 * sin(uTime * 0.8 + aSway.y * 0.6) + 0.25);
          vec3 transformed = whP + whTurn(whV, whT);
          vWh = (modelMatrix * vec4(transformed, 1.0)).xyz; vWhN = objectNormal; vWhO = position;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${GLSL_COMMON}\nvarying vec3 vWh; varying vec3 vWhN; varying vec3 vWhO;`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          diffuseColor.rgb = clamp(diffuseColor.rgb * ${SKIN_GAIN.toFixed(1)}, 0.0, 1.6);`)
        .replace('#include <opaque_fragment>', /* glsl */ `
          {
            vec3 N = normalize(vWhN) * (gl_FrontFacing ? 1.0 : -1.0), V = normalize(uCamPos - vWh);
            // a skin of water: ripples running off, a mirror for the evening sky and the sun
            vec3 rip = texture2D(uNoiseTex, vWhO.xz * 0.23 + vec2(0.0, uTime * 0.03)).rgb + texture2D(uNoiseTex, vWhO.zy * 0.41 - vec2(uTime * 0.04, 0.0)).gbr - 1.0;
            N = normalize(N + rip * 0.2);
            float above = smoothstep(-0.5, 0.15, vWh.y), nv = clamp(dot(N, V), 0.0, 1.0), fres = 0.03 + 0.72 * pow(1.0 - nv, 4.0);
            vec3 R = reflect(-V, N); float sky = smoothstep(-0.25, 0.3, R.y); R.y = abs(R.y);
            float hot = max(dot(N, normalize(V + uSunDir)), 0.0);
            outgoingLight = mix(outgoingLight, skyGradient(R) * mix(0.25, 1.0, sky), fres * above);
            outgoingLight += uSunColor * (pow(hot, 180.0) * 2.2 + pow(hot, 26.0) * 0.16) * above * smoothstep(-0.02, 0.05, uSunDir.y);
            outgoingLight *= mix(vec3(1.0), seaLight(vWh.y), step(vWh.y, 0.0));
          }
          outgoingLight = max(outgoingLight, vec3(0.0));
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'far-swimmer';
    return mat;
  }
}
const S: Step = { x: 0, z: 0, yaw: 0 };
