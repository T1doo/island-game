/** Everything is measured on a sheet of 1000 x 1000 units. */
export const SHEET = 1000;
/** x, y, width of the brush there, and how dry it runs (0 full of ink, 1 almost none left). */
type Mark = [number, number, number, number];
interface Stroke { marks: Mark[]; seed: number }

/** The hairs of the brush: places in a round of radius 1, the same for every stroke. */
const HAIRS = Array.from({ length: 34 }, (_, i) => { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 34); return { x: Math.cos(a) * r, y: Math.sin(a) * r, r }; });
/** A brush held in the right hand leans: its print is a little longer from the upper left to the lower right. */
const LEAN = 0.72, LONG = 1.1, FLAT = 0.84;
const noise = (a: number, b: number) => { let t = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x51ed27, 0xc2b2ae35); t ^= t >>> 13; t = Math.imul(t, 0x5bd1e995); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Ink on paper: strokes of a soft brush that thickens while it rests, thins as it hurries, runs dry towards the end of a
 * long pull and leaves the paper with a pointed tail when it is lifted in movement.
 */
export class Ink {
  readonly strokes: Stroke[] = [];
  private live: Stroke | null = null;
  private tip = { x: 0, y: 0, w: 0, vx: 0, vy: 0, t: 0, run: 0 };
  private aim = { x: 0, y: 0, press: -1 };
  /** width of the brush pressed down */
  size = 78;

  constructor(private ctx: CanvasRenderingContext2D) { this.ctx.canvas.width = this.ctx.canvas.height = SHEET; }

  get writing(): boolean { return !!this.live; }
  /** how fast the brush goes, units per millisecond: for the sound of it */
  get speed(): number { return this.live ? Math.hypot(this.tip.vx, this.tip.vy) : 0; }
  get at(): { x: number; y: number } { return this.tip; }

  down(x: number, y: number, t: number, press = -1): void {
    this.live = { marks: [], seed: (Math.random() * 1e6) | 0 };
    Object.assign(this.tip, { x, y, w: this.size * 0.2, vx: 0, vy: 0, t, run: 0 });
    this.aim = { x, y, press };
    this.mark(0);
  }

  /** The pointer has moved to (x, y) at `t` milliseconds. `press`: 0..1 from a pen, -1 from a mouse or a finger. */
  move(x: number, y: number, t: number, press = -1): void { if (this.live) { this.aim = { x, y, press }; this.follow(t, 0.62); } }

  /** Once a frame: a brush that rests goes on spreading. */
  rest(t: number): void { if (this.live && t - this.tip.t > 14) this.follow(t, 0.5); }

  private follow(t: number, pull: number): void {
    const b = this.tip, dt = Math.min(60, Math.max(1, t - b.t)), nx = mix(b.x, this.aim.x, pull), ny = mix(b.y, this.aim.y, pull), d = Math.hypot(nx - b.x, ny - b.y), k = Math.min(1, dt / 34);
    b.vx = mix(b.vx, (nx - b.x) / dt, k); b.vy = mix(b.vy, (ny - b.y) / dt, k); b.t = t;
    const v = Math.hypot(b.vx, b.vy), want = this.aim.press >= 0 ? this.size * (0.16 + 1.15 * this.aim.press ** 0.8) * (1.06 - Math.min(0.3, v * 0.09)) : this.size * Math.max(0.42, 1.12 - v * 0.24);
    const w = b.w + (want - b.w) * (1 - Math.exp(-dt / (want > b.w ? 85 : 60)));
    if (d < 0.6 && Math.abs(w - b.w) < 0.5) { b.w = w; return; }
    b.x = nx; b.y = ny; b.w = w; b.run += d;
    this.mark(Math.min(0.86, Math.max(0, v - 1.5) * 0.3 + Math.max(0, b.run - 700) / 1900));
  }

  /** The brush leaves the paper. */
  up(t: number): void {
    const s = this.live, b = this.tip;
    if (!s) return;
    for (let i = 0; i < 4; i++) { const left = Math.hypot(this.aim.x - b.x, this.aim.y - b.y); if (left < 1.5) break; this.follow(t + i * 6, 0.6); }
    const v = Math.hypot(b.vx, b.vy);
    if (v > 0.22) {
      // lifted in movement: it runs out into a point
      const far = Math.min(this.size * 1.5, v * 70), x = b.x, y = b.y, w = b.w, n = 9;
      for (let i = 1; i <= n; i++) { const u = i / n; b.x = x + (b.vx / v) * far * u; b.y = y + (b.vy / v) * far * u; b.w = w * (1 - u) ** 1.15; this.mark(Math.min(0.7, v * 0.14 * u)); }
    }
    this.strokes.push(s); this.live = null;
  }

