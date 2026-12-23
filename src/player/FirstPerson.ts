import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { CameraRig } from './CameraRig';
import type { Player } from './Player';
import { Stride } from './Stride';

const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** what is left of `x` beyond `room` either way */
const beyond = (x: number, room: number): number => Math.sign(x) * Math.max(0, Math.abs(x) - room);

/** What the view needs from the island. `clip` is the camera boom's: the free length along a ray. */
export interface FirstPersonWorld {
  waterAt(x: number, z: number, time: number, y?: number): number;
  climbAt(x: number, z: number): number;
  clip: ((origin: THREE.Vector3, dir: THREE.Vector3, max: number) => number) | null;
}

/** Things that carry the player and turn with them aboard: the view turns along. (The ship does that by itself, see CameraRig.carry; in the balloon, at a gun and on an animal the body follows the view instead.) */
const TURNS_WITH = new Set(['vehicle', 'bike', 'boat', 'raft', 'river', 'sail', 'glide', 'surf', 'stoke', 'ferris', 'carousel', 'bumper']);
/** How much of its pitching and rolling reaches the eyes. */
const TILT: Record<string, number> = { vehicle: 0.75, bike: 0.25, horse: 0.3, boat: 0.6, raft: 0.5, river: 0.5, slide: 0.35, sail: 0.6, surf: 0.3, glide: 0.4, swing: 0.45, balloon: 0.8, helm: 0.8, gun: 0.8, footplate: 0.6, stoke: 0.4, ferris: 0.6, bumper: 0.4 };
/** Where the eyes go when a pose begins: pitch (positive looks down); `back` for lying down, where the feet are the way to look. */
const POSE_PITCH: Record<string, number> = {
  sit: 0.12, e_hug: 0.34, e_meditate: 0.4, e_belly: 0.05, e_pushup: 0.35, e_yoga: 0.05, lie: -0.12, bed: -0.12, lounge: 0.0, e_shower: 0.12, e_soak: 0.3, chair: 0.08, chairTable: 0.42, kneel: 0.55, crouch: 0.3, fishIdle: 0.16, roast: 0.2, hang: -0.25, bar: -0.12, interact: 0.2, push: 0.05, steer: 0.2, footplate: 0.02, shovel: 0.5, shovelUp: 0.5, gunner: 0.02, throw: 0, birdStand: 0.42, birdSky: -0.5,
};
/** Poses in which the neck decides how far one can look round (radians to either side). */
const NECK: Record<string, number> = { throw: 0.7, sit: 2, e_hug: 1.8, e_meditate: 1.8, e_belly: 1.1, e_pushup: 0.8, chair: 2, chairTable: 1.8, chairEat: 1.8, chairSip: 1.8, lie: 1.5, bed: 1.5, lounge: 1.5, e_soak: 1.6, kneel: 1.6, roast: 1.6, roastTurn: 1.6, hang: 1.9, bar: 2, interact: 1.4, push: 1.4, footplate: 2.4, shovel: 1.2, shovelUp: 1.2, steer: 2.2, steerL: 2.2, steerR: 2.2 };

/** On the rides one sits strapped in: nobody looks out over the back of the seat. */
const STRAPPED: Record<string, number> = { ferris: 1.6, carousel: 1.6, bumper: 1.5 };
/** How far down one can look in it, where all there is below is one's own chest. */
const DOWN: Record<string, number> = { throw: 1.0, lie: 0.75, bed: 0.75, lounge: 1.05, e_soak: 0.95, prone: 0.7, e_belly: 0.7, e_pushup: 0.7 };

/**
 * Where the hands go so that the eyes can see them. The clips are made to look right from outside, with the hands at the
 * chest, the mouth or above the head: all just out of sight for the one who does it. Each entry moves the fists as measured from the
 * eyes (left, up, forward, metres): what was at `d` comes to `at + by * d`, and never leaves the picture by its lower edge or its sides. `follow` is how much of the look they go along with; `flat` turns the hands palm down with the fingers pointing ahead, all the way (1) or in part.
 */
