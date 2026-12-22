import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Contact } from '../../player/Touch';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { loadKit, type Kit, type Villa } from '../../villa/Villa';
import type { Offer } from '../Interact';
import { ParlourHud } from '../parlour/ParlourHud';
import type { PlayCtx, Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import type { Puffs } from '../vehicles/fx';
import { GLAZES, PLACES, PotMesh, load, save, title, verdict, type Saved, type Work } from './works';

export interface PotteryHost { puffs: () => Puffs; persist: boolean }

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
type V3 = readonly [number, number, number];
interface Spot { on: THREE.Object3D; x: number; z: number }

/** Measures of the furniture, tools/villa/pottery_items.py: slab of `wedge_table`; crocks of `glaze_bench`; boards of `show_shelf`. */
const SLAB = 0.838, CROCK = (i: number): number => -1.25 + 0.5 * i, GLAZE = 0.92, BOARDS = [0.9, 1.38, 0.42, 1.86], MATS = [-0.78, 0, 0.78];
/** The dragon kiln, tools/villa/villa_pottery.py, in the metres of the house: its middle, its doors, its slope, its fire mouth. */
const KZ = 11, DOORS = [-24.6, -32.6, -40.6], K0 = -20, K1 = -45, slope = (x: number): number => -0.15 + Math.max(0, K0 - x) * 0.2, FACE = 12.68, MOUTH = { x: -19.62, y: 0.46, z: 11 };
const PUSHES = 6, PUSH = 0.95, TOSS = 0.95, DIP = 3.4, BRICKS = 2.4;
/** Degrees: what the glaze wants, and where it begins to run wild; seconds it has to last; hours until the kiln is cool. */
const GOOD = [1230, 1330] as const, WILD = 1350, SOAK = 18, COOL = 2;

interface Act { t: number; long: number; tick: (t: number, dt: number) => void; done: () => void; hint: string }

const P = new THREE.Vector3(), Q = new THREE.Vector3();

/**
 * 溪山窑: a pot by one's own hands. Clay is kneaded on the slab, thrown on the wheel (Throwing.ts), dipped into the glazes,
 * walled into the dragon kiln and burnt with wood thrown in by the piece; when the kiln has cooled it is opened, and what
 * comes out stands on the shelves of the showroom from then on. Things are found by their furniture when the house loads.
 */
export class PotteryCraft implements Toy {
  readonly saved: Saved;
  private v: Villa | null = null;
  private kit: Kit | null = null;
  private walk: Walkup; private hud = new ParlourHud();
  private tables: Spot[] = []; private benches: Spot[] = []; private shelves: Spot[] = []; private bins: Spot[] = [];
  /** what is in the arms, on the slab or in the kiln */
  private pot: PotMesh | null = null; private lump: THREE.Mesh | null = null; private log: THREE.Group | null = null; private doors: { g: THREE.Group; parts: { geo: THREE.BufferGeometry; n: number }[] }[] = [];
  private glow: THREE.Mesh[] = []; private rack = new THREE.Group();
  private act: Act | null = null;
  private kneading: { at: Spot; done: number; t: number } | null = null;
  private fire: { t: number; fuel: number; temp: number; soak: number; wild: number; toss: number; at: number } | null = null;
  /** the fire that was left burning low: it is taken up again */
  private embers = { temp: 0, soak: 0, wild: 0 };
  private hour = -1; private smoke = 0; private flame = 0; private wrote = 0; private inv = new THREE.Matrix4(); private hands = false; private near = false;
  private built = false;

  constructor(private play: PlayCtx, private host: PotteryHost) {
    this.saved = load(host.persist);
    this.walk = new Walkup(play.player, (x, z, y) => play.world.groundAt(x, z, y));
  }

  /** Called for every house as it is built; only the pottery has these things. */
  async furnish(v: Villa): Promise<void> {
    const items = v.data?.items ?? [];
    if (!items.some((i) => i.n === 'wedge_table')) return;
    this.kit = await loadKit('pottery_kit');
    this.v = v;
    const spot = (it: { p: number[]; r: number }): Spot => { const on = new THREE.Group(); on.position.set(it.p[0], it.p[1], it.p[2]); on.rotation.y = it.r; v.add(on); on.updateWorldMatrix(true, false); return { on, x: it.p[0], z: it.p[2] }; };
    for (const it of items) {
      if (it.n === 'wedge_table') this.tables.push(spot(it)); else if (it.n === 'glaze_bench') this.benches.push(spot(it));
      else if (it.n === 'show_shelf') this.shelves.push(spot(it)); else if (it.n === 'clay_bin') this.bins.push(spot(it));
    }
    this.inv.copy(this.tables[0].on.parent!.matrixWorld).invert();
    // the lump on the slab and in the arms
    const g = new THREE.IcosahedronGeometry(0.085, 5), p = g.getAttribute('position'), col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      P.fromBufferAttribute(p, i).normalize();
      const k = 1 + 0.05 * Math.sin(P.x * 7 + 1) * Math.sin(P.y * 6) + 0.035 * Math.sin(P.z * 11 + P.x * 5), q = 0.86 + 0.14 * Math.sin(P.x * 19 + P.y * 13) * Math.sin(P.z * 17);
      p.setXYZ(i, P.x * 0.085 * k, P.y * 0.085 * k, P.z * 0.085 * k); col.set([q * 0.79, q * 0.76, q * 0.73], i * 3);
    }
    g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv');
    this.lump = new THREE.Mesh(g, v.material('clay_wet', 'kit')); this.lump.castShadow = this.lump.receiveShadow = true;
    this.pot = new PotMesh(v, 44);
    this.log = this.piece('kiln_log');
    for (const x of DOORS) {
      const d = this.piece('kiln_door'), parts = d.children.map((c) => { const geo = (c as THREE.Mesh).geometry; byHeight(geo); return { geo, n: geo.index!.count }; });
      d.position.set(x, slope(x) + 0.02, FACE - 0.14); this.doors.push({ g: d, parts });
    }
    const quad = (w: number, h: number) => { const q = new THREE.PlaneGeometry(w, h); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3)); return new THREE.Mesh(q, v.material('ember', 'kit')); };
    const mouth = quad(0.82, 0.62); mouth.rotation.y = Math.PI / 2; mouth.position.set(K0 - 0.28, 0.5, KZ); this.glow.push(mouth);
    for (const h of v.data!.kiln?.holes ?? []) { const q = quad(0.17, 0.17); q.position.set(h[0], h[1] - 0.075, h[2] - Math.sign(h[2] - KZ) * 0.045); q.rotation.x = -Math.PI / 2; this.glow.push(q); }
    v.add(this.lump, this.pot.mesh, this.log, ...this.doors.map((d) => d.g), ...this.glow, this.rack);
    this.built = true;
    this.shelve(); this.show();
  }

  private piece(name: string): THREE.Group {
    const g = new THREE.Group();
    for (const part of this.kit!.get(name) ?? []) { const m = new THREE.Mesh(part.geometry.clone(), this.v!.material(part.material, 'kit')); m.castShadow = m.receiveShadow = true; g.add(m); }
    return g;
  }

  get busy(): boolean { return !!this.act || !!this.kneading || !!this.fire || this.walk.busy; }
  /** 0..1 for the camera of the view from outside: near enough to see the hands. */
  close = 0;
  private get arms(): boolean { const s = this.saved.stage; return s === 'clay' || s === 'raw' || s === 'glazed' || s === 'done'; }

  private set(stage: Saved['stage']): void { this.saved.stage = stage; save(this.saved, this.host.persist); this.show(); }

  /** Everything where the saved state has it. */
  private show(): void {
    if (!this.built) return;
    const s = this.saved, pot = this.pot!, m = pot.mesh, shut = s.stage === 'walled' || s.stage === 'cool';
    this.lump!.visible = s.stage === 'clay'; this.lump!.scale.setScalar(1); this.lump!.rotation.set(0, 0, 0);
    this.log!.visible = false;
    m.visible = !!s.now && s.stage !== 'none' && s.stage !== 'clay' && !shut;
    if (s.now) { pot.shape(s.now); pot.paint(s.now, s.stage === 'done' ? 'fired' : 'dry'); }
    if (s.stage === 'kiln') { m.position.set(DOORS[0], slope(DOORS[0]) + 0.03, FACE - 0.62); m.rotation.set(0, 0, 0); }
    for (const d of this.doors) { d.g.visible = shut; for (const p of d.parts) p.geo.setDrawRange(0, Infinity); }
    this.warm(s.stage === 'cool' ? 0.4 * clamp(s.left / COOL, 0, 1) : 0);
  }
  private warm(k: number): void { this.glow.forEach((g, i) => { g.visible = k > (i ? 0.35 : 0.02); }); }

  // ---------------------------------------------------------------- the wheel's side of it
  /** The lump goes from the arms to the wheel, or back. */
  lay(): void { if (this.lump) this.lump.visible = false; this.play.player.touch.stop(); this.hands = false; this.saved.stage = 'none'; save(this.saved, this.host.persist); }
  lift(): void { this.set('clay'); }
  thrown(w: Work): void {
    this.saved.now = w; this.set('raw'); this.play.store.add('pottery.thrown');
    this.play.notify('割下来了，小心捧着。到大厅里边的釉缸前，挑一个颜色浸下去');
    this.play.audio.playAt('plate', this.play.player.pos.x, this.play.player.pos.y + 0.8, this.play.player.pos.z, 0.15, 2, 12, 0.6);
  }
  slosh(x: number, y: number, z: number): void { this.play.synth.swash(x, y, z, 0.12); }

  // ---------------------------------------------------------------- what can be done where one stands
  offer(pl: Player): Offer | null {
    if (!this.built || this.busy || !this.near) return null;
    const s = this.saved, w = s.now, at = (o: Spot) => o.on.worldToLocal(P.copy(pl.pos)), by = (list: Spot[], wide: number, deep = 1.5) => list.find((o) => { const l = at(o); return Math.abs(l.x) < wide && l.z > 0.2 && l.z < deep && Math.abs(l.y) < 0.6; });
    const table = by(this.tables, 1.1);
    if (table && s.stage === 'none') return { text: '揉一块陶泥', at: null, act: () => this.knead(table) };
    if (this.arms && s.stage !== 'done' && by(this.bins, 0.9)) return { text: s.stage === 'clay' ? '把泥放回泥缸' : '揉回泥里，重新来过', at: null, act: () => { s.now = null; this.set('none'); this.sound('rustle', 0.2, 0.7); } };
    if (w && (s.stage === 'raw' || (s.stage === 'glazed' && w.g[1] < 0))) {
      const bench = by(this.benches, 1.75);
      if (bench) { const i = clamp(Math.round((at(bench).x + 1.25) / 0.5), 0, 5); return { text: s.stage === 'raw' ? `浸进${GLAZES[i].name}釉` : i === w.g[0] ? `口沿再浸一次${GLAZES[i].short}` : `口沿再浸一层${GLAZES[i].short}`, at: null, act: () => this.dip(bench, i) }; }
    }
    if (s.stage === 'done') {
      const shelf = by(this.shelves, 1.5);
      if (shelf) return { text: `把${title(w!)}摆上展架`, at: null, act: () => this.place(shelf) };
    }
    if (!this.arms) {
      const shelf = by(this.shelves, 1.4, 1.3);
      if (shelf) { const l = at(shelf), n = this.shelves.indexOf(shelf) * 12, col = l.x < -0.39 ? 0 : l.x < 0.39 ? 1 : 2, mine = [0, 1, 2, 3].map((b) => s.shelf[n + b * 3 + col]).filter((q): q is Work => !!q); if (mine.length) return { text: '看看自己烧的器物', at: null, act: () => this.play.notify(mine.length > 1 ? `从上到下：${mine.map(title).join('、')}` : `${title(mine[0])} · ${verdict(mine[0])}`) }; }
    }
    // the kiln
    const h = P.copy(pl.pos).applyMatrix4(this.inv), level = Math.abs(h.y - slope(h.x)) < 1, door = Math.abs(h.x - DOORS[0]) < 0.95 && h.z > 12.3 && h.z < 14.3 && level;
    if (door) {
      if (s.stage === 'raw' || s.stage === 'glazed') return { text: s.stage === 'raw' ? '不上釉，直接放进窑里' : '把坯体放进龙窑', at: null, act: () => this.put() };
      if (s.stage === 'kiln') return { text: '用砖砌上窑门', at: null, act: () => this.wallUp() };
      if (s.stage === 'cool') return s.left > 0 ? { text: '摸摸窑门', at: null, act: () => this.feel() } : { text: '拆开窑门', at: null, act: () => this.open() };
    }
    if (Math.abs(h.x - MOUTH.x - 0.9) < 1 && Math.abs(h.z - KZ) < 1.1 && level) {
      if (s.stage === 'walled') return { text: this.embers.temp > 200 ? '接着烧窑' : '点火烧窑', at: null, act: () => this.light() };
      if (s.stage === 'none') return { text: '看看火膛', at: null, act: () => this.play.notify('灶膛扫得干干净净，松柴也劈好了，就等一件坯体进窑') };
      if (s.stage === 'kiln') return { text: '看看火膛', at: null, act: () => this.play.notify('窑门还敞着：先到坡上第一道窑门，把砖砌好') };
      if (s.stage === 'cool') return { text: '看看火膛', at: null, act: () => this.feel() };
    }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.act) { if (this.act.hint) hint(this.act.hint); return; }
    const k = this.kneading, f = this.fire;
    if (k) { if (k.t < 0 && k.done < PUSHES) offer('推揉', () => { k.t = 0; }); hint(k.done < PUSHES ? `把泥里的气泡揉出来 ${k.done}/${PUSHES} · 按 E 推揉` : '揉匀了'); }
    if (f) {
      if (f.toss < 0) offer('投柴', () => this.toss());
      hint(f.temp < 700 ? '火刚起来，多投几块柴 · 按 E 投柴' : f.temp < GOOD[0] ? '火苗发白了，再添几块 · 按 E 投柴' : f.temp > WILD ? '火太猛了，釉要自己变颜色了 · 不想窑变就等一等' : f.temp > GOOD[1] ? '够热了，等一等再投' : '正好！稳住这个火 · 按 E 投柴');
    }
  }

  private run(long: number, tick: Act['tick'], done: () => void, hint = ''): void { this.act = { t: 0, long, tick, done, hint }; }
  private sound(name: 'pour' | 'plate' | 'rustle', volume: number, rate = 1): void { const p = this.play.player.pos; this.play.audio.playAt(name, p.x, p.y + 0.9, p.z, volume, 2, 14, rate); }
  /** Walk up to a place of `on` (its own metres), facing `yaw` in its own turn. */
  private go(on: THREE.Object3D, x: number, z: number, yaw: number, then: () => void): void {
    on.localToWorld(P.set(x, 0, z)); const face = dirOf(on, yaw);
    this.walk.start({ x: P.x, z: P.z, yaw: face }, () => { const pl = this.play.player; pl.startPose('idle', { y: pl.pos.y, yaw: face, lock: true }); then(); });
  }
  private free(): void { const pl = this.play.player; pl.touch.stop(); this.hands = false; if (pl.state === 'pose') pl.endPose(); }

  // ---------------------------------------------------------------- kneading
  private knead(on: Spot): void {
    this.go(on.on, 0, 0.78, Math.PI, () => {
      this.kneading = { at: on, done: 0, t: -1 };
      this.lump!.visible = true;
      this.play.face(this.play.player.yaw, 0.5, 1.45);
      this.play.player.touch.start({ seconds: 1e6, bow: 0.75, eyes: this.world(on.on, [0, SLAB, 0.02]), L: (_t, k) => this.kneadHand(-1, k), R: (_t, k) => this.kneadHand(1, k) });
      this.sound('rustle', 0.22, 0.7);
    });
  }
  private get press(): number { const t = this.kneading?.t ?? -1; return t < 0 ? 0 : smooth(t, 0, PUSH * 0.45) * (1 - smooth(t, PUSH * 0.6, PUSH)); }
  private kneadHand(side: number, k: Contact): boolean {
    const n = this.kneading;
    if (!n) return false;
    const p = this.press;
    hold(k, n.at.on, [side * 0.052, SLAB + lerp(0.155, 0.088, p), lerp(0.08, -0.03, p)], [-side * 0.15, -1, -0.25], [-side * 0.3, -0.25, -1], 0.26);
    return true;
  }
  private kneadTick(dt: number): void {
    const n = this.kneading!, l = this.lump!, was = n.t;
    if (this.play.player.posing !== 'idle') { this.kneading = null; this.show(); return; }
    if (n.t >= 0) n.t += dt;
    if (was < PUSH * 0.45 && n.t >= PUSH * 0.45) { this.sound('rustle', 0.16, 0.55 + 0.1 * Math.random()); this.play.synth.thunk(P.setFromMatrixPosition(n.at.on.matrixWorld).x, P.y + SLAB, P.z, 0.25); }
    const p = this.press, u = n.done + (n.t >= 0 ? clamp(n.t / PUSH, 0, 1) : 0);
    l.position.copy(this.home(n.at.on, [0, SLAB + 0.074 - 0.022 * p, 0.01 - 0.035 * p]));
    l.rotation.set(-u * 1.15, n.at.on.rotation.y, 0, 'YXZ'); l.scale.set(1 + 0.2 * p, 1 - 0.2 * p, 1 + 0.12 * p);
    if (n.t >= PUSH) {
      n.t = -1; n.done++;
      if (n.done >= PUSHES) { this.kneading = null; this.free(); this.set('clay'); this.play.store.add('pottery.clay'); this.play.notify('泥揉匀了，抱到拉坯机前坐下'); }
    }
  }

  // ---------------------------------------------------------------- glazing
  private dip(on: Spot, i: number): void {
    const s = this.saved, w = s.now!, second = s.stage === 'glazed', x = CROCK(i), H = w.h / 1000;
    this.go(on.on, x, 0.7, Math.PI, () => {
      const m = this.pot!.mesh, from = m.position.clone(), over = this.home(on.on, [x, GLAZE + H + 0.12, 0.02]), deep = second ? H * 0.44 : Math.max(H * 0.8, H - 0.022), low = this.home(on.on, [x, GLAZE + H - deep, 0.02]), old = w.g.slice() as Work['g'];
      let wet = false, out = false;
      this.play.face(this.play.player.yaw, 0.5, 1.5);
      this.play.player.touch.start({ seconds: DIP, bow: 0.7, eyes: this.world(on.on, [x, GLAZE, 0.05]), L: (_t, k) => this.potHand(-1, k), R: (_t, k) => this.potHand(1, k) });
      this.run(DIP, (t) => {
        const up = smooth(t, 0.15, 0.8), down = smooth(t, 0.95, 1.55) * (1 - smooth(t, 2.0, 2.5)), back = smooth(t, 2.75, DIP - 0.05), turn = Math.PI * (smooth(t, 0.2, 0.85) - back);
        m.position.lerpVectors(from, over, up).lerp(low, down).lerp(from, back); m.rotation.set(turn, this.yawOf(on.on), 0, 'YXZ');
        // upside down its lip is H below the foot; the hands have it by the foot
        if (t > 1.25 && !wet) { wet = true; w.g = second ? [old[0], i] : [i, -1]; this.sound('pour', 0.3, 0.8); this.puddle(on.on, x); }
        if (wet) { const k = smooth(t, 1.2, 1.6); this.pot!.paint(w, 'dry', second ? [1, k] : [k, 1]); }
        if (t > 2.3 && !out) { out = true; this.sound('pour', 0.16, 1.7); }
      }, () => {
        this.free(); this.set('glazed'); this.play.store.add('pottery.glazed');
        this.play.notify(second ? '两层釉都挂好了，捧到龙窑坡上第一道窑门' : `${GLAZES[i].name}釉挂匀了。口沿可以再浸一层别的釉，也可以直接捧去龙窑`);
      }, '倒扣着浸下去，数三下，再提起来');
    });
  }
  private puddle(on: THREE.Object3D, x: number): void { on.localToWorld(P.set(x, GLAZE, 0.02)); this.play.synth.swash(P.x, P.y, P.z, 0.25); }

  /** Both hands on the pot, wherever it is: round its belly, or by the foot while it hangs upside down. */
  private potHand(side: number, k: Contact): boolean {
    const m = this.pot!.mesh, w = this.saved.now;
    if (!w) return false;
    const over = Math.cos(m.rotation.x) < 0, u = over ? 0.1 : 0.42, y = w.h / 1000 * u, r = Math.max(0.03, w.r[Math.round(u * (w.r.length - 1))] / 1000), pl = this.play.player;
    m.updateWorldMatrix(true, false);
    k.at.set(0, y, 0).applyMatrix4(m.matrixWorld);
    // the right hand is on the player's right
    const rx = -Math.cos(pl.yaw), rz = Math.sin(pl.yaw), fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
    k.at.x += rx * side * (r + 0.004); k.at.z += rz * side * (r + 0.004);
    k.into.set(-rx * side, 0.12, -rz * side); k.fingers.set(fx - rx * side * 0.25, -0.1, fz - rz * side * 0.25); k.curl = 0.32; k.fist = false;
    return true;
  }

  // ---------------------------------------------------------------- the kiln
  private get house(): THREE.Object3D { return this.lump!.parent!; }
  private put(): void {
    const x = DOORS[0], pot = this.pot!.mesh;
    this.go(this.house, x, 13.05, Math.PI, () => {
      this.play.face(this.play.player.yaw, 0.35, 1.2);
      const from = pot.position.clone(), to = new THREE.Vector3(x, slope(x) + 0.03, FACE - 0.62), mid = new THREE.Vector3(x, slope(x) + 0.6, FACE - 0.25);
      this.play.player.touch.start({ seconds: 1.9, bow: 1.25, eyes: this.world(this.house, [x, slope(x) + 0.2, FACE - 0.5]), L: (_t, k) => this.potHand(-1, k), R: (_t, k) => this.potHand(1, k) });
      this.run(1.9, (t) => { pot.position.lerpVectors(from, mid, smooth(t, 0.1, 0.8)).lerp(to, smooth(t, 0.7, 1.45)); pot.rotation.set(0, 0, 0); }, () => { this.free(); this.set('kiln'); this.embers = { temp: 0, soak: 0, wild: 0 }; this.sound('plate', 0.2, 0.6); this.play.notify('坯体放稳了。用砖把窑门砌上，火气才不会跑'); });
    });
  }
  private bricks(k: number): void { const d = this.doors[0]; d.g.visible = k > 0; for (const p of d.parts) p.geo.setDrawRange(0, Math.round(p.n / 3 * k) * 3); }
  private course(up: boolean): (t: number) => void {
    const x = DOORS[0]; let last = 0;
    return (t) => {
      const k = clamp((t - 0.25) / (BRICKS - 0.5), 0, 1), row = Math.floor(k * 17);
      this.bricks(up ? row / 17 : 1 - row / 17);
      if (row !== last) { last = row; this.house.localToWorld(P.set(x, slope(x) + 1, FACE)); this.play.synth.clack(P.x, P.y, P.z, 0.5 + 0.15 * Math.random(), 0.35); }
    };
  }
  private brickHands(up: boolean): void {
    const x = DOORS[0], hand = (side: number) => (t: number, k: Contact) => {
      const a = clamp((t - 0.25) / (BRICKS - 0.5), 0, 1), y = slope(x) + 0.1 + 1.45 * (up ? a : 1 - a), beat = Math.sin(t * 9 + side) * 0.05;
      hold(k, this.house, [x + side * -0.17 + beat, y, FACE - 0.05 + Math.abs(beat)], [0, -0.1, -1], [side * 0.15, 0.9, -0.1], 0.3);
    };
    this.play.player.touch.start({ seconds: BRICKS, bow: this.play.player.character.headless ? 0.3 : 1.0, eyes: this.world(this.house, [x, slope(x) + 1, FACE - 0.1]), L: hand(-1), R: hand(1) });
  }
  private wallUp(): void {
    this.go(this.house, DOORS[0], 13.2, Math.PI, () => {
      this.brickHands(true);
      this.run(BRICKS, this.course(true), () => { this.free(); this.set('walled'); this.play.notify('窑门砌好了。到坡下的火膛口点火'); }, '一块一块往上砌');
    });
  }
  private feel(): void {
    const h = this.saved.left, p = this.play.player;
    p.touch.press(null, { seconds: 0.8 });
    this.play.notify(h > COOL * 0.6 ? `砖还烫手，再凉 ${Math.ceil(h * 60 / 10) * 10} 分钟（岛上的时间）就能开窑。在屋顶露台坐坐，或者睡一觉` : h > 0 ? '砖是温的了，再等一小会儿' : '窑凉透了，到坡上第一道窑门开窑');
  }

  private light(): void {
    this.go(this.house, MOUTH.x + 1.02, KZ, -Math.PI / 2, () => {
      const pl = this.play.player, e = this.embers;
      pl.startPose('idle', { y: pl.pos.y, yaw: pl.yaw });
      this.play.face(pl.yaw, 0.28, 0.8);
      this.fire = { t: 0, fuel: 0.7, temp: Math.max(220, e.temp), soak: e.soak, wild: e.wild, toss: -1, at: 0 };
      this.house.localToWorld(P.set(MOUTH.x, MOUTH.y, MOUTH.z)); this.play.synth.puff(P.x, P.y, P.z, 0.8);
      this.toss();
    });
  }
  private toss(): void {
    const f = this.fire;
    if (!f || f.toss >= 0) return;
    f.toss = 0;
    this.play.player.touch.start({ seconds: TOSS, bow: 0.55, eyes: this.world(this.house, [MOUTH.x, MOUTH.y, KZ]), R: (t, k) => { this.logAt(t, Q); hold(k, this.house, [Q.x + 0.1, Q.y + 0.01, Q.z - 0.03], [-0.2, 0.75, 0.3], [-1, 0.1, 0], 0.7); return t < TOSS * 0.62; } });
  }
  /** Where the log is: from the side of the body, back, and into the fire. */
  private logAt(t: number, out: THREE.Vector3): THREE.Vector3 {
    const u = t / TOSS, back = smooth(u, 0.05, 0.4), fly = smooth(u, 0.45, 0.95);
    return out.set(lerp(MOUTH.x + 0.62 + 0.12 * back, K0 - 0.7, fly), lerp(0.62 + 0.1 * back, 0.34, fly) + 0.1 * Math.sin(fly * Math.PI) - 0.02, KZ - lerp(0.2, 0, fly));
  }
  private fireTick(dt: number): void {
    const f = this.fire!, pl = this.play.player, log = this.log!;
    f.t += dt;
    if (pl.posing !== 'idle') { this.embers = { temp: f.temp, soak: f.soak, wild: f.wild }; this.fire = null; log.visible = false; this.hud.clear(); pl.touch.stop(); this.play.notify('火还压在灶膛里，回来接着烧就行'); return; }
    f.fuel = Math.max(0, f.fuel - dt * (0.1 + 0.075 * f.fuel));
    const want = 240 + 1500 * (1 - Math.exp(-f.fuel / 2.6));
    f.temp += (want - f.temp) * (1 - Math.exp(-dt / (want > f.temp ? 5.5 : 8)));
    if (f.toss >= 0) {
      const was = f.toss; f.toss += dt;
      this.logAt(f.toss, log.position); log.visible = f.toss < TOSS * 0.93; log.rotation.set(0.4 * f.toss * 6, 0.1, 0.25 * Math.sin(f.toss * 5));
      if (was < TOSS * 0.9 && f.toss >= TOSS * 0.9) {
        f.fuel = Math.min(6, f.fuel + 1);
        this.house.localToWorld(P.set(MOUTH.x, MOUTH.y, KZ)); this.play.synth.thunk(P.x, P.y, P.z, 0.5); this.play.audio.playAt('rustle', P.x, P.y, P.z, 0.3, 2, 16, 0.6);
        for (let i = 0; i < 12; i++) this.spark();
      }
      if (f.toss >= TOSS) f.toss = -1;
    }
    if (f.temp >= GOOD[0] && f.temp <= WILD) f.soak += dt; else if (f.temp > WILD) { f.soak += dt * 0.5; f.wild += dt; }
    this.hud.score(`窑温 <b>${Math.round(f.temp / 10) * 10}°</b>`, `${GOOD[0]}° 到 ${GOOD[1]}° 最好`, f.soak > 0 ? `已烧透 ${Math.min(100, Math.round(f.soak / SOAK * 100))}%` : '还没烧透');
    this.hud.charge(clamp((f.temp - 200) / 1300, 0, 1));
    if (f.soak >= SOAK) {
      const w = this.saved.now!;
      w.heat = f.wild > 5 ? 2 : 1;
      this.fire = null; log.visible = false; this.hud.clear(); this.saved.left = COOL; this.embers = { temp: 0, soak: 0, wild: 0 };
      this.free(); this.set('cool'); this.play.store.add('pottery.fired');
      this.play.synth.ding(pl.pos.x, pl.pos.y + 1, pl.pos.z, 1, 0.4);
      this.play.notify('烧透了，封火！等窑慢慢凉下来（岛上两小时，睡一觉也行），再到坡上拆门开窑');
    }
  }
  private spark(): void {
    this.house.localToWorld(P.set(MOUTH.x - 0.1, MOUTH.y + 0.1 * Math.random(), KZ + (Math.random() - 0.5) * 0.5));
    const out = this.out(0.5 + 0.9 * Math.random());
    this.host.puffs().emit(P.x, P.y, P.z, out.x, 0.5 + Math.random(), out.z, 0.012, 0.004, 0.6 + 0.5 * Math.random(), 1, 0.62, 0.2, 0.95, 0.8, -1.2);
  }
  /** Away from the fire mouth, in the world. */
  private out(k: number): THREE.Vector3 { return Q.set(k, 0, (Math.random() - 0.5) * 0.3).transformDirection(this.house.matrixWorld).multiplyScalar(k); }

  private open(): void {
    const x = DOORS[0], pot = this.pot!, w = this.saved.now!;
    this.go(this.house, x, 13.15, Math.PI, () => {
      this.play.face(this.play.player.yaw, 0.25, 1.35);
      pot.shape(w); pot.paint(w, 'fired'); pot.mesh.visible = true; pot.mesh.position.set(x, slope(x) + 0.03, FACE - 0.62); pot.mesh.rotation.set(0, 0, 0);
      const bricks = this.course(false), from = pot.mesh.position.clone(), mid = new THREE.Vector3(x, slope(x) + 0.75, FACE - 0.15), up = new THREE.Vector3(), long = BRICKS + 4.2;
      this.brickHands(false);
      let took = false;
      this.run(long, (t) => {
        if (t < BRICKS) { bricks(t); return; }
        if (!took) {
          took = true; this.bricks(0);
          this.play.player.touch.start({ seconds: long - BRICKS, bow: 1.25, eyes: pot.mesh.getWorldPosition(new THREE.Vector3()), L: (_t, k) => this.potHand(-1, k), R: (_t, k) => this.potHand(1, k) });
          for (let i = 0; i < 16; i++) { this.house.localToWorld(P.set(x + (Math.random() - 0.5) * 0.7, slope(x) + 0.2 + Math.random(), FACE - 0.2)); this.host.puffs().emit(P.x, P.y, P.z, (Math.random() - 0.5) * 0.3, 0.2, (Math.random() - 0.5) * 0.3, 0.1, 0.5, 1.6, 0.8, 0.77, 0.72, 0.16); }
        }
        // lifted out, up before the eyes, once round
        const u = t - BRICKS, a = smooth(u, 0.35, 1.2), b = smooth(u, 1.1, 1.9);
        this.carryAt(up); up.y += 0.14;
        pot.mesh.position.lerpVectors(from, mid, a).lerp(up, b); pot.mesh.rotation.set(0, smooth(u, 1.7, 3.9) * Math.PI * 2, 0);
      }, () => {
        this.free(); this.saved.made++; this.set('done'); this.play.store.add('pottery.made'); this.play.store.add(`pottery.heat${w.heat}`);
        this.play.synth.ding(this.play.player.pos.x, this.play.player.pos.y + 1, this.play.player.pos.z, 1.5, 0.5);
        this.play.notify(`开窑！${title(w)} · ${verdict(w)}。捧到展厅，摆上展架`);
      }, '一块块拆下窑砖');
    });
  }

  // ---------------------------------------------------------------- the shelves
  private slot(n: number): { shelf: Spot; at: V3 } { const k = n % 12; return { shelf: this.shelves[Math.floor(n / 12)], at: [MATS[k % 3], BOARDS[Math.floor(k / 3)] + 0.005, 0.02] }; }
  private place(on: Spot): void {
    const s = this.saved, w = s.now!, side = this.shelves.indexOf(on), all = this.shelves.map((_, i) => i).sort((a, b) => Number(a !== side) - Number(b !== side));
    const free = all.flatMap((i) => Array.from({ length: 12 }, (_, k) => i * 12 + k)).find((n) => !s.shelf[n]), n = free ?? side * 12 + Math.floor(Math.random() * 12), { shelf, at } = this.slot(n);
    this.go(shelf.on, at[0], 0.72, Math.PI, () => {
      this.play.face(this.play.player.yaw, 0.25, 1.1);
      const m = this.pot!.mesh, from = m.position.clone(), to = this.home(shelf.on, at), mid = this.home(shelf.on, [at[0], at[1] + 0.12, 0.3]);
      this.play.player.touch.start({ seconds: 1.8, bow: 1.1, eyes: this.world(shelf.on, [at[0], at[1] + 0.1, 0.02]), L: (_t, k) => this.potHand(-1, k), R: (_t, k) => this.potHand(1, k) });
      this.run(1.8, (t) => { m.position.lerpVectors(from, mid, smooth(t, 0.1, 0.85)).lerp(to, smooth(t, 0.8, 1.4)); m.rotation.set(0, 0, 0); }, () => {
        const old = s.shelf[n]; s.shelf[n] = w; s.now = null; this.free(); this.set('none'); this.shelve(); this.sound('plate', 0.25, 1.1);
        const count = s.shelf.filter(Boolean).length;
        this.play.notify(old ? `展架满了，新的${title(w)}换下了一件旧作` : count === 1 ? `${title(w)}，展架上的第一件作品` : `${title(w)}摆好了，展架上有 ${count} 件你烧的器物`);
      });
    });
  }
  /** All finished pots in one or two meshes. */
  private shelve(): void {
    if (!this.v || this.shelves.length < 2) return;
    for (const c of [...this.rack.children]) { (c as THREE.Mesh).geometry.dispose(); c.removeFromParent(); }
    const by = new Map<THREE.Material, THREE.BufferGeometry[]>(), one = new PotMesh(this.v, 26, 0.5);
    this.saved.shelf.forEach((w, n) => {
      if (!w || n >= PLACES) return;
      const { shelf, at } = this.slot(n);
      one.shape(w); one.paint(w, 'fired');
      const g = one.mesh.geometry.clone().rotateY(w.seed % 6.28), p = this.home(shelf.on, at); g.translate(p.x, p.y, p.z);
      const m = one.mesh.material as THREE.Material; by.set(m, [...(by.get(m) ?? []), g]);
    });
    for (const [m, list] of by) { const mesh = new THREE.Mesh(mergeGeometries(list)!, m); mesh.castShadow = mesh.receiveShadow = true; this.rack.add(mesh); }
    one.dispose();
  }

  // ---------------------------------------------------------------- places
  private world(on: THREE.Object3D, at: V3): THREE.Vector3 { return on.localToWorld(new THREE.Vector3(...at)); }
  /** From an item's metres to those of the house. */
  private home(on: THREE.Object3D, at: V3): THREE.Vector3 { const v = new THREE.Vector3(...at); if (on === this.house) return v; on.updateMatrix(); return v.applyMatrix4(on.matrix); }
  private yawOf(on: THREE.Object3D): number { return on === this.house ? 0 : on.rotation.y; }
  /** Before the chest of the player, in the metres of the house. */
  private carryAt(out: THREE.Vector3): THREE.Vector3 {
    const p = this.play.player, h = p.character.height, w = this.saved.now, first = p.character.headless, far = (first ? 0.4 : 0.3) + (w ? Math.max(...w.r) / 1000 * 0.55 : 0.03);        // held up a little where the player's own eyes see it
    out.set(p.pos.x + Math.sin(p.yaw) * far, p.pos.y + h * (first ? 0.79 : 0.6) - (w ? w.h / 1000 * 0.42 : 0), p.pos.z + Math.cos(p.yaw) * far);
    return out.applyMatrix4(this.inv);
  }
  private lumpHand(side: number, k: Contact): boolean {
    const pl = this.play.player, m = this.lump!, rx = -Math.cos(pl.yaw), rz = Math.sin(pl.yaw), fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
    m.updateWorldMatrix(true, false); k.at.setFromMatrixPosition(m.matrixWorld);
    k.at.x += rx * side * 0.07; k.at.z += rz * side * 0.07; k.at.y -= 0.045;
    k.into.set(-rx * side, 0.8, -rz * side); k.fingers.set(fx - rx * side * 0.3, 0.05, fz - rz * side * 0.3); k.curl = 0.36; k.fist = false;
    return true;
  }

  /** Carried in both arms while one walks; put out of sight while one does something else. */
  private carry(): void {
    const pl = this.play.player, clay = this.saved.stage === 'clay', o = clay ? this.lump! : this.pot!.mesh, can = pl.state === 'ground' || pl.state === 'air';
    o.visible = can;
    if (!can) { if (this.hands) { this.hands = false; pl.touch.stop(); } return; }
    const place = () => { this.carryAt(o.position); o.rotation.set(0, pl.yaw - this.v!.site.rot * Math.PI / 2, 0); };
    place();
    if (!this.hands || !pl.touch.busy) {
      if (pl.touch.busy) return;
      this.hands = true;
      const go = () => this.arms && !this.busy && (pl.state === 'ground' || pl.state === 'air');
      pl.touch.start({ seconds: 1e6, bow: 0, eyes: null, L: (_t, k) => { if (!go()) return false; place(); return clay ? this.lumpHand(-1, k) : this.potHand(-1, k); }, R: (_t, k) => { if (!go()) return false; return clay ? this.lumpHand(1, k) : this.potHand(1, k); } });
    }
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, _time: number, _input: Input | null): void {
    this.cool(dt);
    this.walk.update(dt);
    if (!this.built) return;
    const pl = this.play.player, cam = this.play.camera.position, o = this.house.matrixWorld.elements, far = Math.hypot(cam.x - o[12], cam.z - o[14]);
    this.near = Math.hypot(pl.pos.x - o[12], pl.pos.z - o[14]) < 60;
    this.rack.visible = far < 34;
    if (this.kneading) this.kneadTick(dt);
    if (this.fire) this.fireTick(dt);
    const a = this.act;
    if (a) {
      if (pl.state !== 'pose') { this.act = null; pl.touch.stop(); this.hands = false; this.show(); }          // carried off in the middle of it: as it was before
      else { a.t += dt; a.tick(Math.min(a.t, a.long), dt); if (a.t >= a.long) { this.act = null; a.done(); } }
    } else if (this.arms && !this.kneading && this.near && !this.walk.busy) this.carry();
    else if (this.arms && this.walk.busy) { const m = this.saved.stage === 'clay' ? this.lump! : this.pot!.mesh; this.carryAt(m.position); this.hands = false; }
    if (far < 170) this.burn(dt, far);
    this.keepOut(pl);
    const want = this.busy ? 1 : 0;
    this.close = Math.abs(want - this.close) < 0.004 ? want : this.close + (want - this.close) * (1 - Math.exp(-dt * 3.5));
  }

  /** The kiln cools with the hours of the island, also while one sleeps or is away. */
  private cool(dt: number): void {
    const h = this.play.hour(), was = this.hour, s = this.saved;
    this.hour = h;
    if (s.stage !== 'cool' || s.left <= 0 || was < 0) return;
    const gone = (h - was + 24) % 24;
    if (gone > 14) return;                    // the clock was set back, not on
    s.left = Math.max(0, s.left - gone);
    if ((this.wrote -= dt) < 0 || s.left === 0) { this.wrote = 4; save(s, this.host.persist); }
    if (s.left === 0) { this.warm(0); if (this.built) this.play.notify('溪山窑的龙窑凉下来了，可以开窑了'); }
  }

  /** Fire in the mouth and the holes, smoke from the chimney. */
  private burn(dt: number, far: number): void {
    const f = this.fire, s = this.saved, hot = f ? f.temp : this.embers.temp > 200 && s.stage === 'walled' ? 500 : s.stage === 'cool' ? 420 * s.left / COOL : 0;
    if (hot < 60) return;
    if (f) this.warm(clamp((hot - 200) / 1000, 0.05, 1));
    const puffs = this.host.puffs(), k = clamp((hot - 200) / 1100, 0, 1), top = this.v!.data!.kiln?.smoke;
    if ((this.smoke -= dt) < 0 && top) {
      this.smoke = lerp(0.5, 0.13, k);
      this.house.localToWorld(P.set(top[0] + (Math.random() - 0.5) * 0.4, top[1], top[2] + (Math.random() - 0.5) * 0.4));
      const g = lerp(0.82, 0.42, k) + 0.08 * Math.random();
      puffs.emit(P.x, P.y, P.z, 0.25, 0.9 + 0.7 * k, 0.12, 0.35, 0.75, 5, g, g, g * 1.02, 0.1 + 0.2 * k, 0.25);
    }
    if (!f || far > 60 || (this.flame -= dt) > 0) return;
    this.flame = 0.045;
    this.house.localToWorld(P.set(MOUTH.x - 0.25, 0.3 + 0.2 * Math.random(), KZ + (Math.random() - 0.5) * 0.6));
    const out = this.out(0.25 + 0.4 * k), w = lerp(0.35, 0.72, k) + 0.12 * Math.random();
    puffs.emit(P.x, P.y, P.z, out.x, 0.5 + 0.5 * Math.random(), out.z, 0.09 + 0.05 * k, 0.12, 0.42, 1, w, 0.16 + 0.3 * k * k, 0.5, 0.6, 1.2);
    if (Math.random() < 0.12) this.spark();
    const holes = this.v!.data!.kiln?.holes;
    if (holes && k > 0.5 && Math.random() < k) {
      const h = holes[Math.floor(Math.random() * holes.length)];
      this.house.localToWorld(P.set(h[0], h[1], h[2]));
      puffs.emit(P.x, P.y, P.z, 0, 0.7 + 0.8 * Math.random() * k, 0, 0.05, 0.09, 0.5, 1, 0.6, 0.2, 0.5, 0.6, 1);
    }
  }

  /** While it is closed nobody walks through its doors. */
  private keepOut(pl: Player): void {
    const s = this.saved.stage;
    if ((s !== 'walled' && s !== 'cool') || this.act || pl.state !== 'ground') return;
    P.copy(pl.pos).applyMatrix4(this.inv);
    if (P.x > K0 || P.x < K1 || P.z < KZ - 1.2 || P.z > FACE + 0.22 || P.y > slope(P.x) + 1.6) return;
    if (P.z < FACE - 0.6 && DOORS.every((d) => Math.abs(P.x - d) > 0.6)) P.x = DOORS.reduce((a, b) => (Math.abs(b - P.x) < Math.abs(a - P.x) ? b : a));       // was inside when it was walled up: out by the nearest door
    P.z = FACE + 0.22; const y = pl.pos.y; this.house.localToWorld(P); pl.pos.set(P.x, y, P.z);
  }

  /** For tests. */
  get status(): Record<string, unknown> { return { stage: this.saved.stage, act: this.act?.t ?? null, knead: this.kneading?.done ?? null, fire: this.fire && { ...this.fire }, left: this.saved.left, shelf: this.saved.shelf.filter(Boolean).length, walk: this.walk.busy, close: this.close }; }
}

