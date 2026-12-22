import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Shapes of the things tea is made with. All have vertex colours, so that they can be drawn with the materials of the house they stand in. */

export type Tint = readonly [number, number, number];
export type P2 = readonly [number, number];

/** Paint a geometry one colour, or by place. */
export function painted(g: THREE.BufferGeometry, tint: Tint | ((x: number, y: number, z: number) => Tint)): THREE.BufferGeometry {
  const p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.set(typeof tint === 'function' ? tint(p.getX(i), p.getY(i), p.getZ(i)) : tint, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.deleteAttribute('uv');
  return g;
}
/** Thrown on the wheel: an outline of [radius, height], from the foot up the outside and down the inside again. */
export const turned = (line: readonly P2[], tint: Parameters<typeof painted>[1], seg = 32): THREE.BufferGeometry => painted(new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg), tint);
export const rod = (points: readonly THREE.Vector3[], r: number, tint: Parameters<typeof painted>[1], seg = 20, round = 8): THREE.BufferGeometry => painted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...points]), seg, r, round), tint);
export const join = (...parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts)!;

const GLAZE: Tint = [0.98, 0.985, 0.97], BLUE: Tint = [0.16, 0.27, 0.5];
/** White glaze with fine blue lines at the given heights. */
const lined = (...at: number[]) => (_x: number, y: number): Tint => (at.some((h) => Math.abs(h - y) < 0.0007) ? BLUE : GLAZE);

/** The bowl of the lidded cup, without its saucer; origin under its foot. */
export const gaiwan = (): THREE.BufferGeometry => turned([[0, 0.002], [0.019, 0.002], [0.02, 0], [0.0225, 0], [0.023, 0.006], [0.031, 0.014], [0.0375, 0.027], [0.041, 0.04], [0.0425, 0.0452], [0.0432, 0.0465], [0.047, 0.053], [0.0476, 0.0542], [0.0466, 0.0546], [0.0415, 0.0465], [0.0395, 0.04], [0.0358, 0.027], [0.029, 0.0155], [0.016, 0.009], [0, 0.0085]], lined(0.0465, 0.0452, 0.0542), 40);
export const saucer = (): THREE.BufferGeometry => turned([[0, 0.003], [0.028, 0.003], [0.029, 0], [0.032, 0], [0.036, 0.004], [0.056, 0.0125], [0.0585, 0.0146], [0.0575, 0.0156], [0.038, 0.0075], [0.027, 0.006], [0.025, 0.0095], [0.0235, 0.0095], [0.022, 0.006], [0, 0.006]], lined(0.0146, 0.0156), 40);
export const lid = (): THREE.BufferGeometry => turned([[0, -0.002], [0.02, -0.001], [0.034, -0.0045], [0.0405, -0.0055], [0.0412, -0.0045], [0.035, -0.001], [0.022, 0.006], [0.012, 0.0085], [0.0085, 0.0105], [0.0105, 0.0165], [0.0135, 0.019], [0.012, 0.0198], [0, 0.0165]], lined(-0.0055, -0.0045, 0.019), 36);
export const cup = (): THREE.BufferGeometry => turned([[0, 0.0015], [0.012, 0.0015], [0.0125, 0], [0.0145, 0], [0.0152, 0.0035], [0.021, 0.0095], [0.0258, 0.019], [0.0286, 0.0295], [0.0294, 0.0325], [0.0286, 0.0332], [0.0274, 0.0295], [0.0245, 0.019], [0.0195, 0.0108], [0.011, 0.0065], [0, 0.006]], lined(0.0325, 0.0295), 32);
/** The pitcher that makes every cup taste the same. Its lip is on +x. */
export function pitcher(): THREE.BufferGeometry {
  const g = turned([[0, 0.002], [0.023, 0.002], [0.024, 0], [0.028, 0], [0.0325, 0.01], [0.035, 0.028], [0.0335, 0.05], [0.0325, 0.064], [0.034, 0.0725], [0.0332, 0.0735], [0.0312, 0.064], [0.032, 0.05], [0.0332, 0.028], [0.029, 0.0095], [0.016, 0.0065], [0, 0.006]], lined(0.0725, 0.064), 36);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {        // the lip: the rim drawn out to one side
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = THREE.MathUtils.smoothstep(y, 0.05, 0.0735), a = Math.atan2(z, x), out = Math.exp(-((a / 0.42) ** 2)) * up;
    p.setX(i, x + 0.0145 * out); p.setY(i, y + 0.004 * out); p.setZ(i, z * (1 - 0.35 * out));
  }
  g.computeVertexNormals();
  return g;
}
export const PITCHER_LIP = { x: 0.049, y: 0.076 };

