import * as THREE from 'three';
import { G } from '../../render/globals';

/**
 * An oil-paper umbrella: 28 split bamboo ribs on a bamboo pole, painted paper, coloured threads between the stretchers. Built here rather
 * than in Blender, because it has to open: `set(open)` works out every rib and fold of the paper anew, which is only needed while it moves.
 * The origin is the middle of the grip, +Y goes up the pole.
 */
const N = 28, POLE = 0.92, FOOT = -0.13;
/** the long ribs: where they turn (radius, below the top), their length, where the stretchers meet them, how far they open from the pole */
const HUB = 0.017, HANG = 0.018, LONG = 0.57, JOINT = 0.3, SHORT = 0.335, SHUT = 0.085, WIDE = 1.27;
const ROWS = 9, FOLDS = 6;

/** Radius over the ground that stays dry, and how far the rim hangs below the top. */
export const SPAN = { r: LONG * Math.sin(WIDE), drop: HANG + LONG * Math.cos(WIDE), top: POLE };

export class UmbrellaModel {
  readonly group = new THREE.Group();
  private paper: THREE.BufferGeometry; private sticks: THREE.BufferGeometry; private runner: THREE.Mesh;
  private now = -1;

  constructor() {
    this.group.name = 'umbrella';
    this.paper = new THREE.BufferGeometry();
    const cols = N * FOLDS + 1, uv: number[] = [], index: number[] = [];
    for (let j = 0; j <= ROWS; j++) for (let i = 0; i < cols; i++) { const a = i / (N * FOLDS) * Math.PI * 2, r = 0.5 * j / ROWS * 0.985; uv.push(0.5 + Math.sin(a) * r, 0.5 + Math.cos(a) * r); }
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1; index.push(a, c, b, b, c, d); }
    const live = (n: number) => new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.paper.setAttribute('position', live((ROWS + 1) * cols)); this.paper.setAttribute('normal', live((ROWS + 1) * cols));
    this.paper.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.paper.setIndex(index);
    const canopy = new THREE.Mesh(this.paper, oiled(painted()));
    canopy.castShadow = canopy.receiveShadow = true; canopy.frustumCulled = false;

