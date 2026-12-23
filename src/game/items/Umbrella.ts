import * as THREE from 'three';
import type { AudioEngine } from '../../audio/AudioEngine';
import type { Player } from '../../player/Player';
import { G } from '../../render/globals';
import { SPAN, UmbrellaModel } from './umbrellaModel';

/** Movements that leave the right hand free to hold it up; anything else folds it and hangs it from the belt. */
const FREE = /^(idle|walk|run|crouch|jump|fall|sit|chair|bike|e_hug|e_wade)$/;
const KEY = 'island.umbrella.v1';
/** Third person: the fist from the right shoulder (to the left, up, forward), in metres of a grown body. */
const CARRY = new THREE.Vector3(0.03, -0.155, 0.27);
/** Seconds to open it and to fold it. */
const UP = 0.42, DOWN = 0.34;
/** Falling with it open: no faster than this, metres a second. */
const FLOAT = 4.4;

const V = new THREE.Vector3(), W = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();

/** The oil-paper umbrella every player owns: held over the head in the right hand, against rain and sun. Drops end on it (`cover`, see world/sky/Rain.ts) and can be heard on it. */
export class Umbrella {
  readonly group = new THREE.Group();
  on = false;
  /** 0 folded, 1 open */
  open = 0;
  /** How much of the right arm it has, 0 to 1. In first person the view raises the hand itself (FirstPerson.brolly). */
  hold = 0;
  /** Middle and height of its top, and the radius it keeps dry (0: none). */
  readonly cover = new THREE.Vector4(0, 0, 0, 0);
  used = false;
  /** A drop falls from a rib. */
  onDrop: (x: number, y: number, z: number) => void = () => {};
  private model = new UmbrellaModel();
  private t = 0; private inHand = false; private live = false; private owed = 0;
  private at = new THREE.Vector3(); private dir = new THREE.Vector3(0, 1, 0); private shift = new THREE.Vector3(); private was = new THREE.Vector3();
  private patter: { gain: GainNode; src: AudioBufferSourceNode } | null = null; private drops: AudioBuffer | null = null; private noise: AudioBuffer | null = null;

  constructor(private player: Player, private engine: AudioEngine, private persist = true) {
    if (persist) try { this.used = localStorage.getItem(KEY) !== null; } catch { /* storage unavailable: it is mentioned again */ }
    this.group.add(this.model.group); this.group.visible = false; this.group.name = 'umbrella';
  }

  toggle(on = !this.on): void {
    if (on === this.on) return;
    this.on = on;
    if (!this.used) { this.used = true; if (this.persist) try { localStorage.setItem(KEY, '1'); } catch { /* as above */ } }
  }

  /** May it be held up now? `ride` is what the player is riding ('' on foot), `busy`: something else has the hands. */
  private free(ride: string, busy: boolean): boolean {
    const p = this.player;
    return !busy && (!ride || ride === 'bike') && !p.gliding && (p.state === 'ground' || p.state === 'air' || p.state === 'pose' || p.state === 'ride') && FREE.test(p.anim);
  }

  /** Before the player moves: a fall is slower under it. */
  float(): void { const p = this.player; if (this.open > 0.9 && p.state === 'air' && !p.gliding && p.vel.y < -FLOAT) p.vel.y += (-FLOAT - p.vel.y) * 0.25; }

