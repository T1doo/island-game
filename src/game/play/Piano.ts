import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import type { Interact } from '../Interact';
import { smooth, type PlayCtx, type Toy } from './kit';
import { pianoSongs, type PianoNote, type PianoSong } from './pianoSongs';
import { PianoSound } from './pianoSound';
import '../../ui/piano.css';

// The keyboard as modelled in tools/villa/piano.py: 36 white keys from C2 to C7. The model's own keys stand at the height
// of a pressed key; the ones drawn here lie over them and go down on to them.
const LOW = 36, HIGH = 96, X0 = -0.62, WIDE = 1.24 / 36, BACK = 0.322, FRONT = 0.4703, BLACK_FRONT = 0.4153;
const WHITE = 0.826, BLACK = 0.838, DIP = 0.0085;
/** where the feet of someone on the stool are, in the piano's own space */
const SIT = { x: 0, z: 0.685 };
const BLACKS = new Set([1, 3, 6, 8, 10]), DEGREE = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const isBlack = (key: number) => BLACKS.has(((key % 12) + 12) % 12);
/** the middle of a key, metres from the middle of the keyboard */
function keyX(key: number): number {
  const n = key - LOW, white = Math.floor(n / 12) * 7 + DEGREE[n % 12];
  return X0 + (white + (isBlack(key) ? 1 : 0.5)) * WIDE;
}

/** The computer's keyboard as a piano: two rows of letters for the white keys, the rows above them for the black ones. */
const LETTERS = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI'];

interface Grand { villa: Villa; keys: THREE.Mesh[]; at: THREE.Matrix4; back: THREE.Matrix4; mid: THREE.Vector3 }
/** One movement of a hand: when, where along the keyboard and how far in. */
interface Touch { t: number; x: number; z: number }

const V = new THREE.Vector3(), AT = new THREE.Vector3(), AHEAD = new THREE.Vector3(), SIDE = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), STICK = new THREE.Vector3(), KNUCKLES = new THREE.Vector3();

/** A box for every key of one colour, twenty-four corners each, so a key can be pressed by moving its corners. */
function keyGeometry(black: boolean): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], box = new THREE.BoxGeometry(1, 1, 1);
  const p = box.getAttribute('position'), n = box.getAttribute('normal'), u = box.getAttribute('uv'), ix = box.index!;
  for (let key = LOW; key <= HIGH; key++) {
    if (isBlack(key) !== black) continue;
    const x = keyX(key), w = black ? 0.0194 : WIDE - 0.0012, top = black ? BLACK : WHITE, h = black ? 0.024 : 0.014, front = black ? BLACK_FRONT : FRONT, base = pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      // a black key narrows towards its top
      const slim = black && p.getY(i) > 0 ? 0.78 : 1, nose = black && p.getY(i) > 0 && p.getZ(i) > 0 ? 0.006 : 0;
      pos.push(x + p.getX(i) * w * slim, top - h / 2 + p.getY(i) * h, (BACK + front) / 2 + p.getZ(i) * (front - BACK) - nose);
      nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u.getX(i), u.getY(i));
    }
    for (let i = 0; i < ix.count; i++) idx.push(base + ix.getX(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(pos.length).fill(255), 3, true));
  g.setIndex(idx);
  box.dispose();
  return g;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };

/**
 * The grand pianos in the villas and the restaurant. Sitting on the stool, E plays a piece (and the next one), with both
 * hands on the keys that sound; R turns to playing by oneself, on the letters of the keyboard or on keys on the screen.
 */
export class Piano implements Toy {
  private grands: Grand[] = [];
  private known = new Set<Villa>();
  private villas: Villas | null = null;
  private sound: PianoSound;
  private at: Grand | null = null;
  private songNo = 0;
  private song: PianoSong | null = null;
  private t = 0;
  private next = 0;
  /** keys that are down: seconds left (Infinity: until let go) */
  private down = new Map<number, number>();
  /** what was played by oneself since sitting down to it, and who would like to know */
  private take: { t: number; key: number }[] = [];
  onOwn: (notes: readonly { t: number; key: number }[]) => void = () => {};
  /** how far each key is pressed, 0..1 */
  private press = new Float32Array(HIGH - LOW + 1);
  private tracks: Record<'L' | 'R', Touch[]> = { L: [], R: [] };
  private hands: Record<'L' | 'R', { x: number; z: number; w: number }> = { L: { x: -0.2, z: 0.44, w: 0 }, R: { x: 0.2, z: 0.44, w: 0 } };
  /** playing by oneself: the clock its touches are timed by */
  private own = false;
  private clock = 0;
  private octave = 0;
  private asleep = false;
  private wait = 0;
  private panel: HTMLElement | null = null;
  private tiles = new Map<number, HTMLElement>();
  private fingers = new Map<number, number>();
  private letters = new Map<string, number>();

