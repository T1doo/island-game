import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { BoobyMover } from '../../fauna/birds';
import { Kind } from '../../fauna/Kind';
import { Rhythm } from '../../fauna/rhythm';
import { makeMover } from '../../fauna/species';
import type { Player } from '../../player/Player';
import { BIRD_STEP } from '../../player/character/seafallPoses';
import { Spray } from '../../sea/whaleWater';
import { into, LEDGE, out } from '../../world/seafall/ground';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { Gift } from './Gift';

type Foot = 0 | 1;
type Errand = 'stand' | 'walk' | 'show' | 'stretch' | 'doze' | 'dance' | 'away' | 'bring';
interface Bird {
  m: BoobyMover; seed: number; scale: number;
  /** its own places on the ledge, u and w; it changes between them now and then */
  spots: [number, number][]; at: number;
  x: number; y: number; z: number; yaw: number; face: number;
  does: Errand; until: number; since: number;
  /** the feet it is about to show, one after the other */
  feet: Foot[];
  near: number;
}
/** What is going on while the player learns: the bird shows, the player copies, and at the end all point to the sky. */
interface Lesson { part: 'walk' | 'show' | 'yours' | 'nod' | 'no' | 'sky' | 'end'; t: number; round: number; phrase: Foot[]; at: number; idle: number; lifting: number; foot: Foot }

const SEEN = 210, FINE = 16, WARN = 3.4;
/** places on the ledge: u, w of each bird's two spots, the size of the bird, the way it likes to look (0 = out to sea) */
const FLOCK: { spots: [number, number][]; scale: number; face: number }[] = [
  { spots: [[1.7, -15.1], [1.7, -15.1]], scale: 1.06, face: 0.9 },            // the one who dances with people
  { spots: [[3.7, -16.5], [2.9, -17.2]], scale: 0.98, face: -0.3 },
  { spots: [[2.6, -16.9], [3.6, -15.6]], scale: 1.08, face: 2.4 },            // these two show each other their feet
  { spots: [[0.1, -16.4], [-0.4, -15.1]], scale: 1, face: 0.6 },
  { spots: [[4.0, -13.6], [4.1, -12.4]], scale: 1.03, face: 0.1 },
  { spots: [[0.7, -17.5], [1.4, -16.7]], scale: 0.94, face: 0.4 },
];
/** the one that goes fishing: where it sits, and its way up over the sea (u, w, height) and home from the water */
const PERCH: [number, number] = [4.2, -14.9];
const UP = [[4.2, -14.9, 3.7], [7, -15.8, 4.1], [13, -16.5, 7], [23, -13, 12.5], [33, 0, 16.5], [36, 14, 18], [30, 25, 18.5], [20, 26, 18.5], [15, 16, 19], [19, 5, 19.5], [24, 1, 19.2]] as const;
const HOME = [[30, -1, 0.35], [34, -4, 0.9], [38, -12, 3], [34, -23, 5.6], [22, -26, 6.4], [12, -21, 5.6], [6.4, -16.4, 4.5], [4.2, -14.9, 3.7]] as const;
const ROUNDS = [2, 3, 4], BEAT = 0.78;

const P = new THREE.Vector3(), T = new THREE.Vector3(), E = new THREE.Euler(), WHITE = new THREE.Color(1, 1, 1), HEAD = new THREE.Vector3();
const { clamp, smoothstep, lerp } = THREE.MathUtils;
const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** how high a foot is held `t` seconds after it began to lift */
const lifted = (t: number): number => smoothstep(t, 0.02, BIRD_STEP.top) * (1 - smoothstep(t, 0.5, BIRD_STEP.length));
const curve = (pts: readonly (readonly [number, number, number])[]) => new THREE.CatmullRomCurve3(pts.map(([u, w, y]) => { const [x, z] = out(u, w); return new THREE.Vector3(x, y, z); }), false, 'centripetal');

/**
 * The blue-footed boobies on the ledge beside the sea-cliff waterfall. They let people come close who come slowly, show
 * each other their feet, dance along with anybody who dances, and one of them teaches its steps: it lifts a foot, and
 * whoever stands before it lifts the same one. Now and then one flies out and dives for fish.
 */
