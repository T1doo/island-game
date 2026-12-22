import { moonAge, type Kind } from './catalogue';

const TAU = Math.PI * 2;
/** The same row of numbers every time. */
export function dice(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sheet = (n: number, h = n): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = n; c.height = h; return [c, c.getContext('2d')!]; };
const rgb = (c: number[], a = 1): string => `rgba(${c.map((v) => Math.round(v)).join()},${a})`;
/** colour of a star, from blue over white to orange */
export const tint = (k: number): number[] => (k < 0 ? [255 + k * 95, 255 + k * 62, 255] : [255, 255 - k * 85, 255 - k * 150]);

function soft(x: CanvasRenderingContext2D, px: number, py: number, r: number, c: number[], a: number, core = 0): void {
  const g = x.createRadialGradient(px, py, r * core, px, py, r);
  g.addColorStop(0, rgb(c, a)); g.addColorStop(0.45, rgb(c, a * 0.36)); g.addColorStop(1, rgb(c, 0));
  x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
}
/** Light and shade that lie over a ball. */
function ball(x: CanvasRenderingContext2D, n: number, r: number): void {
  const g = x.createRadialGradient(n / 2 - r * 0.25, n / 2 - r * 0.2, r * 0.2, n / 2, n / 2, r);
  g.addColorStop(0, 'rgba(255,255,255,.08)'); g.addColorStop(0.7, 'rgba(0,0,0,.05)'); g.addColorStop(1, 'rgba(0,0,0,.62)');
  x.fillStyle = g; x.beginPath(); x.arc(n / 2, n / 2, r + 0.5, 0, TAU); x.fill();
}

