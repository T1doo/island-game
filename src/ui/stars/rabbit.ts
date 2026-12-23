import { moonAge } from './catalogue';
import { dice } from './draw';

/**
 * One of the dark patches of the moon has long ears. Mostly it is only a patch; looked at long enough on a night when more
 * than half of the moon is lit, it goes about its work, until it notices that somebody is watching.
 */
export const HOLD = 12;
const PLAY = 11, SOFT = 11, FINE = 260;
/** It stands on the side that is lit: right while the moon grows, left while it shrinks, and looks towards the middle. */
const age = moonAge(), side = age < 0.5 ? 1 : -1;
export const LIT = (1 - Math.cos(age * Math.PI * 2)) / 2;
/** the middle of the patch, in half widths of the moon, and how tall it is */
export const PLACE = { x: 0.36 * side, y: -0.06, tall: 0.62 };

const ease = (a: number, b: number, t: number): number => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const sheet = (n: number): CanvasRenderingContext2D => { const c = document.createElement('canvas'); c.width = c.height = n; return c.getContext('2d')!; };

interface Pose { near: number; far: number; lift: number; squash: number; turn: number }
const REST: Pose = { near: -0.5, far: -0.78, lift: 0, squash: 0, turn: 0 };
/** When the pestle comes down. */
const KNOCKS = [4.15, 5.45];

function poseAt(t: number): Pose {
  // one ear, twice
  const flick = Math.sin(Math.PI * ease(1.1, 1.42, t)) * 0.5 + Math.sin(Math.PI * ease(1.62, 1.9, t)) * 0.38;
  let lift = 0, squash = 0;
  for (const k of KNOCKS) { lift = Math.max(lift, ease(k - 0.95, k - 0.3, t) * (1 - ease(k - 0.15, k, t))); squash = Math.max(squash, ease(k - 0.04, k + 0.03, t) * (1 - ease(k + 0.03, k + 0.3, t))); }
  // the third one never comes down: it has seen you
  lift = Math.max(lift, ease(6, 6.6, t) * (1 - ease(9.2, 10.4, t)));
  const seen = ease(6.75, 7, t) * (1 - ease(9.3, 10.2, t));
  return { near: REST.near + flick * 0.9 + seen * 0.5, far: REST.far + seen * 0.42, lift, squash, turn: seen };
}

