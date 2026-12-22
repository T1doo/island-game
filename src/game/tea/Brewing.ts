import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import { CUES } from '../../player/character/poses';
import type { Villa } from '../../villa/Villa';
import type { Pick } from '../../ui/PickCard';
import { clamp, frame, lay, lerp, smooth, tin, type TeaCtx } from './common';
import { Heap, KETTLE, PITCHER_LIP, TEAS, cup, gaiwan, kettle, leafDish, lid, pitcher, recolour, saucer, stream, surface, type TeaKind } from './shapes';

/** Everything in the metres of `tea_brew_table`: its top, the slats of the tray, and where each thing has its place. The host sits at -z and looks along +z, so their right hand is at -x. */
const TOP = 0.7, TRAY = TOP + 0.026;
type V3 = readonly [number, number, number];
const HOME = { kettle: [-0.56, TOP + 0.137, -0.04], bowl: [-0.07, TRAY + 0.0065, -0.06], lid: [-0.07, TRAY + 0.0065 + 0.0555, -0.06], aside: [-0.19, TRAY + 0.006, -0.07], jug: [0.075, TRAY, -0.05], dish: [0.225, TRAY + 0.002, 0.112] } as const;
const CUPS: V3[] = [[-0.2, TRAY, 0.105], [-0.055, TRAY, 0.09], [0.045, TRAY, 0.09]];
const WATER = new THREE.Color(0.8, 0.87, 0.88);
/** Lengths of the four things there are to do. */
const LEAF = 3.4, POUR = 4.6, OUT = 6.6, SIP = CUES.chairSip.length;
/** How often one portion gives a good cup. */
const ROUNDS = 3;
const KINDS: TeaKind[] = ['green', 'oolong', 'rock', 'burnt', 'house'];

interface Key { t: number; p: V3; /** tipped to the side, about z; positive lowers what is on +x */ tip?: number }
type Act = 'leaf' | 'pour' | 'out' | 'sip';
const Q = new THREE.Quaternion(), P = new THREE.Vector3(), R = new THREE.Vector3(), A = new THREE.Color(), B = new THREE.Color();

/** A cup and what is in it. */
interface Vessel { on: THREE.Group; tea: THREE.Mesh; fill: number; r0: number; r1: number; y0: number; y1: number }

/**
 * Making tea at the table: leaves into the lidded cup, hot water from the iron kettle, waiting for as long as one likes, into
 * the pitcher and from there into the cups, and drinking it. How long it stood decides what it tastes like.
 */
export class Brewing {
  readonly at: THREE.Group;
  private kettle: THREE.Group; private bowl: Vessel; private lid: THREE.Group; private jug: Vessel; private dish: THREE.Group; private cups: Vessel[];
  private dry: Heap; private wet: Heap; private flow: THREE.Mesh;
  private act: Act | null = null; private t = 0; private fired = new Set<string>();
  private kind: TeaKind | null = null; private round = 0; private stood = -1; private strength = 0; private steam = 0; private poured = false; private drunk = false;
  private host: THREE.Vector3; private yaw: number; private rest = 0; private palm = new THREE.Object3D(); private soup = new THREE.Color();
  private seated = false;

