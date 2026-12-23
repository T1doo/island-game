import * as THREE from 'three';
import { frameQuats, makeClip, type AnimLibrary } from './clips';
import { footballClips } from './footballPoses';
import { seafallClips } from './seafallPoses';
import { buildActClips } from './acts';
import { buildEmoteClips, ROLL } from './emotes';
import { grownOf } from './child';
import { mouthOf } from './face';
import { buildNpcClips } from './npcPoses';
import { buildMoveClips, FIDGETS } from './moves';
import { buildDanceClips } from './dances';
import { buildPoseClips, DANCES, PoseRig } from './poses';

/** Animation names the game can ask for. Anything else plays as 'idle'. */
export type Anim =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'swim' | 'tread' | 'crawl' | 'flutter'
  | 'climb' | 'ladder' | 'wall' | 'sit' | 'lie' | 'bed' | 'lounge' | 'wave' | 'dance' | 'cheer' | 'pick'
  | 'zip' | 'glide' | 'fly' | 'hang' | 'aim' | 'bar'
  | 'paddle' | 'prone' | 'surf' | 'surfToe' | 'surfHeel' | 'surfTuck' | 'surfAir'
  | 'peel' | 'bite' | 'bite2' | 'bite3' | 'nibble' | 'crack' | 'drink' | 'sip' | 'toss' | 'lunge'
  | 'fishIdle' | 'fishCast' | 'fishStrike' | 'fishFight' | 'fishShow' | 'fishKeep' | 'fishFree' | 'fishMiss' | 'roast' | 'roastTurn' | 'pitonDrive'
  | 'glideOpen' | 'glideDive' | 'glideBrake' | 'glideLand'
  | 'chair' | 'chairTable' | 'chairEat' | 'chairSip' | 'eat' | 'harvest' | 'take' | 'throw' | 'chop' | 'carry' | 'push' | 'crouch' | 'talk' | 'yes' | 'no' | 'interact' | 'plant' | 'water' | 'kneel' | 'foldArms'
  | 'drive' | 'driveL' | 'driveR' | 'helm' | 'helmL' | 'helmR' | 'pilot' | 'bike'
  | 'bellPullL' | 'bellPullR' | 'drumming' | 'cranking' | 'ropeRing' | 'brush' | 'footplate' | 'shovel' | 'shovelUp' | 'cueAim' | 'rodsHold' | 'dartAim'
  | 'e_clap' | 'e_beckon' | 'e_salute' | 'e_thumbs' | 'e_kiss' | 'e_whistle' | 'e_highfive' | 'e_shrug' | 'e_facepalm' | 'e_cry' | 'e_stomp' | 'e_surprise' | 'e_pushup' | 'e_jacks' | 'e_yoga' | 'e_handstand' | 'e_cartwheel' | 'e_backflip'
  | 'e_meditate' | 'e_hug' | 'e_belly' | 'e_dry' | 'e_shower' | 'e_soak' | 'e_pant' | 'e_shiver' | 'e_warm' | 'e_breathe' | 'e_wade' | 'roll' | 'crouchWalk' | 'n_heart' | 'n_bow' | 'n_laugh' | 'n_think' | 'n_point' | 'n_vee' | 'n_score' | 'n_taichi' | 'n_haul'
  | 'steer' | 'steerL' | 'steerR' | 'gunner' | 'ride' | 'rideLight' | 'rideUp' | 'rideDown' | 'rideUpR' | 'rideDownR'
  | 'kick' | 'kickPass' | 'goalCheer' | 'keeperReady' | 'keeperSet' | 'keeperShuffle' | 'keeperShuffleR' | 'keeperDiveL' | 'keeperDiveR' | 'keeperUpL' | 'keeperUpR'
  | 'birdStand' | 'birdSky';

