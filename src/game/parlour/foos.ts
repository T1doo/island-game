/**
 * Table football without any drawing: a small ball, eight rods of men that slide and swing, two goals. Table space: x along
 * the pitch, z across, metres. Side 0 stands at +z and plays towards +x, side 1 opposite. The sizes belong to
 * `table_football` in tools/villa/hotel_items.py and the rods in games_items.py.
 */
export const FOOS = { x: 0.64, z: 0.33, pitch: 0.7, rod: 0.84, foot: 0.132, r: 0.017, goal: 0.11 };
const { x: X, z: Z, r: R, goal: GOAL } = FOOS, LEG = FOOS.rod - FOOS.pitch - R;
export const STEP: Record<number, number> = { 1: 0, 2: 0.28, 3: 0.19, 5: 0.115 };
export const SLIDE: Record<number, number> = { 1: 0.12, 2: 0.14, 3: 0.12, 5: 0.08 };

export interface Rod { x: number; men: number; side: 0 | 1; /** how far it is slid along z, and how fast */ z: number; vz: number; /** the swing: 0 hangs down, positive kicks towards its own +x */ a: number; va: number; /** seconds into a kick, below 0 at rest */ kick: number; power: number; /** 1: forwards, -1: the heel, for a ball that lies behind */ way: number; /** seconds its men are still held up, out of the way of a shot from behind */ lift: number }
export const RODS: { men: number; side: 0 | 1 }[] = [{ men: 1, side: 0 }, { men: 2, side: 0 }, { men: 3, side: 1 }, { men: 5, side: 0 }, { men: 5, side: 1 }, { men: 3, side: 0 }, { men: 2, side: 1 }, { men: 1, side: 1 }];

export class Pitch {
  ball = { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 };
  rods: Rod[] = RODS.map((r, i) => ({ ...r, x: -0.56 + i * 0.16, z: 0, vz: 0, a: 0, va: 0, kick: -1, power: 1, way: 1, lift: 0 }));
  /** the side that scored, -1 while the ball is in play */
  goal: -1 | 0 | 1 = -1;
  onHit: ((kind: 'boot' | 'wall' | 'goal', force: number) => void) | null = null;
  private still = 0;

  constructor(private random: () => number = Math.random) {}

  /** Throw the ball in from the side, in the middle. */
  serve(from: 0 | 1 = 0): void {
    const s = from ? -1 : 1;
    this.ball = { x: 0, z: s * (Z - R - 0.004), vx: (this.random() - 0.5) * 0.35, vz: -s * (0.55 + this.random() * 0.5), y: 0.05, vy: 0 };
    this.goal = -1; this.still = 0;
  }

  /** Where the men of a rod stand along z. */
  man(r: Rod, i: number): number { return (i - (r.men - 1) / 2) * STEP[r.men] + r.z; }

  /** Slide a rod towards a place, no faster than `most` metres a second. */
  slide(r: Rod, to: number, most: number, dt: number): void {
    const s = SLIDE[r.men], want = Math.min(s, Math.max(-s, to)), d = want - r.z, step = Math.min(Math.abs(d), most * dt) * Math.sign(d);
    r.z += step; r.vz = dt > 0 ? step / dt : 0;
  }

  /** Strike, with the heel when the ball lies behind. The men of the same side further ahead are swung up, so that they do not stop the shot. */
  kick(r: Rod, power = 1): void {
    if (r.kick >= 0) return;
    const s = r.side ? -1 : 1, d = (this.ball.x - r.x) * s;
    r.kick = 0; r.lift = 0; r.way = d < -0.012 && d > -0.13 ? -1 : 1; r.power = r.way < 0 ? Math.min(power, 0.35) : power;
    if (r.way < 0) return;
    for (const o of this.rods) if (o.side === r.side && (o.x - r.x) * s > 0.05 && o.kick < 0) o.lift = 0.6;
  }

  step(dt: number): void {
    const n = Math.max(1, Math.ceil(dt * 480));
    for (let i = 0; i < n; i++) this.move(dt / n);
  }

