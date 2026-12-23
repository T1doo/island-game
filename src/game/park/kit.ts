import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { PlayCtx } from '../play/kit';
import type { ParkSound } from './ParkSound';

export interface ParkCtx extends PlayCtx { sound: ParkSound }

export const clamp = THREE.MathUtils.clamp, TAU = Math.PI * 2;
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const near = (from: number, to: number, rate: number, dt: number): number => from + (to - from) * (1 - Math.exp(-dt * rate));

/** The plush sailors that ride along. */
export const CREW = ['crewPenguin', 'crewOctopus', 'crewPuffer', 'crewWalrus'] as const;

/** Copies of one model that are placed one by one. */
export class Fleet {
  readonly meshes: THREE.InstancedMesh[];
  constructor(ctx: PlayCtx, name: string, count: number, tint?: (i: number) => THREE.ColorRepresentation, group: THREE.Object3D = ctx.group) {
    this.meshes = ctx.models.spawnMany(name, count, tint ?? 0xffffff);
    if (this.meshes.length) group.add(...this.meshes);
  }
  set(i: number, m: THREE.Matrix4): void { for (const im of this.meshes) im.setMatrixAt(i, m); }
  done(): void { for (const im of this.meshes) im.instanceMatrix.needsUpdate = true; }
  set visible(on: boolean) { for (const im of this.meshes) im.visible = on; }
}

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), STICK = new THREE.Vector3(), KNUCKLES = new THREE.Vector3(), BEND = new THREE.Vector3(), TOE = new THREE.Vector3(), UP = new THREE.Vector3();

/**
 * Somebody sitting in something that moves: `frame` is the seat's own space. The way over from the platform is a step of half a
 * second, not a jump.
 */
export class Rider {
  private k = 1; private from = new THREE.Vector3(); private fromQ = new THREE.Quaternion();
  constructor(private player: Player) {}
  /** From where the player stands now; the pose has already begun. */
  board(at: THREE.Vector3, yaw: number): void { this.k = 0; this.from.copy(at); this.fromQ.setFromAxisAngle(Y, yaw); }
  get settled(): boolean { return this.k >= 1; }

  /**
   * Put the player on a seat whose top is at `top` in the space of `frame`, facing +Z of it turned by `turn`. The chair clip has its
   * origin before and below the seat (see Player.sitOn).
   */
  sit(frame: THREE.Matrix4, x: number, top: number, z: number, turn: number, dt: number, drive = false): void {
    const pl = this.player, h = pl.character.height, back = drive ? 0 : 0.2 * h, low = drive ? 0 : 0.285 * h;
    V.set(x + Math.sin(turn) * back, top - low, z + Math.cos(turn) * back).applyMatrix4(frame);
    frame.decompose(A, Q, S); Q.multiply(QT.setFromAxisAngle(Y, turn));
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / 0.55);
      const e = THREE.MathUtils.smoothstep(this.k, 0, 1);
      V.lerpVectors(this.from, V, e).addScaledVector(Y, Math.sin(Math.PI * e) * 0.22);
      Q.copy(QT.copy(this.fromQ).slerp(Q, e));
    }
    pl.pos.copy(V); A.set(0, 0, 1).applyQuaternion(Q);
    if (A.x * A.x + A.z * A.z > 0.06) pl.yaw = Math.atan2(A.x, A.z);
    const root = pl.character.root;
    root.position.copy(V); root.quaternion.copy(Q); root.updateMatrixWorld(true);
  }
  /** A hand to a point of `frame`; `stick`: which way a bar runs through the fist (+X of the frame when left out). */
  hand(side: 'L' | 'R', frame: THREE.Matrix4, x: number, y: number, z: number, weight = 1, stick?: [number, number, number], knuckles?: [number, number, number]): void {
    if (weight < 0.02) return;
    B.set(x, y, z).applyMatrix4(frame); const e = side === 'L' ? 1 : -1;
    STICK.fromArray(stick ?? [-e, 0, 0]).transformDirection(frame); KNUCKLES.fromArray(knuckles ?? [0, 0.35, 1]).transformDirection(frame); BEND.set(e * 0.7, -0.7, -0.4).transformDirection(frame);
    this.player.character.reach(side, B, { stick: STICK, knuckles: KNUCKLES, weight: weight * this.k, bend: BEND, idle: true });
  }
  foot(side: 'L' | 'R', frame: THREE.Matrix4, x: number, y: number, z: number, out = 0): void {
    B.set(x, y, z).applyMatrix4(frame); TOE.set(out, -0.1, 1).transformDirection(frame); UP.set(0, 1, 0.1).transformDirection(frame); BEND.set(out * 1.6 + (side === 'L' ? 0.1 : -0.1), 0.5, 1).transformDirection(frame);
    this.player.character.reachFoot(side, B, TOE, UP, this.k, BEND);
  }
}
const QT = new THREE.Quaternion();
