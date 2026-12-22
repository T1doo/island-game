import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Input } from '../../core/Input';
import type { Offer } from '../Interact';
import { mulberry, seat } from '../play/kit';
import { clamp, ease, wrap, type SailCtx } from './ctx';
import { buildModel, Many } from './materials';
import type { Ship } from './Ship';

interface Gun { x: number; y: number; z: number; side: 1 | -1; main: boolean; recoil: number; load: number; yaw: number; pitch: number }
interface Shot { mesh: THREE.Group; v: THREE.Vector3; live: boolean; age: number }
interface Target { raft: THREE.Object3D; board: THREE.Object3D; x: number; z: number; down: number; tilt: number }

const SPEED = 62, FALL = 9.8, RELOAD = 1.9, AXLE = 0.62;
/** Rafts to shoot at, on the open side of the berth and clear of the ship's own way in and out. */
const TARGETS: [number, number][] = [[34, 390], [58, 411], [2, 424], [72, 446], [-26, 437]];

/**
 * The ship's broadside. The ten guns below deck are lit where they stand; the four on the main deck can be laid by
 * hand: the camera aims, a sight over the water shows where the ball will fall, and painted targets lie in the bay.
 */
export class Guns {
  private guns: Gun[] = [];
  private carriage: { main: THREE.InstancedMesh[]; low: THREE.InstancedMesh[] };
  private barrel: { main: THREE.InstancedMesh[]; low: THREE.InstancedMesh[] };
  private shots: Shot[] = [];
  readonly targets: Target[] = [];
  private rafts: Many; private boards: Many;
  private ring: THREE.Mesh;
  /** the gun the player is laying */
  manned: Gun | null = null;
  hits: number;
  private dirty = true;
  private rnd = mulberry(1815);

