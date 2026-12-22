import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { seat } from '../play/kit';
import { Wake } from '../vehicles/fx';
import { clamp, ease, wrap, type SailCtx } from './ctx';
import { Many } from './materials';
import { Sails, windDir } from './Sails';
import type { Ship } from './Ship';

export interface DinghySpot { x: number; z: number; yaw: number; hull: number; cloth: number; accent: number }
/** Where small boats lie: along the new jetty, off the bay, by the fishing pier and in the lagoon. */
export const DINGHIES: DinghySpot[] = [
  { x: 33.55, z: 258, yaw: -0.95, hull: 0xf4efe2, cloth: 0xf7f1e2, accent: 0xd2553f },
  { x: 33.55, z: 267, yaw: -1.0, hull: 0x2f7f95, cloth: 0xf6efdc, accent: 0x2f8fa3 },
  { x: 33.55, z: 276, yaw: -0.92, hull: 0xd9614a, cloth: 0xf8ead0, accent: 0xe8a33a },
  { x: 41.45, z: 263, yaw: 0.98, hull: 0xe9b04a, cloth: 0xfaf3e4, accent: 0x3f8f6b },
  { x: -92, z: 262, yaw: 2.2, hull: 0x4a9a78, cloth: 0xf4ecd8, accent: 0x4a9a78 },
  { x: 276, z: 328, yaw: 4.1, hull: 0xf0e6d0, cloth: 0xefe0c2, accent: 0x8c4a34 },
  { x: -318, z: 262, yaw: 1.2, hull: 0xc9566e, cloth: 0xfbf2e6, accent: 0xc9566e },
];

interface Boat {
  spot: DinghySpot; mesh: THREE.Group; boom: THREE.Object3D; rudder: THREE.Object3D; sails: Sails;
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; turn: number; away: number;
}

const TOP = 7.4, MIN_DEPTH = 0.55;
const E = new THREE.Euler(), W = { x: 1, z: 0 };

/** How well a sail draws by the angle between the bow and where the wind comes from (0 = head to wind). Kind to beginners. */
export function polar(off: number): number {
  const a = Math.abs(off);
  if (a < 0.55) return 0.16 + (a / 0.55) * 0.34;
  if (a < 1.5) return 0.5 + ((a - 0.55) / 0.95) * 0.5;
  return 1 - ((a - 1.5) / 1.64) * 0.2;
}

/** Small sailing boats: get in anywhere, W lets the wind work, lean out with Shift, step out wherever you like. */
export class Dinghies {
  readonly boats: Boat[] = [];
  on: Boat | null = null;
  private hulls: Many; private booms: Many; private rudders: Many;
  private wake = new Wake();
  private wakeOf: Boat | null = null;
  private side = 1; private hike = 0; private said = false; private sprayIn = 0;
  /** something struck a mark or a line: the race listens */
  onLeave: () => void = () => {};

  constructor(private ctx: SailCtx, private ship: Ship) {
    const n = DINGHIES.length;
    this.hulls = new Many(ctx.props, ctx.mats, 'dinghy', n, { tints: DINGHIES.map((s) => s.hull) });
    this.booms = new Many(ctx.props, ctx.mats, 'dinghy_boom', n); this.rudders = new Many(ctx.props, ctx.mats, 'dinghy_rudder', n, { cast: false });
    ctx.group.add(...this.hulls.meshes, ...this.booms.meshes, ...this.rudders.meshes);
    for (const s of DINGHIES) {
      const mesh = new THREE.Group();          // carries the sails; hull, boom and rudder are drawn for all boats together
      mesh.rotation.order = 'YXZ';
      const boom = new THREE.Object3D(), rudder = new THREE.Object3D();
      boom.position.set(0, 1.12, 0.93); rudder.position.set(0, 0.52, -2.3);
      const sails = new Sails([
        { kind: 'boom', corners: [[0, 5.72, 0.91], [0, 5.5, 0.34], [0, 1.2, -1.72], [0, 1.2, 0.88]], pivot: 0.98, depth: 0.34, delay: 0, cloths: 6 },
        { kind: 'stay', corners: [[0, 4.85, 1.08], [0, 4.85, 1.08], [0, 0.98, 0.86], [0, 0.84, 2.26]], pivot: 0, depth: 0.2, delay: 0.3, cloths: 4 },
      ], { cloth: s.cloth, accent: s.accent, stripes: true }, new THREE.Sphere(new THREE.Vector3(0, 3, 0), 4.2));
      mesh.add(boom, rudder, sails.mesh);
      ctx.group.add(mesh);
      const b: Boat = { spot: s, mesh, boom, rudder, sails, x: s.x, y: 0, z: s.z, yaw: s.yaw, pitch: 0, roll: 0, speed: 0, turn: 0, away: 0 };
      sails.set.value = 0;
      this.boats.push(b);
      this.float(b, 0, 1);
    }
    this.boats.forEach((b, i) => this.show(b, i));
    ctx.group.add(this.wake.mesh);
  }

