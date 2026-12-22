import * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import RECTS from './carvings.json';

type Sheet = keyof typeof RECTS;
export type CarvedText = keyof (typeof RECTS)['carved'] | keyof (typeof RECTS)['boards'] | keyof (typeof RECTS)['isles'];

export interface Inscription {
  /** what it says: a name in carvings.json. New writing is made by tools/textures/make_carvings.py */
  text: CarvedText;
  /** middle of the writing, which looks along +Z before `yaw` */
  x: number; y: number; z: number; yaw: number;
  /** the model whose front the writing is cut into: `x, y, z` is then where that model stands, and `side` and `up` say where on its front the writing goes */
  on?: string; side?: number; up?: number;
  /** the model stands there smaller, or it is its back that is written on (`yaw` is then the way the back looks) */
  scale?: number; back?: boolean;
}

const SIZE = 1024, SHEETS: Sheet[] = ['carved', 'boards', 'isles'], CELL = 0.1;
const materials = new WeakMap<THREE.Texture, THREE.MeshStandardMaterial>();

function material(tex: THREE.Texture, relief: THREE.Texture, sheet: Sheet): THREE.MeshStandardMaterial {
  let m = materials.get(tex);
  if (!m) {
    tex.anisotropy = relief.anisotropy = 8;
    m = new THREE.MeshStandardMaterial({ map: tex, normalMap: relief, transparent: true, depthWrite: false, roughness: sheet === 'boards' ? 0.6 : 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    materials.set(tex, m);
  }
  return m;
}

/**
 * Writing cut into stone or set on boards, all along the trail and on the summit. The letters are pictures with relief
 * (public/textures/carved_*, boards_*, isles_*), laid over the stone like a transfer: all of one sheet are a single draw call.
 */
export class Carving {
  private list: Inscription[] = [];
  add(i: Inscription): void { this.list.push(i); }

  meshes(assets: GameAssets): THREE.Mesh[] {
    return SHEETS.flatMap((sheet) => {
      const rects = RECTS[sheet] as Record<string, number[]>, own = this.list.filter((i) => i.text in rects);
      if (!own.length) return [];
      const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
      for (const i of own) {
        const [px, py, pw, ph, w, h] = rects[i.text], c = Math.cos(i.yaw), s = Math.sin(i.yaw), base = pos.length / 3;
        // over uneven stone the writing bends with the surface
        const cell = CELL * (i.scale ?? 1) * (i.back ? 0.6 : 1), nx = i.on ? Math.ceil(w / cell) : 1, ny = i.on ? Math.ceil(h / cell) : 1, sx = i.side ?? 0, sy = i.up ?? 0;
        const front = i.on ? surface(assets, i.on, (i.scale ?? 1) * (i.back ? -1 : 1), i.scale ?? 1, sx - w / 2, sy - h / 2, w / nx, h / ny, nx + 1, ny + 1) : null;
        for (let b = 0; b <= ny; b++) for (let a = 0; a <= nx; a++) {
          const lx = sx + (a / nx - 0.5) * w, ly = sy + (b / ny - 0.5) * h, lz = front ? front[b * (nx + 1) + a] + (i.back ? 0.01 : 0.004) : 0;
          pos.push(i.x + c * lx + s * lz, i.y + ly, i.z - s * lx + c * lz);
          nrm.push(s, 0, c);
          uv.push((px + a / nx * pw) / SIZE, 1 - (py + (1 - b / ny) * ph) / SIZE);
        }
        for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
          const k = base + b * (nx + 1) + a;
          idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, material(assets.tex[`${sheet}_c`], assets.tex[`${sheet}_n`], sheet));
      m.receiveShadow = true; m.matrixAutoUpdate = false;
      return [m];
    });
  }
}

/** How far the front of a model, `turn` times as wide and deep (negative: turned round) and `size` times as high, stands out at the points of a grid (its first corner at `x0, y0`). A point beside the model gets the depth of its nearest neighbour in the row. */
function surface(assets: GameAssets, asset: string, turn: number, size: number, x0: number, y0: number, dx: number, dy: number, nx: number, ny: number): Float32Array {
  const out = new Float32Array(nx * ny).fill(-Infinity), P = [0, 1, 2].map(() => new THREE.Vector3()), grow = new THREE.Vector3(turn, size, turn);
  for (const part of assets.props.get(asset) ?? []) {
    const g = part.lods[0], p = g.getAttribute('position'), index = g.index;
    for (let t = 0, n = index ? index.count : p.count; t < n; t += 3) {
      for (let k = 0; k < 3; k++) P[k].fromBufferAttribute(p, index ? index.getX(t + k) : t + k).multiply(grow);
      const [a, b, c] = P, d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (Math.abs(d) < 1e-9) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - x0) / dx)), i1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / dx));
      const j0 = Math.max(0, Math.ceil((Math.min(a.y, b.y, c.y) - y0) / dy)), j1 = Math.min(ny - 1, Math.floor((Math.max(a.y, b.y, c.y) - y0) / dy));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + i * dx, y = y0 + j * dy, u = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d, v = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d;
        if (u > -1e-4 && v > -1e-4 && u + v < 1.0001) out[j * nx + i] = Math.max(out[j * nx + i], u * a.z + v * b.z + (1 - u - v) * c.z);
      }
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (out[j * nx + i] > -Infinity) continue;
    for (let r = 1; r < nx; r++) {
      const z = Math.max(i - r >= 0 ? out[j * nx + i - r] : -Infinity, i + r < nx ? out[j * nx + i + r] : -Infinity);
      if (z > -Infinity) { out[j * nx + i] = z; break; }
    }
  }
  return out;
}
