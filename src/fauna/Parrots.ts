import * as THREE from 'three';
import type { Offer } from '../game/Interact';
import type { Player } from '../player/Player';
import type { FaunaHost } from './Fauna';
import type { Hearts } from './Hearts';
import type { Kind } from './Kind';
import { MacawMover } from './birds';
import type { Rhythm } from './rhythm';
import { ROOSTS } from './table';

interface Perch { x: number; y: number; z: number; ground: boolean; taken: Bird | null }
interface Roost { x: number; z: number; perches: Perch[]; birds: Bird[]; made: boolean; leave: number }
interface Bird {
  kind: Kind; mover: MacawMover | null; roost: Roost | null; seed: number;
  /** sitting somewhere, on the wing, coming to or sitting on the player's shoulder, or flying along with the player */
  state: 'perch' | 'fly' | 'come' | 'shoulder' | 'along' | 'gone';
  pos: THREE.Vector3; yaw: number; v: number; vy: number; turnRate: number;
  perch: Perch | null; way: THREE.Vector3[]; wait: number;
  plan: 'look' | 'preen' | 'eat' | 'sleep' | 'happy'; until: number; callAt: number; calling: number;
  trust: number; fed: number; scale: number; hop: number;
}

const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), BALL = new THREE.Sphere(), WHITE = new THREE.Color(1, 1, 1);
const clamp = THREE.MathUtils.clamp, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * The macaws: small flocks that sit in the crowns and on the ground below, and now and then go for a round over the
 * trees together; and the player's own, which rides on their shoulder, takes to the air when its perch dives or flies,
 * and comes back.
 */
export class Parrots {
  private roosts: Roost[] = []; private birds: Bird[] = [];
  /** the player's own, there from the start */
  /** The player holds out a hand to a bird. */
  onHand: (bird: THREE.Vector3, seconds: number, banana: boolean) => void = () => {};
  private pet: Bird;
  /** a wild one that has been talked into riding along */
  private guest: Bird | null = null;
  metNear: { kind: string; at: THREE.Vector3 } | null = null;
  /** a parrot rides with the player, or is on its way */
  get riding(): boolean { return !!this.guest; }
  private time = 0;

  constructor(private host: FaunaHost, kinds: Map<string, Kind>, private hearts: Hearts) {
    let s = 0;
    const make = (kind: string, roost: Roost | null): Bird => ({
      kind: kinds.get(kind)!, mover: null, roost, seed: (++s * 0.618034) % 1, state: roost ? 'perch' : 'gone', pos: new THREE.Vector3(), yaw: s * 2.4, v: 0, vy: 0, turnRate: 0, perch: null, way: [], wait: 0,
      plan: 'look', until: 0, callAt: rnd(4, 30), calling: 0, trust: 0, fed: -99, scale: roost ? 0.95 + ((s * 0.37) % 1) * 0.12 : 0.86, hop: 0,
    });
    for (const r of ROOSTS) {
      const roost: Roost = { x: r.x, z: r.z, perches: [], birds: [], made: false, leave: rnd(12, 40) };
      for (let i = 0; i < r.n; i++) { const b = make(r.kind, roost); roost.birds.push(b); this.birds.push(b); }
      this.roosts.push(roost);
    }
    this.pet = make('macaw', null); this.birds.push(this.pet);
  }

  /** Everyone within `reach` of a point: kind, head, size. */
  near(at: THREE.Vector3, reach: number, each: (kind: string, head: THREE.Vector3, r: number) => void): void {
    for (const b of this.birds) if (b.mover && b.state !== 'gone' && b.pos.distanceToSquared(at) < reach * reach) each(b.kind.name, V.copy(b.mover.pose.place).setY(b.mover.pose.place.y + b.mover.eyes * b.mover.pose.scale), 0.22);
  }

