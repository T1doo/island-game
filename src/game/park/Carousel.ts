import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { CAROUSEL } from '../../world/park/plan';
import type { Block, Mover } from '../../world/World';
import type { Offer } from '../Interact';
import type { Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { Fleet, near, Rider, TAU, wrap, type ParkCtx } from './kit';

/** The animals: outside at 4.75 m from the middle, the smaller ones inside at 2.9 m. */
const NAMES: Record<string, string> = { Whale: '鲸', Seahorse: '海马', Dolphin: '海豚', Shell: '贝壳车', Manta: '蝠鲼', Turtle: '海龟', Seal: '海豹', Clownfish: '小丑鱼', Narwhal: '独角鲸' };
const OUTER = ['Whale', 'Seahorse', 'Dolphin', 'Shell', 'Manta', 'Turtle', 'Seal', 'Clownfish'], INNER = ['Narwhal', 'Dolphin', 'Seahorse', 'Turtle', 'Clownfish', 'Seal'];
interface Mount { name: string; r: number; a: number; size: number; phase: number; shell: boolean; frame: THREE.Matrix4 }
const MOUNTS: Mount[] = [
  ...OUTER.map((name, i) => ({ name, r: name === 'Shell' ? 4.5 : 4.75, a: i * TAU / 8, size: 1, phase: i * 2.1, shell: name === 'Shell', frame: new THREE.Matrix4() })),
  ...INNER.map((name, i) => ({ name, r: 2.95, a: (i + 0.5) * TAU / 6, size: 0.8, phase: i * 1.7 + 1, shell: false, frame: new THREE.Matrix4() })),
];
/** Turns at `FULL` radians a second for as long; the hook with the brass ring stands beside the platform at angle RING. */
const FULL = 0.5, LONG = 70, RING = 0.5, HOOK = { r: 5.52, y: 2.55 };
const V = new THREE.Vector3(), W = new THREE.Vector3(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), QT = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3();

/** The turning platform: one can walk about on it while it moves. */
class Deck implements Mover {
  readonly matrix = new THREE.Matrix4(); readonly inverse = new THREE.Matrix4(); readonly old = new THREE.Matrix4(); readonly radius = 6.1;
  readonly blocks: Block[] = [];
  constructor() {
    const d = CAROUSEL.deck, box = (x: number, z: number, hx: number, hz: number, y0: number, y1: number) => this.blocks.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, y0, y1 });
    for (let k = -6; k < 6; k++) { const m = k + 0.5; box(m, 0, 0.5, Math.sqrt(Math.max(0.4, CAROUSEL.r ** 2 - m * m)), 0, d); }
    box(0, 0, 1.34, 0.5, d, 3.6); box(0, 0, 0.5, 1.34, d, 3.6); box(0, 0, 0.97, 0.97, d, 3.6);
    for (const m of MOUNTS) { const x = Math.cos(m.a) * m.r, z = Math.sin(m.a) * m.r, h = (m.shell ? 0.5 : 0.36) * m.size; box(x, z, h, h, d, m.shell ? d + 0.5 : 2.0); }
  }
  near(): readonly Block[] { return this.blocks; }
  covers(p: THREE.Vector3): boolean { return p.x * p.x + p.z * p.z < CAROUSEL.r ** 2 && p.y > -0.2 && p.y < 4; }
  dry(): boolean { return true; }
  lay(turn: number): void { this.old.copy(this.matrix); this.matrix.makeRotationY(turn).setPosition(CAROUSEL.x, CAROUSEL.y, CAROUSEL.z); this.inverse.copy(this.matrix).invert(); }
}

