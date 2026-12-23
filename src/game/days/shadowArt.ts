/**
 * The pictures of the shadow theatre: puppets of dyed, pierced leather against a lit cloth. Everything is drawn in
 * metres of the cloth, x from -1.8 to 1.8 and y from 0 (the lower edge) up to 2.
 */
export const CLOTH = { w: 3.6, h: 2 };
type C = CanvasRenderingContext2D;

export interface Fisher { x: number; y: number; tilt: number; /** 1 looks to the right */ face: number; /** the oar, -1 to 1 */ row: number; /** the rod: 0 down, 1 up and out */ rod: number; /** where the line ends, or none */ line?: [number, number]; /** the free arm raised, 0 to 1 */ wave?: number }
export interface Fish { x: number; y: number; turn: number; face: number; size: number; swim: number; glow?: number }
export interface Crane { x: number; y: number; face: number; flap: number; size?: number }

const INK = 'rgba(38,16,10,0.94)', RED = 'rgba(176,34,22,0.88)', GREEN = 'rgba(24,104,78,0.86)', AMBER = 'rgba(224,138,28,0.88)', BLUE = 'rgba(26,74,128,0.84)', SKIN = 'rgba(214,140,88,0.9)', HOLE = 'rgba(255,226,160,0.92)';

const shape = (c: C, fill: string, draw: () => void, edge = 0.012): void => { c.beginPath(); draw(); c.fillStyle = fill; c.fill(); if (edge) { c.lineWidth = edge; c.strokeStyle = INK; c.stroke(); } };
const dot = (c: C, x: number, y: number, r: number, fill = HOLE): void => { c.beginPath(); c.arc(x, y, r, 0, 6.284); c.fillStyle = fill; c.fill(); };
const line = (c: C, w: number, color: string, ...p: number[]): void => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.lineWidth = w; c.strokeStyle = color; c.stroke(); };
const at = (c: C, x: number, y: number, turn: number, sx: number, sy: number, draw: () => void): void => { c.save(); c.translate(x, y); c.rotate(turn); c.scale(sx, sy); draw(); c.restore(); };

/** A limb of two pieces pinned together, from (x, y) to the hand; `bow` bends the elbow to one side. */
function arm(c: C, x: number, y: number, hx: number, hy: number, sleeve: string, bow = 1): void {
  const dx = hx - x, dy = hy - y, d = Math.min(0.33, Math.hypot(dx, dy)) || 0.01, k = Math.sqrt(Math.max(0, 0.0289 - d * d / 4)) * bow, l = Math.hypot(dx, dy) || 1;
  const ex = x + dx / 2 - dy / l * k, ey = y + dy / 2 + dx / l * k;
  c.lineCap = 'round';
  line(c, 0.085, INK, x, y, ex, ey); line(c, 0.066, sleeve, x, y, ex, ey);
  line(c, 0.066, INK, ex, ey, hx, hy); line(c, 0.046, sleeve, ex, ey, hx, hy);
  dot(c, x, y, 0.014); dot(c, ex, ey, 0.012); dot(c, hx, hy, 0.03, SKIN);
}

