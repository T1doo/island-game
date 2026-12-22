import * as THREE from 'three';
import { GLSL_COMMON, G } from '../render/globals';
import type { World } from '../world/World';
import { WAVES_GLSL } from '../world/waves';
import { DOLPHIN, dolphin, dolphinSkin } from './dolphinModel';
import { hash2 } from './noise';
import { SKIN_GAIN } from './skins';
import { Marks, Spray } from './whaleWater';

const clamp = THREE.MathUtils.clamp, TAU = Math.PI * 2;
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The boat somebody is on, as those who ride its bow wave see it. */
export interface Bow {
  x: number; z: number; yaw: number; speed: number;
  /** from its middle to the stem, and half its width at the waterline */
  stem: number; beam: number;
  /** the speed at which it makes a wave worth riding */
  go: number;
  /** how many come, how high they leap, how far to the side they keep */
  many: number; high: number; wide: number;
  /** how far in front of the stem, so that those on board see them */
  lead: number;
  /** where the fourth and fifth swim: in front of the stem and to the side */
  flank?: [number, number];
  /** a bigger ship is seen from farther off, and has bigger company */
  size?: number;
}

export interface BowHost {
  boat: () => Bow | null;
  camera: THREE.Camera;
  known: () => boolean; seen: () => void;
  sound: (what: 'splash' | 'breath' | 'chirp', x: number, y: number, z: number, strength: number) => void;
}

type Way = 'run' | 'breathe' | 'dip' | 'up' | 'air' | 'in';
interface One {
  /** place in front of the stem and to its left, and the speed there */
  a: number; b: number; va: number; vb: number; ta: number; tb: number;
  /** height of the middle of the body over the sea around it */
  h: number; vh: number; sea: number;
  way: Way; t: number; breath: number; wait: number; high: number; twist: number; side: number; hop: number;
  pitch: number; yaw: number; roll: number; bend: number; curve: number; phase: number; amp: number; foam: number; size: number;
}

const CAP = 5, PULL = 8.6;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3();

/**
 * Dolphins that ride the bow wave of a fast boat in open water. Nothing announces them. The first meeting comes
 * easily and is lively, so that nobody misses it; it counts only once leaps were in the picture. Fins come in from the side, they
 * settle in front of the stem, change places, leap together, and drop away when the boat slows down.
 */
export class BowRiders {
  readonly group = new THREE.Group();
  private mesh: THREE.InstancedMesh;
  private inst: THREE.InstancedBufferAttribute;
  private spray = new Spray(900, true);
  private marks: Marks;
  private pod: One[] = Array.from({ length: CAP }, () => ({ a: 0, b: 0, va: 0, vb: 0, ta: 0, tb: 0, h: -3, vh: 0, sea: 0, way: 'run', t: 0, breath: 3, wait: 0, high: 1, twist: 0, side: 1, hop: 0, pitch: 0, yaw: 0, roll: 0, bend: 0, curve: 0, phase: 0, amp: 0.1, foam: 0, size: 1 }));
  private n = 0;
  private stage: 'away' | 'join' | 'ride' | 'leave' = 'away';
  /** seconds in this stage; at full speed; until they may come again; since the boat was last fast enough */
  private t = 0; private held = 0; private rest = 0; private slack = 0; private total = 0;
  private look = 0; private open = false; private show = 0; private shows = 0; private solo = 0; private place = 0;
  /** the stem, moving on by itself once they have let go of it */
  private ox = 0; private oz = 0; private yaw = 0; private speed = 0;
  private bow: Bow | null = null;
  private seed = 1;
  /** not met yet; leaps that were in the picture this time */
  private first = true; private caught = 0;

  constructor(private world: World, foam: THREE.Texture, private host: BowHost) {
    const g = dolphin(); this.inst = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); this.inst.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aInst', this.inst);
    this.mesh = new THREE.InstancedMesh(g, this.material(), CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10.5; this.mesh.name = 'bow-riders'; this.mesh.count = 0;
    this.marks = new Marks(280, foam, 3.2);
    this.group.add(this.mesh, this.marks.mesh, this.spray.mesh);
    this.group.visible = false;
  }

