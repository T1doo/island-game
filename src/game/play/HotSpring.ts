import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { AT_HOLE, BASINS, EGG_HOLE, from, SCOOP, scoopAt, SEATS, shoreAt, SPOUT, STALL, type Basin } from '../../world/springs/ground';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';
import { Walkup } from './walkup';

/** An egg in the net: seconds in the boiling water. */
type Done = 'raw' | 'soft' | 'hard' | 'black';
/** From when on an egg is soft, hard, and black from the iron and sulphur in the spring. */
const SOFT = 12, HARD = 38, BLACK = 85, ROOM = 3;
const done = (t: number): Done => (t < SOFT ? 'raw' : t < HARD ? 'soft' : t < BLACK ? 'hard' : 'black');
/** Where the eggs lie in the net, and those in the basket on the stall (the stall's space). */
const SLOTS = [[-0.026, -0.012, -0.02], [0.03, -0.011, -0.008], [-0.002, -0.013, 0.034]] as const;
const BASKET = [[-0.36, 0.05], [-0.3, 0.07], [-0.24, 0.04], [-0.38, -0.02], [-0.32, 0.0], [-0.26, -0.03], [-0.34, -0.08], [-0.28, -0.09], [-0.3, 0.02]] as const;
/** How deep one sits in the water: the seat under its surface; and how hot is too hot. */
const SEAT = 0.52, SCALD = 0.7;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

const NAME: Record<Done, string> = { raw: '还没熟的蛋', soft: '溏心温泉蛋', hard: '全熟的温泉蛋', black: '黑壳蛋' };
const TASTE: Record<Done, readonly string[]> = {
  raw: ['蛋清还是稀的，再煮一会儿就好了'],
  soft: ['蛋白像豆花，蛋黄会流动，太嫩了', '溏心刚刚好，蘸一点盐更香', '吸溜一口，整颗滑进肚子里'],
  hard: ['蛋黄粉粉的，带一点点泉水的咸味', '煮得透透的，越嚼越香'],
  black: ['壳是黑的，里面还是白白嫩嫩。听说吃一颗，多活七年', '黑壳蛋有一股烟火香，又多活七年'],
};
const SOAK = ['热气从脚底慢慢升上来', '肩膀一点一点松下来了', '听，上面的水一层一层往下淌', '脸被热气蒸得红红的', '什么都不用想，再泡一会儿'];

const LOW = new Set<string>(['put', 'take', 'test']);
type Job = { kind: 'fetch' | 'put' | 'take' | 'eat' | 'wash' | 'test'; t: number; cooked?: Done; pool?: Basin };

/**
 * 山涧温泉: sitting in the pools with a warm towel on the head, boiling eggs in the hole by the source (the net hangs on a
 * long handle that works like a seesaw; how an egg turns out is a matter of patience), a face wash at the hollowed log.
 */
