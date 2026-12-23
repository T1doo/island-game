import * as THREE from 'three';
import { BOXES, FRONT, GATE, HITCH, PADDOCK, RACK, STABLE, TIED, TROUGH, within, type P2 } from '../../world/ranch/plan';
import type { World } from '../../world/World';
import type { Aids } from './HorseSim';
import type { Horse } from './Horses';
import type { Leaves } from './Leaves';

/** Where a horse belongs at some hour. */
export type Station = 'box' | 'hitch' | 'field';
type Doing = 'graze' | 'look' | 'doze' | 'rack' | 'stand' | 'greet' | 'drink';
/** What the ranch knows about each horse when nobody rides it. */
export interface Living {
  /** home: lives its day; waits: where its rider got off; comes: called; */
  mode: 'home' | 'waits' | 'comes';
  station: Station | 'way'; path: P2[]; then: (() => void) | null; last: number;
  doing: Doing; until: number; /** the way it is to face when it stands */ face: number | null; back: number;
  /** stands still while hands are on it */ held: number; alone: number; idle: number; which: number; tries: number; /** seconds it has waited for somebody in its way */ patience: number;
}
export const living = (i: number): Living => ({ mode: 'home', station: 'field', path: [], then: null, last: 0, doing: 'graze', until: 0, face: null, back: 0, held: 0, alone: 0, idle: 0, which: i, tries: 0, patience: 0 });

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** the middle of the yard's west side, where all ways meet, and both sides of the paddock's gate */
const YARD_AT: P2 = [380.4, -52.8], OUT: P2 = [373, GATE.z], IN: P2 = [366.6, GATE.z];
const boxAt = (i: number): number => STABLE.x + BOXES[i];
const IDLE: Aids = { go: 0, fast: false, back: false, turn: 0, heading: null, jump: false };

/**
 * The day of the four horses: two are saddled and tied to the rail from morning on (they take turns), two graze in the paddock;
 * in the evening they walk to their boxes one after the other, and in the morning out again. Far away nothing is walked:
 * they are where they should be. A horse left somewhere waits there, and comes when it is called.
 */
export class Life {
  private aids: Aids = { ...IDLE };
  constructor(private world: World, private list: Horse[], private leaves: Leaves) {}

  /** Where it should be at this hour. */
  station(h: Horse, hour: number, day: number): Station {
    const i = h.life.which, late = i * 0.3;
    if (hour < 6.2 + late * 0.6 || hour > 18.6 + late) return 'box';
    return i % 2 === day % 2 ? 'hitch' : 'field';
  }

  private inField(): P2 { for (let n = 0; n < 30; n++) { const x = rnd(348, 368), z = rnd(-49.5, -36); if (within(PADDOCK, x, z) && Math.hypot(x - RACK.x, z - RACK.z) > 2.6 && this.list.every((h) => Math.hypot(h.sim.x - x, h.sim.z - z) > 3)) return [x, z]; } return [358, -42]; }

  /** Puts it where it belongs, unseen. */
  settle(h: Horse, s: Station): void {
    const L = h.life, i = L.which; L.mode = 'home'; L.path = []; L.then = null; L.back = 0; L.station = s; L.until = 0; h.saddled = s === 'hitch'; h.sim.ghost = true;
    if (s === 'box') h.sim.place(boxAt(i), STABLE.z + FRONT - 0.74, 0);
    else if (s === 'hitch') { const t = TIED[this.tie(h)]; h.sim.place(t.x, t.z, t.yaw); } else { const [x, z] = this.inField(); h.sim.place(x, z, rnd(-3, 3)); }
    this.rest(h);
  }
  private tie(h: Horse): number { return h.life.which >> 1; }

  /** The first way from where it is out into the yard. */
  private out(h: Horse): P2[] {
    const { x, z } = h.sim;
    if (within(PADDOCK, x, z)) return [IN, OUT, YARD_AT];
    if (z < STABLE.z + FRONT && Math.abs(x - STABLE.x) < 7) return [[boxAt(h.life.which), STABLE.z + 6], YARD_AT];
    if (z < -52 && x < 374) return [[Math.max(x + 3, 350), -54.6], YARD_AT];                      // north and south of the paddock, west of it
    if (x < 346) return [[340, -53.6], [352, -55.6], YARD_AT];
    if (x < 374) return [[Math.max(x + 3, 350), -30.4], [373, -34], [376.4, -42], YARD_AT];
    // in the yard: round the tied horses
    if (x > 386) return z > -54 ? [[x - 1, -46], [383, -46.4], YARD_AT] : [[x - 1, -56.4], YARD_AT];
    return [YARD_AT];
  }

