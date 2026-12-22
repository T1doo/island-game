import type { OfferNow } from '../game/Interact';
import * as THREE from 'three';
import type { World } from '../world/World';
import type { Dive } from './Dive';
import { turtle } from './faunaModels';
import type { V3 } from './geo';
import { seaMaterial } from './material';
import { cellRandom } from './noise';
import type { SeaFauna } from './SeaFauna';
import type { SeaFlora } from './SeaFlora';
import { SEA_SITES } from './seabed';
import { Mason, runeGlow, stoneMaterial } from './stone';

const PETALS = 6, HINGE = 0.62, STEP_H = 0.36, TOP = STEP_H * 3;
const NAMES = ['海浪', '海螺', '游鱼', '星辰'];

/**
 * The sunken temple on the edge of the drop-off, and the great rock arch below it. Four rune stones stand around the
 * temple; when all four are lit the stone flower on the altar opens and shows what it has kept.
 */
export class Ruins {
  readonly group = new THREE.Group();
  /** called when the pearl is taken */
  onPearl: () => void = () => {};
  private stones: { x: number; z: number; y: number }[] = [];
  private petals: THREE.Group[] = [];
  private pearl: THREE.Mesh;
  private bloom = 0;
  private y0: number;

  constructor(private world: World, private flora: SeaFlora, private fauna: SeaFauna, private dive: Dive) {
    const C = SEA_SITES.ruins, y0 = this.y0 = -C.depth, r = cellRandom(7, 7, 700);
    const m = new Mason();
    const at = (a: number, d: number, y: number): V3 => [C.x + Math.sin(a) * d, y0 + y, C.z + Math.cos(a) * d];
    const solid = (x: number, z: number, half: number, lo: number, hi: number) => world.addBlock({ minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half, y0: lo, y1: hi });
    const shift = (x: number, y: number, z: number) => (p: V3): V3 => [p[0] + x, p[1] + y, p[2] + z];

    // ---- three round steps
    for (let k = 0; k < 3; k++) {
      const R = 9.5 - k * 0.65, lo = k * STEP_H;
      m.lathe([[R + 0.02, lo - (k ? 0.05 : 0.6)], [R, lo + STEP_H - 0.07], [R - 0.03, lo + STEP_H - 0.02], [R - 0.09, lo + STEP_H]], 72, { at: shift(C.x, y0, C.z), wear: 0.05, top: k === 2, ao: (y) => (y < lo + 0.05 ? 0.55 : 1) });
      if (k < 2) {                      // the tread, a flat ring
        const a0 = m.count;
        for (let i = 0; i < 72; i++) { const a = (i / 72) * 6.28319; for (const q of [R - 0.05, R - 0.72]) m.vert([C.x + Math.cos(a) * q, y0 + lo + STEP_H - 0.004, C.z + Math.sin(a) * q], q > R - 0.1 ? [1, 1, 1] : [0.6, 0.6, 0.6]); }
        for (let i = 0; i < 72; i++) { const a = a0 + i * 2, b = a0 + ((i + 1) % 72) * 2; m.quad(a, a + 1, b + 1, b); }
      }
    }
    for (const [hx, hz] of [[8, 3], [3, 8], [5.8, 5.8]]) world.platforms.push({ minX: C.x - hx, maxX: C.x + hx, minZ: C.z - hz, maxZ: C.z + hz, y: y0 + TOP });
    // paving: slabs in two rings, a finger's width apart
    for (const [d0, d1, n] of [[3.4, 5.3, 16], [5.4, 7.9, 24]]) for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * 6.28319 + d0, mid = (d0 + d1) / 2, sunk = r() < 0.12;
      if (r() < 0.07) continue;
      const g = 0.86 + 0.24 * r();
      m.block(at(a, mid, TOP + (sunk ? -0.04 : 0.02) + 0.012 * r()), [Math.PI * mid / n - 0.035, 0.06, (d1 - d0) / 2 - 0.03], { yaw: a, tip: (r() - 0.5) * (sunk ? 0.06 : 0.015), bevel: 0.03, wear: 0.012, color: [g, g, g] });
    }

