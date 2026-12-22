import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { PlayCtx, Toy } from './kit';
import { mulberry } from './kit';

/** Flowers butterflies visit, with the height of the bloom above the foot of the plant at scale 1. */
const FLOWERS: Record<string, number> = { bloomPoppy: 0.62, bloomLavender: 0.68, bloomDaisy: 0.5, bloomCosmos: 0.74, bloomSun: 1.3, bougain: 1.75, heliconia: 1.5 };
const TINTS = [0x3aa0ff, 0xff8a24, 0xffd83a, 0xfff2f6, 0xff7fb4, 0x8b6cf0, 0x46d0b0];
const COUNT = 44, SQUARE = 10, NEAR = 42;

interface Fly {
  x: number; y: number; z: number; yaw: number; pitch: number;
  /** where it is heading or sitting */
  tx: number; ty: number; tz: number;
  state: 'gone' | 'fly' | 'sit' | 'come' | 'guest';
  /** seconds left of sitting, or of flying before it gives up */
  wait: number; seed: number; size: number; beat: number;
}

const M = new THREE.Matrix4(), W = new THREE.Matrix4(), R = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), HOST = new THREE.Vector3();

/**
 * Butterflies over the flowers near the camera, wherever on the island they bloom. They flit from flower to flower, take
 * off when someone runs up, and one comes to sit on the shoulder of a player who stands still among them. A fixed number
 * is moved along with the camera; each body and each wing is an instance.
 */
export class Butterflies implements Toy {
  private flies: Fly[] = [];
  private body: THREE.InstancedMesh[]; private left: THREE.InstancedMesh[]; private right: THREE.InstancedMesh[];
  private squares = new Map<number, number[]>();       // the flowers of a square, as x, y, z
  private still = 0; private told = false; private shown = true;
  /** the player's shoulder, or null while something else sits there; set by the game */
  perch: () => THREE.Object3D | null = () => null;
  /** set by the game: they hide from the rain */
  rain = false;
  private rnd = mulberry(4242);

  constructor(private ctx: PlayCtx) {
    for (let i = 0; i < COUNT; i++) this.flies.push({ x: 0, y: -99, z: 0, yaw: 0, pitch: 0, tx: 0, ty: 0, tz: 0, state: 'gone', wait: this.rnd() * 2, seed: this.rnd() * 100, size: 0, beat: this.rnd() * 6 });
    this.body = ctx.models.spawnMany('butterflyBody', COUNT); this.left = ctx.models.spawnMany('butterflyWingL', COUNT); this.right = ctx.models.spawnMany('butterflyWingR', COUNT);
    const c = new THREE.Color();
    for (const m of [...this.left, ...this.right]) for (let i = 0; i < COUNT; i++) m.setColorAt(i, c.set(TINTS[i % TINTS.length]));
    M.makeScale(0, 0, 0);
    for (const m of this.all) { m.castShadow = false; for (let i = 0; i < COUNT; i++) m.setMatrixAt(i, M); ctx.group.add(m); }
  }

  private get all(): THREE.InstancedMesh[] { return [...this.body, ...this.left, ...this.right]; }

  /** Where the flowers are: `plants` as in Vegetation.instances. */
  meet(plants: Record<string, number[]>): void {
    for (const [name, tall] of Object.entries(FLOWERS)) {
      const l = plants[name] ?? [];
      for (let k = 0; k < l.length; k += 6) {
        const key = this.key(l[k], l[k + 2]), s = this.squares.get(key), y = l[k + 1] + tall * l[k + 4] * l[k + 5];
        if (s) s.push(l[k], y, l[k + 2]); else this.squares.set(key, [l[k], y, l[k + 2]]);
      }
    }
  }

  private key(x: number, z: number): number { return (Math.floor(x / SQUARE) + 100) * 1000 + Math.floor(z / SQUARE) + 100; }

  /** Heads for a flower within `reach` of a point; false when nothing blooms there. */
  private aim(f: Fly, x: number, z: number, reach: number): boolean {
    for (let k = 0; k < 6; k++) {
      const a = this.rnd() * 6.283, d = reach * Math.sqrt(this.rnd()), s = this.squares.get(this.key(x + Math.cos(a) * d, z + Math.sin(a) * d));
      if (!s) continue;
      const q = Math.floor(this.rnd() * s.length / 3) * 3;
      f.tx = s[q]; f.ty = s[q + 1] + 0.015; f.tz = s[q + 2];
      return true;
    }
    return false;
  }

