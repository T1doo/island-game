import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * The glowing mushrooms of the rainforest, modelled in code: turned shapes with a bent stem, a cap with a rolled rim and
 * gills under it. Besides position, normal and colour every vertex has a `look`: how strongly it glows, how much of the
 * mushroom's own colour it takes, the turn around the stem (for the gills) and 1 on the underside of the cap.
 */
type Rgb = readonly [number, number, number];
interface Ring { r: number; y: number; c: Rgb; glow: number; tint: number; under?: number }

const CREAM: Rgb = [0.8, 0.76, 0.66], FOOT: Rgb = [0.4, 0.33, 0.25], GILL: Rgb = [0.86, 0.84, 0.78], CAP: Rgb = [0.74, 0.74, 0.74], CROWN: Rgb = [0.36, 0.36, 0.4], WART: Rgb = [0.92, 0.9, 0.84];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function random(seed: number): () => number { let s = (seed * 7919 + 17) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

interface Lathe {
  sides: number;
  /** where the middle of the ring at this height lies */
  bend?: (y: number) => readonly [number, number];
  /** radius times this, by turn around the stem and distance along the outline */
  wave?: (a: number, t: number) => number;
  /** height added at the rim, by turn */
  lift?: (a: number, t: number) => number;
}

/** Turn an outline round the upright axis. One column more than sides, so that the turn can run from 0 to 1. */
function lathe(rings: Ring[], o: Lathe): THREE.BufferGeometry {
  const w = o.sides + 1, pos: number[] = [], col: number[] = [], look: number[] = [], idx: number[] = [];
  rings.forEach((q, j) => {
    const t = j / (rings.length - 1), [bx, bz] = o.bend?.(q.y) ?? [0, 0];
    for (let i = 0; i < w; i++) {
      const a = (i % o.sides) / o.sides * Math.PI * 2, r = q.r * (o.wave?.(a, t) ?? 1);
      pos.push(bx + Math.cos(a) * r, q.y + (o.lift?.(a, t) ?? 0), bz - Math.sin(a) * r);
      col.push(...q.c); look.push(q.glow, q.tint, i / o.sides, q.under ?? 0);
    }
  });
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < o.sides; i++) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
    if (rings[j].r > 1e-5) idx.push(a, b, c);
    if (rings[j + 1].r > 1e-5) idx.push(b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('look', new THREE.Float32BufferAttribute(look, 4));
  g.setIndex(idx); g.computeVertexNormals();
  // the first and the last column are the same line: no seam in the light
  const n = g.getAttribute('normal') as THREE.BufferAttribute, v = new THREE.Vector3(), u = new THREE.Vector3();
  for (let j = 0; j < rings.length; j++) {
    const a = j * w, b = a + o.sides;
    v.fromBufferAttribute(n, a).add(u.fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    if (rings[j].r <= 1e-5) for (let i = 0; i < w; i++) n.setXYZ(a + i, 0, j ? 1 : -1, 0);
  }
  return g;
}

/** A smooth outline through a few corners, `per` rings to each stretch. */
function outline(k: Ring[], per: number): Ring[] {
  const out: Ring[] = [];
  for (let i = 0; i + 1 < k.length; i++) {
    const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(k.length - 1, i + 2)];
    const at = (t: number, f: 'r' | 'y') => 0.5 * (2 * b[f] + (c[f] - a[f]) * t + (2 * a[f] - 5 * b[f] + 4 * c[f] - d[f]) * t * t + (3 * b[f] - a[f] - 3 * c[f] + d[f]) * t * t * t);
    for (let q = 0; q < per; q++) {
      const t = q / per;
      out.push({ r: Math.max(0, at(t, 'r')), y: at(t, 'y'), c: [0, 1, 2].map((x) => mix(b.c[x], c.c[x], t)) as unknown as Rgb, glow: mix(b.glow, c.glow, t), tint: mix(b.tint, c.tint, t), under: mix(b.under ?? 0, c.under ?? 0, t) });
    }
  }
  out.push(k[k.length - 1]);
  return out;
}

export type Kind = 'bell' | 'dish' | 'horn';

/** One mushroom of height 1 (a horn or a bell is slender, a dish wide). `fine`: 1 close by, 0 for the distance. */
function one(kind: Kind, rnd: () => number, fine: number): THREE.BufferGeometry {
  const lean = 0.06 + rnd() * 0.12, turn = rnd() * 6.283, per = fine ? 3 : 1, sides = fine ? 16 : 7, p1 = rnd() * 6.283, p2 = rnd() * 6.283;
  const bend = (y: number): [number, number] => { const s = lean * Math.sin(Math.min(1, y) * 2.2); return [Math.cos(turn) * s, Math.sin(turn) * s]; };
  let k: Ring[], wave = 0.03, lift = 0.012;
  if (kind === 'bell') {
    const r = 0.2 + rnd() * 0.05;
    k = [
      { r: 0.05, y: -0.12, c: FOOT, glow: 0, tint: 0 }, { r: 0.036, y: 0.06, c: CREAM, glow: 0.03, tint: 0.1 }, { r: 0.026, y: 0.4, c: CREAM, glow: 0.1, tint: 0.3 }, { r: 0.024, y: 0.74, c: GILL, glow: 0.5, tint: 0.5 },
      { r: r * 0.55, y: 0.75, c: GILL, glow: 1, tint: 0.7, under: 1 }, { r: r * 0.93, y: 0.63, c: GILL, glow: 1, tint: 0.8, under: 1 }, { r: r * 1.03, y: 0.615, c: WART, glow: 0.85, tint: 0.62 },
      { r: r * 0.93, y: 0.71, c: CAP, glow: 0.42, tint: 0.9 }, { r: r * 0.68, y: 0.87, c: CAP, glow: 0.26, tint: 0.9 }, { r: r * 0.32, y: 0.97, c: CROWN, glow: 0.18, tint: 0.9 }, { r: 0, y: 1, c: CROWN, glow: 0.16, tint: 0.9 },
    ];
  } else if (kind === 'dish') {
    const r = 0.42 + rnd() * 0.12;
    k = [
      { r: 0.095, y: -0.12, c: FOOT, glow: 0, tint: 0 }, { r: 0.085, y: 0.05, c: CREAM, glow: 0.02, tint: 0.1 }, { r: 0.05, y: 0.35, c: CREAM, glow: 0.06, tint: 0.2 }, { r: 0.05, y: 0.74, c: GILL, glow: 0.35, tint: 0.4 },
      { r: r * 0.45, y: 0.79, c: GILL, glow: 0.85, tint: 0.7, under: 1 }, { r: r * 0.92, y: 0.745, c: GILL, glow: 0.95, tint: 0.8, under: 1 }, { r: r * 1.02, y: 0.76, c: WART, glow: 0.7, tint: 0.62 },
      { r: r * 0.93, y: 0.83, c: CAP, glow: 0.26, tint: 0.9 }, { r: r * 0.62, y: 0.93, c: CAP, glow: 0.16, tint: 0.9 }, { r: r * 0.28, y: 0.99, c: CROWN, glow: 0.12, tint: 0.9 }, { r: 0, y: 1, c: CROWN, glow: 0.12, tint: 0.9 },
    ];
    lift = 0.022; wave = 0.05;
  } else {
    // a funnel: thin walls, the light in its throat and along the frilled rim
    const r = 0.3 + rnd() * 0.08;
    k = [
      { r: 0.05, y: -0.12, c: FOOT, glow: 0, tint: 0 }, { r: 0.042, y: 0.1, c: CREAM, glow: 0.05, tint: 0.2 }, { r: 0.05, y: 0.42, c: CREAM, glow: 0.12, tint: 0.5, under: 0.4 }, { r: r * 0.42, y: 0.72, c: GILL, glow: 0.3, tint: 0.7, under: 1 },
      { r: r * 0.88, y: 0.93, c: GILL, glow: 0.6, tint: 0.8, under: 1 }, { r: r * 1.06, y: 0.965, c: WART, glow: 1, tint: 0.62 }, { r: r * 0.86, y: 0.97, c: CAP, glow: 0.7, tint: 0.9 }, { r: r * 0.38, y: 0.76, c: CROWN, glow: 0.42, tint: 0.9 }, { r: 0, y: 0.56, c: CROWN, glow: 0.6, tint: 0.9 },
    ];
    wave = 0.09; lift = 0.035;
  }
  const n = fine ? 5 : 3;
  const rim = (t: number) => Math.exp(-(((t - 0.6) / 0.16) ** 2));
  return lathe(outline(k, per), { sides, bend, wave: (a, t) => 1 + wave * rim(t) * (Math.sin(a * n + p1) + 0.5 * Math.sin(a * 2 + p2)), lift: (a, t) => lift * rim(t) * Math.sin(a * n + p2) });
}

/** A tuft of mushrooms on common ground, the tall ones in the middle, the others leaning away from them. About `size` metres high. */
export function tuft(kind: Kind, seed: number, size: number, fine: number): THREE.BufferGeometry {
  const rnd = random(seed), n = kind === 'dish' ? 4 + Math.floor(rnd() * 3) : 6 + Math.floor(rnd() * 4), out: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const q = i / n, a = i * 2.4 + rnd() * 0.7, d = size * (kind === 'dish' ? 0.74 : kind === 'horn' ? 0.8 : 0.5) * Math.sqrt(q) * (0.8 + rnd() * 0.5), h = size * (1 - 0.62 * q) * (0.82 + rnd() * 0.3), away = 0.34 * Math.sqrt(q) + rnd() * 0.08;
    const g = one(kind, rnd, fine);
    m.makeRotationFromEuler(e.set(Math.sin(a) * away, rnd() * 6.283, -Math.cos(a) * away, 'XZY')).scale(new THREE.Vector3(h, h, h)).setPosition(Math.cos(a) * d, 0, Math.sin(a) * d);
    out.push(g.applyMatrix4(m));
  }
  return mergeGeometries(out)!;
}

