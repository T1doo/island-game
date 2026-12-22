import { POEMS, type Poem } from './poems';
import './study.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const FIGURES = '一二三四五六七八九十';
const chinese = (n: number) => (n <= 10 ? FIGURES[n - 1] : n < 20 ? `十${n > 10 ? FIGURES[n - 11] : ''}` : `二十${n > 20 ? FIGURES[n - 21] : ''}`);

/** A book sewn with thread, read from right to left as such books are: one poem on each page. */
export class PoemBook {
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  onPage: () => void = () => {};
  private root = el('div', 'pb');
  private right = el('div', 'pb-page right');
  private left = el('div', 'pb-page left');
  private at = 0;
  private count = el('span', 'pb-count');
  private from: { x: number; id: number } | null = null;

  constructor(touch: boolean) {
    const book = el('div', 'pb-book'), foot = el('div', 'pb-foot');
    const button = (text: string, cls: string, act: () => void) => { const b = el('button', `st-btn ${cls}`, text); b.type = 'button'; b.addEventListener('click', act); return b; };
    book.append(this.left, el('div', 'pb-fold'), this.right);
    foot.append(button('下一页', '', () => this.turn(1)), this.count, button('上一页', '', () => this.turn(-1)), button('合上书', 'quiet', () => this.close()));
    this.root.append(book, foot);
    if (!touch) foot.append(el('span', 'pb-tip', 'A 往后翻 · D 往前翻 · Esc 合上'));
    document.body.append(this.root);
    // the left page leads on, the right one back; a swipe takes the page along
    book.addEventListener('pointerdown', (e) => { this.from = { x: e.clientX, id: e.pointerId }; });
    window.addEventListener('pointerup', (e) => {
      const f = this.from; this.from = null;
      if (!this.isOpen || !f || f.id !== e.pointerId) return;
      const dx = e.clientX - f.x, r = book.getBoundingClientRect();
      if (Math.abs(dx) > 40) this.turn(dx > 0 ? 1 : -1);
      else if (Math.abs(dx) < 8 && e.clientY > r.top && e.clientY < r.bottom) this.turn(e.clientX < r.left + r.width / 2 ? 1 : -1);
    });
    for (const type of ['touchstart', 'touchmove', 'mousedown', 'wheel'] as const) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    window.addEventListener('resize', () => { if (this.isOpen) this.draw(0); });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || /^F\d/.test(e.code)) return;
      e.stopImmediatePropagation();
      if (e.code === 'Tab' || e.code === 'Enter') return;
      e.preventDefault();
      if (['KeyA', 'ArrowLeft', 'PageDown', 'Space'].includes(e.code)) this.turn(1);
      else if (['KeyD', 'ArrowRight', 'PageUp'].includes(e.code)) this.turn(-1);
      else if (e.code === 'Escape' || (e.code === 'KeyE' && !e.repeat)) this.close();
    }, true);
  }

  open(): void {
    this.isOpen = true;
    this.root.classList.add('open'); this.draw(0);                          // shown first: the size of the letters comes from the page
    document.documentElement.classList.add('talking'); this.onOpen();
  }
  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.root.classList.remove('open'); document.documentElement.classList.remove('talking'); this.onClose();
  }

  private get last(): number { return Math.ceil(POEMS.length / 2) - 1; }
  private turn(by: number): void {
    const to = Math.max(0, Math.min(this.last, this.at + by));
    if (to === this.at) return;
    this.at = to; this.draw(by); this.onPage();
  }
  private draw(by: number): void {
    for (const [p, i] of [[this.right, 0], [this.left, 1]] as const) {
      p.replaceChildren();
      const poem = POEMS[this.at * 2 + i];
      if (poem) this.fill(p, poem, this.at * 2 + i);
      p.classList.remove('from-left', 'from-right');
      if (by) { void p.offsetWidth; p.classList.add(by > 0 ? 'from-left' : 'from-right'); }
    }
    this.count.textContent = `${this.at + 1} / ${this.last + 1}`;
  }
  /** Every character is set by itself: not all fonts know how far down the next one goes. */
  private column(text: string, cls: string): HTMLElement {
    const c = el('div', cls);
    for (const q of text) c.append(el('i', '，。；：？！'.includes(q) ? 'dot' : '', q));
    return c;
  }
  private fill(page: HTMLElement, poem: Poem, n: number): void {
    // the characters as large as the page allows: line by line, or with the lines parted at their commas
    const size = (all: string[]) => Math.min(0.064, 0.6 / (Math.max(...all.map((l) => l.length)) * 1.14), 0.55 / (all.length * 1.5 + 3.2));
    const parted = poem.lines.flatMap((l) => l.match(/[^，。；：？！]+[，。；：？！]?/g) ?? []), columns = size(parted) > size(poem.lines) ? parted : poem.lines;
    const text = el('div', 'pb-text');
    text.style.fontSize = `${size(columns) * this.root.querySelector('.pb-book')!.clientHeight}px`;
    text.append(this.column(poem.title.replace(/（.*）/, ''), 'pb-title'), this.column(poem.by, 'pb-by'), ...columns.map((l) => this.column(l, 'pb-line')));
    page.append(text, el('div', 'pb-say', poem.say), el('div', 'pb-no', chinese(n + 1)));
  }
}