export function fisher(c: C, f: Fisher): void {
  at(c, f.x, f.y, f.tilt, f.face, 1, () => {
    // the boat: a sampan with a mat roof
    shape(c, 'rgba(120,58,24,0.92)', () => { c.moveTo(-0.62, 0.13); c.quadraticCurveTo(-0.5, -0.1, -0.2, -0.12); c.lineTo(0.3, -0.12); c.quadraticCurveTo(0.56, -0.08, 0.72, 0.19); c.quadraticCurveTo(0.4, 0.07, 0, 0.06); c.quadraticCurveTo(-0.4, 0.06, -0.62, 0.13); });
    for (let k = 0; k < 9; k++) dot(c, -0.44 + k * 0.115, -0.015 + 0.006 * Math.abs(k - 4), 0.017);
    line(c, 0.011, HOLE, -0.42, -0.06, 0.42, -0.06);
    shape(c, 'rgba(196,132,52,0.88)', () => { c.moveTo(-0.5, 0.08); c.bezierCurveTo(-0.5, 0.42, -0.08, 0.42, -0.08, 0.07); });
    for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(-0.29, 0.07, 0.19 - k * 0.045, 0.24 - k * 0.055, 0, 0, Math.PI); c.lineWidth = 0.008; c.strokeStyle = INK; c.stroke(); }
    // the oar behind him
    const ox = 0.1 + 0.13 * f.row;
    line(c, 0.026, INK, ox, 0.42, 0.34 - 0.2 * f.row, -0.24); shape(c, 'rgba(120,58,24,0.92)', () => c.ellipse(0.36 - 0.215 * f.row, -0.29, 0.035, 0.1, 0.35 - 0.3 * f.row, 0, 6.284));
    const lean = -0.1 * f.row - 0.1 * f.rod;
    at(c, 0.16, 0.07, lean, 1, 1, () => {
      // legs and robe
      shape(c, 'rgba(30,60,90,0.9)', () => { c.moveTo(-0.1, 0); c.lineTo(-0.07, 0.2); c.lineTo(0.09, 0.2); c.lineTo(0.12, 0); });
      shape(c, GREEN, () => { c.moveTo(-0.12, 0.13); c.quadraticCurveTo(-0.13, 0.4, -0.06, 0.52); c.lineTo(0.07, 0.52); c.quadraticCurveTo(0.12, 0.36, 0.15, 0.13); c.quadraticCurveTo(0, 0.08, -0.12, 0.13); });
      for (let k = 0; k < 4; k++) for (let j = 0; j < 3; j++) dot(c, -0.07 + k * 0.05 + (j % 2) * 0.02, 0.18 + j * 0.055, 0.0115);
      line(c, 0.03, RED, -0.11, 0.33, 0.12, 0.33);
      // the head: a profile, a beard, a wide hat
      shape(c, SKIN, () => { c.moveTo(-0.055, 0.52); c.quadraticCurveTo(-0.09, 0.66, -0.02, 0.7); c.lineTo(0.05, 0.7); c.quadraticCurveTo(0.075, 0.65, 0.07, 0.62); c.lineTo(0.105, 0.592); c.lineTo(0.072, 0.58); c.lineTo(0.075, 0.545); c.lineTo(0.02, 0.51); });
      shape(c, 'rgba(236,226,206,0.95)', () => { c.moveTo(0.078, 0.56); c.quadraticCurveTo(0.12, 0.46, 0.09, 0.36); c.quadraticCurveTo(0.03, 0.42, 0.0, 0.54); }, 0.007);
      line(c, 0.011, INK, 0.025, 0.628, 0.062, 0.622); dot(c, 0.045, 0.612, 0.008, INK);
      shape(c, AMBER, () => { c.moveTo(-0.22, 0.655); c.quadraticCurveTo(-0.06, 0.72, 0.0, 0.85); c.quadraticCurveTo(0.08, 0.71, 0.24, 0.655); c.quadraticCurveTo(0.01, 0.69, -0.22, 0.655); });
      for (let k = -2; k <= 2; k++) line(c, 0.006, INK, 0.0, 0.83, k * 0.08, 0.68);
      if (f.rod > 0.02) {
        const hx = 0.24, hy = 0.3 + 0.16 * f.rod, tx = hx + 0.55 - 0.1 * f.rod, ty = hy + 0.05 + 0.42 * f.rod;
        c.lineCap = 'round'; c.beginPath(); c.moveTo(hx - 0.12, hy - 0.06); c.quadraticCurveTo(hx + 0.25, hy + 0.32 * f.rod + 0.06, tx, ty); c.lineWidth = 0.014; c.strokeStyle = INK; c.stroke();
        arm(c, 0.03, 0.47, hx, hy, GREEN, -1);
        arm(c, 0.03, 0.47, hx - 0.1, hy - 0.05, GREEN, -1);
      } else {
        arm(c, 0.02, 0.47, ox - 0.16 + 0.03, 0.33, GREEN, -1);
        arm(c, 0.02, 0.47, 0.2 + 0.05 * (f.wave ?? 0), 0.3 + 0.4 * (f.wave ?? 0), GREEN, -1);
      }
    });
  });
  if (f.line && f.rod > 0.02) { const [tx, ty] = rodTip(f); c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo((tx + f.line[0]) / 2 + 0.04, (ty + f.line[1]) / 2 - 0.05, f.line[0], f.line[1]); c.lineWidth = 0.006; c.strokeStyle = INK; c.stroke(); }
}
/** Where the line leaves the rod. */
export function rodTip(f: Fisher): [number, number] {
  const lean = -0.1 * f.row - 0.1 * f.rod, lx = 0.79 - 0.1 * f.rod, ly = 0.35 + 0.58 * f.rod, x = 0.16 + lx * Math.cos(lean) - ly * Math.sin(lean), y = 0.07 + lx * Math.sin(lean) + ly * Math.cos(lean), sx = x * f.face;
  return [f.x + sx * Math.cos(f.tilt) - y * Math.sin(f.tilt), f.y + sx * Math.sin(f.tilt) + y * Math.cos(f.tilt)];
}

