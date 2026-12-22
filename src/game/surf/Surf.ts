import * as THREE from 'three';
import type { AudioSystem, ShotName } from '../../audio';
import type { Input } from '../../core/Input';
import type { Anim } from '../../player/Character';
import type { Player } from '../../player/Player';
import { G, GLSL_COMMON, allUniforms } from '../../render/globals';
import type { World } from '../../world/World';
import { WAVES_GLSL } from '../../world/waves';
import type { Offer } from '../Interact';
import { seat, type Models, type Store } from '../play/kit';
import type { Synth } from '../play/Synth';
import { ALIVE, BREAK, breakerHeight, Breakers, pointOn, waveAt, type Wave, type WavePoint } from './breakers';
import './surf.css';

export interface SurfHost {
  world: World; player: Player; audio: AudioSystem; synth: Synth; models: Models; store: Store;
  tex: Record<string, THREE.Texture>; camera: THREE.PerspectiveCamera;
  notify: (text: string) => void;
  /** ease the camera round to this yaw (`rate` per second); ignored while the player turns it by hand */
  swingCam: (yaw: number, rate: number, dt: number) => void;
  /** a painted sign: text, position, yaw, size */
  sign: (text: string, x: number, y: number, z: number, yaw: number, w: number, h: number) => void;
  viewHeight: () => number;
}

/** The rack on the beach (its keep-clear circle is set in Landmarks.surf). It faces the sea. */
export const RACK = { x: 541, z: 74, yaw: Math.PI / 2 };
interface BoardKind { name: string; model: string; tint: number; length: number }
/** In the order they stand on the rack; the longboard is at the end, where the sign does not reach. */
const BOARDS: BoardKind[] = [
  { name: '老派长板', model: 'surfboardClassic', tint: 0xd9483b, length: 2.62 },
  { name: '落日', model: 'surfboardSun', tint: 0xf2703d, length: 2.05 },
  { name: '海浪', model: 'surfboardWave', tint: 0x1f8fb8, length: 1.9 },
  { name: '柠檬', model: 'surfboardSun', tint: 0xf0b92a, length: 2.05 },
  { name: '扶桑', model: 'surfboardWave', tint: 0xe0558a, length: 1.9 },
];
/** Two buoys mark the place to wait. */
const LINEUP = { x: 668, z0: 24, z1: 80 };

type Mode = 'none' | 'carry' | 'paddle' | 'stand' | 'foam' | 'air' | 'wipe';
/** Height of the deck above the water when the board floats. */
const DECK = 0.075;
/** Heading straight at the beach. */
const SHORE = -Math.PI / 2;
const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = THREE.MathUtils.clamp;
const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

interface Ride { dist: number; score: number; tube: number; tubeNow: number; tricks: string[]; time: number; side: number; id: number }
const blank = (): Ride => ({ dist: 0, score: 0, tube: 0, tubeNow: 0, tricks: [], time: 0, side: 1, id: 0 });

/**
 * Surfing at 长浪滩. Take a board from the rack, walk into the sea and paddle out (W, A, D, Shift); when a wave comes
 * up from behind, Space stands up on it. Standing: A and D carve, W drives, S stalls, C crouches (for the tube) and
 * Space jumps, highest off the lip, with A and D to spin. The board slides down the slope of the wave under gravity,
 * so a good line is the one that stays on the steep part just ahead of the white water; with no key held the board
 * finds that line by itself. Falling costs nothing but the points of the jump.
 */
export class Surf {
  readonly group = new THREE.Group();
  readonly breakers: Breakers;
  mode: Mode = 'none';
  /** where the board is, for tests */
  readonly pos = new THREE.Vector3();
  yaw = 0; speed = 0;
  private boards: THREE.Group[] = [];
  private buoys: { mesh: THREE.Group; x: number; z: number }[] = [];
  private kind = -1;
  private vy = 0; private vx = 0; private vz = 0;
  private pitch = 0; private roll = 0; private turn = 0; private surfaceY = 0; private rise = 0;
  private spin = 0; private airYaw = 0; private airTime = 0; private modeTime = 0;
  private carve = 0; private carveTime = 0; private carved = false;
  private ride: Ride = blank();
  private wave: Wave = { id: 0, age: 0, x: 0, peakZ: 0, height: 0, speed: 0 };
  private on: WavePoint = { s: 0, along: 0, b: 0, amp: 0, y: 0, steep: 0 };
  private tmpW: Wave = { id: 0, age: 0, x: 0, peakZ: 0, height: 0, speed: 0 };
  private tmpP: WavePoint = { s: 0, along: 0, b: 0, amp: 0, y: 0, steep: 0 };
  private said = new Set<string>();
  private card = document.createElement('div');
  private toast = document.createElement('div');
  private cardText = ''; private toastFor = 0;
  private washes: ReturnType<AudioSystem['addEmitter']>[] = [];
  private hand = new THREE.Object3D();
  private arm: { bone: THREE.Object3D; q: THREE.Quaternion }[] = [];
  private eta = 99; private etaAt = -1; private time = 0;

