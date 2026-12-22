import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { CastleSpot, Spot } from '../../world/Beaches';
import type { Block } from '../../world/World';
import { mulberry, smooth, type PlayCtx } from '../play/kit';
import { Flock, local, pose, type BeachToy, type Near } from './kit';

const M = new THREE.Matrix4(), T = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3();
const CLODS = 26;

/** Lumps of sand that fly off a spade or a busy hand. */
class Clods {
  private meshes: THREE.InstancedMesh[];
  private bits = Array.from({ length: CLODS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 1 }));
  private n = 0;
  private live = false;

  constructor(private ctx: PlayCtx) {
    this.meshes = ctx.models.spawnMany('sandClod', CLODS);
    for (const m of this.meshes) { m.visible = false; m.castShadow = false; ctx.group.add(m); }
  }

  burst(at: THREE.Vector3, dir: THREE.Vector3, count: number, wide = 0.5): void {
    for (let i = 0; i < count; i++) {
      const b = this.bits[this.n++ % CLODS];
      b.p.copy(at); b.v.set(dir.x + (Math.random() - 0.5) * wide, dir.y * (0.7 + Math.random() * 0.5), dir.z + (Math.random() - 0.5) * wide);
      b.life = 0.9; b.s = 0.5 + Math.random() * 0.9;
    }
    this.live = true;
  }

  update(dt: number): void {
    if (!this.live) return;
    this.live = false;
    this.bits.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt; this.live = true;
        b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt);
        const g = this.ctx.world.terrainAt(b.p.x, b.p.z) + 0.01;
        if (b.p.y < g) { b.p.y = g; b.v.set(0, 0, 0); }
        pose(M, b.p.x, b.p.y, b.p.z, i, i * 2 + b.life * 3, 0, b.s * Math.min(1, b.life * 4));
      } else M.makeScale(0, 0, 0);
      for (const m of this.meshes) m.setMatrixAt(i, M);
    });
    for (const m of this.meshes) { m.visible = this.live; m.instanceMatrix.needsUpdate = true; }
  }
}

/** On one's knees, both hands pat and heap (or dig) in turn in the sand in front. `w` fades it. */
export function pawing(pl: Player, time: number, w: number): void {
  const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), lx = Math.cos(pl.yaw), lz = -Math.sin(pl.yaw), y = pl.pos.y;
  for (const [side, sg, ph] of [['L', 1, 0], ['R', -1, Math.PI]] as const) {
    const beat = Math.sin(time * 7 + ph), out = 0.42 + 0.06 * beat;
    T.set(pl.pos.x + fx * out + lx * sg * 0.17, y + 0.24 + 0.1 * Math.max(0, beat), pl.pos.z + fz * out + lz * sg * 0.17);
    pl.character.reach(side, T, { palm: true, weight: w * 0.9 });
  }
}

const STAGES = ['castleA', 'castleB', 'castleC', 'castleD'];
const DOING = ['堆沙堡：挖护城河', '接着堆：城墙和角楼', '接着堆：主堡和尖塔', '接着堆：插旗、贴贝壳'];
const DONE = ['护城河挖好了，再来砌城墙', '城墙立起来了，中间还缺一座主堡', '主堡完工，就差装饰了', '沙堡建成！这是全沙滩最气派的一座'];
const WORK = 3;                        // seconds on one's knees for each part

/** Sandcastles, built on one's knees in four parts. */
export class Castles implements BeachToy {
  private parts: Flock[];
  private state: { stage: number; t: number; walls: Block; flat: number }[];
  private on = -1;
  private angle = 0;
  private pat = 0;

  constructor(private ctx: PlayCtx, private spots: CastleSpot[], private clods: Clods) {
    this.parts = STAGES.map((n) => new Flock(ctx, n, spots, undefined, 180, 3));
    this.state = spots.map((s) => {
      const walls = { minX: s.x - 0.78, maxX: s.x + 0.78, minZ: s.z - 0.78, maxZ: s.z + 0.78, y0: s.y - 0.5, y1: s.y + 0.4, off: true };
      ctx.world.addBlock(walls);
      const stage = s.stage ?? 0;
      walls.off = stage < 2;
      return { stage, t: -1, walls, flat: 0 };
    });
    spots.forEach((_, i) => this.parts.forEach((_p, j) => this.draw(i, j, j < this.state[i].stage ? 1 : 0)));
  }

  get ride(): string { return this.on >= 0 ? 'sand' : ''; }

  private draw(i: number, part: number, k: number, wide = 1): void {
    const s = this.spots[i];
    if (k <= 0.001) this.parts[part].hide(i); else this.parts[part].set(i, pose(M, s.x, s.y, s.z, s.yaw, s.pitch, 0, wide, k, wide));
  }

