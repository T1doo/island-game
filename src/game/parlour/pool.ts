/**
 * Billiards without any drawing: balls that slide, roll, meet each other and the cushions, and drop into pockets; the rules of
 * eight-ball; and an opponent that looks for a shot. Table space: x along the table, z across, metres, the middle at 0.
 * The sizes belong to `billiard_table` in tools/villa/games_items.py.
 */
export const POOL = { x: 1.12, z: 0.56, bed: 0.79, top: 0.83, w: 1.3, d: 0.72, r: 0.0286 };
const R = POOL.r, X = POOL.x, Z = POOL.z;
export interface Pocket { x: number; z: number; /** where a ball is sent to fall in: the middle of the mouth */ ax: number; az: number; hole: number }
const CORNER = 0.028, SIDE = 0.05, MOUTH = 0.088, MIDDLE = 0.068, HOLE = 0.062;
export const POCKETS: Pocket[] = [];
for (const sz of [-1, 1]) for (const sx of [-1, 0, 1]) {
  POCKETS.push(sx ? { x: sx * (X + CORNER), z: sz * (Z + CORNER), ax: sx * (X - 0.018), az: sz * (Z - 0.018), hole: HOLE } : { x: 0, z: sz * (Z + SIDE), ax: 0, az: sz * (Z + 0.004), hole: HOLE });
}
/** The cushions seen from above: noses and the cut ends that lead into the pockets. */
const WALLS: [number, number, number, number][] = [];
for (const s of [-1, 1]) {
  for (const t of [-1, 1]) {
    WALLS.push([t * MIDDLE, s * Z, t * (X - MOUTH), s * Z], [t * MIDDLE, s * Z, t * MIDDLE, s * (Z + 0.045)], [t * (X - MOUTH), s * Z, t * (X - MOUTH + 0.04), s * (Z + 0.045)]);
    WALLS.push([s * X, t * (Z - MOUTH), s * (X + 0.045), t * (Z - MOUTH + 0.04)]);
  }
  WALLS.push([s * X, -Z + MOUTH, s * X, Z - MOUTH]);
}
const SLIDE = 0.2 * 9.81, ROLL = 0.0115 * 9.81, BOUNCE = 0.95, CUSHION = 0.76;

export interface Ball {
  n: number; x: number; z: number;
  /** its speed, and the speed its spin would roll it at (the two are equal once it rolls) */
  vx: number; vz: number; sx: number; sz: number;
  /** on the cloth; else in a pocket, `drop` seconds since it went over the edge */
  on: boolean; pocket: number; drop: number;
}
export interface Shot { first: number; potted: number[]; cushion: number }

export class Table {
  balls: Ball[] = [];
  shot: Shot = { first: 0, potted: [], cushion: 0 };
  /** the loudest things of this step, for the ear: ball on ball, cushion, pocket; [strength, x, z] */
  onHit: ((kind: 'ball' | 'cushion' | 'pocket', force: number, x: number, z: number) => void) | null = null;

  constructor() { for (let n = 0; n < 16; n++) this.balls.push({ n, x: 0, z: 0, vx: 0, vz: 0, sx: 0, sz: 0, on: true, pocket: -1, drop: 9 }); }

  /** Set up for the break. */
  rack(random: () => number = Math.random): void {
    const rest = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    const order = [...rest.slice(0, 4), 8, ...rest.slice(4)];
    // one of each kind in the two far corners of the triangle
    const low = order[10] < 8;
    if (low === order[14] < 8) { const k = order.findIndex((n, i) => i !== 4 && i !== 10 && i !== 14 && (n < 8) !== low); [order[14], order[k]] = [order[k], order[14]]; }
    let i = 0;
    const step = R * 2 + 0.0004;
    for (let row = 0; row < 5; row++) for (let q = 0; q <= row; q++) this.put(order[i++], X / 2 + row * step * 0.8661, (q - row / 2) * step);
    this.put(0, -X / 2, 0);
    this.clear();
  }

  put(n: number, x: number, z: number): void { Object.assign(this.balls[n], { x, z, vx: 0, vz: 0, sx: 0, sz: 0, on: true, pocket: -1, drop: 9 }); }

  clear(): void { this.shot = { first: 0, potted: [], cushion: 0 }; }

  copy(from: Table): this {
    for (let i = 0; i < 16; i++) Object.assign(this.balls[i], from.balls[i]);
    this.clear();
    return this;
  }