/** The rabbit on a sheet of `n` pixels: on its hind legs, its paws round the pestle, the mortar in front of it. */
function shape(x: CanvasRenderingContext2D, n: number, p: Pose): void {
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, n, n);
  x.setTransform(n * side, 0, 0, n, n / 2, n * 0.94);                        // feet at 0, one unit is the sheet
  x.fillStyle = x.strokeStyle = '#5a5e6c'; x.lineCap = x.lineJoin = 'round';
  const oval = (u: number, v: number, a: number, b: number, r = 0): void => { x.beginPath(); x.ellipse(u, v, a, b, r, 0, Math.PI * 2); x.fill(); };
  const low = p.squash * 0.018, t = p.turn, bob = p.lift * 0.012 - low;
  // haunch, foot, tail
  oval(-0.13, -0.165, 0.158, 0.158); oval(-0.035, -0.026, 0.135, 0.028); oval(-0.29, -0.13, 0.05, 0.046);
  // back and chest in one line
  x.beginPath(); x.moveTo(-0.265, -0.2); x.bezierCurveTo(-0.27, -0.4, -0.17, -0.53, -0.05, -0.565 - bob); x.lineTo(0.075, -0.545 - bob); x.bezierCurveTo(0.115, -0.42, 0.07, -0.2, 0.01, -0.06); x.closePath(); x.fill();
  // head: from the side, then full face
  const hx = 0.045 - t * 0.02, hy = -0.625 - bob;
  oval(hx, hy, 0.112 - t * 0.012, 0.088 + t * 0.014, 0.16 * (1 - t));
  if (t < 0.98) oval(hx + 0.082 * (1 - t), hy + 0.022, 0.052, 0.046, 0.3);
  if (t > 0.02) { oval(hx - 0.045 * t, hy + 0.035, 0.05, 0.045); oval(hx + 0.045 * t, hy + 0.035, 0.05, 0.045); }
  // ears
  const ear = (bx: number, a: number): void => { x.save(); x.translate(bx, hy - 0.05); x.rotate(a); x.beginPath(); x.moveTo(-0.018, 0.02); x.bezierCurveTo(-0.058, -0.09, -0.045, -0.2, 0.004, -0.262); x.bezierCurveTo(0.044, -0.19, 0.046, -0.08, 0.02, 0.02); x.closePath(); x.fill(); x.restore(); };
  ear(hx - 0.045 - t * 0.008, p.far); ear(hx - 0.012 + t * 0.055, p.near);
  // pestle and paws
  const py = -0.2 - p.lift * 0.17 + p.squash * 0.008, hand = py - 0.235;
  x.lineWidth = 0.03; x.beginPath(); x.moveTo(0.265, py); x.lineTo(0.265, py - 0.39); x.stroke();
  oval(0.265, py - 0.02, 0.034, 0.062); oval(0.265, py - 0.375, 0.03, 0.05);
  x.lineWidth = 0.062; x.beginPath(); x.moveTo(0.045, -0.465 - bob); x.quadraticCurveTo(0.15, -0.36 - p.lift * 0.06, 0.25, hand); x.stroke();
  // mortar on its foot
  x.beginPath(); x.moveTo(0.135, -0.215); x.lineTo(0.395, -0.215); x.bezierCurveTo(0.39, -0.1, 0.33, -0.075, 0.3, -0.065); x.lineTo(0.305, -0.035); x.lineTo(0.36, 0); x.lineTo(0.17, 0); x.lineTo(0.225, -0.035); x.lineTo(0.23, -0.065); x.bezierCurveTo(0.2, -0.075, 0.14, -0.1, 0.135, -0.215); x.closePath(); x.fill();
  // stained like the seas round about
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop';
  const rnd = dice(12);
  for (let i = 0; i < 46; i++) { const r = (0.03 + rnd() * 0.09) * n, u = rnd() * n, v = rnd() * n, g = x.createRadialGradient(u, v, 0, u, v, r), c = rnd() < 0.5 ? '40,44,56' : '178,178,176'; g.addColorStop(0, `rgba(${c},.2)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(u - r, v - r, r * 2, r * 2); }
  x.globalCompositeOperation = 'source-over';
}

export class MoonRabbit {
  /** set each time the telescope is opened: whether it shows itself today */
  willing = false;
  onKnock: (n: number) => void = () => {};
  onSeen: () => void = () => {};
  private held = 0;
  private t = -1;
  private soft: HTMLCanvasElement | null = null;
  private fine: CanvasRenderingContext2D | null = null;

  reset(): void { this.held = 0; this.t = -1; }
  get busy(): boolean { return this.t >= 0; }

  /** `watched`: the moon stands in the middle, near enough and by night. */
  step(dt: number, watched: boolean): void {
    if (this.t >= 0) {
      const was = this.t; this.t += dt;
      KNOCKS.forEach((k, i) => { if (was < k && this.t >= k) this.onKnock(i); });
      if (was < 7 && this.t >= 7) { this.willing = false; this.onSeen(); }
      // looked away: it is only a patch again
      if (this.t > PLAY || (!watched && (this.held -= dt * 6) < 0)) this.reset();
      return;
    }
    this.held = watched && this.willing && LIT > 0.55 ? this.held + dt : 0;
    if (this.held >= HOLD) this.t = 0;
  }

  /** Over the moon, whose disc is `w` wide round px, py. */
  draw(x: CanvasRenderingContext2D, px: number, py: number, w: number): void {
    if (LIT <= 0.55 || w < 40) return;
    if (!this.soft) { const s = sheet(SOFT); shape(s, SOFT, REST); this.soft = s.canvas; }
    const h = PLACE.tall * w / 2, u = px + PLACE.x * w / 2 - h / 2, v = py + PLACE.y * w / 2 - h / 2, was = x.globalAlpha;
    const clear = this.t < 0 ? 0 : ease(0, 1, this.t) * (1 - ease(PLAY - 1.4, PLAY, this.t));
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.globalCompositeOperation = 'multiply';
    if (clear < 1) { x.globalAlpha = was * 0.6 * (1 - clear); x.drawImage(this.soft, u, v, h, h); }
    if (clear > 0) {
      const p = poseAt(this.t), f = this.fine ??= sheet(FINE); shape(f, FINE, p);
      x.globalAlpha = was * (0.6 + 0.2 * clear) * clear; x.drawImage(f.canvas, u, v, h, h);
      x.globalCompositeOperation = 'source-over';
      const bob = p.lift * 0.012, eye = (a: number, b: number, r: number, k: number): void => { x.globalAlpha = was * clear * k; x.fillStyle = '#f4efe0'; x.beginPath(); x.arc(u + h / 2 + a * side * h, v + h * 0.94 + b * h, r * h, 0, Math.PI * 2); x.fill(); };
      eye(0.07, -0.64 - bob, 0.0105, 1 - p.turn);
      eye(-0.017, -0.632 - bob, 0.015, p.turn); eye(0.067, -0.632 - bob, 0.015, p.turn);
      // a little moon dust jumps out of the mortar
      for (const k of KNOCKS) for (let i = 0; i < 9; i++) {
        const q = (this.t - k) / 1.1, a = ((i * 0.618) % 1 - 0.5) * 0.34;
        if (q > 0 && q < 1) eye(0.265 + a * (0.35 + q), -0.225 - (0.1 + 0.09 * ((i * 0.37) % 1)) * 4 * q * (1 - q), 0.0075, 0.8 * (1 - q));
      }
    }
    x.globalAlpha = was; x.globalCompositeOperation = 'source-over';
  }
}