  get about(): boolean { return this.stage !== 'away'; }
  /** for tests */
  get at(): { stage: string; t: number; held: number; pod: { x: number; y: number; z: number; way: string }[] } {
    return { stage: this.stage, t: this.t, held: this.held, pod: this.pod.slice(0, this.n).map((d) => { const p = this.point(d, new THREE.Vector3()); return { x: p.x, y: p.y, z: p.z, way: d.way }; }) };
  }

  private rnd(): number { return hash2(this.seed++, 31, 9); }
  private point(d: One, out: THREE.Vector3): THREE.Vector3 { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return out.set(this.ox + s * d.a + c * d.b, d.sea + d.h, this.oz + c * d.a - s * d.b); }

  /** Deep, open water around the boat and ahead of it. */
  private isOpen(b: Bow): boolean {
    const easy = this.first || this.stage !== 'away', floor = this.stage !== 'away' ? -2.8 : easy ? -3.4 : -5.5, far = easy ? 1.2 : 2.4, reach = easy ? 6 : 12;
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw), w = this.world;
    for (const [f, l] of [[0, 0], [b.stem + reach, 7], [b.stem + reach, -7], [b.stem + reach + b.speed * far * 0.5, 0], [b.stem + reach + b.speed * far, 0]]) if (w.surfaceTerrainAt(b.x + s * f + c * l, b.z + c * f - s * l) > floor) return false;
    return true;
  }

  update(dt: number, time: number): void {
    if (dt <= 0) return;
    const b = this.host.boat();
    if ((this.look -= dt) <= 0) { this.look = 0.4; this.open = !!b && b.speed > b.go * 0.4 && this.isOpen(b); }
    const light = G.uDay.value > 0.2;
    if (this.stage === 'away') {
      this.rest -= dt;
      if (this.group.visible && (this.t += dt) > 7) this.group.visible = false;                        // the last foam is gone
      this.first = !this.host.known();
      // a short turn or a wave only holds the clock up a little
      if (!b || !this.open || b.speed < b.go * (this.first ? 0.6 : 0.85) || !light) { this.held = Math.max(0, this.held - dt * 0.4); return; }
      if ((this.held += dt) < (this.first ? 3 : 7) || this.rest > 0) return;
      this.held = 0;
      if (!this.first && Math.random() > 0.55) { this.rest = 40; return; }
      this.come(b);
    }
    this.t += dt; this.total += dt;
    const fast = !!b && this.open && b.speed > b.go * 0.5;
    this.slack = fast ? 0 : this.slack + dt;
    if (this.stage !== 'leave' && (this.slack > 2.2 || !b || this.total > 190)) this.leave();
    if (this.stage !== 'leave' && b) {
      this.bow = b; this.speed = b.speed;
      this.yaw += wrap(b.yaw - this.yaw) * ease(3.2, dt);
      this.ox = b.x + Math.sin(b.yaw) * b.stem; this.oz = b.z + Math.cos(b.yaw) * b.stem;
      this.lead(dt, b);
    } else {
      this.speed += (5.2 - this.speed) * ease(0.5, dt);
      this.ox += Math.sin(this.yaw) * this.speed * dt; this.oz += Math.cos(this.yaw) * this.speed * dt;
      if (this.t > 13) { this.stage = 'away'; this.t = 0; this.rest = this.first && this.host.known() ? 150 : this.first ? 4 : 100; this.mesh.count = 0; this.n = 0; return; }
    }
    for (let i = 0; i < this.n; i++) this.swim(this.pod[i], i, dt, time);
    this.mesh.instanceMatrix.needsUpdate = this.inst.needsUpdate = true;
    this.spray.flush(); this.marks.flush();
  }

  private come(b: Bow): void {
    this.stage = 'join'; this.t = this.total = this.slack = 0; this.shows = this.caught = 0; this.bow = b; this.n = b.many; this.mesh.count = this.n; this.group.visible = true;
    this.yaw = b.yaw; this.spray.clear(); this.marks.clear();
    const from = this.rnd() < 0.5 ? 1 : -1;
    this.pod.forEach((d, i) => {
      Object.assign(d, { a: (this.first ? 24 : 34) + i * (this.first ? 2.6 : 4.5) + this.rnd() * 3, b: from * (this.first ? 17 + i * 1.6 : 30 + i * 3.2), va: 0, vb: 0, h: -2.6, vh: 0, sea: 0, way: 'run', t: 0, breath: 1.2 + i * 0.7, wait: this.first ? 0.05 + i * 0.3 : 0.5 + i * 0.55, high: this.first ? 1.3 : 0.55, twist: 0, side: from, hop: 0, pitch: 0, yaw: b.yaw, roll: 0, bend: 0, curve: 0, phase: this.rnd() * TAU, amp: 0.1, foam: 0, size: [1, 0.94, 1.05, 0.86, 0.98][i] * (b.size ?? 1) });
    });
    this.settle(b);
  }

  private leave(): void {
    this.stage = 'leave'; this.t = 0;
    this.pod.forEach((d, i) => { const out = d.b >= 0 ? 1 : -1; d.ta = d.a + 3 - i * 2; d.tb = d.b + out * (17 + i * 3); d.wait = i === 0 ? 1.6 : 99; d.high = 1.2; d.breath = 1 + i * 0.8; });
  }

  /** Who swims where. Close to the stem there is room for one on either side and one ahead; the others keep outside. */
  private settle(b: Bow): void {
    const w = b.beam + b.wide, turn = this.place++;
    const spots: [number, number][] = [[b.lead, w], [b.lead - 0.6, -w], [b.lead * 1.5 + 2.2, 0.8], ...(b.flank ? [[b.flank[0], b.flank[1]], [b.flank[0] + 1.5, -b.flank[1]]] as [number, number][] : [])];
    for (let i = 0; i < this.n; i++) {
      const d = this.pod[i], k = i < 3 ? (i + (turn % 3)) % 3 : i, [a, s] = spots[k];
      d.ta = a + (this.rnd() - 0.5) * 1.1; d.tb = s + (this.rnd() - 0.5) * 0.7; d.side = Math.sign(s) || 1;
    }
  }

  /** What the pod does as a whole: arriving, changing places, leaping one by one and all together. */
  private lead(dt: number, b: Bow): void {
    if (this.stage === 'join') {
      if (this.t > (this.first ? 3 : 5) && this.pod.slice(0, this.n).every((d) => Math.hypot(d.a - d.ta, d.b - d.tb) < 2.5) || this.t > (this.first ? 7 : 15)) { this.stage = 'ride'; this.t = 0; this.show = this.first ? 1.5 : 5.5; this.solo = 9; this.place = 0; }
      return;
    }
    if ((this.show -= dt) <= 0) {
      this.show = (this.first ? 9 : 17) + this.rnd() * (this.first ? 4 : 9); this.solo = (this.first ? 3.5 : 6) + this.rnd() * 3;
      const cross = this.shows++ % 3 === 1;
      for (let i = 0; i < this.n; i++) {
        const d = this.pod[i];
        if (d.way !== 'run' && d.way !== 'breathe') continue;
        d.wait = cross ? 0.05 + (i % 3) * 0.32 : 0.05 + i * 0.13; d.high = b.high * (0.9 + 0.2 * this.rnd()); d.twist = this.shows > 1 && i === this.shows % this.n ? 1 : 0;
      }
      if (cross) {      // the two beside the stem fly past each other in front of it
        const [p, q] = this.pod.slice(0, 3).sort((x, y) => Math.abs(y.b) - Math.abs(x.b));
        for (const [d, o] of [[p, q], [q, p]] as const) { d.hop = o.tb - d.b; d.ta = Math.max(d.ta, b.lead + 0.6 + (d === p ? 1.5 : 0)); }
        const t = p.tb; p.tb = q.tb; q.tb = t; p.side = Math.sign(p.tb) || 1; q.side = Math.sign(q.tb) || 1;
      }
      this.sing(0.9);
    } else if ((this.solo -= dt) <= 0) {
      this.solo = (this.first ? 0.9 : 1.9) + this.rnd() * (this.first ? 1.3 : 2.6);
      const d = this.pod[b.flank && this.rnd() < 0.6 ? 3 + ((this.rnd() * 2) | 0) : (this.rnd() * this.n) | 0];      // the outer two are the ones seen best from behind the boat
      if (d.way === 'run' && this.show > 2.6) { d.wait = 0; d.high = b.high * (0.5 + 0.45 * this.rnd()); d.twist = this.rnd() < 0.2 ? 1 : 0; }
    }
    if (Math.floor(this.t / 8.5) !== Math.floor((this.t - dt) / 8.5) && this.show > 4 && this.show < (this.first ? 8 : 14)) this.settle(b);
  }

  /** They have been met only when some leaps were really in the picture. */
  private catch(d: One): void {
    this.point(d, V).project(this.host.camera);
    // from the big ship they are small, and sails and rail hide some of them
    const enough = (this.bow?.size ?? 1) > 1.25 ? 12 : 4;
    if (V.z < 1 && Math.abs(V.x) < 0.92 && Math.abs(V.y) < 0.92 && ++this.caught === enough) this.host.seen();
  }

  private sing(strength: number): void { const p = this.point(this.pod[0], P); this.host.sound('chirp', p.x, p.y, p.z, strength); }

  private swim(d: One, i: number, dt: number, time: number): void {
    const joining = this.stage === 'join', away = this.stage === 'leave', w = this.world;
    // ---- to and fro beside the stem: a soft pull towards the place, never faster than a dolphin can gain on the boat
    if (d.way !== 'air') {
      const k = joining ? 0.75 : 1.15, cap = joining ? 7.5 : away ? 3.4 : 3.2, sway = joining || away ? 0 : 1;
      const wa = clamp((d.ta + sway * 0.55 * Math.sin(time * 0.43 + i * 2.1) - d.a) * k, -cap, cap), wb = clamp((d.tb + sway * 0.4 * Math.sin(time * 0.61 + i * 1.7) - d.b) * k, -cap, cap);
      const e = ease(joining ? 1.6 : 2.4, dt); d.va += (wa - d.va) * e; d.vb += (wb - d.vb) * e;
    }
    d.a += d.va * dt; d.b += d.vb * dt;
    // the hull is solid
    const b = this.bow;
    if (b && !away && d.a < 1.2) { const min = b.beam + 0.75 + 0.2 * Math.min(0, d.a); if (Math.abs(d.b) < min) d.b += ((d.b >= 0 ? min : -min) - d.b) * ease(8, dt); }

    // ---- up and down
    const p = this.point(d, P), sea = w.seaAt(p.x, p.z, time);
    if (d.way !== 'air') d.sea = d.t === 0 && d.sea === 0 ? sea : d.sea + (sea - d.sea) * ease(9, dt); else { const drop = (sea - d.sea) * ease(2.5, dt); d.sea += drop; d.h -= drop; }
    d.t += dt; d.wait -= dt; d.breath -= dt;
    const forward = Math.max(3, this.speed + d.va), eff = clamp(forward, 4, 8.5);
    const deep = away && this.t > 6 + i * 0.5 ? -5 : away ? -0.9 : joining ? -0.5 : -0.3 + 0.12 * Math.sin(time * 0.9 + i * 2.4);
    const pull = (to: number, k: number, c: number) => { d.vh += ((to - d.h) * k - d.vh * c) * dt; };
    let beat = 0.105;
    switch (d.way) {
      case 'run': pull(deep, 16, 7);
        if (d.wait <= 0 && !(away && this.t > 5)) { d.way = 'dip'; d.t = 0; }
        else if (d.breath <= 0 && deep > -2) { d.way = 'breathe'; d.t = 0; }
        break;
      case 'breathe': {
        const top = 0.07; pull(d.t < 0.62 ? top + 0.1 : deep - 0.35, 30, 8);
        if (d.t > 0.42 && d.t - dt <= 0.42) this.puff(d, time);
        if (d.t > 1.25) { d.way = 'run'; d.t = 0; d.breath = joining ? 2.2 + this.rnd() : 2.6 + this.rnd() * 3; }
        break; }
      case 'dip': pull(-1.35 - d.high * 0.15, 26, 8); beat = 0.17;
        if (d.t > 0.42) { d.way = 'up'; d.t = 0; }
        break;
      case 'up': beat = 0.2; d.vh += (Math.sqrt(2 * PULL * (d.high + 0.1)) * 1.02 - d.vh) * ease(11, dt);
        if (d.h > -0.1) {
          d.way = 'air'; d.t = 0; const T = (2 * d.vh) / PULL;
          if (d.hop) { d.vb = d.hop / T; d.hop = 0; } else d.vb *= 0.5;
          d.va *= 0.4; this.splash(d, time, 0.7, true);
        }
        break;
      case 'air': beat = 0.02; if (d.vh > 0 && d.vh - PULL * dt <= 0) this.catch(d); d.vh -= PULL * dt;
        if (d.h < -0.05 && d.vh < 0) { d.way = 'in'; d.t = 0; this.splash(d, time, 1, false); d.breath = 2.5 + this.rnd() * 3; d.wait = joining ? 0.9 + this.rnd() * 0.7 : 1e3; if (joining) d.high = (this.first ? 0.9 : 0.5) + 0.35 * this.rnd(); }
        break;
      case 'in': pull(-1.25, 9, 3.4);
        if (d.t > 0.15 && d.t - dt <= 0.15) this.splash(d, time, 0.75, false, true);
        if (d.t > 1) { d.way = 'run'; d.t = 0; d.twist = 0; }
        break;
    }
    d.h += d.vh * dt;

    // ---- how it lies: along its path, arched by the turn of the path, leaning into its way sideways
    const pitch = Math.atan2(d.vh, eff), was = d.pitch; d.pitch += (pitch - d.pitch) * ease(d.way === 'air' ? 16 : 11, dt);
    const arch = clamp(-(d.pitch - was) / dt / eff, -0.35, 0.8); d.bend += (arch * (d.way === 'air' ? 1.25 : 1) - d.bend) * ease(9, dt);
    const course = Math.atan2(d.vb, Math.max(4.5, forward)), old = d.yaw; d.yaw += wrap(this.yaw + course - d.yaw) * ease(6, dt);
    d.curve += (clamp(wrap(d.yaw - old) / dt / eff, -0.4, 0.4) - d.curve) * ease(5, dt);
    // now and then one swims on its side and looks up at the people on board
    const peek = !joining && !away && d.way === 'run' ? sm(0.55, 0.9, Math.sin(time * 0.37 + i * 2.6)) : 0;
    const lean = d.way === 'air' && d.twist ? d.side * 1.9 * Math.sin(Math.min(1, d.t / 1.5) * Math.PI) : clamp(-d.vb * 0.16, -0.5, 0.5) + d.side * 0.85 * peek;
    d.roll += (lean - d.roll) * ease(d.way === 'air' ? 7 : 3, dt);
    d.amp += (beat * (away ? 0.8 : 1) - d.amp) * ease(7, dt);
    d.phase = (d.phase + dt * TAU * clamp(1.15 + forward * 0.075, 1.3, 2.5) * (d.way === 'up' ? 1.5 : 1)) % TAU;

    this.point(d, P);
    E.set(-d.pitch, d.yaw, d.roll); Q.setFromEuler(E); M.compose(P, Q, S.setScalar(d.size)); this.mesh.setMatrixAt(i, M);
    this.inst.setXYZW(i, d.bend, d.phase, d.amp, d.curve);

    // ---- a fin and a back that cut the surface leave a thread of foam
    if (d.way !== 'air' && d.h > -0.42 && (d.foam -= dt) <= 0) { d.foam = 0.45 / forward; this.marks.add(P.x - Math.sin(d.yaw) * 0.3, P.z - Math.cos(d.yaw) * 0.3, time, 0.9 + 0.7 * this.rnd(), 0.14, 0.36, false, 0.5 * sm(-0.42, -0.15, d.h)); }
    // ---- drops run off it in the air
    if (d.way === 'air' && this.rnd() < dt * 60 * (1 - 0.5 * Math.min(1, d.t))) { const k = this.rnd() * 1.6 - 0.9, f = this.speed * 0.8; this.spray.throw(P.x - Math.sin(d.yaw) * k, P.y - 0.12 - Math.sin(d.pitch) * k, P.z - Math.cos(d.yaw) * k, time, Math.sin(this.yaw) * f, d.vh * 0.6, Math.cos(this.yaw) * f, 0.7, 0.014 + 0.018 * this.rnd(), 0, 1, 0.75); }
  }

  /** It breathes out, quick and loud, as its head comes up. */
  private puff(d: One, time: number): void {
    this.point(d, P); const s = Math.sin(d.yaw), c = Math.cos(d.yaw), x = P.x + s * 0.5 * d.size, z = P.z + c * 0.5 * d.size, y = Math.max(P.y + 0.2, d.sea + 0.08), f = this.speed * 0.55;
    for (let i = 0; i < 12; i++) this.spray.throw(x, y, z, time + i * 0.012, s * f + (this.rnd() - 0.5) * 0.9, 2.2 + this.rnd() * 1.7, c * f + (this.rnd() - 0.5) * 0.9, 0.55 + 0.45 * this.rnd(), 0.05, 0.24 + 0.14 * this.rnd(), 0.06, 0.34);
    this.host.sound('breath', x, y, z, 0.6);
  }

  /** Water thrown up where it breaks through or falls back. */
  private splash(d: One, time: number, k: number, out: boolean, tail = false): void {
    this.point(d, P); const s = Math.sin(d.yaw), c = Math.cos(d.yaw), f = this.speed * (out ? 0.55 : 0.4), big = k * clamp(0.6 + d.high * 0.35, 0.6, 1.5) * d.size, y = d.sea + 0.03, lead = out ? 0.2 : tail ? -0.7 : 0.75, n = tail ? 40 : 84;
    for (let i = 0; i < n; i++) {
      // a crown of drops around it, more of it thrown forwards, and a little torn mist
      const a = this.rnd() * TAU, drop = i % 8 > 0, quick = Math.pow(this.rnd(), 1.6), r = (0.35 + 1.7 * this.rnd()) * big, up = (1.1 + 3.2 * quick) * big;
      this.spray.throw(P.x + s * lead + Math.cos(a) * 0.16, y, P.z + c * lead + Math.sin(a) * 0.16, time + this.rnd() * 0.12, Math.cos(a) * r + s * f, up, Math.sin(a) * r + c * f, 0.45 + 0.17 * up, drop ? 0.009 + 0.02 * Math.pow(this.rnd(), 3) : 0.1, drop ? 0 : 0.5 * big, drop ? 1 : 0.35, drop ? 0.8 : 0.22);
    }
    for (let i = 0; i < 3; i++) this.marks.add(P.x + s * (lead - i * 0.45) + (this.rnd() - 0.5) * 0.4, P.z + c * (lead - i * 0.45) + (this.rnd() - 0.5) * 0.4, time, 2.6 + this.rnd(), 0.3 * big, 0.8 * big, false, 0.95);
    if (!tail) this.host.sound('splash', P.x, y, P.z, (out ? 0.45 : 0.9) * big);
  }

  private material(): THREE.MeshLambertMaterial {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: dolphinSkin(), side: THREE.DoubleSide, transparent: true });
    mat.userData.lampLit = true;
    mat.onBeforeCompile = (shader) => {
      for (const n of Object.keys(G) as (keyof typeof G)[]) shader.uniforms[n] ??= G[n];
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', /* glsl */ `#include <common>
          ${GLSL_COMMON}
          ${WAVES_GLSL}
          attribute vec2 aSway;
          attribute vec4 aInst;      // arch, beat of the tail: phase and strength, bend to the side
          varying vec3 vDo; varying vec3 vDoN; varying vec3 vDoO; varying float vSea;
          // the middle line behind (d > 0) and in front of the middle of the body: an arch, with a wave that runs to the tail
          void doLine(float s, out vec3 p, out float a) {
            float d = s - ${DOLPHIN.middle.toFixed(2)}, k = abs(aInst.x) < 0.001 ? 0.001 : aInst.x, u = s / ${DOLPHIN.length.toFixed(2)};
            float e = 0.08 + 0.18 * (u - 0.35) * (u - 0.35) + 0.95 * smoothstep(0.3, 1.0, u) * u, w = aInst.y - s * 2.3;
            a = k * d;
            p = vec3(-0.5 * aInst.w * d * d, -(1.0 - cos(a)) / k + aInst.z * e * sin(w), -sin(a) / k);
            a += aInst.z * e * 2.3 * cos(w) - aInst.z * 2.4 * smoothstep(${(DOLPHIN.fluke - 0.14).toFixed(2)}, ${(DOLPHIN.fluke + 0.05).toFixed(2)}, s) * cos(w - 0.5);
          }`)
        .replace('#include <beginnormal_vertex>', /* glsl */ `
          vec3 doP; float doA; doLine(-position.z, doP, doA); float doC = cos(doA), doS = sin(doA);
          vec3 objectNormal = vec3(normal.x, normal.y * doC + normal.z * doS, normal.z * doC - normal.y * doS);`)
        .replace('#include <begin_vertex>', /* glsl */ `
          vec2 doV = position.xy; doV.y += aSway.x * (0.05 * sin(aInst.y * 0.5 + aSway.y) - 0.16 * aInst.x * aSway.x);
          vec3 transformed = doP + vec3(doV.x, doV.y * doC, -doV.y * doS);
          vec4 doW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          { vec3 n; vec4 ax = texture2D(uAuxTex, clamp(mapUv(doW.xz), 0.0, 1.0)); vSea = gerstner(doW.xz, uTime, clamp(-terrainHeight(doW.xz) / 7.0, 0.05, 1.0) * ax.g, n).y; }
          vDo = doW.xyz; vDoN = normalize(mat3(instanceMatrix) * objectNormal); vDoO = position;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${GLSL_COMMON}\nvarying vec3 vDo; varying vec3 vDoN; varying vec3 vDoO; varying float vSea;`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          diffuseColor.rgb = clamp(diffuseColor.rgb * ${SKIN_GAIN.toFixed(1)}, 0.0, 1.6);`)
        .replace('#include <opaque_fragment>', /* glsl */ `
          {
            vec3 N = normalize(vDoN) * (gl_FrontFacing ? 1.0 : -1.0), V = normalize(uCamPos - vDo);
            float under = vSea - vDo.y, wet = smoothstep(0.03, -0.03, under), nv = clamp(dot(N, V), 0.0, 1.0);
            // wet and smooth as glass: the sky lies on its back, the sun runs along it
            vec3 rip = texture2D(uNoiseTex, vDoO.xz * 0.9 + vec2(0.0, uTime * 0.12)).rgb + texture2D(uNoiseTex, vDoO.zy * 1.5 - vec2(uTime * 0.1, 0.0)).gbr - 1.0;
            N = normalize(N + rip * 0.1);
            vec3 R = reflect(-V, N); float sky = smoothstep(-0.2, 0.3, R.y); R.y = abs(R.y);
            float hot = max(dot(N, normalize(V + uSunDir)), 0.0), fres = 0.035 + 0.6 * pow(1.0 - nv, 4.0);
            outgoingLight = mix(outgoingLight, skyGradient(R) * mix(0.3, 1.0, sky), fres * wet);
            outgoingLight += uSunColor * (pow(hot, 220.0) * 1.7 + pow(hot, 30.0) * 0.12) * wet * smoothstep(-0.02, 0.05, uSunDir.y);
            if (uCamDepth <= 0.0) {
              // seen through the surface: paler and bluer the deeper it is, and hardly at all from a low angle
              float path = max(under, 0.0) / max(V.y, 0.3), see = exp(-path * 0.46) * mix(1.0, 1.0 - 0.85 * pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0), 1.0 - wet);
              outgoingLight = mix(vec3(0.03, 0.2, 0.26) * (uAmbient * 0.6 + uSunColor * 0.14), outgoingLight * exp(-path * vec3(0.95, 0.24, 0.16)), exp(-path * 0.5));
              diffuseColor.a = mix(see, 1.0, wet);
            } else outgoingLight *= mix(vec3(1.0), seaLight(vDo.y), step(vDo.y, vSea));
          }
          outgoingLight = max(outgoingLight, vec3(0.0));
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'bow-riders';
    return mat;
  }
}
