import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from './kit';
import { Walkup } from './walkup';

/** The davit on the pier (`potDavit` in tools/blender/scenery_pots.py): its foot on the deck, the water on its +X side. */
export interface PotSpot { x: number; y: number; z: number }

// all in metres from the foot of the davit
const STAND = { x: -0.58, z: 0 }, KNEEL = { x: -0.86, z: 1.2 }, REST = new THREE.Vector3(-0.12, 0.1, 0.85), HANG = new THREE.Vector3(1.222, 1.02, 0), OVER = new THREE.Vector3(0.25, 1.5, 0.95);
const SHEAVE = 2.01, RING = 0.665, LINE = { x: -0.17, low: 1.08, high: 1.6 }, HOLDER = new THREE.Vector3(0, 0.53, 0.17), AFLOAT = { x: 2.35, z: 0.7 };
const TUB = { x: -0.12, y: 0.285, z: 1.56, r: 0.15 };
/** How far below the water the pot goes, how many crabs a pot and the tub hold, and the seconds until something is in it. */
const DEEP = 0.95, CATCH = 3, ROOM = 5, SOAK = 40;
/** seconds: lowering (hands on, swung out, down, buoy thrown, done) and hauling (buoy in, up, swung in, done) */
const DOWN = { grab: 0.4, out: 1.7, low: 5, toss: 5.35, end: 6.3 }, UP = { grab: 0.35, buoy: 1, top: 4.9, in: 6.1, end: 6.6 };
/** seconds: down on the knees, a crab from the pot to the tub, one over the edge (in the hands for the first `LIFT`, then through the air) */
const READY = 0.75, PASS = 1.6, OVERBOARD = 0.85, LIFT = 0.45, FLIGHT = 0.75;
/** how a fist sits on the upright rope: thumb up, knuckles to the sea and a little outwards */
const UPRIGHT = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(1, -0.35, 0).normalize(), KNUCKLES = { L: new THREE.Vector3(1, 0, -0.4).normalize(), R: new THREE.Vector3(1, 0, 0.4).normalize() };

type Work = { kind: 'down' | 'up' | 'sort' | 'free'; t: number; /** from the tub instead of the pot */ tub?: boolean; n: number };

/**
 * Catching crabs from the old pier: the pot is swung out and lowered by hand, a buoy marks it. When the buoy begins to
 * dance there is something in it. What comes up goes into the tub, where it can be watched, or back into the sea.
 */
export class CrabPots implements Toy {
  private at: PotSpot | null;
  private pot: THREE.Group; private buoy: THREE.Group; private rope: THREE.Group; private crabs: THREE.InstancedMesh[];
  private work: Work | null = null;
  private walk: Walkup;
  /** in the water, and for how many seconds */
  private set = false; private soak = 0;
  /** shell widths in centimetres: what sits in the pot, what is in the tub */
  private inPot: number[] = []; private inTub: number[] = [];
  private pull = 0; private sway = 0; private speed = 0; private dance = 0; private nextDance = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private to = new THREE.Vector3(); private p2 = new THREE.Vector3(); private grab = new THREE.Vector3(); /** the pot, from the foot of the davit */ private here = REST.clone();

  constructor(private ctx: PlayCtx, spots: PotSpot[]) {
    this.at = spots[0] ?? null;
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.pot = ctx.models.spawn('crabTrap'); this.buoy = ctx.models.spawn('potBuoy'); this.rope = ctx.models.spawn('potRope');
    this.crabs = this.at ? ctx.models.spawnMany('crab', CATCH + ROOM) : [];
    ctx.group.add(this.pot, this.buoy, this.rope, ...this.crabs);
    const st = ctx.store;
    for (let i = 0; i < ROOM; i++) { const cm = st.get(`tub.${i}`); if (cm) this.inTub.push(cm); }
    // it has been down there since the last visit
    if (st.get('pot.set')) { this.set = true; this.soak = SOAK * 4; }
  }

  private world(x: number, y: number, z: number, out = this.p): THREE.Vector3 { return out.set(this.at!.x + x, this.at!.y + y, this.at!.z + z); }

