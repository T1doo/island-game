import * as THREE from 'three';
import { HAUL } from '../../world/HaulBeach';
import type { Models } from '../play/kit';

interface Ground { terrainAt(x: number, z: number): number; waterAt(x: number, z: number, time: number): number }

/** Columns and rows of one wing, rings and corners of the bag. */
const COLS = 32, ROWS = 5, RINGS = 13, ROUND = 18;
/** How long a wing is, how high the net stands in the water, how long the bag is and how wide its mouth. */
const WING = 11, HIGH = 1.25, BAG = 3.3, MOUTH = 1, GAP = 0.05;
/** The rope is drawn in pieces this long, and has this many of them at most; corners round it. */
const PIECE = 0.46, LINKS = 114, SIDES = 6;
const FLOATS = 12, TURNS = 9;
const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0);

/** Points of the way from the first hands to the mouth of the net, and the length up to each. */
const STEPS = 40;
class Way { x = new Float32Array(STEPS + 1); z = new Float32Array(STEPS + 1); s = new Float32Array(STEPS + 1); get length(): number { return this.s[STEPS]; } }

/**
 * The big net with its two ropes, all in one place: where every cord of it is follows from how far the mouth of the net still is from
 * the beach. The wings stand in the water between floats and sinkers, and lie down flat where they come out on the sand.
 */
export class Net {
  readonly group = new THREE.Group();
  /** from the first hands to the mouth of the net */
  far: number = HAUL.out;
  /** how much rope each side has pulled in */
  hauled = 0;
  /** 0 the ropes lie on the sand, 1 they are held */
  lift = 0;
  /** the bag is laced up (0) or lies open on the sand (1) */
  open = 0;
  /** how full the bag is, 0..1 */
  load = 1;
  /** heights and distances of the hands along a rope, first pair first: set by whoever lets people pull */
  hold = 0.93;
  /** a tremble that runs through the ropes when everybody pulls */
  tug = 0;
  private ways = [new Way(), new Way()];
  private table: { far: number; length: number }[] = [];
  private net: THREE.BufferGeometry; private ropes: THREE.BufferGeometry;
  private floats: THREE.InstancedMesh[]; private coils: THREE.InstancedMesh[]; private pile: THREE.Group;
  private due = 0;