  /** The swing of a kick: a little back, through, and hanging again. */
  private swing(r: Rod, h: number): void {
    const was = r.a;
    if (r.kick >= 0) {
      r.kick += h;
      const t = r.kick, w = r.way, up = 0.05 + 0.03 * (1 - r.power), through = up + 0.075 + 0.05 * (1 - r.power), top = 0.75 + 0.5 * r.power;
      if (t < up) r.a = -0.55 * r.power * (t / up); else if (t < through) { const k = (t - up) / (through - up); r.a = -0.55 * r.power + (0.55 * r.power + top) * k * k * (2 - k); }
      else if (t < through + 0.16) { const k = (t - through) / 0.16; r.a = top * (1 - k * k * (3 - 2 * k)); } else { r.a = 0; r.kick = -1; }
      r.a *= w;
    } else {
      r.lift = Math.max(0, r.lift - h);
      const to = r.lift > 0 ? 1.45 : 0;
      r.a += Math.min(Math.abs(to - r.a), 16 * h) * Math.sign(to - r.a);
    }
    r.va = (r.a - was) / h;
  }

  private move(h: number): void {
    const b = this.ball;
    for (const r of this.rods) this.swing(r, h);
    if (this.goal >= 0) { b.vx *= 1 - 3 * h; b.vz *= 1 - 3 * h; b.x += b.vx * h; b.z += b.vz * h; b.x = Math.sign(b.x) * Math.min(X + 0.06, Math.abs(b.x)); b.z = Math.min(GOAL - R, Math.max(R - GOAL, b.z)); return; }
    if (b.y > 0 || b.vy) { b.vy -= 9.8 * h; b.y += b.vy * h; if (b.y < 0) { b.y = 0; b.vy = b.vy < -0.3 ? -b.vy * 0.35 : 0; } }
    const v = Math.hypot(b.vx, b.vz), most = 6.5, drag = Math.max(0, 1 - (0.28 + 0.12 * v) * h);
    b.vx *= drag; b.vz *= drag;
    if (v > most) { b.vx *= most / v; b.vz *= most / v; }
    b.x += b.vx * h; b.z += b.vz * h;
    // walls and goals
    if (Math.abs(b.z) > Z - R) { const s = Math.sign(b.z); b.z = s * (Z - R); if (b.vz * s > 0) { this.onHit?.('wall', Math.abs(b.vz)); b.vz *= -0.68; } }
    if (Math.abs(b.x) > X - R) {
      const s = Math.sign(b.x);
      if (Math.abs(b.z) < GOAL - R * 0.6) { if (Math.abs(b.x) > X + 0.005) { this.goal = s > 0 ? 0 : 1; this.onHit?.('goal', v); return; } }
      else { b.x = s * (X - R); if (b.vx * s > 0) { this.onHit?.('wall', Math.abs(b.vx)); b.vx *= -0.68; } }
    }
    // the men: a boot is a small block at the end of the leg
    for (const r of this.rods) {
      if (Math.abs(b.x - r.x) > 0.16 || Math.abs(r.a) > 1.05 || r.lift > 0) continue;
      const s = r.side ? -1 : 1, fx = r.x + s * Math.sin(r.a) * LEG, vx = s * Math.cos(r.a) * LEG * r.va, hx = 0.0118, hz = 0.0135;
      for (let i = 0; i < r.men; i++) {
        const fz = this.man(r, i), dx = b.x - fx, dz = b.z - fz;
        if (Math.abs(dx) > hx + R || Math.abs(dz) > hz + R) continue;
        const qx = dx - Math.max(-hx, Math.min(hx, dx)), qz = dz - Math.max(-hz, Math.min(hz, dz)), d = Math.hypot(qx, qz);
        let nx: number, nz: number, over: number;
        if (d > 1e-6) { if (d > R) continue; nx = qx / d; nz = qz / d; over = R - d; }
        else { nx = Math.sign(dx) || 1; nz = 0; over = hx + R - Math.abs(dx); }
        b.x += nx * over; b.z += nz * over;
        const vn = (b.vx - vx) * nx + (b.vz - r.vz) * nz;
        if (vn >= 0) continue;
        const e = Math.abs(vx) > 0.4 ? 0.55 : 0.32;          // a hanging man takes the pace off
        b.vx -= vn * (1 + e) * nx; b.vz -= vn * (1 + e) * nz;
        b.vz += (r.vz - b.vz) * 0.25 * Math.abs(nx);           // and takes the ball along when it slides
        if (Math.abs(vx) > 0.4 && Math.abs(nx) > 0.7) b.vz += dz / (hz + R) * Math.abs(b.vx) * 0.62;          // off the side of the boot it goes at an angle
        this.onHit?.('boot', -vn);
      }
    }
    // nobody can reach it: a nudge, as anyone would give the table
    this.still = v < 0.08 ? this.still + h : 0;
    if (this.still > 1.6) { this.still = 0; b.vx += (b.x > 0 ? -1 : 1) * (0.25 + this.random() * 0.3); b.vz += (this.random() - 0.5) * 0.6; }
  }