interface Hands { at: [number, number, number]; by: [number, number, number]; follow: number; flat?: number; /** how far empty hands close, where the clip's are too much of a claw */ curl?: number }
const AS_IS: Hands = { at: [0, 0, 0], by: [1, 1, 1], follow: 0 };
const EATING: Hands = { at: [0, -0.05, 0.21], by: [0.9, 0.42, 0.55], follow: 0.85 };
const SIPPING: Hands = { at: [0, 0.02, 0.24], by: [0.9, 0.62, 0.6], follow: 0.85 };
const DOING: Hands = { at: [0, 0.02, 0.14], by: [0.85, 0.7, 0.85], follow: 0.6 };
const FISHING: Hands = { at: [0, 0.17, 0.2], by: [0.85, 0.68, 0.95], follow: 0.4 };
const ROASTING: Hands = { at: [0, 0.06, 0.12], by: [0.9, 0.8, 1], follow: 0.2 };
const WING: Hands = { at: [0, 0.0, 0.3], by: [0.95, 0.62, 0.8], follow: 0.25 };
const STROKE: Hands = { at: [0, 0.1, 0.16], by: [0.8, 0.72, 1], follow: 0.45, curl: 0.1 };
/** Gestures made before the chest or beside the face. */
const SHOWN: Hands = { at: [0, -0.02, 0.3], by: [0.85, 0.72, 0.6], follow: 0.7 };
const BEFORE: Hands = { at: [0, 0.14, 0.32], by: [0.85, 0.72, 0.6], follow: 0.75 };
const AT_FACE: Hands = { at: [0, -0.08, 0.2], by: [1.15, 1, 0.8], follow: 0.9 };
const HANDS: Record<string, Hands> = {
  peel: EATING, bite: EATING, bite2: EATING, bite3: EATING, nibble: EATING, crack: DOING, drink: EATING, sip: SIPPING, toss: DOING, chairEat: EATING, chairSip: EATING,
  pick: DOING, harvest: { ...DOING, flat: 0.75, curl: 0.42 }, take: { at: [0, 0.1, 0.24], by: [0.75, 0.75, 0.9], follow: 0.6, flat: 0.65 }, interact: DOING, push: DOING, throw: { at: [0, 0.12, 0.44], by: [0.85, 0.45, 0.7], follow: 0.4 }, eat: EATING, wave: { at: [-0.02, -0.05, 0.44], by: [0.7, 0.6, 0.6], follow: 0.8 }, cheer: { at: [0, -0.2, 0.48], by: [0.8, 0.42, 0.6], follow: 0.9 }, goalCheer: { at: [0, -0.2, 0.48], by: [0.8, 0.42, 0.6], follow: 0.9 }, dance: { at: [0, 0.16, 0.28], by: [0.85, 0.6, 0.7], follow: 0.5 },
  fishIdle: FISHING, fishCast: FISHING, fishStrike: FISHING, fishFight: FISHING, fishShow: FISHING, fishKeep: FISHING, fishFree: FISHING, fishMiss: FISHING, roast: ROASTING, roastTurn: ROASTING,
  e_clap: SHOWN, e_beckon: SHOWN, e_thumbs: SHOWN, e_highfive: SHOWN, e_shrug: { at: [0, 0.2, 0.42], by: [0.52, 0.7, 0.5], follow: 0.7 }, e_salute: { at: [0.02, -0.05, 0.3], by: [1, 1, 0.6], follow: 0.8 }, e_facepalm: { ...AT_FACE, at: [0, 0.05, 0.2] }, e_cry: AT_FACE, e_jacks: { at: [0, -0.08, 0.42], by: [0.62, 0.5, 0.5], follow: 0.5 }, n_bow: BEFORE, e_warm: BEFORE, e_kiss: SHOWN, e_shower: { at: [0, -0.02, 0.36], by: [0.8, 0.5, 0.45], follow: 0.6 }, n_heart: BEFORE, n_vee: SHOWN, e_surprise: SHOWN, e_wade: { at: [0, 0.14, 0.12], by: [0.9, 0.95, 1], follow: 0.15 },
  kneel: { at: [0, 0.19, 0.52], by: [0.6, 0.72, 0.9], follow: 0.5 },
  glide: WING, glideOpen: WING, glideDive: WING, glideBrake: WING, glideLand: WING,
  swim: { ...STROKE, flat: 0.35 }, crawl: { ...STROKE, flat: 0.7 }, tread: { at: [0, 0.2, 0.26], by: [0.75, 0.85, 1.1], follow: 0.45, curl: 0.14, flat: 0.6 },
  flutter: { at: [0, -0.12, 0.5], by: [0.35, 0.6, 0.15], follow: 0.85, flat: 1, curl: 0.05 },
  fly: { at: [0, 0.13, 0.5], by: [0.95, 0.52, 0.3], follow: 0.55, flat: 1, curl: 0.12 },
};
/** How far the eyes keep back from what the hands hold on to. */
const AT_WHEEL: Record<string, number> = { bumper: 0.28, bellPullL: 0.06, bellPullR: 0.06, ropeRing: 0.14, cranking: 0.12, drumming: 0.08, footplate: 0.05, shovel: 0.1, shovelUp: 0.1, steer: 0.13, steerL: 0.13, steerR: 0.13, helm: 0.08, helmL: 0.08, helmR: 0.08, drive: 0.08, driveL: 0.08, driveR: 0.08, pilot: 0.06, bike: 0.06, swing: 0.1, boat: 0.14, bar: 0.34 };
/** Acrobatics (cartwheel, backflip, handstand): the head goes round or upside down, the view does not. The eyes stay over the feet and only sink and rise with the head, and the body is out of the picture until it is the right way up again. */
const STEADY = new Set<string>(['e_cartwheel', 'e_backflip', 'e_handstand', 'roll']);
/** The rope gun in the right hand: held up beside the line of sight, pointing where the eyes point. */
const GUN: [number, number, number] = [-0.17, -0.19, 0.4];
/** The lantern in the left hand: held up ahead and to the side, so that it lights the way and does not stand in it. */
const LAMP: [number, number, number] = [0.31, -0.05, 0.54];
/** The umbrella in the right hand: low enough for the pole to stay at the side of the picture; its rim shows at the top. */
const BROLLY: [number, number, number] = [-0.25, -0.29, 0.4];
/** Movements that need another look than the one before: pitch, by the name of the animation. */
const LOOK_AT: Record<string, number> = { bellPullL: 0.55, bellPullR: 0.55, drumming: 0.85, cranking: 0.8, ropeRing: -0.05, brush: -0.45, e_clap: 0.15, e_thumbs: 0.1, e_shrug: 0.15, e_warm: 0.35, e_beckon: 0.1, e_facepalm: 0.25, e_cry: 0.3, e_pant: 0.75, e_breathe: -0.15, e_dry: 0.3, e_stomp: 0.5, n_bow: 0.4, crack: 0.6, drink: 0.2, pitonDrive: 0.0, pick: -0.6, peel: 0.12 };
/** Movements whose hands are off to one side: how far the eyes turn from straight ahead (radians, positive to the left). */
const LOOK_ASIDE: Record<string, number> = { bellPullL: 0.72, bellPullR: -0.72 };

/**
 * The view through the character's own eyes. The body stays in the picture (arms, legs, whatever is held, all moving
 * as they do in third person); only the head is left out, though not out of the shadow.
 *
 * Each frame: `begin` before the player moves (mouse look, the way the body faces), `arms` once the body is in its
 * pose, and `view` instead of the camera rig's update. The rig keeps yaw and pitch in both views, so everything that
 * asks where the player looks goes on asking the rig.
 */
