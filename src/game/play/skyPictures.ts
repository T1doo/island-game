/**
 * Pictures made of dots, for fireworks that draw something in the sky: a word, a number, or one of the island's own signs.
 * Every picture is -1..1 across, and measured the same way up and down.
 */
export type Dots = [number, number][];

const FONT = '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", "Heiti SC", sans-serif';

/** About `count` dots, evenly spread over whatever `paint` fills on a canvas of w x h. */
function spread(w: number, h: number, count: number, paint: (g: CanvasRenderingContext2D) => void): Dots {
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true })!;
  cv.width = w; cv.height = h;
  g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  paint(g);
  const px = g.getImageData(0, 0, w, h).data, on = (x: number, y: number): boolean => px[(Math.floor(y) * w + Math.floor(x)) * 4 + 3] > 120;
  let area = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (on(x, y)) area += 4;
  const step = Math.sqrt(area / count), out: Dots = [];
  for (let y = step / 2, r = 0; y < h - 1; y += step, r++) for (let x = step / 2 + (r % 2) * step / 2; x < w - 1; x += step) if (on(x, y)) out.push([(x / w) * 2 - 1, (h / 2 - y) / (w / 2)]);
  return out;
}

export function word(text: string, count: number): Dots {
  const size = 120, probe = document.createElement('canvas').getContext('2d')!;
  probe.font = `800 ${size}px ${FONT}`;
  const w = Math.ceil(probe.measureText(text).width) + 8, h = Math.round(size * 1.25);
  return spread(w, h, count, (g) => { g.font = `800 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2); });
}

const cut = (g: CanvasRenderingContext2D, paint: () => void): void => { g.globalCompositeOperation = 'destination-out'; paint(); g.globalCompositeOperation = 'source-over'; };
const disc = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry = rx, turn = 0): void => { g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2); g.fill(); };
const shape = (g: CanvasRenderingContext2D, d: string): void => g.fill(new Path2D(d));

/** The signs of the island, on 200 x 200. */
const SIGNS: ((g: CanvasRenderingContext2D) => void)[] = [
  // the crescent the bay has its name from, with a star
  (g) => { disc(g, 92, 100, 84); cut(g, () => disc(g, 126, 82, 70)); shape(g, 'M150 62 L157 81 L177 82 L161 94 L167 114 L150 102 L133 114 L139 94 L123 82 L143 81 Z'); },
  // a fish
  (g) => { shape(g, 'M12 100 C38 48 108 42 146 92 L188 56 C180 86 180 114 188 144 L146 108 C108 158 38 152 12 100 Z'); cut(g, () => { disc(g, 46, 90, 8); g.lineWidth = 7; g.beginPath(); g.arc(44, 100, 42, -0.8, 0.8); g.stroke(); }); },
  // a sea turtle from above
  (g) => { disc(g, 100, 108, 54, 62); disc(g, 100, 28, 19, 23); disc(g, 38, 66, 40, 15, 0.7); disc(g, 162, 66, 40, 15, -0.7); disc(g, 52, 170, 24, 11, -0.8); disc(g, 148, 170, 24, 11, 0.8);
    cut(g, () => { g.lineWidth = 4.5; g.stroke(new Path2D('M100 74 L130 92 L130 126 L100 144 L70 126 L70 92 Z M100 74 L100 48 M130 92 L152 80 M130 126 L150 138 M100 144 L100 168 M70 126 L50 138 M70 92 L48 80')); }); },
  // a palm on its island
  (g) => { g.lineWidth = 15; g.stroke(new Path2D('M96 176 C92 132 100 100 114 74')); g.lineWidth = 13; g.stroke(new Path2D('M114 70 C92 40 58 42 34 72 M114 70 C84 62 58 80 50 114 M114 70 C112 38 132 18 162 18 M114 70 C142 46 174 56 188 86 M114 70 C144 72 160 92 160 120')); shape(g, 'M22 188 C54 160 146 160 178 188 Z'); },
  // a boat under sail
  (g) => { shape(g, 'M96 14 L96 136 L24 136 C54 104 82 62 96 14 Z M108 36 C138 66 158 100 168 136 L108 136 Z M16 148 L184 148 C174 176 152 188 128 188 L72 188 C46 188 26 176 16 148 Z'); },
  // a scallop
  (g) => { shape(g, 'M100 186 L74 170 L72 158 C28 132 8 96 16 62 C30 34 54 24 72 26 C84 14 116 14 128 26 C146 24 170 34 184 62 C192 96 172 132 128 158 L126 170 Z'); cut(g, () => { g.lineWidth = 6; g.stroke(new Path2D('M100 156 L100 32 M92 156 L66 40 M108 156 L134 40 M84 154 L34 70 M116 154 L166 70')); }); },
];
export const SIGN_COUNT = SIGNS.length;
export const sign = (i: number, count: number): Dots => spread(200, 200, count, SIGNS[((i % SIGNS.length) + SIGNS.length) % SIGNS.length]);
