import * as THREE from 'three';
import { Character } from '../../player/Character';
import { restWhenHidden } from '../../render/passes';
import type { World } from '../../world/World';
import { HOMES } from '../village/lines';
import type { Models } from '../play/kit';
import { personaOf, type Persona } from './cast';
import { farModel } from './farModel';
import type { Nav, Route } from './Nav';
import { ACTS, type Act, type ActId, type Person, type Stop } from './people';
import { DRY } from './shelter';
import type { Spot } from './Spots';
import { TRAY } from '../../player/character/npcPoses';
import { shownOf, THINGS, thingsOf, Wardrobe, type ThingId } from './wear';

/** What an islander is told about the world every frame. */
export interface NpcFrame {
  hour: number;
  time: number;
  eye: THREE.Vector3;
  player: THREE.Vector3;
  /** the player's eyes, for looking back at them */
  playerHead: THREE.Vector3;
  /** where the player's camera is held while a picture is being composed: whoever is near looks into it */
  lens: THREE.Vector3 | null;
  /** can this place be seen by the camera? */
  sees: (p: THREE.Vector3, r: number) => boolean;
  /** it rains so hard that everybody looks for a roof */
  pouring?: boolean;
  /** a dry place for somebody, if there is one near enough */
  haven?: (n: Npc) => { spot: Spot; act: ActId } | null;
}

const VILLAGERS = new Set(Object.values(HOMES).flatMap((h) => h.who));
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), PQ = new THREE.Quaternion(), BQ = new THREE.Quaternion();
const LAMP = new THREE.Color();
/** eyes resting on whoever the head is turned to */
const AHEAD = { lookX: 0, lookY: 0 };
const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

const inside = (id: ActId): boolean => !!(ACTS[id] as Act).inside;

/** Clips that belong to a conversation and are played at most once in a row. */
export const GESTURES: Record<string, string> = { 笑: 'n_laugh', 指: 'n_point', 想: 'n_think', 谢: 'n_bow', 心: 'n_heart', 挥: 'wave', 摊: 'n_talkB', 点: 'yes', 摇: 'no', 跳: 'cheer', 耶: 'n_vee' };

/**
 * One islander: follows the day in people.ts from place to place, does there what they do, and stops for a chat.
 * Far away only the position is worked out; the closer, the more of the person there is.
 */
export class Npc {
  readonly persona: Persona;
  readonly character: Character;
  readonly wardrobe: Wardrobe;
  readonly pos = new THREE.Vector3();
  yaw = 0;
  /** set by the manager: 2 = the full model, 1 = the light one, 0 = nothing drawn */
  detail = 0;
  distance = 1e9;
  hidden = false;
  /** Not on the island at the moment (the merchant at sea); set by whoever knows. */
  away = false;
  mode: 'stay' | 'walk' | 'settle' | 'leave' = 'stay';
  /** someone with a post: their building is there and they can be in it */
  employed = false;
  /** in conversation with the player */
  talking = false;
  /** saying something right now (moves the hands) */
  speaking = false;
  /** something particular they are doing just now instead of what the hour asks for: they stay with it until it is taken away */
  cue: { clip: string; hold?: readonly ThingId[] } | null = null;
  /** what they are at while they talk with the player about it: a sheet of paper looked through (stories/Song.ts) */
  prop: { clip: string; hold: readonly ThingId[] } | null = null;
  /** part of something that is being played out (stories/Scene.ts): not to be spoken to */
  staged = false;
  /** something that moves has them with it (the driver of the train): where they stand on it, and what their hands are on once the body is posed */
  carried: { pos: THREE.Vector3; yaw: number; hands: ((ch: Character) => void) | null } | null = null;
  /** both hands are at something in the open (the rope of the big net): called once the body is posed */
  work: ((ch: Character) => void) | null = null;
  /** wanted quickly: they run until they are there */
  hurry = false;
  /** goes along with the player (stories/Follow.ts, which moves them): how fast just now */
  led: { pace: number } | null = null;
  /** the right hand is at something: a piece on a board (boards.ts) */
  grasp: { at: THREE.Vector3; stick: THREE.Vector3; knuckles: THREE.Vector3; bend: THREE.Vector3; weight: number } | null = null;
  /** somebody to look at, besides the player */
  lookAt: THREE.Vector3 | null = null;
  private stop = -1;
  private spot: Spot = { x: 0, z: 0, yaw: 0 };
  private actId: ActId = 'stand';
  /** where they stand in front of their place before they take it */
  private approach = new THREE.Vector3();
  private route: Route | null = null;
  private leg = 0;
  private glide = 0;
  private glideFrom = new THREE.Vector3(); private glideTo = new THREE.Vector3();
  private glideYaw = 0;
  private step = 0; private stepFor = 0;
  private speed = 0;
  private wait = 0; private side = 0;
  private anim = 'idle';
  private pace = 0;
  private due = 0;
  private gesture = { clip: '', left: 0 };
  private talkStep = 0;
  private warmth = 0;
  private hatted: boolean;
  private look = new THREE.Vector2(); private lookWeight = 0;
  private undo: { bone: THREE.Object3D; q: THREE.Quaternion }[] = [];
  private far: THREE.SkinnedMesh | null = null;
  /** taken off to sit down: the knees would come through it */
  private apron: THREE.Object3D | null = null;
  private skins: THREE.Object3D[] = [];
  private held: readonly ThingId[] | null = null;
  readonly ready: Promise<void>;

