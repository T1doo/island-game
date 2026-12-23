import * as THREE from 'three';
import type { V3 } from './poses';

/**
 * The face: blinking, chewing, talking, smiling. The heads come without any of that, so the shapes are worked out once per
 * body from the mesh itself: the eyelids are turned about the eyeballs, the jaw about a hinge at the ears, the lips
 * and brows are pushed about around the mouth and above the eyes. They become morph targets of the skin, brows and beard.
 */

/** Order of the morph targets on the skin, brows and beard. */
const SHAPES = ['blink', 'jaw', 'smile', 'pucker', 'brow', 'cheek'] as const;
type Shape = (typeof SHAPES)[number];
/** What a face can be asked to do, each 0 to 1. Whatever is left out goes its own way (blinking by itself, a calm look). */
export interface Mood { smile?: number; talk?: number; blink?: number; jaw?: number; pucker?: number; brow?: number; chew?: number; lookX?: number; lookY?: number }

const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const bump = (d2: number, s: number) => Math.exp(-d2 / (2 * s * s));

interface Marks { mouth: THREE.Vector3; head: THREE.Vector3; eye: THREE.Vector3; R: number }

function landmarks(model: THREE.Object3D): Marks {
  model.updateMatrixWorld(true);
  const body = model.getObjectByName('Body') as THREE.Mesh, head = model.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());
  const p = body.geometry.getAttribute('position');
  // the mouth is a real opening in the mesh: its floor and roof lie a couple of centimetres behind the lips on the middle line
  let y = 0, n = 0, z = 0;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.004 && p.getZ(i) > 0.06 && p.getZ(i) < 0.08 && Math.abs(p.getY(i) - head.y - 0.028) < 0.012) { y += p.getY(i); n++; }
  y = n ? y / n : head.y + 0.028;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.004 && Math.abs(p.getY(i) - y) < 0.006) z = Math.max(z, p.getZ(i));
  const eyes = (model.getObjectByName('Eyes') as THREE.Mesh | undefined)?.geometry.getAttribute('position'), box = new THREE.Box3(), v = new THREE.Vector3();
  if (eyes) for (let i = 0; i < eyes.count; i++) if (eyes.getX(i) > 0) box.expandByPoint(v.fromBufferAttribute(eyes, i));
  const eye = box.getCenter(new THREE.Vector3()), R = (box.max.y - box.min.y) / 2;
  eye.z = box.max.z - R;
  return { mouth: new THREE.Vector3(0, y, z), head, eye, R };
}

/** Where the lips meet, measured from the head joint with the model upright (metres in the model's own units: left, up, forward). */
export function mouthOf(model: THREE.Object3D): V3 {
  const m = model.getObjectByName('Body')!.userData.mouth as V3 | undefined, { mouth, head } = m ? { mouth: new THREE.Vector3(...m), head: model.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3()) } : landmarks(model);
  return [0, mouth.y - head.y, mouth.z - head.z];
}

/** The middle between the eyes, measured the same way as `mouthOf`. */
export function eyesOf(model: THREE.Object3D): V3 {
  model.updateMatrixWorld(true);
  const eyes = (model.getObjectByName('Eyes') as THREE.Mesh | undefined)?.geometry, head = model.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());
  if (!eyes) return [0, 0.08, 0.09];
  eyes.computeBoundingBox();
  const b = eyes.boundingBox!;
  return [0, (b.min.y + b.max.y) / 2 - head.y, b.max.z - head.z];
}

