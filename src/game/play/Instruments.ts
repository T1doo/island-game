import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

export interface BellSpot { x: number; y: number; z: number; yaw: number }
interface Bell extends BellSpot { body: THREE.Group; log: THREE.Group; t: number; struck: boolean; sway: number; swaySpeed: number; rings: number }
/** A ship's bell on its hook at (x, y, z), rung by hand from the floor below it. */
export interface DeckBellSpot { x: number; y: number; z: number; floor: number }
interface DeckBell extends DeckBellSpot { body: THREE.Group; clapper: THREE.Group; t: number; strokes: number; sway: number; speed: number }
export interface DrumSpot { x: number; z: number; yaw: number }
interface DrumSet extends DrumSpot { y: number; mesh: THREE.Group; kick: number }

/** Where the bell hangs and where its striking log is tied, in the bell house's own space (see scenery_play.py). */
const BELL_X = -0.45, LOG_X = 1.25, BEAM = 3.25, PULL = 2.55;
/** Grooves for the drums: [beat, drum (0 low, 1 high, 2 slap)], sixteen steps to the bar. */
const GROOVES: [number, number][][] = [
  [[0, 0], [3, 1], [4, 2], [6, 0], [8, 0], [10, 1], [11, 1], [12, 2], [14, 1], [16, 0], [19, 1], [20, 2], [22, 0], [24, 0], [26, 2], [27, 1], [28, 2], [30, 1], [31, 1]],
  [[0, 0], [2, 1], [3, 1], [4, 2], [6, 1], [8, 0], [9, 0], [10, 1], [12, 2], [14, 1], [15, 1], [16, 0], [18, 1], [19, 1], [20, 2], [22, 1], [24, 0], [25, 0], [26, 1], [28, 2], [29, 2], [30, 2], [31, 2]],
  [[0, 0], [4, 1], [6, 1], [8, 2], [12, 0], [14, 0], [16, 0], [20, 1], [22, 1], [24, 2], [26, 1], [28, 0], [30, 2]],
];
const STEP = 0.125;

/**
 * The bronze bell (pull the log back and let it swing: the note carries across the island) and the hand drums of the
 * beach (each E plays a different groove).
 */
export class Instruments implements Toy {
  private bells: Bell[] = [];
  private deckBells: DeckBell[] = [];
  private drums: DrumSet[] = [];
  private playing: { set: DrumSet; groove: [number, number][]; t: number; next: number } | null = null;
  private grooveNo = 0;

