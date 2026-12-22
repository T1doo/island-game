import * as THREE from 'three';
import { frameQuats, makeClip, type AnimLibrary } from './clips';
import { footballClips } from './footballPoses';
import { buildActClips } from './acts';
import { mouthOf } from './face';
import { buildNpcClips } from './npcPoses';
import { buildMoveClips, FIDGETS } from './moves';
import { buildPoseClips, DANCES, PoseRig } from './poses';

/** Animation names the game can ask for. Anything else plays as 'idle'. */
export type Anim =
  | 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'swim' | 'tread' | 'crawl' | 'flutter'
  | 'climb' | 'wall' | 'sit' | 'lie' | 'lounge' | 'wave' | 'dance' | 'cheer' | 'pick'
  | 'zip' | 'glide' | 'fly' | 'hang' | 'aim' | 'bar'
  | 'paddle' | 'prone' | 'surf' | 'surfToe' | 'surfHeel' | 'surfTuck' | 'surfAir'
  | 'peel' | 'bite' | 'bite2' | 'bite3' | 'nibble' | 'crack' | 'drink' | 'sip' | 'toss' | 'lunge'
  | 'fishIdle' | 'fishCast' | 'fishStrike' | 'fishFight' | 'fishShow' | 'fishMiss' | 'pitonDrive'
  | 'glideOpen' | 'glideDive' | 'glideBrake' | 'glideLand'
  | 'chair' | 'chairTable' | 'chairEat' | 'chairSip' | 'eat' | 'harvest' | 'take' | 'throw' | 'chop' | 'carry' | 'push' | 'crouch' | 'talk' | 'yes' | 'no' | 'interact' | 'plant' | 'water' | 'kneel' | 'foldArms'
  | 'drive' | 'driveL' | 'driveR' | 'helm' | 'helmL' | 'helmR' | 'pilot'
  | 'steer' | 'steerL' | 'steerR' | 'gunner'
  | 'kick' | 'kickPass' | 'goalCheer' | 'keeperReady' | 'keeperSet' | 'keeperShuffle' | 'keeperShuffleR' | 'keeperDiveL' | 'keeperDiveR' | 'keeperUpL' | 'keeperUpR';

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
  climb: { clip: 'climb', fade: 0.25, phase: 1.0 }, wall: { clip: 'wall', fade: 0.25, phase: 1.5 }, lunge: { clip: 'lunge', fade: 0.07 },
  sit: { clip: 'sit', fade: 0.4 }, lie: { clip: 'lie', fade: 0.5 }, lounge: { clip: 'lounge', fade: 0.45 },
  wave: { clip: 'wave', fade: 0.2 }, dance: { clip: 'dance', fade: 0.25 }, cheer: { clip: 'cheer', fade: 0.15 }, pick: { clip: 'pick', fade: 0.25 },
  chair: { clip: 'chairIdle', fade: 0.4 }, chairTable: { clip: 'chairTable', fade: 0.35 }, chairEat: { clip: 'chairEat', fade: 0.18 }, chairSip: { clip: 'chairSip', fade: 0.18 }, eat: { clip: 'eat', fade: 0.2 }, harvest: { clip: 'harvest', fade: 0.2 }, take: { clip: 'take', fade: 0.15 },
  throw: { clip: 'throw', fade: 0.15 }, chop: { clip: 'chop', fade: 0.2 }, carry: { clip: 'carry', fade: 0.25, rate: (s) => 0.4 + s * 0.45 },
  push: { clip: 'push', fade: 0.25 }, crouch: { clip: 'crouch', fade: 0.25 }, talk: { clip: 'talk', fade: 0.3 }, yes: { clip: 'yes', fade: 0.2 }, no: { clip: 'no', fade: 0.2 },
  zip: { clip: 'zip', fade: 0.12 }, glide: { clip: 'glide', fade: 0.6 }, glideDive: { clip: 'glideDive', fade: 0.7 }, glideBrake: { clip: 'glideBrake', fade: 0.55 }, glideLand: { clip: 'glideLand', fade: 0.5 }, glideOpen: { clip: 'glideOpen', fade: 0.12 }, fly: { clip: 'fly', fade: 0.3 }, hang: { clip: 'hang', fade: 0.35 }, bar: { clip: 'bar', fade: 0.15 }, aim: { clip: 'aim', fade: 0.1 },
  drive: { clip: 'drive', fade: 0.3 }, driveL: { clip: 'driveL', fade: 0.3 }, driveR: { clip: 'driveR', fade: 0.3 }, pilot: { clip: 'pilot', fade: 0.35 },
  helm: { clip: 'helm', fade: 0.3 }, helmL: { clip: 'helmL', fade: 0.3 }, helmR: { clip: 'helmR', fade: 0.3 },
  steer: { clip: 'steer', fade: 0.35 }, steerL: { clip: 'steerL', fade: 0.45 }, steerR: { clip: 'steerR', fade: 0.45 }, gunner: { clip: 'gunner', fade: 0.35 },
  paddle: { clip: 'paddle', fade: 0.3 }, prone: { clip: 'prone', fade: 0.4 }, surf: { clip: 'surf', fade: 0.32 }, surfToe: { clip: 'surfToe', fade: 0.28 }, surfHeel: { clip: 'surfHeel', fade: 0.28 },
  surfTuck: { clip: 'surfTuck', fade: 0.25 }, surfAir: { clip: 'surfAir', fade: 0.16 },
  interact: { clip: 'interact', fade: 0.2 }, plant: { clip: 'plant', fade: 0.25 }, water: { clip: 'water', fade: 0.25 }, kneel: { clip: 'kneel', fade: 0.3 }, foldArms: { clip: 'foldArms', fade: 0.3 },
  kick: { clip: 'kick', fade: 0.06 }, kickPass: { clip: 'kickPass', fade: 0.06 }, goalCheer: { clip: 'goalCheer', fade: 0.12 },
  keeperReady: { clip: 'keeperReady', fade: 0.15 }, keeperSet: { clip: 'keeperReady', fade: 0 },      // Set: straight on from the end of keeperUp, while the root moves over
  keeperShuffle: { clip: 'keeperShuffle', fade: 0.1 }, keeperShuffleR: { clip: 'keeperShuffleR', fade: 0.1 },
  keeperDiveL: { clip: 'keeperDiveL', fade: 0.05 }, keeperDiveR: { clip: 'keeperDiveR', fade: 0.05 }, keeperUpL: { clip: 'keeperUpL', fade: 0.05 }, keeperUpR: { clip: 'keeperUpR', fade: 0.05 },
};

