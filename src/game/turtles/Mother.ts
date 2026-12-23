import { DIG, into, out, SHORE, YAW } from '../../world/turtles/plan';
import { smooth, type PlayCtx } from '../play/kit';
import { MOTHER, type Grown } from './Grown';
import { Pit } from './Pit';
import type { Tracks } from './Tracks';

const SIZE = 1.18, PACE = 0.34, DIGS = 15, LAYS = 40, COVERS = 13, WIDE = 1.75;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const dark = (h: number): boolean => h >= 19.3 || h < 4.4;

type Doing = 'none' | 'up' | 'dig' | 'lay' | 'cover' | 'turn' | 'down';

/**
 * A mother turtle. After dark she rows up the beach, digs a hole with her hind flippers, lays, covers it and goes back to the
 * sea. A lit lantern or somebody running past makes her stop and look until it is quiet again.
 */
export class Mother {
  doing: Doing = 'none';
  x = 0; z = 0; yaw = YAW + Math.PI;
  /** the eggs have been taken out of the hole */
  taken = false;
  private t = 0; private stroke = 0; private row = 0; private dig = 0; private head = 0; private goal = { x: 0, z: 0 }; private trod = 0; private wary = 0; private told = 0; private pause = 0; private next = 2; private spot = 0; private breath = 0; private puff = 3;

  /** the hole she digs */
  readonly pit = new Pit(0.7); private dug = 0; private place = { x: 0, y: 0, z: 0 };

  constructor(private ctx: PlayCtx, private grown: Grown, private tracks: Tracks, private light: () => boolean) {}

  /** Just behind her, where the hole is. */
  get hole(): { x: number; y: number; z: number } { const x = this.x - Math.sin(this.yaw) * 0.72 * SIZE, z = this.z - Math.cos(this.yaw) * 0.72 * SIZE; return { x, y: this.ctx.world.terrainAt(x, z), z }; }
  get laying(): boolean { return this.doing === 'lay'; }

  /** Out of the surf towards a place above the tide. */
  come(near = SHORE - 0.5): void {
    const spots = [0.42, 0.78, 0.14, 0.6, 0.28], f = spots[this.spot++ % spots.length], u = DIG.u0 + (DIG.u1 - DIG.u0) * f, w = DIG.w0 + (DIG.w1 - DIG.w0) * ((f * 7) % 1);
    const [gx, gz] = out(u, w), [x, z] = out(u + 2.2, near);
    this.goal = { x: gx, z: gz }; this.x = x; this.z = z; this.yaw = Math.atan2(gx - x, gz - z);
    this.go('up'); this.taken = false; this.told = 0;
  }
  private go(d: Doing): void { this.doing = d; this.t = 0; }

  private open(dt: number): void {
    const to = this.doing === 'dig' ? Math.min(1, this.t / DIGS * 1.2) : this.doing === 'lay' ? 1 : this.doing === 'cover' ? 1 - smooth(0.15, 0.95, this.t / COVERS) : 0;
    if (this.doing === 'dig') this.place = this.hole;
    this.dug += (to - this.dug) * Math.min(1, dt * 3);
    this.pit.at(this.place.x, this.place.y, this.place.z, this.dug);
  }

