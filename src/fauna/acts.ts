import type { FourSpec } from './motion';

/** Small things a dog or a cat does while it waits, each of them once through. */
export type ActId = 'wag' | 'swish' | 'scratch' | 'groom' | 'wash' | 'lickPaw' | 'shake' | 'stretch' | 'arch' | 'yawn' | 'tilt' | 'paw' | 'knead' | 'chase' | 'roll' | 'pounce';

interface ActInfo {
  /** seconds, and seconds it takes to run into and out of whatever comes before and after */
  long: number; soft?: number;
  /** what it does it from */
  base: 'stand' | 'sit' | 'lie';
  /** how often against the others, for the dog and for the cat */
  dog?: number; cat?: number;
  /** needs level room all round */
  room?: boolean;
}
export const ACTS: Record<ActId, ActInfo> = {
  wag: { long: 3.0, base: 'stand', dog: 3 },
  swish: { long: 5.0, soft: 0.8, base: 'sit', cat: 3 },
  scratch: { long: 3.2, soft: 0.5, base: 'sit', dog: 2, cat: 1 },
  groom: { long: 5.0, soft: 0.6, base: 'sit', dog: 2, cat: 3 },
  wash: { long: 6.6, soft: 0.45, base: 'sit', cat: 3 },
  lickPaw: { long: 4.6, soft: 0.6, base: 'lie', dog: 2, cat: 2 },
  shake: { long: 1.5, soft: 0.25, base: 'stand', dog: 1, cat: 0.6 },
  stretch: { long: 3.0, soft: 0.7, base: 'stand', dog: 2, cat: 2 },
  arch: { long: 2.2, soft: 0.7, base: 'stand', cat: 1 },
  yawn: { long: 2.1, soft: 0.6, base: 'sit', dog: 1.5 },
  tilt: { long: 3.4, soft: 0.3, base: 'sit', dog: 2 },
  paw: { long: 2.8, soft: 0.35, base: 'sit', dog: 1.5 },
  knead: { long: 5.0, soft: 0.6, base: 'stand', cat: 1.5 },
  chase: { long: 3.0, soft: 0.4, base: 'stand', dog: 1.5, room: true },
  roll: { long: 5.6, soft: 0.6, base: 'lie', dog: 1.5, cat: 1.5, room: true },
  pounce: { long: 2.1, soft: 0.25, base: 'stand', cat: 1.5, room: true },
};
/** seconds into the pounce at which it takes off */
export const SPRING = 1.35;

/** What an act adds to the pose. Angles in radians, lengths in leg lengths. */
export class Extra {
  /** the whole body: up, nose down, to the left, to the right side */
  y = 0; pitch = 0; yaw = 0; roll = 0;
  chestP = 0; chestY = 0; chestR = 0; neckP = 0; neckY = 0; neckR = 0; headP = 0; headY = 0; headR = 0;
  jaw = 0; ears = 0; tailUp = 0; tailSide = 0; tailLag = 0;
  /** the last of the tail alone, up */
  tip = 0;
  /** rolled over onto its back, radians */
  over = 0;
  /** how much of its own looking about is left out */
  busy = 0;
  /** hind left, front left, hind right, front right: how far it leaves its place, for what, and how the foot is held */
  readonly feet = [0, 1, 2, 3].map(() => ({ w: 0, to: 'ground' as 'ground' | 'head' | 'chest' | 'air', x: 0, y: 0, z: 0, toe: 0, curl: 0 }));

  clear(): void {
    this.y = this.pitch = this.yaw = this.roll = this.chestP = this.chestY = this.chestR = this.neckP = this.neckY = this.neckR = this.headP = this.headY = this.headR = 0;
    this.jaw = this.ears = this.tailUp = this.tailSide = this.tailLag = this.tip = this.over = this.busy = 0;
    for (const f of this.feet) { f.w = f.x = f.y = f.z = f.toe = f.curl = 0; f.to = 'ground'; }
  }