export class FirstPerson {
  on = false;
  /** Field of view in degrees. */
  fov = 68;
  /** Where the picture begins: the hands come close. */
  readonly near = 0.05;
  /** 0 = the picture stays still, 1 = it moves with the head as it really does. */
  motion = 0.35;
  /** Asked for with the wheel, a pinch or the key; the game stores the choice and calls `set`. */
  onToggle: (on: boolean) => void = () => {};
  /** Set by the game: what carries the player ('vehicle', 'boat', 'surf'…), '' on their own feet. */
  ride = '';
  /** Set by the game: 'ball' while a football is at the feet, 'shoot' while a shot is being aimed. The eyes go along once, when it begins. */
  task: '' | 'ball' | 'shoot' = '';
  private wasTask = '';

  private wheel = 0;
  private wheelAt = 0;
  private bodyYaw = 0;
  private faced = 0;
  private wasState = ''; private wasPose = ''; private wasAnim = '';
  private guide: { yaw: number | 'ahead' | null; pitch: number | null; t: number; rate: number } | null = null;
  private aside = 0; private working = false; private workAt = new THREE.Vector3();
  private glanced = new THREE.Vector2();     // how far a glance at the hand has turned the eyes
  private neck = new THREE.Vector3();        // where the head sits, in the body's own frame, smoothed
  private live = false;
  private rise = 0;                           // the body's height as the eyes follow it over steps
  private riseSet = false;
  private tilt = new THREE.Quaternion();
  private spun = false;
  private back = 0;                           // how far the eyes keep back from a rock face
  private posture = 0;
  private blend = 1;                          // 0 at the moment of switching, 1 when the new view has settled
  private from = new THREE.Vector3(); private fromQ = new THREE.Quaternion(); private fromFov = 0;

  constructor(private player: Player, private rig: CameraRig, private camera: THREE.PerspectiveCamera, private world: FirstPersonWorld) {}

  /** Change the view. `soft` glides over from where the camera is now. */
  set(on: boolean, soft = true): void {
    if (on === this.on) return;
    this.on = this.rig.inside = on; this.live = this.dodging = false; this.wheel = 0; this.guide = null;
    if (soft) { this.blend = 0; this.from.copy(this.camera.position).sub(this.player.pos); this.fromQ.copy(this.camera.quaternion); this.fromFov = this.camera.fov; }
    if (on) { this.wasState = ''; this.bodyYaw = this.player.yaw; if (this.free) this.faced = this.player.yaw; }
    else { this.player.look = null; if (this.rig.dist < 3.4) this.rig.dist = 3.4; this.rig.snap(); }
  }

  /** On foot, in the air, swimming or flying: the body faces the way the eyes look. */
  private get free(): boolean {
    const p = this.player;
    return !p.towed && !p.gliding && (p.state === 'ground' || p.state === 'air' || p.state === 'swim' || p.state === 'fly');
  }

  /** Sitting in or hanging from something that turns with the player aboard. */
  private get carried(): boolean { return TURNS_WITH.has(this.ride) || (this.player.gliding && !this.ride); }

  /** Turn the eyes to something ('ahead': the way the body faces, whichever way it turns meanwhile), gently; moving the mouse takes over at once. */
  turnTo(yaw: number | 'ahead' | null, pitch: number | null, rate = 6): void { this.guide = { yaw, pitch, t: 0, rate }; }

