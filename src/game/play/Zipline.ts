import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { seat, type PlayCtx, type Toy } from './kit';

/** A hanging plank walk from a to b that sags `sag` metres in the middle. */
export interface WalkSpot { ax: number; ay: number; az: number; bx: number; by: number; bz: number; sag: number }
/** A zip line: the cable from its upper tie `a` to its lower tie `b`, where one stands to take hold of the bar,
 * and the drag of the air (less makes a long line faster). */
export interface ZipSpot { ax: number; ay: number; az: number; bx: number; by: number; bz: number; board: { x: number; y: number; z: number }; drag?: number }
interface Zip extends ZipSpot { len: number; sag: number; yaw: number; handle: THREE.Group; s: number; v: number; rest: number; lean: number; ticked: number }

const SEGMENTS = 16;
/** the bar hangs this far under the cable (the `zipHandle` model) */
const BAR = 0.44;
/** where the handle waits, and where the ride ends (over the landing mat), in metres from each end */
const START = 0.9, END = 1.7;
const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();

/**
 * The rope walk between the tree house and its look-out (drawn here because it sags, which the placed scenery cannot
 * do) and the zip line down from the look-out: take the bar with E, hang on, drop off over the mat at the bottom or
 * let go early with the jump key. The handle runs back up by itself.
 */
export class Ziplines implements Toy {
  private zips: Zip[] = [];
  private on: Zip | null = null;
  private hands = [new THREE.Object3D(), new THREE.Object3D()];