/** The open dish the dry leaves wait in: a piece of a tube, its mouth on -x. */
export function leafDish(): THREE.BufferGeometry {
  const seg = 14, long = 10, pos: number[] = [], idx: number[] = [];
  for (const side of [0, 1]) for (let i = 0; i <= long; i++) for (let j = 0; j <= seg; j++) {
    const u = i / long, a = (j / seg - 0.5) * 2.5, wide = 0.032 * (0.52 + 0.48 * Math.sin(Math.min(1, u * 1.35 + 0.06) * Math.PI / 2)) * (u > 0.9 ? 1 - (u - 0.9) * 2.2 : 1), r = wide - (side ? 0.0022 : 0);
    pos.push(-0.062 + 0.124 * u, 0.0335 - Math.cos(a) * r + (u > 0.88 ? (u - 0.88) * 0.09 : 0), Math.sin(a) * r);
  }
  const row = seg + 1, half = (long + 1) * row;
  for (const side of [0, 1]) for (let i = 0; i < long; i++) for (let j = 0; j < seg; j++) {
    const a = side * half + i * row + j, b = a + 1, c = a + row, d = c + 1;
    if (side) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const rim = (list: number[]) => { for (let k = 0; k + 1 < list.length; k++) { const a = list[k], b = list[k + 1]; idx.push(a, b, a + half, b, b + half, a + half, a, a + half, b, b, a + half, b + half); } };
  rim(Array.from({ length: row }, (_, j) => j)); rim(Array.from({ length: row }, (_, j) => long * row + j));
  rim(Array.from({ length: long + 1 }, (_, i) => i * row)); rim(Array.from({ length: long + 1 }, (_, i) => i * row + seg));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return painted(g, (x) => (x < -0.058 ? BLUE : GLAZE));
}

/** An iron kettle with a hoop to carry it by; the spout is on +x. For the material `tea_iron`: the colours only lighten it. */
export function kettle(): THREE.BufferGeometry {
  const iron: Tint = [1, 1, 1], v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
  const studs = (x: number, y: number, z: number): Tint => (y > 0.045 && y < 0.082 && Math.hypot(x, z) > 0.06 ? [1.25, 1.2, 1.12] : iron);
  const body = turned([[0, 0], [0.062, 0], [0.07, 0.004], [0.0745, 0.012], [0.0835, 0.03], [0.0868, 0.05], [0.0835, 0.07], [0.073, 0.087], [0.058, 0.0975], [0.043, 0.1015], [0.0425, 0.1045], [0.0385, 0.1045], [0.038, 0.1]], studs, 40);
  const top = turned([[0.0405, 0.1035], [0.041, 0.1062], [0.032, 0.1115], [0.014, 0.1145], [0.007, 0.1155], [0.0062, 0.119], [0.0105, 0.1235], [0.0112, 0.128], [0.007, 0.1315], [0, 0.132]], (_x, y) => (y > 0.116 ? [6, 4.4, 2.2] : iron), 32);
  const spout = rod([v(0.068, 0.052), v(0.093, 0.062), v(0.107, 0.082), v(0.124, 0.1)], 0.0098, iron, 14, 10), p = spout.getAttribute('position');
  for (let i = 0; i < p.count; i++) {        // it narrows towards the mouth
    const k = THREE.MathUtils.clamp((p.getX(i) - 0.068) / 0.056, 0, 1), cy = 0.052 + 0.048 * k ** 1.15, cx = 0.068 + 0.056 * k, s = 1.25 - 0.5 * k;
    p.setXYZ(i, cx + (p.getX(i) - cx) * s, cy + (p.getY(i) - cy) * s, p.getZ(i) * s);
  }
  spout.computeVertexNormals();
  const hoop = rod([v(-0.069, 0.088), v(-0.074, 0.118), v(-0.066, 0.16), v(-0.04, 0.187), v(0, 0.194), v(0.04, 0.187), v(0.066, 0.16), v(0.074, 0.118), v(0.069, 0.088)], 0.0046, iron, 40, 8);
  const wrap = rod([v(-0.034, 0.1895), v(0, 0.1943), v(0.034, 0.1895)], 0.0074, (x) => (Math.floor((x + 1) * 210) % 2 ? [4.6, 3.1, 1.7] : [3.7, 2.4, 1.3]), 30, 10);
  return join(body, top, spout, hoop, wrap);
}
export const KETTLE = { grip: 0.194, spout: { x: 0.129, y: 0.104 } };

/** A disc for the surface of what is in a cup, and a thin column for what is being poured. */
export const surface = (): THREE.BufferGeometry => painted(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), [1, 1, 1]);
export const stream = (): THREE.BufferGeometry => painted(new THREE.CylinderGeometry(0.0026, 0.0016, 1, 8, 6, true).translate(0, -0.5, 0), [1, 1, 1]);
export function recolour(g: THREE.BufferGeometry, c: THREE.Color): void { const a = g.getAttribute('color'); for (let i = 0; i < a.count; i++) a.setXYZ(i, c.r, c.g, c.b); a.needsUpdate = true; }

