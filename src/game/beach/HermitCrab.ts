import * as THREE from 'three';
import { Builder, mixRgb, rgb, type RGB, type V3 } from '../../sea/geo';
import { dressMaterial } from '../../world/dressMaterials';
import { smooth, type PlayCtx } from '../play/kit';

// A land hermit crab as long as a hand, modelled in code: a turban shell, the soft-red front half that comes out of it,
// two eyes on stalks, a big left claw and a small right one, and four walking legs with a knee each. It faces +Z, metres.

const TAU = Math.PI * 2;
const SHELL: RGB = rgb(0xe9d3ae), RUST: RGB = rgb(0x9c4f2c), PEARL: RGB = rgb(0xf6e9dc, 1.1), RED: RGB = rgb(0xc4482a), DEEP: RGB = rgb(0x7a2018), CREAM: RGB = rgb(0xf0b48c), INK: RGB = [0.012, 0.012, 0.016];
const dark = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const noise = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The turban: a tube wound round an axis, growing all the way to its mouth. The mouth is at the origin, opening towards +Z. */
function shell(): THREE.BufferGeometry {
  const b = new Builder(), WHORLS = 4.2, ROWS = 170, SIDES = 26, grow = 0.104;
  const apex = new THREE.Vector3(-0.42, 0.62, -0.72).normalize();
  const along = new THREE.Vector3(0, -0.12, 1).addScaledVector(apex, -new THREE.Vector3(0, -0.12, 1).dot(apex)).normalize();
  const out = new THREE.Vector3().crossVectors(apex, along);              // from the axis to the mouth
  if (out.y > 0) out.negate();
  const side = along.clone(), R = 0.032, D = 0.0205, H = 0.074;
  const P = new THREE.Vector3(), rad = new THREE.Vector3(), centre = new THREE.Vector3(), mouth = out.clone().multiplyScalar(D), P0 = new THREE.Vector3();
  b.sheet(ROWS, SIDES + 1, (j, i) => {
    const u = j / (ROWS - 1), th = -(1 - u) * WHORLS * TAU, k = Math.exp(th * grow), a = (i / SIDES) * TAU, lip = smooth(0.985, 1, u);
    rad.copy(out).multiplyScalar(Math.cos(th)).addScaledVector(side, Math.sin(th));
    centre.copy(rad).multiplyScalar(D * k).addScaledVector(apex, H * (1 - k));
    // round, a little flattened along the axis, with knobs on the shoulder and fine ribs that follow the winding
    const shoulder = Math.exp(-((a - 1.0) ** 2) * 7), knob = 0.1 * shoulder * Math.max(0, Math.cos(th * 9)) ** 2, rib = 0.016 * Math.cos(a * 13), ring = 0.012 * Math.cos(th * 46);
    const r = R * k * (1 + knob + rib + ring + 0.13 * lip);
    P.copy(centre).addScaledVector(rad, Math.cos(a) * r).addScaledVector(apex, Math.sin(a) * r * 0.94).sub(mouth);
    // rust flames across the winding, paler towards the lip, worn white at the tip
    const flame = smooth(0.1, 0.65, Math.sin(th * 5.5 + 1.6 * Math.sin(a * 2) + 0.8 * noise(Math.floor(th * 3), 1))), band = 0.5 + 0.5 * Math.cos(a * 13);
    let c = mixRgb(SHELL, RUST, flame * 0.72 * (1 - 0.6 * smooth(0.93, 1, u)));
    c = mixRgb(c, PEARL, Math.max(smooth(0.35, 0.05, u) * 0.6, lip * 0.8));
    return b.vert([P.x, P.y, P.z], dark(c, (0.8 + 0.2 * band) * (0.62 + 0.38 * smooth(-0.95, -0.2, Math.cos(a)))));
  }, true, true);
  // inside the mouth: the wall follows the winding inwards and gets dark
  const inner: number[] = [];
  b.sheet(9, SIDES + 1, (j, i) => {
    const q = j / 8, th = -q * 0.62, k = Math.exp(th * grow), a = (i / SIDES) * TAU, r = R * k * (1.12 - 0.24 * smooth(0, 0.4, q));
    rad.copy(out).multiplyScalar(Math.cos(th)).addScaledVector(side, Math.sin(th));
    centre.copy(rad).multiplyScalar(D * k).addScaledVector(apex, H * (1 - k));
    P.copy(centre).addScaledVector(rad, Math.cos(a) * r).addScaledVector(apex, Math.sin(a) * r * 0.94).sub(mouth);
    const n = b.vert([P.x, P.y, P.z], mixRgb(PEARL, INK, smooth(0.05, 0.85, q)));
    if (j === 8) { inner.push(n); if (i === 0) P0.copy(centre).sub(mouth); }
    return n;
  }, false, true);
  { const m = b.vert([P0.x, P0.y, P0.z], INK); for (let i = 0; i < SIDES; i++) b.tri(m, inner[i + 1], inner[i]); }
  return b.build();
}

