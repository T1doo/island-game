import * as THREE from 'three';
import { G } from '../render/globals';
import type { Mover as Deck } from '../world/World';
import type { Animal, FaunaHost } from './Fauna';
import { fromHand } from './touch';
import { Gear, RING_FLOOR } from './gear';
import { SEATS } from './seats';

export type PalId = 'dog' | 'cat';
/** land: on its feet; swim: afloat; fly: with the jetpack; seat: in the player's car or boat; hop: a leap from one place to another */
type Mode = 'land' | 'swim' | 'fly' | 'seat' | 'hop';

interface Pal {
  id: PalId; a: Animal; gear: Gear; mode: Mode; side: number;
  /** falling or jumping */
  vy: number; air: boolean;
  /** the way it follows: straight to the player's side, or along the player's own footsteps from crumb number `crumb` on */
  crumb: number; clear: boolean; look: number;
  /** seconds it has been cut off from the player, and without getting any nearer */
  lost: number; slow: number; best: number;
  /** seconds spent waiting beside the player */
  idle: number;
  from: THREE.Vector3; to: THREE.Vector3; u: number;
  deck: Deck | null; local: THREE.Vector3; heading: number;
  turnRate: number; down: number; wet: boolean; tilt: THREE.Quaternion;
  /** it has not been shown to the player yet */
  fresh: boolean;
}
/** A footstep of the player's. On a ship it is kept in the ship's own space (`at`) and sails along with her. */
interface Crumb { n: number; x: number; y: number; z: number; deck: Deck | null; at: THREE.Vector3 | null }

const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), QS = new THREE.Quaternion(), E = new THREE.Euler(), BALL = new THREE.Sphere(), UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (dt: number, k: number) => 1 - Math.exp(-dt * k);
/** how deep it sits in the water: the feet are this far under the surface when it floats */
const DRAFT: Record<PalId, number> = { dog: 0.335, cat: 0.14 };
const GRAVITY = 13;
/** m/s: they can always keep up with a running player */
const TOP = 10.5;

/**
 * The player's own dog and cat. They come along wherever the player goes: on foot (when the straight way is barred they
 * take the player's own footsteps, so stairs, planks, doors and caves need no path finding), with a jetpack when the
 * player flies, paddling or in a swim ring when the player swims, on a seat of whatever the player drives. Where they
 * cannot follow (a rock face, a zip line) they wait, and come running up from behind once the player has arrived.
 */
export class Pals {
  readonly group = new THREE.Group();
  readonly list: Pal[] = [];
  private crumbs: Crumb[] = []; private count = 0;
  private time = 0;

