import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { BELL, BELLS, bellFoot, DOCK, ROCKS, STAGE, TRUNK } from '../../world/RiverTrip';
import type { Reach } from '../../world/River';
import type { Offer } from '../Interact';
import { Puffs } from '../vehicles/fx';
import { CaptainFrog } from './CaptainFrog';
import { smooth, type PlayCtx, type Toy } from './kit';
import { RaftBody, STAND_Z } from './Raft';

/** The bells go up a five-note scale on the way down the river. */
const NOTES = [0.5, 0.5625, 0.625, 0.75, 0.8335, 1, 1.25];
/** Half the length of the raft without its rounded ends, and half its width. */
const LONG = 1.75, WIDE = 0.76;
/** From here on the current brings it alongside by itself. */
const HOMEWARD = STAGE.s - 15;
const V = new THREE.Vector3(), OUT = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);

interface Bell { s: number; off: number; x: number; y: number; z: number; yaw: number; swing: number; speed: number; rung: boolean }

/**
 * The raft trip: from 听竹渡 under the forest down the river to 潮音渡 by the sea. The current carries it, the pole
 * decides the way: W and S for faster and slower, A and D push off to a side, Shift with all one's weight. On the way there
 * are boulders, bells to ring by steering under them, a trunk to duck under (Space) and four steps of white water.
 */
export class RiverRaft implements Toy {
  readonly body: RaftBody;
  readonly captain: CaptainFrog;
  on = false; arrived = false; private home = true;
  /** along the river and to the right, metres a second; how fast it turns */
  private vs = 0; private vo = 0; private turn = 0;
  s = DOCK.s; private off = DOCK.berth; private heave = 0; private idle = 0; private stuck = 0; private mark = 0; private knock = 0; private low = 0; private bumped = false;
  private bells: Bell[]; private chimes: THREE.InstancedMesh[]; private grab: { bell: Bell; hand: 'L' | 'R'; t: number } | null = null;
  private puffs = new Puffs(); private rng = 1; private r: Reach; private dark = document.createElement('div'); private ferry = 0;
  /** what the passengers' seats hang on */
  get ridden(): THREE.Object3D | null { return this.on ? this.body.mesh : null; }

  constructor(private ctx: PlayCtx) {
    const R = ctx.world.river;
    this.r = R.at(DOCK.s);
    this.body = new RaftBody(ctx);
    this.captain = new CaptainFrog(ctx);
    this.bells = BELLS.map(([s, side]) => { const half = R.at(s).half, off = side * (bellFoot(half) - BELL.out), p = R.beside(s, off); return { s, off, x: p.x, y: p.y + BELL.up, z: p.z, yaw: p.yaw, swing: 0, speed: 0, rung: false }; });
    this.chimes = ctx.models.spawnMany('riverBell', this.bells.length);
    ctx.group.add(...this.chimes, this.puffs.points);
    this.bells.forEach((_, i) => this.hang(i, 0));
    for (const c of this.chimes) { c.computeBoundingSphere(); c.frustumCulled = true; }
    this.dark.className = 'bd-night'; document.body.append(this.dark);
    this.moor(DOCK.s, DOCK.berth);
  }

  get busy(): boolean { return this.on || this.captain.busy; }

  /** Lay it alongside: at the landing it waits for the next trip. */
  private moor(s: number, off: number): void {
    this.s = s; this.off = off; this.vs = this.vo = this.turn = this.knock = 0; this.arrived = false; this.home = s === DOCK.s;
    const p = this.ctx.world.river.beside(s, off);
    this.body.pos.set(p.x, p.y, p.z); this.body.yaw = p.yaw; this.body.pitch = this.body.roll = 0;
    this.body.show(false);
  }

  private near(p: THREE.Vector3): boolean {
    const b = this.body, dx = p.x - b.pos.x, dz = p.z - b.pos.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    return Math.abs(dx * c - dz * s) < 2.6 && Math.abs(dx * s + dz * c) < 3.3 && Math.abs(p.y - b.pos.y) < 2.2;
  }