  // ------------------------------------------------------------------------------------------ places to sit
  private settle(r: Roost): void {
    r.made = true;
    const { world, trees } = this.host;
    const seen = new Set<unknown>();
    for (let i = 0; i < 40 && r.perches.length < 3; i++) {
      const a = i * 2.4, d = 3 + i * 0.55, t = trees.nearest(r.x + Math.cos(a) * d, r.z + Math.sin(a) * d, 5, (k) => k.startsWith('palm'));
      if (!t || seen.has(t)) continue;
      seen.add(t); t.trunkAt(t.top + CROWN, V);
      r.perches.push({ x: V.x, y: t.baseY + t.top + CROWN + 0.4, z: V.z, ground: false, taken: null });
    }
    // ridges of roofs, tops of boulders and posts: somewhere a bird can be seen from below
    const top = (x: number, z: number) => world.groundAt(x, z, 999);
    for (let i = 0, n = 0; i < 1500 && n < r.birds.length + 1; i++) {
      const a = i * 2.399963, d = 20 * Math.sqrt(i / 1500), x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d, y = top(x, z), over = y - world.terrainAt(x, z);
      if (over < 0.9 || over > 9 || r.perches.some((p) => !p.ground && Math.hypot(p.x - x, p.z - z) < 0.7)) continue;
      const e = 0.12, ex = top(x - e, z) - top(x + e, z), ez = top(x, z - e) - top(x, z + e);
      if (Math.abs(ex) > 0.06 || Math.abs(ez) > 0.06 || top(x + 0.5, z) > y + 0.1 || top(x - 0.5, z) > y + 0.1 || top(x, z + 0.5) > y + 0.1 || top(x, z - 0.5) > y + 0.1) continue;
      r.perches.push({ x, y, z, ground: false, taken: null }); n++;
    }
    for (let i = 0, n = 0; i < 80 && n < r.birds.length + 2; i++) {
      const a = i * 2.4 + 1, d = 1.5 + i * 0.16, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d, y = world.heightAt(x, z);
      if (y < 0.6 || world.waterAt(x, z, 0) > y || world.steepAt(x, z) < 0.86 || world.blocked(x, z, 0.35, y)) continue;
      if (r.perches.some((p) => p.ground && Math.hypot(p.x - x, p.z - z) < 0.8)) continue;
      r.perches.push({ x, y: world.groundAt(x, z, y + 0.4), z, ground: true, taken: null }); n++;
    }
    for (const b of r.birds) { const p = this.free(r, Math.random() < 0.6); if (p) this.sit(b, p); }
  }

  private free(r: Roost, ground: boolean): Perch | null {
    const list = r.perches.filter((p) => !p.taken), fit = list.filter((p) => p.ground === ground), from = fit.length ? fit : list;
    return from[Math.floor(Math.random() * from.length)] ?? null;
  }

  private sit(b: Bird, p: Perch): void { if (b.perch) b.perch.taken = null; b.perch = p; p.taken = b; b.pos.set(p.x, p.y, p.z); b.state = 'perch'; b.v = b.vy = 0; b.way.length = 0; b.until = 0; }

  /** Up and away: once round over the trees, then down to another perch. */
  private launch(b: Bird, delay: number, round: number): void {
    if (b.state !== 'perch' || !b.roost) return;
    const r = b.roost, to = this.free(r, Math.random() < 0.55) ?? b.perch;
    if (!to) return;
    if (b.perch) b.perch.taken = null;
    b.perch = to; to.taken = b;
    b.wait = delay; b.state = 'fly'; b.v = 0.5; b.vy = 2.2; b.way.length = 0;
    const { world } = this.host, turn = r.x + r.z > 0 ? 1 : -1, off = b.seed * 5 - 2.5, start = Math.atan2(b.pos.z - r.z, b.pos.x - r.x);
    for (let k = 1; k <= round; k++) {
      const a = start + turn * (k * 1.05), d = 34 + off + 12 * Math.sin(k + r.x), x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d;
      b.way.push(new THREE.Vector3(x, Math.max(0, world.terrainAt(x, z)) + 17 + off * 0.8 + 3 * Math.sin(k * 1.7), z));
    }
  }

  private flush(r: Roost, first: Bird | null, round: number): void { for (const b of r.birds) this.launch(b, b === first ? 0 : rnd(0.1, 1.3), round); r.leave = this.time + rnd(45, 100); }

  private call(b: Bird, volume = 0.5): void { b.calling = 0.7; b.callAt = this.time + rnd(9, 38); this.host.sound('macaw', b.pos.x, b.pos.y, b.pos.z, volume); }

