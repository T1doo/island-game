import { STEP, Touch } from './Touch';
import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { World } from '../world/World';
import { Character, CUES, type Anim } from './Character';
import { ROLL } from './character/emotes';
import { Grasp, type Rungs } from './character/grasp';
import { Facade } from './Facade';

const GRAVITY = 22;
const JUMP_V = 7.4;
const SNEAK = 1.8;
const WALK = 4.6, SPRINT = 8.0, SWIM = 2.7, SWIM_FAST = 4.3;
const CLIMB = 2.1;            // metres per second along a rock face
const SCALE = 3.0;            // metres per second straight up the side of a boulder
const LUNGE = 0.38;           // seconds a push up the rock (the jump key while climbing) lasts; it covers about 1.6 m
const REACH = 0.6;            // a climber steps onto rock that stands no higher than this above the feet
const RADIUS = 0.3;
/** Where a climber touches the rock: [sideways metres, fraction of body height] for feet, knees, hips, chest, hands, head. */
const BODY = [-0.42, 0.12, 0.42, 0.12, -0.5, 0.35, 0.5, 0.35, 0, 0.55, 0, 0.78, -0.4, 1.0, 0.4, 1.0, 0, 1.05];
/** Terrain steeper than this (see World.steepAt) cannot be walked, only climbed. About 44 degrees. */
export const STEEP_ENTER = 0.72, STEEP_EXIT = 0.78;
const TREE_CLIMB = 1.6;
/** How far the body hangs from the front of a ladder: the hands and the balls of the feet of the climbing pose come this far forwards. */
const LADDER = 0.27;

export type MoveState = 'ground' | 'air' | 'swim' | 'wall' | 'tree' | 'pose' | 'zip' | 'fly' | 'ride';
const ZIP_SPEED = 24, FLY = 14, FLY_FAST = 32;

/** Something with a trunk that can be climbed. */
export interface Climbable {
  /** Ground height at the foot of the trunk. */
  baseY: number;
  /** Highest point the player's feet can reach above baseY. */
  top: number;
  /** how high the feet get in first person, where the eyes should stay under the leaves */
  readonly below?: number;
  /** Writes the trunk centre at `h` metres above the base into `out` and returns the trunk radius there. */
  trunkAt(h: number, out: THREE.Vector3): number;
  /** A ladder: the climber stays on this side (angle in the XZ plane, 0 = +X) instead of moving round the trunk. */
  fixed?: number;
  /** A ladder's rungs, so that hands and feet find them. */
  rungs?: Rungs;
  /** Where the climber steps off at the top (a landing). Without it the top is a dead end, as on a tree. */
  exit?: { x: number; y: number; z: number };
  /** Climbing speed in metres per second (default: tree speed). */
  speed?: number;
}

export interface PoseOptions {
  x?: number; z?: number; y?: number; yaw?: number;
  /** Seconds until the pose ends by itself (0 = until the player moves). */
  duration?: number;
  /** How much the body follows the slope of the ground: 1 for lying down, 0 on furniture. */
  align?: number;
  /** Carried by something (a boat, a swing, a balloon): the keys do not end the pose; whoever started it calls `endPose`. */
  lock?: boolean;
}