  near(player: Player): Near | null {
    const p = player.pos;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i], d = Math.hypot(s.x - p.x, s.z - p.z), st = this.state[i];
      if (d > 2.6 || Math.abs(p.y - s.y) > 1.2 || st.flat > 0) continue;
      if (st.stage >= STAGES.length) return { d: d * 0.6, text: '推平，重新堆一座', act: () => { st.flat = 0.001; st.walls.off = true; player.gesture('push', 0.9); this.ctx.audio.playAt('slide', s.x, s.y, s.z, 0.6, 4, 30); } };
      return { d: d * 0.6, text: DOING[st.stage], act: () => this.begin(i, player) };
    }
    return null;
  }

  private begin(i: number, player: Player): void {
    const s = this.spots[i], p = player.pos, st = this.state[i];
    this.angle = Math.atan2(p.x - s.x, p.z - s.z);
    const x = s.x + Math.sin(this.angle) * 1.78, z = s.z + Math.cos(this.angle) * 1.78;
    player.startPose('kneel', { x, z, yaw: this.angle + Math.PI, lock: true });
    if (player.state !== 'pose') return;
    this.on = i; st.t = 0; this.pat = 0.35;
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.on >= 0) hint('正在堆沙堡…');
  }

  update(dt: number, time: number): void {
    for (const p of this.parts) p.cull(this.ctx.camera.position);
    this.state.forEach((st, i) => {
      if (st.flat <= 0) return;
      st.flat += dt * 1.4;
      const k = 1 - smooth(0, 1, st.flat);
      STAGES.forEach((_, j) => this.draw(i, j, j === 3 ? k * k : k, 1 + (1 - k) * 0.15));
      if (st.flat >= 1) { st.flat = 0; st.stage = 0; STAGES.forEach((_, j) => this.draw(i, j, 0)); }
    });
    if (this.on < 0) return;
    const i = this.on, st = this.state[i], s = this.spots[i], pl = this.ctx.player;
    if (pl.state !== 'pose' || !pl.poseLock) { this.draw(i, st.stage, 0); st.t = -1; this.on = -1; return; }
    st.t += dt;
    { const k = smooth(0.4, WORK - 0.3, st.t); this.draw(i, st.stage, st.stage === 0 ? 0.4 + 0.6 * k : k); }      // (the bucket comes with the first part)
    // both hands pat and heap in turn
    pawing(pl, time, smooth(0, 0.4, st.t) * (1 - smooth(WORK - 0.35, WORK, st.t)));
    const y = pl.pos.y, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
    this.pat -= dt;
    if (this.pat <= 0 && st.t < WORK - 0.4) {
      this.pat = 0.45;
      this.ctx.audio.playAt('step_sand', s.x, s.y, s.z, 0.7, 4, 30);
      this.clods.burst(T.set(pl.pos.x + fx * 0.5, y + 0.12, pl.pos.z + fz * 0.5), U.set(fx * 0.5, 1.3, fz * 0.5), 3);
    }
    if (st.t < WORK) return;
    this.draw(i, st.stage, 1);
    this.on = -1; st.t = -1;
    pl.endPose();
    this.ctx.notify(DONE[st.stage]);
    st.stage++;
    if (st.stage >= 2) { st.walls.off = false; st.walls.y1 = s.y + (st.stage >= 3 ? 0.75 : 0.4); }
    if (st.stage === STAGES.length) { this.ctx.store.add('beach.castles'); this.ctx.audio.play('chime', { volume: 0.6 }); pl.startPose('cheer', { duration: 1.8 }); }
    else this.ctx.audio.play('pop', { volume: 0.4 });
  }
}

interface Find { id: string; model: string; name: string; weight: number; size: number }
export const FINDS: Find[] = [
  { id: 'coins', model: 'findCoins', name: '一袋旧钱币', weight: 22, size: 1.5 }, { id: 'bottle', model: 'findBottle', name: '漂流瓶', weight: 22, size: 1.5 },
  { id: 'conch', model: 'findConch', name: '大海螺', weight: 20, size: 1.5 }, { id: 'compass', model: 'findCompass', name: '黄铜罗盘', weight: 14, size: 1.7 },
  { id: 'boot', model: 'findBoot', name: '一只旧靴子', weight: 15, size: 1.2 }, { id: 'pearl', model: 'findPearl', name: '珍珠贝', weight: 9, size: 1.7 },
];
const LETTERS = ['瓶中信写着：「北崖的木架爬到顶，能看见整片北海」', '瓶中信写着：「天黑后点一支烟花，全岛都看得见」', '瓶中信写着：「泻湖的水最静，适合划船」', '瓶中信写着：「退潮时沉船里能走进去看看」', '瓶中信写着：「见信好，我在长浪滩等一道好浪」'];
const SCOOPS = 4, SCOOP = 0.95, FRESH = 60;       // spadefuls, seconds for each, and seconds until something new is buried