function moon(): HTMLCanvasElement {
  const n = 640, R = 300, [c, x] = sheet(n), rnd = dice(7);
  x.save(); x.beginPath(); x.arc(n / 2, n / 2, R, 0, TAU); x.clip();
  x.fillStyle = '#d9d5c8'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 900; i++) { const r = 4 + rnd() * 26; soft(x, rnd() * n, rnd() * n, r, rnd() < 0.5 ? [255, 252, 240] : [150, 148, 140], 0.1); }
  // the seas, where they really lie
  for (const [u, v, r, k] of [[-0.42, -0.38, 0.36, 0.7], [-0.62, -0.02, 0.36, 0.62], [-0.55, 0.22, 0.24, 0.5], [0.18, -0.36, 0.22, 0.72], [0.36, -0.12, 0.25, 0.74], [0.62, -0.02, 0.17, 0.62], [0.52, 0.2, 0.15, 0.5], [0.74, -0.32, 0.13, 0.75], [-0.3, 0.42, 0.18, 0.5], [-0.62, 0.45, 0.1, 0.6], [0, -0.78, 0.16, 0.35], [-0.2, -0.82, 0.18, 0.35]] as const) {
    for (let j = 0; j < 16; j++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.62; soft(x, n / 2 + (u + Math.cos(a) * d) * R, n / 2 + (v + Math.sin(a) * d) * R, r * R * (0.4 + rnd() * 0.42), [92, 94, 100], k * 0.24); }
  }
  // craters: a bright rim on one side, shade on the other; three of them with rays
  const pit = (px: number, py: number, r: number, deep: number): void => {
    x.lineWidth = Math.max(0.8, r * 0.26);
    x.strokeStyle = `rgba(255,253,245,${0.5 * deep})`; x.beginPath(); x.arc(px, py, r, Math.PI * 0.1, Math.PI * 1.1); x.stroke();
    x.strokeStyle = `rgba(70,68,66,${0.5 * deep})`; x.beginPath(); x.arc(px, py, r, Math.PI * 1.1, Math.PI * 2.1); x.stroke();
    if (r > 6) soft(x, px, py, r, [120, 118, 112], 0.3 * deep);
  };
  for (let i = 0; i < 420; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * R, r = 1.2 + rnd() ** 4 * 15; pit(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d * (d > R * 0.5 ? 1 : 0.95), r, 0.35 + rnd() * 0.5); }
  for (const [u, v, r, rays] of [[-0.12, 0.7, 13, 26], [-0.33, -0.15, 11, 15], [-0.6, -0.12, 7, 10]] as const) {
    const px = n / 2 + u * R, py = n / 2 + v * R;
    for (let j = 0; j < rays; j++) { const a = rnd() * TAU, L = R * (0.2 + rnd() * 0.75) * (r / 13); x.strokeStyle = `rgba(255,253,244,${0.07 + rnd() * 0.1})`; x.lineWidth = 1.5 + rnd() * 4; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * L, py + Math.sin(a) * L); x.stroke(); }
    soft(x, px, py, r * 2.2, [255, 254, 246], 0.75); pit(px, py, r, 1);
  }
  x.restore(); ball(x, n, R);
  // the part in shadow
  const age = moonAge(), right = age < 0.5, k = Math.cos(age * TAU);        // 1 new, −1 full
  x.save(); x.beginPath(); x.arc(n / 2, n / 2, R + 2, 0, TAU); x.clip(); x.filter = 'blur(9px)'; x.fillStyle = 'rgba(6,9,20,.965)';
  x.beginPath();
  const s = right ? -1 : 1;
  for (let i = 0; i <= 40; i++) { const t = -Math.PI / 2 + (Math.PI * i) / 40; x.lineTo(n / 2 + s * Math.cos(t) * (R + 30), n / 2 + Math.sin(t) * (R + 30)); }
  for (let i = 40; i >= 0; i--) { const t = -Math.PI / 2 + (Math.PI * i) / 40; x.lineTo(n / 2 - s * Math.cos(t) * R * k, n / 2 + Math.sin(t) * (R + 30)); }
  x.fill(); x.restore();
  return c;
}
function jupiter(): HTMLCanvasElement {
  const n = 420, R = 190, [c, x] = sheet(n), rnd = dice(3);
  x.save(); x.translate(n / 2, n / 2); x.rotate(-0.1); x.scale(1, 0.94); x.beginPath(); x.arc(0, 0, R, 0, TAU); x.clip();
  const bands: [number, number[]][] = [[-1, [150, 128, 112]], [-0.72, [190, 170, 148]], [-0.56, [160, 128, 104]], [-0.42, [232, 220, 200]], [-0.3, [178, 122, 88]], [-0.1, [240, 230, 212]], [0.08, [236, 224, 204]], [0.16, [186, 128, 92]], [0.34, [206, 160, 124]], [0.44, [232, 218, 196]], [0.6, [176, 146, 122]], [0.74, [204, 186, 164]], [1, [146, 126, 112]]];
  for (let y = -R; y < R; y++) {
    const t = y / R, i = Math.max(1, bands.findIndex((b) => b[0] >= t)), [a, p] = bands[i - 1], [b, q] = bands[i], f = (t - a) / (b - a), w = f * f * (3 - 2 * f), j = (rnd() - 0.5) * 9;
    x.fillStyle = rgb(p.map((v, m) => v + (q[m] - v) * w + j)); x.fillRect(-R, y, R * 2, 1.3);
  }
  for (let i = 0; i < 260; i++) { const y = ((rnd() - 0.5) * 1.5) * R, w = 14 + rnd() * 50; x.fillStyle = rnd() < 0.5 ? 'rgba(255,246,228,.13)' : 'rgba(120,70,44,.13)'; x.beginPath(); x.ellipse((rnd() - 0.5) * 2 * R, y, w, 1.5 + rnd() * 3.4, (rnd() - 0.5) * 0.12, 0, TAU); x.fill(); }
  x.fillStyle = 'rgba(240,228,208,.8)'; x.beginPath(); x.ellipse(R * 0.3, R * 0.36, 38, 22, 0, 0, TAU); x.fill();
  x.fillStyle = '#b9573a'; x.beginPath(); x.ellipse(R * 0.3, R * 0.36, 29, 16, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(220,130,96,.7)'; x.beginPath(); x.ellipse(R * 0.3, R * 0.36, 16, 7, 0, 0, TAU); x.fill();
  x.restore(); ball(x, n, R);
  return c;
}
function saturn(): HTMLCanvasElement {
  const n = 640, R = 118, [c, x] = sheet(n), rnd = dice(5), tilt = 0.36;
  const ring = (front: boolean): void => {
    x.save(); x.translate(n / 2, n / 2); x.rotate(-0.32); x.beginPath(); x.rect(-n, front ? 0 : -n, n * 2, n); x.clip(); x.scale(1, tilt);
    for (let r = R * 1.24; r < R * 2.3; r += 0.8) {
      const t = r / R;
      let a = t < 1.52 ? 0.24 + (t - 1.24) * 0.5 : t < 1.95 ? 0.92 : t < 2.03 ? 0.05 : t < 2.27 ? 0.68 : 0;
      a *= 0.86 + 0.14 * Math.sin(r * 1.7) + (rnd() - 0.5) * 0.1;
      const b = t < 1.52 ? 150 : t < 1.95 ? 222 : 192;
      x.strokeStyle = `rgba(${b},${b * 0.9 | 0},${b * 0.72 | 0},${Math.max(0, a)})`; x.lineWidth = 1.1; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke();
    }
    x.restore();
  };
  ring(false);
  x.save(); x.translate(n / 2, n / 2); x.rotate(-0.32); x.scale(1, 0.92); x.beginPath(); x.arc(0, 0, R, 0, TAU); x.clip();
  for (let y = -R; y < R; y++) { const t = y / R, b = 0.9 + 0.09 * Math.sin(t * 17) + 0.04 * Math.sin(t * 41) - Math.abs(t) ** 3 * 0.16; x.fillStyle = `rgb(${236 * b | 0},${210 * b | 0},${158 * b | 0})`; x.fillRect(-R, y, R * 2, 1.4); }
  x.restore();
  { const g = x.createRadialGradient(n / 2 - 30, n / 2 - 26, 20, n / 2, n / 2, R); g.addColorStop(0, 'rgba(255,255,240,.1)'); g.addColorStop(0.7, 'rgba(60,30,0,.1)'); g.addColorStop(1, 'rgba(20,8,0,.7)'); x.fillStyle = g; x.save(); x.translate(n / 2, n / 2); x.rotate(-0.32); x.scale(1, 0.92); x.translate(-n / 2, -n / 2); x.beginPath(); x.arc(n / 2, n / 2, R + 0.5, 0, TAU); x.fill(); x.restore(); }
  ring(true);
  return c;
}
function mars(): HTMLCanvasElement {
  const n = 320, R = 145, [c, x] = sheet(n), rnd = dice(9);
  x.save(); x.beginPath(); x.arc(n / 2, n / 2, R, 0, TAU); x.clip(); x.fillStyle = '#c8683c'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 320; i++) soft(x, rnd() * n, rnd() * n, 6 + rnd() * 34, rnd() < 0.55 ? [232, 150, 96] : [150, 66, 38], 0.14);
  for (const [u, v, r] of [[-0.1, 0.12, 0.34], [0.2, 0.2, 0.3], [0.5, 0.12, 0.22], [-0.5, 0.3, 0.26], [0.1, 0.0, 0.18], [-0.35, 0.42, 0.24], [0.42, -0.44, 0.14]] as const) for (let j = 0; j < 7; j++) soft(x, n / 2 + (u + (rnd() - 0.5) * r) * R, n / 2 + (v + (rnd() - 0.5) * r * 0.6) * R, r * R * 0.6, [70, 42, 36], 0.3);
  x.fillStyle = 'rgba(255,252,246,.95)'; x.filter = 'blur(2px)'; x.beginPath(); x.ellipse(n / 2 + 8, n / 2 - R + 9, 46, 15, 0.05, 0, TAU); x.fill();
  x.restore(); ball(x, n, R);
  return c;
}
function cloudy(kind: 'orion' | 'andromeda' | 'ring'): HTMLCanvasElement {
  const n = 560, [c, x] = sheet(n), rnd = dice(kind === 'orion' ? 21 : 4), m = n / 2;
  x.globalCompositeOperation = 'lighter';
  if (kind === 'andromeda') {
    x.save(); x.translate(m, m); x.rotate(-0.66); x.scale(1, 0.27);
    soft(x, 0, 0, 262, [150, 170, 235], 0.42); soft(x, 0, 0, 170, [236, 214, 190], 0.5); soft(x, 0, 0, 62, [255, 240, 214], 1);
    for (let i = 0; i < 1500; i++) { const arm = i % 2 ? 0 : Math.PI, t = rnd() * 2.6, r = 60 + t * 74, a = arm + t * 2.2 + (rnd() - 0.5) * 0.7; soft(x, Math.cos(a) * r, Math.sin(a) * r, 5 + rnd() * 14, rnd() < 0.7 ? [150, 176, 255] : [255, 190, 190], 0.09); }
    x.globalCompositeOperation = 'destination-out';
    for (const r of [112, 168, 214]) for (let a = 0.2; a < 2.9; a += 0.03) soft(x, Math.cos(a) * r, Math.sin(a) * r, 13 + rnd() * 9, [0, 0, 0], 0.1);
    x.restore(); x.globalCompositeOperation = 'lighter';
    soft(x, m + 34, m + 74, 22, [220, 224, 255], 0.75); soft(x, m - 84, m - 62, 26, [220, 224, 255], 0.5);
  } else if (kind === 'orion') {
    // a bowl of light that opens to one side, wings of red and violet
    x.save(); x.translate(m, m + 10); x.rotate(-0.32); x.scale(0.8, 0.8); x.translate(-m, -m);
    for (let i = 0; i < 900; i++) {
      const bowl = rnd() < 0.68, a = bowl ? Math.PI * (0.94 + rnd() * 1.12) : rnd() * TAU, r = bowl ? 40 + rnd() ** 0.75 * 190 : rnd() ** 0.6 * 170, f = r / 230;
      const wave = 1 + 0.16 * Math.sin(a * 5 + 1) + 0.1 * Math.sin(a * 11);
      soft(x, m + Math.cos(a) * r * 1.12 * wave, m + 22 + Math.sin(a) * r * 0.86 * wave, 12 + rnd() * (18 + 34 * f), f < 0.36 ? [150, 214, 204] : rnd() < 0.6 ? [232, 92, 138] : rnd() < 0.7 ? [122, 112, 226] : [240, 170, 150], (0.035 + 0.045 * (1 - f)) * (bowl ? 1 : 0.6));
    }
    for (let i = 0; i < 90; i++) soft(x, m + (rnd() + rnd() - 1) * 84, m + (rnd() + rnd() - 1) * 52, 12 + rnd() * 26, [206, 240, 226], 0.07);
    // threads of brighter gas along the rim of the bowl
    for (let k = 0; k < 7; k++) { const R = 70 + k * 21, a0 = Math.PI * (1 + rnd() * 0.5), len = 0.7 + rnd() * 1.1; for (let t = 0; t < 1; t += 0.012) { const a = a0 + t * len, q = R + 9 * Math.sin(t * 17 + k * 2) + 6 * Math.sin(t * 41 + k); soft(x, m + Math.cos(a) * q * 1.12, m + 22 + Math.sin(a) * q * 0.86, 5 + 4 * Math.sin(t * Math.PI), k % 2 ? [255, 170, 190] : [200, 190, 255], 0.13 * Math.sin(t * Math.PI)); } }
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 46; i++) { const t = i / 46; soft(x, m - 96 + t * 92 + (rnd() - 0.5) * 22, m + 66 - t * 44 + (rnd() - 0.5) * 20, 22 * (1 - t) + 7 + rnd() * 9, [0, 0, 0], 0.17); }
    for (let i = 0; i < 30; i++) soft(x, m + (rnd() - 0.5) * 300, m + (rnd() - 0.5) * 230, 7 + rnd() * 20, [0, 0, 0], 0.12);
    x.restore();
    x.globalCompositeOperation = 'lighter';
    for (const [dx, dy, r] of [[-7, -3, 9], [5, -8, 8], [9, 4, 7], [-2, 8, 10]]) { soft(x, m + dx, m + dy, r, [225, 236, 255], 1); soft(x, m + dx, m + dy, 3, [255, 255, 255], 1); }
    soft(x, m - 20, m - 128, 46, [190, 200, 255], 0.5); soft(x, m - 20, m - 128, 6, [255, 255, 255], 1);
  } else {
    x.save(); x.translate(m, m); x.rotate(0.5); x.scale(1, 0.78);
    for (let i = 0; i < 520; i++) { const a = rnd() * TAU, r = 150 + (rnd() - 0.5) * 66, k = (r - 117) / 66; soft(x, Math.cos(a) * r, Math.sin(a) * r, 18 + rnd() * 24, k < 0.4 ? [90, 220, 210] : k < 0.72 ? [190, 226, 120] : [240, 96, 70], 0.09); }
    soft(x, 0, 0, 140, [70, 130, 200], 0.4); x.restore(); soft(x, m, m, 5, [235, 242, 255], 1);
  }
  return c;
}