/** 海洋旋转木马. */
export class Carousel implements Toy {
  readonly deck = new Deck();
  turn = 0; speed = 0;
  private left = 0; private rest = 12;
  /** the animal the player rides, or -1 */
  on = -1;
  /** beside the animal, for the pets */
  readonly beside = new THREE.Object3D();
  private top: THREE.Group; private herd = new Map<string, { fleet: Fleet; of: number[] }>();
  private ring: THREE.Group; private ringAt = new THREE.Vector3(); private held = 0; private again = 0; private stretch = 0; private reach = 0; private caught = 0; private getOff = false;
  private walk: Walkup; private rider: Rider; private looked = 0;

  constructor(private ctx: ParkCtx) {
    const m = ctx.models;
    this.top = m.spawn('carouselTurn'); this.top.position.set(CAROUSEL.x, CAROUSEL.y, CAROUSEL.z); ctx.group.add(this.top);
    for (const [i, k] of MOUNTS.entries()) { const h = this.herd.get(k.name); if (h) h.of.push(i); else this.herd.set(k.name, { fleet: null as unknown as Fleet, of: [i] }); }
    for (const [name, h] of this.herd) h.fleet = new Fleet(ctx, `ride${name}`, h.of.length);
    const arm = m.spawn('carouselArm'), c = Math.cos(RING), s = Math.sin(RING);
    this.ringAt.set(CAROUSEL.x + c * HOOK.r, CAROUSEL.y + HOOK.y, CAROUSEL.z + s * HOOK.r);
    arm.position.copy(this.ringAt); arm.rotation.y = Math.atan2(-c, -s); ctx.group.add(arm);
    this.ring = m.spawn('carouselRing'); this.ring.position.copy(this.ringAt); this.ring.rotation.y = arm.rotation.y; ctx.group.add(this.ring);
    ctx.world.addCollider(CAROUSEL.x + c * (HOOK.r + 1.05), CAROUSEL.z + s * (HOOK.r + 1.05), 0.16);
    this.beside.matrixAutoUpdate = false; ctx.group.add(this.beside);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); this.rider = new Rider(ctx.player);
    this.deck.lay(0); this.deck.old.copy(this.deck.matrix); ctx.world.movers.push(this.deck);
    this.pose();
  }
  get busy(): boolean { return this.on >= 0; }

  /** Before the player moves: the platform turns, and takes along whoever stands on it. Returns how far it turned them. */
  before(dt: number): { x: number; y: number; z: number; turn: number } | null {
    const pl = this.ctx.player, p = pl.pos, cam = this.ctx.camera.position, d = Math.hypot(p.x - CAROUSEL.x, p.z - CAROUSEL.z), away = Math.hypot(cam.x - CAROUSEL.x, cam.z - CAROUSEL.z);
    if (away > 260 && this.on < 0 && this.speed === 0) return null;
    const riding = this.on >= 0;
    if (this.left > 0) {
      this.left -= dt; if (this.getOff) this.left = Math.min(this.left, 0);
      this.speed = Math.min(FULL, this.speed + 0.11 * dt);
    } else if (this.speed > 0) { this.speed = Math.max(0, this.speed - 0.13 * dt); if (this.speed === 0) { this.rest = 14; } }
    else if ((this.rest -= dt * (riding ? 3.5 : 1)) <= 0 && away < 200 && !(this.getOff)) { this.left = LONG; const c = CAROUSEL; this.ctx.sound.gongs(c.x, c.y + 3, c.z); }
    const step = this.speed * dt;
    this.turn = (this.turn + step) % TAU;
    this.deck.lay(this.turn);
    if (step === 0 || riding || this.walk.busy || d > CAROUSEL.r + 0.05 || p.y < CAROUSEL.y + 0.2 || p.y > CAROUSEL.y + 1.2 || (pl.state !== 'ground' && pl.state !== 'pose')) return null;
    V.copy(p).applyMatrix4(M4.copy(this.deck.old).invert().premultiply(this.deck.matrix)).sub(p);
    p.add(V); pl.yaw += step;
    return { x: V.x, y: V.y, z: V.z, turn: step };
  }

  /** Every animal at its place, going up and down with the crank it hangs from. */
  private pose(): void {
    this.top.rotation.y = this.turn;
    for (const m of MOUNTS) {
      const y = m.shell ? CAROUSEL.deck + 0.01 : 1.36 + (m.size < 1 ? 0.02 : 0) + 0.24 * Math.sin(m.phase + this.turn * 5.2);
      m.frame.compose(V.set(Math.cos(m.a) * m.r, y, Math.sin(m.a) * m.r), QT.setFromAxisAngle(Y, Math.atan2(Math.sin(m.a), -Math.cos(m.a))), S.setScalar(m.size)).premultiply(this.deck.matrix);
    }
    for (const h of this.herd.values()) { h.of.forEach((i, k) => h.fleet.set(k, MOUNTS[i].frame)); h.fleet.done(); }
  }

  offer(player: Player): Offer | null {
    if (this.busy || this.walk.busy) return null;
    const p = player.pos, d = Math.hypot(p.x - CAROUSEL.x, p.z - CAROUSEL.z);
    if (d > CAROUSEL.r + 0.9 || Math.abs(p.y - CAROUSEL.y - 0.2) > 1) return null;
    if (this.speed > 0.12 && d > CAROUSEL.r) return { text: '木马转得正欢，等它慢下来再上', at: null, act: () => {} };
    let best = -1, far = 1.6;
    for (const [i, m] of MOUNTS.entries()) { const e = m.frame.elements, q = Math.hypot(e[12] - p.x, e[14] - p.z); if (q < far) { far = q; best = i; } }
    if (best < 0) return null;
    const m = MOUNTS[best];
    return { text: m.shell ? '坐进贝壳车' : `骑上${NAMES[m.name]}`, at: null, act: () => this.mount(best) };
  }

  private mount(i: number): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    const at = pl.pos.clone(), yaw = pl.yaw;
    pl.startPose('chair', { x: at.x, z: at.z, y: at.y, lock: true });
    this.on = i; this.rider.board(at, yaw); this.getOff = false; this.looked = 0; this.stretch = 0; this.caught = 0;
    if (this.left <= 0 && this.speed < 0.1) this.rest = Math.min(this.rest, 5);
    this.ctx.face(this.yaw, 0.12);
  }
  private get yaw(): number { const m = MOUNTS[this.on]; return Math.atan2(Math.sin(m.a), -Math.cos(m.a)) + this.turn; }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.busy) return;
    const m = MOUNTS[this.on], outer = m.r > 4.6;
    offer(this.speed > 0.1 ? '请木马停一停' : '下来', () => { this.getOff = true; });
    hint(this.getOff ? '慢慢停下来了' : this.speed === 0 ? '马上就转起来' : outer ? `经过金色的海鸟架时 按 空格 摘铜环${this.caught ? ` · 已经摘了 ${this.caught} 个` : ''}` : '外圈的坐骑能摘到铜环');
  }

  private dismount(): void {
    const m = MOUNTS[this.on], e = m.frame.elements, out = m.r > 4 ? 6.75 : 3.85, a = Math.atan2(e[14] - CAROUSEL.z, e[12] - CAROUSEL.x), x = CAROUSEL.x + Math.cos(a) * out, z = CAROUSEL.z + Math.sin(a) * out;
    this.on = -1; this.getOff = false; this.rest = 14; this.left = 0;
    this.ctx.player.endPose(x, z, this.ctx.world.groundAt(x, z, CAROUSEL.y + 0.8));
    this.ctx.player.character.face({});
  }

  update(dt: number, _time: number, input: Input | null): void {
    this.walk.update(dt);
    const pl = this.ctx.player, cam = this.ctx.camera.position, away = Math.hypot(cam.x - CAROUSEL.x, cam.z - CAROUSEL.z);
    if (this.on >= 0 && (pl.state !== 'pose' || !pl.poseLock)) this.on = -1;
    if (away < 420) this.pose();
    if (this.speed > 0 && away < 80) this.ctx.sound.organ(CAROUSEL.x, CAROUSEL.y + 3, CAROUSEL.z, 0.35 + 0.65 * this.speed / FULL);
    // the next ring slides down when the last one has gone
    if (this.again > 0) { this.again -= dt; this.ring.visible = this.held > 0; if (this.again <= 0) this.ring.visible = true; }
    if (this.on < 0) { if (this.held > 0) { this.held = 0; this.ring.visible = false; } if (this.again <= 0) this.ring.position.copy(this.ringAt); return; }
    // ---- the player on the animal
    const m = MOUNTS[this.on], f = m.frame, k = m.size;
    this.beside.matrix.copy(f); this.beside.matrix.elements[13] = CAROUSEL.y + CAROUSEL.deck; this.beside.updateMatrixWorld(true);
    if (this.getOff && this.speed === 0) { this.dismount(); return; }
    const was = pl.yaw, L = 'L' as const, R = 'R' as const;
    if (m.shell) { this.rider.sit(f, 0.28, 0.46, -0.05, 0, dt); this.rider.hand(L, f, 0.62, 0.72, 0.15, 0.8, [0, 0, 1]); }
    else {
      this.rider.sit(f, 0, 0.03, -0.02, 0, dt);
      this.rider.foot(L, f, 0.34 / 1, -0.46, 0.18, 0.35); this.rider.foot(R, f, -0.34, -0.46, 0.18, -0.35);
      this.rider.hand(L, f, 0.0, 0.52 / k, 0.3, 1, [0, 1, 0], [0, 0, 1]);
    }
    // ---- the brass ring: a hand goes out to it when it comes by
    const e = f.elements, a = wrap(Math.atan2(e[14] - CAROUSEL.z, e[12] - CAROUSEL.x) - RING), outer = m.r > 4.6 && this.speed > 0.15;      // (it comes with a falling, as the platform turns that way)
    if (input?.hit('Space') && outer && this.stretch <= 0) this.stretch = 0.9;
    this.stretch = Math.max(0, this.stretch - dt);
    this.reach = near(this.reach, this.stretch > 0 || this.held > 0 ? 1 : 0, 10, dt);
    if (this.reach > 0.02) {
      V.copy(this.ringAt); V.y -= 0.1;
      const close = this.held <= 0 && Math.abs(a) < 0.3 ? 1 - Math.abs(a) / 0.3 : 0;
      W.set(-0.62, 0.95, 0.12).applyMatrix4(f); if (this.held > 0) W.set(-0.3, 0.72, 0.42).applyMatrix4(f);
      W.lerp(V, close); V.copy(W).applyMatrix4(M5.copy(f).invert());
      this.rider.hand(R, f, V.x, V.y, V.z, this.reach, [0, 0, 1], [0, 1, 0]);
      if (this.held <= 0 && this.again <= 0 && this.stretch > 0 && Math.abs(a) < 0.085) {
        this.held = 2.6; this.again = 5.5; this.caught++; this.ctx.sound.brass(this.ringAt.x, this.ringAt.y, this.ringAt.z);
        const n = this.ctx.store.add('park.rings'); this.ctx.notify(n === 1 ? '摘到铜环了！' : `摘到铜环了 · 一共 ${n} 个`);
      }
    }
    if (this.held > 0) { this.held -= dt; pl.character.root.updateMatrixWorld(true); this.ring.position.copy(pl.character.hand('R', V)); if (this.held <= 0) { this.ring.visible = false; this.ring.position.copy(this.ringAt); } }
    pl.character.face({ smile: 0.8 });
    // the look goes round with the platform
    this.looked = input && (input.lookX || input.lookY) ? 2.5 : this.looked - dt;
    this.carried = wrap(pl.yaw - was);
  }
  /** how far the ride turned the player in this frame (the camera goes along) */
  carried = 0;
}