  constructor(private c: TeaCtx, v: Villa, item: { p: number[]; r: number }) {
    this.at = frame(v, item);
    const glaze = v.material('ceramic', 'kit'), iron = v.material('tea_iron', 'kit'), leaf = v.material('petal_white', 'kit');
    const thing = (g: THREE.BufferGeometry, mat: THREE.Material, home: V3): THREE.Group => { const m = new THREE.Mesh(g, mat), o = new THREE.Group(); m.castShadow = m.receiveShadow = true; o.add(m); o.position.set(...home); this.at.add(o); return o; };
    const vessel = (on: THREE.Group, r0: number, r1: number, y0: number, y1: number): Vessel => { const tea = new THREE.Mesh(surface(), glaze); tea.visible = false; tea.receiveShadow = true; on.add(tea); return { on, tea, fill: 0, r0, r1, y0, y1 }; };
    this.kettle = thing(kettle(), iron, HOME.kettle);
    thing(saucer(), glaze, [HOME.bowl[0], TRAY, HOME.bowl[2]]);
    this.bowl = vessel(thing(gaiwan(), glaze, HOME.bowl), 0.022, 0.0405, 0.0115, 0.044);
    this.lid = thing(lid(), glaze, HOME.lid);
    this.jug = vessel(thing(pitcher(), glaze, HOME.jug), 0.024, 0.0315, 0.008, 0.052);
    this.dish = thing(leafDish(), glaze, HOME.dish);
    const one = cup();
    this.cups = CUPS.map((p) => vessel(thing(one, glaze, p), 0.014, 0.0262, 0.0085, 0.0265));
    this.dry = new Heap(46, leaf); this.dish.add(this.dry.mesh);
    this.wet = new Heap(34, leaf); this.bowl.on.add(this.wet.mesh);
    this.dry.mesh.visible = this.wet.mesh.visible = false;
    this.flow = new THREE.Mesh(stream(), glaze); this.flow.visible = false; this.at.add(this.flow);
    v.add(this.at);
    this.at.updateWorldMatrix(true, true);
    this.host = this.at.localToWorld(new THREE.Vector3(0, 0, -0.15)); this.yaw = v.site.rot * Math.PI / 2 + item.r;
  }

