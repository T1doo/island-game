import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { ParasolSpot, RestSpot } from '../../world/Beaches';
import type { PlayCtx } from '../play/kit';
import { Flock, pose, type BeachToy, type Near } from './kit';

const M = new THREE.Matrix4();
const CROWN = 2.62;                    // height on the pole that the canopy hangs from

/** Every place to sit or lie on the beaches. */
export class Rests implements BeachToy {
  constructor(private spots: RestSpot[]) {}

  near(player: Player): Near | null {
    const p = player.pos;
    let best: Near | null = null;
    for (const r of this.spots) {
      const d = Math.hypot(r.x - p.x, r.z - p.z);
      if (d > r.r || (best && d >= best.d) || p.y < r.y - 1.75 || p.y > r.y + 0.5) continue;
      best = { d, text: r.text, act: () => (r.pose === 'chair' ? player.sitOn(r.x, r.z, r.y, r.yaw) : player.startPose(r.pose, { x: r.x, z: r.z, y: r.y, yaw: r.yaw })) };
    }
    return best;
  }

  update(): void { /* nothing moves here */ }
}

/** Beach parasols that open and close, from beside the pole or from the lounger underneath. */
export class Parasols implements BeachToy {
  private open: Flock; private shut: Flock;
  private state: { s: number; want: number }[];

  constructor(private ctx: PlayCtx, private spots: ParasolSpot[]) {
    this.open = new Flock(ctx, 'parasolOpen', spots, (i) => spots[i].tint, 280);
    this.shut = new Flock(ctx, 'parasolShut', spots, (i) => spots[i].tint, 280);
    this.state = spots.map((s) => ({ s: s.open ? 1 : 0, want: s.open ? 1 : 0 }));
    spots.forEach((_, i) => this.draw(i));
  }

  private draw(i: number): void {
    const p = this.spots[i], s = this.state[i].s;
    if (s < 0.04) { this.open.hide(i); this.shut.set(i, pose(M, p.x, p.y, p.z, p.yaw)); return; }
    this.shut.hide(i);
    // the ribs swing up: narrow and long at first, then wide and flat
    const wide = 0.14 + 0.86 * s, tall = 1 + 1.1 * (1 - s);
    this.open.set(i, pose(M, p.x, p.y + CROWN * (1 - tall), p.z, p.yaw, 0, 0, wide, tall, wide));
  }

  private at(player: Player, reach: number): number {
    const p = player.pos;
    let best = -1, bd = reach;
    this.spots.forEach((s, i) => { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd && Math.abs(p.y - s.y) < 1.2) { bd = d; best = i; } });
    return best;
  }

  private toggle(i: number): void {
    const s = this.state[i], p = this.spots[i];
    s.want = s.want ? 0 : 1;
    this.ctx.audio.playAt('canvas', p.x, p.y + 2, p.z, 0.45, 4, 30, 1.2);
    this.ctx.synth.creak(p.x, p.y + 1.4, p.z, 1.6, 0.6);
  }

  near(player: Player): Near | null {
    const i = this.at(player, 1.15);
    if (i < 0) return null;
    const s = this.spots[i];
    return { d: 1.25 * Math.hypot(s.x - player.pos.x, s.z - player.pos.z), text: this.state[i].want ? '收起遮阳伞' : '撑开遮阳伞', at: { x: s.x, y: s.y + 1.25, z: s.z }, knob: true, act: () => { player.gesture('interact', 0.9); this.toggle(i); } };
  }

  overlay(offer: (text: string, fn: () => void) => void): void {
    const pl = this.ctx.player, how = pl.posing;
    if (pl.poseLock || (how !== 'lounge' && how !== 'lie' && how !== 'sit')) return;
    const i = this.at(pl, 2.2);
    if (i >= 0) offer(this.state[i].want ? '收起遮阳伞，晒太阳' : '撑开遮阳伞', () => this.toggle(i));
  }

  update(dt: number): void {
    const cam = this.ctx.camera.position;
    this.open.cull(cam); this.shut.cull(cam);
    this.state.forEach((s, i) => {
      if (s.s === s.want) return;
      s.s = s.want > s.s ? Math.min(s.want, s.s + dt * 1.5) : Math.max(s.want, s.s - dt * 1.5);
      if (s.s === 1) this.ctx.audio.playAt('click', this.spots[i].x, this.spots[i].y + 2, this.spots[i].z, 0.5, 4, 30);
      this.draw(i);
    });
  }
}