/** Every finger bone (both bodies share the skeleton): its turn in a flat hand and in a fist. */
export const FINGERS = new Map<string, [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion]>();
/** The library's fist is closed round a stick. With nothing in it, each joint goes this much further, but for the thumb. */
const CLENCH = [1.18, 1.34, 1.12];
function clench(name: string, open: THREE.Quaternion, shut: THREE.Quaternion): THREE.Quaternion {
  const k = name.startsWith('thumb') ? 1 : CLENCH[+name.split('_')[1] - 1] ?? 1, d = open.clone().invert().multiply(shut);
  if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
  const half = Math.acos(Math.min(1, d.w)), s = Math.sin(half);
  if (s < 1e-4) return shut.clone();
  const t = Math.sin(half * k) / s;
  return open.clone().multiply(d.set(d.x * t, d.y * t, d.z * t, Math.cos(half * k)));
}

interface StateDef {
  clip: string;
  fade?: number;                       // seconds to blend in
  rate?: (speed: number) => number;    // playback speed from the speed argument
  phase?: number;                      // the clip is scrubbed by the speed argument instead of time: one cycle per `phase` units of it
  lift?: number;                       // raise the model (metres, before scaling) while this plays
}

const STATES: Record<string, StateDef> = {
  idle: { clip: 'idle', fade: 0.25 },
  jump: { clip: 'jumpLoop', fade: 0.12 }, fall: { clip: 'jumpLoop', fade: 0.2 },
  swim: { clip: 'swim', fade: 0.35, rate: (s) => 0.55 + s * 0.2, lift: 0.88 },
  tread: { clip: 'tread', fade: 0.4, lift: 1.05 }, crawl: { clip: 'crawl', fade: 0.4, rate: (s) => 0.55 + s * 0.2, lift: 0.88 }, flutter: { clip: 'flutter', fade: 0.4, rate: (s) => 0.5 + s * 0.22, lift: 0.88 },
  climb: { clip: 'climb', fade: 0.25, phase: 1.0 }, ladder: { clip: 'ladder', fade: 0.25, phase: 1.0 }, wall: { clip: 'wall', fade: 0.25, phase: 1.5 }, lunge: { clip: 'lunge', fade: 0.07 },
  sit: { clip: 'sit', fade: 0.4 }, lie: { clip: 'lie', fade: 0.5 }, bed: { clip: 'bed', fade: 0.6 }, lounge: { clip: 'lounge', fade: 0.45 },
  wave: { clip: 'wave', fade: 0.2 }, dance: { clip: 'dance', fade: 0.25 }, cheer: { clip: 'cheer', fade: 0.15 }, pick: { clip: 'pick', fade: 0.25 },
  chair: { clip: 'chairIdle', fade: 0.4 }, chairTable: { clip: 'chairTable', fade: 0.35 }, chairEat: { clip: 'chairEat', fade: 0.18 }, chairSip: { clip: 'chairSip', fade: 0.18 }, eat: { clip: 'eat', fade: 0.2 }, harvest: { clip: 'harvest', fade: 0.2 }, take: { clip: 'take', fade: 0.15 },
  throw: { clip: 'throw', fade: 0.15 }, chop: { clip: 'chop', fade: 0.2 }, carry: { clip: 'carry', fade: 0.25, rate: (s) => 0.4 + s * 0.45 },
  push: { clip: 'push', fade: 0.25 }, crouch: { clip: 'crouch', fade: 0.25 }, talk: { clip: 'talk', fade: 0.3 }, yes: { clip: 'yes', fade: 0.2 }, no: { clip: 'no', fade: 0.2 },
  zip: { clip: 'zip', fade: 0.12 }, glide: { clip: 'glide', fade: 0.6 }, glideDive: { clip: 'glideDive', fade: 0.7 }, glideBrake: { clip: 'glideBrake', fade: 0.55 }, glideLand: { clip: 'glideLand', fade: 0.5 }, glideOpen: { clip: 'glideOpen', fade: 0.12 }, fly: { clip: 'fly', fade: 0.3 }, hang: { clip: 'hang', fade: 0.35 }, bar: { clip: 'bar', fade: 0.15 }, aim: { clip: 'aim', fade: 0.1 },
  drive: { clip: 'drive', fade: 0.3 }, driveL: { clip: 'driveL', fade: 0.3 }, driveR: { clip: 'driveR', fade: 0.3 }, pilot: { clip: 'pilot', fade: 0.35 }, bike: { clip: 'bike', fade: 0.3 },
  helm: { clip: 'helm', fade: 0.3 }, helmL: { clip: 'helmL', fade: 0.3 }, helmR: { clip: 'helmR', fade: 0.3 },
  steer: { clip: 'steer', fade: 0.35 }, steerL: { clip: 'steerL', fade: 0.45 }, steerR: { clip: 'steerR', fade: 0.45 }, gunner: { clip: 'gunner', fade: 0.35 },
  ride: { clip: 'ride', fade: 0.35 }, rideLight: { clip: 'rideLight', fade: 0.45 }, rideUp: { clip: 'rideUp', fade: 0.12 }, rideDown: { clip: 'rideDown', fade: 0.06 }, rideUpR: { clip: 'rideUpR', fade: 0.12 }, rideDownR: { clip: 'rideDownR', fade: 0.06 },
  paddle: { clip: 'paddle', fade: 0.3 }, prone: { clip: 'prone', fade: 0.4 }, surf: { clip: 'surf', fade: 0.32 }, surfToe: { clip: 'surfToe', fade: 0.28 }, surfHeel: { clip: 'surfHeel', fade: 0.28 },
  surfTuck: { clip: 'surfTuck', fade: 0.25 }, surfAir: { clip: 'surfAir', fade: 0.16 },
  interact: { clip: 'interact', fade: 0.2 }, plant: { clip: 'plant', fade: 0.25 }, water: { clip: 'water', fade: 0.25 }, kneel: { clip: 'kneel', fade: 0.3 }, foldArms: { clip: 'foldArms', fade: 0.3 },
  footplate: { clip: 'footplate', fade: 0.3 }, shovel: { clip: 'shovel', fade: 0.25 }, shovelUp: { clip: 'shovelUp', fade: 0.25 },
  n_haul: { clip: 'n_haul', fade: 0.3, phase: 1 },
  cueAim: { clip: 'cueAim', fade: 0.3 }, rodsHold: { clip: 'rodsHold', fade: 0.25 }, dartAim: { clip: 'dartAim', fade: 0.25 },
  bellPullL: { clip: 'bellPullL', fade: 0.2 }, bellPullR: { clip: 'bellPullR', fade: 0.2 }, drumming: { clip: 'drumming', fade: 0.25 }, cranking: { clip: 'cranking', fade: 0.25 }, ropeRing: { clip: 'ropeRing', fade: 0.15 }, brush: { clip: 'brush', fade: 0.12 },
  e_clap: { clip: 'e_clap', fade: 0.16 }, e_cartwheel: { clip: 'e_cartwheel', fade: 0.06 }, e_backflip: { clip: 'e_backflip', fade: 0.08 }, e_handstand: { clip: 'e_handstand', fade: 0.1 }, e_surprise: { clip: 'e_surprise', fade: 0.05 }, e_pushup: { clip: 'e_pushup', fade: 0.2 },
  e_shower: { clip: 'e_shower', fade: 0.5 }, e_soak: { clip: 'e_soak', fade: 0.5 },
  e_belly: { clip: 'e_belly', fade: 0.45 }, e_hug: { clip: 'e_hug', fade: 0.4 }, e_meditate: { clip: 'e_meditate', fade: 0.4 }, roll: { clip: 'roll', fade: 0.07, rate: () => ROLL.clip / ROLL.length },
  kick: { clip: 'kick', fade: 0.06 }, kickPass: { clip: 'kickPass', fade: 0.06 }, goalCheer: { clip: 'goalCheer', fade: 0.12 },
  keeperReady: { clip: 'keeperReady', fade: 0.15 }, keeperSet: { clip: 'keeperReady', fade: 0 },      // Set: straight on from the end of keeperUp, while the root moves over
  keeperShuffle: { clip: 'keeperShuffle', fade: 0.1 }, keeperShuffleR: { clip: 'keeperShuffleR', fade: 0.1 },
  keeperDiveL: { clip: 'keeperDiveL', fade: 0.05 }, keeperDiveR: { clip: 'keeperDiveR', fade: 0.05 }, keeperUpL: { clip: 'keeperUpL', fade: 0.05 }, keeperUpR: { clip: 'keeperUpR', fade: 0.05 },
  birdStand: { clip: 'birdStand', fade: 0.3 }, birdSky: { clip: 'birdSky', fade: 0.12 },
};