    // ---- the ring of columns: some whole, some broken, two fallen
    const N = 10, RC = 6.7, heights = [5.4, 5.4, 5.4, 3.1, 0.9, 5.4, 5.4, 2.2, 0, 4.2];
    heights.forEach((h, k) => {
      const a = (k / N) * 6.28319 + 0.314, [x, , z] = at(a, RC, 0), whole = h === 5.4, put = shift(x, y0 + TOP, z);
      m.block([x, y0 + TOP + 0.1, z], [0.84, 0.13, 0.84], { yaw: a, bevel: 0.05 });
      m.lathe([[0.74, 0.2], [0.8, 0.28], [0.8, 0.36], [0.7, 0.44], [0.62, 0.47], [0.66, 0.53], [0.66, 0.58], [0.57, 0.66]], 30, { at: put, wear: 0.02, top: h < 0.7 });
      if (h > 0.7) {
        const up = whole ? h - 0.55 : h, rows = Math.max(5, Math.round(up * 3.2)), prof: [number, number][] = [];
        for (let j = 0; j <= rows; j++) { const y = 0.6 + (up - 0.6) * (j / rows); prof.push([0.55 - 0.1 * (y / 5.4) ** 1.5, y]); }
        m.lathe(prof, 80, { at: put, flutes: 20, wear: 0.014, jag: whole ? 0 : 0.9, ao: (y) => 0.72 + 0.28 * Math.min(1, y / 1.2) });
      }
      if (whole) {
        m.lathe([[0.45, 4.8], [0.5, 4.86], [0.47, 4.92], [0.56, 5.02], [0.76, 5.16], [0.8, 5.22], [0.74, 5.26]], 30, { at: put, wear: 0.02 });
        m.block([x, y0 + TOP + 5.33, z], [0.84, 0.11, 0.84], { yaw: a, bevel: 0.04 });
      }
      solid(x, z, 0.5, y0, y0 + TOP + Math.max(0.5, h));
      if (!whole && h > 0.7) this.grow(r, [x, y0 + TOP + h - 0.45, z], [0, 1, 0], h > 3.5 ? 'fan' : 'branch', 1.1);
    });
    // the beams that still lie across: 0-1, 1-2, 5-6
    for (const k of [0, 1, 5]) {
      const a = at((k / N) * 6.28319 + 0.314, RC, 0), b = at(((k + 1) / N) * 6.28319 + 0.314, RC, 0), dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
      const mid: V3 = [(a[0] + b[0]) / 2, y0 + TOP + 5.78, (a[2] + b[2]) / 2], yaw = Math.atan2(-dz, dx);
      m.block(mid, [len / 2 + 0.42, 0.33, 0.52], { yaw, wear: 0.07 });
      m.block([mid[0], mid[1] + 0.45, mid[2]], [len / 2 + 0.52, 0.12, 0.66], { yaw, wear: 0.05, bevel: 0.05 });
      this.grow(r, [mid[0] + dx * 0.2, mid[1] + 0.55, mid[2] + dz * 0.2], [0, 1, 0], 'finger', 1.4);
      this.grow(r, [mid[0] - dx * 0.2, mid[1] + 0.55, mid[2] - dz * 0.2], [0, 1, 0], k === 1 ? 'fan' : 'whips', 1.5);
      this.grow(r, [mid[0], mid[1] - 0.32, mid[2]], [0, -1, 0], 'tube', 0.8);
    }
    // fallen: drums of the lost columns on the sand
    for (const [a, d, turn, len, sink] of [[4.6, 11.6, 0.5, 1.5, 0.16], [4.86, 13.4, 0.85, 1.3, 0.22], [5.12, 15.6, 0.7, 1.0, 0.3], [2.5, 12.2, 2.1, 1.9, 0.12], [2.22, 13.8, 1.2, 1.2, 0.25]] as number[][]) {
      const c = at(a, d, 0), ct = Math.cos(turn), st = Math.sin(turn), y = world.terrainAt(c[0], c[2]) + 0.5 - sink;
      m.lathe(Array.from({ length: 7 }, (_, j): [number, number] => [0.51, (j / 6) * len]), 80, { flutes: 20, wear: 0.03, at: (p) => { const s = p[1] - len / 2; return [c[0] + s * ct + p[0] * st, y + p[2], c[2] + s * st - p[0] * ct]; } });
      world.addBlock({ minX: c[0] - 0.7, maxX: c[0] + 0.7, minZ: c[2] - 0.7, maxZ: c[2] + 0.7, y0: y - 1, y1: y + 0.4 });
      this.grow(r, [c[0], y + 0.48, c[2]], [0, 1, 0], r() < 0.5 ? 'mound' : 'finger', 1);
    }
    // tumbled blocks
    for (let k = 0; k < 13; k++) {
      const a = r() * 6.283, d = 10.6 + r() * 7.5, c = at(a, d, 0), s = 0.25 + r() * 0.42, y = world.terrainAt(c[0], c[2]);
      if (Math.abs(((a + 0.3) % 6.283) - Math.PI) < 0.35) continue;         // the way in stays open
      m.block([c[0], y + s * 0.35, c[2]], [s * (1 + r()), s * 0.75, s], { yaw: r() * 6, tip: (r() - 0.5) * 0.7, wear: 0.1, bevel: 0.08 });
    }