  private mark(dry: number): void {
    const s = this.live!;
    s.marks.push([this.tip.x, this.tip.y, this.tip.w, dry]);
    this.lay(s, s.marks.length - 1);
  }

  /** Draws the piece of a stroke that ends in mark `i`, a curve through the middles between marks. */
  private lay(s: Stroke, i: number): void {
    const c = this.ctx, m = s.marks, q = m[i];
    c.fillStyle = c.strokeStyle = '#191617'; c.lineCap = 'round';
    if (i === 0) { this.print(q[0], q[1], q[2]); return; }
    const p = m[i - 1], o = m[i - 2] ?? p, a = i > 1 ? [(o[0] + p[0]) / 2, (o[1] + p[1]) / 2, (o[2] + p[2]) / 2] : p, b = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.ceil(len / Math.max(2.2, Math.min(a[2], b[2]) * 0.16))), dry = (p[3] + q[3]) / 2;
    let x0 = a[0], y0 = a[1], w0 = a[2];
    for (let k = 1; k <= steps; k++) {
      const t = k / steps, u = 1 - t, x = u * u * a[0] + 2 * u * t * p[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * p[1] + t * t * b[1], w = mix(a[2], b[2], t);
      if (dry < 0.04) this.print(x, y, w);
      else for (let j = 0; j < HAIRS.length; j++) {
        // hairs at the rim give out first, each for a stretch at a time
        if (noise(s.seed + j * 131, ((i * 7 + k) / 16) | 0) < dry * (0.55 + 0.75 * HAIRS[j].r)) continue;
        const h = HAIRS[j], hx = h.x * LONG, hy = h.y * FLAT, ox = (hx * Math.cos(LEAN) - hy * Math.sin(LEAN)) / 2, oy = (hx * Math.sin(LEAN) + hy * Math.cos(LEAN)) / 2;
        c.lineWidth = Math.max(0.8, w * 0.13 * (0.6 + 0.8 * noise(j, s.seed)));
        c.beginPath(); c.moveTo(x0 + ox * w0, y0 + oy * w0); c.lineTo(x + ox * w + 0.01, y + oy * w); c.stroke();
      }
      x0 = x; y0 = y; w0 = w;
    }
    if (dry < 0.04) this.print(q[0], q[1], q[2] * 0.98);          // up to where the brush stands
  }
  private print(x: number, y: number, w: number): void {
    const c = this.ctx;
    c.beginPath(); c.ellipse(x, y, Math.max(0.3, (w * LONG) / 2), Math.max(0.3, (w * FLAT) / 2), LEAN, 0, Math.PI * 2); c.fill();
  }

  undo(): void { this.strokes.pop(); this.redraw(); }
  clear(): void { this.strokes.length = 0; this.live = null; this.ctx.clearRect(0, 0, SHEET, SHEET); }
  redraw(): void {
    this.ctx.clearRect(0, 0, SHEET, SHEET);
    for (const s of this.strokes) for (let i = 0; i < s.marks.length; i++) this.lay(s, i);
  }
}

/** Fine fibres and flecks of rice paper over the whole canvas. */
export function paper(c: CanvasRenderingContext2D, size: number, seed = 7): void {
  c.fillStyle = '#f3ecdc'; c.fillRect(0, 0, size, size);
  const k = size / SHEET;
  let n = seed;
  const rnd = () => noise(seed, ++n);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * size, y = rnd() * size, a = rnd() * 6.3, l = (10 + rnd() * 46) * k;
    c.strokeStyle = rnd() < 0.5 ? 'rgba(255,253,244,0.34)' : 'rgba(150,128,88,0.1)'; c.lineWidth = (0.6 + rnd() * 1.3) * k;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rnd() * 9 * k, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l + rnd() * 8 * k); c.stroke();
  }
}

/** The red seal, its characters cut out of it. */
export function seal(c: CanvasRenderingContext2D, x: number, y: number, size: number, glyphs: string[]): void {
  c.save(); c.translate(x - size / 2, y - size / 2); c.rotate(-0.02);
  c.fillStyle = '#b3261c';
  c.beginPath(); c.roundRect(0, 0, size, size, size * 0.09); c.fill();
  c.fillStyle = '#f6ecdc';
  glyphs.forEach((g, i) => { c.save(); c.translate(size * 0.12, size * (0.05 + 0.45 * i)); c.scale((size * 0.76) / SHEET, (size * 0.46) / SHEET); c.fill(new Path2D(g)); c.restore(); });
  // where the paste did not take
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26; i++) { c.globalAlpha = 0.35 + 0.5 * noise(i, 5); c.beginPath(); c.arc(noise(i, 1) * size, noise(i, 2) * size, size * (0.006 + 0.012 * noise(i, 3)), 0, 7); c.fill(); }
  c.restore();
}
