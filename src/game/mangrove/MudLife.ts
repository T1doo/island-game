import * as THREE from 'three';
import { edge, FLAT, out, POND, room, YAW } from '../../world/mangrove/plan';
import { mulberry } from '../../world/West';
import { smooth, type PlayCtx, type Toy } from '../play/kit';

const CRABS = 18, SIZE = 1.75, CLAW = new THREE.Vector3(0.034, 0.036, 0.026);
/** How near one may come to a crab walking, how near if one moves slowly or stands, and what scares an egret. */
const SHY = 3.4, BOLD = 1.1, WARY = 8.5;
const A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), P = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), S = new THREE.Vector3();
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** `x`, `z`: its hole; `at`: how far it stands beside it, and which way; `up` 1 = out on the mud, 0 = down in the hole */
interface Crab { x: number; y: number; z: number; at: number; dir: number; goal: number; yaw: number; up: number; wait: number; beat: number; wave: number; size: number }
interface Egret { stand: THREE.Group; fly: THREE.Group; wings: [THREE.Object3D, THREE.Object3D]; perch: number; from: THREE.Vector3; to: THREE.Vector3; t: number; time: number; yaw: number; turn: number; peck: number; next: number }

/** Who lives in 红树湾: fiddler crabs that wave their big claw and are gone down their holes when somebody hurries by, and three egrets. */
export class MudLife implements Toy {
  readonly crabs: Crab[] = [];
  readonly egrets: Egret[] = [];
  private group = new THREE.Group();
  private bodies: THREE.InstancedMesh[]; private claws: THREE.InstancedMesh[];
  private perches: THREE.Vector3[] = [];
  private mid: [number, number];
  private greeted = 0; private greet = -1;
  private last = new THREE.Vector3(); private pace = 0;

  constructor(private ctx: PlayCtx) {
    const { world, models } = ctx, rnd = mulberry(77);
    for (let tries = 0; this.crabs.length < CRABS && tries < 900; tries++) {
      const u = FLAT.u0 + rnd() * (FLAT.u1 - FLAT.u0), w = FLAT.w0 + rnd() * (FLAT.w1 - FLAT.w0), [x, z] = out(u, w);
      if (edge(u, w) < 0.35 || world.terrainAt(x, z) > 0.75 || this.crabs.some((c) => Math.hypot(c.x - x, c.z - z) < 0.85)) continue;
      this.crabs.push({ x, y: world.terrainAt(x, z), z, at: 0.2, dir: rnd() * 6.28, goal: 0.2, yaw: YAW + (rnd() - 0.5) * 2, up: 1, wait: rnd() * 5, beat: rnd() * 6, wave: 0, size: SIZE * (0.75 + 0.4 * rnd()) });
    }
    const n = this.crabs.length, holes = models.spawnMany('crabHole', n);
    this.bodies = models.spawnMany('fiddler', n); this.claws = models.spawnMany('fiddlerClaw', n);
    this.crabs.forEach((c, i) => { M.compose(A.set(c.x, c.y, c.z), Q.setFromAxisAngle(S.set(0, 1, 0), i), B.setScalar(c.size * 0.8)); for (const h of holes) h.setMatrixAt(i, M); });
    for (const h of holes) h.castShadow = false;
    this.group.add(...holes, ...this.bodies, ...this.claws);
    ctx.group.add(this.group);
    const [mx, mz] = out((FLAT.u0 + FLAT.u1) / 2, (FLAT.w0 + FLAT.w1) / 2);
    this.mid = [mx, mz];

    // ankle deep at the edge of the water, with room for the wings
    // (the first three on the far bank of the pond, seen from the hide)
    for (let tries = 0; this.perches.length < 13 && tries < 9000; tries++) {
      const first = this.perches.length < 3, u = first ? POND.u + (rnd() - 0.5) * 18 : -58 + rnd() * 78, w = first ? POND.w + rnd() * 9 : -19 + rnd() * 32, [x, z] = out(u, w), y = world.terrainAt(x, z);
      if (y < -0.2 || y > -0.07 || Math.abs(edge(u, w)) > 1 || room(u, w) < 2 || world.blocked(x, z, 0.5, 0) || this.perches.some((p) => Math.hypot(p.x - x, p.z - z) < (first ? 4 : 8))) continue;
      this.perches.push(new THREE.Vector3(x, y, z));
    }
    for (let i = 0; i < 3; i++) {
      const stand = models.spawn('egret'), fly = models.spawn('egretFly'), wings = [models.spawn('egretWingL'), models.spawn('egretWingR')] as [THREE.Object3D, THREE.Object3D];
      wings[0].position.set(0.05, 0.045, 0.02); wings[1].position.set(-0.05, 0.045, 0.02);
      fly.add(...wings); fly.visible = false; fly.rotation.order = 'YXZ'; stand.rotation.order = 'YXZ';
      ctx.group.add(stand, fly);
      const p = this.perches[i];
      this.egrets.push({ stand, fly, wings, perch: i, from: p.clone(), to: p.clone(), t: 1, time: 1, yaw: i * 2, turn: i * 2, peck: -1, next: 2 + i * 1.7 });
    }
  }