  get busy(): boolean { return !!this.act; }
  /** On the host's stool, with the table in front. */
  get here(): boolean { return this.seated; }
  get state(): { kind: TeaKind | null; round: number; stood: number; strength: number; act: Act | null; poured: boolean } { return { kind: this.kind, round: this.round, stood: this.stood, strength: this.strength, act: this.act, poured: this.poured }; }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.seated) return;
    if (this.c.card.isOpen) { hint('选一种茶叶'); return; }
    if (this.act) { hint({ leaf: '把茶叶拨进盖碗', pour: '沿着碗边慢慢注水', out: '出汤，分到三个杯子里', sip: '趁热，小口喝' }[this.act]); return; }
    const up = ' · 按移动键起身';
    if (!this.kind) { offer('泡茶', () => this.choose()); hint(`炭火上的水正好开了${up}`); return; }
    const s = TEAS[this.kind];
    if (this.stood >= 0) {
      const k = this.strength;
      offer('出汤', () => this.begin('out'));
      hint(`${s.name}第 ${this.round + 1} 泡 · ${k < 0.35 ? '叶子刚刚舒展开' : k < 0.62 ? '汤色还淡' : k < 1.45 ? '颜色正好，香气上来了' : k < 2.2 ? '有点浓了' : '很浓很浓了'}`);
    } else if (this.poured && !this.drunk) { offer('喝茶', () => this.begin('sip')); hint(`三杯${s.name}，一杯是你的${up}`); }
    else if (this.round >= ROUNDS) { offer('换一泡新茶', () => this.choose()); hint(`这一泡喝了 ${ROUNDS} 道，茶味淡了${up}`); }
    else { offer(this.round ? `再注水，泡第 ${this.round + 1} 道` : '注水', () => this.begin('pour')); hint(this.round ? `叶子还有香气${up}` : `提起铁壶${up}`); }
  }

  private choose(): void {
    const icon = (k: TeaKind) => `<svg viewBox="0 0 48 48"><ellipse cx="24" cy="30" rx="17" ry="9" fill="#f7f5ec" stroke="#2b4a78" stroke-width="1.6"/><ellipse cx="24" cy="27.5" rx="13.5" ry="5.6" fill="#${A.set(TEAS[k].thin).lerp(B.set(TEAS[k].strong), 0.45).getHexString()}"/><path d="M18 17c-3-4 3-5 0-10M27 17c-3-4 3-5 0-10" fill="none" stroke="#9fb2b8" stroke-width="2" stroke-linecap="round"/></svg>`;
    const list: Pick[] = KINDS.map((k) => ({ icon: icon(k), name: TEAS[k].name, sub: k === 'house' ? '茶舍的待客茶，随便喝' : `自己炒的，还能泡 ${tin(this.c, k)} 次`, act: () => { this.kind = k; this.round = 0; this.poured = this.drunk = false; if (k !== 'house') this.c.play.store.add(`tea.tin.${k}`, -1); this.begin('leaf'); } })).filter((_, i) => KINDS[i] === 'house' || tin(this.c, KINDS[i]) > 0);
    if (list.length === 1) list[0].act();
    else this.c.card.open('泡哪一种？', '每一泡能喝三道，浓淡看你等多久', list);
  }

  private begin(act: Act): void {
    if (this.act || !this.seated) return;
    this.act = act; this.t = 0; this.fired.clear();
    const pl = this.c.play.player, eyes = this.at.localToWorld(new THREE.Vector3(-0.05, TRAY + 0.05, -0.02));
    if (act === 'leaf') {
      for (const v of [this.bowl, this.jug, ...this.cups]) this.fill(v, 0, WATER);
      this.fresh();
      pl.touch.start({ seconds: LEAF, bow: 0.3, eyes, L: (t, k) => this.dishHand(t, k), R: (t, k) => this.lidHand(t, k, 0.1, 0.8, LEAF, LEAF) });
    } else if (act === 'pour') {
      this.stood = -1; this.poured = this.drunk = false;
      for (const v of [this.jug, ...this.cups]) this.fill(v, 0, WATER);
      pl.touch.start({ seconds: POUR, bow: 0.35, eyes, R: (t, k) => this.kettleHand(t, k), L: (t, k) => (t > 3.1 ? this.lidLeft(k) : false) });
    } else if (act === 'out') pl.touch.start({ seconds: OUT, bow: 0.3, eyes, R: (t, k) => this.outHand(t, k) });
    else {        // the clip that lifts a glass; the cup follows a marker in the palm
      const c = pl.character;
      pl.poseSwap('chairSip');
      c.attach(this.palm, 'handR');
      const k = 1 / (this.palm.parent?.getWorldScale(P).x || 1);
      this.palm.position.set(-0.04 * k, 0.095 * k, 0);
    }
  }

  // ---------------------------------------------------------------- the ways things go
  private path(o: THREE.Object3D, keys: readonly Key[], t: number): void {
    let i = 1;
    while (i < keys.length - 1 && t > keys[i].t) i++;
    const a = keys[i - 1], b = keys[i], u = smooth(t, a.t, b.t);
    o.position.set(lerp(a.p[0], b.p[0], u), lerp(a.p[1], b.p[1], u), lerp(a.p[2], b.p[2], u));
    o.rotation.set(0, 0, -lerp(a.tip ?? 0, b.tip ?? 0, u));
  }
  private lidHand(t: number, k: Contact, from: number, till: number, back: number, end: number): boolean { void from; void back; lay(k, this.lid, [-0.012, 0.03, -0.012], [0.25, -1, 0.1], [0.45, -0.35, 0.8], 0.55); return t < till + 0.5 && t < end; }
  private lidLeft(k: Contact): void { lay(k, this.lid, [0.014, 0.03, -0.012], [-0.25, -1, 0.1], [-0.45, -0.35, 0.8], 0.55); }
  private dishHand(_t: number, k: Contact): void { lay(k, this.dish, [0.03, 0.004, -0.012], [-0.35, 0.9, 0.25], [-0.55, 0.1, 0.8], 0.42); }
  private kettleHand(_t: number, k: Contact): void { lay(k, this.kettle, [0, KETTLE.grip, 0], [1, 0, 0], [0.1, -0.35, 1], 0.95, true); }
  private outHand(t: number, k: Contact): void {
    // over the rim of the bowl with a finger on the lid, then round the pitcher
    if (t < 3.15) lay(k, this.bowl.on, [-0.05, 0.05, -0.012], [0.92, -0.42, 0.1], [0.42, -0.2, 0.88], 0.36); else lay(k, this.jug.on, [-0.04, 0.043, -0.006], [0.96, -0.12, 0.2], [0.25, -0.05, 0.95], 0.5);
  }

  /** Dry leaves in the dish. */
  private fresh(): void {
    const d = TEAS[this.kind!].dry;
    this.dry.mesh.visible = true; this.wet.mesh.visible = false;
    this.dry.list.forEach((l, i) => { const u = i / this.dry.count, s = 0.8 + 0.4 * Math.random(); Object.assign(l, { x: -0.042 + 0.088 * ((i * 0.618) % 1), y: 0.0075 + 0.009 * u, z: (Math.random() - 0.5) * 0.03, a: Math.random() * 6.28, b: (Math.random() - 0.5) * 0.7, c: (Math.random() - 0.5) * 0.7, long: 0.017 + 0.007 * Math.random(), curl: 0.9, r: d[0] * s, g: d[1] * s, bl: d[2] * s }); });
    this.dry.write();
  }

  private fill(v: Vessel, k: number, colour: THREE.Color): void {
    v.fill = k; v.tea.visible = k > 0.02;
    if (!v.tea.visible) return;
    const r = lerp(v.r0, v.r1, Math.sqrt(k)); v.tea.scale.set(r, 1, r); v.tea.position.y = lerp(v.y0, v.y1, k);
    recolour(v.tea.geometry, colour);
  }
  /** What is poured: from a lip down to the surface below. */
  private run(from: THREE.Object3D, lip: V3, to: Vessel, colour: THREE.Color): void {
    P.set(...lip); from.localToWorld(P); this.at.worldToLocal(P);
    const low = to.on.position.y + lerp(to.y0, to.y1, to.fill);
    this.flow.visible = P.y - low > 0.004;
    this.flow.position.copy(P); this.flow.scale.set(1, Math.max(0.004, P.y - low), 1);
    recolour(this.flow.geometry, colour);
  }
  private once(name: string, at: number, fn: () => void): void { if (this.t >= at && !this.fired.has(name)) { this.fired.add(name); fn(); } }
  private sound(name: 'pour' | 'plate' | 'gulp' | 'rustle' | 'swash', volume: number, rate = 1): void {
    this.at.localToWorld(R.set(0, TRAY, 0));
    if (name === 'swash') this.c.play.synth.swash(R.x, R.y, R.z, volume); else this.c.play.audio.playAt(name, R.x, R.y, R.z, volume, 1.5, 12, rate);
  }

  // ---------------------------------------------------------------- the four things to do
  private leaf(t: number): void {
    const H = HOME.dish, over: V3 = [HOME.bowl[0] + 0.07, TRAY + 0.085, HOME.bowl[2]];
    this.path(this.lid, [{ t: 0.35, p: HOME.lid }, { t: 0.6, p: [HOME.lid[0] - 0.02, HOME.lid[1] + 0.05, HOME.lid[2]] }, { t: 0.95, p: HOME.aside }], t);
    this.path(this.dish, [{ t: 0.45, p: H }, { t: 1.2, p: over }, { t: 1.6, p: [over[0] - 0.005, over[1] + 0.012, over[2]], tip: -0.85 }, { t: 2.35, p: [over[0] - 0.005, over[1] + 0.012, over[2]], tip: -0.95 }, { t: 2.6, p: over }, { t: 3.1, p: H }], t);
    this.once('in', 1.75, () => this.sound('rustle', 0.16, 1.9));
    // the leaves slide out over the lip into the bowl
    this.dry.list.forEach((l, i) => { const go = 1.55 + 0.6 * ((i * 0.377) % 1); if (t > go) { const u = t - go; l.x -= 0.0045; if (l.x < -0.066) l.y -= 0.011 * Math.min(1, u * 4); if (u > 0.5) l.long = 0; } });
    this.dry.write();
    if (t > 1.7) {
      const d = TEAS[this.kind!].dry, k = smooth(t, 1.7, 2.4);
      this.wet.mesh.visible = true;
      this.wet.list.forEach((l, i) => { const r = 0.02 * Math.sqrt(((i * 13) % 34) / 34), a = i * 2.4, s = 0.85 + 0.3 * ((i * 0.618) % 1); Object.assign(l, { x: Math.cos(a) * r, y: 0.011 + 0.008 * ((i * 0.37) % 1), z: Math.sin(a) * r, a: i * 1.7, b: 0.3 * Math.sin(i), c: 0.3 * Math.cos(i * 1.3), long: i / this.wet.count < k ? 0.019 : 0, curl: 0.9, r: d[0] * s, g: d[1] * s, bl: d[2] * s }); });
      this.wet.write();
    }
    if (t > 3.1) this.dry.mesh.visible = false;
  }

  private pour(t: number): void {
    const H = HOME.kettle, tip = 0.62, c = Math.cos(tip), s = Math.sin(tip), sx = KETTLE.spout.x * c + KETTLE.spout.y * s, sy = -KETTLE.spout.x * s + KETTLE.spout.y * c;
    const over: V3 = [HOME.bowl[0] - sx, TRAY + 0.17 - sy, HOME.bowl[2]], near: V3 = [over[0] - 0.05, over[1] - 0.03, over[2]];
    this.path(this.kettle, [{ t: 0.4, p: H }, { t: 0.7, p: [H[0], H[1] + 0.07, H[2]] }, { t: 1.15, p: near }, { t: 1.4, p: over, tip }, { t: 2.75, p: [over[0], over[1] + 0.02, over[2]], tip: tip + 0.12 }, { t: 3.0, p: near }, { t: 3.5, p: [H[0], H[1] + 0.05, H[2]] }, { t: 3.8, p: H }], t);
    if (t > 1.35 && t < 2.85) this.run(this.kettle, [KETTLE.spout.x, KETTLE.spout.y, 0], this.bowl, WATER); else this.flow.visible = false;
    if (t > 1.45) { const k = smooth(t, 1.4, 2.85); this.tint(k * 0.12); this.fill(this.bowl, k * 0.92, this.soup); this.leavesFloat(k * 0.4, t); }
    this.once('pour', 1.4, () => this.sound('pour', 0.4, 1.25));
    this.once('down', 3.78, () => this.sound('plate', 0.16, 0.7));
    this.path(this.lid, [{ t: 3.45, p: HOME.aside }, { t: 3.75, p: [HOME.lid[0] - 0.02, HOME.lid[1] + 0.05, HOME.lid[2] + 0.03] }, { t: 4.15, p: HOME.lid }], t);
    this.once('lid', 4.12, () => this.sound('plate', 0.2, 1.7));
  }

  /** Bowl to pitcher, pitcher to cups. */
  private outFlow(t: number): void {
    const b = HOME.bowl, j = HOME.jug, tip = 1.25, up: V3 = [j[0] - 0.075, TRAY + 0.135, j[2] - 0.005];
    const bowl: Key[] = [{ t: 0.35, p: b }, { t: 0.75, p: [b[0], b[1] + 0.09, b[2]] }, { t: 1.05, p: up, tip: 0.5 }, { t: 1.4, p: up, tip }, { t: 2.5, p: [up[0] + 0.004, up[1] + 0.008, up[2]], tip: tip + 0.2 }, { t: 2.75, p: [b[0], b[1] + 0.07, b[2]] }, { t: 3.05, p: b }];
    this.path(this.bowl.on, bowl, t);
    // the lid stays on it, a finger's breadth open
    this.lid.position.copy(R.set(-0.004, 0.0555, 0).applyQuaternion(this.bowl.on.quaternion).add(this.bowl.on.position)); this.lid.quaternion.copy(this.bowl.on.quaternion).multiply(Q.setFromAxisAngle(P.set(0, 0, 1), 0.12 * smooth(t, 0.9, 1.2) * (1 - smooth(t, 2.5, 3))));
    const first = smooth(t, 1.3, 2.55);
    if (t < 3.1) { this.fill(this.bowl, 0.92 * (1 - first), this.soup); this.fill(this.jug, first * 0.9, this.soup); if (t > 1.3 && t < 2.6) this.run(this.bowl.on, [0.0475, 0.0545, 0], this.jug, this.soup); else this.flow.visible = false; this.leavesFloat(1 - first * 0.6, t); }
    this.once('pour', 1.3, () => this.sound('pour', 0.32, 1.45)); this.once('down', 3.02, () => this.sound('plate', 0.18, 1.6));
    if (t < 3.1) return;
    const keys: Key[] = [{ t: 3.4, p: j }], a = 1.0, c = Math.cos(a), s = Math.sin(a), lx = PITCHER_LIP.x * c + PITCHER_LIP.y * s, ly = -PITCHER_LIP.x * s + PITCHER_LIP.y * c;
    [2, 1, 0].forEach((n, i) => { const p = CUPS[n], t0 = 3.85 + i * 0.75, q: V3 = [p[0] - lx, p[1] + 0.085 - ly, p[2]]; keys.push({ t: t0, p: q, tip: 0.6 }, { t: t0 + 0.12, p: q, tip: a + 0.2 * i }, { t: t0 + 0.45, p: q, tip: a + 0.12 + 0.24 * i }); });
    keys.push({ t: 6.1, p: [j[0], j[1] + 0.05, j[2]] }, { t: 6.35, p: j });
    this.path(this.jug.on, keys, t);
    this.flow.visible = false;
    [2, 1, 0].forEach((n, i) => {
      const t0 = 3.93 + i * 0.75, k = smooth(t, t0, t0 + 0.42);
      if (k > 0) this.fill(this.cups[n], k * 0.86, this.soup);
      if (k > 0 && k < 1) { this.run(this.jug.on, [PITCHER_LIP.x, PITCHER_LIP.y, 0], this.cups[n], this.soup); this.fill(this.jug, 0.9 - 0.3 * (i + k), this.soup); }
      this.once(`cup${n}`, t0, () => this.sound('pour', 0.2, 1.9 + 0.1 * i));
    });
    if (t > 5.9) this.fill(this.jug, 0, this.soup);
    this.once('jug', 6.33, () => this.sound('plate', 0.18, 1.4));
  }

  private sip(t: number): void {
    const c = this.cups[0], home = CUPS[0], q = CUES.chairSip.at, held = smooth(t, q.grab, q.grab + 0.14) * (1 - smooth(t, q.down, q.down + 0.16)), tip = smooth(t, q.lips - 0.1, q.tipped) * (1 - smooth(t, q.lowered - 0.3, q.lowered));
    this.at.worldToLocal(this.palm.getWorldPosition(P));
    // the palm holds the cup by its side: tipping lowers the rim towards the mouth and leaves the gripped middle in the hand
    c.on.rotation.set(-0.95 * tip * held, 0, 0);
    P.x += 0.035; P.y += 0.02 * tip - 0.01;
    P.sub(R.set(0, 0.02, 0).applyQuaternion(c.on.quaternion));
    c.on.position.set(lerp(home[0], P.x, held), lerp(home[1], P.y, held), lerp(home[2], P.z, held));
    if (t > q.tipped - 0.1) this.fill(c, 0.86 * (1 - 0.96 * smooth(t, q.tipped - 0.1, q.lowered - 0.1)), this.soup);
    this.once('gulp', q.tipped, () => this.sound('gulp', 0.35, 1.15)); this.once('down', q.down + 0.1, () => this.sound('plate', 0.16, 1.8));
  }

  private leavesFloat(open: number, t: number): void {
    const d = TEAS[this.kind!].dry, lit = 1 + 0.75 * open, y = lerp(this.bowl.y0, this.bowl.y1, this.bowl.fill);
    this.wet.mesh.visible = true;
    this.wet.list.forEach((l, i) => {
      const a = i * 2.4 + 0.12 * Math.sin(t * 0.8 + i), r = lerp(0.02, 0.033, clamp(this.bowl.fill * 1.4, 0, 1)) * Math.sqrt(((i * 13) % 34) / 34), top = i % 3 !== 0;
      l.x = Math.cos(a) * r; l.z = Math.sin(a) * r; l.y = top ? Math.max(0.012, y - 0.0006 + 0.0022 * ((i * 0.37) % 1)) : 0.012 + 0.006 * ((i * 0.37) % 1);
      l.b = 0.12 * Math.sin(i); l.c = 0.12 * Math.cos(i * 1.3); l.long = lerp(0.019, 0.027, open); l.curl = lerp(0.9, 0.2, open);
      const s = (0.85 + 0.3 * ((i * 0.618) % 1)) * lit; l.r = d[0] * s; l.g = d[1] * s * 1.08; l.bl = d[2] * s;
    });
    this.wet.write();
  }

  /** The colour of the tea after standing for `k` times its best while. */
  private tint(k: number): void {
    const s = TEAS[this.kind!], u = clamp(k / 2.2, 0, 1);
    A.set(s.thin); B.set(s.strong);
    this.soup.copy(WATER).lerp(A, smooth(k, 0, 0.5)).lerp(B, u);
  }

  private done(act: Act): void {
    const { play } = this.c;
    if (act === 'leaf') { this.lid.position.set(...HOME.aside); this.dish.position.set(...HOME.dish); }
    else if (act === 'pour') { this.stood = 0; this.strength = 0; play.store.add('tea.brewed', 1); }
    else if (act === 'out') { this.stood = -1; this.poured = true; this.round++; }
    else {
      const s = TEAS[this.kind!], k = this.strength, taste = s.taste[k < 0.62 ? 0 : k < 1.45 ? 1 : 2];
      play.player.poseSwap('chairTable'); play.player.character.detach(this.palm);
      this.cups[0].on.position.set(...CUPS[0]); this.cups[0].on.rotation.set(0, 0, 0);
      this.drunk = true; play.store.add('tea.drunk', 1);
      if (k >= 0.62 && k < 1.45) play.store.add(`tea.good.${this.kind}`, 1);
      play.notify(`${s.name} · ${taste}`);
    }
  }

  /** Everything back in its place, when the host gets up in the middle of it. */
  private tidy(): void {
    const set = (o: THREE.Object3D, p: V3) => { o.position.set(...p); o.rotation.set(0, 0, 0); };
    set(this.kettle, HOME.kettle); set(this.bowl.on, HOME.bowl); set(this.lid, HOME.lid); set(this.jug.on, HOME.jug); set(this.dish, HOME.dish); this.cups.forEach((c, i) => set(c.on, CUPS[i]));
    this.c.play.player.character.detach(this.palm);
    this.flow.visible = this.dry.mesh.visible = this.wet.mesh.visible = false;
    for (const v of [this.bowl, this.jug, ...this.cups]) this.fill(v, 0, WATER);
    this.kind = null; this.act = null; this.stood = -1; this.poured = this.drunk = false; this.round = 0;
  }

  update(dt: number): void {
    const { play } = this.c, pl = play.player, cam = play.camera.position, was = this.seated;
    const far = Math.hypot(cam.x - this.host.x, cam.z - this.host.z) > 16 || Math.abs(cam.y - this.host.y) > 6;
    this.at.visible = !far;
    this.seated = (pl.posing === 'chair' || pl.posing === 'chairTable' || pl.posing === 'chairSip') && Math.hypot(pl.pos.x - this.host.x, pl.pos.z - this.host.z) < 0.3 && Math.abs(pl.pos.y - this.host.y) < 0.7;
    if (this.seated && !was) { this.rest = 0; if (pl.posing === 'chair') pl.poseSwap('chairTable'); play.face(this.yaw, 0.42, -2.4); }
    if (!this.seated) {
      if (was) { if (this.act) this.tidy(); this.c.card.close(); }
      if (this.kind && (this.rest += dt) > 40) this.tidy();
    }
    if (far) return;
    if (this.act) {
      this.t += dt;
      const t = this.t;
      if (this.act === 'leaf') this.leaf(t); else if (this.act === 'pour') this.pour(t); else if (this.act === 'out') this.outFlow(t); else this.sip(t);
      const long = { leaf: LEAF, pour: POUR, out: OUT, sip: SIP }[this.act];
      if (t >= long) { const a = this.act; this.act = null; this.flow.visible = false; this.done(a); }
    }
    if (this.stood >= 0 && !this.act && this.kind) {
      this.stood += dt;
      this.strength = this.stood / TEAS[this.kind].best * (1 - 0.16 * this.round);
      this.tint(this.strength); this.fill(this.bowl, 0.92, this.soup);
    }
    // steam from the kettle, and from whatever is hot and open
    if ((this.steam -= dt) <= 0) {
      this.steam = 0.34;
      const puff = (o: THREE.Object3D, x: number, y: number, a: number) => { o.localToWorld(P.set(x, y, 0)); this.c.puffs().emit(P.x, P.y, P.z, 0.01, 0.13 + 0.07 * Math.random(), 0.01, 0.014, 0.055, 1.5, 0.95, 0.95, 0.94, a, 0.4); };
      puff(this.kettle, KETTLE.spout.x, KETTLE.spout.y + 0.01, 0.1);
      if (this.cups[0].fill > 0.3) for (const c of this.cups) if (c.fill > 0.3) puff(c.on, 0, 0.035, 0.07);
      if (this.stood >= 0 || this.act === 'pour') puff(this.bowl.on, 0.03, 0.06, 0.08);
    }
  }
}
