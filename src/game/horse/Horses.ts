import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { Contact } from '../../fauna/contact';
import { Kind } from '../../fauna/Kind';
import type { FourLegs } from '../../fauna/motion';
import { DOUBLE_SIDED, LIDS, makeMover } from '../../fauna/species';
import type { CameraRig } from '../../player/CameraRig';
import type { Player } from '../../player/Player';
import type { TouchControls } from '../../ui/Touch';
import type { World } from '../../world/World';
import type { Interact } from '../Interact';
import type { PlayCtx } from '../play/kit';
import { Walkup } from '../play/walkup';
import { Puffs } from '../vehicles/fx';
import { HorseSim, PACE, type Aids } from './HorseSim';
import { HORSES, PADDOCK, within } from '../../world/ranch/plan';
import { Care } from './Care';
import { Course } from './Course';
import { Leaves } from './Leaves';
import { Life, living, type Living } from './Life';
import { Reins } from './Reins';
import { lay, onSaddle, Rider, saddleTurn } from './rider';

/** Where the ranch's middle is, and how far one is from it when nothing of it needs to go on. */
const HOME = { x: 376, z: -50, far: 170 };

export interface Horse {
  id: string; name: string; coat: number; sim: HorseSim; mover: FourLegs | null; saddled: boolean; seed: number;
  life: Living;
  /** how well it knows the player: 0 not at all … 5 */
  trust: number;
  /** saddled by the player, not by the day's order */
  own: boolean;
  /** metres from the camera */
  far: number;
}

type Stage = 'up' | 'ride' | 'down';

const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const exp = (dt: number, k: number) => 1 - Math.exp(-dt * k);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const V = new THREE.Vector3(), E = new THREE.Euler(), FR = new THREE.Frustum(), PM = new THREE.Matrix4(), BALL = new THREE.Sphere();
const WHITE = new THREE.Color(1, 1, 1), LOOK = new THREE.Vector3();
/** beside the saddle, where one gets on: metres to the side and ahead (as the clip has it) */
const BESIDE = { side: 0.70, ahead: -0.06 };
const LENGTH = { up: 1.72, down: 1.72 * 0.85 };
const HINT = 'W 走 · Shift 飞奔 · S 减速 · 空格 跳';

/**
 * The four horses of the ranch, and riding them. A ridden horse owns the player as a vehicle does (Player's state `ride`):
 * this class writes the player's position and the body's transform every frame, after `player.update`.
 */
export class Horses {
  readonly group = new THREE.Group();
  readonly list: Horse[] = [];
  riding: Horse | null = null;
  /** (a row of tack for every horse, for a saddle on its bracket and for a bridle on its hook) */
  readonly kinds = [new Kind('horse', 4, { double: DOUBLE_SIDED.has('horse'), ...LIDS.horse }), new Kind('horse-tack', 9, { double: true, roughness: 0.6 })] as const;
  readonly leaves: Leaves; readonly life: Life; readonly care: Care; readonly course: Course;
  /** something from a horse's throat: a call from far off, a greeting, a snort */
  onVoice(what: 'neigh' | 'nicker' | 'snort', x: number, y: number, z: number, volume: number): void { this.ctx.audio.playAt(what, x, y, z, volume, what === 'neigh' ? 14 : 3, what === 'neigh' ? 160 : 30, 0.94 + Math.random() * 0.12); }
  readonly reins = new Reins(4);
  private contact = new Contact(); private puffs = new Puffs(); private owed = 0;
  private rider = new Rider(); private walk: Walkup;
  private stage: Stage = 'ride'; private t = 0; private side = 1; private from = new THREE.Vector3(); private fromYaw = 0;
  private lookIdle = 0; private steering = 0; private boom = 1; private kick = 0; private said = -9;
  private aids: Aids = { go: 0, fast: false, back: false, turn: 0, heading: null, jump: false };

  private last = -1; private settled = false; private day = -1;

