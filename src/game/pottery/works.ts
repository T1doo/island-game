import * as THREE from 'three';
import type { Villa } from '../../villa/Villa';

/**
 * A pot from the wheel to the shelf: its outline, its glazes, what the fire made of it, its name, and the mesh it is
 * drawn with. An outline is KNOTS radii from the foot to the lip in millimetres and a height; the wall is as thick as
 * the clay that is left for it.
 */
export const KNOTS = 14;
/** The clay of one pot, cubic metres, and the thinnest wall that stands. */
export const CLAY = 6.2e-4, THIN = 0.0046;
export const WIDEST = 0.15, NARROWEST = 0.02;

/** What the fire did: too little, as it should be, more than that. */
export type Heat = 0 | 1 | 2;
export interface Work { r: number[]; h: number; /** glazes in the order of the crocks: over the whole pot, and over its upper half; -1 for none */ g: [number, number]; heat: Heat; seed: number }

type RGB = [number, number, number];
/** The six crocks of `glaze_bench` (tools/villa/pottery_items.py), from its -x: name on a pot, colour, and what it turns to where it runs thin over an edge. */
export const GLAZES: { name: string; short: string; thick: RGB; thin: RGB; flash: RGB }[] = [
  { name: '青瓷', short: '梅子青', thick: [0.33, 0.52, 0.4], thin: [0.58, 0.56, 0.4], flash: [0.42, 0.62, 0.66] },
  { name: '天青', short: '天青', thick: [0.4, 0.62, 0.71], thin: [0.68, 0.66, 0.56], flash: [0.55, 0.42, 0.66] },
  { name: '白瓷', short: '甜白', thick: [0.92, 0.92, 0.89], thin: [0.86, 0.78, 0.66], flash: [0.95, 0.78, 0.66] },
  { name: '天目', short: '天目黑', thick: [0.045, 0.026, 0.02], thin: [0.36, 0.16, 0.045], flash: [0.12, 0.2, 0.42] },
  { name: '霁蓝', short: '霁蓝', thick: [0.035, 0.075, 0.32], thin: [0.36, 0.42, 0.55], flash: [0.1, 0.42, 0.5] },
  { name: '祭红', short: '祭红', thick: [0.4, 0.022, 0.03], thin: [0.72, 0.55, 0.46], flash: [0.34, 0.12, 0.42] },
];
const BODY: Record<Heat, RGB> = { 0: [0.72, 0.5, 0.36], 1: [0.5, 0.3, 0.19], 2: [0.3, 0.17, 0.11] }, WET: RGB = [0.33, 0.265, 0.21], DRY: RGB = [0.62, 0.55, 0.46];

export const fresh = (): Work => ({ r: Array.from({ length: KNOTS }, (_, i) => Math.round(70 - 3 * Math.sin(i / (KNOTS - 1) * Math.PI))), h: 75, g: [-1, -1], heat: 1, seed: Math.floor(Math.random() * 1e6) });

/** Radius at the height `u` (0 foot, 1 lip), in metres, smoothly through the knots. */
export function radius(r: readonly number[], u: number): number {
  const x = THREE.MathUtils.clamp(u, 0, 1) * (r.length - 1), i = Math.min(r.length - 2, x | 0), t = x - i, a = r[Math.max(0, i - 1)], b = r[i], c = r[i + 1], d = r[Math.min(r.length - 1, i + 2)];
  return 0.0005 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}
export const mean = (r: readonly number[]): number => r.reduce((s, q) => s + q, 0) / r.length / 1000;
/** How thick the wall is. */
export const wall = (w: Pick<Work, 'r' | 'h'>): number => CLAY / (2 * Math.PI * mean(w.r) * (w.h / 1000));