  constructor(private ctx: PlayCtx) {
    this.sound = new PianoSound(ctx.audio.engine);
    // the letters are keys of the piano while one plays by oneself: nothing else may hear them
    window.addEventListener('keydown', (e) => {
      if (!this.own || this.asleep || e.code === 'Escape' || /^F\d/.test(e.code) || ((e.ctrlKey || e.metaKey) && !this.ctx.input.locked)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') { this.stopOwn(); return; }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { this.shift(e.code === 'ArrowLeft' ? -1 : 1); return; }
      const i = LETTERS.indexOf(e.code);
      if (i >= 0) { const key = this.first + i; this.letters.set(e.code, key); this.strike(key); }
    }, true);
    window.addEventListener('keyup', (e) => { const key = this.letters.get(e.code); if (key !== undefined) { this.letters.delete(e.code); this.lift(key); } }, true);
    window.addEventListener('blur', () => { for (const key of this.letters.values()) this.lift(key); this.letters.clear(); });
  }

  /** The buildings the pianos stand in, and the prompt they are asked through (ahead of the television's remote). */
  attach(villas: Villas, interact: Interact): void {
    this.villas = villas;
    interact.overlays.unshift((offer) => {
      if (this.at && !this.own) offer(this.song ? `换一首《${this.upcoming.name}》` : `弹《${this.upcoming.name}》`, () => this.begin());
    });
    interact.overlays.push((_offer, hint) => {
      if (!this.at) return;
      const s = this.song;
      hint(this.own ? '' : s ? `正在弹《${s.name}》· ${s.by} · 按 R 自己弹 · 按移动键起身` : '按 E 弹一首曲子 · 按 R 自己弹 · 按移动键起身');
    });
  }

  /** Playing by oneself has the keyboard, and on a phone the lower part of the screen. */
  get busy(): boolean { return this.own; }
  /** On a piano stool, and not yet at the keys oneself. */
  get idle(): boolean { return !!this.at && !this.own; }
  /** How far the camera has come in on the player, 0..1: closer while they play, and lower once the keys on the screen cover the bottom of the picture. */
  close = 0;
  private get upcoming(): PianoSong { const all = pianoSongs(); return all[this.songNo % all.length]; }
  private get first(): number { return 60 + this.octave * 12; }

  // ---------------------------------------------------------------- the pianos
  private find(): void {
    for (const v of this.villas?.villas ?? []) {
      if (!v.ready || this.known.has(v)) continue;
      this.known.add(v);
      for (const it of v.data?.items ?? []) {
        if (it.n !== 'piano') continue;
        const local = new THREE.Matrix4().compose(V.set(it.p[0], it.p[1], it.p[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.r), new THREE.Vector3().setScalar(it.s));
        const keys = [false, true].map((black) => {
          const m = new THREE.Mesh(keyGeometry(black), v.material(black ? 'black' : 'ceramic', 'kit'));
          m.matrixAutoUpdate = false; m.matrix.copy(local); m.receiveShadow = true;
          return m;
        });
        v.add(...keys);
        const at = v.group.matrixWorld.clone().multiply(local);
        this.grands.push({ villa: v, keys, at, back: at.clone().invert(), mid: new THREE.Vector3(0, 0.8, 0.4).applyMatrix4(at) });
      }
    }
  }

  /** The piano whose stool the player sits on. */
  private seat(): Grand | null {
    const p = this.ctx.player, pose = p.posing;
    if (pose !== 'chair' && pose !== 'chairTable') return null;
    for (const g of this.grands) {
      if (g.mid.distanceToSquared(p.pos) > 4) continue;
      V.copy(p.pos).applyMatrix4(g.back);
      if (Math.abs(V.x - SIT.x) < 0.3 && Math.abs(V.z - SIT.z) < 0.35 && Math.abs(V.y) < 1) return g;
    }
    return null;
  }

  // ---------------------------------------------------------------- playing a piece
  private begin(): void {
    this.sound.prepare(); this.sound.hush();
    const s = this.upcoming;
    this.songNo++;
    this.song = s; this.t = -1.1; this.next = 0;
    this.down.clear();
    for (const hand of ['L', 'R'] as const) this.tracks[hand] = this.score(s.notes.filter((n) => n.hand === hand));
    if (!this.looked) this.look();       // (another piece leaves the camera as it is)
  }
  /** Where a hand has to be, and when: notes struck together are one touch. */
  private score(notes: PianoNote[]): Touch[] {
    const out: Touch[] = [];
    for (let i = 0; i < notes.length;) {
      let j = i, x = 0, black = 0;
      while (j < notes.length && notes[j].t - notes[i].t < 0.02) { x += keyX(notes[j].key); black += isBlack(notes[j].key) ? 1 : 0; j++; }
      out.push({ t: notes[i].t, x: x / (j - i), z: black ? 0.4 : 0.44 });
      i = j;
    }
    return out;
  }
  private stop(): void { this.song = null; this.down.clear(); this.sound.hush(); }

  /** The camera comes round to the open side of the piano, where the hands can be seen; one's own eyes are on the keys already. */
  private look(): void {
    if (!this.at) return;
    this.looked = true;
    this.ctx.face(this.ctx.player.yaw, undefined, 0.95);
  }
  private looked = false;

  // ---------------------------------------------------------------- playing by oneself
  private startOwn(): void {
    this.stop(); this.sound.prepare();
    this.own = true; this.clock = 0; this.take = []; this.tracks = { L: [], R: [] };
    this.look();
    this.panel ??= this.makePanel();
    this.panel.classList.add('show');
    document.documentElement.classList.add('at-piano');
  }
  private stopOwn(): void {
    if (!this.own) return;
    this.own = false;
    this.onOwn(this.take); this.take = [];
    for (const key of [...this.down.keys()]) this.lift(key);
    this.letters.clear(); this.fingers.clear(); this.tracks = { L: [], R: [] };
    this.panel?.classList.remove('show');
    document.documentElement.classList.remove('at-piano');
  }
  private strike(key: number): void {
    if (key < LOW || key > HIGH) return;
    this.sound.strike(key, 0.72, Infinity);
    this.take.push({ t: this.clock, key });
    if (this.take.length > 400) this.take.splice(0, 200);
    this.down.set(key, Infinity);
    this.tiles.get(key - this.first)?.classList.add('on');
    // the nearer hand takes it, unless the arms would cross
    const x = keyX(key), { L, R } = this.hands, hand = x < L.x ? 'L' : x > R.x ? 'R' : Math.abs(x - L.x) < Math.abs(x - R.x) ? 'L' : 'R';
    const track = this.tracks[hand];
    track.push({ t: this.clock, x, z: isBlack(key) ? 0.4 : 0.44 });
    if (track.length > 40) track.splice(0, 20);
  }
  private lift(key: number): void {
    this.down.delete(key); this.sound.release(key);
    this.tiles.get(key - this.first)?.classList.remove('on');
  }
  private shift(by: number): void {
    for (const key of [...this.down.keys()]) this.lift(key);
    this.octave = THREE.MathUtils.clamp(this.octave + by, -2, 1);
    const names = ['低两个八度', '低八度', '中音区', '高八度'];
    this.panel!.querySelector('.piano-where')!.textContent = names[this.octave + 2];
  }

  private makePanel(): HTMLElement {
    const root = el('div', 'piano'), head = el('div', 'piano-head'), keys = el('div', 'piano-keys');
    const button = (text: string, cls: string, act: () => void) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
    head.append(el('b', '', '自己弹琴'), button('‹', 'piano-octave', () => this.shift(-1)), el('span', 'piano-where', '中音区'), button('›', 'piano-octave', () => this.shift(1)),
      el('span', 'piano-tip', '按键上的字母弹 · ← → 换音区 · 空格 弹完了'), button('弹完了', 'piano-done', () => this.stopOwn()));
    for (let i = 0, white = 0; i <= 24; i++) {
      const black = isBlack(60 + i), tile = el('div', black ? 'piano-key black' : 'piano-key'), code = LETTERS[i];
      tile.dataset.i = String(i);
      tile.append(el('kbd', '', code.replace('Key', '').replace('Digit', '')));
      if (black) tile.style.left = `${(white / 15) * 100}%`; else { if (i % 12 === 0) tile.append(el('i', '', 'do')); white++; }
      keys.append(tile); this.tiles.set(i, tile);
    }
    const under = (e: PointerEvent) => { const t = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('.piano-key'); return t ? this.first + Number(t.dataset.i) : -1; };
    root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const key = under(e);
      if (key < 0) return;
      e.preventDefault();
      this.fingers.set(e.pointerId, key); this.strike(key);
    });
    // a finger that slides plays every key it comes to
    window.addEventListener('pointermove', (e) => {
      const was = this.fingers.get(e.pointerId);
      if (was === undefined) return;
      const key = under(e);
      if (key === was || key < 0) return;
      this.lift(was); this.fingers.set(e.pointerId, key); this.strike(key);
    });
    for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (e) => {
      const key = this.fingers.get(e.pointerId);
      if (key !== undefined) { this.fingers.delete(e.pointerId); this.lift(key); }
    });
    for (const type of ['touchstart', 'mousedown', 'click'] as const) root.addEventListener(type, (e) => e.stopPropagation());
    root.append(head, keys);
    (document.getElementById('hud') ?? document.body).append(root);
    return root;
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, _time: number, input: Input | null): void {
    this.asleep = !input;
    if ((this.wait -= dt) <= 0) { this.wait = 0.5; this.find(); }
    const p = this.ctx.player;
    for (const g of this.grands) {
      const d = g.mid.distanceToSquared(p.pos);
      for (const m of g.keys) m.visible = d < 200;
      if (d < 64) this.sound.prepare();
    }
    const at = this.seat();
    const close = !at ? 0 : this.own ? 1 : 0.4;
    this.close = Math.abs(close - this.close) < 0.004 ? close : this.close + (close - this.close) * (1 - Math.exp(-dt * 3.5));
    if (at !== this.at) {
      if (this.at) { this.stopOwn(); this.stop(); this.tracks = { L: [], R: [] }; this.settle(this.at); if (!at) this.aside(this.at); }
      this.at = at; this.looked = false;
      this.hands.L.w = this.hands.R.w = 0; this.hands.L.x = -0.2; this.hands.R.x = 0.2;
    }
    if (this.off && this.stepOff(this.off, dt)) this.off = null;
    if (!at) return;
    if (p.posing === 'chair') p.poseSwap('chairTable');
    if (input?.hit('KeyR') && !this.own) this.startOwn();
    if (this.song) this.playOn(dt);
    this.clock += dt;
    for (const [key, left] of this.down) { if (left - dt <= 0) this.down.delete(key); else this.down.set(key, left - dt); }
    this.moveKeys(at, dt);
    this.lay(at, 'L', dt); this.lay(at, 'R', dt);
  }

  /** Getting up: there is no room to stand between the stool and the keys, so the player comes out beside or behind the stool. */
  private aside(g: Grand): void {
    const floor = V.set(0, 0, 0).applyMatrix4(g.at).y, w = this.ctx.world;
    for (const [x, z] of [[-0.85, 1.0], [0.85, 1.0], [0, 1.6], [-0.85, 1.5], [0.85, 1.5]]) {
      V.set(x, 0, z).applyMatrix4(g.at);
      if (w.blocked(V.x, V.z, 0.28, floor) || Math.abs(w.groundAt(V.x, V.z, floor + 0.3) - floor) > 0.12) continue;
      this.off = { x: V.x, y: floor, z: V.z };
      return;
    }
  }
  private off: { x: number; y: number; z: number } | null = null;
  /** Moves there while the body is getting up; true once the player stands (or went off some other way). */
  private stepOff(to: { x: number; y: number; z: number }, dt: number): boolean {
    const p = this.ctx.player;
    if (p.state === 'pose' && p.posing === null) { const k = 1 - Math.exp(-dt * 7); p.pos.x += (to.x - p.pos.x) * k; p.pos.z += (to.z - p.pos.z) * k; return false; }
    if (p.state === 'ground' || p.state === 'air') { p.pos.set(to.x, p.state === 'air' ? Math.max(to.y, p.pos.y - 0.6) : to.y, to.z); }
    return true;
  }

  private playOn(dt: number): void {
    const s = this.song!;
    this.t += dt;
    // sounds are ordered a moment early and start on the dot, however uneven the frames are; keys and hands follow the clock
    while (this.next < s.notes.length && s.notes[this.next].t <= this.t + 0.12) {
      const n = s.notes[this.next++], late = n.t - this.t;
      this.sound.strike(n.key, n.v * (0.94 + Math.random() * 0.1), n.d * 1.05 + 0.12, late);
      this.queue.push({ in: Math.max(0, late), key: n.key, d: Math.max(0.09, n.d * 0.88) });
    }
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; if ((q.in -= dt) <= 0) { this.queue.splice(i, 1); this.down.set(q.key, q.d); } }
    this.ctx.audio.duck(0.04, 1.5);
    if (this.t > s.length) { this.song = null; this.queue.length = 0; this.ctx.notify(`《${s.name}》弹完了`); }
  }
  private queue: { in: number; key: number; d: number }[] = [];

  /** Press and lift the keys that are drawn. */
  private moveKeys(g: Grand, dt: number): void {
    const index = [0, 0], moved = [false, false];
    for (let key = LOW; key <= HIGH; key++) {
      const c = isBlack(key) ? 1 : 0, k = index[c]++, was = this.press[key - LOW], to = this.down.has(key) ? 1 : 0;
      if (was === to) continue;
      const now = to ? Math.min(1, was + dt * 22) : Math.max(0, was - dt * 12);
      this.press[key - LOW] = now;
      this.shiftKey(g.keys[c], k, (was - now) * DIP);
      moved[c] = true;
    }
    g.keys.forEach((m, c) => { if (moved[c]) m.geometry.getAttribute('position').needsUpdate = true; });
  }
  private shiftKey(m: THREE.Mesh, k: number, by: number): void {
    const a = m.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = k * 24; i < k * 24 + 24; i++) a.setY(i, a.getY(i) + by);
  }
  /** All keys up, when the player leaves. */
  private settle(g: Grand): void { this.down.clear(); this.queue.length = 0; this.moveKeys(g, 10); }

  /** A hand over the keys: it glides to the middle of what it has to play and drops on to each note. */
  private lay(g: Grand, side: 'L' | 'R', dt: number): void {
    const h = this.hands[side], track = this.tracks[side], t = this.song ? this.t : this.clock, s = side === 'L' ? 1 : -1;
    let k = track.length;
    while (k > 0 && track[k - 1].t > t) k--;
    const last = track[k - 1], next = track[k];
    let sum = 0, x = 0, z = 0;
    for (let i = Math.max(0, k - 6); i < Math.min(track.length, k + 7); i++) {
      const u = 1 - Math.abs(track[i].t - t) / 0.55;
      if (u > 0) { const w = u * u; sum += w; x += track[i].x * w; z += track[i].z * w; }
    }
    if (sum > 0) { x /= sum; z /= sum; } else { const to = next && (!last || next.t - t < 1.2) ? next : last; x = to?.x ?? h.x; z = to?.z ?? 0.44; }
    if (last && t - last.t < 0.12) { x += (last.x - x) * 0.5; z += (last.z - z) * 0.5; }          // the hand leans to the finger that plays
    const ease = 1 - Math.exp(-dt * 13);
    h.x += (x - h.x) * ease; h.z += (z - h.z) * ease;
    const since = last ? t - last.t : 9, until = next ? next.t - t : 9;
    const high = Math.min(0.03, 0.008 + Math.min(since + until, 1) * 0.03) * smooth(0.03, 0.16, since) * smooth(0, 0.09, until);
    // at rest between pieces the hands lie on the lap side of the keys, still on them
    h.w = Math.min(1, h.w + dt * 2.2);
    AHEAD.set(0, 0, -1).transformDirection(g.at); SIDE.set(1, 0, 0).transformDirection(g.at);
    AT.set(h.x, WHITE + PALM.up + high, h.z + PALM.back).applyMatrix4(g.at);
    KNUCKLES.copy(AHEAD).addScaledVector(SIDE, s * 0.12); KNUCKLES.y = PALM.dip - high * 2; KNUCKLES.normalize();
    STICK.crossVectors(DOWN, KNUCKLES).multiplyScalar(s).normalize();
    this.ctx.player.character.reach(side, AT, { palm: true, stick: STICK, knuckles: KNUCKLES, weight: smooth(0, 1, h.w) });
  }
}
/** Where the palm is while a finger tip rests on a key: above it, nearer to the player, and how the fingers slope. */
const PALM = { up: 0.05, back: 0.085, dip: -0.35 };