/** Everything a body can be asked to do besides walking (tools/firstperson/poses.session.mjs goes through all of them). */
export const ANIMS = Object.keys(STATES);

/** getting into and out of a pose from standing: the clip played in between */
const ENTER: Record<string, string> = { sit: 'sitDown', roast: 'sitDown', lie: 'lieDown', bed: 'lieDown', e_hug: 'sitDown', e_meditate: 'sitDown', e_pushup: 'e_plankDown', e_belly: 'e_plankDown' };
const EXIT: Record<string, string> = { sit: 'sitUp', roast: 'sitUp', lie: 'lieUp', bed: 'lieUp', e_hug: 'sitUp', e_meditate: 'sitUp', e_pushup: 'e_plankUp', e_belly: 'e_plankUp' };
const UPRIGHT = new Set(['idle', 'walk', 'run']);
/** states that are one movement, not a loop: they start from their first frame every time they are asked for */
const RESTART = new Set(['rideUp', 'rideDown', 'rideUpR', 'rideDownR', 'n_score', 'lunge', 'chairEat', 'chairSip', 'peel', 'bite', 'bite2', 'bite3', 'nibble', 'crack', 'drink', 'sip', 'toss', 'fishCast', 'fishStrike', 'fishShow', 'fishKeep', 'fishFree', 'fishMiss', 'roastTurn', 'pitonDrive', 'glideOpen', 'bellPullL', 'bellPullR', 'shovel', 'shovelUp', 'ropeRing', 'brush', 'e_salute', 'e_thumbs', 'e_kiss', 'e_highfive', 'e_shrug', 'e_facepalm', 'e_surprise', 'e_handstand', 'e_cartwheel', 'e_backflip', 'e_breathe', 'roll',
  'kick', 'kickPass', 'goalCheer', 'keeperDiveL', 'keeperDiveR', 'keeperUpL', 'keeperUpR', 'birdSky']);