  // ------------------------------------------------------------------------------------------ flying
  /** Steers towards a point; true when it has got there. */
  private steer(b: Bird, to: THREE.Vector3, dt: number, land: boolean, top: number): boolean {
    const m = b.mover!, dx = to.x - b.pos.x, dy = to.y - b.pos.y, dz = to.z - b.pos.z, flat = Math.hypot(dx, dz), d = Math.hypot(flat, dy);
    const want = land ? clamp(d * 1.25, 1.1, top) : top, off = wrap(Math.atan2(dx, dz) - b.yaw);
    b.v += clamp(want - b.v, -9 * dt, 6.5 * dt);
    const limit = land && flat < 7 ? 5 : 1.5, rate = clamp(off * 2.6, -limit, limit);
    b.turnRate += (rate - b.turnRate) * (1 - Math.exp(-dt * 5)); b.yaw += b.turnRate * dt;
    if (land && flat < 1.2) {      // the last wing beats go straight to the perch
      const k = Math.min(1, dt * Math.max(b.v, 1.6) / Math.max(d, 1e-3)); b.pos.lerp(to, k); b.vy = dy * 1.5;
      if (d < 0.05) return true;
    } else {
      let vy = land ? clamp(dy / Math.max(0.25, flat / Math.max(b.v, 1)), -5, 5) : clamp(dy * 0.8, -3.5, 4);
      const floor = this.host.world.terrainAt(b.pos.x, b.pos.z);
      if (flat > 9 && b.pos.y < Math.max(floor, 0) + 7) vy = Math.max(vy, 3.2);
      b.vy += (vy - b.vy) * (1 - Math.exp(-dt * 3.5));
      const ahead = Math.max(0.25, Math.cos(off));
      b.pos.x += Math.sin(b.yaw) * b.v * ahead * dt; b.pos.z += Math.cos(b.yaw) * b.v * ahead * dt; b.pos.y += b.vy * dt;
    }
    m.want.fly = 1; m.want.glide = b.vy < -0.6 && !land || (Math.sin(this.time * 0.7 + b.seed * 9) > 0.35 && b.v > 6 && b.vy < 1) ? 1 : 0;
    m.effort = clamp(0.8 + b.vy * 0.12 + (b.v < 4 ? 0.5 : 0), 0.6, 1.6);
    // braking before it lands it stands up in the air, tail spread below
    m.climb = clamp(-Math.atan2(b.vy, Math.max(b.v, 2)) * 0.7, -0.6, 0.5) - (land ? 0.8 * (1 - clamp(d / 4, 0, 1)) : 0) - (b.v < 3 && !land ? 0.35 : 0);
    m.bank = clamp(-b.turnRate * 0.55, -0.8, 0.8);
    return !land && flat < 9;
  }

  private rest(b: Bird, night: boolean): void {
    const m = b.mover!, w = m.want, t = this.time;
    if (t > b.until) {
      const u = Math.random();
      b.plan = night && Math.random() < 0.95 ? 'sleep' : u < 0.45 ? 'look' : u < 0.7 ? 'preen' : u < 0.8 ? 'happy' : b.perch?.ground ? 'eat' : 'look';
      b.until = t + (b.plan === 'sleep' ? rnd(20, 50) : b.plan === 'happy' ? rnd(2, 4) : rnd(4, 11));
    }
    w.fly = w.glide = w.spread = w.groove = 0; w.preen = b.plan === 'preen' ? 1 : 0; w.eat = b.plan === 'eat' ? 0.9 : 0; w.sleep = b.plan === 'sleep' ? 1 : 0; w.happy = b.plan === 'happy' ? 1 : 0; w.alert = 0;
    m.climb = m.bank = 0;
  }