export class Boobies implements Toy {
  private kind = new Kind('booby', 9, { roughness: 0.66 });
  private birds: Bird[] = [];
  private fisher: Bird | null = null;
  private fishing: { leg: 'perch' | 'up' | 'fall' | 'under' | 'swim' | 'home'; t: number } = { leg: 'perch', t: 0 };
  private up = curve(UP); private home = curve(HOME);
  private lesson: Lesson | null = null;
  private walk: Walkup; private rhythm = new Rhythm();
  private spray = new Spray(150, true); private wet = -1e9;
  private loading = false; private still = 0; private spoke = 0; private stick = 0; private held = 0;
  private middle: THREE.Vector3; private gift: Gift; private calm = 0;

  constructor(private ctx: PlayCtx, day: () => number) {
    this.gift = new Gift(ctx, day);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    ctx.group.add(this.kind.near, this.kind.far, this.spray.mesh);
    this.spray.mesh.visible = false; this.spray.mesh.frustumCulled = false;
    const [x, z] = out(LEDGE.u + 1, LEDGE.w - 0.6);
    this.middle = new THREE.Vector3(x, LEDGE.y, z);
  }

  /** While somebody dances with them they have the player. */
  get busy(): boolean { return !!this.lesson || this.gift.busy; }
  /** Only while it is a dance. */
  get dancing(): boolean { return !!this.lesson; }

  private make(): void {
    const skel = this.kind.skel!;
    const one = (spots: [number, number][], scale: number, face: number, i: number): Bird => {
      const seed = 0.13 + i * 0.37, m = makeMover('booby', skel, this.kind.mouth, seed) as BoobyMover, [x, z] = out(...spots[0]);
      const yaw = Math.atan2(0.8, -0.6) + face;
      return { m, seed, scale, spots, at: 0, x, z, y: this.ctx.world.groundAt(x, z, LEDGE.y + 1), yaw, face: yaw, does: 'stand', until: 1 + i * 1.7, since: 0, feet: [], near: 99 };
    };
    this.birds = FLOCK.map((f, i) => one(f.spots, f.scale, f.face, i));
    this.fisher = one([PERCH, PERCH], 1, -0.2, FLOCK.length);
  }

  offer(player: Player): Offer | null {
    const lead = this.birds[0], gift = this.gift.offer(player);
    if (gift) return gift;
    if (!lead || lead.does === 'bring' || this.gift.busy || this.lesson || this.walk.busy || Math.abs(player.pos.y - lead.y) > 1 || lead.near > 3.4) return null;
    return { text: '学蓝脚鲣鸟跳舞', act: () => this.begin(lead) };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const l = this.lesson;
    if (!l) return;
    if (l.part === 'show' || l.part === 'no') hint(`看好它抬哪只脚 · 第 ${l.round + 1} / ${ROUNDS.length} 段`);
    else if (l.part === 'yours') hint(`轮到你了 · A 抬左脚 · D 抬右脚 · ${l.at} / ${l.phrase.length}`);
    else if (l.part === 'sky' && this.waiting(l)) hint('最后一步 · 空格 仰头展翅');
    if (l.part !== 'walk' && l.part !== 'end') offer('不跳了', () => this.finish(false));
  }

  // ------------------------------------------------------------------------------------------ the lesson
  private begin(b: Bird): void {
    const [u, w] = into(b.x, b.z), [x, z] = out(u - 0.42, w + 1.32), yaw = Math.atan2(b.x - x, b.z - z);
    this.lesson = { part: 'walk', t: 0, round: 0, phrase: [], at: 0, idle: 0, lifting: -1, foot: 0 };
    b.does = 'dance'; b.until = 1e9; b.feet = []; b.face = yaw + Math.PI;
    this.walk.start({ x, z, yaw }, () => {
      this.ctx.player.startPose('birdStand', { yaw, lock: true });
      this.ctx.face(yaw, 0.3, 1.0);
      this.phrase();
    });
  }

  private phrase(): void {
    const l = this.lesson!, n = ROUNDS[l.round];
    // a foot may come twice in a row, but never three times, and every phrase has both feet in it
    const p: Foot[] = [Math.random() < 0.5 ? 0 : 1];
    while (p.length < n) { const last = p[p.length - 1], other = (1 - last) as Foot; p.push(p[p.length - 2] === last || Math.random() < 0.6 ? other : last); }
    if (p.every((f) => f === p[0])) p[n - 1] = (1 - p[0]) as Foot;
    l.phrase = p;
    this.part('show', -0.7);
  }
  private part(p: Lesson['part'], t = 0): void { const l = this.lesson!; l.part = p; l.t = t; l.idle = 0; if (p === 'show' || p === 'yours') l.at = 0; }
  /** The bird has pointed to the sky and waits for the player to do the same. */
  private waiting(l: Lesson): boolean { return l.t > 2.2; }

