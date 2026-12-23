import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Villa } from '../../villa/Villa';
import type { Villas } from '../../villa/Villas';
import type { Interact } from '../Interact';
import { smooth, type PlayCtx, type Toy } from './kit';
import { qinSongs, type QinSong } from './guqinSongs';
import { Listener } from './Listener';
import { NODES, OPEN, QinHands } from './qinHands';
import { QinSound, type Ringing } from './qinSound';
import '../../ui/study/study.css';

const FIVE = [0, 2, 5, 7, 9];                       // C D F G A
const NAMES = '一二三四五六七';
const hz = (key: number) => 440 * 2 ** ((key - 69) / 12);
/** The nearest key of the five-note scale. */
const five = (key: number) => { let best = 0, d = 99; for (let k = Math.floor(key) - 3; k <= key + 3; k++) if (FIVE.includes(((k % 12) + 12) % 12) && Math.abs(k - key) < d) { d = Math.abs(k - key); best = k; } return best; };

interface Qin { hands: QinHands; at: THREE.Matrix4; back: THREE.Matrix4; mid: THREE.Vector3 }
interface Finger { string: number; ring: Ringing | null; x: number; open: boolean }

const V = new THREE.Vector3();
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };

/** The guqin in the pavilion of the study: from its stool E plays a piece, R turns to the seven strings on the screen. */
export class Guqin implements Toy {
  private all: Qin[] = [];
  private known = new Set<Villa>();
  private villas: Villas | null = null;
  private sound: QinSound;
  private listener: Listener;
  private at: Qin | null = null;
  private songNo = 0;
  private song: QinSong | null = null;
  private t = 0;
  private next = 0;
  private wait = 0;
  private own = false;
  private asleep = false;
  private looked = false;
  private weight = 0;
  private panel: HTMLElement | null = null;
  private board: HTMLElement | null = null;
  private lines: HTMLElement[] = [];
  private bells = false;
  private fingers = new Map<number, Finger>();
  /** how far the camera has come in, as at the piano */
  close = 0;