/** where in the walking cycle each foot comes down */
const STRIKE = { L: 0.96, R: 0.46 };
const FINGER = /^(index|middle|ring|pinky|thumb)_/;

/** walking gaits: clip, the speed it was animated for (m/s at full size) */
const GAITS: [string, number][] = [['walk', 1.45], ['jog', 3.5], ['sprint', 6.6]];

/** Other ways of getting along, in place of those: clip and metres per cycle. */
const STYLES: Record<string, [string, number]> = { wade: ['e_wade', 1.6], sneak: ['crouchWalk', 1.5] };
export type GaitStyle = '' | 'wade' | 'sneak';

/** The finished clips of each body: every character with that body plays the same set, so they are worked out once. */
const CLIPS = new WeakMap<THREE.Object3D, Map<string, THREE.AnimationClip>>();

function clipsFor(lib: AnimLibrary, pelvisHeight: number, pristine: THREE.Object3D): Map<string, THREE.AnimationClip> {
  const known = CLIPS.get(pristine);
  if (known) return known;
  const clips = new Map<string, THREE.AnimationClip>();
  CLIPS.set(pristine, clips);
  const grown = grownOf.get(pristine);
  if (grown) {
    // a child moves as the grown-up it was made from: the same turns of the bones, the hips lower and swinging less
    for (const [name, c] of clipsFor(lib, grown.pelvis, grown.scene)) clips.set(name, new THREE.AnimationClip(c.name, c.duration, c.tracks.map((t) => {
      if (t.name !== 'pelvis.position') return t;
      const own = t.clone(), v = own.values;
      for (let i = 0; i < v.length; i += 3) { v[i] = grown.to.x + (v[i] - grown.from.x) * grown.k; v[i + 1] = grown.to.y + (v[i + 1] - grown.from.y) * grown.k; v[i + 2] = grown.to.z + (v[i + 2] - grown.from.z) * grown.k; }
      return own;
    })));
    return clips;
  }
  const k = pelvisHeight / lib.pelvisRest[2];
  for (const raw of lib.clips.values()) clips.set(raw.name === 'idle' ? 'ready' : raw.name, makeClip(raw, k));
  const fist = frameQuats(lib.clips.get('jog')!, 0, (b) => FINGER.test(b));
  const rig = new PoseRig(pristine, fist);
  for (const c of [...buildPoseClips(rig), ...buildMoveClips(rig), ...buildActClips(rig, mouthOf(pristine)), ...buildEmoteClips(rig, mouthOf(pristine)), ...buildNpcClips(rig), ...buildDanceClips(rig), ...footballClips(rig), ...seafallClips(rig)]) clips.set(c.name, c);
  // the library walks and runs with clenched fists: open the hands, more at a stroll than at a sprint
  const open = new Map<string, THREE.Quaternion>();
  pristine.traverse((o) => { if (FINGER.test(o.name)) open.set(o.name, o.quaternion.clone()); });
  for (const [name, q] of open) { const shut = fist.get(name); if (shut) FINGERS.set(name, [q, shut.clone(), clench(name, q, shut)]); }
  const q = new THREE.Quaternion();
  for (const [name, amount] of [['walk', 0.72], ['jog', 0.5], ['sprint', 0.25], ['jumpLoop', 0.5], ['jumpStart', 0.5], ['jumpLand', 0.5]] as [string, number][]) {
    for (const t of clips.get(name)?.tracks ?? []) {
      const rest = open.get(t.name.split('.')[0]);
      if (!rest || !t.name.endsWith('.quaternion')) continue;
      for (let i = 0; i < t.values.length; i += 4) q.fromArray(t.values, i).slerp(rest, amount).toArray(t.values, i);
    }
  }
  // they also lean into every run like a sprinter: bring the chest up and keep the eyes on the horizon
  pristine.updateMatrixWorld(true);
  for (const [name, up] of [['jog', 0.25], ['sprint', 0.13]] as const) for (const [bone, share] of [['spine_01', -0.45], ['spine_02', -0.55], ['Head', 0.6]] as const) {
    const b = pristine.getObjectByName(bone), t = clips.get(name)?.tracks.find((x) => x.name === bone + '.quaternion');
    if (!b || !t) continue;
    // turned about the wearer's left-right axis, as the bone sees it
    const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(b.getWorldQuaternion(q).invert()), turn = new THREE.Quaternion().setFromAxisAngle(axis, up * share), k2 = new THREE.Quaternion();
    for (let i = 0; i < t.values.length; i += 4) k2.fromArray(t.values, i).multiply(turn).toArray(t.values, i);
  }
  return clips;
}

