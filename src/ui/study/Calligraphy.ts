import { Ink, paper, seal, SHEET } from './ink';
import { GLYPHS, TRACE } from './glyphs';
import './study.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const SIZES: [string, number][] = [['小', 40], ['中', 74], ['大', 118]];
const glyph = (c: string) => `<svg viewBox="0 0 1000 1000"><path d="${GLYPHS[c]}"/></svg>`;

/**
 * A sheet of rice paper to write on with a brush: with the mouse, a finger or a pen. A character can be laid faintly under
 * it to be traced; the finished sheet gets a seal and is hung on the wall of the study.
 */
export class Calligraphy {
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  /** the finished sheet, 512 pixels square */
  onHang: (picture: HTMLCanvasElement) => void = () => {};
  onKeep: ((picture: HTMLCanvasElement) => void) | null = null;
  /** speed of the brush on the paper, for its sound */
  onBrush: (speed: number) => void = () => {};
  onStamp: () => void = () => {};
  private root = el('div', 'st-desk');
  private sheet = el('div', 'st-sheet');
  private ink: Ink;
  private red = el('canvas', 'st-seal');
  private under = el('div', 'st-under');
  private brush = el('div', 'st-brush');
  private stamp: { x: number; y: number } | null = null;
  private stamping = false;
  private pointer = -1;
  private buttons = new Map<string, HTMLButtonElement>();
  private cells: HTMLElement[] = [];
  private note = el('p', 'st-note');
  private frame = 0;