/** The front half: head shield, mouth parts, four long feelers. The origin is where it leaves the shell. */
function body(): THREE.BufferGeometry {
  const b = new Builder();
  b.blob([0, 0.002, -0.004], [0.019, 0.015, 0.027], 26, (d) => {
    const spot = noise(Math.round(d[0] * 9), Math.round(d[2] * 9)) > 0.72 ? 0.35 : 0;
    return mixRgb(mixRgb(RED, CREAM, Math.max(0, -d[1]) * 0.8), CREAM, spot * Math.max(0, d[1]));
  }, (d) => 1 + 0.12 * Math.max(0, d[2]) - 0.05 * Math.cos(d[0] * 9) * Math.max(0, d[1]) - 0.1 * Math.exp(-((d[2] - 0.1) ** 2) * 60) * Math.max(0, d[1]));
  for (const s of [-1, 1]) {
    for (let q = 0; q < 3; q++) b.tube([[s * (0.004 + 0.002 * q), -0.004, 0.018], [s * (0.006 + 0.003 * q), -0.009, 0.027 - 0.003 * q], [s * 0.003, -0.014, 0.027 - 0.004 * q]], (t) => 0.0024 * (1 - 0.6 * t), 6, () => mixRgb(RED, CREAM, 0.35 + 0.2 * q));
    // long feelers swing out to the sides, short ones stand up between the eyes
    const far: V3[] = []; for (let k = 0; k <= 12; k++) { const t = k / 12; far.push([s * (0.008 + 0.06 * t), 0.004 + 0.03 * Math.sin(t * 2.2), 0.02 + 0.045 * t - 0.02 * t * t]); }
    b.tube(far, (t) => 0.0013 * (1 - 0.8 * t), 5, (t) => mixRgb(RED, CREAM, 0.5 + 0.4 * Math.cos(t * 40)));
    b.tube([[s * 0.003, 0.009, 0.02], [s * 0.004, 0.02, 0.028], [s * 0.005, 0.021, 0.036]], (t) => 0.0011 * (1 - 0.5 * t), 5, () => CREAM);
  }
  return b.build();
}

/** One eye on its stalk, standing on the origin. */
function stalk(): THREE.BufferGeometry {
  const b = new Builder();
  b.tube([[0, 0, 0], [0, 0.007, 0.0006], [0, 0.0145, 0.001]], (t) => 0.0023 - 0.0005 * Math.sin(t * Math.PI), 9, (t) => mixRgb(RED, CREAM, 0.2 + 0.6 * t));
  b.blob([0, 0.0172, 0.0012], [0.0034, 0.0044, 0.0036], 14, (d) => (d[1] > 0.35 && d[2] > 0.35 && Math.abs(d[0] - 0.2) < 0.3 ? [1.6, 1.6, 1.6] : INK));
  return b.build();
}

/** A claw from its wrist, the fingers towards +Z. `s` = 1: the big left one. */
function claw(s: number): THREE.BufferGeometry {
  const b = new Builder(), k = s > 0 ? 1 : 0.66, warts = (d: V3) => (noise(Math.round(d[0] * 7) + 20 * s, Math.round(d[1] * 7) + 9 * Math.round(d[2] * 7)) > 0.6 ? 0.06 : 0);
  b.blob([0, 0, 0.014], [0.0125, 0.0155, 0.02], 22, (d) => mixRgb(mixRgb(RED, CREAM, 0.55 * smooth(0.1, -0.8, d[1])), CREAM, warts(d) * 7), (d) => 1 + 0.12 * d[1] * (1 - d[2]) + warts(d));
  const finger = (up: number) => {
    const path: V3[] = []; for (let i = 0; i <= 10; i++) { const t = i / 10; path.push([-s * 0.002 * Math.sin(t * 3), up * (0.0065 + 0.0065 * Math.sin(t * 2.7) - 0.006 * t), 0.026 + 0.024 * t]); }
    b.tube(path, (t) => [0.0052 * (1 - 0.8 * t * t), 0.0062 * (1 - 0.78 * t * t)], 10, (t) => mixRgb(mixRgb(RED, CREAM, 0.3), PEARL, smooth(0.5, 0.75, t)));
    for (let i = 3; i < 9; i += 2) b.blob([path[i][0], path[i][1] - up * 0.0052 * (1 - 0.06 * i), path[i][2]], [0.0015, 0.002, 0.0019], 6, () => PEARL);
  };
  finger(1); finger(-1);
  const g = b.build(); g.scale(k, k, k);
  return g;
}

