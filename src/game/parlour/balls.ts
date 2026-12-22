import * as THREE from 'three';
import type { Villa } from '../../villa/Villa';
import { POOL } from './pool';

const N = 18, SEG = 36, RIM = 0.96;
/** A ball: two halves, each spread flat over its tile of artgm_balls.webp (see tools/villa/make_balls.py). */
export function ballGeometry(n: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], cx = (n % 4 + 0.5) / 4, cy = (Math.floor(n / 4) + 0.5) / 4;
  for (const half of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= SEG; j++) {
      const a = i / N * Math.PI / 2, b = j / SEG * Math.PI * 2, x = Math.sin(a) * Math.cos(b), y = Math.sin(a) * Math.sin(b), z = Math.cos(a);
      pos.push(x * half, y, z * half);
      const r = i / N * RIM / 8;
      uv.push(cx + Math.cos(b) * r, cy - Math.sin(b) * r); col.push(255, 255, 255);
      if (i < N && j < SEG) { const p = base + i * (SEG + 1) + j, q = p + SEG + 1; index.push(p, q, q + 1, p, q + 1, p + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos.map((v) => v * POOL.r), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(col), 3, true));
  g.setIndex(index);
  return g;
}

/** Polished resin, lit like the furniture of its building. */
export function ballMaterial(villa: Villa): THREE.Material { return villa.material('pool_balls', 'kit'); }

let spot: THREE.Texture | null = null;
/** The soft dark patches under small things on a table: `n` of them, drawn together; set their matrices. */
export function blob(n: number, r = POOL.r * 1.7): THREE.InstancedMesh {
  if (!spot) {
    const s = 64, d = new Uint8Array(s * s * 4);
    for (let i = 0; i < s * s; i++) { const x = (i % s + 0.5) / s * 2 - 1, y = (Math.floor(i / s) + 0.5) / s * 2 - 1, q = Math.max(0, 1 - Math.hypot(x, y)); d[i * 4 + 3] = 255 * Math.min(1, q * q * 2.2); }
    spot = new THREE.DataTexture(d, s, s); spot.magFilter = spot.minFilter = THREE.LinearFilter; spot.needsUpdate = true;
  }
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, map: spot, transparent: true, opacity: 0.62, depthWrite: false }), n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled = false; m.renderOrder = 1;
  return m;
}