/** Work out the shapes and store them on the geometries of a freshly loaded model. Every copy of the model shares them. */
export function addFaceShapes(model: THREE.Object3D): void {
  const body = model.getObjectByName('Body') as THREE.SkinnedMesh, geo = body.geometry;
  if (geo.morphAttributes.position) return;
  const { mouth, eye, R } = landmarks(model), female = eye.y < 1.68, P = geo.getAttribute('position') as THREE.BufferAttribute, index = geo.index!;
  body.userData.mouth = mouth.toArray();          // (copies of the model keep it)
  const headBone = body.skeleton.bones.findIndex((b) => b.name === 'Head'), SI = geo.getAttribute('skinIndex'), SW = geo.getAttribute('skinWeight');
  const isHead = (i: number) => { let w = 0; for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === headBone) w += SW.getComponent(i, k); return w; };

  // ---- the front of the head, welded across texture seams
  const ids: number[] = [], weldOf = new Map<string, number>(), W: number[] = [], at: THREE.Vector3[] = [], own: number[] = [], local = new Int32Array(P.count).fill(-1);
  for (let i = 0; i < P.count; i++) {
    if (P.getY(i) < mouth.y - 0.14 || P.getZ(i) < -0.04) continue;
    const w = isHead(i);
    if (w <= 0.01) continue;
    const key = `${P.getX(i).toFixed(5)},${P.getY(i).toFixed(5)},${P.getZ(i).toFixed(5)}`;
    let k = weldOf.get(key);
    if (k === undefined) { k = at.length; weldOf.set(key, k); at.push(new THREE.Vector3().fromBufferAttribute(P, i)); own.push(w); }
    local[i] = k; ids.push(i); W.push(k);
  }
  const next: Map<number, number>[] = at.map(() => new Map());
  for (let t = 0; t < index.count; t += 3) for (let e = 0; e < 3; e++) {
    const a = local[index.getX(t + e)], b = local[index.getX(t + (e + 1) % 3)];
    if (a < 0 || b < 0 || a === b) continue;
    const d = at[a].distanceTo(at[b]); next[a].set(b, d); next[b].set(a, d);
  }
  /** Way along the skin from the vertex nearest to a point: round the corner of the mouth, not across the lips. */
  const along = (from: THREE.Vector3): Float32Array => {
    const d = new Float32Array(at.length).fill(1e3); let s = 0;
    at.forEach((v, i) => { if (v.distanceToSquared(from) < at[s].distanceToSquared(from)) s = i; });
    d[s] = 0;
    let front = [s];
    while (front.length) { const nf = new Set<number>(); for (const a of front) for (const [b, l] of next[a]) if (d[a] + l < d[b] - 1e-7) { d[b] = d[a] + l; nf.add(b); } front = [...nf]; }
    return d;
  };
  const upper = along(new THREE.Vector3(0, mouth.y + 0.014, mouth.z)), lower = along(new THREE.Vector3(0, mouth.y - 0.018, mouth.z - 0.004));

  // ---- the eyelids: angle of the rim above and below the middle of the eyeball, at each distance across it
  const R1 = R * 1.05, polar = (v: THREE.Vector3) => { const dy = v.y - eye.y, dz = v.z - eye.z; return { a: Math.atan2(dy, dz), r: Math.hypot(dy, dz) }; };
  const inEye = (v: THREE.Vector3) => Math.abs(Math.abs(v.x) - eye.x) < R * 1.02 && v.z > eye.z && Math.abs(v.distanceTo(EYE.set(Math.sign(v.x) * eye.x, eye.y, eye.z)) - R) < R * 0.22;
  /** the rims as cubic curves over the way across the eye (-1 at the nose, 1 outside) */
  const rims = (): [number[], number[]] => {
    const N = 16, hi: [number, number][] = [], lo: [number, number][] = [], pts = at.filter((v) => v.x > 0 && inEye(v)).map((v) => [(v.x - eye.x) / R, polar(v).a]);
    for (let k = 0; k <= N; k++) {
      const u = -0.92 + 1.84 * k / N, split = -0.1 + 0.12 * (u + 1) / 2, near = pts.filter((q) => Math.abs(q[0] - u) < 0.13);
      const above = near.filter((q) => q[1] > split).map((q) => q[1]), below = near.filter((q) => q[1] <= split).map((q) => q[1]);
      if (above.length) hi.push([u, Math.min(...above)]); if (below.length) lo.push([u, Math.max(...below)]);
    }
    return [cubic(hi), cubic(lo)];
  };
  let [up, low] = rims();
  const lid = (c: number[], x: number) => { const u = clamp((x - eye.x) / R, -1, 1); return c[0] + u * (c[1] + u * (c[2] + u * c[3])); };
  /** Turn a point of a lid by `da` about the eyeball, never into it. */
  const turn = (v: THREE.Vector3, da: number, out: THREE.Vector3) => {
    const { a, r } = polar(v), dx = Math.abs(v.x) - eye.x, need = Math.sqrt(Math.max(0, R1 * R1 - dx * dx)), rr = Math.abs(da) > 0.05 ? Math.max(r, need) : r;
    return out.set(0, eye.y + Math.sin(a + da) * rr - v.y, eye.z + Math.cos(a + da) * rr - v.z);
  };
  const lidPush = (v: THREE.Vector3, close: number, out: THREE.Vector3): void => {
    out.set(0, 0, 0);
    const x = Math.abs(v.x), side = Math.abs(x - eye.x) / R;
    if (side > 1.5 || v.z < eye.z || Math.abs(v.y - eye.y) > R * 1.8) return;
    const { a, r } = polar(v), lo = lid(low, x), hi = Math.max(lid(up, x), lo + 0.02), meet = lo + 0.1 * (hi - lo), fade = 1 - smooth(side, 0.92, 1.4);
    if (r > R * 1.9) return;
    if (a > (hi + lo) / 2) turn(v, (meet - hi) * close * (1 - smooth(a - hi, 0.1, 0.62)) * fade, out);
    else turn(v, (meet - lo) * close * (1 - smooth(lo - a, 0.05, 0.5)) * fade, out);
  };

  // ---- the inside of the mouth is a shallow pocket (with its own patch of the skin texture): make room in it for teeth
  const uv = geo.getAttribute('uv'), inside = new Uint8Array(at.length);
  ids.forEach((i, n) => { if (inPatch(uv.getX(i), uv.getY(i)) && P.getZ(i) < mouth.z - 0.0125 && Math.abs(P.getY(i) - mouth.y) < 0.012) inside[W[n]] = 1; });
  ids.forEach((i, n) => { if (!inPatch(uv.getX(i), uv.getY(i))) inside[W[n]] = 0; });          // (the lips themselves share points with it)

  // which triangles of the skin texture that is, for whoever paints it
  const patch: number[] = [];
  for (let t = 0; t < index.count; t += 3) {
    const f = [0, 1, 2].map((e) => index.getX(t + e));
    if (f.every((i) => local[i] >= 0 && inPatch(uv.getX(i), uv.getY(i)) && Math.abs(P.getY(i) - mouth.y) < 0.014 && P.getZ(i) > mouth.z - 0.03)) for (const i of f) patch.push(uv.getX(i), uv.getY(i));
  }
  geo.userData.mouthUv = patch;

  // ---- a kinder face to begin with: brows level instead of scowling, the upper lids a little higher, the corners of the mouth not drooping
  const corner = 0.026, D = new THREE.Vector3();
  const browLift = (v: THREE.Vector3, inner: number, outer: number): number => {
    const x = Math.abs(v.x), by = eye.y + 0.0125, k = Math.exp(-((v.y - by) ** 2) / (2 * 0.011 ** 2)) * smooth(v.z, 0.02, 0.055);
    return k * (inner * bump((x - 0.014) ** 2, 0.012) + outer * bump((x - 0.05) ** 2, 0.016));
  };
  const kinder = (v: THREE.Vector3, out: THREE.Vector3): void => {
    lidPush(v, -0.32, out);
    if (v.y < eye.y) out.multiplyScalar(0.2);
    const b = browLift(v, female ? 0.0008 : 0.0026, -0.0008); out.y += b; out.z -= b * 0.25;
    const c = bump((Math.abs(v.x) - corner) ** 2 + (v.y - mouth.y) ** 2, 0.009) * smooth(v.z, 0.03, 0.06);
    out.y += 0.0016 * c;
  };
  const shift = at.map((v, i) => { const o = new THREE.Vector3(); kinder(v, o); if (inside[i]) o.set(0, upper[i] < lower[i] ? 0.008 : -0.01, -0.03); return o; });
  const before = at.map((v) => v.clone());
  shift.forEach((s, i) => at[i].add(s));
  ids.forEach((i, n) => { const v = at[W[n]]; P.setXYZ(i, v.x, v.y, v.z); });
  P.needsUpdate = true;
  // the lids have moved: measure their rims again
  [up, low] = rims();

  // ---- the shapes
  const hinge = hingeOf(mouth);
  const shapes: Record<Shape, (v: THREE.Vector3, i: number, out: THREE.Vector3) => void> = {
    blink: (v, _i, out) => lidPush(v, 1, out),
    jaw: (v, i, out) => {
      // the lower lip, chin and jaw line turn down; the corners go half way, the cheeks and the throat stretch between
      const w = smooth(upper[i] - lower[i], -0.02, 0.022) * smooth(v.z, 0.0, 0.055) * smooth(v.y, mouth.y - 0.085, mouth.y - 0.055) * own[i];
      const a = JAW * w, dy = v.y - hinge.y, dz = v.z - hinge.z;
      out.set(-Math.sign(v.x) * Math.min(Math.abs(v.x), 0.003) * w * bump((v.y - mouth.y) ** 2, 0.02), dy * Math.cos(a) - dz * Math.sin(a) - dy, dy * Math.sin(a) + dz * Math.cos(a) - dz);
    },
    smile: (v, i, out) => {
      const x = Math.abs(v.x), s = Math.sign(v.x), front = smooth(v.z, 0.02, 0.05), dy = v.y - mouth.y;
      const c = bump((x - corner) ** 2 + (dy * 0.9) ** 2, 0.0115) * front, lips = bump(dy * dy, 0.011) * (1 - smooth(x, 0.03, 0.05)) * front, cheek = bump((x - 0.036) ** 2 + (dy - 0.026) ** 2, 0.014) * front;
      out.set(s * (0.0062 * c + 0.0022 * cheek + 0.1 * x * lips), 0.0056 * c + 0.0036 * cheek - 0.0008 * lips * (1 - x / 0.03), -0.0036 * c + 0.0026 * cheek - 0.0012 * lips);
      if (upper[i] < lower[i]) out.y += 0.0015 * lips * (1 - smooth(x, 0.012, 0.026));       // a wide smile shows the teeth
      // the lower lids are pushed up by the cheeks
      const l = bump((x - eye.x) ** 2 + (v.y - eye.y + R * 0.75) ** 2, 0.008) * front; out.y += 0.0014 * l; out.z += 0.0014 * l;
    },
    pucker: (v, _i, out) => {
      const x = Math.abs(v.x), dy = v.y - mouth.y, k = bump((x / 1.6) ** 2 + dy ** 2, 0.0125) * smooth(v.z, 0.04, 0.065);
      out.set(-v.x * 0.42 * k, -dy * 0.12 * k, 0.0062 * k * (1 - x / 0.06));
    },
    brow: (v, _i, out) => { const b = browLift(v, 0.0062, 0.0048); out.set(0, b, -b * 0.3); },
    cheek: (v, _i, out) => {
      const k = bump((v.x - 0.043) ** 2 + (v.y - mouth.y - 0.004) ** 2, 0.0125) * smooth(v.z, 0.01, 0.045);
      out.set(0.0052 * k, 0, 0.0036 * k);
    },
  };
  const deltas = SHAPES.map((name) => at.map((v, i) => { const o = new THREE.Vector3(); shapes[name](v, i, o); return o; }));

  // ---- onto the skin, and onto what sits on it: brows and beard follow the skin right under them
  const store = (g: THREE.BufferGeometry, pick: (i: number) => [number, number][], open: (i: number) => boolean = () => false) => {
    const n = g.getAttribute('position').count, arrays = SHAPES.map(() => new Float32Array(n * 3));
    for (let i = 0; i < n; i++) for (const [k, w] of pick(i)) deltas.forEach((d, s) => { if (s === 0 && open(i)) return; arrays[s][i * 3] += d[k].x * w; arrays[s][i * 3 + 1] += d[k].y * w; arrays[s][i * 3 + 2] += d[k].z * w; });
    g.morphAttributes.position = arrays.map((a, s) => { const t = new THREE.BufferAttribute(a, 3); t.name = SHAPES[s]; return t; });
    g.morphTargetsRelative = true;
  };
  store(geo, (i) => (local[i] < 0 ? [] : [[local[i], 1]]));
  const front: number[] = []; before.forEach((v, k) => { if (v.z > 0.02) front.push(k); });
  for (const name of ['Brows', 'Hair_Beard', 'Hair_Moustache']) {
    const g = (model.getObjectByName(name) as THREE.Mesh | undefined)?.geometry;
    if (!g) continue;
    const q = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), near: [number, number][][] = [];
    for (let i = 0; i < q.count; i++) {
      v.fromBufferAttribute(q, i);
      const best = front.map((k) => [k, before[k].distanceToSquared(v)] as [number, number]).sort((a, b) => a[1] - b[1]).slice(0, 4);
      let sum = 0; for (const b of best) { b[1] = 1 / (b[1] + 1e-6); sum += b[1]; }
      near.push(best.map(([k, w]) => [k, w / sum]));
      D.set(0, 0, 0); for (const [k, w] of near[i]) D.addScaledVector(shift[k], w);
      q.setXYZ(i, v.x + D.x, v.y + D.y, v.z + D.z);
    }
    q.needsUpdate = true;
    const lash = lashes(g, eye.y);
    store(g, (i) => near[i], (i) => !lash[i]);         // (the brows stay where they are when the eyes close, the lashes go with the lids)
  }
  // ---- the eyeballs turn: 20 degrees to the character's left, and up
  const eyes = (model.getObjectByName('Eyes') as THREE.Mesh | undefined)?.geometry;
  if (eyes) {
    const q = eyes.getAttribute('position'), a = Math.PI / 9, side = new Float32Array(q.count * 3), high = new Float32Array(q.count * 3);
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i) - Math.sign(q.getX(i)) * eye.x, y = q.getY(i) - eye.y, z = q.getZ(i) - eye.z;
      side[i * 3] = x * Math.cos(a) + z * Math.sin(a) - x; side[i * 3 + 2] = -x * Math.sin(a) + z * Math.cos(a) - z;
      high[i * 3 + 1] = y * Math.cos(a) + z * Math.sin(a) - y; high[i * 3 + 2] = -y * Math.sin(a) + z * Math.cos(a) - z;
    }
    eyes.morphAttributes.position = [new THREE.BufferAttribute(side, 3), new THREE.BufferAttribute(high, 3)];
    eyes.morphTargetsRelative = true;
  }
}
const EYE = new THREE.Vector3();