  /**
   * Before the player moves. `input` is null while a menu is open, `zoomable` false while the wheel means something else.
   */
  begin(dt: number, input: Input | null, zoomable: boolean): void {
    const rig = this.rig, p = this.player;
    if (input && zoomable && input.wheel) {
      // all the way in with the wheel is through the character's eyes; one or two notches out again is behind them
      if (performance.now() - this.wheelAt > 700) this.wheel = 0;
      this.wheelAt = performance.now();
      if (this.on ? input.wheel > 0 : input.wheel < 0 && rig.dist < 2.25) this.wheel += Math.abs(input.wheel); else this.wheel = 0;
      if (this.wheel > 1.4) { this.wheel = 0; this.onToggle(!this.on); }
    }
    if (!this.on) { p.look = null; return; }

    // ---- what turned since the last frame without the player's hand
    const pose = p.state === 'pose' ? p.posing ?? '' : '', free = this.free;
    const turned = wrap(p.yaw - this.bodyYaw);
    if (p.state !== this.wasState || pose !== this.wasPose) this.changed(pose);
    else if (free) {
      if (Math.abs(wrap(p.yaw - this.faced)) > 0.35) this.turnTo(p.yaw + Math.PI, null);        // something had the body face it (a chest, the bar): look there too
    } else if (!this.carried && (p.state === 'wall' || p.state === 'tree')) rig.yaw += turned * 0.85;          // round a trunk, along a cliff that curves
    if (p.anim !== this.wasAnim) { this.wasAnim = p.anim; const at = LOOK_AT[p.anim]; const aside = LOOK_ASIDE[p.anim]; if (at !== undefined) this.turnTo(aside === undefined ? this.guide?.yaw ?? null : p.yaw + Math.PI + aside, at, 4); }
    if (this.task !== this.wasTask) { this.wasTask = this.task; if (this.task) this.turnTo(null, this.task === 'ball' ? 0.5 : 0.1, 5); }
    this.wasState = p.state; this.wasPose = pose; this.bodyYaw = p.yaw;

    if (input) {
      const s = rig.sensitivity;
      if (Math.abs(input.lookX) + Math.abs(input.lookY) > 1.5) this.guide = null;
      rig.yaw -= input.lookX * 0.0024 * s;
      rig.pitch += input.lookY * 0.0022 * s * (rig.invertY ? -1 : 1);
    }
    // what hands are put on is glanced at, whoever puts them there (not at the wheel or the oars, nor for long when the player would rather look about)
    if (input && Math.abs(input.lookX) + Math.abs(input.lookY) > 1.5) this.aside = 1.5; else this.aside -= dt;
    const at = p.character.workingAt(D), work = at && !this.ride && this.aside <= 0 && !p.gaze && !p.touch.busy && (p.state === 'pose' || p.busy);
    if (work) this.workAt.lerp(D, this.working ? 1 - Math.exp(-dt * 4) : 1);
    this.working = work;
    if (work || (p.touch.looking && p.touch.glance && !p.gaze)) {
      if (input && Math.abs(input.lookX) + Math.abs(input.lookY) > 1.5) { p.touch.looking = false; this.glanced.set(0, 0); }
      const to = V.copy(work ? this.workAt : p.touch.look).sub(this.camera.position), flat = Math.hypot(to.x, to.z), k = 1 - Math.exp(-dt * (work ? 5 : 9));
      // (what is right under the eyes, or behind them as they bend over it, gives no way to turn: then straight ahead)
      const before = free ? flat : to.x * Math.sin(p.yaw) + to.z * Math.cos(p.yaw), there = clamp((before - 0.12) / 0.3, 0, 1);
      const a0 = beyond(wrap((there > 0 ? Math.atan2(to.x, to.z) : p.yaw) + Math.PI - rig.yaw), 0.4) * k * (there || 1);
      rig.yaw += a0; if (!free) this.glanced.x += a0;      // (on foot the body turns to it too, and stays)
      const a = beyond(clamp(Math.atan2(-to.y, flat), -0.8, 1.1) - rig.pitch, work ? 0.14 : 0.3) * k;
      rig.pitch += a; this.glanced.y += a; this.guide = null;
    } else if (this.glanced.lengthSq() > 1e-6) {      // and back to where they were
      if (input && Math.abs(input.lookX) + Math.abs(input.lookY) > 1.5) this.glanced.set(0, 0);
      const k = 1 - Math.exp(-dt * 7);
      rig.yaw -= this.glanced.x * k; rig.pitch -= this.glanced.y * k; this.glanced.multiplyScalar(1 - k);
    }
    if ((p.touch.looking && !p.touch.glance) || p.gaze) {      // the hands are on something: so are the eyes, until the player looks elsewhere
      const at = p.gaze ?? p.touch.look;
      if (input && Math.abs(input.lookX) + Math.abs(input.lookY) > 1.5) { p.touch.looking = false; p.gaze = null; }
      const to = V.copy(at).sub(this.camera.position), flat = Math.hypot(to.x, to.z), k = 1 - Math.exp(-dt * 6);
      if (flat > 0.08) rig.yaw += wrap(Math.atan2(to.x, to.z) + Math.PI - rig.yaw) * k;
      rig.pitch += (clamp(Math.atan2(-to.y, flat), -0.8, p.gaze ? 1.32 : p.touch.steep) - rig.pitch) * k;
      this.guide = null;
    }
    const g = this.guide;
    if (g) {
      g.t += dt;
      const k = 1 - Math.exp(-dt * g.rate);
      if (g.yaw !== null) rig.yaw += wrap((g.yaw === 'ahead' ? p.yaw + Math.PI : g.yaw) - rig.yaw) * k;
      if (g.pitch !== null) rig.pitch += (g.pitch - rig.pitch) * k;
      if (g.t > 4 / g.rate + 0.4) this.guide = null;
    }
    { const most = DOWN[p.anim] ?? 1.38; if (rig.pitch > most) rig.pitch = Math.max(most, Math.min(rig.pitch, 1.38) - dt * 3); if (rig.pitch < -1.45) rig.pitch = -1.45; }
    const reach = STRAPPED[this.ride] ?? (pose ? NECK[pose] : p.state === 'zip' ? 1.8 : p.state === 'tree' || p.state === 'wall' ? 2.0 : undefined);
    if (reach !== undefined && this.ride !== 'balloon' && !g) {
      const off = wrap(rig.yaw - p.yaw - Math.PI);
      if (Math.abs(off) > reach) rig.yaw -= off - Math.sign(off) * reach;
    }
    p.look = free ? wrap(rig.yaw + Math.PI) : null;
    if (free) this.faced = wrap(rig.yaw + Math.PI);
  }

  /** A new state or pose: look the way it calls for. */
  private changed(pose: string): void {
    const p = this.player, was = this.wasState, ahead = 'ahead';
    if (!was && !pose) return;
    if (p.state === 'pose') {
      if (this.ride === 'balloon' || this.ride === 'basket' || pose === 'idle' || pose === 'wave' || pose === 'dance' || pose === 'cheer') return;
      const known = pose in POSE_PITCH;
      if (was === 'pose' && !known) return;             // one movement of the same activity after another
      if (was === 'pose' && (/^(fish|steer)/.test(pose) && /^(fish|steer)/.test(this.wasPose) || /^chair/.test(pose) && /^chair./.test(this.wasPose))) return;
      this.turnTo(ahead, this.ride === 'boat' ? 0.3 : POSE_PITCH[pose] ?? null, 4.5);
    } else if (p.state === 'wall') this.turnTo(ahead, Math.min(this.rig.pitch, -0.16), 3.5);       // up the rock, not into it
    else if (p.state === 'tree') this.turnTo(ahead, Math.min(this.rig.pitch, -0.4), 4);
    else if (p.state === 'ride') this.turnTo(ahead, p.anim === 'pilot' ? 0.1 : p.anim === 'bike' ? 0.36 : 0.2, 5);       // (low enough for the hands on the wheel)
    else if (p.state === 'zip') this.turnTo(ahead, null, 6);
    else if (was === 'wall' || was === 'tree' || was === 'pose') { if (Math.abs(this.rig.pitch) > 0.3) this.turnTo(null, 0.05, 3); }
  }