  private teach(l: Lesson, dt: number, input: Input | null): void {
    const b = this.birds[0], pl = this.ctx.player, m = b.m;
    if (l.part === 'walk') { if (!this.walk.busy && pl.posing !== 'birdStand') this.finish(false); return; }
    if (pl.state !== 'pose') { this.finish(false); return; }
    l.t += dt; m.raise[0] = m.raise[1] = 0;
    m.want.spread = 0; m.want.alert = 1; m.look = pl.character.mouth(HEAD);
    // seen face to face: the foot on the player's left is the bird's right one
    const lift = (f: Foot, t: number) => { if (t > 0) m.raise[f === 0 ? 1 : 0] = lifted(t); };
    if (l.part === 'show') {
      const i = Math.floor(l.t / BEAT);
      if (l.t > 0 && i < l.phrase.length) { lift(l.phrase[i], l.t - i * BEAT); if (i !== l.at - 1) { l.at = i + 1; this.voice(b, 0.5); } }
      if (l.t > l.phrase.length * BEAT + 0.15) this.part('yours');
      return;
    }
    let press = -1, jump = false;
    if (input) {
      const s = Math.abs(input.stickX) > 0.55 ? Math.sign(input.stickX) : 0;
      if (input.hit('KeyA') || input.hit('ArrowLeft') || (s < 0 && this.stick >= 0)) press = 0;
      else if (input.hit('KeyD') || input.hit('ArrowRight') || (s > 0 && this.stick <= 0)) press = 1;
      if (s || Math.abs(input.stickX) < 0.3) this.stick = s;
      jump = input.hit('Space');
    }
    if (l.lifting >= 0) { l.lifting += dt; if (l.part === 'nod' || l.part === 'yours') lift(l.foot, l.lifting - 0.06); if (l.lifting > BIRD_STEP.length - 0.12) l.lifting = -1; }
    if (l.part === 'yours') {
      l.idle += dt;
      if (press >= 0 && l.lifting < 0) {
        l.idle = 0;
        pl.character.playOnce(press ? 'birdStepR' : 'birdStepL');
        this.ctx.audio.playAt('step_rock', pl.pos.x, pl.pos.y, pl.pos.z, 0.3, 3, 20);
        if (press === l.phrase[l.at]) { l.lifting = 0; l.foot = press as Foot; if (++l.at >= l.phrase.length) this.part('nod'); }
        else this.part('no');
      } else if (l.idle > 9) this.part('show', -0.4);
    } else if (l.part === 'no') {
      m.look = null; m.want.happy = 0; m.shake = Math.sin(l.t * 11) * (1 - smoothstep(l.t, 0.5, 1));
      if (l.t > 1.25) { m.shake = 0; this.part('show', -0.2); }
    } else if (l.part === 'nod') {
      m.nod = Math.max(0, Math.sin((l.t - 0.75) * 9)) * (l.t > 0.75 && l.t < 1.8 ? 1 : 0);
      if (l.t > 0.9 && this.spoke < l.round + 1) { this.spoke = l.round + 1; this.voice(b, 1); }
      if (l.t > 1.9) { m.nod = 0; this.spoke = 0; if (++l.round < ROUNDS.length) this.phrase(); else { this.part('sky'); this.voice(b, 1); } }
    } else if (l.part === 'sky') {
      m.want.spread = l.t > 0.2 && l.t < 2 ? 1 : 0; if (m.want.spread) m.look = null;
      if (this.waiting(l) && jump) { pl.poseSwap('birdSky'); this.part('end'); }
      else if (l.t > 9) this.part('sky');
    } else if (l.part === 'end') {
      if (l.t < 1.9) { m.want.spread = 1; m.look = null; }
      if (l.t > 0.35 && !this.spoke) { this.spoke = 1; this.voice(b, 1); this.ctx.synth.later(0.35, () => this.voice(this.birds[2], 0.8)); this.ctx.synth.later(0.75, () => this.voice(this.birds[1], 0.8)); }
      if (l.t > 2.3) this.finish(true);
    }
  }

