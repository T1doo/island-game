import * as THREE from 'three';
import { Animator, type Anim } from './character/Animator';
import { Avatar } from './character/Avatar';
import { loadAnims, loadBody, preloadCharacters as preload } from './character/assets';
import { loadLook, normalizeLook, type Look } from './character/looks';

export type { Anim } from './character/Animator';
export type { Look } from './character/looks';

export type AttachPoint = 'handR' | 'handL' | 'head' | 'back' | 'hips';
const ATTACH: Record<AttachPoint, string> = { handR: 'hand_r', handL: 'hand_l', head: 'Head', back: 'spine_03', hips: 'pelvis' };

/** Load what the saved character needs; await this on the loading screen so the player never pops in. */
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3();
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), UP = new THREE.Vector3(), LEFT = new THREE.Vector3(), FWD = new THREE.Vector3();
const Q = new THREE.Quaternion(), PQ = new THREE.Quaternion(), BQ = new THREE.Quaternion(), FOOT = new THREE.Quaternion(), TILT = new THREE.Quaternion();

/** Turn a bone by a rotation given in world space. */
function rotateWorld(bone: THREE.Object3D, r: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(PQ);
  bone.getWorldQuaternion(BQ);
  bone.quaternion.copy(PQ.invert()).multiply(r).multiply(BQ);
}

export function preloadCharacters(): Promise<void> { return preload([loadLook().body]); }

/**
 * The playable character: a rigged, clothed model with blended animations.
 *
 * Contract with the player controller:
 *  - `root` sits at the feet and faces +Z; the controller owns its position and rotation (order 'YXZ').
 *  - `update(dt, anim, speed, vy, time)` every frame; `anim` is one of the names in `Anim` (unknown names play 'idle').
 *    `speed` is ground speed in m/s for walk/run/swim, and the signed climbing speed for climb/wall.
 * The model streams in after construction (`ready`); until then `root` is simply empty.
 */
export class Character {
  readonly root = new THREE.Group();
  /** standing height in metres */
  height = 1.7;
  look: Look;
  ready: Promise<void>;
  /** how the ground rises per metre towards the character's front (+Z) and left side (+X); set by the player controller */
  slopeFwd = 0;
  slopeSide = 0;
  private avatar: Avatar | null = null;
  private animator: Animator | null = null;
  private pivot = new THREE.Group();
  private pending: { obj: THREE.Object3D; where: AttachPoint }[] = [];
  private attached: { obj: THREE.Object3D; where: AttachPoint }[] = [];
  private last: { anim: string; speed: number } = { anim: 'idle', speed: 0 };
  private generation = 0;
  private plant = 0;
  private slope = new THREE.Vector2();

  constructor(look?: Partial<Look>) {
    this.root.rotation.order = 'YXZ';
    this.root.add(this.pivot);
    this.look = look ? normalizeLook(look) : loadLook();
    this.ready = this.build(this.look);
  }

  /** Change body, hair or clothes. Same body: instant. Other body: the new model is swapped in when loaded. */
  setLook(look: Partial<Look>): Promise<void> {
    const next = normalizeLook({ ...this.look, ...look });
    const sameBody = this.avatar && next.body === this.avatar.kind;
    this.look = next;
    this.ready = sameBody ? this.avatar!.applyLook(next) : this.build(next);
    return this.ready;
  }

  private async build(look: Look): Promise<void> {
    const gen = ++this.generation;
    const [asset, lib] = await Promise.all([loadBody(look.body), loadAnims()]);
    if (gen !== this.generation) return;
    const avatar = new Avatar(asset, look.body);
    await avatar.applyLook(this.look.body === look.body ? this.look : look);
    if (gen !== this.generation) { avatar.dispose(); return; }
    const animator = new Animator(avatar.object, lib, asset.meta.pelvis, asset.scene, avatar.scale);
    animator.update(0, this.last.anim, this.last.speed, 0);
    for (let i = 0; i < 20; i++) animator.update(0.05, this.last.anim, this.last.speed, 0);     // settle into the current pose before showing
    if (this.avatar) { this.pivot.remove(this.avatar.object); this.avatar.dispose(); }
    this.avatar = avatar; this.animator = animator;
    this.height = avatar.height;
    this.pivot.add(avatar.object);
    const again = [...this.attached, ...this.pending];
    this.attached = []; this.pending = [];
    for (const a of again) this.attach(a.obj, a.where);
  }

  update(dt: number, anim: Anim | string, speed: number, vy: number, _time?: number): void {
    this.last.anim = anim; this.last.speed = speed;
    if (!this.animator || !this.avatar) return;
    this.animator.update(dt, anim, speed, vy);
    this.pivot.position.y = this.avatar.footLift + this.animator.lift * this.avatar.scale;
    this.plantFeet(dt, anim === 'idle' || anim === 'walk' || anim === 'run');
  }