/** Brackets growing out of a trunk, one above the other: half dishes, wide side towards +Z, the trunk's face at z = 0. */
export function shelves(seed: number, fine: number): THREE.BufferGeometry {
  const rnd = random(seed + 400), n = 6 + Math.floor(rnd() * 3), out: THREE.BufferGeometry[] = [];
  let y = 0;
  for (let i = 0; i < n; i++) {
    const r = 0.19 * (1 - 0.55 * i / n) * (0.72 + rnd() * 0.5), p = rnd() * 6.283, h = r * 0.62, side = (i % 2 ? 1 : -1) * (0.03 + rnd() * 0.12);
    // zones of light and dark run round the top, as on a turkey tail; the pale growing edge is the brightest
    const g = lathe(outline([
      { r: 0, y: -h * 0.6, c: GILL, glow: 0.7, tint: 0.5, under: 0.2 }, { r: r * 0.5, y: -h * 0.42, c: GILL, glow: 0.9, tint: 0.6, under: 0.2 }, { r: r * 0.93, y: -h * 0.12, c: GILL, glow: 1, tint: 0.7, under: 0.2 }, { r: r * 1.03, y: h * 0.02, c: WART, glow: 1, tint: 0.55 },
      { r: r * 0.93, y: h * 0.15, c: CAP, glow: 0.6, tint: 0.7 }, { r: r * 0.8, y: h * 0.27, c: CROWN, glow: 0.2, tint: 0.95 }, { r: r * 0.66, y: h * 0.33, c: CAP, glow: 0.4, tint: 0.8 }, { r: r * 0.5, y: h * 0.43, c: CROWN, glow: 0.14, tint: 0.95 }, { r: r * 0.3, y: h * 0.48, c: CAP, glow: 0.24, tint: 0.8 }, { r: 0, y: h * 0.56, c: CROWN, glow: 0.1, tint: 0.9 },
    ], fine ? 2 : 1), { sides: fine ? 26 : 9, wave: (a, t) => 1 + 0.06 * Math.sin(a * 5 + p) * Math.min(1, t * 3), lift: (a, t) => r * 0.07 * Math.sin(a * 4 + p) * Math.sin(Math.PI * t) });
    g.scale(1.2, 1, 0.95).rotateX(0.16 + rnd() * 0.16).rotateY((rnd() - 0.5) * 0.3).translate(side, y, -0.035);
    out.push(g);
    y += 0.055 + rnd() * 0.085;
  }
  return mergeGeometries(out)!;
}