/** One length of a limb from the origin along +Y, one unit long; its thickness is in metres. `tip`: it ends in a dark point. */
function link(r0: number, r1: number, tip: boolean): THREE.BufferGeometry {
  const b = new Builder(), path: V3[] = []; for (let i = 0; i <= 10; i++) path.push([0, i / 10, 0]);
  b.tube(path, (t) => { const r = (r0 + (r1 - r0) * t) * (0.62 + 0.44 * Math.sqrt(Math.sin(t * Math.PI))) * (tip ? 1 - 0.8 * smooth(0.72, 1, t) : 1); return [r * 0.8, r * 1.1]; }, 9,
    (t) => (tip ? mixRgb(mixRgb(RED, CREAM, 0.3 + 0.35 * Math.cos(t * 17)), DEEP, smooth(0.7, 0.95, t)) : mixRgb(RED, CREAM, 0.14 + 0.2 * Math.cos(t * 9))));
  return b.build();
}

const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), HIP = new THREE.Vector3(), KNEE = new THREE.Vector3(), FOOT = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
const HEIGHT = 0.034;              // of the middle of the body when it walks

/** What it is doing: everything runs from 0 to 1. */
export interface CrabPose {
  /** drawn back into the shell */ hide: number;
  /** waves the big claw */ wave: number;
  /** scratches in the sand */ dig: number;
  /** turn of the eyes, radians */ look: number;
}

export class HermitCrab {
  readonly group = new THREE.Group();
  /** what is worn on top of the shell hangs here: its top, tilted as the shell is */
  readonly crown = new THREE.Group();
  readonly pose: CrabPose = { hide: 0, wave: 0, dig: 0, look: 0 };
  private front = new THREE.Group();
  private legs: { upper: THREE.InstancedMesh; lower: THREE.InstancedMesh };
  private arms: THREE.InstancedMesh;
  private eyes: THREE.InstancedMesh;
  private claws: THREE.Group[] = [];
  private step = 0;

  constructor(ctx: PlayCtx) {
    const mat = dressMaterial({ key: 'solid', kind: 'solid', lods: [] } as never, ctx.models.textures).mat as THREE.MeshStandardMaterial;
    mat.roughness = 0.46;                                   // wet and hard; a number only, the shader is that of all painted things
    const mesh = (g: THREE.BufferGeometry, n = 1, shadow = false) => {
      const m = new THREE.InstancedMesh(g, mat, n), white = new THREE.Color(1, 1, 1);
      g.deleteAttribute('aSway');
      for (let i = 0; i < n; i++) { m.setMatrixAt(i, M.identity()); m.setColorAt(i, white); }
      m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false;
      return m;
    };
    const top = mesh(shell(), 1, true);
    top.position.set(0, HEIGHT + 0.004, -0.004);
    this.crown.position.set(-0.012, HEIGHT + 0.044, -0.03); this.crown.rotation.set(-0.16, 0, 0.1);
    this.front.add(mesh(body()));
    this.eyes = mesh(stalk(), 2); this.front.add(this.eyes);
    for (const s of [1, -1]) { const g = new THREE.Group(); g.add(mesh(claw(s))); this.claws.push(g); this.group.add(g); }
    this.arms = mesh(link(0.0062, 0.0074, false), 4);
    this.legs = { upper: mesh(link(0.0052, 0.0042, false), 4), lower: mesh(link(0.0042, 0.003, true), 4) };
    this.group.add(top, this.crown, this.front, this.arms, this.legs.upper, this.legs.lower);
    this.group.visible = false;
    this.update(0, 0, 0);
  }

