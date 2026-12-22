import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import type { Villa } from '../../villa/Villa';
import type { Offer } from '../Interact';
import { Walkup } from '../play/walkup';
import { FULL, PORTIONS, clamp, frame, lay, leaves, lerp, smooth, type TeaCtx } from './common';
import { Heap, type TeaKind, type Tint } from './shapes';

/** The wok of `tea_stove` (tools/villa/teahill_items.py): its middle in the item's metres, and its hollow as [radius, depth]. */
const WOK = { x: -0.12, y: 0.772, z: 0 }, HOLLOW = [[0, -0.292], [0.0615, -0.29], [0.1845, -0.265], [0.3075, -0.19], [0.38, -0.08], [0.41, 0]] as const, STAND = 0.74;
const COUNT = 260;
/** One turn of the leaves: hands together under them, highest point, hands away. */
const SCOOP = 0.5, HIGH = 0.82, AWAY = 1.05, TURN = 1.25;
/** `cook` when the raw smell is gone, when it is oolong, when it is rock tea, when it burns; seconds a layer may lie on the iron. */
const GREEN = 0.3, OOLONG = 0.56, ROCK = 0.8, BURNT = 1.05, LIES = 4.2, WHOLE = 36;

const hollow = (r: number): number => { for (let i = 1; i < HOLLOW.length; i++) if (r <= HOLLOW[i][0]) { const [a, b] = [HOLLOW[i - 1], HOLLOW[i]]; return lerp(a[1], b[1], (r - a[0]) / (b[0] - a[0])); } return 0; };
const FRESH: Tint = [0.36, 0.62, 0.17], DULL: Tint = [0.24, 0.42, 0.13], OLIVE: Tint = [0.3, 0.28, 0.12], BROWN: Tint = [0.17, 0.115, 0.07], COAL: Tint = [0.035, 0.03, 0.028];
const STEPS: [number, Tint][] = [[0, FRESH], [GREEN, DULL], [OOLONG + 0.08, OLIVE], [ROCK + 0.1, BROWN], [1.35, COAL]];
const shade = (k: number, out: number[]): void => { let i = 1; while (i < STEPS.length - 1 && k > STEPS[i][0]) i++; const [a, A] = STEPS[i - 1], [b, B] = STEPS[i], u = clamp((k - a) / (b - a), 0, 1); for (let j = 0; j < 3; j++) out[j] = lerp(A[j], B[j], u); };
export const kindOf = (cook: number, char: number): TeaKind => (cook > BURNT || char > 1 ? 'burnt' : cook > ROCK ? 'rock' : cook > OOLONG ? 'oolong' : 'green');

interface Flight { from: THREE.Vector3; to: THREE.Vector3; start: number; long: number; high: number; spin: number; lifted: boolean }

/** The iron wok in the roasting room: turn the leaves with bare hands before they stick, and take them out when they are what one wants. */
export class Roasting {
  private at: THREE.Group; private heap: Heap; private walk: Walkup;
  /** what one looks at meanwhile through one's own eyes */
  private stare = new THREE.Vector3();
  private flights: Flight[]; private own: Float32Array;
  private on = false; private t = 0; private cook = 0; private char = 0; private lain = 0; private turning = -1; private leaving = -1;
  private sizzleAt = 0; private steamAt = 0; private noted = -1;
  private P = new THREE.Vector3(); private yaw: number; private rgb = [0, 0, 0];

