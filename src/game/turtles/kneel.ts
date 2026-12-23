import * as THREE from 'three';
import type { Guide } from '../../player/Touch';
import type { PlayCtx } from '../play/kit';
import { Walkup } from '../play/walkup';

/** Work done on the knees: `run` is called every frame with the seconds since the knees are down (and those of the last frame), `done` at the end or when something else takes the player away. */
export interface Work {
  /** what the work is about */
  at: { x: number; y: number; z: number };
  /** may be changed while it goes on, up to `most` */
  seconds: number;
  most?: number;
  hands: { R?: Guide; L?: Guide };
  hint?: string;
  run?: (t: number, was: number, dt: number) => void;
  done?: (finished: boolean) => void;
  /** how far before it the knees go down (further off in first person, where the eyes are) */
  far?: number;
  /** first person: how far down the eyes may turn (Touch's `steep`) */
  steep?: number;
  /** which way to face; left out: from where the player comes */
  yaw?: number;
  /** when the hands are in place this frame: the moment to put into them what they hold */
  held?: () => void;
  /** how far one bends over it: seen from outside, and with one's own eyes */
  bow?: [number, number];
  /** what one's own eyes are on, if not what the work is about */
  eyes?: THREE.Vector3;
}

/** What the way the player kneels means for the hands: ahead, and to their left. */
export const AHEAD = new THREE.Vector3(), LEFT = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** The last steps to something on the ground, down on the knees, both hands at work, and up again. */
export class Knees {
  private walk: Walkup;
  private work: Work | null = null;
  private t = 0;

  constructor(private ctx: PlayCtx) { this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); }

  get busy(): boolean { return this.walk.busy || !!this.work; }
  get down(): boolean { return !!this.work; }
  get hint(): string { return this.work?.hint ?? ''; }

  start(w: Work): void {
    const pl = this.ctx.player, own = pl.character.headless, far = (w.far ?? 0.62) + (own ? 0.16 : 0), yaw = w.yaw ?? Math.atan2(w.at.x - pl.pos.x, w.at.z - pl.pos.z), x = w.at.x - Math.sin(yaw) * far, z = w.at.z - Math.cos(yaw) * far;
    this.walk.start({ x, z, yaw, y: this.ctx.world.terrainAt(x, z) }, () => {
      pl.startPose('kneel', { yaw, lock: true });
      if (pl.state !== 'pose') { w.done?.(false); return; }
      this.work = w; this.t = 0;
      AHEAD.set(Math.sin(yaw), 0, Math.cos(yaw)); LEFT.set(Math.cos(yaw), 0, -Math.sin(yaw));
      this.ctx.face(yaw, own ? 1 : 0.5, 0.8);
      const over = (g?: Guide): Guide | undefined => g && ((t, c) => (this.work === w && t < w.seconds - 0.25 ? g(t, c) : false));
      pl.touch.start({ seconds: Math.max(w.seconds, w.most ?? 0), bow: w.bow?.[own ? 1 : 0] ?? (own ? 0.8 : 0.95), back: own ? -0.5 : 0, eyes: w.eyes ?? new THREE.Vector3(w.at.x, w.at.y + 0.1, w.at.z), R: over(w.hands.R), L: over(w.hands.L), held: w.held, steep: w.steep });
    });
  }

  update(dt: number): void {
    this.walk.update(dt);
    const w = this.work, pl = this.ctx.player;
    if (!w) return;
    if (pl.state !== 'pose') { this.work = null; pl.touch.stop(); w.done?.(false); return; }
    const was = this.t;
    this.t += dt;
    w.run?.(this.t, was, dt);
    if (this.t >= w.seconds) { this.work = null; pl.endPose(pl.pos.x, pl.pos.z); w.done?.(true); }
  }
}