/** A picker's basket, woven from split bamboo: radius and height in metres, origin under its middle. */
export const BASKET = { r: 0.135, h: 0.2 };
/** The middle of the body, seen from the basket. */
export const WORN = { x: -0.11, z: -0.235 };
export function basket(): THREE.BufferGeometry {
  const around = 88, up = 22, parts: THREE.BufferGeometry[] = [];
  const wide = (u: number) => BASKET.r * (0.72 + 0.34 * Math.sin(Math.min(1, u * 1.15) * 1.9)) * (u > 0.8 ? 1 - (u - 0.8) * 0.55 : 1);
  for (const side of [1, -1]) {
    const line = Array.from({ length: up + 1 }, (_, i) => new THREE.Vector2(wide(i / up) - (side < 0 ? 0.006 : 0), 0.004 + BASKET.h * i / up));
    if (side < 0) line.reverse();
    const g = new THREE.LatheGeometry(line, around), p = g.getAttribute('position'), c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {      // over one, under one
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rib = Math.round((Math.atan2(z, x) / (2 * Math.PI) + 0.5) * around), ring = Math.round((y - 0.004) / BASKET.h * up);
      const over = (rib + ring) % 2 ? 1 : -1, r = Math.hypot(x, z), k = 1 + over * 0.0021 / r, t = (over > 0 ? 0.98 : 0.6) * (0.9 + 0.1 * Math.sin(ring * 12.9 + rib * 0.7)) * (side < 0 ? 0.6 : 1);
      p.setX(i, x * k); p.setZ(i, z * k); c.set([0.72 * t, 0.55 * t, 0.3 * t], i * 3);
    }
    g.computeVertexNormals(); g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    parts.push(g);
  }
  const ring = (y: number, r: number, thick: number, t: Tint) => painted(new THREE.TorusGeometry(r, thick, 8, 56).rotateX(Math.PI / 2).translate(0, y, 0), (x, _y, z) => { const s = Math.floor(Math.atan2(z, x) * 14) % 2 ? 1 : 0.78; return [t[0] * s, t[1] * s, t[2] * s]; });
  parts.push(ring(0.004 + BASKET.h, wide(1), 0.0068, [0.66, 0.47, 0.24]), ring(0.006, wide(0), 0.006, [0.6, 0.43, 0.22]));
  parts.push(painted(new THREE.CircleGeometry(wide(0), 32).rotateX(-Math.PI / 2).translate(0, 0.008, 0), [0.4, 0.3, 0.17]));
  // the cord it hangs by, round the waist of whoever wears it: they stand behind it and a little to its right
  const cord = Array.from({ length: 33 }, (_, i) => { const a = i / 32 * 2 * Math.PI; return new THREE.Vector3(WORN.x + Math.cos(a) * 0.192, BASKET.h - 0.012 + 0.02 * Math.sin(a), WORN.z + Math.sin(a) * 0.15); });
  parts.push(rod(cord, 0.0045, (x, _y, z) => (Math.floor(Math.atan2(z - WORN.z, x - WORN.x) * 30) % 2 ? [0.5, 0.36, 0.2] : [0.36, 0.25, 0.13]), 90, 6));
  return join(...parts);
}

