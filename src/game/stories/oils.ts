/**
 * A photo gone over with a brush, as 米朵 would: large colours first, laid along the lines of the picture, then smaller
 * strokes where there is something to see. Works on a canvas, a few hundred strokes at a time, so nobody waits for it.
 */
const SIZES = [[46, 15, 0], [24, 8, 0.05], [13, 4.2, 0.16], [8, 2.4, 0.34]] as const;      // length and width of a stroke, and how much there has to be going on for it
/** what the photo is looked at in */
const W = 256;

export class Oils {
  private g: CanvasRenderingContext2D;
  private px: Uint8ClampedArray;
  private lum: Float32Array;
  private h: number;
  private per: number;
  private pass = 0; private order: number[] = [];
  private seed = 41;

  constructor(photo: CanvasImageSource, wide: number, high: number, readonly canvas: HTMLCanvasElement) {
    canvas.width = 1024; canvas.height = 768;
    // the middle of the photo, in the canvas's own shape
    const k = Math.min(wide / 4, high / 3), sw = k * 4, sh = k * 3, small = document.createElement('canvas');
    small.width = W; small.height = this.h = W * 3 / 4;
    const s = small.getContext('2d', { willReadFrequently: true })!;
    s.imageSmoothingQuality = 'high';
    s.drawImage(photo, (wide - sw) / 2, (high - sh) / 2, sw, sh, 0, 0, W, this.h);
    this.px = s.getImageData(0, 0, W, this.h).data;
    this.per = canvas.width / W;
    this.lum = new Float32Array(W * this.h);
    for (let i = 0; i < this.lum.length; i++) this.lum[i] = (this.px[i * 4] * 0.3 + this.px[i * 4 + 1] * 0.59 + this.px[i * 4 + 2] * 0.11) / 255;
    this.g = canvas.getContext('2d')!;
    // a warm ground, that shows through here and there
    this.g.fillStyle = '#c79a6b'; this.g.fillRect(0, 0, canvas.width, canvas.height);
    this.begin();
  }

  private rnd(): number { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  private begin(): void {
    const step = SIZES[this.pass][1] * 0.82 / this.per, n = Math.floor(W / step) * Math.floor(this.h / step);
    this.order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [this.order[i], this.order[j]] = [this.order[j], this.order[i]]; }
  }

  /** Some more strokes; true once it is finished. */
  paint(strokes: number): boolean {
    for (let k = 0; k < strokes; k++) {
      const i = this.order.pop();
      if (i === undefined) { if (++this.pass >= SIZES.length) { this.pass--; this.finish(); return true; } this.begin(); return false; }
      this.stroke(i);
    }
    return false;
  }

  private at(x: number, y: number): number { return Math.min(this.h - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x))); }

  private stroke(i: number): void {
    const [long, wide, need] = SIZES[this.pass], step = wide * 0.82 / this.per, cols = Math.floor(W / step), r = Math.max(1, wide * 0.5 / this.per);
    const x = (i % cols + this.rnd()) * step, y = (Math.floor(i / cols) + this.rnd()) * step, L = this.lum, d = Math.max(1, r * 1.4);
    const gx = L[this.at(x + d, y)] - L[this.at(x - d, y)], gy = L[this.at(x, y + d)] - L[this.at(x, y - d)], much = Math.hypot(gx, gy);
    if (much < need * 0.55 && this.rnd() > 0.05) return;
    // along the edges; where there are none, lying down like water, with a little unrest
    const angle = much > 0.05 ? Math.atan2(gx, -gy) : (this.rnd() - 0.5) * 0.5;
    let R = 0, G = 0, B = 0, n = 0;
    for (let v = -r; v <= r; v += Math.max(1, r / 1.5)) for (let u = -r; u <= r; u += Math.max(1, r / 1.5)) { const q = this.at(x + u, y + v) * 4; R += this.px[q]; G += this.px[q + 1]; B += this.px[q + 2]; n++; }
    R /= n; G /= n; B /= n;
    // purer than a photo, never quite black
    const grey = R * 0.3 + G * 0.59 + B * 0.11, s = 1.24, lift = 10;
    const mix = (c: number, warm: number) => Math.min(255, Math.max(0, grey + (c - grey) * s + lift + warm)), warm = (this.rnd() - 0.5) * 16;
    const rgb = [mix(R, warm), mix(G, 0), mix(B, -warm)];
    const { g } = this, cx = x * this.per, cy = y * this.per, l = long * (0.7 + this.rnd() * 0.6), c = Math.cos(angle), t = Math.sin(angle), bend = (this.rnd() - 0.5) * l * 0.22;
    g.lineCap = 'round';
    // a stroke is a handful of bristles, each with a little more or less paint on it
    const hairs = wide > 6 ? 5 : wide > 3 ? 3 : 2;
    for (let b = 0; b < hairs; b++) {
      const off = ((b + 0.5) / hairs - 0.5) * wide, light = 1 + (this.rnd() - 0.5) * 0.15 + (b === 0 ? 0.05 : 0), ox = -t * off, oy = c * off;
      g.strokeStyle = `rgb(${rgb.map((v) => Math.min(255, Math.round(v * light))).join()})`; g.lineWidth = wide / hairs * 1.7; g.globalAlpha = 0.92;
      g.beginPath(); g.moveTo(cx - c * l / 2 + ox, cy - t * l / 2 + oy); g.quadraticCurveTo(cx + ox - t * bend, cy + oy + c * bend, cx + c * l / 2 + ox, cy + t * l / 2 + oy); g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** The weave of the canvas, and her name in the corner. */
  private finish(): void {
    const { g } = this, w = this.canvas.width, h = this.canvas.height;
    g.save();
    g.globalAlpha = 0.05; g.fillStyle = '#000';
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.4);
    g.fillStyle = '#fff';
    for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1.4, h);
    g.globalAlpha = 0.9; g.translate(w - 96, h - 34); g.rotate(-0.06);
    g.font = '34px AtlasKai, "Kaiti SC", KaiTi, serif'; g.fillStyle = '#f3e6cf'; g.strokeStyle = 'rgba(60, 40, 30, 0.45)'; g.lineWidth = 3; g.textAlign = 'center';
    g.strokeText('米朵', 0, 0); g.fillText('米朵', 0, 0);
    g.restore();
  }
}
