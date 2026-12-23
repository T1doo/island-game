import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import { into, out, SHORE, TUB, YAW } from '../../world/turtles/plan';
import { smooth, type PlayCtx } from '../play/kit';
import type { Offer } from '../Interact';
import { GUEST, type Grown } from './Grown';
import { AHEAD, Knees, UP } from './kneel';
import type { Tracks } from './Tracks';

const NAMES = ['泡泡', '年糕', '阿慢', '团团', '贝贝', '豆花', '小饼', '月亮'], WHY = ['被旧渔网缠住了脚', '肚子胀气，沉不下水', '累坏了，漂到了沙滩上', '龟壳上长满了藤壶', '误吃了塑料袋'];
/** How much care it takes until one is well: feeding and brushing count once a day each. */
const WELL = 4, SIZE = 0.52;
const A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), F = new THREE.Vector3();
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

type Doing = 'away' | 'swims' | 'fed' | 'brushed' | 'lifted' | 'carried' | 'put' | 'leaves';

/** The young turtle that gets well in the tub: fed and brushed by hand for some days, then carried down to the sea. */
export class Guest {
  doing: Doing = 'swims';
  private at = { x: 0, y: 0, z: 0, yaw: 0 }; private a = 0; private stroke = 0; private row = 0.5; private head = 0; private t = 0; private roll = 0;
  private leaf: THREE.Group; private brush: THREE.Group; private mid: { x: number; y: number; z: number };
  private from = new THREE.Vector3(); private side = 0; private water: THREE.Mesh; private trod = 0; private up = 0;