  constructor(readonly def: Person, private world: World, private nav: Nav, private spots: Map<string, Spot>, models: Models, skin: number) {
    this.day = def.day;
    this.persona = personaOf(def.id)!;
    this.character = new Character(def.look, skin);
    this.wardrobe = new Wardrobe(this.character, models, thingsOf(def));
    this.character.root.scale.setScalar(def.size ?? 1);
    this.hatted = (def.wear ?? []).some((w) => THINGS[w.id].place.on === 'head');
    this.character.root.visible = false;
    restWhenHidden(this.character.root);
    this.hidden = !!def.post;
    this.ready = this.wardrobe.ready.then(() => {
      const model = this.character.model!;
      model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) { this.skins.push(o); o.castShadow = false; } });
      this.far = farModel(model);
      model.add(this.far);
      this.apron = model.getObjectByName('Over_Apron') ?? null;
      if (!this.apron?.visible) this.apron = null;
      if (this.underLamps) this.wire();
      this.hold([]);
      this.setDetail(2);
      this.setDetail(0);
    });
  }

  // ---------------------------------------------------------------- lamp light, for those who work indoors or open their own door
  get underLamps(): string { return this.def.post?.building ?? (VILLAGERS.has(this.def.id) ? 'village' : ''); }
  /** The lamps of a building are baked into its walls, so its people carry their light in their own materials (as the goalkeeper does). */
  private lamps: THREE.Color[] = [];
  private plain: THREE.MeshStandardMaterial[] = [];
  readonly lampLight = new THREE.Color(0, 0, 0);

  private wire(): void {
    const own = (m: THREE.Mesh) => {          // these are shared with everybody: a copy, drawn by the same program
      const from = m.material as THREE.MeshStandardMaterial, c = from.clone();
      c.onBeforeCompile = from.onBeforeCompile; c.customProgramCacheKey = from.customProgramCacheKey;
      m.material = c; this.plain.push(c);
    };
    this.character.model!.traverse((o) => {
      const m = o as THREE.Mesh, mat = m.material as THREE.Material | undefined;
      if (!mat || Array.isArray(mat)) return;
      if (mat.userData.lamp) { if (!this.lamps.includes(mat.userData.lamp)) this.lamps.push(mat.userData.lamp); }
      else if (m === this.far || (m as THREE.InstancedMesh).isInstancedMesh) own(m);
    });
  }
  /** `to`: colour times strength where they stand; `near` 0..1: how much of it the player's own light already gives. */
  glow(to: THREE.Color, near: number, k: number): void {
    const s = Math.max(to.r, to.g, to.b), f = s > 1e-4 ? (Math.min(1, s * 0.32) / s) * (1 - 0.6 * near) : 0;
    this.lampLight.lerp(LAMP.copy(to).multiplyScalar(f), k);
    for (const l of this.lamps) l.copy(this.lampLight);
    for (const m of this.plain) m.emissive.copy(this.lampLight).multiplyScalar(0.3);
  }

  get act(): Act { return ACTS[this.actId]; }
  get height(): number { return this.character.height * (this.def.size ?? 1); }
  /** where the head is, for name tags, bubbles and glances */
  headAt(out: THREE.Vector3): THREE.Vector3 {
    const sit = this.mode === 'stay' && this.act.sit ? 0.74 : this.mode === 'stay' && this.anim === 'n_squat' ? 0.62 : 0.93;
    return out.set(this.pos.x, this.pos.y + this.height * sit, this.pos.z);
  }
  /** Is this what they are doing right now, undisturbed? */
  at(clip: string): boolean { return this.mode === 'stay' && !this.talking && !this.lookAt && this.gesture.left <= 0 && this.act.steps[this.step].a === clip; }
  get asleep(): boolean { return this.mode === 'stay' && !!this.act.asleep; }
  get playing(): boolean { return this.mode === 'stay' && !!this.act.music && !this.talking && !this.cue && this.anim.startsWith('n_strum'); }
  /** what they are at, at their place */
  get doing(): ActId | '' { return this.mode === 'stay' && !this.hidden ? this.actId : ''; }
  owns(id: ThingId): boolean { return this.wardrobe.things.has(id); }
  /** can be walked up to and spoken to */
  get about(): boolean { return !this.hidden && (this.mode === 'stay' || this.mode === 'walk'); }

  /** a guest of the player's (home/Visit.ts): they may walk into the house, which everybody else goes round */
  welcome = false;
  /** They cannot get to where they want to go. */
  get lost(): boolean { return (this.mode === 'walk' || this.mode === 'leave') && !!this.route?.failed; }
  /** Does another part of the game have a claim on them just now? */
  get taken(): boolean { return !!this.guest || !!this.led || this.staged || this.door; }
  /** They have taken the place they were asked to. */
  get settled(): boolean { return this.mode === 'stay' && !this.asked && !!this.guest; }

  /** set by the manager: does the player sit on this seat? */
  seatTaken: (x: number, z: number) => boolean = () => false;
  /** Is this seat theirs at the moment? */
  holds(x: number, z: number): boolean { return this.spot.seat !== undefined && this.mode !== 'leave' && !this.hidden && Math.hypot(this.spot.x - x, this.spot.z - z) < 0.45 && Math.hypot(this.pos.x - x, this.pos.z - z) < 3; }

  // ---------------------------------------------------------------- the day
  /** the stops of their day: their own, or with an evening on the beach put in (bayNight.ts, newYear.ts) */
  private day: readonly Stop[];
  /** Another plan for the day. Whatever they are at in both, they go on with. */
  plan(day: readonly Stop[]): void {
    if (day === this.day) return;
    const at = this.day[this.stop];
    this.day = day;
    if (at) this.stop = this.guest ? Math.max(0, day.indexOf(at)) : day.indexOf(at);        // -1: that is over, and they are where the new plan has them
  }
  private stopAt(hour: number): number {
    const d = this.day;
    let k = d.length - 1;
    for (let i = 0; i < d.length; i++) if (hour >= d[i].h) k = i;
    if (hour < d[0].h) k = d.length - 1;
    // a place in a building that is not loaded yet: they stay at the stop before it until it is
    for (let i = 0; i < d.length; i++) { const j = (k - i + d.length) % d.length, at = d[j].at; if (typeof at !== 'string' || this.spots.has(at)) return j; }
    return k;
  }

  /** Is that stop where they already are, only with something else to do? */
  private samePlace(i: number): boolean {
    const a = this.day[this.stop], b = this.day[i], same = typeof a.at === 'string' ? a.at === b.at : typeof b.at !== 'string' && a.at[0] === b.at[0] && a.at[1] === b.at[1];
    return same && (a.yaw ?? 0) === (b.yaw ?? 0) && !a.path && !b.path && !inside(a.do) && !inside(b.do);
  }

  private spotOf(i: number): Spot {
    const s = this.day[i];
    if (typeof s.at !== 'string') return { x: s.at[0], z: s.at[1], yaw: s.yaw ?? 0 };
    const known = this.spots.get(s.at);
    if (!known) { console.warn('[npc] no place called', s.at); return { x: this.pos.x, z: this.pos.z, yaw: 0 }; }
    return { ...known, yaw: known.yaw + (s.yaw ?? 0) };
  }

  /** The floor of a place, before anybody stands on it. */
  private floor(s: { x: number; z: number; y?: number }): number { return this.world.groundAt(s.x, s.z, (s.y ?? this.world.terrainAt(s.x, s.z)) + 0.3); }

  /** Where to stand before taking a place: right there if it is free, else in front of the seat or beside it. */
  private standBy(s: Spot): THREE.Vector3 {
    if (s.from) { const [x, z, y = this.world.terrainAt(x, z)] = s.from; return this.nav.free(x, z, y, 3, this.welcome) ?? new THREE.Vector3(x, y, z); }
    const front = s.seat === undefined ? 0 : 0.7, x = s.x + Math.sin(s.yaw) * front, z = s.z + Math.cos(s.yaw) * front, y = this.floor({ x, z, y: s.y ?? (s.seat !== undefined ? s.seat - 0.45 : undefined) });
    return this.nav.free(x, z, y, 3, this.welcome) ?? new THREE.Vector3(x, y, z);
  }

  /** Body origin and height for a place (sitting down is worked out as in Player.sitOn). */
  private body(s: Spot, out: THREE.Vector3): THREE.Vector3 {
    if (!this.welcome && this.nav.built(s.x, s.z, 0.3)) return out.copy(this.approach);      // a house stands there now: beside it
    if (s.seat === undefined) return out.set(s.x, this.floor(s), s.z);
    const h = this.height;
    return out.set(s.x + Math.sin(s.yaw) * 0.2 * h, s.seat - 0.285 * h, s.z + Math.cos(s.yaw) * 0.2 * h);
  }

  /** Be where the day has them at this hour, at once. */
  warp(hour: number): void {
    if (this.guest) { this.asked = false; this.spot = { ...this.guest.spot }; this.actId = this.guest.act; this.approach.copy(this.standBy(this.spot)); this.arrive(); return; }
    if (this.refuge) { this.spot = { ...this.refuge }; this.actId = this.nextAct; this.approach.copy(this.standBy(this.spot)); this.arrive(); return; }
    this.stop = this.stopAt(hour);
    this.spot = this.spotOf(this.stop);
    this.actId = this.day[this.stop].do;
    this.approach.copy(this.standBy(this.spot));
    this.arrive();
  }

  /** A house went up or came down: out from under it, and round it. */
  rebuilt(): void {
    if (this.stop < 0) return;
    if (this.welcome) { if (this.mode === 'walk') this.reroute(); return; }
    if (this.nav.built(this.pos.x, this.pos.z, 0.3) || this.nav.built(this.approach.x, this.approach.z, 0.3)) {
      const y = this.world.terrainAt(this.pos.x, this.pos.z), out = this.nav.free(this.pos.x, this.pos.z, y, 14);
      this.approach.copy(this.standBy(this.spot));
      if (out && this.nav.built(this.pos.x, this.pos.z, 0.3)) this.pos.copy(out);
      if (this.mode !== 'walk' && this.mode !== 'leave') { this.pos.copy(this.approach); this.mode = 'stay'; this.pace = 0; return; }
      this.reroute();
    } else if (this.route && (this.mode === 'walk' || this.mode === 'leave')) {
      const p = this.route.points;
      let cut = !this.route.done || this.route.failed;
      for (let k = Math.max(1, this.leg); k < p.length && !cut; k++) cut = this.nav.crosses(k === this.leg ? this.pos : p[k - 1], p[k]);
      if (cut) this.reroute();
    }
  }
  private reroute(): void { this.route = this.nav.find(this.pos, this.approach, this.welcome); this.leg = 1; this.mode = 'walk'; this.actId = this.nextAct; this.side = 0; }

  // ---------------------------------------------------------------- to and fro at one stop of the day
  private lap: { points: [number, number][]; next: number; halt: number; gone: number; held: number } | null = null;
  /** Along Stop.path. Returns true while they are on the move. */
  private pacing(dt: number, f: NpcFrame): boolean {
    const l = this.lap, s = this.day[this.stop];
    if (!l || this.lookAt || this.gesture.left > 0) { this.pace = 0; return false; }
    if (l.halt > 0) { l.halt -= dt; this.pace = 0; return false; }
    const [x, z] = l.points[l.next], w = this.world;
    V.set(x - this.pos.x, 0, z - this.pos.z);
    const left = V.length(), dir = Math.atan2(V.x, V.z);
    if (left < 0.15) {
      l.next = (l.next + 1) % l.points.length;
      if (++l.gone % (s.rest ?? 1) === 0) { l.halt = s.halt ?? 0; this.step = 0; this.stepFor = 0; }
      const p = l.points[l.next];
      if (this.nav.built(p[0], p[1], 0.4) || this.nav.crosses(this.pos, W.set(p[0], this.pos.y, p[1]))) this.lap = null;      // a house stands in the way now
      return true;
    }
    W.subVectors(f.player, this.pos);
    const ahead = W.x * Math.sin(dir) + W.z * Math.cos(dir), across = W.x * Math.cos(dir) - W.z * Math.sin(dir);
    if (Math.abs(W.y) < 1.4 && ahead > 0 && ahead < 1.1 && Math.abs(across) < 0.6) {          // the player in the way: the other way round
      this.pace = Math.max(0, this.pace - dt * 8);
      if ((l.held += dt) > 0.9) { l.held = 0; l.points = [...l.points].reverse(); l.next = (l.points.length - l.next) % l.points.length; }
    } else this.pace += ((s.pace ?? 1.1) - this.pace) * (1 - Math.exp(-dt * 4));
    const move = Math.min(left, this.pace * dt);
    this.yaw = turnTo(this.yaw, dir, 1 - Math.exp(-dt * 6));
    this.pos.x += (V.x / left) * move; this.pos.z += (V.z / left) * move;
    this.pos.y += (w.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.12) - this.pos.y) * (1 - Math.exp(-dt * 12));
    this.approach.copy(this.pos);
    return true;
  }

  /** told whenever a new step of what they do begins (Islanders has the bell ring) */
  onStep: (clip: string) => void = () => {};

  /** how many dances they have begun of their own accord */
  private danced = Math.floor(Math.random() * 5);
  private arrive(): void {
    this.body(this.spot, this.pos);
    this.yaw = this.spot.yaw;
    this.mode = 'stay'; this.route = null; this.pace = 0; this.hurry = false;
    this.hidden = !!this.act.inside;
    const d = this.day[this.stop];
    this.lap = d?.path && !this.round && !this.refuge && !this.guest ? { points: d.path, next: 0, halt: 0, gone: 0, held: 0 } : null;
    this.step = Math.floor(Math.random() * this.act.steps.length); this.stepFor = this.act.steps[this.step].t * Math.random();
  }

  // ---------------------------------------------------------------- asked over
  private guest: { spot: Spot; act: ActId } | null = null;
  private asked = false;
  /** Come and take this place, and stay there until asked again; with null, back to the day's business. */
  invite(to: { spot: Spot; act: ActId } | null): void { this.guest = to; this.asked = true; }
  /** Be here from one moment to the next, on the way to somebody; only where nobody sees it. */
  appear(at: THREE.Vector3, yaw: number): void {
    this.pos.copy(at); this.approach.copy(at); this.yaw = yaw;
    this.spot = { x: at.x, y: at.y, z: at.z, yaw }; this.guest = { spot: this.spot, act: 'stand' }; this.actId = 'stand'; this.asked = false;
    this.refuge = null; this.route = null; this.lap = null; this.answer = null; this.gesture.left = 0; this.pace = 0; this.side = 0;
    this.step = 0; this.stepFor = 0; this.hidden = false; this.mode = 'stay';
    if (this.stop < 0) this.stop = 0;
  }
  /** The same for somebody who may be at the other end of the island: with `from` they come round the corner there, out of sight a moment ago. */
  summon(to: { spot: Spot; act: ActId }, from: { x: number; z: number } | null): void {
    if (from) {
      const y = this.world.terrainAt(from.x, from.z);
      this.pos.copy(this.nav.free(from.x, from.z, y) ?? V.set(from.x, y, from.z)); this.approach.copy(this.pos);
      this.spot = { x: this.pos.x, z: this.pos.z, yaw: this.yaw }; this.actId = 'stand'; this.step = 0;
      this.mode = 'stay'; this.route = null; this.lap = null; this.refuge = null; this.hidden = false;
    }
    this.cue = null; this.hurry = true;
    this.invite(to);
  }
  /** Go along with the player from here on, or stop here: then they do what `invite` says, or what the hour asks for. */
  lead(on: boolean): void {
    if (on === !!this.led) return;
    this.led = on ? { pace: 0 } : null;
    this.mode = 'stay'; this.actId = 'stand'; this.route = null; this.lap = null; this.answer = null; this.gesture.left = 0; this.pace = 0; this.refuge = null; this.hidden = false;
    this.spot = { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw }; this.approach.copy(this.pos);
    if (!on) this.asked = true;
  }
  private answerCall(hour: number): void {
    this.asked = false;
    if (!this.guest) this.stop = this.stopAt(hour);
    const { spot, act } = this.guest ?? { spot: this.spotOf(this.stop), act: this.day[this.stop].do };
    if (Math.hypot(spot.x - this.spot.x, spot.z - this.spot.z) < 0.1 && this.actId === act && this.mode === 'stay') return;
    if (this.mode === 'stay') { this.go({ ...spot }, act); return; }
    this.spot = { ...spot }; this.approach.copy(this.standBy(this.spot)); this.nextAct = act; this.reroute();
  }

  // ---------------------------------------------------------------- somebody knocks
  /** at their own door, for a caller: whoever opened moves them (village/VillageLife.ts) */
  private door = false;
  /** Out of the room to the door (feet at `to`); with null, back to whatever the hour has them do. */
  answerDoor(to: { x: number; y: number; z: number; yaw: number } | null, hour = 0): void {
    this.door = !!to;
    if (!to) { this.warp(hour); return; }
    this.pos.set(to.x, to.y, to.z); this.yaw = to.yaw; this.approach.copy(this.pos);
    this.mode = 'stay'; this.route = null; this.lap = null; this.pace = 0; this.hidden = false; this.actId = 'stand'; this.step = 0; this.stepFor = 0;
  }
  /** The place whose four walls they are behind now, by its name; '' when they are out. */
  get inAt(): string { const at = this.placeNow; return this.hidden && this.mode === 'stay' && this.act.inside && !this.refuge && !this.guest && !this.led ? at : ''; }
  /** The name of the place this hour of their day belongs to. */
  get placeNow(): string { const at = this.day[this.stop]?.at; return typeof at === 'string' ? at : ''; }

  private leaveFor(i: number): void { this.stop = i; this.go(this.spotOf(i), this.day[i].do); }
  private go(to: Spot, act: ActId): void {
    const from = this.approach.clone();
    this.spot = to;
    const next = this.standBy(this.spot);
    this.route = this.nav.find(from, next, this.welcome);
    this.leg = 0;
    this.approach.copy(next);
    // get up and step clear of the seat (or out of the door) first
    this.glideFrom.copy(this.pos); this.glideTo.copy(from); this.glide = 0; this.glideYaw = this.yaw;
    this.mode = 'leave';
    this.nextAct = act;
  }

  // ---------------------------------------------------------------- rain
  /** the dry place they have gone to, or are on the way to */
  refuge: Spot | null = null;
  private dawdle = 2;
  /** out in the rain, with nothing over them */
  get soaked(): boolean { const at = this.day[this.stop]?.at; return !this.def.post && !this.refuge && !this.hidden && !this.act.inside && !(typeof at === 'string' && DRY.some((d) => at.startsWith(d)) && this.mode === 'stay'); }

  /** Off to a roof when it pours, and back to the day's business a little after it has stopped. True while the day has to wait. */
  private weather(dt: number, f: NpcFrame, unseen: boolean): boolean {
    if (this.refuge) {
      if (f.pouring) this.dawdle = 3 + Math.random() * 16;
      else if (this.mode === 'stay' && (this.dawdle -= dt) < 0) {
        this.refuge = null; this.hidden = false;
        const want = this.stopAt(f.hour);
        if (unseen) this.warp(f.hour); else this.leaveFor(want !== this.stop && this.day[want].far ? this.stop : want);
        this.dawdle = 1 + Math.random() * 4;
      }
      return !!this.refuge;
    }
    // (sitting down or getting up is finished first)
    if (!f.pouring || !this.soaked || this.cue || (this.mode !== 'stay' && this.mode !== 'walk') || (this.dawdle -= dt) > 0) return false;
    this.dawdle = 6;
    const to = f.haven?.(this);
    if (!to) return false;
    this.refuge = to.spot;
    if (unseen) { this.nextAct = to.act; this.warp(f.hour); }
    else if (this.mode === 'stay') this.go({ ...to.spot }, to.act);
    else { this.spot = { ...to.spot }; this.approach.copy(this.standBy(this.spot)); this.nextAct = to.act; this.reroute(); }
    return true;
  }
  private nextAct: ActId = 'stand';

  // ---------------------------------------------------------------- the round of a waiter
  /** The round, once their building is there; they walk it to and fro. */
  round: THREE.Vector3[] | null = null;
  /** which places of the round they are walking between, and the rest of the walk */
  private stops: number[] = [0];
  private pause = 6;
  private errand: { at: THREE.Vector3; done: () => void } | null = null;
  /** something on the tray */
  laden = false;

  /** Walk along the round to its place number `k`. Straight lines between neighbours are free, both ways. */
  private walkTo(k: number): void {
    const r = this.round!, walking = this.mode === 'walk', next = walking ? this.stops[Math.min(this.leg, this.stops.length - 1)] : this.stops[this.stops.length - 1], last = walking ? this.stops[Math.max(0, Math.min(this.leg, this.stops.length) - 1)] : next;
    // from between two places, off by whichever end is on the way
    const from = (k - next) * (next - last) >= 0 ? next : last, d = Math.sign(k - from), list = [last];
    for (let i = from; ; i += d) { list.push(i); if (i === k) break; }
    this.stops = list;
    this.route = { points: [this.pos.clone(), ...list.slice(1).map((i) => r[i])], done: true, failed: false };
    this.leg = 1;
    const p = this.route.points, a = p[p.length - 2], b = p[p.length - 1], far = Math.hypot(b.x - a.x, b.z - a.z);
    this.approach.copy(b);
    this.spot = { x: b.x, y: b.y, z: b.z, yaw: far > 0.1 ? Math.atan2(b.x - a.x, b.z - a.z) : this.yaw };
    this.nextAct = this.actId; this.mode = 'walk';
  }

  /** Bring something to a table: to the place of the round nearest to it. Returns about how many seconds the walk takes. */
  bring(at: THREE.Vector3, done: () => void): number {
    if (!this.round) return 0;
    this.errand = { at: at.clone(), done };
    this.laden = true;
    let k = 0;
    this.round.forEach((p, i) => { if (p.distanceTo(at) < this.round![k].distanceTo(at)) k = i; });
    if (this.mode === 'settle' || (this.mode === 'stay' && k === this.stops[this.stops.length - 1])) return 0.6;
    this.walkTo(k);
    const p = this.route!.points;
    return p.reduce((sum, q, i) => (i ? sum + q.distanceTo(p[i - 1]) : 0), 0) / 1.75 + 1;
  }

  private onRound(dt: number): void {
    if (this.mode !== 'stay') return;
    if (this.errand) {
      const { at, done } = this.errand;
      this.errand = null; this.laden = false; this.pause = 7;
      this.spot.yaw = Math.atan2(at.x - this.pos.x, at.z - this.pos.z);
      done();
    }
    this.pause -= dt;
    if (this.pause > 0 || this.gesture.left > 0 || this.lookAt) return;
    const r = this.round!, at = this.stops[this.stops.length - 1];
    let k = at;
    while (k === at) k = Math.floor(Math.random() * r.length);
    this.pause = 5 + Math.random() * 9;
    this.walkTo(k);
  }

  // ---------------------------------------------------------------- every frame
  /** Move through the day. Cheap; runs for everybody. */
  think(dt: number, f: NpcFrame): void {
    if (this.carried && this.stop >= 0) {
      const c = this.carried;
      if (!this.talking) this.yaw += wrapped(c.yaw - this.spot.yaw);
      this.pos.copy(c.pos); this.approach.copy(c.pos); this.spot.yaw = c.yaw; this.spot.x = c.pos.x; this.spot.y = c.pos.y; this.spot.z = c.pos.z;
      if (this.cue && !this.talking) this.yaw = c.yaw;
      if (this.detail > 0) this.character.root.position.copy(c.pos);
    }
    this.distance = Math.hypot(this.pos.x - f.eye.x, this.pos.y - f.eye.y, this.pos.z - f.eye.z);
    if (this.stop < 0) {
      const at = this.day[this.stopAt(f.hour)].at;
      if ((this.def.post && !this.employed) || (typeof at === 'string' && !this.spots.has(at))) return;       // the building is not there yet
      this.warp(f.hour);
    }
    if (this.led) return;
    if (this.talking || this.cue || this.door) { this.pace = 0; return; }
    if (this.answering(dt, f)) return;
    if (this.asked && (this.mode === 'stay' || this.mode === 'walk')) this.answerCall(f.hour);
    if (this.round) this.onRound(dt);
    const unseen = !this.round && (this.distance > 170 || (this.distance > 60 && !f.sees(this.pos, 2)));
    const want = this.guest || (!this.def.post && this.weather(dt, f, unseen)) ? this.stop : this.stopAt(f.hour);
    if (want !== this.stop && this.mode === 'stay') {
      const to = this.spotOf(want), there = Math.hypot(to.x - f.eye.x, to.z - f.eye.z);
      // nobody is watching either end: just be there
      if (unseen && there > 120) { this.warp(f.hour); return; }
      const { ways, far } = this.day[want];
      if (ways && (unseen || this.hidden)) {
        const way = ways.map(([x, z]) => new THREE.Vector3(x, this.world.terrainAt(x, z), z)).filter((p) => p.distanceTo(f.eye) > 18 && !f.sees(p, 3)).sort((a, b) => Math.hypot(a.x - to.x, a.z - to.z) - Math.hypot(b.x - to.x, b.z - to.z))[0];
        if (!way) return;
        this.pos.copy(this.nav.free(way.x, way.z, way.y) ?? way); this.approach.copy(this.pos);
        this.hidden = false;
        this.leaveFor(want);
        return;
      }
      if (far) {
        if ((unseen || this.hidden) && (there > 60 || !f.sees(V.set(to.x, to.y ?? this.world.terrainAt(to.x, to.z), to.z), 3))) this.warp(f.hour);
        return;
      }
      this.hidden = false;
      this.leaveFor(want);
    }
    if (this.mode === 'leave') {
      const far = Math.hypot(this.glideTo.x - this.glideFrom.x, this.glideTo.z - this.glideFrom.z);
      this.glide = Math.min(1, this.glide + dt / Math.max(0.35, far / 0.9));
      this.pos.lerpVectors(this.glideFrom, this.glideTo, this.glide);
      this.pace = 0;
      if (this.glide >= 1) { this.mode = 'walk'; this.actId = this.nextAct; this.leg = 1; }
    } else if (this.mode === 'walk') this.walk(dt, f, unseen);
    else if (this.mode === 'settle') {
      const far = Math.hypot(this.glideTo.x - this.glideFrom.x, this.glideTo.z - this.glideFrom.z);
      this.glide = Math.min(1, this.glide + dt / Math.max(0.5, far / 0.9));
      this.pos.lerpVectors(this.glideFrom, this.glideTo, this.glide);
      this.yaw = turnTo(this.glideYaw, this.spot.yaw, this.glide * this.glide * (3 - 2 * this.glide));
      this.pace = 0;
      if (this.glide >= 1) { this.arrive(); this.step = 0; this.stepFor = 0; }
    } else if (!this.pacing(dt, f)) {
      if (!this.lap) this.yaw = turnTo(this.yaw, this.spot.yaw, 1 - Math.exp(-dt * 4));
      this.stepFor += dt;
      if (this.stepFor > this.act.steps[this.step].t) { this.stepFor = 0; this.step = (this.step + 1) % this.act.steps.length; if (this.act.steps[this.step].a === 'dance') this.danced++; this.onStep(this.act.steps[this.step].a); }
    }
  }

  private walk(dt: number, f: NpcFrame, unseen: boolean): void {
    const r = this.route!;
    if (!r.done) { this.pace = 0; return; }
    if (r.failed) {               // no way on foot: be there when nobody is looking
      this.pace = 0;
      if (unseen || this.distance > 90) this.warp(f.hour);
      return;
    }
    if (unseen && Math.hypot(this.approach.x - f.eye.x, this.approach.z - f.eye.z) > 120) { this.warp(f.hour); return; }
    const goal = r.points[this.leg];
    if (!goal) {
      if (this.spot.seat !== undefined && this.seatTaken(this.spot.x, this.spot.z)) this.pace = 0;      // the player got there first: wait
      else this.begin();
      return;
    }
    V.subVectors(goal, this.pos).setY(0);
    // the player in the way: stop for a moment, then go round
    W.subVectors(f.player, this.pos);
    const dir = Math.atan2(V.x, V.z), ahead = W.x * Math.sin(dir) + W.z * Math.cos(dir), across = W.x * Math.cos(dir) - W.z * Math.sin(dir);
    const inWay = Math.abs(W.y) < 1.4 && ahead > -0.1 && ahead < 1.35 && Math.abs(across - this.side) < 0.62;
    if (inWay && ahead < 1.0 && this.wait < 0.7) { this.wait += dt; this.pace = Math.max(0, this.pace - dt * 5); }
    else {
      if (!inWay && this.wait > 0) this.wait = Math.max(0, this.wait - dt * 0.4);
      const want = inWay ? (across > 0 ? -0.75 : 0.75) : 0;
      this.side += (want - this.side) * (1 - Math.exp(-dt * 2.2));
      this.pace += ((this.def.runs || this.hurry ? 2.7 : this.errand ? 1.75 : this.refuge && f.pouring ? (this.persona.age > 60 ? 1.7 : 2.5) : 1.28) - this.pace) * (1 - Math.exp(-dt * 4));
    }
    const left = V.length(), move = Math.min(left, this.pace * dt);
    this.yaw = turnTo(this.yaw, dir, 1 - Math.exp(-dt * 7));
    if (left > 1e-4) {
      const nx = this.pos.x + (V.x / left) * move, nz = this.pos.z + (V.z / left) * move;
      let ox = 0, oz = 0;
      if (Math.abs(this.side) > 0.02) {      // the step aside, if there is room for it
        const px = Math.cos(dir) * this.side * Math.min(1, dt * 4), pz = -Math.sin(dir) * this.side * Math.min(1, dt * 4);
        if (inWay && this.nav.stand(nx + px, nz + pz, this.pos.y) !== null) { ox = px; oz = pz; }
      }
      this.pos.x = nx + ox; this.pos.z = nz + oz;
    }
    // feet on the ground: exactly when somebody is near enough to see it, along the path otherwise
    if (this.distance < 70) { const g = this.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.12); this.pos.y += (g - this.pos.y) * (1 - Math.exp(-dt * 12)); }
    else this.pos.y += (goal.y - this.pos.y) * Math.min(1, move / Math.max(left, 0.01));
    if (left - move < 0.12) { this.leg++; }
  }

  /** Arrived in front of the place: take it. */
  private begin(): void {
    this.body(this.spot, this.glideTo);
    this.glideFrom.copy(this.pos); this.glideYaw = this.yaw; this.glide = 0; this.side = 0;
    this.actId = this.refuge || this.guest ? this.nextAct : this.day[this.stop].do;
    this.mode = 'settle';
  }

  // ---------------------------------------------------------------- being drawn
  setDetail(d: number): void {
    if (d === this.detail) return;
    this.detail = d;
    const full = d === 2;
    this.character.root.visible = d > 0;
    if (d === 0) return;
    for (const o of this.skins) o.layers.set(full ? 0 : 31);
    if (this.far) this.far.visible = !full;
    this.wardrobe.setFar(!full);
  }

  /** The whole person with empty hands for a single picture somewhere else; call what comes back to have them as they were. */
  lend(): () => void {
    const d = this.detail, held = this.held;
    this.setDetail(2); this.hold([]);
    return () => { this.setDetail(d < 0 ? 0 : d); if (held) this.hold(held); };
  }

  /** Every part at once, light model included (for the warm-up pass). */
  showAll(on: boolean): void {
    this.detail = -1;
    this.setDetail(2);
    if (this.far) this.far.visible = on;
    for (const id of this.wardrobe.things.keys()) this.wardrobe.show(id, true);
    this.held = null;
    if (!on) this.hold([]);
  }

  /** The light model also throws the shadow of the full one; it only exists while the shadow map is drawn. */
  shadow(on: boolean): void { if (this.detail === 2 && this.far && this.distance < 40) this.far.visible = on; }

  private hold(ids: readonly ThingId[]): void {
    if (ids === this.held) return;
    this.held = ids;
    const shown = shownOf(this.def, ids);
    for (const id of this.wardrobe.things.keys()) this.wardrobe.show(id, shown.includes(id));
  }

  /** Something they always wear has come or gone (wear.ts, `when`). */
  dressed(): void { this.held = null; }

  /** Play a gesture of the conversation (see GESTURES), if the hands are free. */
  gesticulate(mark: string): void {
    const clip = GESTURES[mark];
    if (!clip || this.act.sit || (this.act.keep?.length && this.mode === 'stay')) return;
    const t = this.character.duration(clip);
    this.gesture = { clip, left: Math.min(Math.max(t, 1.2), 3.4) };
  }

  /** Standing about with free hands, facing this way more or less: could strike a pose for a picture. */
  poses(at: THREE.Vector3): boolean {
    if (this.mode !== 'stay' || this.act.sit || this.act.keep?.length || this.act.asleep || this.act.inside || this.talking || this.gesture.left > 0 || this.held?.length) return false;
    const off = Math.atan2(at.x - this.pos.x, at.z - this.pos.z) - this.yaw;
    return Math.cos(off) > 0.3;
  }
  /** at a counter or a stove: they do not leave it or turn their back on it */
  private get counter(): boolean { return this.mode === 'stay' && !!this.act.counter; }
  /** answering something the player does: the clip, after a moment in which they notice it */
  private answer: { clip: string; hold: number; after: number; meet: THREE.Vector3 | null; going: number; things: readonly ThingId[] } | null = null;
  /** Free to answer the player with the hands? */
  get free(): boolean { return this.about && !this.talking && !this.asleep && !this.act.sit && !this.answer && !this.errand && !this.cue && !this.led && !(this.mode === 'stay' && this.act.keep?.length); }
  /** Could they come over to `at` for a moment? */
  canMeet(at: THREE.Vector3): boolean { return this.free && this.mode === 'stay' && !this.counter && !this.round && this.nav.stand(at.x, at.z, this.pos.y) !== null && !this.nav.crosses(this.pos, at); }
  /** Answer the player with `clip` after `after` seconds; `meet` is where to stand for it, if not right here. */
  respond(clip: string, hold: number, after: number, meet: THREE.Vector3 | null = null, things: readonly ThingId[] = NONE): void {
    this.answer = { clip, hold: hold || Math.max(this.character.duration(clip), 1.9), after, meet, going: 0, things };
  }
  /** The player has stopped: so do they. */
  enough(): void { if (!this.answer) return; if (this.answer.after > 0) this.answer = null; else this.gesture.left = Math.min(this.gesture.left, 0.4 + Math.random() * 0.8); }
  /** seconds since the hand went up for a high five, null if it is not up */
  get offering(): number | null { return this.answer?.meet && this.answer.after <= 0 && this.gesture.left > 0 ? this.answer.going : null; }

  /** Returns true while the answer keeps them from what they were doing. */
  private answering(dt: number, f: NpcFrame): boolean {
    const a = this.answer;
    if (!a) return false;
    if (this.talking || this.mode === 'leave' || this.mode === 'settle') { this.answer = null; return false; }
    if (a.after > 0) { a.after -= dt; return false; }
    const to = Math.atan2(f.player.x - this.pos.x, f.player.z - this.pos.z);
    if (this.counter) this.yaw = turnTo(this.yaw, this.spot.yaw + THREE.MathUtils.clamp(Math.atan2(Math.sin(to - this.spot.yaw), Math.cos(to - this.spot.yaw)), -0.6, 0.6), 1 - Math.exp(-dt * 7));
    if (a.meet && a.going === 0) {               // a few quick steps over
      V.subVectors(a.meet, this.pos).setY(0);
      const left = V.length();
      if (left > 0.04) {
        this.pace = Math.min(2.4, Math.max(1.2, left * 3)); const k = Math.min(1, (this.pace * dt) / left);
        this.pos.x += V.x * k; this.pos.z += V.z * k; this.pos.y += (this.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.12) - this.pos.y) * (1 - Math.exp(-dt * 12));
        this.yaw = turnTo(this.yaw, to, 1 - Math.exp(-dt * 9));
        return true;
      }
    }
    this.pace = 0;
    if (!this.counter) this.yaw = turnTo(this.yaw, to, 1 - Math.exp(-dt * 8));
    if (a.going === 0) this.gesture = { clip: a.clip, left: a.hold };
    a.going += dt;
    if (this.gesture.left <= 0 || a.going > a.hold + 0.5) {
      this.answer = null;
      if (a.meet) {                              // and back to where they were
        this.glideFrom.copy(this.pos); if (this.lap) this.glideTo.copy(this.pos); else this.body(this.spot, this.glideTo);
        this.glideYaw = this.yaw; this.glide = 0; if (!this.lap) this.mode = 'settle';
      }
    }
    return true;
  }

  /** Pose and place the body. Only for those that are drawn. */
  animate(dt: number, f: NpcFrame): void {
    this.due += dt;
    const every = this.detail === 2 ? 0 : this.distance < 60 ? 0.04 : 0.09;
    if (this.due < every) return;
    const step = Math.min(0.12, this.due), ch = this.character, act = this.act;
    this.due = 0;
    for (const u of this.undo) u.bone.quaternion.copy(u.q);
    this.undo.length = 0;
    let anim = 'idle', held: readonly ThingId[] = NONE, speed = 0;
    const seated = act.sit && this.mode === 'stay';
    if (this.gesture.left > 0) this.gesture.left -= step;
    const stepping = !!this.answer?.meet && this.answer.after <= 0 && this.answer.going === 0;
    if (this.led && !this.talking && !this.cue) {
      speed = this.led.pace / (this.def.size ?? 1);
      anim = this.led.pace > 2.1 ? 'run' : this.led.pace > 0.15 ? 'walk' : this.gesture.left > 0 ? this.gesture.clip : 'idle';
    } else if (stepping) { speed = this.pace / (this.def.size ?? 1); anim = this.pace > 1.9 ? 'run' : 'walk'; }
    else if (this.mode === 'walk' && !this.talking && !(this.answer && this.gesture.left > 0)) {
      speed = this.pace / (this.def.size ?? 1);
      anim = this.pace > 0.15 ? (this.def.runs || this.pace > 2 ? 'run' : 'walk') : 'idle';
      held = this.round ? (this.laden ? FULL : EMPTY) : act.carry ?? NONE;
    } else if (this.lap && this.pace > 0.05 && this.mode === 'stay' && !this.talking && !this.lookAt) {
      speed = this.pace / (this.def.size ?? 1);
      anim = this.pace > 2 ? 'run' : 'walk';
      held = act.carry ?? NONE;
    } else if (this.cue && !this.talking) {
      anim = this.cue.clip; held = this.cue.hold ?? NONE;
    } else if (this.talking || this.lookAt) {
      const still = this.mode === 'stay';
      held = still ? act.keep ?? NONE : NONE;
      anim = still ? act.listen ?? 'idle' : 'idle';
      if (this.speaking) {
        const list = (still ? act.talk : undefined) ?? STANDING;
        this.talkStep += step;
        const k = Math.floor(this.talkStep / 5.2) % list.length;
        anim = list[k];
      }
      if (this.prop && still) { anim = this.prop.clip; held = this.prop.hold; }
      else if (this.gesture.left > 0) { anim = this.gesture.clip; }
    } else if (this.mode === 'walk') anim = this.gesture.clip;
    else if (this.mode === 'stay' || (this.mode === 'settle' && act.sit && this.glide > 0.35)) {
      const s = act.steps[this.mode === 'stay' ? this.step : 0];
      anim = this.gesture.left > 0 ? this.gesture.clip : s.a;
      if (anim === 'dance' && this.gesture.left <= 0) { const d = this.def.dances, clip = d ? d[this.danced % d.length] : 'dance'; if (ch.danceClip !== clip) ch.setDance(clip); }
      held = this.gesture.left > 0 ? this.answer?.things ?? NONE : this.mode === 'stay' ? s.hold ?? NONE : NONE;
    }
    if (this.mode === 'settle' || this.mode === 'leave') {      // the last steps to the place
      const far = Math.hypot(this.glideTo.x - this.glideFrom.x, this.glideTo.z - this.glideFrom.z);
      if (!act.sit || this.mode === 'leave') { anim = far > 0.25 ? 'walk' : 'idle'; speed = far > 0.25 ? 0.9 : 0; }
    }
    this.anim = anim;
    this.hold(held);
    if (this.apron) this.apron.visible = !(act.sit && (this.mode === 'stay' || this.mode === 'settle'));
    ch.calm = this.talking || !!this.lookAt || held.length > 0 || this.hatted;
    if (this.detail === 2) {
      // the face: the mouth moves while they speak, a smile for company, eyes shut when asleep
      this.warmth += ((this.talking ? 0.45 : this.lookWeight > 0.5 ? (f.lens ? 0.75 : 0.3) : 0) - this.warmth) * (1 - Math.exp(-step * 3));
      const laugh = anim === 'n_laugh' || anim === 'n_heart' || anim === 'wave' || (!!this.answer && this.gesture.left > 0);
      ch.face(this.asleep ? { blink: 1 } : { talk: this.speaking ? 1 : 0, smile: laugh ? 0.9 : this.warmth, ...(f.lens && this.lookWeight > 0.5 ? AHEAD : null) });
    }
    ch.root.position.copy(this.pos);
    ch.root.rotation.set(0, this.yaw, 0);
    if (this.detail === 2 && this.distance < 14 && !seated && (anim === 'walk' || anim === 'run' || anim === 'idle')) {
      const e = 0.35, s = Math.sin(this.yaw) * e, c = Math.cos(this.yaw) * e, w = this.world, y = this.pos.y + 0.12, p = this.pos;
      ch.slopeFwd = (w.groundAt(p.x + s, p.z + c, y) - w.groundAt(p.x - s, p.z - c, y)) / (2 * e);
      ch.slopeSide = (w.groundAt(p.x + c, p.z - s, y) - w.groundAt(p.x - c, p.z + s, y)) / (2 * e);
    } else ch.slopeFwd = ch.slopeSide = 0;
    ch.update(step, anim, speed, 0);
    if (this.round && held.length && anim !== 'n_serve') this.balance();
    if (this.carried?.hands && this.detail === 2) this.carried.hands(ch);
    if (this.work && this.detail === 2) this.work(ch);
    if (this.detail === 2) {
      this.glance(step, f);
      if (this.grasp && seated) this.take(this.grasp);
      ch.root.updateMatrixWorld(true);
      this.wardrobe.update(this.spot.seat !== undefined && this.mode === 'stay' ? (this.spot.seat - this.pos.y) / (ch.model!.scale.y * (this.def.size ?? 1)) : 0.6);
    } else this.wardrobe.update(0.6);
  }

  /** The right hand at a piece on the table: the back comes forward as far as the arm is too short. */
  private take(g: NonNullable<Npc['grasp']>): void {
    const ch = this.character, w = g.weight, far = Math.hypot(g.at.x - this.pos.x, g.at.z - this.pos.z), lean = THREE.MathUtils.clamp((far - 0.38) * 1.7, 0, 0.85) * w;
    if (lean > 0.01) for (const bone of ['spine_01', 'spine_02', 'spine_03']) this.turn(bone, 0, -lean / 3, 1);
    if (lean > 0.01) this.turn('Head', 0, lean * 0.45, 1);
    ch.reach('R', g.at, { stick: g.stick, knuckles: g.knuckles, bend: g.bend, weight: w });
    ch.fingers('R', 0.38, w);
  }

  /** The left hand under the tray while the legs walk. */
  private balance(): void {
    const ch = this.character, k = ch.model!.scale.y, s = Math.sin(this.yaw), c = Math.cos(this.yaw), side = TRAY[0] * k, fwd = TRAY[2] * k;
    V.set(this.pos.x + c * side + s * fwd, this.pos.y + (0.95 + TRAY[1]) * k, this.pos.z - s * side + c * fwd);
    ch.reach('L', V, { stick: W.set(c, 0, -s), knuckles: new THREE.Vector3(s, 0, c), palm: true });
  }

  /** Turn the head to whoever is near. */
  private glance(dt: number, f: NpcFrame): void {
    this.headAt(V);
    const target = this.talking ? f.playerHead : f.lens ?? this.lookAt ?? f.playerHead;
    W.subVectors(target, V);
    const d = Math.hypot(W.x, W.z), yaw = Math.atan2(Math.sin(Math.atan2(W.x, W.z) - this.yaw), Math.cos(Math.atan2(W.x, W.z) - this.yaw)), pitch = Math.atan2(W.y, d);
    const busy = /^n_(binoculars|glass|photo|read|mend|taichi)$/.test(this.anim) && !this.talking;
    const on = d > 0.3 && d < (this.talking || this.lookAt || f.lens ? 9 : 4.2) && Math.abs(yaw) < 1.75 && !busy && !this.act.asleep;
    this.lookWeight += ((on ? 1 : 0) - this.lookWeight) * (1 - Math.exp(-dt * 4));
    if (on) { const k = 1 - Math.exp(-dt * 6); this.look.x += (THREE.MathUtils.clamp(yaw, -1.15, 1.15) - this.look.x) * k; this.look.y += (THREE.MathUtils.clamp(pitch, -0.55, 0.5) - this.look.y) * k; }
    if (this.asleep) {           // nodding off
      const nod = 0.42 + 0.05 * Math.sin(f.time * 1.3);
      this.turn('neck_01', 0, -nod * 0.5, 1); this.turn('Head', 0, -nod * 0.5, 1);
    }
    if (this.lookWeight < 0.02) return;
    this.turn('neck_01', this.look.x * 0.4, this.look.y * 0.35, this.lookWeight * 0.85);
    this.turn('Head', this.look.x * 0.6, this.look.y * 0.65, this.lookWeight * 0.85);
  }

  private turn(name: string, yaw: number, pitch: number, k: number): void {
    const bone = this.character.bone(name);
    if (!bone) return;
    this.undo.push({ bone, q: bone.quaternion.clone() });
    bone.parent!.getWorldQuaternion(PQ);
    bone.getWorldQuaternion(BQ);
    Q.setFromAxisAngle(UP, yaw * k).multiply(new THREE.Quaternion().setFromAxisAngle(W.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), -pitch * k));
    bone.quaternion.copy(PQ.invert()).multiply(Q).multiply(BQ);
    bone.updateMatrixWorld(true);
  }

  /** Turn towards the player while they talk (whoever sits or stands at a counter only turns the head). */
  face(dt: number, at: THREE.Vector3): void {
    if (this.act.sit && this.mode === 'stay') return;
    const yaw = Math.atan2(at.x - this.pos.x, at.z - this.pos.z), counter = this.counter;
    const limit = counter ? 0.5 : 4, off = THREE.MathUtils.clamp(Math.atan2(Math.sin(yaw - this.spot.yaw), Math.cos(yaw - this.spot.yaw)), -limit, limit);
    this.yaw = turnTo(this.yaw, counter ? this.spot.yaw + off : yaw, 1 - Math.exp(-dt * 5));
  }
}
const wrapped = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const EMPTY: readonly ThingId[] = ['tray'], FULL: readonly ThingId[] = ['trayFull'];
const NONE: readonly ThingId[] = [], STANDING = ['n_talkA', 'n_talkB'];