const cache = new Map<string, HTMLCanvasElement>();
export function picture(kind: 'moon' | 'jupiter' | 'saturn' | 'mars' | 'orion' | 'andromeda' | 'ring'): HTMLCanvasElement {
  let c = cache.get(kind);
  if (!c) cache.set(kind, c = kind === 'moon' ? moon() : kind === 'jupiter' ? jupiter() : kind === 'saturn' ? saturn() : kind === 'mars' ? mars() : cloudy(kind));
  return c;
}
/** How much of its sheet the thing itself takes up: `size` in the catalogue is the width of the disc or cloud. */
const FILL: Partial<Record<Kind, number>> = { moon: 600 / 640, jupiter: 380 / 420, saturn: 540 / 640, mars: 290 / 320 };

const glows = new Map<string, HTMLCanvasElement>();
function glow(k: number): HTMLCanvasElement {
  const id = k.toFixed(1); let c = glows.get(id);
  if (!c) { const [q, x] = sheet(64); soft(x, 32, 32, 32, tint(+id), 0.85); soft(x, 32, 32, 11, [255, 255, 255], 1); glows.set(id, c = q); }
  return c;
}
/** A star as the eye sees it: bigger when brighter, with four faint rays once it is very bright. */
export function star(x: CanvasRenderingContext2D, px: number, py: number, r: number, k: number, a: number, rays = 0): void {
  x.globalAlpha = a; x.drawImage(glow(k), px - r, py - r, r * 2, r * 2);
  if (rays > 0) {
    x.strokeStyle = rgb(tint(k)); x.lineWidth = 1;
    for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 2 + 0.12; const g = x.createLinearGradient(px, py, px + Math.cos(t) * rays, py + Math.sin(t) * rays); g.addColorStop(0, rgb(tint(k), 0.8)); g.addColorStop(1, rgb(tint(k), 0)); x.strokeStyle = g; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(t) * rays, py + Math.sin(t) * rays); x.stroke(); }
  }
  x.globalAlpha = 1;
}

