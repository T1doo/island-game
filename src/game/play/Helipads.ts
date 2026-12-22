import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { G } from '../../render/globals';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from './kit';
import { Walkup } from './walkup';

/** A landing pad (src/world/Heliport.ts): the middle of its deck, the switch box (yaw = the way its door faces), the swivel of the wind sock. */
export interface PadSpot { x: number; z: number; y: number; yaw: number; box: { x: number; z: number; yaw: number }; sock: { x: number; y: number; z: number } }

/** The lever in the box's coordinates (`padPost` in tools/blender/scenery_heliport.py), the length of its arm, how far the player stands from the box. */
const LEVER = new THREE.Vector3(0.12, 1.18, 0.1), ARM = 0.122, STAND = 0.6;
/** seconds: the hand at the knob, the lever down, all done; how far the lever turns (radians) */
const GRAB = 0.65, THROWN = 1.0, DONE = 1.55, TURN = 2.0;

interface Pad { spot: PadSpot; lever: THREE.Group; sock: THREE.Group; lamps: THREE.MeshStandardMaterial; /** set by hand: do not follow the time of day until it agrees */ by: boolean | null; /** how far the lever is down */ down: number; glow: number }

/** The lamps round the landing pads, switched by a lever or by the dusk, and the wind socks. */
export class Helipads implements Toy {
  private pads: Pad[]; private walk: Walkup;
  private work: { pad: Pad; t: number; to: boolean } | null = null;
  private p = new THREE.Vector3(); private stick = new THREE.Vector3(); private knuckles = new THREE.Vector3();

  constructor(private ctx: PlayCtx, spots: PadSpot[]) {
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.pads = spots.map((spot) => {
      const lever = ctx.models.spawn('padLever'), sock = ctx.models.spawn('windSock'), lamps = new THREE.MeshStandardMaterial({ color: 0x1c3a2a, emissive: 0x39ff9a, emissiveIntensity: 0, roughness: 0.4 });
      lever.position.copy(this.at(spot, LEVER)); lever.rotation.order = 'YXZ'; lever.rotation.y = spot.box.yaw;
      sock.position.set(spot.sock.x, spot.sock.y, spot.sock.z); sock.rotation.order = 'YXZ';
      for (const o of ctx.models.spawn('padLenses').children) {
        const glass = new THREE.Mesh((o as THREE.Mesh).geometry, lamps);
        glass.position.set(spot.x, spot.y, spot.z); glass.rotation.y = spot.yaw;
        ctx.group.add(glass);
      }
      ctx.group.add(lever, sock);
      return { spot, lever, sock, lamps, by: null, down: 0, glow: 0 };
    });
  }

  /** From the switch box's coordinates to the island's. */
  private at(s: PadSpot, v: { x: number; y: number; z: number }): THREE.Vector3 {
    const c = Math.cos(s.box.yaw), n = Math.sin(s.box.yaw);
    return this.p.set(s.box.x + c * v.x + n * v.z, s.y + v.y, s.box.z - n * v.x + c * v.z);
  }

  private lit(p: Pad): boolean { const h = this.ctx.hour(); return p.by ?? (h > 18.4 || h < 6.2); }

  offer(player: Player): Offer | null {
    if (this.work || this.walk.busy) return null;
    for (const p of this.pads) {
      const f = this.at(p.spot, { x: 0, y: 0, z: STAND });
      if (Math.hypot(player.pos.x - f.x, player.pos.z - f.z) > 0.95 || Math.abs(player.pos.y - p.spot.y) > 0.7) continue;
      const on = this.lit(p);
      return { text: on ? '关掉停机坪的灯' : '打开停机坪的灯', act: () => this.start(p, !on) };
    }
    return null;
  }

  private start(pad: Pad, to: boolean): void {
    const pl = this.ctx.player, yaw = pad.spot.box.yaw + Math.PI, f = this.at(pad.spot, { x: -0.04, y: 0, z: STAND });
    this.walk.start({ x: f.x, z: f.z, yaw }, () => {
      pl.startPose('idle', { y: pl.pos.y, yaw, duration: DONE + 0.1 });
      this.ctx.face(yaw, 0.55, 0.5);
      this.work = { pad, t: 0, to };
    });
  }

  update(dt: number, time: number): void {
    this.walk.update(dt);
    const cam = this.ctx.camera.position, w = this.work, pl = this.ctx.player;
    if (w) {
      const before = w.t; w.t += dt;
      if (before < THROWN && w.t >= THROWN) { w.pad.by = w.to; this.ctx.audio.playAt('step_wood', w.pad.spot.box.x, w.pad.spot.y + 1, w.pad.spot.box.z, 0.5, 2, 18); }
      if (w.t > DONE || pl.posing !== 'idle') { w.pad.by = w.to; this.work = null; }
    }
    for (const p of this.pads) {
      const far = Math.hypot(cam.x - p.spot.x, cam.z - p.spot.z), h = this.ctx.hour(), night = h > 18.4 || h < 6.2, on = this.lit(p);
      p.lever.visible = far < 60; p.sock.visible = far < 260;
      if (p.by === night) p.by = null;                       // by day or by night it now does what it would do by itself
      const want = w?.pad === p ? w.to : on, k = w?.pad === p ? smooth(GRAB, THROWN, w.t) : 1;
      p.down = w?.pad === p ? (want ? k : 1 - k) : on ? 1 : 0;
      p.lever.rotation.x = p.down * TURN;
      p.glow += ((on ? 2.2 : 0) - p.glow) * (1 - Math.exp(-dt * 7));
      p.lamps.emissiveIntensity = p.glow;
      const wind = G.uWind.value;
      p.sock.rotation.y = Math.atan2(wind.x, wind.z) + Math.sin(time * 0.7 + p.spot.x) * 0.18;
      p.sock.rotation.x = 0.42 - Math.min(0.42, wind.y) + Math.sin(time * 2.3 + p.spot.z) * 0.05;
      if (w?.pad === p && this.work) {
        // the right hand closes over the knob and goes down with it
        const a = p.down * TURN, weight = smooth(0.05, GRAB, w.t) * (1 - smooth(THROWN + 0.05, DONE - 0.05, w.t)), c = pl.character;
        const y = LEVER.y + ARM * Math.cos(a) * 0.9 - 0.066 * Math.sin(a), z = LEVER.z + ARM * Math.sin(a) * 0.9 + 0.066 * Math.cos(a);
        const n = Math.sin(p.spot.box.yaw), s = Math.cos(p.spot.box.yaw);
        this.stick.set(-s, 0, n); this.knuckles.set(-n, 0.25, -s).normalize();
        c.reach('R', this.at(p.spot, { x: LEVER.x, y, z }), { stick: this.stick, knuckles: this.knuckles, weight });
        c.fingers('R', 1, weight);
      }
    }
  }
}
