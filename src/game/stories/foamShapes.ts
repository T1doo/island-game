import { mulberry } from '../play/kit';
import type { Motif } from './tales';

const COFFEE = '#a4662f', MILK = '#f8ecd6', TAN = '#d9a567', DEEP = '#7a431d', TAU = Math.PI * 2;
type Pt = [number, number];
/** what 阿哲 meant to be a swan: the first try has a neck, the second hardly anything, the third runs */
export type Try = 'neck' | 'lump' | 'run';

/**
 * Pictures in milk foam, on a square canvas; the rim of the cup is the circle that touches its sides. The tries are swans,
 * says 阿哲; the motifs are what he can really do, once he paints what he sees every day.
 */
export function pourFoam(c: CanvasRenderingContext2D, what: Try | Motif, seed = 5): void {
  const n = c.canvas.width, R = n / 2, rnd = mulberry(seed);
  c.save();
  c.setTransform(R, 0, 0, R, R, R);
  c.lineCap = c.lineJoin = 'round';
  const g = c.createRadialGradient(0, 0.1, 0.1, 0, 0, 1);
  g.addColorStop(0, '#b9793f'); g.addColorStop(0.62, COFFEE); g.addColorStop(0.9, '#8a5024'); g.addColorStop(1, '#5f3315');
  c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
  for (let i = 0; i < 900; i++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.98;
    c.fillStyle = rnd() < 0.5 ? 'rgba(247,234,212,0.13)' : 'rgba(70,35,14,0.13)';
    c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 0.004 + rnd() * 0.009, 0, TAU); c.fill();
  }
  const soft = (color: string, blur: number) => { c.shadowColor = color; c.shadowBlur = blur * n / 512; };
  /** a round shape through these points */
  const blob = (p: Pt[], color = MILK) => {
    c.fillStyle = color; c.beginPath();
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], z = p[(i + p.length - 1) % p.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (!i) c.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); c.quadraticCurveTo(a[0], a[1], m[0], m[1]); });
    c.closePath(); c.fill();
  };
  /** a stroke that swells and thins: `w` at the start, in the middle and at the end */
  const sweep = (p: Pt[], w: [number, number, number], color = MILK) => {
    const at = (t: number): Pt => { const k = t * (p.length - 1), i = Math.min(p.length - 2, Math.floor(k)), f = k - i, q = (j: number) => p[Math.min(p.length - 1, Math.max(0, j))], cr = (d: 0 | 1) => 0.5 * (2 * q(i)[d] + (q(i + 1)[d] - q(i - 1)[d]) * f + (2 * q(i - 1)[d] - 5 * q(i)[d] + 4 * q(i + 1)[d] - q(i + 2)[d]) * f * f + (3 * q(i)[d] - q(i - 1)[d] - 3 * q(i + 1)[d] + q(i + 2)[d]) * f ** 3); return [cr(0), cr(1)]; };
    c.fillStyle = color;
    for (let i = 0; i <= 90; i++) { const t = i / 90, [x, y] = at(t), r = t < 0.5 ? w[0] + (w[1] - w[0]) * t * 2 : w[1] + (w[2] - w[1]) * (t * 2 - 1); c.beginPath(); c.arc(x, y, Math.max(0.004, r / 2), 0, TAU); c.fill(); }
  };
  const ring = (n: number) => { c.strokeStyle = 'rgba(247,234,212,0.22)'; for (let i = 0; i < n; i++) { c.lineWidth = 0.05 - i * 0.012; c.beginPath(); c.arc(0, 0.02, 0.78 + i * 0.07, 0.3 + i * 0.2, Math.PI - 0.3 - i * 0.2); c.stroke(); } };

  if (what === 'neck') {
    // a fat body, a thick neck that forgot to bend, one drip: a duck, a boot, with good will a swan
    ring(3); soft(MILK, 8);
    blob([[-0.46, 0.06], [-0.52, 0.36], [-0.2, 0.52], [0.24, 0.5], [0.56, 0.34], [0.5, 0.1], [0.2, 0.08], [-0.1, 0.12]]);
    blob([[-0.44, 0.24], [-0.5, -0.2], [-0.46, -0.44], [-0.3, -0.56], [-0.12, -0.46], [-0.14, -0.28], [-0.24, -0.1], [-0.2, 0.2]]);
    blob([[-0.52, -0.42], [-0.7, -0.36], [-0.72, -0.26], [-0.56, -0.28], [-0.42, -0.34]]);
    soft(TAN, 6); sweep([[-0.05, 0.3], [0.2, 0.36], [0.42, 0.24]], [0.05, 0.07, 0.02], TAN); sweep([[0.02, 0.2], [0.22, 0.24], [0.4, 0.15]], [0.03, 0.05, 0.02], TAN);
    soft(MILK, 4); blob([[0.62, 0.52], [0.68, 0.58], [0.62, 0.64], [0.56, 0.58]]);
  } else if (what === 'lump') {
    // everything has run together, with two bumps on top
    ring(2); soft(MILK, 10);
    blob([[-0.5, -0.12], [-0.4, -0.38], [-0.1, -0.44], [0.2, -0.36], [0.5, -0.26], [0.6, 0.06], [0.44, 0.36], [0.1, 0.46], [-0.28, 0.42], [-0.54, 0.2]]);
    blob([[-0.42, -0.32], [-0.46, -0.5], [-0.3, -0.56], [-0.2, -0.4]]); blob([[0.24, -0.32], [0.28, -0.5], [0.44, -0.46], [0.46, -0.28]]);
    soft(TAN, 9); for (const [x, y, r] of [[-0.18, -0.06, 0.05], [0.2, -0.02, 0.04], [0.05, 0.16, 0.06], [-0.3, 0.2, 0.03], [0.36, 0.2, 0.03]]) { c.fillStyle = TAN; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  } else if (what === 'run') {
    // poured in one go with a shaking hand: a crescent that breaks at one end into drops
    ring(3); soft(MILK, 7);
    sweep([[-0.62, 0.3], [-0.5, -0.12], [-0.12, -0.38], [0.3, -0.32], [0.52, -0.02], [0.36, 0.2], [0.18, 0.12]], [0.1, 0.3, 0.09]);
    sweep([[-0.5, 0.46], [-0.1, 0.36], [0.26, 0.46], [0.6, 0.34]], [0.03, 0.09, 0.03]);
    for (const [x, y, r] of [[0.62, -0.26, 0.05], [0.7, -0.08, 0.03], [0.5, -0.42, 0.035]]) { c.fillStyle = MILK; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    soft(TAN, 4); sweep([[-0.5, 0.22], [-0.38, -0.1], [-0.08, -0.28], [0.26, -0.22]], [0.02, 0.05, 0.02], TAN);
  } else if (what === 'wave') {
    // three waves, the great one curling over
    soft(MILK, 4);
    for (const [y, w] of [[0.66, 0.05], [0.5, 0.075]]) sweep([[-0.8 + y * 0.3, y], [-0.4, y - 0.09], [0, y + 0.02], [0.4, y - 0.08], [0.8 - y * 0.3, y]], [0.015, w, 0.015]);
    blob([[-0.82, 0.3], [-0.6, 0.02], [-0.3, -0.36], [0.08, -0.56], [0.44, -0.46], [0.6, -0.2], [0.52, -0.02], [0.4, -0.06], [0.4, -0.2], [0.24, -0.28], [0.06, -0.2], [0.0, 0.02], [0.14, 0.24], [0.46, 0.32], [0.84, 0.24], [0.6, 0.4], [0, 0.44], [-0.5, 0.42]]);
    soft(TAN, 2);
    for (let i = 0; i < 6; i++) { const k = i / 6; sweep([[-0.62 + k * 0.5, 0.32 - k * 0.02], [-0.4 + k * 0.34, 0.0 - k * 0.06], [-0.14 + k * 0.2, -0.26 - k * 0.03], [0.12 + k * 0.1, -0.42 + k * 0.05]], [0.008, 0.026, 0.008], i % 2 ? TAN : '#c98d4e'); }
    soft(MILK, 2); c.fillStyle = MILK; for (const [x, y, r] of [[0.66, -0.36, 0.035], [0.74, -0.2, 0.022], [0.56, -0.56, 0.026], [0.3, -0.68, 0.02], [0.7, -0.5, 0.016]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  } else if (what === 'bay') {
    // 月牙湾 as from the summit: the crescent of sand, the water in ripples, two palms, the sun
    soft(MILK, 4);
    blob([[-0.78, -0.02], [-0.7, 0.36], [-0.4, 0.66], [0.02, 0.76], [0.44, 0.64], [0.72, 0.34], [0.78, -0.04], [0.62, 0.14], [0.36, 0.36], [0, 0.44], [-0.36, 0.36], [-0.62, 0.14]]);
    for (const [y, w] of [[0.18, 0.42], [0.04, 0.5], [-0.1, 0.4]]) sweep([[-w, y], [-w / 2, y - 0.045], [0, y + 0.01], [w / 2, y - 0.045], [w, y]], [0.008, 0.036, 0.008]);
    c.fillStyle = MILK; c.beginPath(); c.arc(0.06, -0.5, 0.15, 0, TAU); c.fill();
    soft(DEEP, 1.5);
    for (const [x, y, s, k] of [[-0.5, 0.42, 1, 1], [-0.38, 0.52, 0.78, -1]] as const) {
      sweep([[x, y], [x + 0.03 * k, y - 0.2 * s], [x + 0.1 * k, y - 0.4 * s]], [0.04 * s, 0.03 * s, 0.022 * s], DEEP);
      for (let a = 0; a < 6; a++) { const t = -2.9 + a * 0.52, tx = x + 0.1 * k, ty = y - 0.4 * s; sweep([[tx, ty], [tx + Math.cos(t) * 0.12 * s, ty + Math.sin(t) * 0.1 * s], [tx + Math.cos(t) * 0.22 * s, ty + Math.sin(t) * 0.1 * s + 0.07 * s]], [0.022 * s, 0.034 * s, 0.006], DEEP); }
    }
  } else {
    // a small fish that swims, bubbles before it
    soft(MILK, 4);
    blob([[-0.5, 0.02], [-0.36, -0.24], [-0.06, -0.36], [0.24, -0.26], [0.44, -0.04], [0.26, 0.18], [-0.04, 0.3], [-0.34, 0.22]]);
    blob([[0.36, -0.06], [0.58, -0.36], [0.76, -0.42], [0.7, -0.1], [0.62, 0.02], [0.72, 0.16], [0.74, 0.36], [0.54, 0.24]]);
    blob([[-0.08, -0.32], [0.08, -0.54], [0.26, -0.5], [0.2, -0.28]]);
    soft(TAN, 2);
    for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++) sweep([[-0.1 + i * 0.13, -0.13 + j * 0.13], [-0.045 + i * 0.13, -0.07 + j * 0.13], [-0.1 + i * 0.13, 0.0 + j * 0.13]], [0.008, 0.02, 0.008], '#c98d4e');
    sweep([[-0.23, -0.24], [-0.17, 0], [-0.24, 0.2]], [0.008, 0.026, 0.008], '#c98d4e');
    for (const y of [-0.26, -0.06, 0.18]) sweep([[0.5, -0.04 + y * 0.2], [0.6, y * 0.7], [0.7, y]], [0.006, 0.018, 0.006], '#c98d4e');
    soft(DEEP, 1); c.fillStyle = '#3a1b0c'; c.beginPath(); c.arc(-0.35, -0.05, 0.042, 0, TAU); c.fill(); c.fillStyle = '#fff8ea'; c.beginPath(); c.arc(-0.365, -0.066, 0.014, 0, TAU); c.fill();
    sweep([[-0.47, 0.08], [-0.41, 0.11], [-0.35, 0.09]], [0.006, 0.014, 0.006], '#3a1b0c');
    soft(MILK, 2); for (const [x, y, r] of [[-0.64, -0.12, 0.05], [-0.7, -0.3, 0.035], [-0.6, -0.44, 0.024]]) { c.lineWidth = 0.02; c.strokeStyle = MILK; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
    for (const [y, w] of [[0.6, 0.46], [0.74, 0.3]]) sweep([[-w, y], [-w / 2, y - 0.05], [0, y + 0.01], [w / 2, y - 0.05], [w, y]], [0.01, 0.045, 0.01]);
  }
  c.restore();
}