  offer(player: Player): Offer | null {
    const a = this.at;
    if (!a || this.work || this.walk.busy) return null;
    const x = player.pos.x - a.x, z = player.pos.z - a.z;
    if (x < -1.8 || x > 0.3 || z < -1.2 || z > 2.4 || Math.abs(player.pos.y - a.y) > 0.8) return null;
    if (this.inPot.length) return this.inTub.length + this.inPot.length <= ROOM ? { text: '把螃蟹放进水桶', act: () => this.start('sort') } : { text: '水桶装不下了，放回海里', act: () => this.start('free') };
    if (z > 1.15 && this.inTub.length) return { text: '把桶里的螃蟹放回海里', act: () => this.start('free', true) };
    if (!this.set) return { text: '把蟹笼放下海', act: () => this.start('down') };
    return { text: '拉绳收蟹笼', act: () => this.start('up'), hint: this.soak > SOAK ? '浮标在晃，笼子里好像有东西' : '浮标还很安静，可以再等一等' };
  }

  private start(kind: Work['kind'], tub = false): void {
    const pl = this.ctx.player, a = this.at!, yaw = Math.PI / 2, low = kind === 'sort' || kind === 'free', to = low ? KNEEL : STAND;
    this.walk.start({ x: a.x + to.x, z: a.z + to.z, yaw }, () => {
      pl.startPose(low ? 'kneel' : 'idle', { y: pl.pos.y, yaw, lock: low });
      this.ctx.face(yaw, low ? 0.4 : 0.16, low ? 0.7 : 0.5);
      this.work = { kind, t: 0, tub, n: tub ? this.inTub.length : this.inPot.length };
      this.pull = 0;
      if (kind === 'up') this.fill();
    });
  }

  /** What has found its way in, by the time it was down there. */
  private fill(): void {
    this.inPot = [];
    if (this.soak < SOAK) return;
    if (Math.random() < 0.1 && this.ctx.store.get('pot.crabs')) return;
    const n = 1 + (Math.random() < 0.55 ? 1 : 0) + (this.soak > SOAK * 3 && Math.random() < 0.6 ? 1 : 0);
    for (let i = 0; i < Math.min(n, CATCH); i++) this.inPot.push(Math.round(9 + 11 * Math.random() ** 1.7));
  }

  private keep(): void { for (let i = 0; i < ROOM; i++) this.ctx.store.set(`tub.${i}`, this.inTub[i] ?? 0); }

  /** The work is done, or left off in the middle: everything is where it belongs. */
  private finish(w: Work): void {
    const { store, notify, player: pl } = this.ctx;
    this.work = null;
    if (w.kind === 'down') { this.set = true; this.soak = 0; store.set('pot.set', 1); notify('蟹笼沉到海底了，浮标一晃就来收'); }
    else if (w.kind === 'up') {
      this.set = false; store.set('pot.set', 0);
      const n = this.inPot.length, best = Math.max(0, ...this.inPot), old = store.get('pot.best');
      if (!n) notify(this.soak < SOAK ? '太早了，笼子还是空的' : '笼子空空的，饵料倒是被吃光了');
      else {
        store.add('pot.crabs', n);
        if (best > old) store.set('pot.best', best);
        notify(`${n > 1 ? `捞上来 ${n} 只螃蟹，最大的` : '捞上来一只螃蟹，'}壳宽 ${best} 厘米${best > old && old ? '，新纪录！' : ''}`);
      }
    } else if (w.kind === 'sort') { this.inTub.push(...this.inPot); this.inPot = []; this.keep(); notify(`水桶里现在有 ${this.inTub.length} 只螃蟹`); }
    else {
      if (w.tub) { this.inTub = []; this.keep(); } else this.inPot = [];
      notify('螃蟹横着游回海底去了');
    }
    if (pl.posing === 'idle' || pl.posing === 'kneel') pl.endPose();
  }

  /** Hand over hand along the rope: `way` 1 while it is pulled down, -1 while it runs out. */
  private haul(way: number, weight: number): void {
    const c = this.ctx.player.character;
    for (const side of ['L', 'R'] as const) {
      const u = (((this.pull * way + (side === 'L' ? 0 : 0.5)) % 1) + 1) % 1, on = u < 0.62, k = on ? u / 0.62 : 1 - (u - 0.62) / 0.38;
      this.world(LINE.x - (on ? 0 : 0.09 * Math.sin((u - 0.62) / 0.38 * Math.PI)), LINE.high + (LINE.low - LINE.high) * k, side === 'L' ? -0.015 : 0.015);
      c.reach(side, this.p, { stick: UPRIGHT, knuckles: KNUCKLES[side], weight });
      c.fingers(side, on ? 1 : 0.35, weight);
    }
  }

  private splash(x: number, y: number, z: number, big: boolean): void { this.ctx.audio.playAt(big ? 'splash_mid' : 'splash_small', x, y, z, big ? 0.6 : 0.4, 5, 40); }