  /**
   * Once the body is in its pose for this frame. The head's path is smoothed, and the whole body is hung from the result: the
   * eyes stay calm and nothing of the chest or the neck can swing into them. Then the hands come to where they can be seen.
   */
  arms(dt: number): void {
    const p = this.player, c = p.character;
    if (!this.on) return;
    if (!this.inside && !this.switching) { this.live = false; this.steady = 0; c.unseen = false; return; }      // seen from outside: as in third person
    const upright = ((p.state === 'ground' || p.state === 'air') && !p.gliding && !p.touch.busy) || p.anim === 'throw', posture = upright ? 1 : 0;
    this.posture += (posture - this.posture) * (1 - Math.exp(-dt * 8));
    if (this.posture > 0.02) c.straighten(0.8 * this.posture);
    c.root.updateWorldMatrix(true, false);
    c.neck(N); c.root.worldToLocal(N);
    const steady = STEADY.has(p.anim) || (p.anim === 'dance' && c.danceOnFloor);
    if (steady) N.set(0, clamp(N.y, 0.4 * c.height, 0.86 * c.height), 0); else if (this.steady > 0) this.steady -= dt;
    if (steady) this.steady = 0.25;
    c.unseen = this.steady > 0;
    if (!this.live) { this.neck.copy(N); this.tilt.identity(); this.back = 0; this.live = true; }
    this.stride.update(dt, p, this.rig, this.motion / 0.35);
    const before = this.neck.y;
    this.neck.lerp(N, 1 - Math.exp(-dt * (upright || p.state === 'wall' || p.state === 'tree' ? 7 : 10)));
    if (upright && this.stride.going > 0.01) this.neck.y -= (N.y - before) * (1 - Math.exp(-dt * 7)) * 0.7 * this.stride.going;      // (of the bobbing of the clip little is left: the steps have their own way of being felt)
    const m = upright ? this.motion * (1 - 0.8 * this.stride.weight) : Math.max(this.motion, 0.5);
    H.copy(this.neck).lerp(N, m);
    if (upright) { H.x += (H.x * 0.35 - H.x) * this.posture; H.z += (0.0 - H.z) * this.posture; }      // over the feet: inside the space that walls keep free
    if (this.steady > 0) { this.held.copy(H); return; }
    c.shift(V.subVectors(H, N));
    this.hands(dt);
  }

  private steady = 0; private held = new THREE.Vector3();
  private at = new THREE.Vector3(); private by = new THREE.Vector3(1, 1, 1); private follow = 0; private flat = 0; private curled = 0; private curl = 0;
  private gun = 0;
  private stride = new Stride(); private clock = 0; private hold = { curl: 0, loose: 0, weight: 0 };
  /** Set by the game: the rope gun is in the hand and ready. */
  armed = false;
  /** Set by the game: how much of the left arm the lantern has, 0 to 1. */
  lamp = 0;

  /** Set by the game: how much of the right arm the umbrella has, 0 to 1. */
  brolly = 0;

