import { mulberry } from '../play/kit';

const W = 860, H = 620;
type Pt = [number, number];

/** 小鱼儿's map of the tunnel, in wax crayon on a page of an exercise book: the hill, the way through it, the sea; and two engineers. */
export function childMap(): HTMLCanvasElement {
  const cv = document.createElement('canvas'), rnd = mulberry(41);
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!, j = (n: number) => (rnd() - 0.5) * 2 * n;
  // the page: ruled, creased twice, brown at the edges, a torn side
  g.beginPath(); g.moveTo(8, 10);
  for (let x = 40; x < W - 8; x += 30) g.lineTo(x, 9 + j(2.5));
  g.lineTo(W - 9, 10); for (let y = 30; y < H - 9; y += 26) g.lineTo(W - 9 + j(2.5), y); g.lineTo(W - 10, H - 10);
  for (let x = W - 40; x > 12; x -= 28) g.lineTo(x, H - 10 + j(3)); g.lineTo(9, H - 9);
  for (let y = H - 18; y > 14; y -= 9) g.lineTo(9 + rnd() * 7, y);
  g.closePath(); g.clip();
  g.fillStyle = '#f3e8cb'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120, 160, 190, 0.32)'; g.lineWidth = 1.4; for (let y = 58; y < H; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.strokeStyle = 'rgba(214, 110, 100, 0.4)'; g.beginPath(); g.moveTo(66, 0); g.lineTo(66, H); g.stroke();
  /** wax: broken wherever the paper is rough */
  const wax = (p: Pt[], color: string, w: number, close = false) => {
    const at = (t: number): Pt => { const n = close ? p.length : p.length - 1, k = t * n, i = Math.min(n - 1, Math.floor(k)), f = k - i, a = p[i], b = p[(i + 1) % p.length]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
    let len = 0; for (let i = 1; i < p.length + (close ? 1 : 0); i++) { const a = p[i - 1], b = p[i % p.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    const n = Math.ceil(len / 1.5);
    g.fillStyle = color;
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(i / n), wob = Math.sin(i * 0.045 + p[0][0]) * 1.3;
      for (let k = 0; k < 5; k++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * w / 2; g.globalAlpha = 0.25 + rnd() * 0.5; g.fillRect(x + Math.cos(a) * r + wob, y + Math.sin(a) * r + wob, 1 + rnd() * 1.6, 1 + rnd() * 1.6); }
    }
    g.globalAlpha = 1;
  };
  /** scribbled full, to and fro */
  const fill = (inside: (x: number, y: number) => boolean, [x0, y0, x1, y1]: [number, number, number, number], color: string, gap: number, w: number, slope = 0.5) => {
    for (let c = x0 - (y1 - y0) * slope; c < x1; c += gap) { let run: Pt[] = []; for (let y = y0; y <= y1; y += 4) { const x = c + (y - y0) * slope + Math.sin(y * 0.05 + c) * 2; if (inside(x, y)) run.push([x, y]); else { if (run.length > 1) wax([run[0], run[run.length - 1]], color, w); run = []; } } if (run.length > 1) wax([run[0], run[run.length - 1]], color, w); }
  };
  const curve = (p: Pt[], n = 14): Pt[] => { const o: Pt[] = [], q = (i: number) => p[Math.min(p.length - 1, Math.max(0, i))]; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, f = (d: 0 | 1) => 0.5 * (2 * q(i)[d] + (q(i + 1)[d] - q(i - 1)[d]) * t + (2 * q(i - 1)[d] - 5 * q(i)[d] + 4 * q(i + 1)[d] - q(i + 2)[d]) * t * t + (3 * q(i)[d] - q(i - 1)[d] - 3 * q(i + 1)[d] + q(i + 2)[d]) * t ** 3); o.push([f(0), f(1)]); } o.push(p[p.length - 1]); return o; };

  // the hill
  const top = (x: number) => 508 - 356 * Math.exp(-(((x - 330) / 172) ** 2)) - 74 * Math.exp(-(((x - 548) / 82) ** 2));
  const ridge: Pt[] = []; for (let x = 84; x <= 662; x += 8) ridge.push([x, top(x) + j(1.5)]);
  // the way: in at the big hole, the hall, the crack, round and round down, out at the sea
  const way = curve([[158, 400], [214, 372], [266, 352], [336, 344], [402, 330], [448, 352], [470, 392], [424, 414], [446, 440], [502, 428], [512, 460], [462, 470], [486, 494], [556, 488], [640, 498], [690, 502]]);
  const free = (x: number, y: number) => way.every(([a, b]) => Math.hypot(a - x, b - y) > 21) && Math.hypot(x - 262, y - 346) > 50;
  fill((x, y) => x > 90 && x < 656 && y > top(x) + 7 && y < 506 && free(x, y), [84, 140, 662, 508], '#6fae5c', 8, 5);
  wax(ridge, '#3c7a45', 8);
  wax([[84, 508], [662, 510]], '#3c7a45', 7);
  // the hall is large and round
  const hall: Pt[] = []; for (let i = 0; i < 26; i++) hall.push([262 + Math.cos(i / 26 * 6.28) * 44 + j(2), 346 + Math.sin(i / 26 * 6.28) * 34 + j(2)]);
  wax(hall, '#7b5a45', 6, true);
  for (let i = 0; i < way.length - 5; i += 8) wax(way.slice(i, i + 5), '#d8483c', 7);
  for (const x of [240, 262, 285]) wax([[x, 318], [x + 4, 334 + j(3)], [x + 9, 318]], '#7b5a45', 4);
  const cave: Pt[] = []; for (let i = 0; i <= 14; i++) cave.push([150 + Math.cos(Math.PI * (1 + i / 14)) * 22, 420 + Math.sin(Math.PI * (1 + i / 14)) * 34]); wax(cave, '#4b3a33', 8);
  // the sea, a fish, a boat; the sun
  for (let r = 0; r < 5; r++) { const w: Pt[] = []; for (let x = 676 - r * 5; x <= 838; x += 5) w.push([x, 508 + r * 17 + Math.sin(x * 0.13 + r) * 5]); wax(w, r % 2 ? '#3f8fd0' : '#57b5dd', 8); }
  wax(curve([[742, 556], [762, 542], [790, 552], [806, 562], [806, 542], [790, 554], [764, 566], [742, 556]], 6), '#f08a3c', 5); wax([[756, 552], [757, 553]], '#333', 6);
  wax([[730, 488], [744, 504], [790, 504], [806, 486], [730, 488]], '#8a5a3a', 6); wax([[768, 486], [768, 428], [800, 474], [768, 476]], '#d8483c', 5);
  const sun: Pt[] = []; for (let i = 0; i < 20; i++) sun.push([752 + Math.cos(i / 20 * 6.28) * 33, 108 + Math.sin(i / 20 * 6.28) * 33]); wax(sun, '#f2b632', 8, true); fill((x, y) => Math.hypot(x - 752, y - 108) < 29, [718, 74, 786, 142], '#f7cc4e', 7, 5);
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; wax([[752 + Math.cos(a) * 46, 108 + Math.sin(a) * 46], [752 + Math.cos(a) * 66, 108 + Math.sin(a) * 66]], '#f2b632', 6); }
  // the two of them, with a spade; a flower in her hair
  const child = (x: number, shirt: string, girl: boolean) => {
    const y = 548, head: Pt[] = []; for (let i = 0; i < 16; i++) head.push([x + Math.cos(i / 16 * 6.28) * 13, y - 52 + Math.sin(i / 16 * 6.28) * 13]);
    wax(head, '#3a2c28', 4, true); wax([[x - 5, y - 54], [x - 4, y - 53]], '#3a2c28', 4); wax([[x + 5, y - 54], [x + 6, y - 53]], '#3a2c28', 4); wax([[x - 5, y - 47], [x, y - 44], [x + 6, y - 48]], '#d8483c', 3);
    wax([[x, y - 38], [x - 13, y - 8], [x + 13, y - 8], [x, y - 38]], shirt, 6); wax([[x - 6, y - 6], [x - 7, y + 14]], '#3a2c28', 4); wax([[x + 6, y - 6], [x + 7, y + 14]], '#3a2c28', 4);
    wax([[x - 4, y - 30], [x - 22, y - 38]], '#3a2c28', 4); wax([[x + 4, y - 30], [x + 22, y - 40]], '#3a2c28', 4);
    if (girl) { for (const s of [-1, 1]) { const b: Pt[] = []; for (let i = 0; i < 9; i++) b.push([x + s * 12 + Math.cos(i / 9 * 6.28) * 5, y - 65 + Math.sin(i / 9 * 6.28) * 5]); wax(b, '#3a2c28', 5, true); } } else { wax([[x + 22, y - 66], [x + 22, y - 4]], '#8a5a3a', 4); wax([[x + 15, y - 4], [x + 29, y - 4], [x + 22, y + 13], [x + 15, y - 4]], '#8f98a3', 5); wax([[x - 11, y - 62], [x - 4, y - 68], [x + 6, y - 67], [x + 12, y - 61]], '#3a2c28', 5); }
  };
  child(196, '#f2c84b', false); child(276, '#39a6a3', true);
  // written with a pencil that has been licked
  const say = (t: string, x: number, y: number, px: number, color: string, turn = 0) => { g.save(); g.translate(x, y); g.rotate(turn); g.font = `${px}px AtlasKai, "Kaiti SC", KaiTi, serif`; g.fillStyle = color; g.textAlign = 'center'; [...t].forEach((ch, i) => { g.save(); g.translate((i - (t.length - 1) / 2) * px * 1.06, j(px * 0.06)); g.rotate(j(0.08)); g.globalAlpha = 0.9; g.fillText(ch, 0, 0); g.globalAlpha = 0.35; g.fillText(ch, 0.8, 0.6); g.restore(); }); g.restore(); };
  say('隧道地图', 196, 84, 54, '#c43d34', -0.02); say('超级老', 118, 136, 25, '#6a5648', -0.1);
  say('大洞口', 116, 372, 25, '#3b3a5c', -0.05); say('大厅', 262, 354, 23, '#3b3a5c'); say('一线天', 500, 338, 23, '#3b3a5c', 0.05); say('绕啊绕', 554, 444, 24, '#3b3a5c', 0.06); say('海！', 726, 472, 40, '#2f6fae', -0.06);
  wax([[640, 498], [690, 502]], '#d8483c', 7); wax([[676, 490], [692, 502], [676, 514]], '#d8483c', 7);
  // folded in four, and it has been in a bottle
  for (const [x0, y0, x1, y1] of [[W / 2, 0, W / 2, H], [0, H / 2, W, H / 2]]) { const v = x0 === x1, q = g.createLinearGradient(v ? x0 - 9 : 0, v ? 0 : y0 - 9, v ? x0 + 9 : 0, v ? 0 : y0 + 9); q.addColorStop(0, 'rgba(90,60,30,0)'); q.addColorStop(0.45, 'rgba(90,60,30,0.17)'); q.addColorStop(0.55, 'rgba(255,250,235,0.4)'); q.addColorStop(1, 'rgba(255,250,235,0)'); g.fillStyle = q; if (v) g.fillRect(x0 - 9, 0, 18, H); else g.fillRect(0, y0 - 9, W, 18); }
  const e = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.62); e.addColorStop(0, 'rgba(150,100,45,0)'); e.addColorStop(1, 'rgba(150,100,45,0.3)'); g.fillStyle = e; g.fillRect(0, 0, W, H);
  return cv;
}
