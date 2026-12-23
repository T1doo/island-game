import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { Kind } from '../../fauna/Kind';
import type { FourLegs } from '../../fauna/motion';
import { Hearts } from '../../fauna/Hearts';
import { Pose } from '../../fauna/Pose';
import { coatOf, stroke } from '../../fauna/touch';
import { STABLE, TACK, TRAY, TROUGH, YARD } from '../../world/ranch/plan';
import type { OfferNow } from '../Interact';
import { smooth, type PlayCtx } from '../play/kit';
import { Puffs } from '../vehicles/fx';
import type { Horse, Horses } from './Horses';

type Load = '' | 'brush' | 'carrot' | 'saddle';
type Work = 'stroke' | 'brush' | 'feed' | 'girth' | 'pump';
interface Job { work: Work; h: Horse | null; side: number; t: number; long: number; then: () => void }

const A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), F = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler(), WHITE = new THREE.Color(1, 1, 1);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const SECONDS: Record<Work, number> = { stroke: 4.6, brush: 8.2, feed: 4.4, girth: 3.4, pump: 6.2 };
/** the seat of the saddle and the crown of the bridle on a horse at rest */
const SEAT = new THREE.Vector3(0, 1.18, -0.15), CROWN = new THREE.Vector3(0, 1.62, 0.78);
/** the pump in the trough's own axes: where its handle turns */
const PUMP = { x: 1.67, y: 1.2 };
const trough = (x: number, y: number, z: number, o: THREE.Vector3) => { const c = Math.cos(TROUGH.yaw), s = Math.sin(TROUGH.yaw); return o.set(TROUGH.x + c * x + s * z, YARD.y + y, TROUGH.z - s * x + c * z); };
const LIKES: Record<string, string> = { chestnut: '胆子最大，最爱往沙滩上跑', grey: '走起来最稳，喜欢有人摸它的脖子', black: '看着凶，其实见到胡萝卜就走不动', pinto: '年纪最小，跳起来像朵云' };

/** Everything one does for the horses with one's hands: stroking, brushing, a carrot, the saddle, and water from the pump. */
export class Care {
  readonly group = new THREE.Group();
  private load: Load = ''; private saddle: Horse | null = null; private job: Job | null = null; private lift = 0;
  private brush: THREE.Group; private carrot: THREE.Group; private home: { brush: THREE.Group; basket: THREE.Group; handle: THREE.Group }; private water: THREE.Mesh;
  private hearts = new Hearts(8); private puffs = new Puffs(); private from = new THREE.Vector3(); private wide: ((y: number, z: number) => number) | null = null;
  private hang: { saddle: Pose; bridle: Pose } | null = null; private was = 0; private bite = 0;