  update(dt: number, time: number, _input: Input | null): void {
    const { camera, player } = this.ctx, cam = camera.position, hour = this.ctx.hour(), day = hour > 6 && hour < 18.8 && !this.rain;
    const pv = Math.hypot(player.vel.x, player.vel.z), perch = day && player.state === 'ground' && !player.posing ? this.perch() : null;
    this.still = pv < 0.15 && perch ? this.still + dt : 0;
    if (perch) perch.getWorldPosition(HOST);
    let any = false, guest = this.flies.find((f) => f.state === 'guest' || f.state === 'come');
    if (!guest && this.still > 3.5) {
      let near = 14;
      for (const f of this.flies) if (f.state === 'fly' || f.state === 'sit') { const d = Math.hypot(f.x - HOST.x, f.z - HOST.z); if (d < near) { near = d; guest = f; } }
      if (guest) guest.state = 'come';
    }
    for (let i = 0; i < COUNT; i++) {
      const f = this.flies[i];
      f.wait -= dt;
      const far = Math.hypot(f.x - cam.x, f.z - cam.z);
      if (f.state === 'gone') {
        f.size = 0;
        if (day && f.wait < 0) { f.wait = 0.6 + this.rnd(); if (this.aim(f, cam.x, cam.z, NEAR)) { f.x = f.tx; f.y = f.ty; f.z = f.tz; f.yaw = this.rnd() * 6.283; f.state = 'sit'; f.wait = this.rnd() * 5; } }
        if (f.state === 'gone') { M.makeScale(0, 0, 0); for (const m of this.all) m.setMatrixAt(i, M); continue; }
      }
      any = true;
      f.size = THREE.MathUtils.clamp(f.size + (!day || far > NEAR + 14 ? -dt : dt) * 1.5, 0, 1);
      if (f.size <= 0 && (!day || far > NEAR + 14)) { f.state = 'gone'; f.wait = this.rnd(); }
      let wing: number;
      if (f.state === 'guest') {
        if (!perch || pv > 3) { f.state = 'fly'; f.wait = 6; this.still = 0; this.aim(f, f.x, f.z, 12); }
        else { f.x = HOST.x; f.y = HOST.y + 0.012; f.z = HOST.z; f.yaw = player.yaw + 0.5; f.pitch = -0.15; }
      } else if (f.state === 'sit') {
        const d = Math.hypot(player.pos.x - f.x, player.pos.z - f.z);
        if (f.wait < 0 || (d < 1.5 && pv > 1.2)) { f.state = 'fly'; f.wait = 9; if (!this.aim(f, f.x, f.z, 13)) this.aim(f, cam.x, cam.z, NEAR); }
      }
      if (f.state === 'fly' || f.state === 'come') {
        if (f.state === 'come') { if (!perch || pv > 1.5) { f.state = 'fly'; f.wait = 8; } else { f.tx = HOST.x; f.ty = HOST.y + 0.012; f.tz = HOST.z; } }
        // a tumbling line: up and down with every few beats, never straight at the flower
        const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz), s = time * 2.1 + f.seed, close = Math.min(1, d / 1.4);
        const want = Math.atan2(dx, dz) + (Math.sin(s) * 0.9 + Math.sin(s * 2.7) * 0.5) * close, turn = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw));
        f.yaw += turn * Math.min(1, dt * 6);
        const v = 0.25 + 1.55 * close, up = f.ty + (0.35 + 0.5 * Math.min(2, d * 0.4) + 0.3 * Math.sin(s * 1.9)) * close;
        if (d > 0.12) { f.x += Math.sin(f.yaw) * Math.min(v * dt, d); f.z += Math.cos(f.yaw) * Math.min(v * dt, d); }
        else { const k = Math.min(1, dt * 6); f.x += dx * k; f.z += dz * k; }
        f.y += (up - f.y) * Math.min(1, dt * 2.6);
        const g = this.ctx.world.terrainAt(f.x, f.z) + 0.25;
        if (f.y < g && d > 0.5) f.y = g;
        f.pitch = -0.35 * close;
        if (d < 0.05 && Math.abs(f.y - f.ty) < 0.03) {
          if (f.state === 'come') { f.state = 'guest'; if (!this.told) { this.told = true; this.ctx.notify('一只蝴蝶停在了你的肩上，慢慢走它就不会飞走'); } }
          else { f.state = 'sit'; f.wait = 2 + this.rnd() * 7; }
        } else if (f.wait < 0 && f.state === 'fly') { f.wait = 9; this.aim(f, f.x, f.z, 13); }
        f.beat += dt * (46 + 10 * Math.sin(s * 0.7));
        wing = 0.35 + 0.95 * Math.sin(f.beat);
      } else { f.beat += dt * 1.6; wing = 0.95 + 0.42 * Math.sin(f.beat + f.seed); }
      P.set(f.x, f.y, f.z); S.setScalar(1.25 * f.size);
      M.compose(P, Q.setFromEuler(E.set(f.pitch, f.yaw, 0, 'YXZ')), S);
      for (const m of this.body) m.setMatrixAt(i, M);
      W.multiplyMatrices(M, R.makeRotationZ(-wing));
      for (const m of this.left) m.setMatrixAt(i, W);
      W.multiplyMatrices(M, R.makeRotationZ(wing));
      for (const m of this.right) m.setMatrixAt(i, W);
    }
    if (any || this.shown) for (const m of this.all) m.instanceMatrix.needsUpdate = true;
    this.shown = any;
  }
}