  update(dt: number, time: number): void {
    const a = this.at;
    this.walk.update(dt);
    if (!a) return;
    const { ctx } = this, cam = ctx.camera.position, near = Math.hypot(cam.x - a.x, cam.z - a.z) < 75;
    if (this.set) this.soak += dt;
    for (const o of [this.pot, this.buoy, this.rope, ...this.crabs]) o.visible = near;
    if (!near && !this.work) return;
    const w = this.work, pl = ctx.player, before = w?.t ?? 0;
    if (w) { w.t += dt; if (pl.posing !== (w.kind === 'sort' || w.kind === 'free' ? 'kneel' : 'idle')) this.finish(w); }
    const t = w?.t ?? 0, past = (at: number) => before < at && t >= at;
    const sea = Math.max(ctx.world.waterAt(a.x + HANG.x, a.z, time), -1e3) - a.y, floor = Math.max(sea - DEEP - 0.35, ctx.world.terrainAt(a.x + HANG.x, a.z) - a.y);

    // ---- where the pot is: on its rest, swinging out over the kerb, on its way down
    let out = this.set ? 1 : 0, drop = this.set ? 1 : 0, thrown = this.set ? 1 : 0;
    if (w?.kind === 'down' && this.work) { out = smooth(DOWN.grab, DOWN.out, t); drop = smooth(DOWN.out - 0.1, DOWN.low, t); thrown = THREE.MathUtils.clamp((t - DOWN.toss - 0.2) / 0.6, 0, 1); }
    if (w?.kind === 'up' && this.work) { thrown = 1 - THREE.MathUtils.clamp((t - UP.grab) / (UP.buoy - UP.grab), 0, 1); drop = 1 - smooth(UP.buoy, UP.top, t); out = 1 - smooth(UP.top - 0.1, UP.in, t); }
    const P = this.here, i = 1 - out, was = P.y;
    P.set(REST.x * i * i + 2 * OVER.x * i * out + HANG.x * out * out, REST.y * i * i + 2 * OVER.y * i * out + HANG.y * out * out, REST.z * i * i + 2 * OVER.z * i * out);
    P.y += (floor - HANG.y) * drop;
    // it swings a little on its rope
    if (w && out > 0.05 && out < 0.98) this.speed += dt * 1.6;
    this.speed += (-19 * this.sway - 1.1 * this.speed) * dt; this.sway += this.speed * dt;
    const free = smooth(0.02, 0.3, out) * (1 - smooth(0.6, 1, drop));
    const top = P.y + RING;
    this.pot.position.set(a.x + P.x, a.y + P.y, a.z + P.z);
    this.pot.rotation.set(0.35 * this.sway * free, Math.PI / 2 * (1 - out) + 0.25 * out * Math.sin(time * 0.7) * free, 0.5 * this.sway * free);
    this.rope.visible = near && out > 0.01;
    if (this.rope.visible) {
      this.world(HANG.x, SHEAVE, 0, this.rope.position);
      this.to.copy(this.pot.position); this.to.y = a.y + top;
      const l = this.to.sub(this.rope.position).length();
      this.rope.quaternion.setFromUnitVectors(this.p.set(0, -1, 0), this.to.divideScalar(l));
      this.rope.scale.set(1, l, 1);
    }
    if (w && this.work && (w.kind === 'down' || w.kind === 'up')) {
      const surf = sea - 0.1;
      if (was > surf !== P.y > surf) this.splash(a.x + HANG.x, a.y + sea, a.z, true);
      this.pull += dt * (w.kind === 'down' ? 1.15 : 1.05) * (w.kind === 'down' ? (t > DOWN.grab && t < DOWN.low ? 1 : 0) : t > UP.buoy && t < UP.in ? 1 : 0);
      if (Math.floor(this.pull * 2) !== Math.floor((this.pull - dt * 1.1) * 2) && t > 0.5) ctx.audio.playAt('creak', a.x, a.y + 1.8, a.z, 0.16, 2, 16);
      if (w.kind === 'down') this.haul(-1, smooth(0.05, DOWN.grab, t) * (1 - smooth(DOWN.low, DOWN.toss, t)));
      else this.haul(1, smooth(UP.buoy - 0.25, UP.buoy + 0.1, t) * (1 - smooth(UP.in, UP.end, t)));
      if (past(w.kind === 'down' ? DOWN.grab : UP.in)) ctx.audio.playAt('step_wood', a.x + REST.x, a.y, a.z + REST.z, 0.5, 2, 20);
    }

    // ---- the buoy: in its ring on the post, in the air, on the water
    {
      const bx = a.x + AFLOAT.x, bz = a.z + AFLOAT.z, wl = Math.max(ctx.world.waterAt(bx, bz, time), -1e3) - a.y, B = this.buoy.position;
      if (this.set && this.soak > SOAK && !w) {
        if (time > this.nextDance) { this.nextDance = time + 2.2 + Math.random() * 3; this.dance = 1; this.splash(bx, a.y + wl, bz, false); }
      }
      this.dance = Math.max(0, this.dance - dt * 0.8);
      const f = thrown, d = this.dance;
      B.set(a.x + HOLDER.x + (AFLOAT.x - HOLDER.x) * f, a.y + HOLDER.y + (wl - 0.03 - HOLDER.y) * f + 1.1 * 4 * f * (1 - f) * 0.5 - (f >= 1 ? 0.12 * d * Math.abs(Math.sin(d * 11)) : 0), a.z + HOLDER.z + (AFLOAT.z - HOLDER.z) * f);
      this.buoy.rotation.set(f >= 1 ? 0.1 * Math.sin(time * 1.1) + 0.28 * d * Math.sin(d * 17) : 0.9 * Math.sin(f * Math.PI), 0.4 * Math.sin(time * 0.23), f >= 1 ? 0.09 * Math.sin(time * 0.9 + 1) + 0.25 * d * Math.cos(d * 14) : -0.7 * Math.sin(f * Math.PI));
      if (w && this.work && (w.kind === 'down' || w.kind === 'up')) {
        const down = w.kind === 'down', weight = down ? smooth(DOWN.toss - 0.3, DOWN.toss + 0.1, t) * (1 - smooth(DOWN.toss + 0.4, DOWN.end - 0.1, t)) : smooth(UP.buoy - 0.35, UP.buoy - 0.08, t) * (1 - smooth(UP.buoy, UP.buoy + 0.2, t));
        // the right hand takes it by the staff, and follows it as far as an arm is long
        const k = Math.min(f, 0.14);
        if (weight > 0.01) pl.character.reach('R', this.world(HOLDER.x + (AFLOAT.x - HOLDER.x) * k, HOLDER.y + 0.42 + 0.9 * k, HOLDER.z + (AFLOAT.z - HOLDER.z) * k), { stick: UPRIGHT, knuckles: KNUCKLES.R, weight });
        if (past(down ? DOWN.toss + 0.8 : UP.grab)) this.splash(bx, a.y + wl, bz, false);
      }
    }

    // ---- the crabs
    if (w && this.work && (w.kind === 'sort' || w.kind === 'free')) this.carry(w, t, before, time);
    let n = 0;
    const put = (cm: number, x: number, y: number, z: number, yaw: number, tilt = 0, roll = 0) => {
      this.m.compose(this.world(x, y, z), this.q.setFromEuler(this.e.set(tilt, yaw, roll)), this.s.setScalar(cm / 16));
      for (const im of this.crabs) im.setMatrixAt(n, this.m);
      n++;
    };
    const flying = w && this.work && (w.kind === 'sort' || w.kind === 'free') ? w : null, step = flying?.kind === 'sort' ? PASS : OVERBOARD;
    const nest = (k: number, out: THREE.Vector3) => this.nest(k, time, out);
    for (let k = 0; k < CATCH + ROOM; k++) {
      const tub = k >= CATCH, j = tub ? k - CATCH : k, cm = (tub ? this.inTub : this.inPot)[j] ?? 0;
      if (tub) nest(j, this.to); else this.to.set(P.x - 0.14 + 0.14 * j, P.y + 0.05, P.z + (j - 1) * 0.13);
      let yaw = tub ? -(j * 2.51 + 0.5) + Math.PI / 2 + 0.5 * Math.sin(time * 0.4 + j * 3) : j * 2.2 + 0.35 * Math.sin(time * 1.9 + j), tilt = tub ? -0.3 : 0;
      let u = 0;
      if (cm && flying && !!flying.tub === tub) {
        const since = flying.t - READY - j * step;
        if (since > 0) {
          const near = smooth(0, 0.3, since);
          if (flying.kind === 'sort') { u = Math.min(1, since / step); nest(this.inTub.length + j, this.p2); this.held(flying, j, u, this.to, this.p2); }
          else { u = Math.min(1, since / (LIFT + FLIGHT)); this.held(flying, j, Math.min(1, since / LIFT), this.to, this.to); }
          const down = flying.kind === 'sort' ? smooth(0.85, 1, u) : 0;
          yaw = Math.PI / 2 + (yaw - Math.PI / 2) * (1 - near) - down * 0.4; tilt = -0.25 * near;
          const v = (since - LIFT) / FLIGHT;
          if (flying.kind === 'free' && v > 0) { const { x, y, z } = this.to; this.to.set(x + (1.9 + 0.2 * j - x) * v, y + (sea - 0.1 - y) * v + 0.9 * 4 * v * (1 - v), z); yaw += v * 5; tilt += v * 2.4; }
        }
      }
      if (cm && !(u >= 1 && flying?.kind === 'free')) put(cm, this.to.x, this.to.y, this.to.z, yaw, tilt);
    }
    const close = n > 0 && Math.hypot(cam.x - a.x, cam.z - a.z) < 45;
    for (const im of this.crabs) { im.visible = close; im.count = n; im.instanceMatrix.needsUpdate = true; }

    if (w && this.work && w.t > (w.kind === 'down' ? DOWN.end : w.kind === 'up' ? UP.end : READY + w.n * step + (w.kind === 'free' ? FLIGHT : 0.35))) this.finish(w);
  }

