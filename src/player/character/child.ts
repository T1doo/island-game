import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { BodyAsset } from './assets';
import { lashes } from './face';

/**
 * A child's body, worked out from a grown-up's when it is first needed. Children are not small grown-ups: the head is big, the face
 * short and round with large eyes, a button of a nose and hardly a jaw; the neck is thin, the shoulders narrow, the limbs
 * soft and without muscles. Every point of skin, clothes and hair goes through the same map (the face in `Head`,
 * the body bone by bone), so everything still fits, and the face's shapes and the clips of the grown-ups go on working.
 */

/** How much of a grown-up's length (along the bone) and thickness (across it) each part has. Three numbers: width, length, depth of the trunk. */
const LEG = 0.84;
const PARTS: [RegExp, [number, number] | [number, number, number]][] = [
  [/^pelvis/, [0.84, 0.86, 0.95]], [/^spine_01/, [0.84, 0.84, 0.97]], [/^spine_02/, [0.8, 0.84, 0.94]], [/^spine_03/, [0.75, 0.84, 0.86]],
  [/^clavicle/, [0.74, 0.8]], [/^upperarm/, [0.8, 0.8]], [/^lowerarm/, [0.8, 0.86]], [/^(hand|index|middle|ring|pinky|thumb)/, [0.9, 0.9]],
  [/^neck/, [0.5, 0.74]], [/^Head/, [1.56, 1.56]], [/^thigh/, [LEG, 0.84]], [/^calf/, [LEG, 0.88]], [/^(foot|ball)/, [0.88, 0.88]],
];
/** What a child never wears. */
const NOT_WORN = /^(Hair_Beard|Hair_Moustache|Over_|Acc_Sunglasses|Top_Long)/;
const LIMB = /^(upperarm|lowerarm|thigh|calf)_[lr]$/;

const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
const bell = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));

/** The head, in the grown-up's own measures. */
class Head {
  private eye = new THREE.Vector3(); private R: number; private to = new THREE.Vector3();
  /** which points of the brows are lashes */
  readonly lash: boolean[];
  /** the line of the brows: height as a parabola of the way across */
  private brow: [number, number, number] = [0, 0, 0];