  private foot(i: number, to: 'ground' | 'head' | 'chest' | 'air', w: number, x: number, y: number, z: number, toe = 0, curl = 0): void {
    const f = this.feet[i]; f.to = to; f.w = w; f.x = x; f.y = y; f.z = z; f.toe = toe; f.curl = curl;
  }

  /**
   * In time with a dance, `b` beats into it. A dog bounces, sways and puts its front paws down by turns; a cat only lifts the
   * tip of its tail and lets it drop on every beat.
   */
  groove(b: number, e: number, cat: boolean, going: number): void {
    const up = Math.abs(Math.sin(b * Math.PI)), side = Math.cos(b * Math.PI);
    if (cat) { this.tip += 0.95 * up * e; this.ears += 0.16 * (1 - up) * e; return; }
    const s = e * (1 - 0.7 * going);
    this.y += 0.13 * up * s - 0.05 * (1 - up) * s; this.pitch -= 0.07 * up * s; this.roll += 0.09 * side * s; this.yaw += 0.10 * side * s; this.chestY -= 0.20 * side * s;
    this.neckP -= 0.16 * up * s; this.headP += 0.20 * (1 - up) * s; this.headR += 0.20 * side * s; this.jaw += 0.26 * e; this.tailSide += 0.75 * side * e; this.tailLag = 0.5; this.tailUp += 0.25 * e; this.ears += 0.3 * (1 - up) * s; this.busy = Math.max(this.busy, 0.5 * s);
    const w = Math.floor(b) % 2 === 0 ? 1 : 3; if (going < 0.5) this.foot(w, 'ground', Math.min(1, up * 3) * s, 0, 0.42 * up, 0.12 * up, -0.4 * up, 0.6 * up);
  }