  get moving(): boolean { return this.balls.some((b) => b.on && (b.vx || b.vz || b.sx || b.sz)); }

  /** May a ball lie here? */
  free(x: number, z: number, but = -1, gap = 0.002): boolean {
    if (Math.abs(x) > X - R || Math.abs(z) > Z - R) return false;
    return !this.balls.some((b) => b.on && b.n !== but && Math.hypot(b.x - x, b.z - z) < R * 2 + gap);
  }

  /** `english`: -1 draws the cue ball back, 0 stops it dead, 1 lets it run after. */
  strike(angle: number, speed: number, english = 0.35): void {
    const b = this.balls[0];
    b.vx = Math.cos(angle) * speed; b.vz = Math.sin(angle) * speed;
    b.sx = b.vx * english; b.sz = b.vz * english;
    this.clear();
  }

  step(dt: number): void {
    let left = dt;
    while (left > 1e-6) {
      let top = 0;
      for (const b of this.balls) if (b.on) top = Math.max(top, b.vx * b.vx + b.vz * b.vz);
      top = Math.sqrt(top);
      const h = Math.min(left, 1 / 240, top > 0 ? 0.007 / top : 1);
      left -= h;
      this.move(h);
    }
  }

  private move(h: number): void {
    const B = this.balls;
    for (const b of B) {
      if (!b.on) { b.drop += h; continue; }
      if (!b.vx && !b.vz && !b.sx && !b.sz) continue;
      const ux = b.vx - b.sx, uz = b.vz - b.sz, u = Math.hypot(ux, uz);
      if (u > SLIDE * h * 3.5) {
        const k = SLIDE * h / u;
        b.vx -= ux * k; b.vz -= uz * k; b.sx += ux * k * 2.5; b.sz += uz * k * 2.5;
      } else {
        const x = (b.vx * 5 + b.sx * 2) / 7, z = (b.vz * 5 + b.sz * 2) / 7, v = Math.hypot(x, z), k = v > ROLL * h ? 1 - ROLL * h / v : 0;
        b.vx = b.sx = x * k; b.vz = b.sz = z * k;
      }
      b.x += b.vx * h; b.z += b.vz * h;
      // over the edge of a pocket, or squeezed out of the table: into the nearest
      let into = -1;
      for (let i = 0; i < 6; i++) { const p = POCKETS[i]; if (Math.hypot(b.x - p.x, b.z - p.z) < p.hole - 0.004) into = i; }
      if (into < 0 && (Math.abs(b.x) > X + 0.05 || Math.abs(b.z) > Z + 0.05)) { let d = 9; POCKETS.forEach((p, i) => { const q = Math.hypot(b.x - p.x, b.z - p.z); if (q < d) { d = q; into = i; } }); }
      if (into >= 0) {
        this.onHit?.('pocket', Math.hypot(b.vx, b.vz), b.x, b.z);
        b.on = false; b.pocket = into; b.drop = 0;
        this.shot.potted.push(b.n);
        continue;
      }
      if (Math.abs(b.x) > X - R - 0.001 || Math.abs(b.z) > Z - R - 0.001) this.walls(b);
    }
    for (let i = 0; i < 16; i++) {
      const a = B[i];
      if (!a.on) continue;
      for (let j = i + 1; j < 16; j++) {
        const b = B[j];
        if (!b.on) continue;
        const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz;
        if (q >= 4 * R * R || q < 1e-12) continue;
        const d = Math.sqrt(q), nx = dx / d, nz = dz / d, over = (2 * R - d) / 2;
        const v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        a.x -= nx * over; a.z -= nz * over; b.x += nx * over; b.z += nz * over;
        if (v <= 0) continue;
        const k = v * (1 + BOUNCE) / 2;
        a.vx -= nx * k; a.vz -= nz * k; b.vx += nx * k; b.vz += nz * k;
        if (i === 0 && !this.shot.first) this.shot.first = b.n;
        this.onHit?.('ball', v, a.x, a.z);
      }
    }
  }

