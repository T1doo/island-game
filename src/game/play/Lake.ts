import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { FALL, JETTY, LAKE_CENTRE, LAKE_LEVEL, RAFT, SLIDE, lakeEdge } from '../../world/Lake';
import type { Offer } from '../Interact';
import { mulberry, type PlayCtx, type Toy } from './kit';
import { Raft } from './Raft';
import { Walkup } from './walkup';
import { LAKE_SLIDE } from '../../world/slides';
import { WaterSlide } from './WaterSlide';

/** What grows in the water; `r` is the reach of the leaf, for keeping apart and for being pushed. */
const PLANTS = [
  { asset: 'lotusPadA', r: 0.46, n: 34 }, { asset: 'lotusPadB', r: 0.4, n: 30 }, { asset: 'lotusPadC', r: 0.34, n: 26 },
  { asset: 'lotusLeafA', r: 0.3, n: 16 }, { asset: 'lotusLeafB', r: 0.3, n: 14 },
  { asset: 'lotusPink', r: 0.2, n: 18 }, { asset: 'lotusWhite', r: 0.2, n: 11 }, { asset: 'lotusBud', r: 0.12, n: 12 },
] as const;
const PADS = 3, FROGS = 7, LANTERNS = 24, FAR = 230, NEAR = 75;

/** One plant: where it is rooted, how far it is pushed aside, how fast it moves. */
interface Plant { kind: number; id: number; x: number; z: number; yaw: number; size: number; ox: number; oz: number; vx: number; vz: number; dip: number; seed: number }
interface Frog { x: number; y: number; z: number; yaw: number; on: Plant | null; to: Plant | null; fx: number; fy: number; fz: number; t: number; hop: number; wait: number; size: number }
interface Light { x: number; z: number; vx: number; vz: number; yaw: number; size: number; age: number; going: boolean; seed: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), H = new THREE.Vector3(), HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

/** The lotus field, its frogs, and the paper lotus lanterns that can be set afloat from the jetty. */
class LotusField implements Toy {
  private plants: Plant[] = []; private frogs: Frog[] = []; private lights: Light[] = [];
  private kinds: THREE.InstancedMesh[][]; private frogMesh: THREE.InstancedMesh[]; private lightMesh: THREE.InstancedMesh[];
  private rnd = mulberry(8080); private group = new THREE.Group();
  /** seconds into kneeling down with a lantern, or -1 */
  private kneel = -1; private walk: Walkup; private croak = 6; private idle = 0;

  constructor(private ctx: PlayCtx, private raft: Raft) {
    this.plantOut();
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.kinds = PLANTS.map((k, i) => ctx.models.spawnMany(k.asset, Math.max(1, this.plants.filter((p) => p.kind === i).length)));
    this.frogMesh = ctx.models.spawnMany('frog', FROGS); this.lightMesh = ctx.models.spawnMany('lotusLantern', LANTERNS);
    for (const m of [...this.kinds.flat(), ...this.frogMesh, ...this.lightMesh]) this.group.add(m);
    for (const m of this.frogMesh) m.castShadow = false;
    ctx.group.add(this.group);
    const pads = this.plants.filter((p) => p.kind < PADS);
    for (let i = 0; i < FROGS; i++) {
      const on = pads[Math.floor((i + 0.5) / FROGS * pads.length)];
      this.frogs.push({ x: on.x, y: LAKE_LEVEL, z: on.z, yaw: this.rnd() * 6.28, on, to: null, fx: 0, fy: 0, fz: 0, t: 0, hop: 0, wait: 2 + this.rnd() * 12, size: 0.95 + this.rnd() * 0.5 });
    }
    // three lanterns somebody has set out already
    for (const [x, z] of [[-181.5, -88.5], [-193.5, -86.5], [-186.5, -93]]) this.lights.push(this.light(x, z));
    this.draw(0, true);
  }

  private light(x: number, z: number): Light { return { x, z, vx: 0, vz: 0, yaw: this.rnd() * 6.28, size: 1, age: 0, going: false, seed: this.rnd() * 50 }; }

