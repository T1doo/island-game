import * as THREE from 'three';
import type { GameAssets, PropPart } from '../core/Assets';
import type { TypeDef } from './Vegetation';
import type { World } from './World';

/**
 * Collision shape of a model: a small grid of top heights over its footprint, built from the real geometry.
 * The player is pushed out where the top is more than a step above the feet and can stand on it otherwise,
 * so rocks, roots and logs collide exactly where they are drawn.
 */
export interface SolidShape {
  n: number;            // grid nodes per side
  minX: number; minZ: number; cell: number;
  h: Float32Array;      // top height per node in model space, -Infinity where there is nothing
  radius: number;       // footprint radius around the model origin
  camera: boolean;      // the camera should stay above this shape too
  ground?: boolean;     // big rocks: part of the ground the player walks and climbs on (see World.heightAt)
  rock: boolean;        // bare rock: walking into it for a moment starts a climb
}

export interface ShapeOptions {
  kinds: string[];      // which parts of the model are solid
  below?: number;       // only use triangles that start below this height (keeps canopies out of trunk shapes)
  tall?: boolean;       // treat as a pillar that can never be stepped on (trunks, posts)
  tallAbove?: number;   // only the parts higher than this are a pillar; lower parts (root flares) keep their real height
  camera?: boolean;
  rock?: boolean;
  /** Rotation and scale to bake into the shape, for models that are not simply turned about the vertical. */
  matrix?: THREE.Matrix4;
  lod?: number;         // which level of detail to read (0 = finest)
  cellSize?: number;    // target grid spacing in metres (default 0.1)
  maxN?: number;        // most grid nodes per side (default 40)
}

export function buildShape(parts: PropPart[], o: ShapeOptions): SolidShape | null {
  const tris: number[] = [];
  const below = o.below ?? Infinity;
  const pillars = !!o.tall || o.tallAbove !== undefined;
  for (const p of parts) {
    if (!o.kinds.includes(p.kind)) continue;
    const g = p.lods[Math.min(o.lod ?? 0, p.lods.length - 1)], pos = g.attributes.position as THREE.BufferAttribute, idx = g.index;
    const count = idx ? idx.count : pos.count;
    const e = o.matrix?.elements;
    for (let i = 0; i < count; i += 3) {
      const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
      if (Math.min(pos.getY(a), pos.getY(b), pos.getY(c)) > below) continue;
      if (pillars && Math.max(pos.getY(a), pos.getY(b), pos.getY(c)) < 0.05) continue;      // buried root skirts do not block
      for (const v of [a, b, c]) {
        const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
        if (e) tris.push(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z);
        else tris.push(x, y, z);
      }
    }
  }
  if (!tris.length) return null;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, radius = 0;
  for (let i = 0; i < tris.length; i += 3) {
    minX = Math.min(minX, tris[i]); maxX = Math.max(maxX, tris[i]);
    minZ = Math.min(minZ, tris[i + 2]); maxZ = Math.max(maxZ, tris[i + 2]);
    radius = Math.max(radius, Math.hypot(tris[i], tris[i + 2]));
  }
  const ext = Math.max(maxX - minX, maxZ - minZ, 0.2);
  const n = Math.min(o.maxN ?? 40, Math.max(8, Math.ceil(ext / (o.cellSize ?? 0.1)) + 1));
  const cell = ext / (n - 1);
  const h = new Float32Array(n * n).fill(-Infinity);
  const put = (i: number, j: number, y: number) => { if (i >= 0 && j >= 0 && i < n && j < n && y > h[j * n + i]) h[j * n + i] = y; };
  const edge = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 2);
    for (let q = 1; q < steps; q++) { const u = q / steps; put(Math.round(x0 + (x1 - x0) * u), Math.round(z0 + (z1 - z0) * u), y0 + (y1 - y0) * u); }
  };
  for (let t = 0; t < tris.length; t += 9) {
    const ax = (tris[t] - minX) / cell, ay = tris[t + 1], az = (tris[t + 2] - minZ) / cell;
    const bx = (tris[t + 3] - minX) / cell, by = tris[t + 4], bz = (tris[t + 5] - minZ) / cell;
    const cx = (tris[t + 6] - minX) / cell, cy = tris[t + 7], cz = (tris[t + 8] - minZ) / cell;
    put(Math.round(ax), Math.round(az), ay); put(Math.round(bx), Math.round(bz), by); put(Math.round(cx), Math.round(cz), cy);
    // edges too, so steep walls (trunks) come out as an unbroken outline
    edge(ax, ay, az, bx, by, bz); edge(bx, by, bz, cx, cy, cz); edge(cx, cy, cz, ax, ay, az);
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-9) continue;
    const i0 = Math.ceil(Math.min(ax, bx, cx)), i1 = Math.floor(Math.max(ax, bx, cx));
    const j0 = Math.ceil(Math.min(az, bz, cz)), j1 = Math.floor(Math.max(az, bz, cz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const u = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) / det, v = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) / det, w = 1 - u - v;
      if (u < -0.001 || v < -0.001 || w < -0.001) continue;
      put(i, j, u * ay + v * by + w * cy);
    }
  }
  const pillar = o.tall ? -Infinity : o.tallAbove ?? Infinity;
  for (let k = 0; k < h.length; k++) if (h[k] > -Infinity && h[k] >= pillar) h[k] = 1e4;
  if (pillars) {
    // a trunk is a hollow tube: fill whatever the pillar outline encloses, so nothing can end up inside it
    const open = new Uint8Array(n * n), stack: number[] = [];
    const visit = (i: number, j: number) => { const k = j * n + i; if (i < 0 || j < 0 || i >= n || j >= n || open[k] || h[k] === 1e4) return; open[k] = 1; stack.push(k); };
    for (let i = 0; i < n; i++) { visit(i, 0); visit(i, n - 1); visit(0, i); visit(n - 1, i); }
    while (stack.length) { const k = stack.pop()!, i = k % n, j = (k - i) / n; visit(i + 1, j); visit(i - 1, j); visit(i, j + 1); visit(i, j - 1); }
    for (let k = 0; k < h.length; k++) if (!open[k]) h[k] = 1e4;
  }
  return { n, minX, minZ, cell, h, radius, camera: !!o.camera && !o.tall && o.tallAbove === undefined, rock: !!o.rock && !pillars };
}

