import { hertz } from '../npc/tune';
import type { Synth } from '../play/Synth';

/** An eighth of 阿音's song, in seconds. */
export const EIGHTH = 0.36;
const C = [67, 60, 64, 72], G = [67, 62, 67, 71], AM = [69, 60, 64, 69], F = [69, 60, 65, 69];
/** 「三天」, bar by bar: the chord, then the notes as eighth and MIDI key. Its beat is that of 小棠's shaker: long, short-short, long. */
const BARS: { chord: number[]; also?: [number, number[]]; notes: [number, number][] }[] = [
  { chord: C, notes: [[0, 76], [2, 79], [3, 79], [5, 76]] }, { chord: G, notes: [[0, 74], [2, 74], [3, 76], [5, 74]] },
  { chord: AM, notes: [[0, 72], [2, 76], [3, 76], [5, 79], [7, 81]] }, { chord: F, notes: [[0, 81], [3, 79], [5, 76]] },
  { chord: C, notes: [[0, 79], [2, 76], [3, 79], [5, 84]] }, { chord: G, notes: [[0, 83], [2, 81], [3, 79], [5, 74]] },
  { chord: AM, notes: [[0, 76], [2, 81], [3, 81], [5, 79], [7, 76]] }, { chord: F, notes: [[0, 77], [2, 81], [3, 79], [5, 77]] },
  { chord: C, notes: [[0, 76], [2, 79], [3, 79], [5, 76]] }, { chord: G, notes: [[0, 74], [2, 79], [3, 79], [5, 83]] },
  { chord: F, also: [4, G], notes: [[0, 81], [2, 79], [3, 77], [4, 76], [6, 74]] }, { chord: C, notes: [[0, 72]] },
];
/** the bar in which the shaker comes in */
const JOINS = 4;
const SHAKES = [[0, 1], [2, 0.7], [3, 0.8], [5, 1], [7, 0.4]] as const;
const AHEAD = 0.09;

/** The song played by two, note by note as the frames go by; the sounds are ordered a moment early so that they come on the dot. */
export class Duet {
  private t = 0; private next = 0;
  private list: { at: number; play: (late: number) => void }[] = [];
  readonly length = BARS.length * 8 * EIGHTH + 3;
  /** seconds until the shaker joins in */
  readonly joins = JOINS * 8 * EIGHTH;

  constructor(synth: Synth, uke: { x: number; y: number; z: number }, shaker: { x: number; y: number; z: number }) {
    const { x, y, z } = uke, add = (bar: number, eighth: number, play: (late: number) => void) => this.list.push({ at: (bar * 8 + eighth) * EIGHTH, play });
    BARS.forEach(({ chord, also, notes }, b) => {
      const last = b === BARS.length - 1, full = b >= JOINS;
      add(b, 0, (d) => synth.strum(x, y, z, chord.map(hertz), last ? 0.7 : full ? 0.5 : 0.36, false, d, last ? 5 : full ? 1 : 3));
      if (also) add(b, also[0], (d) => synth.strum(x, y, z, also[1].map(hertz), 0.45, false, d));
      else if (full && !last) for (const e of [4, 7]) add(b, e, (d) => synth.strum(x, y, z, chord.map(hertz), e === 7 ? 0.24 : 0.36, e === 7, d));
      for (const [e, key] of notes) add(b, e, (d) => synth.pluck(x, y, z, hertz(key), full ? 1.1 : 0.95, d));
      if (full && !last) for (const [e, v] of SHAKES) add(b, e, (d) => synth.shake(shaker.x, shaker.y, shaker.z, v, d));
    });
    this.list.sort((a, b) => a.at - b.at);
  }

  /** True once the last string has died away. */
  update(dt: number): boolean {
    this.t += dt;
    for (let n = this.list[this.next]; n && n.at <= this.t + AHEAD; n = this.list[++this.next]) n.play(Math.max(0, n.at - this.t));
    return this.t > this.length;
  }
}