  /** `t` seconds into the act, with weight `e`; `s` 1 for the left side, -1 for the right. */
  set(id: ActId, t: number, e: number, s: number, spec: FourSpec): void {
    const sin = Math.sin, tau = Math.PI * 2, cat = !!spec.feline, hind = s > 0 ? 0 : 2, fore = s > 0 ? 1 : 3, long = ACTS[id].long;
    const ramp = (a: number, b: number) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
    this.clear();
    switch (id) {
      case 'wag': {
        const a = sin(t * tau * 3.3);
        this.tailSide = 0.85 * a * e; this.tailLag = 0.5; this.tailUp = 0.25 * e; this.yaw = 0.09 * a * e; this.chestY = -0.15 * a * e; this.roll = 0.05 * a * e; this.y = 0.02 * Math.abs(a) * e; this.jaw = (0.24 + 0.05 * sin(t * 15)) * e; this.headP = -0.08 * e;
        break;
      }
      case 'swish':
        this.tailSide = 0.75 * sin(t * tau * 0.5) * e; this.tailLag = 1.1; this.tailUp = 0.15 * sin(t * tau * 0.25) * e; this.headY = 0.25 * sin(t * 1.3) * e;
        break;
      case 'scratch': {
        const a = sin(t * tau * 5.2) * ramp(0.35, 0.6) * (1 - ramp(long - 0.7, long - 0.4));
        this.neckR = -0.25 * s * e; this.headR = -0.42 * s * e; this.neckY = 0.30 * s * e; this.headY = 0.35 * s * e; this.neckP = 0.42 * e; this.headP = (0.12 + 0.03 * a) * e; this.roll = 0.10 * s * e; this.chestY = 0.28 * s * e; this.ears = 0.3 * e; this.busy = e;
        this.foot(hind, 'chest', e, s * (cat ? 0.42 : 0.38), -0.10 + 0.12 * a, 0.02 + 0.10 * a, -0.5 + 0.25 * a);
        break;
      }
      case 'groom': {
        // round to its own flank, licking the fur in strokes
        const a = sin(t * tau * 2.1), move = sin(t * 0.9);
        this.chestY = 0.42 * s * e; this.neckY = 1.0 * s * e; this.headY = (0.85 + 0.06 * a) * s * e; this.neckP = (0.30 + 0.10 * move) * e; this.headP = (0.45 + 0.16 * a) * e; this.headR = 0.25 * s * e; this.roll = 0.05 * s * e; this.jaw = (0.10 + 0.08 * a) * e; this.busy = e;
        break;
      }
      case 'wash': {
        // licks the paw, then wipes it over ear and cheek, twice
        const turn = 3.05, u = t % turn, wipe = (u > 1.35 ? 1 : 0) * Math.min(1, (u - 1.35) / 0.35) * (t > turn * 2 ? 0 : 1) * (1 - Math.max(0, (u - turn + 0.3) / 0.3)), lick = sin(t * tau * 2.6), pass = sin((u - 1.35) * tau * 1.15);
        this.neckP = (0.34 - 0.04 * wipe) * e; this.headP = (0.42 + 0.13 * lick * (1 - wipe) + 0.14 * pass * wipe) * e; this.headR = -0.42 * s * wipe * e; this.headY = 0.16 * s * e; this.ears = 0.55 * wipe * Math.max(0, pass) * e; this.busy = e;
        const m = 1 - wipe;
        this.foot(fore, 'head', e, s * (0.06 * m + 0.26 * wipe), -0.16 * m + (0.12 - 0.24 * pass) * wipe, 0.50 * m + (0.24 + 0.06 * pass) * wipe, -1.0, 0.5);
        break;
      }
      case 'lickPaw': {
        const a = sin(t * tau * 2.2);
        this.neckP = 0.55 * e; this.headP = (0.30 + 0.11 * a) * e; this.neckY = 0.16 * s * e; this.headR = 0.12 * s * e; this.jaw = (0.10 + 0.08 * a) * e; this.busy = e;
        this.foot(fore, 'ground', e, 0, 0.10, 0, -0.2);
        break;
      }
      case 'shake': {
        const w = t * tau * 4.6;
        this.roll = 0.20 * sin(w) * e; this.chestR = 0.26 * sin(w - 0.7) * e; this.neckR = 0.30 * sin(w - 1.3) * e; this.headR = 0.45 * sin(w - 1.8) * e; this.neckP = 0.28 * e; this.y = -0.06 * e; this.ears = 1.1 * sin(w - 2.4) * e; this.tailSide = 0.6 * sin(w + 0.9) * e; this.tailLag = 0.8; this.busy = e;
        break;
      }
      case 'stretch': {
        // front down, rump up, toes far out
        const w = 0.02 * sin(t * tau * 6) * ramp(1.0, 1.4) * (1 - ramp(1.8, 2.2));
        this.pitch = (cat ? 0.52 : 0.46) * e + w; this.y = -0.05 * e; this.chestP = -0.10 * e; this.neckP = -0.22 * e; this.headP = -0.12 * e; this.tailUp = (cat ? 0.5 : 0.35) * e; this.tailSide = cat ? 0 : 0.35 * sin(t * tau * 2.5) * ramp(1.4, 1.8) * e; this.ears = 0.25 * e; this.jaw = 0.35 * ramp(0.8, 1.3) * (1 - ramp(1.7, 2.2)) * e; this.busy = 0.6 * e;
        for (const i of [1, 3]) this.foot(i, 'ground', e, 0, 0, cat ? 0.75 : 0.62, 0.1);
        break;
      }
      case 'arch':
        this.y = 0.10 * e; this.pitch = -0.34 * e; this.chestP = 0.72 * e; this.neckP = 0.35 * e; this.headP = 0.25 * e; this.tailUp = 0.5 * e; this.busy = 0.7 * e;
        for (const i of [0, 2]) this.foot(i, 'ground', e, 0, 0, 0.18);
        for (const i of [1, 3]) this.foot(i, 'ground', e, 0, 0, -0.16);
        break;
      case 'yawn': {
        const k = ramp(0.2, 0.9) * (1 - ramp(1.5, 1.9));
        this.neckP = -0.18 * k * e; this.headP = -0.30 * k * e; this.jaw = 0.72 * k * e; this.ears = 0.45 * k * e; this.busy = 0.6 * k * e;
        break;
      }
      case 'tilt': {
        const k = 1 - 2 * ramp(1.5, 1.85);
        this.headR = 0.42 * s * k * e; this.neckR = 0.12 * s * k * e; this.headP = -0.05 * e; this.ears = -0.35 * e; this.busy = 0.8 * e;
        break;
      }
      case 'paw': {
        const a = sin(t * tau * 1.5);
        this.foot(fore, 'ground', e, 0, 0.62 + 0.18 * a, 0.42 + 0.06 * a, -0.7, 0.3); this.roll = 0.05 * -s * e; this.headR = 0.16 * s * e; this.headP = -0.08 * e; this.jaw = 0.16 * e; this.tailSide = 0.4 * sin(t * tau * 2.6) * e;
        break;
      }
      case 'knead': {
        const a = sin(t * tau * 1.15);
        this.y = -0.14 * e; this.pitch = 0.07 * e; this.chestR = 0.05 * a * e; this.headP = 0.20 * e; this.neckP = 0.08 * e; this.tailUp = 0.45 * e; this.tailSide = 0.2 * sin(t * 1.7) * e; this.ears = 0.12 * e; this.busy = 0.8 * e;
        this.foot(1, 'ground', e, 0, 0.26 * Math.max(0, a), 0.26, 0.5 * Math.max(0, a), 0.4 * Math.max(0, a)); this.foot(3, 'ground', e, 0, 0.26 * Math.max(0, -a), 0.26, 0.5 * Math.max(0, -a), 0.4 * Math.max(0, -a));
        break;
      }
      case 'chase':
        this.chestY = 0.42 * s * e; this.neckY = 0.65 * s * e; this.headY = 0.45 * s * e; this.headP = 0.12 * e; this.tailSide = -0.55 * s * e; this.tailLag = 0; this.jaw = 0.22 * e; this.roll = -0.07 * s * e; this.busy = e;
        break;
      case 'roll': {
        const up = ramp(0.35, 1.15) * (1 - ramp(long - 1.35, long - 0.55)), a = sin(t * tau * 1.05);
        this.pitch = ((spec.lie.tilt ?? 0) + (cat ? 0 : 0.06)) * up; this.y = 0.85 * (spec.lie.tilt ?? 0) * up;
        this.over = s * (2.75 * up + 0.24 * a * up * e); this.chestY = 0.22 * a * up; this.chestR = 0.10 * a * up; this.neckP = (cat ? -0.10 : 0.62) * up; this.headP = 0.18 * up; this.tailUp = (cat ? 0 : -0.9) * up; this.headY = -0.35 * a * up; this.jaw = 0.22 * up; this.ears = 0.2 * up; this.tailSide = 0.45 * sin(t * tau * 1.6) * up; this.busy = e;
        for (let i = 0; i < 4; i++) this.foot(i, 'air', Math.min(1, up * 2.5), 0, 0.30 * (1 - Math.min(1, up * 1.3)) + 0.07 * sin(t * 5.2 + i * 1.7), 0, i % 2 ? -0.8 : 0.9, i % 2 ? 0.7 : 0);
        break;
      }
      case 'pounce': {
        const low = e * (1 - ramp(SPRING, SPRING + 0.12)), a = sin(t * tau * 3.4) * ramp(0.45, 0.8);
        this.y = -0.46 * low; this.pitch = 0.05 * low; this.yaw = 0.13 * a * low; this.chestY = -0.2 * a * low; this.neckP = 0.10 * low; this.ears = -0.3 * e; this.tailSide = 0.7 * sin(t * tau * 1.7) * low; this.tailLag = 0.9; this.busy = 0.8 * e;
        break;
      }
    }
  }
}

/** One of the things an animal could do now, or null. `base`: only from this position. */
export function pick(who: 'dog' | 'cat', last: ActId | null, room: boolean, base?: ActInfo['base']): ActId | null {
  const all = (Object.keys(ACTS) as ActId[]).filter((k) => ACTS[k][who] && k !== last && (room || !ACTS[k].room) && (!base || ACTS[k].base === base));
  let u = Math.random() * all.reduce((n, k) => n + ACTS[k][who]!, 0);
  for (const k of all) { u -= ACTS[k][who]!; if (u <= 0) return k; }
  return all[0] ?? null;
}
