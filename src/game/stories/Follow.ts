import * as THREE from 'three';
import type { Npc } from '../npc/Npc';
import type { StoryCtx } from './kit';

interface Crumb { x: number; y: number; z: number; /** metres walked up to here */ s: number }
interface One { n: Npc; /** metres behind the player */ gap: number; side: number; at: number; /** how long they have been cut off */ lost: number; /** a way of their own */ path: THREE.Vector3[] | null }

const STEP = 0.35, MOST = 420, TOP = 5.4, V = new THREE.Vector3();
const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** Residents who go along with the player, one behind the other in the player's own footsteps: so they get through wherever the player does. */
export class Follow {
  private list: One[] = [];
  private crumbs: Crumb[] = []; private first = 0;
  constructor(private ctx: StoryCtx) {}

  get on(): boolean { return this.list.length > 0; }

  start(who: [Npc, number][]): void {
    this.crumbs = []; this.first = 0;
    this.list = who.map(([n, gap], i) => ({ n, gap, side: i % 2 ? 0.22 : -0.22, at: 0, lost: 0, path: null }));
    for (const o of this.list) o.n.lead(true);
    this.drop();
  }
  stop(): void { for (const o of this.list) o.n.lead(false); this.list = []; }
  /** Ahead on their own, by these places. */
  ahead(n: Npc, path: THREE.Vector3[]): void { const o = this.list.find((q) => q.n === n); if (o) o.path = path; }
  /** Has everybody who went ahead arrived? */
  get there(): boolean { return this.list.every((o) => o.path !== null && !o.path.length); }
  /** How far off the last of them is. */
  get behind(): number { const p = this.ctx.player.pos; return Math.max(...this.list.map((o) => o.n.pos.distanceTo(p))); }

  private drop(): void {
    const p = this.ctx.player.pos, last = this.crumbs[this.crumbs.length - 1], d = last ? Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) : 0;
    if (last && d < STEP) return;
    if (d > 6) { this.first += this.crumbs.length; this.crumbs = []; }          // carried off somewhere: a new trail begins
    this.crumbs.push({ x: p.x, y: p.y, z: p.z, s: (last?.s ?? 0) + d });
    if (this.crumbs.length > MOST) { this.crumbs.shift(); this.first++; }
  }

  update(dt: number): void {
    if (!this.on) return;
    const pl = this.ctx.player, me = pl.pos;
    if (pl.state !== 'ride' && pl.state !== 'fly') this.drop();
    const end = this.crumbs[this.crumbs.length - 1];
    for (const o of this.list) {
      const { n } = o, p = n.pos, led = n.led;
      if (!led) continue;
      let goal: { x: number; y: number; z: number } | null = null, pace = 0, side = 0;
      if (o.path) {
        while (o.path.length && Math.hypot(o.path[0].x - p.x, o.path[0].z - p.z) < 0.25) o.path.shift();
        goal = o.path[0] ?? null; pace = 3.1;
      } else {
        // the newest footstep within reach: so nobody walks a loop the player has made
        let i = this.crumbs.length - 1;
        for (; i >= 0; i--) { const c = this.crumbs[i]; if (Math.abs(c.y - p.y) < 1 && Math.hypot(c.x - p.x, c.z - p.z) < 0.7) break; }
        if (i >= 0) o.at = this.first + i; else i = Math.max(0, o.at - this.first);
        const c = this.crumbs[i], off = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z), gap = end.s - c.s + off, near = p.distanceTo(me);
        if (off > 5) {          // cut off: be there again as soon as nobody can see it
          o.lost += dt;
          const back = this.crumbs.find((q) => end.s - q.s < o.gap + 2.5);
          if (back && end.s > o.gap && (o.lost > 5 || (!this.ctx.npcs.sees(p, 1) || near > 30) && !this.ctx.npcs.sees(back, 1))) { p.set(back.x, back.y, back.z); o.lost = 0; }
          led.pace = 0;
          continue;
        }
        o.lost = 0;
        if (gap > o.gap && near > Math.min(o.gap, 1.6) * 0.8) { goal = this.crumbs[Math.min(this.crumbs.length - 1, i + 2)]; pace = Math.min(TOP, 0.5 + (gap - o.gap) * 1.5); side = o.side; }
      }
      led.pace += ((goal ? pace : 0) - led.pace) * (1 - Math.exp(-dt * 6));
      if (!goal) {
        if (led.pace < 0.1) led.pace = 0;
        if (Math.hypot(me.x - p.x, me.z - p.z) > 0.4 && !o.path) n.yaw = turn(n.yaw, Math.atan2(me.x - p.x, me.z - p.z), 1 - Math.exp(-dt * 4));
        continue;
      }
      V.set(goal.x - p.x, 0, goal.z - p.z);
      const dir = Math.atan2(V.x, V.z);
      V.x += Math.cos(dir) * side; V.z -= Math.sin(dir) * side;
      const left = V.length(), move = Math.min(left, led.pace * dt);
      if (left > 1e-3) {
        const x = p.x + V.x / left * move, z = p.z + V.z / left * move;
        if (side && this.ctx.world.blocked(x, z, 0.2, p.y)) { p.x += Math.sin(dir) * move; p.z += Math.cos(dir) * move; } else { p.x = x; p.z = z; }
        n.yaw = turn(n.yaw, dir, 1 - Math.exp(-dt * 8));
      }
      // on the ground; where the player leapt or climbed, along that way
      const g = this.ctx.world.groundAt(p.x, p.z, Math.max(p.y, Math.min(goal.y, p.y + 0.8)) + 0.2), y = Math.abs(g - goal.y) > 1.1 ? p.y + (goal.y - p.y) * Math.min(1, move / Math.max(left, 0.05)) : g;
      p.y += (y - p.y) * (1 - Math.exp(-dt * 12));
    }
  }
}