/** The sheet as 阿音 wrote it: the first eight bars, a title crossed out, a coffee ring. */
export function score(): HTMLCanvasElement {
  const c = document.createElement('canvas'), W = c.width = 900, H = c.height = 640, g = c.getContext('2d')!;
  let seed = 7;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), off = (a: number) => (rnd() - 0.5) * 2 * a;
  const paper = g.createLinearGradient(0, 0, W, H);
  paper.addColorStop(0, '#fbf3dd'); paper.addColorStop(1, '#efe1c0');
  g.fillStyle = paper; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(120, 90, 50, 0.05)';
  for (let i = 0; i < 700; i++) g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1);
  g.strokeStyle = 'rgba(150, 100, 50, 0.16)'; g.lineWidth = 7; g.beginPath(); g.arc(W - 120, H - 84, 56, 0.4, 5.9); g.stroke();
  // the fold
  g.fillStyle = 'rgba(120, 90, 50, 0.10)'; g.fillRect(W / 2 - 1, 0, 2, H); g.fillStyle = 'rgba(255, 255, 255, 0.35)'; g.fillRect(W / 2 + 1, 0, 3, H);
  const ink = '#3b3a5a'; g.strokeStyle = g.fillStyle = ink; g.lineCap = 'round';
  g.font = '40px AtlasKai, "Kaiti SC", KaiTi, serif'; g.textAlign = 'center';
  g.globalAlpha = 0.85; g.fillText('给小棠', W / 2, 66);
  g.lineWidth = 3; for (const y of [48, 58]) { g.beginPath(); g.moveTo(W / 2 - 78, y + off(3)); g.bezierCurveTo(W / 2 - 30, y - 7, W / 2 + 30, y + 9, W / 2 + 80, y + off(3)); g.stroke(); }
  g.font = '26px AtlasKai, "Kaiti SC", KaiTi, serif'; g.fillText('（还没有名字）', W / 2 + 190, 66); g.globalAlpha = 1;
  const gap = 11, STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  for (let row = 0; row < 4; row++) {
    const top = 118 + row * 126, x0 = 62, wide = W - 124;
    g.lineWidth = 1.5; g.globalAlpha = 0.7;
    for (let l = 0; l < 5; l++) { g.beginPath(); g.moveTo(x0, top + l * gap + off(1)); g.quadraticCurveTo(W / 2, top + l * gap + off(2), x0 + wide, top + l * gap + off(1)); g.stroke(); }
    for (let b = 0; b <= 2; b++) { g.beginPath(); g.moveTo(x0 + wide * b / 2, top - 1); g.lineTo(x0 + wide * b / 2 + off(1), top + 4 * gap + 1); g.stroke(); }
    g.globalAlpha = 1;
    for (let b = 0; b < 2; b++) {
      const bar = BARS[row * 2 + b], bx = x0 + wide * b / 2 + 34, bw = wide / 2 - 48;
      bar.notes.forEach(([e, key], i) => {
        const step = (Math.floor(key / 12) - 5) * 7 + STEPS[key % 12], y = top + 4 * gap + gap - step * gap / 2 + gap * 0, x = bx + e / 8 * bw + off(2), up = step < 6;
        g.save(); g.translate(x, y); g.rotate(-0.35); g.beginPath(); g.ellipse(0, 0, 7.4, 5.2, 0, 0, Math.PI * 2);
        const long = (bar.notes[i + 1]?.[0] ?? 8) - e >= 3; g.lineWidth = 2.4; if (long) g.stroke(); else g.fill(); g.restore();
        g.lineWidth = 2; g.beginPath(); const sx = x + (up ? 6.4 : -6.4), sy = y + (up ? -34 : 34) + off(2); g.moveTo(sx, y); g.lineTo(sx, sy); g.stroke();
        if ((bar.notes[i + 1]?.[0] ?? 8) - e === 1) { g.lineWidth = 3; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + 12, sy + (up ? 8 : -8), sx + 9, sy + (up ? 20 : -20)); g.stroke(); }
      });
    }
  }
  g.font = '24px AtlasKai, "Kaiti SC", KaiTi, serif'; g.textAlign = 'left'; g.globalAlpha = 0.8; g.fillText('嗒、嗒嗒、嗒', 66, H - 22);
  return c;
}