  /** Out of its box at the hand of somebody, some steps into the yard, where it waits for them. */
  lead(h: Horse): void {
    const L = h.life, x = boxAt(L.which); L.mode = 'waits'; L.station = 'way'; L.face = null; L.alone = L.tries = 0; L.doing = 'look'; h.sim.ghost = true;
    L.path = [[x, STABLE.z + 4], [x, STABLE.z + 6.6]]; L.then = () => { L.face = null; L.until = 0; };
  }

  go(h: Horse, s: Station): void {
    const L = h.life, i = L.which, way = this.out(h); L.station = 'way'; L.face = null; L.mode = 'home'; h.sim.ghost = true;
    // backwards from the rail first
    L.back = Math.hypot(h.sim.x - TIED[this.tie(h)].x, h.sim.z - TIED[this.tie(h)].z) < 0.8 && h.sim.z < HITCH.z + 2.4 ? 2.4 : 0;
    const arrive = (face: number | null) => { L.station = s; L.face = face; L.until = 0; };
    if (s === 'box') { L.path = [...way, [boxAt(i), STABLE.z + 6.2], [boxAt(i), STABLE.z + 3.4], [boxAt(i), STABLE.z - 1.35]]; L.then = () => { L.face = 0; L.until = 1e9; L.path = []; arrive(0); L.tries = 1; }; }
    else if (s === 'hitch') { const t = TIED[this.tie(h)]; L.path = [...way, [382.4, -46.4], [t.x - 0.6, -46.2], [t.x, t.z]]; L.then = () => arrive(t.yaw); }
    else { L.path = [...way.filter((p) => p !== IN && p !== OUT), OUT, IN, this.inField()]; L.then = () => arrive(null); }
  }

  /** What it does where it stands. */
  private rest(h: Horse): void { h.life.doing = h.life.station === 'field' ? 'graze' : 'stand'; h.life.until = 0; }
  private choose(h: Horse, time: number, hour: number): void {
    const L = h.life, r = Math.random(), was = L.doing; L.face = null;
    if (L.station === 'field') {
      if (r < 0.3) { L.path = [this.inField()]; L.then = () => { L.doing = 'graze'; L.until = 0; }; L.doing = 'look'; L.until = time + 60; return; }
      if (r < 0.42 && !this.list.some((o) => o !== h && o.life.doing === 'rack')) { const c = Math.cos(RACK.yaw), s = Math.sin(RACK.yaw), side = (h.sim.x - RACK.x) * s + (h.sim.z - RACK.z) * c > 0 ? 1 : -1, at = (d: number): P2 => [RACK.x + s * d * side, RACK.z + c * d * side]; L.path = [at(3.2), at(1.66)]; L.doing = 'rack'; L.until = time + rnd(40, 70); L.then = () => { L.face = Math.atan2(-s * side, -c * side); }; return; }
      L.doing = r < 0.74 ? 'graze' : r < 0.86 && was !== 'doze' ? 'doze' : 'look'; L.until = time + (L.doing === 'look' ? rnd(4, 9) : rnd(14, 34));
    } else {
      L.face = L.station === 'box' ? 0 : L.station === 'hitch' ? TIED[this.tie(h)].yaw : null;
      L.doing = hour > 20.5 || hour < 5 ? (r < 0.8 ? 'doze' : 'stand') : r < 0.3 ? 'doze' : r < 0.6 ? 'look' : L.mode === 'waits' && r < 0.9 ? 'graze' : 'stand'; L.until = time + rnd(8, 26);
    }
  }

  /** The way to a spot along `path`; false when it has arrived. */
  private follow(h: Horse, a: Aids, trot: boolean): boolean {
    const L = h.life, s = h.sim;
    while (L.path.length) {
      const [x, z] = L.path[0], d = Math.hypot(x - s.x, z - s.z), lastOne = L.path.length === 1;
      if (d < (lastOne ? 0.22 : 0.9) || (lastOne && d < 0.8 && Math.cos(Math.atan2(x - s.x, z - s.z) - s.yaw) < 0)) { L.path.shift(); if (!L.path.length) { const f = L.then; L.then = null; f?.(); } continue; }
      const heading = Math.atan2(x - s.x, z - s.z), off = Math.abs(wrap(heading - s.yaw));
      a.heading = heading; a.go = off > 1.1 ? 0.06 : trot && !lastOne ? 1 : 0.5;
      if (off > 0.9 && s.forward < 0.5) { a.go = 0; a.heading = null; a.turn = -Math.sign(wrap(heading - s.yaw)) * 0.8; }
      s.top = off > 1.1 ? 0.35 : lastOne && d < 1.4 ? Math.max(0.35, d / 1.4) : 1;
      return true;
    }
    return false;
  }

