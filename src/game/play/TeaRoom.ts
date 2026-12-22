import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { CUES, TABLE } from '../../player/character/poses';
import { G } from '../../render/globals';
import type { TeaSpot } from '../../world/isles/TeaHouse';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from './kit';
import { write } from './pianoSongs';

// What stands in the house, in its own metres from the middle of the floor (tools/blender/scenery_teahouse.py): the zither
// with its strings, the round tea table, the bench before the round window.
const STRINGS = { z: -1.36, y: 0.776, step: 0.0185, right: 0.4, near: 0.24, far: -0.44 };
const TABLE_AT = { x: 1.93, z: 0.3, top: 0.68 }, CUP_HIGH = 0.046, FULL = 0.037, SIPS = 3;
type Kind = 'zither' | 'tea' | 'window';
interface Seat { kind: Kind; x: number; z: number; top: number; yaw: number; text: string; n: number }
const SEATS: Seat[] = [
  { kind: 'zither', x: 0, z: -0.7, top: 0.45, yaw: Math.PI, text: '坐到古琴前', n: 0 },
  { kind: 'tea', x: TABLE_AT.x - 0.7, z: TABLE_AT.z, top: 0.45, yaw: Math.PI / 2, text: '坐下喝茶', n: 0 },
  { kind: 'tea', x: TABLE_AT.x, z: TABLE_AT.z - 0.7, top: 0.45, yaw: 0, text: '坐下喝茶', n: 1 },
  { kind: 'tea', x: TABLE_AT.x, z: TABLE_AT.z + 0.7, top: 0.45, yaw: Math.PI, text: '坐下喝茶', n: 2 },
  { kind: 'window', x: 0.19, z: 1.55, top: 0.5, yaw: 0, text: '坐到圆窗边', n: 0 },
  { kind: 'window', x: 0.91, z: 1.55, top: 0.5, yaw: 0, text: '坐到圆窗边', n: 1 },
];
/** Waiting at the window for the fireworks: until when, and from when the time slows down again (hours). */
const SHOW = { slow: 20.45, to: 20.76, over: 21.6 };
/** Pouring, seconds: the hand is at the pot, the pot over the cup, tea runs, stops, the pot stands again, the hand has left it. */
const POUR = { grab: 0.55, over: 1.25, run: 1.6, stop: 3.1, home: 4.0, end: 4.5 };
const HOURS = '子丑寅卯辰巳午未申酉戌亥';

interface Note { t: number; d: number; f: number; z: number; x: number; v: number; bass: boolean }
interface Tune { name: string; by: string; notes: Note[]; length: number }

