import { host, whileHere } from '../app/host';
import './talk.css';

export interface Chip { text: string; act: () => void; kind?: 'topic' | 'told' | 'do' | 'way' | 'back' }

/** How long a character stands before the next one, in beats. */
const rest = (c: string): number => ('。！？…'.includes(c) ? 5 : '，、；—'.includes(c) ? 2.6 : 1);

/** How many seconds a page may be held back for its voice. */
const WAIT = 0.9;
/** The words of a page without its gesture mark. */
const bare = (page: string): string => page.replace(/^\[[^\]]?\]?/, '');

/** Pages of a speech: written lines have `|` between them, and what is too long for the box is cut at a full stop. */
function pagesOf(text: string, room: number): string[] {
  const out: string[] = [];
  for (const part of text.split('|')) {
    let rest = part.trim();
    const mark = /^\[[^\]]\]/.exec(rest)?.[0] ?? '';
    rest = rest.slice(mark.length);
    let first = true;
    while (rest.length > room) {
      let cut = -1;
      for (let i = room; i > room * 0.35; i--) if ('。！？…!?～'.includes(rest[i - 1]) && !'。！？…!?～”」'.includes(rest[i] ?? '')) { cut = i; break; }
      if (cut < 0) for (let i = room; i > room * 0.35; i--) if ('，、；,;—'.includes(rest[i - 1])) { cut = i; break; }
      if (cut < 0) cut = room;
      out.push((first ? mark : '') + rest.slice(0, cut)); first = false;
      rest = rest.slice(cut).trim();
    }
    if (rest || (first && mark)) out.push((first ? mark : '') + rest);
  }
  return out;
}

/**
 * The conversation box: who speaks, the words as they come, what can be said back, and a line to type into. Words may
 * still be arriving while they are shown (`more` until `done`). Knows nothing about islanders.
 */
export class TalkPanel {
  isOpen = false;
  /** a page starts with this gesture mark ('' for none); may return how many seconds it takes to say, and the words keep pace with that */
  onPage: (mark: string, line: string) => number = () => 0;
  /** Can this page be said at once? Asked before it starts, and ahead of time for the one after it. */
  ready: (line: string) => boolean = () => true;
  onSay: (text: string) => void = () => {};
  onLeave: () => void = () => {};
  private root = document.createElement('div');
  private name = document.createElement('div');
  private words = document.createElement('div');
  private next = document.createElement('button');
  private chips = document.createElement('div');
  private form = document.createElement('form');
  private input = document.createElement('input');
  private text = '';
  private whole = true;
  private page = 0;
  private shown = 0;
  private pages: string[] = [];
  private typed = 0;
  private started = -1;
  private waited = 0;
  private choices: Chip[] = [];
  private offered = false;
  private ripe = 0;
  private room: number;

  constructor(private touch: boolean, maxLength: number) {
    this.room = touch ? 52 : 74;
    const r = this.root, card = document.createElement('div'), foot = document.createElement('div'), leave = document.createElement('button'), send = document.createElement('button');
    r.id = 'talk'; r.className = 'talk';
    card.className = 'talk-card'; this.name.className = 'talk-name'; this.words.className = 'talk-words'; this.chips.className = 'talk-chips'; foot.className = 'talk-foot'; this.form.className = 'talk-form';
    this.words.setAttribute('aria-live', 'polite');
    this.next.type = 'button'; this.next.className = 'talk-next'; this.next.setAttribute('aria-label', '继续');
    this.next.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    this.input.type = 'text'; this.input.maxLength = maxLength; this.input.autocomplete = 'off'; this.input.spellcheck = false; this.input.enterKeyHint = 'send';
    this.input.setAttribute('aria-label', '输入想说的话');
    this.input.placeholder = touch ? '点这里打字聊天…' : '按回车打字，想说什么都行…';
    send.type = 'submit'; send.className = 'talk-send'; send.textContent = '说';
    leave.type = 'button'; leave.className = 'talk-leave'; leave.innerHTML = touch ? '再见' : '再见<b class="key small">Esc</b>';
    this.form.append(this.input, send); foot.append(this.form, leave);
    card.append(this.name, this.words, this.next, this.chips, foot); r.append(card);
    document.body.append(r);

    leave.addEventListener('click', () => this.onLeave());
    this.next.addEventListener('click', () => this.advance());
    this.words.addEventListener('click', () => this.advance());
    this.form.addEventListener('submit', (e) => { e.preventDefault(); this.send(); });
    // while it is open the keyboard is the panel's: nothing reaches the game
    window.addEventListener('keydown', (e) => { if (this.isOpen) this.key(e); }, true);
    // phones: stay above the on-screen keyboard
    const vv = host.visualViewport;
    const fit = () => {
      const hidden = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
      r.style.setProperty('--keys', `${Math.round(hidden)}px`);
      r.classList.toggle('typing', touch && (hidden > 80 || document.activeElement === this.input));
    };
    for (const kind of ['resize', 'scroll']) vv?.addEventListener(kind, fit, { signal: whileHere });
    this.input.addEventListener('focus', fit); this.input.addEventListener('blur', () => setTimeout(fit, 60));
  }

