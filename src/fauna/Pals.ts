import * as THREE from 'three';
import { G } from '../render/globals';
import type { Mover as Deck } from '../world/World';
import { ACTS, pick, SPRING, type ActId } from './acts';
import type { Animal, FaunaHost } from './Fauna';
import { fromHand } from './touch';
import { Gear, RING_FLOOR } from './gear';
import { Gifts } from './gifts';
import { Drops } from './Hearts';
import { Rhythm } from './rhythm';
import { BONNET, SEATS } from './seats';

export type PalId = 'dog' | 'cat';
/** land: on its feet; swim: afloat; fly: with the jetpack; seat: in the player's car or boat; hop: a leap from one place to another */
type Mode = 'land' | 'swim' | 'fly' | 'seat' | 'hop';

interface Pal {
  id: PalId; a: Animal; gear: Gear; mode: Mode; side: number;
  /** falling or jumping */
  vy: number; air: boolean;
  /** the ground its feet were on last and where that was, how high the body is above it, and how far it is raised to keep nose and rump clear of the slope */
  base: number; bx: number; bz: number; off: number; lift: number;
  /** the way it follows: straight to the player's side, or along the player's own footsteps from crumb number `crumb` on */
  crumb: number; clear: boolean; look: number;
  /** seconds it has been cut off from the player, and without getting any nearer */
  lost: number; slow: number; best: number;
  /** with the jetpack beside a player who climbs: where it hovers, metres to the player's side and behind; until when that is good */
  hs: number; hb: number; hat: number;
  /** seconds spent waiting beside the player */
  idle: number;
  from: THREE.Vector3; to: THREE.Vector3; u: number;
  deck: Deck | null; local: THREE.Vector3; heading: number;
  turnRate: number; down: number; wet: boolean; tilt: THREE.Quaternion;
  /** it has not been shown to the player yet */
  fresh: boolean;
  /** where it likes to run just now, metres to the player's side and behind; where it is drawn to; until when */
  s: number; b: number; ws: number; wb: number; change: number;
  /** where it waits while the player stands still, seen from the player (who may stand on a ship under sail) */
  stay: THREE.Vector3 | null; strolls: boolean;
  /** what it does while it waits: the position it keeps, what comes next and when, what it did last, how long it sniffs about */
  rest: 'stand' | 'sit' | 'lie'; next: ActId | null; nextAt: number; done: ActId | null; sniff: number;
  /** has been watching a dance, and what it did when that was over: until when it is busy with its paw */
  critic: boolean; paw: number;
  /** seconds driven since it got into the car, and what it does with the warm car afterwards */
  drove: number; nap: Nap | null;
  /** the morning after a night by the player's bed: where it lies, and for how long the player has been up */
  dawn: { t: number; up: number } | null;
  /** in the wrong cabin of the cable car; and it has some explaining to do when it lands */
  astray: Astray | null; aloof: boolean;
  /** wet from swimming */
  soaked: boolean;
}
/**
 * The cat and a car that has just been driven. seat: it stays where it sat when the player gets out; out, up: down beside
 * the car and onto the bonnet; sleep; wake: the engine has been started; down, off, sulk: it goes, and sits there with its
 * back to the car.
 */
interface Nap { car: THREE.Object3D; stage: 'seat' | 'out' | 'up' | 'sleep' | 'wake' | 'down' | 'off' | 'sulk'; t: number; side: number; met: boolean; purred: boolean }
/**
 * The cat and the cable car. left: it does not get in with the player; in: it sits in the other cabin, which goes the other
 * way; back: it comes flying after them. `still`: seconds that cabin has stood in its station, `out`: that the player has been out of theirs.
 */
/** on the side wall of a cabin, where one sees it from the other cabin as they pass */
const SILL: [number, number, number, number] = [-1.05, 0.97, 0.98, Math.PI];
interface Astray { cabin: THREE.Object3D; stage: 'left' | 'in' | 'back'; t: number; still: number; out: number; met: boolean; at: THREE.Vector3 }
/** A footstep of the player's. On a ship it is kept in the ship's own space (`at`) and sails along with her. */
interface Crumb { n: number; x: number; y: number; z: number; deck: Deck | null; at: THREE.Vector3 | null }

const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), QS = new THREE.Quaternion(), E = new THREE.Euler(), BALL = new THREE.Sphere(), UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (dt: number, k: number) => 1 - Math.exp(-dt * k);
/** how deep it sits in the water: the feet are this far under the surface when it floats */
const DRAFT: Record<PalId, number> = { dog: 0.335, cat: 0.14 };
const GRAVITY = 13;
/** m/s: they can always keep up with a running player */
const TOP = 10.5;
/** how much ground it wants under and around its feet */
const PADS: Record<PalId, number> = { dog: 0.26, cat: 0.2 };
const RIM = [1, 0, 0.5, 0.866, -0.5, 0.866, -1, 0, -0.5, -0.866, 0.5, -0.866];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * The player's own dog and cat. They come along wherever the player goes: on foot (when the straight way is barred they
 * take the player's own footsteps, so stairs, planks, doors and caves need no path finding), with a jetpack when the
 * player flies or climbs where paws cannot go, paddling or in a swim ring when the player swims, on a seat of whatever
 * the player drives. Where they cannot follow (a wave, a shaft in the cave) they wait and come after the player later.
 */
export class Pals {
  readonly group = new THREE.Group();
  readonly list: Pal[] = [];
  private crumbs: Crumb[] = []; private count = 0;
  /** the height of the footsteps where the animal in hand has just run along them, or null */
  private hint: number | null = null;
  private time = 0;
  /** the player's way: free ground to the left and to the right, whether that is too little for a dog beside them, for how long they have stood still, which way they are heading */
  private way = { l: 2.1, r: 2.1, narrow: false, next: 0, still: 0, yaw: 0 };
  readonly drops = new Drops();
  readonly rhythm = new Rhythm();
  readonly gifts = new Gifts();