export function fish(c: C, f: Fish): void {
  if (f.glow) { const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, 0.75 * f.size); g.addColorStop(0, `rgba(255,214,90,${0.55 * f.glow})`); g.addColorStop(1, 'rgba(255,200,80,0)'); c.fillStyle = g; c.fillRect(f.x - 0.8, f.y - 0.8, 1.6, 1.6); }
  at(c, f.x, f.y, f.turn, f.face * f.size, f.size, () => {
    const w = Math.sin(f.swim) * 0.35;
    // tail: two pinned pieces swinging one after the other
    at(c, -0.3, 0, w, 1, 1, () => {
      shape(c, RED, () => { c.moveTo(0.08, 0.1); c.quadraticCurveTo(-0.1, 0.08, -0.16, 0.05); c.lineTo(-0.16, -0.05); c.quadraticCurveTo(-0.1, -0.08, 0.08, -0.1); });
      at(c, -0.15, 0, w * 1.3, 1, 1, () => {
        shape(c, AMBER, () => { c.moveTo(0.02, 0); c.bezierCurveTo(-0.08, 0.1, -0.16, 0.26, -0.34, 0.3); c.quadraticCurveTo(-0.22, 0.1, -0.24, 0); c.quadraticCurveTo(-0.22, -0.1, -0.34, -0.3); c.bezierCurveTo(-0.16, -0.26, -0.08, -0.1, 0.02, 0); });
        for (const s of [1, -1]) for (let k = 0; k < 3; k++) line(c, 0.009, HOLE, -0.07 - k * 0.02, s * (0.05 + k * 0.02), -0.2 - k * 0.025, s * (0.11 + k * 0.055));
      });
      dot(c, -0.15, 0, 0.014);
    });
    // fins
    shape(c, AMBER, () => { c.moveTo(-0.2, 0.15); c.quadraticCurveTo(-0.16, 0.34, 0.06, 0.36); c.quadraticCurveTo(0.08, 0.28, 0.18, 0.17); });
    for (let k = 0; k < 5; k++) line(c, 0.008, HOLE, -0.13 + k * 0.05, 0.18, -0.08 + k * 0.03, 0.27);
    shape(c, AMBER, () => { c.moveTo(-0.08, -0.15); c.quadraticCurveTo(-0.16, -0.28, -0.24, -0.27); c.quadraticCurveTo(-0.2, -0.16, -0.18, -0.13); });
    // body
    shape(c, RED, () => { c.moveTo(0.5, 0.0); c.bezierCurveTo(0.36, 0.24, -0.1, 0.27, -0.3, 0.1); c.lineTo(-0.3, -0.1); c.bezierCurveTo(-0.1, -0.24, 0.36, -0.2, 0.5, 0.0); });
    for (let k = 0; k < 6; k++) for (let j = -2; j <= 2; j++) { const x = -0.24 + k * 0.075 + (j & 1) * 0.036, y = j * 0.062 * (1 - 0.06 * Math.abs(k - 3)); c.beginPath(); c.arc(x, y, 0.034, -1.35, 1.35); c.lineWidth = 0.013; c.strokeStyle = HOLE; c.stroke(); }
    // gill, eye, whiskers
    c.beginPath(); c.arc(0.17, 0, 0.17, -1.05, 1.05); c.lineWidth = 0.02; c.strokeStyle = INK; c.stroke();
    dot(c, 0.36, 0.055, 0.042, HOLE); dot(c, 0.37, 0.055, 0.021, INK);
    line(c, 0.012, INK, 0.5, 0.0, 0.42, -0.03);
    for (const s of [1, 0.4]) { c.beginPath(); c.moveTo(0.46, -0.02); c.quadraticCurveTo(0.56, -0.06, 0.52 + 0.08 * s, -0.17 * s - 0.05 + 0.02 * Math.sin(f.swim)); c.lineWidth = 0.009; c.strokeStyle = INK; c.stroke(); }
    at(c, 0.1, -0.06, -0.5 + 0.4 * Math.sin(f.swim * 0.7), 1, 1, () => { shape(c, AMBER, () => { c.moveTo(0.03, 0.03); c.quadraticCurveTo(-0.06, -0.12, -0.2, -0.14); c.quadraticCurveTo(-0.14, -0.02, 0.0, 0.03); }); });
  });
}