  private near(p: THREE.Vector3): Boat | null {
    let best: Boat | null = null, d = 2.9;
    for (const b of this.boats) { const q = Math.hypot(b.x - p.x, b.z - p.z); if (q < d && Math.abs(p.y - b.y) < 2.3) { d = q; best = b; } }
    return best;
  }

  offer(pl: Player): Offer | null {
    const b = this.on ? null : this.near(pl.pos);
    return b && { text: '上小帆船', act: () => this.board(b) };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const pl = this.ctx.player;
    if (this.on) {
      hint('W 拉帆前进 · S 减速倒退 · A D 转舵 · Shift 压舷加速 · 按 E 下船');
      offer('下船', () => this.leave());
    } else if (pl.state === 'swim') { const b = this.near(pl.pos); if (b) offer('爬上小帆船', () => this.board(b)); }
  }

  board(b: Boat): void {
    const pl = this.ctx.player;
    if (pl.state === 'swim') { pl.state = 'ground'; pl.dive = 0; }
    pl.startPose('chair', { x: b.x, z: b.z, y: b.y, yaw: b.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = b; b.away = 0;
    this.ctx.rig.yaw = b.yaw + Math.PI; this.ctx.rig.pitch = 0.24;
    this.ctx.audio.playAt('step_wood', b.x, b.y, b.z, 0.8, 4, 30);
    if (!this.said) { this.said = true; this.ctx.notify('海湾西边有两个橙色浮标的起航线，穿过去就开始绕标计时赛'); }
  }

  leave(): void {
    const b = this.on, pl = this.ctx.player, w = this.ctx.world;
    if (!b) return;
    this.on = null; b.speed *= 0.3;
    this.onLeave();
    let best: [number, number, number] | null = null, score = Infinity;
    for (let a = 0; a < 16; a++) for (const d of [1.5, 2.1, 2.7]) {
      const x = b.x + Math.sin(b.yaw + a * Math.PI / 8) * d, z = b.z + Math.cos(b.yaw + a * Math.PI / 8) * d;
      const g = w.groundAt(x, z, b.y + 2), depth = w.waterAt(x, z, 0) - g;
      if (g - b.y > 2 || w.blocked(x, z, 0.3, g)) continue;
      const sc = (depth > 0 ? depth : -0.2) + d * 0.05;
      if (depth < 1.0 && sc < score) { score = sc; best = [x, z, g]; }
    }
    if (best) pl.endPose(best[0], best[1], best[2]);
    else {
      const x = b.x + Math.cos(b.yaw) * this.side * 1.5, z = b.z - Math.sin(b.yaw) * this.side * 1.5;
      pl.endPose(x, z, b.y - 0.9);
      this.ctx.audio.playAt('splash_mid', x, b.y, z, 0.8, 5, 50);
    }
  }

  /** Before the player moves. */
  before(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player;
    if (this.on && (pl.state !== 'pose' || !pl.poseLock)) { this.on = null; this.onLeave(); }
    windDir(W);
    const from = Math.atan2(-W.x, -W.z), cam = this.ctx.rig;
    let close = Infinity;
    for (const [i, b] of this.boats.entries()) {
      const ridden = b === this.on, ox = b.x, oy = b.y, oz = b.z, oyaw = b.yaw;
      let go = 0, steer = 0, hike = 0;
      if (ridden && input) {
        if (input.hit('Space')) { this.leave(); continue; }
        go = clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
        steer = -clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
        hike = input.down('ShiftLeft') || input.down('ShiftRight') ? 1 : 0;
      }
      const off = wrap(from - b.yaw), draw = polar(off), drawing = ridden && go > 0.1;
      const far = Math.hypot(b.x - pl.pos.x, b.z - pl.pos.z);
      if (ridden || Math.abs(b.speed) > 0.02) {
        const top = go > 0 ? go * TOP * draw * (1 + 0.16 * this.hike) : go < 0 ? -1.5 : 0;
        b.speed = ease(b.speed, top, go > 0 ? 0.5 : go < 0 ? 1.1 : 0.28, dt);
        const bite = 0.35 + 0.65 * Math.min(1, Math.abs(b.speed) / 3);
        b.turn = ease(b.turn, steer * 0.95 * bite * (b.speed < -0.2 ? -1 : 1), 2.6, dt);
        b.yaw += b.turn * dt;
        const nx = b.x + Math.sin(b.yaw) * b.speed * dt, nz = b.z + Math.cos(b.yaw) * b.speed * dt;
        if (this.floats(nx, nz, b, time)) { b.x = nx; b.z = nz; }
        else {
          if (this.floats(nx, b.z, b, time)) b.x = nx; else if (this.floats(b.x, nz, b, time)) b.z = nz;
          if (Math.abs(b.speed) > 1.4) this.ctx.audio.playAt('step_sand', b.x, b.y, b.z, 0.7, 4, 30);
          b.speed *= Math.exp(-dt * 6);
        }
        const r = Math.hypot(b.x, b.z);
        if (r > 750) { b.x *= 750 / r; b.z *= 750 / r; b.speed *= 0.5; }
        T.set(b.x, 0, b.z);
        this.ctx.world.resolveColliders(T, 0.9);
        for (const o of this.boats) if (o !== b) { const dx = T.x - o.x, dz = T.z - o.z, d = Math.hypot(dx, dz); if (d < 2.2 && d > 0.01) { T.x = o.x + dx / d * 2.2; T.z = o.z + dz / d * 2.2; } }
        this.offShip(T, 1.1);
        if (T.x !== b.x || T.z !== b.z) { b.x = T.x; b.z = T.z; b.speed *= Math.exp(-dt * 3); }
      }
      if (!ridden) {
        // a boat left somewhere is back at its mooring once nobody is looking
        const gone = Math.hypot(b.x - b.spot.x, b.z - b.spot.z) > 3;
        b.away = gone && far > 110 ? b.away + dt : 0;
        if (b.away > 45) { b.x = b.spot.x; b.z = b.spot.z; b.yaw = b.spot.yaw; b.speed = b.turn = 0; b.away = 0; }
      }
      close = Math.min(close, far);
      if (far > 600 && !ridden) { b.mesh.visible = false; continue; }
      b.mesh.visible = true;
      if (ridden) this.hike = ease(this.hike, hike, 4, dt);

      const s = b.sails, lee = Math.sin(off) >= 0 ? -1 : 1;                  // the side the sail swings to (+1 = port)
      if (ridden) this.side = ease(this.side, -lee, 3.2, dt);
      const open = 0.16 + 1.12 * Math.max(0, (Math.abs(off) - 0.5) / 2.64);
      s.set.value = clamp(s.set.value + dt * (ridden ? 0.55 : -0.4), 0, 1);
      s.boom.value = ease(s.boom.value, s.set.value > 0.1 ? -lee * open * (drawing ? 1 : 1.12) : 0, 3, dt);
      s.side.value = ease(s.side.value, lee * (drawing ? 1 : 0.6), 4, dt);
      s.luff.value = ease(s.luff.value, Math.abs(off) < 0.5 ? 1 : drawing ? 0 : 0.45, 4, dt);
      b.boom.rotation.y = s.boom.value;
      b.rudder.rotation.y = clamp(-b.turn * 0.6, -0.6, 0.6);
      const press = Math.sin(Math.min(Math.abs(off), 2.4)) * Math.max(0, b.speed) / TOP;
      this.float(b, time, 1 - Math.exp(-dt * 4), -lee * press * (0.36 - 0.24 * (ridden ? this.hike : 0)) - b.turn * 0.06 * b.speed / TOP);
      if (ridden) cam.carry(b.x - ox, (b.y - oy) * 0.4, b.z - oz, wrap(b.yaw - oyaw));
      if (far < 420 || ridden) this.show(b, i);
    }
    this.hulls.visible = close < 420; this.booms.visible = close < 260; this.rudders.visible = close < 120;
  }

  private show(b: Boat, i: number): void {
    b.mesh.updateMatrixWorld();
    this.hulls.set(i, b.mesh.matrixWorld); this.booms.set(i, b.boom.matrixWorld); this.rudders.set(i, b.rudder.matrixWorld);
  }

  /** After the player has moved: sit them on the windward side, foam at the bow. */
  after(dt: number, time: number): void {
    const b = this.on, { player: pl, world: w, puffs, synth } = this.ctx;
    if (b) {
      const h = pl.character.height, k = this.side, out = this.hike * 0.42;
      b.mesh.updateMatrix();
      const yaw = -k * 1.12, back = 0.2 * h;
      T.set(k * (0.5 + out), 0.52, -0.95);
      // hips on the side bench: the chair pose has its feet at the origin and the hips behind and above them
      T.x += Math.sin(yaw) * back; T.z += Math.cos(yaw) * back; T.y -= 0.285 * h - 0.02;
      T.applyMatrix4(b.mesh.matrix);
      seat(pl, T.x, T.y, T.z, b.yaw + yaw, b.pitch - this.hike * 0.34, b.roll * 0.5);
      this.ctx.rig.boom = 1.35;
      this.wakeOf = b;
      if ((this.sprayIn -= dt * (0.5 + b.speed)) < 0 && b.speed > 2.2) {
        this.sprayIn = 0.22;
        const p = b.speed / TOP, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
        for (const s of [1, -1]) {
          const r = Math.random(), q = 1.2 + Math.random() * 0.9, x = b.x + fx * q + fz * s * 0.45, z = b.z + fz * q - fx * s * 0.45, y = w.waterAt(x, z, time);
          puffs.emit(x, (y < -1e8 ? 0 : y) + 0.05, z, fz * s * (0.8 + p) + fx * b.speed * 0.6, 0.5 + p * 1.5 * r, -fx * s * (0.8 + p) + fz * b.speed * 0.6, 0.07 + r * 0.12, 0.45, 0.35 + r * 0.35, 0.94, 0.98, 1, 0.6 * p, 1.4, 4);
        }
        if (Math.random() < 0.05) synth.swash(b.x, b.y, b.z, 0.5 + 0.5 * p);
        if (Math.random() < 0.03) synth.creak(b.x, b.y + 1, b.z, 0.9, 0.35);
      }
    }
    const o = this.wakeOf;
    if (o) {
      const fx = Math.sin(o.yaw), fz = Math.cos(o.yaw);
      this.wake.update(time, o.x - fx * 2.1, o.z - fz * 2.1, fz * 0.42, -fx * 0.42, clamp((o.speed - 0.6) / 5, 0, 0.75), (x, z) => { const h = w.waterAt(x, z, time); return h < -1e8 ? 0 : h; });
    }
  }

  private floats(x: number, z: number, b: Boat, time: number): boolean {
    const w = this.ctx.world, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    for (const d of [2.2, 0, -2.1]) {
      const px = x + fx * d, pz = z + fz * d;
      const wl = w.waterAt(px, pz, time);
      if (wl < -1e8 || Math.min(wl, 0.2) - w.surfaceAt(px, pz) < MIN_DEPTH) return false;
      // the mast does not pass under the jetty
      if (px > 35.5 && px < 39.5 && pz > 225 && pz < 309 || px > 30.8 && px < 44.2 && pz > 307.8 && pz < 314.4) return false;
    }
    return true;
  }

  /** Push a point out of the ship's side. */
  offShip(p: THREE.Vector3, r: number): boolean {
    const l = L.set(p.x, 1.2, p.z).applyMatrix4(this.ship.inverse);
    if (Math.abs(l.z) > 19.5 + r || Math.abs(l.x) > 4.8 + r) return false;
    l.y = 1.2; L2.set(l.x - Math.sign(l.x) * Math.min(Math.abs(l.x), r), l.y, clamp(l.z, -19.3, 17.5));
    if (!this.ship.covers(L2)) return false;
    const e = this.ship.matrix.elements, s = l.x >= 0 ? 1 : -1;
    p.x += e[0] * s * 0.12; p.z += e[2] * s * 0.12;
    return true;
  }

  private float(b: Boat, time: number, k: number, lean = 0): void {
    const w = this.ctx.world, at = (x: number, z: number) => { const h = w.waterAt(x, z, time); return h < -1e8 ? 0 : h; };
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const c = at(b.x, b.z), bow = at(b.x + fx * 1.8, b.z + fz * 1.8), st = at(b.x - fx * 1.8, b.z - fz * 1.8), port = at(b.x + fz * 0.8, b.z - fx * 0.8), star = at(b.x - fz * 0.8, b.z + fx * 0.8);
    b.y += ((c + bow + st) / 3 - b.y) * k;
    b.pitch += (clamp((st - bow) / 3.6, -0.22, 0.22) * 0.8 - 0.05 * Math.max(0, b.speed) / TOP - b.pitch) * k;
    b.roll += (clamp((port - star) / 1.6, -0.25, 0.25) * 0.6 + lean - b.roll) * k;
    b.mesh.position.set(b.x, b.y, b.z);
    b.mesh.quaternion.setFromEuler(E.set(b.pitch, b.yaw, b.roll, 'YXZ'));
  }

  /** knots, and the wind as seen from the boat, for the dial */
  get windRel(): number { windDir(W); return this.on ? wrap(Math.atan2(W.x, W.z) - this.on.yaw) : 0; }
}
const T = new THREE.Vector3(), L = new THREE.Vector3(), L2 = new THREE.Vector3();