  constructor(model: THREE.Object3D, private mouth: THREE.Vector3) {
    const box = new THREE.Box3(), v = new THREE.Vector3(), e = (model.getObjectByName('Eyes') as THREE.Mesh).geometry.getAttribute('position');
    for (let i = 0; i < e.count; i++) if (e.getX(i) > 0) box.expandByPoint(v.fromBufferAttribute(e, i));
    this.R = (box.max.y - box.min.y) / 2; box.getCenter(this.eye); this.eye.z = box.max.z - this.R;
    const b = (model.getObjectByName('Brows') as THREE.Mesh).geometry.getAttribute('position'), S = new THREE.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0), r = new THREE.Vector3(), s = S.elements;
    this.lash = lashes((model.getObjectByName('Brows') as THREE.Mesh).geometry, this.eye.y);
    for (let i = 0; i < b.count; i++) if (!this.lash[i]) { const x = Math.abs(b.getX(i)), p = [1, x, x * x]; for (let j = 0; j < 3; j++) { for (let k = 0; k < 3; k++) s[j * 3 + k] += p[j] * p[k]; r.setComponent(j, r.getComponent(j) + p[j] * b.getY(i)); } }
    r.applyMatrix3(S.invert()); this.brow = [r.x, r.y, r.z];
    this.face(this.to.copy(this.eye));
    this.to.x += 0.0022; this.to.z -= this.R * (BIG - 1);        // (grown where they are, not out of the face)
  }

  /** the lay of the face, without the eyes */
  private face(p: THREE.Vector3): THREE.Vector3 {
    const E = this.eye.y, M = this.mouth.y, s = Math.sign(p.x), front = smooth(p.z, 0.0, 0.06);
    let x = Math.abs(p.x), y = p.y, z = p.z;
    // the nose: nearly flat between the eyes, a small round tip that turns up a little
    const ridge = 0.0885, over = Math.max(0, z - ridge), nose = bell(x, 0.013) * smooth(y, M + 0.017, M + 0.027) * (1 - smooth(y, E + 0.004, E + 0.03));
    const tip = bell(y - (M + 0.035), 0.011);
    z -= over * nose * (0.8 - 0.26 * tip);
    x *= 1 - 0.2 * bell(y - (M + 0.03), 0.014) * bell(x, 0.018) * front;
    y += 0.0045 * bell(y - (M + 0.024), 0.01) * bell(x, 0.014) * front;
    // no ridge over the eyes, a full forehead
    z -= 0.0035 * bell(y - (E + 0.014), 0.009) * smooth(z, 0.05, 0.08);
    z += 0.006 * bell(y - (E + 0.052), 0.02) * smooth(z, 0.03, 0.07) * bell(x, 0.05);
    // a small mouth with soft lips
    const lips = bell(x, 0.024) * bell(y - M, 0.009) * front;
    x *= 1 - 0.2 * lips; y += (y - M) * 0.25 * lips;
    // round cheeks, a small chin, no corners to the jaw
    const c = bell(y - (M + 0.012), 0.017) * bell(x - 0.044, 0.018) * front;
    x += 0.0062 * c; z += 0.0075 * c;
    const jaw = 1 - smooth(y, M - 0.034, M + 0.012), corner = smooth(x, 0.022, 0.055);
    x *= 1 - 0.1 * jaw * corner; y += 0.006 * jaw * corner * smooth(z, -0.05, 0.02);
    z += 0.002 * jaw * bell(x, 0.02) * front;
    // the skull: wide and high, the face under it short
    const up = smooth(y, E - 0.03, E + 0.05);
    x *= 1 + 0.085 * up; z *= 1 + 0.05 * up;
    const d = y - E;
    y = E + (d > 0 ? d * 1.04 : -0.105 * 0.76 * Math.min(1, -d / 0.105) + Math.min(0, d + 0.105));
    return p.set(s * x, y, z);
  }

  /** how high the skin was (before) and is now (after) above the plane of the face, for the brows that lie on it */
  private before!: Relief; private after!: Relief;
  rest(skin: THREE.BufferGeometry): void {
    const p = skin.getAttribute('position'), v = new THREE.Vector3(), a: THREE.Vector3[] = [], b: THREE.Vector3[] = [], near: number[] = [], index = skin.index!;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); a.push(v.clone()); b.push(v.z > 0.02 && Math.abs(v.y - this.eye.y) < 0.06 ? this.map(v.clone()) : v.clone()); }
    for (let t = 0; t < index.count; t += 3) if ([0, 1, 2].every((k) => { const q = a[index.getX(t + k)]; return q.z > 0.02 && Math.abs(q.y - this.eye.y) < 0.06; })) near.push(index.getX(t), index.getX(t + 1), index.getX(t + 2));
    this.before = new Relief(a, near); this.after = new Relief(b, near);
  }
  /** Brows: a thin soft arch, higher above the eyes, lying on the new forehead. */
  private arch(p: THREE.Vector3): THREE.Vector3 {
    const x = Math.abs(p.x), line = this.brow[0] + x * (this.brow[1] + x * this.brow[2]), up = p.y - line, h = p.z - this.before.at(p.x, p.y, p.z);
    const u = clamp((x - 0.012) / 0.046, -0.1, 1.1);
    p.x = Math.sign(p.x) * (0.0165 + 0.042 * u); p.y = this.to.y + this.R * BIG + 0.0052 + 0.0052 * Math.sin(Math.PI * clamp(0.12 + 0.74 * u, 0, 1)) - 0.0035 * u + up * 0.5;
    p.z = this.after.at(p.x, p.y, p.z) + h * 0.8 + 0.0014;
    return p;
  }

  map(p: THREE.Vector3, part = ''): THREE.Vector3 {
    if (part === 'Brows') return this.arch(p);
    if (part === 'Eyes') { const s = Math.sign(p.x); return p.set(s * (Math.abs(p.x) - this.eye.x), p.y - this.eye.y, p.z - this.eye.z).multiplyScalar(BIG * 0.95).add(H0.set(s * this.to.x, this.to.y, this.to.z)); }
    const s = Math.sign(p.x) || 1, dx = Math.abs(p.x) - this.eye.x, dy = p.y - this.eye.y, dz = p.z - this.eye.z, d = Math.hypot(dx, dy, dz) / this.R;
    const w = (1 - smooth(d, 1.45, 3.1)) * smooth(Math.abs(p.x), 0.002, 0.014);
    this.face(p);
    // round the eyes everything just grows, so that lids and eyeballs still fit each other
    if (w > 0) { p.x += (s * (this.to.x + dx * BIG) - p.x) * w; p.y += (this.to.y + dy * BIG - p.y) * w; p.z += (this.to.z + dz * BIG - p.z) * w; }
    return p;
  }
}
const BIG = 1.36, H0 = new THREE.Vector3();