/** A tune for the zither: the melody on the stopped strings, now and then an open one under it. */
function tune(name: string, by: string, beat: number, melody: string, low: string): Tune {
  const notes = [...write(melody, 'R', 0.8), ...write(low, 'L', 0.6)].map((b): Note => {
    const key = b.key - 12, bass = b.hand === 'L', high = THREE.MathUtils.clamp((key - 48) / 19, 0, 1);
    return { t: b.at * beat, d: b.len * beat, f: 440 * 2 ** ((key - 69) / 12), v: b.v, bass, z: STRINGS.z + (bass ? -2.4 : -0.5 + 3 * high) * STRINGS.step, x: STRINGS.far + (STRINGS.near - STRINGS.far) * ((key * 5) % 7 / 6 * 0.45 + high * 0.55) };
  }).sort((a, b) => a.t - b.t);
  return { name, by, notes, length: Math.max(...notes.map((n) => n.t + n.d)) + 1.5 };
}
const TUNES: (() => Tune)[] = [
  () => tune('听潮', '岛上的曲子', 0.82, `
    C4/2 G4/1 A4 | C5/3 A4/1 | G4/1 F4/.5 G4 D4/2 | F4/1 G4 C4/2 | C4/1 D4/.5 F4 G4/2 | A4/1 C5/.5 D5 C5/2 | A4/.5 C5 A4 G4 F4/1 D4 | C4/4 |
    F4/2 C5/1 D5 | F5/3 D5/1 | C5/1 A4/.5 C5 G4/2 | A4/1 G4/.5 F4 D4/2 | F4/1 G4/.5 A4 C5/2 | D5/1 C5/.5 A4 G4/2 | F4/.5 G4 A4 G4 F4/1 D4 | F4/4 | F5/4`,
  'F3/4 F3 C3 F3 | C3 F3 D3 C3 | F3 D3 C3 D3 | F3 C3 D3 F3 | F3'),
  () => tune('茉莉花', '江苏民歌', 0.78, `
    A4/1 A4/.5 C5 D5 F5 F5 D5 | C5/1 C5/.5 D5 C5/2 | A4/1 A4/.5 C5 D5 F5 F5 D5 | C5/1 C5/.5 D5 C5/2 |
    C5/1 C5 C5 A4/.5 C5 | D5/1 D5 C5/2 | A4/1 G4/.5 A4 C5/1 A4/.5 G4 | F4/1 F4/.5 G4 F4/2 |
    A4/.5 G4 F4 A4 G4/1.5 A4/.5 | C5/1 D5/.5 F5 C5/2 | G4/1 A4/.5 C5 G4 A4 F4 D4 | C4/2 D4/1 F4 | G4/1.5 A4/.5 F4 G4 F4 D4 | C4/4`,
  'F3/4 C3 F3 C3 | F3 D3 C3 F3 | D3 F3 G3 C3 | D3 C3'),
  () => tune('送别', '约翰·奥德威曲', 0.74, `
    C5/1 A4/.5 C5 F5/2 | D5/1 F5 C5/2 | C5/1 F4/.5 G4 A4/1 G4/.5 F4 | G4/4 | C5/1 A4/.5 C5 F5/1.5 E5/.5 | D5/1 F5 C5/2 | C5/1 G4/.5 A4 A#4/1.5 E4/.5 | F4/4 |
    D5/1 F5 F5/2 | E5/1 D5/.5 E5 F5/2 | D5/.5 E5 F5 D5 D5 C5 A4 F4 | G4/4 | C5/1 A4/.5 C5 F5/1.5 E5/.5 | D5/1 F5 C5/2 | C5/1 G4/.5 A4 A#4/1.5 E4/.5 | F4/4`,
  'F3/4 D3 F3 C3 | F3 D3 C3 F3 | D3 C3 D3 C3 | F3 D3 C3 F3'),
];

const V = new THREE.Vector3(), W = new THREE.Vector3(), AT = new THREE.Vector3(), AHEAD = new THREE.Vector3(), SIDE = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0);
const STICK = new THREE.Vector3(), KNUCKLES = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), SIZE = new THREE.Vector3();
/** the axis everything in the sky turns about (Sky.update): the outer rings of the sphere turn about it as well */
const POLE = new THREE.Vector3(0, Math.sin(0.5), -Math.cos(0.5));
/** the handle and the tip of the spout of the pot (its spout is on -X) */
const HANDLE = new THREE.Vector3(0.095, 0.046, 0), SPOUT = new THREE.Vector3(-0.104, 0.077, 0);

/**
 * The tea house 听潮轩 on 石门岛: playing the zither, pouring tea and drinking it, waiting at the round window for the
 * fireworks over the bay, and the armillary sphere before the house, whose sighting tube comes to rest on the sun.
 */
export class TeaRoom implements Toy {
  private at: Seat | null = null;
  private off: { x: number; y: number; z: number } | null = null;
  // the zither
  private no = 0;
  private song: Tune | null = null;
  private t = 0;
  private next = 0;
  private hand = { R: { x: STRINGS.right, y: 0, z: STRINGS.z, w: 0 }, L: { x: -0.1, y: 0, z: STRINGS.z, w: 0 } };
  // the tea
  private cups: THREE.InstancedMesh[];
  private fills: THREE.InstancedMesh[];
  private pot: THREE.Group;
  private stream: THREE.Group;
  private left = [0, 0, 0];
  private act: { kind: 'pour' | 'sip'; t: number; heard: boolean } | null = null;
  private potHome = new THREE.Vector3();
  private potYaw = 0;
  private palm = new THREE.Object3D();
  private drunk = 0;
  // the window
  private wait = false;
  private begun = 0;
  // the sphere
  private outer: THREE.Group; private inner: THREE.Group;
  private spin = 0; private turn = 0.6; private whirl = 0; private roll = 0;
  private push = -1;
  private readonly axis = new THREE.Quaternion().setFromUnitVectors(UP, POLE);