  constructor(private ctx: PlayCtx, private horses: Horses, private today: () => number) {
    const { models } = ctx, y = YARD.y;
    // a thing that lies in the hand is turned inside a group of its own, so that the hand can hold the group
    const held = (name: string, x: number, yy: number, z: number, dx = 0) => { const g = new THREE.Group(), q = models.spawn(name); q.rotation.set(x, yy, z); q.position.x = dx; g.add(q); g.visible = false; this.group.add(g); return g; };
    this.brush = held('ranchBrushHand', Math.PI / 2, Math.PI / 2, 0); this.carrot = held('ranchCarrot', -Math.PI / 2, 0, 0);
    const lie = (name: string, at: THREE.Vector3, yaw: number) => { const g = models.spawn(name); g.position.copy(at); g.rotation.y = yaw; this.group.add(g); return g; };
    this.home = { brush: lie('ranchBrushHand', A.set(TRAY.x + 0.02, y + 0.115, TRAY.z + 0.01), 1.2), basket: lie('ranchCarrots', A.set(TRAY.x + 0.72, y, TRAY.z + 0.12), 0.4), handle: lie('ranchPump', trough(PUMP.x, PUMP.y, 0, A), TROUGH.yaw) };
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 0.5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x4f8f92, transparent: true, opacity: 0.6, roughness: 0.05, metalness: 0, depthWrite: false }));
    this.water.receiveShadow = true; this.water.renderOrder = 2; this.water.rotation.y = TROUGH.yaw; this.level = ctx.store.get('ranch.water', 0.7);
    this.group.add(this.water, this.hearts.group, this.puffs.points);
  }
  private level = 0.7;

  get busy(): boolean { return !!this.job; }
  /** something for a horse is held out to it, which works from a little further away */
  get offers(): boolean { return this.load === 'carrot'; }
  get carrying(): boolean { return this.load !== ''; }

  // ------------------------------------------------------------------------------------------ what can be done
  /** At work or with full arms: true when nothing else is to be offered. */
  overlay(_offer: OfferNow, hint: (text: string) => void): boolean {
    const j = this.job;
    if (j) { hint({ stroke: `${j.h?.name}把头靠了过来…`, brush: '顺着毛慢慢刷…', feed: j.t < 3.4 ? '把胡萝卜递到它嘴边…' : '吃完了', girth: '放上马鞍，扣好肚带…', pump: '一上一下，把水压上来…' }[j.work]); return true; }
    if (this.load === 'saddle') hint(`抱着${this.saddle!.name}的马鞍，走到它身边`); else if (this.load === 'brush') hint('走到马身边就能给它刷毛'); else if (this.load === 'carrot') hint('走到马跟前喂它');
    return false;
  }

  /** What to do with this horse; false: nothing special. */
  offer(h: Horse, offer: OfferNow): boolean {
    const boxed = h.life.mode === 'home' && h.life.station === 'box';
    if (this.load === 'carrot') { offer(`喂${h.name}吃胡萝卜`, () => this.feed(h)); return true; }
    if (boxed) { this.around(offer); return false; }
    if (this.load === 'brush') { offer(`给${h.name}刷毛`, () => this.groom(h)); return true; }
    if (this.load === 'saddle') { if (this.saddle === h) offer(`给${h.name}备鞍`, () => this.tack(h)); else offer(`这是${this.saddle!.name}的马鞍`, () => this.ctx.notify(`每匹马的鞍都是量身做的，这副是${this.saddle!.name}的`)); return true; }
    return false;
  }

  /** The things of the yard. */
  around(offer: OfferNow): boolean {
    const p = this.ctx.player.pos; if (Math.abs(p.y - YARD.y) > 1) return false;
    const by = (x: number, z: number) => Math.hypot(p.x - x, p.z - z), hands = this.ctx.player.touch;
    if (by(TRAY.x + 0.36, TRAY.z) < 1.25) {
      const brush = by(TRAY.x, TRAY.z) < by(TRAY.x + 0.72, TRAY.z + 0.12);
      if (this.load === 'brush') { offer('放回毛刷', () => { hands.press(this.home.brush.position, { knob: true }); this.put(); }, this.home.brush.position); return true; }
      if (this.load === 'carrot') { offer('放回胡萝卜', () => { hands.press(this.home.basket.position, { knob: true }); this.put(); }, this.home.basket.position); return true; }
      if (!this.load && brush) { offer('拿起毛刷', () => this.pick('brush', this.home.brush.position), this.home.brush.position); return true; }
      if (!this.load) { offer('拿一根胡萝卜', () => this.pick('carrot', A.copy(this.home.basket.position).setY(YARD.y + 0.3)), this.home.basket.position); return true; }
    }
    const bx = STABLE.x + TACK.brackets[0][0], bz = STABLE.z - 0.95;
    if (Math.abs(p.x - bx - 0.5) < 1.1 && Math.abs(p.z - bz) < 1.5) {
      if (this.load === 'saddle') { offer('把马鞍挂回去', () => { this.sound('bag', p.x, p.y + 1, p.z, 0.5); this.put(); }); return true; }
      const h = this.load ? null : this.horses.list.filter((o) => !o.saddled).sort((a, b) => a.far - b.far)[0];
      if (h) { offer(`取下${h.name}的马鞍`, () => { const [x, y, z] = this.bracket(h); hands.press({ x, y, z }, { knob: true, seconds: 0.9 }); this.load = 'saddle'; this.saddle = h; this.lift = 0; this.from.set(x, y, z); this.sound('bag', x, y, z, 0.5); }); return true; }
    }
    trough(PUMP.x + 0.45, 0, 0, A);
    if (!this.load && by(A.x, A.z) < 1.15) {
      if (this.level > 0.94) offer('水槽满了', () => this.ctx.notify('水槽是满的，骑马回来在这里下马，它会自己喝水')); else offer('压水', () => this.pump());
      return true;
    }
    return false;
  }

  private pick(what: 'brush' | 'carrot', at: THREE.Vector3): void { this.ctx.player.touch.press({ x: at.x, y: at.y, z: at.z }, { knob: true, seconds: 0.8 }); const { x, y, z } = at; this.soon = { t: 0.4, go: () => { this.load = what; this.hold(what); this.sound(what === 'brush' ? 'clack' : 'rustle', x, y, z, 0.3); } }; }
  private soon: { t: number; go: () => void } | null = null;
  private hold(what: 'brush' | 'carrot' | ''): void {
    const ch = this.ctx.player.character;
    for (const [k, g] of [['brush', this.brush], ['carrot', this.carrot]] as const) { if (k === what) { ch.grip(g, 'handR', what === 'brush' ? new THREE.Vector3(-0.03, 0, 0.015) : undefined); g.visible = true; } else if (g.visible) { ch.detach(g); g.visible = false; } }
    this.home.brush.visible = what !== 'brush';
  }
  /** Hands free again. */
  put(): void { this.load = ''; this.saddle = null; this.hold(''); }
  private sound(name: string, x: number, y: number, z: number, v: number, rate = 1): void { this.ctx.audio.playAt(name as Parameters<PlayCtx['audio']['playAt']>[0], x, y, z, v, 3, 30, rate); }

  // ------------------------------------------------------------------------------------------ hands at work
  /** Walks up to a place beside the horse, facing it, and begins. `into`: how far round from facing its side the player looks to its head. */
  private begin(work: Work, h: Horse | null, at: { x: number; z: number; yaw: number }, side: number, go: (long: number) => void, then: () => void): void {
    if (h) { h.life.held = 9; h.sim.w = 0; }
    this.horses.approach(at, () => {
      const pl = this.ctx.player; pl.startPose('idle', { x: at.x, z: at.z, y: pl.pos.y, yaw: at.yaw, lock: true }); if (pl.state !== 'pose') { if (h) h.life.held = 0; return; }
      this.job = { work, h, side, t: 0, long: SECONDS[work], then }; if (h) h.life.held = SECONDS[work] + 1; go(SECONDS[work]);
    });
  }
  private sideOf(h: Horse): number { const p = this.ctx.player.pos; return this.horses.local(h, p.x, p.z)[0] >= 0 ? 1 : -1; }
  /** A point of the coat at the side of the trunk (rest pose), and the way out of it there. */
  private flank(h: Horse, side: number, y: number, z: number, at: THREE.Vector3, out: THREE.Vector3): void {
    this.wide ??= measure(this.horses.kinds[0]); const m = h.mover!, w = (q: number) => this.wide!(q, z), x = w(y), j = m.pose.skel.at(z > -0.1 ? 'chest' : 'hips');
    at.set(side * x, y, z); m.pose.toWorld(m.pose.point(j, at, at));
    out.set(side, (w(y - 0.08) - w(y + 0.08)) / 0.16, 0).normalize().applyQuaternion(m.pose.turn);
  }

  stroke(h: Horse): void {
    const kind = this.horses.kinds[0], coat = coatOf(kind, 'horse'); if (!coat) return;
    const side = this.sideOf(h), at = this.horses.beside(h, side, 0.62, 0.72), yaw = h.sim.yaw - side * 1.5;
    this.begin('stroke', h, { x: at.x, z: at.z, yaw }, side, (long) => {
      this.ctx.face(yaw, 0.12, 0.7);
      this.ctx.player.touch.start({ seconds: long, bow: 0.25, R: (t: number, c: Contact) => t < long - 0.4 && this.job?.work === 'stroke' ? stroke(coat, h.mover!.pose, 0.42 + (t * 0.8), c) : false });
    }, () => { const first = this.horses.know(h, 'stroked', 1); this.please(h, 3); this.ctx.notify(first ? `${h.name}认得你了：${LIKES[h.id]}` : `${h.name}轻轻拱了拱你`); this.horses.onVoice('nicker', h.sim.x, h.sim.y + 1.5, h.sim.z, 0.5); });
  }

  private groom(h: Horse): void {
    const side = this.sideOf(h), at = this.horses.beside(h, side, 0.76, -0.12), yaw = h.sim.yaw - side * Math.PI / 2, r = side > 0 ? -0.28 : 0.14, l = side > 0 ? 0.22 : -0.42;
    this.begin('brush', h, { x: at.x, z: at.z, yaw }, side, (long) => {
      this.ctx.face(yaw, 0.2, 0.8);
      F.set(Math.sin(h.sim.yaw), 0, Math.cos(h.sim.yaw)); const back = F.clone().negate();
      this.ctx.player.touch.start({ seconds: long, bow: 0.35, R: (t: number, c: Contact) => {
        if (this.job?.work !== 'brush' || t > long - 0.4) return false;
        const k = (t / 1.15) % 1, down = k < 0.66, u = down ? k / 0.66 : 1 - (k - 0.66) / 0.34, row = Math.floor(t / 1.15) % 3;
        this.flank(h, side, 1.16 - row * 0.12 - 0.05 * u, r + 0.3 - 0.52 * u, c.at, N); c.at.addScaledVector(N, 0.052 + (down ? 0 : 0.07 * Math.sin((k - 0.66) / 0.34 * Math.PI)));
        c.into.copy(N).negate(); c.fingers.set(0, 0.9, 0).addScaledVector(back, side > 0 ? -0.35 : 0.35).normalize(); c.curl = 0.42; c.fist = false; return true;
      }, L: (t: number, c: Contact) => {
        if (this.job?.work !== 'brush' || t > long - 0.4) return false;
        this.flank(h, side, 1.1, l, c.at, N); c.at.addScaledVector(N, 0.004); c.into.copy(N).negate(); c.fingers.set(0, 1, 0).addScaledVector(back, side > 0 ? -0.5 : 0.5).normalize(); c.curl = 0.12; c.fist = false; return true;
      } });
    }, () => { const first = this.horses.know(h, 'brushed', 1); this.please(h, 4); this.ctx.store.add('ranch.brushed'); this.ctx.notify(first ? `${h.name}的毛刷得发亮，舒服得直打响鼻` : `${h.name}已经很干净了，不过它还想再刷一会儿`); this.horses.onVoice('snort', h.sim.x, h.sim.y + 1.5, h.sim.z, 0.6); });
  }

  private feed(h: Horse): void {
    // from beside the head: there is room for that at the rail and in front of a box as well
    let side = this.sideOf(h), at = this.horses.beside(h, side, 0.66, 1.3); if (this.ctx.world.blocked(at.x, at.z, 0.26, at.y + 0.1)) { const o = this.horses.beside(h, -side, 0.66, 1.3); if (!this.ctx.world.blocked(o.x, o.z, 0.26, o.y + 0.1)) side = -side; }
    at = this.horses.beside(h, side, 0.66, 1.3); const yaw = h.sim.yaw - side * 1.9; this.bite = 0;
    this.begin('feed', h, { x: at.x, z: at.z, yaw }, side, (long) => {
      this.ctx.face(yaw, 0.12, 0.9 * side); const m = h.mover!, kind = this.horses.kinds[0], out = new THREE.Vector3(Math.sin(h.sim.yaw + side * 0.75), 0, Math.cos(h.sim.yaw + side * 0.75));
      this.ctx.player.touch.start({ seconds: long, bow: 0.3, R: (t: number, c: Contact) => {
        if (this.job?.work !== 'feed' || t > 3.6) return false;
        // held like a stick, its end at the lips; it gives a little when it bites
        m.pose.toWorld(m.pose.point(m.pose.skel.at('head'), kind.mouth, c.at)); const eaten = smooth(1.15, 1.3, t) + smooth(1.95, 2.1, t); c.at.addScaledVector(out, 0.02 - 0.04 * eaten - 0.025 * this.bite); c.at.y -= 0.055;
        c.fist = true; c.into.copy(out).negate().addScaledVector(UP, 0.12).normalize(); c.fingers.set(-out.z, -0.55, out.x).normalize(); c.curl = 1; return true;
      } });
    }, () => { this.put(); const first = this.horses.know(h, 'fed', 1); this.please(h, 5); this.ctx.store.add('ranch.fed'); this.ctx.notify(first ? `${h.name}嘎嘣嘎嘣吃完了，又来闻你的口袋` : `${h.name}再来一根也吃得下`); this.horses.onVoice('nicker', h.sim.x, h.sim.y + 1.5, h.sim.z, 0.6); });
  }

  private tack(h: Horse): void {
    const side = this.sideOf(h), at = this.horses.beside(h, side, 0.74, -0.14), yaw = h.sim.yaw - side * Math.PI / 2;
    this.begin('girth', h, { x: at.x, z: at.z, yaw }, side, (long) => {
      this.ctx.face(yaw, 0.2, 0.8); this.lift = 1;
      const hand = (k: 1 | -1) => (t: number, c: Contact) => {          // from the saddle's edge down to the girth
        if (this.job?.work !== 'girth' || t > long - 0.35) return false;
        const z = -0.15 + (k * side > 0 ? 0.13 : -0.13), low = smooth(1.35, 1.8, t);
        this.flank(h, side, 0.86 + 0.02 * Math.sin(t * 9 + k), z * 0.7 - 0.02, B, N); B.addScaledVector(N, 0.03);
        this.grasp(k, A); c.at.lerpVectors(A, B, low); c.into.copy(N).negate().addScaledVector(UP, (1 - low) * 0.8).normalize(); c.fingers.set(0, 1 - 1.6 * low, 0).addScaledVector(N, -0.6).normalize(); c.curl = 0.5; c.fist = false; return true;
      };
      this.ctx.player.touch.start({ seconds: long, bow: 0.5, L: hand(1), R: hand(-1) });
    }, () => { if (!h.saddled) this.worn(h); this.ctx.store.add('ranch.saddled'); this.ctx.notify(`${h.name}备好鞍了，走到它身边就能骑`); });
  }
  private worn(h: Horse): void { h.saddled = h.own = true; this.load = ''; this.saddle = null; this.sound('bag', h.sim.x, h.sim.y + 1.2, h.sim.z, 0.6, 0.85); this.sound('cutlery', h.sim.x, h.sim.y + 1, h.sim.z, 0.12, 1.3); }

  private pump(): void {
    trough(PUMP.x + 1.13, 0, 0, A); const at = { x: A.x, z: A.z, yaw: Math.atan2(-Math.cos(TROUGH.yaw), Math.sin(TROUGH.yaw)) };
    this.begin('pump', null, at, 1, (long) => {
      this.ctx.face(at.yaw, 0.2, 0.8);
      const hand = (k: 1 | -1) => (t: number, c: Contact) => {
        if (this.job?.work !== 'pump' || t > long - 0.35) return false;
        const a = this.angle(this.job.t), d = 0.65 - (k > 0 ? 0.105 : 0), low = k > 0 ? -0.045 : -0.075; trough(PUMP.x + Math.cos(a) * d - Math.sin(a) * low, PUMP.y + Math.sin(a) * d + Math.cos(a) * low, 0, c.at);
        c.fist = true; c.into.set(Math.cos(at.yaw), 0, -Math.sin(at.yaw)); c.fingers.set(Math.sin(at.yaw), -0.7, Math.cos(at.yaw)).normalize(); if (k > 0) c.into.negate(); c.curl = 1; return true;
      };
      this.ctx.player.touch.start({ seconds: long, bow: 0.6, L: hand(1), R: hand(-1) });
    }, () => { this.ctx.store.set('ranch.water', this.level); this.ctx.store.add('ranch.pumped'); this.ctx.notify(this.level > 0.9 ? '水槽满了，清亮亮的' : '水涨上来了一截，再压一会儿就满了'); });
  }
  /** The handle: up at rest, five strokes. */
  private angle(t: number): number { const on = smooth(0.35, 0.7, t) * (1 - smooth(5.5, 5.85, t)); return 0.05 + on * (-0.05 - 0.42 * Math.sin((t - 0.6) * 6.6)); }

  private please(h: Horse, n: number): void { const m = h.mover; if (!m) return; m.pose.toWorld(m.pose.point(m.pose.skel.at('head'), A.set(0, 1.75, 0.8), A)); this.hearts.burst(A.x, A.y, A.z, n, 0.3); }

  // ------------------------------------------------------------------------------------------ what one sees of it
  /** The mood of a horse somebody has their hands on; false: it is left to itself. */
  poses(h: Horse, m: FourLegs, time: number): boolean {
    const j = this.job, w = m.want; if (!j || j.h !== h) return h.life.held > 0 ? ((w.alert = 0.3), true) : false;
    if (j.work === 'stroke') { w.pet = 0.8 * smooth(0.6, 1.4, j.t); w.happy = 0.25; } else if (j.work === 'brush') { w.pet = 0.55; w.oneLeg = 0; w.sleep = 0.45 * smooth(1.5, 3.5, j.t); }
    else if (j.work === 'feed') { w.eat = smooth(0.1, 0.6, j.t) * (1 - smooth(3.7, 4.2, j.t)); m.floor = (h.life.station === 'box' && h.life.mode === 'home' ? 1.33 : 1.14); }
    else { w.alert = 0.2; m.look = F.copy(this.ctx.player.pos).setY(this.ctx.player.pos.y + 1.3); }
    void time; return true;
  }

  /** Where the hands hold the saddle while it is carried. */
  private grasp(k: 1 | -1, o: THREE.Vector3): THREE.Vector3 {
    const p = this.hang!.saddle, yaw = this.ctx.player.yaw;
    return p.toWorld(o.set(0, SEAT.y - 0.13, SEAT.z)).addScaledVector(S.set(Math.cos(yaw), 0, -Math.sin(yaw)), k * 0.2);
  }
  private bracket(h: Horse): readonly [number, number, number] { const b = TACK.brackets[h.life.which]; return [STABLE.x + b[0], YARD.y + 0.05 + b[1], STABLE.z + b[2]]; }

  update(dt: number, time: number, near: boolean, tack: Kind): void {
    const { player: pl, camera } = this.ctx, j = this.job; this.group.visible = near || this.load !== '';
    if (!this.hang && tack.skel) {      // the same tack without a horse: the saddle with the bridle folded away, and the other way round
      const saddle = new Pose(tack.skel), bridle = new Pose(tack.skel), neck = tack.skel.at('neck'), head = tack.skel.at('head'); saddle.s[neck] = 1e-4; saddle.solve();
      for (let i = 0; i < tack.skel.n; i++) if (tack.skel.parent[i] < 0) bridle.s[i] = 1e-4; bridle.s[neck] = 1e4; bridle.q[head].setFromEuler(E.set(0.75, 0, 0)); bridle.solve(); this.hang = { saddle, bridle };
    }
    if (this.load && (pl.state === 'swim' || pl.state === 'tree' || pl.state === 'wall' || pl.state === 'ride' || (!near && this.load === 'saddle') || Math.hypot(pl.pos.x - STABLE.x, pl.pos.z - STABLE.z) > 220)) { if (this.load === 'saddle') this.ctx.notify('马鞍放回鞍架上了'); this.put(); }
    if (this.soon && (this.soon.t -= dt) <= 0) { const { go } = this.soon; this.soon = null; go(); }
    if (j) {
      this.was = j.t; j.t += dt;
      if (pl.state !== 'pose') { this.job = null; pl.touch.stop(); if (j.h) j.h.life.held = 0; if (j.work === 'girth' && !j.h!.saddled) this.worn(j.h!); this.home.handle.rotation.z = this.angle(0); }
      else { this.run(j, dt); if (j.t >= j.long) { this.job = null; pl.endPose(pl.pos.x, pl.pos.z); if (j.h) j.h.life.held = 1; j.then(); } }
    }
    this.hearts.update(dt); this.puffs.setScale(this.ctx.viewHeight(), camera.fov); this.puffs.update(dt);
    // the water: drunk up by and by
    const drinks = this.horses.list.some((h) => h.life.doing === 'drink' && !h.life.path.length && Math.abs(h.sim.x - TROUGH.x) < 3); if (drinks) this.level = Math.max(0.12, this.level - dt * 0.006);
    const deep = 0.45 + 0.13 * this.level; trough(0, deep, 0, this.water.position); this.water.scale.z = 1.06 * Math.sqrt(1 - ((0.68 - deep) / 0.257) ** 2);      // (the trough is round)
    if (drinks) this.water.position.y += 0.004 * Math.sin(time * 9); this.home.handle.rotation.set(0, TROUGH.yaw, j?.work === 'pump' ? this.angle(j.t) : this.angle(0));
    if (this.hang && near) this.leather(dt, tack);
  }

  /** Saddles on their brackets, bridles on their hooks, and the one in the arms. */
  private leather(dt: number, tack: Kind): void {
    const { saddle, bridle } = this.hang!, pl = this.ctx.player, cam = this.ctx.camera.position, seen = Math.hypot(cam.x - STABLE.x, cam.z - STABLE.z) < 45, ch = pl.character;
    if (seen) for (const h of this.horses.list) if (!h.saddled && this.saddle !== h) {
      const [x, y, z] = this.bracket(h); saddle.turn.setFromAxisAngle(UP, Math.PI / 2); saddle.place.set(0, 0, 0); saddle.toWorld(A.copy(SEAT)); saddle.place.set(x + 0.16, y + 0.03, z).sub(A); tack.draw(saddle, true, WHITE, h.coat);
      const q = h.life.which; bridle.turn.setFromAxisAngle(UP, 0); bridle.place.set(0, 0, 0); bridle.toWorld(bridle.point(tack.skel!.at('head'), CROWN, A)); bridle.place.set(STABLE.x + 4.75 + 0.475 * q, YARD.y + 1.72, STABLE.z - 2.72).sub(A); tack.draw(bridle, true, WHITE, h.coat);
    }
    const h = this.saddle; if (this.load !== 'saddle' || !h) return;
    // carried in both arms, across the body
    const k = ch.height / 1.7, root = ch.root; root.updateWorldMatrix(true, false); root.localToWorld(ch.headless ? A.set(0, 1.08 * k, 0.5 * k) : A.set(0, 1.02 * k, 0.36 * k));
    this.lift = Math.min(1, this.lift + dt * 1.6); B.lerpVectors(this.from, A, smooth(0, 1, this.lift)); let yaw = pl.yaw + Math.PI / 2;
    const j = this.job;
    if (j?.work === 'girth') {      // up and over onto the back
      const u = smooth(0.35, 1.25, j.t), m = h.mover!; m.pose.toWorld(m.pose.point(m.pose.skel.at('chest'), SEAT, F)); B.lerpVectors(A, F, u); B.y += 0.26 * Math.sin(Math.PI * Math.min(1, u * 1.02)); yaw += wrap(h.sim.yaw - yaw) * u;
      if (j.t > 1.3) { this.worn(h); return; }
    }
    saddle.turn.setFromAxisAngle(UP, yaw); saddle.place.set(0, 0, 0); saddle.toWorld(A.copy(SEAT)); saddle.place.copy(B).sub(A); tack.draw(saddle, true, WHITE, h.coat);
    if (j || pl.touch.busy) return;
    F.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw));
    for (const s of ['L', 'R'] as const) { const e = s === 'L' ? 1 : -1; this.grasp(e, A); S.set(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw)); ch.reach(s, A, { palm: true, stick: N.copy(UP).multiplyScalar(0.7).addScaledVector(S, e * 0.5).normalize(), knuckles: F, weight: smooth(0.3, 0.9, this.lift), idle: true }); ch.fingers(s, 0.45, 1); }
  }

  /** What is heard and seen while the hands are at it. */
  private run(j: Job, _dt: number): void {
    const past = (a: number) => this.was < a && j.t >= a, h = j.h, c = this.ctx.player.character;
    if (j.work === 'brush') {
      const k = Math.floor(j.t / 1.15); if (k !== Math.floor(this.was / 1.15) && j.t < j.long - 0.8) { c.hand('R', A, true); this.sound('horse_brush', A.x, A.y, A.z, 0.5); for (let i = 0; i < 5; i++) this.puffs.emit(A.x, A.y, A.z, (Math.random() - 0.5) * 0.5, 0.1 + Math.random() * 0.25, (Math.random() - 0.5) * 0.5, 0.06, 0.34, 1, 0.8, 0.72, 0.58, 0.16, 1.5); }
    } else if (j.work === 'feed') {
      for (const a of [1.15, 1.95, 2.75]) if (past(a)) { this.sound('munch', h!.sim.x, h!.sim.y + 1.2, h!.sim.z, 0.8, 0.85); this.sound('twig', h!.sim.x, h!.sim.y + 1.2, h!.sim.z, 0.25, 1.4); }
      this.bite = Math.max(...[1.15, 1.95, 2.75].map((a) => smooth(a - 0.14, a, j.t) * (1 - smooth(a + 0.08, a + 0.3, j.t))));
      const left = 1 - 0.28 * ([1.15, 1.95, 2.75].filter((a) => j.t > a).length); this.carrot.children[0].scale.set(1, 1, left); this.carrot.visible = j.t < 3.1 && j.t > 0;
      if (j.t > 3.1) this.carrot.children[0].scale.z = 1;
    } else if (j.work === 'pump') {
      const a = this.angle(j.t), b = this.angle(this.was), down = a < b; trough(PUMP.x - 0.45, 0.9, 0, A);
      if (j.t > 0.6 && j.t < 5.7) { if (down && Math.random() < 0.7) for (let i = 0; i < 2; i++) this.puffs.emit(A.x, A.y - 0.05, A.z, (Math.random() - 0.5) * 0.25, -0.4, 0.5 * Math.sin(TROUGH.yaw) + (Math.random() - 0.5) * 0.2, 0.07, 0.05, 0.4, 0.8, 0.92, 0.95, 0.5, 0.1, 9); this.level = Math.min(1, this.level + _dt * 0.09); }
      if (down && Math.sin((this.was - 0.6) * 6.6) < -0.9 !== Math.sin((j.t - 0.6) * 6.6) < -0.9 && j.t < 5.6) { this.sound('creak', A.x, A.y, A.z, 0.2, 1.5); this.sound('splash_small', A.x, A.y - 0.4, A.z, 0.35, 1.25); }
    } else if (j.work === 'girth') { if (past(2.1) || past(2.6)) this.sound('bag', h!.sim.x, h!.sim.y + 1, h!.sim.z, 0.3, 1.3); }
  }
}