  private hands(dt: number): void {
    const p = this.player, c = p.character, rig = this.rig, m = p.touch.busy || p.towed ? AS_IS : HANDS[p.anim] ?? AS_IS, k = 1 - Math.exp(-dt * 9);
    this.at.lerp(V.fromArray(m.at), k); this.by.lerp(V.fromArray(m.by), k); this.follow += (m.follow - this.follow) * k; this.flat += ((m.flat ?? 0) - this.flat) * k;
    this.curled += ((m.curl === undefined ? 0 : 1) - this.curled) * k; if (m.curl !== undefined) this.curl += (m.curl - this.curl) * k;
    this.gun += ((this.armed && (p.state === 'ground' || p.state === 'air' || p.state === 'fly') && !/^(peel|bite|nibble|crack|drink|sip|toss)/.test(p.anim) ? 1 : 0) - this.gun) * k;
    const moved = this.at.lengthSq() + V.set(1, 1, 1).sub(this.by).lengthSq() + this.follow * this.follow;
    const stride = this.stride; this.clock += dt;
    if (moved < 1e-4 && this.gun < 0.01 && this.lamp < 0.01 && this.brolly < 0.01 && stride.weight < 0.01) return;
    const root = c.root;
    root.updateWorldMatrix(true, true);
    // flying, the body leans far forward: the hands are placed as if it did not
    if (p.state === 'fly') BODY.setFromEuler(E.set(0, p.yaw, 0, 'YXZ')); else root.getWorldQuaternion(BODY);
    c.neck(EYE);
    // the look, from the body's point of view
    const side = clamp(wrap(rig.yaw + Math.PI - p.yaw), -0.9, 0.9), down = clamp(rig.pitch, -1.1, 1.1);
    LOOK.setFromEuler(E.set(rig.pitch, wrap(rig.yaw + Math.PI - p.yaw), 0, 'YXZ'));
    EYE.add(V.set(0, c.eyes.x, c.eyes.y).applyQuaternion(LOOK).applyQuaternion(BODY));
    INV.copy(BODY).invert();
    if (moved >= 1e-4) {
      // (not for the big strokes of swimming and flying, and not when looking away from what one does)
      const seen = (p.state === 'ground' || p.state === 'pose') && !p.gliding && p.anim !== 'run' && p.anim !== 'walk' ? smooth(rig.pitch, -0.9, -0.4) * (1 - smooth(Math.abs(side), 0.3, 0.8)) : 0;
      TURN.setFromEuler(E.set((down + stride.lag.y) * this.follow, (side + stride.lag.x) * this.follow, 0, 'YXZ'));
      // nobody holds anything quite still: it goes with the breath, and a drink with every sip
      const sip = p.anim === 'sip' || p.anim === 'chairSip' || p.anim === 'drink' ? Math.sin(this.clock * 3.1) * 0.006 : 0, sway = (Math.sin(this.clock * 1.7) * 0.0035 + sip) * Math.min(1, this.follow * 1.4);
      for (const s of ['L', 'R'] as const) {
        const up = c.hand(s, V).sub(EYE).applyQuaternion(INV).y;       // (a hand that hangs at the side has nothing to do and stays there)
        V.multiply(this.by).add(this.at); V.y += sway; V.z -= sip * 1.5; V.applyQuaternion(TURN);
        if (seen > 0.01 && up > -0.68) this.intoView(V, seen * smooth(up, -0.68, -0.5));
        V.applyQuaternion(BODY).add(EYE);
        c.handAxes(s, STICK, KNUCKLES);
        STICK.applyQuaternion(INV); KNUCKLES.applyQuaternion(INV);
        if (this.flat > 0.01) { STICK.lerp(D.set(s === 'L' ? -1 : 1, 0.1, 0), this.flat).normalize(); KNUCKLES.lerp(D.set(s === 'L' ? 0.12 : -0.12, 0, 1), this.flat).normalize(); }
        STICK.applyQuaternion(TURN).applyQuaternion(BODY); KNUCKLES.applyQuaternion(TURN).applyQuaternion(BODY);
        c.reach(s, V, { stick: STICK, knuckles: KNUCKLES, idle: true });
        if (this.curled > 0.01 && !c.holds(s)) c.fingers(s, this.curl, this.curled, 0.7);
      }
    }
    // what is carried comes after the eyes when they turn
    const lag = BACK.setFromEuler(E.set(stride.lag.y, stride.lag.x, 0, 'YXZ'));
    if (stride.weight >= 0.01) {
      TURN.setFromEuler(E.set(down * 0.3, 0, 0, 'YXZ')).multiply(lag);
      for (const s of ['L', 'R'] as const) {
        const mine = 1 - (s === 'L' ? this.lamp : Math.max(this.gun, this.brolly)), w = stride.hand(s, c.gaitPhase, rig.pitch, this.clock, V, STICK, KNUCKLES, this.hold) * mine;
        if (!c.holds(s)) c.fingers(s, this.hold.curl, this.hold.weight * mine, this.hold.loose);
        if (w < 0.01) continue;
        V.applyQuaternion(TURN).applyQuaternion(BODY).add(EYE); STICK.applyQuaternion(TURN).applyQuaternion(BODY); KNUCKLES.applyQuaternion(TURN).applyQuaternion(BODY);
        c.reach(s, V, { stick: STICK, knuckles: KNUCKLES, weight: w, bend: D.set(s === 'L' ? 0.55 : -0.55, -1, -0.5).applyQuaternion(BODY), idle: true });
      }
      BACK.setFromEuler(E.set(stride.lag.y, stride.lag.x, 0, 'YXZ'));
    }
    if (this.gun >= 0.01) {
      const g = c.gaitPhase, pace = p.state === 'ground' && g === g ? Math.min(1, p.speed / 6) : 0, a = (g === g ? g : 0) * Math.PI * 2;
      V.set(GUN[0] + Math.sin(a) * 0.014 * pace, GUN[1] + Math.cos(a * 2) * 0.012 * pace - 0.02 * pace, GUN[2]).applyQuaternion(BACK).applyQuaternion(LOOK).applyQuaternion(BODY).add(EYE);
      STICK.set(0, 1, 0).applyQuaternion(LOOK).applyQuaternion(BODY); KNUCKLES.set(0.03, 0, 1).applyQuaternion(LOOK).applyQuaternion(BODY);
      c.reach('R', V, { stick: STICK, knuckles: KNUCKLES, weight: this.gun, bend: D.set(-0.6, -1, -0.3).applyQuaternion(BODY), idle: true });
    }
    if (this.brolly >= 0.01) { const g = c.gaitPhase; this.umbrella(p.state === 'ground' && g === g ? Math.min(1, p.speed / 6) : 0, (g === g ? g : 0) * Math.PI * 2, down); }
    if (this.lamp >= 0.01) {
      // it goes along with the look only in part: looking down it stays out of the way, looking up it does not climb
      const g = c.gaitPhase, pace = p.state === 'ground' && g === g ? Math.min(1, p.speed / 6) : 0, a = (g === g ? g : 0) * Math.PI * 2;
      TURN.setFromEuler(E.set(clamp(down, -0.5, 0.6) * 0.75, wrap(rig.yaw + Math.PI - p.yaw), 0, 'YXZ'));
      V.set(LAMP[0] + Math.sin(a) * 0.012 * pace, LAMP[1] + Math.cos(a * 2) * 0.012 * pace, LAMP[2]).applyQuaternion(BACK).applyQuaternion(TURN).applyQuaternion(BODY).add(EYE);
      STICK.set(-1, 0.05, 0).applyQuaternion(TURN).applyQuaternion(BODY); KNUCKLES.set(0, 0.35, 1).normalize().applyQuaternion(TURN).applyQuaternion(BODY);
      c.reach('L', V, { stick: STICK, knuckles: KNUCKLES, weight: this.lamp, bend: D.set(0.6, -1, -0.3).applyQuaternion(BODY) });
    }
  }

  /** (part of `hands`) */
  private umbrella(moving: number, a: number, down: number): void {
    const p = this.player, c = p.character;
    TURN.setFromEuler(E.set(clamp(down, -0.4, 0.5) * 0.45, clamp(wrap(this.rig.yaw + Math.PI - p.yaw), -0.7, 0.7) * 0.8, 0, 'YXZ'));
    V.set(BROLLY[0] + Math.sin(a) * 0.01 * moving, BROLLY[1] + Math.cos(a * 2) * 0.01 * moving, BROLLY[2]).applyQuaternion(BACK).applyQuaternion(TURN).applyQuaternion(BODY).add(EYE);
    STICK.copy(EYE).sub(V); STICK.y += 0.62; STICK.normalize(); KNUCKLES.set(0.35, 0, 1).applyQuaternion(TURN).applyQuaternion(BODY);
    c.reach('R', V, { stick: STICK, knuckles: KNUCKLES, weight: this.brolly, bend: D.set(-0.6, -1, -0.3).applyQuaternion(BODY), idle: true });
  }