  constructor(private ctx: PlayCtx, private grown: Grown, private tracks: Tracks, private knees: Knees, private today: () => number, group: THREE.Group) {
    const [x, z] = out(TUB.u, TUB.w);
    this.mid = { x, y: ctx.world.terrainAt(x, z) + TUB.water, z };
    this.leaf = ctx.models.spawn('turtleLeaf'); this.brush = ctx.models.spawn('turtleBrush');
    this.water = new THREE.Mesh(new THREE.CircleGeometry(TUB.r - 0.06, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4fb3ad, transparent: true, opacity: 0.42, roughness: 0.06, metalness: 0, depthWrite: false }));
    this.water.position.set(x, this.mid.y, z); this.water.renderOrder = 2; this.water.receiveShadow = true;
    // the brush lies on the board at the rim
    this.home();
    group.add(this.leaf, this.brush, this.water);
    this.leaf.visible = false;
    if (!ctx.store.get('turtle.guest')) { ctx.store.set('turtle.guest', 1); ctx.store.set('turtle.care', 2); }
    this.settle();
  }

  /** Which of those that went back to the sea two days ago or longer one might meet there (counted from 1): the latest, or any. */
  friend(latest: boolean): number | null {
    const { store } = this.ctx, last = store.get('turtle.last'), n = last && this.today() + 10 - store.get('turtle.since') < 2 ? last - 1 : last;
    return n < 1 ? null : latest ? n : 1 + Math.floor(Math.random() * n);
  }
  /** The name of the n-th. */
  static called(n: number): string { return NAMES[(n - 1) % NAMES.length]; }

  private home(): void { const [x, z] = out(TUB.u + TUB.r + 0.13, TUB.w + 0.94); this.brush.position.set(x, this.mid.y - TUB.water + TUB.rim + 0.085, z); this.brush.rotation.set(0, YAW + 0.95, 0); }
  /** which of them all it is, and with that its name and the drawing on its shell */
  private get who(): number { return (this.ctx.store.get('turtle.guest', 1) - 1) % NAMES.length; }
  get name(): string { return NAMES[this.who]; }
  get care(): number { return this.ctx.store.get('turtle.care'); }
  get well(): boolean { return this.care >= WELL; }
  get here(): boolean { return this.doing !== 'away' && this.doing !== 'leaves'; }
  get carrying(): boolean { return this.doing === 'lifted' || this.doing === 'carried'; }
  get busy(): boolean { return this.doing === 'fed' || this.doing === 'brushed' || this.doing === 'lifted' || this.doing === 'put'; }

  /** After one has gone the tub stands empty until the next day. */
  private settle(): void {
    const { store } = this.ctx, gone = store.get('turtle.gone');
    if (!gone) { if (this.doing === 'away') this.doing = 'swims'; return; }
    if (this.today() + 10 > gone) { store.set('turtle.gone', 0); store.add('turtle.guest'); store.set('turtle.care', 0); this.doing = 'swims'; } else this.doing = 'away';
  }

  offer(): Offer | null {
    const p = this.ctx.player.pos, d = Math.hypot(p.x - this.mid.x, p.z - this.mid.z);
    if (this.doing === 'carried') {
      const [, w] = into(p.x, p.z), y = this.ctx.world.terrainAt(p.x, p.z);
      if (w > SHORE - 9 && y > 0.02 && y < 1.1) return { text: `让${this.name}回大海`, at: null, act: () => this.release() };
      return d < 2.3 ? { text: `把${this.name}放回水里`, at: null, act: () => this.back() } : null;
    }
    if (d > TUB.r + 0.95 || Math.abs(p.y - (this.mid.y - TUB.water)) > 0.7 || this.busy) return null;
    if (this.doing === 'away') return { text: '疗养池空着，明天也许有新客人', at: null, act: () => this.ctx.notify('上一只已经游回大海了，这是最好的消息') };
    if (this.doing !== 'swims') return null;
    const { store } = this.ctx, day = this.today() + 10, fed = store.get('turtle.fed') === day, clean = store.get('turtle.brushed') === day;
    if (this.well) return { text: `抱起${this.name}，送它回家`, at: null, act: () => this.lift() };
    if (!fed) return { text: `喂${this.name}吃海菜`, at: null, act: () => this.work('fed') };
    if (!clean) return { text: `给${this.name}刷刷壳`, at: null, act: () => this.work('brushed') };
    return { text: `看看${this.name}`, at: null, act: () => this.ctx.notify(`${this.name}：${WHY[(store.get('turtle.guest', 1) - 1) % WHY.length]}。今天照顾好了，明天再来看它`) };
  }

  /** At the rim, facing the middle. */
  private face(): void {
    const pl = this.ctx.player, dx = this.mid.x - pl.pos.x, dz = this.mid.z - pl.pos.z, d = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), r = TUB.r + 0.2;
    pl.startPose('idle', { x: this.mid.x - dx / d * r, z: this.mid.z - dz / d * r, y: this.ctx.world.groundAt(this.mid.x - dx / d * r, this.mid.z - dz / d * r, pl.pos.y + 0.2), yaw, lock: true });
    this.side = Math.atan2(-dx, -dz);
    AHEAD.set(Math.sin(yaw), 0, Math.cos(yaw));
    this.ctx.face(yaw, pl.character.headless ? 0.85 : 0.5, 0.75);
  }

  /** Where it is while it is being fed or brushed: with its head to the rim. */
  private berth(out_: THREE.Vector3): number {
    const r = TUB.r - (this.doing === 'fed' ? 0.62 : 0.48);
    out_.set(this.mid.x + Math.sin(this.side) * r, this.mid.y, this.mid.z + Math.cos(this.side) * r);
    return this.side;
  }

  private work(kind: 'fed' | 'brushed'): void {
    const pl = this.ctx.player;
    this.face();
    if (pl.state !== 'pose') return;
    this.doing = kind; this.t = 0;
    const seconds = kind === 'fed' ? 6.4 : 6, right = (t: number, c: Contact) => {
      if (this.doing !== kind || t > seconds - 0.35) return false;
      S.set(-AHEAD.z, 0, AHEAD.x);                                          // to the right
      this.berth(A);
      if (kind === 'fed') {
        // the leaf held out just over the water, given a little pull when it bites
        const tug = this.bites(t) * 0.035;
        c.fist = true; c.at.copy(A).addScaledVector(AHEAD, -0.415).addScaledVector(UP, 0.215 - tug); c.into.copy(S).multiplyScalar(-1).addScaledVector(UP, 0.35).normalize(); c.fingers.copy(AHEAD).addScaledVector(UP, -0.6); c.curl = 1; c.weight = smooth(0.1, 0.6, t);
      } else {
        const k = Math.sin((t - 0.9) * 5.2);
        c.fist = true; c.at.copy(A).addScaledVector(S, 0.09 * k).addScaledVector(AHEAD, -0.2 - 0.04 * Math.sin(t * 1.3)).addScaledVector(UP, 0.175 - 0.02 * Math.abs(k)); c.into.copy(S).multiplyScalar(-1); c.fingers.copy(AHEAD).addScaledVector(UP, -0.7); c.curl = 0.95; c.weight = smooth(0.2, 0.7, t);
      }
      return true;
    };
    const left = (t: number, c: Contact) => {          // the other hand on the rim, or under the chin of the shell
      if (this.doing !== kind || t > seconds - 0.35) return false;
      S.set(-AHEAD.z, 0, AHEAD.x);
      A.set(this.mid.x + Math.sin(this.side) * (TUB.r + 0.0), this.mid.y - TUB.water + TUB.rim + 0.028, this.mid.z + Math.cos(this.side) * TUB.r);
      c.at.copy(A).addScaledVector(S, -0.3); c.into.copy(UP).multiplyScalar(-1); c.fingers.copy(AHEAD); c.curl = 0.25; c.weight = 1;
      return true;
    };
    this.berth(B);
    pl.touch.start({ seconds, bow: pl.character.headless ? (kind === 'fed' ? 0.36 : 0.6) : 1.15, eyes: B.clone().addScaledVector(AHEAD, kind === 'fed' ? -0.26 : -0.06).addScaledVector(UP, 0.12), R: right, L: left, held: () => this.hold(kind, seconds) });
  }
  /** The bunch of weed or the brush, in the fist wherever the arm has got it to. */
  private hold(kind: 'fed' | 'brushed', seconds: number): void {
    if (this.doing !== kind) return;
    this.ctx.player.character.hand('R', F);
    if (kind === 'fed') { this.leaf.position.copy(F); return; }
    const on = smooth(0.35, 0.75, this.t) * (1 - smooth(seconds - 0.7, seconds - 0.4, this.t)), yaw = this.side + Math.PI;
    F.addScaledVector(AHEAD, 0.142); F.y -= 0.058;                             // the fist is round the handle, the bristles are ahead of it
    this.home(); this.brush.position.lerp(F, on); this.brush.rotation.set(0.32 * on, this.brush.rotation.y + wrap(yaw - this.brush.rotation.y) * on, 0);
  }
  /** 0 … 1: how far it has its mouth on the leaf. */
  private bites(t: number): number { return Math.max(smooth(2.1, 2.35, t) * (1 - smooth(2.7, 2.95, t)), smooth(3.5, 3.75, t) * (1 - smooth(4.1, 4.35, t)), smooth(4.8, 5.05, t) * (1 - smooth(5.5, 5.75, t))); }

  private lift(): void {
    const pl = this.ctx.player;
    this.face();
    if (pl.state !== 'pose') return;
    this.doing = 'lifted'; this.t = 0; this.up = 0; this.from.set(this.at.x, this.at.y, this.at.z);
  }
  private back(): void { this.doing = 'swims'; this.a = Math.atan2(this.ctx.player.pos.x - this.mid.x, this.ctx.player.pos.z - this.mid.z); this.ctx.audio.playAt('splash_small', this.mid.x, this.mid.y, this.mid.z, 0.4, 3, 20, 1.2); }

  private release(): void {
    const pl = this.ctx.player, x = pl.pos.x + Math.sin(YAW) * 0.75, z = pl.pos.z + Math.cos(YAW) * 0.75, y = this.ctx.world.terrainAt(x, z);
    this.doing = 'put'; this.t = 0;
    const hand = (s: 1 | -1) => (t: number, c: Contact) => {
      if (this.doing !== 'put' || t > 2.4) return false;
      S.set(AHEAD.z, 0, -AHEAD.x);
      c.at.set(this.at.x, this.at.y + 0.055, this.at.z).addScaledVector(S, s * 0.185); c.into.copy(S).multiplyScalar(-s).addScaledVector(UP, 0.35).normalize(); c.fingers.copy(AHEAD).addScaledVector(UP, -0.35); c.curl = 0.35; c.weight = 1;
      return true;
    };
    this.knees.start({ at: { x, y, z }, yaw: YAW, seconds: 3.6, hint: '轻轻放下，让它自己走…', hands: { R: hand(-1), L: hand(1) }, far: 0.66,
      run: (t, was) => {
        if (this.doing !== 'put') return;
        const k = smooth(0.1, 1.5, t);
        this.at.x += (x - this.at.x) * Math.min(1, k * 0.25 + (k > 0.99 ? 1 : 0)); this.at.z += (z - this.at.z) * Math.min(1, k * 0.25 + (k > 0.99 ? 1 : 0)); this.at.y += (y - this.at.y) * Math.min(1, k * 0.2 + (k > 0.99 ? 1 : 0)); this.at.yaw += wrap(YAW - this.at.yaw) * k * 0.2;
        if (was < 1.5 && t >= 1.5) this.ctx.audio.playAt('step_sand', x, y, z, 0.5, 3, 20, 0.8);
        if (was < 2.2 && t >= 2.2) this.leave();
      },
      done: () => { if (this.doing === 'put') this.leave(); } });
  }
  private leave(): void {
    if (this.doing === 'leaves') return;
    this.doing = 'leaves'; this.t = 0; this.at.y = this.ctx.world.terrainAt(this.at.x, this.at.z);
    const { store, notify } = this.ctx, n = store.add('turtle.healed');
    store.set('turtle.gone', this.today() + 10); store.set('turtle.last', store.get('turtle.guest', 1)); store.set('turtle.since', this.today() + 10);
    notify(n === 1 ? `${this.name}认得大海的方向，再见，${this.name}！` : `再见，${this.name}！这是你送走的第 ${n} 只康复的海龟`);
  }

  overlay(hint: (text: string) => void): void {
    if (this.doing === 'fed') hint(this.t < 5.8 ? '把海菜伸到它嘴边…' : '吃饱了'); else if (this.doing === 'brushed') hint('顺着龟壳轻轻刷…');
  }

  update(dt: number, time: number): void {
    const { player: pl, camera, world, audio, store, notify } = this.ctx, near = Math.hypot(camera.position.x - this.mid.x, camera.position.z - this.mid.z);
    this.water.visible = this.brush.visible = near < 60;
    if (this.doing === 'away') { this.settle(); this.grown.hide(GUEST); return; }
    this.t += dt;
    const o = this.at, was = this.t - dt, past = (a: number) => was < a && this.t >= a;
    let pitch = 0, slope = false, lift = 0.1 * Math.sin(time * 0.9);
    this.leaf.visible = false;
    if (this.doing === 'swims') {
      if (near > 60) { this.grown.hide(GUEST); return; }
      // round and round, slowly, now and then a rest; it comes up for a breath
      const pace = this.well ? 1.5 : 1, go = 0.5 + 0.5 * Math.sin(time * 0.23);
      this.a += dt * 0.32 * pace * (0.3 + go); this.row = 0.25 + 0.45 * go * pace;
      const r = TUB.r - 0.62, yaw = this.a + Math.PI / 2;
      A.set(this.mid.x + Math.sin(this.a) * r, this.mid.y - 0.085 - 0.05 * (0.5 + 0.5 * Math.sin(time * 0.4)), this.mid.z + Math.cos(this.a) * r);
      const k = Math.min(1, dt * 2.2);
      o.x += (A.x - o.x) * (o.y === 0 ? 1 : k); o.z += (A.z - o.z) * (o.y === 0 ? 1 : k); o.y += (A.y - o.y) * (o.y === 0 ? 1 : k); o.yaw += wrap(yaw - o.yaw) * k;
      this.roll = -0.08; lift += 0.5 * Math.max(0, Math.sin(time * 0.4) - 0.7) * 3;
    } else if (this.doing === 'fed' || this.doing === 'brushed') {
      const end = this.doing === 'fed' ? 6.4 : 6;
      if (pl.state !== 'pose') { this.doing = 'swims'; pl.touch.stop(); this.home(); return; }
      const yaw = this.berth(A), k = Math.min(1, dt * 3.2);
      o.x += (A.x - o.x) * k; o.z += (A.z - o.z) * k; o.yaw += wrap(yaw - o.yaw) * k; this.roll *= 1 - k;
      this.row = 0.22;
      if (this.doing === 'fed') {
        const bite = this.bites(this.t);
        o.y += (this.mid.y - 0.045 + 0.03 * bite - o.y) * k; pitch = -0.1; lift = 0.25 + 0.55 * bite;
        this.leaf.visible = this.t > 0.35 && this.t < 5.6;
        const ate = 1 - 0.3 * (smooth(2.6, 2.8, this.t) + smooth(4, 4.2, this.t) + smooth(5.4, 5.55, this.t));
         this.leaf.scale.setScalar(ate); this.leaf.rotation.y = this.side;
        for (const a of [2.35, 3.75, 5.05]) if (past(a)) audio.playAt('munch', o.x, o.y, o.z, 0.5, 2, 14, 1.25);
      } else {
        o.y += (this.mid.y - 0.01 - o.y) * k; lift = 0.5 + 0.3 * Math.sin(this.t * 2.1);
        // the brush in the right hand, its bristles on the shell
        S.set(-AHEAD.z, 0, AHEAD.x);
        const kk = Math.sin((this.t - 0.9) * 5.2), on = smooth(0.35, 0.75, this.t) * (1 - smooth(end - 0.6, end - 0.3, this.t));
        this.roll = 0.06 * kk * on;
        if (Math.abs(kk) > 0.97 && Math.sin((this.t - dt - 0.9) * 5.2) * kk < kk * kk && this.t > 1) audio.playAt('brush_fern', o.x, o.y, o.z, 0.12, 2, 10, 1.4);
      }
      if (this.t >= end) {
        const kind = this.doing;
        this.doing = 'swims'; this.a = this.side; this.home(); pl.endPose(pl.pos.x, pl.pos.z);
        store.set(kind === 'fed' ? 'turtle.fed' : 'turtle.brushed', this.today() + 10); store.add('turtle.care');
        notify(this.well ? `${this.name}有力气了，抱它回大海吧` : kind === 'fed' ? `${this.name}吃得很香，胃口一天比一天好` : `${this.name}舒服得直伸脖子，壳也亮了`);
      }
    } else if (this.doing === 'lifted' || this.doing === 'carried') {
      const ch = pl.character, k = ch.height / 1.7, root = ch.root;
      if (this.doing === 'lifted') {
        if (pl.state !== 'pose') { this.back(); return; }
        if (this.t < 0.6) { const yaw = this.berth(A); const q = Math.min(1, dt * 4); o.x += (A.x - o.x) * q; o.z += (A.z - o.z) * q; o.yaw += wrap(yaw - o.yaw) * q; }
        if (past(0.95)) audio.playAt('splash_small', o.x, o.y, o.z, 0.4, 3, 20, 1.3);
        if (this.t > 1.9) { this.doing = 'carried'; pl.endPose(pl.pos.x, pl.pos.z); notify(`${this.name}在你怀里划着脚。抱它走到水边，放在湿沙上`); }
      } else if ((pl.state !== 'ground' && pl.state !== 'air') || Math.hypot(pl.pos.x - this.mid.x, pl.pos.z - this.mid.z) > 75) { this.back(); notify(`${this.name}回到疗养池里了`); return; }
      this.up = Math.min(1, this.up + (this.doing === 'carried' || this.t > 0.6 ? dt * 0.9 : 0));
      root.updateWorldMatrix(true, false);
      const bob = 0.01 * Math.sin((ch.gaitPhase || 0) * Math.PI * 4);
      root.localToWorld(ch.headless ? A.set(0, (1.13 + bob) * k, 0.52 * k) : A.set(0, (1.0 + bob) * k, 0.37 * k));
      const u = smooth(0, 1, this.up), yaw = pl.yaw;
      if (this.doing === 'lifted' && this.t < 0.6) { /* still in the water */ } else if (this.up < 1) { o.x += (A.x - o.x) * u * 0.3; o.y += (A.y - o.y) * u * 0.3; o.z += (A.z - o.z) * u * 0.3; o.yaw += wrap(yaw - o.yaw) * u * 0.3; } else { o.x = A.x; o.y = A.y; o.z = A.z; o.yaw = yaw; }
      this.row = 0.35 + 0.4 * Math.max(0, Math.sin(time * 1.1)); pitch = -0.22 * u; lift = 0.5 + 0.4 * Math.sin(time * 1.6); this.roll = 0;
      AHEAD.set(Math.sin(yaw), 0, Math.cos(yaw)); S.set(Math.cos(yaw), 0, -Math.sin(yaw));
      const w = this.doing === 'lifted' ? smooth(0.2, 0.6, this.t) : 1, along = Math.abs(wrap(o.yaw - yaw)) < 0.8;
      for (const s of ['L', 'R'] as const) {
        const e = s === 'L' ? 1 : -1;
        B.set(o.x, o.y + 0.045, o.z).addScaledVector(S, e * (along ? 0.18 : 0.2)).addScaledVector(AHEAD, -0.02);
        ch.reach(s, B, { palm: true, stick: F.copy(UP).multiplyScalar(0.9).addScaledVector(S, e * 0.35).addScaledVector(AHEAD, -0.2).normalize(), knuckles: AHEAD, weight: w, idle: this.doing === 'carried' });
        ch.fingers(s, 0.4, w);
      }
    } else if (this.doing === 'put') { this.row = 0.8; lift = 0.6; slope = this.t > 2; }
    else {
      // over the wet sand by itself, faster and faster, and out
      const sea = world.waterAt(o.x, o.z, time), y = world.terrainAt(o.x, o.z), deep = sea - y;
      this.row += (1 - this.row) * Math.min(1, dt * 2); lift = 0.35; slope = deep < 0.15;
      const v = (deep > 0.12 ? 0.5 + Math.min(1.2, deep) : 0.42 * 1.7 * Math.max(0, -Math.cos(this.stroke))) * dt;
      o.yaw += wrap(YAW - o.yaw) * dt; o.x += Math.sin(o.yaw) * v; o.z += Math.cos(o.yaw) * v;
      o.y += (Math.max(y, sea - 0.13 - 0.55 * smooth(0.9, 1.9, deep)) - o.y) * Math.min(1, dt * 6);
      if ((this.trod += v) > 0.2 && deep < 0) { this.trod = 0; this.tracks.add(o.x, o.z, o.yaw, 0.86, 0.26); audio.playAt('step_sand', o.x, y, o.z, 0.2, 2, 14, 1.1); }
      if (deep > 2.4 || this.t > 90) { this.doing = 'away'; o.y = 0; this.grown.hide(GUEST); return; }
    }
    this.stroke += dt * (1.2 + 3.4 * this.row);
    this.head += (lift - this.head) * (1 - Math.exp(-dt * 5));
    this.grown.mark(GUEST, this.who); this.grown.lay(GUEST, { x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch, roll: this.roll, size: SIZE, stroke: this.stroke, row: this.row, head: this.head, slope });
  }
}