/** One of the twelve sights, `w` pixels wide, as sharp as the view is narrow (`near` 0…1). */
export function sight(x: CanvasRenderingContext2D, kind: Kind, px: number, py: number, w: number, near: number, night: number): void {
  if (kind === 'star') { star(x, px, py, Math.max(12, w * 0.8), kind === 'star' ? -0.1 : 0, night, Math.max(16, w)); return; }
  if (kind === 'double') {
    const r = Math.max(5, w * 0.24); star(x, px - w * 0.2, py + w * 0.06, r * 1.25, 0.75, night, w * 0.42); star(x, px + w * 0.28, py - w * 0.1, r * 0.85, -1, night * near, w * 0.24 * near); return;
  }
  if (kind === 'pleiades') {
    const s = w / 100;
    if (w > 60) for (const [a, b, r] of [[0, 0, 34], [-16, 14, 28], [20, 8, 24], [-26, -10, 20]]) { x.globalAlpha = 0.5 * night * Math.min(1, (w - 60) / 160); const g = x.createRadialGradient(px + a * s, py + b * s, 0, px + a * s, py + b * s, r * s); g.addColorStop(0, 'rgba(110,150,255,.55)'); g.addColorStop(1, 'rgba(110,150,255,0)'); x.fillStyle = g; x.fillRect(px + (a - r) * s, py + (b - r) * s, 2 * r * s, 2 * r * s); }
    for (const [a, b, m] of [[0, 0, 1], [-22, 4, 0.8], [18, -2, 0.75], [20, -10, 0.6], [30, 6, 0.75], [10, 16, 0.75], [-36, -4, 0.7], [-38, 2, 0.5], [8, -18, 0.4], [-8, 22, 0.35], [2, 30, 0.35], [-14, -20, 0.32], [36, -22, 0.3], [-26, 26, 0.3], [26, 26, 0.28], [-44, 18, 0.26]]) star(x, px + a * s, py + b * s, Math.min(20, (3.4 + Math.sqrt(w) * 0.62) * m), -0.8, night, w > 300 ? 26 * m : 0);
    return;
  }
  const bright = kind === 'moon' ? 1 : night;
  if (w < 9 && kind !== 'andromeda' && kind !== 'orion' && kind !== 'ring') { star(x, px, py, kind === 'jupiter' ? 13 : 10, kind === 'mars' ? 0.95 : kind === 'saturn' ? 0.45 : 0.2, bright); return; }
  const c = picture(kind), s = w / (FILL[kind] ?? 1);
  x.globalAlpha = bright * (kind === 'orion' || kind === 'andromeda' || kind === 'ring' ? 0.55 + 0.45 * near : 1);
  if (kind === 'orion' || kind === 'andromeda' || kind === 'ring') x.globalCompositeOperation = 'lighter';
  if (kind === 'moon') { const g = x.createRadialGradient(px, py, w * 0.4, px, py, w * 1.3); g.addColorStop(0, `rgba(210,220,255,${0.22 * night})`); g.addColorStop(1, 'rgba(210,220,255,0)'); x.fillStyle = g; x.fillRect(px - w * 1.3, py - w * 1.3, w * 2.6, w * 2.6); if (night < 0.5) x.globalAlpha = 0.72; }
  x.drawImage(c, px - s / 2, py - s / 2, s, s * (c.height / c.width));
  x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  if (kind === 'jupiter') for (const [d, m] of [[-1.55, 0.8], [1.2, 0.7], [2.05, 1], [-2.9, 0.9]]) star(x, px + d * w, py + d * w * 0.1, Math.min(9, 2.5 + w * 0.03) * m, 0.2, night);
}