  /** A hand (from the eyes, in the body's frame) that is just out of the picture comes to its edge: by `w` of the way. */
  private intoView(at: THREE.Vector3, w: number): void {
    D.copy(at).applyQuaternion(BACK.copy(LOOK).invert());
    const z = Math.max(D.z, 0.32), t = Math.tan(this.fov * Math.PI / 360), low = -t * z * 0.86, wide = t * this.camera.aspect * z * 0.72;
    D.set(clamp(D.x, -wide, wide), Math.max(D.y, low), z).applyQuaternion(LOOK);
    at.lerp(D, w);
  }

  /** Instead of the camera rig: put the camera at the eyes. After everything that carries the player has moved. */
  view(dt: number, time: number): void {
    const p = this.player, c = p.character, root = c.root, cam = this.camera, rig = this.rig;
    if (p.anim === 'surfAir') this.spun = true;                         // a spin off the lip is for the board, not for the eyes
    else if (this.spun) { this.spun = false; this.bodyYaw = p.yaw; this.turnTo('ahead', null, 5); }
    else if (this.carried && p.state === this.wasState) { rig.yaw += wrap(p.yaw - this.bodyYaw); this.bodyYaw = p.yaw; }       // within the same frame, or the dashboard shakes
    root.updateWorldMatrix(true, false);
    if (this.steady > 0) root.localToWorld(H.copy(this.held)); else c.neck(H);
    // steps and small bumps are taken by the knees
    const foot = p.pos.y, walking = p.state === 'ground';
    if (!walking || !this.riseSet || Math.abs(foot - this.rise) > 0.6) this.rise = foot;
    this.riseSet = walking;
    this.rise += (foot - this.rise) * (1 - Math.exp(-dt * 13));
    H.y += this.rise - foot;

    // ---- which way they look
    const tilting = this.motion > 0 ? TILT[p.gliding ? 'glide' : this.ride] ?? 0 : 0;
    E.set(-rig.pitch, rig.yaw, 0, 'YXZ');
    cam.quaternion.setFromEuler(E);
    if (tilting) {
      root.getWorldQuaternion(Q);
      E.set(0, Math.atan2(2 * (Q.x * Q.z + Q.w * Q.y), 1 - 2 * (Q.x * Q.x + Q.y * Q.y)), 0, 'YXZ');
      Q.multiply(Q2.setFromEuler(E).invert());                                 // what is left without the turn: pitching and rolling
      this.tilt.slerp(Q2.identity().slerp(Q, tilting), 1 - Math.exp(-dt * 10));
    } else this.tilt.slerp(Q2.identity(), 1 - Math.exp(-dt * 6));
    cam.quaternion.premultiply(this.tilt);
    const felt = this.stride.eyes, afoot = walking || p.state === 'air';
    if (afoot) cam.quaternion.multiply(Q.setFromEuler(E.set(-felt.nod, 0, felt.roll, 'YXZ')));

    // ---- the eyes sit in front of the neck and turn about it
    V.set(0, c.eyes.x, -c.eyes.y).applyQuaternion(cam.quaternion);
    { const bow = 0.11 * Math.max(0, Math.sin(rig.pitch)); V.x -= Math.sin(rig.yaw) * bow; V.z -= Math.cos(rig.yaw) * bow; }      // looking down, the neck bends forward, clear of the chest
    const eye = cam.position.copy(H).add(V);
    if (this.ride === 'surf' && p.anim !== 'paddle' && p.anim !== 'prone') { eye.x -= Math.sin(rig.yaw) * 0.1; eye.z -= Math.cos(rig.yaw) * 0.1; eye.y += 0.09; }       // side on to the way they look, the leading shoulder would be in it
    if (p.state === 'wall' || p.state === 'tree') {
      // a little back from the rock, so that hands and holds are in focus and nothing is cut open
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      let back = p.state === 'wall' ? 0.1 : 0.04;
      for (let i = 0; i < 6 && p.state === 'wall' && this.world.climbAt(eye.x - fx * (back - 0.1), eye.z - fz * (back - 0.1)) > eye.y - 0.1; i++) back += 0.08;
      this.back += (back - this.back) * (1 - Math.exp(-dt * (back > this.back ? 20 : 4)));
      eye.x -= fx * this.back; eye.z -= fz * this.back; eye.y += this.back * 0.35;
      if (p.state === 'tree' && p.tree) {      // looking down brings the head forward: round the trunk, not into it
        const r = p.tree.trunkAt(eye.y - p.tree.baseY, O) + 0.17, out = (O.x - eye.x) * fx + (O.z - eye.z) * fz, aside = Math.abs((eye.x - O.x) * fz - (eye.z - O.z) * fx);
        if (aside < r) { const push = Math.sqrt(r * r - aside * aside) - out; if (push > 0) { eye.x -= fx * push; eye.z -= fz * push; } }
      }
    } else if (p.state !== 'ground' && p.state !== 'air') {
      // sat or stood back from a wheel or a rope, with both hands on it in the picture; not when looking down at oneself
      const back = (AT_WHEEL[this.ride] ?? AT_WHEEL[p.anim] ?? 0) * (1 - smooth(rig.pitch, 0.3, 0.8));
      this.back += (back - this.back) * (1 - Math.exp(-dt * 6));
      if (this.back > 0.001) { V.set(0, 0, -this.back).applyQuaternion(root.getWorldQuaternion(Q)); eye.add(V); }
    }
    if (afoot) { eye.x -= Math.cos(rig.yaw) * felt.x; eye.z += Math.sin(rig.yaw) * felt.x; eye.y += felt.y; }
    this.clearOfCollar(eye, dt);
    if (p.state === 'ground' || p.state === 'air') {       // stay inside the space the body is allowed: never through a wall it leans against
      const dx = eye.x - p.pos.x, dz = eye.z - p.pos.z, d = Math.hypot(dx, dz), max = 0.29;
      if (d > max) { eye.x = p.pos.x + dx * max / d; eye.z = p.pos.z + dz * max / d; }
      if (this.world.clip) {
        O.set(p.pos.x, eye.y, p.pos.z); D.subVectors(eye, O);
        const l = D.length();
        if (l > 0.01) { const room = this.world.clip(O, D.multiplyScalar(1 / l), l + 0.1); if (room < l + 0.1) eye.copy(O).addScaledVector(D, Math.max(0, room - 0.1)); }
      }
    }
    if (p.state === 'swim' || p.towed) {
      // never half in the water: clear of it while swimming on top, right under it when diving
      const wl = this.world.waterAt(eye.x, eye.z, time, eye.y);
      if (p.dive > 0.5) eye.y = Math.min(eye.y, wl - 0.14); else eye.y = Math.max(eye.y, wl + 0.17);
    }
    this.eye.copy(eye);
  }

