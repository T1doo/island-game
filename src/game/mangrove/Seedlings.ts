import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { BASKET, DECK, out, PLOTS, YAW } from '../../world/mangrove/plan';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from '../play/kit';
import { Walkup } from '../play/walkup';

/** How many days old a seedling is when it looks like the next model, and the words for each age. */
const AGES = [0, 1, 3, 6];
const LOOKS = ['根还没扎稳，让它好好待着', '冒出第一对新叶子了', '长出了小小的气根', '已经是一棵像样的小红树了'];
/** Seconds of the planting: down on the knees, the stalk into the mud, the mud pressed round it, up again. */
const DOWN = 0.75, IN = 1.75, PATS = 3.7, END = 4.1, LOOK = 2.4;
const TOP = 0.23, GRIPS = [0.055, -0.045];          // of the stalk above its middle, and where the hands hold it

const FWD = new THREE.Vector3(), SIDE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();

interface Plot { x: number; y: number; z: number; age: number; yaw: number }

/** Young mangroves: one is taken from the basket on the landing, carried down to the mud and planted with both hands. It grows with the days. */
export class Seedlings implements Toy {
  readonly plots: Plot[];
  private walk: Walkup;
  private seed: THREE.Group;
  private stages: THREE.InstancedMesh[][];
  private group = new THREE.Group();
  /** carried: how far it has come up into the hand; -1: none */
  private lift = -1;
  private job: { plot: Plot; look: boolean } | null = null;
  private t = 0;
  private day = -1;
  private basket: { x: number; z: number };

  constructor(private ctx: PlayCtx, private today: () => number) {
    const { world, models } = ctx;
    this.walk = new Walkup(ctx.player, (x, z, y) => world.groundAt(x, z, y));
    const [bx, bz] = out(BASKET.u, BASKET.w);
    this.basket = { x: bx, z: bz };
    this.plots = PLOTS.map(([u, w], i) => { const [x, z] = out(u, w); return { x, y: world.terrainAt(x, z), z, age: -1, yaw: i * 2.4 }; });
    this.seed = models.spawn('mangroveSeed'); this.seed.visible = false;
    ctx.group.add(this.seed, this.group);
    this.stages = AGES.map((_, k) => { const m = models.spawnMany(`mangroveSprout${k}`, PLOTS.length); this.group.add(...m); return m; });
    this.grow();
  }

  get busy(): boolean { return this.walk.busy || !!this.job; }
  get carrying(): boolean { return this.lift >= 0; }

