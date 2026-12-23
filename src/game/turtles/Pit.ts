import * as THREE from 'three';

let shape: THREE.BufferGeometry | null = null, stuff: THREE.Material | null = null;

/** A round pit in the sand, one metre across: a crumbled rim of heaped sand, and damp darkness inside (drawn on the ground, for the ground has no hole there). */
function pit(): THREE.BufferGeometry {
  // radius, height, darkness, how much it is there at all
  const rings = [[0, 0.02, 0.86, 1], [0.13, 0.021, 0.8, 1], [0.21, 0.024, 0.6, 1], [0.265, 0.045, 0.3, 1], [0.31, 0.066, 0.1, 1], [0.37, 0.056, 0.02, 1], [0.44, 0.026, 0, 0.9], [0.56, 0.004, 0, 0]], N = 28;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), sand = new THREE.Color(0xe0c598), damp = new THREE.Color(0x3a2a1a);
  rings.forEach(([r, h, d, a], i) => {
    for (let k = 0; k < N; k++) {
      const q = k / N * Math.PI * 2, w = i ? 1 + 0.06 * Math.sin(q * 3 + i) + 0.05 * Math.sin(q * 7 + i * 2) : 1, f = 0.8 + 0.25 * Math.sin(q * 2 + 0.6) + 0.12 * Math.sin(q * 9);
      pos.push(Math.cos(q) * r * w, 0.02 + (h - 0.02) * (h > 0.03 ? f : 1), Math.sin(q) * r * w);
      uv.push(Math.cos(q) * r * 2.4, Math.sin(q) * r * 2.4);
      c.copy(sand).lerp(damp, d).multiplyScalar(0.95 + 0.07 * Math.sin(q * 11 + i * 4)); col.push(c.r, c.g, c.b, a);
      if (i) { const a0 = (i - 1) * N + k, a1 = (i - 1) * N + (k + 1) % N, b0 = i * N + k, b1 = i * N + (k + 1) % N; idx.push(a0, a1, b0, a1, b1, b0); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Grains and little lumps, nearly white: the colour is in the shape. */
function grain(): THREE.CanvasTexture {
  const cv = document.createElement('canvas'), n = cv.width = cv.height = 256, g = cv.getContext('2d')!;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#e4e0d8'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 5200; i++) { const v = rnd() < 0.5 ? 255 : 120; g.fillStyle = `rgba(${v},${v - 6},${v - 16},${0.1 + 0.35 * rnd()})`; const s = 1 + rnd() * rnd() * 5; g.beginPath(); g.arc(rnd() * n, rnd() * n, s / 2, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

export class Pit {
  readonly mesh: THREE.Mesh;
  constructor(private wide: number) {
    shape ??= pit(); stuff ??= new THREE.MeshLambertMaterial({ map: grain(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.Mesh(shape, stuff); this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; this.mesh.visible = false;
  }
  /** `open`: 0 closed … 1 dug. */
  at(x: number, y: number, z: number, open: number): void {
    this.mesh.visible = open > 0.02;
    this.mesh.position.set(x, y, z); this.mesh.scale.set(this.wide * (0.35 + 0.65 * open), open, this.wide * (0.35 + 0.65 * open));
  }
}