/** getting into and out of a pose from standing: the clip played in between */
const ENTER: Record<string, string> = { sit: 'sitDown', lie: 'lieDown' };
const EXIT: Record<string, string> = { sit: 'sitUp', lie: 'lieUp' };
const UPRIGHT = new Set(['idle', 'walk', 'run']);
/** states that are one movement, not a loop: they start from their first frame every time they are asked for */
const RESTART = new Set(['lunge', 'chairEat', 'chairSip', 'peel', 'bite', 'bite2', 'bite3', 'nibble', 'crack', 'drink', 'sip', 'toss', 'fishCast', 'fishStrike', 'fishShow', 'fishMiss', 'pitonDrive', 'glideOpen',
  'kick', 'kickPass', 'goalCheer', 'keeperDiveL', 'keeperDiveR', 'keeperUpL', 'keeperUpR']);
const FINGER = /^(index|middle|ring|pinky|thumb)_/;

/** walking gaits: clip, the speed it was animated for (m/s at full size) */
const GAITS: [string, number][] = [['walk', 1.45], ['jog', 3.5], ['sprint', 6.6]];

/** The finished clips of each body: every character with that body plays the same set, so they are worked out once. */
const CLIPS = new WeakMap<THREE.Object3D, Map<string, THREE.AnimationClip>>();