  constructor(private ctx: PlayCtx, private spot: TeaSpot) {
    const { models, group } = ctx, s = spot.sphere, room = new THREE.Sphere(new THREE.Vector3(spot.x, spot.y + 1, spot.z), 4);
    this.cups = models.spawnMany('teaCup', 3); this.fills = models.spawnMany('teaFill', 3);
    for (const m of [...this.cups, ...this.fills]) { m.frustumCulled = true; m.boundingSphere = room; group.add(m); }
    this.pot = models.spawn('teaPot'); this.stream = models.spawn('teaStream');
    this.stream.visible = false;
    this.outer = models.spawn('armilOuter'); this.inner = models.spawn('armilInner');
    const bead = models.spawn('armilSun');
    bead.position.y = 0.478; this.inner.add(bead);
    for (const g of [this.outer, this.inner]) g.position.set(s.x, s.y, s.z);
    group.add(this.pot, this.stream, this.outer, this.inner);
    this.world(TABLE_AT.x, TABLE_AT.top + 0.024, TABLE_AT.z, this.potHome); this.potYaw = spot.yaw;
    this.stand();
    for (let i = 0; i < 3; i++) this.cup(i, null, 0);
    this.rest(0);
  }

  /** From the house's metres to the world, and a point of the world in the house's. */
  private world(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const s = this.spot, c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    return out.set(s.x + x * c + z * n, s.y + y, s.z + z * c - x * n);
  }

  private get upcoming(): Tune { return (this.tunes[this.no % TUNES.length] ??= TUNES[this.no % TUNES.length]()); }
  private tunes: Tune[] = [];

  // ---------------------------------------------------------------- sitting down
  offer(player: Player): Offer | null {
    const p = player.pos, s = this.spot.sphere, d = Math.hypot(p.x - s.x, p.z - s.z);
    if (d < 1.5 && d > 0.3 && Math.abs(p.y + 1.5 - s.y) < 0.7) return this.push < 0 ? { text: '转动浑天仪', act: () => this.whirlOff(player), at: null } : null;
    if (Math.hypot(p.x - this.spot.x, p.z - this.spot.z) > 4 || Math.abs(p.y - this.spot.y) > 0.8) return null;
    let best: Seat | null = null, near = 0.95;
    for (const q of SEATS) { this.world(q.x, 0, q.z, V); const l = Math.hypot(V.x - p.x, V.z - p.z); if (l < near) { near = l; best = q; } }
    if (!best) return null;
    const q = best;
    return { text: q.text, at: null, act: () => { this.world(q.x, q.top, q.z, V); player.sitOn(V.x, V.z, V.y, this.spot.yaw + q.yaw); } };
  }

  private seat(): Seat | null {
    const pl = this.ctx.player, pose = pl.posing, p = pl.pos;
    if ((pose !== 'chair' && pose !== 'chairTable' && pose !== 'chairSip') || Math.hypot(p.x - this.spot.x, p.z - this.spot.z) > 4 || Math.abs(p.y - this.spot.y) > 0.8) return null;
    return SEATS.find((q) => { this.world(q.x, 0, q.z, V); return Math.hypot(V.x - p.x, V.z - p.z) < 0.5 && Math.cos(pl.yaw - this.spot.yaw - q.yaw) > 0.9; }) ?? null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const at = this.at;
    if (!at) return;
    if (at.kind === 'zither') {
      offer(this.song ? `换一首《${this.upcoming.name}》` : `弹《${this.upcoming.name}》`, () => this.play());
      hint(this.song ? `正在弹《${this.song.name}》· ${this.song.by} · 按移动键起身` : '按 E 弹一首古琴曲 · 按移动键起身');
    } else if (at.kind === 'tea') {
      if (this.act) { hint(this.act.kind === 'pour' ? '正在倒茶' : '正在喝茶'); return; }
      if (this.left[at.n] > 0) offer('喝一口茶', () => this.sip()); else offer(this.drunk ? '再倒一杯茶' : '倒一杯茶', () => this.pour());
      hint('坐在茶桌旁 · 按移动键起身');
    } else if (this.wait) {
      hint('时间随着潮水飞快流过 · 按移动键起身'); offer('就停在这一刻', () => { this.wait = false; });
    } else {
      const h = this.ctx.hour();
      if (h < SHOW.slow || h > SHOW.over) offer('等海湾的烟花', () => { this.wait = true; this.begun = 0; });
      hint('坐在圆窗边看海 · 按移动键起身');
    }
  }

  // ---------------------------------------------------------------- the zither
  private play(): void {
    if (!this.song) this.ctx.face(this.ctx.player.yaw, 0.32, 0.8);
    this.song = this.upcoming; this.no++;
    this.t = -0.9; this.next = 0;
  }

