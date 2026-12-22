import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { Player } from '../player/Player';
import type { World } from '../world/World';
import type { SeaFauna } from './SeaFauna';

const KIND: Record<string, { name: string; reach: number; slow: number; fast: number; turn: number; /** height of the hands above, and how far before, the animal's middle */ up: number; fore: number; clear: number }> = {
  turtle: { name: '海龟', reach: 2.4, slow: 3.4, fast: 5.2, turn: 1.9, up: 0.2, fore: 0.12, clear: 0.7 },
  manta: { name: '蝠鲼', reach: 3.4, slow: 5.6, fast: 9, turn: 1.35, up: 0.2, fore: 0.42, clear: 1.0 },
};
/** From the diver's feet to the hands stretched out ahead, for a body 1.7 m tall. */
const HANDS = 1.98;

/** Holding on to a turtle or a manta: it swims where the camera looks, and takes the diver along. */
export class Rides {
  private speed = 0; private roll = 0;
  onNotice: (text: string) => void = () => {};
  onSound: (name: string, volume: number, rate: number) => void = () => {};

  constructor(private world: World, private fauna: SeaFauna, private player: Player) {}

  get riding(): boolean { return !!this.player.towed; }

  offer(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const p = this.player, f = this.fauna;
    if (p.towed && f.tamed) {
      offer(`松开${KIND[f.tamed.kind].name}`, () => this.release());
      hint('朝镜头看的方向游 · A D 转弯 · Shift 加速 · S 慢下来 · 按 E 松手');
      return;
    }
    if (p.state !== 'swim' || p.dive < 0.3) return;
    let best = null, bd = 1e9;
    for (const r of f.rides) {
      const d = Math.hypot(r.pos.x - p.pos.x, r.pos.y - p.pos.y - 0.7, r.pos.z - p.pos.z);
      if (d < KIND[r.kind].reach && d < bd) { bd = d; best = r; }
    }
    if (!best) return;
    const r = best, k = KIND[r.kind];
    offer(`抓住${k.name}，跟它一起游`, () => {
      f.tamed = { kind: r.kind, key: r.key, pos: r.pos.clone(), dir: r.dir.clone(), held: true, scale: r.scale, seed: r.seed, beat: 0, home: null };
      this.speed = 0.8; this.roll = 0;
      p.towed = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: 0, roll: 0, vx: 0, vy: 0, vz: 0 };
      this.onSound('bubbles', 0.35, 0.9);
      this.onNotice(`${k.name}带着你游起来了`);
    });
  }

  release(): void {
    const p = this.player;
    if (this.fauna.tamed) this.fauna.tamed.held = false;
    if (!p.towed) return;
    p.vel.set(p.towed.vx, 0, p.towed.vz);
    p.towed = null;
  }

  /** Before the player moves: carry the animal and its rider along. `yaw` and `pitch` are the camera's. */
  step(dt: number, input: Input | null, yaw: number, pitch: number, time: number): void {
    const p = this.player, t = this.fauna.tamed, w = this.world;
    if (!t) { p.towed = null; return; }
    const k = KIND[t.kind];
    if (!t.held) {                                      // let go: back to its own round, or off into the blue
      const to = t.home ? D.set(t.home.x - t.pos.x, t.home.y - t.pos.y, t.home.z - t.pos.z) : D.copy(t.dir), far = to.length();
      if ((t.home && far < 0.7) || t.pos.distanceTo(p.pos) > 75) { this.fauna.tamed = null; return; }
      to.normalize(); t.dir.lerp(to, 1 - Math.exp(-dt * 1.2)).normalize();
      t.pos.addScaledVector(t.dir, k.slow * dt);
      this.settle(t.pos, k.clear);
      t.beat += dt * 0.8;
      return;
    }
    const tow = p.towed;
    if (p.state !== 'swim' || !tow) { this.release(); return; }
    const ix = input ? THREE.MathUtils.clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1) : 0;
    const iz = input ? THREE.MathUtils.clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1) : 0;
    const fast = !!input && (input.down('ShiftLeft') || input.down('ShiftRight'));
    const rise = input ? (input.down('Space') ? 1 : 0) - (input.down('KeyC') ? 1 : 0) : 0;
    // where it should head: along the view, and a level view swims level
    const lp = Math.sign(pitch) * Math.max(0, Math.abs(pitch) - 0.18) * 1.25;
    const el = THREE.MathUtils.clamp((p.surfacing ? 0.9 : -lp) + rise * 0.7, -1.0, 1.0), az = yaw + Math.PI - ix * 0.9;
    const want = D.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const yaw0 = Math.atan2(t.dir.x, t.dir.z);
    t.dir.lerp(want, 1 - Math.exp(-dt * k.turn)).normalize();
    const dy = Math.atan2(t.dir.x, t.dir.z), rate = Math.atan2(Math.sin(dy - yaw0), Math.cos(dy - yaw0)) / Math.max(dt, 1e-3);
    this.roll += (THREE.MathUtils.clamp(-rate * 0.45, -0.6, 0.6) - this.roll) * (1 - Math.exp(-dt * 3));
    this.speed += ((iz < -0.3 ? 0.9 : fast ? k.fast : k.slow) - this.speed) * (1 - Math.exp(-dt * 1.1));
    t.beat += dt * (0.35 + this.speed * 0.3);
    const ox = t.pos.x, oy = t.pos.y, oz = t.pos.z;
    t.pos.addScaledVector(t.dir, this.speed * dt);
    // rock, ruins and shallow water turn it aside
    const bad = (x: number, z: number) => w.terrainAt(x, z) > -1.7 || w.terrainAt(x, z) > t.pos.y + 1.2 || w.blocked(x, z, 0.8, t.pos.y - 0.6) || Math.hypot(x, z) > 765;
    if (bad(t.pos.x, t.pos.z)) {
      if (!bad(t.pos.x, oz)) t.pos.z = oz; else if (!bad(ox, t.pos.z)) t.pos.x = ox; else { t.pos.x = ox; t.pos.z = oz; t.pos.y += dt * 1.6; }      // a wall ahead: up and over
      this.speed = Math.max(0.8, this.speed * Math.exp(-dt * 3));
    }
    this.settle(t.pos, k.clear);
    const inv = 1 / Math.max(dt, 1e-3), s = t.scale, e = Math.asin(THREE.MathUtils.clamp(t.dir.y, -1, 1));
    // the rider lies stretched out over its back, hands on the front edge
    const hx = t.pos.x + t.dir.x * k.fore * s, hy = t.pos.y + t.dir.y * k.fore * s + (k.up * s + 0.12) * Math.cos(e), hz = t.pos.z + t.dir.z * k.fore * s;
    const len = HANDS * (p.character.height / 1.7), blend = 1 - Math.exp(-dt * 7);
    tow.x += (hx - t.dir.x * len - tow.x) * blend; tow.y += (hy - t.dir.y * len - tow.y) * blend; tow.z += (hz - t.dir.z * len - tow.z) * blend;
    // the blend trails behind at speed; keep the hands on the shell once they have got there
    const lag = Math.hypot(hx - t.dir.x * len - tow.x, hy - t.dir.y * len - tow.y, hz - t.dir.z * len - tow.z);
    if (lag < this.speed * 0.2 + 0.1) { tow.x = hx - t.dir.x * len; tow.y = hy - t.dir.y * len; tow.z = hz - t.dir.z * len; }
    const dyaw = Math.atan2(Math.sin(dy - tow.yaw), Math.cos(dy - tow.yaw));
    tow.yaw += dyaw * (1 - Math.exp(-dt * 12)); tow.pitch += (e - tow.pitch) * (1 - Math.exp(-dt * 10)); tow.roll = this.roll;
    tow.vx = (t.pos.x - ox) * inv; tow.vy = (t.pos.y - oy) * inv; tow.vz = (t.pos.z - oz) * inv;
    void time;
  }

  /** Once the body is in its pose: both hands flat on the front of its back. */
  hold(): void {
    const p = this.player, t = this.fauna.tamed;
    if (!p.towed || !t?.held) return;
    const k = KIND[t.kind], s = t.scale, lift = Math.sqrt(Math.max(0, 1 - t.dir.y * t.dir.y));
    D.crossVectors(UP.set(0, 1, 0), t.dir).normalize();
    for (const side of ['L', 'R'] as const) {
      AT.copy(t.pos).addScaledVector(t.dir, k.fore * s * 0.82).addScaledVector(D, side === 'L' ? 0.2 : -0.2);
      AT.y += (k.up * s + 0.03) * lift;
      THUMB.copy(D).multiplyScalar(side === 'L' ? -1 : 1);
      p.character.reach(side, AT, { palm: true, stick: THUMB, knuckles: t.dir });
      p.character.fingers(side, 0.35, 1);
    }
  }

  private settle(pos: THREE.Vector3, clear: number): void {
    const floor = this.world.terrainAt(pos.x, pos.z) + clear;
    if (pos.y < floor) pos.y = floor;
    if (pos.y > -0.42) pos.y = -0.42;
  }
}
const D = new THREE.Vector3(), UP = new THREE.Vector3(), AT = new THREE.Vector3(), THUMB = new THREE.Vector3();