  constructor(private host: FaunaHost, dog: Animal, cat: Animal) {
    for (const [id, a, side] of [['dog', dog, -1], ['cat', cat, 1]] as const) {
      const gear = new Gear(id, a.kind);
      this.group.add(gear.group);
      this.list.push({
        id, a, gear, mode: 'land', side, vy: 0, air: false, crumb: -1, clear: false, look: 0, lost: 0, slow: 0, best: 1e9, idle: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), u: 0,
        deck: null, local: new THREE.Vector3(), heading: 0, turnRate: 0, down: 0, wet: false, tilt: new THREE.Quaternion(), fresh: true,
      });
    }
  }

  of(a: Animal): Pal | null { return this.list.find((p) => p.a === a) ?? null; }

  /** All four feet on something. */
  grounded(p: Pal): boolean { return (p.mode === 'land' && !p.air) || (p.mode === 'seat' && p.u >= 1); }

  /** Sent home or called back. */
  join(p: Pal, on: boolean): void {
    p.a.following = on; p.a.plan = 'stand'; p.a.until = 0; p.lost = on ? 9 : 0; p.crumb = -1; p.deck = null; p.mode = 'land'; p.air = false; p.vy = 0;
    if (!on) { p.a.x = p.a.home.x; p.a.z = p.a.home.z; p.a.placed = false; }
  }

  // ------------------------------------------------------------------------------------------ ground
  /** Height of the ground a step further on, or null when it cannot go there. */
  private step(p: Pal, x: number, z: number, wet: boolean): number | null {
    const w = this.host.world, y = p.a.y;
    let g = w.groundAt(x, z, y + 0.45);
    if (wet) { const float = w.waterAt(x, z, G.uTime.value, y + 0.6) - DRAFT[p.id]; if (float > g && Math.abs(float - y) < 1.2) g = float; }      // over deep water it floats
    if (g - y > 0.62 || y - g > 1.3 || w.blocked(x, z, p.a.info.r * 0.6 * p.a.scale + 0.04, Math.max(g, y - 0.1))) return null;
    if (!wet && this.depth(x, z, g) > DRAFT[p.id]) return null;
    return g;
  }

  private depth(x: number, z: number, ground: number): number { return this.host.world.waterAt(x, z, G.uTime.value, ground + 0.3) - ground; }

  /** Can it walk straight from where it is to this place? */
  private walkable(p: Pal, x: number, y: number, z: number, wet: boolean): boolean {
    const a = p.a, d = Math.hypot(x - a.x, z - a.z), n = Math.ceil(d / 0.35), y0 = a.y;
    let ok = true;
    for (let i = 1; i <= n && ok; i++) { const g = this.step(p, a.x + (x - a.x) * i / n, a.z + (z - a.z) * i / n, wet); if (g === null) ok = false; else a.y = g; }
    ok &&= Math.abs(a.y - y) < 0.9;
    a.y = y0;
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
    const deck = this.host.world.aboard(p.pos.x, p.pos.y + 0.4, p.pos.z);
    this.crumbs.push({ n: this.count++, x: p.pos.x, y: p.pos.y, z: p.pos.z, deck, at: deck ? p.pos.clone().applyMatrix4(deck.inverse) : null });
    if (this.crumbs.length > 130) this.crumbs.shift();
  }

  /** The latest footstep close to an animal, or -1. */
  private pickUp(p: Pal): number {
    const a = p.a;
    let near: Crumb | null = null, d = 7;
    for (let i = this.crumbs.length - 1; i >= 0; i--) {
      const c = this.crumbs[i], e = Math.hypot(c.x - a.x, c.z - a.z);
      if (Math.abs(c.y - a.y) > 1.1) continue;
      if (e < 1.5) return c.n;
      if (e < d) { d = e; near = c; }
    }
    // off the track: over to the nearest footstep, if the way there is free
    return near && this.walkable(p, near.x, near.y, near.z, p.mode === 'swim') ? near.n : -1;
  }

  // ------------------------------------------------------------------------------------------ every frame
  /** `view`: what the camera sees. Returns after posing the animal; the caller draws it. */
  update(p: Pal, dt: number, time: number, view: THREE.Frustum, cam: THREE.Vector3): void {
    if (p === this.list[0]) this.time = time;
    const { a } = p, { player: pl } = this.host, m = a.mover!, w = m.want, carrier = this.host.carrier();
    for (const k of Object.keys(w) as (keyof typeof w)[]) w[k] = 0;
    m.look = null; m.v = 0; m.w = 0;
    if (p.deck) this.carry(p);

    const flying = pl.state === 'fly' || pl.gliding;
    if (carrier) { if (p.mode !== 'seat') this.board(p); }
    else if (p.mode === 'seat') this.alight(p, flying);
    else if (flying && p.mode !== 'fly') this.takeOff(p, view);

    if (p.mode === 'seat') this.sit(p, dt, carrier!);
    else if (p.mode === 'hop') this.leap(p, dt);
    else if (p.mode === 'fly') this.fly(p, dt, flying, view);
    else {
      if (a.plan === 'petted' || a.plan === 'feed') this.held(p, dt);
      else { this.follow(p, dt); this.rejoin(p, dt, view); }
      this.settle(p, dt);
    }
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
  begin(): void {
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
    if (a.plan === 'feed') { w.eat = fromHand(a.id); w.happy = 0.6; } else { w.pet = 1; w.happy = 1; }
    this.face(p, dt, Math.atan2(pl.pos.x - a.x, pl.pos.z - a.z)); this.watch(p); if (a.plan === 'petted') a.mover!.look!.y = a.y + Math.max(a.kind.mouth.y * a.scale + 0.1, 0.72); a.v = 0; p.idle = 0;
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
    const swimmer = pl.state === 'swim', sunk = swimmer && pl.dive > 0.9, up = pl.state === 'wall' || pl.state === 'tree' || pl.state === 'zip' || pl.state === 'ride' || this.host.climbing() || !!pl.towed;
    let gx = a.x, gz = a.z, gy = a.y, speed = 0, trail = false;
    const wet = water || swimmer;

    if (up || sunk) {
      // it cannot come along: stays where it is, eyes on the player. A diver is waited for on the surface right above.
      if (sunk && water && dp > 5) { gx = c.x; gz = c.z; speed = clamp(dp * 0.5, 0.8, 3.2); }
      p.idle = 0;
    } else {
      // a place beside the player, a little behind
      const near = p.id === 'dog' ? 1.35 : 1.25, back = swimmer ? 0.5 : p.id === 'dog' ? 0.75 : 0.95, s = p.side * near, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
      let sx = c.x + fz * s - fx * back, sz = c.z - fx * s - fz * back;
      const level = Math.abs(dy + (swimmer ? 0.8 : 0)) < 1.3;
      if (this.time > p.look) {
        p.look = this.time + 0.16 + a.seed * 0.05;
        p.clear = dp < 9 && level && (this.walkable(p, sx, swimmer ? a.y : c.y, sz, wet) || (p.crumb = -1, this.walkable(p, c.x - dx / (dp || 1) * 1.1, swimmer ? a.y : c.y, c.z - dz / (dp || 1) * 1.1, wet)));
        if (p.clear) p.crumb = -1; else if (p.crumb < 0 || dp < 3) p.crumb = this.pickUp(p);
      }
      if (!p.clear && dp < 9 && level) { sx = c.x - dx / (dp || 1) * 1.2; sz = c.z - dz / (dp || 1) * 1.2; }
      const rest = a.v < 0.05 ? (p.id === 'dog' ? 2.2 : 2.5) : 1.55, ds = Math.hypot(sx - a.x, sz - a.z);
      if (p.clear || (water && swimmer)) {
        if (dp > rest || (a.v > 0.05 && ds > 0.4 && dp > 0.9) || (swimmer && ds > 0.8)) { gx = sx; gz = sz; speed = clamp(flat * 0.9 + ds * 1.3, water ? 0.5 : info.walk, water ? 5.4 : TOP); }
      } else if (p.crumb >= 0 && dp + Math.abs(dy) * 0.6 > 1.5) {
        // along the player's footsteps
        const first = this.crumbs[0]?.n ?? 0;
        let i = p.crumb - first;
        if (i < 0) p.crumb = -1;
        else {
          while (i < this.crumbs.length - 1 && Math.hypot(this.crumbs[i].x - a.x, this.crumbs[i].z - a.z) < 0.35) i++;
          const q = this.crumbs[i]; p.crumb = q.n; gx = q.x; gz = q.z; gy = q.y; trail = true;
          speed = clamp(flat * 0.8 + (this.crumbs.length - i) * 0.45 * 0.9, info.walk * 1.4, TOP);
        }
      }
    }
    if (water) speed = Math.min(speed, 5.4);

    // ---- moods while it waits
    if (speed === 0) {
      const slow = flat < 0.2, pose = pl.state === 'pose';
      p.idle = slow && !up && !sunk ? p.idle + dt : 0;
      if (dp < 9 || up) this.watch(p);
      w.happy = dp < 2.6 && slow ? (p.id === 'dog' ? 0.6 : 0.25) : 0.15;
      if (pl.anim === 'dance' || pl.anim === 'cheer') w.happy = 1;
      const liesDown = pose && (pl.anim === 'lie' || pl.anim === 'lounge') || p.idle > (p.id === 'dog' ? 34 : 22);
      if (!water) { if (liesDown) { w.lie = 1; if (p.idle > 60) { w.sleep = 1; m.look = null; } } else if (p.idle > 1.2 + a.seed * 2 || up || pose) w.sit = 1; }
      if (!up && dp > 0.7 && dp < 6 && !liesDown && !water && w.sit) this.face(p, dt, Math.atan2(dx, dz));
    } else p.idle = 0;
    if ((m.mood.sit > 0.4 || m.mood.lie > 0.4) && !water && !p.air) speed = Math.min(speed, 0.0);          // up on its feet first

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
      if (trail) { a.x = nx; a.z = nz; this.feet(p, nx, nz, dt, a.y + (gy - a.y) * Math.min(1, l / Math.max(dist, 0.05))); }
      else {
        const g = this.step(p, nx, nz, wet);
        if (g !== null) { a.x = nx; a.z = nz; a.stuck = Math.max(0, a.stuck - dt * 2); }
        else {
          // feels its way round
          a.stuck += dt; a.v *= Math.exp(-dt * 5);
          for (const s of [0.5, -0.5, 1.1, -1.1, 1.7, -1.7]) { const y = a.yaw + s * p.side; if (this.step(p, a.x + Math.sin(y) * 0.3, a.z + Math.cos(y) * 0.3, wet) !== null) { a.yaw += Math.sign(wrap(y - a.yaw)) * 5 * dt; if (a.stuck > 0.25) { a.x += Math.sin(y) * 0.8 * dt; a.z += Math.cos(y) * 0.8 * dt; } break; } }
          if (a.stuck > 0.6) { a.stuck = 0; p.clear = false; p.look = this.time + 0.8; p.crumb = this.pickUp(p); }
        }
      }
    }
    // off the player's toes, and off each other's
    const room = info.r * a.scale + 0.30;
    if (dp < room && Math.abs(dy) < 1 && !p.air && !pl.towed) { const k = (room - dp) * Math.min(1, dt * 8) / (dp || 0.01), nx = a.x - dx * k, nz = a.z - dz * k; if (this.step(p, nx, nz, wet) !== null) { a.x = nx; a.z = nz; } }
    const o = this.list[p === this.list[0] ? 1 : 0].a, ex = a.x - o.x, ez = a.z - o.z, e = Math.hypot(ex, ez) || 0.01;
    if (o.following && e < 0.5 && Math.abs(o.y - a.y) < 0.6) { const nx = a.x + ex / e * (0.5 - e) * dt * 4, nz = a.z + ez / e * (0.5 - e) * dt * 4; if (this.step(p, nx, nz, wet) !== null) { a.x = nx; a.z = nz; } }
    void world;
    m.v = water ? 0 : a.v / a.scale;
  }

  /** Feet on the ground, or falling onto it. On the player's trail `hint` is the height the footsteps had here. */
  private feet(p: Pal, x: number, z: number, dt: number, hint: number | null): void {
    const a = p.a;
    let g = this.host.world.groundAt(x, z, Math.max(a.y, hint ?? -1e9) + 0.45);
    if (hint !== null && Math.abs(g - hint) > 0.9) g = hint;
    if (!p.air && g > a.y + 0.3) { p.air = true; p.vy = Math.sqrt(2 * GRAVITY * (g - a.y + 0.14)); }
    else if (!p.air && g < a.y - 0.32) { p.air = true; p.vy = 0.6; }
    if (p.air) {
      p.vy -= GRAVITY * dt; a.y += p.vy * dt;
      if (p.vy <= 0 && a.y <= g) {
        if (g - a.y > 0.3) p.vy = Math.sqrt(2 * GRAVITY * (g - a.y + 0.14));      // not high enough: once more
        else { a.y = g; p.air = false; p.vy = 0; }
      }
    } else a.y += (g - a.y) * ease(dt, 16);
  }

  /** Height, water and slope under it, and with that where the body goes. */
  private settle(p: Pal, dt: number): void {
    const a = p.a, w = this.host.world, m = a.mover!, t = G.uTime.value, draft = DRAFT[p.id];
    const under = w.groundAt(a.x, a.z, a.y + 0.45), level = w.waterAt(a.x, a.z, t, a.y + 0.3), deep = level - under;
    if (p.mode === 'land' && deep > draft && a.y < level - draft * 0.6) {
      p.mode = 'swim'; p.air = false; p.vy = 0; p.down = level; a.v *= 0.5;
      this.host.sound('splash_small', a.x, level, a.z, 0.35);
    } else if (p.mode === 'swim' && deep < draft * 0.85) { p.mode = 'land'; a.y = Math.max(under, level - draft); }
    let pitch = 0, roll = 0;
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
      if (!(a.v > 0 && p.crumb >= 0 && !p.clear)) this.feet(p, a.x, a.z, dt, null);
      if (p.air) m.want.fly = clamp(Math.abs(p.vy) * 0.3, 0.35, 0.8);
      else {
        const half = a.info.r * a.scale, s = Math.sin(a.yaw) * half, c = Math.cos(a.yaw) * half, at = (x: number, z: number) => { const h = w.groundAt(x, z, a.y + 0.35); return Math.abs(h - a.y) > 0.36 ? a.y : h; };
        pitch = clamp(-Math.atan2(at(a.x + s, a.z + c) - at(a.x - s, a.z - c), 2 * half), -0.65, 0.65); roll = clamp(Math.atan2(at(a.x + c * 0.6, a.z - s * 0.6) - at(a.x - c * 0.6, a.z + s * 0.6), 1.2 * half), -0.4, 0.4) * 0.8;
      }
      m.slope.pitch = 0;
    }
    const k = ease(dt, p.mode === 'swim' ? 5 : 8); a.pitch += (pitch - a.pitch) * k; a.roll += (roll - a.roll) * k;
    m.pose.turn.setFromEuler(E.set(a.pitch, a.yaw, a.roll, 'YXZ'));
    if (p.mode === 'swim' && p.id === 'cat') m.pose.place.set(a.x, a.y, a.z).add(V.set(0, RING_FLOOR, CAT_IN_RING * a.scale).applyQuaternion(m.pose.turn));
    else m.pose.place.set(a.x, a.y, a.z);
  }

  // ------------------------------------------------------------------------------------------ coming back
  /** Left behind by a climb, a dive or a flight: runs up again once the player has arrived somewhere. */
  private rejoin(p: Pal, dt: number, view: THREE.Frustum): void {
    const { player: pl } = this.host, a = p.a, dp = Math.hypot(pl.pos.x - a.x, pl.pos.z - a.z), dy = Math.abs(pl.pos.y - a.y), arrived = (pl.state === 'ground' || pl.state === 'pose' || (pl.state === 'swim' && pl.dive < 0.6)) && !this.host.climbing() && !pl.towed;
    if (!arrived) { p.lost = Math.min(p.lost, 0.3); p.slow = 0; p.best = dp + dy; return; }
    const d = dp + dy;
    if (d < p.best - 0.3 || d < 4) { p.best = d; p.slow = 0; } else { p.slow += dt; if (d > p.best + 6) p.best = d; }
    const cut = d > 32 || (p.crumb < 0 && !p.clear && (dy > 1.7 || dp > 9));
    p.lost = cut ? p.lost + dt : Math.max(0, p.lost - dt);
    if (p.lost > (d > 32 ? 0.8 : 1.3) || p.slow > 4.5) this.appear(p, view);
  }

  private seen(view: THREE.Frustum, x: number, y: number, z: number): boolean { BALL.center.set(x, y + 0.3, z); BALL.radius = 0.5; return view.intersectsSphere(BALL); }

  /** Puts it down out of sight behind the player, on ground from which it can run up. */
  private appear(p: Pal, view: THREE.Frustum): boolean {
    const { player: pl, world } = this.host, a = p.a, c = pl.pos, wet = pl.state === 'swim', put = (x: number, y: number, z: number, crumb: number) => {
      const near = Math.hypot(c.x - x, c.z - z);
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
      a.x = x; a.z = z; a.y = wet ? c.y + 0.6 : world.groundAt(x, z, c.y + 0.6);
      if (Math.abs(a.y - c.y) > 1.6 || this.step(p, x, z, wet) === null || !this.walkable(p, c.x, wet ? a.y : c.y, c.z, wet)) continue;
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
    p.mode = 'fly'; p.vy = 2.5; p.air = false; p.u = 0; p.crumb = -1; p.turnRate = 0;
    a.plan = 'stand';
    this.host.sound('flap', a.x, a.y, a.z, 0.25);
  }

  /** Far away when the player takes to the air: it comes up from behind. */
  private behind(p: Pal, view: THREE.Frustum): void {
    const { player: pl } = this.host, a = p.a, up = this.seen(view, pl.pos.x - Math.sin(pl.yaw) * 14, pl.pos.y, pl.pos.z - Math.cos(pl.yaw) * 14) ? 24 : 14;
    a.x = pl.pos.x - Math.sin(pl.yaw) * up + Math.cos(pl.yaw) * p.side * 2; a.z = pl.pos.z - Math.cos(pl.yaw) * up - Math.sin(pl.yaw) * p.side * 2;
    a.y = Math.max(pl.pos.y - 1, this.host.world.groundAt(a.x, a.z, 999) + 0.5); a.yaw = pl.yaw; a.placed = true;
  }

  private fly(p: Pal, dt: number, on: boolean, view: THREE.Frustum): void {
    const { player: pl, world } = this.host, a = p.a, m = a.mover!, c = pl.pos, t = this.time, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), ox = a.x, oy = a.y, oz = a.z;
    p.u += dt;
    const floor = world.groundAt(a.x, a.z, a.y + 0.8), sea = world.waterAt(a.x, a.z, G.uTime.value, a.y + 0.5), low = Math.max(floor, sea - DRAFT[p.id]);
    if (on) {
      if (Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z) > 70) this.behind(p, view);
      const s = p.side * (p.id === 'dog' ? 1.75 : 1.55), back = (p.id === 'dog' ? 0.1 : 0.55) - 0.25 * Math.sin(t * 0.6 + a.seed * 7), rise = (p.id === 'dog' ? 0.55 : 0.75) + 0.16 * Math.sin(t * 1.4 + a.seed * 20);
      V.set(c.x + fz * s - fx * back + pl.vel.x * 0.27, c.y + rise + pl.vel.y * 0.2, c.z - fx * s - fz * back + pl.vel.z * 0.27);
      const k = ease(dt, Math.min(3.6, 1 + p.u * 2.4));
      a.x += (V.x - a.x) * k; a.y += (V.y - a.y) * k; a.z += (V.z - a.z) * k;
      if (a.y < low + 0.35) a.y += (low + 0.35 - a.y) * ease(dt, 10);
    } else {
      // down again, next to where the player is
      const s = p.side * 1.3, k = ease(dt, 2.6), h = a.y - low;
      a.x += (c.x + fz * s - fx * 0.8 - a.x) * k; a.z += (c.z - fx * s - fz * 0.8 - a.z) * k;
      const want = pl.state === 'air' ? Math.max(pl.vel.y * 0.9, -14) : -clamp(h * 1.7, 0.9, 9);
      p.vy += (want - p.vy) * ease(dt, 5); a.y += p.vy * dt;
      if (a.y - low < 0.05) {
        a.y = low; p.mode = 'land'; p.vy = 0; p.air = false; a.v = 0; p.lost = 0; p.slow = 0; p.best = 1e9; p.look = 0; p.clear = false;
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
  private board(p: Pal): void { p.mode = 'seat'; p.from.set(p.a.x, p.a.y, p.a.z); p.u = p.from.distanceTo(this.host.player.pos) > 14 ? 1 : 0; p.tilt.copy(p.a.mover!.pose.turn); p.a.plan = 'stand'; p.crumb = -1; }

  private sit(p: Pal, dt: number, c: NonNullable<ReturnType<FaunaHost['carrier']>>): void {
    const a = p.a, m = a.mover!, s = SEATS[c.kind][p.id];
    c.object.updateWorldMatrix(true, false);
    p.u = Math.min(1, p.u + dt * 1.7);
    c.object.matrixWorld.decompose(W, Q, V);
    p.to.set(s[0], s[1], s[2]).applyMatrix4(c.object.matrixWorld);
    Q.multiply(QS.setFromAxisAngle(UP, s[3]));
    this.arc(p, Q, 0.9);
    if (p.u >= 1) { m.want.sit = 1; m.want.happy = p.id === 'dog' ? 0.7 : 0.1; m.want.alert = 0.3; }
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
    p.tilt.copy(a.mover!.pose.turn);
    if (flying || (pl.state === 'air' && c.y - Math.max(world.terrainAt(c.x, c.z), 0) > 4)) { p.mode = 'fly'; p.u = 0; p.vy = 1; return; }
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