  private playOn(dt: number): void {
    const s = this.song!;
    this.t += dt;
    // sounds are ordered a moment early and start on the dot, however uneven the frames are
    while (this.next < s.notes.length && s.notes[this.next].t <= this.t + 0.12) {
      const n = s.notes[this.next++];
      this.world(0, STRINGS.y, STRINGS.z, V);
      this.ctx.synth.zither(V.x, V.y, V.z, n.f, n.v * (0.92 + Math.random() * 0.14), Math.max(0, n.t - this.t), n.bass ? 0 : n.d, !n.bass && n.d > 1.4 ? 2 : 0);
    }
    this.ctx.audio.duck(0.04, 1.5);
    if (this.t > s.length) { this.song = null; this.ctx.notify(`《${s.name}》弹完了，余音还在屋里`); }
  }

  /** The right hand plucks near the bridge, a string at a time; the left goes along the strings to where each note is stopped. */
  private hands(dt: number): void {
    const s = this.song, t = this.t;
    let last: Note | undefined, next: Note | undefined, sung: Note | undefined, coming: Note | undefined;
    if (s) for (const n of s.notes) {
      if (n.t <= t) { last = n; if (!n.bass) sung = n; } else { next ??= n; if (!n.bass) { coming = n; break; } }
    }
    const since = last ? t - last.t : 9, until = next ? next.t - t : 9, R = this.hand.R, L = this.hand.L;
    // right: over the string that comes next, down on to it, and off to the player's side after it
    const go = 1 - Math.exp(-dt * 16), to = until < 0.22 || since > 0.2 ? next ?? last : last, flick = smooth(0, 0.05, since) * (1 - smooth(0.08, 0.3, since));
    R.z += ((to?.z ?? STRINGS.z + 0.02) + flick * 0.022 - R.z) * go;
    R.x += (STRINGS.right + (to?.bass ? 0.03 : 0) - R.x) * go;
    R.y += ((until < 0.09 || since < 0.05 ? 0 : 0.016 + 0.012 * Math.min(1, since)) - R.y) * (1 - Math.exp(-dt * 26));
    // left: slides on while the note sounds, lifts a little on its way to the next
    const slide = coming && coming.t - t < 0.28 ? coming : sung ?? coming, d = (slide?.x ?? -0.1) - L.x, tremble = sung && sung.d > 1 && since > 0.45 && since < sung.d ? Math.sin(t * 34) * 0.0035 : 0;
    L.x += d * (1 - Math.exp(-dt * 11));
    L.z += ((slide?.z ?? STRINGS.z) - L.z) * (1 - Math.exp(-dt * 11));
    L.y += (Math.min(0.02, Math.abs(d) * 0.25) - L.y) * (1 - Math.exp(-dt * 18));
    const yaw = this.spot.yaw, pl = this.ctx.player;
    AHEAD.set(-Math.sin(yaw), 0, -Math.cos(yaw)); SIDE.set(Math.cos(yaw), 0, -Math.sin(yaw));
    for (const [side, h, shake] of [['R', R, 0], ['L', L, tremble]] as const) {
      h.w = Math.min(1, h.w + dt * 1.8);
      const k = side === 'L' ? 1 : -1;
      this.world(h.x + shake, STRINGS.y + 0.052 + h.y, h.z + 0.075, AT);
      KNUCKLES.copy(AHEAD).addScaledVector(SIDE, k * 0.3); KNUCKLES.y = -0.42 - h.y * 4; KNUCKLES.normalize();
      STICK.crossVectors(DOWN, KNUCKLES).multiplyScalar(k).normalize();
      pl.character.reach(side, AT, { palm: true, stick: STICK, knuckles: KNUCKLES, weight: smooth(0, 1, h.w) });
      pl.character.fingers(side, side === 'R' ? 0.22 + flick * 0.35 : 0.16, smooth(0, 1, h.w) * 0.8);
    }
  }

  // ---------------------------------------------------------------- the tea
  /** Where the cup of a place stands, seen from whoever sits there (as the glasses of the restaurant do, for the same movement). */
  private place(n: number, out: THREE.Vector3): THREE.Vector3 {
    const q = SEATS[1 + n], back = 0.2 * this.ctx.player.character.height, ahead = 0.19 + TABLE.glass[1] - TABLE.plate, right = -TABLE.glass[0], f = [Math.sin(q.yaw), Math.cos(q.yaw)];
    return this.world(q.x + f[0] * (back + ahead) - f[1] * right, TABLE_AT.top, q.z + f[1] * (back + ahead) + f[0] * right, out);
  }