  /** The `k`-th place in the tub: whoever sits there shifts about a little. */
  private nest(k: number, time: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(TUB.x + TUB.r * Math.cos(k * 2.51 + 0.5 + 0.12 * Math.sin(time * 0.31 + k)), TUB.y + 0.012 * Math.sin(time * 0.9 + k * 2), TUB.z + TUB.r * Math.sin(k * 2.51 + 0.5 + 0.12 * Math.sin(time * 0.31 + k)));
  }

  /** Where the `j`-th crab is on its way through the hands: up out of `from`, over and down to `to`; over the edge it only goes up and forward. */
  private held(w: Work, j: number, u: number, from: THREE.Vector3, to: THREE.Vector3): void {
    const { x, y, z } = from, f = smooth(0.12, 0.88, u), up = Math.sin(Math.min(1, u) * Math.PI);
    if (w.kind === 'sort') from.set(x + (to.x - x) * f + 0.1 * up, y + (to.y - y) * f + 0.4 * smooth(0, 0.4, u) * (1 - smooth(0.6, 1, u)), z + (to.z - z) * f);
    else from.set(x + 0.2 * u * u, y + 0.5 * smooth(0, 1, u), z + (KNEEL.z - z) * 0.4 * u);
  }

  /** On the knees between pot and tub: a crab between both hands, taken by the sides of its shell where the claws do not reach. */
  private carry(w: Work, t: number, before: number, time: number): void {
    const c = this.ctx.player.character, a = this.at!, sort = w.kind === 'sort', step = sort ? PASS : OVERBOARD, end = READY + w.n * step;
    for (let k = 0; k < w.n; k++) {
      const go = READY + k * step, land = go + (sort ? step * 0.93 : LIFT + FLIGHT);
      if (before < go && t >= go) this.ctx.audio.playAt('rustle', a.x, a.y + 0.4, a.z + REST.z, 0.25, 2, 14);
      if (before < land && t >= land) this.splash(a.x + (sort ? TUB.x : 1.9), a.y, a.z + (sort ? TUB.z : 1), false);
    }
    // the hands are where the crab is; then they open and go back for the next one
    const j = Math.min(w.n - 1, Math.max(0, Math.floor((t - READY) / step))), u = Math.max(0, (t - READY - j * step) / (sort ? step : LIFT)), pot = this.here, H = this.grab;
    const spot = (k: number, out: THREE.Vector3) => { if (w.tub) this.nest(k, time, out); else out.set(pot.x - 0.14 + 0.14 * k, pot.y + 0.05, pot.z + (k - 1) * 0.13); return out; };
    spot(j, H); this.held(w, j, Math.min(1, u), H, this.nest(this.inTub.length + j, time, this.p2));
    const back = sort ? smooth(0.9, 1, u) : smooth(1.05, OVERBOARD / LIFT, u);
    if (back > 0 && j < w.n - 1) H.lerp(spot(j + 1, this.p2), back);
    const cm = (w.tub ? this.inTub : this.inPot)[j] ?? 12, open = 0.05 * Math.max(1 - smooth(0, 0.12, u), sort ? smooth(0.88, 0.95, u) : smooth(0.95, 1.1, u));
    const weight = smooth(0.25, READY - 0.1, t) * (1 - smooth(end, end + 0.35, t)), half = cm / 200 + 0.012 + open;
    for (const side of ['L', 'R'] as const) {
      c.reach(side, this.world(H.x - 0.03, Math.max(H.y + 0.015, 0.2), H.z + (side === 'L' ? -half : half)), { palm: true, stick: UPRIGHT, knuckles: AHEAD, weight });
      c.fingers(side, 0.35, weight);
    }
  }
}
