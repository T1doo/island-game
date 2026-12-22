import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { loadKit, type Villa } from '../../villa/Villa';
import type { Store } from '../play/kit';
import type { ParlourHud } from './ParlourHud';
import type { ParlourSound } from './ParlourSound';
import type { RivalHost } from './rival';

export interface ParlourCtx {
  player: Player;
  camera: THREE.PerspectiveCamera;
  sound: ParlourSound;
  hud: ParlourHud;
  store: Store;
  notify: (text: string) => void;
  /** the islanders, as opponents at the boards */
  rivals: RivalHost;
  /** true while the player sees through the character's eyes */
  first: () => boolean;
  /** the picture gets this field of view when no game wants its own */
  fov: () => number;
  /** free length for the camera along a ray */
  clip: (from: THREE.Vector3, dir: THREE.Vector3, max: number) => number;
}

/** Where the camera wants to be: `at` and what it looks `to`, in world space. */
export interface Shot { at: THREE.Vector3; to: THREE.Vector3; fov: number; near: number }

export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), M = new THREE.Matrix4();

/** A copy whose corner colours (occlusion so far) also carry the paint, for a material of colour `base`. */
export function tinted(src: THREE.BufferGeometry, color: number[], base: number[]): THREE.BufferGeometry {
  const g = src.clone(), c = g.getAttribute('color'), n = g.getAttribute('position').count, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = (c ? c.getComponent(i, k) : 1) * color[k] / base[k];
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

/** One table or board that can be played at. Its `group` has the axes of the furniture item it belongs to (origin on the floor under a table). */
export abstract class ParlourGame {
  readonly group = new THREE.Group();
  /** the player is at it */
  active = false;
  /** how far the floor lies below the item's origin */
  protected floor = 0;
  /** the turn of the item in the world */
  readonly yaw: number;
  protected readonly inv = new THREE.Matrix4();
  protected readonly shot: Shot = { at: new THREE.Vector3(), to: new THREE.Vector3(), fov: 50, near: 0.05 };
  private readonly back = new THREE.Vector3();
  private readonly cen = new THREE.Vector3();
  /** which buttons and hints go with it: 'pool', 'foos', 'darts', 'board' */
  abstract readonly ride: string;
  /** how leaving it is offered */
  abstract readonly leave: string;
  /** what the big button of the phone says now */
  abstract readonly button: string;

  constructor(protected readonly c: ParlourCtx, readonly villa: Villa, item: { p: number[]; r: number }) {
    this.group.position.fromArray(item.p);
    this.group.rotation.y = item.r;
    villa.add(this.group);
    this.group.updateWorldMatrix(true, false);
    this.inv.copy(this.group.matrixWorld).invert();
    this.yaw = item.r + villa.site.rot * Math.PI / 2;
    this.cen.setFromMatrixPosition(this.group.matrixWorld);
  }

  /** A loose piece from games_kit.glb, lit like the furniture around it. */
  protected static async piece(villa: Villa, name: string): Promise<THREE.Group> {
    const kit = await loadKit('games_kit'), g = new THREE.Group();
    // painted parts become one mesh, bright metal another, their colours in the corners: a rod with its men is three meshes, not seven
    const plain: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [];
    for (const part of kit.get(name) ?? []) {
      const s = villa.spec(part.material);
      if (s && !s.tex && (s.alpha ?? 1) === 1 && !('art' in s)) { const shiny = (s.metal ?? 0) > 0.5; (shiny ? metal : plain).push(tinted(part.geometry, s.color, villa.spec(shiny ? 'chrome' : 'white')!.color)); continue; }
      const m = new THREE.Mesh(part.geometry, villa.material(part.material, 'kit')); m.receiveShadow = true; g.add(m);
    }
    for (const [list, mat] of [[plain, 'white'], [metal, 'chrome']] as const) if (list.length) { const m = new THREE.Mesh(mergeGeometries(list, false), villa.material(mat, 'kit')); m.receiveShadow = true; g.add(m); }
    if (!g.children.length) console.warn('games kit: no', name);
    return g;
  }

  world(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 { return out.set(x, y, z).applyMatrix4(this.group.matrixWorld); }
  /** A direction of the item in the world. */
  turn(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 { return out.set(x, y, z).applyAxisAngle(UP, this.yaw); }
  protected local(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(p).applyMatrix4(this.inv); }
  get centre(): THREE.Vector3 { return this.cen; }

  /** The prompt when the player stands here, or null. */
  abstract offer(at: THREE.Vector3): string | null;
  abstract begin(): void;
  /** Laid out as before the first move: every game starts anew, whatever was left on the table. */
  abstract tidy(): void;
  abstract update(dt: number, input: Input | null): void;
  /** Away from it, or with nobody at it: `near` when it can be seen. */
  abstract rest(dt: number, near: boolean): void;
  abstract hint(): string;
  get view(): Shot { return this.shot; }

  start(): void {
    const p = this.c.player;
    this.back.copy(p.pos);
    p.startPose('idle', { y: p.pos.y, lock: true });
    if (p.state !== 'pose') return;
    this.active = true;
    this.begin();
  }

  stop(): void {
    this.active = false;
    this.c.hud.clear();
    if (this.c.player.state === 'pose') this.c.player.endPose(this.back.x, this.back.z, this.back.y);
  }

  /** Stand the player at a place of the item's own space, facing `yaw` (0 looks along the item's +z). */
  protected stand(x: number, z: number, yaw: number): void {
    const p = this.c.player, root = p.character.root;
    this.world(x, -this.floor, z, V);
    p.pos.copy(V); p.yaw = this.yaw + yaw;
    root.position.copy(V); root.rotation.set(0, p.yaw, 0);
    root.updateMatrixWorld(true);
  }
}

const Q = new THREE.Quaternion(), P = new THREE.Vector3();
/** Glides the camera from wherever it is to what a game wants to show, and back again afterwards. */
export class Eyes {
  private mix = 0;
  private at = new THREE.Vector3(); private to = new THREE.Vector3(); private fov = 50; private near = 0.05;
  private fresh = true;
  /** follows quickly while nothing changes, softly after a change of scene */
  private soft = 0;

  get on(): boolean { return this.mix > 0.002; }
  /** 1 while the camera is all the game's */
  get share(): number { return this.mix; }
  get cut(): number { return this.near; }
  cutTo(): void { this.soft = 0; }

  update(dt: number, want: Shot | null): void {
    this.mix = THREE.MathUtils.clamp(this.mix + (want ? dt : -dt) / 0.7, 0, 1);
    if (!want) { if (!this.mix) this.fresh = true; return; }
    if (this.fresh) { this.fresh = false; this.at.copy(want.at); this.to.copy(want.to); this.fov = want.fov; this.near = want.near; this.soft = 1; return; }
    this.soft = Math.min(1, this.soft + dt / 0.9);
    const k = 1 - Math.exp(-dt * (3.2 + 30 * this.soft * this.soft));
    this.at.lerp(want.at, k); this.to.lerp(want.to, k); this.fov += (want.fov - this.fov) * k; this.near += (want.near - this.near) * k;
  }

  /** After the camera rig has done its work. */
  apply(camera: THREE.PerspectiveCamera, fov: number): void {
    const k = this.mix * this.mix * (3 - 2 * this.mix);
    P.copy(camera.position).lerp(this.at, k);
    camera.quaternion.slerp(Q.setFromRotationMatrix(M.lookAt(this.at, this.to, UP)), k);
    camera.position.copy(P);
    camera.fov = fov + (this.fov - fov) * k;
    camera.near = 0.05 + (Math.max(0.05, this.near) - 0.05) * k;
    camera.updateProjectionMatrix();
  }
}