  /** Once a frame when the body is in its pose; `inside`: seen through the player's own eyes; `rain` 0 to 1, `dry` 0 to 1: how much of it a roof keeps off already. */
  update(dt: number, time: number, ride: string, inside: boolean, busy: boolean, rain: number, dry: number): void {
    const p = this.player, c = p.character, free = this.free(ride, busy), up = this.on && free;
    this.hold += ((up || (this.t > 0.05 && free) ? 1 : 0) - this.hold) * (1 - Math.exp(-dt * 9));
    if (this.hold < 0.004) this.hold = 0;
    const before = this.t;
    this.t = THREE.MathUtils.clamp(this.t + (up && this.hold > 0.45 ? dt / UP : -dt / DOWN), 0, 1);
    if (before === 0 && this.t > 0) this.flap(true); else if (before === 1 && this.t < 1) this.flap(false);
    // it opens faster and faster, and springs back a little when it catches
    const t = this.t, e = t * t * (3 - 2 * t);
    this.open = up ? e + 0.045 * Math.sin(Math.PI * t) * t : e;
    this.sound(rain * (1 - dry) * this.open);
    const shown = this.group.visible = this.on || this.t > 0 || this.hold > 0.25;
    if (!shown) { this.live = false; this.cover.w = 0; return; }
    this.model.set(this.open);

    const s = c.scale, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), k = this.hold * this.hold * (3 - 2 * this.hold), hand = this.hold > 0.3;
    if (this.hold > 0) {
      if (!inside) {
        const g = c.gaitPhase, moving = p.state === 'ground' && g === g ? Math.min(1, p.speed / 5) : 0, a = (g === g ? g : 0) * Math.PI * 2;
        c.shoulder('R', V);
        const l = CARRY.x * s, u = (CARRY.y + 0.012 * Math.cos(a * 2) * moving) * s, f = (CARRY.z + 0.012 * Math.sin(a) * moving) * s;
        V.x += fz * l + fx * f; V.y += u; V.z += -fx * l + fz * f;
        this.aim(V, time, fx, fz);
        c.reach('R', V, { stick: Y, knuckles: Z.set(fx + fz * 0.35, 0, fz - fx * 0.35).normalize(), weight: k, bend: W.set(-fz * 0.7 - fx * 0.3, -1, fx * 0.7 - fz * 0.3), idle: true });
      }
      c.fingers('R', 1, k);
      c.laden = true;
    }
    // ---- where it is: in the fist, or folded at the right hip with its tip behind, like a sword
    if (hand) { c.hand('R', V); this.aim(V, time, fx, fz); }
    else {
      const hips = c.bone('pelvis');
      if (hips) hips.getWorldPosition(V); else V.copy(p.pos).setY(p.pos.y + 0.95 * s);
      const l = -0.2 * s, f = 0.12 * s;
      V.x += fz * l + fx * f; V.y += 0.05 * s; V.z += -fx * l + fz * f;
      Y.set(-fx * 0.86 - fz * 0.06, -0.5, -fz * 0.86 + fx * 0.06).normalize();
    }
    if (!this.live || this.was.distanceToSquared(p.pos) > 9) { this.live = true; this.shift.set(0, 0, 0); this.dir.copy(Y); }
    else if (hand !== this.inHand) this.shift.subVectors(this.at, V).add(W.subVectors(p.pos, this.was));
    this.inHand = hand; this.was.copy(p.pos);
    this.shift.multiplyScalar(Math.exp(-dt * 11));
    this.at.copy(V).add(this.shift);
    this.dir.lerp(Y, 1 - Math.exp(-dt * (hand ? 16 : 10))).normalize();
    X.set(fz, 0, -fx).addScaledVector(this.dir, -(fz * this.dir.x - fx * this.dir.z)).normalize(); Z.crossVectors(X, this.dir);
    this.group.position.copy(this.at); this.group.quaternion.setFromRotationMatrix(M.makeBasis(X, this.dir, Z));
    this.group.updateMatrixWorld(true);
    // ---- what it keeps dry
    V.set(0, SPAN.top, 0).applyMatrix4(this.group.matrixWorld);
    this.cover.set(V.x, V.y, V.z, this.open > 0.3 ? SPAN.r * Math.min(1, this.open) : 0);
    this.owed += rain * (1 - dry) * this.open * 16 * dt;
    while (this.owed >= 1) { this.owed--; this.model.tip(Math.floor(Math.random() * 28), V).applyMatrix4(this.group.matrixWorld); this.onDrop(V.x, V.y, V.z); }
  }

  /** The way the pole points, for a fist at `at`: its top comes over the head, forward a little when running, and the wind plays with it. */
  private aim(at: THREE.Vector3, time: number, fx: number, fz: number): void {
    const p = this.player, w = G.uWind.value, gust = Math.min(1.6, w.y * 1.4), run = Math.min(0.2, p.speed * 0.018);
    p.character.neck(W);
    W.y += 0.78; W.x += fx * (0.03 + run) + w.x * 0.035 * gust * (0.6 + Math.sin(time * 1.7) * 0.6); W.z += fz * (0.03 + run) + w.z * 0.035 * gust * (0.6 + Math.sin(time * 1.3 + 1) * 0.6);
    Y.subVectors(W, at).normalize();
  }

  // ---- what one hears: paper and bamboo when it opens, drops on the skin of it
  private flap(up: boolean): void {
    const ctx = this.engine.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.noise) { this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ctx.currentTime, puff = (at: number, len: number, f0: number, f1: number, v: number, q = 0.7) => {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = this.noise; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t + at); f.frequency.exponentialRampToValueAtTime(f1, t + at + len);
      g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(v, t + at + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0004, t + at + len);
      src.connect(f); f.connect(g); g.connect(this.engine.bus('sfx')); src.start(t + at, Math.random() * 0.4); src.stop(t + at + len + 0.02);
    };
    if (up) { puff(0, 0.4, 500, 1900, 0.16); puff(0.36, 0.09, 420, 180, 0.5); puff(0.4, 0.03, 2600, 2100, 0.3, 4); } else { puff(0, 0.03, 2300, 1900, 0.25, 4); puff(0.02, 0.32, 1700, 500, 0.14); }
  }

  private sound(level: number): void {
    const ctx = this.engine.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (level < 0.01) { if (this.patter) { const o = this.patter; this.patter = null; o.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08); o.src.stop(ctx.currentTime + 0.5); setTimeout(() => o.gain.disconnect(), 700); } return; }
    if (!this.patter) {
      if (!this.drops) {
        // three seconds of drops on stretched paper: each a tiny drum
        const rate = ctx.sampleRate, n = rate * 3, b = this.drops = ctx.createBuffer(1, n, rate), d = b.getChannelData(0);
        for (let i = 0; i < 420; i++) {
          const at = Math.floor(Math.random() * n), f = 420 + Math.random() ** 2 * 1500, a = 0.05 + 0.4 * Math.random() ** 3, len = Math.floor(rate * 0.035);
          for (let j = 0; j < len; j++) { const s = j / rate; d[(at + j) % n] += a * Math.exp(-s / 0.0055) * (Math.sin(6.2832 * f * s) + (Math.random() - 0.5) * 0.9 * Math.exp(-s / 0.0012)); }
        }
      }
      const src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = this.drops; src.loop = true; gain.gain.value = 0; src.connect(gain); gain.connect(this.engine.bus('sfx')); src.start(0, Math.random() * 2);
      this.patter = { gain, src };
    }
    this.patter.gain.gain.setTargetAtTime(0.5 * Math.min(1, level * 1.2), ctx.currentTime, 0.15);
  }

}
