import './pick.css';
import type { Input } from '../core/Input';

export interface Pick { /** picture, as HTML */ icon?: string; name: string; sub?: string; /** why it cannot be chosen */ off?: string; act: () => void }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const PAGE = 8, WALK = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape'];

/**
 * A few things to choose from while standing in the world (which fish goes over the fire). The mouse may stay with the
 * game: number keys choose, 9 turns the page, walking puts the card away. On a phone the rows are tapped.
 */
export class PickCard {
  private card = el('div', 'pick');
  private list: Pick[] = [];
  private page = 0;
  private head = { title: '', sub: '' };
  private open_ = false;

  constructor() {
    this.card.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.card.setAttribute('role', 'dialog');
    (document.getElementById('hud') ?? document.body).append(this.card);
  }

  get isOpen(): boolean { return this.open_; }

  open(title: string, sub: string, list: Pick[]): void {
    this.list = list; this.page = 0; this.head = { title, sub }; this.open_ = true;
    this.render();
    this.card.classList.add('show');
  }
  close(): void { if (!this.open_) return; this.open_ = false; this.card.classList.remove('show'); }

  private choose(p: Pick | undefined): void { if (!p || p.off) return; this.close(); p.act(); }

  private render(): void {
    const pages = Math.ceil(this.list.length / PAGE), top = el('div', 'pick-head'), rows = el('div', 'pick-rows');
    const shut = el('button', 'pick-close', '×');
    shut.type = 'button'; shut.setAttribute('aria-label', '合上'); shut.addEventListener('click', () => this.close());
    top.append(el('b', '', this.head.title), el('span', '', this.head.sub), shut);
    this.list.slice(this.page * PAGE, (this.page + 1) * PAGE).forEach((p, i) => {
      const b = el('button', 'pick-row' + (p.off ? ' off' : '')), pic = el('span', 'pick-icon'), text = el('span', 'pick-text');
      b.type = 'button'; b.disabled = !!p.off;
      pic.innerHTML = p.icon ?? '';
      text.append(el('b', '', p.name), el('i', '', p.off ?? p.sub ?? ''));
      b.append(el('span', 'key small', String(i + 1)), pic, text);
      b.addEventListener('click', () => this.choose(p));
      rows.append(b);
    });
    this.card.replaceChildren(top, rows);
    if (pages > 1) {
      const more = el('button', 'pick-more', `下一页 ${this.page + 1}/${pages}`);
      more.type = 'button'; more.prepend(el('span', 'key small', '9')); more.addEventListener('click', () => this.turn());
      this.card.append(more);
    }
  }
  private turn(): void { this.page = (this.page + 1) % Math.ceil(this.list.length / PAGE); this.render(); }

  /** Before anything else reads the keys: the numbers belong to the card while it is open. */
  update(input: Input | null): void {
    if (!this.open_) return;
    if (!input || WALK.some((k) => input.hit(k)) || Math.hypot(input.stickX, input.stickY) > 0.3) { this.close(); return; }
    for (let i = 1; i <= 9; i++) if (input.take(`Digit${i}`) || input.take(`Numpad${i}`)) {
      if (i === 9) { if (this.list.length > PAGE) this.turn(); } else this.choose(this.list[this.page * PAGE + i - 1]);
      return;
    }
  }
}