export class HotSpring implements Toy {
  private group = new THREE.Group();
  private walk: Walkup;
  private net: THREE.Group; private towel: THREE.Group;
  private held: Record<'raw' | 'black' | 'peeled' | 'bitten', THREE.Group>;
  private basket: THREE.InstancedMesh[]; private pot: THREE.InstancedMesh[]; private dark: THREE.InstancedMesh[]; private chips: THREE.InstancedMesh[];
  /** seconds of every egg in the net, -1: nothing there */
  private eggs = [-1, -1, -1];
  private tilt: number = SCOOP.down; private job: Job | null = null; private bob = 0; private near = false;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; r: number }[] = [];
  private hand: 'raw' | 'black' | 'peeled' | 'bitten' | null = null;
  // ---- in the water
  private bath: { pool: Basin; t: number; towel: number; line: number } | null = null;
  private sounded = false; private bubble = 0;

  constructor(private ctx: PlayCtx) {
    const m = ctx.models;
    this.net = m.spawn('eggNet'); this.towel = m.spawn('bathTowel');
    this.held = { raw: m.spawn('egg'), black: m.spawn('eggBlack'), peeled: m.spawn('eggPeeled'), bitten: m.spawn('eggBitten') };
    this.basket = m.spawnMany('egg', BASKET.length); this.pot = m.spawnMany('egg', ROOM); this.dark = m.spawnMany('eggBlack', ROOM); this.chips = m.spawnMany('egg', 10);
    this.net.rotation.order = 'YXZ'; this.towel.visible = false;
    for (const o of Object.values(this.held)) { o.visible = false; this.group.add(o); }
    this.group.add(this.net, this.towel, ...this.basket, ...this.pot, ...this.dark, ...this.chips);
    BASKET.forEach(([x, z], i) => {
      const p = from(STALL, x, z);
      M.compose(A.set(p.x, STALL.y + (i === 8 ? 0.848 : 0.821), p.z), Q.setFromEuler(E.set(0.2 * Math.sin(i * 5.1), i * 2.4, 0.15 * Math.cos(i * 3.3))), S.setScalar(1));
      for (const im of this.basket) im.setMatrixAt(i, M);
    });
    for (let i = 0; i < 10; i++) { this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: 9 }); for (const im of this.chips) im.setMatrixAt(i, M.makeScale(0, 0, 0)); }
    for (const im of this.chips) im.visible = false;
    ctx.group.add(this.group);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.hang();
  }

  get busy(): boolean { return this.job !== null || this.walk.busy; }

  // ---------------------------------------------------------------- what there is to do
  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.busy || this.bath || player.state !== 'ground' || p.x < 292 || p.x > 366 || p.z < -216 || p.z > -190) return null;
    // the eggs
    const s = from(STALL, -0.1, 0.7), stall = Math.hypot(p.x - s.x, p.z - s.z), hole = Math.hypot(p.x - AT_HOLE.x, p.z - AT_HOLE.z);
    if (Math.abs(p.y - EGG_HOLE.y) < 1.2 && (stall < 1.1 || hole < 1)) {
      const best = Math.max(...this.eggs), free = this.eggs.some((t) => t < 0);
      if (best >= SOFT && hole < stall) return { text: `捞一颗${NAME[done(best)]}`, act: () => this.take() };
      if (free) return { text: this.eggs.some((t) => t >= 0) ? '再放一颗蛋下去煮' : '拿一颗生鸡蛋去煮', act: () => this.fetch() };
    }
    const t = from(SPOUT, 0, 1.5);
    if (Math.hypot(p.x - t.x, p.z - t.z) < 1.1 && Math.abs(p.y - SPOUT.y) < 0.8) return { text: '捧一把热水洗洗脸', act: () => this.wash() };
    for (const b of SEATS) if (Math.hypot(p.x - b.x, p.z - b.z) < 1 && Math.abs(p.y - b.y + 0.45) < 0.7) return { text: '坐下歇歇脚', act: () => player.sitOn(b.x, b.z, b.y, b.yaw) };
    // the pools
    for (const b of BASINS) {
      if (Math.hypot(p.x - b.x, p.z - b.z) > b.r * 1.4 + 1.2) continue;
      const d = shoreAt(b, p.x, p.z);
      if (d > 0.9 || p.y > b.y + 0.7 || p.y < b.y - 1.25) continue;
      return b.heat > SCALD ? { text: '试试水温', act: () => this.test(b) } : { text: '坐进温泉泡一泡', act: () => this.soak(b) };
    }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const b = this.bath, p = this.ctx.player;
    if (b) {
      if (b.towel < 0) offer('把热毛巾搭在头顶', () => { b.towel = 0; this.ctx.audio.playAt('rustle', p.pos.x, p.pos.y + 1, p.pos.z, 0.25, 3, 14); });
      else if (b.towel > 1.2) offer('把毛巾拿下来', () => { b.towel = -1; });
      hint(`${SOAK[b.line % SOAK.length]} · 按移动键起身`);
      return;
    }
    if (this.job || p.state !== 'ground') return;
    const t = Math.max(...this.eggs);
    if (t < 0 || Math.hypot(p.pos.x - EGG_HOLE.x, p.pos.z - EGG_HOLE.z) > 4.5 || Math.abs(p.pos.y - EGG_HOLE.y) > 1.5) return;
    hint(t < SOFT * 0.5 ? '泉水咕嘟咕嘟，蛋刚刚下锅' : t < SOFT ? '蛋白开始凝住了，再等几秒' : t < HARD ? '溏心正好，喜欢嫩的现在就捞' : t < BLACK ? '已经煮透了，再久壳会变黑' : '壳被泉水染黑了，传说中的黑壳蛋！');
  }

  // ---------------------------------------------------------------- eggs
  private start(kind: Job['kind'], yaw: number, o: Partial<Job> = {}): void {
    const pl = this.ctx.player;
    // down on one knee for what lies low
    pl.startPose(LOW.has(kind) ? 'kneel' : 'idle', { y: pl.pos.y, yaw });
    if (pl.state === 'pose') this.job = { kind, t: 0, ...o };
  }

  private fetch(): void {
    const s = from(STALL, -0.12, 0.66), yaw = STALL.yaw + Math.PI;
    this.ctx.face(yaw, 0.12, 0.5);
    this.walk.start({ ...s, yaw, y: STALL.y }, () => this.start('fetch', yaw));
  }

  private toHole(then: (yaw: number) => void): void {
    const yaw = Math.atan2(EGG_HOLE.x - AT_HOLE.x, EGG_HOLE.z - AT_HOLE.z);
    this.ctx.face(yaw, 0.32, 0.6);
    this.walk.start({ ...AT_HOLE, yaw, y: EGG_HOLE.y }, () => then(yaw));
  }

  private take(): void { this.toHole((yaw) => this.start('take', yaw)); }

  /** What the right (or left) hand has in it, at the hand. */
  private show(what: typeof this.hand): void {
    this.hand = what;
    for (const [k, o] of Object.entries(this.held)) o.visible = k === what;
  }
  private inHand(side: 'L' | 'R' = 'R', lift = 0.012): void {
    if (!this.hand) return;
    const c = this.ctx.player.character, o = this.held[this.hand];
    c.hand(side, o.position); c.handAxes(side, B, C);
    o.position.addScaledVector(C, 0.02).addScaledVector(B, lift);
    // its long way along the thumb, so that the bitten end looks at the one who eats it
    o.quaternion.setFromUnitVectors(S.set(0, 0, 1), B);
  }

  /** The scoop on its fork, and the eggs in it. */
  private hang(): void {
    const s = scoopAt(this.tilt);
    this.net.position.set(s.x, s.y, s.z); this.net.rotation.set(s.pitch, SCOOP.yaw, 0); this.net.updateMatrix();
    for (let i = 0; i < ROOM; i++) {
      const t = this.eggs[i], [x, y, z] = SLOTS[i];
      M.compose(A.set(x, y, z), Q.setFromEuler(E.set(0.3 * i, 1.9 * i + 0.4, 0.2)), S.setScalar(1)).premultiply(this.net.matrix);
      for (const [list, on] of [[this.pot, t >= 0 && t < BLACK], [this.dark, t >= BLACK]] as const) for (const im of list) { im.setMatrixAt(i, on ? M : B2); im.instanceMatrix.needsUpdate = true; }
    }
  }

  /** The point in the net where egg `i` lies. */
  private slot(i: number, out: THREE.Vector3): THREE.Vector3 { const [x, y, z] = SLOTS[i]; return out.set(x, y, z).applyMatrix4(this.net.matrix); }

  /** The left hand pushes the handle down between `a` and `b` seconds and lets it come up again between `c` and `d`. */
  private lever(t: number, a: number, b: number, c: number, d: number): void {
    this.tilt = lerp(SCOOP.down, SCOOP.up, smooth(t, a, b) * (1 - smooth(t, c, d)));
    this.hang();
    const e = scoopAt(this.tilt).end;
    this.ctx.player.character.reach('L', A.set(e.x, e.y + 0.012, e.z), { palm: true, weight: smooth(t, a - 0.5, a) * (1 - smooth(t, d, d + 0.35)) });
    this.ctx.player.character.fingers('L', 0.75, smooth(t, a - 0.4, a) * (1 - smooth(t, d, d + 0.3)));
  }

  private work(j: Job, dt: number): void {
    const { player: pl, audio, synth } = this.ctx, c = pl.character, was = j.t, crossed = (at: number): boolean => was < at && j.t >= at;
    if (pl.state !== 'pose' || (pl.posing !== 'idle' && pl.posing !== 'kneel')) { this.stop(j); return; }
    const t = (j.t += dt), yaw = pl.yaw, front = (ahead: number, up: number, side: number, out: THREE.Vector3): THREE.Vector3 => out.set(pl.pos.x + Math.sin(yaw) * ahead + Math.cos(yaw) * side, pl.pos.y + up * c.height / 1.7, pl.pos.z + Math.cos(yaw) * ahead - Math.sin(yaw) * side);
    if (j.kind === 'fetch') {
      const [bx, bz] = BASKET[8], e = from(STALL, bx, bz), w = smooth(t, 0.05, 0.5) * (1 - smooth(t, 1.1, 1.5) * 0.3);
      A.set(e.x, STALL.y + 0.88, e.z); front(0.34, 1.12, -0.16, B);
      if (t < 0.75) c.bow(0.22 * smooth(t, 0.05, 0.45) * (1 - smooth(t, 0.55, 0.75)));
      c.reach('R', A.lerp(B, smooth(t, 0.62, 1.15)), { weight: w }); c.fingers('R', lerp(0.35, 0.8, smooth(t, 0.4, 0.58)), w);
      if (crossed(0.58)) { this.show('raw'); audio.playAt('rustle', A.x, A.y, A.z, 0.2, 2, 12, 1.5); }
      this.inHand();
      if (t > 1.2) { this.job = null; this.toHole((y) => this.start('put', y)); }
    } else if (j.kind === 'put') {
      const i = this.eggs.findIndex((v) => v < 0), k = smooth(t, 0.95, 1.5) * (1 - smooth(t, 1.78, 2.15));
      c.bow(0.42 * smooth(t, 0.2, 0.9) * (1 - smooth(t, 2.2, 2.9)));
      this.lever(t, 0.5, 1.1, 2.05, 2.6);
      const to = this.slot(i < 0 ? 0 : i, B); to.y += 0.05;
      c.reach('R', front(0.34, 1.05, -0.16, A).lerp(to, k), { weight: 0.8 * (1 - smooth(t, 2.1, 2.6)) + 0.2 * k }); c.fingers('R', this.hand ? 0.8 : 0.25, 0.9 * (1 - smooth(t, 2.1, 2.6)));
      if (crossed(1.66)) { this.show(null); if (i >= 0) this.eggs[i] = 0; synth.clack(to.x, to.y, to.z, 1.6, 0.25); }
      if (crossed(2.4)) { audio.playAt('splash_small', EGG_HOLE.x, EGG_HOLE.y, EGG_HOLE.z, 0.35, 3, 20, 1.25); audio.playAt('bubbles', EGG_HOLE.x, EGG_HOLE.y, EGG_HOLE.z, 0.5, 3, 20); }
      this.inHand();
      if (t > 3) { this.end(); if (this.ctx.store.add('spring.boiled') === 1) this.ctx.notify('十几秒是溏心，久一点全熟，再久壳会变黑'); }
    } else if (j.kind === 'take') {
      const best = this.eggs.indexOf(Math.max(...this.eggs)), k = smooth(t, 0.95, 1.5) * (1 - smooth(t, 1.78, 2.2));
      c.bow(0.42 * smooth(t, 0.2, 0.9) * (1 - smooth(t, 2.2, 2.9)));
      this.lever(t, 0.5, 1.1, 2.1, 2.65);
      if (crossed(0.75)) audio.playAt('splash_small', EGG_HOLE.x, EGG_HOLE.y, EGG_HOLE.z, 0.3, 3, 20, 1.4);
      const to = this.slot(Math.max(0, best), B); to.y += 0.05;
      if (this.hand) to.copy(S.set(EGG_HOLE.x, to.y, EGG_HOLE.z));
      c.reach('R', front(0.32, 1.1, -0.12, A).lerp(to, k), { weight: Math.max(k, smooth(t, 1.7, 2)) }); c.fingers('R', this.hand ? 0.8 : 0.3, Math.max(k, smooth(t, 1.7, 2)));
      if (crossed(1.62)) { j.cooked = done(this.eggs[best]); this.eggs[best] = -1; this.show(j.cooked === 'black' ? 'black' : 'raw'); }
      this.inHand();
      if (t > 3) this.start('eat', yaw, { cooked: j.cooked });
    } else if (j.kind === 'eat') this.eat(j, t, crossed, front);
    else if (j.kind === 'wash') {
      const s = from(SPOUT, 0, 0.62), scoop = smooth(t, 0.1, 0.55) * (1 - smooth(t, 1.25, 1.75)), face = smooth(t, 1.3, 1.8) * (1 - smooth(t, 2.6, 3)), w = Math.max(scoop, face);
      c.bow(0.34 * smooth(t, 0.1, 0.5) * (1 - 0.35 * smooth(t, 1.3, 1.7)) * (1 - smooth(t, 2.6, 3.1)));
      c.mouth(C); C.x += Math.sin(yaw) * 0.055; C.z += Math.cos(yaw) * 0.055; C.y += 0.03 + 0.035 * Math.sin(t * 13) * smooth(t, 1.8, 1.9);
      for (const side of ['L', 'R'] as const) {
        const e = side === 'L' ? 0.045 : -0.045;
        A.set(s.x + Math.cos(yaw) * e, SPOUT.y + 0.68, s.z - Math.sin(yaw) * e); B.set(C.x + Math.cos(yaw) * e, C.y, C.z - Math.sin(yaw) * e);
        c.reach(side, A.lerp(B, smooth(t, 1.25, 1.8)), { palm: true, weight: w }); c.fingers(side, 0.3, w);
      }
      if (crossed(0.5)) { audio.playAt('pour', s.x, SPOUT.y + 0.6, s.z, 0.4, 2.5, 16, 1.2); }
      if (crossed(1.85) || crossed(2.25)) audio.playAt('splash_small', C.x, C.y, C.z, 0.3, 2, 14, 1.5);
      c.face({ blink: smooth(t, 1.4, 1.8) * (1 - smooth(t, 2.7, 3.1)), smile: smooth(t, 2.4, 2.9) });
      if (t > 3.4) { this.end(); this.ctx.notify(pick(['热乎乎的，脸上舒服极了', '水滑滑的，洗完脸好像年轻了一点', '精神一下子回来了'])); }
    } else if (j.kind === 'test') {
      const b = j.pool!, k = smooth(t, 0.3, 0.9) * (1 - smooth(t, 1.15, 1.4)), a = Math.atan2(pl.pos.z - b.z, pl.pos.x - b.x), r = Math.hypot(pl.pos.x - b.x, pl.pos.z - b.z) - Math.max(0.55, shoreAt(b, pl.pos.x, pl.pos.z) + 0.25);
      c.bow(0.75 * smooth(t, 0.1, 0.85) * (1 - smooth(t, 1.12, 1.5)));
      A.set(b.x + Math.cos(a) * r, b.y + 0.03, b.z + Math.sin(a) * r);
      // out again quicker than it went in, and shaken
      const shake = smooth(t, 1.3, 1.5) * (1 - smooth(t, 2.1, 2.4));
      front(0.3, 1.2 + 0.05 * Math.sin(t * 34), -0.2 + 0.05 * Math.sin(t * 29), B);
      c.reach('R', k > shake ? A : B, { palm: true, weight: Math.max(k, shake) }); c.fingers('R', 0.1, Math.max(k, shake));
      if (crossed(1.02)) audio.playAt('splash_small', A.x, A.y, A.z, 0.25, 2, 14, 1.6);
      c.face({ brow: shake * 0.9, jaw: shake * 0.4, blink: shake * 0.4 });
      if (t > 2.4) { this.end(); this.ctx.notify(b.heat > 0.95 ? '嘶，烫！这是泉眼，煮蛋刚好，泡澡可不行' : '嘶，还太烫！越往下的池子越凉'); }
    }
  }

  /** From one hand to the other because it is so hot, blown on, cracked, peeled, two bites. */
  private eat(j: Job, t: number, crossed: (at: number) => boolean, front: (ahead: number, up: number, side: number, out: THREE.Vector3) => THREE.Vector3): void {
    const { audio, synth, player: pl } = this.ctx, c = pl.character, JUGGLE = 1.7, PEEL = 3.5, BITE = 4.3, BITE2 = 5.7, END = 7;
    const hop = 0.42, n = Math.floor(t / hop), f = t / hop - n, toLeft = n % 2 === 0, w = smooth(t, 0, 0.12) * (1 - smooth(t, END - 0.5, END - 0.1));
    if (t < JUGGLE) {
      for (const side of ['L', 'R'] as const) { front(0.33, 1.08 + ((side === 'L') === toLeft ? 0.02 * Math.sin(f * Math.PI) : -0.015), side === 'L' ? 0.12 : -0.12, A); c.reach(side, A, { palm: true, weight: w }); c.fingers(side, 0.3, w); }
      const o = this.held[this.hand ?? 'raw'];
      front(0.33, 1.13 + 0.2 * 4 * f * (1 - f), lerp(-0.12, 0.12, toLeft ? f : 1 - f), o.position); o.rotation.set(t * 7, 1, t * 5);
      for (let k = 1; k < 4; k++) if (crossed(k * hop)) audio.playAt('pop', o.position.x, o.position.y, o.position.z, 0.12, 2, 10, 0.8);
      if (crossed(0.5) || crossed(1.2)) { c.mouth(B); synth.puff(B.x, B.y, B.z, 0.14); }
      c.face({ pucker: 0.8, brow: 0.6 });
      return;
    }
    // the right hand holds it, the left one works at the shell; then up to the mouth
    const up = Math.max(smooth(t, BITE - 0.55, BITE - 0.1) * (1 - smooth(t, BITE + 0.2, BITE + 0.55)), smooth(t, BITE2 - 0.5, BITE2 - 0.1) * (1 - smooth(t, BITE2 + 0.15, BITE2 + 0.6))), pull = 1 - smooth(t, PEEL - 0.15, PEEL + 0.2);
    c.mouth(B); B.x += Math.sin(pl.yaw) * 0.075; B.z += Math.cos(pl.yaw) * 0.075; B.y -= 0.035;
    front(0.31, 1.12, -0.05, A);
    if (pull > 0) { front(0.31, 1.14 + 0.03 * Math.sin(t * 9), 0.02 + 0.03 * Math.cos(t * 9), C); c.reach('L', C, { weight: pull }); c.fingers('L', 0.6, pull); }
    c.reach('R', A.lerp(B, up), { weight: w }); c.fingers('R', 0.75, w);
    for (const at of [JUGGLE + 0.15, JUGGLE + 0.7, JUGGLE + 1.2]) if (crossed(at)) { audio.playAt('crack', A.x, A.y, A.z, 0.16, 2, 12, 1.9); this.crumble(A, j.cooked === 'black'); }
    if (crossed(PEEL - 0.25)) this.show('peeled');
    if (crossed(BITE)) { this.show('bitten'); audio.playAt('munch', B.x, B.y, B.z, 0.5, 2, 12); }
    if (crossed(BITE + 0.5) || crossed(BITE2 + 0.45)) audio.playAt('munch', B.x, B.y, B.z, 0.3, 2, 12, 1.15);
    if (crossed(BITE2)) { this.show(null); audio.playAt('munch', B.x, B.y, B.z, 0.5, 2, 12, 0.95); }
    const chew = smooth(t, BITE, BITE + 0.2) * (1 - smooth(t, END - 0.6, END - 0.2));
    c.face({ jaw: up * (t < BITE || t > BITE + 0.6 ? 0.7 : 0.1), chew, smile: smooth(t, BITE + 0.3, BITE + 0.8), blink: 0.5 * smooth(t, BITE2, BITE2 + 0.4) });
    this.inHand('R', 0.018);
    if (t > END) {
      this.end();
      const s = this.ctx.store, k = j.cooked ?? 'soft';
      s.add('spring.eggs'); s.add(`spring.eggs.${k}`); this.ctx.notify(pick(TASTE[k]));
    }
  }

  private crumble(at: THREE.Vector3, dark: boolean): void {
    let n = 4;
    for (const b of this.bits) if (b.r > 1.2 && n-- > 0) { b.p.copy(at); b.v.set((Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.7); b.r = Math.random() * 0.3; }
    for (const im of this.chips) { im.visible = true; const col = new THREE.Color(dark ? 0x2b2a2c : 0xffffff); for (let i = 0; i < 10; i++) im.setColorAt(i, col); if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }

  private end(): void { this.stop(null); if (this.ctx.player.state === 'pose') this.ctx.player.endPose(); }

  /** Whatever was going on is over, finished or not: a raw egg goes back into its basket, the scoop into the water. */
  private stop(j: Job | null): void {
    if (j?.kind === 'eat' && j.cooked) this.ctx.store.add('spring.eggs');
    this.job = null; this.show(null); this.tilt = SCOOP.down; this.hang();
    this.ctx.player.character.face({});
  }

  // ---------------------------------------------------------------- water
  private wash(): void {
    const s = from(SPOUT, 0, 1.22), yaw = SPOUT.yaw + Math.PI;
    this.ctx.face(yaw, 0.2, 0.7);
    this.walk.start({ ...s, yaw, y: SPOUT.y }, () => this.start('wash', yaw));
  }

  private test(b: Basin): void {
    const p = this.ctx.player.pos, yaw = Math.atan2(b.x - p.x, b.z - p.z);
    this.walk.start({ x: p.x, z: p.z, yaw, y: p.y }, () => this.start('test', yaw, { pool: b }));
  }

  /** Down on to the ledge under the rim, the back against it, at the place where one stands. */
  private soak(b: Basin): void {
    const pl = this.ctx.player, p = pl.pos, a = Math.atan2(p.z - b.z, p.x - b.x), c = Math.cos(a), s = Math.sin(a);
    let r = Math.hypot(p.x - b.x, p.z - b.z); r -= shoreAt(b, p.x, p.z);
    const yaw = Math.atan2(-c, -s), rim = r + 0.18;
    this.ctx.face(yaw, 0.14, 0.9);
    const sit = (): void => {
      const seat = r - 0.36;
      pl.sitOn(b.x + c * seat, b.z + s * seat, b.y - SEAT, yaw);
      if (pl.state !== 'pose') return;
      this.bath = { pool: b, t: 0, towel: -1, line: Math.floor(Math.random() * SOAK.length) };
      pl.character.hatOff = true;
      this.ctx.audio.playAt('splash_mid', pl.pos.x, b.y, pl.pos.z, 0.45, 4, 30, 1.15);
      if (this.ctx.store.add('spring.baths') === 1) this.ctx.notify('把帽子搁在池边，慢慢坐进热水里');
    };
    if (shoreAt(b, p.x, p.z) > 0.3) this.walk.start({ x: b.x + c * rim, z: b.z + s * rim, yaw, y: b.y + 0.2 }, sit); else sit();
  }

  private soaking(dt: number): void {
    const b = this.bath!, { player: pl, audio } = this.ctx, c = pl.character;
    if (pl.state !== 'pose' || pl.posing !== 'chair') {
      this.bath = null; this.towel.visible = false; c.hatOff = false; c.face({});
      audio.playAt('splash_small', pl.pos.x, b.pool.y, pl.pos.z, 0.4, 4, 24);
      return;
    }
    const was = b.t; b.t += dt;
    if (Math.floor(was / 9) !== Math.floor(b.t / 9)) { b.line++; audio.playAt('splash_small', pl.pos.x, b.pool.y, pl.pos.z, 0.12, 3, 16, 0.8); }
    const ease = smooth(b.t, 0.6, 3);
    c.face({ smile: 0.55 * ease, blink: 0.62 * ease });
    // the arms float up beside the body
    const yaw = pl.yaw, float = smooth(b.t, 0.5, 1.6) * 0.8;
    for (const side of ['L', 'R'] as const) {
      if (side === 'R' && b.towel >= 0 && b.towel < 1.2) continue;
      const e = (side === 'L' ? 1 : -1) * (0.36 + 0.02 * Math.sin(b.t * 0.7)), ahead = -0.12 + 0.03 * Math.sin(b.t * 0.9 + (side === 'L' ? 0 : 1.4));
      A.set(pl.pos.x + Math.cos(yaw) * e + Math.sin(yaw) * ahead, b.pool.y - 0.05 + 0.012 * Math.sin(b.t * 1.3), pl.pos.z - Math.sin(yaw) * e + Math.cos(yaw) * ahead);
      c.reach(side, A, { palm: true, weight: float, idle: true });
    }
    if (b.towel < 0) { this.towel.visible = false; return; }
    b.towel += dt;
    // on the crown of the head: above the lips and a little behind them
    c.mouth(B); B.x -= Math.sin(yaw) * 0.085; B.z -= Math.cos(yaw) * 0.085; B.y += 0.205 * c.height / 1.7;
    const k = smooth(b.towel, 0.1, 0.75), down = smooth(b.towel, 0.85, 1.2);
    if (b.towel < 1.2) { A.set(pl.pos.x - Math.cos(yaw) * 0.32, b.pool.y + 0.1, pl.pos.z + Math.sin(yaw) * 0.32); C.copy(A).lerp(B, k); C.y += 0.07; c.reach('R', C, { palm: true, weight: smooth(b.towel, 0, 0.2) * (1 - down) }); } else C.copy(B);
    this.towel.visible = true;
    if (b.towel < 1.2) this.towel.position.set(C.x, C.y - 0.07, C.z); else this.towel.position.copy(B);
    this.towel.rotation.set(0, yaw, 0);
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, time: number): void {
    const { camera, audio } = this.ctx, cam = camera.position, far = Math.hypot(cam.x - EGG_HOLE.x, cam.z - EGG_HOLE.z);
    if (!this.sounded) {
      this.sounded = true;
      audio.addEmitter('river', 344, 5.5, -204, { ref: 2.6, max: 42, volume: 0.34 });
      audio.addEmitter('waterfall', 320, 13, -204, { ref: 3, max: 48, volume: 0.2 });
      audio.addEmitter('drips', 306, 21, -203, { ref: 2.5, max: 26, volume: 0.5 });
    }
    this.walk.update(dt);
    if (this.walk.busy && this.hand) {
      const pl = this.ctx.player, c = pl.character;
      A.set(pl.pos.x + Math.sin(pl.yaw) * 0.34 - Math.cos(pl.yaw) * 0.16, pl.pos.y + 1.08 * c.height / 1.7, pl.pos.z + Math.cos(pl.yaw) * 0.34 + Math.sin(pl.yaw) * 0.16);
      c.reach('R', A, { weight: 0.8 }); c.fingers('R', 0.8, 1); this.inHand();
    } else if (this.hand && !this.job) this.show(null);
    if (this.job) this.work(this.job, dt);
    if (this.bath) this.soaking(dt);
    for (let i = 0; i < ROOM; i++) if (this.eggs[i] >= 0) { const was = this.eggs[i]; this.eggs[i] += dt; if (was < BLACK && this.eggs[i] >= BLACK) this.hang(); }
    // the net sways in the boiling water
    this.near = far < 60;
    for (const o of [this.net, ...this.basket, ...this.pot, ...this.dark]) o.visible = this.near;
    if (far < 26) {
      if (!this.job) { this.bob = 0.012 * Math.sin(time * 3.1) + 0.007 * Math.sin(time * 7.3); this.tilt = SCOOP.down + this.bob; this.hang(); }
      if ((this.bubble -= dt) <= 0) { this.bubble = 1.1 + Math.random() * 1.6; audio.playAt('bubbles', EGG_HOLE.x, EGG_HOLE.y, EGG_HOLE.z, 0.22, 2.5, 16, 0.75 + Math.random() * 0.4); }
    }
    let any = false;
    this.bits.forEach((b, i) => {
      if (b.r > 1.3) return;
      any = true; b.r += dt; b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt);
      M.compose(b.p, Q.setFromEuler(E.set(b.r * 9 + i, i * 2, b.r * 7)), S.set(0.32, 0.08, 0.26).multiplyScalar(b.r > 1.25 ? 0 : 1));
      for (const im of this.chips) { im.setMatrixAt(i, M); im.instanceMatrix.needsUpdate = true; }
    });
    if (!any && this.chips[0]?.visible) for (const im of this.chips) im.visible = false;
  }
}
const B2 = new THREE.Matrix4().makeScale(0, 0, 0);