  constructor(private h: SurfHost) {
    const w = h.world;
    w.breakers = breakerHeight;
    this.breakers = new Breakers(w, h.tex, allUniforms(), { common: GLSL_COMMON, waves: WAVES_GLSL });
    this.group.add(this.breakers.group);

    const y = w.terrainAt(RACK.x, RACK.z), rack = h.models.spawn('surfRack', 0x2f8fa3);
    rack.position.set(RACK.x, y, RACK.z); rack.rotation.y = RACK.yaw;
    this.group.add(rack);
    w.addBlock({ minX: RACK.x - 0.45, maxX: RACK.x + 0.32, minZ: RACK.z - 2.3, maxZ: RACK.z + 2.3, y0: y - 1, y1: y + 2.2 });
    h.sign('冲浪板 · 自取', RACK.x - 0.27 + 0.03, y + 2.46, RACK.z, RACK.yaw, 2.5, 0.38);
    BOARDS.forEach((b, i) => {
      const mesh = h.models.spawn(b.model, b.tint);
      this.group.add(mesh); this.boards.push(mesh);
      this.shelve(i);
    });
    for (const z of [LINEUP.z0, LINEUP.z1]) {
      const mesh = h.models.spawn('surfBuoy', 0xe8503a);
      this.group.add(mesh); this.buoys.push({ mesh, x: LINEUP.x + 8, z });
      w.addCollider(LINEUP.x + 8, z, 0.4);
    }
    for (let i = 0; i < 2; i++) { const e = h.audio.addEmitter('surf', RACK.x + 60, 1, RACK.z, { ref: 9, max: 190, volume: 0 }); this.washes.push(e); }
    this.card.className = 'surf-card'; this.toast.className = 'surf-toast';
    document.getElementById('hud')?.append(this.card, this.toast);
    h.player.character.attach(this.hand, 'handR');
  }

  /** For the on-screen buttons: 'paddle' lying on the board, 'surf' standing on it, '' otherwise. */
  get riding(): string { return this.mode === 'none' || this.mode === 'carry' ? '' : this.mode === 'paddle' ? 'paddle' : 'surf'; }
  get carrying(): boolean { return this.mode === 'carry'; }
  /** The score of the wave being ridden, and the best one so far. */
  get score(): number { return Math.round(this.ride.dist + this.ride.score); }
  get best(): number { return this.h.store.get('surf.best'); }

  // ------------------------------------------------------------------ on the beach
  private shelve(i: number): void {
    const b = BOARDS[i], m = this.boards[i], lean = 0.245, y = this.h.world.terrainAt(RACK.x, RACK.z);
    const lx = -1.6 + 0.8 * i, half = b.length / 2;
    // upright on its tail, deck to the front, leaning back on the rail
    const ly = 0.08 + half * Math.cos(lean), lz = 0.2 - half * Math.sin(lean), c = Math.cos(RACK.yaw), s = Math.sin(RACK.yaw);
    m.position.set(RACK.x + lx * c + lz * s, y + ly, RACK.z - lx * s + lz * c);
    m.quaternion.setFromEuler(E.set(-lean, RACK.yaw, 0, 'YXZ')).multiply(Q.setFromEuler(E.set(-Math.PI / 2, Math.PI, 0, 'YXZ')));
  }

  offer(p: Player): Offer | null {
    const dx = p.pos.x - RACK.x, dz = p.pos.z - RACK.z;
    if (Math.abs(dz) > 2.9 || dx < -1.8 || dx > 2.8 || Math.abs(p.pos.y - this.h.world.terrainAt(RACK.x, RACK.z)) > 1.2) return null;
    if (this.mode === 'carry') return { text: '放回冲浪板', act: () => { this.drop(); this.sound('knock', 0.5, 0.8); } };
    if (this.mode !== 'none') return null;
    const i = clamp(Math.round((-dz + 1.6) / 0.8), 0, BOARDS.length - 1);
    return { text: `拿冲浪板：${BOARDS[i].name}`, act: () => this.take(i) };
  }

  take(i: number): void {
    if (this.kind >= 0) this.shelve(this.kind);
    this.kind = i; this.mode = 'carry';
    this.sound('knock', 0.5, 1.1);
    this.once('take', '拿着板走进海里，会自动趴上去');
  }