  /** Draws a cup and the tea in it, on the table or (with `held`) in the hand. */
  private cup(n: number, held: THREE.Matrix4 | null, fill: number): void {
    const m = held ?? M.compose(this.place(n, V), Q.identity(), ONE);
    for (const c of this.cups) { c.setMatrixAt(n, m); c.instanceMatrix.needsUpdate = true; }
    const h = 0.013 + (FULL - 0.013) * fill, r = fill > 0.01 ? 0.017 + 0.0165 * smooth(0, 1, (h - 0.013) / (CUP_HIGH - 0.013)) : 0.0001;
    FILL.makeScale(r, 1, r).setPosition(0, h, 0).premultiply(m);
    for (const c of this.fills) { c.setMatrixAt(n, FILL); c.instanceMatrix.needsUpdate = true; }
  }
  private get level(): number { return this.at ? this.left[this.at.n] / SIPS : 0; }

  private stand(): void { this.pot.position.copy(this.potHome); this.pot.rotation.set(0, this.potYaw, 0); }

  private pour(): void {
    if (this.act || !this.at) return;
    this.act = { kind: 'pour', t: 0, heard: false };
    this.ctx.face(this.ctx.player.yaw, 0.3, 0.7);
  }

  private sip(): void {
    if (this.act || !this.at) return;
    this.act = { kind: 'sip', t: 0, heard: false };
    this.ctx.player.poseSwap('chairSip');
    // a marker in the right palm that the cup follows
    const c = this.ctx.player.character;
    c.attach(this.palm, 'handR');
    this.palm.parent?.getWorldScale(V.set(1, 1, 1));
    const k = 1 / (V.x || 1);
    this.palm.position.set(-0.04 * k, 0.095 * k, 0);
  }

  private stepTea(dt: number): void {
    const a = this.act, n = this.at!.n, pl = this.ctx.player;
    if (!a) return;
    a.t += dt;
    const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
    if (a.kind === 'pour') {
      const t = a.t, up = smooth(POUR.grab, POUR.over, t) * (1 - smooth(POUR.stop + 0.25, POUR.home, t)), tilt = 0.78 * smooth(POUR.over - 0.1, POUR.run + 0.05, t) * (1 - smooth(POUR.stop - 0.1, POUR.stop + 0.35, t));
      // the tip of the spout goes over the cup, wherever the tilt puts the rest
      this.pot.rotation.set(0, pl.yaw, tilt, 'YXZ');
      const over = this.place(n, W); over.y += CUP_HIGH + 0.062;
      over.sub(V.copy(SPOUT).applyQuaternion(this.pot.quaternion));
      this.pot.position.lerpVectors(this.potHome, over, up); this.pot.position.y += Math.sin(Math.PI * up) * 0.03;
      const run = t > POUR.run && t < POUR.stop, full = smooth(POUR.run + 0.1, POUR.stop, t);
      this.stream.visible = run;
      if (run) {
        this.pot.updateMatrixWorld(true);
        const tip = V.copy(SPOUT).applyMatrix4(this.pot.matrixWorld), low = this.place(n, AT).y + 0.014 + (FULL - 0.014) * full;
        this.stream.position.copy(tip); this.stream.scale.set(1, Math.max(0.01, (tip.y - low) * smooth(POUR.run, POUR.run + 0.12, t)), 1);
        if (!a.heard) { a.heard = true; this.ctx.audio.playAt('pour', tip.x, tip.y, tip.z, 0.5, 2, 14); }
      }
      this.cup(n, null, full);
      const w = smooth(0.05, POUR.grab, t) * (1 - smooth(POUR.home + 0.05, POUR.end, t));
      this.pot.updateMatrixWorld(true);
      AT.copy(HANDLE).applyMatrix4(this.pot.matrixWorld);
      STICK.set(0, 1, 0).applyQuaternion(this.pot.quaternion);
      KNUCKLES.set(fx - fz * 0.55, -0.1, fz + fx * 0.55).normalize();
      pl.character.reach('L', AT, { stick: STICK, knuckles: KNUCKLES, weight: w });
      pl.character.fingers('L', 0.25 + 0.5 * smooth(POUR.grab - 0.15, POUR.grab + 0.05, t), w);
      if (t >= POUR.end) { this.act = null; this.left[n] = SIPS; this.stand(); }
      return;
    }
    const c = CUES.chairSip.at, t = a.t, held = smooth(c.grab, c.grab + 0.12, t) * (1 - smooth(c.down, c.down + 0.14, t));
    const tip = smooth(c.lips - 0.1, c.tipped, t) * (1 - smooth(c.lowered - 0.3, c.lowered, t)), home = this.place(n, W);
    const hand = this.palm.getWorldPosition(V);
    // the palm holds the cup by its side: tipping lowers the rim towards the mouth and leaves the gripped middle in the hand
    AT.set(hand.x + fz * 0.035, hand.y + tip * 0.02 - 0.01, hand.z - fx * 0.035);
    Q.setFromEuler(E.set(-tip * 0.95 * held, pl.yaw, 0, 'YXZ'));
    AT.sub(SIZE.set(0, 0.026, 0).applyQuaternion(Q));
    AT.lerpVectors(home, AT, held);
    if (t > c.tipped && !a.heard) { a.heard = true; this.left[n]--; this.ctx.audio.playAt('gulp', hand.x, hand.y, hand.z, 0.4, 2, 12); }
    this.cup(n, HELD.compose(AT, Q, ONE), this.level);
    if (t >= CUES.chairSip.length) {
      this.act = null;
      this.cup(n, null, this.level);
      pl.poseSwap('chairTable');
      if (this.left[n] <= 0 && ++this.drunk === 1) this.ctx.notify('一杯热茶下肚，海风也暖了');
    }
  }