  constructor(private host: FaunaHost, dog: Animal, cat: Animal) {
    this.group.add(this.drops.group, this.gifts.group);
    for (const [id, a, side] of [['dog', dog, -1], ['cat', cat, 1]] as const) {
      const gear = new Gear(id, a.kind);
      this.group.add(gear.group);
      this.list.push({
        id, a, gear, mode: 'land', side, vy: 0, air: false, base: 0, bx: 1e9, bz: 0, off: 0, lift: 0, crumb: -1, clear: false, look: 0, lost: 0, slow: 0, best: 1e9, hs: 0, hb: 1.4, hat: 0, idle: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), u: 0,
        deck: null, local: new THREE.Vector3(), heading: 0, turnRate: 0, down: 0, wet: false, tilt: new THREE.Quaternion(), fresh: true,
        s: side * 1.4, b: 0.9, ws: side * 1.4, wb: 0.9, change: 0, stay: null, strolls: false, rest: 'stand', next: null, nextAt: 0, done: null, sniff: 0, critic: false, paw: 0, drove: 0, nap: null, dawn: null, astray: null, aloof: false, soaked: false,
      });
    }
  }

  of(a: Animal): Pal | null { return this.list.find((p) => p.a === a) ?? null; }

  /** The one that is nearer to `p`, of those that came along. */
  nearest(p: THREE.Vector3): PalId {
    const [dog, cat] = this.list, far = (q: Pal) => Math.hypot(q.a.x - p.x, q.a.z - p.z) + (q.a.following ? 0 : 1000);
    return far(cat) < far(dog) ? 'cat' : 'dog';
  }

  /** All four feet on something. */
  grounded(p: Pal): boolean { return (p.mode === 'land' && !p.air) || (p.mode === 'seat' && p.u >= 1); }

  /** Sent home or called back. */
  join(p: Pal, on: boolean): void {
    p.a.following = on; p.a.plan = 'stand'; p.a.until = 0; p.lost = on ? 9 : 0; p.crumb = -1; p.deck = null; p.mode = 'land'; p.air = false; p.vy = 0; p.nap = p.dawn = p.astray = null;
    if (!on) { p.a.x = p.a.home.x; p.a.z = p.a.home.z; p.a.placed = false; }
  }

  // ------------------------------------------------------------------------------------------ ground
  /** Height of the ground a step further on, or null when it cannot go there. */
  private step(p: Pal, x: number, z: number, wet: boolean, firm = false): number | null {
    const w = this.host.world, y = p.air ? p.base : p.a.y;
    let g = w.groundAt(x, z, y + 0.45);
    if (wet) { const float = w.waterAt(x, z, G.uTime.value, y + 0.6) - DRAFT[p.id]; if (float > g && Math.abs(float - y) < 1.2) g = float; }      // over deep water it floats
    if (g - y > 0.62 || y - g > (wet ? 1.3 : 0.55) || w.blocked(x, z, p.a.info.r * 0.6 * p.a.scale + 0.04, Math.max(g, y - 0.1))) return null;
    if (!wet && this.depth(x, z, g) > DRAFT[p.id]) return null;
    // never nearer to an edge than it is already
    if (!wet) { const n = this.brink(p.id, x, z, g); if (n && (firm || n > this.brink(p.id, p.a.x, p.a.z, y))) return null; }
    return g;
  }

  /** How much of the ground round a place falls away: 0 on firm ground, up to 6. `W` points away from the drop. */
  private brink(id: PalId, x: number, z: number, g: number): number {
    const w = this.host.world, k = PADS[id]; let n = 0; W.set(0, 0, 0);
    for (let i = 0; i < 12; i += 2) if (g - w.groundAt(x + RIM[i] * k, z + RIM[i + 1] * k, g + 0.45) > 0.55) { n++; W.x -= RIM[i]; W.z -= RIM[i + 1]; }
    return n;
  }

  /** How much room there is beside the player for somebody to run there. */
  private survey(dt: number): void {
    const { player: p, world: w } = this.host, y = this.way, c = p.pos, flat = Math.hypot(p.vel.x, p.vel.z);
    y.still = flat < 0.25 ? y.still + dt : 0; y.yaw += wrap(p.yaw - y.yaw) * ease(dt, 3.5);
    if (p.state !== 'ground') { if (p.state !== 'air') { y.l = y.r = 2.1; y.narrow = false; } return; }
    if (this.time < y.next) return;
    y.next = this.time + 0.1;
    const reach = (dir: number) => {
      let h = c.y;
      for (let d = 0.3; d < 2.2; d += 0.3) {
        const x = c.x + Math.cos(p.yaw) * dir * d, z = c.z - Math.sin(p.yaw) * dir * d, g = w.groundAt(x, z, h + 0.45);
        if (Math.abs(g - h) > 0.42 || w.blocked(x, z, 0.1, g)) return d - 0.3;
        h = g;
      }
      return 2.1;
    };
    y.l = reach(1); y.r = reach(-1);
    y.narrow = y.l + y.r < (y.narrow ? 2.0 : 1.55);
  }

  private depth(x: number, z: number, ground: number): number { return this.host.world.waterAt(x, z, G.uTime.value, ground + 0.3) - ground; }

  /** Can it walk straight from where it is to this place? */
  private walkable(p: Pal, x: number, y: number, z: number, wet: boolean): boolean {
    const a = p.a, d = Math.hypot(x - a.x, z - a.z), n = Math.ceil(d / 0.35), y0 = a.y, air = p.air;
    if (air) { a.y = p.base; p.air = false; }
    let ok = true;
    for (let i = 1; i <= n && ok; i++) { const g = this.step(p, a.x + (x - a.x) * i / n, a.z + (z - a.z) * i / n, wet); if (g === null) ok = false; else a.y = g; }
    ok &&= Math.abs(a.y - y) < 0.9 && (wet || !this.brink(p.id, x, z, a.y));
    a.y = y0; p.air = air;
    return ok;
  }

  /** Remembers where the player has walked. A leap or a climb ends the trail. */
  private track(): void {
    const p = this.host.player, s = p.state, last = this.crumbs[this.crumbs.length - 1];
    if (!(s === 'ground' || (s === 'air' && !p.gliding) || (s === 'swim' && p.dive < 0.6)) || p.towed) return;
    if (last) {
      const d = Math.hypot(p.pos.x - last.x, p.pos.z - last.z), dy = Math.abs(p.pos.y - last.y);
      if (d < 0.45 && dy < 0.6) return;
      if (d > 3 || dy > 2.4) this.crumbs.length = 0;
    }
    const deck = this.host.world.aboard(p.pos.x, p.pos.y + 0.4, p.pos.z), at = V.copy(p.pos);
    // where the player walked along an edge the way is kept a little further in
    if (s === 'ground') for (let i = 0; i < 4 && this.brink('dog', at.x, at.z, at.y); i++) {
      const l = Math.hypot(W.x, W.z); if (l < 0.5) break;
      const x = at.x + W.x / l * 0.08, z = at.z + W.z / l * 0.08, g = this.host.world.groundAt(x, z, at.y + 0.4);
      if (Math.abs(g - at.y) > 0.3 || this.host.world.blocked(x, z, 0.15, g)) break;
      at.set(x, g, z);
    }
    // where the player leapt the way runs on along the ground
    else if (s === 'air') { const g = this.host.world.groundAt(at.x, at.z, at.y + 0.45); if (at.y - g < 1.6) at.y = g; }
    this.crumbs.push({ n: this.count++, x: at.x, y: at.y, z: at.z, deck, at: deck ? at.clone().applyMatrix4(deck.inverse) : null });
    if (this.crumbs.length > 130) this.crumbs.shift();
  }

  /** The latest footstep that an animal can get to from where it is, or -1. */
  private pickUp(p: Pal, wet: boolean): number {
    const a = p.a;
    let near: Crumb | null = null, d = 1.1, tries = 9, skip = 0;
    for (let i = this.crumbs.length - 1; i >= 0; i--) {
      const c = this.crumbs[i], e = Math.hypot(c.x - a.x, c.z - a.z);
      if (Math.abs(c.y - a.y) > 1.1) continue;
      if (e < 0.6) return c.n;
      if (e < d) { d = e; near = c; }
      if (e < 7.5 && tries > 0 && --skip < 0) { skip = e < 1.6 ? 0 : 2; tries--; if (this.walkable(p, c.x, c.y, c.z, wet)) return c.n; }
    }
    return near ? near.n : -1;
  }

  // ------------------------------------------------------------------------------------------ every frame
  /** `view`: what the camera sees. Returns after posing the animal; the caller draws it. */
  update(p: Pal, dt: number, time: number, view: THREE.Frustum, cam: THREE.Vector3): void {
    this.time = time;
    // at a mouth of the cave the player can be inside and the animal still outside, or the other way round: it asks about the ground where it is itself
    const under = this.host.world.under, inside = under?.active, { a: { x, y, z } } = p, { pos } = this.host.player;
    if (under) under.active = under.covers(x, y, z) || (under.active && Math.hypot(pos.x - x, pos.z - z) < 10);
    this.live(p, dt, time, view, cam);
    if (under) under.active = inside!;
  }

  /** the car the player drives, or has just got out of */
  private car: THREE.Object3D | null = null;

  private live(p: Pal, dt: number, time: number, view: THREE.Frustum, cam: THREE.Vector3): void {
    const { a } = p, { player: pl } = this.host, m = a.mover!, w = m.want;
    let carrier = this.host.carrier();
    if (carrier) this.car = carrier.kind === 'car' ? carrier.object : null;
    if (carrier && !SEATS[carrier.kind][p.id]) carrier = null;          // no room for it: runs along
    for (const k of Object.keys(w) as (keyof typeof w)[]) w[k] = 0;
    m.look = null; m.v = 0; m.w = 0; m.flat = p.mode === 'land';
    this.hint = null;
    if (p.deck) this.carry(p);

    const flying = pl.state === 'fly' || pl.gliding;
    if (p.dawn && this.morning(p, p.dawn, dt)) carrier = null;
    else if (this.astray(p, dt, carrier, view)) carrier = null;
    else if (p.nap && this.nap(p, p.nap, dt, carrier?.object ?? null, view)) carrier = null;
    else if (carrier) { if (p.mode !== 'seat') this.board(p); }
    else if (p.mode === 'seat') this.alight(p, flying);
    else if (p.mode !== 'fly' && (flying || this.outOfReach(p))) this.takeOff(p, view);

    if (p.nap || p.dawn || p.astray) { /* has been seen to */ }
    else if (p.mode === 'seat') this.sit(p, dt, carrier!);
    else if (p.mode === 'hop') this.leap(p, dt);
    else if (p.mode === 'fly') this.fly(p, dt, flying, view);
    else {
      if (a.plan === 'petted' || a.plan === 'feed') this.held(p, dt);
      else { this.follow(p, dt); this.rejoin(p, dt, view); }
      this.settle(p, dt);
    }
    if (p.mode !== 'land' && p.mode !== 'seat') m.stop();
    const lookFar = cam.distanceTo(V.set(a.x, a.y, a.z));
    m.pose.scale = a.scale;
    m.update(dt);
    const afloat = p.mode === 'swim';
    p.gear.update(dt, time, m.pose, p.mode === 'fly', p.mode === 'fly' ? this.thrust(p) : 0, p.id === 'cat' && afloat, lookFar);
    if (p.id === 'cat' && afloat) p.gear.float(a.x, p.down, a.z, m.pose.turn);
    p.deck = p.mode === 'land' ? this.host.world.aboard(a.x, a.y + 0.3, a.z) : null;
    if (p.deck) { p.local.set(a.x, a.y, a.z).applyMatrix4(p.deck.inverse); V.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)).transformDirection(p.deck.inverse); p.heading = Math.atan2(V.x, V.z); }
  }

  /** Once a frame, before the animals. */
  begin(dt: number): void {
    this.time += dt; this.rhythm.update(dt, this.host.player); this.survey(dt); this.drops.update(dt);
    { const pl = this.host.player; this.gifts.update(dt, V.set(pl.pos.x + Math.sin(pl.yaw) * 0.3, pl.pos.y + 1.0, pl.pos.z + Math.cos(pl.yaw) * 0.3)); }
    for (const c of this.crumbs) if (c.deck) { V.copy(c.at!).applyMatrix4(c.deck.matrix); c.x = V.x; c.y = V.y; c.z = V.z; }
    this.track();
  }

  private thrust(p: Pal): number { return clamp(0.45 + Math.hypot(this.host.player.vel.x, this.host.player.vel.z) * 0.035 + p.vy * 0.06, 0.25, 1); }

  /** It stands on a ship that has moved on since the last frame. */
  private carry(p: Pal): void {
    const a = p.a; V.copy(p.local).applyMatrix4(p.deck!.matrix); a.x = V.x; a.y = V.y; a.z = V.z;
    V.set(Math.sin(p.heading), 0, Math.cos(p.heading)).transformDirection(p.deck!.matrix); a.yaw = Math.atan2(V.x, V.z);
  }

  private held(p: Pal, dt: number): void {
    const a = p.a, w = a.mover!.want, pl = this.host.player;
    if (a.plan === 'feed') { w.eat = a.info.fish ? 1 : fromHand(a.id); w.happy = 0.6; } else { w.pet = 1; w.happy = 1; }
    this.face(p, dt, Math.atan2(pl.pos.x - a.x, pl.pos.z - a.z)); this.watch(p); if (a.plan === 'petted') a.mover!.look!.y = a.y + Math.max(a.kind.mouth.y * a.scale + 0.1, 0.72); a.v = 0; p.idle = 0; a.mover!.stop(); p.next = null; p.stay = null;
    if (this.time > a.until) a.plan = 'stand';
  }

  private watch(p: Pal): void { const q = this.host.player.pos; (p.a.mover!.look = new THREE.Vector3()).set(q.x, q.y + 1.5, q.z); }

  private face(p: Pal, dt: number, yaw: number): void {
    const off = wrap(yaw - p.a.yaw), rate = Math.abs(off) > 0.3 || Math.abs(p.a.mover!.w) > 0 ? clamp(off * 4, -4, 4) : 0;
    p.a.yaw += rate * dt; p.a.mover!.w = rate;
  }

  // ------------------------------------------------------------------------------------------ on foot, and in the water
  private follow(p: Pal, dt: number): void {
    const { player: pl, world } = this.host, a = p.a, m = a.mover!, w = m.want, info = a.info, water = p.mode === 'swim', c = pl.pos;
    const dx = c.x - a.x, dz = c.z - a.z, dp = Math.hypot(dx, dz), dy = c.y - a.y, flat = Math.hypot(pl.vel.x, pl.vel.z);
    const swimmer = pl.state === 'swim', sunk = swimmer && pl.dive > 0.9, up = pl.state === 'wall' || pl.state === 'tree' || pl.state === 'zip' || (pl.state === 'ride' && this.host.carrier()?.kind !== 'horse') || this.host.climbing() || !!pl.towed;
    let gx = a.x, gz = a.z, gy = a.y, speed = 0, trail = false;
    const show = this.rhythm.on && !water && dp < 8 && Math.abs(dy) < 1.5, busy = this.time < p.paw && dp < 5 && Math.abs(dy) < 1.5 && !water && !up;
    if (show !== p.critic) {
      p.critic = show; p.stay = null;
      // the dance is over, and the cat has not been watching, whatever it looked like
      if (!show && p.id === 'cat' && !water && this.rhythm.t > 10.5 && m.mood.sit > 0.8) { p.paw = this.time + 5; p.rest = 'sit'; p.next = null; p.nextAt = this.time + 9; m.play('wash', a.seed > 0.5 ? 1 : -1); p.done = 'wash'; }
    }
    const bathes = pl.state === 'pose' && this.depth(c.x, c.z, c.y) > 0.4;          // sits in a pool: they keep their distance, afloat if need be
    const wet = water || swimmer || bathes || (pl.state === 'ground' && this.depth(c.x, c.z, c.y) > 0.06);

    if (up || sunk) {
      // it cannot come along: stays where it is, eyes on the player. A diver is waited for on the surface right above.
      if (sunk && water && dp > 5) { gx = c.x; gz = c.z; speed = clamp(dp * 0.5, 0.8, 3.2); }
      p.idle = 0;
    } else if (!busy) {
      const way = this.way, still = way.still > 0.3, other = this.list[p === this.list[0] ? 1 : 0], level = Math.abs(dy + (swimmer ? 0.8 : 0)) < 1.3, cy = swimmer ? a.y : c.y;
      // where there is no room beside the player they go one behind the other
      const file = way.narrow && !water && !swimmer, od = Math.hypot(c.x - other.a.x, c.z - other.a.z), second = other.a.following && other.mode === 'land' && Math.abs(other.a.y - a.y) < 2.5 && (Math.abs(od - dp) < 0.5 ? p.id === 'cat' : od < dp);
      if (!still) { p.stay = null; this.roam(p, other, dt); }
      let sx: number, sz: number;
      if (still) { p.stay ??= this.place(p, other, cy, wet, undefined, show ? 1.75 + a.seed * 0.3 : undefined); sx = c.x + p.stay.x; sz = c.z + p.stay.z; }
      else {
        let s = clamp(p.s, 0.25 - way.r, way.l - 0.25), b = p.b;
        if (Math.abs(s) < 0.85) b = Math.max(b, 1.0);
        if (swimmer) { s = Math.sign(p.s || 1) * Math.max(Math.abs(p.s), 1.2); b = clamp(p.b, -0.2, 1.3); }
        const fx = Math.sin(way.yaw), fz = Math.cos(way.yaw);
        sx = c.x + fz * s - fx * b; sz = c.z - fx * s - fz * b;
      }
      const lead = file && !still && dp < 3.4 && level ? this.lead(p, second ? 2.6 : 1.8) : null;
      if (this.time > p.look) {
        p.look = this.time + 0.16 + a.seed * 0.05;
        p.clear = !file && dp < 9 && level && (this.walkable(p, sx, cy, sz, wet) || (p.crumb = -1, this.walkable(p, c.x - dx / (dp || 1) * 1.1, cy, c.z - dz / (dp || 1) * 1.1, wet)));
        if (p.clear) p.crumb = -1; else if (p.crumb < 0 || dp < 3) p.crumb = this.pickUp(p, wet);
      }
      if (!p.clear && dp < 9 && level) { sx = c.x - dx / (dp || 1) * 1.2; sz = c.z - dz / (dp || 1) * 1.2; }
      const rest = a.v < 0.05 ? (p.id === 'dog' ? 2.2 : 2.5) : 1.55, ds = Math.hypot(sx - a.x, sz - a.z);
      if (lead) {
        // the player has turned round and comes towards it: on ahead, back the way they came
        if (lead !== 'wait') { gx = lead.x; gz = lead.z; gy = lead.y; trail = true; speed = clamp(flat + (Math.hypot(gx - a.x, gz - a.z) - 0.2) * 1.5, 0, TOP); }
      } else if (still && p.stay && dp < 3.2 && level && !swimmer && !water && (file || p.clear)) {
        if (!file && ds > (a.v > 0.05 ? 0.15 : 0.45)) { gx = sx; gz = sz; speed = p.strolls ? info.walk * 0.9 : clamp(ds * 1.6, info.walk, 4); }
      } else if (p.clear || (water && swimmer)) {
        if (dp > rest || (!still && ds > 0.8) || (a.v > 0.05 && ds > 0.4 && dp > 0.9) || (swimmer && ds > 0.8)) { gx = sx; gz = sz; speed = clamp(flat * 0.9 + ds * 1.3, water ? 0.5 : info.walk, water ? 5.4 : TOP); }
      } else if (p.crumb >= 0) {
        // along the player's footsteps, one behind the other
        const first = this.crumbs[0]?.n ?? 0;
        let i = p.crumb - first;
        if (i < 0) p.crumb = -1;
        else {
          while (i < this.crumbs.length - 1 && Math.hypot(this.crumbs[i].x - a.x, this.crumbs[i].z - a.z) < 0.35) i++;
          const q = this.crumbs[i], left = Math.max(dp + Math.abs(dy) * 0.6, (this.crumbs.length - 1 - i) * 0.46 + Math.hypot(q.x - a.x, q.z - a.z)), gap = second ? 2.2 : 1.25;
          p.crumb = q.n;
          if (left > gap + (a.v > 0.05 ? 0.05 : 0.5)) { gx = q.x; gz = q.z; gy = q.y; trail = true; speed = clamp(flat + (left - gap) * 1.6, 0.4, TOP); }
        }
      }
    }
    if (water) speed = Math.min(speed, 5.4);

    // ---- while it waits
    if (speed === 0) {
      const slow = flat < 0.2, pose = pl.state === 'pose';
      p.idle = slow && !up && !sunk ? p.idle + dt : 0;
      if (dp < 9 || up) this.watch(p);
      w.happy = dp < 2.6 && slow ? (p.id === 'dog' ? 0.5 : 0.2) : 0.15;
      if (pl.anim === 'dance' || pl.anim === 'cheer') w.happy = 1;
      if (water) m.stop();
      else {
        const liesDown = pose && (pl.anim === 'lie' || pl.anim === 'bed' || pl.anim === 'lounge');
        if (up) { w.sit = 1; m.stop(); p.next = null; } else if (show) this.attend(p, dt); else if (busy) { w.sit = 1; m.look = null; p.idle = 0; } else this.pass(p, dt, dp, liesDown);
        if (!up && !show && !busy && this.time > p.paw + 4 && dp > 0.7 && dp < 6 && w.sit && (!m.act || ACTS[m.act].base === 'sit')) this.face(p, dt, Math.atan2(dx, dz));
      }
    } else { if (!p.strolls) p.idle = 0; m.stop(); p.next = null; p.rest = 'stand'; p.nextAt = Math.max(p.nextAt, this.time + rnd(0.8, 3)); }
    if ((m.mood.sit > 0.4 || m.mood.lie > 0.4 || Math.abs(m.over) > 0.3) && !water && !p.air) speed = Math.min(speed, 0.0);          // up on its feet first

    // ---- the way there
    const tx = gx - a.x, tz = gz - a.z, dist = Math.hypot(tx, tz), top = a.v > 2 ? 7 : 4.5;
    if (speed > 0 && dist < 0.12 && !trail) speed = 0;
    if (speed > 0) {
      const off = wrap(Math.atan2(tx, tz) - a.yaw), rate = clamp(off * 6, -top, top);
      if (Math.abs(off) > 0.9 && !trail) speed *= Math.max(0.2, 1 - (Math.abs(off) - 0.9));
      a.yaw += rate * dt; m.w = rate;
    }
    a.v += clamp(speed - a.v, -11 * dt, 7.5 * dt); if (a.v < 0.01) a.v = 0;
    if (a.v > 0) {
      const l = Math.min(a.v * dt, trail ? dist : 9), sx = trail ? tx / (dist || 1) : Math.sin(a.yaw), sz = trail ? tz / (dist || 1) : Math.cos(a.yaw), nx = a.x + sx * l, nz = a.z + sz * l;
      if (trail) {
        const from = p.air ? p.base : a.y, hint = from + (gy - from) * Math.min(1, l / Math.max(dist, 0.05)), up = world.groundAt(nx, nz, Math.max(from, hint) + 0.45) - a.y;
        if (up > 0.4 && up < 2.6 && up > l * 2.5) {
          // too high to run onto: jumps first and goes on once it is up there
          if (!p.air) { p.air = true; p.vy = Math.sqrt(2 * GRAVITY * (up + 0.15)); }
        } else { a.x = nx; a.z = nz; this.hint = hint; }
      }
      else {
        const g = this.step(p, nx, nz, wet);
        if (g !== null) { a.x = nx; a.z = nz; a.stuck = Math.max(0, a.stuck - dt * 2); }
        else {
          // feels its way round
          a.stuck += dt; a.v *= Math.exp(-dt * 5);
          for (const s of [0.5, -0.5, 1.1, -1.1, 1.7, -1.7]) { const y = a.yaw + s * p.side; if (this.step(p, a.x + Math.sin(y) * 0.3, a.z + Math.cos(y) * 0.3, wet) !== null) { a.yaw += Math.sign(wrap(y - a.yaw)) * 5 * dt; if (a.stuck > 0.25) { a.x += Math.sin(y) * 0.8 * dt; a.z += Math.cos(y) * 0.8 * dt; } break; } }
          if (a.stuck > 0.6) { a.stuck = 0; p.clear = false; p.look = this.time + 0.8; p.crumb = this.pickUp(p, wet); }
        }
      }
    }
    // off the player's toes, and off each other's
    const room = bathes ? 0.95 : info.r * a.scale + 0.30;
    if (dp < room && Math.abs(dy) < 1 && !p.air && !pl.towed) { const k = (room - dp) * Math.min(1, dt * 8) / (dp || 0.01), nx = a.x - dx * k, nz = a.z - dz * k; if (this.step(p, nx, nz, wet) !== null) { a.x = nx; a.z = nz; } }
    const o = this.list[p === this.list[0] ? 1 : 0].a, ex = a.x - o.x, ez = a.z - o.z, e = Math.hypot(ex, ez) || 0.01;
    if (o.following && e < 0.5 && Math.abs(o.y - a.y) < 0.6) { const nx = a.x + ex / e * (0.5 - e) * dt * 4, nz = a.z + ez / e * (0.5 - e) * dt * 4; if (this.step(p, nx, nz, wet) !== null) { a.x = nx; a.z = nz; } }
    m.v = water ? 0 : a.v / a.scale;
  }

  /** Where it runs beside a walking player: now on this side, now on that, behind or ahead, never for long. */
  private roam(p: Pal, o: Pal, dt: number): void {
    const dog = p.id === 'dog';
    if (this.time > p.change) {
      p.change = this.time + rnd(2.4, 6.5);
      for (let i = 0; i < 8; i++) {
        const ahead = Math.random() < (dog ? 0.32 : 0.1), side = Math.random() < 0.5 ? -1 : 1;
        p.wb = ahead ? -rnd(0.7, dog ? 2.6 : 1.2) : rnd(-0.2, dog ? 2.3 : 3.0); p.ws = side * (p.wb < 1 ? rnd(1.05, 2.0) : rnd(0, 1.9));
        if (!o.a.following || Math.hypot(p.ws - o.ws, p.wb - o.wb) > 1.1) break;
      }
    }
    // from one side to the other it passes behind the player
    const over = p.ws * p.s < 0 || Math.abs(p.ws) < 0.85, tb = over || Math.abs(p.s) < 0.85 ? Math.max(1.0, p.wb) : p.wb, ts = over && p.b < 0.95 ? p.s : p.ws, k = dt * 1.3;
    p.s += clamp(ts - p.s, -k, k); p.b += clamp(tb - p.b, -k, k);
  }

  /** Where it waits near a player who has stopped: about where it has come to, not on the other one's place. */
  private place(p: Pal, o: Pal, y: number, wet: boolean, from?: number, far?: number): THREE.Vector3 {
    const a = p.a, c = this.host.player.pos, d = Math.hypot(a.x - c.x, a.z - c.z), r = far ?? clamp(d, 1.15, 1.6 + a.seed * 0.5), at = from ?? Math.atan2(a.x - c.x, a.z - c.z);
    p.strolls = false;
    for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const x = c.x + Math.sin(at + turn) * r, z = c.z + Math.cos(at + turn) * r, ox = o.stay ? c.x + o.stay.x : o.a.x, oz = o.stay ? c.z + o.stay.z : o.a.z;
      if (o.a.following && Math.hypot(ox - x, oz - z) < 0.85) continue;
      if (this.walkable(p, x, y, z, wet)) return new THREE.Vector3(x - c.x, 0, z - c.z);
    }
    return new THREE.Vector3(a.x - c.x, 0, a.z - c.z);
  }

  /** On a narrow way with the player coming towards it: the footstep to go on to, 'wait' while they are far enough, or null. */
  private lead(p: Pal, gap: number): Crumb | 'wait' | null {
    const { pos: c, vel } = this.host.player, a = p.a, v = Math.hypot(vel.x, vel.z), ex = a.x - c.x, ez = a.z - c.z, d = Math.hypot(ex, ez);
    if (v < 0.3 || ex * vel.x + ez * vel.z < 0.45 * d * v) return null;
    if (d > gap) return 'wait';
    let best: Crumb | null = null, e = 1e9;
    for (const q of this.crumbs) {
      const x = q.x - c.x, z = q.z - c.z, l = Math.hypot(x, z);
      if (l < d || l > gap + 1.2 || x * vel.x + z * vel.z < 0.5 * l * v || Math.abs(q.y - a.y) > 0.6) continue;
      const k = Math.abs(l - gap - 0.4) + Math.hypot(q.x - a.x, q.z - a.z) * 0.3;
      if (k < e) { e = k; best = q; }
    }
    return best;
  }

  /** The player dances. The dog joins in, bouncing on the beat and now and then spinning round. The cat turns its back; only the tip of its tail gives it away in the end. */
  private attend(p: Pal, dt: number): void {
    const a = p.a, m = a.mover!, w = m.want, r = this.rhythm, c = this.host.player.pos, to = Math.atan2(c.x - a.x, c.z - a.z);
    m.stop(); p.next = null; p.idle = 0; p.sniff = 0; m.beats = r.beats;
    if (p.id === 'dog') {
      p.rest = 'stand'; w.happy = 0.6; w.groove = m.mood.sit < 0.2 && m.mood.lie < 0.2 ? 1 : 0;
      // twice round in six beats out of sixteen, the first time soon
      const turn = (b: number) => { const k = (b + 5) % 16, u = clamp((k - 10) / 6, 0, 1); return Math.floor((b + 5) / 16) + u * u * (3 - 2 * u); }, d = (turn(r.beats) - turn(r.beats - r.step)) * Math.PI * 4;
      if (d > 0) { a.yaw += d * p.side; m.w = d * p.side / Math.max(dt, 1e-3); m.look = null; } else this.face(p, dt, to);
      return;
    }
    p.rest = 'sit'; m.look = null; w.happy = 0; w.alert = 0; w.sit = 1;
    if (Math.abs(wrap(to + Math.PI - a.yaw)) > 0.5 || Math.abs(m.w) > 0) this.face(p, dt, to + Math.PI);
    if (r.t > 10) w.groove = 1;
  }

  /** Passing the time: sits down, washes, stretches, chases its tail, strolls a few steps; in the end it lies down and falls asleep. */
  private pass(p: Pal, dt: number, dp: number, tired: boolean): void {
    const a = p.a, m = a.mover!, w = m.want, k = m.mood, late = tired || p.idle > (p.id === 'dog' ? 60 : 46), t = this.time, flatHere = Math.abs(a.pitch) < 0.22 && Math.abs(a.roll) < 0.22;
    if (late && !m.act && p.next === null) p.rest = 'lie';
    else if (p.rest === 'stand' && p.idle > 1.4 + a.seed * 2 && !m.act && !p.next && t > p.sniff) p.rest = 'sit';
    if (m.act) {
      if (m.act === 'chase') { const u = clamp(Math.min(m.actT / 0.4, (3.0 - m.actT) / 0.5), 0, 1), r = 5.2 * u * m.actSide; a.yaw += r * dt; m.w = r; }
      else if (m.act === 'pounce' && m.actT > SPRING) {
        if (m.actT - dt <= SPRING && !p.air) { p.air = true; p.vy = 2.2; }
        if (p.air) { const x = a.x + Math.sin(a.yaw) * 2.4 * dt, z = a.z + Math.cos(a.yaw) * 2.4 * dt; if (this.step(p, x, z, false, true) !== null) { a.x = x; a.z = z; p.stay?.set(x - this.host.player.pos.x, 0, z - this.host.player.pos.z); } }
      } else if (m.act === 'shake' && p.soaked) { if (m.actT > 0.2 && m.actT < 1.2) this.drops.fling(a.x, a.y + 0.3 * a.scale, a.z, a.yaw, Math.random() < dt * 45 ? 3 : 1); else if (m.actT >= 1.2) p.soaked = false; }
    } else if (p.next) {
      // into position first
      const ready = p.rest === 'sit' ? k.sit > 0.93 : p.rest === 'lie' ? k.lie > 0.93 : k.sit < 0.06 && k.lie < 0.06 && k.eat < 0.1;
      if (ready) { m.play(p.next, Math.random() < 0.5 ? -1 : 1); p.done = p.next; p.next = null; p.nextAt = t + ACTS[p.done].long + (late ? rnd(8, 16) : rnd(2.5, 7)); }
    } else if (p.soaked && p.idle > 0.25) { p.next = 'shake'; p.rest = 'stand'; }
    else if (t > p.nextAt && p.idle > 1.6 && !(late && p.idle > 85)) {
      const busy = this.list.find((o) => o !== p)!.a, room = flatHere && !this.way.narrow && dp > 0.95 && this.open(p, 0.65) && (!busy.following || Math.hypot(busy.x - a.x, busy.z - a.z) > 1);
      if (!late && !this.way.narrow && Math.random() < 0.22) {
        const at = this.place(p, this.list.find((o) => o !== p)!, this.host.player.pos.y, false, Math.atan2(a.x - this.host.player.pos.x, a.z - this.host.player.pos.z) + rnd(0.5, 1.5) * (Math.random() < 0.5 ? -1 : 1), rnd(1.2, 2.4));
        p.stay = at; p.strolls = true; p.sniff = t + rnd(3.5, 6); p.rest = 'stand'; p.nextAt = t + rnd(6, 10);
      } else if (flatHere || !late) { p.next = pick(p.id, p.done, room, late || !flatHere ? (late ? 'lie' : 'sit') : undefined); if (p.next) p.rest = ACTS[p.next].base; }
    }
    if (p.rest === 'stand' && t < p.sniff && !m.act) { w.eat = 0.9; m.look = null; }
    if (p.rest === 'sit') w.sit = 1;
    if (p.rest === 'lie') { w.lie = 1; if (late && p.idle > (tired ? 25 : 85)) { w.sleep = w.curl = 1; m.look = null; } }
  }

  /** Level ground all round it. */
  private open(p: Pal, r: number): boolean {
    for (let i = 0; i < 12; i += 2) { const g = this.step(p, p.a.x + RIM[i] * r, p.a.z + RIM[i + 1] * r, false, true); if (g === null || Math.abs(g - p.a.y) > 0.18) return false; }
    return true;
  }

  /**
   * Feet on the ground, or falling onto it. On the player's trail `hint` is the height the footsteps had here. On a slope
   * they keep to the ground however fast it runs; only a step is smoothed, and always from above, so they never sink in.
   */
  private feet(p: Pal, x: number, z: number, dt: number, hint: number | null): void {
    const a = p.a, w = this.host.world, was = p.base + p.off;
    let mx = x - p.bx, mz = z - p.bz, l = Math.hypot(mx, mz);
    if (l > 1.5 || (!p.air && Math.abs(a.y - was) > 0.12)) { p.base = a.y; p.off = l = mx = mz = 0; }      // somebody has put it down here
    let g = w.groundAt(x, z, Math.max(p.base, hint ?? -1e9) + 0.45);
    if (hint !== null && Math.abs(g - hint) > 0.9) g = hint;
    const rise = g - p.base;
    p.base = g; p.bx = x; p.bz = z;
    if (!p.air) {
      if (Math.abs(rise) > l * 1.7 + 0.025) p.off = Math.max(0, p.off - rise);
      p.off *= Math.exp(-dt * 13);
      // a step up ahead: the body rises before the feet are there, or leaps when it is a high one
      if (l > 0.005) {
        const v = l / Math.max(dt, 1e-3), far = 0.14 + v * 0.05, at = (d: number) => w.groundAt(x + mx / l * d, z + mz / l * d, g + 0.45) - g, h = at(far);
        if (h > 0.04 && h < 0.7) {
          const m = at(far / 2) / h;
          if (m < 0.25 || m > 0.75) {
            if (h > 0.24 && v > 1.2) { p.air = true; p.vy = Math.max(Math.sqrt(2 * GRAVITY * (h + 0.08)), Math.min(4, h * v / far + GRAVITY * far / v / 2)); }
            else p.off += Math.max(0, h - p.off) * ease(dt, 6 + v * 3);
          }
        }
      }
      if (p.off > 0.34) { p.air = true; p.vy = 0.4; }
      a.y = g + p.off;
    } else {
      p.vy -= GRAVITY * dt; a.y += p.vy * dt;
      if (a.y <= g) { a.y = g; p.air = false; p.vy = 0; }
      p.off = a.y - g;
    }
  }

  /** Height, water and slope under it, and with that where the body goes. */
  private settle(p: Pal, dt: number): void {
    const a = p.a, w = this.host.world, m = a.mover!, t = G.uTime.value, draft = DRAFT[p.id];
    const under = w.groundAt(a.x, a.z, a.y + 0.45), level = w.waterAt(a.x, a.z, t, a.y + 0.3), deep = level - under;
    if (p.mode === 'land' && deep > draft && a.y < level - draft * 0.6) {
      p.mode = 'swim'; p.soaked = p.id === 'dog'; p.air = false; p.vy = 0; p.down = level; a.v *= 0.5;
      this.host.sound('splash_small', a.x, level, a.z, 0.35);
    } else if (p.mode === 'swim' && deep < draft * 0.85) { p.mode = 'land'; a.y = Math.max(under, level - draft); }
    let pitch = 0, roll = 0, lift = 0;
    if (p.mode === 'swim') {
      p.down += (level - p.down) * ease(dt, 9);
      if (p.id === 'dog') { m.want.swim = 1; m.want.sit = m.want.lie = m.want.sleep = 0; a.y = p.down - draft; pitch = -0.2; roll = 0.04 * Math.sin(t * 2.1); }
      else {
        // high and dry in its ring, which rocks on the waves
        const s = Math.sin(a.yaw) * 0.3, c = Math.cos(a.yaw) * 0.3, at = (x: number, z: number) => { const h = w.waterAt(x, z, t); return h < level - 1 ? level : h; };
        pitch = clamp(Math.atan2(at(a.x - s, a.z - c) - at(a.x + s, a.z + c), 0.6), -0.3, 0.3) - a.v * 0.02; roll = clamp(Math.atan2(at(a.x - c, a.z + s) - at(a.x + c, a.z - s), 0.6), -0.3, 0.3) * -1 + 0.03 * Math.sin(t * 1.7);
        a.y = p.down; m.want.sit = 1; m.want.lie = m.want.sleep = 0; m.want.alert = 0.4;
      }
      m.slope.pitch = pitch;
    } else {
      this.feet(p, a.x, a.z, dt, this.hint);
      if (p.air) m.want.fly = clamp(Math.abs(p.vy) * 0.3, 0.35, 0.8);
      else {
        const half = a.info.r * a.scale, s = Math.sin(a.yaw) * half, c = Math.cos(a.yaw) * half, at = (x: number, z: number) => { const h = w.groundAt(x, z, a.y + 0.35); return Math.abs(h - p.base) > 0.5 ? p.base : h; }, fore = at(a.x + s, a.z + c), hind = at(a.x - s, a.z - c), tip = Math.sin(a.pitch) * half;
        pitch = clamp(-Math.atan2(fore - hind, 2 * half), -0.85, 0.85);
        lift = clamp(Math.max(fore - (a.y - tip), hind - (a.y + tip)), 0, 0.16); roll = clamp(Math.atan2(at(a.x + c * 0.6, a.z - s * 0.6) - at(a.x - c * 0.6, a.z + s * 0.6), 1.2 * half), -0.4, 0.4) * 0.8;
      }
      m.slope.pitch = 0;
    }
    const k = ease(dt, p.mode === 'swim' ? 5 : 8 + a.v * 1.5); p.lift += (lift - p.lift) * ease(dt, 18); a.pitch += (pitch - a.pitch) * k; a.roll += (roll - a.roll) * k;
    m.pose.turn.setFromEuler(E.set(a.pitch, a.yaw, a.roll, 'YXZ'));
    if (p.mode === 'swim' && p.id === 'cat') m.pose.place.set(a.x, a.y, a.z).add(V.set(0, RING_FLOOR, CAT_IN_RING * a.scale).applyQuaternion(m.pose.turn));
    else m.pose.place.set(a.x, a.y + (p.mode === 'land' ? p.lift : 0), a.z);
  }

  // ------------------------------------------------------------------------------------------ coming back
  /** Left behind by a climb, a dive or a flight: runs up again once the player has arrived somewhere. */
  private rejoin(p: Pal, dt: number, view: THREE.Frustum): void {
    const { player: pl } = this.host, a = p.a, dp = Math.hypot(pl.pos.x - a.x, pl.pos.z - a.z), dy = Math.abs(pl.pos.y - a.y), arrived = (pl.state === 'ground' || pl.state === 'pose' || (pl.state === 'swim' && pl.dive < 0.6)) && !this.host.climbing() && !pl.towed;
    if (!arrived) { p.lost = Math.min(p.lost, 0.3); p.slow = 0; p.best = dp + dy; return; }
    const d = dp + dy;
    if (d < p.best - 0.3 || d < 4) { p.best = d; p.slow = 0; } else { p.slow += dt; if (d > p.best + 6) p.best = d; }
    const cut = d > 32 || (p.crumb < 0 && !p.clear && (dy > 1.3 || dp > 7));
    p.lost = cut ? p.lost + dt : Math.max(0, p.lost - dt);
    // cut off by a height or by something in the way: over it with the jetpack, for all to see; from far away or through rock it runs up from behind
    if ((p.lost > (dy > 1.3 ? 0.4 : 0.8) || p.slow > 4.5) && !p.fresh && d <= 32 && p.mode === 'land' && pl.state !== 'swim' && this.air(p)) { this.takeOff(p, view); return; }
    if (p.lost > (d > 32 ? 0.8 : 1.3) || p.slow > 4.5) this.appear(p, view);
  }

  /** Can it fly straight to the player? Under the open sky it always can, over whatever is in between; in the cave only past no rock. */
  private air(p: Pal): boolean {
    const w = this.host.world, a = p.a, c = this.host.player.pos;
    if (!w.under?.active) return true;
    for (let i = 1; i < 10; i++) { const k = i / 10; if (w.blocked(a.x + (c.x - a.x) * k, a.z + (c.z - a.z) * k, 0.15, a.y + (c.y - a.y) * k + 0.5)) return false; }
    return true;
  }

  private seen(view: THREE.Frustum, x: number, y: number, z: number): boolean { BALL.center.set(x, y + 0.3, z); BALL.radius = 0.5; return view.intersectsSphere(BALL); }

  /** Puts it down out of sight behind the player, on ground from which it can run up. */
  private appear(p: Pal, view: THREE.Frustum): boolean {
    const { player: pl, world } = this.host, a = p.a, c = pl.pos, wet = pl.state === 'swim', put = (x: number, y: number, z: number, crumb: number) => {
      const near = Math.hypot(c.x - x, c.z - z); this.hint = null;
      a.x = x; a.y = y; a.z = z; a.yaw = near > 0.2 ? Math.atan2(c.x - x, c.z - z) : pl.yaw; a.v = near > 3 ? a.info.run * 0.7 : 0; a.pitch = a.roll = 0; a.placed = true;
      p.mode = 'land'; p.crumb = crumb; p.clear = false; p.look = crumb >= 0 ? this.time + 0.3 : 0; p.lost = p.slow = 0; p.best = near; p.air = false; p.vy = 0; p.deck = null; p.idle = 0; a.stuck = 0;
      if (p.fresh) { p.fresh = false; a.v = 0; }
      return true;
    };
    if (!wet && !p.fresh) {
      let far = 0, pick: Crumb | null = null;
      for (let i = this.crumbs.length - 1; i > 0 && far < 15; i--) {
        const q = this.crumbs[i], r = this.crumbs[i - 1]; far += Math.hypot(q.x - r.x, q.z - r.z);
        if (far > 3.5 && !this.seen(view, r.x, r.y, r.z) && world.waterAt(r.x, r.z, 0, r.y + 0.3) - r.y < DRAFT[p.id] && Math.abs(world.groundAt(r.x, r.z, r.y + 0.4) - r.y) < 0.3) { pick = r; if (far > 7) break; }
      }
      if (pick) return put(pick.x, pick.y, pick.z, pick.n);
    }
    const o = this.list[p === this.list[0] ? 1 : 0].a, was = [a.x, a.y, a.z] as const;
    let spare: [number, number, number] | null = null;
    for (const d of p.fresh ? [1.7, 2.1, 2.6, 1.3] : [9, 7, 5.2, 3.8, 2.6, 1.8, 1.2]) for (let i = 0; i < 9; i++) {
      const ang = pl.yaw + (p.fresh ? p.side * -(0.9 + i * 0.3) : Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.35 * p.side), x = c.x + Math.sin(ang) * d, z = c.z + Math.cos(ang) * d;
      if (o.following && Math.hypot(o.x - x, o.z - z) < 0.6) continue;
      a.x = x; a.z = z; a.y = wet ? c.y + 0.6 : world.groundAt(x, z, c.y + (pl.state === 'pose' ? 0.35 : 0.6));      // (beside someone who sits: on the floor, not on the table)
      if (Math.abs(a.y - c.y) > 1.6 || this.step(p, x, z, wet, true) === null || !this.walkable(p, c.x, wet ? a.y : c.y, c.z, wet)) continue;
      if (d < 3 || !this.seen(view, x, a.y, z)) return put(x, a.y, z, -1);
      spare ??= [x, a.y, z];
    }
    if (spare) return put(...spare, -1);
    if (pl.state === 'swim' && pl.dive > 0.6) { [a.x, a.y, a.z] = was; p.lost = 0; return false; }
    return put(c.x - Math.sin(pl.yaw) * 0.55 + Math.cos(pl.yaw) * 0.3 * p.side, c.y, c.z - Math.cos(pl.yaw) * 0.55 - Math.sin(pl.yaw) * 0.3 * p.side, -1);
  }

  // ------------------------------------------------------------------------------------------ in the air
  private takeOff(p: Pal, view: THREE.Frustum): void {
    const { player: pl } = this.host, a = p.a;
    if (Math.hypot(pl.pos.x - a.x, pl.pos.y - a.y, pl.pos.z - a.z) > 45) this.behind(p, view);
    p.mode = 'fly'; p.vy = Math.hypot(pl.pos.x - a.x, pl.pos.z - a.z) < 3 && Math.abs(pl.pos.y - a.y) < 2 ? 1.2 : 2.5; p.air = false; p.u = 0; p.crumb = -1; p.turnRate = 0; p.hat = 0;
    a.plan = 'stand';
    this.host.sound('flap', a.x, a.y, a.z, 0.25);
  }

  /** Far away when the player takes to the air: it comes up from behind. */
  private behind(p: Pal, view: THREE.Frustum): void {
    const { player: pl } = this.host, a = p.a, up = this.seen(view, pl.pos.x - Math.sin(pl.yaw) * 14, pl.pos.y, pl.pos.z - Math.cos(pl.yaw) * 14) ? 24 : 14;
    a.x = pl.pos.x - Math.sin(pl.yaw) * up + Math.cos(pl.yaw) * p.side * 2; a.z = pl.pos.z - Math.cos(pl.yaw) * up - Math.sin(pl.yaw) * p.side * 2;
    a.y = Math.max(pl.pos.y - 1, this.host.world.groundAt(a.x, a.z, 999) + 0.5); a.yaw = pl.yaw; a.placed = true;
  }

  /** The player is on a ladder, a trunk, a rock face or a rope, where paws cannot go. */
  private climber(): boolean {
    const { player: pl, world } = this.host, s = pl.state;
    if (pl.towed || s === 'ride' || s === 'swim' || !(s === 'wall' || s === 'tree' || s === 'zip' || this.host.climbing())) return false;
    return pl.pos.y > world.waterAt(pl.pos.x, pl.pos.z, G.uTime.value, pl.pos.y + 0.5) + 1.2;          // (not on a surfboard)
  }

  /** ... and has got so far that it has to put its jetpack on to stay with them. */
  private outOfReach(p: Pal): boolean {
    const a = p.a, c = this.host.player.pos;
    return this.climber() && (Math.abs(c.y - a.y) > 1.9 || Math.hypot(c.x - a.x, c.z - a.z) > 6);
  }

  /** Ground at the player's height, or lower or higher with stairs or a slope leading there. */
  private joined(x: number, z: number, g: number): boolean {
    const c = this.host.player.pos;
    return Math.abs(g - c.y) <= 0.6 || Math.abs(this.host.world.groundAt((x + c.x) / 2, (z + c.z) / 2, Math.max(c.y, g) + 0.5) - (g + c.y) / 2) <= 0.4;
  }

  /** From the ground under it there is a way on foot to the player. */
  private footing(p: Pal, low: number): boolean {
    const a = p.a, c = this.host.player.pos, y = a.y;
    a.y = low;
    const ok = this.walkable(p, c.x, c.y, c.z, false), n = ok ? -1 : this.pickUp(p, false), crumb = this.crumbs.find((q) => q.n === n);
    a.y = y;
    return ok || (!!crumb && Math.abs(crumb.y - low) < 0.6);
  }

  /** A free place in the air beside a climber, clear of the rock and of floors above and below; or, `down`, one to land on beside the player. */
  private berth(p: Pal, down: boolean): void {
    const { player: pl, world } = this.host, c = pl.pos, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), way = this.way;
    p.hat = this.time + 0.3;
    let best = 1e9;
    for (const s of down ? [1.3, 0.8, 0.35, -1.3, -0.35] : [1.5, 1.0, 2.1, -1.5, 0.55, 0]) for (const b of down ? [0.8, 1.4, 2.0] : [0.5, 0.9, 1.4, 2.0, 2.9]) {
      const side = s * p.side, x = c.x + fz * side - fx * b, z = c.z - fx * side - fz * b;
      let cost = Math.abs(s - (down ? 1.3 : 1.5)) + (down ? 0.6 : 0.4) * b + (side === p.hs && b === p.hb ? -0.4 : 0) + (down || b > 0.6 ? 0 : 0.7);
      if (down) {
        const g = world.groundAt(x, z, c.y + 0.5);
        if (Math.abs(g - c.y) > 1.9 || world.blocked(x, z, 0.15, g) || this.depth(x, z, g) > DRAFT[p.id]) cost += 9;
        if (!this.joined(x, z, g)) cost += 6;
        if (this.brink(p.id, x, z, g) || (way.narrow && (side > way.l || -side > way.r))) cost += 4;
      } else {
        if (world.groundAt(x, z, c.y - 0.4) > c.y + 0.1) cost += 20;
        else if (world.groundAt(x, z, c.y + 2.2) > c.y - 0.5) cost += 5;
        if (world.blocked(x, z, 0.3, c.y + 0.5)) cost += 5;
      }
      if (cost < best) { best = cost; p.hs = side; p.hb = b; }
    }
  }

  private fly(p: Pal, dt: number, flying: boolean, view: THREE.Frustum): void {
    const { player: pl, world } = this.host, a = p.a, m = a.mover!, c = pl.pos, t = this.time, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), ox = a.x, oy = a.y, oz = a.z;
    p.u += dt;
    // up here for a climber, or on its way after a player who is on firm ground again far above or below
    // (down to someone under a roof: the floor they stand on counts, not the roof)
    const eye = flying ? a.y + 0.8 : Math.min(a.y + 0.8, c.y + 0.2), floor = world.groundAt(a.x, a.z, eye), sea = world.waterAt(a.x, a.z, G.uTime.value, a.y + 0.5), low = Math.max(floor, sea - DRAFT[p.id]);
    // (close behind a player who runs up steep stairs it comes down on the stairs)
    const climb = !flying && this.climber(), near = a.y - low < 1.8 && c.y - low < 3.4 && Math.hypot(c.x - a.x, c.z - a.z) < 4, on = flying || climb || (pl.state !== 'swim' && c.y - a.y > 2 && !near);
    if (!flying && t > p.hat) this.berth(p, !climb);
    if (on) {
      if (Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z) > 70) this.behind(p, view);
      const s = p.side * (p.id === 'dog' ? 1.75 : 1.55), back = (p.id === 'dog' ? 0.1 : 0.55) - 0.25 * Math.sin(t * 0.6 + a.seed * 7), rise = (p.id === 'dog' ? 0.55 : 0.75) + 0.16 * Math.sin(t * 1.4 + a.seed * 20);
      if (flying) V.set(c.x + fz * s - fx * back + pl.vel.x * 0.27, c.y + rise + pl.vel.y * 0.2, c.z - fx * s - fz * back + pl.vel.z * 0.27);
      else V.set(c.x + fz * p.hs - fx * p.hb, c.y + rise + (climb ? 0 : 0.8), c.z - fx * p.hs - fz * p.hb);
      const k = ease(dt, Math.min(3.6, 1 + p.u * 2.4));
      a.y += (V.y - a.y) * k;
      let nx = a.x + (V.x - a.x) * k, nz = a.z + (V.z - a.z) * k;
      // with rock in the way it goes up first, then across
      if (!flying && world.groundAt(nx, nz, a.y + 0.8) > a.y + 0.5 && world.groundAt(a.x, a.z, a.y + 0.8) <= a.y + 0.5) { nx = a.x; nz = a.z; if (V.y - a.y < 2) a.y += 6 * dt; }
      a.x = nx; a.z = nz;
      if (a.y < low + 0.35 && !(climb && low > c.y + 1)) a.y += (low + 0.35 - a.y) * ease(dt, 10);
    } else {
      // down again, next to where the player is
      const k = ease(dt, 2.6), h = a.y - low;
      a.x += (c.x + fz * p.hs - fx * p.hb + pl.vel.x * 0.3 - a.x) * k; a.z += (c.z - fx * p.hs - fz * p.hb + pl.vel.z * 0.3 - a.z) * k;
      const walks = pl.state === 'ground' && p.u < 12;
      // not down a drop beside the way, nor into a hole it could not walk out of
      const want = pl.state === 'air' ? Math.max(pl.vel.y * 0.9, -14) : walks && low < c.y - 2 ? clamp((c.y + 0.6 - a.y) * 3, -9, 4) : walks && h < 1.2 && !this.footing(p, low) ? 0 : -clamp(h * 1.7, 0.9, 9);
      p.vy += (want - p.vy) * ease(dt, 5); a.y += p.vy * dt;
      const land = Math.max(low, world.groundAt(a.x, a.z, eye));
      if (a.y - land < 0.05) {
        a.y = land; p.mode = 'land'; p.vy = 0; p.air = false; a.v = 0; p.lost = 0; p.slow = 0; p.best = 1e9; p.look = 0; p.clear = false;
        // nothing has happened, if you please
        if (p.aloof) { p.aloof = false; p.paw = this.time + 7; p.rest = 'sit'; p.next = null; p.nextAt = this.time + 11; m.mood.sit = Math.max(m.mood.sit, 0.5); m.play('wash', 1); p.done = 'wash'; }
        if (world.blocked(a.x, a.z, 0.12, a.y)) p.lost = 9;          // came down inside something: starts again behind the player
        m.pose.place.set(a.x, a.y, a.z); return;
      }
    }
    const ax = (a.x - ox) / Math.max(dt, 1e-3), ay = (a.y - oy) / Math.max(dt, 1e-3), az = (a.z - oz) / Math.max(dt, 1e-3), v = Math.hypot(ax, az);
    if (on) p.vy += (ay - p.vy) * ease(dt, 6);
    const aim = v > 2.2 ? Math.atan2(ax, az) : pl.yaw, turn = wrap(aim - a.yaw);
    a.yaw += turn * ease(dt, 5); p.turnRate += (clamp(turn * 3, -2, 2) - p.turnRate) * ease(dt, 4);
    // the nose goes up when it hovers and comes down with speed
    const pitch = clamp(-0.48 + v * 0.028, -0.48, -0.1) - clamp(p.vy * 0.05, -0.35, 0.4), k = ease(dt, 4);
    a.pitch += (pitch - a.pitch) * k; a.roll += (clamp(-p.turnRate * 0.35, -0.6, 0.6) + 0.05 * Math.sin(t * 2.2 + a.seed * 9) - a.roll) * k;
    m.want.fly = 1; m.want.happy = p.id === 'dog' ? 0.8 : 0; if (v < 2) this.watch(p);
    m.slope.pitch = a.pitch; a.v = 0; p.idle = 0;
    m.pose.turn.setFromEuler(E.set(a.pitch, a.yaw, a.roll, 'YXZ'));
    m.pose.place.set(a.x, a.y, a.z);
  }

  // ------------------------------------------------------------------------------------------ on board
  private board(p: Pal): void { p.mode = 'seat'; p.drove = 0; p.from.set(p.a.x, p.a.y, p.a.z); p.u = p.from.distanceTo(this.host.player.pos) > 14 ? 1 : 0; p.tilt.copy(p.a.mover!.pose.turn); p.a.plan = 'stand'; p.crumb = -1; p.next = null; p.nextAt = this.time + rnd(4, 9); }

  private sit(p: Pal, dt: number, c: NonNullable<ReturnType<FaunaHost['carrier']>>): void {
    const a = p.a, m = a.mover!, s = SEATS[c.kind][p.id]!;
    c.object.updateWorldMatrix(true, false);
    p.u = Math.min(1, p.u + dt * 1.7);
    c.object.matrixWorld.decompose(W, Q, V);
    p.to.set(s[0], s[1], s[2]).applyMatrix4(c.object.matrixWorld);
    Q.multiply(QS.setFromAxisAngle(UP, s[3]));
    this.arc(p, Q, 0.9);
    if (this.host.player.speed > 2) p.drove += dt;
    if (p.u >= 1) { m.want.sit = 1; m.want.happy = p.id === 'dog' ? 0.7 : 0.1; m.want.alert = 0.3;
      if (!m.act && this.time > p.nextAt && m.mood.sit > 0.93) { const act = pick(p.id, p.done, false, 'sit'); if (act) { m.play(act, Math.random() < 0.5 ? -1 : 1); p.done = act; p.nextAt = this.time + ACTS[act].long + rnd(6, 14); } }
    }
    V.set(0, 0, 1).applyQuaternion(Q); a.yaw = Math.atan2(V.x, V.z); a.v = 0; a.pitch = a.roll = 0; p.vy = 0;
  }

  /** From `from` to `to` in a leap; `u` runs from 0 to 1. */
  private arc(p: Pal, turn: THREE.Quaternion, high: number): void {
    const a = p.a, m = a.mover!, u = p.u, k = u * u * (3 - 2 * u);
    W.copy(p.from).lerp(p.to, k); W.y += Math.sin(u * Math.PI) * high * (p.from.distanceTo(p.to) > 0.6 ? 1 : 0.3);
    a.x = W.x; a.y = W.y; a.z = W.z;
    m.pose.place.copy(W); m.pose.turn.copy(p.tilt).slerp(turn, clamp(u * 1.6, 0, 1)); m.slope.pitch = 0;
    if (u < 1) m.want.fly = 0.7;
  }

  /** The player has got out: down beside them, or straight into the air or the water. */
  private alight(p: Pal, flying: boolean): void {
    const { player: pl, world } = this.host, a = p.a, c = pl.pos;
    const stays = p.id === 'cat' && !flying && this.lingers(p);
    p.drove = 0; if (stays) return;
    p.tilt.copy(a.mover!.pose.turn);
    if (flying || (pl.state === 'air' && c.y - Math.max(world.terrainAt(c.x, c.z), 0) > 4)) { p.mode = 'fly'; p.u = 0; p.vy = 1; p.hat = 0; return; }
    const o = this.list[p === this.list[0] ? 1 : 0].a, wet = pl.state === 'swim', keep = [a.x, a.y, a.z] as const;
    p.from.set(a.x, a.y, a.z); p.to.set(c.x - Math.sin(pl.yaw) * 0.8, c.y, c.z - Math.cos(pl.yaw) * 0.8);
    find: for (const d of [1.2, 1.7, 0.8]) for (let i = 0; i < 12; i++) {
      const ang = pl.yaw + p.side * -(1.2 + i * 0.5), x = c.x + Math.sin(ang) * d, z = c.z + Math.cos(ang) * d;
      if (this.of(o)?.mode !== 'seat' && Math.hypot(o.x - x, o.z - z) < 0.6) continue;
      a.x = x; a.z = z; a.y = world.groundAt(x, z, c.y + 0.6);
      if (Math.abs(a.y - c.y) > 1 && !wet || this.step(p, x, z, true) === null) continue;
      p.to.set(x, Math.max(a.y, world.waterAt(x, z, G.uTime.value) - DRAFT[p.id]), z); break find;
    }
    [a.x, a.y, a.z] = keep;
    p.mode = 'hop'; p.u = 0;
  }

  // ------------------------------------------------------------------------------------------ a warm bonnet
  /** The car has been driven for a while and stands level: the cat stays with it. Surely the first time, one time in three later. */
  private lingers(p: Pal): boolean {
    const car = this.car, s = this.host.player.state;
    if (!car || p.u < 1 || p.drove < 12 || (s !== 'ground' && s !== 'air') || (this.host.told('bonnet') > 0 && Math.random() > 0.34)) return false;
    car.updateWorldMatrix(true, false);
    if (V.setFromMatrixColumn(car.matrixWorld, 1).y < 0.95 || this.host.world.waterAt(p.a.x, p.a.z, G.uTime.value) > p.a.y - 0.6) return false;
    p.nap = { car, stage: 'seat', t: 0, side: -1, met: false, purred: false }; p.next = null;
    return true;
  }

  /** Puts it somewhere on the car. */
  private onCar(p: Pal, car: THREE.Object3D, s: readonly number[]): void {
    const a = p.a, m = a.mover!;
    car.updateWorldMatrix(true, false); car.matrixWorld.decompose(W, Q, V);
    V.set(s[0], s[1], s[2]).applyMatrix4(car.matrixWorld); a.x = V.x; a.y = V.y; a.z = V.z;
    Q.multiply(QS.setFromEuler(E.set(s[4] ?? 0, 0, 0))).multiply(QS.setFromAxisAngle(UP, s[3]));
    m.pose.place.copy(V); m.pose.turn.copy(Q); m.slope.pitch = 0;
    V.set(0, 0, 1).applyQuaternion(Q); a.yaw = Math.atan2(V.x, V.z); a.v = 0; a.pitch = a.roll = 0; p.vy = 0; p.mode = 'seat'; p.u = 1; p.idle = 0;
  }

  /** The ground beside the front wheel on one side of the car, or null when there is something in the way. */
  private beside(p: Pal, car: THREE.Object3D, side: number, out: number): THREE.Vector3 | null {
    const w = this.host.world, at = new THREE.Vector3(side * out, 0.1, 1.15).applyMatrix4(car.matrixWorld), g = w.groundAt(at.x, at.z, at.y + 0.6);
    if (Math.abs(g - at.y) > 0.7 || w.blocked(at.x, at.z, p.a.info.r * 0.6, g) || this.depth(at.x, at.z, g) > DRAFT[p.id]) return null;
    return at.setY(g);
  }

  private spring(p: Pal, to: THREE.Vector3): void { const a = p.a; p.from.set(a.x, a.y, a.z); p.to.copy(to); p.tilt.copy(a.mover!.pose.turn); p.mode = 'hop'; p.u = 0; }

  /** One frame of it. `on`: the vehicle the player is in. False when that is over and it goes with the player as always. */
  private nap(p: Pal, n: Nap, dt: number, on: THREE.Object3D | null, view: THREE.Frustum): boolean {
    const a = p.a, m = a.mover!, w = m.want, { player: pl, world } = this.host, c = pl.pos, far = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z), mine = on === n.car, seen = this.seen(view, a.x, a.y, a.z);
    const end = (lost = 0) => { p.nap = null; p.mode = 'land'; p.lost = lost; p.slow = 0; p.best = 1e9; p.look = 0; p.clear = false; p.crumb = -1; p.air = false; p.vy = 0; p.rest = 'stand'; p.stay = null; a.v = 0; return false; };
    n.t += dt; m.look = null;
    const next = (stage: Nap['stage']) => { n.stage = stage; n.t = 0; };
    if (on && !mine) return end();
    // the player has gone somewhere else: after them, unseen
    if (!mine && far > (seen ? 65 : 45)) return end(9);
    switch (n.stage) {
      case 'seat': {
        if (mine) { p.nap = null; p.mode = 'seat'; p.u = 1; return false; }
        this.onCar(p, n.car, SEATS.car.cat); w.sit = 1; if (far < 8) this.watch(p);
        V.set(BONNET[0], BONNET[1], BONNET[2]).applyMatrix4(n.car.matrixWorld);
        if (far > 5.5 && !seen && !this.seen(view, V.x, V.y, V.z)) { next('sleep'); m.stop(); this.onCar(p, n.car, BONNET); w.lie = w.sleep = w.curl = 1; w.sit = 0; m.mood.sit = 0; m.mood.lie = m.mood.sleep = m.mood.curl = 1; }
        else if (far > 14 || n.t > 24) { const at = this.beside(p, n.car, n.side, 1.75) ?? this.beside(p, n.car, n.side = -n.side, 1.75); if (!at) return end(); m.stop(); next('out'); this.spring(p, at); }
        return true;
      }
      case 'out': case 'up': case 'down':
        if (n.stage === 'up') {
          // (one leap onto the bonnet; `leap` would leave it on the ground)
          if (n.t < 0.45) { m.stop(); w.eat = 0; p.tilt.copy(m.pose.turn); return this.ground(p, dt); }
          p.u = Math.min(1, p.u + dt / 0.55);
          n.car.matrixWorld.decompose(W, Q, V); p.to.set(BONNET[0], BONNET[1], BONNET[2]).applyMatrix4(n.car.matrixWorld);
          Q.multiply(QS.setFromEuler(E.set(BONNET[4], 0, 0))).multiply(QS.setFromAxisAngle(UP, BONNET[3])); p.mode = 'hop'; this.arc(p, Q, 0.45);
          if (p.u >= 1) { p.mode = 'seat'; next('sleep'); }
          return true;
        }
        this.leap(p, dt);
        if (p.mode === 'hop') return true;
        next(n.stage === 'out' ? 'up' : 'off'); p.u = 0; p.from.set(a.x, a.y, a.z); p.base = a.y; p.off = 0;
        return true;
      case 'sleep':
        this.onCar(p, n.car, BONNET); m.flat = true; w.lie = 1; w.sleep = n.t > 3.5 || m.mood.sleep > 0.5 ? 1 : 0; w.curl = n.t > 1 || m.mood.curl > 0.5 ? 1 : 0;
        if (seen && far < 22 && !n.met) { n.met = true; if (!this.host.told('bonnet')) this.host.count('bonnet'); }
        if (far < 2.4 && !n.purred && m.mood.sleep > 0.8) { n.purred = true; this.host.sound('purr', a.x, a.y, a.z, 0.4); }
        if (mine) next('wake');
        return true;
      case 'wake': {
        // in no hurry, unless the ground starts to move
        this.onCar(p, n.car, BONNET);
        if (!mine) { next('sleep'); return true; }
        const up = m.mood.lie < 0.1;
        if (n.t < 0.9) { w.lie = 1; w.alert = 0.6; } else if (up && !m.act && n.t < 2.6) m.play('stretch', 1);
        if ((up && !m.act && n.t > 3) || pl.speed > 1) {
          const at = this.beside(p, n.car, n.side, 1.8) ?? this.beside(p, n.car, n.side = -n.side, 1.8);
          if (!at) { p.nap = null; p.mode = 'land'; return false; }
          m.stop(); next('down'); this.spring(p, at);
        }
        return true;
      }
      case 'off': case 'sulk': {
        const away = Math.atan2(a.x - n.car.position.x, a.z - n.car.position.z);
        if (!on) return end();
        if (n.stage === 'off') {
          V.setFromMatrixColumn(n.car.matrixWorld, 0); const yaw = Math.atan2(V.x * n.side, V.z * n.side), off = wrap(yaw - a.yaw), rate = clamp(off * 5, -4, 4), speed = a.info.walk * 0.9;
          a.yaw += rate * dt; m.w = rate; a.v += clamp(speed - a.v, -3 * dt, 3 * dt);
          const x = a.x + Math.sin(a.yaw) * a.v * dt, z = a.z + Math.cos(a.yaw) * a.v * dt;
          if (this.step(p, x, z, false, true) === null || n.t > 3.6 || Math.hypot(a.x - n.car.position.x, a.z - n.car.position.z) > 4.6) next('sulk'); else { a.x = x; a.z = z; m.v = a.v / a.scale; }
        } else {
          a.v = 0; w.sit = 1;
          if (Math.abs(wrap(away - a.yaw)) > 0.5 || Math.abs(m.w) > 0) this.face(p, dt, away);
          // over it, sooner or later: back in its seat, with one leap or while nobody is looking
          if (!seen && n.t > 3 && far > 9) { p.nap = null; this.board(p); p.u = 1; return false; }
          if (n.t > 9 && far < 6 && pl.speed < 1) { p.nap = null; this.board(p); return false; }
          if (far > 45) { p.nap = null; this.board(p); return false; }
        }
        return this.ground(p, dt);
      }
    }
  }

  // ------------------------------------------------------------------------------------------ the wrong cabin
  /** One frame of it. False when it goes with the player as always. */
  private astray(p: Pal, dt: number, c: ReturnType<FaunaHost['carrier']>, view: THREE.Frustum): boolean {
    const a = p.a, m = a.mover!, w = m.want, pl = this.host.player.pos, far = Math.hypot(pl.x - a.x, pl.y - a.y, pl.z - a.z);
    let n = p.astray;
    if (!n) {
      // it makes up its mind when the player gets in: surely the first time, one ride in five later
      if (p.id !== 'cat' || c?.kind !== 'cable' || !c.other || p.mode !== 'land' || far > 12 || (this.host.told('cabin') > 0 && Math.random() > 0.2)) return false;
      n = p.astray = { cabin: c.other, stage: 'left', t: 0, still: 0, out: 0, met: false, at: new THREE.Vector3() }; p.next = null; m.stop();
    }
    const end = (lost = 0): false => { p.astray = null; p.mode = 'land'; p.lost = lost; p.slow = 0; p.best = 1e9; p.look = 0; p.clear = false; p.crumb = -1; p.air = false; p.vy = 0; p.rest = 'stand'; p.stay = null; a.v = 0; return false; };
    const seen = this.seen(view, a.x, a.y, a.z);
    n.t += dt; m.look = null; n.out = c ? 0 : n.out + dt;
    switch (n.stage) {
      case 'left':
        if (c?.kind !== 'cable') return end();
        w.sit = 1; a.v = 0;
        if ((seen && far < 25) || n.t < 0.5) return this.ground(p, dt);
        n.stage = 'in'; m.stop(); m.mood.sit = 1;
        // falls through: it is in there already
      case 'in': {
        if (far > 20) SILL[0] = n.cabin.worldToLocal(V.set(pl.x, pl.y, pl.z)).x < 0 ? -1.05 : 1.05;      // (the side towards the player)
        this.onCar(p, n.cabin, SILL); w.sit = 1; m.flat = true;
        V.setFromMatrixPosition(n.cabin.matrixWorld); n.still = V.distanceTo(n.at) < 0.02 * Math.max(dt, 0.01) * 60 ? n.still + dt : 0; n.at.copy(V);
        if (seen && far < 9 && !n.met) { n.met = true; this.host.count('cabin'); }
        if (c && c.kind !== 'cable') return end(9);
        if (n.out < 4 || n.still < 20) return true;
        // the long way round, through the air
        V.set(a.x - pl.x, 0, a.z - pl.z); const l = V.length() || 1, k = Math.min(l, 55) / l;
        a.x = pl.x + V.x * k; a.z = pl.z + V.z * k; a.y = Math.max(pl.y + 9, this.host.world.groundAt(a.x, a.z, 1e3) + 5);
        n.stage = 'back'; n.t = 0; p.u = 0; p.mode = 'fly'; w.sit = 0; m.mood.sit = 0; m.stop();
        return true;
      }
      case 'back': {
        if (c) return end();
        p.mode = 'fly';
        const dx = pl.x - a.x, dz = pl.z - a.z, d = Math.hypot(dx, dz), v = Math.min(11, 2.5 + d * 0.7), yaw = Math.atan2(dx, dz), low = this.host.world.groundAt(a.x, a.z, a.y + 1) + 1.4, up = Math.max(low, pl.y + 1.6 + d * 0.12) - a.y;
        a.yaw += wrap(yaw - a.yaw) * (n.t < 0.1 ? 1 : ease(dt, 4)); a.x += dx / (d || 1) * v * dt; a.z += dz / (d || 1) * v * dt; a.y += clamp(up * 1.6, -5, 7) * dt;
        a.pitch = -0.16; a.roll = 0.06 * Math.sin(this.time * 2.2); a.v = 0; w.fly = 1; m.slope.pitch = a.pitch;
        m.pose.turn.setFromEuler(E.set(a.pitch, a.yaw, a.roll, 'YXZ')); m.pose.place.set(a.x, a.y, a.z);
        if (d > 3.2 && n.t < 25) return true;
        end(); p.mode = 'fly'; p.u = 1; p.hat = 0; p.aloof = true; return false;
      }
    }
  }

  // ------------------------------------------------------------------------------------------ a morning in bed
  get taking(): boolean { return this.gifts.taken; }

  /**
   * The player has slept till dawn and still lies there: the cat is curled up on the blanket, the dog lies at the foot of
   * the bed, and one of them has brought something. Surely the first time, later on about every other morning.
   */
  dawn(parrot: boolean): void {
    const { player: pl, world: w } = this.host, c = pl.pos, fx = -Math.sin(pl.yaw), fz = -Math.cos(pl.yaw), told = this.host.told('dawn');
    const here = this.list.filter((p) => p.a.following && p.a.mover);
    if (!here.length || (pl.posing !== 'lie' && pl.posing !== 'bed') || w.under?.active || w.aboard(c.x, c.y + 0.3, c.z) || (told > 0 && Math.random() > 0.55)) return;
    // `up` towards the pillow (a sleeper lies with the feet ahead), `side` to one side
    const at = (up: number, side: number) => [c.x + fx * up + fz * side, c.z + fz * up - fx * side] as const;
    const top = (x: number, z: number) => w.groundAt(x, z, c.y + 0.3), bed = top(c.x, c.z), onBed = (x: number, z: number) => Math.abs(top(x, z) - bed) < 0.12;
    const lay = (p: Pal, x: number, y: number, z: number, yaw: number) => {
      const a = p.a, m = a.mover!;
      p.nap = null; p.dawn = { t: 0, up: 0 }; p.mode = 'seat'; p.u = 1; p.air = false; p.vy = 0; p.deck = null; p.next = null; p.stay = null; p.idle = 0; p.crumb = -1; p.fresh = false; p.lift = 0; p.soaked = false; a.placed = true; a.plan = 'stand';
      a.x = x; a.y = y; a.z = z; a.yaw = yaw; a.v = a.pitch = a.roll = 0;
      for (const k of Object.keys(m.mood) as (keyof typeof m.mood)[]) m.mood[k] = 0;
      m.mood.lie = m.mood.sleep = m.want.lie = m.want.sleep = 1; m.mood.curl = m.want.curl = p.id === 'cat' ? 1 : 0; m.act = null;
    };
    let side = 1;
    for (const p of here) if (p.id === 'cat') {
      search: for (const up of [-0.42, -0.6, -0.25]) for (const s of [0.42, -0.42, 0.34, -0.34]) { const [x, z] = at(up, s); if (onBed(x, z)) { side = Math.sign(s); lay(p, x, bed, z, pl.yaw + s * 2.4); break search; } }
    } else {
      search: for (const [up, s] of [[-1.5, 0], [-1.7, 0], [-1.5, 0.4], [-1.5, -0.4], [-1.95, 0], [-0.6, 1.25], [-0.6, -1.25], [-0.3, 1.5], [-0.3, -1.5]]) {
        const [x, z] = at(up, s), g = w.groundAt(x, z, c.y - 0.12);
        if (c.y - g < 0.15 || c.y - g > 1.1 || w.blocked(x, z, 0.3, g) || this.brink('dog', x, z, g)) continue;
        lay(p, x, g, z, s ? pl.yaw : pl.yaw + Math.PI / 2 * p.side); break search;
      }
    }
    if (!here.some((p) => p.dawn)) return;
    // the present lies by the sleeper's hand, on the side the cat has left free
    const n = this.host.told('gift.shell') + this.host.told('gift.feather'), id = parrot === (n % 2 === 0) ? 'feather' : 'shell';
    for (const s of [-side * 0.46, side * 0.46, -side * 0.38, side * 0.38]) { const [x, z] = at(0.12, s); if (onBed(x, z)) { this.gifts.put(id, x, bed, z, pl.yaw + s * 1.6); break; } }
    this.host.count('dawn');
  }

  /** One frame of that. False when it goes with the player again. */
  private morning(p: Pal, d: NonNullable<Pal['dawn']>, dt: number): boolean {
    const a = p.a, m = a.mover!, w = m.want, { player: pl } = this.host, dog = p.id === 'dog', lying = pl.state === 'pose';
    d.t += dt; if (!lying) d.up += dt;
    const far = Math.hypot(pl.pos.x - a.x, pl.pos.z - a.z), over = d.up > (dog ? 0.5 : 7.6) || (!lying && far > 4.5) || (pl.state !== 'pose' && pl.state !== 'ground');
    m.look = null; m.flat = true; a.v = 0; p.idle = 0; p.mode = 'seat'; p.u = 1;
    m.pose.place.set(a.x, a.y, a.z); m.pose.turn.setFromAxisAngle(UP, a.yaw); m.slope.pitch = 0;
    if (dog) {
      // it hears the player wake up, and is on its feet first
      if (d.t < 3.4 && lying) { w.lie = 1; w.sleep = d.t < 2.2 ? 1 : 0; if (!w.sleep) this.watch(p); }
      else if (d.t < 4.6 && lying) this.watch(p);
      else { w.sit = lying ? 1 : 0; w.happy = 1; this.watch(p); if (m.mood.lie < 0.1) this.face(p, dt, Math.atan2(pl.pos.x - a.x, pl.pos.z - a.z)); }
    } else if (d.up < 3.4) { w.lie = w.sleep = w.curl = 1; }
    else if (d.up < 4.4) { w.lie = 1; }
    else if (!m.act && d.up < 6 && m.mood.lie < 0.15) m.play('stretch', 1);
    if (!over || (m.mood.lie > 0.25 && far < 4.5)) return true;
    p.dawn = null; m.stop(); this.alight(p, false);
    return false;
  }

  private ground(p: Pal, dt: number): true { p.mode = 'land'; p.a.mover!.flat = true; this.settle(p, dt); return true; }

  private leap(p: Pal, dt: number): void {
    const a = p.a, d = p.from.distanceTo(p.to);
    p.u = Math.min(1, p.u + dt / clamp(d * 0.28, 0.45, 1));
    a.yaw += wrap(Math.atan2(p.to.x - p.from.x, p.to.z - p.from.z) - a.yaw) * ease(dt, 8);
    this.arc(p, Q.setFromAxisAngle(UP, a.yaw), 0.5);
    if (p.u >= 1) { p.mode = 'land'; p.air = false; p.vy = 0; p.lost = p.slow = 0; p.best = 1e9; p.look = 0; a.v = 0; }
  }
}

/** where the cat's own middle lies in its ring, ahead */
const CAT_IN_RING = -0.045;