  private finish(whole: boolean): void {
    const pl = this.ctx.player, b = this.birds[0];
    this.lesson = null; this.spoke = 0; this.held = 0;
    b.does = 'stand'; b.until = b.m.time + 3; b.m.raise[0] = b.m.raise[1] = 0; b.m.shake = b.m.nod = 0;
    if (pl.state === 'pose') pl.endPose(pl.pos.x, pl.pos.z);
    if (!whole) return;
    const n = this.ctx.store.add('seafall.dance');
    this.gift.done();
    this.ctx.notify(n === 1 ? '你学会了蓝脚鲣鸟的求偶舞，整个石台都在为你展翅' : `又跳完一支鲣鸟舞 · 第 ${n} 次`);
  }

  /** The males whistle, the females honk. */
  private voice(b: Bird, volume: number): void { this.ctx.synth.booby(b.x, b.y + 0.5, b.z, b.scale > 1.02 ? 0.62 : 1 + (b.seed % 0.3), volume); }

  // ------------------------------------------------------------------------------------------ every day
  update(dt: number, _time: number, input: Input | null): void {
    const cam = this.ctx.camera.position, far = cam.distanceTo(this.middle), pl = this.ctx.player;
    this.walk.update(dt);
    this.gift.update(dt);
    if (far > SEEN + 60) { if (this.gift.thing) this.gift.drop(); if (this.kind.near.visible || this.kind.far.visible) { this.kind.begin(); this.kind.end(); } return; }
    if (!this.loading) { this.loading = true; void this.kind.load().catch((e) => console.warn('[booby]', e)); }
    if (!this.kind.skel) return;
    if (!this.birds.length) this.make();
    if (dt > 0) {
      this.rhythm.update(dt, pl);
      this.still = pl.state === 'ground' && pl.speed < 0.3 && pl.crouching ? this.still + dt : 0;
      if (this.lesson) this.teach(this.lesson, dt, input);
      for (const b of this.birds) this.live(b, dt);
      this.fish(this.fisher!, dt, far);
    }
    this.kind.begin();
    if (far < SEEN) for (const b of [...this.birds, this.fisher!]) if (b !== this.fisher || this.fishing.leg !== 'under') this.kind.draw(b.m.pose, cam.distanceTo(b.m.pose.place) < FINE, WHITE);
    this.kind.end();
    const time = this.clock;
    this.spray.flush(); this.spray.mesh.visible = time - this.wet < 3;
  }
  private get clock(): number { return (this.spray.mesh.material as THREE.ShaderMaterial).uniforms.uTime.value as number; }

  private rnd(b: Bird, n: number): number { const f = Math.sin((b.since + n * 3.1 + b.seed * 57) * 127.1) * 43758.5; return f - Math.floor(f); }