  // ---------------------------------------------------------------- the armillary sphere
  private whirlOff(player: Player): void {
    const s = this.spot.sphere, dx = s.x - player.pos.x, dz = s.z - player.pos.z, d = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), r = 1.02;
    player.startPose('idle', { x: s.x - dx / d * r, z: s.z - dz / d * r, y: s.y - 1.5, yaw, duration: 1.7 });
    if (player.state !== 'pose') return;
    this.push = 0;
  }

  private rest(blend: number): void {
    // the sighting tube looks at the sun, by night down through the earth
    Q2.setFromUnitVectors(UP, G.uSunDisc.value);
    if (blend > 0) { Q.setFromAxisAngle(V.set(1, 0, 0), this.roll).multiply(this.axis); this.inner.quaternion.slerpQuaternions(Q2, Q, blend); } else this.inner.quaternion.copy(Q2);
    this.outer.quaternion.copy(this.axis).multiply(Q.setFromAxisAngle(UP, this.turn));
  }

  private sphere(dt: number): void {
    const s = this.spot.sphere, pl = this.ctx.player;
    if (this.push >= 0) {
      const was = this.push;
      this.push += dt;
      if (was < 0.5 && this.push >= 0.5) { this.spin = 5.2; this.whirl = 1; this.ctx.synth.ding(s.x, s.y, s.z, 0.5, 0.35); }
      if (this.push < 1.5 && pl.posing) {
        // the palm lies on the rings where they come up on the near side, and strokes them round
        const k = smooth(0.4, 0.85, this.push), fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), w = smooth(0, 0.38, this.push) * (1 - smooth(1.0, 1.45, this.push)), a = -0.35 + k * 0.85, out = 0.42;
        const px = -fx * Math.cos(a) + -fz * Math.sin(a), pz = -fz * Math.cos(a) + fx * Math.sin(a);
        AT.set(s.x + px * out, s.y + 0.4 + (1 - w) * 0.1, s.z + pz * out);
        KNUCKLES.set(-px, 0.95, -pz).normalize();
        STICK.crossVectors(V.set(-px, -1, -pz).normalize(), KNUCKLES).negate().normalize();
        pl.character.reach('R', AT, { palm: true, stick: STICK, knuckles: KNUCKLES, weight: w });
      }
      if (this.push > 1.7 && this.whirl <= 0) {
        this.push = -1;
        const h = this.ctx.hour(), name = HOURS[Math.floor(((h + 1) % 24) / 2)];
        this.ctx.synth.ding(s.x, s.y, s.z, 0.9, 0.3);
        this.ctx.notify(G.uSunDisc.value.y > 0 ? `铜环停住了，小金珠正对着太阳：现在是${name}时` : `铜环停住了，小金珠指着海平线下的太阳：现在是${name}时`);
      }
    }
    if (pl.pos.distanceToSquared(this.outer.position) > 60 * 60 && this.whirl <= 0) return;
    this.turn += this.spin * dt; this.roll += this.spin * 0.8 * dt;
    this.spin *= Math.exp(-dt * 0.55); if (this.spin < 0.05) this.spin = 0;
    if (this.whirl > 0 && this.spin < 1.1) this.whirl = Math.max(0, this.whirl - dt / 2.2);
    this.rest(smooth(0, 1, this.whirl));
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, _time: number, _input: Input | null): void {
    const pl = this.ctx.player;
    this.sphere(dt);
    if (this.off && this.stepOff(this.off, dt)) this.off = null;
    if (!this.at && pl.pos.distanceToSquared(V.set(this.spot.x, this.spot.y, this.spot.z)) > 100) return;
    const at = this.seat();
    if (at !== this.at) {
      if (this.at) this.leave(this.at, !at);
      this.at = at;
      this.hand.R.w = this.hand.L.w = 0;
      if (at?.kind === 'tea') {
        // the pot stands on the tray at the left hand of whoever sits down
        const f = [Math.sin(at.yaw), Math.cos(at.yaw)], back = 0.2 * pl.character.height + 0.3;
        this.world(at.x + f[0] * back + f[1] * 0.06, TABLE_AT.top + 0.024, at.z + f[1] * back - f[0] * 0.06, this.potHome);
        this.potYaw = this.spot.yaw + at.yaw; this.stand(); this.cup(at.n, null, this.level);
      }
    }
    if (!at) return;
    if (pl.posing === 'chair' && at.kind !== 'window') pl.poseSwap('chairTable');
    if (at.kind === 'zither') { if (this.song) this.playOn(dt); this.hands(dt); }
    else if (at.kind === 'tea') this.stepTea(dt);
    else if (this.wait) this.waiting(dt);
  }

  private waiting(dt: number): void {
    this.begun += dt;
    const left = (SHOW.to - this.ctx.hour() + 24) % 24, fast = left - (SHOW.to - SHOW.slow);
    if (left > 23.5 || left < 0.01) { this.wait = false; this.ctx.notify('快九点了，看着海湾那边'); return; }
    const pace = fast > 0 ? Math.min(3.2, 0.16 + fast * 1.1) : 0.12;
    this.ctx.hurry(Math.min(left, dt * pace * smooth(0, 1.2, this.begun)));
  }

  private leave(from: Seat, up: boolean): void {
    this.song = null; this.wait = false; this.act = null;
    this.stream.visible = false; this.stand();
    if (from.kind === 'tea') this.cup(from.n, null, this.left[from.n] / SIPS);
    if (!up) return;
    // there is no room to stand between a seat and its table: out beside it or behind it
    const w = this.ctx.world, floor = this.spot.y;
    for (const [ahead, right] of [[0, 0.55], [0, -0.55], [-0.5, 0.35], [-0.5, -0.35], [-0.6, 0], [0.1, 0.8], [0.1, -0.8]]) {
      const f = [Math.sin(from.yaw), Math.cos(from.yaw)];
      this.world(from.x + f[0] * ahead - f[1] * right, 0, from.z + f[1] * ahead + f[0] * right, V);
      if (w.blocked(V.x, V.z, 0.26, floor) || Math.abs(w.groundAt(V.x, V.z, floor + 0.3) - floor) > 0.12) continue;
      this.off = { x: V.x, y: floor, z: V.z };
      return;
    }
  }
  /** Moves there while the body is getting up; true once the player stands (or went off some other way). */
  private stepOff(to: { x: number; y: number; z: number }, dt: number): boolean {
    const p = this.ctx.player;
    if (Math.hypot(p.pos.x - to.x, p.pos.z - to.z) > 1.5) return true;           // carried off somewhere else
    if (p.state === 'pose' && p.posing === null) { const k = 1 - Math.exp(-dt * 7); p.pos.x += (to.x - p.pos.x) * k; p.pos.z += (to.z - p.pos.z) * k; return false; }
    if (p.state === 'ground' || p.state === 'air') p.pos.set(to.x, p.state === 'air' ? Math.max(to.y, p.pos.y - 0.6) : to.y, to.z);
    return true;
  }
}
const HELD = new THREE.Matrix4(), FILL = new THREE.Matrix4();