  constructor(private c: TeaCtx, v: Villa, item: { p: number[]; r: number }) {
    this.at = frame(v, item);
    this.heap = new Heap(COUNT, v.material('petal_white', 'kit'));
    this.heap.mesh.visible = false; this.heap.mesh.position.set(WOK.x, WOK.y, WOK.z);
    this.at.add(this.heap.mesh);
    v.add(this.at);
    this.at.updateWorldMatrix(true, true);
    this.yaw = v.site.rot * Math.PI / 2 + item.r + Math.PI;
    this.walk = new Walkup(c.play.player, (x, z, y) => c.play.world.groundAt(x, z, y));
    this.flights = Array.from({ length: COUNT }, () => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), start: 9, long: 1, high: 0, spin: 0, lifted: false }));
    this.own = Float32Array.from({ length: COUNT }, () => 0.85 + 0.3 * Math.random());
  }

  get busy(): boolean { return this.on || this.walk.busy; }
  /** Still at the stove with the leaves that have just come out of it. */
  get admired(): boolean { return this.fresh; }
  private fresh = false;
  get canTake(): boolean { return this.on && this.leaving < 0 && this.turning < 0 && this.t > 1.5 && this.cook >= GREEN * 0.75; }
  get state(): { cook: number; char: number; on: boolean } { return { cook: this.cook, char: this.char, on: this.on }; }

  offer(pl: Player): Offer | null {
    if (this.busy) return null;
    const l = this.at.worldToLocal(this.P.copy(pl.pos));
    if (Math.abs(l.x - WOK.x) > 1.1 || l.z < 0.3 || l.z > 1.7 || Math.abs(l.y) > 0.6) return null;
    const n = leaves(this.c);
    if (n < FULL) return { text: '看看炒茶的铁锅', at: null, act: () => this.c.play.notify(n ? `锅烧热了，鲜叶还差 ${FULL - n} 把，再去茶垄上采一点` : '锅烧热了，还没有鲜叶：先到门外的茶垄上采满一篓') };
    return { text: '把鲜叶下锅炒', at: null, act: () => this.start() };
  }

  private start(): void {
    const pl = this.c.play.player, to = this.at.localToWorld(this.P.set(WOK.x, 0, STAND));
    this.walk.start({ x: to.x, z: to.z, yaw: this.yaw }, () => {
      pl.startPose('idle', { y: pl.pos.y, yaw: this.yaw });
      this.c.play.face(this.yaw, 0.62, 1.15);
      this.c.play.store.set('tea.leaves', 0);
      this.on = true; this.t = 0; this.cook = 0; this.char = 0; this.lain = 0; this.turning = -1; this.leaving = -1; this.noted = -1; this.sizzleAt = 0.9;
      this.heap.mesh.visible = true;
      pl.gaze = this.at.localToWorld(this.stare.set(WOK.x, WOK.y - 0.1, 0.02));
      // tipped in from the basket: a stream of leaves from the near rim
      this.heap.list.forEach((l, i) => {
        const f = this.flights[i], u = i / COUNT;
        l.a = Math.random() * 6.28; l.b = (Math.random() - 0.5) * 0.9; l.c = (Math.random() - 0.5) * 0.9; l.long = 0.034 + 0.02 * Math.random();
        this.rest(i, f.to); f.from.set((Math.random() - 0.5) * 0.12, 0.2 + 0.05 * Math.random(), 0.24 + 0.06 * Math.random());
        f.start = 0.35 + 0.75 * u; f.long = 0.36; f.high = 0.05; f.spin = 5 * (Math.random() - 0.5); f.lifted = true;
        l.x = f.from.x; l.y = -9; l.z = f.from.z;
      });
      pl.touch.start({ seconds: 1.5, bow: 0.5, eyes: this.at.localToWorld(new THREE.Vector3(WOK.x, WOK.y - 0.2, 0.05)), L: (t, k) => this.pour(1, t, k), R: (t, k) => this.pour(-1, t, k) });
    });
  }
  private pour(side: number, _t: number, k: Contact): void { lay(k, this.at, [WOK.x - side * 0.14, WOK.y + 0.24, 0.33], [side * 0.9, 0.35, -0.2], [side * 0.1, -0.35, -1], 0.35); }

  /** Where leaf `i` lies: a flat mound in the bottom of the wok that shrinks as the water leaves it. */
  private rest(i: number, out: THREE.Vector3): THREE.Vector3 {
    const full = lerp(1, 0.4, clamp(this.cook, 0, 1)), r = Math.sqrt(Math.random()) * lerp(0.2, 0.28, full), a = Math.random() * 6.28, tall = 0.125 * full * (1 - (r / 0.31) ** 2);
    return out.set(Math.cos(a) * r, hollow(r) + 0.008 + tall * ((i % 13) / 12), Math.sin(a) * r);
  }

  private turnThem(): void {
    if (this.turning >= 0 || this.leaving >= 0 || this.t < 1.35) return;
    this.turning = 0; this.c.play.player.gaze = this.stare;
    this.heap.list.forEach((l, i) => {
      const f = this.flights[i];
      f.from.set(l.x, l.y, l.z); this.rest(i, f.to);
      f.lifted = Math.random() < 0.78;
      f.start = this.t + (f.lifted ? HIGH - 0.06 + 0.3 * Math.random() : SCOOP * 0.6 + 0.2 * Math.random()); f.long = f.lifted ? 0.34 + 0.16 * Math.random() : 0.3; f.high = f.lifted ? 0.05 + 0.1 * Math.random() : 0.02; f.spin = 9 * (Math.random() - 0.5);
    });
    this.c.play.player.touch.start({ seconds: TURN, bow: 0.8, eyes: null, L: (t, k) => this.toss(1, t, k), R: (t, k) => this.toss(-1, t, k) });
  }

  /** How high and how far apart the hands are while they turn the leaves (`side` 1: the left hand, which is on the item's -x). */
  private hands(t: number): { apart: number; y: number; z: number } {
    const down = smooth(t, 0, SCOOP), up = smooth(t, SCOOP, HIGH), open = smooth(t, HIGH - 0.06, AWAY);
    return { apart: lerp(lerp(0.2, 0.055, down), 0.13, open) + 0.05 * Math.sin(down * Math.PI), y: lerp(lerp(-0.02, hollow(0.1) + 0.045, down), 0.055, up), z: lerp(0.16, 0.04, down) + 0.07 * up };
  }
  private toss(side: number, t: number, k: Contact): void {
    const h = this.hands(t), shake = t > HIGH && t < AWAY ? 0.012 * Math.sin((t - HIGH) * 60) : 0;
    lay(k, this.at, [WOK.x - side * h.apart, WOK.y + h.y + shake, h.z], [side * 0.62, 0.78, -0.1], [side * 0.35, -0.42, -1], 0.3);
  }

  private out(): void {
    this.leaving = 0; this.c.play.player.gaze = this.at.localToWorld(this.stare.set(WOK.x + 0.3, WOK.y - 0.06, 0.05));
    this.heap.list.forEach((l, i) => {
      const f = this.flights[i];
      f.from.set(l.x, l.y, l.z); const r = 0.15 * Math.sqrt(Math.random()), a = Math.random() * 6.28; f.to.set(0.78 + Math.cos(a) * r, 0.02 + 0.04 * Math.random() * (1 - r * 4), 0.13 + Math.sin(a) * r); f.lifted = i % 2 === 0;
      f.start = this.t + (f.lifted ? 0.55 : 1.55) + 0.2 * Math.random(); f.long = 0.42; f.high = 0.16; f.spin = 6 * (Math.random() - 0.5);
    });
    const sweep = (side: number) => (t: number, k: Contact) => {
      const u = t % 1, first = smooth(u, 0, 0.45), over = smooth(u, 0.5, 0.95);
      lay(k, this.at, [WOK.x - side * lerp(0.2, 0.06, first) + 0.42 * over, WOK.y + lerp(0.02, hollow(0.1) + 0.04, first) + 0.3 * over, 0.12], [side * 0.62, 0.78, -0.1], [side * 0.35, -0.42, -1], 0.3);
    };
    this.c.play.player.touch.start({ seconds: 2, bow: 0.8, eyes: null, L: sweep(1), R: sweep(-1) });
  }

  /** Done: the eyes are free again. */
  private look(): void { const pl = this.c.play.player; if (pl.gaze === this.stare) pl.gaze = null; }

  private finish(): void {
    const { play } = this.c, kind = kindOf(this.cook, this.char);
    this.on = false; this.fresh = true;
    play.store.add(`tea.tin.${kind}`, PORTIONS); play.store.add(`tea.made.${kind}`, 1);
    const said: Record<TeaKind, string> = { house: '', green: '翠绿的手炒绿茶', oolong: '起了红边的手炒乌龙', rock: '乌润带火香的手炒岩茶', burnt: '炒焦的茶' };
    play.notify(kind === 'burnt' ? `有点炒焦了，不过也装了一罐，能泡 ${PORTIONS} 次。下回勤快点翻` : `${said[kind]}装罐了，能泡 ${PORTIONS} 次。去茶台坐下，泡一壶尝尝`);
    play.audio.playAt('plate', this.P.x, this.P.y, this.P.z, 0.35, 2, 14);
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.on) return;
    if (this.leaving >= 0) { hint('捧出来，摊在竹匾上凉一凉'); return; }
    if (this.t < 1.4) { hint('鲜叶下锅，噼噼啪啪地响'); return; }
    offer('翻炒', () => this.turnThem());
    const c = this.cook, k = kindOf(c, this.char);
    const smell = this.lain > LIES * 0.8 ? '贴锅的叶子要焦了，快翻！' : k === 'burnt' ? '冒黑烟了，炒焦啦' : c < GREEN ? '青草气还很重，接着炒' : k === 'green' ? '青气散了，豆香出来了：绿茶' : k === 'oolong' ? '叶边泛红，满屋花香：乌龙' : '火香越来越浓：岩茶';
    hint(this.canTake ? `${smell} · 按 R 起锅` : `${smell} · 按 E 翻炒`);
  }

  update(dt: number, input: Input | null): void {
    const { play } = this.c, pl = play.player;
    this.walk.update(dt);
    if (!this.on) {      // one more look at what lies on the tray, unless one walks off
      if (this.leaving > 1.6 || pl.speed > 0.4) this.look();
      if (this.fresh && pl.speed > 0.4) this.fresh = false;
      if (this.heap.mesh.visible && (this.leaving += dt) > 14) { this.heap.mesh.visible = false; this.leaving = -1; }
      return;
    }
    const at = this.at.localToWorld(this.P.set(WOK.x, WOK.y - 0.16, 0));
    this.t += dt;
    if (pl.posing !== 'idle') {          // walked away: whatever is in the wok is taken out as it is
      if (this.cook < GREEN * 0.75) { this.on = false; this.look(); this.heap.mesh.visible = false; play.store.set('tea.leaves', FULL); play.notify('还没炒熟，鲜叶又装回了茶篓'); return; }
      this.leaving = this.leaving < 0 ? 0 : this.leaving; this.finish(); this.look(); this.heap.mesh.visible = false; return;
    }
    if (this.leaving >= 0) {
      this.leaving += dt;
      if (this.leaving > 2.35) { this.leaving = 0; this.finish(); pl.endPose(); }
    } else if (this.canTake && input?.hit('KeyR')) this.out();
    if (this.turning >= 0) {
      const was = this.turning;
      this.turning += dt;
      if (was < SCOOP && this.turning >= SCOOP) { this.lain = 0; play.audio.playAt('brush_grass', at.x, at.y, at.z, 0.3, 2, 14, 1.25); this.steam(at, 5); }
      if (was < HIGH + 0.2 && this.turning >= HIGH + 0.2) play.synth.sizzle(at.x, at.y, at.z, 0.9);
      if (this.turning >= TURN) this.turning = -1;
    }
    if (this.leaving < 0 && this.t > 1.2) {
      this.cook += dt / WHOLE * (this.turning > SCOOP && this.turning < AWAY + 0.2 ? 0.6 : 1); this.lain += dt;
      if (this.lain > LIES) this.char += dt * 0.16;
      if ((this.sizzleAt -= dt) <= 0) { this.sizzleAt = 0.32 + 0.2 * Math.random(); play.synth.sizzle(at.x, at.y, at.z, lerp(0.75, 0.25, clamp(this.cook, 0, 1)) * (this.lain > LIES ? 1.5 : 0.8)); }
      if ((this.steamAt -= dt) <= 0) { this.steamAt = 0.2; this.steam(at, 1); }
      const now = ['burnt', 'green', 'oolong', 'rock'].indexOf(this.cook < GREEN ? '' : kindOf(this.cook, this.char));
      if (now !== this.noted) { if (now > 0) play.synth.ding(at.x, at.y, at.z, 1.5, 0.2); this.noted = now; }
    }
    this.move(dt);
  }

  private steam(at: THREE.Vector3, n: number): void {
    const burnt = smooth(Math.max(this.cook - ROCK, this.char - 0.5), 0.1, 0.5), g = lerp(0.95, 0.25, burnt), wet = lerp(0.1, 0.045, clamp(this.cook, 0, 1)) + 0.14 * burnt;
    for (let i = 0; i < n; i++) this.c.puffs().emit(at.x + (Math.random() - 0.5) * 0.35, at.y + 0.08, at.z + (Math.random() - 0.5) * 0.3, 0.02, 0.32 + 0.2 * Math.random(), 0.02, 0.09, 0.22, 1.5, g, g, g * 0.97, wet, 0.6);
  }

  private move(dt: number): void {
    const cook = clamp(this.cook, 0, 1.35), hands = this.turning >= 0 ? this.hands(this.turning) : null;
    this.heap.list.forEach((l, i) => {
      const f = this.flights[i];
      const held = hands && f.lifted && this.turning > SCOOP * 0.55 && this.t < f.start;
      if (held) {            // gathered between the hands
        const k = 1 - Math.exp(-dt * 16), r = 0.085 * Math.sqrt(((i * 7) % 29) / 29), a = i * 2.4;
        l.x += (Math.cos(a) * r - l.x) * k; l.z += (hands.z + Math.sin(a) * r - l.z) * k; l.y += (hands.y + 0.012 + 0.05 * ((i % 7) / 7) - l.y) * k;
        f.from.set(l.x, l.y, l.z);
      } else {
        const u = (this.t - f.start) / f.long;
        if (u >= 0 && u <= 1.001 + dt / f.long) {
          const w = Math.min(1, u);
          l.x = lerp(f.from.x, f.to.x, w); l.z = lerp(f.from.z, f.to.z, w); l.y = lerp(f.from.y, f.to.y, w * w) + f.high * 4 * w * (1 - w);
          if (w < 1) { l.a += f.spin * dt; l.b += f.spin * 0.7 * dt; }
        }
      }
      shade(cook * this.own[i] + (this.char > 0.25 && i % 5 === 0 ? this.char * 0.5 : 0), this.rgb);
      l.r = this.rgb[0]; l.g = this.rgb[1]; l.bl = this.rgb[2]; l.curl = clamp(cook * 1.05 * this.own[i], 0, 1);
    });
    this.heap.write();
  }
}