  constructor(private touch: boolean) {
    const left = el('div', 'st-side'), right = el('div', 'st-side st-tools'), ground = el('canvas', 'st-paper'), wet = el('canvas', 'st-ink'), grid = el('div', 'st-grid');
    ground.width = ground.height = 700; paper(ground.getContext('2d')!, 700);
    this.red.width = this.red.height = 700;
    this.ink = new Ink(wet.getContext('2d')!);
    grid.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M3 3H97V97H3Z"/><path class="d" d="M50 3V97M3 50H97M3 3L97 97M97 3L3 97"/></svg>';
    this.brush.innerHTML = '<svg viewBox="0 0 60 330"><path d="M30 0C40 22 47 40 43 62L17 62C13 40 20 22 30 0Z" fill="#231d1c"/><path d="M17 62H43L42 78H18Z" fill="#caa05a"/><path d="M19 78H41L38 300Q30 312 22 300Z" fill="#7b4a26"/><path d="M23 78H28L27 304Q24 303 22 300Z" fill="#a86f41"/></svg>';
    this.sheet.append(ground, grid, this.under, wet, this.red);

    // ---- characters to trace
    left.append(el('h3', '', '描一个字'));
    const list = el('div', 'st-chars');
    const free = el('button', 'st-char free', '自由写'); free.type = 'button'; free.addEventListener('click', () => this.choose('')); list.append(free); this.cells.push(free);
    for (const c of TRACE) { const b = el('button', 'st-char'); b.type = 'button'; b.innerHTML = glyph(c); b.title = c; b.dataset.c = c; b.addEventListener('click', () => this.choose(c)); list.append(b); this.cells.push(b); }
    left.append(list);

    // ---- the tools
    const add = (id: string, text: string, act: () => void, cls = '') => { const b = el('button', `st-btn ${cls}`, text); b.type = 'button'; b.addEventListener('click', act); this.buttons.set(id, b); return b; };
    const sizes = el('div', 'st-sizes');
    for (const [name, size] of SIZES) { const b = add(`size${size}`, '', () => this.sizeTo(size), 'st-size'); b.append(el('i', ''), el('span', '', name)); (b.firstChild as HTMLElement).style.width = (b.firstChild as HTMLElement).style.height = `${7 + size * 0.15}px`; sizes.append(b); }
    right.append(el('h3', '', '毛笔'), sizes, add('undo', '撤回一笔', () => this.undo()), add('clear', '换张纸', () => this.clear()), add('seal', '盖章', () => this.toSeal()), add('keep', '存进相册', () => this.keep()), add('hang', '挂到屏风上', () => this.hang(), 'main'), add('close', '放下笔', () => this.close(), 'quiet'));
    this.root.append(left, this.sheet, right, this.brush, this.note);
    document.body.append(this.root);

    // ---- writing
    const at = (e: PointerEvent): [number, number] => { const r = this.sheet.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * SHEET, ((e.clientY - r.top) / r.height) * SHEET]; };
    const press = (e: PointerEvent) => (e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : -1);
    this.sheet.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.pointer >= 0 || e.button > 0) return;
      const [x, y] = at(e);
      if (this.stamping) { this.stampAt(x, y); return; }
      this.pointer = e.pointerId;
      try { this.sheet.setPointerCapture(e.pointerId); } catch { /* a pointer that is gone already */ }
      this.ink.down(x, y, e.timeStamp, press(e));
    });
    this.sheet.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointer) return;
      const all = e.getCoalescedEvents?.() ?? [];
      for (const q of all.length ? all : [e]) this.ink.move(...at(q), q.timeStamp || e.timeStamp, press(q));
    });
    const up = (e: PointerEvent) => { if (e.pointerId !== this.pointer) return; this.pointer = -1; this.ink.up(e.timeStamp); this.onBrush(0); this.show(); };
    this.sheet.addEventListener('pointerup', up); this.sheet.addEventListener('pointercancel', up);
    this.root.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') { this.brush.style.opacity = '0'; return; }
      const r = this.sheet.getBoundingClientRect(), on = e.clientX > r.left - 12 && e.clientX < r.right + 12 && e.clientY > r.top - 12 && e.clientY < r.bottom + 12;
      this.brush.style.opacity = on && !this.stamping ? '1' : '0';
      this.brush.style.transform = `translate(${e.clientX}px, ${e.clientY}px) rotate(${-154 + (e.clientX - r.left) / r.width * 10}deg)`;
    });
    for (const type of ['touchstart', 'touchmove', 'mousedown', 'wheel', 'contextmenu'] as const) this.root.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'contextmenu') e.preventDefault(); }, { passive: type !== 'contextmenu' });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (/^F\d/.test(e.code)) return;
      e.stopImmediatePropagation();
      if (e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space') return;
      e.preventDefault();
      if (e.code === 'Escape' || (e.code === 'KeyE' && !e.repeat)) this.close();
      else if (e.code === 'KeyZ' || e.code === 'Backspace') this.undo();
      else if (/^Digit[123]$/.test(e.code)) this.sizeTo(SIZES[+e.code[5] - 1][1]);
    }, true);
    this.sizeTo(74); this.choose(TRACE[0]);
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.classList.add('open'); document.documentElement.classList.add('talking');
    this.show(); this.onOpen();
    const tick = (): void => { if (!this.isOpen) return; this.ink.rest(performance.now()); if (this.ink.writing) this.onBrush(this.ink.speed); this.frame = requestAnimationFrame(tick); };
    this.frame = requestAnimationFrame(tick);
  }
  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false; cancelAnimationFrame(this.frame);
    if (this.pointer >= 0) { this.pointer = -1; this.ink.up(performance.now()); }
    this.onBrush(0);
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.root.classList.remove('open'); document.documentElement.classList.remove('talking');
    this.onClose();
  }

  private sizeTo(size: number): void { this.ink.size = size; for (const [, s] of SIZES) this.buttons.get(`size${s}`)!.classList.toggle('on', s === size); }
  private choose(c: string): void {
    this.under.innerHTML = c ? glyph(c) : '';
    for (const b of this.cells) b.classList.toggle('on', (b.dataset.c ?? '') === c);
  }
  private undo(): void { if (this.pointer < 0) { this.ink.undo(); this.show(); } }
  private clear(): void { if (this.pointer >= 0) return; this.ink.clear(); this.unstamp(); this.show(); }
  private unstamp(): void { this.stamp = null; this.red.getContext('2d')!.clearRect(0, 0, 700, 700); }
  private toSeal(): void { this.stamping = !this.stamping; this.show(); }
  private stampAt(x: number, y: number): void {
    this.unstamp(); this.stamping = false;
    this.stamp = { x: Math.min(930, Math.max(70, x)), y: Math.min(930, Math.max(70, y)) };
    seal(this.red.getContext('2d')!, this.stamp.x * 0.7, this.stamp.y * 0.7, 74, [GLYPHS['听'], GLYPHS['松']]);
    this.red.classList.remove('pressed'); void this.red.offsetWidth; this.red.classList.add('pressed');
    this.onStamp(); this.show();
  }
  private show(): void {
    const blank = !this.ink.strokes.length;
    for (const id of ['undo', 'hang', 'keep']) this.buttons.get(id)!.disabled = blank;
    this.buttons.get('clear')!.disabled = blank && !this.stamp;
    this.buttons.get('keep')!.hidden = !this.onKeep;
    this.buttons.get('seal')!.classList.toggle('on', this.stamping);
    this.sheet.classList.toggle('stamping', this.stamping);
    this.note.textContent = this.stamping ? '点一下纸面，把印章盖在那里' : this.touch ? '慢写笔画粗，快写笔画细' : '按住鼠标写字：慢写笔画粗，快写笔画细 · Z 撤回 · 1 2 3 换笔 · Esc 放下笔';
  }

  /** The sheet as it will hang: paper, ink and seal, without the grid. */
  private picture(): HTMLCanvasElement {
    if (!this.stamp) this.stampAt(880, 880);
    const c = el('canvas', ''), n = 512; c.width = c.height = n;
    const x = c.getContext('2d')!;
    paper(x, n); x.globalCompositeOperation = 'multiply'; x.drawImage(this.sheet.querySelector<HTMLCanvasElement>('.st-ink')!, 0, 0, n, n); x.drawImage(this.red, 0, 0, n, n);
    return c;
  }
  private keep(): void { this.onKeep?.(this.picture()); }
  private hang(): void { const p = this.picture(); this.onHang(p); this.close(); this.ink.clear(); this.unstamp(); }
}