  /** One frame of a horse nobody rides. `seen`: the player may be looking at it. */
  update(h: Horse, dt: number, time: number, hour: number, day: number, player: THREE.Vector3, seen: boolean): Aids | null {
    const L = h.life, s = h.sim, a = this.aids; Object.assign(a, IDLE); s.top = 1;
    if (L.held > 0) { L.held -= dt; return a; }
    const dp = Math.hypot(player.x - s.x, player.z - s.z);
    if (L.mode === 'home') {
      const want = this.station(h, hour, day);
      if (L.station !== want || (L.station as string) === 'way') {
        if (h.far > 95 || (!seen && h.far > 55)) { this.settle(h, want); return null; }
        if (L.station !== 'way') this.go(h, want);
      }
      if (h.far > 95) return null;
      if (!seen && h.far > 40) { const right = L.station === 'hitch'; if (L.station !== 'way' && h.saddled !== right && !h.own) h.saddled = right; if (L.station === 'box') h.own = h.saddled = false; }
    } else if (L.mode === 'waits') {
      L.alone = dp > 60 && !seen ? L.alone + dt : 0;
      if (L.alone > 8) { h.own = false; this.settle(h, this.station(h, hour, day)); return null; }
      // left standing about at the ranch it goes home by itself after a while
      L.idle = dp > 14 && Math.abs(s.x - 364) < 41 && Math.abs(s.z + 45) < 24 ? L.idle + dt : 0;
      if (L.idle > 40 && !L.path.length) { L.idle = 0; h.own = false; this.go(h, this.station(h, hour, day)); }
    }
    if (L.back > 0) { L.back -= dt; a.back = true; return a; }
    if (L.mode !== 'comes' && L.path.length) {
      // doors and gates open for it as it comes near
      this.pass(h, time);
      if (this.shutAhead(h)) return a;
      this.follow(h, a, false);
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), inWay = (x: number, z: number, y: number, far: number) => { const dx = x - s.x, dz = z - s.z, on = dx * fx + dz * fz; return on > 0.6 && on < far && Math.abs(dx * fz - dz * fx) < 0.75 && Math.abs(y - s.y) < 1.2; };
      if (a.go > 0 && L.patience < 5 && (inWay(player.x, player.z, player.y, 2.1) || this.list.some((o) => o !== h && o.life.which < L.which && inWay(o.sim.x, o.sim.z, o.sim.y, 2.9)))) { a.go = 0; L.patience += dt; } else L.patience = Math.max(0, L.patience - dt * 0.4);
      return a;
    }
    // it has walked in with its nose to the wall: round, and up to the door
    if (L.station === 'box' && L.tries && Math.abs(wrap(s.yaw)) < 0.12) { L.tries = 0; L.path = [[boxAt(L.which), STABLE.z + FRONT - 0.74]]; L.then = () => { L.face = 0; L.until = 0; }; }
    if (time > L.until) this.choose(h, time, hour);
    // whoever knows it is met with its ears up; in the paddock it walks up to them
    if (dp < 9 && L.doing !== 'rack' && h.trust >= 1 && L.mode === 'home') {
      if (L.station === 'field' && h.trust >= 2 && dp > 2.6 && within(PADDOCK, player.x, player.z) && player.y - s.y < 1) { a.heading = Math.atan2(player.x - s.x, player.z - s.z); a.go = 0.5; L.doing = 'greet'; L.until = time + 6; return a; }
      if (L.doing === 'doze' || (L.doing === 'graze' && dp < 5)) { L.doing = 'look'; L.until = time + rnd(4, 8); }
    }
    if (L.doing === 'greet') L.face = dp < 6 ? Math.atan2(player.x - s.x, player.z - s.z) + 0.5 : null;
    if (L.face !== null) { const off = wrap(L.face - s.yaw); if (Math.abs(off) > 0.06) a.turn = -THREE.MathUtils.clamp(off * 1.6, -0.75, 0.75); }
    return a;
  }

  private index(h: Horse): number {
    const { x, z } = h.sim, i = h.life.which;
    if (Math.abs(x - GATE.x) < 4.4 && Math.abs(z - GATE.z) < 3) return 4;
    if (Math.abs(x - boxAt(i)) < 1.2 && z < STABLE.z + 5.4 && z > STABLE.z - 1.6) return i;
    return -1;
  }
  private pass(h: Horse, time: number): void { const i = this.index(h); if (i >= 0) this.leaves.open(i, 2.2, h.sim); void time; }
  private shutAhead(h: Horse): boolean {
    const i = this.index(h); if (i < 0 || this.leaves.isOpen(i)) return false;
    const w = this.leaves.list[i], s = h.sim, d = Math.hypot(w.mx - s.x, w.mz - s.z); return d < (i < 4 ? 2.9 : 3.6) && (w.mx - s.x) * Math.sin(s.yaw) + (w.mz - s.z) * Math.cos(s.yaw) > 0;
  }

  /** Dismounted at the trough it drinks. */
  thirsty(h: Horse, time: number): boolean {
    const s = h.sim; if (Math.hypot(s.x - TROUGH.x, s.z - TROUGH.z) > 5.5) return false;
    h.life.path = [[TROUGH.x - 2.6, TROUGH.z], [TROUGH.x - 1.72, TROUGH.z]]; h.life.then = () => { h.life.face = Math.PI / 2; h.life.doing = 'drink'; h.life.until = time + 16; }; h.life.doing = 'drink'; h.life.until = time + 30; return true;
  }

  /** A place out of sight from which it can come running, or null where no horse gets to. */
  private from(player: THREE.Vector3, away: number, hidden: (x: number, y: number, z: number) => boolean): { x: number; z: number; yaw: number } | null {
    const w = this.world;
    for (const far of [34, 26, 42, 18, 12]) for (let k = 0; k < 14; k++) {
      const g = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.33, x = player.x + Math.sin(g) * far, z = player.z + Math.cos(g) * far, y = w.groundAt(x, z, w.heightAt(x, z) + 0.4);
      if (!hidden(x, y + 1, z) || w.blocked(x, z, 0.8, y) || w.waterAt(x, z, 0) - y > 0.4) continue;
      let ok = true, last = y;
      for (let d = far; d > 2 && ok; d -= 0.8) { const px = player.x + Math.sin(g) * d, pz = player.z + Math.cos(g) * d, py = w.groundAt(px, pz, last + 0.2); ok = Math.abs(py - last) < 0.75 && w.waterAt(px, pz, 0) - py < 0.6; last = py; }
      if (ok && Math.abs(last - player.y) < 1.2) return { x, z, yaw: g + Math.PI };
    }
    return null;
  }

  /** The whistle: it comes to where the player is. False when it cannot get there. */
  call(h: Horse, player: THREE.Vector3, away: number, hidden: (x: number, y: number, z: number) => boolean): boolean {
    const L = h.life, d = Math.hypot(player.x - h.sim.x, player.z - h.sim.z);
    const inside = L.mode === 'home' && (within(PADDOCK, h.sim.x, h.sim.z) || L.station === 'box');
    if (d > 45 || (inside && d > 6 && hidden(h.sim.x, h.sim.y + 1, h.sim.z)) || L.mode === 'comes') { const p = this.from(player, away, hidden); if (p) h.sim.place(p.x, p.z, p.yaw); else if (d > 45) return false; }
    if (!h.saddled) { if (hidden(h.sim.x, h.sim.y + 1, h.sim.z)) h.saddled = true; }
    L.mode = 'comes'; L.path = []; L.then = null; L.back = 0; L.tries = 0; L.alone = 0; L.until = 0; h.sim.ghost = false; return true;
  }

  /** On its way to the player. */
  come(h: Horse, dt: number, player: THREE.Vector3, time: number): Aids {
    const L = h.life, s = h.sim, a = this.aids; Object.assign(a, IDLE); s.top = 1; L.alone += dt;
    const dx = player.x - s.x, dz = player.z - s.z, d = Math.hypot(dx, dz);
    if (d < 2.4 || L.alone > 26 || (L.alone > 9 && s.stuckFor > 3)) { L.mode = 'waits'; L.station = 'field'; L.doing = 'look'; L.until = time + 14; L.alone = 0; L.face = null; return a; }
    // it runs up beside the player, not into them
    const bend = d < 9 ? Math.atan2(1.3, d) : 0;
    a.heading = Math.atan2(dx, dz) + bend; a.go = d < 5 ? 0.5 : 1; a.fast = d > 13;
    return a;
  }
}
