import * as THREE from 'three';
import { addInstanceAnim, seaMaterial } from '../../sea/material';
import { crab, fish, FISH, fishSkin } from '../../sea/faunaModels';
import { anemone, spiralShell, starfish, urchin } from '../../sea/floraModels';
import { rgb } from '../../sea/geo';
import type { BasaltCoast } from '../../world/BasaltCoast';
import { columns, tidePools } from '../../world/basalt';
import type { Offer } from '../Interact';
import type { Player } from '../../player/Player';
import { mulberry, smooth, type PlayCtx, type Toy } from './kit';
import { Walkup } from './walkup';

/** Who lives in the pools: what one does with them, and what one learns the first time. */
export const TIDE_LIFE = [
  { id: 'anemoneGreen', name: '绿海葵', text: '摸摸海葵', learn: '绿海葵的触手有点黏，一碰就缩成一团，过一会儿才肯张开' },
  { id: 'anemoneRed', name: '红海葵', text: '摸摸海葵', learn: '红海葵收起来像一颗果冻，水静下来再慢慢开花' },
  { id: 'starOrange', name: '橙海星', text: '摸摸海星', learn: '海星摸起来粗粗的，手臂断了还能再长出来' },
  { id: 'starPurple', name: '紫海星', text: '摸摸海星', learn: '紫海星正挪动几百只小管足，慢慢地走' },
  { id: 'urchin', name: '海胆', text: '碰碰海胆', learn: '海胆的刺会朝着碰它的手指围过来' },
  { id: 'crab', name: '岩蟹', text: '逗逗螃蟹', learn: '岩蟹横着跑，一眨眼就躲到对面去了' },
  { id: 'whelk', name: '海螺', text: '碰碰海螺', learn: '海螺缩进壳里，把小门也关上了' },
  { id: 'nibble', name: '小鱼', text: '把手伸进水里', learn: '别动，小鱼把你的手指当成好吃的，轻轻啄了几下' },
] as const;
type Kind = (typeof TIDE_LIFE)[number]['id'];

interface Guest { kind: Kind; pool: number; /** its place in its mesh */ slot: number; x: number; y: number; z: number; yaw: number; size: number; /** where one kneels to reach it */ sx: number; sy: number; sz: number; /** seconds since it was touched */ since: number; /** the other place of a crab, and which one it is at */ bx: number; by: number; bz: number; there: number; run: number }
interface Fry { pool: number; x: number; z: number; vx: number; vz: number; yaw: number; a: number; r: number }

const PER_POOL: Kind[][] = [
  ['anemoneGreen', 'starOrange', 'crab', 'nibble', 'whelk', 'urchin'],
  ['anemoneRed', 'nibble', 'starPurple', 'anemoneGreen', 'whelk', 'crab', 'urchin'],
  ['anemoneGreen', 'anemoneRed', 'starOrange', 'nibble', 'whelk'],
  ['starPurple', 'crab', 'anemoneRed', 'nibble', 'urchin'],
  ['anemoneGreen', 'urchin', 'nibble', 'starOrange', 'crab', 'whelk'],
  ['starPurple', 'nibble', 'anemoneRed', 'crab', 'starOrange', 'anemoneGreen', 'urchin'],
];
/** What each is tinted with. */
const COLOURS: Record<Exclude<Kind, 'nibble'>, [number, number, number]> = {
  anemoneGreen: [0.28, 0.95, 0.3], anemoneRed: [1.2, 0.14, 0.16], starOrange: [1.0, 0.3, 0.06], starPurple: [0.42, 0.1, 0.5], urchin: [0.32, 0.12, 0.3], crab: [1, 1, 1], whelk: [0.95, 0.85, 0.72],
};
const FISHES = 6, SHOW = 55;
/** Seconds until the hand is at the bottom, how long it stays, and until one is up again. */
const DOWN = 0.95, STAY = 1.25, NIBBLE = 5.2, UP = 0.75;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The tide pools of the basalt shore: small animals one can kneel down to, each answering a careful finger in its own way. */
export class TidePools implements Toy {
  private guests: Guest[] = []; private fry: Fry[] = [];
  private mesh = new Map<string, THREE.InstancedMesh>(); private legs: THREE.InstancedBufferAttribute; private swim: THREE.InstancedMesh;
  private group = new THREE.Group();
  private walk: Walkup; private job: Guest | null = null; private t = 0; private near = false;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private hand = new THREE.Vector3();

