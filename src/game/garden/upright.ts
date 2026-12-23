import * as THREE from 'three';
import type { Guide } from '../../player/Touch';
import type { PlayCtx } from '../play/kit';
import { Walkup } from '../play/walkup';

/** Work done standing: `run` is called every frame with the seconds since it began (and those of the last frame), `held` once the arms are placed, `done` at the end or when something else takes the player away. */
export interface Stint {
  stand: { x: number; z: number; yaw: number; y: number };
  seconds: number;
  hands: { R?: Guide; L?: Guide };
  eyes: THREE.Vector3;
  bow?: number;
  hint?: string;
  run?: (t: number, was: number, dt: number) => void;
  held?: (t: number) => void;
  done?: (finished: boolean) => void;
}

/** The way someone looks who faces `yaw`, and what is to their left. */
export const ahead = (yaw: number, out: THREE.Vector3): THREE.Vector3 => out.set(Math.sin(yaw), 0, Math.cos(yaw));
export const left = (yaw: number, out: THREE.Vector3): THREE.Vector3 => out.set(Math.cos(yaw), 0, -Math.sin(yaw));

/** The last steps to a place to work at, and the work itself, on one's feet (the counterpart of `Knees`). */
export class Upright {
  private walk: Walkup; private work: Stint | null = null; private t = 0;
  constructor(private ctx: PlayCtx) { this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); }
  get busy(): boolean { return this.walk.busy || !!this.work; }
  get hint(): string { return this.work?.hint ?? ''; }

  start(w: Stint): void {
    const pl = this.ctx.player;
    this.walk.start(w.stand, () => {
      pl.startPose('idle', { yaw: w.stand.yaw, lock: true });
      if (pl.state !== 'pose') { w.done?.(false); return; }
      this.work = w; this.t = 0;
      const own = pl.character.headless, over = (g?: Guide): Guide | undefined => g && ((t, c) => (this.work === w && t < w.seconds - 0.25 ? g(t, c) : false));
      this.ctx.face(w.stand.yaw, own ? 0.6 : 0.35, 0.8);
      pl.touch.start({ seconds: w.seconds, bow: w.bow ?? (own ? 0.35 : 0.6), eyes: w.eyes, R: over(w.hands.R), L: over(w.hands.L), held: () => { if (this.work === w) w.held?.(this.t); } });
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