  update(dt: number, time: number): void {
    const pl = this.ctx.player, cam = this.ctx.camera.position, far = Math.hypot(cam.x - this.mid[0], cam.z - this.mid[1]);
    this.pace += (Math.min(6, Math.hypot(pl.pos.x - this.last.x, pl.pos.z - this.last.z) / Math.max(dt, 1e-3)) - this.pace) * (1 - Math.exp(-dt * 6));
    this.last.copy(pl.pos);
    this.group.visible = far < 42;
    if (far < 42) this.mud(dt, time);
    for (const e of this.egrets) this.bird(e, dt, time);
  }

  private mud(dt: number, time: number): void {
    const { player: pl } = this.ctx, h = this.ctx.hour(), light = h > 5.6 && h < 19.2, e = pl.emote;
    // whoever waves to them is answered by all at once
    if (e && e.at > this.greeted && e.name === 'wave' && Math.hypot(pl.pos.x - this.mid[0], pl.pos.z - this.mid[1]) < 15) { this.greeted = e.at; this.greet = 0; }
    if (this.greet >= 0 && (this.greet += dt) > 5.2) this.greet = -1;
    this.crabs.forEach((c, i) => {
      const d = Math.hypot(c.x - pl.pos.x, c.z - pl.pos.z), scare = !light || d < BOLD || (d < SHY && this.pace > 1.1 && this.greet < 0);
      if (scare) { if (c.up === 1 && c.wait > -1 && light) this.ctx.audio.playAt('step_sand', c.x, c.y, c.z, 0.12, 2, 12, 1.9); c.wait = 2.2 + (i % 5) * 0.55; c.goal = 0; }
      else c.wait -= dt;
      const quick = scare ? 7 : 1.1;
      if (scare || c.wait > 0 && c.up < 0.99) {        // sideways home, and down
        c.at = Math.max(0, c.at - dt * 1.1);
        if (c.at < 0.03) c.up = Math.max(0, c.up - dt * quick);
      } else {
        c.up = Math.min(1, c.up + dt * 1.4);
        if (c.up === 1) {
          c.beat += dt;
          if (c.beat > 6 + (i * 37 % 50) / 10) { c.beat = 0; c.goal = 0.12 + ((i * 13 + Math.floor(time)) % 10) * 0.035; if (i % 3 === Math.floor(time) % 3) c.dir += 0.7; }
          c.at += Math.sign(c.goal - c.at) * Math.min(Math.abs(c.goal - c.at), dt * 0.22);
        }
      }
      const near = d < 9 ? Math.atan2(pl.pos.x - c.x, pl.pos.z - c.z) : c.yaw;
      if (this.greet >= 0 && this.greet < 1) c.yaw += wrap(near - c.yaw) * (1 - Math.exp(-dt * 6));
      // the big claw goes up and out, and is drawn in again: two or three times, then a rest
      const own = c.beat > 1 && c.beat < 4.1 ? Math.max(0, Math.sin((c.beat - 1) / 3.1 * Math.PI * 5)) : 0, all = this.greet > 0.9 && this.greet < 4.7 ? Math.max(0, Math.sin((this.greet - 0.9) / 3.8 * Math.PI * 7)) : 0;
      c.wave += ((this.greet >= 0 ? all : own) - c.wave) * (1 - Math.exp(-dt * 14));
      const moving = c.up === 1 && Math.abs(c.goal - c.at) > 0.004, side = c.dir, x = c.x + Math.sin(side) * c.at, z = c.z + Math.cos(side) * c.at;
      const y = (c.at > 0.05 ? this.ctx.world.terrainAt(x, z) : c.y) - (1 - c.up) * 0.16 + (moving ? 0.003 * Math.abs(Math.sin(time * 26)) : 0) + 0.01 * c.wave;
      Q.setFromEuler(E.set(-0.16 * c.wave, c.at > 0.02 && c.up === 1 && this.greet < 0 ? side + Math.PI / 2 : c.yaw, moving ? 0.05 * Math.sin(time * 26) : 0, 'YXZ'));
      const s = c.up > 0.02 ? c.size : 0;
      M.compose(A.set(x, y, z), Q, S.setScalar(s));
      for (const b of this.bodies) b.setMatrixAt(i, M);
      B.copy(CLAW).multiplyScalar(c.size).applyQuaternion(Q).add(A);
      Q.multiply(P.setFromEuler(E.set(0.12 - 1.15 * c.wave, 0.25 + 0.5 * c.wave, 0, 'YXZ')));
      M.compose(B, Q, S.setScalar(s));
      for (const b of this.claws) b.setMatrixAt(i, M);
    });
    for (const b of [...this.bodies, ...this.claws]) b.instanceMatrix.needsUpdate = true;
  }