/** Crosses in the sand: dig there and see what comes up. */
export class Digs implements BeachToy {
  private marks: Flock; private spades: Flock; private holes: Flock;
  private spade: THREE.Group;
  private finds = new Map<string, THREE.Group>();
  private state: { empty: number }[];
  private on = -1; private t = 0; private yaw = 0;
  private up: { find: Find; t: number; x: number; y: number; z: number } | null = null;
  private rnd = mulberry(Math.floor(Math.random() * 1e9));
  private letters = 0;

  constructor(private ctx: PlayCtx, private spots: Spot[], private clods: Clods) {
    this.marks = new Flock(ctx, 'digMark', spots, undefined, 90, 2);
    this.spades = new Flock(ctx, 'spade', spots, undefined, 110, 2);
    this.holes = new Flock(ctx, 'digHole', spots, undefined, 110, 2);
    this.spade = ctx.models.spawn('spade'); this.spade.visible = false; ctx.group.add(this.spade);
    for (const f of FINDS) { const g = ctx.models.spawn(f.model); g.visible = false; ctx.group.add(g); this.finds.set(f.id, g); }
    this.state = spots.map(() => ({ empty: 0 }));
    spots.forEach((_, i) => this.draw(i, 0));
  }

  get ride(): string { return this.on >= 0 ? 'sand' : ''; }

  /** `hole` 0: the cross waits, 1: dug out. */
  private draw(i: number, hole: number, spade = true): void {
    const s = this.spots[i], y = s.y;
    if (hole > 0) { this.marks.hide(i); this.holes.set(i, pose(M, s.x, y, s.z, s.yaw, 0, 0, 0.35 + 0.6 * hole, 0.2 + 0.8 * hole, 0.35 + 0.6 * hole)); }
    else { this.holes.hide(i); this.marks.set(i, pose(M, s.x, y, s.z, s.yaw)); }
    if (!spade) { this.spades.hide(i); return; }
    const [x, z] = local(s.x, s.z, s.yaw, -0.78, 0.2);
    this.spades.set(i, pose(M, x, this.ctx.world.terrainAt(x, z), z, s.yaw + 0.5, 0.12, 0.08));
  }