  private live(b: Bird, dt: number): void {
    const m = b.m, w = m.want, pl = this.ctx.player.pos, lead = b === this.birds[0], dx = pl.x - b.x, dz = pl.z - b.z, d = Math.hypot(dx, dz), level = Math.abs(pl.y - b.y) < 1.6, t = m.time;
    b.near = level ? d : 99;
    const lesson = this.lesson, close = level && d < 7, rush = close && d < WARN && this.ctx.player.speed > 3.4;
    if (!(lesson && lead)) {
      w.spread = 0; w.sleep = 0; w.oneLeg = 0; w.eat = 0; w.groove = 0; m.raise[0] = m.raise[1] = 0;
      w.alert = rush || (close && d < 3) ? 1 : 0;
      m.look = close && b.does !== 'doze' && d < 5.5 ? this.ctx.player.character.mouth(b.does === 'stretch' ? T : HEAD) : null;
    }
    // somebody running: out of the way, and a word about it
    if (rush && b.does !== 'away' && !lesson) { b.does = 'away'; b.until = t + 1.6; if (this.voiceless(t)) this.voice(b, 0.8); }
    let gx = b.x, gz = b.z, pace = 0;
    if (lesson && lead) { /* the lesson moves it */ }
    else if (lesson?.part === 'end' && lesson.t > 0.15 + b.seed * 0.2) w.spread = lesson.t < 2 ? 1 : 0;
    else if (this.rhythm.on && close && this.rhythm.t > 1.2) { w.groove = 1; m.beats = this.rhythm.beats; b.face = Math.atan2(dx, dz); }
    else if (b.does === 'away') {
      const [x, z] = this.edge(b.x - dx / d * 1.2, b.z - dz / d * 1.2); gx = x; gz = z; pace = 1;
    } else if (b.does === 'walk') { [gx, gz] = out(...b.spots[b.at]); pace = 0.34; }
    else if (b.does === 'bring') [gx, gz, pace] = this.bring(b, d, dx, dz, dt);
    else if (b.does === 'show') {
      const u = t - b.since, i = Math.floor(u / BEAT);
      if (i < b.feet.length) m.raise[b.feet[i]] = lifted(u - i * BEAT); else b.until = t;
    } else if (b.does === 'stretch') { w.spread = t - b.since < 1.7 ? 1 : 0; }
    else if (b.does === 'doze') { w.oneLeg = 1; w.sleep = close && d < 4 ? 0 : 0.8; }
    if (lead && b.does !== 'bring') {
      if (this.gift.thing && !this.gift.lying) this.gift.drop();          // frightened off, or nobody waited for it
    }
    if (lead && !lesson && b.does !== 'bring') {
      this.calm = level && d < 4.2 && !hasty(this.ctx.player) ? this.calm + dt : 0;
      if (this.calm > 1.2 && this.gift.due && !this.rhythm.on) { this.gift.take(); b.does = 'bring'; b.until = t + 16; b.since = 0; }
    }
    if (lead && !lesson && b.does !== 'bring' && this.still > 1.6 && d < 3.2 && b.does !== 'show' && this.still - this.held > 6) { this.held = this.still; this.show(b, [0, 1, 0, 1]); this.voice(b, 0.6); }
    if (this.still === 0) this.held = 0;

    // ---- on its feet
    const gap = Math.hypot(gx - b.x, gz - b.z);
    let want = b.face, v = 0;
    if (pace && gap > 0.08) { want = Math.atan2(gx - b.x, gz - b.z); v = Math.abs(angle(want - b.yaw)) < 0.9 ? Math.min(pace, gap * 2) : 0; }
    else if (b.does === 'walk') b.until = t;
    if (b.does === 'bring' && !v && gap <= 0.08) want = Math.atan2(dx, dz);
    // off the player's toes and off each other
    if (level && d < 0.62 && d > 1e-3) { const [x, z] = this.edge(b.x - dx / d * (0.62 - d), b.z - dz / d * (0.62 - d)); b.x = x; b.z = z; }
    for (const o of this.birds) if (o !== b) { const ex = b.x - o.x, ez = b.z - o.z, e = Math.hypot(ex, ez); if (e < 0.5 && e > 1e-3) { b.x += ex / e * (0.5 - e) * dt * 3; b.z += ez / e * (0.5 - e) * dt * 3; } }
    const turn = clamp(angle(want - b.yaw) * 3.4, -2.6, 2.6), step = Math.abs(angle(want - b.yaw)) < 0.06 && !v ? 0 : turn;
    b.yaw += step * dt; b.x += Math.sin(b.yaw) * v * dt; b.z += Math.cos(b.yaw) * v * dt;
    b.y += (this.ctx.world.groundAt(b.x, b.z, LEDGE.y + 0.9) - b.y) * (1 - Math.exp(-dt * 12));
    m.v = v / b.scale; m.w = step;
    m.pose.place.set(b.x, b.y, b.z); m.pose.turn.setFromEuler(E.set(0, b.yaw, 0)); m.pose.scale = b.scale;
    m.update(dt);
    if (b.does === 'bring' && this.gift.thing && b.since < LAID) this.gift.carry(m.beak(P), b.yaw);
    if (t >= b.until && !(lesson && lead)) this.next(b, t);
  }
  private quiet = 0;
  private voiceless(t: number): boolean { if (t < this.quiet && this.quiet - t < 3) return false; this.quiet = t + 1.2; return true; }