export class Player {
  readonly character = new Character();
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = Math.PI;
  state: MoveState = 'ground';
  anim: Anim = 'idle';
  dive = 0;                // metres below the surface while swimming
  /** Something small before one's feet worth watching: in first person the eyes stay on it until the player looks elsewhere. Whoever sets it clears it. */
  gaze: THREE.Vector3 | null = null;
  /** The camera's pitch (positive = looking down), set by the game: under water the swimmer goes where the camera looks. */
  lookPitch = 0;
  /**
   * First person: the way the eyes look (0 = +Z). On foot, in the air, swimming and flying the body faces it whatever way it
   * moves; the legs step sideways and backwards. Null in third person, where the body turns to where it is going.
   */
  look: number | null = null;
  private feet = 0;             // first person: the way the feet point
  private stepping = false;     // …and whether they are being moved round to follow the look
  /** Set by the game when the air has run out: the swimmer heads for the surface whatever the keys say. */
  surfacing = false;
  /** Held on to a sea animal: where the feet are, which way the body points, and how fast it goes. Set every frame by sea/Rides. */
  towed: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; vx: number; vy: number; vz: number } | null = null;
  private diveVel = 0;
  /** metres per second the swimmer is rising (negative: going down) */
  swimRise = 0;
  private swimFlat = 1;        // share of the swimming speed that goes forwards rather than up or down
  speed = 0;
  /** Grab steep rock and climb it as soon as the player walks onto it (settings). When off, E grabs. */
  autoClimb = true;
  /** True while the player slides down a face that is too steep to stand on. */
  sliding = false;
  /** True when a climbable rock face is right in front of the player. */
  steepAhead = false;
  private grabbed = false;
  /** Seconds the player has been walking into a rock that is too high to step on. */
  private pushTime = 0;
  /** Stay in the climbing state this long after last holding a boulder (its side is not terrain, so nothing else says "steep"). */
  private rockHold = 0;
  private readonly grasp = new Grasp();
  private lunge = 0;            // time left of a push up the rock or trunk
  private lungeWait = 0;
  private held = false;         // this frame the climber is going up the side of a rock instead of forwards
  private hanging = false;      // holding on part of the way up such a side
  private flatTime = 0;
  /** While true (menus open) keyboard input is ignored. */
  frozen = false;
  tree: Climbable | null = null;
  treeH = 0;
  private treeAng = 0;
  private treeDir = 0;
  /** How far the ladder in hand leans, as an angle: the climber leans with it. */
  private ladderLean(t: Climbable): number {
    if (t.fixed === undefined) return 0;
    const h = Math.min(this.treeH, t.top - 0.8);
    t.trunkAt(h, this.tmp);
    const x = this.tmp.x, z = this.tmp.z;
    t.trunkAt(h + 1, this.tmp);
    const lean = Math.atan(-(this.tmp.x - x) * Math.cos(this.treeAng) - (this.tmp.z - z) * Math.sin(this.treeAng));
    return THREE.MathUtils.clamp(lean, -0.2, 0.8);
  }
  /** Climbing over the edge at the top of a ladder: up past the edge first, then in over it (`t` runs 0 to 1, backwards on the way down). */
  private over: { t: number; dir: 1 | -1; x: number; y: number; z: number } | null = null;
  private poseAnim: Anim = 'sit';
  private rideAnim: Anim = 'drive';
  private poseTime = 0;
  private poseDuration = 0;
  private poseExit = 0;
  /** How far the body leans with the slope in a pose: 0 stands upright, 1 lies along it. */
  poseAlign = 0;
  /** True while the pose is held for a ride (see PoseOptions.lock): the rider's position is set from outside every frame. */
  poseLock = false;
  private gestureAnim: Anim = 'idle';
  private gestureTime = 0;
  private tiltX = 0; private tiltZ = 0;
  private noGrab = 0;
  private lean = 0;
  private airTime = 0;
  private floatOffset = 1.15;
  private normal = new THREE.Vector3();
  private slopeF = 0; private slopeS = 0;
  private offset = 0;
  private out = new THREE.Vector3(0, 1, 0);
  private move = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  /** True while the paraglider is open (only in the air). */
  gliding = false;
  /** Seconds since the paraglider was opened. */
  glideTime = 0;
  /** What the pilot of the paraglider is doing with the toggles: x right (+) or left (-), y speed (+) or brake (-). */
  readonly steer = new THREE.Vector2();
  /** Multiplies climbing speed on rock and trunks (climbing gloves). */
  climbBoost = 1;
  /** Multiplies swimming speed, at the surface and below (fins). */
  swimBoost = 1;
  /** The same for good holds under the hands (a bolted line on the climbing cliff). */
  holdBoost = 1;
  /** chalk on the hands: climbs bare rock faster (cliff/Chalk.ts) */
  chalk = 1;
  /** Called when a rope pull ends: true when the player reached the anchor, false when they let go on the way. */
  onZipEnd: (arrived: boolean) => void = () => {};
  private zipTo = new THREE.Vector3();
  private zipSpeed = 0;
  private zipTime = 0;
  /** set by Game for scripted screenshots / tests */
  autoMove: { x: number; z: number; sprint?: boolean } | null = null;

  /** Climbing walls: buildings, and the rock inside the cave. While it is `on` the state is 'wall'. */
  readonly facade: Facade;
  private readonly wedge = { x: 0, z: 0, t: 0 };        // held at the foot of a slope: since when, and where
  /** Since when, and from where, the player has been walking on the spot. */
  private readonly balk = { x: 0, y: 0, z: 0, t: 0 };
  /** The same for somebody climbing rock, who shuffles about while a wall keeps them from getting on. */
  private readonly stuck = { x: 0, y: 0, z: 0, t: 0 };
  private rockSeen = 1;         // seconds since a rock was last in the way
  private roofed = 0;           // seconds for which a climber still counts as having something overhead
  private veer = 1;             // to which side they then go
  private wallTime = 0;         // seconds of walking into a wall that could be climbed

  constructor(private world: World) { this.facade = new Facade(world, this.pos, () => this.character.height); }

  /** Take hold of the wall that somebody going (dx, dz) has before them. False when there is none to climb. */
  private takeWall(dx: number, dz: number, near: number, off = false): boolean {
    const h = this.facade.find(dx, dz, near, off);
    if (!h) return false;
    this.facade.take(h);
    this.state = 'wall'; this.vel.set(0, 0, 0); this.crouching = false; this.dive = 0; this.diveVel = 0; this.gliding = false;
    this.wallTime = 0; this.balk.t = 0; this.pushTime = 0; this.hanging = this.held = false; this.sliding = false;
    return true;
  }

  /** From the edge of a roof or a balcony down on to the wall under it. */
  get wallBelow(): (() => void) | null {
    if (this.state !== 'ground' || this.busy) return null;
    const b = this.facade.below(Math.sin(this.yaw), Math.cos(this.yaw));
    return b && (() => { this.facade.descend(b); this.state = 'wall'; this.vel.set(0, 0, 0); this.crouching = false; });
  }

  teleport(x: number, z: number, y?: number): void {
    this.pos.set(x, y ?? Math.max(this.world.heightAt(x, z), 0), z);
    this.vel.set(0, 0, 0);
    this.state = 'ground';
    this.tree = null;
  }

  /** Hold a pose (sitting, lying, waving…) until the player moves or, when a duration is given, it runs out. */
  startPose(anim: Anim, o: PoseOptions = {}): void {
    if (this.state === 'swim' || this.state === 'air') return;
    if (o.x !== undefined && o.z !== undefined) { this.pos.x = o.x; this.pos.z = o.z; }
    this.pos.y = o.y ?? this.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (o.yaw !== undefined) this.yaw = o.yaw;
    this.vel.set(0, 0, 0);
    this.state = 'pose'; this.tree = null;
    this.poseAnim = anim; this.poseTime = 0; this.poseDuration = o.duration ?? 0; this.poseExit = 0;
    this.poseAlign = o.align ?? 0;
    this.poseLock = !!o.lock; this.poseSpeed = 0; this.poseRock = 0;
  }

  /** Leave a pose at once, standing at (x, z) when given (stepping out of a boat, off a swing). */
  endPose(x?: number, z?: number, y?: number): void {
    if (this.state !== 'pose') return;
    if (x !== undefined && z !== undefined) { this.pos.x = x; this.pos.z = z; }
    this.pos.y = y ?? this.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
    this.poseLock = false; this.state = 'ground'; this.vel.set(0, 0, 0);
  }

  /** the pose being left was a seat */
  private seated = false;
  /** Whoever sat on an edge with nothing under the feet (a jetty, a bank) gets up on to what they sat on, not over the edge. */
  private offEdge(): void {
    const p = this.pos, h = this.character.height;
    if (!this.seated || this.world.groundAt(p.x, p.z, p.y + 0.5) > p.y - 0.3) return;
    const top = p.y + 0.285 * h, back = 0.2 * h + 0.3, x = p.x - Math.sin(this.yaw) * back, z = p.z - Math.cos(this.yaw) * back;
    if (Math.abs(this.world.groundAt(x, z, top + 0.3) - top) < 0.2) p.set(x, top, z);
  }

  /** Asked on every landing, with the speed of it: how fast what lies underfoot throws the player up again (0: it does not). */
  springy: ((speed: number) => number) | null = null;

  /** Leave a locked pose into the air with a velocity (jumping off a swing, out of the balloon's basket). */
  launch(vx: number, vy: number, vz: number): void {
    this.poseLock = false; this.state = 'air'; this.airTime = 0.2; this.noGrab = 0.4; this.tree = null;
    this.vel.set(vx, vy, vz);
  }

  /**
   * Sit down on a seat: (x, z) is the middle of the seat, `top` the height of its surface and `yaw` the way the sitter
   * faces. In the chair pose the feet are at the body's origin and the hips a third of a metre behind and half a metre
   * above it, so the origin goes in front of the seat and below its top: thighs on the seat, feet on the floor in
   * front, or dangling when the seat is a tall one.
   */
  sitOn(x: number, z: number, top: number, yaw: number): void {
    const h = this.character.height, back = 0.2 * h;
    this.startPose('chair', { x: x + Math.sin(yaw) * back, z: z + Math.cos(yaw) * back, y: top - 0.285 * h, yaw });
  }

  /** Change the pose that is being held without leaving it (casting while fishing, eating at a table). */
  poseSwap(anim: Anim): void { if (this.state === 'pose' && this.poseExit <= 0) this.poseAnim = anim; }
  /** Walking pace shown while a pose is held (balancing along a line): the ride moves the body, the legs keep up with it. */
  poseSpeed = 0;
  /** How far the body is tipped forward or back with what it sits on (radians, a rocking chair). */
  poseRock = 0;
  /** The pose being held, or null. */
  /** Seconds into the pose. */
  get posed(): number { return this.poseTime; }
  get posing(): Anim | null { return this.state === 'pose' && this.poseExit <= 0 ? this.poseAnim : null; }

  /** The hands on real things. */
  readonly touch = new Touch(this);

  /** Play a short animation on top of the current state (picking fruit while holding on to a tree). */
  get gestured(): Anim { return this.gestureAnim; }

  /** What the player last did for the others to see, and when (seconds of `performance.now`): residents and animals may answer it. */
  emote: { name: string; at: number } | null = null;

  /** Creeping along, bent low: slower, and quieter to animals. */
  crouching = false;
  private wading = false;
  private dash: { anim: Anim; t: number; length: number; yaw: number; speed: (t: number) => number } | null = null;
  /** A movement that carries the body along by itself (a roll, a cartwheel): `yaw` is the way it goes, `speed` how fast at each moment. */
  startDash(anim: Anim, length: number, yaw: number, speed: (t: number) => number): void {
    if (this.state !== 'ground') return;
    this.crouching = false; this.dash = { anim, t: 0, length, yaw, speed };
  }

  gesture(anim: Anim, seconds: number): void { this.gestureAnim = anim; this.gestureTime = seconds; }
  get busy(): boolean { return this.gestureTime > 0 || !!this.dash; }

  startClimb(tree: Climbable): void {
    this.tree = tree;
    tree.trunkAt(0.75, this.tmp);
    this.treeAng = tree.fixed ?? Math.atan2(this.pos.z - this.tmp.z, this.pos.x - this.tmp.x);
    this.treeH = THREE.MathUtils.clamp(this.pos.y - tree.baseY, 0.15, tree.top);
    this.vel.set(0, 0, 0);
    this.state = 'tree'; this.over = null;
  }

  /** From the landing back on to the ladder that leads up to it: over the edge and down, facing the rungs. */
  startClimbDown(tree: Climbable): void {
    if (!tree.exit || tree.fixed === undefined) { this.startClimb(tree); return; }
    const { x, y, z } = this.pos;
    this.startClimb(tree);
    this.treeH = tree.top; this.over = { t: 1, dir: -1, x, y, z };
  }

  /** Be pulled in a straight line to a point (the rope gun's anchor). Ends by arriving or by letting go with the jump key. */
  startZip(to: THREE.Vector3): void {
    if (this.state === 'swim') return;
    this.zipTo.copy(to);
    this.zipSpeed = 5; this.zipTime = 0;
    this.state = 'zip'; this.tree = null; this.gliding = false;
  }

  /** Take off with the jetpack: free flight until `stopFlying` or a landing. */
  startFlying(): void {
    if (this.state === 'fly') return;
    if (this.state === 'ground' || this.state === 'pose' || this.state === 'swim') this.vel.set(0, 6, 0);
    this.state = 'fly'; this.tree = null; this.gliding = false; this.dive = 0;
  }

  stopFlying(): void {
    if (this.state !== 'fly') return;
    this.state = 'air'; this.airTime = 0.2;
  }

  /**
   * Sit in a vehicle. From here until `stopRide` the vehicle owns where the player is and which way they face
   * (it writes `pos`, `yaw` and the character's transform after every update, see game/vehicles); the player only holds `anim`.
   */
  startRide(anim: Anim): void {
    this.state = 'ride'; this.rideAnim = anim;
    this.tree = null; this.gliding = false; this.dive = 0; this.gestureTime = 0;
    this.vel.set(0, 0, 0);
  }

  /** What the rider is doing with their hands (steering left, right…). */
  setRideAnim(anim: Anim): void { this.rideAnim = anim; }

  /** Get out of the vehicle at a point beside it. */
  stopRide(x: number, y: number, z: number, yaw: number): void {
    if (this.state !== 'ride') return;
    this.pos.set(x, y, z); this.yaw = yaw; this.vel.set(0, 0, 0);
    this.state = 'air'; this.airTime = 0; this.noGrab = 0.4;
    this.lean = 0; this.tiltX = 0; this.tiltZ = 0; this.offset = 0;
  }

  /** Open or close the paraglider. Opens only in mid-air. */
  setGliding(on: boolean): void { this.gliding = on && this.state === 'air'; }

  /** Take hold of the rock face ahead (used when automatic climbing is switched off). */
  /** On a rock face and steering away from it, down the slope. */
  private headingDown(moving: boolean): boolean {
    const nl = Math.hypot(this.normal.x, this.normal.z);
    return moving && nl > 0.05 && (this.move.x * this.normal.x + this.move.z * this.normal.z) / nl > 0.35;
  }

  /** Where the keys point, as a ground velocity at walking pace (zero when none is held): what the player wants, blocked or not. */
  get wish(): { x: number; z: number } { return { x: this.move.x * WALK, z: this.move.z * WALK }; }

  grab(): void { this.grabbed = true; this.noGrab = 0; this.flatTime = 0; }

  /** True when the player's feet are as high as the tree allows. */
  get atTreeTop(): boolean { return this.state === 'tree' && !!this.tree && this.treeH > this.highest(this.tree) - 0.12; }
  /** As far up as one climbs: through the climber's own eyes a little less, with the crown overhead and not around them. */
  private highest(t: Climbable): number { return this.character.headless ? t.below ?? t.top : t.top; }

  /**
   * Move along the ground plane with the present velocity, keeping out of everything solid. Fast moves are cut into
   * short steps so that no wall is jumped over at a low frame rate, and afterwards the velocity is what was really
   * covered: whoever walks into a wall comes to a stand there instead of striding on the spot with the legs in it.
   */
  private glide(dt: number, climbing: boolean): number {
    const p = this.pos, w = this.world, sx = p.x, sz = p.z, dist = Math.hypot(this.vel.x, this.vel.z) * dt, n = Math.max(1, Math.ceil(dist / 0.12));
    let rockTop = -Infinity;
    for (let k = 0; k < n; k++) {
      const px = p.x, pz = p.z;
      p.x += this.vel.x * dt / n; p.z += this.vel.z * dt / n;
      w.resolveColliders(p, RADIUS);
      rockTop = Math.max(rockTop, w.resolveSolids(p, RADIUS, p.y, px, pz, climbing));
      if (this.state === 'ground' && this.lowHead(p.x, p.z)) {      // the ground rises under a deck: no further than the head allows
        const nx = p.x, nz = p.z;
        if (!this.lowHead(nx, pz)) p.z = pz; else if (!this.lowHead(px, nz)) p.x = px; else { p.x = px; p.z = pz; }
      }
    }
    if (this.state === 'ground' && dist > 1e-5) {
      const got = ((p.x - sx) * this.vel.x + (p.z - sz) * this.vel.z) / (dist * dist / dt);      // share of the way made good
      if (got < 0.9) { this.vel.x = (p.x - sx) / dt; this.vel.z = (p.z - sz) / dt; const l = Math.hypot(this.vel.x, this.vel.z), top = dist / dt; if (l > top) { this.vel.x *= top / l; this.vel.z *= top / l; } }
    }
    return rockTop;
  }

  /**
   * How deep a climber's body, feet at the given place, is inside anything built. The body lies along the rock (`lean`)
   * a little way off it (`offset`), so it is tested in slices from the shins to the hands above the head. What reaches
   * its middle counts more than what touches hands or feet: going on through a floor gets worse and worse, both ways.
   */
  private climberInside(x: number, y: number, z: number): number {
    const w = this.world, H = this.character.height, sl = Math.sin(this.lean), cl = Math.cos(this.lean), step = 0.17;
    const fx = Math.sin(this.yaw) * sl, fz = Math.cos(this.yaw) * sl, o = this.offset;
    let sum = 0;
    for (let t = 0.14; t < 1.14 * H; t += step) {
      const mid = 0.1 + Math.min(t, 1.14 * H - t);
      const cy = y + this.out.y * o + cl * t, h = Math.max(0.05, cl * step / 2);
      sum += mid * w.insideBuilt(x + this.out.x * o + fx * t, z + this.out.z * o + fz * t, 0.26, cy - h, cy + h);
    }
    return sum;
  }

  /**
   * After a climber's step: the body must not end up deeper in boards, posts, rails or walls than it was. If it would,
   * keep the part of the step that goes along the rock, or else the part up or down it, or stay. Someone who is
   * already stuck in something can always move out of it.
   */
  private clear(prevX: number, prevY: number, prevZ: number): void {
    const p = this.pos, w = this.world, now = this.climberInside(p.x, p.y, p.z);
    if (now < 0.02) return;
    const was = this.climberInside(prevX, prevY, prevZ);
    if (now <= was + 0.001) return;
    const dx = p.x - prevX, dy = p.y - prevY, dz = p.z - prevZ, n = this.normal, nl = Math.hypot(n.x, n.z);
    if (nl > 0.05) {
      const u = (dx * n.x + dz * n.z) / nl, ux = n.x / nl * u, uz = n.z / nl * u, from = w.climbAt(prevX, prevZ);
      for (const [mx, mz] of [[dx - ux, dz - uz], [ux, uz]]) {
        const l = Math.hypot(mx, mz);
        if (l < 1e-4) continue;
        const x = prevX + mx, z = prevZ + mz, y = prevY + THREE.MathUtils.clamp(w.climbAt(x, z) - from, -Math.abs(dy) - l, Math.abs(dy) + l);
        if (this.climberInside(x, y, z) <= was + 0.001) { p.set(x, y, z); return; }
      }
      // or round what is in the way, to the side of it that is nearest to where the climber wants to go
      const l = Math.hypot(dx, dz);
      if (l > 1e-4) for (const turn of [0.5, -0.5, 1, -1, 1.4, -1.4]) {
        const c = Math.cos(turn), q = Math.sin(turn), x = prevX + dx * c - dz * q, z = prevZ + dz * c + dx * q;
        const y = prevY + THREE.MathUtils.clamp(w.climbAt(x, z) - from, -Math.abs(dy) - l, Math.abs(dy) + l);
        if (this.climberInside(x, y, z) <= was + 0.001) { p.set(x, y, z); return; }
      }
    }
    p.set(prevX, prevY, prevZ); this.lunge = 0;
    if (this.held) this.roofed = 0.3;
  }

  /** Rock ahead and something overhead, so there is no way up here: hand over hand along the foot of it, on in the direction once taken. */
  private edge(dx: number, dz: number): void {
    const p = this.pos, w = this.world;
    for (const side of [this.veer, -this.veer]) for (const turn of [0.4, 0.8, 1.2, 1.6, 2]) {
      const c = Math.cos(turn), q = Math.sin(turn) * side, x = p.x + dx * c - dz * q, z = p.z + dz * c + dx * q;
      if (w.climbAt(x, z) - p.y > REACH || this.climberInside(x, p.y, z) > this.climberInside(p.x, p.y, p.z) + 0.001) continue;
      p.x = x; p.z = z; this.held = false; this.hanging = true; this.veer = side;
      return;
    }
  }

  /** Would a step up on to the ground here put the head into something overhead? */
  private lowHead(x: number, z: number): boolean {
    const w = this.world, y = w.groundAt(x, z, this.pos.y);
    return y > this.pos.y + 0.005 && w.ceilingAt(x, z, RADIUS * 0.8, y) < y + 1.7;
  }

  /** On the way up in the air: stop under whatever is overhead instead of putting the head through it. */
  private bump(rise: number): void {
    if (rise <= 0) return;
    const p = this.pos, tall = this.character.height + 0.05, low = this.world.ceilingAt(p.x, p.z, RADIUS * 0.8, p.y - rise);
    if (p.y + tall > low) { p.y = Math.max(p.y - rise, low - tall); this.vel.y = Math.min(0, this.vel.y); }
  }

  update(dt: number, input: Input, camYaw: number, time: number): void {
    const w = this.world, p = this.pos;
    if (this.towed && this.state === 'swim') {
      const t = this.towed, c = this.character;
      p.set(t.x, t.y, t.z); this.vel.set(t.vx, 0, t.vz); this.speed = Math.hypot(t.vx, t.vz); this.yaw = t.yaw;
      // the head is a body's length ahead of the feet: it is under water when that end is
      this.dive = Math.max(0, w.waterAt(p.x, p.z, time, t.y, false) - 0.78 - (t.y + Math.sin(t.pitch) * 1.2)); this.diveVel = 0; this.swimRise = t.vy;
      this.tiltX = Math.PI / 2 - t.pitch; this.tiltZ = 0; this.lean = 0; this.offset = 0; this.anim = 'glide';
      c.slopeFwd = 0; c.slopeSide = 0;
      c.root.position.copy(p); c.root.rotation.set(this.tiltX, t.yaw, 0);
      c.update(dt, 'glide', 0, 0, time);
      return;
    }
    this.towed = null;
    // ---- desired direction (camera relative)
    let ix = 0, iz = 0, sprint = false, jump = false, letGo = false;
    if (!this.frozen) {
      ix = THREE.MathUtils.clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
      iz = THREE.MathUtils.clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
      sprint = input.down('ShiftLeft') || input.down('ShiftRight');
      jump = input.hit('Space');
      letGo = input.hit('KeyC');
    }
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    this.move.set(fx * iz + -fz * ix, 0, fz * iz + fx * ix);
    if (this.autoMove) { this.move.set(this.autoMove.x, 0, this.autoMove.z); sprint = !!this.autoMove.sprint; iz = iz || 1; }
    this.noGrab = Math.max(0, this.noGrab - dt);
    let wantLean = 0, animSpeed = 0, wantOffset = 0, slopeF = 0, slopeS = 0, tiltX = 0, tiltZ = 0;
    this.gestureTime = Math.max(0, this.gestureTime - dt);
    if (this.gestureTime > 0) { ix = 0; iz = 0; jump = false; letGo = false; this.move.set(0, 0, 0); }
    if (this.dash && (this.state !== 'ground' || (this.dash.t += dt) >= this.dash.length)) this.dash = null;
    if (this.dash) { this.move.set(Math.sin(this.dash.yaw), 0, Math.cos(this.dash.yaw)); jump = false; letGo = false; }
    // a step up to what a hand is being put on
    const step = this.touch.step;
    if (step && (this.state !== 'ground' || this.dash || this.move.lengthSq() > 0.001 || (step.left -= dt) < 0)) this.touch.step = null;
    else if (step) this.move.set(step.x, 0, step.z);
    let moving = this.move.lengthSq() > 0.001;
    if (this.state === 'ground' && letGo) {        // C on foot: at a run a roll, otherwise down low and up again
      if (sprint && this.speed > 5 && moving) this.startDash('roll', ROLL.length, Math.atan2(this.move.x, this.move.z), ROLL.speed);
      else this.crouching = !this.crouching;
    }
    if (this.crouching && (this.state !== 'ground' || (sprint && moving) || jump)) { this.crouching = false; jump = false; }
    this.lungeWait = Math.max(0, this.lungeWait - dt);
    if (this.state !== 'wall' && this.state !== 'tree') this.lunge = 0;
    // the jump key on a rock face or a trunk: push off with the legs and catch hold again higher up, still facing it
    // (heading away from the rock, down the slope, it is an ordinary jump forwards instead: see the wall state below)
    else if (jump && this.lungeWait <= 0 && !(this.facade.on ? iz < -0.3 : this.state === 'wall' && this.headingDown(moving))) { this.lunge = LUNGE; this.lungeWait = LUNGE + 0.16; }
    const lunging = this.lunge > 0, burst = lunging ? 1 + 3.4 * (this.lunge / LUNGE) : 1;
    this.lunge = Math.max(0, this.lunge - dt);
    // a joystick pushed part of the way walks slower; keys always count as a full push
    const push = this.autoMove || this.dash ? 1 : THREE.MathUtils.clamp(this.move.length(), 0.35, 1);
    if (moving) this.move.normalize();
    const wasSliding = this.sliding;
    this.sliding = false;

    if (this.state !== 'air') this.gliding = false;
    if (!this.gliding) this.glideTime = 0;
    this.steer.set(this.gliding ? ix : 0, this.gliding ? iz : 0);
    if (this.state !== 'pose') this.poseLock = false;
    if (this.state !== 'wall') this.facade.drop();
    if (this.facade.on) {
      const f = this.facade, water = w.waterAt(p.x, p.z, time, p.y), out = this.move.x * f.nx + this.move.z * f.nz;
      // the keys as on a trunk: W up and S down whatever way the camera looks, A and D to that side of the screen
      const auto = this.autoMove, up = lunging ? 1 : auto ? -out : iz, aside = lunging ? 0 : auto ? this.move.x * f.nz - this.move.z * f.nx : ix;
      this.vel.set(0, 0, 0); this.speed = 0; this.flatTime = 0;
      if (letGo || (jump && !lunging && up < -0.3)) {
        const v = letGo ? 1.2 : 4.4;
        this.vel.set(f.nx * v, letGo ? 0 : JUMP_V * 0.75, f.nz * v);
        if (!letGo) this.yaw = Math.atan2(f.nx, f.nz);
        f.drop(); this.state = 'air'; this.airTime = 0; this.noGrab = 0.7; this.anim = 'fall';
      } else {
        const was = p.y, end = f.step(dt, { up, aside, rate: CLIMB * this.climbBoost * this.chalk * (lunging ? burst : sprint ? 1.35 : 1), rx: auto ? f.nz : -fz, rz: auto ? -f.nx : fx });
        if (end === 'stand') { f.drop(); this.state = 'ground'; this.noGrab = 0.35; this.grabbed = false; }
        else if (end === 'fall') { f.drop(); this.state = 'air'; this.airTime = 0; this.noGrab = 0.4; }
        else if (p.y < was && water - p.y > 1.15 && !f.way) { f.drop(); this.state = 'swim'; this.dive = 0; this.noGrab = 0.8; }
        const face = Math.atan2(-f.nx, -f.nz);
        this.yaw += Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw)) * (1 - Math.exp(-dt * 14));
        const over = f.way && f.way.end === 'stand' && f.way.t > 0.6;
        this.anim = this.gestureTime > 0 ? this.gestureAnim : over ? 'walk' : lunging && this.character.duration('lunge') > 0 ? 'lunge' : 'wall';
        animSpeed = f.moved === 0 ? 0 : over ? 1.6 : (f.moved < 0 ? -1 : 1) * (lunging ? 3.6 : sprint ? 2.2 : 1.6);
        wantLean = f.slope; this.out.set(f.nx, 0, f.nz);
      }
    } else if (this.state === 'ride') {
      this.anim = this.rideAnim; this.speed = 0;
    } else if (this.state === 'zip') {
      // reeled in along the rope: straight at the anchor, a little above the ground on the way
      const to = this.zipTo, d = this.tmp.subVectors(to, p).length();
      this.zipSpeed = Math.min(ZIP_SPEED, this.zipSpeed + 55 * dt);
      this.zipTime += dt;
      const step = this.zipSpeed * dt;
      if (d > 1e-4) this.tmp.multiplyScalar(1 / d);
      this.vel.copy(this.tmp).multiplyScalar(this.zipSpeed);
      if (Math.hypot(this.tmp.x, this.tmp.z) > 0.05) this.yaw = Math.atan2(this.tmp.x, this.tmp.z);
      this.anim = 'zip'; this.speed = Math.hypot(this.vel.x, this.vel.z);
      if (jump) {            // let go: keep some of the speed, like being flung
        this.vel.multiplyScalar(0.55); this.vel.y += 3;
        this.state = 'air'; this.airTime = 0.2; this.noGrab = 0.25;
        this.onZipEnd(false);
      } else if (d <= step + 0.05 || this.zipTime > 6) {
        if (this.zipTime <= 6) p.copy(to);
        this.vel.set(0, 0, 0);
        const ground = w.groundAt(p.x, p.z, p.y + 0.6);
        if (p.y < ground + 0.6) { p.y = ground; this.state = 'ground'; } else { this.state = 'air'; this.airTime = 0; }
        this.grabbed = true; this.noGrab = 0; this.flatTime = 0;          // arriving on a rock face: hold on to it
        this.onZipEnd(true);
      } else {
        p.addScaledVector(this.tmp, step);
        const ground = w.groundAt(p.x, p.z, p.y + 0.6);
        if (p.y < ground) p.y = ground;
      }
    } else if (this.state === 'fly') {
      // jetpack: camera-relative flight, space up, C down
      const rise = this.frozen ? 0 : (input.down('Space') ? 1 : 0) - (input.down('KeyC') ? 1 : 0);
      const top = sprint ? FLY_FAST : FLY, k = 1 - Math.exp(-dt * (moving ? 2.6 : 3.4));
      this.vel.x += (this.move.x * (moving ? top : 0) - this.vel.x) * k;
      this.vel.z += (this.move.z * (moving ? top : 0) - this.vel.z) * k;
      this.vel.y += (rise * (sprint ? 15 : 9) - this.vel.y) * (1 - Math.exp(-dt * 4));
      const prevX = p.x, prevZ = p.z;
      p.addScaledVector(this.vel, dt);
      this.bump(this.vel.y * dt);
      if (w.mayTouch(p)) { w.resolveColliders(p, RADIUS); w.resolveSolids(p, RADIUS, p.y, prevX, prevZ); }       // trunks only matter near the ground
      const r = Math.hypot(p.x, p.z);
      if (r > 770) { p.x *= 770 / r; p.z *= 770 / r; }
      if (p.y > 460) { p.y = 460; this.vel.y = Math.min(0, this.vel.y); }
      const ground = w.groundAt(p.x, p.z, p.y + 0.6), water = w.waterAt(p.x, p.z, time, p.y);
      this.speed = Math.hypot(this.vel.x, this.vel.z);
      if (p.y <= ground + 0.03) {
        p.y = ground; this.vel.y = Math.max(0, this.vel.y);
        if (rise < 0 && ground > water - 0.5) { this.state = 'ground'; this.vel.set(0, 0, 0); }          // set down
      } else if (p.y < water + 0.35 && ground < water) {
        if (rise < 0) { this.state = 'air'; this.airTime = 0.2; }                                           // drop into the water
        else { p.y = water + 0.35; this.vel.y = Math.max(0, this.vel.y); }
      }
      if (this.look !== null) {
        const a = Math.atan2(this.vel.x, this.vel.z) - this.look, part = this.speed / FLY_FAST;
        this.yaw = this.look;
        tiltZ = THREE.MathUtils.clamp(-Math.sin(a) * part, -0.4, 0.4);
        wantLean = THREE.MathUtils.clamp(Math.cos(a) * part, -0.25, 1) * 1.05;
      } else if (this.speed > 1.5) {
        const want = Math.atan2(this.vel.x, this.vel.z), dy = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
        this.yaw += dy * (1 - Math.exp(-dt * 6));
        tiltZ = THREE.MathUtils.clamp(-dy * 1.2, -0.5, 0.5);
      }
      if (this.look === null) wantLean = THREE.MathUtils.clamp(this.speed / FLY_FAST, 0, 1) * 1.05;
      this.anim = 'fly'; animSpeed = this.speed;
    } else if (this.state === 'pose') {
      if (!this.character.hold) this.poseTime += dt;
      const done = this.poseDuration > 0 && this.poseTime > this.poseDuration;
      if (this.poseExit > 0) {             // standing up from sitting or lying: wait until the character is on its feet
        this.poseExit -= dt;
        if (this.poseExit <= 0) { this.offEdge(); this.state = 'ground'; p.y = w.groundAt(p.x, p.z, p.y + 0.5); }
      } else if (done || (!this.poseLock && (moving || jump) && this.poseTime > 0.35)) {
        this.poseExit = this.character.exitTime(this.poseAnim); this.seated = this.poseAnim === 'chair';
        this.poseAnim = 'idle';
        if (this.poseExit <= 0) { this.offEdge(); this.state = 'ground'; p.y = w.groundAt(p.x, p.z, p.y + 0.5); }
      }
      this.anim = this.state === 'pose' ? this.poseAnim : 'idle';
      if (this.state === 'pose') animSpeed = this.poseSpeed;
      this.speed = 0;
      if (this.state === 'pose' && this.poseAlign > 0) {     // lie along the slope instead of sinking into it
        w.normalAt(p.x, p.z, this.normal);
        const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), n = this.normal;
        tiltX = Math.atan2(n.x * sy + n.z * cy, n.y) * this.poseAlign;
        tiltZ = -Math.atan2(n.x * cy - n.z * sy, n.y) * this.poseAlign;
      }
    } else if (this.state === 'tree' && this.tree && this.over) {
      const t = this.tree, o = this.over, r = t.trunkAt(t.top, this.tmp);
      const lx = this.tmp.x + Math.cos(this.treeAng) * (r + LADDER), lz = this.tmp.z + Math.sin(this.treeAng) * (r + LADDER), ly = t.baseY + t.top;
      const far = Math.hypot(o.x - lx, o.z - lz) + Math.abs(o.y - ly);
      o.t = THREE.MathUtils.clamp(o.t + o.dir * dt * 2.1 / Math.max(far, 0.5), 0, 1);
      const up = THREE.MathUtils.smoothstep(o.t, 0, 0.45), into = THREE.MathUtils.smoothstep(o.t, 0.25, 1);
      p.set(lx + (o.x - lx) * into, ly + (o.y - ly) * up, lz + (o.z - lz) * into);
      const face = Math.atan2(-Math.cos(this.treeAng), -Math.sin(this.treeAng));      // towards the rungs, both ways
      this.yaw += Math.atan2(Math.sin(face - this.yaw), Math.cos(face - this.yaw)) * (1 - Math.exp(-dt * 14));
      this.anim = o.t < 0.4 ? (t.rungs ? 'ladder' : 'climb') : 'walk'; animSpeed = o.t < 0.4 ? o.dir : 2 * o.dir;
      this.speed = 0;
      if (o.dir > 0 && o.t >= 1) { this.over = null; this.state = 'ground'; this.tree = null; this.vel.set(0, 0, 0); }
      else if (o.dir < 0 && o.t <= 0) this.over = null;
    } else if (this.state === 'tree' && this.tree) {
      const t = this.tree;
      wantLean = this.ladderLean(t);
      if (lunging) iz = 1;
      if (t.fixed !== undefined) this.treeAng = t.fixed;      // (a ship's ladder turns with the ship)
      this.treeH = THREE.MathUtils.clamp(this.treeH + iz * (t.speed ?? TREE_CLIMB) * this.climbBoost * burst * dt, 0.1, Math.max(this.highest(t), this.treeH - dt * 1.5));
      let r = t.trunkAt(this.treeH + (t.fixed === undefined ? 0.75 : 0), this.tmp);
      if (ix === 0 || t.fixed !== undefined) this.treeDir = 0;
      else {
        // D always moves towards the right of the screen: decided when the key goes down, so turning the camera
        // mid-move does not flip it. Seen from behind (the usual view) that is the climber's own right.
        if (this.treeDir === 0) this.treeDir = -Math.sin(this.treeAng + camYaw) > 0.25 ? 1 : -1;
        this.treeAng += ix * this.treeDir * Math.min(1.6, 0.85 / (r + 0.2)) * dt;
        r = t.trunkAt(this.treeH + 0.75, this.tmp);
      }
      const cx = this.tmp.x, cz = this.tmp.z;
      const off = r + (t.fixed === undefined ? 0.2 : LADDER);
      p.set(cx + Math.cos(this.treeAng) * off, t.baseY + this.treeH, cz + Math.sin(this.treeAng) * off);
      this.yaw = Math.atan2(cx - p.x, cz - p.z);
      this.anim = this.gestureTime > 0 ? this.gestureAnim : t.rungs ? 'ladder' : 'climb';
      animSpeed = this.treeH > 0.11 && this.treeH < this.highest(t) - 0.01 ? iz * (lunging ? 2.4 : 1) : 0;
      this.speed = 0;
      if (letGo) {           // let go: drop straight down, still facing the trunk, starting clear of the bark
        p.x = cx + Math.cos(this.treeAng) * (r + RADIUS + 0.15); p.z = cz + Math.sin(this.treeAng) * (r + RADIUS + 0.15);
        this.vel.set(Math.cos(this.treeAng) * 0.6, 0, Math.sin(this.treeAng) * 0.6);
        this.state = 'air'; this.airTime = 0; this.tree = null; this.noGrab = 0.5;
      } else if (iz < 0 && this.treeH <= 0.11) { this.state = 'ground'; this.tree = null; }
      else if (iz > 0 && t.exit && this.treeH >= t.top - 0.01) {       // step off the ladder onto the landing
        this.over = { t: 0, dir: 1, x: t.exit.x, y: this.world.groundAt(t.exit.x, t.exit.z, t.exit.y + 0.4), z: t.exit.z };
      }
    } else {
      const water = w.waterAt(p.x, p.z, time, p.y);
      const wall0 = this.state === 'wall';
      // a climber holds on to rocks as well as the terrain: both are one surface while on the wall
      let ground = wall0 ? w.climbAt(p.x, p.z) : w.groundAt(p.x, p.z, p.y);
      const depth = water - ground;

      // ---- state transitions
      if (this.state !== 'swim' && depth > 1.25 && p.y < water - 0.95) { this.state = 'swim'; this.vel.y *= 0.3; this.dive = Math.max(0, water - 1.15 - p.y); }
      else if (this.state === 'swim' && depth < 1.0) { this.state = 'ground'; this.dive = 0; this.diveVel = 0; }

      if (wall0) w.climbNormalAt(p.x, p.z, this.normal); else w.terrainNormalAt(p.x, p.z, this.normal);
      const grounded = this.state === 'ground' || this.state === 'wall';
      const onTerrain = grounded && ground - w.terrainAt(p.x, p.z) < 0.05 && w.floorAt(p.x, p.z, ground + 0.3) < ground - 0.3;     // rock poking through boards is still the boards
      const steep = onTerrain && w.terrainSteepAt(p.x, p.z) < (wall0 || wasSliding ? STEEP_EXIT : STEEP_ENTER);
      // rock: keep climbing while holding the side of a boulder or standing on rock that is steep itself;
      // start climbing after walking into a rock for a moment
      this.rockHold = Math.max(0, this.rockHold - dt);
      let onRock = wall0 && !steep && (this.rockHold > 0 || (!onTerrain && w.climbSteepAt(p.x, p.z, 0.5) < STEEP_EXIT));
      // do not stand up where standing would be blocked by the very rock being climbed
      if (wall0 && !steep && !onRock && w.blocked(p.x, p.z, RADIUS, p.y)) { onRock = true; this.rockHold = 0.3; }
      const canGrab = (this.autoClimb || this.grabbed) && this.noGrab <= 0;
      if (this.state === 'ground' && this.pushTime > 0.22 && canGrab) { onRock = true; this.rockHold = 0.6; this.pushTime = 0; }
      // out of the water on to a rock that stands in it
      if (this.state === 'swim' && this.dive < 0.3 && this.pushTime > 0.3 && canGrab) { this.state = 'wall'; onRock = true; this.rockHold = 0.6; this.pushTime = 0; this.dive = 0; this.diveVel = 0; this.hanging = true; p.y = Math.max(p.y, water - 0.9); }
      if (grounded) this.state = (steep || onRock) && canGrab ? 'wall' : 'ground';
      if (steep || onRock) this.flatTime = 0; else if ((this.flatTime += dt) > 1.5) this.grabbed = false;
      // too steep to stand on: down one slides, unless something at the foot of the slope holds one there
      if (!steep || this.state !== 'ground' || Math.hypot(p.x - this.wedge.x, p.z - this.wedge.z) > 0.25) { this.wedge.t = 0; this.wedge.x = p.x; this.wedge.z = p.z; }
      const slide = steep && this.state === 'ground' && this.wedge.t < 0.35;
      if (lunging && this.state === 'wall') {      // straight up the face, whatever the keys say
        const nl = Math.hypot(this.normal.x, this.normal.z);
        if (nl > 0.05) this.move.set(-this.normal.x / nl, 0, -this.normal.z / nl); else this.move.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        moving = true;
      }

      // ---- horizontal velocity
      let maxSpeed: number;
      if (this.state === 'swim') maxSpeed = (sprint ? SWIM_FAST : SWIM) * this.swimBoost * this.swimFlat;
      else if (this.state === 'wall') {
        // constant speed along the rock: going straight up covers little ground on the map.
        // A side too high to step on does not count: the climber walks up to it and scales it on the spot.
        const rise = moving ? w.climbAt(p.x + this.move.x * 0.3, p.z + this.move.z * 0.3) - p.y : 0;
        const slope = Math.abs(rise) > REACH ? 0 : rise / 0.3;
        maxSpeed = CLIMB * this.climbBoost * this.holdBoost * this.chalk * Math.max(0.12, 1 / Math.hypot(1, slope)) * (lunging ? burst : sprint ? 1.35 : 1);
      } else {
        maxSpeed = this.dash ? this.dash.speed(this.dash.t) : this.touch.step ? STEP : sprint ? SPRINT : this.crouching ? SNEAK : WALK;
        this.wading = moving && water - p.y > (this.wading ? 0.24 : 0.3);
        maxSpeed *= 1 - 0.58 * THREE.MathUtils.smoothstep(water - p.y, 0.15, 0.95);
        if (onTerrain && moving) {     // slow down when heading uphill
          const uphill = -(this.move.x * this.normal.x + this.move.z * this.normal.z);
          if (uphill > 0) maxSpeed *= 1 - THREE.MathUtils.clamp((uphill - 0.25) * 1.1, 0, 0.65);
        }
        // stairs and steep boards: the steeper, the slower, so nobody shoots up them
        else if (!onTerrain && moving) maxSpeed /= 1 + Math.max(0, Math.abs(this.slopeF) - 0.3) * 0.9;
      }
      maxSpeed *= lunging ? 1 : push;
      const accel = this.state === 'ground' || this.state === 'wall' ? 30 : this.state === 'swim' ? 7 : 9;
      if (slide) {           // too steep to stand on and not holding on: no footing, slide to the bottom
        const nl = Math.hypot(this.normal.x, this.normal.z) || 1, dx = this.normal.x / nl, dz = this.normal.z / nl;
        this.vel.x += (dx * 7 - this.vel.x) * (1 - Math.exp(-dt * 5)) + this.move.x * 1.5 * dt;
        this.vel.z += (dz * 7 - this.vel.z) * (1 - Math.exp(-dt * 5)) + this.move.z * 1.5 * dt;
        const up = -(this.vel.x * dx + this.vel.z * dz);
        if (up > 0) { this.vel.x += dx * up; this.vel.z += dz * up; }
        this.sliding = true;
      } else if (this.gliding && this.state === 'air') {
        // paraglider: always moving forward; A D turn, W dives for speed, S flares to slow down
        this.yaw -= ix * 1.25 * dt;
        const fwd = iz > 0.3 ? 16 : iz < -0.3 ? 6.5 : 11, k = 1 - Math.exp(-dt * 2.2);
        this.vel.x += (Math.sin(this.yaw) * fwd - this.vel.x) * k;
        this.vel.z += (Math.cos(this.yaw) * fwd - this.vel.z) * k;
        tiltZ = ix * 0.4;
      } else {
        const tx = this.move.x * (moving ? maxSpeed : 0), tz = this.move.z * (moving ? maxSpeed : 0);
        const k = 1 - Math.exp(-dt * accel / Math.max(maxSpeed, 1) * 1.6);
        this.vel.x += (tx - this.vel.x) * k;
        this.vel.z += (tz - this.vel.z) * k;
      }

      // ---- integrate horizontally, collide, stay in the world
      const prevX = p.x, prevY = p.y, prevZ = p.z;
      const climbing = this.state === 'wall';
      let rockTop = -Infinity;
      // trunks have no top as far as collision goes: ignore them high in the air
      if (this.state !== 'air' || w.mayTouch(p)) rockTop = this.glide(dt, climbing);
      else { p.x += this.vel.x * dt; p.z += this.vel.z * dt; }
      this.held = false;
      if (climbing) {
        // rock ahead that stands too high to step on: stay put and go up its side until the top is within reach
        if (w.climbAt(p.x, p.z) - p.y > REACH) {
          const dx = p.x - prevX, dz = p.z - prevZ;
          p.x = prevX; p.z = prevZ; this.held = true;
          if (this.roofed > 0) this.edge(dx, dz);
        }
        this.roofed -= dt;
        this.pushTime = 0;
      }
      // walking on without getting anywhere, measured over the whole while: being pushed out of a wall jitters by a
      // centimetre or two a frame, which at a high frame rate is as much as a step
      const b = this.balk, made = (p.x - b.x) * this.move.x + (p.z - b.z) * this.move.z;
      if (!moving || this.held || made > 0.04 + 0.35 * maxSpeed * b.t || Math.abs(p.y - b.y) > 0.3 + 0.35 * maxSpeed * b.t || Math.hypot(p.x - b.x, p.z - b.z) > 0.45) { b.x = p.x; b.y = p.y; b.z = p.z; b.t = 0; } else b.t += dt;
      this.rockSeen = rockTop > -Infinity ? 0 : this.rockSeen + dt;
      if (!climbing) this.pushTime = (this.state === 'ground' || this.state === 'swim') && b.t > 0 && this.rockSeen < 0.1 ? this.pushTime + dt : Math.max(0, this.pushTime - dt);
      // a wall somebody built, or the rock of the cave: walking on into it, jumping at it or swimming up to it takes hold
      this.wallTime = this.rockSeen < 0.1 ? 0 : b.t;
      if (slide) this.wedge.t += dt;
      // somebody on the rock at the foot of a wall, or below one on it, goes on from the rock on to the wall
      const s = this.stuck;
      if (!climbing || !moving) { s.t = 0; s.x = p.x; s.y = p.y; s.z = p.z; }
      else if ((s.t += dt) > 0.24) {
        const slow = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) < CLIMB * 0.35 * s.t;
        s.t = 0; s.x = p.x; s.y = p.y; s.z = p.z;
        if (slow && canGrab && this.takeWall(this.move.x, this.move.z, 0.8, true)) { this.anim = 'wall'; this.speed = 0; this.settle(dt, time, 0, 0, 0, 0, 0, 0, 0); return; }
      }
      const grabs = this.grabbed && this.state === 'ground', at = grabs && !moving ? { x: Math.sin(this.yaw), z: Math.cos(this.yaw) } : this.move;
      if (canGrab && !this.dash && !this.gliding && (grabs || (moving && this.wallTime > (this.state === 'air' ? 0.06 : 0.26) && (this.state !== 'air' || this.airTime > 0.1)))) {
        if (this.takeWall(at.x, at.z, 0.42, climbing)) { this.grabbed = false; this.anim = 'wall'; this.speed = 0; this.settle(dt, time, 0, 0, 0, 0, 0, 0, 0); return; }
        if (b.t > 0.26) b.t = 0.16;        // nothing to hold: ask again in a moment
      }
      const r = Math.hypot(p.x, p.z);
      if (r > 770) { p.x *= 770 / r; p.z *= 770 / r; }

      // ---- vertical
      ground = climbing ? w.climbAt(p.x, p.z) : w.groundAt(p.x, p.z, p.y);
      const water2 = w.waterAt(p.x, p.z, time, p.y, this.state !== 'swim');
      // over the lip of a waterfall the next water lies far below: one falls down to it
      if (this.state === 'swim' && p.y > water2 + 1.5) { this.state = 'air'; this.airTime = 0; this.dive = 0; this.diveVel = 0; this.vel.y = 0; }
      if (this.state === 'swim') {
        // Diving. At the surface the dive key takes the swimmer under; once under, they stay at their depth:
        // the dive key goes down, the jump key up, and swimming forwards follows the camera up or down.
        const under = this.dive > 0.5;
        let wish = this.frozen ? 0 : (input.down('Space') ? 1 : 0) - (input.down('KeyC') ? 1 : 0);
        let flat = 1;
        if (under && !this.frozen && !this.autoMove && iz !== 0) {
          const lp = this.lookPitch, a = THREE.MathUtils.clamp(Math.sign(lp) * Math.max(0, Math.abs(lp) - 0.2) * 1.3, -1.25, 1.25);
          wish -= iz * Math.sin(a);
          flat = Math.max(0.3, Math.cos(a));
        }
        if (this.surfacing) wish = 1;
        wish = THREE.MathUtils.clamp(wish, -1, 1);
        this.swimFlat += (flat - this.swimFlat) * (1 - Math.exp(-dt * 6));
        const maxDive = Math.max(0, water2 - 1.2 - (ground + 0.25));
        const want = under || wish < 0 ? wish * (sprint ? 3.8 : 2.6) * this.swimBoost : 2.2;        // a shallow duck bobs back up by itself
        this.diveVel += (want - this.diveVel) * (1 - Math.exp(-dt * 5));
        const before = this.dive;
        this.dive = THREE.MathUtils.clamp(this.dive - this.diveVel * dt, 0, maxDive);
        if (this.dive === 0 || this.dive === maxDive) this.diveVel = 0;
        const targetOffset = moving || this.dive > 1.5 ? 0.78 : 1.15;
        this.floatOffset += (targetOffset - this.floatOffset) * (1 - Math.exp(-dt * 4));
        // deep down the waves overhead no longer lift the swimmer (the sea's mean level is 0; pools do not move)
        const calm = Math.abs(water2) < 2 ? water2 * (1 - THREE.MathUtils.smoothstep(this.dive, 0.8, 3.5)) : water2;
        const targetY = calm - this.floatOffset - this.dive;
        p.y += (targetY - p.y) * (1 - Math.exp(-dt * 7));
        this.vel.y = 0;
        this.swimRise = (before - this.dive) / Math.max(dt, 1e-4);
        if (p.y < ground) p.y = ground;
        this.airTime = 0;
      } else if (this.state === 'wall') {
        if (jump && !lunging && this.headingDown(moving)) {      // on the way down: a plain jump, facing where it goes
          this.vel.x = this.move.x * 4.6; this.vel.z = this.move.z * 4.6; this.vel.y = JUMP_V * 0.8;
          this.yaw = Math.atan2(this.move.x, this.move.z);
          this.state = 'air'; this.airTime = 0; this.noGrab = 0.7; this.hanging = false; this.rockHold = 0;
        } else if (letGo) {  // let go: come away from the rock just enough to fall, still facing it
          const nl = Math.hypot(this.normal.x, this.normal.z) || 1;
          this.vel.x = this.normal.x / nl * 1.6; this.vel.z = this.normal.z / nl * 1.6; this.vel.y = 0;
          this.state = 'air'; this.airTime = 0; this.noGrab = 0.6; this.hanging = false; this.rockHold = 0;
        } else {
          const above = p.y - ground, fx4 = Math.sin(this.yaw), fz4 = Math.cos(this.yaw);
          if (this.held) { p.y += SCALE * (lunging ? burst : sprint ? 1.35 : 1) * dt; this.hanging = true; }
          else if (this.hanging && above > 0.05 && !(moving && this.move.x * fx4 + this.move.z * fz4 < -0.3)
            && w.climbAt(p.x + fx4 * 0.45, p.z + fz4 * 0.45) > p.y + 0.3) { /* hold on where we are */ }
          else {
            this.hanging = false;
            p.y += THREE.MathUtils.clamp((ground - p.y) * (1 - Math.exp(-dt * 28)), -6 * dt, 5 * burst * dt);
          }
          if (this.hanging) this.rockHold = 0.6;
          this.vel.y = 0;
          this.clear(prevX, prevY, prevZ);
          // boards under the feet, coming down on to them or stepping across from beside them: stand on them
          const floor = w.floorAt(p.x, p.z, p.y);
          if (floor > w.climbAt(p.x, p.z) - 0.03 && p.y < floor + 0.06 && p.y > floor - 0.4) {
            p.y = floor; this.state = 'ground'; this.hanging = false; this.held = false; this.rockHold = 0; this.pushTime = 0; this.lunge = 0;
          }
        }
      } else if (this.state === 'ground') {
        if (jump && !slide) { this.vel.y = JUMP_V; this.state = 'air'; this.airTime = 0; }
        else if (p.y - ground > 0.5) { this.state = 'air'; this.airTime = 0; }
        else { p.y += (ground - p.y) * (1 - Math.exp(-dt * 28)); this.vel.y = 0; }
      }
      if (this.state === 'air') {
        if (this.gliding) this.vel.y += ((iz > 0.3 ? -5.2 : iz < -0.3 ? -1.15 : -1.9) - this.vel.y) * (1 - Math.exp(-dt * 3));
        else this.vel.y -= GRAVITY * dt;
        p.y += this.vel.y * dt;
        this.bump(this.vel.y * dt);
        this.airTime += dt;
        // jumping on into a slope steeper than the jump: land on it at once instead of going through the ground until the way down
        const into = this.vel.y > 0 && w.terrainAt(p.x, p.z) - p.y > 0.25;
        if (into) this.vel.y = 0;
        if (p.y <= ground && this.vel.y <= 0) {
          const hard = this.vel.y < -11.5 && !this.gliding;          // from about three metres up: out of it over the shoulder, if there is somewhere to go
          const up = this.gliding || into ? 0 : this.springy?.(-this.vel.y) ?? 0;
          p.y = ground; this.vel.y = up;
          if (up > 0) this.airTime = 0; else this.state = 'ground';
          if (!up && hard && moving && !steep && water - p.y < 0.4) { const yaw = Math.atan2(this.move.x, this.move.z); this.startDash('roll', ROLL.length, yaw, ROLL.speed); }
        }
      }

      // ---- facing + animation
      this.speed = Math.hypot(this.vel.x, this.vel.z);
      const turn = (want: number, rate: number) => {
        const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
        this.yaw += d * (1 - Math.exp(-dt * rate));
      };
      if (this.state === 'wall') {
        if (Math.hypot(this.normal.x, this.normal.z) > 0.12) turn(Math.atan2(-this.normal.x, -this.normal.z), 8);            // face the rock
        // Lie along the rock as it really is under the body, not just at the feet: lean forward as far as the
        // rock in front allows, then back off until nothing under hands, knees or feet pokes through.
        const fx3 = Math.sin(this.yaw), fz3 = Math.cos(this.yaw), H = this.character.height;
        const fits = (a: number) => {
          const sa = Math.sin(a), ca = Math.cos(a);
          for (const t of [0.5 * H, 0.95 * H]) if (w.climbAt(p.x + fx3 * sa * t, p.z + fz3 * sa * t) > p.y + ca * t + 0.04) return false;
          return true;
        };
        let lo = 0, hi = 1.25;
        if (!fits(hi)) {
          for (let a = 1.125; a > 0; a -= 0.125) if (fits(a)) { lo = a; break; } else hi = a;
          for (let q = 0; q < 3; q++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
          wantLean = lo;
        } else wantLean = hi;
        const sl = Math.sin(wantLean), cl = Math.cos(wantLean);
        let poke = 0;
        for (let k = 0; k < BODY.length; k += 2) {
          const s = BODY[k], t = BODY[k + 1] * H, qx = p.x + fz3 * s + fx3 * sl * t, qz = p.z - fx3 * s + fz3 * sl * t;
          poke = Math.max(poke, (w.climbAt(qx, qz) - (p.y + cl * t)) * sl);
        }
        wantOffset = 0.2 + Math.min(0.6, poke);
        this.out.set(-fx3 * cl, sl, -fz3 * cl);
        this.anim = lunging && this.character.duration('lunge') > 0 ? 'lunge' : 'wall';      // the push up the face has its own movement
        if (this.gestureTime > 0) this.anim = this.gestureAnim;       // both hands busy: driving a piton
        animSpeed = moving && (this.held || !this.hanging || this.speed > 0.3) ? (lunging ? 3.6 : sprint ? 2.2 : 1.6) : 0;
      } else {
        if (this.look !== null && !this.gliding && !this.dash) this.yaw = this.look;
        else if (this.dash) { if (this.dash.anim === 'roll') turn(this.dash.yaw, 20); }
        else if (moving && this.speed > 0.2 && !this.gliding) turn(Math.atan2(this.vel.x, this.vel.z), this.state === 'swim' ? 5 : 12);
        if (this.state === 'swim') {
          const under = this.dive > 0.5, rise = under ? this.swimRise : 0;
          this.anim = this.speed > 0.5 || Math.abs(rise) > 0.6 ? (!sprint ? 'swim' : under ? 'flutter' : 'crawl') : 'tread';
          if (this.look !== null && this.anim === 'swim' && Math.cos(Math.atan2(this.vel.x, this.vel.z) - this.look) < -0.3) this.anim = 'tread';      // backing away
          // nose down on the way down, up on the way up
          if (under) tiltX = -Math.atan2(rise, Math.max(this.speed, 1.2)) * 0.85;
        }
        else if (this.state === 'air' && this.gliding) {
          this.glideTime += dt;
          const drop = p.y - ground;
          this.anim = this.glideTime < CUES.glideOpen.length ? 'glideOpen' : drop < 5 && water2 < ground ? 'glideLand' : iz > 0.3 ? 'glideDive' : iz < -0.3 ? 'glideBrake' : 'glide';
        }
        else if (this.state === 'air' && (this.airTime > 0.1 || this.vel.y > 3)) this.anim = this.vel.y > 0 ? 'jump' : 'fall';
        else if (this.sliding) this.anim = 'fall';
        else if (this.dash) this.anim = this.dash.anim;
        else if (this.gestureTime > 0 && this.state === 'ground' && !this.touch.step) this.anim = this.gestureAnim;
        else this.anim = this.speed > 0.35 ? (this.speed > 5.6 ? 'run' : 'walk') : this.crouching ? 'crouch' : 'idle';
        animSpeed = this.state === 'swim' && this.dive > 0.5 ? Math.hypot(this.speed, this.swimRise) : this.speed;
        if (this.state === 'ground' && !this.sliding) {
          // how the ground rises under the feet, in the character's own frame, so the legs can follow it
          const fx2 = Math.sin(this.yaw), fz2 = Math.cos(this.yaw), e = 0.22;
          slopeF = (w.groundAt(p.x + fx2 * e, p.z + fz2 * e, p.y) - w.groundAt(p.x - fx2 * e, p.z - fz2 * e, p.y)) / (2 * e);
          slopeS = (w.groundAt(p.x + fz2 * e, p.z - fx2 * e, p.y) - w.groundAt(p.x - fz2 * e, p.z + fx2 * e, p.y)) / (2 * e);
        }
      }
      const ax = p.x + Math.sin(this.yaw) * 1.5, az = p.z + Math.cos(this.yaw) * 1.5;
      this.steepAhead = this.state === 'ground' && ((!this.autoClimb && this.wallTime > 0.1 && !!this.facade.find(this.move.x, this.move.z, 0.42)) || this.pushTime > 0.05 || (onTerrain && w.terrainAt(ax, az) > p.y + 0.5 && w.terrainSteepAt(ax, az) < STEEP_ENTER));
    }

    this.settle(dt, time, wantLean, wantOffset, tiltX, tiltZ, slopeF, slopeS, animSpeed);
  }

  /** The end of every step: the body eases into how it leans, and the character is put where the player is. */
  private settle(dt: number, time: number, wantLean: number, wantOffset: number, tiltX: number, tiltZ: number, slopeF: number, slopeS: number, animSpeed: number): void {
    const p = this.pos, w = this.world;
    const kb = 1 - Math.exp(-dt * 8);
    const lean0 = this.lean;
    this.lean += (wantLean - this.lean) * kb;
    this.offset += (wantOffset - this.offset) * (wantOffset > this.offset ? 1 - Math.exp(-dt * 22) : kb);
    if (this.state === 'wall' && !this.facade.on && this.lean > lean0) {          // do not lie down into boards either
      const now = this.climberInside(p.x, p.y, p.z), lean1 = this.lean;
      if (now > 0.02) { this.lean = lean0; if (this.climberInside(p.x, p.y, p.z) >= now) this.lean = lean1; }
    }
    this.slopeF += (THREE.MathUtils.clamp(slopeF, -1.3, 1.3) - this.slopeF) * (1 - Math.exp(-dt * 14));
    this.slopeS += (THREE.MathUtils.clamp(slopeS, -1.3, 1.3) - this.slopeS) * (1 - Math.exp(-dt * 14));
    const c = this.character;
    c.slopeFwd = this.slopeF; c.slopeSide = this.slopeS;
    c.style = this.state !== 'ground' ? '' : this.wading ? 'wade' : this.crouching ? 'sneak' : '';
    this.step(dt);
    // hanging on a rock face: lie along it, a hand's width off the surface
    c.root.position.set(p.x + this.out.x * this.offset, p.y + this.out.y * this.offset, p.z + this.out.z * this.offset);
    this.tiltX += (tiltX - this.tiltX) * kb; this.tiltZ += (tiltZ - this.tiltZ) * kb;
    c.root.rotation.set(this.lean + this.tiltX + (this.state === 'pose' ? this.poseRock : 0), this.yaw, this.tiltZ);
    const rungs = this.state === 'tree' && this.anim !== 'pick' ? this.tree?.rungs : undefined;
    c.climbAt(rungs ? this.treeH / Grasp.stride(rungs) : null);
    c.update(dt, this.anim, animSpeed, this.vel.y, time);
    // hands and feet on the bark or the rock itself or round the rungs of a ladder
    const t = this.state === 'tree' && !this.over ? this.tree : null;
    if (t && t.fixed === undefined) this.grasp.trunk(c, (y, o) => t.trunkAt(y - t.baseY, o), this.treeAng, this.anim === 'climb', dt);
    else if (this.facade.on) this.grasp.wall(c, w, this.facade, this.anim === 'wall' && !this.facade.way, dt);
    else if (rungs && this.tree) this.grasp.ladder(c, (h, o) => this.tree!.trunkAt(h, o), rungs, this.treeH, this.treeAng, c.hips, animSpeed !== 0, this.over ? 1 - THREE.MathUtils.smoothstep(this.over.t, 0.2, 0.55) : 1, dt);
    else if (this.state === 'wall') this.grasp.rock(c, w, this.out, this.anim === 'wall', dt);
    else this.grasp.off();
  }

  /**
   * First person: the legs under a body that always faces the look. They turn up to 55 degrees towards the way it moves,
   * walk in reverse when that is behind, and on the spot stay where they stand until the look has turned well past them.
   */
  private step(dt: number): void {
    const c = this.character, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    if (this.look === null || (this.state !== 'ground' && this.state !== 'air') || this.gliding) {
      this.feet = this.yaw; c.backwards = false;
      c.heading += -c.heading * (1 - Math.exp(-dt * 12));
      if (Math.abs(c.heading) < 0.002) c.heading = 0;
      return;
    }
    let want = 0;
    if (this.speed > 0.35 && !this.busy) {
      let a = wrap(Math.atan2(this.vel.x, this.vel.z) - this.yaw);
      // (a little past the side before the gait turns round, so a sidestep does not flicker between the two)
      if (Math.abs(a) > (c.backwards ? 1.5 : 1.9)) { c.backwards = true; a = wrap(a + Math.PI); } else c.backwards = false;
      want = THREE.MathUtils.clamp(a, -0.95, 0.95);
      this.stepping = true;
      c.heading += (want - c.heading) * (1 - Math.exp(-dt * 10));
    } else {
      c.backwards = false;
      const off = wrap(this.feet - this.yaw);
      if (Math.abs(off) > 0.75) this.stepping = true; else if (Math.abs(off) < 0.06) this.stepping = false;
      c.heading = THREE.MathUtils.clamp(this.stepping ? off * Math.exp(-dt * 9) : off, -1.1, 1.1);
    }
    this.feet = this.yaw + c.heading;
  }
}