  /** Every seedling as big as its days make it. */
  private grow(): void {
    this.day = this.today();
    this.plots.forEach((p, i) => {
      const since = this.ctx.store.get(`mangrove.plot${i}`);
      p.age = since ? Math.max(0, this.day - (since - 1)) : -1;
      const stage = AGES.filter((a) => p.age >= a).length - 1;
      this.stages.forEach((m, k) => { M.compose(A.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.yaw), S.setScalar(k === stage ? 0.94 + 0.13 * ((i * 7) % 5) / 5 : 0)); for (const im of m) { im.setMatrixAt(i, M); im.instanceMatrix.needsUpdate = true; } });
    });
  }

  offer(player: Player): Offer | null {
    if (this.busy) return null;
    const p = player.pos, b = Math.hypot(this.basket.x - p.x, this.basket.z - p.z);
    if (b < 1.35 && Math.abs(p.y - DECK) < 0.5) return this.carrying ? { text: '把树苗放回篮子', at: null, act: () => this.put() } : { text: '拿一棵红树苗', at: { x: this.basket.x, y: DECK + 0.35, z: this.basket.z }, act: () => this.take(player) };
    let best: Plot | null = null, d = this.carrying ? 2 : 1.3;
    for (const q of this.plots) { const r = Math.hypot(q.x - p.x, q.z - p.z); if (r < d && (q.age < 0) === this.carrying && Math.abs(p.y - q.y) < 0.7) { d = r; best = q; } }
    if (!best) return null;
    const plot = best;
    return this.carrying ? { text: '把树苗种进泥里', at: null, act: () => this.kneel(plot, false) } : { text: '看看你种的红树', at: null, act: () => this.kneel(plot, true) };
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.job && !this.job.look) hint(this.t < IN ? '把根尖插进软泥里…' : '把泥压实…');
  }

  private take(player: Player): void {
    const { x, z } = this.basket;
    this.lift = 0;
    this.seed.position.set(x, DECK + 0.42, z);
    this.ctx.audio.playAt('bag', x, DECK, z, 0.35, 3, 18, 1.3);
    player.yaw = Math.atan2(x - player.pos.x, z - player.pos.z);
    if (this.plots.every((p) => p.age >= 0)) this.ctx.notify('泥滩已经种满了，它们会自己长成一片林子');
    else if (!this.ctx.store.get('mangrove.planted')) this.ctx.notify('沿木栈道往前走，下到旁边的泥滩上，选个空地种下它');
  }

  private put(): void { this.lift = -1; this.seed.visible = false; this.ctx.audio.playAt('bag', this.basket.x, DECK, this.basket.z, 0.3, 3, 18, 1.2); }

  /** Down on the knees before a plot, the back to the walk. */
  private kneel(plot: Plot, look: boolean): void {
    const pl = this.ctx.player, headless = pl.character.headless, far = headless ? 0.8 : 0.6, x = plot.x - Math.sin(YAW) * far, z = plot.z - Math.cos(YAW) * far;
    this.walk.start({ x, z, yaw: YAW, y: this.ctx.world.terrainAt(x, z) }, () => {
      pl.startPose('kneel', { yaw: YAW, lock: true });
      this.job = { plot, look }; this.t = 0;
      this.ctx.face(YAW, headless ? 1 : 0.5, 0.8);
      const all = look ? LOOK : END, eyes = new THREE.Vector3(plot.x, plot.y + 0.16, plot.z);
      const hand = (s: 1 | -1) => (_t: number, c: { at: THREE.Vector3; into: THREE.Vector3; fingers: THREE.Vector3; curl: number; fist: boolean; weight: number }) => {
        if (!this.job || this.t > all - 0.3) return false;
        this.axes();
        const t = this.t;
        if (look) {            // one hand under a leaf
          if (s > 0) return false;
          const tall = [0.3, 0.42, 0.55, 0.62][AGES.filter((a) => plot.age >= a).length - 1] ?? 0.3;
          c.at.set(plot.x, plot.y + tall + 0.015 * Math.sin(t * 5), plot.z).addScaledVector(SIDE, -0.07).addScaledVector(FWD, -0.05);
          c.into.copy(SIDE).addScaledVector(UP, 0.4).normalize(); c.fingers.copy(FWD).addScaledVector(UP, 0.35); c.curl = 0.3; c.weight = smooth(0.4, 0.8, t);
          return true;
        }
        const pat = smooth(IN, IN + 0.35, t);
        if (pat < 0.5) {       // both round the stalk, the right one above
          c.fist = true; c.at.copy(this.seed.position).addScaledVector(UP, GRIPS[s < 0 ? 0 : 1]); c.into.copy(UP); c.fingers.copy(FWD).addScaledVector(SIDE, -s * 0.5); c.curl = 0.95; c.weight = s < 0 ? 1 : smooth(0.35, 0.7, t);
          return true;
        }
        // the flat hands on either side of it, pressing in turn
        const beat = Math.max(0, Math.sin((t - IN) * 7.4 + (s > 0 ? 0 : Math.PI)));
        c.fist = false; c.at.set(plot.x, plot.y + 0.035 + 0.07 * beat, plot.z).addScaledVector(SIDE, s * (0.125 + 0.03 * Math.sin((t - IN) * 1.9))).addScaledVector(FWD, -0.05);
        c.into.copy(UP).multiplyScalar(-1).addScaledVector(SIDE, -s * 0.25).normalize(); c.fingers.copy(FWD).addScaledVector(SIDE, -s * 0.45); c.curl = 0.12; c.weight = 1;
        return true;
      };
      pl.touch.start({ seconds: all, bow: headless ? 0.8 : 0.9, back: headless ? -0.5 : 0, eyes, R: hand(-1), L: hand(1) });
    });
  }

  private axes(): void { const y = this.ctx.player.yaw; FWD.set(Math.sin(y), 0, Math.cos(y)); SIDE.set(Math.cos(y), 0, -Math.sin(y)); }

  private planting(dt: number): void {
    const { plot, look } = this.job!, pl = this.ctx.player, was = this.t, t = (this.t += dt), past = (a: number) => was < a && t >= a;
    if (pl.state !== 'pose') { this.job = null; pl.touch.stop(); return; }
    if (look) {
      if (past(1)) { this.ctx.notify(plot.age ? `种下 ${plot.age} 天，${LOOKS[AGES.filter((a) => plot.age >= a).length - 1]}` : LOOKS[0]); this.ctx.audio.playAt('rustle', plot.x, plot.y, plot.z, 0.25, 3, 14, 1.3); }
    } else {
      if (t < IN + 0.1) {
        // from before the chest down to the mud, then slowly into it
        const k = smooth(0.35, DOWN + 0.35, t), into = smooth(DOWN + 0.4, IN, t);
        this.axes();
        A.set(plot.x, plot.y + TOP + 0.03 - 0.13 * into, plot.z);
        this.seed.position.lerp(A, k > 0.98 ? 1 : 1 - (1 - k) ** (dt * 14)); this.seed.quaternion.slerp(Q.identity(), Math.min(1, k * dt * 9));
        this.seed.visible = true;
      }
      if (past(DOWN + 0.45)) this.ctx.audio.playAt('step_mud', plot.x, plot.y, plot.z, 0.5, 3, 18, 0.7);
      if (past(IN + 0.1)) {
        this.lift = -1; this.seed.visible = false;
        this.ctx.store.set(`mangrove.plot${this.plots.indexOf(plot)}`, this.today() + 1); this.grow();
      }
      for (const a of [IN + 0.5, IN + 0.93, IN + 1.35, IN + 1.78]) if (past(a)) this.ctx.audio.playAt('step_mud', plot.x, plot.y, plot.z, 0.4, 3, 16, 0.9);
      if (past(PATS)) {
        const n = this.ctx.store.add('mangrove.planted');
        this.ctx.notify(n === 1 ? '你的第一棵红树种好了，过几天再来看它长高' : this.plots.every((p) => p.age >= 0) ? '泥滩种满了，这片林子有你的一半功劳' : `种好了，这是第 ${n} 棵`);
      }
    }
    if (t >= (look ? LOOK : END)) { this.job = null; pl.endPose(pl.pos.x, pl.pos.z); }
  }

  update(dt: number): void {
    const pl = this.ctx.player, cam = this.ctx.camera.position;
    this.walk.update(dt);
    this.group.visible = Math.hypot(cam.x - this.plots[6].x, cam.z - this.plots[6].z) < 130;
    if (this.day !== this.today() && !this.job) this.grow();
    if (this.job) { this.planting(dt); return; }
    if (this.lift < 0) return;
    // carried upright in the right hand; whoever swims, climbs or sits down somewhere lets go of it
    const far = Math.hypot(pl.pos.x - this.basket.x, pl.pos.z - this.basket.z) > 45;
    if (far || (pl.state !== 'ground' && pl.state !== 'air' && !this.walk.busy)) { this.put(); if (far) this.ctx.notify('树苗放回篮子里了'); return; }
    this.lift = Math.min(1, this.lift + dt * 2.2);
    const ch = pl.character, k = ch.height / 1.7, root = ch.root, on = smooth(0, 1, this.lift);
    root.updateWorldMatrix(true, false);
    const bob = 0.012 * Math.sin((ch.gaitPhase || 0) * Math.PI * 4);
    root.localToWorld(ch.headless ? A.set(-0.2 * k, (1.27 + bob) * k, 0.46 * k) : A.set(-0.2 * k, (1.02 + bob) * k, 0.33 * k));      // (higher and further out where their own eyes see it)
    this.seed.position.lerp(A, this.lift < 1 ? 1 - (1 - on) ** (dt * 12) : 1);
    if (this.lift >= 0.6) this.seed.position.lerp(A, smooth(0.6, 1, this.lift));
    this.seed.quaternion.copy(root.quaternion).multiply(Q.setFromEuler(E.set(0.12, 0, -0.1)));
    this.seed.visible = true;
    this.axes();
    ch.reach('R', A.copy(this.seed.position).addScaledVector(UP, GRIPS[1]), { stick: S.copy(UP), knuckles: FWD, weight: Math.min(1, this.lift * 3), idle: true });
    ch.fingers('R', 0.92, Math.min(1, this.lift * 3));
  }
}