/** The way `yaw` of an item points in the world, as a turn. */
function dirOf(on: THREE.Object3D, yaw: number): number { Q.set(Math.sin(yaw), 0, Math.cos(yaw)).transformDirection(on.matrixWorld); return Math.atan2(Q.x, Q.z); }
/** As `lay` in tea/common.ts: a hand somewhere on a thing, in its own metres. */
function hold(k: Contact, on: THREE.Object3D, at: V3, into: V3, fingers: V3, curl: number): void {
  k.at.set(...at); on.localToWorld(k.at);
  k.into.set(...into).transformDirection(on.matrixWorld); k.fingers.set(...fingers).transformDirection(on.matrixWorld);
  k.curl = curl; k.fist = false;
}
/** Triangles from the lowest to the highest, so that a wall can be drawn as far as it is built. */
function byHeight(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position'), idx = g.index!, tri = Array.from({ length: idx.count / 3 }, (_, i) => { const a = idx.getX(i * 3), b = idx.getX(i * 3 + 1), c = idx.getX(i * 3 + 2); return { a, b, c, y: Math.min(p.getY(a), p.getY(b), p.getY(c)) }; }).sort((q, r) => q.y - r.y);
  g.setIndex(tri.flatMap((t) => [t.a, t.b, t.c]));
}
