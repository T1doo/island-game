import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { flash } from '../../render/lamps';
import type { Offer } from '../Interact';
import { mulberry, type PlayCtx, type PointSpot, type Toy } from './kit';
import { Sparks } from './Sparks';

/** What a rocket turns into. */
export type Shell = 'peony' | 'ring' | 'willow' | 'chrysanthemum' | 'palm' | 'crackle' | 'cross' | 'heart' | 'glitter';
const SHELLS: Shell[] = ['peony', 'ring', 'willow', 'chrysanthemum', 'palm', 'crackle', 'cross', 'glitter'];
/** thrown out in the first colour, turning into the second */
const PALETTES: [number, number][] = [
  [0xff3a2a, 0xffd27a], [0x3aa8ff, 0xffffff], [0xffb43a, 0xff5a2a], [0x3dff7a, 0xf4ffc8], [0xb95cff, 0xff8ad2], [0xffffff, 0xffd98a], [0xff7a2a, 0x3ad0ff], [0xff4a9a, 0x8affd0],
  [0xff2f5e, 0xff8fb4],
];
const GOLD = new THREE.Color(0xffb45a), WHITE = new THREE.Color(0xfff4dc);

interface Rocket { x: number; y: number; z: number; fuse: number; go: () => void }
interface Show { x: number; y: number; z: number; t: number; next: number; left: number; yaw: number }
interface Glow { x: number; y: number; z: number; r: number; g: number; b: number }

/**
 * Fireworks: crates of rockets on the beaches (E lights a volley), and everything the New Year's show sends up. A rocket
 * climbs on a comet's tail and bursts into one of the shells. No lights are involved: the glow is the bloom of the
 * picture, and the shaders of the island take up the colour of the burst (`flash` in render/lamps.ts).
 */
export class Fireworks implements Toy {
  readonly sparks: Sparks;
  /** half on phones: fewer sparks and shorter tails */
  private readonly rich: number;
  private rockets: Rocket[] = [];
  private shows: Show[] = [];
  private glows: Glow[] = [];
  private rnd = mulberry(77);
  private lit = 0;