  private walls(b: Ball): void {
    for (const [ax, az, bx, bz] of WALLS) {
      const ex = bx - ax, ez = bz - az, t = Math.min(1, Math.max(0, ((b.x - ax) * ex + (b.z - az) * ez) / (ex * ex + ez * ez)));
      const dx = b.x - ax - ex * t, dz = b.z - az - ez * t, d = Math.hypot(dx, dz);
      if (d >= R || d < 1e-9) continue;
      const nx = dx / d, nz = dz / d, v = b.vx * nx + b.vz * nz;
      b.x += nx * (R - d); b.z += nz * (R - d);
      if (v >= 0) continue;
      const k = -v * (1 + CUSHION);
      b.vx += nx * k; b.vz += nz * k;
      // the cushion takes most of the spin that runs into it and a little of the speed along it
      const s = b.sx * nx + b.sz * nz;
      b.sx -= nx * s * 1.35; b.sz -= nz * s * 1.35;
      b.vx = b.vx * 0.975; b.vz = b.vz * 0.975;
      this.shot.cushion++;
      this.onHit?.('cushion', -v, b.x, b.z);
    }
  }

  /** Free way for a ball from one point to another, past everything but `skip`. */
  clear2(x0: number, z0: number, x1: number, z1: number, skip: number[], wide = 2 * R - 0.001): boolean {
    const ex = x1 - x0, ez = z1 - z0, l = Math.hypot(ex, ez) || 1;
    for (const b of this.balls) {
      if (!b.on || skip.includes(b.n)) continue;
      const t = ((b.x - x0) * ex + (b.z - z0) * ez) / l;
      if (t < 0 || t > l + 0.01) continue;
      if (Math.abs((b.x - x0) * ez - (b.z - z0) * ex) / l < wide) return false;
    }
    return true;
  }

  /** Along the cue ball's way: what it meets first and where it is then. `n` is 0 for a cushion. */
  ray(angle: number): { n: number; x: number; z: number } {
    const c = this.balls[0], dx = Math.cos(angle), dz = Math.sin(angle);
    let best = 9, n = 0;
    if (dx) best = Math.min(best, (Math.sign(dx) * (X - R) - c.x) / dx);
    if (dz) best = Math.min(best, (Math.sign(dz) * (Z - R) - c.z) / dz);
    for (const b of this.balls) {
      if (!b.on || !b.n) continue;
      const ox = b.x - c.x, oz = b.z - c.z, t = ox * dx + oz * dz, m = ox * ox + oz * oz - t * t, q = 4 * R * R - m;
      if (t <= 0 || q <= 0) continue;
      const at = t - Math.sqrt(q);
      if (at < best) { best = at; n = b.n; }
    }
    return { n, x: c.x + dx * Math.max(0, best), z: c.z + dz * Math.max(0, best) };
  }
}

export type Kind = 'low' | 'high' | '';
export const kindOf = (n: number): Kind => (n === 0 || n === 8 ? '' : n < 8 ? 'low' : 'high');

/** What came of a shot. `foul` says why in the words shown to the player. */
export interface Outcome { foul: string; again: boolean; win: 0 | 1 | -1; taken: Kind }

/** Eight-ball between two players, 0 and 1. */
export class EightBall {
  turn: 0 | 1 = 0;
  kind: [Kind, Kind] = ['', ''];
  opening = true;

  start(first: 0 | 1): void { this.turn = first; this.kind = ['', '']; this.opening = true; }

  /** The balls this player is after. */
  targets(t: Table, who: 0 | 1 = this.turn): number[] {
    const k = this.kind[who], on = t.balls.filter((b) => b.on && b.n && b.n !== 8), own = k ? on.filter((b) => kindOf(b.n) === k) : on;
    return own.length ? own.map((b) => b.n) : [8];
  }

  /** After the balls have come to rest. `before`: what the player was after when the shot was played. */
  judge(t: Table, before: number[]): Outcome {
    const s = t.shot, me = this.turn, white = s.potted.includes(0), eight = s.potted.includes(8), out: Outcome = { foul: '', again: false, win: 0, taken: '' };
    if (white) out.foul = '白球进袋';
    else if (!s.first) out.foul = '没有碰到球';
    else if (!this.opening && !before.includes(s.first)) out.foul = before[0] === 8 ? '要先碰 8 号球' : this.kind[me] ? '先碰到了对方的球' : '不能先碰 8 号球';
    const opening = this.opening;
    this.opening = false;
    if (eight) {
      if (opening) { t.put(8, X / 2, 0); for (let i = 1; !t.free(t.balls[8].x, 0, 8) && i < 40; i++) t.balls[8].x = X / 2 + i * 0.012 * (i % 2 ? 1 : -1); }
      else { out.win = !out.foul && before[0] === 8 ? 1 : -1; return out; }
    }
    const got = s.potted.filter((n) => n && n !== 8);
    if (!out.foul && got.length) {
      if (!this.kind[me] && !opening) {
        const k = kindOf(got[0]);
        this.kind[me] = out.taken = k; this.kind[1 - me] = k === 'low' ? 'high' : 'low';
      }
      out.again = !this.kind[me] || got.some((n) => kindOf(n) === this.kind[me]);
    }
    if (!out.again) this.turn = (1 - me) as 0 | 1;
    return out;
  }
}