  near(player: Player): Near | null {
    if (this.on >= 0) return null;
    const p = player.pos;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i], d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d > 1.6 || Math.abs(p.y - s.y) > 1 || this.state[i].empty > 0) continue;
      return { d: d * 0.8, text: '用铲子挖挖看', act: () => this.begin(i, player) };
    }
    return null;
  }

  private begin(i: number, player: Player): void {
    const s = this.spots[i], p = player.pos, a = Math.atan2(p.x - s.x, p.z - s.z), x = s.x + Math.sin(a) * 1.12, z = s.z + Math.cos(a) * 1.12;
    player.startPose('idle', { x, z, yaw: a + Math.PI, lock: true });
    if (player.state !== 'pose') return;
    this.on = i; this.t = 0; this.yaw = a + Math.PI;
    this.draw(i, 0, false); this.spade.visible = true;
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { if (this.on >= 0) hint('正在挖…'); }

  private stop(): void { this.on = -1; this.spade.visible = false; }

  update(dt: number, time: number): void {
    const cam = this.ctx.camera.position;
    this.marks.cull(cam); this.spades.cull(cam); this.holes.cull(cam);
    this.state.forEach((st, i) => { if (st.empty > 0) { st.empty -= dt; if (st.empty <= 0) this.draw(i, 0); else if (st.empty < 4) this.draw(i, 0.02 + 0.98 * st.empty / 4); } });
    this.rise(dt);
    if (this.on < 0) return;
    const i = this.on, s = this.spots[i], pl = this.ctx.player, ch = pl.character;
    if (pl.state !== 'pose' || !pl.poseLock) { this.stop(); this.draw(i, 0); return; }
    this.t += dt;
    const n = Math.floor(this.t / SCOOP), u = this.t / SCOOP - n, was = Math.floor((this.t - dt) / SCOOP), pu = (this.t - dt) / SCOOP - was;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), lx = Math.cos(this.yaw), lz = -Math.sin(this.yaw);
    const past = (x: number) => (was === n ? pu < x && u >= x : false);
    // one spadeful: stab in, lean back on the handle, lift, throw it over the left
    const stab = smooth(0.08, 0.26, u) * (1 - smooth(0.42, 0.6, u)), lever = smooth(0.26, 0.42, u) * (1 - smooth(0.55, 0.95, u)), lift = smooth(0.42, 0.62, u) * (1 - smooth(0.8, 1, u)), toss = smooth(0.58, 0.74, u) * (1 - smooth(0.82, 1, u));
    const ground = s.y, tip = T.set(s.x - fx * (0.12 - 0.1 * toss), ground + 0.1 - 0.17 * stab + 0.42 * lift, s.z - fz * (0.12 - 0.1 * toss));
    tip.x += lx * 0.55 * toss; tip.z += lz * 0.55 * toss;
    // the handle leans back towards the digger; it goes down with the lever and round with the throw
    const back = 0.42 + 0.42 * lever + 0.2 * lift, side = -0.2 - 0.3 * toss;
    const axis = U.set(-fx * Math.sin(back) + lx * side, Math.cos(back), -fz * Math.sin(back) + lz * side).normalize();
    const face = V.set(fx, 0.2 + lever, fz).addScaledVector(axis, -V.dot(axis)).normalize();
    const X = new THREE.Vector3().crossVectors(axis, face);
    this.spade.quaternion.setFromRotationMatrix(M.makeBasis(X, axis, face));
    this.spade.position.copy(tip);
    // the body bends into it; both fists stay on the shaft
    const stoop = 0.3 + 0.25 * stab + 0.1 * lever;
    ch.root.position.set(pl.pos.x - fx * 0.12 * stoop, pl.pos.y, pl.pos.z - fz * 0.12 * stoop); ch.root.rotation.set(stoop * 0.55, this.yaw, 0);
    const top = new THREE.Vector3().copy(tip).addScaledVector(axis, 1.0), low = new THREE.Vector3().copy(tip).addScaledVector(axis, 0.52);
    ch.reach('R', top, { stick: X, knuckles: V.copy(axis).negate(), weight: 0.95 });
    ch.reach('L', low, { stick: axis, knuckles: new THREE.Vector3(fx, 0, fz), weight: 0.95 });
    if (past(0.22)) { this.ctx.audio.playAt('step_gravel', s.x, s.y, s.z, 0.7, 4, 30); this.draw(i, (n + 0.6) / SCOOPS, false); }
    if (past(0.68)) { this.clods.burst(tip, U.set(lx * 1.6 - fx * 0.2, 1.7, lz * 1.6 - fz * 0.2), 7); this.ctx.audio.playAt('step_sand', s.x, s.y, s.z, 0.6, 4, 30); }
    if (this.t < SCOOPS * SCOOP) return;
    // ---- something hard
    this.stop();
    this.state[i].empty = FRESH; this.draw(i, 1);
    pl.endPose(); ch.root.rotation.x = 0;
    this.unearth(s.x, s.y, s.z);
  }

  /** Something comes up out of the sand here and goes into the pocket. */
  unearth(x: number, y: number, z: number): void {
    const pl = this.ctx.player;
    let r = this.rnd() * FINDS.reduce((a, f) => a + f.weight, 0);
    const find = FINDS.find((f) => (r -= f.weight) < 0) ?? FINDS[0];
    for (const g of this.finds.values()) g.visible = false;
    this.up = { find, t: 0, x, y, z };
    const st = this.ctx.store, count = st.add(`dig.${find.id}`), kinds = st.entries('dig.').length;
    this.ctx.synth.ding(x, y + 0.5, z, find.id === 'boot' ? 0.6 : 1.5, 0.9);
    this.ctx.notify(find.id === 'bottle' ? LETTERS[this.letters++ % LETTERS.length] : `挖到了${find.name}${count > 1 ? ` · 第 ${count} 次` : ` · 沙滩宝贝 ${kinds} / ${FINDS.length} 种`}`);
    if (count === 1 && kinds === FINDS.length) { this.ctx.audio.play('chime', { volume: 0.7 }); pl.startPose('cheer', { duration: 2 }); }
  }

  /** The find comes up out of the hole, turns in the light, and is pocketed. */
  private rise(dt: number): void {
    const f = this.up;
    if (!f) return;
    f.t += dt;
    const g = this.finds.get(f.find.id)!, p = this.ctx.player.pos, away = smooth(3.4, 3.9, f.t);
    const y = f.y + 0.95 * smooth(0, 0.8, f.t) + 0.03 * Math.sin(f.t * 2.5);
    g.visible = f.t < 3.9;
    g.position.set(f.x + (p.x - f.x) * away, y, f.z + (p.z - f.z) * away);
    g.rotation.y = f.t * 1.7; g.scale.setScalar(f.find.size * smooth(0, 0.3, f.t) * (1 - 0.85 * away));
    if (f.t >= 3.9) { this.up = null; this.ctx.audio.playAt('pop', p.x, p.y + 1, p.z, 0.4, 4, 20); }
  }
}

export { Clods };