/** Two young leaves and a bud, as they are picked: 7 cm, growing along +y from the origin. */
export function sprig(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], P = new THREE.Vector3(), side = new THREE.Vector3(), way = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const blade = (y: number, turn: number, lean: number, long: number, wide: number, tip: Tint, foot: Tint) => {
    const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn)), base = pos.length / 3, n = 5;
    side.crossVectors(up, out).normalize();
    P.set(0, y, 0);
    for (let i = 0; i <= n; i++) {
      const u = i / n, a = lean + u * 0.55, w = wide * Math.sin(Math.PI * Math.min(0.97, 0.08 + u * 0.9)) ** 0.8;
      way.copy(up).multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a));
      const t = [0, 1, 2].map((k) => foot[k] + (tip[k] - foot[k]) * u);
      for (const s of [-1, 0, 1]) {
        pos.push(P.x + side.x * s * w, P.y + Math.abs(s) * w * 0.42, P.z + side.z * s * w); col.push(...t.map((q) => q * (s ? 1 : 0.86)));
      }
      P.addScaledVector(way, long / n);
    }
    for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) { const a = base + i * 3 + s; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  };
  const YOUNG: Tint = [0.34, 0.5, 0.09], SOFT: Tint = [0.2, 0.36, 0.06], DEW: Tint = [0.5, 0.6, 0.2];
  blade(0.018, 0.3, 0.85, 0.052, 0.0125, YOUNG, SOFT); blade(0.03, 0.3 + 2.7, 0.62, 0.044, 0.0105, YOUNG, SOFT); blade(0.036, 1.7, 0.08, 0.034, 0.0042, DEW, YOUNG);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const stem = rod([new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0.001, 0.02, 0), new THREE.Vector3(0, 0.042, 0)], 0.0016, SOFT, 4, 5);
  return join(g, stem);
}

/** One leaf of a heap. */
export interface Leaf { x: number; y: number; z: number; /** turn, tip, roll */ a: number; b: number; c: number; long: number; /** 0 flat, 1 rolled up */ curl: number; r: number; g: number; bl: number }

const QUAT = new THREE.Quaternion(), EUL = new THREE.Euler(0, 0, 0, 'YXZ'), PT = new THREE.Vector3();
/** Many loose leaves as one mesh: write `list`, then call `write`. Ten corners a leaf, moved by the processor: only while someone is at work with them. */
export class Heap {
  readonly mesh: THREE.Mesh;
  readonly list: Leaf[];
  private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private col: THREE.BufferAttribute;
  constructor(readonly count: number, mat: THREE.Material) {
    const n = count * 8, g = new THREE.BufferGeometry(), idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.col = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    for (const a of [this.pos, this.nor, this.col]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('color', this.col);
    // 0 the stalk, 1 2 3 and 4 5 6 across, 7 the point
    for (let i = 0; i < count; i++) for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [1, 4, 5], [1, 5, 2], [2, 5, 6], [2, 6, 3], [4, 7, 5], [5, 7, 6]]) idx.push(i * 8 + a, i * 8 + b, i * 8 + c);
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.2);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.receiveShadow = true;
    this.list = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, a: 0, b: 0, c: 0, long: 0.04, curl: 0, r: 0.3, g: 0.5, bl: 0.12 }));
  }
  write(shown = this.count): void {
    const P = this.pos.array as Float32Array, N = this.nor.array as Float32Array, C = this.col.array as Float32Array;
    this.mesh.geometry.setDrawRange(0, shown * 24);
    for (let i = 0; i < shown; i++) {
      const l = this.list[i], w = l.long * 0.2 * (1 - 0.62 * l.curl), lift = l.long * 0.17 * l.curl + l.long * 0.03, bend = l.long * 0.2 * l.curl;
      QUAT.setFromEuler(EUL.set(l.b, l.a, l.c));
      const put = (k: number, u: number, s: number, y: number, tone: number) => {
        const o = (i * 8 + k) * 3;
        PT.set(s, y, (u - 0.5) * l.long * (1 - 0.22 * l.curl)).applyQuaternion(QUAT);
        P[o] = l.x + PT.x; P[o + 1] = l.y + PT.y; P[o + 2] = l.z + PT.z;
        PT.set(-s * (6 + 30 * l.curl), 1, 0).normalize().applyQuaternion(QUAT);
        N[o] = PT.x; N[o + 1] = PT.y; N[o + 2] = PT.z;
        C[o] = l.r * tone; C[o + 1] = l.g * tone; C[o + 2] = l.bl * tone;
      };
      put(0, 0, 0, bend, 0.8);
      for (const [k, u] of [[1, 0.36], [4, 0.72]] as const) { put(k, u, -w, lift, 1.05); put(k + 1, u, 0, 0, 0.82); put(k + 2, u, w, lift, 1.05); }
      put(7, 1, 0, bend * 1.3, 1.1);
    }
    this.pos.needsUpdate = this.nor.needsUpdate = this.col.needsUpdate = true;
  }
}