  constructor(private ctx: PlayCtx, private today: () => number) {
    const { world, player } = ctx; this.world = world; this.player = player;
    this.group.name = 'horses'; this.walk = new Walkup(player, (x, z, y) => world.groundAt(x, z, y));
    for (const k of this.kinds) this.group.add(k.near, k.far);
    this.group.add(this.reins.mesh, this.contact.mesh, this.puffs.points);
    HORSES.forEach((o, i) => this.list.push({ id: o.id, name: o.name, coat: o.coat, sim: new HorseSim(world), mover: null, saddled: false, seed: (0.31 + i * 0.618034) % 1, life: living(i), trust: ctx.store.get(`ranch.trust.${o.id}`), own: false, far: 1e9 }));
    this.leaves = new Leaves(world, ctx.models); this.life = new Life(world, this.list, this.leaves); this.care = new Care(ctx, this, today); this.course = new Course(ctx);
    this.group.add(this.leaves.group, this.care.group, this.course.group); this.course.onFinish = (_t, faults) => { const h = this.riding; if (h) { this.know(h, 'jumped', 1); if (!faults) this.onVoice('neigh', h.sim.x, h.sim.y + 1.6, h.sim.z, 0.6); } };
    this.leaves.onMove = (w, opens, door) => ctx.audio.playAt(opens ? 'door_open' : 'door_shut', w.mx, w.y + 1, w.mz, door ? 0.35 : 0.42, 4, 45, door ? 1.05 : 0.82);
  }
  private world: World; private player: Player;

  /** It gets to know the player: a kind of care counts once a day. */
  know(h: Horse, what: string, much = 1): boolean {
    const { store } = this.ctx, key = `ranch.${what}.${h.id}`, day = this.today() + 10; if (store.get(key) === day) return false;
    store.set(key, day); h.trust = Math.min(5, h.trust + much); store.set(`ranch.trust.${h.id}`, h.trust); return true;
  }

  async load(): Promise<void> { for (const k of this.kinds) await k.load().catch((e) => console.warn('[horses]', e)); }

  /** The saddle of the ridden horse, for whoever sits behind it. */
  get back(): THREE.Object3D | null { return this.riding && this.stage === 'ride' ? this.croup : null; }
  private croup = new THREE.Object3D();

  /** Horses out on the island, for the map: at home the ranch itself stands for them. */
  sites(): { id: string; name: string; kind: 'horse'; x: number; z: number; blurb: string }[] {
    return this.list.filter((h) => Math.hypot(h.sim.x - 370, h.sim.z + 47) > 60).map((h) => ({ id: `horse-${h.id}`, name: h.name, kind: 'horse' as const, x: h.sim.x, z: h.sim.z, blurb: h === this.riding ? '你正骑着它' : '在这里等你的小马，吹声口哨它就跑过来' }));
  }

  /** Everything that has to be drawn once before play starts (Game.prewarm); returns what puts it back. */
  warm(): () => void {
    const geos = this.kinds.flatMap((k) => [k.near.geometry, k.far.geometry]) as THREE.InstancedBufferGeometry[], counts = geos.map((g) => g.instanceCount);
    for (const g of geos) g.instanceCount = 1;
    return () => geos.forEach((g, i) => { g.instanceCount = counts[i]; });
  }

  // ------------------------------------------------------------------------------------------ getting on and off
  /** Hands and arms free, on foot. */
  get free(): boolean { const p = this.player; return !p.frozen && !p.busy && p.state === 'ground' && !this.walk.busy; }

  attach(interact: Interact): void {
    interact.overlays.push((offer, hint) => {
      const r = this.riding;
      if (r) { if (this.stage === 'ride') { if (Math.abs(r.sim.forward) < 2.2 && !r.sim.air) offer('下马', () => this.leave()); hint(HINT); } return; }
      if (this.care.overlay(offer, hint) || !this.free) return;
      const p = this.player.pos; if (Math.hypot(p.x - HOME.x, p.z - HOME.z) > HOME.far && !this.list.some((h) => h.far < 12)) return;
      const h = this.beside_(p.x, p.z, p.y, this.care.offers ? 1.6 : 1.1); if (h && this.care.offer(h, offer)) return;
      if (h?.saddled && this.local(h, p.x, p.z)[1] < 0.75) { offer(`骑上${h.name}`, () => this.mount(h)); return; }
      if (h) { offer(`摸摸${h.name}`, () => this.care.stroke(h)); return; }
      if (this.care.around(offer) || (!this.care.carrying && this.course.offer(offer))) return;
      const i = this.leaves.beside(p); if (i < 0) return;
      const inside = i < 4 ? this.list.find((o) => o.life.which === i && o.life.station === 'box' && o.life.mode === 'home') : undefined, hand = this.leaves.handle(i, p);
      if (inside && !this.leaves.isOpen(i)) offer(`牵${inside.name}出来`, () => { this.player.touch.press(hand, { seconds: 0.9, knob: true }); this.leaves.open(i, 5); this.life.lead(inside); this.onVoice('nicker', inside.sim.x, inside.sim.y + 1.5, inside.sim.z, 0.5); }, hand);
      else if (this.leaves.isOpen(i)) offer(i < 4 ? '关上门' : '关上栅栏门', () => { this.player.touch.press(hand, { seconds: 0.9, knob: true }); this.leaves.shut(i); }, hand);
      else offer(i < 4 ? '打开门' : '打开栅栏门', () => { this.player.touch.press(hand, { seconds: 0.9, knob: true }); this.leaves.open(i, i < 4 ? 8 : 6, p); }, hand);
    });
  }