  /**
   * Keep both feet on sloping ground: the hips sink until the downhill foot reaches the ground,
   * and the uphill leg bends (two-bone IK) so its foot rests on the slope instead of inside it.
   */
  private plantFeet(dt: number, on: boolean): void {
    const k = 1 - Math.exp(-dt * 8);
    this.plant += ((on ? 1 : 0) - this.plant) * k;
    this.slope.x += (this.slopeFwd - this.slope.x) * k;
    this.slope.y += (this.slopeSide - this.slope.y) * k;
    if (this.plant < 0.01 || (Math.abs(this.slope.x) < 0.02 && Math.abs(this.slope.y) < 0.02)) return;
    const bones = this.avatar!.bones;
    this.root.updateWorldMatrix(true, false);
    const e = this.root.matrixWorld.elements;
    LEFT.set(e[0], e[1], e[2]).normalize(); UP.set(e[4], e[5], e[6]).normalize(); FWD.set(e[8], e[9], e[10]).normalize();
    this.pivot.updateWorldMatrix(false, true);
    // how far the ground is above or below the root under each foot
    const rise = [0, 0];
    ['l', 'r'].forEach((side, i) => {
      bones.get('foot_' + side)!.getWorldPosition(C);
      this.root.worldToLocal(C);
      rise[i] = THREE.MathUtils.clamp(this.slope.x * C.z + this.slope.y * C.x, -0.4, 0.4) * this.plant;
    });
    const drop = Math.max(Math.min(rise[0], rise[1], 0), -0.32);
    this.pivot.position.y += drop;
    this.pivot.updateWorldMatrix(false, true);
    TILT.setFromAxisAngle(LEFT, -Math.atan(this.slope.x) * 0.8 * this.plant).premultiply(Q.setFromAxisAngle(FWD, Math.atan(this.slope.y) * 0.8 * this.plant));
    ['l', 'r'].forEach((side, i) => {
      const thigh = bones.get('thigh_' + side)!, calf = bones.get('calf_' + side)!, foot = bones.get('foot_' + side)!;
      const lift = rise[i] - drop;
      foot.getWorldQuaternion(FOOT);
      if (lift > 0.004) {
        thigh.getWorldPosition(A); calf.getWorldPosition(B); foot.getWorldPosition(C);
        T.copy(C).addScaledVector(UP, lift);
        const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
        const d = THREE.MathUtils.clamp(A.distanceTo(T), l1 * 0.35, (l1 + l2) * 0.999);
        V1.subVectors(A, B).normalize(); V2.subVectors(C, B).normalize();
        const now = Math.acos(THREE.MathUtils.clamp(V1.dot(V2), -1, 1));
        const want = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
        N.crossVectors(V1.negate(), V2);
        if (N.lengthSq() < 1e-5) N.copy(LEFT); else N.normalize();
        rotateWorld(calf, Q.setFromAxisAngle(N, now - want));      // bend the knee until the leg is the right length
        calf.updateWorldMatrix(false, true);
        foot.getWorldPosition(C);
        V1.subVectors(C, A).normalize(); V2.subVectors(T, A).normalize();
        rotateWorld(thigh, Q.setFromUnitVectors(V1, V2));          // then swing the leg so the foot lands on the target
        thigh.updateWorldMatrix(false, true);
      }
      // the sole lies along the slope
      foot.parent!.getWorldQuaternion(PQ);
      foot.quaternion.copy(PQ.invert()).multiply(TILT).multiply(FOOT);
    });
  }

  /** Play a clip once on top of the current state (e.g. 'take', 'throw', 'eat', 'harvest'). Returns its length in seconds, 0 if unknown. */
  playOnce(name: string, speed = 1): number { return this.animator?.playOnce(name, speed) ?? 0; }

  /** Length in seconds of a clip, 0 if unknown or not loaded yet. */
  duration(name: string): number { return this.animator?.duration(name) ?? 0; }

  /** Parent an object to a bone (hand-held items, backpacks...). Survives outfit and body changes. */
  attach(obj: THREE.Object3D, where: AttachPoint): void {
    const bone = this.avatar?.bones.get(ATTACH[where]);
    if (!bone) { this.pending.push({ obj, where }); return; }
    bone.add(obj);
    this.attached.push({ obj, where });
  }

  detach(obj: THREE.Object3D): void {
    obj.removeFromParent();
    this.attached = this.attached.filter((a) => a.obj !== obj);
    this.pending = this.pending.filter((a) => a.obj !== obj);
  }
}