  // ------------------------------------------------------------------------------------------ on the shoulder
  private ride(b: Bird, dt: number, night: boolean): boolean {
    const p = this.host.player, m = b.mover!, w = m.want, seat = this.host.shoulder;
    const other = b === this.guest && this.host.wearing();          // the player's own has the right shoulder, a guest takes the left one
    if (seat.parent) seat.parent.matrixWorldNeedsUpdate = true;      // its matrix is set by hand, so three would leave it where it was last drawn
    seat.localToWorld(W.set(other ? 0.37 : 0, 0, 0));
    const along = p.state === 'fly' || p.state === 'zip' || p.posing === 'bar' || p.gliding, tumble = p.character.tumbling, over = p.state === 'swim' || tumble, away = along || over;
    if (away && b.state !== 'along') { if (b.state === 'shoulder') { b.pos.copy(W); b.yaw = p.yaw; b.v = 1; b.vy = 1.5; } b.state = 'along'; }
    if (b.state === 'along') {
      if (!away) { b.state = 'come'; }
      else {
        // beside the flier, or in rounds over the swimmer's head
        const s = this.time * 0.9 + (other ? 3.1 : 0) + this.pet.seed * 6, lr = other ? -1 : 1;
        if (tumble) V.set(p.pos.x + Math.cos(s) * 1.5, p.pos.y + 2.05 + Math.sin(s * 1.7) * 0.15, p.pos.z + Math.sin(s) * 1.5);      // (a somersault, a backspin: from above, till the shoulder is the right way up again)
        else if (over) V.set(p.pos.x + Math.cos(s) * 2.6, Math.max(p.pos.y + 1.4, 0.2) + 1.7 + Math.sin(s * 1.7) * 0.25, p.pos.z + Math.sin(s) * 2.6);
        else V.set(p.pos.x - Math.cos(p.yaw) * 1.9 * lr + Math.sin(p.yaw) * 0.9, p.pos.y + 1.75 + Math.sin(s * 1.3) * 0.25, p.pos.z + Math.sin(p.yaw) * 1.9 * lr + Math.cos(p.yaw) * 0.9);
        const ox = b.pos.x, oy = b.pos.y, oz = b.pos.z;
        b.pos.lerp(V, 1 - Math.exp(-dt * 3.4));
        const vx = (b.pos.x - ox) / Math.max(dt, 1e-3), vz = (b.pos.z - oz) / Math.max(dt, 1e-3), v = Math.hypot(vx, vz);
        b.vy += ((b.pos.y - oy) / Math.max(dt, 1e-3) - b.vy) * (1 - Math.exp(-dt * 5));
        const yaw = v > 0.8 ? Math.atan2(vx, vz) : p.yaw, turn = wrap(yaw - b.yaw); b.yaw += turn * (1 - Math.exp(-dt * 6));
        b.turnRate += (turn * 3 - b.turnRate) * (1 - Math.exp(-dt * 4)); b.v = v;
        w.fly = 1; w.preen = w.eat = w.sleep = w.happy = w.spread = 0; w.glide = v > 7 && Math.sin(this.time * 0.8) > 0 ? 1 : 0;
        m.effort = clamp(0.9 + b.vy * 0.1 + (v < 4 ? 0.35 : 0), 0.7, 1.6); m.climb = clamp(-Math.atan2(b.vy, Math.max(v, 3)) * 0.6, -0.5, 0.4) - (v < 3 ? 0.35 : 0); m.bank = clamp(-b.turnRate * 0.25, -0.6, 0.6);
        return true;
      }
    }
    if (b.state === 'come') {
      V.copy(W).addScaledVector(p.vel, 0.12);
      if (b.pos.distanceTo(W) > 60) { b.pos.copy(W).add(V.set(-Math.sin(p.yaw) * 14, 6, -Math.cos(p.yaw) * 14)); b.yaw = p.yaw; b.v = 5; V.copy(W); }
      const near = b.pos.distanceTo(W);
      if (this.steer(b, V, dt, true, Math.max(8, p.speed * 1.6)) || near < 0.16) { b.state = 'shoulder'; b.until = 0; b.hop = 1; }
      else if (near < 2.5) b.pos.lerp(W, 1 - Math.exp(-dt * 6));
      return true;
    }
    // sitting: upright on a body that leans and bounces
    this.rest(b, night && p.speed < 0.3);
    if (w.eat) w.eat = 0;
    const fall = p.state === 'air' && p.vel.y < -4, run = p.speed > 5.5 && p.state === 'ground';
    if (p.speed > 0.6 || p.state === 'air' || p.state === 'wall' || p.state === 'tree') { w.preen = w.sleep = w.happy = 0; w.alert = 0.6; }
    if (p.anim === 'dance' || p.anim === 'cheer') { w.happy = 1; w.preen = w.sleep = 0; }
    // to a dance it bobs on the beat, with its wings out for one bar in eight
    if (this.rhythm?.on) { m.beats = this.rhythm.beats; w.groove = 1; w.happy = 0; m.look = null; } else w.groove = 0;
    b.hop = Math.max(0, b.hop - dt * 2.2);
    w.spread = fall ? 1 : p.state === 'air' ? 0.7 : b.hop > 0.3 ? 0.8 : w.groove && this.rhythm!.beats % 32 > 28 ? 0.75 : 0;
    m.v = 0; void run;
    b.pos.copy(W); b.pos.y -= 0.006;
    b.yaw += wrap(p.yaw + (other ? -0.3 : 0.3) - b.yaw) * (1 - Math.exp(-dt * 14));
    for (let o: THREE.Object3D | null = seat.parent; o; o = o.parent) if (!o.visible) return false;      // the camera is inside the character
    if (this.host.aside?.()) return false;
    return true;
  }