  /** Drifts of pads in the shallows, stems with leaves and flowers among them; clear water where the raft leaves and the slide ends. */
  private plantOut(): void {
    const w = this.ctx.world, rnd = this.rnd, end = SLIDE[SLIDE.length - 1];
    const heart = [[-175.5, -98.5, 6.5], [-171.5, -88, 5], [-198.5, -79.5, 5], [-184, -102.5, 5], [-177, -78, 4]];
    PLANTS.forEach((k, kind) => {
      let id = 0;
      for (let tries = 0; tries < 900 && id < k.n; tries++) {
        const [hx, hz, hr] = heart[Math.floor(rnd() ** 1.3 * heart.length)], a = rnd() * 6.283, d = hr * Math.sqrt(rnd()), x = hx + Math.cos(a) * d, z = hz + Math.sin(a) * d;
        const depth = LAKE_LEVEL - w.terrainAt(x, z), size = 0.85 + rnd() * 0.4;
        if (lakeEdge(x, z) > -0.7 || depth < 0.25 || depth > 2.6) continue;
        if (Math.hypot(x - FALL.x - 3, z - FALL.z - 1.2) < 6 || (Math.abs(x - end[0]) < 3 && z > end[2] - 5 && z < end[2] + 7)) continue;
        if (x > JETTY.pad.minX - 1 && x < JETTY.pad.maxX + 1 && z > JETTY.pad.minZ - 2) continue;
        if (Math.abs(x - RAFT.x) < 1.9 && Math.abs(z - RAFT.z) < 6) continue;
        const r = k.r * size;
        if (this.plants.some((p) => Math.hypot(p.x - x, p.z - z) < (PLANTS[p.kind].r * p.size + r) * (kind < PADS && p.kind < PADS ? 1.02 : 0.8))) continue;
        this.plants.push({ kind, id: id++, x, z, yaw: rnd() * 6.283, size, ox: 0, oz: 0, vx: 0, vz: 0, dip: 0, seed: rnd() * 40 });
      }
    });
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.kneel >= 0 || this.walk.busy || Math.hypot(p.x - JETTY.x + 0.9, p.z - JETTY.pad.minZ - 0.6) > 1.5 || Math.abs(p.y - JETTY.deck) > 0.6) return null;
    return { text: '放一盏荷花灯', act: () => this.setOut() };
  }

  private setOut(): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    this.walk.start({ x: JETTY.x - 0.35, z: JETTY.pad.minZ + 0.42, yaw: Math.PI, y: JETTY.deck }, () => { pl.startPose('kneel', { y: JETTY.deck, yaw: Math.PI, lock: true }); this.kneel = 0; });
    const live = this.lights.filter((l) => !l.going);
    if (live.length >= LANTERNS - 3) live[0].going = true;
    if (this.lights.length >= LANTERNS) this.lights.shift();
    this.ctx.face(Math.PI);
  }

  update(dt: number, time: number, input: Input | null): void {
    const cam = this.ctx.camera.position, far = Math.hypot(cam.x - LAKE_CENTRE.x, cam.z - LAKE_CENTRE.z);
    this.group.visible = far < FAR;
    this.walk.update(dt);
    if (this.kneel >= 0) this.kneeling(dt);
    // from afar the field stands still: a few updates a second are plenty
    this.idle += dt;
    if (far > FAR || (far > NEAR && this.idle < 0.25)) return;
    const step = Math.min(0.1, this.idle); this.idle = 0;
    this.stir(step); this.drift(step, time); this.hop(step, input !== null);
    this.draw(time, false);
  }

  /** Where the lanterns shine, for the glow round them. */
  shine(add: (x: number, y: number, z: number, strength: number) => void): void { if (this.group.visible) for (const l of this.lights) add(l.x, LAKE_LEVEL + 0.13, l.z, Math.max(0, l.size)); }

  private kneeling(dt: number): void {
    const pl = this.ctx.player;
    if (pl.state !== 'pose') { this.kneel = -1; return; }
    const was = this.kneel; this.kneel += dt;
    const t = this.kneel, down = THREE.MathUtils.smoothstep(t, 0.7, 1.9);
    // carried in both hands from the lap down to the water
    P.set(pl.pos.x, THREE.MathUtils.lerp(JETTY.deck + 0.62, LAKE_LEVEL, down), THREE.MathUtils.lerp(pl.pos.z - 0.42, JETTY.pad.minZ - 0.34, down));
    if (t < 2.05) for (const s of [1, -1] as const) pl.character.reach(s > 0 ? 'L' : 'R', H.set(P.x - s * 0.15, P.y + 0.05, P.z), { palm: true, weight: Math.min(1, t * 4) * (1 - THREE.MathUtils.smoothstep(t, 1.85, 2.05)) });
    if (was < 1.9 && t >= 1.9) {
      const l = this.light(P.x, P.z);
      l.vz = -0.35; l.vx = (this.rnd() - 0.5) * 0.12;
      this.lights.push(l);
      this.ctx.audio.playAt('splash_small', P.x, P.y, P.z, 0.16, 3, 20);
      const n = this.ctx.store.add('lotusLights');
      this.ctx.notify(n === 1 ? '荷花灯漂远了，许个愿吧' : `荷花灯漂远了，这是你放的第 ${n} 盏`);
    }
    if (t > 2.7) { this.kneel = -1; pl.endPose(pl.pos.x, pl.pos.z, JETTY.deck); }
  }

  /** What moves through the water shoves the plants aside; their stems pull them back. */
  private stir(dt: number): void {
    const pl = this.ctx.player, wade = pl.pos.y < LAKE_LEVEL + 0.1 && lakeEdge(pl.pos.x, pl.pos.z) < 0, r = this.raft, s = Math.sin(r.yaw), c = Math.cos(r.yaw);
    for (const p of this.plants) {
      const reach = PLANTS[p.kind].r * p.size, stalk = p.kind >= PADS;
      let x = p.x + p.ox, z = p.z + p.oz;
      p.vx += (-p.ox * 1.6 - p.vx * 1.5) * dt; p.vz += (-p.oz * 1.6 - p.vz * 1.5) * dt;
      p.ox += p.vx * dt; p.oz += p.vz * dt;
      p.dip *= Math.exp(-dt * 3);
      x = p.x + p.ox; z = p.z + p.oz;
      const dx = x - r.pos.x, dz = z - r.pos.z;
      if (Math.abs(dx) < 4 && Math.abs(dz) < 4) {
        const a = dx * c - dz * s, b = dx * s + dz * c, ha = 0.82 + reach * 0.9, hb = 2.28 + reach * 0.9;
        if (Math.abs(a) < ha && Math.abs(b) < hb) {           // out by the nearer side of the raft
          const na = Math.sign(a || 1) * ha, byEnd = hb - Math.abs(b) < ha - Math.abs(a), pa = byEnd ? a : na, pb = byEnd ? Math.sign(b) * hb : b;
          const mx = pa * c + pb * s, mz = -pa * s + pb * c, k = Math.min(1, dt * 14);
          p.ox += (r.pos.x + mx - x) * k; p.oz += (r.pos.z + mz - z) * k; p.vx *= 0.8; p.vz *= 0.8;
        }
      }
      if (wade) {
        const ex = p.x + p.ox - pl.pos.x, ez = p.z + p.oz - pl.pos.z, e = Math.hypot(ex, ez) || 1e-3, gap = (stalk ? 0.3 : 0.24) + reach * 0.95;
        if (e < gap) { const k = Math.min(1, dt * 12) * (gap - e) / e; p.ox += ex * k; p.oz += ez * k; p.dip = Math.min(1, p.dip + dt * 2); }
      }
    }
  }

  /** The lanterns go round the lake on the water the fall sets moving, keeping clear of banks, jetty, raft and each other. */
  private drift(dt: number, time: number): void {
    const L = this.lights;
    for (let i = L.length - 1; i >= 0; i--) {
      const l = L[i], dx = l.x - LAKE_CENTRE.x, dz = l.z - LAKE_CENTRE.z, d = Math.hypot(dx, dz) || 1, r = this.raft.pos;
      l.age += dt;
      if (l.going) { l.size -= dt / 3; if (l.size <= 0) { L.splice(i, 1); continue; } }
      let ax = -dz / d * 0.09 + 0.05 * Math.sin(time * 0.13 + l.seed), az = dx / d * 0.09 + 0.05 * Math.cos(time * 0.11 + l.seed * 2);
      const e = lakeEdge(l.x, l.z);
      if (e > -3) { ax -= dx / d * (e + 3) * 0.12; az -= dz / d * (e + 3) * 0.12; }
      const push = (x: number, z: number, reach: number, k: number) => { const px = l.x - x, pz = l.z - z, q = Math.hypot(px, pz) || 1e-3; if (q < reach) { ax += px / q * (reach - q) * k; az += pz / q * (reach - q) * k; } };
      push(JETTY.x, JETTY.pad.maxZ, 4.6, 0.25); push(r.x, r.z, 2.4, 1.6); push(FALL.x + 2.5, FALL.z + 1, 6, 0.2);
      for (const o of L) if (o !== l) push(o.x, o.z, 0.6, 0.8);
      l.vx += (ax - l.vx) * Math.min(1, dt * 1.2); l.vz += (az - l.vz) * Math.min(1, dt * 1.2);
      l.x += l.vx * dt; l.z += l.vz * dt; l.yaw += 0.12 * Math.sin(l.seed) * dt;
    }
  }

  private hop(dt: number, live: boolean): void {
    const pl = this.ctx.player, hour = this.ctx.hour(), dusk = hour > 17.5 || hour < 6.5;
    for (const f of this.frogs) {
      if (f.hop > 0) {
        f.t += dt / f.hop;
        const to = f.to, tx = to ? to.x + to.ox : f.fx + Math.sin(f.yaw) * 0.7, tz = to ? to.z + to.oz : f.fz + Math.cos(f.yaw) * 0.7, u = Math.min(1, f.t), d = Math.hypot(tx - f.fx, tz - f.fz);
        f.x = f.fx + (tx - f.fx) * u; f.z = f.fz + (tz - f.fz) * u; f.y = LAKE_LEVEL + 0.02 + 4 * u * (1 - u) * (0.16 + d * 0.2) - (to ? 0 : u * u * 0.3);
        if (f.t >= 1) {
          f.hop = 0; f.on = to; f.to = null;
          if (to) { to.dip = 0.8; f.wait = 3 + this.rnd() * 14; }
          else { f.wait = 9 + this.rnd() * 10; if (live) this.ctx.audio.playAt('splash_small', f.x, LAKE_LEVEL, f.z, 0.14, 3, 22); }
        }
        continue;
      }
      f.wait -= dt;
      const near = pl.pos.y < LAKE_LEVEL + 2.5 ? Math.hypot(f.x - pl.pos.x, f.z - pl.pos.z) : 9;
      if (f.on) {
        const p = f.on; f.x = p.x + p.ox; f.z = p.z + p.oz; f.y = LAKE_LEVEL + 0.02 - p.dip * 0.025;
        if (f.wait < 0 || near < 1.7) {
          // the next pad: within a jump, free, and away from whoever comes
          let best: Plant | null = null, score = -1e9;
          for (const q of this.plants) {
            if (q.kind >= PADS || q === p) continue;
            const x = q.x + q.ox, z = q.z + q.oz, d = Math.hypot(x - f.x, z - f.z);
            if (d > 2.2 || this.frogs.some((o) => o.on === q || o.to === q)) continue;
            const v = (near < 4 ? Math.hypot(x - pl.pos.x, z - pl.pos.z) * 2 : 0) + this.rnd() * 2;
            if (v > score) { score = v; best = q; }
          }
          if (near < 1.7 && (!best || this.rnd() < 0.35)) best = null; else if (!best) { f.wait = 6; continue; }
          f.fx = f.x; f.fy = f.y; f.fz = f.z; f.to = best; f.t = 0; p.dip = 0.6;
          f.yaw = best ? Math.atan2(best.x + best.ox - f.x, best.z + best.oz - f.z) : Math.atan2(f.x - pl.pos.x, f.z - pl.pos.z);
          f.hop = 0.3 + (best ? 0.09 * Math.hypot(best.x - f.x, best.z - f.z) : 0.05); f.on = null;
        }
      } else if (f.wait < 0) {          // climbs out again somewhere quiet
        const q = this.plants[Math.floor(this.rnd() * this.plants.length)];
        if (q.kind < PADS && Math.hypot(q.x - pl.pos.x, q.z - pl.pos.z) > 5 && !this.frogs.some((o) => o.on === q)) { f.on = q; f.yaw = this.rnd() * 6.28; f.wait = 6 + this.rnd() * 12; }
      }
    }
    this.croak -= dt;
    if (this.croak < 0 && live) {
      this.croak = (dusk ? 2.5 : 9) + this.rnd() * (dusk ? 5 : 16);
      const f = this.frogs[Math.floor(this.rnd() * FROGS)];
      if (f.on) this.ctx.synth.croak(f.x, f.y, f.z, 0.85 + 0.3 * (f.size - 0.95));
    }
  }

  private draw(time: number, bounds: boolean): void {
    for (const p of this.plants) {
      const stalk = p.kind >= PADS, sway = stalk ? 0.035 * Math.sin(time * 0.9 + p.seed) : 0;
      Q.setFromEuler(E.set(sway + p.oz * (stalk ? 0.25 : 0) + 0.012 * Math.sin(time * 1.3 + p.seed), p.yaw, sway * 0.6 - p.ox * (stalk ? 0.25 : 0), 'XZY'));
      M.compose(P.set(p.x + p.ox, LAKE_LEVEL + 0.012 + p.id % 5 * 0.0025 + 0.006 * Math.sin(time * 1.1 + p.seed) - p.dip * 0.025, p.z + p.oz), Q, S.setScalar(p.size));
      for (const m of this.kinds[p.kind]) m.setMatrixAt(p.id, M);
    }
    this.frogs.forEach((f, i) => {
      const under = !f.on && f.hop <= 0;
      if (under) M.copy(HIDE);
      else {
        const stretch = f.hop > 0 ? 1 + 0.35 * Math.sin(Math.min(1, f.t) * Math.PI) : 1 + 0.02 * Math.sin(time * 7 + i);
        Q.setFromEuler(E.set(f.hop > 0 ? (f.t - 0.5) * 0.9 : 0, f.yaw, 0, 'YXZ'));
        M.compose(P.set(f.x, f.y, f.z), Q, S.set(f.size / Math.sqrt(stretch), f.size / Math.sqrt(stretch), f.size * stretch));
      }
      for (const m of this.frogMesh) m.setMatrixAt(i, M);
    });
    const carried = this.kneel >= 0.12 && this.kneel < 1.9;
    for (let i = 0; i < LANTERNS; i++) {
      const l = this.lights[i];
      if (l) M.compose(P.set(l.x, LAKE_LEVEL + 0.008 * Math.sin(time * 1.4 + l.seed), l.z), Q.setFromEuler(E.set(0.03 * Math.sin(time * 1.1 + l.seed), l.yaw, 0.03 * Math.cos(time * 0.9 + l.seed))), S.setScalar(Math.max(0.001, l.size)));
      else if (carried && i === this.lights.length) {
        const down = THREE.MathUtils.smoothstep(this.kneel, 0.7, 1.9), pl = this.ctx.player.pos;
        M.compose(P.set(pl.x, THREE.MathUtils.lerp(JETTY.deck + 0.62, LAKE_LEVEL, down), THREE.MathUtils.lerp(pl.z - 0.42, JETTY.pad.minZ - 0.34, down)), Q.identity(), S.setScalar(1));
      } else M.copy(HIDE);
      for (const m of this.lightMesh) m.setMatrixAt(i, M);
    }
    for (const m of [...this.kinds.flat(), ...this.frogMesh, ...this.lightMesh]) {
      m.instanceMatrix.needsUpdate = true;
      if (bounds) { m.boundingSphere = new THREE.Sphere(new THREE.Vector3(LAKE_CENTRE.x, LAKE_LEVEL, LAKE_CENTRE.z), 24); m.frustumCulled = true; }
    }
  }
}

/** Everything to do at 林中湖. */
export class Lake implements Toy {
  readonly raft: Raft; readonly slide: WaterSlide; readonly lotus: LotusField;
  private toys: Toy[];

  constructor(ctx: PlayCtx) {
    this.raft = new Raft(ctx, RAFT); this.slide = new WaterSlide(ctx, LAKE_SLIDE); this.lotus = new LotusField(ctx, this.raft);
    this.toys = [this.raft, this.slide, this.lotus];
  }

  get ride(): string { return this.raft.busy ? 'raft' : this.slide.busy ? 'slide' : ''; }

  offer(player: Player, time: number): Offer | null {
    if (Math.abs(player.pos.x - LAKE_CENTRE.x) > 40 || Math.abs(player.pos.z - LAKE_CENTRE.z) > 40) return null;
    for (const t of this.toys) { const o = t.offer?.(player, time); if (o) return o; }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { for (const t of this.toys) t.overlay?.(offer, hint); }

  update(dt: number, time: number, input: Input | null): void { for (const t of this.toys) t.update(dt, time, input); }
}