/**
 * A giant to jump on: `top` metres high with a cap of radius `r`. Its cap is a shallow cushion, so that feet find hold.
 * `solid` returns just stem and cap, for the collision.
 */
export function giant(top: number, r: number, seed: number, fine: number, solid = false): THREE.BufferGeometry {
  const rnd = random(seed + 90), thick = Math.min(0.62, 0.3 + r * 0.17), under = top - thick, s = 0.13 + r * 0.1 + top * 0.012, lean = 0.05 + 0.03 * top, turn = rnd() * 6.283, p1 = rnd() * 6.283, p2 = rnd() * 6.283;
  // the stem swings out and comes back: the cap sits right above its foot
  const bend = (y: number): [number, number] => { const q = Math.min(1, Math.max(0, y / under)), k = lean * Math.sin(q * Math.PI); return [Math.cos(turn) * k, Math.sin(turn) * k]; };
  const ring = under * 0.66, tall = under > 0.9;
  const k: Ring[] = [
    { r: s * 1.7, y: -0.35, c: FOOT, glow: 0, tint: 0 }, { r: s * 1.55, y: 0.05, c: FOOT, glow: 0, tint: 0.05 }, { r: s * 1.12, y: Math.min(0.42, under * 0.4), c: CREAM, glow: 0.02, tint: 0.1 }, { r: s * 0.88, y: under * 0.7, c: CREAM, glow: 0.06, tint: 0.2 }, { r: s * 0.95, y: under * 0.97, c: GILL, glow: 0.4, tint: 0.4 },
    { r: r * 0.4, y: under + thick * 0.16, c: GILL, glow: 0.8, tint: 0.7, under: 1 }, { r: r * 0.74, y: under + thick * 0.1, c: GILL, glow: 0.95, tint: 0.75, under: 1 }, { r: r * 0.94, y: under - thick * 0.02, c: GILL, glow: 1, tint: 0.8, under: 1 },
    { r: r * 1.0, y: under + thick * 0.06, c: WART, glow: 0.8, tint: 0.68 }, { r: r * 0.985, y: under + thick * 0.3, c: CAP, glow: 0.4, tint: 0.9 }, { r: r * 0.86, y: under + thick * 0.62, c: CAP, glow: 0.24, tint: 0.92 }, { r: r * 0.6, y: under + thick * 0.86, c: CAP, glow: 0.17, tint: 0.92 }, { r: r * 0.28, y: under + thick * 0.98, c: CROWN, glow: 0.13, tint: 0.92 }, { r: 0, y: top, c: CROWN, glow: 0.12, tint: 0.92 },
  ];
  const rim = (t: number) => Math.exp(-(((t - 0.62) / 0.13) ** 2));
  const o: Lathe = { sides: fine ? 48 : 18, bend, wave: (a, t) => 1 + 0.028 * rim(t) * (Math.sin(a * 5 + p1) + 0.6 * Math.sin(a * 3 + p2)), lift: (a, t) => 0.03 * rim(t) * Math.sin(a * 4 + p2) };
  const body = lathe(outline(k, fine ? 3 : 1), o);
  if (solid) return body;
  const out = [body];
  if (tall) {           // the torn skirt round the stem that every such mushroom keeps
    const c = bend(ring), q = s * 0.93;
    const hang = (t: number) => Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 1.5;
    out.push(lathe(outline([
      { r: q * 0.9, y: ring + 0.12, c: CREAM, glow: 0.1, tint: 0.2 }, { r: q * 1.28, y: ring + 0.05, c: WART, glow: 0.14, tint: 0.3 }, { r: q * 1.72, y: ring - 0.08, c: WART, glow: 0.24, tint: 0.35 }, { r: q * 2.0, y: ring - 0.22, c: WART, glow: 0.45, tint: 0.45 },
      { r: q * 1.93, y: ring - 0.245, c: CREAM, glow: 0.4, tint: 0.4, under: 1 }, { r: q * 1.6, y: ring - 0.13, c: CREAM, glow: 0.3, tint: 0.4, under: 1 }, { r: q * 1.18, y: ring - 0.02, c: CREAM, glow: 0.2, tint: 0.3, under: 1 }, { r: q * 0.85, y: ring + 0.02, c: CREAM, glow: 0.1, tint: 0.2, under: 1 },
    ], fine ? 2 : 1), { sides: fine ? 40 : 14, wave: (a, t) => 1 + 0.06 * hang(t) * Math.sin(a * 7 + p1), lift: (a, t) => hang(t) * (0.026 * Math.sin(a * 7 + p2) + 0.012 * Math.sin(a * 12)) }).translate(c[0], 0, c[1]));
  }
  // warts: flat cushions let into the skin, smaller towards the rim, in loose rings
  const up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), quat = new THREE.Quaternion(), m = new THREE.Matrix4();
  const height = (q: number) => { let i = k.length - 1; while (i > 8 && k[i - 1].r < q) i--; const a = k[i], b = k[i - 1], t = (q - a.r) / (b.r - a.r || 1); return a.y + (b.y - a.y) * (t * t * (0.35) + t * 0.65); };
  for (const [share, count, size] of [[0.2, 3, 0.085], [0.48, 7, 0.07], [0.74, 11, 0.052]] as const) for (let i = 0; i < count; i++) {
    const a = (i + rnd() * 0.6) / count * 6.283 + share * 9, d = r * (share + (rnd() - 0.5) * 0.1), w = r * size * (0.75 + rnd() * 0.6), e = 0.06 * r;
    n.set(Math.cos(a) * (height(d - e) - height(d + e)), 2 * e, -Math.sin(a) * (height(d - e) - height(d + e))).normalize();
    const g = lathe([{ r: w * 1.05, y: -0.05, c: WART, glow: 0.4, tint: 0.4 }, { r: w, y: 0.006, c: WART, glow: 0.75, tint: 0.45 }, { r: w * 0.72, y: w * 0.2 + 0.006, c: WART, glow: 0.9, tint: 0.45 }, { r: 0, y: w * 0.27 + 0.006, c: WART, glow: 0.9, tint: 0.45 }], { sides: fine ? 9 : 5, wave: (b) => 1 + 0.12 * Math.sin(b * 3 + a * 5) });
    out.push(g.applyMatrix4(m.compose(new THREE.Vector3(Math.cos(a) * d, height(d), -Math.sin(a) * d), quat.setFromUnitVectors(up, n), new THREE.Vector3(1, 1, 1))));
  }
  return mergeGeometries(out)!;
}