/** Which points of the brows' mesh are lashes: the pieces of it that begin below the middle of the eye. */
export function lashes(g: THREE.BufferGeometry, eyeY: number): boolean[] {
  const p = g.getAttribute('position'), index = g.index!, up = Array.from({ length: p.count }, (_, i) => i), known = new Map<string, number>(), low = new Map<number, number>();
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`, j = known.get(k); if (j === undefined) known.set(k, i); else up[top(i)] = top(j); }
  for (let t = 0; t < index.count; t += 3) for (const e of [1, 2]) up[top(index.getX(t + e))] = top(index.getX(t));
  for (let i = 0; i < p.count; i++) low.set(top(i), Math.min(low.get(top(i)) ?? 9, p.getY(i)));
  return up.map((_, i) => low.get(top(i))! < eyeY);
}
/** How far the jaw opens, radians, and the hinge it turns about. */
const JAW = 0.27, hingeOf = (mouth: THREE.Vector3) => ({ y: mouth.y + 0.022, z: 0.004 });

/** Least squares cubic through (u, v) points. */
function cubic(pts: [number, number][]): number[] {
  const A = [0, 1, 2, 3].map((i) => [...[0, 1, 2, 3].map((j) => pts.reduce((s, [u]) => s + u ** (i + j), i === j ? 1e-4 : 0)), pts.reduce((s, [u, v]) => s + v * u ** i, 0)]);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k < 5; k++) A[j][k] -= f * A[i][k]; }
  return A.map((r, i) => r[4] / r[i]);
}

/** Where the inside of the mouth lies in the skin texture (u and v from, to). */
const MOUTH_UV = [0.105, 0.6, 0.175, 0.72] as const;
const inPatch = (u: number, v: number) => u > MOUTH_UV[0] && u < MOUTH_UV[2] && v > MOUTH_UV[1] && v < MOUTH_UV[3];

let teethGeo: { top: THREE.BufferGeometry; bottom: THREE.BufferGeometry; tongue: THREE.BufferGeometry } | null = null;
const enamel = new THREE.MeshStandardMaterial({ color: 0xe4dbcd, roughness: 0.35 }), flesh = new THREE.MeshStandardMaterial({ color: 0xb5545a, roughness: 0.5 });
/** Two rows of teeth and a tongue; the middle of the bite is the origin, +Z out of the mouth. */
function teeth(): NonNullable<typeof teethGeo> {
  if (teethGeo) return teethGeo;
  const row = (dir: 1 | -1, width: number[], height: number) => {
    const pos: number[] = [], idx: number[] = [];
    for (const s of [1, -1]) {
      let x = 0;
      width.forEach((w, i) => {
        // one tooth: a rounded front face bent round the arch
        const c = x + w / 2, h = height * (i === 2 ? 1.06 : 1 - 0.05 * i), b = pos.length / 3; x += w;
        for (let r = 0; r < 4; r++) for (let q = 0; q < 5; q++) {
          const u = q / 4 - 0.5, t = r / 3, round = 1 - 0.18 * (r === 0 ? 1 : 0) * (Math.abs(u) > 0.3 ? 1 : 0), px = s * (c + u * w * 0.95 * round), bulge = 0.0009 * Math.cos(u * Math.PI) * (0.5 + 0.5 * Math.sin(t * Math.PI));
          pos.push(px, dir * (t * h + (r === 0 && Math.abs(u) > 0.4 ? 0.0006 : 0)), -26 * px * px + bulge - 0.0012 * t);
        }
        for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) { const k = b + r * 5 + q, f = [k, k + 1, k + 5, k + 1, k + 6, k + 5]; if (s * dir < 0) f.reverse(); idx.push(...f); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const tongue = new THREE.SphereGeometry(1, 14, 8); tongue.scale(0.014, 0.0045, 0.017); tongue.translate(0, -0.0075, -0.021);
  return (teethGeo = { top: row(1, [0.0078, 0.0062, 0.0066, 0.006], 0.0125), bottom: row(-1, [0.0052, 0.0056, 0.006, 0.006], 0.0074), tongue });
}

/** What the mouth does during a clip: [seconds, mood] keys; the values between are blended. `chew` moves the jaw by itself. */
type Track = [number, Mood][];
const bite = (at: number): Track => [[0, { chew: 0.9 }], [at - 0.34, { chew: 0.2, jaw: 0 }], [at - 0.12, { jaw: 0.95 }], [at - 0.02, { jaw: 0.9 }], [at + 0.09, { jaw: 0.05, chew: 0 }], [at + 0.3, { chew: 1 }]];
const TRACKS: Record<string, Track> = {
  bite: [[0, { smile: 0.4 }], ...bite(0.54).slice(1)], bite2: bite(0.54), bite3: bite(0.54),
  nibble: [[0, { smile: 0.4 }], ...bite(0.5).slice(1), [1.55, { chew: 1 }], ...bite(2.0).slice(1).map(([t, m]) => [t, m] as [number, Mood])],
  drink: [[0, {}], [0.42, { jaw: 0.1 }], [0.6, { jaw: 0.3, pucker: 0.45 }], [2.1, { jaw: 0.3, pucker: 0.45 }], [2.35, { jaw: 0.05 }], [2.65, { jaw: 0.3, blink: 0.7, brow: 0.4 }], [3.0, { smile: 0.8 }]],
  sip: [[0, { smile: 0.5 }], [0.55, { pucker: 0.4 }], [0.75, { pucker: 1 }], [2.2, { pucker: 1 }], [2.4, { smile: 0.6 }], [3.2, { smile: 0.4 }], [3.45, { pucker: 1 }], [4.8, { pucker: 1 }], [5.1, { smile: 0.9, blink: 0.3 }]],
  crack: [[0, {}], [0.9, { brow: -0.4 }], [1.0, { brow: -0.6, blink: 0.7 }], [1.2, { brow: -0.3 }], [1.42, { brow: -0.4 }], [1.5, { brow: -0.6, blink: 0.8 }], [1.75, {}], [2.1, { smile: 0.9, brow: 0.6 }], [3.2, { smile: 0.5 }]],
  toss: [[0, { chew: 0.8 }], [0.95, { chew: 0.4, smile: 0.4 }]],
  peel: [[0, {}], [2.5, { smile: 0.4 }]],
  pitonDrive: [[0, {}], [1.05, { brow: -0.5 }], [1.14, { brow: -0.7, blink: 0.6 }], [1.3, { brow: -0.4 }], [1.54, { brow: -0.7, blink: 0.6 }], [1.7, { brow: -0.4 }], [1.95, { brow: -0.7, blink: 0.7 }], [2.3, { smile: 0.3 }]],
  fishStrike: [[0, { brow: 0.8 }], [0.45, { brow: -0.2, jaw: 0.15 }]],
  fishShow: [[0, { jaw: 0.2 }], [0.9, { smile: 0.6, brow: 0.6 }], [1.4, { smile: 1, jaw: 0.12, brow: 0.5 }], [3.2, { smile: 0.9 }]],
  fishKeep: [[0, { smile: 0.9 }], [1.35, { smile: 0.4 }]],
  fishFree: [[0, { smile: 0.6 }], [0.8, { smile: 0.8, brow: 0.4 }], [1.6, { smile: 0.5 }]],
  roastTurn: [[0, { smile: 0.3 }], [0.4, { brow: 0.5, jaw: 0.12 }], [1, { smile: 0.5 }]],
  fishMiss: [[0, { brow: 0.7, jaw: 0.25 }], [0.6, { smile: -0.5, blink: 0.35, brow: 0.5 }], [1.7, {}]],
  n_yawn: [[0, {}], [0.8, { jaw: 0.3, brow: 0.3 }], [1.6, { jaw: 0.95, blink: 1, brow: 0.7 }], [2.6, { jaw: 0.9, blink: 1, brow: 0.6 }], [3.2, { jaw: 0.1, blink: 0.5 }], [3.8, {}]],
  n_stretch: [[0, {}], [1.6, { blink: 0.9, brow: 0.4 }], [6.4, { blink: 0.9, smile: 0.5 }], [7.4, { smile: 0.6 }]],
  n_smell: [[0, {}], [1.9, { blink: 1, smile: 0.35 }], [3.6, { blink: 1, smile: 0.7 }], [4.4, { smile: 0.8 }], [7.6, { smile: 0.4 }]],
  n_hammer: [[0, { brow: -0.3 }], [3.3, { brow: -0.5 }], [4.0, { brow: 0.2 }], [5.2, { smile: 0.4 }]],
  n_propose: [[0, { brow: 0.3 }], [2.0, { blink: 0.8, pucker: 0.4 }], [2.8, { brow: 0.4 }], [4.0, { smile: 0.8, brow: 0.6, talk: 1 }], [6.6, { smile: 0.9, brow: 0.7, talk: 1 }], [7.3, { smile: -0.4, blink: 0.9, brow: 0.6 }], [8.9, { smile: -0.3, blink: 0.5, brow: 0.5 }], [10.4, { brow: 0.2 }]],
  n_plea: [[0, { smile: 0.5, brow: 0.7 }], [1.3, { smile: 0.75, brow: 0.8 }], [2.5, { smile: 0.5, brow: 0.7, blink: 0.3 }], [5.2, { smile: 0.5, brow: 0.7 }]],
  n_given: [[0, { smile: 0.85, brow: 0.5 }], [2.1, { smile: 1, brow: 0.6, blink: 0.15 }], [4.2, { smile: 0.85, brow: 0.5 }]],
  n_moved: [[0, { brow: 0.9, blink: 0.1, smile: 0.4 }], [1.8, { brow: 1, blink: 0.35, smile: 0.7 }], [3.6, { brow: 0.9, blink: 0.1, smile: 0.4 }]],
  n_embrace: [[0, { smile: 0.8, blink: 1 }], [6.4, { smile: 0.8, blink: 1 }]], n_embraceL: [[0, { smile: 0.7, blink: 1 }], [6.4, { smile: 0.7, blink: 1 }]],
  e_salute: [[0, { brow: 0.2 }], [1.5, { brow: 0.1 }], [2, { smile: 0.8 }]], e_thumbs: [[0, {}], [0.45, { smile: 1, brow: 0.5 }]], e_highfive: [[0, { smile: 0.6 }], [1.5, { smile: 0.8, brow: 0.4 }], [1.66, { smile: 1, jaw: 0.35, brow: 0.7 }]],
  e_kiss: [[0, { smile: 0.4 }], [0.4, { pucker: 1, blink: 0.8 }], [0.85, { pucker: 1, blink: 0.6 }], [1.15, { smile: 0.9, brow: 0.4 }]], e_shrug: [[0, {}], [0.35, { smile: -0.35, brow: 0.9, pucker: 0.25 }], [1.3, { smile: -0.2, brow: 0.7 }], [1.7, { smile: 0.3 }]],
  e_facepalm: [[0, { brow: 0.3 }], [0.4, { blink: 1, brow: -0.4, smile: -0.3 }], [2.0, { blink: 1, brow: -0.2 }], [2.5, { smile: 0.3 }]], e_surprise: [[0, { brow: 0.6 }], [0.14, { brow: 1, jaw: 0.75 }], [1.2, { brow: 0.9, jaw: 0.45 }], [1.75, { smile: 0.5 }]],
  e_handstand: [[0, { brow: -0.3 }], [1.2, { brow: -0.5, jaw: 0.1 }]], e_cartwheel: [[0, { brow: -0.2 }], [0.4, { jaw: 0.2 }], [1.3, { smile: 1 }]], e_backflip: [[0, { brow: -0.4 }], [0.6, { jaw: 0.2 }], [1.3, { smile: 1, brow: 0.4 }]], roll: [[0, { brow: -0.4, blink: 0.3 }], [0.8, {}]],
  e_dry: [[0, {}], [0.3, { blink: 1, pucker: 0.5 }], [1.2, { blink: 0.9 }], [1.5, { smile: 0.5 }]], e_breathe: [[0, {}], [0.9, { blink: 1, smile: 0.4 }], [2.1, { blink: 1, smile: 0.6 }], [2.5, { pucker: 0.6, blink: 0.9 }], [3.9, { blink: 1, smile: 0.5 }], [5, { smile: 0.8 }]],
  jump: [[0, { brow: 0.3 }]], fall: [[0, { brow: 0.6 }], [0.6, { brow: 1, jaw: 0.3 }]],
};
/** Lasting moods while a state goes on. */
const STATE: Record<string, Mood> = {
  e_shower: { blink: 1, smile: 0.35 }, e_soak: { blink: 0.55, smile: 0.6 },
  e_clap: { smile: 0.9, brow: 0.35 }, e_beckon: { smile: 0.7, brow: 0.5 }, e_cry: { smile: -1, jaw: 0.35, blink: 0.75, brow: 0.9 }, e_stomp: { smile: -0.8, brow: -0.9, jaw: 0.08 }, e_pushup: { brow: -0.4, pucker: 0.35 }, e_jacks: { smile: 0.4, jaw: 0.2 }, e_yoga: { blink: 1, smile: 0.25 },
  e_meditate: { blink: 1, smile: 0.25 }, e_hug: { smile: 0.25 }, e_belly: { smile: 0.55 }, e_pant: { jaw: 0.45, brow: 0.35 }, e_shiver: { brow: 0.6, smile: -0.35, chew: 0.5 }, e_warm: { smile: 0.55 }, roast: { smile: 0.4 }, e_wade: { brow: 0.15 },
  run: { jaw: 0.12 }, dance: { smile: 0.85, brow: 0.3 }, cheer: { smile: 1, jaw: 0.3, brow: 0.6 }, wave: { smile: 0.8, brow: 0.4 }, talk: { talk: 1 }, yes: { smile: 0.5 }, no: { brow: 0.4 },
  n_treat: { smile: 0.8, brow: 0.3 }, n_groove: { smile: 0.8 }, n_wipe: { blink: 0.4, brow: 0.3 }, n_measure: { brow: -0.4 },
  lie: { blink: 1, smile: 0.35 }, lounge: { blink: 1, smile: 0.35 }, sit: { smile: 0.25 }, glide: { smile: 0.4 }, glideOpen: { brow: 0.7, jaw: 0.2 }, glideDive: { brow: -0.2, smile: 0.5, jaw: 0.1 }, bar: { smile: 0.9, jaw: 0.4, brow: 0.5 },
  fishFight: { brow: -0.5, smile: 0.2, jaw: 0.08 }, wall: { brow: -0.25 }, climb: { brow: -0.2 }, ladder: { brow: -0.12 }, surf: { smile: 0.4 }, surfAir: { smile: 0.8, jaw: 0.3 }, swim: { pucker: 0.25 }, crawl: { jaw: 0.08 }, flutter: { pucker: 0.3 }, fly: { smile: 0.4 }, zip: { brow: 0.6, jaw: 0.25 },
};
const KEYS = ['smile', 'talk', 'blink', 'jaw', 'pucker', 'brow', 'chew'] as const;

/** Moves one character's face. */
export class Face {
  private meshes: THREE.Mesh[] = [];
  private mouth = new THREE.Group(); private jaw = new THREE.Group(); private teeth: THREE.Object3D; private bite: number;
  private eyes: THREE.Mesh | null;
  private now: Record<(typeof KEYS)[number], number> = { smile: 0, talk: 0, blink: 0, jaw: 0, pucker: 0, brow: 0, chew: 0 };
  private asked: Mood = {};
  private t = Math.random() * 10;
  private blinkIn = 1 + Math.random() * 3; private blinkT = -1;
  private lookIn = 1; private gaze = new THREE.Vector2(); private want = new THREE.Vector2();
  private chewT = 0; private talkT = 0;

  constructor(model: THREE.Object3D) {
    for (const name of ['Body', 'Brows', 'Hair_Beard', 'Hair_Moustache']) { const m = model.getObjectByName(name) as THREE.Mesh | undefined; if (m?.geometry?.morphAttributes.position) { m.updateMorphTargets(); this.meshes.push(m); } }
    // teeth and tongue hang on the head bone; the model stands in its rest pose here, so they can be placed in its own space
    const mouth = new THREE.Vector3(...((model.getObjectByName('Body')!.userData.mouth as V3 | undefined) ?? [0, 0, 0])), bone = model.getObjectByName('Head')!, t = teeth(), own = model.getObjectByName('Body')!.userData, hinge = own.hinge ? { y: own.hinge[1] as number, z: own.hinge[2] as number } : hingeOf(mouth), k = (own.teeth as number | undefined) ?? 1, deep = (own.gums as number | undefined) ?? 1, low = own.teeth ? 0.72 : 1;
    model.updateMatrixWorld(true);
    bone.matrixWorld.clone().invert().multiply(model.matrixWorld).decompose(this.mouth.position, this.mouth.quaternion, this.mouth.scale);
    const bite = new THREE.Vector3(0, mouth.y - 0.0022 * deep, mouth.z - 0.0085 * deep - (deep - 1) * 0.004), top = new THREE.Mesh(t.top, enamel), bottom = new THREE.Mesh(t.bottom, enamel), tongue = new THREE.Mesh(t.tongue, flesh);
    top.position.copy(bite); this.teeth = top; this.bite = bite.y;
    this.jaw.position.set(0, hinge.y, hinge.z);
    bottom.position.set(0, bite.y - hinge.y - 0.0003, bite.z - hinge.z - 0.0016); tongue.position.copy(bottom.position);
    for (const m of [top, bottom, tongue]) m.scale.set(k, low, k);
    this.jaw.add(bottom, tongue); this.mouth.add(top, this.jaw); bone.add(this.mouth);
    this.eyes = (model.getObjectByName('Eyes') as THREE.Mesh | undefined) ?? null;
    if (this.eyes?.geometry.morphAttributes.position) this.eyes.updateMorphTargets(); else this.eyes = null;
  }

  /** Ask for an expression; it lasts until the next call. `set({})` lets the face go its own way again. */
  set(mood: Mood): void { this.asked = mood; }

  /** `clip` and `time`: what the body is doing, and for how long. */
  update(dt: number, clip: string, time: number): void {
    this.t += dt;
    const base = STATE[clip] ?? {}, track = TRACKS[clip], ask = this.asked, n = this.now;
    for (const k of KEYS) {
      let v = base[k] ?? 0;
      if (track) {
        let i = 0; while (i < track.length - 1 && track[i + 1][0] <= time) i++;
        const [t0, a] = track[i], b = track[i + 1];
        v = a[k] ?? 0;
        if (b) v += ((b[1][k] ?? 0) - v) * clamp((time - t0) / (b[0] - t0), 0, 1);
      }
      if (ask[k] !== undefined) v = ask[k]!;
      n[k] += (v - n[k]) * (1 - Math.exp(-dt * (track || k === 'blink' ? 26 : 7)));
    }
    // ---- blinking, now and then twice
    if ((this.blinkIn -= dt) < 0) { this.blinkIn = Math.random() < 0.18 ? 0.28 : 2 + Math.random() * 4.5; this.blinkT = 0; }
    let blink = n.blink;
    if (this.blinkT >= 0) { this.blinkT += dt; const u = this.blinkT / 0.19; blink = Math.max(blink, u < 0.35 ? u / 0.35 : u < 0.5 ? 1 : 1 - (u - 0.5) / 0.5); if (u >= 1) this.blinkT = -1; }
    // ---- the eyes jump from one thing to the next and rest there
    if ((this.lookIn -= dt) < 0) { this.lookIn = 0.7 + Math.random() * 2.6; this.want.set((Math.random() - 0.5) * 1.1, (Math.random() - 0.45) * 0.45); if (Math.random() < 0.4) this.want.multiplyScalar(0.15); }
    const g = this.gaze, k = 1 - Math.exp(-dt * 34);
    g.x += ((ask.lookX ?? this.want.x) - g.x) * k; g.y += ((ask.lookY ?? this.want.y) - g.y) * k;
    // ---- chewing goes round, talking opens and closes in syllables
    this.chewT += dt * 9.5; this.talkT += dt * (13 + 5 * Math.sin(this.t * 1.7));
    const chew = n.chew * (0.17 + 0.17 * Math.sin(this.chewT)), say = n.talk * Math.max(0, 0.22 + 0.3 * Math.sin(this.talkT) * Math.sin(this.t * 3.1 + 1) + 0.14 * Math.sin(this.talkT * 0.53));
    const round = n.talk * 0.35 * Math.max(0, Math.sin(this.t * 4.3)), cheek = n.chew * (0.65 + 0.35 * Math.sin(this.chewT * 0.5));
    const w = [clamp(blink - 0.12 * Math.max(0, g.y), 0, 1), clamp(n.jaw + chew + say, 0, 1), n.smile + 0.12 * (1 - Math.abs(n.smile)), clamp(n.pucker + round, 0, 1), n.brow + 0.25 * Math.max(0, g.y) + 0.12 * n.talk * Math.sin(this.t * 1.9), cheek];
    for (const m of this.meshes) for (let i = 0; i < w.length; i++) m.morphTargetInfluences![i] = w[i];
    this.mouth.visible = w[1] > 0.02 || w[2] > 0.4;
    this.jaw.rotation.x = JAW * w[1];
    // lips cover the teeth while chewing and in a small smile; they show in a bite, a shout or a grin
    this.teeth.position.y = this.bite + 0.0078 * (1 - Math.max(smooth(w[1], 0.3, 0.65), smooth(w[2], 0.55, 0.95)));
    if (this.eyes) { this.eyes.morphTargetInfluences![0] = g.x; this.eyes.morphTargetInfluences![1] = g.y; }
  }
}