  /** The rod of a side that has most to do with the ball now. */
  busiest(side: 0 | 1): Rod {
    const s = side ? -1 : 1, b = this.ball;
    let best = this.rods[0], bd = 9;
    for (const r of this.rods) { if (r.side !== side) continue; const ahead = (b.x + b.vx * 0.12 - r.x) * s, d = ahead > -0.03 ? ahead : 0.12 - ahead; if (d < bd) { bd = d; best = r; } }
    return best;
  }

  /** Can this rod strike the ball now? 1 forwards, -1 with the heel, 0 not at all. */
  within(r: Rod): number {
    const s = r.side ? -1 : 1, b = this.ball, d = (b.x - r.x) * s;
    if (d < -0.12 || d > 0.12) return 0;
    for (let i = 0; i < r.men; i++) if (Math.abs(this.man(r, i) - b.z) < 0.024) return d < -0.012 ? -1 : 1;
    return 0;
  }
}

/** The one on the other side. `skill` 0 to 2: how quick the hands are, how well the eye measures, how soon it shoots. */
export class Opponent {
  private off = 0; private t = 0; private wait = 0;
  constructor(private p: Pitch, private side: 0 | 1, public skill = 0, private random: () => number = Math.random) {}

  update(dt: number): void {
    const p = this.p, b = p.ball, k = this.skill;
    this.t -= dt; this.wait -= dt;
    if (this.t <= 0) { this.t = 0.25 + this.random() * 0.3; this.off = (this.random() - 0.5) * [0.075, 0.05, 0.034][k]; }
    const main = p.busiest(this.side), quick = [0.22, 0.34, 0.5][k];
    for (const r of p.rods) {
      if (r.side !== this.side) continue;
      // the nearest of its men goes to where the ball will come by
      const lead = Math.abs(b.vx) > 0.15 && Math.sign(r.x - b.x) === Math.sign(b.vx) ? Math.min(0.35, (r.x - b.x) / b.vx) : 0, z = b.z + b.vz * lead * [0.4, 0.7, 0.9][k] + this.off;
      let best = r.z, bd = 9;
      for (let i = 0; i < r.men; i++) { const want = z - (i - (r.men - 1) / 2) * STEP[r.men], d = Math.abs(Math.min(SLIDE[r.men], Math.max(-SLIDE[r.men], want)) - want) + Math.abs(want - r.z) * 0.15; if (d < bd) { bd = d; best = want; } }
      p.slide(r, best, r === main || r.men === 1 ? quick : quick * 0.5, dt);
      const near = p.within(r), dead = Math.abs(b.vx) < 0.3;
      if ((near > 0 || (near < 0 && dead && r.men > 2)) && this.wait <= 0 && this.random() < dt * [5, 9, 15][k]) { p.kick(r, 0.55 + this.random() * 0.45); this.wait = [0.75, 0.5, 0.35][k]; }
    }
  }
}