function clipsFor(lib: AnimLibrary, pelvisHeight: number, pristine: THREE.Object3D): Map<string, THREE.AnimationClip> {
  const known = CLIPS.get(pristine);
  if (known) return known;
  const clips = new Map<string, THREE.AnimationClip>();
  CLIPS.set(pristine, clips);
  const k = pelvisHeight / lib.pelvisRest[2];
  for (const raw of lib.clips.values()) clips.set(raw.name === 'idle' ? 'ready' : raw.name, makeClip(raw, k));
  const fist = frameQuats(lib.clips.get('jog')!, 0, (b) => FINGER.test(b));
  const rig = new PoseRig(pristine, fist);
  for (const c of [...buildPoseClips(rig), ...buildMoveClips(rig), ...buildActClips(rig, mouthOf(pristine)), ...buildNpcClips(rig), ...footballClips(rig)]) clips.set(c.name, c);
  // the library walks and runs with clenched fists: open the hands, more at a stroll than at a sprint
  const open = new Map<string, THREE.Quaternion>();
  pristine.traverse((o) => { if (FINGER.test(o.name)) open.set(o.name, o.quaternion.clone()); });
  const q = new THREE.Quaternion();
  for (const [name, amount] of [['walk', 0.72], ['jog', 0.5], ['sprint', 0.25], ['jumpLoop', 0.5], ['jumpStart', 0.5], ['jumpLand', 0.5]] as [string, number][]) {
    for (const t of clips.get(name)?.tracks ?? []) {
      const rest = open.get(t.name.split('.')[0]);
      if (!rest || !t.name.endsWith('.quaternion')) continue;
      for (let i = 0; i < t.values.length; i += 4) q.fromArray(t.values, i).slerp(rest, amount).toArray(t.values, i);
    }
  }
  // rising after take-off: the stretched pose at the end of the jump-start clip
  const js = lib.clips.get('jumpStart');
  if (js) clips.set('jumpUp', makeClip(js, k, 'jumpUp', js.duration * 0.62, js.duration * 0.62));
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
  private once: { name: string; left: number; fade: number } | null = null;
  private prev = 'idle';
  /** Seconds since the current state began. */
  stateTime = 0;
  private airTime = 0;
  private fallFor = 0;
  private held = 'idle';
  private danceIndex = 0;
  /** Whether the character may stretch, look about and so on while it stands: false with something in its hands. */
  restless = true;
  /** With a hat on, some of that would go through the brim. */
  hat = false;
  private boredIn = 8 + Math.random() * 8; private lastFidget = '';
  /** current vertical offset of the model for the playing state (metres, before scaling) */
  lift = 0;

  constructor(private model: THREE.Object3D, lib: AnimLibrary, pelvisHeight: number, pristine: THREE.Object3D, private scale: number) {
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = clipsFor(lib, pelvisHeight, pristine);
  }

  get danceName(): string { return DANCES[this.danceIndex].name; }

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
    if (this.once && this.once.name.startsWith('idle') && anim !== 'idle') this.once = null;
    if (anim !== 'idle' || this.once || !this.restless) this.boredIn = Math.max(this.boredIn, 7 + Math.random() * 7);
    else if ((this.boredIn -= dt) < 0) {
      const can = FIDGETS.filter((f) => f.clip !== this.lastFidget && !(f.bare && this.hat));
      this.lastFidget = can[Math.floor(Math.random() * can.length)].clip;
      this.boredIn = 9 + Math.random() * 12;
      this.playOnce(this.lastFidget, 1, 0.3);
    }
    if (anim === 'jump' || anim === 'fall') this.airTime += dt;
    else {
      // a real fall ends in a landing crouch; hops just blend out
      if ((this.prev === 'fall' || this.prev === 'jump') && anim === 'idle' && this.airTime > 0.45) { this.playOnce('jumpLand', 1.5, 0.25); const a = this.actions.get('jumpLand'); if (a) a.time = 0.12; }
      this.airTime = 0;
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
      want.set(a, 1 - u); want.set(b, u);
      const da = this.clips.get(a)!.duration, db = this.clips.get(b)!.duration;
      const stride = sa * da * (1 - u) + sb * db * u;                 // metres per cycle at this blend
      const minRate = 0.55 / (da * (1 - u) + db * u);                 // never slower than about half speed, even when pushing uphill
      this.gaitPhase = (this.gaitPhase + dt * Math.max(s / stride, minRate)) % 1;
      fade = 0.18;
    } else {
      const st = STATES[anim] ?? (this.clips.has(anim) ? { clip: anim } : STATES.idle);
      const air = anim === 'jump' || anim === 'fall';
      const clip = anim === 'dance' ? DANCES[this.danceIndex].clip : st.clip;
      // in the air the body is stretched while it still rises and gathers itself as it comes down
      const up = air && this.clips.has('jumpUp') ? THREE.MathUtils.clamp(vy / 3.5, 0, 1) : 0;
      const long = anim === 'fall' ? THREE.MathUtils.smoothstep(this.airTime, 0.75, 1.3) : 0;
      want.set(clip, (1 - up) * (1 - long));
      if (long > 0) want.set('flail', long);
      if (up > 0) want.set('jumpUp', up);
      fade = st.fade ?? 0.25;
      lift = st.lift ?? 0;
      const a = this.action(clip);
      if (a) {
        if (st.phase) { this.climbPhase = (((this.climbPhase + (dt * speed) / st.phase) % 1) + 1) % 1; a.timeScale = 0; a.time = this.climbPhase * a.getClip().duration; }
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
      const gait = GAITS.find((g) => g[0] === name);
      if (gait && w > 0) { a.timeScale = 0; a.time = this.gaitPhase * a.getClip().duration; }
    }
    this.mixer.update(dt);
  }
}