export function crane(c: C, b: Crane): void {
  at(c, b.x, b.y, 0, b.face * (b.size ?? 1), b.size ?? 1, () => {
    const w = Math.sin(b.flap);
    line(c, 0.013, INK, -0.2, -0.03, -0.52, -0.08); line(c, 0.013, INK, -0.2, -0.05, -0.5, -0.13);
    for (const s of [0.75, 1]) at(c, 0.0, 0.05, (s < 1 ? 0.25 : 0) + w * 0.75, s, s, () => {
      shape(c, s < 1 ? 'rgba(180,170,150,0.9)' : 'rgba(244,234,212,0.95)', () => { c.moveTo(0.12, 0); c.quadraticCurveTo(0.1, 0.32, -0.06, 0.58); c.lineTo(-0.12, 0.5); c.lineTo(-0.17, 0.44); c.lineTo(-0.2, 0.34); c.lineTo(-0.23, 0.24); c.lineTo(-0.22, 0.1); c.lineTo(-0.16, 0); }, 0.01);
      for (let k = 0; k < 5; k++) line(c, 0.022, INK, -0.085 - k * 0.034, 0.53 - k * 0.1, -0.03 - k * 0.026, 0.4 - k * 0.085);
    });
    shape(c, 'rgba(244,234,212,0.96)', () => { c.moveTo(0.2, 0.06); c.quadraticCurveTo(0.0, 0.14, -0.26, 0.0); c.quadraticCurveTo(-0.02, -0.12, 0.2, 0.0); }, 0.01);
    shape(c, INK, () => { c.moveTo(-0.16, 0.03); c.lineTo(-0.36, 0.04); c.lineTo(-0.3, -0.04); c.lineTo(-0.14, -0.05); }, 0);
    c.beginPath(); c.moveTo(0.18, 0.03); c.quadraticCurveTo(0.34, 0.05, 0.42, 0.18); c.lineWidth = 0.045; c.strokeStyle = INK; c.stroke(); c.lineWidth = 0.028; c.strokeStyle = 'rgba(244,234,212,0.95)'; c.stroke();
    dot(c, 0.43, 0.2, 0.036, INK); dot(c, 0.43, 0.222, 0.022, RED); line(c, 0.014, INK, 0.45, 0.2, 0.6, 0.2);
  });
}