  /** With something in its beak up to the player's feet, there it is laid down, and then: wings out, beak to the sky. `since` counts from the moment it stands there. */
  private bring(b: Bird, d: number, dx: number, dz: number, dt: number): [number, number, number] {
    const w = b.m.want;
    if (b.since === 0 && d > 1.15) { const [x, z] = this.edge(b.x + dx / d * (d - 1.05), b.z + dz / d * (d - 1.05)); if (Math.hypot(x - b.x, z - b.z) > 0.1) return [x, z, 0.42]; }
    const was = b.since; b.since += dt; b.face = Math.atan2(dx, dz); b.m.look = null;
    w.eat = b.since > 0.4 && b.since < LAID + 0.25 ? 1 : 0;
    if (was < LAID && b.since >= LAID) { this.gift.lay(b.x + Math.sin(b.yaw) * 0.36, b.z + Math.cos(b.yaw) * 0.36, b.y); b.until = b.m.time + 4.5; }
    if (b.since > LAID + 0.8) w.spread = b.since < LAID + 2.8 ? 1 : 0;
    if (was < LAID + 1 && b.since >= LAID + 1) this.voice(b, 1);
    return [b.x, b.z, 0];
  }

  /** A place on the ledge, never over its edge or into the wall. */
  private edge(x: number, z: number): [number, number] { const [u, w] = into(x, z); return out(clamp(u, -0.4, 4.3), clamp(w, -17.6, -11.4)); }

  private show(b: Bird, feet: Foot[]): void { b.does = 'show'; b.since = b.m.time; b.feet = feet; b.until = b.m.time + feet.length * BEAT + 0.5; }

  /** What comes next: mostly nothing much. */
  private next(b: Bird, t: number): void {
    b.since = t;
    const r = this.rnd(b, 1), long = 3 + this.rnd(b, 2) * 6, i = this.birds.indexOf(b), pair = i === 1 || i === 2, mate = pair ? this.birds[3 - i] : null;
    b.does = 'stand'; b.until = t + long;
    b.face = Math.atan2(0.8, -0.6) + FLOCK[i].face + (this.rnd(b, 3) - 0.5) * 1.4;
    if (i === 0 && b.near < 6) b.face = Math.atan2(this.ctx.player.pos.x - b.x, this.ctx.player.pos.z - b.z);
    if (mate && r < 0.6) {
      // the two of them, face to face
      b.face = Math.atan2(mate.x - b.x, mate.z - b.z); this.show(b, r < 0.3 ? [0, 1, 0] : [1, 0, 1, 0]);
      if (mate.does === 'stand') { mate.face = b.face + Math.PI; mate.until = t + 5; }
      if (this.rnd(b, 4) < 0.5) this.voice(b, 0.5);
    } else if (r < 0.72) { if (i) { b.at = 1 - b.at; b.does = 'walk'; b.until = t + 9; } }
    else if (r < 0.80) { b.does = 'stretch'; b.until = t + 2.4; }
    else if (r > 0.86 && i > 2) { b.does = 'doze'; b.until = t + 14 + long; }
  }

