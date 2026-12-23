import { REPLY_GLYPHS } from './replyGlyphs';

/** A line in small running hand along the foot of a sheet of `n` pixels, clear of the seal on the right. */
export function write(c: CanvasRenderingContext2D, n: number, line: string): void {
  const size = 0.09, step = 0.079;
  let u = 0.05;
  c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#2a2523';
  [...line].forEach((g, i) => {
    const stop = '。，'.includes(g), sway = Math.sin(i * 2.4 + line.length);
    c.save();
    c.globalAlpha = 0.84 + 0.1 * Math.sin(i * 1.7);
    c.translate((u - (stop ? 0.026 : 0)) * n, (0.876 + 0.004 * sway + (stop ? 0.03 : 0)) * n); c.rotate(-0.03 + 0.03 * sway);
    c.scale((size * n) / 1000, (size * n) / 1000);
    c.fill(new Path2D(REPLY_GLYPHS[g])); c.restore();
    u += stop ? step * 0.55 : step;
  });
  c.restore();
}