  private crawl(dt: number, x: number, z: number, pace: number): number {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz);
    this.yaw += wrap(Math.atan2(dx, dz) + 0.1 * Math.sin(this.t * 0.35) - this.yaw) * Math.min(1, dt * 0.8);
    // four or five strokes, then a breather
    this.breath += dt;
    const rest = this.breath % 9 > 7 || this.wary > 0;
    this.row += ((rest ? 0 : 1) - this.row) * (1 - Math.exp(-dt * 3));
    this.stroke += dt * 2.9 * (0.15 + 0.85 * this.row);
    const v = pace * 2.2 * Math.max(0, -Math.cos(this.stroke)) * this.row * dt;
    this.x += Math.sin(this.yaw) * v; this.z += Math.cos(this.yaw) * v;
    this.trod += v;
    if (this.trod > 0.42) {
      this.trod = 0;
      const y = this.ctx.world.terrainAt(this.x, this.z);
      this.tracks.add(this.x - Math.sin(this.yaw) * 0.25, this.z - Math.cos(this.yaw) * 0.25, this.yaw, WIDE, 0.5);
      this.ctx.audio.playAt(y > 0.15 ? 'step_sand' : 'step_water', this.x, y, this.z, 0.4, 3, 24, 0.62);
    }
    return d;
  }

  update(dt: number, time: number): void {
    const { player: pl, camera, world, hour, audio, notify } = this.ctx, [u, w] = into(pl.pos.x, pl.pos.z), here = u > -70 && u < 80 && w > -45 && w < 70;
    this.open(dt);
    if (this.doing === 'none') {
      this.grown.hide(MOTHER);
      if (!here || !dark(hour())) { this.next = Math.min(this.next, 2); return; }
      if ((this.next -= dt) < 0) this.come();
      return;
    }
    if (!here && Math.hypot(camera.position.x - this.x, camera.position.z - this.z) > 90) { this.doing = 'none'; this.next = 2; return; }
    this.t += dt;
    const d = Math.hypot(pl.pos.x - this.x, pl.pos.z - this.z), scared = (this.light() && d < 11) || (pl.speed > 4.4 && d < 5);
    if (this.doing === 'up' || this.doing === 'down') {
      if (scared) {
        if (!this.wary && this.doing === 'up' && !this.told) { this.told = 1; notify(this.light() ? '她停下来，抬头望着灯光。把灯收起来，她才敢往上走' : '她吓了一跳，停住了。在她旁边要慢慢走'); }
        this.wary = 3.5;
      } else this.wary = Math.max(0, this.wary - dt);
    }
    let lift = this.wary > 0 ? 1 : 0.18 * Math.sin(this.t * 0.8);
    const y = () => world.terrainAt(this.x, this.z);
    let digging = 0, sink = 0;
    switch (this.doing) {
      case 'up': if (this.crawl(dt, this.goal.x, this.goal.z, PACE) < 0.35) { this.go('dig'); if (d < 25) notify('海龟妈妈用后腿刨沙坑了'); } break;
      case 'dig':
        digging = 1; this.stroke += dt * 2.6; this.row *= 1 - Math.min(1, dt * 3);
        if (Math.sin(this.stroke) > 0.92 && (this.pause -= dt) < 0) { this.pause = 0.8; const h = this.hole; audio.playAt('step_sand', h.x, h.y, h.z, 0.5, 3, 24, 0.7); }
        if (this.t > DIGS) { this.go('lay'); if (d < 25) notify('她开始下蛋了。拿着竹盘，轻轻走到她身后，可以把蛋接到孵化场去'); }
        break;
      case 'lay':
        digging = 0.45; this.stroke += (Math.PI * 1.5 - (this.stroke % (Math.PI * 2))) * Math.min(1, dt * 2); lift = 0.12 + 0.2 * Math.max(0, Math.sin(this.t * 1.1));
        if (this.t > LAYS && this.pause <= 0) this.go('cover');
        break;
      case 'cover':
        digging = 0.75; this.stroke += dt * 3.4;
        if (Math.sin(this.stroke) > 0.92 && (this.pause -= dt) < 0) { this.pause = 0.7; const h = this.hole; audio.playAt('step_sand', h.x, h.y, h.z, 0.55, 3, 24, 0.6); }
        if (this.t > COVERS) { this.go('turn'); this.pause = 0; if (d < 25) notify(this.taken ? '她把沙坑填平，转身回海里去了' : '她把蛋埋好，转身回海里去了'); }
        break;
      case 'turn':
        this.row += (0.8 - this.row) * Math.min(1, dt * 3); this.stroke += dt * 2.9; this.yaw += dt * 0.42;
        if (Math.abs(wrap(YAW - this.yaw)) < 0.12) this.go('down');
        break;
      case 'down': {
        const [ex, ez] = out(into(this.x, this.z)[0] - 0.02, SHORE + 12);
        this.crawl(dt, ex, ez, PACE * 1.15);
        const sea = world.waterAt(this.x, this.z, time), deep = sea - y();
        if (deep > 0.3) { this.wary = 0; const v = 0.75 * smooth(0.3, 0.9, deep) * dt; this.x += Math.sin(this.yaw) * v; this.z += Math.cos(this.yaw) * v; }
        if (deep > 1.7) { this.doing = 'none'; this.next = 35; this.grown.hide(MOTHER); return; }
        break;
      }
    }
    if ((this.puff -= dt) < 0) { this.puff = 6 + Math.random() * 5; if (this.row < 0.5) audio.playAt('whoosh', this.x, y() + 0.3, this.z, 0.09, 2, 14, 0.55); }        // she breathes out
    this.dig += (digging - this.dig) * (1 - Math.exp(-dt * 2.5)); this.head += (lift - this.head) * (1 - Math.exp(-dt * 2.5));
    if (this.dig > 0.02) sink = 0.05 * this.dig;
    const sea = world.waterAt(this.x, this.z, time), ground = y(), float = Math.max(ground, Math.min(sea - 0.22 * SIZE, ground + 1.2));
    this.grown.lay(MOTHER, { x: this.x, y: float - sink, z: this.z, yaw: this.yaw, size: SIZE, stroke: this.stroke, row: this.row, dig: this.dig, head: this.head, pitch: -0.03 * this.row * Math.max(0, -Math.cos(this.stroke)) - 0.05 * this.dig, roll: 0.03 * Math.sin(this.stroke) * this.row, slope: true });
    this.push();
  }

  /** Nobody walks through her. */
  private push(): void {
    const pl = this.ctx.player, p = pl.pos;
    if (pl.state !== 'ground' || p.y > this.ctx.world.terrainAt(this.x, this.z) + 0.9) return;
    for (const [f, r] of [[0.28, 0.62], [-0.24, 0.62]]) {
      const cx = this.x + Math.sin(this.yaw) * f, cz = this.z + Math.cos(this.yaw) * f, dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz) || 1e-4;
      if (d < r) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
    }
  }
  /** Somebody is taking the eggs: she waits. */
  hold(on: boolean): void { this.pause = on ? 1 : 0; }
}