/** What a potter would call it. */
export function form(w: Pick<Work, 'r' | 'h'>): string {
  const n = w.r.length, most = Math.max(...w.r), at = w.r.indexOf(most) / (n - 1), tall = w.h / (2 * most), top = w.r[n - 1];
  const neck = Math.min(...w.r.slice(Math.round(at * (n - 1)))), shut = neck / most;
  if (tall < 0.32) return '盘';
  if (tall < 0.68 && shut > 0.85) return '碗';
  if (shut < 0.52) return tall < 0.95 ? '水盂' : at > 0.52 ? '梅瓶' : tall > 1.9 ? '长颈瓶' : '玉壶春瓶';
  if (shut < 0.8) return tall < 1.15 ? '罐' : '瓶';
  if (top > 1.35 * Math.min(...w.r)) return tall > 1.25 ? '花觚' : '碗';
  return tall < 1.35 && most < 62 ? '杯' : tall < 1.5 ? '钵' : '直筒瓶';
}
export function title(w: Work): string {
  const [a, b] = w.g, f = form(w);
  if (a < 0) return `${['素烧', '柴烧', '火痕柴烧'][w.heat]}${f}`;
  const glaze = b >= 0 && b !== a ? `${GLAZES[a].name}釉${GLAZES[b].short}流彩` : `${GLAZES[a].name}${a === 0 || a === 2 ? '' : '釉'}`;
  return `${['哑光', '', '窑变'][w.heat]}${glaze}${f}`;
}
export function verdict(w: Work): string {
  if (w.g[0] < 0) return w.heat === 2 ? '火舌舔过的地方，留下一道道赤色的痕' : '没有上釉，摸得到手指留下的纹路';
  return w.heat === 0 ? '火候轻了一点，釉面像蒙着一层薄雾' : w.heat === 2 ? '火走得猛，釉在窑里自己变了颜色，再烧不出第二件' : w.g[1] >= 0 ? '两种釉在肩上融到一起，流得正好' : '釉色匀净，敲一下，声音清亮';
}

// ---------------------------------------------------------------- the mesh
/** What state the clay is in: that decides colour and gloss. */
export type State = 'wet' | 'dry' | 'fired';
const OUT = 30, IN = 22;
/** Where a row of the mesh lies: on the outside from the foot to the lip, over it, down the inside. */
const rows = (out: number, inn: number): number => out + inn + 4;

const hash = (a: number, b: number): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise round the pot: 0..1. */
function noise(a: number, y: number, seed: number, round: number): number {
  const x = a / (2 * Math.PI) * round, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), q = (p: number, k: number) => hash((((i + p) % round) + round) % round + seed, j + k);
  return (q(0, 0) * (1 - s) + q(1, 0) * s) * (1 - t) + (q(0, 1) * (1 - s) + q(1, 1) * s) * t;
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const step = THREE.MathUtils.smoothstep;

/** One pot. Turning on the wheel its outline is written anew every frame; in the hand and on the shelf it stays. */
export class PotMesh {
  readonly mesh: THREE.Mesh;
  private mats: Record<'wet' | 'dry' | 'glaze', { m: THREE.Material; base: number[] }>;
  private out: number; private inn: number;
  readonly state: { now: State } = { now: 'wet' };