  constructor(private ctx: PlayCtx, bells: BellSpot[], drums: DrumSpot[], deckBells: DeckBellSpot[] = []) {
    for (const b of deckBells) {
      const body = ctx.models.spawn('deckBell'), clapper = ctx.models.spawn('deckClapper');
      body.position.set(b.x, b.y, b.z); clapper.position.copy(body.position);
      ctx.group.add(body, clapper);
      this.deckBells.push({ ...b, body, clapper, t: -1, strokes: 0, sway: 0, speed: 0 });
    }
    for (const b of bells) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const body = ctx.models.spawn('bellBody'), log = ctx.models.spawn('bellLog');
      body.position.set(b.x + BELL_X * c, b.y + BEAM, b.z - BELL_X * s);
      log.position.set(b.x + LOG_X * c, b.y + BEAM, b.z - LOG_X * s);
      body.rotation.y = b.yaw; log.rotation.y = b.yaw;
      ctx.group.add(body, log);
      this.bells.push({ ...b, body, log, t: -1, struck: false, sway: 0, swaySpeed: 0, rings: 0 });
    }
    for (const d of drums) {
      const mesh = ctx.models.spawn('drums'), y = ctx.world.terrainAt(d.x, d.z);
      mesh.position.set(d.x, y, d.z); mesh.rotation.y = d.yaw;
      ctx.group.add(mesh);
      ctx.world.addCollider(d.x, d.z, 0.55);
      this.drums.push({ ...d, y, mesh, kick: 0 });
    }
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const b of this.bells) {
      // stand at the pull rope, on the far end of the log from the bell
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), rx = b.x + PULL * c, rz = b.z - PULL * s;
      if (Math.hypot(rx - p.x, rz - p.z) > 1.7 || Math.abs(p.y - b.y) > 1.6 || b.t >= 0) continue;
      return {
        text: '撞钟', act: () => {
          player.startPose('push', { yaw: Math.atan2(b.x - p.x, b.z - p.z), duration: 1.5 });
          b.t = 0; b.struck = false;
        },
      };
    }
    for (const b of this.deckBells) {
      if (Math.hypot(b.x - p.x, b.z - p.z) > 1.3 || Math.abs(p.y - b.floor) > 1 || b.t >= 0) continue;
      return { text: '敲响铜钟', act: () => { player.startPose('interact', { yaw: Math.atan2(b.x - p.x, b.z - p.z), duration: 1.1 }); b.t = 0; b.strokes = 0; } };
    }
    for (const d of this.drums) {
      const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw), sx = d.x - fx * 0.75, sz = d.z - fz * 0.75;      // the player stands behind the drums
      if (Math.hypot(d.x - p.x, d.z - p.z) > 1.9 || Math.abs(p.y - d.y) > 1.3) continue;
      if (this.playing?.set === d) continue;
      return {
        text: '打手鼓', act: () => {
          const groove = GROOVES[this.grooveNo++ % GROOVES.length];
          player.startPose('interact', { x: sx, z: sz, yaw: d.yaw, duration: 32 * STEP + 0.2 });
          this.playing = { set: d, groove, t: -0.25, next: 0 };
        },
      };
    }
    return null;
  }

  update(dt: number): void {
    const synth = this.ctx.synth;
    for (const b of this.bells) {
      if (b.t >= 0) {
        b.t += dt;
        // the log is drawn back, flies into the bell, bounces off and comes to rest
        const t = b.t;
        let a: number;
        if (t < 0.55) a = 0.38 * Math.sin((t / 0.55) * Math.PI / 2);
        else if (t < 0.83) a = 0.38 - (0.38 + 0.42) * ((t - 0.55) / 0.28) ** 2;
        else a = -0.42 * Math.exp(-(t - 0.83) * 2.2) * Math.cos((t - 0.83) * 5.2);
        b.log.rotation.set(0, b.yaw, a, 'YXZ');
        if (!b.struck && t >= 0.83) {
          b.struck = true; b.swaySpeed = 0.85; b.rings++;
          synth.bell(b.x, b.y + 2, b.z);
          if (b.rings === 1) this.ctx.notify('钟声传遍了整座岛');
        }
        if (t > 4.2) { b.t = -1; b.log.rotation.set(0, b.yaw, 0, 'YXZ'); }
      }
      if (b.sway !== 0 || b.swaySpeed !== 0) {
        b.swaySpeed += (-9 * b.sway - 0.9 * b.swaySpeed) * dt; b.sway += b.swaySpeed * dt;
        if (Math.abs(b.sway) < 1e-4 && Math.abs(b.swaySpeed) < 1e-3) { b.sway = 0; b.swaySpeed = 0; }
        b.body.rotation.set(0, b.yaw, -b.sway * 0.09, 'YXZ');
      }
    }
    for (const b of this.deckBells) {
      if (b.t >= 0) {
        b.t += dt;
        if (b.strokes < 2 && b.t > 0.35 + b.strokes * 0.32) { b.strokes++; b.speed += b.strokes === 1 ? 3.2 : -3.8; synth.bell(b.x, b.y, b.z, 4.4, 0.55); }
        if (b.t > 1.6) b.t = -1;
      }
      if (b.sway === 0 && b.speed === 0) continue;
      b.speed += (-26 * b.sway - 1.1 * b.speed) * dt; b.sway += b.speed * dt;
      if (Math.abs(b.sway) < 1e-3 && Math.abs(b.speed) < 1e-2) { b.sway = 0; b.speed = 0; }
      b.body.rotation.x = b.sway * 0.5; b.clapper.rotation.x = b.sway;
    }
    const pl = this.playing;
    if (pl) {
      const d = pl.set;
      if (this.ctx.player.state !== 'pose') { this.playing = null; d.mesh.position.y = d.y; return; }
      pl.t += dt;
      while (pl.next < pl.groove.length && pl.groove[pl.next][0] * STEP <= pl.t) {
        const [, tone] = pl.groove[pl.next++];
        synth.drum(d.x, d.y + 1, d.z, tone, 0.8 + Math.random() * 0.2);
        d.kick = 1;
      }
      d.kick = Math.max(0, d.kick - dt * 9);
      d.mesh.position.y = d.y - d.kick * 0.012;
      if (pl.t > 32 * STEP + 0.1) { this.playing = null; this.ctx.notify('再按一次换个节奏'); }
    }
  }
}
