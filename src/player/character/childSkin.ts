/**
 * The skin of a child, painted over a grown-up's: no shadows of muscles, no stubble, clear round the eyes, pink cheeks.
 * The face lies flat in the top left corner of the texture; places are given as fractions of it.
 */
const MOUTH = [0.1855, 0.2665] as const, NOSE_Y = 0.231;

const smooth = (x: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The painted skin brought closer to its average colour `mean` (0 to 255). */
export function softSkin(base: Uint8ClampedArray, mean: readonly number[], n: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(base.length);
  for (let y = 0, p = 0; y < n; y++) for (let x = 0; x < n; x++, p += 4) {
    const u = x / n, v = y / n;
    let k = 0.62;
    if (u < 0.37 && v < 0.38) {
      const face = (1 - smooth(u, 0.33, 0.37)) * (1 - smooth(v, 0.32, 0.38)), lips = 1 - smooth(Math.hypot((u - MOUTH[0]) / 0.037, (v - MOUTH[1]) / 0.0135), 0.85, 1.1);
      k += (0.93 - k) * face; k += (0.4 - k) * lips;
    }
    for (let c = 0; c < 3; c++) out[p + c] = base[p + c] + (mean[c] * (1.05 - 0.02 * c) - base[p + c]) * k;
    out[p + 3] = 255;
  }
  return out;
}

/** Cheeks, nose and lips, on the finished skin. */
export function childFace(ctx: CanvasRenderingContext2D, n: number): void {
  const glow = (u: number, v: number, ru: number, rv: number, color: string, a: number) => {
    ctx.save(); ctx.translate(u * n, v * n); ctx.scale(ru * n, rv * n);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(0.45, `rgba(${color},${a * 0.62})`); g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g; ctx.fillRect(-1, -1, 2, 2); ctx.restore();
  };
  for (const s of [-1, 1]) glow(MOUTH[0] + s * 0.074, 0.229, 0.044, 0.032, '236,104,92', 0.32);
  glow(MOUTH[0], NOSE_Y, 0.024, 0.016, '232,104,86', 0.24);
  glow(MOUTH[0], MOUTH[1] + 0.001, 0.034, 0.012, '222,88,88', 0.45);
}