  constructor(v: Villa, readonly seg = 48, fine = 1) {
    const mat = (name: string) => ({ m: v.material(name, 'kit'), base: v.spec(name)!.color });
    this.mats = { wet: mat('clay_wet'), dry: mat('clay_raw'), glaze: mat('glaze_white') };
    this.out = Math.round(OUT * fine); this.inn = Math.round(IN * fine);
    const n = rows(this.out, this.inn), g = new THREE.BufferGeometry(), idx: number[] = [], w = seg + 1;
    for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * w * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); }
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.15, 0), 0.26); g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.16, 0, -0.16), new THREE.Vector3(0.16, 0.36, 0.16));
    this.mesh = new THREE.Mesh(g, this.mats.wet.m);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  /** The outline. `open`: how far the lump has been opened (0 solid, 1 a pot). */
  shape(w: Pick<Work, 'r' | 'h'>, open = 1, twist = 0): void {
    const g = this.mesh.geometry, P = g.getAttribute('position') as THREE.BufferAttribute, N = g.getAttribute('normal') as THREE.BufferAttribute, H = w.h / 1000, t = Math.min(wall(w), 0.024), line: [number, number][] = [];
    const lip = Math.min(t * 0.5, 0.005), floor = Math.min(0.009 + t * 0.2, H * 0.4), groove = (u: number) => 0.0011 * Math.sin(u * H * 520) * step(u, 0.04, 0.12);
    line.push([1e-4, 0.002], [Math.max(radius(w.r, 0) - 0.004, 1e-3), 0]);
    for (let i = 0; i < this.out; i++) { const u = i / (this.out - 1); line.push([radius(w.r, u) + (i ? groove(u) : 0), 0.002 + (H - lip - 0.002) * u]); }
    line.push([radius(w.r, 1) - lip, H]);
    for (let i = 0; i < this.inn; i++) {
      const u = 1 - i / (this.inn - 1), y = floor + (H - lip - floor) * u, out = radius(w.r, y / H), r = Math.max(0.0001, (out - t) * Math.sin(Math.min(1, u * 9 + 0.16) * Math.PI / 2) ** 0.6);
      line.push([Math.max(1e-4, r * open), THREE.MathUtils.lerp(H - 0.001 - 0.004 * (1 - u), y, open)]);
    }
    const n = line.length, w1 = this.seg + 1, a = P.array as Float32Array, b = N.array as Float32Array;
    for (let j = 0; j < n; j++) {
      const p = line[Math.max(0, j - 1)], q = line[Math.min(n - 1, j + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nr = dy / l, ny = -dx / l;
      for (let i = 0; i < w1; i++) {
        const f = i / this.seg * 2 * Math.PI, o = (j * w1 + i) * 3, r = line[j][0] * (1 + twist * Math.sin(f * 2 + line[j][1] * 30)), s = Math.sin(f), c = Math.cos(f);
        a[o] = s * r; a[o + 1] = line[j][1]; a[o + 2] = c * r;
        b[o] = s * nr; b[o + 1] = ny; b[o + 2] = c * nr;
      }
    }
    P.needsUpdate = N.needsUpdate = true;
  }

  /** `dip`: how far the glaze has come down from the lip while the pot is being dipped, 0..1 of what it will cover. */
  paint(w: Work, state: State, dip: [number, number] = [1, 1]): void {
    this.state.now = state;
    const g = this.mesh.geometry, P = g.getAttribute('position'), C = g.getAttribute('color') as THREE.BufferAttribute, H = w.h / 1000, [ga, gb] = w.g, glazed = ga >= 0;
    const use = state === 'wet' ? this.mats.wet : state === 'dry' || !glazed || w.heat === 0 ? this.mats.dry : this.mats.glaze, base = use.base, w1 = this.seg + 1, out = this.out + 3, a = C.array as Float32Array;
    this.mesh.material = use.m;
    const body: RGB = state === 'wet' ? WET : state === 'dry' ? DRY : BODY[w.heat];
    for (let k = 0; k < P.count; k++) {
      const j = Math.floor(k / w1), i = k % w1, y = P.getY(k), u = y / H, f = i / this.seg * 2 * Math.PI, inside = j > out, deep = inside ? 1 - 0.68 * step(1 - u, 0, Math.min(0.9, 0.09 / H)) : 1 - 0.18 * (1 - step(u, 0, 0.12));
      let c: RGB = body;
      const streak = noise(f, y * 60, w.seed % 997, 9), fine = noise(f, y * 420, w.seed % 463, 40);
      if (state !== 'fired') c = mix(c, [c[0] * 0.86, c[1] * 0.84, c[2] * 0.82], 0.35 * streak + 0.45 * fine);
      if (state === 'fired' && !glazed) c = mix(c, w.heat === 2 ? [0.62, 0.2, 0.07] : [0.62, 0.42, 0.26], step(noise(f, y * 14, w.seed % 311, 4), 0.45, 0.8) * 0.8);
      const cover = (q: number, foot: number, run: number, drop: number) => {         // a glaze ends in an uneven line with a thick edge
        const line = foot + run * (0.6 * noise(f, 0.5, (w.seed + q * 71) % 877, 11) + 0.4 * noise(f, 7.5, (w.seed + q * 31) % 653, 29)) - run * 0.5, end = H - (H - line) * drop;
        return inside ? (drop > 0.5 && q === 0 ? 1 : step(y, end - 0.004, end + 0.004)) : step(y, end - 0.003, end + 0.003);
      };
      if (glazed) {
        const melt = state === 'fired' && w.heat > 0 ? 1 : 0;
        const colour = (q: number): RGB => {
          const z = GLAZES[q], edge = inside ? step(u, 0.93, 1) : step(u, 0.95, 1), pool = 1 - step(u, 0.02, 0.4);
          if (!melt) return mix(state === 'dry' ? mix(z.thick, [0.86, 0.84, 0.8], 0.62) : mix(z.thick, [0.7, 0.68, 0.62], 0.34), z.thin, 0.2 * fine);
          let t = mix(z.thick, z.thin, Math.min(1, edge * 0.9 + 0.22 * step(fine, 0.62, 1) + 0.1 * streak));
          t = mix(t, [t[0] * 0.72, t[1] * 0.74, t[2] * 0.78], pool * 0.6);
          if (w.heat === 2) t = mix(t, z.flash, step(noise(f, y * 22 - 3 * noise(f, 2, w.seed % 91, 13), w.seed % 211, 7), 0.42, 0.72) * 0.85);
          return t;
        };
        const lower = cover(0, Math.min(0.014, H * 0.14) + 0.006, 0.01, dip[0]);
        c = mix(c, colour(ga), lower);
        if (gb >= 0) {
          const upper = cover(1, H * 0.56, melt ? H * (0.3 + 0.14 * w.heat) : 0.006, dip[1]);
          c = mix(c, mix(colour(gb), colour(ga), melt ? 0.22 + 0.3 * (1 - step(u, 0.55, 0.85)) : 0), upper);
        }
        if (!inside && lower > 0.02 && lower < 0.98) c = mix(c, [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7], 0.5);
      }
      a[k * 3] = c[0] * deep / base[0]; a[k * 3 + 1] = c[1] * deep / base[1]; a[k * 3 + 2] = c[2] * deep / base[2];
    }
    C.needsUpdate = true;
  }

  dispose(): void { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}

// ---------------------------------------------------------------- what is kept
/** clay: a kneaded lump in the arms; raw, glazed: a pot in the arms; kiln: stands in the kiln; walled: its door is closed; cool: burnt and cooling; done: fired, in the arms */
export type Stage = 'none' | 'clay' | 'raw' | 'glazed' | 'kiln' | 'walled' | 'cool' | 'done';
export interface Saved { stage: Stage; now: Work | null; /** hours until the kiln can be opened */ left: number; shelf: (Work | null)[]; made: number }
const KEY = 'island.pottery.v1', STAGES: Stage[] = ['none', 'clay', 'raw', 'glazed', 'kiln', 'walled', 'cool', 'done'];
/** Two pieces of `show_shelf` with twelve places each. */
export const PLACES = 24;

const sound = (w: unknown): Work | null => {
  const q = w as Work | null;
  if (!q || !Array.isArray(q.r) || q.r.length !== KNOTS || !q.r.every((v) => Number.isFinite(v) && v > 5 && v < 200) || !(q.h > 20 && q.h < 500) || !Array.isArray(q.g)) return null;
  const glaze = (n: unknown) => (typeof n === 'number' && n >= 0 && n < GLAZES.length ? Math.floor(n) : -1);
  return { r: q.r, h: q.h, g: [glaze(q.g[0]), glaze(q.g[1])], heat: q.heat === 0 || q.heat === 2 ? q.heat : 1, seed: Number(q.seed) || 1 };
};
export function load(persist: boolean): Saved {
  const none: Saved = { stage: 'none', now: null, left: 0, shelf: Array(PLACES).fill(null), made: 0 };
  if (!persist) return none;
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (!d) return none;
    const now = sound(d.now), stage = STAGES.includes(d.stage) && (now || d.stage === 'clay') ? d.stage : 'none';
    return { stage, now: stage === 'none' || stage === 'clay' ? null : now, left: Number(d.left) || 0, shelf: Array.from({ length: PLACES }, (_, i) => sound(d.shelf?.[i])), made: Number(d.made) || 0 };
  } catch { return none; }
}
export function save(s: Saved, persist: boolean): void {
  if (!persist) return;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: for this visit only */ }
}