  constructor(private ctx: SailCtx, private ship: Ship, half: readonly number[]) {
    const wide = (z: number) => { const f = z + 19, i = Math.floor(f); return half[i] + (half[i + 1] - half[i]) * (f - i); };
    for (const side of [1, -1] as const) for (const z of [3.4, 7.0]) this.guns.push({ x: side * (wide(z) - 1.2), y: 3.3, z, side, main: true, recoil: 0, load: 1, yaw: 0, pitch: 0.05 });
    for (const side of [1, -1] as const) for (const z of [-5.4, -2.2, 1, 4.2, 7.4]) this.guns.push({ x: side * (wide(z) - 1.15), y: 0.9, z, side, main: false, recoil: 0, load: 1, yaw: 0, pitch: 0.04 });
    const many = (name: string, n: number, cast: boolean) => (ctx.props.get(name) ?? []).map((p) => {
      const im = new THREE.InstancedMesh(p.lods[0], ctx.mats.get(p.kind), n);
      im.castShadow = cast; im.receiveShadow = true;
      ship.root.add(im);
      return im;
    });
    this.carriage = { main: many('ship_carriage', 4, true), low: many('ship_carriage', 10, false) };
    this.barrel = { main: many('ship_barrel', 4, true), low: many('ship_barrel', 10, true) };
    this.lay();
    for (const im of [...this.carriage.main, ...this.carriage.low, ...this.barrel.main, ...this.barrel.low]) im.computeBoundingSphere();
    for (let i = 0; i < 6; i++) { const mesh = buildModel(ctx.props, ctx.mats, 'shot'); mesh.visible = false; ctx.group.add(mesh); this.shots.push({ mesh, v: new THREE.Vector3(), live: false, age: 0 }); }
    this.rafts = new Many(ctx.props, ctx.mats, 'target', TARGETS.length, { cast: false }); this.boards = new Many(ctx.props, ctx.mats, 'target_board', TARGETS.length);
    ctx.group.add(...this.rafts.meshes, ...this.boards.meshes);
    for (const [x, z] of TARGETS) {
      const raft = new THREE.Object3D(), board = new THREE.Object3D();
      board.position.y = 0.42; raft.add(board); raft.position.set(x, 0, z);
      raft.rotation.order = 'YXZ';
      this.targets.push({ raft, board, x, z, down: 0, tilt: 0 });
    }
    const g = mergeGeometries([new THREE.RingGeometry(0.82, 1, 40), new THREE.CircleGeometry(0.13, 16), ...[0, 1, 2, 3].map((i) => new THREE.PlaneGeometry(0.1, 0.5).translate(0, 1.2, 0).rotateZ(i * Math.PI / 2))])!;
    this.ring = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, fog: false }));
    this.ring.renderOrder = 30; this.ring.visible = false;
    ctx.group.add(this.ring);
    this.hits = ctx.store.get('hits');
  }

  offer(l: THREE.Vector3): { d: number; offer: Offer } | null {
    let best: Gun | null = null, d = 1;
    for (const g of this.guns) {
      if (Math.abs(l.y - g.y) > 0.9) continue;
      const q = Math.hypot(l.x - (g.x - g.side * 1.15), l.z - g.z) / 1.25;
      if (q < d) { d = q; best = g; }
    }
    if (!best) return null;
    const g = best;
    return { d, offer: g.main ? { text: '操作甲板火炮', act: () => this.man(g) } : { text: g.load < 1 ? '装填中…' : '点燃火炮', at: g.load < 1 ? null : (out) => { this.ship.toWorld(g.x - g.side * 0.62, g.y + 0.78, g.z, out); }, act: () => { if (g.load >= 1) { this.ctx.player.gesture('interact', 0.7); this.fire(g); } } } };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.manned) return;
    hint('移动鼠标瞄准 · 空格 开炮 · 按 E 离开火炮');
    offer('离开火炮', () => this.leave());
  }

  private man(g: Gun): void {
    const pl = this.ctx.player, face = this.ship.yaw + g.side * Math.PI / 2;
    pl.startPose('gunner', { lock: true, yaw: face });
    if (pl.state !== 'pose') return;
    this.manned = g;
    this.ctx.rig.yaw = face + Math.PI; this.ctx.rig.pitch = 0.16;
  }

  leave(): void {
    const g = this.manned;
    if (!g) return;
    this.manned = null;
    const p = this.ship.toWorld(g.x - g.side * 1.75, g.y, g.z);
    this.ctx.player.endPose(p.x, p.z, p.y);
  }

  private muzzle(g: Gun, out: THREE.Vector3, dir: THREE.Vector3): void {
    const yaw = g.side * Math.PI / 2 + g.yaw, cp = Math.cos(g.pitch);
    dir.set(Math.sin(yaw) * cp, Math.sin(g.pitch), Math.cos(yaw) * cp);
    out.set(g.x, g.y + AXLE, g.z).addScaledVector(dir, 1.25);
    this.ship.toWorld(out.x, out.y, out.z, out);
    dir.transformDirection(this.ship.matrix);
  }

  fire(g: Gun): void {
    const { synth, puffs, rig } = this.ctx, o = new THREE.Vector3(), d = new THREE.Vector3(), r = this.rnd;
    this.muzzle(g, o, d);
    g.load = 0; g.recoil = 1;
    synth.cannon(o.x, o.y, o.z);
    const sx = Math.sin(this.ship.yaw) * this.ship.speed, sz = Math.cos(this.ship.yaw) * this.ship.speed;
    // a tongue of flame, then the bank of white smoke that hangs and drifts with the wind
    for (let i = 0; i < 4; i++) puffs.emit(o.x + d.x * i * 0.3, o.y + d.y * i * 0.3, o.z + d.z * i * 0.3, d.x * 12, d.y * 12, d.z * 12, 0.5 + i * 0.1, 3, 0.16 + i * 0.03, 3.2, 1.7, 0.55, 0.9, 3);
    for (let i = 0; i < 22; i++) {
      const v = 3 + r() * 15, w = 0.75 + r() * 0.2;
      puffs.emit(o.x + d.x * 0.3, o.y + d.y * 0.3, o.z + d.z * 0.3, d.x * v + (r() - 0.5) * 3 + sx, d.y * v + (r() - 0.35) * 2.2, d.z * v + (r() - 0.5) * 3 + sz, 0.9 + r() * 0.7, 1.6 + r() * 1.6, 3 + r() * 3, w, w, w * 1.01, 0.72, 2.4, -0.1);
    }
    const s = this.shots.find((q) => !q.live) ?? this.shots[0];
    s.live = true; s.age = 0; s.mesh.visible = true; s.mesh.position.copy(o); s.v.copy(d).multiplyScalar(SPEED); s.v.x += sx; s.v.z += sz;
    if (this.manned === g) rig.pitch -= 0.03;
  }

  update(dt: number, time: number, input: Input | null): void {
    const { player: pl, rig, world, synth, puffs, audio } = this.ctx, r = this.rnd;
    if (this.manned && (pl.state !== 'pose' || !pl.poseLock)) this.manned = null;
    const g = this.manned;
    if (g) {
      const yaw = clamp(wrap(rig.yaw + Math.PI - this.ship.yaw - g.side * Math.PI / 2), -0.6, 0.6), pitch = clamp(0.3 - rig.pitch, -0.09, 0.32);
      g.yaw = ease(g.yaw, yaw, 7, dt); g.pitch = ease(g.pitch, pitch, 7, dt);
      const a = g.side * Math.PI / 2 + g.yaw, back = 1.22 + kickOf(g);
      const p = this.ship.toWorld(g.x - Math.sin(a) * back, g.y, g.z - Math.cos(a) * back, V);
      seat(pl, p.x, p.y, p.z, this.ship.yaw + a);
      if (input && (input.hit('Space') || input.hit('Mouse0')) && g.load >= 1) this.fire(g);
      this.dirty = true;
      // where the ball would come down
      this.muzzle(g, O, D);
      D.multiplyScalar(SPEED); D.x += Math.sin(this.ship.yaw) * this.ship.speed; D.z += Math.cos(this.ship.yaw) * this.ship.speed;
      for (let i = 0; i < 200 && O.y > Math.max(0, world.surfaceAt(O.x, O.z)); i++) { D.y -= FALL * 0.03; O.addScaledVector(D, 0.03); }
      const far = Math.hypot(O.x - p.x, O.z - p.z);
      this.ring.position.set(O.x, Math.max(0.6, world.surfaceAt(O.x, O.z) + 0.6), O.z);
      this.ring.quaternion.copy(rig.camera.quaternion);
      this.ring.scale.setScalar(0.5 + far * 0.016 + 0.05 * Math.sin(time * 5));
      (this.ring.material as THREE.MeshBasicMaterial).opacity = g.load >= 1 ? 0.85 : 0.3;
    }
    this.ring.visible = !!g;
    for (const q of this.guns) {
      if (q.recoil <= 0 && q.load >= 1) continue;
      q.recoil = Math.max(0, q.recoil - dt * 0.9); q.load = Math.min(1, q.load + dt / RELOAD);
      this.dirty = true;
    }
    if (this.dirty) { this.lay(); this.dirty = false; }

    for (const s of this.shots) {
      if (!s.live) continue;
      const p = s.mesh.position;
      s.age += dt;
      const steps = Math.max(1, Math.ceil(dt / 0.02)), h = dt / steps;
      for (let i = 0; i < steps && s.live; i++) {
        s.v.y -= FALL * h; p.addScaledVector(s.v, h);
        for (const t of this.targets) if (t.down <= 0 && Math.hypot(p.x - t.x, p.z - t.z) < 1.75 && p.y > -0.2 && p.y < 3.6) { this.topple(t); s.live = false; }
        if (!s.live) break;
        const ground = world.surfaceAt(p.x, p.z), sea = world.waterAt(p.x, p.z, time);
        if (sea > ground && p.y < sea) {
          s.live = false;
          audio.playAt('splash_big', p.x, sea, p.z, 1, 14, 260);
          for (let k = 0; k < 14; k++) { const v = r(); puffs.emit(p.x + (r() - 0.5) * 0.8, sea + 0.1, p.z + (r() - 0.5) * 0.8, (r() - 0.5) * 2.4, 3 + v * 7.5, (r() - 0.5) * 2.4, 0.5 + r() * 0.4, 1.1, 1.1 + v * 0.7, 0.92, 0.97, 1, 0.55, 0.7, 8); }
          for (const t of this.targets) if (t.down <= 0 && Math.hypot(p.x - t.x, p.z - t.z) < 2.6) this.topple(t);
        } else if (p.y < ground) {
          s.live = false;
          synth.drum(p.x, p.y, p.z, 0, 0.9);
          for (let k = 0; k < 12; k++) puffs.emit(p.x, p.y + 0.2, p.z, (r() - 0.5) * 5, 2 + r() * 4, (r() - 0.5) * 5, 0.5, 1.4, 1.2 + r(), 0.62, 0.52, 0.38, 0.5, 1.6, 4);
        } else if (s.age > 9) s.live = false;
      }
      s.mesh.visible = s.live;
    }

    const at = (x: number, z: number) => { const h = world.waterAt(x, z, time); return h < -1e8 ? 0 : h; };
    const seen = Math.hypot(pl.pos.x - TARGETS[0][0], pl.pos.z - TARGETS[0][1]) < 420;
    this.rafts.visible = seen; this.boards.visible = seen;
    if (seen) for (const [i, t] of this.targets.entries()) {
      if (t.down > 0) t.down -= dt;
      t.tilt = ease(t.tilt, t.down > 0 ? 1.46 : 0, t.down > 0 ? 7 : 1.6, dt);
      t.board.rotation.x = -t.tilt;
      const m = t.raft;
      m.position.set(t.x, at(t.x, t.z), t.z);
      m.rotation.set((at(t.x, t.z - 1.2) - at(t.x, t.z + 1.2)) * 0.35, Math.atan2(this.ship.pos.x - t.x, this.ship.pos.z - t.z), (at(t.x + 1.2, t.z) - at(t.x - 1.2, t.z)) * 0.35);
      m.updateMatrixWorld();
      this.rafts.set(i, m.matrixWorld); this.boards.set(i, t.board.matrixWorld);
    }
  }

  private topple(t: Target): void {
    const { synth, puffs, store, notify } = this.ctx, r = this.rnd;
    t.down = 14;
    this.hits = store.add('hits');
    synth.clack(t.x, 1.5, t.z, 0.5, 1); synth.ding(this.ctx.player.pos.x, this.ctx.player.pos.y + 1, this.ctx.player.pos.z, 1.2, 0.8);
    for (let k = 0; k < 12; k++) puffs.emit(t.x + (r() - 0.5), 1.4 + r(), t.z + (r() - 0.5), (r() - 0.5) * 6, 1 + r() * 4, (r() - 0.5) * 6, 0.25, 0.7, 0.8 + r() * 0.5, 0.7, 0.55, 0.36, 0.7, 1.4, 6);
    const left = this.targets.filter((q) => q.down <= 0).length;
    notify(left ? `命中靶子！累计 ${this.hits} 发` : `五个靶子全部放倒！累计 ${this.hits} 发`);
  }

  /** Put every carriage and barrel where it stands. */
  private lay(): void {
    let main = 0, low = 0;
    for (const g of this.guns) {
      const i = g.main ? main++ : low++, yaw = g.side * Math.PI / 2 + g.yaw;
      const kick = kickOf(g);
      M.compose(P.set(g.x - Math.sin(yaw) * kick, g.y, g.z - Math.cos(yaw) * kick), Q.setFromEuler(E.set(0, yaw, 0, 'YXZ')), ONE);
      for (const im of g.main ? this.carriage.main : this.carriage.low) im.setMatrixAt(i, M);
      P.y += AXLE;
      M.compose(P, Q.setFromEuler(E.set(-g.pitch, yaw, 0, 'YXZ')), ONE);
      for (const im of g.main ? this.barrel.main : this.barrel.low) im.setMatrixAt(i, M);
    }
    for (const im of [...this.carriage.main, ...this.carriage.low, ...this.barrel.main, ...this.barrel.low]) im.instanceMatrix.needsUpdate = true;
  }
}

/** how far the gun has run back (metres); the gunner goes back with it */
const kickOf = (g: Gun): number => (g.recoil > 0 ? Math.sin(Math.min(1, (1 - g.recoil) * 14) * Math.PI / 2) * Math.min(1, g.recoil * 1.3) * (g.main ? 0.4 : 0.55) : 0);
const V = new THREE.Vector3(), O = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