/** Chooses, blends and plays clips on one model. */
export class Animator {
  private mixer: THREE.AnimationMixer;
  private clips: Map<string, THREE.AnimationClip>;
  private actions = new Map<string, THREE.AnimationAction>();
  private weight = new Map<string, number>();
  private gaitPhase = 0;
  private climbPhase = 0;
  /** Where the walk/run cycle is, 0..1: the left foot comes down at 0, the right at 0.5. The footstep sounds follow it. */
  get gait(): number { return this.gaitPhase; }
  /** Where the climbing cycle is, 0..1: one reach of the hands at 0 and one at 0.5. */
  get climbCycle(): number { return this.climbPhase; }
  /** On a ladder the cycle is where the climber is on it, not how long they have climbed (see `Grasp.ladder`). */
  climbAt: number | null = null;
  private once: { name: string; left: number; fade: number } | null = null;
  private prev = 'idle';
  /** Seconds since the current state began. */
  stateTime = 0;
  private airTime = 0;
  private fallFor = 0;
  /** in the air after a jump (not a fall), with this leg in front, and how much of it is a running leap */
  private leapt = false; private lead: 'L' | 'R' = 'L'; private stride = 0;
  /** How it walks when not in the ordinary way. */
  style: GaitStyle = '';
  /** Something the body wants to do as soon as it stands still for a moment (shake off water, catch its breath). */
  urge = '';
  private stillFor = 0;
  private held = 'idle';
  private danceIndex = 0;
  /** Whether the character may stretch, look about and so on while it stands: false with something in its hands. */
  restless = true;
  get stirring(): boolean { return !!this.once; }
  /** Walk and run in reverse (first person: stepping back while looking ahead). */
  backwards = false;
  /** With a hat on, some of that would go through the brim. */
  hat = false;
  private boredIn = 8 + Math.random() * 8; private lastFidget = ''; private fidget = '';
  /** current vertical offset of the model for the playing state (metres, before scaling) */
  lift = 0;