/** Top height of a shape at a point in its own space, -Infinity outside the footprint. */
export function shapeTop(s: SolidShape, x: number, z: number): number {
  const gx = (x - s.minX) / s.cell, gz = (z - s.minZ) / s.cell, n = s.n;
  if (gx < -0.5 || gz < -0.5 || gx > n - 0.5 || gz > n - 0.5) return -Infinity;
  const fx = Math.min(n - 1.001, Math.max(0, gx)), fz = Math.min(n - 1.001, Math.max(0, gz));
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i, h = s.h;
  const near = h[k + (v > 0.5 ? n : 0) + (u > 0.5 ? 1 : 0)];
  if (near === -Infinity || near === 1e4) return near;     // nearest node is empty, or a pillar
  let sum = 0, wsum = 0;
  const acc = (val: number, w: number) => { if (val > -Infinity && val < 1e4) { sum += val * w; wsum += w; } };   // never blend a pillar into a height
  acc(h[k], (1 - u) * (1 - v)); acc(h[k + 1], u * (1 - v)); acc(h[k + n], (1 - u) * v); acc(h[k + n + 1], u * v);
  return wsum > 0 ? sum / wsum : -Infinity;
}

/**
 * Make every rock, log and trunk placed by the vegetation system solid, using its own geometry.
 * `tilts` holds [tiltX, tiltZ] per instance: rocks and outcrops that lean with the slope get a shape of their own,
 * baked with that lean, because a shared shape can only be turned about the vertical.
 */
export function registerVegetationSolids(world: World, assets: GameAssets, types: Record<string, TypeDef>, instances: Record<string, number[]>, tilts: Record<string, number[]> = {}): void {
  const m = new THREE.Matrix4(), euler = new THREE.Euler(), scale = new THREE.Vector3();
  for (const [type, list] of Object.entries(instances)) {
    const def = types[type], parts = def && assets.props.get(def.asset);
    if (!parts) continue;
    const kinds = new Set(parts.map((p) => p.kind));
    const rock = kinds.has('rock');
    let shape: SolidShape | null = null;
    if (rock) shape = buildShape(parts, { kinds: ['rock'], camera: true, rock: true });
    else if (def.collider > 0 && kinds.has('bark')) shape = buildShape(parts, { kinds: ['bark'], below: 1.8, tallAbove: 1.1 });   // the trunk blocks, root flares can be walked on
    else if (def.collider > 0) shape = buildShape(parts, { kinds: ['solid'], below: 1.8, tall: true });
    else if (kinds.size === 1 && kinds.has('solid')) shape = buildShape(parts, { kinds: ['solid'] });       // driftwood and other low clutter
    if (!shape) continue;
    if (shape.radius < 1) shape.camera = false;
    else if (rock) shape.ground = true;
    const tilt = tilts[type];
    for (let k = 0, i = 0; k < list.length; k += 6, i += 2) {
      const sc = list[k + 4], tx = tilt ? tilt[i] : 0, tz = tilt ? tilt[i + 1] : 0;
      if (rock && Math.abs(tx) + Math.abs(tz) > 0.06 && shape.radius * sc > 0.8) {
        m.makeRotationFromEuler(euler.set(tx, list[k + 3], tz, 'YXZ')).scale(scale.set(sc, sc * list[k + 5], sc));
        const own = buildShape(parts, { kinds: ['rock'], camera: shape.camera, rock: true, matrix: m, lod: 1, cellSize: 0.16, maxN: 48 });
        if (own) { own.ground = shape.ground; world.addSolid(own, list[k], list[k + 1], list[k + 2], 0, 1, 1); continue; }
      }
      world.addSolid(shape, list[k], list[k + 1], list[k + 2], list[k + 3], sc, sc * list[k + 5]);
    }
  }
  world.rocksAreGround = true;
}