/** Half the width of the trunk at a height and a place along it, from the model itself. */
function measure(kind: Kind): (y: number, z: number) => number {
  const g = kind.near.geometry, p = g.getAttribute('position'), NY = 16, NZ = 20, y0 = 0.7, y1 = 1.34, z0 = -0.8, z1 = 0.6, t = new Float32Array(NY * NZ);
  const J = g.getAttribute('aJoint'), names = kind.skel!.names;
  for (let i = 0; i < p.count; i++) {
    if (/^[fh][234]_|tail|head|mane/.test(names[J.getX(i)])) continue;
    const a = (p.getY(i) - y0) / (y1 - y0) * (NY - 1), b = (p.getZ(i) - z0) / (z1 - z0) * (NZ - 1), x = Math.abs(p.getX(i));
    for (const q of [Math.floor(a), Math.ceil(a)]) for (const r of [Math.floor(b), Math.ceil(b)]) if (q >= 0 && r >= 0 && q < NY && r < NZ) t[q * NZ + r] = Math.max(t[q * NZ + r], x);
  }
  return (y, z) => {
    const a = THREE.MathUtils.clamp((y - y0) / (y1 - y0) * (NY - 1), 0, NY - 1.001), b = THREE.MathUtils.clamp((z - z0) / (z1 - z0) * (NZ - 1), 0, NZ - 1.001), q = Math.floor(a), r = Math.floor(b), u = a - q, v = b - r;
    return (t[q * NZ + r] * (1 - v) + t[q * NZ + r + 1] * v) * (1 - u) + (t[(q + 1) * NZ + r] * (1 - v) + t[(q + 1) * NZ + r + 1] * v) * u;
  };
}
