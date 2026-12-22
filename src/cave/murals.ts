import * as THREE from 'three';

/** Old pictures on the rock, one above the other on a single sheet (each twice as wide as high): boats and fish; a dance round a fire; hands; the mountain with a fall and somebody behind it. */
export const PICTURES = 4;
export function paintMurals(): THREE.CanvasTexture {
  const W = 1024, H = 512, cv = document.createElement('canvas');
  cv.width = W; cv.height = H * PICTURES;
  const g = cv.getContext('2d')!;
  let s = 41;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const RED = '#6a2817', DARK = '#1d1310', PALE = '#cdb891', GOLD = '#94602c';
  g.lineCap = g.lineJoin = 'round';
  /** a line drawn with a finger: a little uneven, in short dabs */
  const line = (pts: [number, number][], w: number, colour: string) => {
    g.fillStyle = colour;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 3));
      for (let k = 0; k <= n; k++) { const t = k / n; g.beginPath(); g.arc(ax + (bx - ax) * t + (rnd() - 0.5) * 2, ay + (by - ay) * t + (rnd() - 0.5) * 2, w * (0.42 + rnd() * 0.16), 0, 7); g.fill(); }
    }
  };
  const blob = (pts: [number, number][], colour: string) => {
    g.fillStyle = colour; g.beginPath();
    pts.forEach(([x, y], i) => { const [nx, ny] = pts[(i + 1) % pts.length], mx = (x + nx) / 2, my = (y + ny) / 2; if (i) g.quadraticCurveTo(x, y, mx, my); else { const [px, py] = pts[pts.length - 1]; g.moveTo((x + px) / 2, (y + py) / 2); g.quadraticCurveTo(x, y, mx, my); } });
    g.closePath(); g.fill();
  };
  const person = (x: number, y: number, k: number, colour: string, arm: number, lean = 0) => {
    g.fillStyle = colour; g.beginPath(); g.arc(x + lean * 30 * k, y - 78 * k, 11 * k, 0, 7); g.fill();
    line([[x + lean * 24 * k, y - 66 * k], [x, y - 30 * k]], 13 * k, colour);
    line([[x, y - 32 * k], [x - 13 * k, y - 15 * k], [x - 11 * k, y]], 7 * k, colour); line([[x, y - 32 * k], [x + 12 * k, y - 16 * k], [x + 17 * k, y]], 7 * k, colour);
    const sx = x + lean * 20 * k, sy = y - 58 * k;
    line([[sx, sy], [sx + 18 * k, sy - arm * 12 * k], [sx + 30 * k, sy - arm * 30 * k]], 5.5 * k, colour); line([[sx, sy], [sx - 18 * k, sy - arm * 10 * k], [sx - 29 * k, sy - arm * 26 * k]], 5.5 * k, colour);
  };
  const fish = (x: number, y: number, k: number, colour: string, dir: number) => {
    blob([[x - 46 * k * dir, y], [x - 12 * k * dir, y - 24 * k], [x + 30 * k * dir, y - 8 * k], [x + 62 * k * dir, y - 24 * k], [x + 52 * k * dir, y], [x + 62 * k * dir, y + 24 * k], [x + 30 * k * dir, y + 8 * k], [x - 12 * k * dir, y + 24 * k]], colour);
    g.globalCompositeOperation = 'destination-out'; line([[x - 26 * k * dir, y - 5 * k], [x - 25 * k * dir, y - 4 * k]], 7 * k, '#000');
    for (let i = 0; i < 3; i++) line([[x + (i * 13 - 8) * k * dir, y - 12 * k], [x + (i * 13 - 3) * k * dir, y], [x + (i * 13 - 8) * k * dir, y + 12 * k]], 2.6 * k, '#000');
    g.globalCompositeOperation = 'source-over';
  };
  const sun = (x: number, y: number, r: number, colour: string) => { for (let q = 0; q < 2; q++) line(Array.from({ length: 25 }, (_, i) => [x + Math.cos(i * 0.2618) * r * (q ? 0.55 : 1), y + Math.sin(i * 0.2618) * r * (q ? 0.55 : 1)] as [number, number]), 7, colour); for (let i = 0; i < 14; i++) { const a = i * 0.4488; line([[x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25], [x + Math.cos(a) * r * 1.62, y + Math.sin(a) * r * 1.62]], 6, colour); } };
  const palm = (x: number, y: number, k: number, colour: string, lean: number) => {
    const tx = x + lean * k, ty = y - 170 * k;
    line([[x, y], [x + lean * 0.3 * k, y - 70 * k], [tx, ty]], 9 * k, colour);
    for (let i = 0; i < 7; i++) { const a = -2.9 + i * 0.44, l = 62 * k; line([[tx, ty], [tx + Math.cos(a) * l * 0.6, ty + Math.sin(a) * l * 0.6 - 8 * k], [tx + Math.cos(a) * l, ty + Math.sin(a) * l * 0.5 + 16 * k]], 6 * k, colour); }
  };
  const hand = (x: number, y: number, k: number, turn: number, colour: string, stencil: boolean) => {
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k);
    if (stencil) { g.fillStyle = colour; for (let i = 0; i < 1500; i++) { const a = rnd() * 6.283, d = 20 + Math.sqrt(rnd()) * 74, r = 1 + rnd() * 3; g.globalAlpha = Math.max(0, 1 - d / 98) * 0.9; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d * 1.1 - 12, r, 0, 7); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; }
    g.fillStyle = g.strokeStyle = stencil ? '#000' : colour;
    g.beginPath(); g.ellipse(0, 12, 25, 29, 0, 0, 7); g.fill();
    for (const [a, l, w, ox] of [[-0.42, 46, 11, -18], [-0.13, 58, 12, -7], [0.07, 62, 12, 4], [0.3, 53, 11, 15], [1.02, 40, 13, 20]]) { g.lineWidth = w; g.beginPath(); g.moveTo(ox, 4); g.lineTo(ox + Math.sin(a) * l, 4 - Math.cos(a) * l); g.stroke(); }
    g.lineWidth = 30; g.beginPath(); g.moveTo(0, 26); g.lineTo(0, 58); g.stroke();
    g.restore(); g.globalCompositeOperation = 'source-over';
  };
  const waves = (y: number, x0: number, x1: number, colour: string) => line(Array.from({ length: Math.floor((x1 - x0) / 12) }, (_, i) => [x0 + i * 12, y + Math.sin(i * 0.9) * 7] as [number, number]), 5, colour);

  // 0: three in a boat, the shoal below
  g.save();
  sun(840, 96, 42, GOLD); waves(262, 60, 700, DARK);
  blob([[120, 214], [180, 252], [420, 256], [560, 206], [600, 184], [470, 226], [220, 228]], RED);
  person(240, 228, 1, RED, 0.2, 0.25); person(340, 230, 1.06, RED, 1.1, 0.1); person(450, 226, 1, RED, 0.4, 0.35);
  line([[476, 176], [560, 120], [640, 300], [642, 372]], 4, DARK);
  fish(650, 398, 0.9, DARK, -1); fish(200, 330, 1, RED, 1); fish(370, 372, 1.25, RED, 1); fish(520, 330, 0.75, GOLD, 1); fish(150, 430, 0.8, DARK, 1); fish(330, 462, 0.7, GOLD, 1); fish(850, 330, 1.5, RED, -1); fish(790, 450, 0.8, RED, -1);
  // 1: a dance round the fire under the palms
  g.translate(0, H);
  palm(150, 440, 1.7, DARK, 34); palm(900, 430, 1.5, DARK, -40);
  for (let i = 0; i < 6; i++) person(300 + i * 86 + (i > 2 ? 34 : 0), 410 + (i % 2) * 14, 1.25, i % 2 ? RED : GOLD, i % 2 ? 1.1 : 0.6, i < 3 ? 0.3 : -0.3);
  for (let i = 0; i < 7; i++) line([[545 + (i - 3) * 10, 420], [545 + (i - 3) * 13 + Math.sin(i * 2) * 8, 372 - (3 - Math.abs(i - 3)) * 24]], 8, i % 2 ? GOLD : RED);
  line([[500, 430], [590, 424]], 10, DARK); line([[508, 420], [584, 434]], 10, DARK);
  for (let i = 0; i < 5; i++) { const x = 350 + i * 90, y = 90 + (i % 2) * 34; line([[x - 28, y - 12], [x - 10, y - 4], [x, y + 6], [x + 10, y - 4], [x + 28, y - 12]], 5, DARK); }
  // 2: hands, many of them
  g.translate(0, H);
  ([[130, 150, 1.15, -0.2, RED, 1], [290, 110, 1, 0.15, DARK, 1], [440, 190, 1.25, 0.05, RED, 1], [610, 120, 1, -0.3, GOLD, 1], [770, 180, 1.2, 0.25, RED, 1], [910, 120, 0.9, 0.1, DARK, 1], [210, 330, 1.05, 0.2, GOLD, 0], [360, 380, 1.15, -0.15, RED, 1], [540, 360, 1, 0.3, RED, 0], [690, 380, 1.2, -0.05, DARK, 1], [850, 370, 1, 0.35, RED, 1], [80, 400, 0.7, -0.4, RED, 0], [965, 290, 0.65, 0.3, GOLD, 0]] as [number, number, number, number, string, number][]).forEach(([x, y, k, a, c, st]) => hand(x, y, k, a, c, !!st));
  // 3: the mountain, its winding inside, and somebody behind the fall
  g.translate(0, H);
  line([[70, 450], [210, 300], [300, 250], [390, 120], [470, 60], [560, 110], [640, 230], [760, 300], [900, 450]], 12, RED);
  line(Array.from({ length: 60 }, (_, i) => { const a = i * 0.32, r = 6 + i * 1.9; return [440 + Math.cos(a) * r, 290 + Math.sin(a) * r * 0.86] as [number, number]; }), 7, DARK);
  line([[325, 300], [250, 330], [180, 352]], 7, DARK); line([[470, 190], [500, 130], [480, 80]], 7, DARK); line([[545, 330], [620, 372], [688, 380]], 7, DARK);
  for (let i = 0; i < 5; i++) line([[716 + i * 15, 286 + i * 9], [712 + i * 15, 350], [718 + i * 15, 442]], 5, PALE);
  person(672, 440, 0.72, GOLD, 1.1); waves(462, 700, 900, DARK); waves(480, 690, 920, DARK);
  sun(170, 110, 36, GOLD);
  for (let i = 0; i < 9; i++) { const x = 640 + rnd() * 330, y = 40 + rnd() * 130; line([[x - 8, y], [x + 8, y]], 4, PALE); line([[x, y - 8], [x, y + 8]], 4, PALE); }
  g.restore();
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