  constructor(private model: THREE.Object3D, lib: AnimLibrary, pelvisHeight: number, pristine: THREE.Object3D, private scale: number) {
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = clipsFor(lib, pelvisHeight, pristine);
  }

  get danceName(): string { return DANCES[this.danceIndex].name; }
  get danceClip(): string { return DANCES[this.danceIndex].clip; }
  /** Beats into the current round of the dance, and how many there are to the round; null when nobody dances. */
  get danceBeat(): { at: number; round: number } | null {
    const d = DANCES[this.danceIndex], a = this.actions.get(d.clip);
    return a && a.isRunning() && a.getEffectiveWeight() > 0.3 ? { at: (a.time - d.beat[1]) / d.beat[0], round: a.getClip().duration / d.beat[0] } : null;
  }
  /** Hands or back on the ground, head down now and then. */
  get danceOnFloor(): boolean { return !!DANCES[this.danceIndex].floor; }

  /** What 'dance' plays from now on, by its clip; returns its name. */
  setDance(clip: string): string {
    const i = DANCES.findIndex((d) => d.clip === clip);
    if (i >= 0 && this.clips.has(clip)) this.danceIndex = i;
    return this.danceName;
  }

  /** Switch to the next dance; returns its name. */
  nextDance(): string {
    for (let i = 0; i < DANCES.length; i++) {
      this.danceIndex = (this.danceIndex + 1) % DANCES.length;
      if (this.clips.has(DANCES[this.danceIndex].clip)) break;
    }
    return DANCES[this.danceIndex].name;
  }

  /** How long standing up from a pose takes (seconds); 0 when there is nothing to wait for. */
  exitTime(anim: string): number { const c = EXIT[anim]; return c ? Math.max(0, this.duration(c) - 0.2) : 0; }

  has(name: string): boolean { return this.clips.has(name); }
  duration(name: string): number { return this.clips.get(name)?.duration ?? 0; }

  private action(name: string): THREE.AnimationAction | null {
    let a = this.actions.get(name);
    if (!a) {
      const c = this.clips.get(name);
      if (!c) return null;
      a = this.mixer.clipAction(c);
      this.actions.set(name, a);
      this.weight.set(name, 0);
    }
    return a;
  }