export interface Plan { angle: number; speed: number; english: number; /** where to put the cue ball first, when it may be placed */ x: number; z: number; score: number }

/** Looks for a shot a few tries at a time, so that no frame has to wait for it. */
export class Thinker {
  private list: Plan[] = [];
  private i = 0;
  private best: Plan | null = null;
  private sim = new Table();

  constructor(private table: Table, private want: number[], place: boolean, private opening: boolean, private random: () => number = Math.random) {
    const c = table.balls[0];
    if (opening) { this.list.push({ angle: Math.atan2(0 - c.z, X / 2 - c.x) + (random() - 0.5) * 0.02, speed: 6.4, english: 0.2, x: c.x, z: c.z, score: 1 }); return; }
    for (const n of want) {
      const b = table.balls[n];
      for (const p of POCKETS) {
        const dx = p.ax - b.x, dz = p.az - b.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        if (!p.x && Math.abs(uz) < 0.55) continue;                                 // too flat an angle for the middle pocket
        const gx = b.x - ux * 2 * R, gz = b.z - uz * 2 * R;
        if (!table.clear2(b.x, b.z, p.ax, p.az, [0, n])) continue;
        const spots: [number, number][] = place ? [0.22, 0.35, 0.5].map((d) => [gx - ux * d, gz - uz * d] as [number, number]).filter(([x, z]) => table.free(x, z, 0, 0.01)) : [[c.x, c.z]];
        for (const [x, z] of spots) {
          const cx = gx - x, cz = gz - z, d = Math.hypot(cx, cz) || 1e-6, cut = (cx * ux + cz * uz) / d;
          if (cut < 0.3 || !table.clear2(x, z, gx, gz, [0, n])) continue;
          const angle = Math.atan2(cz, cx), need = 0.75 + 1.05 * Math.sqrt(l + d * cut) / Math.max(0.45, cut);
          for (const english of [0.35, -0.5]) this.list.push({ angle, speed: Math.min(5, need), english, x, z, score: cut * cut / (0.35 + l + 0.6 * d) });
        }
      }
    }
    this.list.sort((a, b) => b.score - a.score);
    this.list.length = Math.min(this.list.length, 10);
    // nothing to pot: anything that at least meets one of its own balls
    for (let i = 0; i < 48; i++) {
      let x = c.x, z = c.z;
      if (place) { x = (random() - 0.5) * 1.9 * (X - R); z = (random() - 0.5) * 1.9 * (Z - R); if (!table.free(x, z, 0, 0.01)) continue; }
      this.list.push({ angle: random() * Math.PI * 2, speed: 1.3 + random() * 1.6, english: 0.3, x, z, score: -1 });
    }
  }

  private tries = 0;
  private running: Plan | null = null;

  /** Look a little further (a second and a half of rolling balls at most); the plan once it has seen enough. */
  think(): Plan | null {
    if (this.opening) return this.list[0];
    const t = this.sim;
    if (!this.running) {
      const p = this.list[this.i++];
      if (!p) return this.best ?? { angle: this.random() * 6.28, speed: 1.5, english: 0.3, x: this.table.balls[0].x, z: this.table.balls[0].z, score: 0 };
      this.running = p; this.tries = 0;
      t.copy(this.table).put(0, p.x, p.z);
      t.strike(p.angle, p.speed, p.english);
    }
    for (let i = 0; i < 90 && t.moving; i++, this.tries++) t.step(1 / 60);
    if (t.moving && this.tries < 900) return null;
    const p = this.running, s = t.shot, foul = !this.want.includes(s.first) || s.potted.includes(0) || (s.potted.includes(8) && this.want[0] !== 8);
    this.running = null;
    const got = s.potted.filter((n) => this.want.includes(n)).length, worth = foul ? -5 : got ? 10 + Math.max(0, p.score) : 1;
    if (!this.best || worth > this.best.score) this.best = { ...p, score: worth };
    return this.best.score >= 10 && this.i >= 6 ? this.best : null;
  }
}
