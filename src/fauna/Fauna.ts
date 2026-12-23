import * as THREE from 'three';
import type { Player } from '../player/Player';
import type { World } from '../world/World';
import type { Offer } from '../game/Interact';
import type { Trees } from '../game/Trees';
import { Contact } from './contact';
import { pick } from './acts';
import { Hearts } from './Hearts';
import { Kind } from './Kind';
import type { Mover } from './motion';
import { Pals, type PalId } from './Pals';
import { Parrots } from './Parrots';
import type { Carrier } from './seats';
import type { Pose } from './Pose';
import * as held from '../game/held';
import { CookedFish } from '../game/held/cooked';
import { COOKED_LOOK, type Pantry } from '../game/Pantry';
import { Walkup } from '../game/play/walkup';
import { DOUBLE_SIDED, LIDS, makeMover } from './species';
import { coatOf, offerTo, scratch, stroke, type Coat, fromHand } from './touch';
import { HOMES, KINDS, PARROTS, type KindInfo } from './table';

type Plan = 'stand' | 'walk' | 'eat' | 'sit' | 'lie' | 'oneLeg' | 'flee' | 'beg' | 'feed' | 'petted';

export interface Animal {
  id: string; info: KindInfo; kind: Kind; mover: Mover | null;
  x: number; y: number; z: number; yaw: number; placed: boolean;
  home: { x: number; z: number; r: number };
  plan: Plan; until: number; gx: number; gz: number; v: number;
  scale: number; coat: THREE.Color; seed: number;
  /** how much it trusts the player, 0..1; whether it is the player's own and comes along (Pals.ts); when it was last fed and stroked */
  trust: number; following: boolean; fed: number; stroked: number;
  pitch: number; roll: number; stuck: number; voiceAt: number; near: number;
}

/** What the animals need from the game. */
export interface FaunaHost {
  world: World; player: Player; trees: Trees;
  /** where the plants stand: x, y, z, turn, scale, stretch for each, by kind (Vegetation.instances) */
  plants: Record<string, number[]>;
  bag: Pantry;
  notify(text: string): void;
  count(what: string): void;
  /** how often something has been counted */
  told(what: string): number;
  /** one more shell for the player's collection */
  shell(): void;
  sound(name: string, x: number, y: number, z: number, volume: number): void;
  /** the place on the player's shoulder where a parrot sits, and whether the player's own parrot is with them */
  shoulder: THREE.Object3D; wearing(): boolean; /** its keeper's eyes are the camera just now */ aside?(): boolean;
  /** the car or boat the player is in, and whether they hang on a rope, a lift or a surfboard, where no dog can follow */
  carrier(): Carrier | null; climbing(): boolean;
  persist: boolean;
}

const KEY = 'island.fauna.v1';
/** plants an animal would vanish in, and how wide they are at scale 1 */
const THICKET: [RegExp, number][] = [[/^(bush|flowerBush)$/, 0.95], [/^fern/, 0.7], [/^shrub/, 0.65], [/^banana$/, 0.6], [/^(calathea|anthurium)/, 0.4], [/^sapling/, 0.35], [/^stump/, 0.6]];
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), BALL = new THREE.Sphere(), FR = new THREE.Frustum(), PM = new THREE.Matrix4();
/** the kneeling clip bends over some work on the ground; for an animal the back is held up */
const KNEEL = -0.5;
/** sides of an animal to try when there is no room to kneel where the player came from */
const AROUND = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1];
/** how the food lies in the open hand, in the axes of a grip */
const FOOD = { banana: new THREE.Vector3(0, -0.06, 0.02), coconut: new THREE.Vector3(0, 0, 0.02) };
const clamp = THREE.MathUtils.clamp;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * The animals on land and in the air. Each belongs to a place (table.ts) and is asleep to the computer until the
 * camera comes near; then it goes about its day, keeps out of the way, comes for food and makes friends.
 */
export class Fauna {
  readonly group = new THREE.Group();
  readonly kinds = new Map<string, Kind>();
  readonly animals: Animal[] = [];
  readonly parrots: Parrots;
  readonly hearts = new Hearts();
  private contact = new Contact();
  /** the player's own dog and cat */
  readonly pals: Pals;
  /** 0.4 … 1: graphics setting */
  detail = 1;
  private met = new Set<string>();
  /** Has the player got to know this kind of animal? */
  knows(kind: string): boolean { return this.met.has(kind); }
  private time = 0;
  private walk: Walkup;
  /** the hand is on an animal until then */
  private handUntil = 0;
  private hour = 12;
  /** set by the game: it rains hard. Who does not like water stands under the nearest tree until it is over. */
  rain = false;
  private wasRain = false;
  private trunks: { x: number; z: number; r: number }[] = [];
  /** the player has not been told yet who comes along */
  private welcome: boolean;

