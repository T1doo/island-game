import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from './kit';

/** A tent with a camp bed inside; `y`: the ground its floor is laid from. */
export interface TentSpot { x: number; y: number; z: number; yaw: number }

/** In the tent's own space (tools/blender/scenery_camp.py): the middle of the bed, its top, and where one stands up again. */
const BED = { x: -0.88, z: -0.45, top: 0.62 }, FLOOR = 0.16, UP = { x: 0.15, z: 0.1 };
const MORNING = 6.6, EVENING = 18.1, HOURS = 2.4;

/** Camp beds: lie down and sleep until morning, or doze a hot day away until evening. The sky turns while one sleeps. */
export class Naps implements Toy {
  private in: TentSpot | null = null;
  private slept = 0;
  private left = 0;

  constructor(private ctx: PlayCtx, private tents: TentSpot[]) {}

  get busy(): boolean { return !!this.in; }

  private at(t: TentSpot, x: number, z: number): [number, number] {
    const c = Math.cos(t.yaw), s = Math.sin(t.yaw);
    return [t.x + c * x + s * z, t.z - s * x + c * z];
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const t of this.tents) {
      const [x, z] = this.at(t, BED.x + 0.35, BED.z);
      if (Math.hypot(x - p.x, z - p.z) > 1.15 || Math.abs(t.y + FLOOR - p.y) > 0.6) continue;
      const h = this.ctx.hour(), night = h >= 16.5 || h < MORNING - 0.3;
      return { text: night ? '在行军床上睡到天亮' : '在行军床上睡到傍晚', act: () => {
        const [bx, bz] = this.at(t, BED.x, BED.z);
        player.startPose('lie', { x: bx, z: bz, y: t.y + BED.top, yaw: t.yaw, lock: true });
        if (player.state !== 'pose') return;
        this.in = t; this.slept = 0; this.left = ((night ? MORNING : EVENING) - h + 24) % 24;
      } };
    }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.in) return;
    hint(this.left > 0 ? '睡得正香 · 按 E 提前起床' : '该起床了');
    offer('起床', () => this.rise());
  }

  private rise(): void {
    const t = this.in;
    if (!t) return;
    this.in = null;
    const [x, z] = this.at(t, UP.x, UP.z);
    this.ctx.player.endPose(x, z, t.y + FLOOR);
  }

  update(dt: number, _time: number, input: Input | null): void {
    if (!this.in) return;
    const pl = this.ctx.player;
    if (pl.state !== 'pose' || !pl.poseLock) { this.in = null; return; }        // taken away by something else
    if (input?.hit('Space')) { this.rise(); return; }
    this.slept += dt;
    const step = Math.min(this.left, dt * HOURS * smooth(1.2, 2.6, this.slept) * (0.25 + 0.75 * smooth(0, 1.5, this.left)));
    this.ctx.hurry(step);
    if ((this.left -= step) < 0.02) {
      this.rise();
      this.ctx.notify(this.ctx.hour() < 12 ? '天亮了，睡了个好觉' : '太阳快下山了，出去看晚霞吧');
    }
  }
}