/** The front of a surface as a height over x and y. */
class Relief {
  constructor(private v: THREE.Vector3[], private tris: number[]) {}
  at(x: number, y: number, other: number): number {
    let best = -1;
    for (let t = 0; t < this.tris.length; t += 3) {
      const a = this.v[this.tris[t]], b = this.v[this.tris[t + 1]], c = this.v[this.tris[t + 2]], d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (Math.abs(d) < 1e-12) continue;
      const u = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d, w = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d;
      if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6) best = Math.max(best, u * a.z + w * b.z + (1 - u - w) * c.z);
    }
    return best > 0 ? best : other;
  }
}

/** The height of the hips of the grown-up, where they and the child's are at rest (in their parent), and how much less the child's move. */
interface Grown { scene: THREE.Object3D; pelvis: number; from: THREE.Vector3; to: THREE.Vector3; k: number }
/** The grown-up behind each child's scene. */
export const grownOf = new WeakMap<THREE.Object3D, Grown>();

interface Bone { from: THREE.Vector3; to: THREE.Vector3; m: THREE.Matrix3 }

export function childOf(adult: BodyAsset): BodyAsset {
  const scene = cloneSkinned(adult.scene) as THREE.Group;
  const gone: THREE.Object3D[] = [];
  scene.traverse((o) => { if (NOT_WORN.test(o.name)) gone.push(o); });
  for (const o of gone) o.removeFromParent();
  scene.updateMatrixWorld(true);

  // ---- the bones, from the hips outwards
  const maps = new Map<string, Bone>(), order: THREE.Bone[] = [];
  scene.traverse((o) => { if ((o as THREE.Bone).isBone) order.push(o as THREE.Bone); });
  const at = (o: THREE.Object3D) => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  for (const b of order) {
    const from = at(b), part = PARTS.find(([r]) => r.test(b.name))?.[1], up = b.parent && maps.get(b.parent.name), m = new THREE.Matrix3();
    if (part?.length === 3) m.set(part[0], 0, 0, 0, part[1], 0, 0, 0, part[2]);
    else if (part) {
      const next = b.children.find((c) => (c as THREE.Bone).isBone), a = next ? at(next).sub(from).normalize() : new THREE.Vector3(0, 1, 0), k = part[0] - part[1], g = part[1];
      m.set(g + k * a.x * a.x, k * a.x * a.y, k * a.x * a.z, k * a.x * a.y, g + k * a.y * a.y, k * a.y * a.z, k * a.x * a.z, k * a.y * a.z, g + k * a.z * a.z);
    } else if (up) m.copy(up.m);
    maps.set(b.name, { from, to: up ? from.clone().sub(up.from).applyMatrix3(up.m).add(up.to) : from.clone(), m });
  }
  // the soles stay on the ground
  const foot = maps.get('foot_l')!, drop = foot.from.y * 0.88 - foot.to.y;
  for (const [name, b] of maps) if (name !== 'root') b.to.y += drop;

  // ---- everything that hangs on them
  const mouth = new THREE.Vector3(...((scene.getObjectByName('Body') as THREE.Mesh).userData.mouth as [number, number, number])), head = new Head(scene, mouth), O = maps.get('Head')!;
  head.rest((scene.getObjectByName('Body') as THREE.Mesh).geometry);
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), H = new THREE.Vector3();
  const limbs = tubes(scene.getObjectByName('Body') as THREE.SkinnedMesh, maps);
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  scene.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const src = mesh.geometry, bones = mesh.skeleton.bones.map((b) => maps.get(b.name)!), headAt = mesh.skeleton.bones.findIndex((b) => b.name === 'Head');
    let geo = done.get(src);
    if (!geo) {
      const p0 = src.getAttribute('position'), SI = src.getAttribute('skinIndex'), SW = src.getAttribute('skinWeight'), n = p0.count, skin = mesh.name === 'Body';
      const map = (i: number, p: THREE.Vector3): THREE.Vector3 => {
        let h = 0, sum = 0;
        for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); sum += w; if (SI.getComponent(i, k) === headAt) h += w; }
        if (skin) limbs(i, p);
        if (h > 0) p.lerp(head.map(H.copy(p), mesh.name === 'Brows' && head.lash[i] ? '' : mesh.name), h);
        Q.set(0, 0, 0);
        for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > 0) { const b = bones[SI.getComponent(i, k)]; Q.addScaledVector(H.copy(p).sub(b.from).applyMatrix3(b.m).add(b.to), w / sum); } }
        return p.copy(Q);
      };
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) map(i, P.fromBufferAttribute(p0, i)).toArray(pos, i * 3);
      geo = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(src.attributes)) geo.setAttribute(name, a);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setIndex(src.index); geo.userData = src.userData;
      geo.setAttribute('normal', turned(src, geo));
      if (src.morphAttributes.position) {
        // (loose hair is keyed at a metre: only the way it goes counts there)
        const e = /^Hair_(Long|Pony|Bun)/.test(mesh.name) || /^Hair_(Long|Pony|Bun)/.test(mesh.parent!.name) ? 0.01 : 1;
        geo.morphAttributes.position = src.morphAttributes.position.map((d) => {
          const less = d.name === 'smile' ? 0.72 : 1, out = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) {
            const x = d.getX(i), y = d.getY(i), z = d.getZ(i);
            if (!x && !y && !z) continue;
            map(i, P.fromBufferAttribute(p0, i).addScaledVector(H.set(x, y, z), e * less));
            for (let c = 0; c < 3; c++) out[i * 3 + c] = (P.getComponent(c) - pos[i * 3 + c]) / e;
          }
          const t = new THREE.BufferAttribute(out, 3); t.name = d.name; return t;
        });
        geo.morphTargetsRelative = true;
      }
      done.set(src, geo);
    }
    mesh.geometry = geo;
  });

  // ---- the skeleton in its new measures: only lengths change, so every clip still fits
  const rest = scene.getObjectByName('pelvis')!.position.clone();
  for (const b of order) { const m = maps.get(b.name)!; b.position.copy(b.parent!.worldToLocal(P.copy(m.to))); b.updateMatrix(); b.updateWorldMatrix(false, false); }
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { const s = (o as THREE.SkinnedMesh).skeleton; if (s) s.boneInverses = s.bones.map((b) => b.matrixWorld.clone().invert()); });
  grownOf.set(scene, { scene: adult.scene, pelvis: adult.meta.pelvis, from: rest, to: scene.getObjectByName('pelvis')!.position.clone(), k: LEG });

  // ---- what others want to know about it
  const whole = (p: THREE.Vector3) => head.map(p).sub(O.from).applyMatrix3(O.m).add(O.to), body = scene.getObjectByName('Body') as THREE.Mesh;
  body.userData = { ...body.userData, mouth: whole(mouth.clone()).toArray(), hinge: whole(new THREE.Vector3(0, mouth.y + 0.022, 0.004)).toArray(), teeth: O.m.elements[0] * 0.62, gums: O.m.elements[0] * 1.05 };
  const top = body.geometry.getAttribute('position'); let height = 0;
  for (let i = 0; i < top.count; i++) height = Math.max(height, top.getY(i));
  return { scene, meta: { ...adult.meta, height, pelvis: maps.get('pelvis')!.to.y, child: true } };
}