  constructor(private ctx: PlayCtx, private spots: PointSpot[], phone: boolean) {
    this.rich = phone ? 0.55 : 1;
    this.sparks = new Sparks(phone ? 9000 : 20000);
    ctx.group.add(this.sparks.group);
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const s of this.spots) {
      if (Math.hypot(s.x - p.x, s.z - p.z) > 1.7) continue;
      const y = this.ctx.world.terrainAt(s.x, s.z);
      if (Math.abs(p.y - y) > 1.5) continue;
      if (this.shows.some((sh) => sh.x === s.x && sh.z === s.z)) return null;
      return {
        text: '放烟花', act: () => {
          player.gesture('interact', 0.6);
          this.shows.push({ x: s.x, y: y + 0.6, z: s.z, t: 0, next: 0.7, left: 7, yaw: this.ctx.camYaw() + Math.PI });
          this.ctx.audio.playAt('match', s.x, y + 0.5, s.z, 0.6, 2, 20);
          const h = this.ctx.hour();
          this.lit++;
          if (h > 6.5 && h < 17.5 && this.lit === 1) this.ctx.notify('点着了！天黑以后放更好看');
          this.ctx.store.add('fireworks');
        },
      };
    }
    return null;
  }

  /** Send up a rocket from a place, to burst about `height` metres higher; `lean` is how far it drifts on the way, `size` 1 a shell about 25 m across. */
  launch(x: number, y: number, z: number, height: number, shell: Shell, pal: number, size = 1, lean: [number, number] = [0, 0], quiet = false): void {
    const rnd = this.rnd, k = 0.55, fall = 6, fuse = 1.15 + height * 0.011;
    // as fast as it takes to be that high when the fuse has burnt down
    const e = (1 - Math.exp(-k * fuse)) / k, vy = (height + (fall / k) * fuse) / e - fall / k, vx = lean[0] / e, vz = lean[1] / e;
    const tail = Math.round(44 * this.rich), c = GOLD;
    this.sparks.add({ x, y, z, vx, vy, vz, color: c, bright: 7, size: 0.4, span: fuse + 0.02, drag: k, fall, trail: tail, tail: 0.3 });
    for (let i = 0, n = 46 * this.rich; i < n; i++) {               // embers left hanging along the way
      const t = (i + rnd()) / n * fuse, q = (1 - Math.exp(-k * t)) / k;
      this.sparks.add({ x: x + vx * q, y: y + (vy + fall / k) * q - (fall / k) * t, z: z + vz * q, vx: (rnd() - 0.5) * 2, vy: -1.5 - rnd() * 2, vz: (rnd() - 0.5) * 2, color: c, bright: 3.4, size: 0.4, span: 0.45 + rnd() * 0.5, wait: t, drag: 1.4, fall: 3, twinkle: 0.7 });
    }
    if (!quiet) this.ctx.synth.whistle(x, y, z, fuse);
    const at = { x: x + lean[0], y: y + height, z: z + lean[1] };
    this.rockets.push({ ...at, fuse, go: () => this.burst(at.x, at.y, at.z, shell, pal, size) });
  }

  private ball(): [number, number, number] {
    const rnd = this.rnd, u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    return [s * Math.cos(t), u, s * Math.sin(t)];
  }

  burst(x: number, y: number, z: number, shell: Shell, pal: number, size = 1): void {
    const rnd = this.rnd, r = this.rich, [pa, pb] = PALETTES[pal % PALETTES.length], a = new THREE.Color(pa), b = new THREE.Color(pb), add = this.sparks;
    const n = (k: number) => Math.round(k * r * (0.6 + 0.4 * size)), at = { x, y, z }, wide = size * 0.9;
    const stars = 0.44 + 0.26 * size;
    if (shell === 'peony' || shell === 'crackle' || shell === 'glitter') {
      for (let i = 0; i < n(340); i++) {
        const [dx, dy, dz] = this.ball(), v = (25 + rnd() * 4) * wide, life = 1.7 + rnd() * 0.7;
        add.add({ ...at, vx: dx * v, vy: dy * v, vz: dz * v, color: a, to: shell === 'glitter' ? WHITE : b, bright: 9, size: stars, span: life, drag: 1.75, fall: 2.8, twinkle: shell === 'glitter' ? 1 : 0, trail: Math.round(3 * r), tail: 0.09 });
      }
      for (let i = 0; i < n(90); i++) {                             // the heart of the flower
        const [dx, dy, dz] = this.ball(), v = 11 * wide;
        add.add({ ...at, vx: dx * v, vy: dy * v, vz: dz * v, color: b, bright: 8, size: stars * 0.85, span: 1.3 + rnd() * 0.5, drag: 1.7, fall: 2.4 });
      }
      if (shell === 'crackle') for (let i = 0; i < n(230); i++) {   // and then it crackles all over
        const [dx, dy, dz] = this.ball(), q = (9.5 + rnd() * 6) * wide;
        add.add({ x: x + dx * q, y: y + dy * q - 2.5, z: z + dz * q, vx: (rnd() - 0.5) * 7, vy: (rnd() - 0.5) * 7, vz: (rnd() - 0.5) * 7, color: WHITE, bright: 13, size: stars * 0.8, span: 0.14 + rnd() * 0.12, wait: 1.15 + rnd() * 1.3, drag: 3, fall: 2 });
      }
    } else if (shell === 'ring') {
      const tilt = rnd() * Math.PI, lean = 0.5 + rnd() * 0.7, ct = Math.cos(tilt), st = Math.sin(tilt), cl = Math.cos(lean), sl = Math.sin(lean);
      for (let i = 0, m = n(120); i < m; i++) {
        const t = (i / m) * Math.PI * 2, rx = Math.cos(t), rz = Math.sin(t), v = 31 * wide;
        add.add({ ...at, vx: (rx * ct - rz * st * cl) * v, vy: rz * sl * v, vz: (rx * st + rz * ct * cl) * v, color: b, bright: 10, size: stars, span: 1.9 + rnd() * 0.3, drag: 1.8, fall: 2.4, trail: Math.round(4 * r), tail: 0.12 });
      }
      for (let i = 0; i < n(120); i++) {
        const [dx, dy, dz] = this.ball(), v = 13 * wide;
        add.add({ ...at, vx: dx * v, vy: dy * v, vz: dz * v, color: a, bright: 9, size: stars, span: 1.7 + rnd() * 0.5, drag: 1.7, fall: 2.4 });
      }
    } else if (shell === 'willow') {
      for (let i = 0; i < n(90); i++) {
        const [dx, dy, dz] = this.ball(), v = (15 + rnd() * 7) * wide;
        add.add({ ...at, vx: dx * v, vy: dy * v + 5, vz: dz * v, color: GOLD, bright: 6.5, size: stars * 0.8, span: 3.4 + rnd() * 1.3, drag: 1.0, fall: 4.4, twinkle: 0.45, trail: Math.round(20 * r), tail: 0.8 });
      }
    } else if (shell === 'chrysanthemum') {
      for (let i = 0; i < n(120); i++) {
        const [dx, dy, dz] = this.ball(), v = 28 * wide;
        add.add({ ...at, vx: dx * v, vy: dy * v, vz: dz * v, color: a, to: b, bright: 9, size: stars * 0.9, span: 2.0 + rnd() * 0.4, drag: 1.65, fall: 2.6, trail: Math.round(9 * r), tail: 0.34 });
      }
    } else if (shell === 'palm') {
      for (let i = 0; i < 13; i++) {
        const t = (i / 13) * Math.PI * 2 + rnd() * 0.3, up = 0.35 + rnd() * 0.75, v = (17 + rnd() * 4) * wide;
        for (let j = 0; j < 2; j++) add.add({ ...at, vx: Math.cos(t) * v + rnd() - 0.5, vy: up * v * 0.8 + rnd() - 0.5, vz: Math.sin(t) * v + rnd() - 0.5, color: GOLD, to: a, bright: 9, size: stars * 1.5, span: 2.5 + rnd() * 0.5, drag: 1.0, fall: 6.4, trail: Math.round(38 * r), tail: 0.62, twinkle: 0.25 });
      }
    } else if (shell === 'cross') {
      // each star splits into four half-way
      for (let i = 0; i < n(26); i++) {
        const [dx, dy, dz] = this.ball(), v = 24 * wide, k = 1.5, g = 2.6, t = 0.75, e = (1 - Math.exp(-k * t)) / k;
        add.add({ ...at, vx: dx * v, vy: dy * v, vz: dz * v, color: a, bright: 10, size: stars, span: t, drag: k, fall: g, trail: Math.round(8 * r), tail: 0.22 });
        const px = x + dx * v * e, py = y + (dy * v + g / k) * e - (g / k) * t, pz = z + dz * v * e, w = rnd() * 3;
        for (let j = 0; j < 4; j++) add.add({ x: px, y: py, z: pz, vx: Math.cos(w + j * Math.PI / 2) * 12 * wide, vy: Math.sin(w + j * Math.PI / 2) * 12 * wide, vz: (rnd() - 0.5) * 6, color: b, bright: 10, size: stars, span: 0.95 + rnd() * 0.25, wait: t, drag: 1.6, fall: 2.6, trail: Math.round(8 * r), tail: 0.24 });
      }
    } else {
      const m = n(150), pts: [number, number][] = [];
      for (let i = 0; i < m; i++) { const t = (i / m) * Math.PI * 2, s = Math.sin(t); pts.push([(16 * s ** 3) / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]); }
      this.picture(x, y, z, pts, 11.5 * size, a, b, 2.3, stars * 1.05);
    }
    // the white flash at the core, and the smoke it lights up
    for (let i = 0; i < 4; i++) add.add({ ...at, vx: (rnd() - 0.5) * 2, vy: (rnd() - 0.5) * 2, vz: (rnd() - 0.5) * 2, color: WHITE, bright: 11, size: 4.5 * size, span: 0.2, drag: 1, fall: 0 });
    for (let i = 0; i < 7 * r; i++) { const [dx, dy, dz] = this.ball(); add.add({ ...at, vx: dx * 9 * size + 2, vy: dy * 7 * size, vz: dz * 9 * size, color: a, to: a.clone().lerp(WHITE, 0.6), bright: 0.05, size: 15 * size, span: 3.2 + rnd(), drag: 1.6, fall: 0.3 }); }
    this.shine(x, y, z, shell === 'willow' || shell === 'palm' ? GOLD : a, 0.55 + 0.5 * size);
    this.ctx.synth.boom(x, y, z, 0.7 + 0.35 * size, shell === 'crackle' || shell === 'willow');
  }

  /** Points (-1..1) that fly apart from one spot into a picture facing the player, stand there and sink. */
  picture(x: number, y: number, z: number, points: readonly [number, number][], half: number, color: THREE.Color, to: THREE.Color, span: number, size: number, bright = 9): void {
    const p = this.ctx.player.pos, d = Math.hypot(p.x - x, p.z - z) || 1, rx = (p.z - z) / d, rz = -(p.x - x) / d, k = 3.2, rnd = this.rnd;
    for (const [u, v] of points) {
      const s = half * k * (1 + (rnd() - 0.5) * 0.02);
      this.sparks.add({ x, y, z, vx: rx * u * s, vy: v * s, vz: rz * u * s, color, to, bright, size, span: span * (0.9 + rnd() * 0.2), drag: k, fall: 1.4, trail: 1, tail: 0.05 });
    }
  }

  /** The colour of a burst falls on everything around. */
  shine(x: number, y: number, z: number, c: THREE.Color, strength: number): void { this.glows.push({ x, y, z, r: c.r * strength, g: c.g * strength, b: c.b * strength }); }

  /** A fountain of golden rain, for one frame. */
  fountain(x: number, y: number, z: number, dt: number, height: number, color: THREE.Color = GOLD, lean = 0): void {
    const rnd = this.rnd, v = Math.sqrt(height) * 5.2;
    for (let n = dt * 110 * this.rich + rnd(); n >= 1; n--) this.sparks.add({ x, y, z, vx: (rnd() - 0.5) * v * 0.22 + lean * v, vy: v * (0.75 + rnd() * 0.3), vz: (rnd() - 0.5) * v * 0.22, color, to: WHITE, bright: 2.1, size: 0.3, span: 1.1 + rnd() * 0.7, drag: 0.9, fall: 9, twinkle: 0.5, trail: 2, tail: 0.05 });
  }

  update(dt: number): void {
    const rnd = this.rnd;
    for (let i = this.shows.length - 1; i >= 0; i--) {
      const s = this.shows[i];
      s.t += dt;
      if (s.t < s.next) continue;
      s.next = s.t + 0.45 + rnd() * 0.9;
      // they go up slanting, away from whoever lit them: overhead nobody would see them
      const a = s.yaw + (rnd() - 0.5) * 0.9, lean = 34 + rnd() * 16;
      this.launch(s.x + (rnd() - 0.5) * 0.4, s.y, s.z + (rnd() - 0.5) * 0.4, 32 + rnd() * 12, SHELLS[Math.floor(rnd() * SHELLS.length) % SHELLS.length], Math.floor(rnd() * PALETTES.length), 0.75 + rnd() * 0.35, [Math.sin(a) * lean, Math.cos(a) * lean]);
      if (--s.left <= 0) this.shows.splice(i, 1);
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      if ((r.fuse -= dt) <= 0) { this.rockets.splice(i, 1); r.go(); }
    }
    // what falls on the island: all bursts together, from where the brightest of them are
    let R = 0, Gr = 0, B = 0, X = 0, Y = 0, Z = 0, W = 0;
    const fade = Math.exp(-dt * 2.6);
    for (let i = this.glows.length - 1; i >= 0; i--) {
      const g = this.glows[i], w = g.r + g.g + g.b;
      R += g.r; Gr += g.g; B += g.b; X += g.x * w; Y += g.y * w; Z += g.z * w; W += w;
      g.r *= fade; g.g *= fade; g.b *= fade;
      if (w < 0.01) this.glows.splice(i, 1);
    }
    if (W > 0) flash(X / W, Y / W, Z / W, R, Gr, B); else flash(0, 0, 0, 0, 0, 0);
    this.sparks.update(dt, this.ctx.viewHeight(), this.ctx.camera.fov, this.ctx.camera.position.y);
  }
}
