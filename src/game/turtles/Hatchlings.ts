import * as THREE from 'three';
import { addInstanceAnim, seaDepth, seaMaterial } from '../../sea/material';
import { hatchling } from '../../sea/faunaModels';
import { YAW } from '../../world/turtles/plan';
import { smooth, type PlayCtx } from '../play/kit';
import type { Tracks } from './Tracks';

export const MOST = 56;
/** Length of the shell of the model is 0.84: this makes it a little over eight centimetres, a good third more than in life, so that one sees them. */
const SIZE = 0.1, PACE = 0.36, WIDE = 0.2;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(), T = new THREE.Quaternion(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** held: somebody else says where it is (nest, basket, hands); walk: over the sand to the sea; back: on its back; swim: out and under. */
export interface Baby { mode: 'off' | 'held' | 'walk' | 'back' | 'swim'; x: number; y: number; z: number; yaw: number; roll: number; stroke: number; row: number; size: number; t: number; fast: number; bias: number; trod: number; nest: number; tilt: number; head: number }

/** The hatchlings, all of them: rowing over the sand, tipping over in a footprint now and then, carried off by the first wave. */
export class Hatchlings {
  readonly all: Baby[] = [];
  readonly mesh: THREE.InstancedMesh;
  private anim: THREE.InstancedBufferAttribute;
  /** a light they take for the shine of the sea, if there is one near */
  lure: { x: number; z: number } | null = null;
  /** called when one is in the water */
  onSea: () => void = () => {};
  private pat = 0;

  constructor(private ctx: PlayCtx, private tracks: Tracks) {
    this.mesh = new THREE.InstancedMesh(hatchling(), seaMaterial({ motion: 'crawl', twoSided: true, caustics: 0.5 }), MOST);
    this.anim = addInstanceAnim(this.mesh, () => [0, 0, 0, 0]);
    this.anim.setUsage(THREE.DynamicDrawUsage); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = seaDepth('crawl'); this.mesh.castShadow = true; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0;
    for (let i = 0; i < MOST; i++) this.all.push({ mode: 'off', x: 0, y: 0, z: 0, yaw: 0, roll: 0, stroke: i * 1.7, row: 0, size: 1, t: 0, fast: 1, bias: 0, trod: 0, nest: -1, tilt: 0, head: 0 });
  }

  /** One more; null when there are as many as can be drawn. */
  hatch(nest: number): Baby | null {
    const b = this.all.find((q) => q.mode === 'off');
    if (!b) return null;
    Object.assign(b, { mode: 'held', nest, roll: 0, row: 0.6, size: 0.9 + 0.2 * Math.random(), t: 0, fast: 0.8 + 0.45 * Math.random(), bias: (Math.random() - 0.5) * 0.9, trod: 0, tilt: 0, head: 0, yaw: Math.random() * 6.28 });
    return b;
  }
  /** Off it goes, on its own. */
  free(b: Baby, tip = false): void { b.mode = tip ? 'back' : 'walk'; b.t = 0; b.nest = -1; b.tilt = 0; if (tip) b.roll = Math.PI; }
  get walking(): number { let n = 0; for (const b of this.all) if (b.mode === 'walk' || b.mode === 'back') n++; return n; }
  /** The nearest that lies on its back. */
  tipped(x: number, z: number, reach: number): Baby | null {
    let best: Baby | null = null, d = reach;
    for (const b of this.all) if (b.mode === 'back') { const r = Math.hypot(b.x - x, b.z - z); if (r < d) { d = r; best = b; } }
    return best;
  }

  private walk(b: Baby, dt: number, time: number): void {
    const w = this.ctx.world, pl = this.ctx.player.pos;
    b.t += dt;
    // short rests; the sea is where it is bright and low
    const rest = Math.sin(b.t * 0.9 + b.bias * 9) > 0.86 ? 0 : 1;
    let want = YAW + b.bias * Math.exp(-b.t * 0.12) + 0.28 * Math.sin(b.t * 0.7 + b.bias * 20);
    const lx = this.lure ? this.lure.x - b.x : 0, lz = this.lure ? this.lure.z - b.z : 0, far = Math.hypot(lx, lz), drawn = !!this.lure && far < 9;
    if (drawn) want = Math.atan2(lx, lz) + 0.2 * Math.sin(b.t * 1.3 + b.bias * 20);
    const dx = b.x - pl.x, dz = b.z - pl.z, d = Math.hypot(dx, dz);
    if (d < 0.5 && !drawn && this.ctx.player.state === 'ground') want = b.yaw + wrap(Math.atan2(dx, dz) - b.yaw) * 0.6;         // round a pair of feet
    b.yaw += wrap(want - b.yaw) * (1 - Math.exp(-dt * 2.6));
    const go = (drawn && far < 0.55 ? 0 : rest) * b.fast;
    b.row += ((go ? 1 : 0.06) - b.row) * (1 - Math.exp(-dt * 7));
    b.stroke += dt * (3 + 9.5 * b.row);
    b.head += ((go ? 0.1 : 0.6 + 0.4 * Math.sin(b.t * 2)) - b.head) * (1 - Math.exp(-dt * 4));
    const v = PACE * go * (0.72 + 0.4 * Math.abs(Math.sin(b.stroke))) * dt, x = b.x + Math.sin(b.yaw) * v, z = b.z + Math.cos(b.yaw) * v;
    if (!w.blocked(x, z, 0.06, b.y + 0.05)) { b.x = x; b.z = z; } else { b.yaw += dt * 2.4 * (b.bias > 0 ? 1 : -1); b.bias = Math.sign(b.bias || 1) * 0.5; }
    b.y = w.terrainAt(b.x, b.z);
    b.trod += v;
    if (b.trod > 0.075) { b.trod = 0; this.tracks.add(b.x, b.z, b.yaw, WIDE * b.size, 0.085); }
    b.tilt = -0.05 * Math.sin(b.stroke);
    if (w.waterAt(b.x, b.z, time) > b.y + 0.035) { b.mode = 'swim'; b.t = 0; this.onSea(); this.ctx.audio.playAt('splash_small', b.x, 0, b.z, 0.12, 3, 16, 1.7); }
  }

  update(dt: number, time: number): void {
    let n = 0, near = 1e9, nx = 0, nz = 0, ny = 0;
    const cam = this.ctx.camera.position, w = this.ctx.world;
    for (const b of this.all) {
      if (b.mode === 'off') continue;
      if (b.mode === 'walk') {
        this.walk(b, dt, time);
        const d = Math.hypot(b.x - cam.x, b.z - cam.z);
        if (d < near && b.row > 0.5) { near = d; nx = b.x; nz = b.z; ny = b.y; }
      } else if (b.mode === 'back') {        // on its back it rows in the air, and after a good while finds the way round by itself
        b.t += dt; b.y = w.terrainAt(b.x, b.z); b.row = 0.75 + 0.6 * Math.max(0, Math.sin(b.t * 1.7)); b.stroke += dt * 13; b.yaw += dt * 0.35 * Math.sin(b.t * 2.2); b.head = Math.sin(b.t * 3) * 0.9;
        if (b.t > 45) { b.roll = Math.max(0, b.roll - dt * 5); if (!b.roll) this.free(b); }
      } else if (b.mode === 'swim') {
        // the wave lifts it, takes it back a little, and then it is off into the blue
        b.t += dt; b.row = 1; b.stroke += dt * 11;
        const push = Math.max(0, 1 - b.t / 1.6), v = (0.16 + 0.62 * smooth(0.6, 3, b.t)) * dt, sea = w.waterAt(b.x, b.z, time);
        b.yaw += wrap(YAW + b.bias * 0.7 - b.yaw) * dt; b.roll = 0.35 * Math.sin(b.t * 5) * push;
        b.x += Math.sin(b.yaw) * v - Math.sin(YAW) * push * 0.3 * dt; b.z += Math.cos(b.yaw) * v - Math.cos(YAW) * push * 0.3 * dt;
        b.y = Math.max(w.terrainAt(b.x, b.z) + 0.01, sea - 0.012 - 0.5 * smooth(5, 11, b.t)); b.tilt = 0.12 * smooth(5, 7, b.t);
        if (b.t > 13) { b.mode = 'off'; continue; }
      }
      const s = SIZE * b.size, walks = b.mode === 'walk' || b.mode === 'back';
      Q.setFromEuler(E.set(b.tilt, b.yaw, b.roll));
      if (walks) { w.normalAt(b.x, b.z, N); T.setFromUnitVectors(UP, N); Q.premultiply(T); }
      M.compose(P.set(b.x, b.y + s * (0.03 + 0.2 * (1 - Math.cos(b.roll)) * 0.5 * (b.mode === 'swim' ? 0 : 1)), b.z), Q, S.setScalar(s));
      this.mesh.setMatrixAt(n, M);
      this.anim.setXYZW(n, b.stroke, b.row, 0, b.head);
      n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.anim.needsUpdate = true; }
    if (near < 5 && (this.pat -= dt) < 0) { this.pat = 0.12 + Math.random() * 0.12; this.ctx.audio.playAt('step_sand', nx, ny, nz, 0.045, 1.2, 9, 2.1); }
  }
}