/** Arms and legs without muscles: every ring of skin round a bone comes closer to a circle, and the rings to a smooth taper. */
function tubes(body: THREE.SkinnedMesh, maps: Map<string, Bone>): (i: number, p: THREE.Vector3) => void {
  const p0 = body.geometry.getAttribute('position'), SI = body.geometry.getAttribute('skinIndex'), SW = body.geometry.getAttribute('skinWeight'), bones = body.skeleton.bones, N = 20;
  const lines = new Map<number, { a: THREE.Vector3; d: THREE.Vector3; len: number; r: Float32Array; mid: THREE.Vector3[] }>(), v = new THREE.Vector3();
  bones.forEach((b, k) => {
    if (!LIMB.test(b.name)) return;
    const a = maps.get(b.name)!.from, e = maps.get(b.children.find((c) => /^(lowerarm|hand|calf|foot)_/.test(c.name))!.name)!.from, d = e.clone().sub(a), len = d.length();
    d.divideScalar(len);
    const pts: [number, THREE.Vector3][] = [];
    for (let i = 0; i < p0.count; i++) for (let q = 0; q < 4; q++) if (SI.getComponent(i, q) === k && SW.getComponent(i, q) > 0.5) { v.fromBufferAttribute(p0, i).sub(a); const t = v.dot(d); pts.push([t / len, v.clone().addScaledVector(d, -t)]); }
    const r = new Float32Array(N + 1), mid: THREE.Vector3[] = [];
    for (let s = 0; s <= N; s++) {
      // the middle of the ring is the middle of its box: the skin is denser on one side than on the other
      const near = pts.filter(([t]) => Math.abs(t - s / N) < 0.05), box = new THREE.Box3(), c = new THREE.Vector3();
      for (const [, w] of near) box.expandByPoint(w);
      if (near.length) box.getCenter(c);
      mid.push(c); let sum = 0; for (const [, w] of near) sum += w.distanceTo(c); r[s] = near.length ? sum / near.length : 0;
    }
    for (let s = 0; s <= N; s++) if (!r[s]) { let o = 1; while (o <= N && !r[s - o] && !r[s + o]) o++; r[s] = r[s - o] || r[s + o]; mid[s] = mid[r[s - o] ? s - o : s + o]; }
    // half way to a straight taper
    const r0 = (r[1] + r[2] + r[3]) / 3, r1 = (r[N - 1] + r[N - 2]) / 2;
    for (let s = 0; s <= N; s++) r[s] += (r0 + (r1 - r0) * (s / N) - r[s]) * 0.4;
    lines.set(k, { a, d, len, r, mid });
  });
  const to = new THREE.Vector3(), c = new THREE.Vector3(), w = new THREE.Vector3();
  return (i, p) => {
    to.set(0, 0, 0);
    for (let q = 0; q < 4; q++) {
      const L = lines.get(SI.getComponent(i, q)), k = SW.getComponent(i, q);
      if (!L || k <= 0) continue;
      w.copy(p).sub(L.a); const t = w.dot(L.d), u = clamp(t / L.len, 0, 1) * N, s = Math.min(N - 1, Math.floor(u)), f = u - s;
      c.copy(L.mid[s]).lerp(L.mid[s + 1], f); w.addScaledVector(L.d, -t).sub(c);
      const r = w.length(), want = L.r[s] + (L.r[s + 1] - L.r[s]) * f, on = smooth(t / L.len, -0.02, 0.12) * (1 - smooth(t / L.len, 0.9, 1.02));
      if (r > 1e-5) to.addScaledVector(w, (k * on * 0.68 * (want - r)) / r);
    }
    p.add(to);
  };
}