  /** The horse within an arm's length, if there is one. */
  private beside_(x: number, z: number, y: number, within = 1.1): Horse | null {
    let best: Horse | null = null, d0 = within;
    for (const h of this.list) { if (!h.mover || Math.abs(h.sim.y - y) > 1) continue; const d = Math.hypot(...this.off(h, x, z)); if (d < d0) { best = h; d0 = d; } }
    return best;
  }
  /** How far a point is from the outline of a horse: to the side, along it. */
  private off(h: Horse, x: number, z: number): [number, number] {
    const [a, b] = this.local(h, x, z); return [Math.max(0, Math.abs(a) - 0.3), Math.max(0, Math.abs(b + 0.1) - 0.95)];
  }
  /** Metres to its left and ahead of its middle. */
  local(h: Horse, x: number, z: number): [number, number] {
    const s = h.sim, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), dx = x - s.x, dz = z - s.z; return [dx * fz - dz * fx, dx * fx + dz * fz];
  }
  beside(h: Horse, side: number, out = BESIDE.side, ahead = BESIDE.ahead): THREE.Vector3 {
    const s = h.sim, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), x = s.x + fz * side * out + fx * ahead, z = s.z - fx * side * out + fz * ahead;
    return V.set(x, this.world.groundAt(x, z, s.y + 0.4), z);
  }

  /** The last steps to where something is done. */
  approach(at: { x: number; z: number; yaw: number }, then: () => void): void { this.walk.start({ ...at, y: this.player.pos.y }, then); }

  mount(h: Horse): void {
    if (this.riding || !h.mover) return;
    h.life.held = 4; h.sim.w = 0;
    const side = this.local(h, this.player.pos.x, this.player.pos.z)[0] >= 0 ? 1 : -1, at = this.beside(h, side);
    this.walk.start({ x: at.x, z: at.z, yaw: h.sim.yaw - side * 1.35, y: at.y }, () => {
      this.riding = h; h.sim.ghost = false; h.life.mode = 'waits'; h.life.path = []; h.life.then = null; h.life.held = 0; this.last = this.list.indexOf(h); this.side = side; this.stage = 'up'; this.t = 0; this.from.copy(this.player.pos); this.fromYaw = this.player.yaw;
      this.player.startRide(side > 0 ? 'rideUp' : 'rideUpR'); this.rider.start(h.mover!); this.lookIdle = 0;
    });
  }

  leave(): void {
    const h = this.riding; if (!h || this.stage !== 'ride') return;
    // on the near side, unless there is no room for it
    const free = (s: number) => { const q = this.beside(h, s, 0.8); return Math.abs(q.y - h.sim.y) < 0.7 && !this.world.blocked(q.x, q.z, 0.3, q.y); };
    this.side = free(1) || !free(-1) ? 1 : -1; this.stage = 'down'; this.t = 0; this.player.setRideAnim(this.side > 0 ? 'rideDown' : 'rideDownR');
  }

  private down(h: Horse): void {
    const at = this.beside(h, this.side), L = h.life; this.riding = null; this.rider.settled = 0;
    L.mode = 'waits'; L.station = within(PADDOCK, h.sim.x, h.sim.z) ? 'field' : 'way'; L.doing = 'look'; L.until = 0; L.face = null; L.held = 2.5; L.alone = L.tries = 0; h.own = true;
    this.life.thirsty(h, this.time);
    this.player.stopRide(at.x, at.y, at.z, h.sim.yaw - this.side * 1.35);
  }

  /** Put down wherever one is (the player is taken somewhere else). */
  drop(): void { if (this.riding) this.down(this.riding); }

  // ------------------------------------------------------------------------------------------ every frame
  /** Run after `player.update`. Returns how the camera should look at the rider, or null on foot. */
  update(dt: number, input: Input | null, time: number, rig: CameraRig, camera: THREE.PerspectiveCamera, fov: number, viewHeight: number): { eye: number } | null {
    this.walk.update(dt);
    const b = this.blows;
    if (b) {
      b.t += dt; const q = this.player.pos;
      if (!b.out && b.t > 0.5) { b.out = true; this.ctx.audio.playAt('finger_whistle', q.x, q.y + 1.6, q.z, 0.7, 8, 160); }
      if (!b.came && b.t > 1.6) { b.came = true; this.whistle(camera, rig.yaw); } if (b.t > 2) this.blows = null;
    }
    const cam = camera.position, r = this.riding, [body, tack] = this.kinds;
    if (!body.skel || !tack.skel) return null;
    FR.setFromProjectionMatrix(PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    body.begin(); tack.begin(); this.reins.begin(); this.contact.begin();
    if (r) this.command(dt, input, time, rig, r);
    const hour = this.ctx.hour(), day = this.today(), near = Math.hypot(cam.x - HOME.x, cam.z - HOME.z) < HOME.far;
    if (!this.settled || this.jumped(hour, day)) { this.settled = true; for (const h of this.list) if (h !== r && (h.life.mode === 'home' || day !== this.day) && !(h.far < 30 && h.life.mode !== 'home')) this.life.settle(h, this.life.station(h, hour, day)); }
    this.hour = hour; this.day = day; this.time = time;
    for (const h of this.list) {
      const s = h.sim, mine = h === r; h.far = Math.hypot(s.x - cam.x, s.y - cam.y, s.z - cam.z);
      if (h.far > 260 && !mine && h.life.mode !== 'comes') { if (h.life.mode === 'waits') { h.own = false; this.life.settle(h, this.life.station(h, hour, day)); } continue; }
      const m = h.mover ??= makeMover('horse', body.skel, body.mouth, h.seed) as FourLegs;
      BALL.center.set(s.x, s.y + 0.9, s.z); BALL.radius = 1.7;
      const seen = mine || FR.intersectsSphere(BALL);
      if (mine) { s.top = 0.97 + 0.03 * h.trust; s.step(dt, this.aids, time); if (s.refuses && this.aids.go > 0) this.refuse(s.refuses, time); this.gates(s); }
      else { const a = h.life.mode === 'comes' ? this.life.come(h, dt, this.player.pos, time) : this.life.update(h, dt, time, hour, day, this.player.pos, seen); if (a) s.step(dt, a, time); }
      if (!seen && h.far > 14) continue;
      this.pose(h, dt, time); m.update(dt); this.hooves(h, mine);
      const fine = h.far < 24;
      body.draw(m.pose, fine, WHITE, h.coat); if (h.saddled) tack.draw(m.pose, fine, WHITE, h.coat);
      if (mine) this.seat(dt, h); else if (h.saddled && h.far < 40) lay(m, this.reins);
      if (h.far < 28 && !s.air) this.contact.add(m.pose, 0.42);
    }
    if (near) this.leaves.update(dt, this.player, this.list.filter((h) => h.life.station !== 'box').map((h) => h.sim));
    this.leaves.group.visible = near; this.care.update(dt, time, near, tack); this.course.update(dt, time, r && this.stage === 'ride' ? r.sim : null);
    body.end(); tack.end(); this.reins.end(); this.contact.end();
    this.puffs.setScale(viewHeight, camera.fov); this.puffs.update(dt);
    if (!this.riding) this.shove();
    return this.view(dt, rig, camera, fov);
  }

  private hour = 0; private time = 0;
  /** Time has been skipped (slept, sat in the stone ring): everybody is where they belong by now. */
  private jumped(hour: number, day: number): boolean { const d = (hour - this.hour + (day - this.day) * 24); return Math.abs(d) > 0.4 && Math.abs(Math.abs(d) - 24) > 0.4; }

  /** The gates swing open before a rider. */
  private gates(s: HorseSim): void {
    for (const i of [4, 5]) { const w = this.leaves.list[i], dx = w.mx - s.x, dz = w.mz - s.z; if (Math.hypot(dx, dz) < 5.2 + Math.max(0, s.forward) * 0.7 && dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw) > 0 && s.forward > 0.4) this.leaves.open(i, 2, s); }
  }

  private blows: { t: number; out: boolean; came: boolean } | null = null;
  /** Two fingers at the lips and a whistle: the horse one rode last comes. */
  blow(): void {
    const p = this.player; if (this.riding || this.blows || !this.free) return;
    p.startPose('e_whistle', { duration: 1.95 }); if (p.posing !== 'e_whistle') return; this.blows = { t: 0, out: false, came: false };
  }

  /** The whistle goes through the whole island: the horse one rode last comes, or the nearest of the ranch. */
  whistle(camera: THREE.Camera, yaw: number): void {
    const p = this.player.pos, { notify } = this.ctx;
    const h = this.list[this.last] ?? (Math.hypot(p.x - HOME.x, p.z - HOME.z) < 90 ? [...this.list].sort((a, b) => a.far - b.far)[0] : null); if (!h) { notify('哨声传得很远，可是还没有哪匹马认得它。先去云坡牧场骑一匹吧'); return; }
    const cam = camera.position, out = (x: number, y: number, z: number) => { BALL.center.set(x, y, z); BALL.radius = 1.8; if (!FR.intersectsSphere(BALL)) return true; const d = Math.hypot(x - cam.x, z - cam.z); return d > 20 && this.world.terrainAt((x + cam.x) / 2, (z + cam.z) / 2) > (y + cam.y) / 2 + 0.4; };
    const d = Math.hypot(h.sim.x - p.x, h.sim.z - p.z); if (d < 5 && Math.abs(h.sim.y - p.y) < 2) { h.life.held = 1; this.onVoice('nicker', h.sim.x, h.sim.y + 1.5, h.sim.z, 0.7); return; }
    if (this.life.call(h, p, yaw, out)) { const s = h.sim; this.ctx.synth.later(0.9, () => this.onVoice('neigh', s.x, s.y + 1.6, s.z, 1)); notify(`${h.name}听到了，正朝你跑来`); } else notify('这里马过不来，换个开阔平坦的地方再吹');
  }

  /** What the player's hands and legs tell it. */
  private command(dt: number, input: Input | null, time: number, rig: CameraRig, h: Horse): void {
    const a = this.aids, s = h.sim, on = input && !this.player.frozen && this.stage === 'ride';
    a.go = a.turn = 0; a.fast = a.back = a.jump = false; a.heading = null;
    if (!on) { a.back = Math.abs(s.forward) > 0.3 && this.stage !== 'ride'; return; }
    const up = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, side = clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1), much = Math.min(1, Math.hypot(up, side));
    a.go = up > 0.12 ? much : 0; a.back = up < -0.35; a.fast = input.down('ShiftLeft') || input.down('ShiftRight');
    a.turn = Math.abs(side) > 0.16 ? Math.sign(side) * ((Math.abs(side) - 0.16) / 0.84) ** 1.3 : 0; a.jump = input.hit('Space'); if (a.jump) s.beyond = this.course.ahead(s);
    if (input.lookX || input.lookY) this.lookIdle = 0; else this.lookIdle = Math.min(5, this.lookIdle + dt);
    this.steering = a.turn ? 0.35 : Math.max(0, this.steering - dt);
    if (!this.steering) a.heading = rig.yaw + Math.PI;
    void time;
  }

  private refuse(why: HorseSim['refuses'], time: number): void {
    if (time - this.said < 5) return; this.said = time;
    this.ctx.notify(why === 'water' ? '前面水太深，马不肯走了' : why === 'drop' ? '前面是陡坎，马停住了' : '坡太陡，马上不去');
  }

  private pose(h: Horse, dt: number, time: number): void {
    const m = h.mover!, s = h.sim, w = m.want, mine = h === this.riding, L = h.life, p = this.player.pos;
    for (const k of Object.keys(w) as (keyof typeof w)[]) w[k] = 0;
    m.v = s.forward; m.w = s.w; m.leap = s.air ? s.leap : null; m.slope.pitch = -s.pitch;
    m.look = null; m.floor = 0;
    if (mine) w.alert = Math.abs(s.forward) > PACE.trot + 0.5 || s.refuses ? 0.8 : 0.25;
    else if (this.care.poses(h, m, time)) { /* somebody has their hands on it */ }
    else if (Math.abs(s.forward) < 0.25 && Math.abs(s.w) < 0.3) {
      const d = Math.hypot(p.x - s.x, p.z - s.z), going = L.path.length > 0;
      if (going) w.alert = 0.2; else if (L.doing === 'graze') { w.eat = 1; if (L.station !== 'field' && L.mode === 'home') w.eat = 0; } else if (L.doing === 'rack') { w.eat = 1; m.floor = 0.92 + 0.12 * Math.sin(time * 0.31 + h.seed * 7); } else if (L.doing === 'drink') { w.eat = 1; m.floor = 0.5; } else if (L.doing === 'doze') w.sleep = 1; else w.alert = L.doing === 'stand' ? 0.12 : 0.55;
      if (!w.eat && !w.sleep && d < 11) m.look = LOOK.set(p.x, p.y + 1.45, p.z);
    } else w.alert = L.mode === 'comes' ? 0.8 : 0.2;
    m.pose.place.set(s.x, s.y, s.z); m.pose.turn.setFromEuler(E.set(-s.pitch, s.yaw, s.roll, 'YXZ'));
    void dt;
  }

  /** A hoof comes down: how hard, 0..1. What it sounds like is up to the ground. */
  private onHoof(s: HorseSim, hard: number, mine: boolean): void {
    const { audio } = this.ctx, on = s.wade > 0.05 ? 'water' : audio.surfaceAt(LOOK.set(s.x, s.y, s.z), this.time), far = mine ? 5 : 4, r = 0.93 + Math.random() * 0.14, v = hard * (mine ? 0.55 : 0.7);
    if (on === 'water') audio.playAt('step_water', s.x, s.y, s.z, v * 1.1, far, 45, 0.8 * r); else if (on === 'sand' || on === 'mud') { audio.playAt('step_sand', s.x, s.y, s.z, v * 0.9, far, 40, 0.74 * r); audio.playAt('hoof_grass', s.x, s.y, s.z, v * 0.45, far, 45, r); }
    else audio.playAt(on === 'rock' || on === 'wood' || on === 'pebble' ? 'hoof_stone' : on === 'grass' || on === 'leaves' ? 'hoof_grass' : 'hoof_earth', s.x, s.y, s.z, v * (on === 'rock' ? 0.8 : 1), far, 60, on === 'wood' ? 0.82 * r : r);
  }

  private hooves(h: Horse, mine: boolean): void {
    const s = h.sim, m = h.mover!, v = Math.abs(s.forward);
    if (h.far > 60) { /* too far to hear */ } else if (s.landed) this.onHoof(s, clamp(0.5 + s.landed / 9, 0, 1), mine); else if (m.stepped && v > 0.3 && !s.air) this.onHoof(s, 0.35 + 0.5 * smooth(v, 1.5, 8), mine);
    // dust, or spray in the shallows
    if (h.far > 90) return;
    const wet = s.wade > 0.06, go = (n: number) => { for (let i = 0; i < n; i++) {
      const b = Math.random() < 0.5 ? 0.35 : -0.8, k = (Math.random() - 0.5) * 0.5, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), x = s.x + fx * b + fz * k, z = s.z + fz * b - fx * k, r = () => Math.random() - 0.5;
      if (wet) this.puffs.emit(x, s.y + s.wade + 0.04, z, s.vx * 0.35 + r() * 2, 1 + Math.random() * 1.6 * Math.min(1, v / 5), s.vz * 0.35 + r() * 2, 0.16, 0.8, 0.55, 0.92, 0.97, 1, 0.5, 1.4, 9);
      else this.puffs.emit(x, s.y + 0.05, z, s.vx * 0.12 + r() * 0.8, 0.3 + Math.random() * 0.5, s.vz * 0.12 + r() * 0.8, 0.2, 1.1, 0.8 + Math.random() * 0.4, 0.78, 0.70, 0.55, 0.15, 1.8);
    } };
    if (s.landed) go(7); else if (m.stepped && v > (wet ? 0.8 : 4.4) && !s.air) go(wet ? 3 : 1);
  }

  private seat(dt: number, h: Horse): void {
    const m = h.mover!, p = this.player, s = h.sim, c = p.character; this.t += dt;
    const long = LENGTH[this.stage === 'down' ? 'down' : 'up'];
    if (this.stage === 'up' && this.t >= long - 0.1) this.stage = 'ride';
    if (this.stage === 'down' && this.t >= long) { this.down(h); return; }
    if (this.stage === 'ride') p.setRideAnim(this.rider.forward ? 'rideLight' : 'ride');
    this.rider.settled += ((this.stage === 'ride' ? 1 : 0) - this.rider.settled) * exp(dt, this.stage === 'ride' ? 7 : 16);
    this.rider.sit(dt, m, s, c); this.rider.limbs(m, s, c, this.reins); onSaddle(m, this.croup.position.set(0, 0, 0), V); this.croup.position.copy(V); saddleTurn(m, this.croup.quaternion);
    p.pos.set(s.x, s.y, s.z); p.yaw = s.yaw; p.vel.set(s.vx, s.vy, s.vz); p.speed = Math.abs(s.forward);
    // the camera does not jump over while one gets on
    if (this.stage !== 'ride') { const at = this.beside(h, this.side), k = this.stage === 'up' ? 1 - smooth(this.t, 0.5, long) : smooth(this.t, 0, long - 0.4); p.pos.lerp(this.stage === 'up' ? this.from : at, k); }
  }

  private view(dt: number, rig: CameraRig, camera: THREE.PerspectiveCamera, fov: number): { eye: number } | null {
    const r = this.riding, v = r ? Math.abs(r.sim.forward) : 0; let kick = 0;
    this.boom += ((r ? 1.08 + 0.12 * smooth(v, 4, 10) : 1) - this.boom) * exp(dt, 3); if (r || Math.abs(this.boom - 1) > 0.004) rig.boom = this.boom;
    if (r && this.stage === 'ride') {
      const s = r.sim, want = s.yaw + Math.PI, d = wrap(want - rig.yaw);
      // turning, the picture turns along; otherwise the horse follows where one looks
      if (this.steering) rig.yaw += s.w * dt + d * exp(dt, this.lookIdle > 0.3 ? 2.6 : 0.4);
      if (this.lookIdle > 1.6 && s.forward > 2) rig.pitch += ((rig.inside ? 0.08 : 0.2) - rig.pitch) * exp(dt, 0.5);
      kick = smooth(v, 5, 10.5) * 7;
    }
    this.kick += (kick - this.kick) * exp(dt, 2.5);
    if (this.kick > 0.03) { camera.fov = fov + this.kick; camera.updateProjectionMatrix(); } else if (this.kick > 0) { this.kick = 0; camera.fov = fov; camera.updateProjectionMatrix(); }
    return r ? { eye: this.stage === 'ride' ? 2.05 : 1.3 + 0.75 * (this.stage === 'up' ? smooth(this.t, 0.5, 1.7) : 1 - smooth(this.t, 0, 1.2)) } : null;
  }

  /** On foot one does not walk through a horse. */
  private shove(): void {
    const p = this.player; if (p.state !== 'ground' && p.state !== 'air') return;
    for (const h of this.list) {
      const s = h.sim; if (Math.abs(s.x - p.pos.x) + Math.abs(s.z - p.pos.z) > 4 || Math.abs(s.y - p.pos.y) > 1.3) continue;
      const [a, b] = this.local(h, p.pos.x, p.pos.z), ox = 0.52 - Math.abs(a), oz = 1.25 - Math.abs(b + 0.05); if (ox <= 0 || oz <= 0) continue;
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
      if (ox < oz) { const d = ox * (Math.sign(a) || 1); p.pos.x += fz * d; p.pos.z -= fx * d; } else { const d = oz * (Math.sign(b + 0.05) || 1); p.pos.x += fx * d; p.pos.z += fz * d; }
    }
  }
}