  /** Play a clip once over whatever is going on (a pick-up, a throw...). Returns its length in seconds. */
  playOnce(name: string, speed = 1, fade = 0.15): number {
    const clip = STATES[name]?.clip ?? name;
    const a = this.action(clip);
    if (!a) return 0;
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = speed;
    this.once = { name: clip, left: a.getClip().duration / speed, fade };
    return this.once.left;
  }

  cancelOnce(): void { this.once = null; }

  update(dt: number, anim: string, speed: number, vy: number): void {
    // a blip of 'fall' (stepping off a ledge, skidding on an edge) is not worth a change of pose
    if (anim === 'fall') {
      this.fallFor += dt;
      if (this.fallFor < 0.15 && this.held !== 'fall' && this.held !== 'jump') anim = this.held;
    } else this.fallFor = 0;
    this.held = anim;
    const want = new Map<string, number>();
    let fade = 0.25, lift = 0;
    const moving = anim === 'walk' || anim === 'run';
    if (this.once) {
      this.once.left -= dt;
      if (this.once.left <= this.once.fade || (moving && this.once.name === 'jumpLand')) this.once = null;
    }
    // nothing to do for a while: stretch, look out to sea, draw in the sand
    if (this.once && this.fidget === this.once.name && (anim !== 'idle' || !this.restless)) this.once = null;
    this.stillFor = anim === 'idle' ? this.stillFor + dt : 0;
    if (this.urge && this.stillFor > 0.45 && !this.once && this.restless) { this.fidget = this.clips.has(this.urge) ? this.urge : ''; if (this.fidget) this.playOnce(this.fidget, 1, 0.25); this.urge = ''; this.boredIn = 9 + Math.random() * 8; }
    if (anim !== 'idle' || this.once || !this.restless) this.boredIn = Math.max(this.boredIn, 7 + Math.random() * 7);
    else if ((this.boredIn -= dt) < 0) {
      const can = FIDGETS.filter((f) => f.clip !== this.lastFidget && !(f.bare && this.hat));
      this.lastFidget = can[Math.floor(Math.random() * can.length)].clip;
      this.boredIn = 9 + Math.random() * 12;
      this.fidget = this.lastFidget;
      this.playOnce(this.lastFidget, 1, 0.3);
    }
    if (anim === 'jump' || anim === 'fall') this.airTime += dt;
    else {
      if (this.airTime > 0 && (this.prev === 'fall' || this.prev === 'jump')) {
        // a real fall ends in a landing crouch, a hop in a give of the knees; a leap runs on over the leg that led it
        if (anim === 'idle' && this.airTime > 1.0) { this.playOnce('jumpLand', 1.5, 0.25); const a = this.actions.get('jumpLand'); if (a) a.time = 0.12; }
        else if (anim === 'idle' && this.airTime > 0.3) this.playOnce('landSoft', 1, 0.14);
        else if (moving && this.leapt) this.gaitPhase = STRIKE[this.lead];
      }
      this.airTime = 0; this.leapt = false;
    }

    // sitting and lying down go through a proper movement, and so does getting up again
    if (anim !== this.prev) {
      if (RESTART.has(anim)) { const a = this.action(anim); if (a) { a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } }
      if (ENTER[anim] && UPRIGHT.has(this.prev)) this.playOnce(ENTER[anim], 1, 0.12);
      else if (EXIT[this.prev] && UPRIGHT.has(anim)) this.playOnce(EXIT[this.prev], 1, 0.2);
      else if (this.once && (ENTER[this.prev] === this.once.name || EXIT[this.prev] === this.once.name)) this.once = null;
    }

    if (this.once) { want.set(this.once.name, 1); fade = this.once.fade; }
    else if (moving) {
      // blend the two gaits around the current speed, and scrub them by distance so the feet do not slide
      const s = speed / this.scale;
      let i = 0;
      while (i < GAITS.length - 2 && s > GAITS[i + 1][1]) i++;
      const [a, sa] = GAITS[i], [b, sb] = GAITS[i + 1];
      const u = THREE.MathUtils.clamp((s - sa) / (sb - sa), 0, 1);
      const style = this.style && this.clips.has(STYLES[this.style][0]) ? STYLES[this.style] : null;
      if (style) want.set(style[0], 1); else { want.set(a, 1 - u); want.set(b, u); }
      const da = this.clips.get(a)!.duration, db = this.clips.get(b)!.duration;
      const stride = style ? style[1] : sa * da * (1 - u) + sb * db * u;                 // metres per cycle at this blend
      const minRate = 0.55 / (style ? 1.2 : da * (1 - u) + db * u);                 // never slower than about half speed, even when pushing uphill
      this.gaitPhase = (this.gaitPhase + (this.backwards ? 1 - (dt * Math.max(s / stride, minRate)) % 1 : dt * Math.max(s / stride, minRate))) % 1;
      fade = 0.18;
    } else {
      const st = STATES[anim] ?? (this.clips.has(anim) ? { clip: anim } : STATES.idle);
      if (anim === 'jump' && this.prev !== 'jump') { this.leapt = true; this.lead = this.gaitPhase < 0.5 ? 'R' : 'L'; this.stride = THREE.MathUtils.smoothstep(speed, 1.6, 3.6); }
      const clip = anim === 'dance' ? DANCES[this.danceIndex].clip : st.clip;
      if (anim === 'jump' || (anim === 'fall' && (this.leapt || vy < -1))) {
        // stretched while it still rises, gathered at the top, reaching for the ground as it comes down; a very long way down it gropes about
        const long = THREE.MathUtils.smoothstep(this.airTime, 0.95, 1.5), v = vy / 7.4;
        const up = THREE.MathUtils.smoothstep(v, 0.2, 0.8), down = this.leapt ? THREE.MathUtils.smoothstep(-v, 0.1, 0.75) : 1, top = 1 - up - down;
        for (const [part, w] of [['Up', up], ['Top', top], ['Down', down]] as const) {
          if (w <= 0) continue;
          if (this.stride < 1 || !this.leapt) want.set('hop' + part, w * (1 - long) * (this.leapt ? 1 - this.stride : 1));
          if (this.stride > 0 && this.leapt) want.set('leap' + part + this.lead, w * (1 - long) * this.stride);
        }
        if (long > 0) want.set('flail', long);
      } else want.set(clip, 1);
      fade = st.fade ?? 0.25;
      lift = st.lift ?? 0;
      const a = this.action(clip);
      if (a) {
        if (st.phase) { this.climbPhase = ((((this.climbAt ?? this.climbPhase + (dt * speed) / st.phase)) % 1) + 1) % 1; a.timeScale = 0; a.time = this.climbPhase * a.getClip().duration; }
        else a.timeScale = st.rate ? st.rate(speed) : 1;
      }
    }
    this.stateTime = anim === this.prev ? this.stateTime + dt : 0;
    this.prev = anim;
    this.lift += (lift - this.lift) * (1 - Math.exp(-dt * 5));

    const k = fade === 0 ? 1 : 1 - Math.exp(-dt / Math.max(0.03, fade) * 3);
    for (const name of new Set([...want.keys(), ...this.actions.keys()])) {
      const a = this.action(name);
      if (!a) continue;
      const target = want.get(name) ?? 0;
      let w = this.weight.get(name) ?? 0;
      if (target > 0 && w === 0) {
        if (!(this.once && this.once.name === name) && !RESTART.has(name)) { a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; }
        a.play();
      }
      w += (target - w) * k;
      if (target === 0 && w < 0.004) { w = 0; a.stop(); }
      this.weight.set(name, w);
      a.setEffectiveWeight(w);
      const gait = name === 'walk' || name === 'jog' || name === 'sprint' || name === 'e_wade' || name === 'crouchWalk';
      if (gait && w > 0) { a.timeScale = 0; a.time = this.gaitPhase * a.getClip().duration; }
    }
    this.mixer.update(dt);
  }
}