    // ribs and stretchers are three-sided sticks, the threads flat ones; two triangles a side
    this.sticks = new THREE.BufferGeometry();
    const per = 18, n = N * 4 * per, colour = new Float32Array(n * 3), c = new THREE.Color();
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) {
      if (k < 2) c.set(k ? 0xb98d54 : 0xc69c62).multiplyScalar(0.9 + 0.2 * Math.abs(Math.sin(i * 7.3 + k))); else c.set([0xb3312c, 0x2f7f78, 0xd9a441][(i + k) % 3]);
      for (let q = 0; q < per; q++) c.toArray(colour, ((i * 4 + k) * per + q) * 3);
    }
    this.sticks.setAttribute('position', live(n)); this.sticks.setAttribute('normal', live(n)); this.sticks.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    const wood = new THREE.MeshStandardMaterial({ name: 'umbrella-wood', vertexColors: true, roughness: 0.5 }), frame = new THREE.Mesh(this.sticks, wood);
    frame.frustumCulled = false; frame.receiveShadow = true;

    this.runner = new THREE.Mesh(turned([[0.0092, -0.03, 0x3a2016], [0.0165, -0.026, 0x3a2016], [0.0165, -0.012, 0x5a3020], [0.0135, -0.009, 0x5a3020], [0.0135, 0.004, 0x3a2016], [0.0185, 0.008, 0x2a1810], [0.0185, 0.02, 0x2a1810], [0.0092, 0.022, 0x2a1810]]), wood);
    const bamboo = 0xc9a566, joint = 0xa07c42, dark = 0x4a2618, deep = 0x34190f, red = 0xa8322a, gold = 0xc99a3e, pole: [number, number, number][] = [[0.0001, FOOT, deep], [0.0125, FOOT, deep], [0.0152, FOOT + 0.007, dark], [0.0152, FOOT + 0.022, dark], [0.0122, FOOT + 0.028, gold], [0.0122, FOOT + 0.034, gold], [0.0128, FOOT + 0.038, dark], [0.0142, -0.03, dark], [0.0136, 0.03, dark], [0.0118, 0.07, dark], [0.0138, 0.076, gold], [0.0138, 0.082, gold], [0.0085, 0.086, bamboo]];
    for (const y of [0.24, 0.42, 0.6, 0.76]) pole.push([0.0082, y - 0.006, bamboo], [0.0097, y - 0.001, joint], [0.0088, y + 0.001, joint], [0.0097, y + 0.003, joint], [0.0082, y + 0.008, bamboo]);
    // the head: the wheel the ribs hang in, and over it the wrapped and lacquered cap
    pole.push([0.0085, POLE - 0.04, bamboo], [0.0195, POLE - 0.036, deep], [0.0195, POLE - 0.012, deep]);
    const cap = turned([[0.036, POLE - 0.0125, 0x241311], [0.031, POLE - 0.003, 0x241311], [0.021, POLE + 0.008, 0x2c1714], [0.0195, POLE + 0.028, 0x2c1714], [0.0215, POLE + 0.03, red], [0.0215, POLE + 0.036, red], [0.014, POLE + 0.041, 0x241311], [0.0075, POLE + 0.052, gold], [0.0085, POLE + 0.058, gold], [0.0001, POLE + 0.068, gold]]);
    const stem = new THREE.Mesh(turned(pole), wood), head = new THREE.Mesh(cap, wood);
    for (const m of [stem, head, this.runner]) { m.receiveShadow = true; m.castShadow = m !== this.runner; }
    // a short tassel on a cord at the foot
    const tassel = new THREE.Mesh(turned([[0.0001, FOOT - 0.105, red], [0.0095, FOOT - 0.105, red], [0.0075, FOOT - 0.05, red], [0.006, FOOT - 0.04, gold], [0.0065, FOOT - 0.034, gold], [0.0045, FOOT - 0.028, red], [0.0015, FOOT - 0.022, red], [0.0013, FOOT + 0.001, red]], 10), wood);
    this.group.add(canopy, frame, stem, head, this.runner, tassel);
    this.set(1);
  }

  /** 0 folded, 1 open; a little over 1 while it snaps into place. */
  set(open: number): void {
    if (Math.abs(open - this.now) < 1e-4) return;
    this.now = open;
    const th = SHUT + (WIDE - SHUT) * open, s = Math.sin(th), c = Math.cos(th), y0 = POLE - HANG, jr = HUB + JOINT * s, jy = y0 - JOINT * c;
    const run = jy - Math.sqrt(Math.max(0.0004, SHORT * SHORT - (jr - 0.016) ** 2));
    this.runner.position.y = run;
    // ---- the paper: on the ribs, and between them folded inwards as far as it is too wide
    const p = this.paper.getAttribute('position').array as Float32Array, cols = N * FOLDS + 1, half = Math.sin(Math.PI / N), wide = Math.sin(WIDE);
    let k = 0;
    for (let j = 0; j <= ROWS; j++) {
      const l = 0.012 + (LONG + 0.004) * j / ROWS, r = HUB + l * s, slack = Math.sqrt(Math.max(0, ((HUB + l * wide) * half) ** 2 - (r * half) ** 2)), depth = Math.min(slack, r * 0.86);
      for (let i = 0; i < cols; i++) {
        const u = (i % FOLDS) / FOLDS, tent = 1 - Math.abs(2 * u - 1), a0 = Math.floor(i / FOLDS) / N * Math.PI * 2, a1 = a0 + Math.PI * 2 / N, am = (a0 + a1) / 2;
        const sag = 0.012 * open * (j / ROWS) * tent * (2 - tent), in_ = depth * tent;
        p[k++] = r * (Math.sin(a0) * (1 - u) + Math.sin(a1) * u) - Math.sin(am) * in_;
        p[k++] = y0 - l * c + 0.008 * s - sag * s;
        p[k++] = r * (Math.cos(a0) * (1 - u) + Math.cos(a1) * u) - Math.cos(am) * in_;
      }
    }
    this.paper.attributes.position.needsUpdate = true; this.paper.computeVertexNormals();
    // ---- the sticks
    const q = this.sticks.getAttribute('position').array as Float32Array;
    let at = 0;
    const put = (x: number, y: number, z: number) => { q[at++] = x; q[at++] = y; q[at++] = z; };
    const stick = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, tx: number, tz: number, w: number, h: number) => {
      // the flat side up to the paper, an edge below
      const e = [[-w, 0], [w, 0], [0, -h]];
      for (let m = 0; m < 3; m++) {
        const [u0, v0] = e[m], [u1, v1] = e[(m + 1) % 3];
        put(ax + tx * u0, ay + v0, az + tz * u0); put(bx + tx * u0, by + v0, bz + tz * u0); put(ax + tx * u1, ay + v1, az + tz * u1);
        put(ax + tx * u1, ay + v1, az + tz * u1); put(bx + tx * u0, by + v0, bz + tz * u0); put(bx + tx * u1, by + v1, bz + tz * u1);
      }
    };
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), x1 = Math.sin(b), z1 = Math.cos(b), tipR = HUB + LONG * s, tipY = y0 - LONG * c;
      stick(x * HUB, y0, z * HUB, x * tipR, tipY, z * tipR, z, -x, 0.0021, 0.0046);
      stick(x * 0.016, run, z * 0.016, x * jr, jy - 0.004, z * jr, z, -x, 0.0017, 0.004);
      // two rounds of thread, near the joint and half way down the stretchers
      for (const f of [0.93, 0.5]) { const r = 0.016 + (jr - 0.016) * f, y = run + (jy - 0.004 - run) * f - 0.004; stick(x * r, y, z * r, x1 * r, y, z1 * r, (x + x1) / 2, (z + z1) / 2, 0.0011, 0.0016); }
    }
    this.sticks.attributes.position.needsUpdate = true; this.sticks.computeVertexNormals();
  }

  /** Where a rib ends, in the umbrella's own space. */
  tip(i: number, out: THREE.Vector3): THREE.Vector3 { const a = i / N * Math.PI * 2; return out.set(Math.sin(a) * SPAN.r, POLE - SPAN.drop - 0.01, Math.cos(a) * SPAN.r); }
}