  constructor(private ctx: PlayCtx, walks: WalkSpot[], spots: ZipSpot[]) {
    // ---- plank walks: one metre units laid along the sagging line
    const units: THREE.Matrix4[] = [];
    for (const w of walks) {
      const n = Math.max(1, Math.round(Math.hypot(w.bx - w.ax, w.bz - w.az)));
      const at = (t: number, out: THREE.Vector3) => out.set(w.ax + (w.bx - w.ax) * t, w.ay + (w.by - w.ay) * t - w.sag * 4 * t * (1 - t), w.az + (w.bz - w.az) * t);
      for (let i = 0; i < n; i++) {
        at(i / n, A); at((i + 1) / n, B);
        X.subVectors(B, A); Z.crossVectors(X, UP).normalize(); Y.crossVectors(Z, X).normalize();
        units.push(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(A));
      }
    }
    if (units.length) for (const m of ctx.models.spawnMany('ropeWalk', units.length)) {
      units.forEach((u, i) => m.setMatrixAt(i, u));
      m.computeBoundingSphere(); m.frustumCulled = true;
      ctx.group.add(m);
    }
    // ---- zip lines: the cable in short straight pieces, and the bar that runs on it
    const cables = spots.length ? ctx.models.spawnMany('cable', spots.length * SEGMENTS) : [];
    spots.forEach((sp, k) => {
      const len = Math.hypot(sp.bx - sp.ax, sp.by - sp.ay, sp.bz - sp.az);
      const handle = ctx.models.spawn('zipHandle');
      ctx.group.add(handle);
      const z: Zip = { ...sp, len, sag: len * 0.011, yaw: Math.atan2(sp.bx - sp.ax, sp.bz - sp.az), handle, s: START, v: 0, rest: 0, lean: 0, ticked: 0 };
      this.zips.push(z);
      for (let i = 0; i < SEGMENTS; i++) {
        this.point(z, i / SEGMENTS * len, A); this.point(z, (i + 1) / SEGMENTS * len, B);
        Z.subVectors(B, A); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X).normalize();
        M.makeBasis(X, Y, Z).setPosition(A);
        for (const m of cables) m.setMatrixAt(k * SEGMENTS + i, M);
      }
      this.placeHandle(z);
    });
    for (const m of cables) { m.castShadow = false; m.computeBoundingSphere(); m.frustumCulled = true; ctx.group.add(m); }
    ctx.player.character.attach(this.hands[0], 'handL');
    ctx.player.character.attach(this.hands[1], 'handR');
  }

  get busy(): boolean { return !!this.on; }

  /** The cable `s` metres from its upper end. */
  private point(z: Zip, s: number, out: THREE.Vector3): THREE.Vector3 {
    const t = Math.min(1, Math.max(0, s / z.len));
    return out.set(z.ax + (z.bx - z.ax) * t, z.ay + (z.by - z.ay) * t - z.sag * 4 * t * (1 - t), z.az + (z.bz - z.az) * t);
  }

  /** How steeply the cable falls there (metres down for a metre along). */
  private fall(z: Zip, s: number): number {
    const t = Math.min(1, Math.max(0, s / z.len));
    return ((z.ay - z.by) + z.sag * 4 * (1 - 2 * t)) / z.len;
  }

  private placeHandle(z: Zip): void {
    this.point(z, z.s, z.handle.position);
    z.handle.rotation.set(Math.asin(Math.min(1, Math.max(-1, this.fall(z, z.s)))), z.yaw, 0, 'YXZ');
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const z of this.zips) {
      if (Math.hypot(z.board.x - p.x, z.board.z - p.z) > 1.5 || Math.abs(p.y - z.board.y) > 1.2) continue;
      if (z.s > START + 0.5 || z.rest > 0) return null;                         // the bar is still on its way back up
      return {
        text: '抓住滑索滑下去',
        act: () => {
          this.on = z; z.v = 1.6; z.lean = 0; z.ticked = 0;
          this.point(z, z.s, A);
          player.startPose('bar', { x: A.x, z: A.z, y: A.y - BAR - 1.1 * player.character.height, yaw: z.yaw, lock: true });
        },
      };
    }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.on) return;
    hint('抓稳了！· 空格 松手跳下');
    offer('松手跳下', () => this.leave(0.4));
  }

  private leave(up: number): void {
    const z = this.on, pl = this.ctx.player;
    if (!z) return;
    this.on = null; z.rest = 1.6;
    const fall = this.fall(z, z.s), h = Math.sqrt(Math.max(0, 1 - fall * fall));
    pl.launch(Math.sin(z.yaw) * z.v * h, up - z.v * fall, Math.cos(z.yaw) * z.v * h);
  }

  update(dt: number, _time: number, input: Input | null): void {
    const pl = this.ctx.player;
    if (this.on && (pl.state !== 'pose' || !pl.poseLock)) { this.on.rest = 1.6; this.on = null; }      // taken away by something else
    for (const z of this.zips) {
      if (z === this.on) {
        // gravity along the cable (helped a little, for the fun of it) against the air and the wheels
        let acc = 9.8 * 1.5 * this.fall(z, z.s) - (z.drag ?? 0.02) * z.v * z.v - 0.15;
        // the last metres run into a brake spring: never faster than what stops in time
        const left = z.len - END - z.s, cap = Math.sqrt(1.4 * 1.4 + 2 * 7 * Math.max(0, left));
        z.v = Math.max(0.8, z.v + acc * dt);
        if (z.v > cap) { acc = (cap - z.v) / Math.max(dt, 1e-3); z.v = cap; }
        z.s += z.v * dt;
        z.lean += (THREE.MathUtils.clamp(-acc * 0.05, -0.3, 0.4) - z.lean) * Math.min(1, dt * 2.2);
        if (z.s - z.ticked > 1.5) { z.ticked = z.s; this.point(z, z.s, A); this.ctx.synth.clack(A.x, A.y, A.z, 1.5 + z.v * 0.05, 0.2 + z.v * 0.02); }
        this.placeHandle(z);
        this.hang(z);
        if (input?.hit('Space')) this.leave(0.4);
        else if (left <= 0) this.leave(0);
      } else if (z.rest > 0) z.rest -= dt;
      else if (z.s > START) { z.s = Math.max(START, z.s - Math.max(7, z.len / 8) * dt); this.placeHandle(z); }
    }
  }

  /** Put the rider under the bar: the body first, then moved so that the two wrists sit just under it. */
  private hang(z: Zip): void {
    const pl = this.ctx.player, root = pl.character.root;
    this.point(z, z.s, A); A.y -= BAR + 0.07;
    seat(pl, A.x, A.y - 1.12 * pl.character.height, A.z, z.yaw, z.lean);
    if (!this.hands[0].parent || !this.hands[1].parent) return;
    root.updateWorldMatrix(true, true);
    this.hands[0].getWorldPosition(X); this.hands[1].getWorldPosition(Y);
    B.addVectors(X, Y).multiplyScalar(0.5).sub(A);
    root.position.sub(B); pl.pos.sub(B);
  }
}