/** What the four kinds of tea look like: dry leaf, and liquor when it is thin and when it has stood long. */
export type TeaKind = 'house' | 'green' | 'oolong' | 'rock' | 'burnt';
export interface TeaSort { name: string; dry: Tint; thin: number; strong: number; /** seconds in the bowl that suit it best */ best: number; taste: [string, string, string]; }
export const TEAS: Record<TeaKind, TeaSort> = {
  house: { name: '云岫毛峰', dry: [0.3, 0.38, 0.17], thin: 0xe3e6a6, strong: 0xb9a640, best: 7, taste: ['清清淡淡，像山里的早晨', '嫩香、微甜，喉咙里慢慢回甘', '有点苦，过一会儿又甜回来了'] },
  green: { name: '手炒绿茶', dry: [0.34, 0.44, 0.18], thin: 0xe0e79c, strong: 0xaeb03e, best: 6, taste: ['淡淡的豆香，很清爽', '鲜！是刚从茶垄上摘下来的味道', '泡久了，有点涩'] },
  oolong: { name: '手炒乌龙', dry: [0.3, 0.27, 0.13], thin: 0xefd287, strong: 0xc07a22, best: 9, taste: ['花香在杯盖上，茶汤还轻', '兰花一样的香气，又厚又滑', '浓得像琥珀，提神'] },
  rock: { name: '手炒岩茶', dry: [0.2, 0.15, 0.1], thin: 0xe5a855, strong: 0x8a3a12, best: 11, taste: ['火香先到，茶味还没出来', '焦糖、木头和石头的味道，满口都是', '像一口浓浓的山'] },
  burnt: { name: '炒焦的茶', dry: [0.09, 0.075, 0.06], thin: 0xb98a55, strong: 0x3f2413, best: 8, taste: ['有股锅巴味', '焦香焦香的，意外地还能喝', '苦！不过是自己炒的，喝完它'] },
};

/** A basket two thirds full, for somebody who has been picking all morning (npc/wear.ts). */
export function filledBasket(): THREE.Group {
  const g = new THREE.Group(), leaf = new THREE.MeshStandardMaterial({ name: 'tea-shoot', vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }), n = 80;
  const heap = new THREE.InstancedMesh(sprig(), leaf, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3(0.9, 0.9, 0.9);
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i * 0.618) % 1) * BASKET.r * 0.84, a = i * 2.4;
    heap.setMatrixAt(i, m.compose(p.set(Math.cos(a) * r, BASKET.h * 0.78 + 0.03 * (1 - (r / BASKET.r) ** 2) + 0.012 * ((i * 0.37) % 1), Math.sin(a) * r), q.setFromEuler(e.set(0.85 + 0.7 * ((i * 0.73) % 1), i * 1.9, 0)), s));
  }
  heap.computeBoundingSphere();
  g.add(new THREE.Mesh(basket(), new THREE.MeshStandardMaterial({ name: 'tea-basket', vertexColors: true, roughness: 0.8 })), heap);
  return g;
}