    // ---- the gate on the shore side: two square pillars, the lintel split and half fallen
    {
      const gz = C.z - 14.5;
      for (const s of [-1, 1]) {
        const x = C.x + s * 2.3, y = world.terrainAt(x, gz);
        m.block([x, y + 0.2, gz], [0.75, 0.35, 0.75]);
        m.block([x, y + 2.35, gz], [0.52, 1.9, 0.52], { taper: 0.12, wear: 0.07 });
        m.block([x, y + 4.35, gz], [0.72, 0.16, 0.72], { bevel: 0.05 });
        solid(x, gz, 0.6, y - 1, y + 4.4);
        this.grow(r, [x + s * 0.5, y + 2.2 + r(), gz], [s, 0, 0], 'fan', 1.1);
      }
      const y = world.terrainAt(C.x, gz);
      m.block([C.x - 1.25, y + 4.84, gz], [1.75, 0.34, 0.58], { wear: 0.09 });
      m.block([C.x + 2.0, y + 4.8, gz], [1.0, 0.33, 0.56], { wear: 0.1, tip: 0.05 });
      this.grow(r, [C.x - 1.6, y + 5.15, gz], [0, 1, 0], 'branch', 1.3);
    }

    // ---- rune stones, one in each quarter
    const glyphs: V3[][][] = [
      [0, 1, 2].map((q) => Array.from({ length: 13 }, (_, i): V3 => [-0.24 + 0.04 * i, 0.13 - q * 0.13 + 0.05 * Math.sin(i * 1.05), 0])),
      [Array.from({ length: 30 }, (_, i): V3 => { const t = i / 29, q = t * 13; return [Math.cos(q) * 0.25 * t, Math.sin(q) * 0.25 * t, 0]; })],
      [Array.from({ length: 21 }, (_, i): V3 => { const t = (i / 20) * 6.283; return [0.2 * Math.cos(t) - 0.05, 0.11 * Math.sin(t), 0]; }), [[0.13, 0.02, 0], [0.27, 0.13, 0], [0.24, 0, 0], [0.27, -0.13, 0], [0.13, -0.02, 0]]],
      Array.from({ length: 4 }, (_, i): V3[] => { const a = i * Math.PI / 4; return [[-0.26 * Math.cos(a), -0.26 * Math.sin(a), 0], [0, 0, 0], [0.26 * Math.cos(a), 0.26 * Math.sin(a), 0]]; }),
    ];
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + Math.PI / 4, [x, , z] = at(a, 12.4, 0), y = world.terrainAt(x, z), face = a + Math.PI;
      m.block([x, y + 0.12, z], [0.85, 0.3, 0.6], { yaw: face });
      m.block([x, y + 1.55, z], [0.62, 1.25, 0.26], { yaw: face, taper: 0.16, wear: 0.05, bevel: 0.09 });
      solid(x, z, 0.5, y - 1, y + 2.7);
      this.stones.push({ x, z, y });
      for (const side of [0, Math.PI]) {
        const f = face + side, lift = 0.272 - 0.02;
        const local = (p: V3): V3 => [x + p[0] * Math.cos(f) + (lift + p[2]) * Math.sin(f), y + 1.75 + p[1], z - p[0] * Math.sin(f) + (lift + p[2]) * Math.cos(f)];
        for (const line of glyphs[k]) m.inlay(line.map(local), 0.018, k);
        m.inlay(Array.from({ length: 33 }, (_, i): V3 => local([0.36 * Math.cos(i / 32 * 6.283), 0.36 * Math.sin(i / 32 * 6.283), 0])), 0.022, k);
        m.inlay([local([-0.3, -0.62, 0.012]), local([0, -0.55, 0.012]), local([0.3, -0.62, 0.012])], 0.014, k);
      }
      this.grow(r, [x + Math.cos(a) * 0.9, y, z - Math.sin(a) * 0.9], [0, 1, 0], k % 2 ? 'brain' : 'mound', 0.8);
    }

    // ---- the altar
    m.lathe([[1.75, 0], [1.72, 0.2], [1.5, 0.26], [1.35, 0.32], [1.12, 0.52], [1.08, 0.62], [1.3, 0.74], [1.36, 0.86], [1.3, 0.92]], 48, { at: shift(C.x, y0 + TOP, C.z), wear: 0.02 });
    solid(C.x, C.z, 1.0, y0, y0 + TOP + 0.95);
    m.inlay(Array.from({ length: 65 }, (_, i): V3 => at(i / 64 * 6.28319, 1.36, TOP + 0.86)), 0.025, 4);
    for (const [d, w] of [[2.35, 0.03], [3.25, 0.022]]) m.inlay(Array.from({ length: 81 }, (_, i): V3 => at(i / 80 * 6.28319, d, TOP + 0.005)), w, 4);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; m.inlay(Array.from({ length: 8 }, (_, i): V3 => at(a, 3.3 + i * 0.62, TOP + (i > 0 ? 0.09 : 0.02))), 0.022, k); }

    const cut = stoneMaterial(false), rock = stoneMaterial(true);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, parent: THREE.Object3D = this.group) => {
      const mesh = new THREE.Mesh(geo, mat); mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
    };
    add(m.build(), cut, 'sea-temple');

    // two stone turtles keep watch beside the way in
    {
      const g = turtle(), white = new Float32Array(g.attributes.position.count * 3).fill(0.95);
      g.setAttribute('color', new THREE.BufferAttribute(white, 3));
      g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      const pl = new Mason();
      for (const s of [-1, 1]) {
        const x = C.x + s * 4.6, z = C.z - 11.4, y = world.terrainAt(x, z);
        pl.block([x, y + 0.35, z], [0.95, 0.5, 1.25], { bevel: 0.08 }); pl.block([x, y + 0.95, z], [0.78, 0.14, 1.08], { bevel: 0.05 });
        const t = add(g, cut, 'sea-guardian'); t.position.set(x, y + 1.18, z); t.rotation.set(-0.16, Math.PI + s * 0.25, 0); t.scale.setScalar(1.75);
        solid(x, z, 0.95, y - 1, y + 1.7);
      }
      add(pl.build(), cut, 'sea-plinths');
    }

    // ---- the flower: six stone petals on hinges
    {
      const p = new Mason(), S = 10, T = 14, layers: number[][] = [];
      const R = (t: number) => HINGE + 0.36 * Math.sin(Math.PI * Math.min(1, t * 1.25)) - HINGE * Math.pow(t, 2.6) - 0.3 * Math.max(0, t - 0.8);
      for (const inner of [0, 1]) for (let j = 0; j <= T; j++) for (let i = 0; i <= S; i++) {
        const s = i / S * 2 - 1, t = j / T, spread = (Math.PI / PETALS) * 1.16 * (1 - 0.25 * t * t), rr = Math.max(0.01, R(t)) - inner * 0.07 * (1 - t * 0.6) + 0.035 * (1 - s * s) * (1 - inner);
        const rib = 1 - 0.28 * Math.pow(Math.abs(Math.sin(s * 9)), 6);
        layers[inner] ??= []; layers[inner].push(p.vert([Math.sin(s * spread) * rr, t * 1.95 * (1 - 0.1 * s * s), Math.cos(s * spread) * rr - HINGE], [rib, rib, rib]));
      }
      const W = S + 1;
      for (let j = 0; j < T; j++) for (let i = 0; i < S; i++) { const a = j * W + i, o = layers[0], n = layers[1]; p.quad(o[a], o[a + 1], o[a + W + 1], o[a + W]); p.quad(n[a], n[a + W], n[a + W + 1], n[a + 1]); }
      for (let j = 0; j < T; j++) { const a = j * W, b = a + S, o = layers[0], n = layers[1]; p.quad(o[a], o[a + W], n[a + W], n[a]); p.quad(o[b], n[b], n[b + W], o[b + W]); }
      p.inlay(Array.from({ length: 9 }, (_, i): V3 => { const t = 0.12 + i * 0.09; return [0, t * 1.95, Math.max(0.01, R(t)) + 0.035 - HINGE]; }), 0.016, 4);
      const geo = p.build();
      for (let k = 0; k < PETALS; k++) {
        const turn = new THREE.Group(), hinge = new THREE.Group();
        turn.position.set(C.x, y0 + TOP + 0.9, C.z); turn.rotation.y = (k / PETALS) * Math.PI * 2;
        hinge.position.z = HINGE; add(geo, cut, 'sea-petal', hinge); turn.add(hinge); this.group.add(turn); this.petals.push(hinge);
      }
      const pg = new THREE.SphereGeometry(0.3, 32, 20), white = new Float32Array(pg.attributes.position.count * 3).map((_, i) => [0.5, 0.47, 0.5][i % 3]);
      pg.setAttribute('color', new THREE.BufferAttribute(white, 3)); pg.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(pg.attributes.position.count * 2), 2));
      this.pearl = add(pg, seaMaterial({ sheen: 1.6, glow: 0.12, caustics: 0.4 }), 'sea-pearl');
      this.pearl.position.set(C.x, y0 + TOP + 1.42, C.z);
    }

    // ---- the great arch at the foot of the wall
    {
      const A = SEA_SITES.arch, n = 120, path: V3[] = [], b = new Mason(), rad = (t: number) => 2.3 + 2.9 * Math.pow(Math.abs(Math.cos(Math.PI * t)), 2.2);
      const f0 = world.terrainAt(A.x - 13, A.z), f1 = world.terrainAt(A.x + 13, A.z);
      for (let k = 0; k <= n; k++) { const t = k / n; path.push([A.x - 13 * Math.cos(Math.PI * t), (f0 + (f1 - f0) * t) - 3 + 19 * Math.pow(Math.sin(Math.PI * t), 0.72), A.z + 2.2 * Math.sin(t * 5)]); }
      const skin = b.rockTube(path, rad, 84, 611, 0.42);
      add(b.build(), rock, 'sea-arch');
      for (let k = 5; k < n - 3; k += 5) { const p = path[k], q = rad(k / n) * 0.72; world.addBlock({ minX: p[0] - q, maxX: p[0] + q, minZ: p[2] - q, maxZ: p[2] + q, y0: p[1] - q, y1: p[1] + q }); }
      for (let k = 0; k < 230; k++) {
        const s = skin[Math.floor(r() * skin.length)], u = r();
        if (s.p[1] < world.terrainAt(s.p[0], s.p[2]) + 0.3) continue;
        if (s.n[1] < -0.35) this.grow(r, s.p, s.n, u < 0.6 ? 'tube' : u < 0.8 ? 'fan' : 'whips', 1.4);
        else if (s.n[1] < 0.45) this.grow(r, s.p, s.n, u < 0.5 ? 'fan' : u < 0.8 ? 'whips' : 'mound', 1.9);
        else this.grow(r, s.p, [s.n[0] * 0.5, 1, s.n[2] * 0.5], u < 0.3 ? 'mound' : u < 0.5 ? 'branch' : u < 0.7 ? 'finger' : u < 0.85 ? 'whips' : 'brain', 1.8);
      }
    }
    flora.keepBare(C.x, C.z, 10.2);
    for (const s of this.stones) flora.keepBare(s.x, s.z, 1.3);
    if (this.open) this.bloom = 1;
  }

  private grow(r: () => number, p: V3, n: V3, kind: Parameters<SeaFlora['fix']>[0], scale: number): void {
    const l = Math.hypot(...n);
    this.flora.fix(kind, p, [n[0] / l, n[1] / l, n[2] / l], scale * (0.7 + 0.6 * r()));
  }

  private get lit(): number { return this.dive.save.runes; }
  /** all four stones are lit */
  get open(): boolean { return this.lit === 15; }

  offer(p: THREE.Vector3, time: number, offer: OfferNow): void {
    const C = SEA_SITES.ruins;
    if (Math.hypot(p.x - C.x, p.z - C.z) > 18) return;
    this.stones.forEach((s, k) => {
      if (this.lit & (1 << k) || Math.hypot(p.x - s.x, p.z - s.z) > 2.6 || Math.abs(p.y - s.y - 0.8) > 3) return;
      offer(`点亮${NAMES[k]}符文`, () => {
        this.dive.save.runes |= 1 << k; this.dive.persist();
        const n = [0, 1, 2, 3].filter((i) => this.lit & (1 << i)).length;
        this.dive.onSound('chime', 0.8, 0.75 + n * 0.125);
        this.dive.puff(s.x, s.y + 2.4, s.z, 10);
        this.dive.onNotice(n < 4 ? `${NAMES[k]}符文亮了 · ${n} / 4` : '四块符文都亮了 · 石莲花正在打开');
        if (n === 4) { this.dive.onSound('whoosh', 0.8, 0.45); this.fauna.lure = { x: C.x, y: this.y0 + 4.2, z: C.z, from: time, until: time + 45, reach: 40, ring: 3.6 }; }
      }, { x: s.x, y: Math.max(s.y + 0.6, Math.min(s.y + 2.6, p.y + 1)), z: s.z });
    });
    if (this.bloom > 0.95 && !this.dive.save.found.includes('seaPearl') && Math.hypot(p.x - C.x, p.z - C.z) < 3 && p.y < this.y0 + 6) offer('取下海神之珠', () => {
      this.dive.save.found.push('seaPearl'); this.dive.persist(); this.dive.puff(C.x, this.y0 + 2.6, C.z, 16); this.onPearl();
    }, { x: C.x, y: this.y0 + 2.6, z: C.z });
  }

  /** Close the flower again (the treasure hunt starts over). */
  reset(): void { const s = this.dive.save; s.runes = 0; s.found = s.found.filter((f) => f !== 'seaPearl'); this.bloom = 0; this.dive.persist(); }

  update(dt: number, time: number, cam: THREE.Vector3, underwater: boolean): void {
    const C = SEA_SITES.ruins, A = SEA_SITES.arch, near = Math.min(Math.hypot(cam.x - C.x, cam.z - C.z), Math.hypot(cam.x - A.x, cam.z - A.z));
    this.group.visible = near < (underwater ? 95 : cam.y < 60 ? 70 : 0);
    if (!this.group.visible) return;
    let n = 0;
    for (let k = 0; k < 4; k++) {
      const on = (this.lit & (1 << k)) !== 0; if (on) n++;
      const want = on ? 1 : 0.13 + 0.1 * Math.sin(time * 1.6 + k * 1.5);          // an unlit stone breathes faintly
      runeGlow.value[k] += (want - runeGlow.value[k]) * (1 - Math.exp(-dt * 2.5));
    }
    runeGlow.value[4] += ((n === 4 ? 1.1 : n * 0.1) - runeGlow.value[4]) * (1 - Math.exp(-dt * 1.5));
    if (n === 4 && this.bloom < 1) this.bloom = Math.min(1, this.bloom + dt / 4.5);
    const e = this.bloom * this.bloom * (3 - 2 * this.bloom);
    this.petals.forEach((h, k) => { h.rotation.x = 1.22 * e + (e > 0.9 ? 0.012 * Math.sin(time * 0.7 + k) : 0); });
    this.pearl.visible = !this.dive.save.found.includes('seaPearl');
    this.pearl.position.y = this.y0 + TOP + 1.42 + 0.35 * e + 0.05 * Math.sin(time * 1.1) * e;
  }
}