/** The normals of a reshaped geometry: the ones it had, turned by as much as the surface has turned. */
function turned(before: THREE.BufferGeometry, after: THREE.BufferGeometry): THREE.BufferAttribute {
  const p = before.getAttribute('position'), n = before.getAttribute('normal'), index = before.index!, id = new Int32Array(p.count), known = new Map<string, number>();
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`; let w = known.get(k); if (w === undefined) known.set(k, (w = known.size)); id[i] = w; }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  const faces = (g: THREE.BufferGeometry) => {
    const q = g.getAttribute('position'), sum = new Float32Array(known.size * 3);
    for (let t = 0; t < index.count; t += 3) {
      const f = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      A.fromBufferAttribute(q, f[0]); B.fromBufferAttribute(q, f[1]).sub(A); C.fromBufferAttribute(q, f[2]).sub(A); B.cross(C);
      for (const i of f) for (let k = 0; k < 3; k++) sum[id[i] * 3 + k] += B.getComponent(k);
    }
    return sum;
  };
  const a = faces(before), b = faces(after), out = new Float32Array(p.count * 3), q = new THREE.Quaternion();
  for (let i = 0; i < p.count; i++) {
    A.fromArray(a, id[i] * 3); B.fromArray(b, id[i] * 3); C.fromBufferAttribute(n, i);
    if (A.lengthSq() > 1e-20 && B.lengthSq() > 1e-20) C.applyQuaternion(q.setFromUnitVectors(A.normalize(), B.normalize()));
    C.normalize().toArray(out, i * 3);
  }
  return new THREE.BufferAttribute(out, 3);
}
