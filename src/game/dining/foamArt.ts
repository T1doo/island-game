import { mulberry } from '../play/kit';

export type Sitter = 'dog' | 'cat';
type Pt = [number, number];

const COFFEE = '#a4662f', DARK = '#3a1b0c', MILK = '#f7ead4', TAN = '#d69e60', RIM = '#5f3315';
const TAU = Math.PI * 2, lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * A portrait in milk foam, drawn on a square canvas; the cup's rim is the circle that touches its sides, the guest sits below.
 * `skill` goes from 0 (a potato with ears) to 1 (that is really them). Unit: the radius of the cup.
 */
export function paintFoam(c: CanvasRenderingContext2D, who: Sitter, skill: number, seed: number): void {
  const n = c.canvas.width, R = n / 2, rnd = mulberry(seed), q = skill, dog = who === 'dog';
  const off = (a: number) => (rnd() - 0.5) * 2 * a * (1 - q);
  c.save();
  c.setTransform(R, 0, 0, R, R, R);
  c.lineCap = c.lineJoin = 'round';

  // the coffee: paler where milk has gone through it, dark at the wall of the cup, fine bubbles
  const g = c.createRadialGradient(0, 0.1, 0.1, 0, 0, 1);
  g.addColorStop(0, '#b9793f'); g.addColorStop(0.62, COFFEE); g.addColorStop(0.9, '#8a5024'); g.addColorStop(1, RIM);
  c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
  for (let i = 0; i < 900; i++) {
    const a = rnd() * TAU, r = Math.sqrt(rnd()) * 0.98;
    c.fillStyle = rnd() < 0.5 ? 'rgba(247,234,212,0.13)' : 'rgba(70,35,14,0.13)';
    c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r, 0.004 + rnd() * 0.009, 0, TAU); c.fill();
  }
  // where the milk was poured in, a pale wave runs round behind the picture
  c.strokeStyle = 'rgba(247,234,212,0.2)';
  for (let i = 0; i < 3; i++) { c.lineWidth = 0.05 - i * 0.012; c.beginPath(); c.arc(0, 0.02, 0.76 + i * 0.075, 0.35 + i * 0.2 + off(0.4), Math.PI - 0.35 - i * 0.2 + off(0.4)); c.stroke(); }

  const soft = (color: string, blur: number) => { c.shadowColor = color; c.shadowBlur = blur * n / 512; };
  const closed = (p: Pt[]) => {
    c.beginPath();
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (i) c.quadraticCurveTo(a[0], a[1], m[0], m[1]); else { const z = p[p.length - 1]; c.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); c.quadraticCurveTo(a[0], a[1], m[0], m[1]); } }
    c.closePath();
  };
  /** A line scratched with the needle: the less skill, the more it wanders. */
  const scratch = (p: Pt[], w: number, color = DARK) => {
    c.strokeStyle = color; c.lineWidth = w; c.beginPath();
    const s = p.map(([x, y]): Pt => [x + off(0.03), y + off(0.03)]);
    c.moveTo(s[0][0], s[0][1]);
    for (let i = 1; i < s.length - 1; i++) c.quadraticCurveTo(s[i][0], s[i][1], i === s.length - 2 ? s[i + 1][0] : (s[i][0] + s[i + 1][0]) / 2, i === s.length - 2 ? s[i + 1][1] : (s[i][1] + s[i + 1][1]) / 2);
    if (s.length === 2) c.lineTo(s[1][0], s[1][1]);
    c.stroke();
  };

  // ---- the head: a lying potato that turns into a face
  const cy = lerp(0.04, 0.1, q), tilt = -0.42 * (1 - q);
  const face = (a: number): number => {          // a = 0 at the crown, clockwise
    const side = Math.sin(a) ** 2, down = Math.max(0, -Math.cos(a));
    return dog ? 0.5 + 0.13 * side + 0.05 * down - 0.05 * Math.exp(-(((Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) - 2.45) / 0.3) ** 2)) : 0.47 + 0.15 * side - 0.02 * down;
  };
  const lump = (a: number): number => { const b = a - tilt; return 1 / Math.hypot(Math.sin(b) / 0.68, Math.cos(b) / 0.45) * (1 + 0.05 * Math.cos(3 * b + 0.9) + 0.035 * Math.cos(5 * b + 2)); };
  const head = (k = 1): Pt[] => Array.from({ length: 40 }, (_, i): Pt => { const a = i / 40 * TAU, r = lerp(lump(a), face(a), q) * k; return [Math.sin(a) * r, cy - Math.cos(a) * r]; });

  const ear = (s: number, k: number, color: string, shrink = 0) => {
    const at = s * lerp(0.62, dog ? 0.62 : 0.66, q) + (s < 0 ? -0.1 : 0.22) * (1 - q), size = lerp(s < 0 ? 0.6 : 0.92, 1, q) * k;
    const r = lerp(lump(at), face(at), q) - 0.1, bx = Math.sin(at) * r, by = cy - Math.cos(at) * r, w = (dog ? 0.17 : 0.19) * size, h = (dog ? 0.36 : 0.4) * size;
    const lean = at * lerp(1.15, dog ? 0.42 : 0.5, q) + (s > 0 ? 0.5 : -0.1) * (1 - q), ux = Math.sin(lean), uy = -Math.cos(lean), o = shrink * h;
    const p = (u: number, v: number): Pt => [bx - uy * u + ux * (v + o), by + ux * u + uy * (v + o)];
    const [a, b, t, l, m] = [p(-w, 0), p(w, 0), p(0, h), p(-w * 0.72, h * 0.6), p(w * 0.72, h * 0.6)];
    c.fillStyle = color; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(l[0], l[1], t[0], t[1]); c.quadraticCurveTo(m[0], m[1], b[0], b[1]); c.closePath(); c.fill();
    c.lineWidth = 0.05 * k; c.strokeStyle = color; c.stroke();
  };
  soft(MILK, 9);
  for (const s of [-1, 1]) ear(s, 1, MILK);
  const coat = Math.max(0, (q - 0.45) / 0.55);          // the brown of the crema, once the hand has learned to leave some of it standing
  if (coat > 0) { soft(MILK, 0); c.globalAlpha = 0.35 + 0.6 * coat; for (const s of [-1, 1]) { ear(s, 0.92, TAN); ear(s, 0.5, '#8d5327', 0.16); } c.globalAlpha = 1; soft(MILK, 5); }
  c.fillStyle = MILK; closed(head()); c.fill();
  soft(MILK, 0);

  // ---- the coat
  if (coat > 0) {
    c.save();
    c.globalAlpha = 0.35 + 0.6 * coat;
    closed(head(0.985)); c.clip();
    soft(TAN, 10);
    c.fillStyle = c.strokeStyle = TAN;
    if (dog) {          // a shiba: brown above, white cheeks, muzzle and a spot over each eye
      c.beginPath(); c.moveTo(-0.8, -0.75); c.lineTo(0.8, -0.75); c.lineTo(0.8, 0.02); c.quadraticCurveTo(0.5, 0.12, 0.35, 0.16); c.quadraticCurveTo(0.14, 0.1, 0.1, 0.0); c.quadraticCurveTo(0, -0.1, -0.1, 0.0); c.quadraticCurveTo(-0.14, 0.1, -0.35, 0.16); c.quadraticCurveTo(-0.5, 0.12, -0.8, 0.02); c.closePath(); c.fill();
      soft(MILK, 5); c.fillStyle = MILK;
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.17, -0.135, 0.058, 0.034, s * 0.35, 0, TAU); c.fill(); }
    } else {            // a tabby: an M on the brow, stripes on the cheeks
      for (const x of [-0.17, -0.06, 0.06, 0.17]) { c.lineWidth = 0.055; c.beginPath(); c.moveTo(x * 1.25, -0.44); c.quadraticCurveTo(x * 1.1, -0.3, x * (Math.abs(x) > 0.1 ? 1.5 : 0.7), -0.15); c.stroke(); }
      for (const s of [-1, 1]) for (const y of [0.0, 0.12, 0.24]) { c.lineWidth = 0.05; c.beginPath(); c.moveTo(s * 0.68, y - 0.04); c.quadraticCurveTo(s * 0.54, y, s * 0.43, y + 0.03); c.stroke(); }
    }
    soft(TAN, 0);
    c.restore();
  }

  // ---- the face, scratched in with a needle dipped in the coffee
  soft(DARK, 1.5);
  const ey = lerp(-0.02, dog ? 0.02 : 0.03, q), ex = lerp(0.17, dog ? 0.2 : 0.23, q);
  for (const s of [-1, 1]) {
    const x = s * ex + off(0.05) + 0.1 * (1 - q) * s * (s > 0 ? 1 : 0), y = ey + (s < 0 ? -0.09 : 0.07) * (1 - q), r = lerp(s < 0 ? 0.036 : 0.066, dog ? 0.06 : 0.066, q);
    c.fillStyle = DARK; c.beginPath(); c.ellipse(x, y, r, r * lerp(1, dog ? 1.05 : 1.18, q), 0, 0, TAU); c.fill();
    if (q > 0.7) { soft(DARK, 0); c.fillStyle = '#fff8ea'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.42, r * 0.33, 0, TAU); c.arc(x + r * 0.35, y + r * 0.35, r * 0.15, 0, TAU); c.fill(); soft(DARK, 1.5); }
  }
  const nx = off(0.08), ny = lerp(0.14, dog ? 0.2 : 0.19, q), nw = dog ? 0.075 : 0.048;
  if (q > 0.1) {
    c.fillStyle = DARK; closed([[nx - nw, ny - nw * 0.55], [nx, ny - nw * 0.75], [nx + nw, ny - nw * 0.55], [nx + nw * 0.55, ny + nw * 0.45], [nx, ny + nw * 0.8], [nx - nw * 0.55, ny + nw * 0.45]]); c.fill();
    scratch([[nx, ny + nw * 0.6], [nx, ny + nw + 0.045]], 0.02);
    const my = ny + nw + 0.045, mw = dog ? 0.13 : 0.105;
    for (const s of [-1, 1]) scratch([[nx, my], [nx + s * mw * 0.45, my + 0.075], [nx + s * mw, my + 0.005]], 0.022);
    if (dog && q > 0.95) { soft('#b4623f', 2); c.fillStyle = '#c9775a'; c.beginPath(); c.ellipse(0, my + 0.095, 0.042, 0.058, 0, 0, TAU); c.fill(); soft(DARK, 1); scratch([[0, my + 0.075], [0, my + 0.12]], 0.01, '#9a5236'); }
  } else scratch([[-0.1, 0.17], [-0.02, 0.2], [0.07, 0.155], [0.16, 0.19]], 0.026);
  if (!dog && q > 0.1) for (const s of [-1, 1]) for (let i = 0; i < (q < 0.5 ? 2 : 3); i++) scratch([[s * 0.2, 0.2 + i * 0.045], [s * 0.36, 0.17 + i * 0.06], [s * 0.52, 0.15 + i * 0.09 + off(0.05)]], 0.014);
  if (dog && q > 0.5) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { c.fillStyle = DARK; c.beginPath(); c.arc(s * (0.15 + i * 0.05), ny + 0.035 + i * 0.03, 0.009, 0, TAU); c.fill(); }
  // and when it is right, a heart beside it
  if (q > 0.95) {
    soft(MILK, 5); c.fillStyle = MILK;
    for (const [x, y, s] of [[0.68, 0.5, 0.085], [-0.73, 0.4, 0.05]]) { c.beginPath(); c.moveTo(x, y + s); c.bezierCurveTo(x - s * 1.7, y - s * 0.2, x - s * 0.8, y - s * 1.3, x, y - s * 0.4); c.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.7, y - s * 0.2, x, y + s); c.fill(); }
  }
  c.restore();
}