/** A body turned on the lathe: radius, height and colour from below to above. */
function turned(rows: [number, number, number][], sides = 16): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(rows.map(([r, y]) => new THREE.Vector2(r, y)), sides), n = g.attributes.position.count, colour = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i++) c.set(rows[i % rows.length][2]).toArray(colour, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return g;
}

/** Oiled paper lets the sun through: from below it glows, and the ribs stand dark against it. */
function oiled(map: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ name: 'umbrella-paper', map, roughness: 0.42, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSunDir = G.uSunDir; sh.uniforms.uSunColor = G.uSunColor; sh.uniforms.uAmbient = G.uAmbient;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbient;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        { vec3 wn = inverseTransformDirection(normal, viewMatrix);
          outgoingLight += diffuseColor.rgb * diffuseColor.rgb * (uSunColor * max(0.0, -dot(wn, uSunDir)) * 0.24 + uAmbient * max(0.0, -wn.y) * 0.3); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'umbrella-paper';
  return m;
}

/** The painting: warm paper, a branch of plum in blossom with two swallows, a red border between thin lines. */
function painted(): THREE.Texture {
  const S = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!, M = S / 2;
  let seed = 11;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const wash = g.createRadialGradient(M, M, 0, M, M, M);
  wash.addColorStop(0, '#d9b98a'); wash.addColorStop(0.16, '#ecd9b2'); wash.addColorStop(0.55, '#f3e6c8'); wash.addColorStop(1, '#ead2a4');
  g.fillStyle = wash; g.fillRect(0, 0, S, S);
  // fibres in the paper
  for (let i = 0; i < 1500; i++) { const x = rnd() * S, y = rnd() * S, a = rnd() * 6.283, l = 6 + rnd() * 22; g.strokeStyle = `rgba(${rnd() < 0.5 ? '150,112,62' : '255,248,226'},${0.05 + rnd() * 0.09})`; g.lineWidth = 0.6 + rnd(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  const ring = (r: number, w: number, c: string) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(M, M, r * M, 0, 6.2832); g.stroke(); };
  ring(0.94, S * 0.052, '#a5302a'); ring(0.875, 4, '#a5302a'); ring(0.857, 2, '#c08a3a'); ring(0.94, 3, '#dcb05c'); ring(0.2, S * 0.03, '#a5302a'); ring(0.252, 3, '#c08a3a');
  // little waves in the border
  g.strokeStyle = 'rgba(238,204,140,0.85)'; g.lineWidth = 2;
  for (let i = 0; i < 84; i++) { const a = i / 84 * 6.2832; for (const k of [0.016, 0.028]) { g.beginPath(); g.arc(M + Math.cos(a) * M * 0.925, M + Math.sin(a) * M * 0.925, k * M, a - 1.45, a + 1.45); g.stroke(); } }
  const tips: [number, number][] = [];
  const branch = (x: number, y: number, a: number, w: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const l = 15 + rnd() * 13, x1 = x + Math.cos(a) * l, y1 = y + Math.sin(a) * l;
      if (Math.hypot(x1 - M, y1 - M) > M * 0.83 || Math.hypot(x1 - M, y1 - M) < M * 0.27) { a += 0.5; continue; }
      g.strokeStyle = `rgba(${58 + rnd() * 18},${40 + rnd() * 10},32,0.92)`; g.lineWidth = Math.max(1.6, w * (1 - i / n * 0.75)); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
      if (rnd() < 0.42 && w > 3) branch(x1, y1, a + (rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.6), w * 0.5, Math.round(n * 0.55));
      if (rnd() < 0.55) tips.push([x1 + (rnd() - 0.5) * 16, y1 + (rnd() - 0.5) * 16]);
      a += (rnd() - 0.5) * 0.5; x = x1; y = y1;
    }
    tips.push([x, y]);
  };
  branch(M - M * 0.72, M + M * 0.34, -0.75, 13, 19); branch(M + M * 0.68, M - M * 0.4, 2.2, 11, 17);
  for (const [x, y] of tips) {
    const r = 7 + rnd() * 8, turn = rnd() * 6.283, c = ['#c8404a', '#d8606a', '#e58f93', '#b92f3c'][Math.floor(rnd() * 4)];
    if (rnd() < 0.24) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r * 0.45, 0, 6.283); g.fill(); continue; }
    for (let i = 0; i < 5; i++) { const a = turn + i * 1.2566; g.fillStyle = c; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.56, r * 0.48, a, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(255,236,226,0.35)'; g.lineWidth = 1; g.stroke(); }
    g.fillStyle = '#f4d67a'; g.beginPath(); g.arc(x, y, r * 0.2, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(250,226,150,0.9)'; g.lineWidth = 1; for (let i = 0; i < 7; i++) { const a = i * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5); g.stroke(); }
  }
  for (const [x, y, a, k] of [[M + M * 0.36, M + M * 0.44, -0.5, 1], [M + M * 0.12, M + M * 0.62, -0.9, 0.78]] as const) {      // the swallows
    g.save(); g.translate(x, y); g.rotate(a); g.scale(k * 1.5, k * 1.5); g.fillStyle = '#2b3446';
    g.beginPath(); g.moveTo(22, 0); g.quadraticCurveTo(12, -7, -8, -3); g.lineTo(-34, -9); g.lineTo(-20, 0); g.lineTo(-34, 9); g.lineTo(-8, 3); g.quadraticCurveTo(12, 7, 22, 0); g.fill();
    g.beginPath(); g.moveTo(9, -3); g.quadraticCurveTo(0, -26, -22, -36); g.quadraticCurveTo(-10, -18, -6, -2); g.fill(); g.beginPath(); g.moveTo(9, 3); g.quadraticCurveTo(4, 22, -12, 34); g.quadraticCurveTo(-6, 16, -6, 2); g.fill();
    g.fillStyle = '#b5483c'; g.beginPath(); g.ellipse(15, 0, 4, 2.6, 0, 0, 6.283); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