/** A dragon: a chain of scaled rings behind a horned head. `p` runs from the head to the tail, x and y in turn. */
export function dragon(c: C, p: Float32Array, breath: number, time: number): void {
  const n = p.length / 2;
  for (let i = n - 1; i > 0; i--) {
    const x = p[i * 2], y = p[i * 2 + 1], a = Math.atan2(p[i * 2 - 1] - y, p[i * 2 - 2] - x), r = 0.115 * (1 - (i / n) ** 2.2) + 0.018;
    at(c, x, y, a, 1, 1, () => {
      shape(c, i % 2 ? GREEN : BLUE, () => c.ellipse(0, 0, 0.082, r, 0, 0, 6.284), 0.009);
      shape(c, RED, () => { c.moveTo(-0.05, r * 0.9); c.lineTo(-0.045, r + 0.062); c.lineTo(0.035, r * 0.92); }, 0.007);
      dot(c, 0.01, -r * 0.35, r * 0.2); dot(c, 0.01, r * 0.35, r * 0.2);
      if (i === 5 || i === 13) for (const s of [-1, 1]) line(c, 0.022, INK, 0, -r * 0.8, 0.05 * s, -r - 0.09, 0.05 * s + 0.05, -r - 0.11);
    });
  }
  const a = Math.atan2(p[1] - p[3], p[0] - p[2]), flip = Math.cos(a) < 0 ? -1 : 1;
  at(c, p[0], p[1], a, 1, flip, () => {
    if (breath > 0) for (let k = 0; k < 7; k++) { const u = (k / 7 + time * 1.7) % 1; dot(c, 0.3 + 0.7 * u, 0.02 * Math.sin(k * 5 + time * 20) * (1 + 3 * u), 0.03 + 0.09 * u, `rgba(255,${Math.round(190 - 120 * u)},40,${0.7 * breath * (1 - u)})`); }
    shape(c, RED, () => { c.moveTo(-0.08, 0.12); c.quadraticCurveTo(-0.22, 0.2, -0.24, 0.06); c.quadraticCurveTo(-0.3, -0.04, -0.2, -0.1); c.lineTo(-0.06, -0.12); }, 0.009);       // mane
    shape(c, GREEN, () => { c.moveTo(-0.12, 0.1); c.quadraticCurveTo(0.02, 0.19, 0.12, 0.09); c.quadraticCurveTo(0.24, 0.1, 0.28, 0.04); c.lineTo(0.12, 0.0); c.lineTo(0.24, -0.06); c.quadraticCurveTo(0.1, -0.13, -0.12, -0.1); });
    c.lineCap = 'round'; line(c, 0.026, INK, -0.02, 0.13, -0.12, 0.24, -0.22, 0.27); line(c, 0.018, INK, -0.12, 0.24, -0.1, 0.31);
    dot(c, 0.06, 0.075, 0.036, HOLE); dot(c, 0.07, 0.075, 0.018, INK);
    for (let k = 0; k < 3; k++) dot(c, -0.08 + k * 0.045, -0.04, 0.013);
    c.beginPath(); c.moveTo(0.25, 0.05); c.quadraticCurveTo(0.36, 0.16 + 0.03 * Math.sin(time * 4), 0.26, 0.24 + 0.03 * Math.sin(time * 3)); c.lineWidth = 0.01; c.strokeStyle = INK; c.stroke();
  });
}

/** Rows of scalloped waves up to `level`; `rough` makes them high and dark. */
export function sea(c: C, level: number, rough: number, time: number, front: boolean): void {
  const rows = front ? [[level - 0.12, 0.62, 1], [level - 0.27, 0.8, -1]] : [[level, 0.45, 1]];
  for (const [y0, dark, way] of rows) {
    const top = (x: number) => y0 + (0.03 + 0.15 * rough) * Math.sin(x * 2.1 + time * way * (0.6 + rough) + y0 * 9) + 0.05 * rough * Math.sin(x * 5 - time * 1.6);
    c.beginPath(); c.moveTo(-1.9, -0.1);
    for (let x = -1.9; x <= 1.9; x += 0.05) c.lineTo(x, top(x) + 0.035 * Math.abs(Math.sin(x * 11 + time * way * 0.8)));
    c.lineTo(1.9, -0.1); c.closePath();
    c.fillStyle = `rgba(${Math.round(30 - 12 * rough)},${Math.round(98 - 50 * rough)},${Math.round(124 - 40 * rough)},${dark})`; c.fill(); c.lineWidth = 0.012; c.strokeStyle = 'rgba(255,232,176,0.75)'; c.stroke();
    if (!front) continue;
    const roll = ((time * way * 0.09) % 0.3 + 0.3) % 0.3;
    for (let k = -7; k <= 7; k++) { const x = k * 0.3 + roll, y = top(x) - 0.05; for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(x, y - 0.03, 0.115 - j * 0.036, 0.2, 2.94); c.lineWidth = 0.009; c.strokeStyle = `rgba(255,232,176,${0.5 - j * 0.1})`; c.stroke(); } }
  }
}