  constructor(private world: Ground, models: Models) {
    // the sheet: both wings, then the bag
    const count = 2 * COLS * ROWS + RINGS * ROUND, uv = new Float32Array(count * 2), color = new Float32Array(count * 3), index: number[] = [], tint = new THREE.Color();
    const grid = (from: number, cols: number, rows: number) => { for (let i = 0; i < cols - 1; i++) for (let j = 0; j < rows - 1; j++) { const a = from + i * rows + j; index.push(a, a + 1, a + rows, a + 1, a + rows + 1, a + rows); } };
    for (let side = 0; side < 2; side++) {
      const from = side * COLS * ROWS;
      grid(from, COLS, ROWS);
      for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
        const k = from + i * ROWS + j, t = i / (COLS - 1), v = j / (ROWS - 1);
        uv.set([t * WING * 11, v * HIGH * 11], k * 2);
        tint.set(0xc7a566).lerp(C2.set(0x5f7f78), 0.35 + 0.25 * Math.sin(i * 1.7 + j)).multiplyScalar(0.85 + 0.15 * (1 - v));
        color.set([tint.r, tint.g, tint.b], k * 3);
      }
    }
    const bag = 2 * COLS * ROWS;
    grid(bag, RINGS, ROUND);
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < ROUND; j++) {
      const k = bag + i * ROUND + j;
      uv.set([(i / (RINGS - 1)) * BAG * 17, (j / (ROUND - 1)) * 58], k * 2);
      tint.set(0xb98f4e).lerp(C2.set(0x7a4a34), 0.3 * (i / RINGS) + 0.12 * Math.sin(j * 2.1)); color.set([tint.r, tint.g, tint.b], k * 3);
    }
    const g = this.net = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.setIndex(index);
    const like = (name: string, key: string) => models.parts(name).find((p) => p.key === key)!;
    this.group.add(this.mesh(g, like('haulPile', 'net'), models, false));

    // the ropes: one round body a side, from the post to where the wing begins, and on along the floats
    const rope = like('haulCoil', 'solid'), r = this.ropes = new THREE.BufferGeometry(), n = 2 * LINKS * SIDES, ri: number[] = [];
    for (const [name, a] of Object.entries(rope.lods[0].attributes)) {
      if (name === 'position' || name === 'normal') continue;
      const size = a.itemSize, data = new Float32Array(n * size);
      if (name === 'uv') for (let k = 0; k < n; k++) data[k * 2] = -1;
      r.setAttribute(name, new THREE.BufferAttribute(data, size).setUsage(THREE.DynamicDrawUsage));
    }
    r.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    r.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let side = 0; side < 2; side++) for (let i = 0; i < LINKS - 1; i++) for (let j = 0; j < SIDES; j++) {
      const a = (side * LINKS + i) * SIDES + j, b = (side * LINKS + i) * SIDES + ((j + 1) % SIDES);
      ri.push(a, a + SIDES, b, b, a + SIDES, b + SIDES);
    }
    r.setIndex(ri);
    this.group.add(this.mesh(r, rope, models, true));

    this.floats = models.spawnMany('haulFloat', 2 * FLOATS + 2, (i) => (i >= 2 * FLOATS ? (i % 2 ? 0xf1a03a : 0xd8452f) : [0xd59a5c, 0xf0e6d0, 0xd59a5c, 0xc9533a][i % 4]));
    this.coils = models.spawnMany('haulCoil', 2 * TURNS);
    this.pile = models.spawn('haulPile'); this.pile.visible = false;
    this.group.add(...this.floats, ...this.coils);
    for (let i = 0; i <= 60; i++) { const far = lerp(HAUL.out, HAUL.in, i / 60); this.lay(far); this.table.push({ far, length: this.ways[0].length }); }
    this.lay(this.far);
  }

  private mesh(g: THREE.BufferGeometry, part: ReturnType<Models['parts']>[number], models: Models, shadow: boolean): THREE.InstancedMesh {
    const look = models.look(part), im = new THREE.InstancedMesh(g, look.mat, 1);
    im.setMatrixAt(0, M.identity()); im.setColorAt(0, new THREE.Color(1, 1, 1));
    im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false;
    if (look.depth) im.customDepthMaterial = look.depth;
    return im;
  }

  /** The net folded in the boat, to be shown while it is not in the sea. */
  get folded(): THREE.Group { return this.pile; }

  /** Rope each side has to pull in until the net is on the beach. */
  get whole(): number { return this.table[0].length - this.table[this.table.length - 1].length; }

  /** So much rope is in: the mouth of the net comes nearer. */
  pull(by: number): void {
    this.hauled = Math.min(this.whole, this.hauled + by);
    const want = this.table[0].length - this.hauled, t = this.table;
    let i = 1;
    while (i < t.length - 1 && t[i].length > want) i++;
    const a = t[i - 1], b = t[i];
    this.far = lerp(a.far, b.far, clamp((a.length - want) / Math.max(1e-6, a.length - b.length), 0, 1));
  }
  /** Out in the sea again. */
  cast(): void { this.hauled = 0; this.far = HAUL.out; this.open = 0; this.load = 1; this.lift = 0; }

  /** The mouth of the bag. */
  get mouth(): { x: number; z: number } { return { x: HAUL.x, z: HAUL.front + this.far }; }

  /** The two ways from the hands to the mouth of the net: wide in the sea, two straight lines at the end. */
  private lay(far: number): void {
    const k = smooth(far, HAUL.in, HAUL.out), { x, half, front } = HAUL;
    for (let side = 0; side < 2; side++) {
      const s = side ? 1 : -1, w = this.ways[side], x0 = x + s * half, x1 = x + s * (half + 4.5 * k), x2 = x + s * (2.6 + 9.4 * k), z1 = front + far * 0.5, z2 = front + far * (0.9 + 0.1 * k), z3 = front + far;
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
        w.x[i] = a * x0 + b * x1 + c * x2 + d * (x + s * MOUTH * 0.96); w.z[i] = a * front + b * z1 + c * z2 + d * z3;
        w.s[i] = i ? w.s[i - 1] + Math.hypot(w.x[i] - w.x[i - 1], w.z[i] - w.z[i - 1]) : 0;
      }
    }
  }
  /** The point `s` metres from the first hands, on the ground; which way the rope runs there goes into `dir`. */
  private on(w: Way, s: number, out: THREE.Vector3, dir?: THREE.Vector3): THREE.Vector3 {
    let i = 1;
    while (i < STEPS && w.s[i] < s) i++;
    const f = clamp((s - w.s[i - 1]) / Math.max(1e-6, w.s[i] - w.s[i - 1]), 0, 1);
    out.set(lerp(w.x[i - 1], w.x[i], f), 0, lerp(w.z[i - 1], w.z[i], f));
    dir?.set(w.x[i] - w.x[i - 1], 0, w.z[i] - w.z[i - 1]).normalize();
    return out;
  }

  /** Height of a held rope at `z`, where people stand. */
  heldAt(side: number, z: number): number {
    const x = HAUL.x + (side ? 1 : -1) * HAUL.half, g = this.world.terrainAt(x, z);
    return g + lerp(0.018, this.carried(z), this.lift);
  }
  /** How high it is carried there: the children pull at the back, where it comes down towards the post. */
  private carried(z: number): number { return this.hold - 0.27 * smooth(HAUL.front - z, HAUL.step * 0.8, HAUL.step * 2); }

  update(dt: number, time: number, near: boolean, busy: boolean): void {
    this.group.visible = near;
    if (!near) return;
    this.due -= dt;
    if (!busy && this.due > 0) return;
    this.due = 0.05;                      // the floats bob; twenty times a second will do while nobody pulls
    this.lay(this.far);
    this.drawRopes(time);
    this.drawNet(time);
  }

  /** Where the rope or the floats of the wing are: `s` from the first hands, negative towards the post. */
  private point(side: number, s: number, time: number, out: THREE.Vector3): THREE.Vector3 {
    const w = this.ways[side], x0 = HAUL.x + (side ? 1 : -1) * HAUL.half, end = w.length - WING - GAP;
    if (s <= 0) {
      // back through all hands, then down to the post
      const z = HAUL.front + s, last = HAUL.front - 2 * HAUL.step - 0.35, foot = HAUL.stake + 0.09;
      const g = this.world.terrainAt(x0, z), k = z > last ? 1 : clamp((z - foot) / (last - foot), 0, 1), held = lerp(0.018, this.carried(Math.max(z, last)), this.lift);
      const low = z > last ? held : lerp(0.46, held, k) - (this.lift > 0.5 ? 0.12 : 0.55 * (1 - k)) * Math.sin(Math.PI * k);
      return out.set(x0, g + Math.max(0.018, low) + this.tug * 0.006 * Math.sin(z * 9 + time * 60), z);
    }
    this.on(w, Math.min(s, w.length - 0.02), out, B);
    const g = this.world.terrainAt(out.x, out.z), sea = Math.max(this.world.waterAt(out.x, out.z, time), -1e3);
    const rest = Math.max(g + 0.018, Math.min(sea + 0.012, g + HIGH));
    const free = Math.max(0.5, end), t = clamp(s / free, 0, 1), from = this.world.terrainAt(x0, HAUL.front) + lerp(0.018, this.hold, this.lift);
    if (t < 1) {
      this.on(w, free, C); const to = Math.max(this.world.terrainAt(C.x, C.z) + 0.02, Math.min(this.world.waterAt(C.x, C.z, time), 9));
      const taut = lerp(from, to, t) - (0.55 - 0.3 * this.tug) * 4 * t * (1 - t) * Math.min(1, free / 14) + this.tug * 0.012 * Math.sin(s * 3 - time * 40) * (1 - t);
      out.y = Math.max(rest, taut * this.lift + rest * (1 - this.lift));
    } else out.y = rest;
    return out;
  }

  private drawRopes(time: number): void {
    const pos = this.ropes.attributes.position.array as Float32Array, nor = this.ropes.attributes.normal.array as Float32Array, col = this.ropes.attributes.color;
    const paint = col.array as Float32Array, wide = col.itemSize;
    for (let side = 0; side < 2; side++) {
      const start = -(HAUL.front - HAUL.stake - 0.09), w = this.ways[side], stop = w.length - GAP;
      // the pieces are cut from the rope itself, so its marks travel with it
      const first = Math.ceil((start + this.hauled) / PIECE);
      for (let i = 0; i < LINKS; i++) {
        const k = first + i - 1, s = clamp(k * PIECE - this.hauled, start, stop), over = s >= stop || k * PIECE - this.hauled < start;
        this.point(side, s, time, A);
        this.point(side, Math.min(stop, s + 0.12), time, B).sub(this.point(side, Math.max(start, s - 0.12), time, C)).normalize();
        const thin = s > w.length - WING - GAP ? 0.0095 : 0.0165, r = over && s >= stop ? 0.004 : thin;
        C.crossVectors(B, UP).normalize(); const nx = C.x, ny = C.y, nz = C.z; C.crossVectors(C, B);      // across, and up
        const mark = ((k % 12) + 12) % 12 === 0, tone = mark ? 1 : 0.8 + 0.2 * (((k % 2) + 2) % 2);
        for (let j = 0; j < SIDES; j++) {
          const a = (j / SIDES) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), o = ((side * LINKS + i) * SIDES + j) * 3;
          const x = nx * c + C.x * d, y = ny * c + C.y * d, z = nz * c + C.z * d;
          nor[o] = x; nor[o + 1] = y; nor[o + 2] = z;
          pos[o] = A.x + x * r; pos[o + 1] = A.y + y * r; pos[o + 2] = A.z + z * r;
          const p = ((side * LINKS + i) * SIDES + j) * wide;
          paint[p] = (mark ? 0.62 : 0.92) * tone; paint[p + 1] = (mark ? 0.07 : 0.66) * tone; paint[p + 2] = (mark ? 0.04 : 0.4) * tone;
        }
      }
      // what is in lies in turns beside the post
      const turns = 1 + (TURNS - 1) * (this.hauled / this.whole), cx = HAUL.x + (side ? 1 : -1) * (HAUL.half + 0.55), cz = HAUL.stake + 0.5, y = this.world.terrainAt(cx, cz);
      for (let i = 0; i < TURNS; i++) {
        const on = clamp(turns - i, 0, 1), big = 0.92 + 0.08 * Math.sin(i * 2.4);
        M.compose(A.set(cx + 0.02 * Math.sin(i * 1.9), y + 0.026 * i, cz + 0.02 * Math.cos(i * 2.6)), Q.setFromAxisAngle(UP, i * 0.7), S.set(big, 1, big).multiplyScalar(on > 0.02 ? 1 : 0));
        for (const im of this.coils) im.setMatrixAt(side * TURNS + i, M);
      }
    }
    for (const n of ['position', 'normal', 'color']) this.ropes.attributes[n].needsUpdate = true;
    for (const im of this.coils) im.instanceMatrix.needsUpdate = true;
  }

  private drawNet(time: number): void {
    const w = this.world, pos = this.net.attributes.position.array as Float32Array;
    for (let side = 0; side < 2; side++) {
      const way = this.ways[side], from = way.length - WING - GAP, out = side ? 1 : -1;
      for (let i = 0; i < COLS; i++) {
        const t = i / (COLS - 1), s = from + t * WING;
        this.point(side, s, time, A); this.on(way, s, C, B);
        const g = w.terrainAt(A.x, A.z), depth = Math.max(0, w.waterAt(A.x, A.z, time) - g), high = Math.min(HIGH, (0.35 + 0.65 * smooth(t, 0, 0.35)) * HIGH), lay = 1 - smooth(depth, 0.08, 0.55);
        const ax = B.z * out, az = -B.x * out;        // away from the inside of the arc
        for (let j = 0; j < ROWS; j++) {
          const v = j / (ROWS - 1), slack = Math.sin(Math.PI * v) * (0.32 + 0.12 * Math.sin(time * 1.1 + s * 0.9)) * (1 - lay) + lay * high * 0.5 * v + 0.05 * lay * Math.sin(s * 4.1 + j * 1.3);
          const k = (side * COLS * ROWS + i * ROWS + j) * 3, x = A.x + ax * slack, z = A.z + az * slack, ground = lay > 0.02 ? w.terrainAt(x, z) : g;
          pos[k] = x; pos[k + 2] = z;
          pos[k + 1] = Math.max(ground + 0.012 + 0.02 * lay * (1 + Math.sin(s * 5.3 + j * 2.1)), lerp(A.y, g + 0.015, v * (1 - lay * 0.2)));
        }
      }
      for (let i = 0; i < FLOATS; i++) {
        const s = from + 0.35 + (i / (FLOATS - 1)) * (WING - 0.4), k = side * FLOATS + i;
        this.point(side, s, time, A); this.on(way, s, C, B);
        Q.setFromUnitVectors(X, B);
        M.compose(A, Q, S.setScalar(1));
        for (const im of this.floats) im.setMatrixAt(k, M);
      }
    }
    this.drawBag(time, pos);
    for (const im of this.floats) im.instanceMatrix.needsUpdate = true;
    this.net.attributes.position.needsUpdate = true;
    this.net.computeVertexNormals();
  }

  /** Half the width of the bag and its height, `t` along it. */
  private girth(t: number): number { return lerp(lerp(MOUTH, 0.62, smooth(t, 0, 0.35)), 0.09, smooth(t, 0.82, 1)) * (1 + 0.16 * this.load * Math.sin(Math.PI * smooth(t, 0.3, 1))); }

  private drawBag(time: number, pos: Float32Array): void {
    const w = this.world, m = this.mouth, base = 2 * COLS * ROWS;
    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1), z = m.z + t * BAG, cx = m.x + 0.12 * Math.sin(time * 0.8 + t * 3) * t * (1 - this.dry(z, time)), g = w.terrainAt(cx, z), depth = Math.max(0, w.waterAt(cx, z, time) - g), wet = smooth(depth, 0.05, 0.6);
      const r = this.girth(t), full = lerp(0.16 + 0.62 * this.load * Math.sin(Math.PI * smooth(t, 0.12, 1.05)), 0.62, wet) * Math.min(1, r / 0.5), high = Math.max(0.05, Math.min(Math.max(depth, 0.2 + 0.5 * this.load) + 0.05, r * 2 * full));
      const flat = 1 + (1 - wet) * 0.25;
      for (let j = 0; j < ROUND; j++) {
        const u = j / (ROUND - 1), a = Math.PI / 2 + u * Math.PI * 2, k = (base + i * ROUND + j) * 3;
        const crease = (1 - wet) * 0.025 * Math.sin(j * 2.6 + i * 1.9);
        let x = cx + r * flat * Math.cos(a), y = Math.max(0.012, (high / 2) * (1 + Math.sin(a)) + crease);
        if (this.open > 0) {         // unlaced along the top and spread out to both sides
          const o = this.open, wideX = cx - (u - 0.5) * 2 * Math.PI * Math.max(0.35, r) * 0.52, edge = Math.abs(u - 0.5) * 2;
          x = lerp(x, wideX, o); y = lerp(y, 0.02 + 0.05 * edge ** 3 + 0.014 * (1 + Math.sin(j * 1.7 + i * 2.3)), o) + 0.25 * Math.sin(Math.PI * o) * edge;
        }
        const ground = i % 2 && this.open === 0 ? g : w.terrainAt(x, z);
        pos[k] = x; pos[k + 1] = ground + y; pos[k + 2] = z;
      }
    }
    // the two marker floats at the end of the bag
    for (let i = 0; i < 2; i++) {
      const z = m.z + BAG + 0.12 + i * 0.3, x = m.x + (i ? 0.1 : -0.04) + 0.1 * Math.sin(time * 0.7 + i), g = w.terrainAt(x, z), y = Math.max(g + 0.09, w.waterAt(x, z, time));
      M.compose(A.set(x, y, z), Q.setFromEuler(E.set(0.15 * Math.sin(time * 1.3 + i), 0.5 + i, 0.2 * Math.sin(time * 1.1 + i * 2))), S.setScalar(1.9 - 0.35 * i));
      for (const im of this.floats) im.setMatrixAt(2 * FLOATS + i, M);
    }
  }
  private dry(z: number, time: number): number { return this.world.waterAt(HAUL.x, z, time) > this.world.terrainAt(HAUL.x, z) + 0.05 ? 0 : 1; }

  /** A place in the bag: `t` along it, `u` -1..1 across, on whatever is under it. */
  inside(t: number, u: number, out: THREE.Vector3): THREE.Vector3 {
    const m = this.mouth, z = m.z + t * BAG, x = m.x + u * lerp(this.girth(t) * 0.7, 0.95, this.open);
    return out.set(x, this.world.terrainAt(x, z) + 0.03, z);
  }
}
const C2 = new THREE.Color(), E = new THREE.Euler(0, 0, 0, 'YXZ');
export { BAG };
