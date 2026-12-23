import * as THREE from 'three';
import { ANIMS, Animator, FINGERS, type Anim, type GaitStyle } from './character/Animator';
import { Avatar } from './character/Avatar';
import { loadAnims, loadBody, loadChild, preloadCharacters as preload } from './character/assets';
import { eyesOf, mouthOf, type Mood } from './character/face';
import { DANCES, FIST, fistRotation, twistAngle } from './character/poses';
import { PALM } from './character/acts';
import { looseFind, looseHat, type LooseHat } from './character/looseHat';
import { loadLook, normalizeLook, type Look } from './character/looks';

export type { Anim } from './character/Animator';
export type { Look } from './character/looks';
export { CUES } from './character/poses';

export type AttachPoint = 'handR' | 'handL' | 'head' | 'back' | 'hips';
const ATTACH: Record<AttachPoint, string> = { handR: 'hand_r', handL: 'hand_l', head: 'Head', back: 'spine_03', hips: 'pelvis' };

/** Load what the saved character needs; await this on the loading screen so the player never pops in. */
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3();
const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), UP = new THREE.Vector3(), LEFT = new THREE.Vector3(), FWD = new THREE.Vector3();
const SIDES = ['l', 'r'] as const, IDENTITY = new THREE.Quaternion();
const M4 = new THREE.Matrix4();
/** The axes of a held thing in the hand bone: its x runs against the bone's x, its y along the thumb (bone z), its z along the fingers (bone y). */
/** What each finger of a hand that holds nothing closes more or less than the others. */
const LOOSE: Record<string, number> = { index: -0.17, middle: -0.05, ring: 0.06, pinky: 0.14, thumb: 0.12 };
/** How much longer an arm may get in first person. */
const STRETCH = 1.3;
const GRIP_AXES = new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
const Q = new THREE.Quaternion(), PQ = new THREE.Quaternion(), BQ = new THREE.Quaternion(), FOOT = new THREE.Quaternion(), TILT = new THREE.Quaternion();

/** Turn a bone by a rotation given in world space. */
function rotateWorld(bone: THREE.Object3D, r: THREE.Quaternion): void {
  bone.parent!.getWorldQuaternion(PQ);
  bone.getWorldQuaternion(BQ);
  bone.quaternion.copy(PQ.invert()).multiply(r).multiply(BQ);
}

export function preloadCharacters(): Promise<void> { return preload([loadLook().body]); }

/** Whether there is anything to see of it (what a hand could hold is often an empty holder that waits for its thing). */
const shows = (o: THREE.Object3D): boolean => o.visible && ((o as THREE.Mesh).isMesh || o.children.some(shows));