  private drop(): void {
    if (this.kind >= 0) this.shelve(this.kind);
    this.kind = -1; this.mode = 'none'; this.freeArm();
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.mode === 'paddle') {
      offer('下板', () => this.dismount());
      const p = this.pos, waiting = p.x > 600;
      if (this.catchable()) hint('就是现在！按空格起乘');
      else if (this.eta < 6 && waiting) hint(`浪来了，还有 ${Math.max(1, Math.round(this.eta))} 秒 · 船头朝岸，到背后时按空格起乘`.replace('船头', '板头'));
      else if (p.x < LINEUP.x - 12) hint(`W 划水 · A D 转向 · Shift 快划 · 浪区在两个浮标旁，还有 ${Math.round(LINEUP.x - p.x)} 米`);
      else if (p.x > LINEUP.x + 30) hint('W 划水 · A D 转向 · 划过头了，往岸边回一点');
      else hint(`在这里等浪 · 下一个浪还有 ${this.eta > 30 ? '一会儿' : `${Math.round(this.eta)} 秒`}`);
    } else if (this.mode === 'stand') hint('A D 转弯 · W 加速 · S 减速 · 按住 C 蹲下等浪管 · 空格 跳起，空中按 A D 转体');
    else if (this.mode === 'foam') hint('被白浪推着走 · A D 转向 · 一直冲到沙滩上');
    else if (this.mode === 'air') hint('A D 转体 · 落水前把板头摆正');
    else if (this.mode === 'carry') hint('');
  }

  // ------------------------------------------------------------------ every frame, after the player has moved
  update(dt: number, time: number, input: Input | null): void {
    const pl = this.h.player, w = this.h.world;
    this.time = time;
    this.breakers.update(dt, time, this.h.camera.position, { sun: G.uSunColor.value, ambient: G.uAmbient.value, sunY: G.uSunDir.value.y }, this.h.viewHeight());
    for (const b of this.buoys) {
      const y = w.waterAt(b.x, b.z, time), sx = w.waterAt(b.x + 0.8, b.z, time) - w.waterAt(b.x - 0.8, b.z, time), sz = w.waterAt(b.x, b.z + 0.8, time) - w.waterAt(b.x, b.z - 0.8, time);
      b.mesh.position.set(b.x, y, b.z);
      b.mesh.rotation.set(sz * 0.5 + 0.05 * Math.sin(time * 1.3 + b.z), 0.3 * Math.sin(time * 0.4 + b.z), -sx * 0.5 + 0.05 * Math.sin(time * 1.7));
    }
    this.washSound(time);
    this.modeTime += dt;
    if (this.toastFor > 0 && (this.toastFor -= dt) <= 0) this.toast.classList.remove('show');

    if (this.mode === 'carry') this.carryBoard(time);
    else if (this.mode !== 'none') {
      if (pl.state !== 'pose' || !pl.poseLock) { this.endRide(false); this.drop(); }       // taken away by something else (teleport, jetpack)
      else {
        this.locate(time);
        if (this.mode === 'paddle') this.paddle(dt, time, input);
        else if (this.mode === 'stand') this.surf(dt, time, input);
        else if (this.mode === 'foam') this.whiteWater(dt, time, input);
        else if (this.mode === 'air') this.fly(dt, time, input);
        else if (this.mode === 'wipe') this.tumble(dt, time);
        if (this.riding) this.place(dt);
      }
    }
    const show = this.mode === 'stand' || this.mode === 'foam' || this.mode === 'air';
    const text = show ? `${this.score}` : '';
    if (text !== this.cardText) {
      this.cardText = text;
      this.card.classList.toggle('show', show);
      if (show) this.card.innerHTML = `<b>${text}</b><span>${Math.round(this.ride.dist)} 米${this.best ? ` · 最好 ${this.best}` : ''}</span>`;
    }
  }

  /** Walking about with the board under the right arm. */
  private carryBoard(time: number): void {
    const pl = this.h.player, p = pl.pos, w = this.h.world, m = this.boards[this.kind], root = pl.character.root;
    if (pl.state === 'swim' || (pl.state === 'ground' && w.waterAt(p.x, p.z, time) - p.y > 0.72)) { this.mount(time); return; }
    if (pl.state === 'pose' && !pl.poseLock) {          // sitting down: the board lies on the sand beside
      this.freeArm();
      const x = p.x - Math.cos(pl.yaw) * 1.0, z = p.z + Math.sin(pl.yaw) * 1.0;
      m.position.set(x, w.groundAt(x, z, p.y + 0.5) + 0.1, z); m.rotation.set(0, pl.yaw + 0.2, 0);
      return;
    }
    if (pl.state !== 'ground' && pl.state !== 'air') {
      this.drop(); this.h.notify('冲浪板送回架子上了');
      return;
    }
    if (Math.hypot(p.x - RACK.x, p.z - RACK.z) > 260) { this.drop(); this.h.notify('走远了，冲浪板送回架子上了'); return; }
    const k = pl.character.height / 1.7, bob = Math.sin(pl.character.gaitPhase * Math.PI * 4 || 0) * Math.min(1, pl.speed / 4) * 0.02;
    root.updateWorldMatrix(true, false);
    m.position.copy(root.localToWorld(V.set(-0.3 * k, (1.0 + bob) * k, 0.06)));
    // on edge, deck against the ribs, nose a little up
    m.quaternion.copy(root.quaternion).multiply(Q.setFromEuler(E.set(-0.1, 0.03, 1.5, 'YXZ')));
    this.holdArm(root);
  }

  /** Bend the right arm round the board, whatever the walk does with it. */
  private holdArm(root: THREE.Object3D): void {
    const hand = this.hand.parent, lower = hand?.parent, upper = lower?.parent;
    if (!hand || !lower || !upper) return;
    if (this.arm[0]?.bone !== upper) this.arm = [upper, lower].map((bone) => ({ bone, q: bone.quaternion.clone() }));
    aim(upper, lower, V.set(-0.42, -0.9, 0.02).applyQuaternion(root.quaternion));
    aim(lower, hand, V.set(0.05, -0.93, 0.36).applyQuaternion(root.quaternion));
  }
  private freeArm(): void { for (const a of this.arm) a.bone.quaternion.copy(a.q); this.arm = []; }

  // ------------------------------------------------------------------ on the water
  private pose(anim: Anim): void {
    const pl = this.h.player;
    if (pl.state === 'swim') { pl.state = 'ground'; pl.dive = 0; }
    if (pl.state === 'pose' && pl.anim === anim && pl.poseLock) return;
    pl.startPose(anim, { x: this.pos.x, z: this.pos.z, y: this.pos.y + DECK, yaw: this.yaw, lock: true });
  }

  private mount(time: number): void {
    const pl = this.h.player, p = pl.pos;
    const depth = this.h.world.seaAt(p.x, p.z, time) - this.h.world.terrainAt(p.x, p.z);
    if (depth < 0.25) this.ashore = false;
    // just stepped off: lie down again only when walking back out
    if (this.ashore && !(pl.speed > 1 && Math.sin(pl.yaw) > 0.2)) return;
    if (depth < 0.42 || !this.floats(p.x, p.z, time)) return;
    this.ashore = false;
    this.freeArm();
    this.pos.set(p.x, this.h.world.waterAt(p.x, p.z, time), p.z);
    this.yaw = pl.yaw; this.speed = Math.min(2, pl.speed); this.turn = 0; this.pitch = 0; this.roll = 0;
    this.enter('paddle'); this.pose('prone');
    this.sound('splash_small', 0.6);
    this.once('paddle', '往外海划到两个浮标旁边，等浪从背后来');
  }

  /** stepped off on purpose: do not climb straight back on */
  private ashore = false;
  private enter(m: Mode): void { this.mode = m; this.modeTime = 0; }

  private floats(x: number, z: number, time: number): boolean {
    const w = this.h.world, y = w.waterAt(x, z, time);
    return y > -1e8 && y - w.terrainAt(x, z) > 0.42;
  }

  /** Step off: standing with the board under the arm in the shallows, treading water further out. */
  private dismount(): void {
    const pl = this.h.player, w = this.h.world, g = w.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
    const shallow = this.pos.y - g < 0.72;
    pl.endPose(this.pos.x, this.pos.z, shallow ? g : this.pos.y - 1.0);
    if (shallow) { this.enter('carry'); this.ashore = true; }
    else { this.drop(); this.h.notify('冲浪板漂回架子上了'); this.sound('splash_mid', 0.6); }
  }

  /** Which wave the board is on (the one that lifts it most) and where on it. */
  private locate(time: number): void {
    let best = -1, y = -1;
    for (let i = 0; i < ALIVE; i++) {
      waveAt(i, time, this.tmpW);
      if (this.tmpW.height <= 0) continue;
      pointOn(this.tmpW, this.pos.x, this.pos.z, this.tmpP);
      const mine = this.mode !== 'paddle' && this.tmpW.id === this.ride.id;
      const v = mine ? 1e3 : this.tmpP.s > -7 && this.tmpP.s < 18 ? this.tmpP.amp + this.tmpP.y : -1;
      if (v > y) { y = v; best = i; }
    }
    waveAt(Math.max(0, best), time, this.wave);
    pointOn(this.wave, this.pos.x, this.pos.z, this.on);
    if (best < 0) { this.on.amp = 0; this.on.s = 99; }
    if (this.mode === 'paddle' && time - this.etaAt > 0.4) {
      this.etaAt = time; this.eta = 99;
      for (let t = 0; t < 34 && this.eta > 90; t += 0.5) for (let i = 0; i < ALIVE; i++) {
        waveAt(i, time + t, this.tmpW);
        pointOn(this.tmpW, this.pos.x, this.pos.z, this.tmpP);
        if (this.tmpP.amp > 0.9 && this.tmpP.s > 0 && this.tmpP.s < 5.5 && this.tmpP.b < 1) { this.eta = t; break; }
      }
    }
  }

  private catchable(): boolean {
    const o = this.on;
    return this.mode === 'paddle' && o.amp > 0.85 && o.s > -1.4 && o.s < 7.5 && o.b < 1.05;
  }

  private slope(yaw: number, d = 0.55): number {
    const p = this.pos, fx = Math.sin(yaw) * d, fz = Math.cos(yaw) * d;
    return (breakerHeight(p.x + fx, p.z + fz, this.time) - breakerHeight(p.x - fx, p.z - fz, this.time)) / (2 * d);
  }

  private steer(input: Input | null): { x: number; y: number } {
    if (!input) return { x: 0, y: 0 };
    return {
      x: clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1),
      y: clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1),
    };
  }

  /** Rest the board on the water: follows the surface, tilts with it. */
  private settle(dt: number, stiff: number): void {
    const w = this.h.world, p = this.pos, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), t = this.time;
    const at = (a: number, b: number): number => w.waterAt(p.x + fx * a + fz * b, p.z + fz * a - fx * b, t);
    const mid = at(0, 0), bow = at(0.8, 0), stern = at(-0.8, 0), left = at(0, 0.45), right = at(0, -0.45);
    const y = Math.max(mid, (bow + stern) / 2 - 0.1), k = ease(stiff, dt);
    this.rise += ((y - this.surfaceY) / Math.max(dt, 1e-3) - this.rise) * ease(12, dt);
    this.surfaceY = y;
    p.y += (y - p.y) * k;
    this.pitch += (Math.atan2(stern - bow, 1.6) - this.pitch) * ease(stiff * 0.8, dt);
    this.roll += (clamp(Math.atan2(left - right, 0.9), -0.75, 0.75) + clamp(this.turn * 0.24, -0.5, 0.5) - this.roll) * ease(stiff * 0.7, dt);
  }

  private paddle(dt: number, time: number, input: Input | null): void {
    const { x: sx, y: sy } = this.steer(input), p = this.pos, o = this.on, w = this.h.world;
    const fast = !!input && (input.down('ShiftLeft') || input.down('ShiftRight'));
    const top = sy >= 0 ? sy * (fast ? 5.4 : 3.4) : sy * 1.4;
    this.speed += (top - this.speed) * ease(sy !== 0 ? 1.6 : 0.7, dt);
    // a wave lifting the tail pushes the board along
    if (o.amp > 0.5 && o.s > -2 && o.s < 9) this.speed += -9.8 * 0.55 * Math.min(0, this.slope(this.yaw)) * dt;
    this.turn += (-sx * 1.5 - this.turn) * ease(4, dt);
    // waiting for the wave with no hand on the board: it swings round to face the beach
    if (Math.abs(sx) < 0.1 && this.eta < 7 && p.x > 610 && sy < 0.5) this.yaw += clamp(angle(SHORE - this.yaw), -1, 1) * 1.6 * dt;
    this.yaw += this.turn * dt;
    let dx = Math.sin(this.yaw) * this.speed * dt, dz = Math.cos(this.yaw) * this.speed * dt;
    if (o.b > 0.8 && o.s > -2.5 && o.s < 4.2) { dx -= 2.6 * dt * Math.min(1, o.amp); if (Math.random() < dt * 5) this.breakers.splash(p.x, p.y, p.z, 0.4); }       // white water shoves it in
    if (this.floats(p.x + dx, p.z + dz, time)) { p.x += dx; p.z += dz; }
    else if (this.modeTime > 0.6 && (sy !== 0 || this.speed > 0.4)) { this.dismount(); return; }
    p.x = Math.min(p.x, 770);
    w.resolveColliders(p, 0.5);
    this.settle(dt, 9);
    this.pose(Math.abs(sy) > 0.08 || Math.abs(sx) > 0.3 ? 'paddle' : 'prone');
    if (Math.abs(sy) > 0.08 && Math.random() < dt * (fast ? 2.6 : 1.6)) this.sound('splash_small', 0.2, 1.2);
    this.h.swingCam(this.yaw + Math.PI, 0.7, dt);
    if (input?.hit('Space')) {
      if (this.catchable()) this.popUp(sx);
      else if (o.amp > 0.4 && o.b >= 1 && o.s > -2 && o.s < 6) { this.startRide(); this.enter('foam'); this.speed = 5; }
      else this.h.notify(this.eta < 30 ? `还没有浪，下一个大约 ${Math.max(1, Math.round(this.eta))} 秒后到` : '这里等不到浪，划到两个浮标旁边去');
    }
  }

  private startRide(): void {
    this.ride = blank(); this.ride.id = this.wave.id;
    this.carve = 0; this.carveTime = 0;
  }

  /** On the feet: away from the peak, or the way the player leans. */
  private popUp(lean: number): void {
    this.startRide();
    const side = lean > 0.2 ? -1 : lean < -0.2 ? 1 : this.on.along >= 0 ? 1 : -1;       // facing the beach, +z is on the left
    this.ride.side = side;
    this.yaw = SHORE + clamp(angle(this.yaw - SHORE), -0.9, 0.9) * 0.4 + side * 0.45;
    this.speed = Math.max(this.speed, this.wave.speed + 2.2);
    this.turn = 0;
    this.enter('stand'); this.pose('surf');
    this.sound('whoosh', 0.5, 1.2); this.sound('splash_small', 0.4);
    this.once('stand', '站起来了！什么都不按也会自己滑，A D 是转弯');
  }

  private surf(dt: number, time: number, input: Input | null): void {
    const { x: sx, y: sy } = this.steer(input), p = this.pos, o = this.on, r = this.ride;
    const tuck = !!input?.down('KeyC');
    r.time += dt;
    // ---- steering, or finding the line: just under the lip, just ahead of the white water
    const phi = angle(this.yaw - SHORE);
    if (Math.abs(phi) > 0.35) r.side = Math.sign(phi);
    let want = 0;
    if (Math.abs(sx) > 0.12) {
      want = -sx * (2.5 - 0.06 * this.speed);
      if (want * phi > 0) want *= clamp(1 - (Math.abs(phi) - 1.45) / 0.35, 0, 1);      // along the crest is as far as a held key turns: no shooting off the back by accident
    }
    else {
      const line = THREE.MathUtils.degToRad(clamp(56 + 15 * (o.s - 2.3) + (o.b < -2 ? 14 : 0) - (tuck && o.b < 0.2 ? 14 : 0), 8, 96));
      want = clamp(angle(SHORE + r.side * line - this.yaw) * 2.6, -1.5, 1.5);
    }
    this.turn += (want - this.turn) * ease(6, dt);
    this.yaw += this.turn * dt;
    // ---- gravity down the face against the drag of the water
    let a = -9.8 * this.slope(this.yaw) * 0.95 - 0.066 * this.speed * Math.abs(this.speed) + 0.35;
    if (tuck) {
      // crouched: hang back for the lip to come over, stay under it as long as it lets you (it closes in after a few seconds)
      const pace = Math.hypot(this.wave.speed, BREAK.peel) + clamp((o.b - 0.95 - 0.1 * r.tubeNow) * 3, -3, 3);
      a += clamp((pace - this.speed) * 6, -10, 5);
    } else if (sy > 0.1) a += 2.1 * sy; else if (sy < -0.1) a -= this.speed > 4.4 ? 3.2 * -sy : 0;
    else {
      // hands off: as fast as the break itself peels along, a little slower when far ahead of it
      const pace = Math.hypot(this.wave.speed, BREAK.peel) + clamp((o.b + 0.6) * 1.4, -2, 0.3);
      if (this.speed > pace) a += Math.max(-3, (pace - this.speed) * 2);
    }
    if (!tuck && o.b > -0.5 && o.b < 1 && o.s > 0) a += 2.2;          // the pocket sucks the board along
    if (o.s < 0.6 && o.s > -1.6) a += 1.5;                     // and the crest hands a late rider down the face
    this.speed = clamp(this.speed + a * dt, 1.2, 13);
    let vx = Math.sin(this.yaw) * this.speed;
    const vz = Math.cos(this.yaw) * this.speed;
    // the wave carries what sits on its face; a board turned along it is held up by its rail
    const pocket = o.b > -0.7 && o.b < 1.1;      // here the face is steep: a slow board slides down it, under the lip, instead of hanging on the crest
    if (Math.abs(sx) < 0.12 && o.s < 2) vx -= (2 - o.s) * (pocket ? 3 : 0.9);
    p.x += vx * dt; p.z += vz * dt;
    this.vx = vx; this.vz = vz;
    r.dist += this.speed * dt;
    this.settle(dt, 16);
    this.scoreTurns(dt, sx);
    this.trail(dt);

    // ---- the tube: under the falling lip
    const inTube = o.b > 0.3 && o.b < 1.12 && o.s > 0.1 && o.s < 4.4;
    if (inTube) {
      r.tubeNow += dt; r.tube += dt; r.score += dt * (tuck ? 160 : 70);
      if (r.tubeNow > 0.5) this.flash(`浪管 ${r.tubeNow.toFixed(1)} 秒`, 0.4);
    } else if (r.tubeNow > 0) {
      if (r.tubeNow > 0.7) { this.flash(`钻出浪管！${r.tubeNow.toFixed(1)} 秒`); r.tricks.push(`浪管 ${r.tubeNow.toFixed(1)} 秒`); this.sound('chime', 0.4); }
      r.tubeNow = 0;
    }

    const anim: Anim = tuck || inTube ? 'surfTuck' : this.turn < -0.9 ? 'surfToe' : this.turn > 0.9 ? 'surfHeel' : 'surf';
    this.pose(anim);
    // in the tube the view comes round to the beach side, or the lip would hide the rider
    const camAt = (inTube || (tuck && o.b > -0.2)) ? SHORE - r.side * 0.85 : this.yaw + Math.PI + 0.36 * angle(SHORE - this.yaw - Math.PI);
    this.h.swingCam(camAt, inTube ? 2.6 : 1.8, dt);

    // ---- the ways a ride goes on or ends
    if (input?.hit('Space')) { this.jump(); return; }
    if (o.b > 1.12 && o.s > -0.6 && o.s < 5) {
      if (r.tubeNow > 0.25 && !tuck) this.fall('被浪管拍下来了'); else { this.flash('白浪！', 0.8); this.enter('foam'); this.sound('splash_mid', 0.5); }
      return;
    }
    if (o.s < -2.2) { this.endRide(true); return; }                                    // over the back
    if (o.amp < 0.4 || (o.s > 13 && this.speed < 4)) { this.endRide(true); return; }     // the wave has gone on, or died
    if (!this.floats(p.x + Math.sin(this.yaw) * 0.6, p.z + Math.cos(this.yaw) * 0.6, time)) this.beach();
  }

  /** Points for hard turns, more for those made up at the lip. */
  private scoreTurns(dt: number, sx: number): void {
    if (Math.abs(sx) > 0.4 && Math.sign(this.turn) === Math.sign(this.carve || this.turn)) {
      this.carve += this.turn * dt; this.carveTime += dt;
      const a = Math.abs(this.carve);
      if (!this.carved && a > 1.25 && this.on.s < 1.7 && this.on.steep > 0.6) this.trick('浪顶回切', 90);
      else if (!this.carved && a > 2.3) this.trick('大回转', 60);
      else return;
      this.carved = true; this.sound('whoosh', 0.5, 0.9);
    } else { this.carve = 0; this.carveTime = 0; this.carved = false; }
  }

  private trick(name: string, points: number): void {
    this.ride.score += points; this.ride.tricks.push(name);
    this.flash(`${name} +${points}`);
  }

  /** Water thrown from the rail, and the foam line behind the fins. */
  private trail(dt: number): void {
    const p = this.pos, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), hard = Math.min(1, Math.abs(this.turn) / 2.2) * Math.min(1, this.speed / 6);
    const n = dt * (8 + 70 * hard * hard) * Math.min(1, this.speed / 4);
    for (let k = Math.floor(n + Math.random()); k > 0; k--) {
      const side = -Math.sign(this.turn || 1);           // thrown to the outside of the turn
      this.breakers.fan(p.x - fx * 0.75, p.y + 0.05, p.z - fz * 0.75, fx * this.speed * 0.25 + fz * side * 3.6 * hard, fz * this.speed * 0.25 - fx * side * 3.6 * hard, 0.35 + hard);
    }
    if (hard > 0.7 && Math.random() < dt * 2.5) this.sound('splash_small', 0.35, 1.3);
  }

  private whiteWater(dt: number, time: number, input: Input | null): void {
    const { x: sx, y: sy } = this.steer(input), p = this.pos, o = this.on, r = this.ride;
    r.time += dt;
    this.turn += (clamp(angle(SHORE - this.yaw), -1, 1) * 2 - sx * 2.2 - this.turn) * ease(5, dt);
    this.yaw += this.turn * dt;
    const front = 3.4 + sy * 1.2;
    this.speed += (this.wave.speed + 1 - this.speed) * ease(3, dt);
    this.vx = -this.wave.speed - clamp((front - o.s) * 1.6, -3, 3.5); this.vz = Math.cos(this.yaw) * this.speed;
    p.x += this.vx * dt; p.z += this.vz * dt;
    r.dist += Math.hypot(this.vx, this.vz) * dt;
    this.settle(dt, 12);
    p.y += (Math.sin(time * 11) + Math.sin(time * 17.3)) * 0.012;
    if (Math.random() < dt * 14) this.breakers.fan(p.x + 0.6, p.y + 0.1, p.z + (Math.random() - 0.5), -2, (Math.random() - 0.5) * 3, 0.9);
    this.pose('surf');
    this.h.swingCam(this.yaw + Math.PI - 0.35 * r.side, 1.4, dt);
    if (!this.floats(p.x - 0.7, p.z, time)) { this.beach(); return; }
    // still a green wall to the side: ride out of the white water again
    if (o.b < 0.7 && this.modeTime > 0.4) { this.enter('stand'); return; }
    if (o.amp < 0.3 || o.s < -5 || o.s > 12) this.endRide(true);
  }

  // ------------------------------------------------------------------ in the air
  private jump(): void {
    const lip = this.on.s < 1.8 && this.on.steep > 0.5, up = Math.max(0, this.slope(this.yaw)) * this.speed;
    this.vy = 3.7 + up * 0.7 + (lip ? 2.1 : 0) + clamp(this.rise, 0, 2) * 0.3;
    this.airYaw = this.yaw; this.spin = 0; this.airTime = 0;
    this.enter('air'); this.pose('surfAir');
    this.breakers.splash(this.pos.x, this.pos.y, this.pos.z, 0.5);
    this.sound('whoosh', 0.6, 1.4);
  }

  private fly(dt: number, time: number, input: Input | null): void {
    const { x: sx } = this.steer(input), p = this.pos;
    this.airTime += dt; this.ride.time += dt;
    this.vy -= 9.4 * dt;
    // the wave keeps moving under the jump: drift with it, so the landing is on the face
    const want = 2.4;
    p.x += (this.vx * 0.55 - this.wave.speed * 0.45 - clamp((want - this.on.s) * 1.1, -1.5, 3)) * dt; p.z += this.vz * dt; p.y += this.vy * dt;
    this.ride.dist += Math.hypot(this.vx, this.vz) * dt;
    this.turn = -sx * 6.6;
    this.spin += this.turn * dt;
    // no key held: the board eases to the nearest straight landing
    if (Math.abs(sx) < 0.1) { const near = Math.round(this.spin / Math.PI) * Math.PI; this.spin += clamp(near - this.spin, -1, 1) * ease(6, dt); }
    this.yaw = this.airYaw + this.spin;
    this.pitch += (clamp(-this.vy * 0.07, -0.4, 0.4) - this.pitch) * ease(6, dt);
    this.roll += (clamp(-sx * 0.35, -0.4, 0.4) - this.roll) * ease(6, dt);
    this.pose('surfAir');
    const y = this.h.world.waterAt(p.x, p.z, time);
    this.surfaceY = y; this.rise = 0;
    if (p.y > y || this.airTime < 0.12) return;
    p.y = y;
    const halves = Math.round(this.spin / Math.PI), off = Math.abs(this.spin - halves * Math.PI);
    this.breakers.splash(p.x, y, p.z, 0.8); this.sound('splash_mid', 0.6, 1.1);
    if (off > 0.95) { this.fall('没站稳，掉下去了'); return; }
    this.yaw = this.airYaw; this.turn = 0;
    const turns = Math.abs(halves) * 180;
    this.speed = Math.max(this.speed * 0.92, this.wave.speed + 1.5);
    if (turns || this.airTime > 0.75) this.trick(turns ? `腾空 ${turns}` : '腾空', Math.round(this.airTime * 70) + Math.abs(halves) * 110);
    this.enter(this.on.b > 1.15 ? 'foam' : 'stand');
  }

  // ------------------------------------------------------------------ the end of a ride
  private fall(why: string): void {
    this.flash(why, 1.4);
    this.breakers.splash(this.pos.x, this.pos.y, this.pos.z, 1.5);
    this.sound('splash_big', 0.7); this.sound('bubbles', 0.5);
    this.endRide(false, true);
    this.enter('wipe'); this.pose('tread');
  }

  /** Rolled about under water for a moment, then back on the board. */
  private tumble(dt: number, time: number): void {
    const p = this.pos;
    const y = this.h.world.waterAt(p.x, p.z, time);
    p.x -= 2 * dt; p.y = y; this.surfaceY = y;
    this.pitch += (0 - this.pitch) * ease(3, dt); this.roll += (0.2 * Math.sin(time * 3) - this.roll) * ease(3, dt);
    if (this.modeTime > 1.7) { this.speed = 0; this.turn = 0; this.enter('paddle'); this.pose('prone'); this.sound('splash_small', 0.5); }
  }

  private endRide(calm: boolean, quiet = false): void {
    const r = this.ride, total = this.score;
    if (r.time > 0 && r.dist > 8) {
      const best = this.best, record = total > best;
      if (record) this.h.store.set('surf.best', total);
      this.h.store.add('surf.waves');
      if (!quiet || record) {
        const tricks = [...new Set(r.tricks)].slice(0, 3).join('、');
        this.h.notify(`这一浪滑了 ${Math.round(r.dist)} 米${tricks ? `，${tricks}` : ''}，得分 ${total}${record && best ? '，新纪录！' : ''}`);
        if (record) this.sound('chime', 0.6);
      }
    }
    this.ride = blank();
    if (calm) { this.speed = Math.min(this.speed, 3); this.turn = 0; this.enter('paddle'); this.pose('prone'); }
  }

  /** Rode it all the way in: step off onto the sand. */
  private beach(): void {
    this.endRide(false);
    this.pos.y = this.surfaceY;
    const pl = this.h.player, w = this.h.world;
    pl.endPose(this.pos.x, this.pos.z, w.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6));
    pl.yaw = SHORE;
    this.enter('carry'); this.ashore = true;
    this.sound('splash_small', 0.5);
  }

  /** Board and rider where they are now. */
  private place(dt: number): void {
    const p = this.pos, pl = this.h.player, m = this.boards[this.kind];
    m.position.set(p.x, p.y, p.z);
    m.quaternion.setFromEuler(E.set(this.pitch, this.yaw, this.roll, 'YXZ'));
    if (this.mode === 'wipe') {
      const t = this.modeTime, under = Math.sin(Math.min(1, t / 1.5) * Math.PI);
      seat(pl, p.x + 0.9, p.y - 1.1 - 0.9 * under, p.z + 0.4, this.yaw + t * 2.2, under * 1.3, under * 0.6);
      return;
    }
    V.set(0, DECK, 0).applyQuaternion(m.quaternion);
    seat(pl, p.x + V.x, p.y + V.y, p.z + V.z, this.yaw, this.pitch, this.roll);
    pl.vel.set(this.vx, 0, this.vz);
    void dt;
  }

  // ------------------------------------------------------------------ odds and ends
  private washSound(time: number): void {
    const cam = this.h.camera.position;
    this.washes.forEach((e, i) => {
      const w = waveAt(i + (time % BREAK.period < BREAK.breakAt ? 1 : 0), time, this.tmpW), front = BREAK.peel * (w.age - BREAK.breakAt);
      if (w.height < 0.2 || front < 0) { e.volume = 0; return; }
      const z = clamp(cam.z, w.peakZ - Math.min(front, 90), w.peakZ + Math.min(front, 90));
      e.setPosition(w.x + BREAK.bend * (z - w.peakZ) ** 2 - 2, 1, z);
      e.volume = 1.5 * Math.min(1, w.height / 2) * Math.min(1, front / 12);
    });
  }

  private sound(name: string, volume: number, rate = 1): void { this.h.audio.play(name as ShotName, { volume, rate }); }
  private once(id: string, text: string): void { if (!this.said.has(id)) { this.said.add(id); this.h.notify(text); } }
  private flash(text: string, seconds = 1.5): void {
    this.toast.textContent = text; this.toast.classList.add('show'); this.toastFor = seconds;
  }
}

const E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3();
const A = new THREE.Vector3(), B = new THREE.Vector3(), PQ = new THREE.Quaternion(), BQ = new THREE.Quaternion();
/** Turn a bone so that the joint at its end lies in the given world direction. */
function aim(bone: THREE.Object3D, tip: THREE.Object3D, dir: THREE.Vector3): void {
  bone.updateWorldMatrix(true, true);
  A.setFromMatrixPosition(bone.matrixWorld); B.setFromMatrixPosition(tip.matrixWorld).sub(A).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(B, dir.normalize());
  bone.parent!.getWorldQuaternion(PQ); bone.getWorldQuaternion(BQ);
  bone.quaternion.copy(PQ.invert()).multiply(turn).multiply(BQ);
}