  // ------------------------------------------------------------------------------------------ fishing
  /** One of them flies out over the sea, folds its wings, drops like a stone, and is back with wet feathers. */
  private fish(b: Bird, dt: number, far: number): void {
    const f = this.fishing, m = b.m, w = m.want; f.t += dt;
    const along = (c: THREE.CatmullRomCurve3, speed: number): boolean => {
      const long = c.getLength(), k = Math.min(1, f.t * speed / long), ease = k;
      c.getPointAt(ease, P); c.getTangentAt(ease, T);
      const yaw = Math.atan2(T.x, T.z), rate = angle(yaw - b.yaw) / Math.max(dt, 1e-3);
      b.yaw += angle(yaw - b.yaw) * (1 - Math.exp(-dt * 6)); m.climb = clamp(Math.asin(clamp(T.y, -1, 1)), -0.6, 0.7); m.bank += (clamp(-rate * 0.45, -0.7, 0.7) - m.bank) * (1 - Math.exp(-dt * 3));
      b.x = P.x; b.y = P.y; b.z = P.z;
      return k >= 1;
    };
    w.fly = 0; w.glide = 0; m.v = m.w = 0; m.look = null;
    if (f.leg === 'perch') {
      m.tuck = 0; m.bank = m.climb = 0;
      const want = Math.atan2(0.8, -0.6) - 0.2; b.yaw += angle(want - b.yaw) * (1 - Math.exp(-dt * 2));
      if (f.t < 1) b.y += (this.ctx.world.groundAt(b.x, b.z, LEDGE.y + 0.9) - b.y) * (1 - Math.exp(-dt * 10));
      w.spread = f.t > this.pause - 1 ? 0.6 : 0;
      if (f.t > this.pause && far < 150 && !this.lesson) this.leg('up');
    } else if (f.leg === 'up') {
      w.fly = 1; m.effort = f.t < 3 ? 1.6 : 1; w.glide = f.t > 5 && Math.sin(f.t * 1.3) > -0.2 ? 1 : 0;
      if (along(this.up, Math.min(9.5, 3 + f.t * 3))) { this.leg('fall'); this.from.copy(P); }
    } else if (f.leg === 'fall') {
      w.fly = 1; w.glide = 1; m.tuck = smoothstep(f.t, 0.1, 0.55);
      const drop = 1.2 * f.t + 4.9 * f.t * f.t, [x, z] = out(...DIVE), k = clamp(drop / this.from.y, 0, 1);
      b.x = lerp(this.from.x, x, k ** 0.8); b.z = lerp(this.from.z, z, k ** 0.8); b.y = this.from.y - drop; m.climb = -1.35 * smoothstep(f.t, 0, 0.6); m.bank *= 0.9;
      if (b.y <= 0.1) { this.splash(b.x, b.z, 1); this.leg('under'); }
    } else if (f.leg === 'under') {
      m.tuck = 0; m.climb = 0; m.bank = 0;
      if (f.t > 1.7) { const [x, z] = out(HOME[0][0], HOME[0][1]); b.x = x; b.z = z; b.yaw = Math.atan2(0.8, -0.6); this.splash(x, z, 0.35); this.leg('swim'); }
    } else if (f.leg === 'swim') {
      // sits on the water, shakes itself, swallows
      b.y = -0.20 + Math.sin(f.t * 1.7) * 0.04; w.spread = f.t > 0.7 && f.t < 1.5 ? 0.5 : 0; w.eat = 0; m.nod = f.t > 1.6 && f.t < 2.4 ? Math.max(0, Math.sin(f.t * 12)) : 0;
      if (f.t > 3.6) { m.nod = 0; this.leg('home'); }
    } else if (f.leg === 'home') {
      w.fly = 1; m.effort = 1.6; w.glide = f.t > 6 && f.t < 8 ? 1 : 0;
      if (f.t < 1 && Math.floor(f.t * 5) !== Math.floor((f.t - dt) * 5)) this.splash(b.x - 0.2, b.z, 0.12);
      if (along(this.home, Math.min(8.5, 2.5 + f.t * 2.4))) { this.pause = 26 + this.rnd(b, f.t) * 30; this.leg('perch'); this.voice(b, 0.6); }
    }
    const land = f.leg === 'home' ? smoothstep(this.homeward(), 0.93, 1) : 0;
    m.pose.place.set(b.x, b.y + (w.fly ? 0.0 : 0), b.z); m.pose.turn.setFromEuler(E.set(0, b.yaw, 0)); m.pose.scale = b.scale; m.climb = lerp(m.climb, 0.5, land);
    m.update(dt);
  }
  private from = new THREE.Vector3(); private pause = 14;
  private leg(l: Boobies['fishing']['leg']): void { this.fishing.leg = l; this.fishing.t = 0; }
  private homeward(): number { return clamp(this.fishing.t * 8.5 / this.home.getLength(), 0, 1); }

  private splash(x: number, z: number, k: number): void {
    const now = this.clock, n = Math.round(10 + 34 * k);
    this.wet = now;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, r = (0.5 + Math.random() * 1.3) * (0.5 + k * 0.7), up = (1.6 + Math.random() * 4.2) * (0.35 + 0.65 * k), drop = Math.random() < 0.7;
      this.spray.throw(x + Math.cos(a) * 0.12, 0.05, z + Math.sin(a) * 0.12, now + Math.random() * 0.1, Math.cos(a) * r, up, Math.sin(a) * r, 0.5 + up * 0.17, drop ? 0.014 + 0.03 * Math.random() ** 2 : 0.12, drop ? 0 : 0.45 * k + 0.1, drop ? 1 : 0.12, drop ? 0.9 : 0.4);
    }
    this.ctx.audio.playAt(k > 0.7 ? 'splash_mid' : 'splash_small', x, 0, z, 0.3 + 0.4 * k, 10, 120);
  }
}
/** seconds from standing before the player until the present lies there */
const LAID = 1.5;
const hasty = (p: Player): boolean => p.state !== 'ground' || p.speed > 2.2;
const DIVE: [number, number] = [26.5, 0.5];