  constructor(private host: FaunaHost) {
    this.walk = new Walkup(host.player, (x, z, y) => host.world.groundAt(x, z, y));
    for (const id of Object.keys(KINDS)) this.kinds.set(id, new Kind(id, KINDS[id].cap, { double: DOUBLE_SIDED.has(id), ...LIDS[id] }));
    for (const id of ['macaw', 'macaw_blue']) this.kinds.set(id, new Kind(id, 14, { roughness: 0.62 }));
    for (const k of this.kinds.values()) this.group.add(k.near, k.far);
    this.dish.visible = false;
    this.group.add(this.hearts.group, this.contact.mesh, this.dish);
    this.survey();
    let s = 1;
    for (const h of HOMES) for (let i = 0; i < h.n; i++) {
      const info = KINDS[h.kind], seed = (s++ * 0.618034) % 1, a = seed * 6.283, d = h.r * Math.sqrt((seed * 7.13) % 1) * 0.8;
      this.animals.push({
        id: h.kind, info, kind: this.kinds.get(h.kind)!, mover: null, x: h.x + Math.cos(a) * d, y: 0, z: h.z + Math.sin(a) * d, yaw: seed * 40, placed: false, home: h,
        plan: 'stand', until: 0, gx: h.x, gz: h.z, v: 0, scale: info.size[0] + (info.size[1] - info.size[0]) * ((seed * 5.7) % 1), coat: new THREE.Color(info.coats[i % info.coats.length]), seed,
        trust: 0, following: false, fed: -99, stroked: -99, pitch: 0, roll: 0, stuck: 0, voiceAt: rnd(3, 20), near: 1e9,
      });
    }
    this.parrots = new Parrots(host, this.kinds, this.hearts);
    this.parrots.onHand = (bird, seconds, banana) => this.meetBird(bird, seconds, banana);
    this.pals = new Pals(host, this.animals.find((a) => a.id === 'dog')!, this.animals.find((a) => a.id === 'cat')!);
    this.parrots.rhythm = this.pals.rhythm;
    this.group.add(this.pals.group);
    let saved: { met?: string[]; dog?: number; with?: Partial<Record<PalId, boolean>> } = {};
    if (host.persist) try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* nothing saved */ }
    for (const m of saved.met ?? []) this.met.add(m);
    // the three that belong to the player from the start need no introduction
    for (const m of ['macaw', 'dog', 'cat']) this.met.add(m);
    this.welcome = !saved.with;
    for (const p of this.pals.list) { p.a.trust = 1; p.a.following = saved.with?.[p.id] ?? true; }
  }

  /** Fetches the models one after the other, behind the game. */
  async load(): Promise<void> {
    for (const id of ['macaw', 'dog', 'cat', 'macaw_blue', ...Object.keys(KINDS).filter((k) => k !== 'dog' && k !== 'cat')]) await this.kinds.get(id)!.load().catch((e) => console.warn('[fauna]', id, e));
  }

  /** Everything that has to be drawn once before play starts (Game.prewarm); returns what puts it back. */
  warm(): () => void {
    const sizes = this.hearts.group.children.map((h) => h.scale.clone()), geos = [...this.kinds.values()].flatMap((k) => [k.near.geometry, k.far.geometry]) as THREE.InstancedBufferGeometry[], counts = geos.map((g) => g.instanceCount);
    for (const g of geos) g.instanceCount = 1;
    return () => { this.hearts.group.children.forEach((h, i) => h.scale.copy(sizes[i])); geos.forEach((g, i) => { g.instanceCount = counts[i]; }); };
  }

  private save(): void {
    if (!this.host.persist) return;
    try { localStorage.setItem(KEY, JSON.stringify({ met: [...this.met], with: Object.fromEntries(this.pals.list.map((p) => [p.id, p.a.following])) })); } catch { /* private browsing */ }
  }

  // ------------------------------------------------------------------------------------------ the player's own
  /** Do the player's dog and cat come along? */
  along(id: PalId): boolean { return this.pals.list.find((p) => p.id === id)!.a.following; }

  /** Called along, or sent home to its own corner of the island. */
  setAlong(id: PalId, on: boolean): void {
    const p = this.pals.list.find((q) => q.id === id)!;
    if (p.a.following === on) return;
    this.pals.join(p, on); this.save();
    if (!on) p.gear.hide();
  }

  /** Every animal within `reach` of a point that is there to be seen: kind, name, head, size. */
  around(at: THREE.Vector3, reach: number, each: (kind: string, name: string, head: THREE.Vector3, r: number) => void): void {
    for (const a of this.animals) {
      if (!a.mover || !a.placed || (a.x - at.x) ** 2 + (a.y - at.y) ** 2 + (a.z - at.z) ** 2 > reach * reach) continue;
      each(a.id, a.info.name, V.copy(a.mover.pose.place).setY(a.mover.pose.place.y + a.mover.eyes * a.mover.pose.scale), Math.max(0.16, a.info.r * a.scale));
    }
    this.parrots.near(at, reach, (kind, head, r) => each(kind, PARROTS[kind], head, r));
  }

  // ------------------------------------------------------------------------------------------ where it can go
  private thickets = new Map<number, number[]>();
  private cell(x: number, z: number): number { return (Math.floor(x / 3) + 1024) * 4096 + Math.floor(z / 3) + 1024; }

  /** Remembers the undergrowth round the homes, so that nobody spends the day inside a bush. */
  private survey(): void {
    for (const [name, list] of Object.entries(this.host.plants)) {
      const trunk = /^tree[ABC]$/.test(name) ? 1.0 : /^palmB?$/.test(name) ? 0.5 : 0;
      if (trunk) for (let i = 0; i < list.length; i += 6) if (HOMES.some((h) => Math.hypot(h.x - list[i], h.z - list[i + 2]) < h.r + 14)) this.trunks.push({ x: list[i], z: list[i + 2], r: trunk * list[i + 4] });
      const wide = THICKET.find(([r]) => r.test(name))?.[1];
      if (!wide) continue;
      for (let i = 0; i < list.length; i += 6) {
        const x = list[i], z = list[i + 2], r = wide * list[i + 4];
        if (!HOMES.some((h) => Math.abs(h.x - x) < h.r + 12 && Math.abs(h.z - z) < h.r + 12)) continue;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = this.cell(x + a * 3, z + b * 3), at = this.thickets.get(k); if (at) at.push(x, z, r); else this.thickets.set(k, [x, z, r]); }
      }
    }
  }

  private overgrown(x: number, z: number, r: number): boolean {
    const at = this.thickets.get(this.cell(x, z));
    if (at) for (let i = 0; i < at.length; i += 3) if (Math.hypot(at[i] - x, at[i + 1] - z) < at[i + 2] + r * 0.6) return true;
    return false;
  }

  private depth(x: number, z: number): number { return -this.host.world.terrainAt(x, z); }

  private stands(a: Animal, x: number, z: number): boolean {
    const w = this.host.world, h = w.terrainAt(x, z), wade = a.info.wades;
    if (wade) return -h > wade[0] - 0.5 && -h < wade[1] && !w.blocked(x, z, 0.3, Math.max(a.y, h));
    if (h < 0.35 || w.waterAt(x, z, 0) > h - 0.05) return false;
    if (a.plan !== 'flee' && this.overgrown(x, z, a.info.r * a.scale) && !(a.placed && this.overgrown(a.x, a.z, a.info.r * a.scale))) return false;
    return w.steepAt(x, z) > (a.id === 'goat' ? 0.66 : a.id === 'lizard' ? 0.5 : 0.78) && !w.blocked(x, z, a.info.r * a.scale + 0.05, Math.max(a.y, h));
  }

  /** Puts an animal on its feet at a free place near where it belongs. */
  private place(a: Animal): boolean {
    for (let i = 0; i < 40; i++) {
      const ang = a.seed * 40 + i * 2.4, d = i ? a.home.r * Math.sqrt(i / 40) : 0, x = i < 1 ? a.x : a.home.x + Math.cos(ang) * d, z = i < 1 ? a.z : a.home.z + Math.sin(ang) * d;
      a.y = this.host.world.heightAt(x, z);
      if (this.stands(a, x, z)) { a.x = x; a.z = z; a.placed = true; return true; }
    }
    a.x = a.home.x; a.z = a.home.z;
    return false;
  }

  /** A house goes up on these pieces of ground: whoever is standing there steps out beside it. */
  makeRoom(rects: { minX: number; maxX: number; minZ: number; maxZ: number }[]): void {
    const under = (x: number, z: number) => rects.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
    for (const a of this.animals) {
      if (!a.placed || !under(a.x, a.z)) continue;
      for (let i = 1; i < 160; i++) {
        const x = a.x + Math.cos(i * 2.4) * i * 0.12, z = a.z + Math.sin(i * 2.4) * i * 0.12;
        if (under(x, z) || !this.stands(a, x, z)) continue;
        a.x = x; a.z = z; a.y = this.host.world.heightAt(x, z); a.plan = 'stand'; a.until = this.time + 2;
        break;
      }
    }
  }

  private goal(a: Animal, far: number): boolean {
    for (let i = 0; i < 8; i++) {
      const ang = Math.random() * 6.283, d = rnd(0.25, 1) * far;
      let x = a.x + Math.cos(ang) * d, z = a.z + Math.sin(ang) * d;
      if (Math.hypot(x - a.home.x, z - a.home.z) > a.home.r) { x = a.home.x + Math.cos(ang) * a.home.r * 0.7; z = a.home.z + Math.sin(ang) * a.home.r * 0.7; }
      if (this.stands(a, x, z)) { a.gx = x; a.gz = z; return true; }
    }
    return false;
  }

  // ------------------------------------------------------------------------------------------ what it wants
  private choose(a: Animal): void {
    const t = this.time, d = a.info.day, night = this.hour < 5.4 || this.hour > 20.3;
    if (night && a.info.night !== 'awake' && Math.random() < 0.94) { a.plan = d.oneLeg ? 'oneLeg' : d.lie || !d.sit ? 'lie' : 'sit'; a.until = t + rnd(20, 60); return; }
    if (this.rain && !a.info.wades) {
      const k = this.lee(a);
      if (k === 'there') { a.plan = d.lie && Math.random() < 0.4 ? 'lie' : d.sit ? 'sit' : 'stand'; a.until = t + rnd(8, 20); return; }
      if (k) { a.plan = 'walk'; a.until = t + 14; return; }
    }
    // whoever has strayed goes home
    if (Math.hypot(a.x - a.home.x, a.z - a.home.z) > a.home.r * 1.3) { a.plan = 'walk'; a.gx = a.home.x; a.gz = a.home.z; a.until = t + 25; return; }
    let u = Math.random() * Object.values(d).reduce((s, n) => s + n, 0);
    for (const [k, n] of Object.entries(d)) { u -= n; if (u <= 0) { a.plan = k as Plan; break; } }
    const quick = a.id === 'chick' || a.id === 'hen' || a.id === 'piglet' || a.id === 'rooster';
    a.until = t + (a.plan === 'walk' ? 20 : a.plan === 'stand' ? rnd(2, 6) : a.plan === 'eat' ? rnd(4, 12) : a.plan === 'oneLeg' || a.plan === 'lie' ? rnd(15, 40) : rnd(7, 18)) * (quick ? 0.45 : 1);
    if (a.plan === 'walk' && !this.goal(a, a.id === 'chick' ? 2.5 : a.id === 'rabbit' ? 4 : Math.min(9, a.home.r))) { a.plan = 'stand'; a.until = t + 2; }
  }

  /** The way to the nearest tree: its lee side becomes the goal. 'there' when it stands under one, null when none is near. */
  private lee(a: Animal): 'there' | 'go' | null {
    let best: { x: number; z: number; r: number } | null = null, near = 26;
    for (const k of this.trunks) { const d = Math.hypot(k.x - a.x, k.z - a.z) - k.r; if (d < near) { near = d; best = k; } }
    if (!best) return null;
    if (near < 1.7 + a.info.r * a.scale) return 'there';
    const back = Math.atan2(a.x - best.x, a.z - best.z), far = best.r + a.info.r * a.scale + 0.7;
    for (let i = 0; i < 9; i++) {
      const g = back + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4, x = best.x + Math.sin(g) * far, z = best.z + Math.cos(g) * far;
      if (this.stands(a, x, z)) { a.gx = x; a.gz = z; return 'go'; }
    }
    return null;
  }

  private think(a: Animal): void {
    const { player: p, bag } = this.host, info = a.info, t = this.time, dx = p.pos.x - a.x, dz = p.pos.z - a.z, d = Math.hypot(dx, dz), level = Math.abs(p.pos.y - a.y) < 3;
    // afterwards it stays about for a while, in case there is more
    if (a.plan === 'petted' || a.plan === 'feed') { if (t > a.until) { a.plan = a.info.day.sit && a.id !== 'hen' ? 'sit' : 'stand'; a.until = t + 9; } return; }
    // fright: somebody running close by, or walking right up to it. Trust takes most of it away.
    const rush = level && p.speed > 5.2 ? info.shy * (1 - a.trust) : 0, close = level && p.speed > 0.4 ? info.calm * (1 - a.trust) * (p.crouching ? 0.35 : 1) : 0;
    const food = !!info.greedy && level && (info.fish ? bag.fish.length : bag.banana > 0 || bag.coconut > 0) && t - a.fed > 25;
    if (d < Math.max(rush, food ? 0 : close, 0) && a.plan !== 'flee') {
      const away = Math.atan2(-dx, -dz), far = rush > close ? rnd(6, 11) * Math.min(1.4, info.run / 3) : rnd(1.5, 3);
      for (let i = 0; i < 9; i++) {
        const ang = away + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35, x = a.x + Math.sin(ang) * far, z = a.z + Math.cos(ang) * far;
        if (this.stands(a, x, z) || i === 8) { a.gx = x; a.gz = z; break; }
      }
      a.plan = 'flee'; a.v = rush > close ? info.run : info.walk * 1.6; a.until = t + 4;
      if (rush > close && info.voice && Math.random() < 0.6) this.cry(a);
      return;
    }
    if (food && a.plan !== 'flee' && a.plan !== 'beg' && d < 9 && d > 0.3) { a.plan = 'beg'; a.until = t + 12; return; }
    if (a.plan === 'beg' && (!food || d > 13)) { this.choose(a); return; }
    if (t > a.until) this.choose(a);
  }

  // ------------------------------------------------------------------------------------------ getting about
  private go(a: Animal, dt: number): void {
    const { player: p, world } = this.host, info = a.info, m = a.mover!, w = m.want, t = this.time;
    const dx = p.pos.x - a.x, dz = p.pos.z - a.z, dp = Math.hypot(dx, dz), reach = info.r * a.scale;
    let speed = 0, gx = a.gx, gz = a.gz, face: number | null = null;
    for (const k of Object.keys(w) as (keyof typeof w)[]) w[k] = 0;
    m.look = null;
    const eyes = V.set(p.pos.x, p.pos.y + 1.5, p.pos.z);
    const watch = () => { (m.look ??= new THREE.Vector3()).copy(eyes); };
    switch (a.plan) {
      case 'walk': speed = this.rain && !info.wades ? Math.max(info.walk, info.run * 0.55) : info.walk; break;
      case 'flee': speed = a.v; w.alert = 1; break;
      case 'eat': w.eat = 1; if (Math.sin(t * 0.6 + a.seed * 20) > 0.93) speed = 0; break;
      case 'sit': w.sit = 1; if (dp < 7) watch(); break;
      case 'lie': w.lie = 1; w.sleep = this.hour < 5.4 || this.hour > 20.3 ? (dp < 3 && p.speed > 2 ? 0.2 : 1) : Math.sin(t * 0.05 + a.seed * 30) > 0.3 ? 1 : 0; break;
      case 'oneLeg': w.oneLeg = 1; w.sleep = this.hour < 5.4 || this.hour > 20.3 || Math.sin(t * 0.06 + a.seed * 30) > 0.2 ? 1 : 0; break;
      case 'petted': watch(); m.look!.y = a.y + Math.max(a.kind.mouth.y * a.scale + 0.1, 0.72); w.pet = 1; w.happy = 1; if (info.day.sit && a.id !== 'cat') w.sit = 0.0; face = Math.atan2(dx, dz); break;
      case 'feed': w.eat = a.info.fish ? 1 : fromHand(a.id); w.happy = 0.6; face = Math.atan2(dx, dz); break;
      case 'beg': { const stop = reach + 0.75; if (dp > stop + 0.25 || (a.v > 0 && dp > stop)) { gx = p.pos.x; gz = p.pos.z; speed = Math.min(info.run, dp > 4 ? info.walk * 2 : info.walk * 1.4); } else { watch(); w.happy = 0.7; w.alert = 0.6; face = Math.atan2(dx, dz); } break; }
      default: if (dp < 9 && info.shy > 0) { watch(); w.alert = 0.7; } else if (dp < 5) watch();
    }
    // turn towards the goal and go
    const tx = gx - a.x, tz = gz - a.z, dist = Math.hypot(tx, tz);
    if (speed > 0 && dist < 0.25 + reach * 0.3) { speed = 0; if (a.plan === 'walk') a.until = 0; else if (a.plan === 'flee') { a.plan = 'stand'; a.until = t + rnd(2, 5); } }
    let rate = 0;
    const top = info.turn ?? 3, want = speed > 0 ? Math.atan2(tx, tz) : face;
    if (want !== null) { const off = wrap(want - a.yaw); if (speed > 0 || Math.abs(off) > 0.35) { rate = clamp(off * 4, -top, top) * (a.v > 2 ? 1.5 : 1); if (speed > 0 && Math.abs(off) > 0.9) speed *= a.id === 'tortoise' ? 0.4 : Math.max(0.15, 1 - (Math.abs(off) - 0.9)); } }
    if (a.id === 'rabbit' && a.plan === 'walk') speed *= Math.sin(t * 2.2 + a.seed * 9) > 0.1 ? 1.5 : 0;           // a hop or two, and a look round
    if (m.mood.sit > 0.4 || m.mood.lie > 0.4) speed = 0, rate = 0;                                                    // first it has to get up
    const pace = speed > a.v ? 5 : 9;
    a.v += clamp(speed - a.v, -pace * dt, pace * dt * Math.max(0.3, info.run / 5));
    if (a.v < 0.004) a.v = 0;
    a.yaw += rate * dt;
    if (a.v > 0) {
      const nx = a.x + Math.sin(a.yaw) * a.v * dt, nz = a.z + Math.cos(a.yaw) * a.v * dt, ahead = reach + 0.1, fx = nx + Math.sin(a.yaw) * ahead, fz = nz + Math.cos(a.yaw) * ahead;
      if (this.stands(a, nx, nz) && (dist < ahead || this.stands(a, fx, fz))) { a.x = nx; a.z = nz; a.stuck = Math.max(0, a.stuck - dt); }
      else {
        // feel its way round: turn towards whichever side is free
        a.stuck += dt; a.v *= Math.exp(-dt * 6);
        for (const s of [0.6, -0.6, 1.3, -1.3, 2.2, -2.2]) { const y = a.yaw + s * (a.seed > 0.5 ? 1 : -1); if (this.stands(a, a.x + Math.sin(y) * ahead, a.z + Math.cos(y) * ahead)) { a.yaw += Math.sign(wrap(y - a.yaw)) * top * dt * 1.6; if (a.stuck > 0.4) { a.x += Math.sin(y) * Math.max(a.v, 0.3) * dt; a.z += Math.cos(y) * Math.max(a.v, 0.3) * dt; } break; } }
        if (a.stuck > 1.2) { a.stuck = 0; a.v = 0; a.plan = 'stand'; a.until = t + 1.5; }
      }
    }
    // keep off each other, and off the player's toes
    for (const b of this.animals) if (b !== a && b.near < 60 && Math.abs(b.x - a.x) < 1.2 && Math.abs(b.z - a.z) < 1.2) {
      const ex = a.x - b.x, ez = a.z - b.z, e = Math.hypot(ex, ez) || 0.01, gap = (reach + b.info.r * b.scale) * 1.15 - e;
      if (gap > 0) { const nx = a.x + ex / e * gap * dt * 2, nz = a.z + ez / e * gap * dt * 2; if (this.stands(a, nx, nz)) { a.x = nx; a.z = nz; } }
    }
    if (dp < reach + 0.32 && Math.abs(p.pos.y - a.y) < 1 && a.plan !== 'petted') { const k = (reach + 0.32 - dp) * Math.min(1, dt * 8) / (dp || 0.01), nx = a.x - dx * k, nz = a.z - dz * k; if (this.stands(a, nx, nz)) { a.x = nx; a.z = nz; } }

    const wade = info.wades;
    a.y += ((wade ? world.terrainAt(a.x, a.z) : world.groundAt(a.x, a.z, a.y + 0.35)) - a.y) * (1 - Math.exp(-dt * 14));
    m.v = a.v / a.scale; m.w = rate;
  }

  private stance(a: Animal, dt: number): void {
    const m = a.mover!, w = this.host.world, s = Math.sin(a.yaw), c = Math.cos(a.yaw), half = Math.max(0.12, a.info.r * a.scale * 0.95), biped = !!a.info.wades || a.id === 'hen' || a.id === 'rooster' || a.id === 'chick';
    let pitch = 0, roll = 0;
    if (!biped) {
      const at = (x: number, z: number) => w.heightAt(x, z), f = at(a.x + s * half, a.z + c * half), b = at(a.x - s * half, a.z - c * half), l = at(a.x + c * half * 0.6, a.z - s * half * 0.6), r = at(a.x - c * half * 0.6, a.z + s * half * 0.6);
      pitch = clamp(-Math.atan2(f - b, 2 * half), -0.7, 0.7); roll = clamp(Math.atan2(l - r, 1.2 * half), -0.5, 0.5) * 0.8;
    }
    const k = 1 - Math.exp(-dt * 7); a.pitch += (pitch - a.pitch) * k; a.roll += (roll - a.roll) * k;
    m.pose.place.set(a.x, a.y, a.z); m.pose.turn.copy(Q.setFromEuler(E.set(a.pitch, a.yaw, a.roll, 'YXZ'))); m.pose.scale = a.scale;
  }

  /** Those who live here on their own wash and scratch themselves too. */
  private fidget(a: Animal): void {
    const m = a.mover!, base = a.plan === 'sit' || a.plan === 'lie' ? a.plan : null;
    if (!base || a.v > 0) { m.stop(); return; }
    if (m.act || m.mood[base] < 0.93 || m.want.sleep || Math.random() > 0.004) return;
    const act = pick(a.id as 'dog' | 'cat', null, false, base); if (act) m.play(act, Math.random() < 0.5 ? -1 : 1);
  }

  private cry(a: Animal): void { const v = a.info.voice; if (v) { this.host.sound(v[0], a.x, a.y + 0.4, a.z, v[1]); a.voiceAt = this.time + v[2] * rnd(0.6, 1.7); } }

  // ------------------------------------------------------------------------------------------ every frame
  update(dt: number, camera: THREE.PerspectiveCamera, hour: number): void {
    this.time += dt; this.hour = hour;
    if (this.rain && !this.wasRain) for (const a of this.animals) if (!a.info.wades && !a.following && a.plan !== 'petted' && a.plan !== 'feed') a.until = Math.min(a.until, this.time + rnd(0.3, 4));
    this.wasRain = this.rain; this.parrots.rain = this.rain;
    this.walk.update(dt);
    if (this.food && !this.host.player.touch.busy) this.drop();
    if (this.dish.visible) this.supper();
    const cam = camera.position, reach = 0.55 + 0.45 * this.detail, p = this.host.player.pos;
    FR.setFromProjectionMatrix(PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const zoom = 40 / camera.fov;      // through a telescope they are drawn further off
    for (const k of this.kinds.values()) k.begin();
    this.contact.begin();
    const under = !!this.host.world.under?.active;
    this.pals.begin(dt);
    for (const a of this.animals) {
      const d = a.near = Math.hypot(a.x - cam.x, a.y * (a.placed ? 1 : 0) - (a.placed ? cam.y : 0), a.z - cam.z);
      if (!a.kind.skel || (d > a.info.view * reach * Math.max(1, zoom) * 1.1 && !a.following)) continue;
      if (a.following) { this.accompany(a, dt, camera, reach, zoom); continue; }
      // in the cave the world answers for the cave, so nobody up here takes a step meanwhile
      if (under) { if (a.mover && a.placed && d < 40) { a.mover.v = a.mover.w = 0; a.mover.update(dt); a.kind.draw(a.mover.pose, d < 12, a.coat); } continue; }
      if (!a.placed && !this.place(a)) continue;
      a.mover ??= makeMover(a.id, a.kind.skel, a.kind.mouth, a.seed);
      this.think(a); this.go(a, dt); this.stance(a, dt);
      if (a.id === 'dog' || a.id === 'cat') this.fidget(a);
      const size = a.kind.mouth.y * a.scale + 0.5;
      BALL.center.set(a.x, a.y + size * 0.4, a.z); BALL.radius = size;
      const seen = FR.intersectsSphere(BALL);
      if (seen || d < 14 || a.mover.want.sleep !== a.mover.mood.sleep && d < 30) a.mover.update(dt);
      if (seen || d < 14) a.kind.draw(a.mover.pose, d < (5 + size * 13) * reach * Math.max(1, zoom), a.coat);
      if (seen && d < 24 && !a.info.wades) this.contact.add(a.mover.pose, a.info.r);
      if (d < 40 && a.info.voice && this.time > a.voiceAt) { if (a.mover.mood.sleep < 0.5) this.cry(a); else a.voiceAt = this.time + 20; }
      if (seen && !this.met.has(a.id) && this.noticed(a.id, a.x, a.y, a.z, a.kind.mouth.y * a.scale, dt, camera)) { this.meet(a.id, a.info.name); this.greet(a); }
    }
    this.parrots.update(dt, this.time, camera, FR, hour, reach, zoom);
    if (this.parrots.metNear) { const { kind: k, at } = this.parrots.metNear; this.parrots.metNear = null; if (!this.met.has(k) && this.noticed(k, at.x, at.y, at.z, 0.45, dt, camera)) this.meet(k, k === 'macaw' ? '红金刚鹦鹉' : '蓝黄金刚鹦鹉'); }
    for (const k of this.kinds.values()) k.end();
    this.contact.end();
    this.hearts.update(dt);
  }

  /** The player's own dog or cat, wherever the player is. */
  private accompany(a: Animal, dt: number, camera: THREE.PerspectiveCamera, reach: number, zoom: number): void {
    const p = this.pals.of(a)!, cam = camera.position;
    if (!a.mover) { a.mover = makeMover(a.id, a.kind.skel!, a.kind.mouth, a.seed); p.lost = 9; }
    this.pals.update(p, dt, this.time, FR, cam);
    const d = Math.hypot(a.x - cam.x, a.y - cam.y, a.z - cam.z);
    a.near = d;
    if (d < 260 * reach) a.kind.draw(a.mover.pose, d < 16 * reach * Math.max(1, zoom), a.coat);
    if (d < 24 && this.pals.grounded(p)) this.contact.add(a.mover.pose, a.info.r);
    if (d < 40 && a.info.voice && this.time > a.voiceAt) { if (a.mover.mood.sleep < 0.5) this.cry(a); else a.voiceAt = this.time + 20; }
    if (this.welcome && this.time > 6 && d < 14) { this.welcome = false; this.save(); this.host.notify('鹦鹉、小柴和小猫会一直陪着你 · 在手册的“背包”里可以选谁跟着'); }
  }

  /** For how long an animal of a kind not met yet has been in plain view, and when it was last. */
  private sight = new Map<string, { for: number; at: number }>();

  /**
   * Has the player really seen it? It must stand well inside the picture for a moment, large enough to be made out, and with
   * neither a wall, a trunk nor a bush in the way.
   */
  private noticed(kind: string, x: number, y: number, z: number, tall: number, dt: number, camera: THREE.PerspectiveCamera): boolean {
    const w = this.host.world, c = camera.position, d = Math.hypot(x - c.x, y - c.y, z - c.z), h = tall * 0.7;
    V.set(x, y + h, z).project(camera);
    if (V.z > 1 || Math.abs(V.x) > 0.8 || Math.abs(V.y) > 0.8) return false;
    if (tall / (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) < clamp(tall * 0.09, 0.018, 0.05)) return false;
    for (let s = 0.5; s < d - 0.3; s += 0.35) {
      const k = s / d, px = c.x + (x - c.x) * k, py = c.y + (y + h - c.y) * k, pz = c.z + (z - c.z) * k;
      if (w.blocked(px, pz, 0.02, py) || (py - w.heightAt(px, pz) < 1.5 && this.overgrown(px, pz, 0))) return false;
    }
    let q = this.sight.get(kind);
    if (!q) this.sight.set(kind, q = { for: 0, at: 0 });
    if (this.time - q.at > 0.5) q.for = 0;
    q.at = this.time; q.for += dt;
    return q.for > 0.7;
  }

  /** It looks up and calls, so that one sees which animal is meant. */
  private greet(a: Animal): void { this.cry(a); this.hearts.burst(a.x, a.y + a.kind.mouth.y * a.scale + 0.2, a.z, 3, 0.2); }

  private meet(id: string, name: string): void {
    this.met.add(id); this.save();
    this.host.notify(`遇见了${name} · 岛上的动物 ${this.met.size}/${this.kinds.size}`);
  }

  // ------------------------------------------------------------------------------------------ the player's hand
  /** The animal within reach that the player is turned to. */
  private atHand(pl: Player): Animal | null {
    let best: Animal | null = null, score = 1e9;
    for (const a of this.animals) {
      if (!a.mover || a.near > 40 || a.plan === 'flee' || this.pals?.of(a)?.nap || this.pals?.of(a)?.astray) continue;
      const dx = a.x - pl.pos.x, dz = a.z - pl.pos.z, d = Math.hypot(dx, dz), front = d < 0.3 ? 1 : (dx * Math.sin(pl.yaw) + dz * Math.cos(pl.yaw)) / d;
      if (d > a.info.r * a.scale + 1.25 || Math.abs(a.y - pl.pos.y) > 1 || front < 0.1 || (!a.info.pet && !a.info.greedy)) continue;
      if (a.following && (front < 0.75 || d > a.info.r * a.scale + 1.0)) continue;          // the player's own sit close by all the time: only when they are looked at
      const s = d - front * 0.6;
      if (s < score) { score = s; best = a; }
    }
    return best;
  }

  /** The player wakes up in bed: whoever comes along has spent the night there too. */
  dawn(): void { this.pals.dawn(this.host.wearing()); }

  /** What lies beside the bed after that. */
  gift(pl: Player): Offer | null {
    const g = this.pals.gifts;
    if (!g.id || this.pals.taking || Math.hypot(g.at.x - pl.pos.x, g.at.z - pl.pos.z) > 1.75 || Math.abs(g.at.y - pl.pos.y - 0.5) > 0.9) return null;
    return { text: g.id === 'shell' ? '收下贝壳' : '收下羽毛', at: g.at, act: () => {
      const id = g.take(); if (!id) return;
      this.host.count(`gift.${id}`);
      this.hearts.burst(g.at.x, g.at.y + 0.15, g.at.z, 3, 0.15);
      if (id === 'shell') this.host.shell(); else this.host.notify('收下了一根羽毛，红的金的蓝的都有');
    } };
  }

  offer(pl: Player): Offer | null {
    if (this.time < this.handUntil) return null;
    const bird = this.parrots.offer(pl);
    if (bird) return bird;
    const a = this.atHand(pl);
    if (!a) return null;
    const { bag } = this.host, t = this.time, what = bag.banana > 0 ? 'banana' : bag.coconut > 0 ? 'coconut' : null, name = a.info.name;
    if (a.info.greedy && !a.info.fish && what && t - a.fed > 25) return { text: `喂${name}${what === 'banana' ? '香蕉' : '椰子'}`, act: () => this.feed(a, what) };
    if (a.info.fish && bag.fish.length && t - a.fed > 25 && t > this.dishUntil) return { text: `给${name}一条鱼`, act: () => this.feedFish(a) };
    const pal = this.pals.of(a);
    if (pal && !a.following && t - a.stroked < 30 && t - a.stroked > 2) return { text: `叫${name}一起走`, act: () => { this.setAlong(pal.id, true); a.stroked = -99; pal.lost = 0; this.cry(a); this.host.notify(`${name}跟着你走了`); } };
    if (!a.info.pet || (a.following && pl.speed > 0.5)) return null;
    return { text: a.info.pet, act: () => this.stroke(a) };
  }

  /** The player goes down to the animal (or stands, for a tall one) at arm's length, and `then` puts the hands to work for `seconds`. */
  private meetHand(a: Animal, seconds: number, food: boolean, then: (coat: Coat, pose: Pose) => void): void {
    const p = this.host.player, coat = coatOf(a.kind, a.id), tall = !!coat && coat.high * a.scale > 0.95;
    // seen from outside the player gets close; through the eyes a little room is left, so that the animal's face stays in the picture
    const room = p.character.headless ? (coat && coat.high * a.scale > 0.5 ? 0.64 : 0.76) : coat && coat.high * a.scale > 0.5 ? 0.52 : 0.44;
    const gap = Math.max(food ? a.kind.mouth.z * a.scale + (p.character.headless ? 0.72 : 0.5) : (coat?.ahead ?? 0) * a.scale + room, a.info.r * a.scale + 0.2), from = Math.atan2(p.pos.x - a.x, p.pos.z - a.z), w = this.host.world;
    // on this side of the animal if there is room, else a little way round it
    let x = p.pos.x, z = p.pos.z;
    for (const turn of AROUND) {
      const tx = a.x + Math.sin(from + turn) * gap, tz = a.z + Math.cos(from + turn) * gap;
      if (w.blocked(tx, tz, 0.25, p.pos.y) || Math.abs(w.groundAt(tx, tz, p.pos.y + 0.5) - a.y) > 0.3) continue;
      x = tx; z = tz; break;
    }
    const yaw = Math.atan2(a.x - x, a.z - z);
    this.handUntil = a.until = this.time + seconds + 2;
    this.walk.start({ x, z, yaw }, () => {
      p.startPose(tall ? 'idle' : 'kneel', { y: p.pos.y, yaw, duration: seconds });
      this.handUntil = a.until = this.time + seconds;
      if (coat && a.mover) then(coat, a.mover.pose);
    });
  }

  /** What is being offered, in the player's right hand. */
  private food: THREE.Object3D | null = null;
  private take(what: 'banana' | 'coconut'): void {
    this.drop();
    this.food = held.make(what === 'banana' ? 'banana' : 'cocoHalf');
    this.host.player.character.grip(this.food, 'handR', FOOD[what]);
  }
  private drop(): void { if (this.food) this.host.player.character.detach(this.food); this.food = null; }

  /** A hand held out to a parrot on its perch, with a banana in it or as a place to step on to. */
  private meetBird(bird: THREE.Vector3, seconds: number, banana: boolean): void {
    const p = this.host.player, w = this.host.world, dx = p.pos.x - bird.x, dz = p.pos.z - bird.z, d = Math.hypot(dx, dz) || 1, yaw = Math.atan2(-dx, -dz), high = bird.y - p.pos.y > 0.55;
    const x = bird.x + dx / d * 0.62, z = bird.z + dz / d * 0.62, free = d > 0.62 && !w.blocked(x, z, 0.25, p.pos.y) && Math.abs(w.groundAt(x, z, p.pos.y + 0.5) - p.pos.y) < 0.35;
    this.handUntil = this.time + seconds + 2;
    this.walk.start(free ? { x, z, yaw } : { x: p.pos.x, z: p.pos.z, yaw }, () => {
      p.startPose(high ? 'idle' : 'kneel', { y: p.pos.y, yaw, duration: seconds + 0.3 });
      this.handUntil = this.time + seconds;
      if (banana) this.take('banana');
      p.touch.start({ seconds, R: (_s, h) => {
        if (p.state !== 'pose') return false;
        // the fist a little below the beak, the banana standing up out of it
        h.fist = true; h.curl = 0.85; h.into.set(-Math.sin(yaw) * -0.35, 1, -Math.cos(yaw) * -0.35).normalize(); h.fingers.set(Math.sin(yaw), 0, Math.cos(yaw));
        h.at.set(bird.x - Math.sin(yaw) * 0.17, bird.y + (banana ? 0.16 : 0.03), bird.z - Math.cos(yaw) * 0.17);
        return;
      } });
    });
  }

  private stroke(a: Animal): void {
    const t = this.time, own = this.pals.of(a);
    a.plan = 'petted'; a.stroked = t; a.trust = Math.min(1, a.trust + 0.34);
    this.meetHand(a, 3.9, false, (coat, pose) => {
      const p = this.host.player, on = () => p.state === 'pose' && a.plan === 'petted';
      p.touch.start({ seconds: 3.5, bow: p.character.headless ? 0.5 : 0.8, back: p.posing === 'kneel' ? KNEEL : 0, R: (s, h) => on() && stroke(coat, pose, s, h), L: !p.character.headless && a.kind.mouth.y * a.scale > 0.3 ? (s, h) => on() && s > 0.35 && scratch(coat, pose, s, h) : undefined });
    });
    if (a.id === 'cat') this.host.sound('purr', a.x, a.y, a.z, 0.6); else this.cry(a);
    this.hearts.burst(a.x, a.y + a.kind.mouth.y * a.scale + 0.12, a.z, 4, a.info.r);
    if (own && !a.following) this.host.notify(`${a.info.name}很想你 · 再按一次可以叫它一起走`); else if (a.info.loyal && !a.following) this.host.notify(`${a.info.name}蹭了蹭你`);
    this.save();
  }

  // ---- a fish for the cat: laid on the ground, eaten down to the bones, which lie there for a little while
  private dish = new CookedFish();
  private dishUntil = -1;
  private diner: { a: Animal; from: number; cook: [number, number]; bites: number } | null = null;

  private feedFish(a: Animal): void {
    const { bag, notify } = this.host;
    // the smallest one, and rather a raw one: the cat does not mind, the player might
    const f = [...bag.fish].sort((p, q) => +!!p.cook - +!!q.cook || p.cm - q.cm)[0];
    if (!f || !bag.take(f)) return;
    a.fed = this.time; a.trust = 1; a.plan = 'feed'; this.dishUntil = this.time + 20;
    this.meetHand(a, 1.7, true, (_coat, pose) => {
      const p = this.host.player, cook: [number, number] = f.cook ? COOKED_LOOK[f.cook] : [0, 0], start = this.time;
      const ahead = pose.toWorld(pose.point(a.kind.skel!.at('head'), a.kind.mouth, V)).sub(p.pos).setY(0).length(), dir = Math.atan2(a.x - p.pos.x, a.z - p.pos.z);
      this.dish.setFish(f.id, f.cm); this.dish.setCook(...cook);
      // across in front of its paws, on its side, with the middle where the mouth comes down
      const x = p.pos.x + Math.sin(dir) * (ahead + 0.035), z = p.pos.z + Math.cos(dir) * (ahead + 0.035), y = this.host.world.groundAt(x, z, a.y + 0.5), half = this.dish.length / 2;
      this.dish.rotation.set(-Math.PI / 2, dir, 0, 'YXZ');
      const rest = new THREE.Vector3(x + Math.cos(dir) * half, y + 0.022 + this.dish.length * 0.04, z - Math.sin(dir) * half);
      this.dish.position.copy(rest).setY(rest.y + 0.3); this.dish.visible = true;
      a.until = start + 7.5; this.diner = { a, from: start + 1.1, cook, bites: 0 }; this.dishUntil = start + 14;
      p.touch.start({ seconds: 1.4, bow: p.character.headless ? 0.45 : 0.85, back: KNEEL, R: (s, h) => {
        if (p.state !== 'pose') { this.dish.position.copy(rest); return false; }
        const k = Math.min(1, s / 0.75), low = k * k * (3 - 2 * k);
        this.dish.position.copy(rest).setY(rest.y + 0.3 * (1 - low));
        h.at.set(x, this.dish.position.y + 0.035 + (s > 0.85 ? (s - 0.85) * 0.5 : 0), z); h.into.set(0, -1, 0); h.fingers.set(Math.sin(dir), 0, Math.cos(dir)); h.curl = s > 0.85 ? 0.15 : 0.5;
        return;
      } });
    });
    this.host.count('fish.given');
    notify(`${a.info.name}闻到鱼味了`);
    this.save();
  }

  /** Bite by bite; whatever is left goes when nobody needs it any more. */
  private supper(): void {
    const d = this.diner, t = this.time;
    if (t > this.dishUntil) { this.dish.visible = false; this.diner = null; return; }
    if (!d) return;
    const n = Math.floor((t - d.from) / 1.25);
    if (n <= d.bites || n > 4) return;
    d.bites = n;
    const { a } = d, l = this.dish.length;
    if (n < 4) this.dish.bite(n - 1, l * [0.5, 0.34, 0.66][n - 1], n % 2 ? 0.05 : -0.05, l * 0.13);
    else { this.dish.picked(); this.diner = null; this.hearts.burst(a.x, a.y + a.kind.mouth.y * a.scale + 0.12, a.z, 5, a.info.r); this.host.sound('purr', a.x, a.y, a.z, 0.6); return; }
    this.host.sound('munch', a.x, a.y + 0.1, a.z, 0.4);
  }

  private feed(a: Animal, what: 'banana' | 'coconut'): void {
    const { bag, notify } = this.host, t = this.time;
    if (bag[what] <= 0) return;
    bag[what]--; a.fed = t; a.trust = Math.min(1, a.trust + 0.5); a.plan = 'feed';
    this.meetHand(a, 2.8, true, (_coat, pose) => {
      const p = this.host.player;
      a.until = this.time + 4.5;
      this.take(what);
      p.touch.start({ seconds: 2.4, bow: p.character.headless ? 0.4 : 0.8, back: p.posing === 'kneel' ? KNEEL : 0, R: (_s, h) => p.state === 'pose' && offerTo(a.kind, pose, a.y, h) });
    });
    this.host.sound('munch', a.x, a.y + 0.2, a.z, 0.5);
    this.hearts.burst(a.x, a.y + a.kind.mouth.y * a.scale + 0.12, a.z, 5, a.info.r);
    notify(`${a.info.name}吃得很香`);
    this.save();
  }
}