/** Movements that turn the body upside down or roll it over the ground. */
/** Lying down, under the shower and in the bath nobody keeps a hat on. */
const BARE = new Set<string>(['lie', 'bed', 'lounge', 'e_shower', 'e_soak']);
const TUMBLING = new Set<string>(['dance_break', 'dance_flare', 'e_cartwheel', 'e_backflip', 'e_handstand', 'roll']);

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
  /** Cycle positions of the gait and of the climb, 0..1 (NaN until the model is loaded); used to time footstep and handhold sounds. */
  get gaitPhase(): number { return this.animator ? this.animator.gait : NaN; }
  get climbPhase(): number { return this.animator ? this.animator.climbCycle : NaN; }
  /** How high the hips are when standing. */
  hips = 0.95;
  /** Sets the climbing cycle from outside (whole cycles so far), or leaves it to run by itself (null). */
  climbAt(cycles: number | null): void { if (this.animator) this.animator.climbAt = cycles; }
  private pivot = new THREE.Group();
  private pending: { obj: THREE.Object3D; where: AttachPoint }[] = [];
  private attached: { obj: THREE.Object3D; where: AttachPoint }[] = [];
  private last: { anim: string; speed: number } = { anim: 'idle', speed: 0 };
  private generation = 0;
  private plant = 0;
  private moved: { bone: THREE.Object3D; q: THREE.Quaternion }[] = [];
  private spare: THREE.Quaternion[] = [];
  private slope = new THREE.Vector2();
  private lastYaw = 0;
  private pace = 0;
  private turning = 0;
  private bank = 0;
  private lean = 0;
  private twist = 0;
  private dip = 0;
  private dipVel = 0;
  private airFor = 0;
  /** First person: how far the hips and legs are turned away from the way the body faces (radians); the chest stays facing it. */
  heading = 0;
  /** First person: the legs walk in reverse. */
  backwards = false;
  /** Wading or creeping: how the walk looks (see Animator). */
  style: GaitStyle = '';
  /** Let the body do this by itself the next time it stands still (Moods). */
  urge(clip: string): void { this.wants = clip; }
  private wants = '';
  /** Keep still in the middle of the movement, as for a photo. The face and what the wind moves go on. */
  hold = false;
  /** In the middle of a stretch, a yawn or the like? */
  get stirring(): boolean { return !!this.animator?.stirring; }
  /** First person: the head is not drawn (its shadow is). */
  get headless(): boolean { return this.noHead; }
  set headless(on: boolean) { this.noHead = on; if (this.avatar) { this.avatar.headless = on; if (on) this.avatar.hideHeadwear(); } }
  private noHead = false;
  /** First person: leave the whole body out of the picture for now. */
  set unseen(on: boolean) { if (this.avatar) this.avatar.unseen = on; }
  /** The middle between the eyes, measured from the head joint of the upright model: metres up and forward. */
  readonly eyes = new THREE.Vector2(0.075, 0.085);
  private fallSpeed = 0;

  /** `skinSize`: resolution of the painted skin (see Avatar); left out for the player. */
  constructor(look?: Partial<Look>, private skinSize?: number) {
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
    this.ready = sameBody ? this.avatar!.applyLook(this.worn(next)) : this.build(next);
    return this.ready;
  }

  /** The hat is somewhere else for now (in the sand, on the way): the head stays bare. */
  hatOff = false;
  /** It is just leaving the head or coming down on it: the hair lies flat, as under it. */
  hatNear = false;
  /** The hat that is worn, or would be if it had not been taken off: its name, or ''. */
  get hatName(): string {
    if (this.look.hat !== 'none') return this.look.hat;
    let name = '';
    for (const a of this.attached) if (a.where === 'head') a.obj.traverse((o) => { if (o.userData.hat && o.visible) name = o.uuid; });
    return name;
  }
  /** A copy of that hat to put down somewhere (see looseHat.ts), or of the one named; null for a bare head. */
  copyHat(name = this.hatName, material?: (m: THREE.Material) => THREE.Material): LooseHat | null {
    const a = this.avatar;
    if (!a || !name) return null;
    const meshes = a.meshesOf(name);
    if (meshes.length) return looseHat(meshes, a.scale, material);
    let worn: THREE.Object3D | undefined;
    for (const at of this.attached) worn ??= at.obj.getObjectByProperty('uuid', name);
    return worn ? looseFind(worn, a.skinMesh, a.scale) : null;
  }

  /** Hats come off to lie down: a brim would go through the pillow. */
  private bare = false; private flat = false;
  /** `covered` with `pinned` comes from a hat out of a chest and goes with it; `covered` alone is a scarf, which stays on. */
  private worn(look: Look): Look {
    if (!this.bare) return look;
    return { ...look, hat: 'none', covered: this.flat || (look.covered && !look.pinned), pinned: look.pinned && this.flat };
  }
  private setBare(on: boolean): void {
    this.bare = on;
    if (this.look.hat !== 'none' || this.look.pinned) void this.avatar!.applyLook(this.worn(this.look));
    // the hats out of the chests hang on the head bone; their own visibility says whether they are worn
    for (const a of this.attached) if (a.where === 'head') a.obj.traverse((o) => { if (o.userData.hat) o.scale.setScalar((o.userData.size ??= o.scale.x) * (on ? 1e-4 : 1)); });
  }

  private async build(look: Look): Promise<void> {
    const gen = ++this.generation;
    const [asset, lib] = await Promise.all([(look.child ? loadChild : loadBody)(look.body), loadAnims()]);
    if (gen !== this.generation) return;
    const avatar = new Avatar(asset, look.body, this.skinSize);
    await avatar.applyLook(this.worn(this.look.body === look.body ? this.look : look));
    if (gen !== this.generation) { avatar.dispose(); return; }
    const animator = new Animator(avatar.object, lib, asset.meta.pelvis, asset.scene, avatar.scale);
    animator.update(0, this.last.anim, this.last.speed, 0);
    for (let i = 0; i < 20; i++) animator.update(0.05, this.last.anim, this.last.speed, 0);     // settle into the current pose before showing
    if (this.avatar) { this.pivot.remove(this.avatar.object); this.avatar.dispose(); }
    this.avatar = avatar; this.animator = animator;
    avatar.face.set(this.mood);
    this.height = avatar.height; this.hips = asset.meta.pelvis * avatar.scale;
    this.headless = this.noHead;
    { const e = eyesOf(asset.scene); this.eyes.set(e[1] * avatar.scale, e[2] * avatar.scale); }
    {
      // the lips in the head bone's own frame, from the untouched model
      const head = asset.scene.getObjectByName('Head')!, at = mouthOf(asset.scene);
      this.lips.copy(head.worldToLocal(head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(...at))));
    }
    this.pivot.add(avatar.object);
    const again = [...this.attached, ...this.pending];
    this.attached = []; this.pending = [];
    for (const a of again) this.attach(a.obj, a.where);
  }

  /** The names of all it can be asked to do. */
  get anims(): string[] { return ANIMS; }
  /** The clips of all dances. */
  get dances(): string[] { return DANCES.map((d) => d.clip); }

  update(dt: number, anim: Anim | string, speed: number, vy: number, _time?: number): void {
    this.last.anim = anim; this.last.speed = speed;
    if (!this.animator || !this.avatar) return;
    { const off = BARE.has(anim) || this.hatOff; const flat = off && this.hatNear; if (off !== this.bare || flat !== this.flat) { this.flat = flat; this.setBare(off); } }
    // take back last frame's leg corrections first: the mixer only rewrites a bone when its animated value changes,
    // so anything left on a bone that holds still would pile up frame after frame
    for (let i = this.moved.length - 1; i >= 0; i--) this.moved[i].bone.quaternion.copy(this.moved[i].q);
    this.moved.length = 0;
    for (const g of this.grown) g.bone.position.copy(g.p);
    this.grown.length = 0;
    this.animator.restless = !this.calm && !this.laden && !this.noHead && !this.attached.some((a) => a.where.startsWith('hand') && shows(a.obj));
    this.animator.hat = !!this.look.hat && this.look.hat !== 'none';
    this.animator.backwards = this.backwards; this.animator.style = this.style;
    if (this.wants) { this.animator.urge = this.wants; this.wants = ''; }
    this.animator.update(this.hold ? 0 : dt, anim, speed, vy);
    this.avatar.tumbling = this.tumbling = TUMBLING.has(anim) || (anim === 'dance' && this.animator.danceOnFloor);
    this.pivot.position.x = this.pivot.position.z = 0;
    this.pivot.position.y = this.avatar.footLift + this.animator.lift * this.avatar.scale;
    const upright = anim === 'idle' || anim === 'walk' || anim === 'run';
    this.carry(dt, anim, speed, vy, upright);
    this.plantFeet(dt, upright);
    this.clearHips(dt, upright);
    this.avatar.sway.update(dt, this.root, this.turning, anim === 'walk' || anim === 'run' ? this.animator.gait : NaN, anim === 'swim' || anim === 'crawl' || anim === 'flutter' || anim === 'tread');
    this.vee += ((anim === 'n_vee' ? 1 : 0) - this.vee) * (1 - Math.exp(-dt * 9));
    if (this.vee > 0.02) this.victory(this.vee);
    this.avatar.face.update(dt, anim, this.animator.stateTime);
  }

  /** Ask the face for an expression (smile, talk, blink…, each 0 to 1); what is left out it does by itself. */
  face(mood: Mood): void { this.mood = mood; this.avatar?.face.set(mood); }
  private mood: Mood = {};
  /** Set: stands still without stretching or looking about (in a conversation, or with something in its hands). */
  calm = false;
  /** Set: carries something that is placed in the world and not attached to the hand (the lantern). No stretching either. */
  laden = false;

  /**
   * The weight of the body in motion, on top of the clips: banking into a turn, leaning into a start and back into a stop,
   * head and shoulders leading the turn, and the knees giving on a landing.
   */
  private carry(dt: number, anim: string, speed: number, vy: number, upright: boolean): void {
    const moving = anim === 'walk' || anim === 'run';
    const yaw = this.root.rotation.y;
    const turned = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw));
    this.lastYaw = yaw;
    const rate = dt > 1e-4 ? THREE.MathUtils.clamp(turned / dt, -7, 7) : 0;
    this.turning = rate;
    const pace = moving ? speed : 0;
    this.pace += (pace - this.pace) * (1 - Math.exp(-dt * 3.5));
    const k = 1 - Math.exp(-dt * 7);
    this.bank += ((moving ? THREE.MathUtils.clamp(-rate * speed * 0.018, -0.17, 0.17) : 0) - this.bank) * k;
    this.lean += ((upright ? THREE.MathUtils.clamp((pace - this.pace) * 0.05, -0.09, 0.13) : 0) - this.lean) * k;
    this.twist += ((upright ? THREE.MathUtils.clamp(rate * 0.06, -0.38, 0.38) : 0) - this.twist) * k;
    this.pivot.rotation.set(this.lean, this.heading, this.bank);
    if (Math.abs(this.heading) > 0.01 && this.avatar) {      // legs one way, chest the other
      UP.set(0, 1, 0);
      for (const name of ['spine_01', 'spine_02', 'spine_03']) {
        const bone = this.avatar.bones.get(name);
        if (!bone) continue;
        this.touch(bone);
        rotateWorld(bone, Q.setFromAxisAngle(UP, -this.heading / 3));
        bone.updateWorldMatrix(false, false);
      }
    }

    if (Math.abs(this.twist) > 0.01 && this.avatar) {
      UP.set(0, 1, 0);
      for (const [name, share] of [['spine_02', 0.4], ['Head', 0.6]] as const) {
        const bone = this.avatar.bones.get(name);
        if (!bone) continue;
        this.touch(bone);
        rotateWorld(bone, Q.setFromAxisAngle(UP, this.twist * share));
      }
    }

    if (anim === 'jump' || anim === 'fall') { this.airFor += dt; this.fallSpeed = Math.max(0, -vy); }
    else {
      if (this.airFor > 0.2 && upright) this.dipVel += THREE.MathUtils.clamp(this.fallSpeed * 0.55, 1.2, 5);
      this.airFor = 0; this.fallSpeed = 0;
    }
    const w = 13;       // a critically damped spring: down fast, back up without a bounce
    this.dipVel += (-w * w * this.dip - 2 * w * this.dipVel) * Math.min(dt, 0.033);
    this.dip = THREE.MathUtils.clamp(this.dip + this.dipVel * Math.min(dt, 0.033), 0, 0.2);
    if (!upright) { this.dip = 0; this.dipVel = 0; }
  }

  /** Hands hanging at the sides stay outside a skirt or an apron: the arms are held a little away from the body. */
  private clearHips(dt: number, on: boolean): void {
    const avatar = this.avatar!, pelvis = avatar.bones.get('pelvis')!;
    if (!on || !avatar.girth) { this.spread[0] = this.spread[1] = 0; return; }
    this.root.updateWorldMatrix(true, false); this.pivot.updateWorldMatrix(false, true);
    const hips = this.root.worldToLocal(pelvis.getWorldPosition(A));
    SIDES.forEach((side, i) => {
      const upper = avatar.bones.get('upperarm_' + side)!, s = i ? -1 : 1;
      this.hand(i ? 'R' : 'L', C); this.root.worldToLocal(C); this.root.worldToLocal(upper.getWorldPosition(B));
      const low = THREE.MathUtils.smoothstep(hips.y + 0.06 - C.y, 0, 0.1), beside = 1 - THREE.MathUtils.smoothstep(Math.abs(C.z - hips.z), 0.12, 0.26);
      const want = THREE.MathUtils.clamp((avatar.girth + 0.045 - s * (C.x - hips.x)) / Math.max(0.3, B.y - C.y), 0, 0.35) * low * beside;
      this.spread[i] += (want - this.spread[i]) * (1 - Math.exp(-dt * 10));
      if (this.spread[i] < 0.004) return;
      this.touch(upper);
      const e = this.root.matrixWorld.elements;
      rotateWorld(upper, Q.setFromAxisAngle(FWD.set(e[8], e[9], e[10]).normalize(), s * this.spread[i]));
      upper.updateWorldMatrix(false, true);
    });
  }
  private spread = [0, 0];

  /**
   * Keep both feet on gently sloping ground: the hips sink until the downhill foot reaches the ground,
   * and the uphill knee bends (two-bone IK) so that foot rests on the slope instead of inside it.
   * Deliberately modest: small lifts only, the knee turns about its own hinge, and on ground too steep
   * to stand on (cliff edges, rock steps) it lets go and plays the plain animation.
   */
  private plantFeet(dt: number, on: boolean): void {
    const steep = Math.max(Math.abs(this.slopeFwd), Math.abs(this.slopeSide));
    const want = on ? 1 - THREE.MathUtils.smoothstep(steep, 0.7, 1.0) : 0;
    this.plant += (want - this.plant) * (1 - Math.exp(-dt * 4));
    const k = 1 - Math.exp(-dt * 5);      // slow: the ground under a walking character is noisy
    this.slope.x += (THREE.MathUtils.clamp(this.slopeFwd, -0.7, 0.7) - this.slope.x) * k;
    this.slope.y += (THREE.MathUtils.clamp(this.slopeSide, -0.7, 0.7) - this.slope.y) * k;
    const dip = on ? this.dip : 0;
    if (dip < 0.003 && (this.plant < 0.01 || (Math.abs(this.slope.x) < 0.03 && Math.abs(this.slope.y) < 0.03))) return;
    const avatar = this.avatar!, bones = avatar.bones;
    this.root.updateWorldMatrix(true, false);
    const e = this.root.matrixWorld.elements;
    LEFT.set(e[0], e[1], e[2]).normalize(); UP.set(e[4], e[5], e[6]).normalize(); FWD.set(e[8], e[9], e[10]).normalize();
    this.pivot.updateWorldMatrix(false, true);
    // how far the ground is above or below the root under each foot
    const rise = [0, 0];
    SIDES.forEach((side, i) => {
      bones.get('foot_' + side)!.getWorldPosition(C);
      this.root.worldToLocal(C);
      rise[i] = THREE.MathUtils.clamp(this.slope.x * C.z + this.slope.y * C.x, -0.22, 0.22) * this.plant;
    });
    const drop = Math.max(Math.min(rise[0], rise[1], 0), -0.2) - dip;
    this.pivot.position.y += drop;
    this.pivot.updateWorldMatrix(false, true);
    const tiltF = THREE.MathUtils.clamp(Math.atan(this.slope.x) * 0.8, -0.45, 0.45) * this.plant;
    const tiltS = THREE.MathUtils.clamp(Math.atan(this.slope.y) * 0.8, -0.3, 0.3) * this.plant;
    TILT.setFromAxisAngle(LEFT, -tiltF).premultiply(Q.setFromAxisAngle(FWD, tiltS));
    SIDES.forEach((side, i) => {
      const thigh = bones.get('thigh_' + side)!, calf = bones.get('calf_' + side)!, foot = bones.get('foot_' + side)!;
      const lift = Math.min(rise[i] - drop, 0.3);
      for (const bone of [thigh, calf, foot]) this.touch(bone);
      foot.getWorldQuaternion(FOOT);
      if (lift > 0.004) {
        thigh.getWorldPosition(A); calf.getWorldPosition(B); foot.getWorldPosition(C);
        T.copy(C).addScaledVector(UP, lift);
        const l1 = A.distanceTo(B), l2 = B.distanceTo(C), reach = l1 + l2;
        const d = THREE.MathUtils.clamp(A.distanceTo(T), reach * 0.55, reach * 0.999);
        V1.subVectors(A, B).normalize(); V2.subVectors(C, B).normalize();
        const now = Math.acos(THREE.MathUtils.clamp(V1.dot(V2), -1, 1));
        const need = Math.acos(THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
        if (need < now) {
          // bend the knee about its own hinge until the leg is short enough
          calf.getWorldQuaternion(BQ);
          N.copy(avatar.kneeAxis[i]).applyQuaternion(BQ).normalize();
          rotateWorld(calf, Q.setFromAxisAngle(N, now - need));
          calf.updateWorldMatrix(false, true);
          foot.getWorldPosition(C);
          // then swing the thigh a little so the foot comes back over its target
          V1.subVectors(C, A).normalize(); V2.subVectors(T, A).normalize();
          Q.setFromUnitVectors(V1, V2);
          const swing = 2 * Math.acos(Math.min(1, Math.abs(Q.w)));
          if (swing > 0.5) Q.slerp(IDENTITY, 1 - 0.5 / swing);
          rotateWorld(thigh, Q);
          thigh.updateWorldMatrix(false, true);
        }
      }
      // the sole lies along the slope
      foot.parent!.getWorldQuaternion(PQ);
      foot.quaternion.copy(PQ.invert()).multiply(TILT).multiply(FOOT);
    });
  }

  /** Size of the model against its own units: what is keyed at 1 in a clip is this many metres. */
  get scale(): number { return this.avatar?.scale ?? 0.94; }

  /** Remember a bone's animated rotation before changing it, so that the next frame starts from it again. */
  private touch(bone: THREE.Object3D): void {
    this.moved.push({ bone, q: (this.spare[this.moved.length] ??= new THREE.Quaternion()).copy(bone.quaternion) });
  }

  /** Where the head sits on the neck, in world space; false while the model loads. */
  neck(out: THREE.Vector3): boolean {
    const head = this.avatar?.bones.get('Head');
    if (!head) { this.root.localToWorld(out.set(0, 0.87 * this.height, 0)); return false; }
    head.updateWorldMatrix(true, false);
    out.setFromMatrixPosition(head.matrixWorld);
    return true;
  }

  /** The opening of the collar: its middle, the way out of it along the neck, and the way the chest faces, in world space. */
  collar(at: THREE.Vector3, up: THREE.Vector3, front: THREE.Vector3): boolean {
    const b = this.avatar?.bones, neck = b?.get('neck_01'), chest = b?.get('spine_03'), l = b?.get('upperarm_l'), r = b?.get('upperarm_r');
    if (!neck || !chest || !l || !r) return false;
    neck.updateWorldMatrix(true, false); l.updateWorldMatrix(true, false); r.updateWorldMatrix(true, false);
    at.setFromMatrixPosition(neck.matrixWorld);
    up.copy(at).sub(A.setFromMatrixPosition(chest.matrixWorld)).normalize();
    front.setFromMatrixPosition(l.matrixWorld).sub(A.setFromMatrixPosition(r.matrixWorld)).cross(up).normalize();
    return true;
  }

  /** First person: move the whole body by this much in its own frame (left, up, forward), so that it hangs from where the eyes are. After `update`. */
  shift(d: THREE.Vector3): void { this.pivot.position.add(d); }

  /** First person: take this share of the forward lean out of the back, so that the chest is not in front of the eyes. After `update`. */
  straighten(share: number): void {
    const b = this.avatar?.bones, pelvis = b?.get('pelvis'), spine = b?.get('spine_01'), neck = b?.get('neck_01');
    if (!pelvis || !spine || !neck) return;
    neck.updateWorldMatrix(true, false);
    this.root.worldToLocal(A.setFromMatrixPosition(pelvis.matrixWorld)); this.root.worldToLocal(B.setFromMatrixPosition(neck.matrixWorld));
    const lean = Math.atan2(B.z - A.z, B.y - A.y);
    LEFT.set(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(Q));
    this.touch(spine);
    rotateWorld(spine, Q.setFromAxisAngle(LEFT, -lean * share));
  }

  /**
   * Turn neck and head by this much on top of the frame's animation (radians: to the left, and up), after `update`. For
   * somebody who looks at something in particular: a camera, say.
   */
  turnHead(yaw: number, pitch = 0): void {
    const b = this.avatar?.bones, neck = b?.get('neck_01'), head = b?.get('Head');
    if (!neck || !head) return;
    const e = this.root.matrixWorld.elements;
    for (const [bone, share] of [[neck, 0.4], [head, 0.6]] as const) {
      this.touch(bone);
      LEFT.set(e[0], e[1], e[2]).normalize();
      rotateWorld(bone, Q.setFromAxisAngle(UP.set(0, 1, 0), yaw * share).multiply(BQ.setFromAxisAngle(LEFT, -pitch * share)));
      bone.updateWorldMatrix(false, true);
    }
  }

  /** Where the lips are, in world space. Falls back to a point in front of the head while the model loads. */
  mouth(out: THREE.Vector3): THREE.Vector3 {
    const head = this.avatar?.bones.get('Head');
    if (!head) return this.root.localToWorld(out.set(0, 0.9 * this.height, 0.1));
    head.updateWorldMatrix(true, false);
    return out.copy(this.lips).applyMatrix4(head.matrixWorld);
  }
  private lips = new THREE.Vector3();

  /** The middle of a closed fist (or, with `palm`, the skin of the open palm) in world space. */
  hand(side: 'L' | 'R', out: THREE.Vector3, palm = false): THREE.Vector3 {
    const bone = this.avatar?.bones.get(side === 'L' ? 'hand_l' : 'hand_r'), at = palm ? PALM : FIST;
    if (!bone) return this.root.localToWorld(out.set(side === 'L' ? 0.25 : -0.25, 0.8, 0.2));
    bone.updateWorldMatrix(true, false);
    return out.set((side === 'L' ? 1 : -1) * at.off, at.along, 0).applyMatrix4(bone.matrixWorld);
  }

  /** Where an arm begins, in world space. */
  shoulder(side: 'L' | 'R', out: THREE.Vector3): THREE.Vector3 {
    const bone = this.avatar?.bones.get(side === 'L' ? 'upperarm_l' : 'upperarm_r');
    if (!bone) return this.root.localToWorld(out.set(side === 'L' ? 0.18 : -0.18, 0.8 * this.height, 0));
    bone.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(bone.matrixWorld);
  }

  /** Which way a stick held in the fist points (`thumb`) and the way the fingers run, in world space. */
  handAxes(side: 'L' | 'R', thumb: THREE.Vector3, fingers: THREE.Vector3): void {
    const bone = this.avatar?.bones.get(side === 'L' ? 'hand_l' : 'hand_r');
    if (!bone) { thumb.set(0, 1, 0); fingers.set(0, 0, 1); return; }
    bone.getWorldQuaternion(Q);
    thumb.set(0, 0, 1).applyQuaternion(Q); fingers.set(0, 1, 0).applyQuaternion(Q);
  }

  /**
   * Put an object into a fist at its real size. The object's origin is the middle of its grip, its +Y points out of the
   * thumb side of the fist and its +Z the way the knuckles face; `shift` moves it in those axes (metres).
   */
  grip(obj: THREE.Object3D, where: 'handR' | 'handL', shift?: THREE.Vector3): void {
    this.detach(obj);
    this.attach(obj, where);
    const s = obj.parent ? obj.parent.getWorldScale(V1).x : 1, k = 1 / (s || 1);
    obj.scale.setScalar(k);
    // the object's axes in the bone: x across the palm, y the thumb, z the fingers
    obj.quaternion.setFromRotationMatrix(GRIP_AXES);
    obj.position.set((where === 'handL' ? 1 : -1) * FIST.off, FIST.along, 0);
    if (shift) obj.position.add(V2.copy(shift).multiplyScalar(k).applyQuaternion(obj.quaternion));
  }

  /**
   * Bring a hand to something, on top of this frame's animation: call it after `update`, every frame it should hold.
   * `at` is the middle of the fist in world space (the skin of the palm with `palm`); `stick` and `knuckles` turn the hand (the way a
   * stick in the fist points, and the way the knuckles face), left out it keeps the animation's turn; `weight` fades it.
   * In first person the eyes follow what the hands are at, unless it is `idle`.
   */
  reach(side: 'L' | 'R', at: THREE.Vector3, o: { stick?: THREE.Vector3; knuckles?: THREE.Vector3; palm?: boolean; weight?: number; bend?: THREE.Vector3; idle?: boolean } = {}): void {
    const b = this.avatar?.bones, s = side.toLowerCase(), w = o.weight ?? 1;
    if (!b || w <= 0.001) return;
    const upper = b.get('upperarm_' + s)!, lower = b.get('lowerarm_' + s)!, hand = b.get('hand_' + s)!, grip = o.palm ? PALM : FIST;
    hand.updateWorldMatrix(true, false);
    for (const bone of [upper, lower, hand]) this.touch(bone);
    hand.getWorldQuaternion(FOOT);
    if (o.stick && o.knuckles) FOOT.slerp(fistRotation(o.stick, o.knuckles, TILT), w);
    hand.getWorldPosition(C);
    const scale = this.avatar!.scale;
    T.set((side === 'L' ? 1 : -1) * grip.off, grip.along, 0).multiplyScalar(-scale).applyQuaternion(FOOT).add(at);
    T.lerpVectors(C, T, w);
    this.lengthen(side, T);
    if (w > 0.5 && !o.idle) { this.work[side].at.copy(T); this.work[side].left = 2; }
    this.bendTo(upper, lower, hand, T, o.bend);
    // the forearm takes half of the hand's turn, so the wrist is not wrung
    lower.getWorldPosition(B); hand.getWorldPosition(C); hand.getWorldQuaternion(BQ);
    N.subVectors(C, B).normalize();
    const turn = twistAngle(Q.copy(FOOT).multiply(BQ.invert()), N);
    rotateWorld(lower, Q.setFromAxisAngle(N, turn * 0.5));
    lower.updateWorldMatrix(false, true);
    hand.parent!.getWorldQuaternion(PQ);
    hand.quaternion.copy(PQ.invert()).multiply(FOOT);
    hand.updateWorldMatrix(false, true);
  }

  /** Whether there is something to see in that hand. */
  holds(side: 'L' | 'R'): boolean { return this.attached.some((a) => a.where === (side === 'L' ? 'handL' : 'handR') && shows(a.obj)); }

  /**
   * Close a hand: 0 flat, 1 round a stick, 2 a clenched fist, on top of this frame's animation. `loose` closes it the way an empty hand hangs: the little finger the
   * most, the index finger the least, and the thumb beside them.
   */
  fingers(side: 'L' | 'R', curl: number, weight = 1, loose = 0): void {
    const b = this.avatar?.bones, end = side === 'L' ? '_l' : '_r';
    if (!b) return;
    for (const [name, [flat, shut, tight]] of FINGERS) {
      const bone = name.endsWith(end) ? b.get(name) : undefined;
      if (!bone) continue;
      const k = loose ? THREE.MathUtils.clamp(curl + (LOOSE[name.slice(0, name.indexOf('_'))] ?? 0) * loose, 0, 2) : curl;
      this.touch(bone); bone.quaternion.slerp(k > 1 ? Q.copy(shut).slerp(tight, k - 1) : Q.copy(flat).slerp(shut, k), weight);
    }
  }

  /**
   * Put the tip of one finger on a point in the world, on top of everything else (call it after `reach`): the two outer joints bend until
   * the finger is as long as the way there, then the knuckle turns it that way. A point too far off is only pointed at.
   */
  fingerTo(side: 'L' | 'R', finger: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky', at: THREE.Vector3, weight = 1): void {
    const b = this.avatar?.bones, end = side === 'L' ? '_l' : '_r', one = b?.get(finger + '_01' + end), two = b?.get(finger + '_02' + end), three = b?.get(finger + '_03' + end), tip = b?.get(finger + '_04_leaf' + end);
    if (!one || !two || !three || !tip || weight <= 0.001) return;
    const f1 = FINGERS.get(one.name), f2 = FINGERS.get(two.name), f3 = FINGERS.get(three.name);
    if (!f1 || !f2 || !f3) return;
    one.parent!.updateWorldMatrix(true, false);
    const to = V1.copy(at).applyMatrix4(M4.copy(one.parent!.matrixWorld).invert()).sub(one.position), far = to.length();
    const bent = (k: number) => {          // the tip as seen from the knuckle, with the outer joints bent this much: 0 straight, 1 as round a stick, up to 1.5
      const turn = (q: THREE.Quaternion, f: [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion]) => (k > 1 ? q.copy(f[1]).slerp(f[2], k - 1) : q.copy(f[0]).slerp(f[1], k));
      return V2.copy(tip.position).applyQuaternion(turn(Q, f3)).add(three.position).applyQuaternion(turn(BQ, f2)).add(two.position);
    };
    let lo = 0.04, hi = 1.5;
    for (let i = 0; i < 9; i++) { const k = (lo + hi) / 2; if (bent(k).length() > far) lo = k; else hi = k; }
    const tipAt = bent((lo + hi) / 2);          // (Q and BQ now hold the turns of the two outer joints)
    for (const bone of [one, two, three]) this.touch(bone);
    two.quaternion.slerp(BQ, weight); three.quaternion.slerp(Q, weight);
    FOOT.copy(f1[0]).slerp(f1[1], Math.min(1, lo * 0.7));
    tipAt.applyQuaternion(FOOT).normalize();
    TILT.setFromUnitVectors(tipAt, to.normalize()).multiply(FOOT);
    one.quaternion.slerp(TILT, weight);
    one.updateWorldMatrix(false, true);
  }
  /** Where a finger grows out of the hand, as seen from the hand bone (metres): out of the palm, along the fingers, towards the thumb. The bodies differ by up to 3 cm. */
  knuckle(side: 'L' | 'R', finger: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky', out: THREE.Vector3): THREE.Vector3 {
    const one = this.avatar?.bones.get(`${finger}_01${side === 'L' ? '_l' : '_r'}`);
    if (!one) return out.set(0.007, 0.1, 0);
    out.copy(one.position).multiplyScalar(this.scale);
    if (side === 'R') out.x = -out.x;
    return out;
  }
  /** Where the tip of a finger is, in world space. */
  fingertip(side: 'L' | 'R', finger: string, out: THREE.Vector3): THREE.Vector3 { return this.bonePoint(`${finger}_04_leaf${side === 'L' ? '_l' : '_r'}`, out); }

  private vee = 0;
  /** Two fingers up and apart, the others folded with the thumb over them: the clips only know a hand that opens and closes as a whole. */
  private victory(weight: number): void {
    const b = this.avatar?.bones;
    if (!b) return;
    for (const [name, [flat, shut]] of FINGERS) {
      const bone = name.endsWith('_r') ? b.get(name) : undefined;
      if (!bone) continue;
      this.touch(bone);
      bone.quaternion.slerp(Q.copy(flat).slerp(shut, /^(index|middle)/.test(name) ? 0 : name.startsWith('thumb') ? 0.85 : 0.97), weight);
    }
    const index = b.get('index_01_r'), middle = b.get('middle_01_r');
    if (!index || !middle) return;
    this.root.updateWorldMatrix(true, false); this.pivot.updateWorldMatrix(false, true);
    this.handAxes('R', V1, V2);
    N.crossVectors(V2, V1).normalize();          // out of the hand: turning about it moves a finger from the little finger's side to the thumb's
    rotateWorld(index, Q.setFromAxisAngle(N, 0.2 * weight)); rotateWorld(middle, Q.setFromAxisAngle(N, -0.14 * weight));
  }

  /**
   * First person: let an arm grow a little (up to a third) when what it reaches for is too far, instead of bringing the eyes
   * down on top of it. From the inside nobody can tell; from outside it would show, so it does nothing there.
   */
  private lengthen(side: 'L' | 'R', at: THREE.Vector3): void {
    if (!this.noHead) return;
    const b = this.avatar?.bones, s = side.toLowerCase(), upper = b?.get('upperarm_' + s), lower = b?.get('lowerarm_' + s), hand = b?.get('hand_' + s);
    if (!upper || !lower || !hand) return;
    hand.updateWorldMatrix(true, false);
    upper.getWorldPosition(A); lower.getWorldPosition(B); hand.getWorldPosition(C);
    const k = THREE.MathUtils.clamp(A.distanceTo(at) / ((A.distanceTo(B) + B.distanceTo(C)) * 0.97), 1, STRETCH);
    if (k < 1.001) return;
    for (const bone of [lower, hand]) { this.grown.push({ bone, p: bone.position.clone() }); bone.position.multiplyScalar(k); }
    lower.updateWorldMatrix(false, true);
  }
  private work = { L: { at: new THREE.Vector3(), left: 0 }, R: { at: new THREE.Vector3(), left: 0 } };
  /** Where the hands are at work on something, between the two if both are; false when they are not. Asked once a frame. */
  workingAt(out: THREE.Vector3): boolean {
    let n = 0; out.set(0, 0, 0);
    for (const h of [this.work.L, this.work.R]) if (h.left > 0) { h.left--; n++; out.add(h.at); }
    if (n) out.divideScalar(n);
    return n > 0;
  }
  private grown: { bone: THREE.Object3D; p: THREE.Vector3 }[] = [];

  /** How far the back has to bow (radians, from `least` to `most`) for the palm of this arm to get to `at`. */
  bowFor(side: 'L' | 'R', at: THREE.Vector3, least: number, most: number): number {
    const b = this.avatar?.bones, s = side.toLowerCase();
    const spine = b?.get('spine_01'), upper = b?.get('upperarm_' + s), lower = b?.get('lowerarm_' + s), hand = b?.get('hand_' + s);
    if (!spine || !upper || !lower || !hand) return 0;
    hand.updateWorldMatrix(true, false);
    upper.getWorldPosition(A); lower.getWorldPosition(B); hand.getWorldPosition(C);
    const long = (A.distanceTo(B) + B.distanceTo(C)) * (this.noHead ? STRETCH : 1) + 0.03;
    spine.getWorldPosition(N); A.sub(N); B.copy(at).sub(N);
    LEFT.set(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(Q));
    for (let a = least; a < most; a += 0.06) if (C.copy(A).applyAxisAngle(LEFT, a).distanceTo(B) < long) return a;
    return most;
  }

  /** Bow the back forward, on top of this frame's animation; the head stays up half as much. */
  bow(angle: number): void {
    const b = this.avatar?.bones, spine = b?.get('spine_01'), chest = b?.get('spine_02'), head = b?.get('Head');
    if (!spine || !chest || !head) return;
    LEFT.set(1, 0, 0).applyQuaternion(this.root.getWorldQuaternion(Q));
    for (const [bone, k] of [[spine, 0.7], [chest, 0.3], [head, -0.4]] as const) { bone.updateWorldMatrix(true, false); this.touch(bone); rotateWorld(bone, Q.setFromAxisAngle(LEFT, angle * k)); bone.updateWorldMatrix(false, true); }
  }

  /** Where the ankle is, and the ball of the foot, in world space. */
  ankle(side: 'L' | 'R', out: THREE.Vector3): THREE.Vector3 { return this.bonePoint(side === 'L' ? 'foot_l' : 'foot_r', out); }
  ball(side: 'L' | 'R', out: THREE.Vector3): THREE.Vector3 { return this.bonePoint(side === 'L' ? 'ball_l' : 'ball_r', out); }
  private bonePoint(name: string, out: THREE.Vector3): THREE.Vector3 {
    const bone = this.avatar?.bones.get(name);
    return bone ? bone.getWorldPosition(out) : out.copy(this.root.position);
  }

  /** Put a foot somewhere: `at` is the ankle in world space, `toe` the way the foot points and `up` the way its top faces (left out: it keeps its turn). Call after `update`. */
  reachFoot(side: 'L' | 'R', at: THREE.Vector3, toe?: THREE.Vector3, up?: THREE.Vector3, weight = 1, bend?: THREE.Vector3): void {
    const a = this.avatar, b = a?.bones, s = side.toLowerCase();
    if (!a || !b || weight <= 0.001) return;
    const thigh = b.get('thigh_' + s)!, calf = b.get('calf_' + s)!, foot = b.get('foot_' + s)!;
    foot.updateWorldMatrix(true, false);
    for (const bone of [thigh, calf, foot]) this.touch(bone);
    foot.getWorldQuaternion(FOOT);
    // the foot's rest axes (toe forward, top up) onto the ones asked for
    if (toe && up) {
      V1.copy(toe).addScaledVector(up, -toe.dot(up)).normalize(); V2.crossVectors(up, V1);
      TILT.setFromRotationMatrix(M4.makeBasis(V2, up, V1)).multiply(a.footRest[side === 'L' ? 0 : 1]);
      FOOT.slerp(TILT, weight);
    }
    foot.getWorldPosition(C);
    T.lerpVectors(C, at, weight);
    this.bendTo(thigh, calf, foot, T, bend);
    foot.parent!.getWorldQuaternion(PQ);
    foot.quaternion.copy(PQ.invert()).multiply(FOOT);
    foot.updateWorldMatrix(false, true);
  }

  /** Two-bone IK: turn `a` and `b` so that `c` lands on `to`, the joint between them pointing along `bend` (default: where it points now). */
  private bendTo(a: THREE.Object3D, b: THREE.Object3D, c: THREE.Object3D, to: THREE.Vector3, bend?: THREE.Vector3): void {
    a.getWorldPosition(A); b.getWorldPosition(B); c.getWorldPosition(C);
    const l1 = A.distanceTo(B), l2 = B.distanceTo(C);
    UP.subVectors(to, A);
    const d = THREE.MathUtils.clamp(UP.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
    UP.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    if (bend) V1.copy(bend); else V1.subVectors(B, A);
    V1.addScaledVector(UP, -V1.dot(UP));
    if (V1.lengthSq() < 1e-6) V1.set(0, -1, 0).addScaledVector(UP, UP.y);
    N.copy(A).addScaledVector(UP, x).addScaledVector(V1.normalize(), h);       // where the elbow or knee goes
    LEFT.copy(A).addScaledVector(UP, d);
    rotateWorld(a, Q.setFromUnitVectors(V1.subVectors(B, A).normalize(), V2.subVectors(N, A).normalize()));
    a.updateWorldMatrix(false, true);
    b.getWorldPosition(B); c.getWorldPosition(C);
    rotateWorld(b, Q.setFromUnitVectors(V1.subVectors(C, B).normalize(), V2.subVectors(LEFT, B).normalize()));
    b.updateWorldMatrix(false, true);
  }

  /** Play a clip once on top of the current state (e.g. 'take', 'throw', 'eat', 'harvest'). Returns its length in seconds, 0 if unknown. */
  playOnce(name: string, speed = 1): number { return this.animator?.playOnce(name, speed) ?? 0; }

  /** Switch to the next dance; returns its name. The 'dance' animation plays whichever is current. */
  nextDance(): string { return this.animator?.nextDance() ?? ''; }
  /** Name of the dance that 'dance' plays now. */
  get danceName(): string { return this.animator?.danceName ?? ''; }
  get danceClip(): string { return this.animator?.danceClip ?? ''; }
  /** Where the dance is in its beat (see Animator). */
  get danceBeat(): { at: number; round: number } | null { return this.animator?.danceBeat ?? null; }
  /** Upside down or on the ground, or about to be. */
  tumbling = false;
  /** The current dance goes down on the hands and the back. */
  get danceOnFloor(): boolean { return !!this.animator?.danceOnFloor; }
  /** Choose the dance (a clip of DANCES in poses.ts); returns its name. */
  setDance(clip: string): string { return this.animator?.setDance(clip) ?? ''; }

  /** Seconds the character needs to stand up from a pose ('sit', 'lie') before it can walk off; 0 for the others. */
  exitTime(anim: Anim | string): number { return this.animator?.exitTime(anim) ?? 0; }

  /** Length in seconds of a clip, 0 if unknown or not loaded yet. */
  duration(name: string): number { return this.animator?.duration(name) ?? 0; }

  /** The dressed model with its skeleton, once it has loaded. */
  get model(): THREE.Object3D | null { return this.avatar?.object ?? null; }
  bone(name: string): THREE.Bone | null { return this.avatar?.bones.get(name) ?? null; }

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