  // ------------------------------------------------------------------------------------------ every frame
  /** the beat of the player's dance */
  rhythm: Rhythm | null = null;
  /** no flights in the rain */
  rain = false;
  update(dt: number, time: number, camera: THREE.PerspectiveCamera, view: THREE.Frustum, hour: number, reach: number, zoom: number): void {
    this.time = time;
    const cam = camera.position, p = this.host.player, night = hour < 5.6 || hour > 19.8, far = Math.max(1, zoom) * reach;
    const pet = this.pet, worn = this.host.wearing();
    if (worn && (pet.state === 'gone' || pet.state === 'fly') && pet.kind.skel) {
      if (this.time < 20 && pet.state === 'gone' && p.state !== 'swim') { pet.state = 'shoulder'; pet.yaw = p.yaw; pet.hop = 0; }          // there from the first moment
      else if (pet.state === 'gone') { pet.pos.set(p.pos.x - Math.sin(p.yaw + 0.8) * 9, p.pos.y + 5, p.pos.z - Math.cos(p.yaw + 0.8) * 9); pet.yaw = p.yaw + 0.8; pet.v = 6; }
      if (pet.state !== 'shoulder') pet.state = p.state === 'swim' ? 'along' : 'come';
      pet.way.length = 0;
    } else if (!worn && pet.state !== 'gone' && pet.state !== 'fly') { pet.state = 'fly'; pet.wait = 0; pet.v = 1; pet.vy = 2.5; pet.way = [new THREE.Vector3(pet.pos.x + Math.sin(p.yaw + 2) * 70, pet.pos.y + 26, pet.pos.z + Math.cos(p.yaw + 2) * 70)]; }

    for (const r of this.roosts) {
      const d = Math.hypot(r.x - cam.x, r.z - cam.z);
      if (d > 330 * far) continue;
      if (!r.made) this.settle(r);
      if (time > r.leave) { if (night || this.rain) r.leave = time + 30; else this.flush(r, null, 4 + Math.floor(Math.random() * 5)); }
    }
    for (const b of this.birds) {
      if (b.state === 'gone' || !b.kind.skel) continue;
      if (b.roost && b.state !== 'shoulder' && b.state !== 'come' && b.state !== 'along' && (!b.roost.made || Math.hypot(b.roost.x - cam.x, b.roost.z - cam.z) > 340 * far)) continue;
      const m = b.mover ??= new MacawMover(b.kind.skel, b.kind.mouth, b.seed), d = b.pos.distanceTo(cam);
      let show = true;
      if (b === pet && b.state !== 'fly' || b === this.guest) show = this.ride(b, dt, night);
      else if (b.state === 'fly') {
        if (b.wait > 0) { b.wait -= dt; m.want.alert = 1; }
        else {
          const next = b.way[0];
          if (next) { if (this.steer(b, next, dt, false, 8.5 + b.seed)) { b.way.shift(); if (b === pet) { b.state = 'gone'; continue; } } }
          else if (b.perch && this.steer(b, V.set(b.perch.x, b.perch.y, b.perch.z), dt, true, 8.5)) { this.sit(b, b.perch); this.host.sound('flap', b.pos.x, b.pos.y, b.pos.z, 0.25); }
        }
      } else {
        this.rest(b, night);
        const dp = b.pos.distanceTo(p.pos), slow = p.speed < 2.6, treat = this.host.bag.banana > 0;
        m.look = dp < 8 ? (m.look ?? new THREE.Vector3()).set(p.pos.x, p.pos.y + 1.5, p.pos.z) : null;
        if (dp < 7) { m.want.preen = m.want.sleep = 0; m.want.alert = 0.8; }
        const fright = (slow ? (treat || b.trust > 0 ? 0.55 : 1.5) : 5.5) * (1 - 0.6 * b.trust);
        if (dp < fright && b.roost) { this.call(b, 0.7); this.flush(b.roost, b, 3 + Math.floor(Math.random() * 3)); }
        if (dp < 8 && slow && !this.metNear) this.metNear = { kind: b.kind.name, at: b.pos };
      }
      if (time > b.callAt && d < 120) { if (m.mood.sleep < 0.3) this.call(b, b.state === 'fly' ? 0.6 : 0.4); else b.callAt = time + 20; }
      b.calling = Math.max(0, b.calling - dt); m.call = Math.sin(Math.min(1, b.calling / 0.7) * Math.PI);
      const flying = m.want.fly > 0.5;
      BALL.center.copy(b.pos); BALL.radius = 0.8;
      if (!show || d > (flying ? 260 : 110) * far) continue;
      m.pose.place.copy(b.pos); m.pose.turn.copy(Q.setFromEuler(E.set(0, b.yaw, 0))); m.pose.scale = b.scale * (flying && d > 60 ? 1 + (d - 60) / 400 : 1);
      if (!view.intersectsSphere(BALL) && d > 12) continue;
      m.update(dt);
      if (m.flapped && d < 9 && flying) this.host.sound('flap', b.pos.x, b.pos.y, b.pos.z, 0.18);
      b.kind.draw(m.pose, d < 16 * far, WHITE);
    }
    if (this.guest && p.anim === 'wave' && this.guest.state === 'shoulder') { this.release(); this.host.notify('鹦鹉飞回林子里去了'); }
  }