  offer(player: Player): Offer | null {
    const hat = this.on || this.ferry > 0 ? null : this.captain.offer(player);
    if (hat || this.on || this.captain.busy || this.ferry > 0 || !this.near(player.pos)) return hat;
    if (this.s > HOMEWARD) return { text: '再漂一次（回到听竹渡）', act: () => { this.ferry = 2.6; this.dark.classList.add('on'); } };
    return { text: this.home ? '上竹筏，顺流漂到海边' : '上竹筏', act: () => this.board() };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const pl = this.ctx.player;
    if (this.captain.busy) hint(this.captain.hint);
    else if (this.on) {
      if (this.arrived) hint('到潮音渡了 · 按 E 上岸');
      else hint('A D 撑向两边 · W 快些 · S 慢些 · Shift 用力 · 空格蹲低 · 按 E 下筏');
      offer(this.arrived ? '上岸' : '下竹筏', () => this.leave());
    } else if (pl.state === 'swim' && this.ferry <= 0 && this.s < HOMEWARD && this.near(pl.pos)) offer('爬上竹筏', () => this.board());
  }

  private board(): void {
    const pl = this.ctx.player, b = this.body;
    if (pl.state === 'swim') { pl.state = 'ground'; pl.dive = 0; }
    pl.startPose('steer', { x: b.pos.x, z: b.pos.z, y: b.pos.y, yaw: b.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = true; this.arrived = false; this.idle = 0; this.low = 0; this.bumped = false; this.grab = null;
    if (this.home) for (const q of this.bells) q.rung = false;
    b.rest();
    this.ctx.face(b.yaw);
    this.ctx.audio.playAt('step_wood', b.pos.x, b.pos.y, b.pos.z, 0.8, 4, 30);
    if (this.home && this.ctx.store.get('river.trips') === 0) this.ctx.notify('水会带着竹筏走，用竹篙避开石头，经过竹铃时靠近些');
  }

  private leave(): void {
    const pl = this.ctx.player, w = this.ctx.world, b = this.body;
    if (!this.on) return;
    this.on = false; this.idle = 0; b.show(false);
    // on to the stage or the bank when one is a stride away, else into the water
    let best: [number, number, number] | null = null, score = Infinity;
    for (let a = 0; a < 16; a++) for (const d of [1.4, 1.9, 2.5, 3.1]) {
      const x = b.pos.x + Math.sin(b.yaw + a * Math.PI / 8) * d, z = b.pos.z + Math.cos(b.yaw + a * Math.PI / 8) * d, g = w.groundAt(x, z, b.pos.y + 1.2), depth = w.waterAt(x, z, 0) - g;
      if (g - b.pos.y > 1.2 || depth > 0.7 || w.blocked(x, z, 0.3, g)) continue;
      const sc = Math.max(depth, -0.6) + d * 0.1;
      if (sc < score) { score = sc; best = [x, z, g]; }
    }
    if (best) { pl.endPose(best[0], best[1], best[2]); return; }
    const x = b.pos.x + Math.cos(b.yaw) * 1.35, z = b.pos.z - Math.sin(b.yaw) * 1.35;
    pl.endPose(x, z, Math.max(w.terrainAt(x, z), b.pos.y - 0.9));
    this.ctx.audio.playAt('splash_mid', x, b.pos.y, z, 0.8, 5, 50);
  }

  update(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player, b = this.body;
    if (this.ferry > 0) {                                      // somebody takes the raft and its guest back up: the picture is dark for a moment
      const was = this.ferry;
      this.ferry -= dt;
      if (was > 1.3 && this.ferry <= 1.3) {
        const R = this.ctx.world.river, p = R.beside(DOCK.s, DOCK.off - 0.6), y = R.at(DOCK.s).y + DOCK.top;
        this.moor(DOCK.s, DOCK.berth);
        pl.teleport(p.x, p.z, y); pl.yaw = p.yaw + Math.PI / 2;
        this.ctx.face(pl.yaw);
        this.dark.classList.remove('on');
      }
    }
    if (this.on && (pl.state !== 'pose' || !pl.poseLock)) { this.on = false; b.show(false); }
    const away = Math.hypot(pl.pos.x - b.pos.x, pl.pos.z - b.pos.z);
    this.ring(dt, time);
    this.captain.update(dt, time, this);
    if (!this.on) {
      // left behind, it goes back to the landing as soon as nobody can see it
      if (!this.home && away > 45) { this.idle += dt; if (this.idle > 1.5) this.moor(DOCK.s, DOCK.berth); }
      if (away > 150 && Math.abs(this.vs) + Math.abs(this.vo) < 0.02) return;
    }
    let push = 0, steer = 0, hard = false, down = false;
    if (this.on && input) {
      push = THREE.MathUtils.clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
      steer = THREE.MathUtils.clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
      hard = input.down('ShiftLeft') || input.down('ShiftRight');
      down = input.down('Space') || input.down('KeyC');
    }
    if (this.arrived) push = steer = 0;
    const pressing = b.work(dt, push, steer, hard);
    // (moored, or left somewhere, it stays where it is)
    if (this.on) for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 1 / 60) this.drift(Math.min(left, 1 / 60), push, steer, hard, pressing);
    b.dip(this.on && !this.arrived);
    this.float(time, dt, pressing);
    if (this.on) {
      this.duck(dt, down);
      b.stand(pl, b.effort * pressing, 0);
      const deep = this.r.half > 0 ? b.pos.y - this.ctx.world.terrainAt(b.pos.x, b.pos.z) : 1;
      b.punt(pressing, Math.max(0.35, deep), this.grab?.hand ?? null, this.low);
      this.pull(dt);
    }
    this.puffs.points.visible = this.on;
    if (this.on) { this.puffs.update(dt); this.puffs.setScale(this.ctx.viewHeight(), this.ctx.camera.fov); }
  }

  /** The current, the pole, the bends, the banks and the boulders. */
  private drift(dt: number, push: number, steer: number, hard: boolean, pressing: number): void {
    const R = this.ctx.world.river, r = R.at(this.s, this.r), b = this.body, homeward = smooth(HOMEWARD, STAGE.s - 2, this.s);
    // the water: quicker where it falls, slower along its edges
    const flow = (1.3 + 6.4 * Math.sqrt(Math.max(0, r.fall - 0.012))) * (1 - 0.35 * Math.min(1, (this.off / r.half) ** 2)), to = STAGE.s - this.s;
    const wave = 0.75 + 0.5 * pressing, rel = Math.atan2(Math.sin(b.yaw - Math.atan2(r.dx, r.dz)), Math.cos(b.yaw - Math.atan2(r.dx, r.dz)));      // (positive: bow to the left)
    let want = flow + push * (push > 0 ? (hard ? 2.3 : 1.4) : 0.85) * wave;
    if (homeward > 0) want = Math.min(want, 0.12 + Math.max(0, to) * 0.42);
    this.vs += (Math.max(this.arrived ? 0 : 0.12, want) - this.vs) * (1 - Math.exp(-dt * (want > this.vs ? 1.1 : 0.75)));
    // sideways: pushed off with the pole, carried where the bow points, and out of the bend by its own weight
    const side = steer * (hard ? 1.9 : 1.35) * wave - Math.sin(rel) * this.vs * 0.55 + r.turn * this.vs * this.vs * 0.42;
    this.vo += (side - this.vo) * (1 - Math.exp(-dt * 1.7));
    if (homeward > 0) this.vo += ((STAGE.berth - this.off) * 0.9 - this.vo) * homeward * (1 - Math.exp(-dt * 3));
    this.turn += (-steer * 0.62 * wave - rel * (0.55 + 0.9 * homeward) - this.turn) * (1 - Math.exp(-dt * 1.6));
    const near = Math.abs(rel) > 1.2 ? Math.sign(rel) * -0.8 : 0;                                  // never quite across the river
    b.yaw += (this.turn + near + r.turn * this.vs) * dt;
    this.s += this.vs * dt / Math.max(0.4, 1 - r.turn * -this.off); this.off += this.vo * dt;
    // boulders
    // (wedged between two of them it is worked loose: the bow comes round and they give way)
    const loose = 1 - 0.75 * smooth(2, 4, this.stuck);
    for (const [s, o, size] of ROCKS) if (Math.abs(s - this.s) < 5) this.meet(s, o, size * 0.82 * loose, rel);
    // the banks: gravel under the bamboo
    const room = Math.max(0.35, r.half - 0.35 - WIDE * Math.abs(Math.cos(rel)) - LONG * Math.abs(Math.sin(rel)));
    if (Math.abs(this.off) > room) {
      const sg = Math.sign(this.off), hit = this.vo * sg;
      this.off = sg * room;
      if (hit > 0) { this.vo = -sg * hit * 0.35; if (hit > 0.35) this.thud(hit, 'bank'); }
      this.vs *= Math.exp(-dt * 0.5);
      this.turn -= rel * dt;
    }
    // caught somewhere: the water works it loose
    if (this.s > this.mark + 0.5 || this.s < this.mark - 3 || this.arrived) { this.mark = this.s; this.stuck = 0; } else this.stuck += dt;
    if (this.stuck > 1.8) { this.vo -= this.off * dt * 1.2; this.turn = -rel * 1.4; }
    if (!this.arrived && to < 0.6) { this.arrived = true; this.land(); }
  }

  /** Against a boulder: the raft is a bar with rounded ends, the boulder is round. */
  private meet(s: number, o: number, size: number, rel: number): void {
    const ax = Math.cos(rel), ay = -Math.sin(rel), dx = s - this.s, dy = o - this.off, t = THREE.MathUtils.clamp(dx * ax + dy * ay, -LONG, LONG), nx = dx - ax * t, ny = dy - ay * t, d = Math.hypot(nx, ny) || 1e-4, over = size + WIDE - d;
    if (over <= 0) return;
    const ux = nx / d, uy = ny / d, hit = this.vs * ux + this.vo * uy;
    this.s -= ux * over; this.off -= uy * over;
    // dead on, it slips to the side that is open
    if (Math.abs(uy) < 0.25) this.vo += (o > 0 ? -1 : 1) * 0.5;
    if (hit <= 0) return;
    this.vs -= ux * hit * 1.35; this.vo -= uy * hit * 1.35;
    this.turn += THREE.MathUtils.clamp((ax * t * uy - ay * t * ux) * hit * 0.55, -1.3, 1.3);         // struck at one end it swings round
    if (hit > 0.3) this.thud(hit, 'rock');
  }

  private thud(hit: number, on: 'rock' | 'bank'): void {
    const p = this.body.pos, k = Math.min(1, hit / 3);
    this.knock = Math.max(this.knock, k);
    this.ctx.synth.clack(p.x, p.y, p.z, on === 'rock' ? 0.5 : 0.7, 0.3 + 0.6 * k);
    if (on === 'rock') this.ctx.synth.thunk(p.x, p.y, p.z, 0.25 + 0.6 * k);
    if (hit > 1) { this.ctx.audio.playAt('splash_small', p.x, p.y, p.z, 0.3 + 0.4 * k, 5, 40); this.spray(1.9, 7 + 9 * k, 0.9 + k); }
  }

  private rnd(): number { this.rng = (this.rng * 16807) % 2147483647; return this.rng / 2147483647; }

  /** Water thrown up under the bow (`at` metres ahead of the middle). */
  private spray(at: number, n: number, power: number): void {
    const b = this.body, fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    for (let i = 0; i < n; i++) {
      const q = this.rnd() * 2 - 1, x = b.pos.x + fx * at + fz * q * 0.8, z = b.pos.z + fz * at - fx * q * 0.8, go = 0.5 + this.rnd() * power;
      this.puffs.emit(x, b.pos.y + 0.02 - b.pitch * at, z, (fz * q * 1.1 + fx * 0.4) * go, 0.9 + this.rnd() * 1.6 * power, (-fx * q * 1.1 + fz * 0.4) * go, 0.14 + this.rnd() * 0.22, 0.7, 0.4 + this.rnd() * 0.35, 0.86, 0.95, 1, 0.6, 0.9, 6.5);
    }
  }

  /** It lies on the water with its whole length: over a step the bow goes down first. */
  private float(time: number, dt: number, pressing: number): void {
    const R = this.ctx.world.river, b = this.body, k = 1 - Math.exp(-dt * 9), p = R.beside(this.s, this.off), quick = Math.min(1, this.r.fall * 3.2) * (this.on ? 1 : 0);
    const level = (at: number): number => R.at(THREE.MathUtils.clamp(this.s + at, 0, R.length)).y, bow = level(1.7), stern = level(-1.7), mid = level(0);
    b.pos.x = p.x; b.pos.z = p.z;
    this.knock *= Math.exp(-dt * 5);
    const y = Math.max(mid, (bow + stern) / 2 - 0.05) + 0.012 * Math.sin(time * 1.1) + 0.05 * quick * Math.sin(time * 5.3) - (this.on ? 0.03 : 0), pitch = Math.atan2(stern - bow, 3.4), was = b.pitch;
    b.pos.y += (y - b.pos.y) * (Math.abs(y - b.pos.y) > 1 ? 1 : k);
    b.pitch += (pitch + 0.008 * Math.sin(time * 0.9) + 0.05 * quick * Math.sin(time * 6.1 + 1) - 0.012 * pressing * b.effort + 0.06 * this.knock * Math.sin(time * 31) - b.pitch) * k;
    b.roll += (0.01 * Math.sin(time * 0.7 + 1) + 0.045 * quick * Math.sin(time * 4.3) + this.turn * 0.05 + this.vo * 0.025 + 0.07 * this.knock * Math.sin(time * 27 + 1) - b.roll) * k;
    if (this.on && dt > 0) {
      // the bow digs in at the foot of a step
      const jolt = (was - b.pitch) / dt;
      if (jolt > 0.35 && was > 0.1 && this.vs > 1.6 && this.heave <= 0) { this.heave = 0.5; this.spray(2.2, 22, 1.5); this.ctx.audio.playAt('splash_mid', b.pos.x, b.pos.y, b.pos.z, 0.55, 6, 60); }
      if (this.r.fall > 0.09 && this.rnd() < dt * 34) this.spray(1.6 + this.rnd() * 0.8, 2, 0.8);
    }
    this.heave -= dt;
    b.show(this.on);
  }

  /** Down on the heels under the old trunk. Whoever does not see it coming gets a knock and goes down then. */
  private duck(dt: number, asked: boolean): void {
    const pl = this.ctx.player, to = TRUNK.s - this.s - STAND_Z, under = to < 0.75 && to > -0.8;
    if (under && this.low < 0.6 && !this.bumped) {
      this.bumped = true; this.vs *= 0.25; this.knock = 0.8;
      const p = pl.pos, hat = this.captain.knock(this.s, this.off); this.ctx.synth.thunk(p.x, p.y + 1.6, p.z, 0.9); this.ctx.notify(hat ? '哎呀，碰到头了！帽子掉进河里了' : '哎呀，碰到头了！下次记得蹲低');
    }
    if (!under && Math.abs(to) > 4) this.bumped = false;
    const low = asked || under;
    this.low += ((low ? 1 : 0) - this.low) * (1 - Math.exp(-dt * 9));
    if (this.arrived) this.low = 0;
    const want = low && !this.arrived ? 'crouch' : 'steer';
    if (pl.posing !== want) pl.poseSwap(want);
  }

  // ------------------------------------------------------------------ the bells
  /** A hand goes up to a ribbon that comes within reach. */
  private pull(dt: number): void {
    const b = this.body, pl = this.ctx.player, x = pl.pos.x, z = pl.pos.z;
    if (!this.grab && this.low < 0.3) for (const q of this.bells) {
      if (q.rung || Math.abs(q.s - this.s) > 3) continue;
      const dx = q.x - x, dz = q.z - z, ahead = dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw), left = dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw);
      if (ahead > -0.1 && ahead < 0.75 && Math.abs(left) < 0.95) { this.grab = { bell: q, hand: left > 0 ? 'L' : 'R', t: 0 }; break; }
    }
    const g = this.grab;
    if (!g) return;
    const was = g.t;
    g.t += dt;
    const w = smooth(0, 0.22, g.t) * (1 - smooth(0.5, 0.8, g.t));
    V.set(g.bell.x, Math.min(g.bell.y - 0.92, pl.pos.y + 1.95), g.bell.z);
    pl.character.reach(g.hand, V, { palm: true, weight: w, bend: OUT.set(g.hand === 'L' ? 0.8 : -0.8, -0.5, -0.2).applyQuaternion(b.mesh.quaternion) });
    if (was < 0.24 && g.t >= 0.24) this.strike(g.bell);
    if (g.t > 0.8) this.grab = null;
  }

  private strike(q: Bell): void {
    q.rung = true; q.speed += 4.2;
    const i = this.bells.indexOf(q), n = this.bells.filter((e) => e.rung).length;
    this.ctx.synth.ding(q.x, q.y - 0.5, q.z, NOTES[i], 0.8);
    for (const [k, t] of [[0, 0.02], [2, 0.09], [4, 0.17]] as const) this.ctx.synth.later(t, () => this.ctx.synth.tube(q.x, q.y - 0.5, q.z, NOTES[i] * [1, 1.125, 1.25, 1.5, 1.667][k] * 1.5, 0.6));
    if (n === this.bells.length) this.ctx.notify('七只竹铃，一只都没落下！');
  }

  private hang(i: number, time: number): void {
    const q = this.bells[i], air = 0.03 * Math.sin(time * 1.1 + i) + 0.015 * Math.sin(time * 2.7 + i * 2);
    M.compose(V.set(q.x, q.y, q.z), Q.setFromEuler(E.set(-q.swing + air, q.yaw, air * 0.8, 'YXZ')), ONE);
    for (const c of this.chimes) c.setMatrixAt(i, M);
  }

  private ring(dt: number, time: number): void {
    const cam = this.ctx.camera.position;
    let any = false;
    this.bells.forEach((q, i) => {
      if (Math.hypot(cam.x - q.x, cam.z - q.z) > 90) return;
      any = true;
      q.speed += (-9.5 * Math.sin(q.swing) - 0.5 * q.speed) * dt; q.swing += q.speed * dt;
      this.hang(i, time);
    });
    for (const c of this.chimes) { c.visible = any; if (any) c.instanceMatrix.needsUpdate = true; }
  }

  private land(): void {
    const n = this.bells.filter((q) => q.rung).length, s = this.ctx.store, first = s.add('river.trips') === 1, best = s.get('river.bells');
    if (n > best) s.set('river.bells', n);
    this.ctx.synth.clack(this.body.pos.x, this.body.pos.y, this.body.pos.z, 0.6, 0.5);
    this.ctx.notify(n === this.bells.length ? '到潮音渡了，七只竹铃全摇响了！' : n > 0 ? `到潮音渡了，一路摇响了 ${n} 只竹铃` : first ? '到潮音渡了，前面就是海' : '到潮音渡了');
  }
}