  constructor(private ctx: PlayCtx, private coast: BasaltCoast) {
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    const rnd = mulberry(417), count: Record<string, number> = {};
    tidePools.forEach((pool, n) => {
      // where the edge can be knelt on and the water beside it is shallow
      const spots: { cell: number; rim: number }[] = [];
      for (const cell of pool.cells) for (const rim of columns[cell].beside) {
        if (rim < 0 || columns[rim].pool >= 0 || columns[rim].y > pool.level + 0.3 || pool.level - columns[cell].y > 0.36 || columns[rim].y - columns[cell].y > 0.5) continue;
        if (columns[rim].beside.some((k) => k >= 0 && columns[k].y > columns[rim].y + 0.9)) continue;
        spots.push({ cell, rim });
      }
      // (the easiest to reach first: an arm goes no deeper than from the knee to the floor)
      const low = (s: { cell: number; rim: number }): number => columns[s.rim].y - columns[s.cell].y;
      spots.sort((a, b) => low(a) - low(b));
      const taken: { x: number; z: number }[] = [];
      for (const kind of PER_POOL[n]) {
        for (let tries = 0; tries < 60 && spots.length; tries++) {
          const { cell, rim } = spots[Math.min(spots.length - 1, Math.floor(rnd() * (16 + tries)))], c = columns[cell], r = columns[rim], d = Math.hypot(r.x - c.x, r.z - c.z), shift = kind === 'crab' ? -0.06 : 0.1, x = c.x + (r.x - c.x) / d * shift, z = c.z + (r.z - c.z) / d * shift;
          if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < 1.15 - tries * 0.008)) continue;
          taken.push({ x, z });
          const k = mult(kind), far = pool.cells.map((q) => columns[q]).filter((q) => Math.hypot(q.x - x, q.z - z) > 1.3 && Math.hypot(q.x - x, q.z - z) < 2.8), other = far.length ? far[Math.floor(rnd() * far.length)] : c;
          this.guests.push({ kind, pool: n, slot: count[k] ?? 0, x, y: c.y, z, yaw: rnd() * 6.283, size: 0.85 + 0.35 * rnd(), sx: r.x, sy: r.y, sz: r.z, since: 99, bx: other.x, by: other.y, bz: other.z, there: 0, run: 1 });
          count[k] = (count[k] ?? 0) + 1;
          break;
        }
      }
      for (let i = 0; i < FISHES; i++) { const a = rnd() * 6.283; this.fry.push({ pool: n, x: pool.x + Math.cos(a) * 0.5, z: pool.z + Math.sin(a) * 0.5, vx: 0, vz: 0, yaw: a, a, r: rnd() }); }
    });
    const add = (key: string, geo: THREE.BufferGeometry, mat: THREE.Material): THREE.InstancedMesh => {
      const im = new THREE.InstancedMesh(geo, mat, Math.max(1, count[key] ?? 1));
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.receiveShadow = true;
      im.setColorAt(0, this.tint);        // (there from the start, or the first look at a pool would compile the shader anew)
      this.mesh.set(key, im); this.group.add(im);
      return im;
    };
    add('anemone', anemone(5, true), seaMaterial({ motion: 'tentacle', caustics: 0.5 }));
    add('star', starfish(1, true), seaMaterial({ caustics: 0.5 }));
    add('urchin', urchin(3, true), seaMaterial({ motion: 'tentacle', caustics: 0.5 }));
    add('whelk', spiralShell(1, true), seaMaterial({ caustics: 0.5, sheen: 0.2 }));
    this.legs = addInstanceAnim(add('crab', crab(rgb(0x5a3a4a), rgb(0xc9b08a), rgb(0xa8452e)), seaMaterial({ motion: 'legs', caustics: 0.5, pattern: 'armour' })), (i) => [i * 2.1, 0, 1, 0]);
    const d = FISH.sergeant;
    this.swim = new THREE.InstancedMesh(fish(d), seaMaterial({ motion: 'fish', twoSided: true, sheen: 0.35, caustics: 0.8, skin: fishSkin(d) }), this.fry.length);
    addInstanceAnim(this.swim, (i) => [i * 1.7, 0.7, 6.283 / (d.len * 1.25), d.len * 0.1]);
    this.swim.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.swim.frustumCulled = false; this.group.add(this.swim);
    this.group.visible = false;
    ctx.group.add(this.group);
  }

  /** Only the pools close by are drawn: their animals move to the front of each mesh. */
  private arrange(cam: THREE.Vector3): void {
    let near = 0;
    tidePools.forEach((p, k) => { if (Math.hypot(cam.x - p.x, cam.y - p.level, cam.z - p.z) < p.r + (this.drawn >> k & 1 ? 19 : 16)) near |= 1 << k; });
    if (near === this.drawn) return;
    this.drawn = near;
    const n: Record<string, number> = {};
    for (const g of this.guests) {
      const key = mult(g.kind), im = this.mesh.get(key);
      g.slot = -1;
      if (!im || !(near >> g.pool & 1)) continue;
      g.slot = n[key] ?? 0; n[key] = g.slot + 1;
      const c = COLOURS[g.kind as Exclude<Kind, 'nibble'>];
      im.setColorAt(g.slot, this.tint.setRGB(c[0], c[1], c[2]).multiplyScalar(1.7)); im.instanceColor!.needsUpdate = true;
      this.put(g, 0);
    }
    for (const [key, im] of this.mesh) im.count = n[key] ?? 0;
  }
  private drawn = -1; private tint = new THREE.Color();

  get busy(): boolean { return this.walk.busy || !!this.job; }

  offer(player: Player): Offer | null {
    if (!this.near || this.busy || player.state !== 'ground') return null;
    let best: Guest | null = null, d = 1.25;
    for (const g of this.guests) {
      const crab = g.kind === 'crab', x = crab && g.there ? g.bx : g.x, z = crab && g.there ? g.bz : g.z;
      if (crab && (g.there || g.run < 1)) continue;
      const q = Math.hypot(g.sx - player.pos.x, g.sz - player.pos.z) * 0.7 + Math.hypot(x - player.pos.x, z - player.pos.z) * 0.5;
      if (q < d && Math.abs(player.pos.y - g.sy) < 0.7 && g.since > 4) { d = q; best = g; }
    }
    if (!best) return null;
    const g = best, life = TIDE_LIFE.find((l) => l.id === g.kind)!;
    return { text: life.text, at: null, act: () => this.begin(g) };
  }

  private begin(g: Guest): void {
    const pl = this.ctx.player, dx = g.x - g.sx, dz = g.z - g.sz, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    // on the near edge of the column, the knees just short of the water
    // (through their own eyes further back, or the head would be past the animal), if the stone goes on level there
    const at = (far: number) => ({ x: g.x - dx / d * far, z: g.z - dz / d * far }), far = at(0.98), y = this.ctx.world.groundAt(far.x, far.z, g.sy + 0.3), { x, z } = pl.character.headless && Math.abs(y - g.sy) < 0.24 ? far : at(0.52);
    this.walk.start({ x, z, yaw, y: g.sy }, () => {
      pl.startPose('kneel', { yaw, lock: true });
      this.job = g; this.t = 0;
      this.ctx.face(yaw, pl.character.headless ? 1.15 : 0.55, 0.75);
      const headless = pl.character.headless, all = DOWN + (g.kind === 'nibble' ? NIBBLE : STAY) + 0.55;
      this.reach(g, 0);
      pl.touch.start({ seconds: all, bow: headless ? 0.85 : 1.3, back: headless ? -0.5 : 0, eyes: new THREE.Vector3(g.x, g.y + 0.05, g.z), R: (_t, c) => {
const fx = Math.sin(yaw), fz = Math.cos(yaw);
        c.at.copy(this.hand);
        // seen from outside the fingertips go in first, a hand's length deeper than the palm; seen by oneself the hand lies flat, fingers ahead
        if (headless) { c.at.x -= fx * 0.09; c.at.y += 0.03; c.at.z -= fz * 0.09; c.into.set(fx * 0.15, -1, fz * 0.15).normalize(); c.fingers.set(fx, -0.3, fz); }
        else { c.at.x -= fx * 0.05; c.at.y += 0.1; c.at.z -= fz * 0.05; c.into.set(fx, -0.45, fz).normalize(); c.fingers.set(fx * 0.45, -1, fz * 0.45); }
        c.curl = 0.22; c.weight = smooth(0.05, 0.4, this.t);
        return this.job === g && this.t < all - 0.28;
      } });
    });
  }

  private kneeling(dt: number): void {
    const g = this.job!, pl = this.ctx.player, was = this.t, t = (this.t += dt), stay = g.kind === 'nibble' ? NIBBLE : STAY, level = tidePools[g.pool].level;
    if (pl.state !== 'pose') { this.job = null; pl.touch.stop(); return; }
    this.reach(g, t);
    if (was < DOWN - 0.12 && t >= DOWN - 0.12) {
      this.coast.touch.value.set(g.x, g.z, 0, 1);
      this.ctx.audio.playAt('splash_small', g.x, level, g.z, 0.14, 3, 18, 1.3);
    }
    if (was < DOWN && t >= DOWN && g.kind !== 'nibble') { g.since = 0; if (g.kind === 'crab') { g.run = 0; this.ctx.audio.playAt('clack', g.x, g.y, g.z, 0.12, 2, 12, 1.7); } }
    const told = g.kind === 'nibble' ? DOWN + 3 : DOWN + 0.55;
    if (was < told && t >= told) this.met(g.kind);
    if (t >= DOWN + stay + UP) { this.job = null; g.since = Math.min(g.since, 3); pl.endPose(pl.pos.x, pl.pos.z); }
  }

  /** Where the palm is, `t` seconds after going down on one knee: from the lap into the water, a stroke or two, and back. */
  private reach(g: Guest, t: number): void {
    const pl = this.ctx.player, stay = g.kind === 'nibble' ? NIBBLE : STAY, level = tidePools[g.pool].level, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
    const down = smooth(0.35, DOWN, t) * (1 - smooth(DOWN + stay, DOWN + stay + 0.5, t)), top = g.y + { anemone: 0.13, star: 0.05, urchin: 0.17, whelk: 0.09, crab: 0.12, nibble: Math.max(0.05, level - g.y - 0.09) }[mult(g.kind)];
    const stroke = 0.025 * Math.sin((t - DOWN) * 6) * smooth(DOWN, DOWN + 0.3, t);
    this.hand.set(THREE.MathUtils.lerp(pl.pos.x + fx * 0.35, g.x, down) + fz * stroke, THREE.MathUtils.lerp(pl.pos.y + 0.45, top, down), THREE.MathUtils.lerp(pl.pos.z + fz * 0.35, g.z, down) - fx * stroke);
  }

  private met(kind: Kind): void {
    const { store, notify } = this.ctx, before = store.get(`tide.${kind}`);
    store.add(`tide.${kind}`);
    if (before) return;
    const n = TIDE_LIFE.filter((l) => store.get(`tide.${l.id}`) > 0).length;
    notify(TIDE_LIFE.find((l) => l.id === kind)!.learn);
    if (n === TIDE_LIFE.length) this.ctx.synth.later(4, () => notify('潮池里的八种小住客，你都认识了'));
  }

  /** One animal where and how it is now. */
  private put(g: Guest, time: number): void {
    const key = mult(g.kind), im = this.mesh.get(key), t = g.since, jolt = smooth(0, 0.12, t);
    if (!im || g.slot < 0) return;
    let x = g.x, y = g.y, z = g.z, yaw = g.yaw, tilt = 0, sx = g.size, sy = g.size;
    if (key === 'anemone') {
      const shut = jolt * (1 - smooth(4.5, 9, t)), quick = 1 - 0.58 * shut;          // shut in a blink, open again at leisure
      sx *= 0.62 * quick; sy *= 0.6 * (1 - 0.62 * shut);
    } else if (key === 'star') {
      const w = jolt * (1 - smooth(5, 9, t)); sx *= 1.05; sy *= 1.05 * (1 + 0.5 * w); tilt = 0.22 * w * Math.sin(Math.min(t, 3) * 0.9); yaw += 0.7 * smooth(0.3, 5, t) * (t < 60 ? 1 : 0); y += 0.004;
    } else if (key === 'urchin') { const w = smooth(0.05, 0.6, t) * (1 - smooth(3, 6, t)); sx *= 0.85; sy *= 0.85; tilt = 0.32 * w; yaw = Math.atan2(g.sx - x, g.sz - z); if (w > 0) x += 0.004 * Math.sin(time * 22) * w; }
    else if (key === 'whelk') { const w = jolt * (1 - smooth(5, 8, t)); sx *= 1.15; sy *= 1.15 * (1 - 0.1 * w); y -= 0.018 * w; tilt = 0.12 * w; if (t > 8) { const s = Math.sin(time * 0.05 + g.yaw) * 0.09; x += Math.sin(yaw) * s; z += Math.cos(yaw) * s; } }
    else if (key === 'crab') {
      const k = g.run >= 1 ? g.there : g.there ? 1 - ease(g.run) : ease(g.run), hop = Math.sin(Math.min(1, k) * Math.PI);
      x += (g.bx - x) * k; z += (g.bz - z) * k; y = THREE.MathUtils.lerp(g.y, g.by, k) + (g.run < 1 ? 0.05 * hop : 0);
      yaw = Math.atan2(g.bx - g.x, g.bz - g.z) + Math.PI / 2; sx = sy = 0.23 * g.size;
      this.legs.setY(g.slot, g.run < 1 ? 1.4 : 0); this.legs.needsUpdate = true;
    }
    this.q.setFromEuler(this.e.set(tilt, yaw, 0));
    im.setMatrixAt(g.slot, this.m.compose(this.p.set(x, y, z), this.q, this.s.set(sx, sy, sx)));
    im.instanceMatrix.needsUpdate = true;
  }

  private shoal(dt: number, time: number): void {
    const pl = this.ctx.player.pos, job = this.job, luring = job?.kind === 'nibble' && this.t > DOWN + 0.4 && this.t < DOWN + NIBBLE;
    this.fry.forEach((f, i) => {
      const pool = tidePools[f.pool], n = i % FISHES, mine = luring && job!.pool === f.pool;
      let tx: number, tz: number, top = 0.35, y = pool.level - 0.16 - 0.1 * f.r;
      if (mine) {
        const a = n / FISHES * 6.283 + time * 0.2, bite = Math.pow(0.5 + 0.5 * Math.sin(time * (1.3 + 0.17 * n) + n * 2.4), 6), r = 0.19 - 0.12 * bite;
        tx = this.hand.x + Math.cos(a) * r; tz = this.hand.z + Math.sin(a) * r; top = 1.3; y = Math.max(this.hand.y - 0.02, pool.level - 0.2);
      } else {
        f.a += dt * (0.25 + 0.2 * f.r) * (i % 2 ? 1 : -1);
        const r = pool.r * (0.18 + 0.32 * f.r); tx = pool.x + Math.cos(f.a) * r; tz = pool.z + Math.sin(f.a) * r;
        // a shadow over the water sends them to the other side
        const dx = f.x - pl.x, dz = f.z - pl.z, d = Math.hypot(dx, dz);
        if (d < 1.1 && !(job?.kind === 'nibble')) { tx = pool.x + dx / d * pool.r * 0.45; tz = pool.z + dz / d * pool.r * 0.45; top = 1.8; }
      }
      const ex = tx - f.x, ez = tz - f.z, d = Math.hypot(ex, ez) || 1e-6, v = Math.min(top, d * 3), k = 1 - Math.exp(-dt * (top > 1 ? 9 : 4));
      f.vx += (ex / d * v - f.vx) * k; f.vz += (ez / d * v - f.vz) * k; f.x += f.vx * dt; f.z += f.vz * dt;
      const close = mine && d < 0.25, want = close ? Math.atan2(this.hand.x - f.x, this.hand.z - f.z) : Math.atan2(f.vx, f.vz);
      f.yaw += wrap(want - f.yaw) * (1 - Math.exp(-dt * 8));
      this.q.setFromEuler(this.e.set(0, f.yaw, 0));
      this.swim.setMatrixAt(i, this.m.compose(this.p.set(f.x, y, f.z), this.q, this.s.setScalar(0.62 + 0.2 * f.r)));
    });
    this.swim.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, time: number): void {
    this.walk.update(dt);
    this.coast.touch.value.z += dt;
    const cam = this.ctx.camera.position, mid = tidePools[2];
    this.near = !!mid && Math.hypot(cam.x - mid.x, cam.z - mid.z) < SHOW;
    this.group.visible = this.near;
    if (this.job) this.kneeling(dt);
    if (!this.near) return;
    this.arrange(cam);
    const p = this.ctx.player.pos;
    for (const g of this.guests) {
      g.since += dt;
      if (g.kind === 'crab') {
        if (g.run < 1) { g.run = Math.min(1, g.run + dt / 1.1); if (g.run >= 1) g.there = g.there ? 0 : 1; }
        else if (g.there && g.since > 14 && Math.hypot(p.x - g.x, p.z - g.z) > 2.2) g.run = 0;          // back again when the coast is clear
      }
      if (g.since < 12 || g.kind === 'whelk' || g.kind === 'crab') this.put(g, time);
    }
    this.shoal(dt, time);
  }

  /** For the tests: the first animal of a kind. */
  find(kind: Kind): Guest | undefined { return this.guests.find((g) => g.kind === kind); }
}
const ease = (t: number): number => t * t * (3 - 2 * t);
/** The model that stands for it. */
function mult(kind: Kind): 'anemone' | 'star' | 'urchin' | 'crab' | 'whelk' | 'nibble' { return kind.startsWith('anemone') ? 'anemone' : kind.startsWith('star') ? 'star' : (kind as 'urchin' | 'crab' | 'whelk' | 'nibble'); }