  /**
   * Nobody sees down their own collar: the chin is in the way. With no head in the picture there is a hole there instead, so
   * the eyes keep to where no line of sight goes into it, whatever the body lies or leans on, and never inside the chest.
   */
  private clearOfCollar(eye: THREE.Vector3, dt: number): void {
    const c = this.player.character, cam = this.camera;
    if (this.steady > 0 || !c.collar(COLLAR, UP, FRONT)) return;
    D.subVectors(eye, COLLAR);
    // over the chest rather than in it
    const high = D.dot(UP), over = 1 - smooth(high, 0.0, 0.12), room = CHEST - D.dot(FRONT);
    OUT.set(0, 0, 0);
    if (over > 0 && room > 0) { OUT.addScaledVector(FRONT, room * over); D.add(OUT); }
    if (high > 0 && this.opening(0)) {
      // the shortest way to where the opening is out of the picture: where the picture's top points, ahead, or off the chest
      let least = 0.7, best = false;
      for (let w = 0; w < 3; w++) {
        if (w === 2) V2.copy(FRONT); else V2.set(0, 1 - w, -w).applyQuaternion(cam.quaternion);
        V2.addScaledVector(UP, -V2.dot(UP));
        if (V2.lengthSq() < 0.08) continue;
        V2.normalize();
        let lo = 0, hi = 0.06;
        while (hi < least && this.opening(hi)) { lo = hi; hi += 0.06; }
        if (hi >= least) continue;
        for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2; if (this.opening(m)) lo = m; else hi = m; }
        least = hi; AWAY.copy(V2); best = true;
      }
      if (best) OUT.addScaledVector(AWAY, least);
    }
    // the way there is gone smoothly; what matters is the body's own frame, which turns with whatever carries it
    c.root.getWorldQuaternion(Q); OUT.applyQuaternion(Q2.copy(Q).invert());
    if (this.dodging) this.dodge.lerp(OUT, 1 - Math.exp(-dt * 16)); else { this.dodge.copy(OUT); this.dodging = true; }
    eye.add(OUT.copy(this.dodge).applyQuaternion(Q));
  }
  private dodge = new THREE.Vector3(); private dodging = false;

  /** Would any of the opening be in the picture from `D` (seen from its middle) moved by `s` along `V2`? */
  private opening(s: number): boolean {
    const cam = this.camera, tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * 1.03, wide = tan * cam.aspect;
    SIDE.crossVectors(UP, FRONT);
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI / 4, r = i < 8 ? HOLE : 0;
      V.set(0, 0, 0).addScaledVector(FRONT, Math.cos(a) * r).addScaledVector(SIDE, Math.sin(a) * r).sub(D).addScaledVector(V2, -s).applyQuaternion(Q.copy(cam.quaternion).invert());
      if (V.z < 0 && Math.abs(V.x) < -V.z * wide && Math.abs(V.y) < -V.z * tan) return true;
    }
    return false;
  }

  /** After either view has set the camera: glide over from the other one. */
  settle(dt: number, fov: number): void {
    const cam = this.camera;
    if (this.blend >= 1) return;
    this.blend = Math.min(1, this.blend + dt / 0.32);
    const k = smooth(this.blend, 0, 1);
    V.copy(this.from).add(this.player.pos);
    cam.position.lerpVectors(V, V2.copy(cam.position), k);
    cam.quaternion.slerpQuaternions(this.fromQ, Q.copy(cam.quaternion), k);
    cam.fov = this.fromFov + (fov - this.fromFov) * k;
    cam.updateProjectionMatrix();
  }

  /**
   * Is the picture taken from the character's own eyes? Asked once a frame, after whatever else may have moved the camera (a
   * game, a conversation, the handbook, the way from one view to the other): it goes by where the camera is and by nothing
   * else, so that everybody who looks from outside sees a whole person. `near`: another camera that may come to the eyes.
   */
  through(near: boolean): boolean {
    const c = this.player.character, at = this.camera.position;
    let eyes = (this.on || this.switching) && at.distanceTo(this.eye) < EYES;
    if (!eyes && near) { c.neck(V); V.y += 0.12; eyes = at.distanceTo(V) < EYES; }
    c.headless = eyes;
    return this.inside = eyes;
  }
  private inside = false;
  private eye = new THREE.Vector3();         // where the eyes are, whoever has the camera

  /** True while the camera glides between the two views. */
  get switching(): boolean { return this.blend < 1; }
}

const N = new THREE.Vector3(), H = new THREE.Vector3(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), O = new THREE.Vector3(), D = new THREE.Vector3();
const EYE = new THREE.Vector3(), STICK = new THREE.Vector3(), KNUCKLES = new THREE.Vector3(), BODY = new THREE.Quaternion(), INV = new THREE.Quaternion(), LOOK = new THREE.Quaternion(), BACK = new THREE.Quaternion(), TURN = new THREE.Quaternion();
const COLLAR = new THREE.Vector3(), UP = new THREE.Vector3(), FRONT = new THREE.Vector3(), AWAY = new THREE.Vector3(), OUT = new THREE.Vector3(), SIDE = new THREE.Vector3();
/** How far the opening of a collar reaches from the middle of the neck, and how far in front of the neck the eyes are clear of the chest. */
/** The camera is inside the head this near to the eyes. */
const EYES = 0.42;
const HOLE = 0.12, CHEST = 0.26;
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler();
