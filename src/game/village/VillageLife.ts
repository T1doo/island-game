import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import { loadKit, type Door, type Kit, type Villa } from '../../villa/Villa';
import { HOUSES, ofHouse, STEP_DOWN, VILLAGE, type House } from '../../world/village/plan';
import type { Offer } from '../Interact';
import type { Islanders } from '../npc/Islanders';
import type { Npc } from '../npc/Npc';
import type { PlayCtx, Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import type { Puffs } from '../vehicles/fx';
import { DOORSTEP, HOMES, OUT } from './lines';

export interface VillageHost { puffs: () => Puffs; people: () => Islanders | undefined; sound: (name: string) => void }

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
type V3 = [number, number, number];
const P = new THREE.Vector3(), Q = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();

/** When the lamps of each house go on and off, in the order of HOUSES. Fishermen and guides are up before the sun. */
const LIT: { on: number; off: number; early?: number }[] = [
  { on: 18.05, off: 22.1, early: 5.5 }, { on: 18.4, off: 22.6, early: 5.2 }, { on: 18.75, off: 23.2 }, { on: 19.05, off: 23.0 },
  { on: 18.6, off: 23.6 }, { on: 18.25, off: 22.3, early: 4.4 }, { on: 18.9, off: 22.5, early: 4.8 }, { on: 19.45, off: 21.75 },
];
/** The tops of the chimneys, tools/villa/villa_village.py, in the metres of each house: x, height over its floor, z; and when a fire burns under them. */
const CHIMNEYS: { house: string; at: V3; from: number; to: number; morning?: [number, number] }[] = [
  { house: 'hai', at: [5.29, 8.15, -1.3], from: 17.2, to: 20.6, morning: [5.6, 7.2] }, { house: 'liu', at: [-4.17, 8.4, -1.2], from: 17.8, to: 20.4 }, { house: 'mi', at: [-4.07, 8.35, -1.2], from: 18.2, to: 20 },
  { house: 'tang', at: [4.17, 8.95, -1.6], from: 18.6, to: 20.8 }, { house: 'gui', at: [4.33, 8.1, -1.1], from: 16.8, to: 21.6, morning: [6.4, 8] }, { house: 'peng', at: [-4.07, 7.7, -1.4], from: 17.6, to: 21.4, morning: [4.4, 5.6] },
  { house: 'shi', at: [-4.23, 8.35, 0], from: 18, to: 21.8, morning: [4.8, 6] },
];
/** The well (`outdoors` in villa_village_rooms.py; its measures: village_yard.py): the drum's axis, how far the bucket hangs under it, and at the bottom. */
const WELL = { x: 3.5, z: -1, yaw: 12 * Math.PI / 180, axis: 1.43, up: 0.2, down: 1.42, crank: 0.3, hand: 1.065 }, PULLS = 6, PULL = 0.85, DROP = 1.7, FILL = 1.5, CAN = 6;
/** 石头's chopping block and 海婶's washing line, in the metres of their houses. */
const BLOCK = { house: 'shi', x: -5, z: 3.4, top: 0.424 }, LOGS = 5, LAY = 0.7, SWING = 0.95, HIT = 0.56;
const LINE = { house: 'hai', x: -1.4, z: -6.3, wire: 1.985, long: 5, basket: [0.62, -4.95] as [number, number] }, FOLD = 1.7;
const WASH: { n: string; x: number; z: number; w: number }[] = [
  { n: 'v_wash_sheet', x: -1.45, z: 0.36, w: 0.55 }, { n: 'v_wash_shirt', x: 0.0, z: 0.36, w: 0.1 }, { n: 'v_wash_towel', x: 1.2, z: 0.36, w: 0.2 }, { n: 'v_wash_quilt', x: -0.7, z: -0.36, w: 0.45 }, { n: 'v_wash_cloth', x: 0.9, z: -0.36, w: 0.24 },
];
const POUR = 2.8;
/** Seconds until somebody who is in answers, and for how long they stay at the door by themselves. */
const ANSWER = 1.9, STAY = 45;

const house = (id: string): House => HOUSES.find((h) => h.id === id)!;
/** The turn of a house and of what stands in it, about y. */
const turn = (h: House): number => h.q * Math.PI / 2;

interface Act { t: number; long: number; tick: (t: number, dt: number) => void; done: () => void; hint: string }
interface Box { at: V3; yaw: number; parts: { p: V3; yaw: number }[]; bloom: THREE.Group | null; grown: number }
interface Call { house: House; door: Door; t: number; who: Npc | null; said: boolean; alone: number; back: number; /** where they stand while the player is in their room, and how far they are on the way there */ aside: THREE.Vector3 | null; gone: number }

/**
 * 半山村 from day to day: windows that light up one after the other at dusk, smoke from the chimneys, the clock on 老钟's wall;
 * and what one can lend a hand with: draw water from the well, water the window boxes, split logs, take in the washing,
 * knock at a door. Things are found by their furniture when the village loads.
 */
export class VillageLife implements Toy {
  private v: Villa | null = null; private kit: Kit | null = null; private walk: Walkup; private act: Act | null = null; private built = false;
  // the well
  private drum!: THREE.Group; private rope!: THREE.Group; private bucket!: THREE.Group; private full!: THREE.Group; private well = new THREE.Group();
  private wind: { left: number; t: number; turned: number } | null = null; private depth = WELL.up; private spin = 0; private carries = 0;
  // the chopping block
  private block = new THREE.Group(); private axe!: THREE.Group; private log!: THREE.Group; private halves: { g: THREE.Group; v: THREE.Vector3; w: THREE.Vector3 }[] = [];
  private chop: { n: number; t: number; hit: boolean; phase: 'lay' | 'wait' | 'swing' } | null = null;
  // the washing
  private line = new THREE.Group(); private wash: { g: THREE.Group; on: boolean }[] = []; private heap!: THREE.Group;
  // the flowers
  private boxes: Box[] = []; private can!: THREE.Group;
  private hands: { hour: THREE.Mesh; minute: THREE.Mesh } | null = null;
  private call: Call | null = null; private knocked = new Map<string, number>();
  private smoke: number[] = CHIMNEYS.map(() => Math.random()); private hour = -1; private time = 0; private near = false;

  /** 0..1: the camera comes nearer while the hands are at work */
  close = 0;

  constructor(private play: PlayCtx, private host: VillageHost) {
    this.walk = new Walkup(play.player, (x, z, y) => play.world.groundAt(x, z, y));
  }

  /** Called for every house as it is built; only the village has these things. */
  async furnish(v: Villa): Promise<void> {
    if (v.site.id !== 'village') return;
    this.kit = await loadKit('village_kit'); this.v = v;
    const add = (name: string, to: THREE.Object3D): THREE.Group => { const g = v.piece(this.kit!, name); to.add(g); return g; };
    this.well.position.set(WELL.x, 0, WELL.z); this.well.rotation.y = WELL.yaw;
    this.drum = add('v_well_drum', this.well); this.drum.position.y = WELL.axis;
    this.rope = add('v_well_rope', this.well); this.rope.position.set(0, WELL.axis, 0.088);
    this.bucket = add('v_well_bucket', this.well); this.full = add('v_well_bucket_full', this.well); this.full.visible = false;
    const place = (g: THREE.Group, id: string, x: number, z: number, yaw = 0) => { const h = house(id), [wx, wz] = ofHouse(h, x, z); g.position.set(wx, h.y - STEP_DOWN, wz); g.rotation.y = turn(h) + yaw; };
    place(this.block, BLOCK.house, BLOCK.x, BLOCK.z);
    this.axe = add('v_axe', this.block); this.log = add('v_log', this.block); this.log.visible = false;
    for (let i = 0; i < 6; i++) { const g = add('v_log_half', this.block); g.visible = false; this.halves.push({ g, v: new THREE.Vector3(), w: new THREE.Vector3() }); }
    this.restAxe();
    place(this.line, LINE.house, LINE.x, LINE.z);
    for (const w of WASH) { const g = add(w.n, this.line); g.rotation.order = 'YXZ'; this.wash.push({ g, on: true }); }
    this.heap = add('v_basket_full', this.line); this.heap.position.set(LINE.basket[0] - LINE.x, 0, LINE.basket[1] - LINE.z); this.heap.rotation.y = 20 * Math.PI / 180; this.heap.scale.setScalar(1.004); this.heap.visible = false;
    this.hang();
    this.can = v.piece(this.kit, 'v_can'); this.can.visible = false; this.can.rotation.order = 'YXZ';
    // small things throw no shadow of their own: each would be drawn once more for it
    for (const g of [this.drum, this.rope, this.bucket, this.full, this.axe, this.log, this.can, this.heap, ...this.halves.map((o) => o.g)]) g.traverse((o) => { o.castShadow = false; });
    v.add(this.well, this.block, this.line, this.can);
    // window boxes: the half metres that hang side by side are one
    for (const it of v.data!.items) {
      if (!it.n.startsWith('v_box_flowers')) continue;
      const p = it.p as V3, b = this.boxes.find((o) => Math.abs(o.yaw - it.r) < 0.1 && Math.abs(o.at[1] - p[1]) < 0.05 && o.parts.some((q) => Math.hypot(q.p[0] - p[0], q.p[2] - p[2]) < 0.75));
      if (b) b.parts.push({ p, yaw: it.r }); else this.boxes.push({ at: p, yaw: it.r, parts: [{ p, yaw: it.r }], bloom: null, grown: 0 });
    }
    for (const b of this.boxes) b.at = [0, 1, 2].map((k) => b.parts.reduce((s, q) => s + q.p[k], 0) / b.parts.length) as V3;
    const face = v.data!.items.find((i) => i.n === 'v_clock_big');
    if (face) {
      const g = new THREE.Group(); g.position.set(face.p[0], face.p[1], face.p[2]); g.rotation.y = face.r; v.add(g);
      const hand = (w: number, long: number, z: number) => { const geo = new THREE.BoxGeometry(w, long, 0.006).translate(0, long * 0.42, z), n = geo.getAttribute('position').count; geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.02), 3)); geo.setAttribute('aFinish', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i % 2 ? 0 : 0.5)), 2)); geo.deleteAttribute('uv'); const m = new THREE.Mesh(geo, v.material('mix', 'kit')); g.add(m); return m; };
      this.hands = { hour: hand(0.028, 0.26, 0.031), minute: hand(0.018, 0.38, 0.038) };
    }
    this.built = true;
    this.lights(1e3);
  }

  get busy(): boolean { return !!this.act || !!this.wind || !!this.chop || this.walk.busy; }

  // ---------------------------------------------------------------- places
  /** From village metres (or those of `on`) to the world. */
  private world(x: number, y: number, z: number, on: THREE.Object3D = this.well.parent!): THREE.Vector3 { return on.localToWorld(new THREE.Vector3(x, y, z)); }
  private local(on: THREE.Object3D): THREE.Vector3 { return on.worldToLocal(P.copy(this.play.player.pos)); }
  /** Walk up to a place of `on` (its own metres), facing `yaw` in its own turn. */
  private go(on: THREE.Object3D, x: number, z: number, yaw: number, then: () => void): void {
    const at = this.world(x, 0, z, on), dir = Q.set(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(on.matrixWorld), face = Math.atan2(dir.x, dir.z);
    this.walk.start({ x: at.x, z: at.z, yaw: face }, () => { const pl = this.play.player; pl.startPose('idle', { y: pl.pos.y, yaw: face, lock: true }); then(); });
  }
  private free(): void { const pl = this.play.player; pl.touch.stop(); if (pl.state === 'pose') pl.endPose(); }
  private run(long: number, tick: Act['tick'], done: () => void, hint = ''): void { this.act = { t: 0, long, tick, done, hint }; }
  private sound(name: 'pour' | 'rustle' | 'knock' | 'splash_small', at: THREE.Vector3, volume: number, rate = 1): void { this.play.audio.playAt(name, at.x, at.y, at.z, volume, 2, 18, rate); }

  // ---------------------------------------------------------------- what can be done where one stands
  offer(pl: Player): Offer | null {
    if (!this.built || this.busy || !this.near) return null;
    const w = this.local(this.well);
    if (Math.abs(w.y) < 0.8 && Math.hypot(w.x, w.z) < 1.75) return { text: this.carries >= CAN ? '再打一桶水' : '摇轱辘打水', at: null, act: () => this.draw() };
    const b = this.local(this.block);
    if (Math.abs(b.y) < 0.8 && Math.hypot(b.x, b.z) < 1.5) return { text: '帮石头劈柴', at: null, act: () => this.split() };
    const l = this.local(this.line);
    if (Math.abs(l.y) < 0.8 && Math.abs(l.x) < 2.6 && Math.abs(l.z) < 1.5 && this.wash.some((q) => q.on)) return { text: '帮海婶收衣服', at: null, act: () => this.takeIn(this.nearest(this.local(this.line).x)) };
    const box = this.boxAt(pl);
    if (box && !box.bloom) return { text: '给窗台上的花浇水', at: null, act: () => (this.carries > 0 ? this.water(box) : this.play.notify('花有点渴了。去广场的井里打一桶水来吧')) };
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.act) { if (this.act.hint) hint(this.act.hint); return; }
    const w = this.wind, c = this.chop;
    if (w) { if (w.t < 0) offer('摇轱辘', () => { w.t = 0; }); hint(`把水桶摇上来 ${PULLS - w.left}/${PULLS} · 按 E 摇轱辘`); }
    if (c) {
      if (c.phase === 'wait') offer('劈', () => { c.phase = 'swing'; c.t = 0; c.hit = false; this.swingHands(); });
      hint(`劈开的木头 ${c.n}/${LOGS} · 按 E 劈下去`);
    }
  }

  // ---------------------------------------------------------------- the well
  private hang(): void {
    for (const [i, w] of WASH.entries()) { const g = this.wash[i].g; g.position.set(w.x, LINE.wire - 0.07 * Math.sin((w.x / LINE.long + 0.5) * Math.PI), w.z); g.scale.setScalar(1); g.rotation.set(0, 0, 0); g.visible = this.wash[i].on; }
  }
  private setBucket(): void {
    const y = WELL.axis - this.depth;
    this.bucket.position.set(0, y, 0.088); this.full.position.copy(this.bucket.position); this.rope.scale.y = Math.max(0.01, this.depth); this.drum.rotation.x = this.spin;
  }
  private crank(side: number, k: Contact): void {
    k.at.set(WELL.hand - side * 0.035, WELL.axis + WELL.crank * Math.cos(this.spin), WELL.crank * Math.sin(this.spin)); this.well.localToWorld(k.at);
    k.into.set(-side, 0, 0).transformDirection(this.well.matrixWorld); k.fingers.set(0, -0.35, -1).normalize().transformDirection(this.well.matrixWorld); k.curl = 0.9; k.fist = true;
  }
  private draw(): void {
    this.go(this.well, WELL.hand, 0.66, Math.PI, () => {
      const pl = this.play.player, eyes = this.world(0.82, 1.22, 0, this.well);
      this.play.face(pl.yaw, 0.35, 1.3);
      pl.touch.start({ seconds: 1e6, bow: 0.25, eyes, L: (_t, k) => this.crank(-1, k), R: (_t, k) => this.crank(1, k) });
      let wet = false, tick = 0;
      this.run(DROP, (t, dt) => {
        const was = this.depth; this.depth = lerp(WELL.up, WELL.down, smooth(t, 0.2, DROP - 0.15)); this.spin += (this.depth - was) * 11;
        if ((tick += dt) > 0.22) { tick = 0; this.play.synth.clack(eyes.x, eyes.y, eyes.z, 0.55, 0.14); }
        if (t > DROP - 0.4 && !wet) { wet = true; this.sound('splash_small', this.world(0, -0.5, 0, this.well), 0.35, 0.8); }
      }, () => { this.wind = { left: PULLS, t: -1, turned: 0 }; }, '水桶放下去了，等它沉进水里');
    });
  }
  private windTick(dt: number): void {
    const w = this.wind!, pl = this.play.player, at = this.world(0, 1.2, 0, this.well);
    if (pl.state !== 'pose') { this.wind = null; this.depth = WELL.up; pl.touch.stop(); return; }
    if (w.t < 0) return;
    const was = smooth(w.t, 0, PULL); w.t += dt;
    const now = smooth(w.t, 0, PULL), step = (now - was) * (WELL.down - WELL.up) / PULLS;
    this.depth = Math.max(WELL.up, this.depth - step); this.spin -= (now - was) * Math.PI * 2;
    if (was === 0) this.play.synth.creak(at.x, at.y, at.z, 0.8 + 0.25 * Math.random(), 0.3);
    if (Math.random() < dt * 5) this.drip(at.x, at.y - 0.3, at.z);
    this.full.visible = true; this.bucket.visible = false;
    if (w.t >= PULL) {
      w.t = -1;
      if (--w.left > 0) return;
      this.wind = null; this.depth = WELL.up;
      pl.touch.stop();
      // over the coping stands the can
      const c = this.can, up = this.world(0.5, 0.78, 0.55, this.well); this.well.parent!.worldToLocal(up);
      c.visible = true; c.position.copy(up); c.rotation.set(0, WELL.yaw - 0.6, 0);
      this.sound('pour', at, 0.45, 0.9);
      this.run(FILL, (t) => { this.full.rotation.x = 0.9 * smooth(t, 0.1, 0.5) * (1 - smooth(t, 1.1, 1.45)); if (t > 0.35 && t < 1.1) this.drip(at.x + 0.2 * Math.random(), at.y - 0.1, at.z + 0.2 * Math.random()); }, () => {
        this.full.rotation.x = 0; this.full.visible = false; this.bucket.visible = true; c.visible = false; this.carries = CAN; this.free();
        this.play.store.add('village.water'); this.play.notify('一桶清凉的井水，水壶灌满了。去给各家窗台上的花浇浇水吧');
      });
    }
  }
  private drip(x: number, y: number, z: number, vx = 0, vz = 0): void { this.host.puffs().emit(x, y, z, vx, -0.2, vz, 0.014, 0.004, 0.55, 0.72, 0.86, 0.95, 0.7, 0.2, 7); }

  // ---------------------------------------------------------------- the window boxes
  private boxAt(pl: Player): Box | null {
    const l = this.local(this.well.parent!); let best: Box | null = null, d = 1.45;
    for (const b of this.boxes) {
      const up = b.at[1] - l.y; if (up < 0.35 || up > 1.75) continue;
      const nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), dx = l.x - b.at[0], dz = l.z - b.at[2], out = dx * nx + dz * nz, along = Math.abs(dx * nz - dz * nx);
      if (out < 0.1 || along > b.parts.length * 0.25 + 0.5) continue;
      if (Math.sin(pl.yaw) * nx + Math.cos(pl.yaw) * nz > -0.2) continue;          // turned away from it
      if (out < d) { d = out; best = b; }
    }
    return best;
  }
  private water(b: Box): void {
    const house = this.well.parent!, out = 0.62, nx = Math.sin(b.yaw), nz = Math.cos(b.yaw), wide = b.parts.length * 0.25 - 0.1;
    this.go(house, b.at[0] + nx * out, b.at[2] + nz * out, b.yaw + Math.PI, () => {
      const pl = this.play.player, c = this.can, flow = (t: number) => smooth(t, 0.5, 0.8) * (1 - smooth(t, POUR - 0.6, POUR - 0.3)); let poured = 0;
      this.play.face(pl.yaw, 0.3, 1.2);
      this.carries--;
      const g = b.bloom = new THREE.Group(); g.position.set(...b.at);
      for (const p of b.parts) { const one = this.v!.piece(this.kit!, 'v_box_bloom'); one.position.set(p.p[0] - b.at[0], p.p[1] - b.at[1], p.p[2] - b.at[2]); one.rotation.y = p.yaw; g.add(one); }
      g.scale.setScalar(0.01); b.grown = 0; this.v!.add(g);
      pl.touch.start({ seconds: POUR, bow: 0.25, eyes: this.world(...b.at), R: (_t, k) => { c.updateWorldMatrix(true, false); k.at.set(0, 0.292, 0).applyMatrix4(c.matrixWorld); k.into.set(1, 0, 0).transformDirection(c.matrixWorld); k.fingers.set(0, -1, 0).transformDirection(c.matrixWorld); k.curl = 0.9; k.fist = true; } });
      this.sound('pour', this.world(...b.at), 0.25, 1.35);
      this.run(POUR, (t, dt) => {
        const s = Math.sin(clamp((t - 0.5) / (POUR - 1.1), 0, 1) * Math.PI * 2) * wide, tip = flow(t);
        c.visible = true; c.position.set(b.at[0] + nx * 0.36 + nz * s, b.at[1] + 0.16, b.at[2] + nz * 0.36 - nx * s);
        c.rotation.set(0, b.yaw + Math.PI / 2, 0.15 - 0.75 * tip);          // its spout is along +x: towards the wall, then down
        c.updateWorldMatrix(true, false);
        if (tip > 0.6) for (poured += dt * 70; poured > 1; poured--) { P.set(0.32, 0.26, (Math.random() - 0.5) * 0.06).applyMatrix4(c.matrixWorld); const to = Q.set(-nx, 0, -nz).transformDirection(house.matrixWorld); this.drip(P.x, P.y, P.z, to.x * 0.25, to.z * 0.25); }
      }, () => {
        c.visible = false; this.free();
        const n = this.play.store.add('village.flowers'), left = this.boxes.filter((q) => !q.bloom && q.at[1] < 3).length;
        this.play.notify(left ? (this.carries ? `喝饱水，花都开了。水壶里还够浇 ${this.carries} 处` : '喝饱水，花都开了。水壶空了，再去井里打一桶') : '楼下窗台上的花全都浇过了，整个村子都香了');
        if (n === 1) this.play.synth.ding(pl.pos.x, pl.pos.y + 1, pl.pos.z, 1.4, 0.3);
      });
    });
  }

  // ---------------------------------------------------------------- wood
  /** The axe leans against the block. */
  private restAxe(): void { this.axe.position.set(0.34, 0.02, 0.1); this.axe.rotation.set(-0.1, 0.4, 0.3, 'YXZ'); }
  /** Where the axe is in the swing: `a` the angle of its handle over the level, from behind the head down to the log. In the metres of the block, the player at z 0.8. */
  private axeAt(t: number): void {
    const up = smooth(t, 0, 0.36), down = smooth(t, 0.38, HIT) ** 1.6, back = smooth(t, HIT + 0.12, SWING), a = lerp(0.35, 2.15, up * (1 - down)) * (1 - down * (1 - back)) - 0.05 * down * (1 - back);
    const lift = up * (1 - down), h = this.play.player.character.height / 1.7;
    Y.set(0, Math.sin(a), -Math.cos(a)); Z.set(0, -Math.cos(a), -Math.sin(a)); X.crossVectors(Y, Z);
    this.axe.position.set(0, (lerp(0.8, 1.42, lift) - 0.27 * down * (1 - back)) * h + (1 - h) * 0.1, lerp(0.62, 0.52, lift)); this.axe.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); this.axe.updateWorldMatrix(true, false);
  }
  private swingHands(): void {
    const grip = (y: number) => (_t: number, k: Contact) => { if (!this.chop) return false; k.at.set(0, y, 0.004).applyMatrix4(this.axe.matrixWorld); k.into.set(0, 1, 0).transformDirection(this.axe.matrixWorld); k.fingers.set(0, 0, 1).transformDirection(this.axe.matrixWorld); k.curl = 1; k.fist = true; return true; };
    this.play.player.touch.start({ seconds: 1e6, bow: 0.6, eyes: this.world(0, 0.55, 0.3, this.block), L: grip(0.06), R: grip(0.2) });
  }
  private split(): void {
    this.go(this.block, 0, 1.0, Math.PI, () => {
      this.play.face(this.play.player.yaw, 0.35, 1.35);
      this.chop = { n: 0, t: 0, hit: false, phase: 'lay' }; this.axeAt(0); this.swingHands();
    });
  }
  private chopTick(dt: number): void {
    const c = this.chop!, pl = this.play.player;
    if (pl.state !== 'pose') { this.chop = null; this.log.visible = false; this.restAxe(); pl.touch.stop(); return; }
    c.t += dt;
    if (c.phase === 'lay') {          // the next one is set up
      const k = smooth(c.t, 0.1, LAY - 0.1);
      this.log.visible = true; this.log.position.set(lerp(-0.5, 0, k), lerp(0.12, BLOCK.top, k) + 0.16 * Math.sin(k * Math.PI), lerp(0.1, 0, k)); this.log.rotation.set(0, c.n * 1.3, 0.9 * (1 - k)); this.axeAt(0);
      if (c.t >= LAY) { c.phase = 'wait'; c.t = 0; const at = this.world(0, BLOCK.top, 0, this.block); this.play.synth.thunk(at.x, at.y, at.z, 0.3); }
      return;
    }
    if (c.phase === 'wait') { this.axeAt(0); return; }
    this.axeAt(c.t);
    if (!c.hit && c.t >= HIT) {
      c.hit = true; this.log.visible = false;
      const at = this.world(0, BLOCK.top + 0.2, 0, this.block);
      this.play.synth.thunk(at.x, at.y, at.z, 1); this.play.synth.clack(at.x, at.y, at.z, 0.7, 0.8); this.sound('knock', at, 0.7, 0.75);
      for (const s of [-1, 1]) {
        const o = this.halves[(c.n * 2 + (s > 0 ? 1 : 0)) % this.halves.length];
        o.g.visible = true; o.g.position.set(s * 0.04, BLOCK.top, 0); o.g.rotation.set(0, s * Math.PI / 2, 0, 'YXZ'); o.v.set(s * (0.9 + 0.4 * Math.random()), 1.1, (Math.random() - 0.5) * 0.7); o.w.set(1.57, 0, 0);
      }
      for (let i = 0; i < 9; i++) this.host.puffs().emit(at.x, at.y, at.z, (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, 0.014, 0.002, 0.6, 0.86, 0.68, 0.42, 0.95, 0.6, 7);
    }
    if (c.t >= SWING) {
      c.n++; c.t = 0; c.phase = 'lay';
      if (c.n < LOGS) return;
      this.chop = null; this.restAxe(); this.free(); this.play.store.add('village.wood');
      this.play.notify(`${LOGS} 根都劈好了，够石头家烧一晚上的热水`);
    }
  }
  /** Halves that have been struck off fall to either side and stay there for a while. */
  private fall(dt: number): void {
    for (const o of this.halves) {
      if (!o.g.visible || o.v.lengthSq() === 0) continue;
      o.v.y -= 9.8 * dt; o.g.position.addScaledVector(o.v, dt);
      o.g.rotation.x = Math.min(o.w.x, o.g.rotation.x + dt * 3.2);
      if (o.g.position.y < 0.085) { o.g.position.y = 0.085; o.v.set(0, 0, 0); o.g.rotation.x = o.w.x; const at = o.g.getWorldPosition(P); this.play.synth.clack(at.x, at.y, at.z, 0.6, 0.25); }
    }
  }

  // ---------------------------------------------------------------- the washing
  private nearest(x: number): number { let best = -1, d = 1e9; this.wash.forEach((w, i) => { const q = Math.abs(WASH[i].x - x); if (w.on && q < d) { d = q; best = i; } }); return best; }
  private takeIn(i: number): void {
    const w = WASH[i], o = this.wash[i], front = w.z > 0 ? 1 : -1;
    this.go(this.line, w.x, w.z + front * 0.5, w.z > 0 ? Math.PI : 0, () => {
      const pl = this.play.player, g = o.g, from = g.position.clone(), chest = new THREE.Vector3(w.x, pl.character.height * 0.66, w.z + front * 0.22), into = this.heap.position.clone().setY(0.3), size = w.w;
      this.play.face(pl.yaw, 0.2, 1.3);
      const hand = (side: number) => (t: number, k: Contact) => {
        const s = side * front * lerp(size, 0.13, smooth(t, 0.7, 1.05)); k.at.set(s, 0, front * 0.012).applyMatrix4(g.matrixWorld);
        k.into.set(0, 0, -front).transformDirection(this.line.matrixWorld); k.fingers.set(0, 1, 0).transformDirection(this.line.matrixWorld); k.curl = 0.55; k.fist = false; return t < 1.12;
      };
      pl.touch.start({ seconds: 1.3, bow: 0.1, eyes: this.world(from.x, from.y - 0.2, from.z, this.line), L: hand(-1), R: hand(1) });
      this.sound('rustle', this.world(from.x, from.y, from.z, this.line), 0.3, 1.2);
      this.run(FOLD, (t) => {
        const a = smooth(t, 0.45, 0.95), b = smooth(t, 1.08, FOLD - 0.08);
        g.position.lerpVectors(from, chest, a).lerp(into, b); g.position.y += 0.35 * Math.sin(b * Math.PI);
        g.scale.set(lerp(1, 0.32 / Math.max(0.32, size), a), lerp(1, 0.28, a), 1); g.rotation.set(-1.2 * b, 0, 0); g.updateWorldMatrix(true, false);
      }, () => {
        o.on = false; g.visible = false; this.free();
        const left = this.wash.filter((q) => q.on).length;
        this.sound('rustle', this.world(into.x, 0.3, into.z, this.line), 0.2, 0.8);
        if (left) { this.play.notify(`叠好了，还有 ${left} 件`); return; }
        this.heap.visible = true; this.play.store.add('village.wash');
        this.play.notify('衣服全收进篮子里了，晒得暖暖的，有太阳的味道');
      });
    });
  }

  // ---------------------------------------------------------------- the doors
  /** What stands in front of a shut front door instead of its handle: a knock, once. For the villas' own offers. */
  knock(v: Villa, d: Door, player: { pos: THREE.Vector3 }): Offer | null {
    if (v !== this.v || !this.built || d.open || d.t > 0 || this.call || this.busy) return null;
    const h = HOUSES.find((o) => { const [x, z] = ofHouse(o, o.gate, o.d - 0.13); return Math.hypot(x - d.data.at[0], z - d.data.at[1]) < 0.7 && Math.abs(d.data.y - o.y) < 0.3; });
    if (!h) return null;
    const l = v.local(player.pos, P), n = turn(h), out = (l.x - d.data.at[0]) * Math.sin(n) + (l.z - d.data.at[1]) * Math.cos(n);
    if (out < 0.1 || this.time - (this.knocked.get(h.id) ?? -1e9) < 60) return null;
    return { text: '敲门', at: null, act: () => this.rap(h, d) };
  }
  /** Who of the household is behind the door now. */
  private inside(h: House): Npc[] { const p = this.host.people(); return HOMES[h.id].who.map((id) => p?.byId(id)).filter((n): n is Npc => !!n && n.inAt === `home:${h.id}`); }
  private rap(h: House, d: Door): void {
    this.knocked.set(h.id, this.time);
    const n = turn(h), sx = Math.sin(n), cz = Math.cos(n), pl = this.play.player, door = (t: number): THREE.Vector3 => { const beat = Math.max(0, Math.sin((t - 0.35) * Math.PI * 2 / 0.27)), off = 0.045 + (t > 0.3 && t < 1.12 ? 0.07 * beat : 0.05); return this.world(d.data.at[0] + sx * off + cz * 0.12, d.data.y + pl.character.height * 0.8, d.data.at[1] + cz * off - sx * 0.12); };
    pl.yaw = Math.atan2(-sx, -cz);
    pl.touch.start({ seconds: 1.35, bow: 0, eyes: door(0), R: (t, k) => { k.at.copy(door(t)); k.into.set(0, 1, 0); k.fingers.set(-sx, 0, -cz).transformDirection(this.well.parent!.matrixWorld); k.curl = 1; k.fist = true; } });
    for (let i = 0; i < 3; i++) this.play.synth.later(0.42 + i * 0.27, () => this.sound('knock', door(0), 0.75, 1.1 + 0.05 * i));
    this.call = { house: h, door: d, t: 0, who: null, said: false, alone: 0, back: 0, aside: null, gone: 0 };
  }
  /** On the threshold (0) or this far behind it, in the world. */
  private step(c: Call, back: number): THREE.Vector3 { const n = turn(c.house); return this.world(c.door.data.at[0] - Math.sin(n) * (0.22 + back), c.door.data.y, c.door.data.at[1] - Math.cos(n) * (0.22 + back)); }
  private callTick(dt: number): void {
    const c = this.call!, was = c.t, pl = this.play.player, n = turn(c.house); c.t += dt;
    const place = HOMES[c.house.id].door;
    if (was < ANSWER && c.t >= ANSWER) {
      const h = this.play.hour(), all = this.inside(c.house), awake = this.awake(HOUSES.indexOf(c.house), h);
      if (!all.length) { this.call = null; this.play.notify(this.absent(c.house)); return; }
      if (!awake) { this.call = null; this.play.notify(`${place}静悄悄的，屋里的人已经睡了`); return; }
      c.who = all[Math.floor(Math.random() * all.length)];
      const at = this.step(c, 0.95); c.who.answerDoor({ x: at.x, y: at.y, z: at.z, yaw: n });
      if (!c.door.open) { this.v!.toggleDoor(c.door, pl.pos); this.host.sound('door'); }
      return;
    }
    const w = c.who;
    if (!w) return;
    const far = Math.hypot(w.pos.x - pl.pos.x, w.pos.z - pl.pos.z);
    if (!c.back) {
      if (w.doing === '') { this.call = null; return; }          // the day took them elsewhere
      const k = smooth(c.t, ANSWER + 0.55, ANSWER + 1.25), at = this.step(c, 0.95 * (1 - k)), room = c.said && this.inRoom(pl, c.house);
      // the caller comes in: they make way, and stay in the room for as long as there is company
      if (!c.aside && c.said && far < 1.7) c.aside = this.besides(c);
      if (c.aside) { c.gone = clamp(c.gone + (room || far < 1.7 ? dt : -dt) / 0.8, 0, 1); at.lerp(c.aside, smooth(c.gone, 0, 1)); w.yaw = Math.atan2(pl.pos.x - at.x, pl.pos.z - at.z); if (c.gone === 0) c.aside = null; }
      w.pos.set(at.x, at.y, at.z);
      if (!c.said && c.t > ANSWER + 1.15) { c.said = true; const lines = DOORSTEP[w.def.id], i = this.play.store.add(`village.door.${w.def.id}`); this.host.people()!.call(w, lines[(i - 1) % lines.length], 4); this.play.store.add('village.knock'); }
      c.alone = w.talking ? 0 : c.alone + dt;
      if (c.said && !w.talking && c.t > ANSWER + 5 && (far > 5 || c.alone > STAY) && !this.indoors(pl, c.house)) c.back = 1e-3;
      return;
    }
    c.back += dt;          // in again; the door is shut behind them, unless the player has come in
    const at = this.step(c, 0.95 * smooth(c.back, 0, 0.8)); w.pos.set(at.x, at.y, at.z);
    if (c.back < 0.8) return;
    if (c.door.open) { this.v!.toggleDoor(c.door, pl.pos); this.host.sound('shut'); }
    if (c.door.t === 0 || c.back > 3) { w.answerDoor(null, this.play.hour()); this.call = null; }
  }
  /** A free piece of floor beside the way in. */
  private besides(c: Call): THREE.Vector3 {
    const n = turn(c.house), sx = Math.sin(n), cz = Math.cos(n), best = this.step(c, 0.95), blocks = this.play.world.blocks.filter((b) => b.maxX > best.x - 4 && b.minX < best.x + 4 && b.maxZ > best.z - 4 && b.minZ < best.z + 4 && b.y1 > best.y + 0.2 && b.y0 < best.y + 1.7 && !b.off);
    for (const back of [0.5, 0.8, 1.2, 1.6, 2]) for (const side of [0.95, -0.95, 1.25, -1.25, 1.6, -1.6]) {
      const p = this.step(c, back); p.x += cz * side; p.z -= sx * side;
      if (!blocks.some((b) => p.x > b.minX - 0.32 && p.x < b.maxX + 0.32 && p.z > b.minZ - 0.32 && p.z < b.maxZ + 0.32)) return p;
    }
    return best;
  }
  /** Anywhere in their house. */
  private indoors(pl: Player, h: House): boolean { const l = this.v!.local(pl.pos, P), o = ofHouse(h, 0, 0); return this.v!.indoors(l) && Math.hypot(l.x - o[0], l.z - o[1]) < 6; }
  private inRoom(pl: Player, h: House): boolean { const l = this.v!.local(pl.pos, P); return this.v!.zoneAt(l) === HOUSES.indexOf(h) && this.v!.indoors(l); }
  private absent(h: House): string {
    const p = this.host.people(), who = HOMES[h.id].who.map((id) => p?.byId(id)).filter((n): n is Npc => !!n);
    const say = who.map((n) => { const at = n.placeNow; return `${n.persona.name}${n.welcome ? '到你家做客去了' : OUT.find(([k]) => at.startsWith(k))![1]}`; });
    return `没人应门。${say.join('，')}`;
  }

  // ---------------------------------------------------------------- the hours
  private awake(i: number, h: number): boolean { const l = LIT[i]; return h > 6 && h < l.off || !!l.early && h > l.early && h < 12; }
  /** The lamps of each house, one after the other; a house the player is in stays lit at night, and is the only one by day. */
  private lights(dt: number): void {
    const v = this.v!, h = this.play.hour(), on = v.light.uniforms.uZoneOn.value as number[], l = v.local(this.play.player.pos, P), here = v.indoors(l) ? v.zoneAt(l) : -1;
    LIT.forEach((q, i) => { const want = i === here || h > q.on && h < q.off || q.early && h > q.early && h < 6.4 ? 1 : 0; on[i] += (want - on[i]) * (1 - Math.exp(-dt * 7)); if (Math.abs(want - on[i]) < 0.004) on[i] = want; });
  }
  private burn(dt: number): void {
    const h = this.play.hour();
    CHIMNEYS.forEach((c, i) => {
      if (!(h > c.from && h < c.to || c.morning && h > c.morning[0] && h < c.morning[1]) || (this.smoke[i] -= dt) > 0) return;
      this.smoke[i] = 0.42 + 0.2 * Math.random();
      const o = house(c.house), [x, z] = ofHouse(o, c.at[0] + (Math.random() - 0.5) * 0.3, c.at[2]), at = this.world(x, o.y + c.at[1], z), g = 0.74 + 0.1 * Math.random();
      this.host.puffs().emit(at.x, at.y, at.z, 0.22, 0.62 + 0.2 * Math.random(), 0.1, 0.24, 0.55, 5.5, g, g, g * 1.03, 0.3, 0.22);
    });
  }
  /** A new day: the washing hangs on the line again, the flowers want water. */
  private dawn(): void {
    if (this.busy) return;
    for (const w of this.wash) w.on = true;
    this.hang(); this.heap.visible = false;
    for (const b of this.boxes) if (b.bloom) { b.bloom.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); b.bloom.removeFromParent(); b.bloom = null; }
    for (const o of this.halves) o.g.visible = false;
  }

  update(dt: number, _time: number, _input: Input | null): void {
    this.time += dt;
    this.walk.update(dt);
    if (!this.built) return;
    const pl = this.play.player, cam = this.play.camera.position, far = Math.hypot(cam.x - VILLAGE.x, cam.z - VILLAGE.z), h = this.play.hour(), was = this.hour;
    this.hour = h;
    if (was >= 0 && was < 5 && h >= 5 || was > h + 1 && h >= 5) this.dawn();
    if (far > 200) return;
    this.near = Math.hypot(pl.pos.x - VILLAGE.x, pl.pos.z - VILLAGE.z) < 45;
    this.lights(dt); this.burn(dt);
    const close = far < 60;
    for (const g of [this.well, this.block, this.line]) { g.getWorldPosition(P); const d = Math.hypot(P.x - cam.x, P.z - cam.z); g.visible = d < (g.visible ? 27 : 25); }
    if (this.call) this.callTick(dt);
    const want = (this.act || this.wind || this.chop) && !pl.character.headless ? 1 : 0;
    this.close = Math.abs(want - this.close) < 0.004 ? want : this.close + (want - this.close) * (1 - Math.exp(-dt * 3.5));
    if (!close) return;
    if (this.hands) { this.hands.hour.rotation.z = -(h % 12) / 12 * Math.PI * 2; this.hands.minute.rotation.z = -(h % 1) * Math.PI * 2; }
    if (this.wind) this.windTick(dt);
    if (this.chop) this.chopTick(dt);
    const a = this.act;
    if (a) {
      if (pl.state !== 'pose') { this.act = null; pl.touch.stop(); this.can.visible = false; this.hang(); this.depth = WELL.up; this.full.visible = false; this.bucket.visible = true; }          // carried off in the middle of it
      else { a.t += dt; a.tick(Math.min(a.t, a.long), dt); if (a.t >= a.long) { this.act = null; a.done(); } }
    }
    this.setBucket(); this.fall(dt);
    // the wind in the washing
    WASH.forEach((w, i) => { const o = this.wash[i]; if (o.on && !(a && o.g.scale.y !== 1)) o.g.rotation.x = 0.1 * Math.sin(this.time * 1.4 + w.x * 1.7) + 0.05 * Math.sin(this.time * 3.1 + i); });
    for (const b of this.boxes) if (b.bloom && b.grown < 1) { b.grown = Math.min(1, b.grown + dt / 3.2); b.bloom.scale.setScalar(Math.max(0.01, smooth(b.grown, 0.25, 1))); }
  }

  /** For tests. */
  get status(): Record<string, unknown> { return { act: this.act?.t ?? null, wind: this.wind && { ...this.wind }, chop: this.chop && { ...this.chop }, can: this.carries, wash: this.wash.filter((w) => w.on).length, bloom: this.boxes.filter((b) => b.bloom).length, boxes: this.boxes.length, call: this.call && { t: this.call.t, who: this.call.who?.def.id ?? null, back: this.call.back }, walk: this.walk.busy, zones: this.v ? [...(this.v.light.uniforms.uZoneOn.value as number[])] : [] }; }
}
