import type { Hold } from '../../player/Touch';
import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { PlayCtx } from '../play/kit';

/** Something to do right here, and how far away it is: on a crowded beach the nearest thing gets the E prompt. */
export interface Near { d: number; text: string; act: () => void; at?: Hold | null; knob?: boolean }

export interface BeachToy {
  update(dt: number, time: number, input: Input | null): void;
  near?(player: Player, time: number): Near | null;
  overlay?(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void;
  /** the name of the ride while it carries the player, for the on-screen buttons */
  readonly ride?: string;
}

export interface Place { x: number; y: number; z: number }

/**
 * Copies of one model that stand at several beaches: drawn together per beach, and only when that beach is near and
 * in the picture. Every copy can be moved, or put away.
 */
export class Flock {
  private groups: { meshes: THREE.InstancedMesh[]; x: number; z: number; r: number; at: (THREE.Matrix4 | null)[]; tints: THREE.Color[]; stale: boolean }[] = [];
  private where: { g: number; k: number }[] = [];

  constructor(ctx: PlayCtx, name: string, places: Place[], tint: (i: number) => THREE.ColorRepresentation = () => 0xffffff, private far = 220, reach = 4) {
    const cells: number[][] = [];
    places.forEach((p, i) => {
      let g = cells.findIndex((c) => Math.hypot(places[c[0]].x - p.x, places[c[0]].z - p.z) < 70);
      if (g < 0) { g = cells.length; cells.push([]); }
      this.where.push({ g, k: cells[g].length });
      cells[g].push(i);
    });
    for (const ids of cells) {
      const mid = new THREE.Vector3();
      for (const i of ids) mid.add(new THREE.Vector3(places[i].x, places[i].y, places[i].z));
      mid.multiplyScalar(1 / ids.length);
      const r = reach + Math.max(...ids.map((i) => Math.hypot(places[i].x - mid.x, places[i].y - mid.y, places[i].z - mid.z)));
      const meshes = ctx.models.spawnMany(name, ids.length, (k) => tint(ids[k]));
      for (const m of meshes) { m.boundingSphere = new THREE.Sphere(mid.clone(), r); m.frustumCulled = true; ctx.group.add(m); }
      this.groups.push({ meshes, x: mid.x, z: mid.z, r, at: ids.map(() => null), tints: ids.map((i) => new THREE.Color(tint(i))), stale: true });
    }
  }

  set(i: number, m: THREE.Matrix4): void {
    const { g, k } = this.where[i], group = this.groups[g];
    (group.at[k] ??= new THREE.Matrix4()).copy(m); group.stale = true;
  }

  hide(i: number): void { const { g, k } = this.where[i], group = this.groups[g]; if (group.at[k]) { group.at[k] = null; group.stale = true; } }

  /** Once a frame: nothing is drawn of a beach that is far away, nor of copies that are put away. */
  cull(cam: THREE.Vector3): void {
    for (const g of this.groups) {
      const on = Math.hypot(cam.x - g.x, cam.z - g.z) - g.r < this.far;
      if (g.stale) {
        g.stale = false;
        for (const mesh of g.meshes) {
          let n = 0;
          g.at.forEach((m, k) => { if (!m) return; mesh.setMatrixAt(n, m); if (mesh.userData.tinted) mesh.setColorAt(n, g.tints[k]); n++; });
          mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
          if (mesh.userData.tinted && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      }
      for (const m of g.meshes) m.visible = on && m.count > 0;
    }
  }
}

const Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
/** A matrix from a place, a turn and a size. */
export function pose(m: THREE.Matrix4, x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  return m.compose(P.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.set(sx, sy, sz));
}

/** Keys and stick together, -1 to 1: x to the right, y forwards. */
export function stick(input: Input | null): { x: number; y: number } {
  if (!input) return { x: 0, y: 0 };
  const c = (v: number) => Math.max(-1, Math.min(1, v));
  return { x: c(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX), y: c(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY) };
}

/** A point given in the axes of something that stands at (x, z) turned by `yaw`: `lx` to its left hand, `lz` in front of it. */
export function local(x: number, z: number, yaw: number, lx: number, lz: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x + c * lx + s * lz, z - s * lx + c * lz];
}

export const BEACH = new Set(['月牙湾', '长浪滩', '翡翠泻湖', '海滩营地', '海岸']);
/** Bare dry sand of a beach, with nothing on it within `r` metres. */
export function bareSand(ctx: PlayCtx, x: number, z: number, r: number): boolean {
  const w = ctx.world, y = w.terrainAt(x, z);
  if (y < 0.4 || y > 4.5 || !BEACH.has(w.meta.zoneNames[w.zoneAt(x, z)] ?? '') || w.terrainSteepAt(x, z) < 0.93) return false;
  return Math.abs(w.groundAt(x, z, y + 0.4) - y) < 0.02 && !w.blocked(x, z, r, y) && w.insideBuilt(x, z, r, y + 0.02, y + 0.3) <= 0;
}