  constructor(private ctx: PlayCtx) {
    this.sound = new QinSound(ctx.audio.engine);
    this.listener = new Listener(ctx);
    window.addEventListener('keydown', (e) => {
      if (!this.own || this.asleep || e.code === 'Escape' || /^F\d/.test(e.code) || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') { this.stopOwn(); return; }
      const low = /^(?:Digit|Numpad)([1-7])$/.exec(e.code), high = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU'].indexOf(e.code);
      if (low) this.strike(+low[1] - 1, 1, false); else if (high >= 0) this.strike(high, 0.5, true);
    }, true);
  }

  attach(villas: Villas, interact: Interact): void {
    this.villas = villas;
    interact.overlays.unshift((offer) => { if (this.at && !this.own) offer(this.song ? `换一首《${this.upcoming.name}》` : `弹《${this.upcoming.name}》`, () => this.begin()); });
    interact.overlays.push((_offer, hint) => {
      if (!this.at) return;
      hint(this.own ? '' : this.song ? `正在弹《${this.song.name}》· ${this.song.by} · 按 R 自己弹 · 按移动键起身` : '按 E 弹一首琴曲 · 按 R 自己弹 · 按移动键起身');
    });
  }

  get busy(): boolean { return this.own; }
  get idle(): boolean { return !!this.at && !this.own; }
  private get upcoming(): QinSong { const s = qinSongs(); return s[this.songNo % s.length]; }

  private find(): void {
    for (const v of this.villas?.villas ?? []) {
      if (!v.ready || this.known.has(v)) continue;
      this.known.add(v);
      for (const it of v.data?.items ?? []) {
        if (it.n !== 'guqin') continue;
        const at = v.group.matrixWorld.clone().multiply(new THREE.Matrix4().compose(V.set(it.p[0], it.p[1], it.p[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.r), new THREE.Vector3(1, 1, 1)));
        const hands = new QinHands();
        hands.lie(at); this.ctx.group.add(hands.strings);
        this.all.push({ hands, at, back: at.clone().invert(), mid: new THREE.Vector3(0, 0.8, 0.4).applyMatrix4(at) });
      }
    }
  }
  private seat(): Qin | null {
    const p = this.ctx.player;
    if (p.posing !== 'chair' && p.posing !== 'chairTable') return null;
    for (const q of this.all) {
      if (q.mid.distanceToSquared(p.pos) > 4) continue;
      V.copy(p.pos).applyMatrix4(q.back);
      if (Math.abs(V.x) < 0.35 && V.z > 0 && V.z < 1.1 && Math.abs(V.y) < 1) return q;
    }
    return null;
  }

  /** Between table and stool there is only room for knees: whoever gets up there steps out to the side. */
  private aside(dt: number): void {
    const p = this.ctx.player;
    if (p.state !== 'ground') return;
    for (const q of this.all) {
      if (q.mid.distanceToSquared(p.pos) > 4) continue;
      V.copy(p.pos).applyMatrix4(q.back);
      if (Math.abs(V.x) > 0.46 || V.z < 0.1 || V.z > 0.76 || Math.abs(V.y) > 0.4) continue;
      const s = V.x < -0.02 ? -1 : 1, step = Math.min(dt * 2, 0.47 - Math.abs(V.x));
      V.set(s * step, 0, Math.min(step, Math.max(0, 0.42 - V.z))).transformDirection(q.at).multiplyScalar(step);
      p.pos.x += V.x; p.pos.z += V.z;
    }
  }

  // ---------------------------------------------------------------- a piece
  private begin(): void {
    this.sound.prepare(); this.sound.hush();
    if (this.song) this.listener.end(false);
    if (this.at) this.listener.begin(this.at.at);
    const s = this.upcoming;
    this.songNo++; this.song = s; this.t = -1.2; this.next = 0;
    const hands = this.at!.hands, start = hands.time - this.t;
    hands.clear();
    for (let i = 0; i < s.notes.length;) { const t = s.notes[i].t, at = []; while (i < s.notes.length && s.notes[i].t - t < 0.03) at.push(s.notes[i++]); hands.add(start + t, at); }
    if (!this.looked) this.look();
  }
  private stop(): void { if (this.song) { this.listener.end(false); this.at?.hands.clear(); } this.song = null; this.sound.hush(); }
  /** First person: both hands and the strings between them in the picture. */
  private stare = new THREE.Vector3();
  private middle = 0;
  private look(): void { if (this.at) { this.looked = true; this.middle = this.at.hands.middle; this.ctx.player.gaze ??= this.stare.set(this.middle, 0.8, 0).applyMatrix4(this.at.at); this.ctx.face(this.ctx.player.yaw, undefined, 0.95); } }
  private playOn(dt: number): void {
    const s = this.song!;
    this.t += dt;
    while (this.next < s.notes.length && s.notes[this.next].t <= this.t + 0.12) {
      const n = s.notes[this.next++], v = n.v * (0.92 + Math.random() * 0.12), late = n.t - this.t;
      if (n.bell) this.sound.bell(hz(n.key), v, late); else this.sound.pluck(hz(n.key), v, late, n.slide ? hz(n.key - n.slide) : 0);
    }
    this.ctx.audio.duck(0.04, 1.5);
    this.listener.play(this.t, s.length);
    if (this.t > s.length) { this.song = null; this.listener.end(true); this.ctx.notify(`《${s.name}》弹完了`); }
  }

  // ---------------------------------------------------------------- by oneself
  private startOwn(): void {
    this.stop(); this.sound.prepare();
    this.own = true; this.at?.hands.clear();
    this.look();
    this.panel ??= this.makePanel();
    this.panel.classList.add('show'); document.documentElement.classList.add('at-piano');
  }
  private stopOwn(): void {
    if (!this.own) return;
    this.own = false; this.fingers.clear(); this.at?.hands.clear();
    this.panel?.classList.remove('show'); document.documentElement.classList.remove('at-piano');
  }
  /** Plucks string `i` with `part` of it sounding. */
  private strike(i: number, part: number, bell: boolean): Ringing | null {
    const line = this.lines[i];
    line.classList.remove('on'); void line.offsetWidth; line.classList.add('on');
    this.ctx.audio.duck(0.04, 1.5);
    this.at?.hands.strike(i, part, bell);
    if (bell && part < 0.97) { const node = NODES.reduce((a, b) => (Math.abs(b[0] - part) < Math.abs(a[0] - part) ? b : a)); this.sound.bell(hz(OPEN[i]) * node[1], 0.85); return null; }
    return this.sound.pluck(part >= 0.97 ? hz(OPEN[i]) : hz(five(OPEN[i] - 12 * Math.log2(part))), 0.82);
  }

  private makePanel(): HTMLElement {
    const root = el('div', 'piano qin'), head = el('div', 'piano-head'), board = el('div', 'qin-board');
    const button = (text: string, cls: string, act: () => void) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
    const kind = button('泛音', 'piano-octave qin-bell', () => { this.bells = !this.bells; kind.classList.toggle('on', this.bells); });
    head.append(el('b', '', '自己弹琴'), kind, el('span', 'piano-tip', '点琴弦拨响，按住左右滑动变调 · 1–7 散音 · Q–U 泛音 · 空格 弹完了'), button('弹完了', 'piano-done', () => this.stopOwn()));
    // the thirteen marks that show where a string divides
    for (const part of [1 / 8, 1 / 6, 1 / 5, 1 / 4, 1 / 3, 2 / 5, 1 / 2, 3 / 5, 2 / 3, 3 / 4, 4 / 5, 5 / 6, 7 / 8]) { const d = el('i', part === 1 / 2 ? 'qin-hui big' : 'qin-hui'); d.style.left = `${this.across(part)}%`; board.append(d); }
    for (let i = 0; i < 7; i++) { const s = el('div', 'qin-string'); s.style.setProperty('--thick', `${3.6 - i * 0.34}px`); s.append(el('span', '', NAMES[i])); board.append(s); this.lines.push(s); }
    board.append(el('div', 'qin-open', '散音'));
    this.board = board;
    board.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const q = this.under(e);
      this.fingers.set(e.pointerId, { string: q.string, x: e.clientX, open: q.part >= 0.97, ring: this.strike(q.string, q.part, this.bells) });
    });
    window.addEventListener('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      const q = this.under(e);
      // across the strings: each one sounds; along a stopped string: its note slides with the finger
      if (q.string !== f.string) { f.string = q.string; f.x = e.clientX; f.open = q.part >= 0.97; f.ring = this.strike(q.string, q.part, this.bells); }
      else if (f.ring && !f.open && Math.abs(e.clientX - f.x) > 4) { const part = Math.min(0.985, q.part); f.ring.bend(hz(OPEN[f.string]) / part, 0.03); this.at?.hands.bend(part); }
    });
    for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      this.fingers.delete(e.pointerId);
      if (f.ring && !f.open && Math.abs(e.clientX - f.x) > 4) f.ring.bend(hz(five(OPEN[f.string] - 12 * Math.log2(Math.min(0.985, this.under(e).part)))), 0.05);      // it settles on a note of the scale
    });
    for (const type of ['pointerdown', 'touchstart', 'mousedown', 'click'] as const) root.addEventListener(type, (e) => e.stopPropagation());
    root.append(head, board);
    (document.getElementById('hud') ?? document.body).append(root);
    return root;
  }
  /** Where on the board (per cent from the left) a string is stopped so that `part` of it sounds; the last sixth on the right is for open strings. */
  private across(part: number): number { return 2 + (1 - part) * 92; }
  private under(e: PointerEvent): { string: number; part: number } {
    const r = this.board!.getBoundingClientRect(), top = this.lines[0].getBoundingClientRect().top, bottom = this.lines[6].getBoundingClientRect().bottom, x = ((e.clientX - r.left) / r.width) * 100;
    return { string: THREE.MathUtils.clamp(Math.floor(((e.clientY - top) / (bottom - top)) * 7), 0, 6), part: x > 84 || x < 2.5 ? 1 : THREE.MathUtils.clamp(1 - (x - 2) / 92, 0.11, 0.985) };
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, time: number, input: Input | null): void {
    this.asleep = !input;
    this.listener.update(dt, time);
    if ((this.wait -= dt) <= 0) { this.wait = 0.5; this.find(); }
    const p = this.ctx.player, at = this.seat(), close = !at ? 0 : this.own ? 1 : 0.4;
    this.close = Math.abs(close - this.close) < 0.004 ? close : this.close + (close - this.close) * (1 - Math.exp(-dt * 3.5));
    if (at !== this.at) {
      if (this.at) { this.stopOwn(); this.stop(); if (p.gaze === this.stare) p.gaze = null; }
      this.at = at; this.looked = false;
      if (at) { this.sound.prepare(); at.hands.arrive(); }
      this.weight = 0;
    }
    for (const q of this.all) { q.hands.strings.visible = q.mid.distanceToSquared(this.ctx.camera.position) < 900; if (q !== at && q.hands.strings.visible) q.hands.strings.update(dt); }
    if (!at) { this.aside(dt); return; }
    if (p.posing === 'chair') p.poseSwap('chairTable');
    if (input?.hit('KeyR') && !this.own) this.startOwn();
    if (this.song) this.playOn(dt);
    this.weight = Math.min(1, this.weight + dt * 2.2);
    at.hands.update(dt, p.character, at.at, smooth(0, 1, this.weight));
    this.middle += (at.hands.middle - this.middle) * (1 - Math.exp(-dt * 1.3));
    if (p.gaze === this.stare) this.stare.set(this.middle, 0.8, 0).applyMatrix4(at.at);
  }
}
