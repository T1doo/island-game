import '../../ui/piano.css';
import '../../ui/music.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const ROWS = [['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU'], ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ'], ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM']];
const SCALE = [0, 2, 4, 5, 7, 9, 11], NAMES = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];

/** What the panel is for just now. */
export interface Deck {
  title: string;
  /** 弹 or 敲 */
  verb: string;
  /** the do of the high, the middle and the low row */
  rows: number[];
  can: (key: number) => boolean;
  /** chords to choose from, if there are strings to strum, and how many strings */
  chords?: string[]; strings?: number;
  note: (key: number) => void;
  /** a note that goes on until the key comes up (blown, bowed) */
  lift?: (key: number) => void;
  chord?: (name: string) => void;
  strum?: (dir: 'down' | 'up') => void;
  string?: (s: number) => void;
  done: () => void;
}

/** The board on the screen for playing by oneself: three rows of seven notes for every instrument, and chords to strum for those with a neck. */
export class Board {
  private root: HTMLElement | null = null;
  private deck: Deck | null = null;
  private pads = new Map<number, HTMLElement>();
  private letters = new Map<string, number>();
  private fingers = new Map<number, { key?: number; string?: number }>();
  private mode: 'notes' | 'chords' = 'notes';
  private lines: HTMLElement[] = [];
  private cards = new Map<string, HTMLElement>();
  /** a menu is open over the game: the letters belong to it */
  asleep = false;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (!this.deck || this.asleep || e.code === 'Escape' || /^F\d/.test(e.code) || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'Enter') { this.deck.done(); return; }
      if (e.code === 'Tab' && this.deck.chords) { this.turn(this.mode === 'notes' ? 'chords' : 'notes'); return; }
      const D = this.deck;
      if (this.mode === 'chords') {
        const n = /^(?:Digit|Numpad)([1-8])$/.exec(e.code), s = ROWS[1].indexOf(e.code);
        if (n && D.chords![+n[1] - 1]) this.pick(D.chords![+n[1] - 1], true);
        else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') this.sweep(e.code === 'ArrowDown' ? 'down' : 'up');
        else if (s >= 0 && s < D.strings!) this.touch(s);
        return;
      }
      ROWS.forEach((row, r) => { const i = row.indexOf(e.code); if (i >= 0) { const key = D.rows[r] + SCALE[i]; this.letters.set(e.code, key); this.strike(key); } });
    }, true);
    window.addEventListener('keyup', (e) => { const key = this.letters.get(e.code); if (key !== undefined) { this.letters.delete(e.code); this.lift(key); } }, true);
    window.addEventListener('blur', () => { for (const key of this.letters.values()) this.lift(key); this.letters.clear(); });
    window.addEventListener('pointermove', (e) => this.slide(e));
    for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (e) => { const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); if (f.key !== undefined) this.lift(f.key); });
  }

  get open(): boolean { return !!this.deck; }

  show(deck: Deck): void {
    this.close();
    this.deck = deck; this.mode = deck.chords ? 'chords' : 'notes';
    this.build();
    document.documentElement.classList.add('at-piano');
    requestAnimationFrame(() => this.root?.classList.add('show'));
    if (deck.chords) this.pick(deck.chords[0], false);
  }
  close(): void {
    if (!this.deck) return;
    for (const key of this.letters.values()) this.lift(key);
    this.letters.clear(); this.fingers.clear(); this.pads.clear(); this.cards.clear(); this.lines = [];
    this.deck = null;
    const old = this.root; this.root = null;
    old?.classList.remove('show'); setTimeout(() => old?.remove(), 300);
    document.documentElement.classList.remove('at-piano');
  }

  private turn(mode: 'notes' | 'chords'): void { this.mode = mode; this.root!.dataset.mode = mode; }
  private light(e: HTMLElement | undefined): void { if (!e) return; e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); }
  private strike(key: number): void { const D = this.deck!; if (!D.can(key)) return; const p = this.pads.get(key); p?.classList.add('on'); this.light(p); D.note(key); }
  private lift(key: number): void { this.pads.get(key)?.classList.remove('on'); this.deck?.lift?.(key); }
  private pick(name: string, sound: boolean): void {

    for (const [n, c] of this.cards) c.classList.toggle('on', n === name);
    this.deck!.chord!(name);
    if (sound) this.sweep('down');
  }
  private sweep(dir: 'down' | 'up'): void { this.deck!.strum!(dir); const l = dir === 'down' ? this.lines : [...this.lines].reverse(); l.forEach((s, i) => setTimeout(() => this.light(s), i * 14)); }
  private touch(s: number): void { this.light(this.lines[s]); this.deck!.string!(s); }

  private under(e: PointerEvent): HTMLElement | null { return (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('.mu-pad, .mu-line') ?? null; }
  private slide(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    const t = this.under(e);
    if (!t) return;
    if (t.dataset.key !== undefined) { const key = +t.dataset.key; if (key === f.key) return; if (f.key !== undefined) this.lift(f.key); f.key = key; this.strike(key); }
    // a finger drawn over the strings sounds each one it crosses
    else if (t.dataset.s !== undefined && f.string !== undefined) { const s = +t.dataset.s; if (s === f.string) return; const d = Math.sign(s - f.string); for (let k = f.string + d; k !== s + d; k += d) this.touch(k); f.string = s; }
  }

  private build(): void {
    const D = this.deck!, root = (this.root = el('div', 'piano mu')), head = el('div', 'piano-head'), body = el('div', 'mu-body');
    root.dataset.mode = this.mode;
    const button = (text: string, cls: string, act: () => void) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
    head.append(el('b', '', D.title));
    if (D.chords) head.append(button('和弦', 'mu-tab chords', () => this.turn('chords')), button('单音', 'mu-tab notes', () => this.turn('notes')));
    const tip = el('span', 'piano-tip');
    tip.append(el('span', 'for-notes', `按键上的字母${D.verb} · 数字是简谱 · 空格 ${D.verb}完了`));
    if (D.chords) tip.append(el('span', 'for-chords', '数字键换和弦并扫弦 · ↓ ↑ 扫弦 · A–H 单根弦 · 空格 弹完了 · Tab 弹单音'));
    head.append(tip, button(`${D.verb}完了`, 'piano-done', () => D.done()));
    const notes = el('div', 'mu-notes');
    D.rows.forEach((low, r) => {
      const row = el('div', 'mu-row');
      SCALE.forEach((step, i) => {
        const key = low + step, pad = el('div', `mu-pad r${r}`);
        if (D.can(key)) pad.dataset.key = String(key); else pad.classList.add('off');
        const n = el('b', '', String(i + 1)); n.classList.add(r === 0 ? 'up' : r === 2 ? 'down' : 'mid');
        pad.append(n, el('i', '', NAMES[i]), el('kbd', '', ROWS[r][i].slice(3)));
        row.append(pad); this.pads.set(key, pad);
      });
      notes.append(row);
    });
    body.append(notes);
    if (D.chords) {
      const side = el('div', 'mu-chords'), cards = el('div', 'mu-cards'), strings = el('div', 'mu-strings');
      D.chords.forEach((name, i) => { const c = el('div', 'mu-card'); c.append(el('b', '', name), el('kbd', '', String(i + 1))); c.addEventListener('pointerdown', (e) => { e.preventDefault(); this.pick(name, true); }); cards.append(c); this.cards.set(name, c); });
      for (let s = 0; s < D.strings!; s++) { const l = el('div', 'mu-line'); l.dataset.s = String(s); l.style.setProperty('--thick', `${(D.strings! > 4 ? 4 - s * 0.5 : 2.4 - s * 0.2).toFixed(1)}px`); l.append(el('kbd', '', ROWS[1][s].slice(3))); strings.append(l); this.lines.push(l); }
      side.append(cards, strings); body.append(side);
    }
    root.append(head, body);
    root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const t = this.under(e);
      if (!t) return;
      e.preventDefault();
      if (t.dataset.key !== undefined) { const key = +t.dataset.key; this.fingers.set(e.pointerId, { key }); this.strike(key); }
      else if (t.dataset.s !== undefined) { const s = +t.dataset.s; this.fingers.set(e.pointerId, { string: s }); this.touch(s); }
    });
    for (const type of ['touchstart', 'mousedown', 'click'] as const) root.addEventListener(type, (e) => e.stopPropagation());
    (document.getElementById('hud') ?? document.body).append(root);
  }
}
