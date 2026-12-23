import type { Input } from '../../core/Input';
import { artStyle } from '../../ui/journal/Journal';
import { button, el } from './dom';

export interface Letter { id: string; from: string; title: string; day: number; text: string; read: boolean }
export interface MailHost {
  letters(): Letter[];
  read(id: string): void;
  name(): string;
  rename(name: string): void;
  /** who has been here, and how often */
  guests(): { id: string; name: string; n: number }[];
  day(): number;
  closed(): void;
  sound(name: 'page' | 'click'): void;
}

const NAME = 8;
const face = (id: string): HTMLElement => { const f = el('i', 'ml-face'); f.style.cssText = artStyle(`who-${id}`); return f; };

/** The letter box: letters from the residents, who has been to visit, and the name of the house. */
export class MailUi {
  private box = el('div', 'homebox mailui');
  private title = el('b');
  private list = el('div', 'ml-list');
  private paper = el('div', 'ml-paper');
  private name = el('input');
  private book = el('div', 'ml-book');
  private shown = false;
  private at = 0;

  constructor(private host: MailHost) {
    const b = this.box, shut = button('home-close', '×', () => this.close()), head = el('div', 'home-head');
    b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', '信箱');
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    shut.setAttribute('aria-label', '关上');
    head.append(this.title, shut);
    this.name.type = 'text'; this.name.maxLength = NAME; this.name.enterKeyHint = 'done'; this.name.setAttribute('aria-label', '门牌上的名字');
    this.name.addEventListener('keydown', (e) => { e.stopPropagation(); if ((e.key === 'Enter' && !e.isComposing) || e.key === 'Escape') this.name.blur(); });
    this.name.addEventListener('keyup', (e) => e.stopPropagation());
    this.name.addEventListener('change', () => { this.host.rename(this.name.value.trim().slice(0, NAME)); this.name.value = this.host.name(); this.title.textContent = `${this.host.name()}的信箱`; });
    const plate = el('label', 'ml-plate');
    plate.append(el('span', '', '门牌'), this.name);
    const side = el('div', 'ml-side');
    side.append(this.list, plate);
    b.append(head, side, this.paper, this.book);
    (document.getElementById('hud') ?? document.body).append(b);
  }

  get isOpen(): boolean { return this.shown; }

  open(): void {
    this.shown = true;
    this.title.textContent = `${this.host.name()}的信箱`; this.name.value = this.host.name();
    const all = this.host.letters();
    this.at = Math.max(0, all.findIndex((l) => !l.read));
    const seen = this.host.guests();
    this.book.replaceChildren(el('span', '', seen.length ? '来过的客人' : '还没有客人来过。和居民聊天的时候，可以请他们来家里坐坐。'), ...seen.map((g) => { const c = el('div', 'ml-guest'); c.append(face(g.id), el('small', '', g.n > 1 ? `${g.name} ×${g.n}` : g.name)); return c; }));
    this.show();
    this.box.classList.add('show');
    this.host.sound('page');
  }
  close(): void { if (!this.shown) return; this.shown = false; this.name.blur(); this.box.classList.remove('show'); this.host.closed(); }

  private show(): void {
    const all = this.host.letters(), now = all[this.at];
    if (now && !now.read) { this.host.read(now.id); now.read = true; }
    this.list.replaceChildren(...all.map((l, n) => {
      const b = button(`ml-item${n === this.at ? ' on' : ''}${l.read ? '' : ' new'}`, '', () => { this.at = n; this.host.sound('page'); this.show(); });
      const words = el('span'); words.append(el('strong', '', l.title), el('small', '', this.when(l.day)));
      b.append(face(l.from), words);
      return b;
    }));
    if (!all.length) this.list.append(el('p', 'ml-none', '信箱还是空的'));
    this.paper.replaceChildren(...(now ? [el('p', '', now.text)] : [el('p', 'ml-none', '客人回去以后，会给你写信。')]));
    this.paper.scrollTop = 0;
    this.list.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }
  private when(day: number): string { const d = this.host.day() - day; return d <= 0 ? '今天收到' : d === 1 ? '昨天收到' : `${d} 天前`; }

  update(input: Input): void {
    if (!this.shown || document.activeElement === this.name) return;
    if (input.hit('Escape') || input.hit('KeyE')) { this.close(); return; }
    const by = (input.hit('ArrowDown') || input.hit('KeyS') ? 1 : 0) - (input.hit('ArrowUp') || input.hit('KeyW') ? 1 : 0), n = this.host.letters().length;
    if (by && n) { this.at = (this.at + by + n) % n; this.host.sound('page'); this.show(); }
  }
}