  /** `im`'s copy `i` runs from A to B. */
  private span(im: THREE.InstancedMesh, i: number, a: THREE.Vector3, b: THREE.Vector3): void {
    Y.subVectors(b, a); const l = Math.max(1e-4, Y.length()); Y.multiplyScalar(1 / l);
    X.set(0, 0, 1).cross(Y); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y);
    M.makeBasis(X, Y.multiplyScalar(l), Z).setPosition(a);
    im.setMatrixAt(i, M); im.instanceMatrix.needsUpdate = true;
  }

  /** The knee of a limb from `a` to `b` with lengths l1 and l2, bent towards `up`. */
  private bend(a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, up: THREE.Vector3): THREE.Vector3 {
    X.subVectors(b, a); const d = Math.min(X.length(), (l1 + l2) * 0.999); X.normalize();
    const c = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - c * c));
    Y.copy(up).addScaledVector(X, -up.dot(X)).normalize();
    return KNEE.copy(a).addScaledVector(X, c).addScaledVector(Y, h);
  }

  /** `walked`: metres covered since the last call. */
  update(dt: number, time: number, walked: number): void {
    void dt;
    const p = this.pose, inn = smooth(0, 1, p.hide), out = 1 - inn;
    this.step += walked / 0.052;                         // one stride of all four legs
    const going = Math.min(1, walked > 0 ? 1 : 0), bob = 0.0016 * Math.sin(this.step * TAU * 2) * going;
    this.front.position.set(0, HEIGHT + bob, 0.014 - 0.036 * inn); this.front.rotation.set(-0.08 + 0.3 * inn + 0.14 * p.dig, 0.12 * Math.sin(time * 1.3) * out, 0);
    this.front.scale.setScalar(1 - 0.25 * inn);
    for (const [i, s] of [[0, 1], [1, -1]] as const) {
      const nod = 0.12 * Math.sin(time * 2.1 + i * 1.7);
      Q.setFromEuler(E.set(0.12 + nod + 0.9 * inn, p.look, -s * 0.22 - 0.1 * p.look, 'YXZ'));
      this.eyes.setMatrixAt(i, M.compose(X.set(s * 0.0062, 0.0105, 0.014), Q, ONE));
    }
    this.eyes.instanceMatrix.needsUpdate = true;
    // ---- legs: two of the four are always on the ground
    for (let i = 0; i < 4; i++) {
      const s = i < 2 ? 1 : -1, back = i % 2, ph = this.step + (i === 0 || i === 3 ? 0 : 0.5), f = ph - Math.floor(ph);
      const swing = f < 0.5 ? f * 2 : 1, z = f < 0.5 ? -0.026 + 0.052 * smooth(0, 1, swing) : 0.026 - 0.052 * (f - 0.5) * 2, lift = f < 0.5 ? 0.014 * Math.sin(swing * Math.PI) * going : 0;
      HIP.set(s * 0.012, HEIGHT - 0.004 + bob, 0.012 - 0.014 * back).lerp(Z.set(0, HEIGHT, -0.012), inn);
      FOOT.set(s * (0.07 + 0.012 * back), lift, 0.044 - 0.05 * back + z * (going ? 1 : 0.5)).lerp(Z.set(s * 0.017, HEIGHT - 0.012, 0.004), inn);
      const l = (1 - 0.5 * inn);
      const knee = this.bend(HIP, FOOT, 0.045 * l, 0.052 * l, Z.set(s * 0.25, 1, 0));
      this.span(this.legs.upper, i, HIP, new THREE.Vector3().copy(knee)); this.span(this.legs.lower, i, KNEE.clone(), FOOT);
    }
    // ---- claws: held in front; the big one waves, both scratch
    for (const [i, s] of [[0, 1], [1, -1]] as const) {
      const w = i === 0 ? p.wave : 0, paw = p.dig * Math.sin(time * 13 + i * Math.PI);
      HIP.set(s * 0.012, HEIGHT - 0.002, 0.02).lerp(Z.set(s * 0.005, HEIGHT, -0.01), inn);
      FOOT.set(s * (0.036 + 0.018 * w), HEIGHT - 0.012 + 0.052 * w + 0.004 * paw * p.dig - 0.006 * p.dig, 0.046 - 0.016 * w + 0.016 * paw);
      if (w) FOOT.x += 0.014 * w * Math.sin(time * 8);
      FOOT.lerp(Z.set(s * 0.0125, HEIGHT - 0.004, 0.006), inn);
      const knee = this.bend(HIP, FOOT, 0.026, 0.026, Z.set(s, 0.3, 0)).clone(), wrist = FOOT.clone();
      this.span(this.arms, i * 2, HIP, knee); this.span(this.arms, i * 2 + 1, knee, wrist);
      const g = this.claws[i];
      g.position.copy(wrist);
      g.rotation.set(0.28 - 1.35 * w + 0.5 * p.dig + 0.3 * paw - 0.2 * inn, -s * 0.5 * (1 - w) + s * 0.3 * inn, w * 0.5 * Math.sin(time * 8), 'YXZ');
    }
  }
}