  private release(): void {
    const b = this.guest; if (!b) return;
    this.guest = null; b.state = 'perch'; b.trust = 1; this.launch(b, 0, 3);
  }

  // ------------------------------------------------------------------------------------------ the player's hand
  offer(pl: Player): Offer | null {
    let best: Bird | null = null, near = 1.9;
    for (const b of this.birds) {
      if (b.state !== 'perch' || !b.mover) continue;
      const dx = b.pos.x - pl.pos.x, dz = b.pos.z - pl.pos.z, d = Math.hypot(dx, dz);
      if (d < near && Math.abs(b.pos.y - pl.pos.y) < 2 && (dx * Math.sin(pl.yaw) + dz * Math.cos(pl.yaw)) / Math.max(d, 0.2) > 0) { near = d; best = b; }
    }
    if (!best) return null;
    const b = best, { bag, notify } = this.host, t = this.time;
    const face = (s: number, banana = false) => this.onHand(b.pos, s, banana);
    if (b.trust > 0 && !this.guest) {
      return { text: '请鹦鹉站到肩上', act: () => { face(0.9); this.guest = b; b.scale = 0.86; if (b.perch) { b.perch.taken = null; b.perch = null; } b.state = 'come'; b.v = 0.6; b.vy = 1.5; this.call(b); notify('鹦鹉跳上了你的肩膀 · 挥挥手（V）它就飞走'); } };
    }
    if (bag.banana > 0 && t - b.fed > 10) return { text: '喂鹦鹉香蕉', act: () => {
      if (bag.banana <= 0) return;
      bag.banana--; b.fed = t; b.trust = Math.min(1, b.trust + 0.5); b.plan = 'eat'; b.until = t + 4; face(2.2, true);
      this.hearts.burst(b.pos.x, b.pos.y + 0.42, b.pos.z, 4, 0.12); this.host.sound('munch', b.pos.x, b.pos.y, b.pos.z, 0.4); notify('鹦鹉吃得很开心，愿意跟你走了');
    } };
    return null;
  }
}
/** how far above the climbing height of a palm the heart of its crown is */
const CROWN = 2.05;