export function moon(c: C, x: number, y: number, r: number, glow: number): void {
  const g = c.createRadialGradient(x, y, r * 0.8, x, y, r * 2.6); g.addColorStop(0, `rgba(255,250,214,${0.8 * glow})`); g.addColorStop(1, 'rgba(255,240,190,0)');
  c.fillStyle = g; c.fillRect(x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2);
  dot(c, x, y, r, `rgba(255,252,232,${glow})`);
}

/** The curling clouds of old embroidery. */
export function cloud(c: C, x: number, y: number, s: number, color: string): void {
  at(c, x, y, 0, s, s, () => {
    shape(c, color, () => { c.moveTo(-0.42, 0); c.quadraticCurveTo(-0.4, 0.13, -0.24, 0.1); c.quadraticCurveTo(-0.18, 0.25, 0.0, 0.2); c.quadraticCurveTo(0.16, 0.27, 0.21, 0.11); c.quadraticCurveTo(0.4, 0.14, 0.42, 0); c.quadraticCurveTo(0.0, -0.05, -0.42, 0); }, 0.01);
    for (const [u, v, r] of [[-0.21, 0.07, 0.045], [0.0, 0.11, 0.06], [0.2, 0.06, 0.042]]) { c.beginPath(); c.arc(u, v, r, -0.6, 4.2); c.lineWidth = 0.012; c.strokeStyle = HOLE; c.stroke(); }
  });
}

export function palm(c: C, x: number, y: number, s: number, sway: number): void {
  at(c, x, y, 0, s, s, () => {
    c.beginPath(); c.moveTo(-0.05, 0); c.quadraticCurveTo(0.02, 0.5, 0.2, 0.86); c.lineTo(0.24, 0.84); c.quadraticCurveTo(0.1, 0.5, 0.06, 0); c.closePath(); c.fillStyle = 'rgba(92,48,24,0.92)'; c.fill(); c.lineWidth = 0.01; c.strokeStyle = INK; c.stroke();
    for (let k = 0; k < 7; k++) at(c, 0.22, 0.86, -0.35 + k * 0.62 + 0.05 * Math.sin(sway + k), 1, 1, () => { shape(c, GREEN, () => { c.moveTo(0, 0); c.quadraticCurveTo(0.24, 0.13, 0.46, -0.06); c.quadraticCurveTo(0.24, 0.02, 0, 0); }, 0.008); });
  });
}

/** The far hills and the lamp's warm light on the cloth; `night` 0 to 1 turns it blue. */
export function backdrop(c: C, night: number, lamp: number): void {
  const g = c.createRadialGradient(0, 0.55, 0.1, 0, 0.8, 2.3), k = lamp;
  const mix = (a: number[], b: number[]) => `rgb(${a.map((v, i) => Math.round((v + (b[i] - v) * night) * k)).join(',')})`;
  g.addColorStop(0, mix([255, 240, 196], [226, 226, 214])); g.addColorStop(0.55, mix([250, 206, 128], [150, 168, 190])); g.addColorStop(1, mix([196, 116, 50], [48, 62, 104]));
  c.fillStyle = g; c.fillRect(-1.8, 0, 3.6, 2);
}
export function hills(c: C, night: number): void {
  c.beginPath(); c.moveTo(-1.85, 0); c.lineTo(-1.85, 0.72);
  for (const [x, y, a, b] of [[-1.5, 1.02, -1.25, 0.8], [-0.95, 0.96, -0.7, 0.72], [-0.3, 0.8, 0.1, 0.62], [0.9, 0.68, 1.2, 0.8], [1.55, 1.0, 1.85, 0.74]]) c.quadraticCurveTo(x, y, a, b);
  c.lineTo(1.85, 0); c.closePath(); c.fillStyle = night > 0.5 ? 'rgba(40,56,96,0.35)' : 'rgba(150,88,60,0.3)'; c.fill();
}