  private bird(e: Egret, dt: number, time: number): void {
    const p = this.ctx.player.pos, cam = this.ctx.camera.position, h = this.ctx.hour(), awake = h > 5.5 && h < 19.5;
    if (e.t >= 1) {
      const seen = e.to.distanceToSquared(cam) < 170 * 170;
      e.stand.visible = seen; e.fly.visible = false;
      if (!seen) return;
      const d = Math.hypot(e.to.x - p.x, e.to.z - p.z);
      if (d < (awake ? WARY : 3.5)) { this.off(e); return; }
      e.next -= dt;
      if (e.next < 0 && awake) { if (Math.sin(time * 3.1 + e.perch) > 0) { e.peck = 0; } else e.turn = e.yaw + (Math.sin(time * 1.7) * 1.4); e.next = 2.5 + 4 * Math.abs(Math.sin(time * 0.7 + e.perch)); }
      e.yaw += wrap(e.turn - e.yaw) * (1 - Math.exp(-dt * 1.5));
      if (e.peck >= 0 && (e.peck += dt) > 1.5) e.peck = -1;
      // it leans, waits, and stabs at a fish
      const lean = e.peck < 0 ? 0 : 0.2 * smooth(0, 0.6, e.peck) + 0.34 * smooth(0.8, 0.9, e.peck) * (1 - smooth(0.98, 1.3, e.peck)) - 0.2 * smooth(1.05, 1.5, e.peck);
      e.stand.position.copy(e.to); e.stand.rotation.set(lean + 0.012 * Math.sin(time * 0.8 + e.perch), e.yaw, 0);
      return;
    }
    e.t = Math.min(1, e.t + dt / e.time);
    const t = e.t, s = smooth(0, 1, t) * 0.55 + t * 0.45, up = smooth(0, 0.22, t) * (1 - smooth(0.74, 1, t)), high = 9.2 * up + 0.42;
    A.lerpVectors(e.from, e.to, s); A.y += high;
    const land = smooth(0.86, 1, t), rise = 1 - smooth(0.1, 0.3, t), way = Math.atan2(e.to.x - e.from.x, e.to.z - e.from.z);
    e.yaw += wrap(way - e.yaw) * (1 - Math.exp(-dt * 7)); e.turn = e.yaw;
    e.fly.position.copy(A);
    e.fly.rotation.set(-0.5 * rise - 0.55 * land, e.yaw, 0.16 * Math.sin(time * 1.3) * (1 - land));
    // hard strokes on the way up, long glides on the way down
    const hard = Math.max(rise, land), glide = smooth(0.6, 0.72, t) * (1 - land), flap = Math.sin(time * (13 + 7 * hard)) * (0.55 + 0.35 * hard) * (1 - glide) + 0.12 + 0.12 * glide;
    e.wings[0].rotation.z = flap; e.wings[1].rotation.z = -flap;
    e.stand.visible = false; e.fly.visible = A.distanceToSquared(cam) < 260 * 260;
    if (e.t >= 1) { e.next = 2; e.peck = -1; if (Math.hypot(A.x - cam.x, A.z - cam.z) < 25) this.ctx.audio.playAt('splash_small', e.to.x, 0, e.to.z, 0.15, 3, 25, 1.4); }
  }

  /** Up and away to a place where nobody is. */
  private off(e: Egret): void {
    const p = this.ctx.player.pos, free = this.perches.map((_, i) => i).filter((i) => i !== e.perch && !this.egrets.some((o) => o.perch === i) && Math.hypot(this.perches[i].x - p.x, this.perches[i].z - p.z) > WARY + 9);
    if (!free.length) return;
    const to = free[Math.floor(Math.random() * free.length)];
    e.from.copy(e.to); e.to.copy(this.perches[to]); e.perch = to; e.t = 0; e.time = 2.4 + e.from.distanceTo(e.to) / 7.5;
    this.ctx.audio.playAt('flap', e.from.x, 0.6, e.from.z, 0.5, 4, 40);
  }
}