  open(name: string, role: string): void {
    this.name.replaceChildren();
    const b = document.createElement('b'), i = document.createElement('i');
    b.textContent = name; i.textContent = role; this.name.append(b, i);
    this.input.value = '';
    this.isOpen = true;
    this.root.classList.add('open');
    document.documentElement.classList.add('talking');
  }

  close(): void {
    this.isOpen = false;
    this.input.blur();
    this.root.classList.remove('open', 'typing');
    document.documentElement.classList.remove('talking');
  }

  /** Begin a new speech; its words follow through `more` and end with `done`. */
  begin(): void {
    this.text = ''; this.whole = false; this.page = 0; this.shown = 0; this.typed = 0; this.started = -1; this.waited = 0; this.pages = []; this.offered = false;
    this.words.textContent = ''; this.words.classList.add('waiting');
    this.next.classList.remove('on'); this.chips.replaceChildren(); this.root.classList.add('busy');
  }
  more(text: string): void { this.text += text; this.cut(); }
  done(): void { this.whole = true; this.cut(); }
  say(text: string): void { this.begin(); this.more(text); this.done(); }

  /** What can be said or done next; shown when the speech has been read. */
  offer(chips: Chip[]): void { this.choices = chips; if (this.offered) this.showChips(); }

  private cut(): void {
    this.pages = pagesOf(this.text, this.room);
    if (this.text) this.words.classList.remove('waiting');
  }
  /** Is this page's text all there? The last one keeps growing until the speech is done. */
  private get settled(): boolean { return this.whole || this.page < this.pages.length - 1; }
  private get line(): string { return bare(this.pages[this.page] ?? ''); }

  update(dt: number): void {
    if (!this.isOpen) return;
    const line = this.line, raw = this.pages[this.page] ?? '';
    // a mark may still be on its way: wait until it can be told from the words
    if (raw && this.started !== this.page && (this.settled || raw.length > 3) && (this.ready(line) || (this.waited += dt) > WAIT)) {
      this.started = this.page; this.waited = 0;
      this.pace(this.onPage(/^\[([^\]])\]/.exec(raw)?.[1] ?? '', line), line);
      const after = this.pages[this.page + 1];
      if (after && this.whole) this.ready(bare(after));
    }
    if (this.started === this.page && this.shown < line.length) {
      this.typed += dt * this.speed;
      const before = this.shown;
      while (this.typed >= 1 && this.shown < line.length) { const c = line[this.shown++]; this.typed -= rest(c); }
      if (this.shown !== before) {
        this.words.textContent = line.slice(0, this.shown);
      }
    }
    const read = this.settled && this.started === this.page && this.shown >= line.length, last = this.page >= this.pages.length - 1;
    this.next.classList.toggle('on', read && !last);
    this.ripe = read ? this.ripe + dt : 0;
    if (read && last && this.whole && !this.offered) { this.offered = true; this.root.classList.remove('busy'); this.showChips(); }
  }
  /** The words come a little ahead of the voice, so that nobody has to wait for them. */
  private pace(seconds: number, line: string): void {
    let beats = 0;
    for (const c of line) beats += rest(c);
    this.speed = seconds > 0 ? Math.min(40, beats / (seconds * 0.9)) : 26;
  }
  private speed = 26;
  /** Are words appearing right now? */
  get speaking(): boolean { return this.isOpen && this.started === this.page && this.shown < this.line.length; }

  /** Show the rest of the page, or turn it. */
  private advance(): void {
    const line = this.line;
    if (this.started !== this.page) return;
    if (this.shown < line.length) { this.shown = line.length; this.typed = 0; this.words.textContent = line; }
    else if (this.settled && this.page < this.pages.length - 1 && this.ripe > 0.12) { this.page++; this.shown = 0; this.typed = 0; this.words.textContent = ''; }
  }

  private showChips(): void {
    this.chips.replaceChildren(...this.choices.map((c, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `talk-chip ${c.kind ?? 'topic'}`;
      if (!this.touch && i < 9) { const k = document.createElement('b'); k.className = 'key small'; k.textContent = String(i + 1); b.append(k); }
      b.append(c.text);
      b.style.animationDelay = `${i * 35}ms`;
      b.addEventListener('click', () => this.choose(i));
      return b;
    }));
    this.chips.scrollLeft = 0;
  }
  private choose(i: number): void { const c = this.choices[i]; if (this.offered && c) c.act(); }

  private send(): void {
    const t = this.input.value.replace(/\s+/g, ' ').trim();
    if (!t || !this.offered) return;
    this.input.value = '';
    if (this.touch) this.input.blur();
    this.onSay(t);
  }

  private key(e: KeyboardEvent): void {
    if (e.code === 'F5' || e.code === 'F12' || (e.code === 'KeyR' && (e.ctrlKey || e.metaKey))) return;
    e.stopImmediatePropagation();
    if (e.isComposing || e.keyCode === 229) return;                // the input method has these
    const typing = document.activeElement === this.input;
    if (e.code === 'Escape') { e.preventDefault(); if (typing && this.input.value) this.input.blur(); else this.onLeave(); return; }
    if (typing) return;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n) { e.preventDefault(); this.choose(Number(n[1]) - 1); return; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (this.offered) this.input.focus(); else if (!e.repeat) this.advance(); return; }
    if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); if (!e.repeat) this.advance(); return; }
    if (e.code === 'Tab') return;
    if (!e.ctrlKey && !e.metaKey) e.preventDefault();
  }
}
