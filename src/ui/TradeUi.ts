import './trade.css';
import type { Input } from '../core/Input';
import { ITEMS as FURNITURE } from '../game/build/catalog';
import { icon, ITEMS } from '../game/items/defs';
import { GOODS, type Good } from '../game/trade/goods';
import { spriteAt } from '../game/build/BuildUi';

export interface TradeHost {
  coins: () => number;
  has: (g: Good) => boolean;
  /** hand over the coins; false when it did not work out */
  trade: (g: Good) => boolean;
  closed: () => void;
  click: () => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
export const goodName = (g: Good): string => (g.wear ? ITEMS[g.wear].name : FURNITURE[g.furniture!].label);
const COLUMNS = 4;

/** The merchant's goods. Mouse and taps, or arrow keys with E to trade and Esc to leave. */
export class TradeUi {
  private box = el('div', 'trade');
  private purse = el('div', 'trade-purse');
  private shelf = el('div', 'trade-shelf');
  private card = el('div', 'trade-card');
  private at = 0;
  private open_ = false;

  constructor(private host: TradeHost) {
    this.box.setAttribute('role', 'dialog'); this.box.setAttribute('aria-label', '货郎船');
    this.box.style.setProperty('--bd-icons', `url("${new URL(`${import.meta.env.BASE_URL}ui/build.webp`, document.baseURI).href}")`);
    this.box.addEventListener('pointerdown', (e) => e.stopPropagation());
    const head = el('div', 'trade-head'), shut = el('button', 'trade-close', '×');
    shut.type = 'button'; shut.setAttribute('aria-label', '不换了'); shut.addEventListener('click', () => this.close());
    head.append(el('b', '', '货郎船'), el('span', 'say', '只收老钱币，不收别的'), this.purse, shut);
    this.box.append(head, this.shelf, this.card);
    (document.getElementById('hud') ?? document.body).append(this.box);
  }

  get isOpen(): boolean { return this.open_; }
  open(): void { this.open_ = true; this.render(); this.box.classList.add('show'); }
  close(): void { if (!this.open_) return; this.open_ = false; this.box.classList.remove('show'); this.host.closed(); }

  private pic(g: Good): HTMLElement {
    const p = el('span', 'trade-pic');
    if (g.wear) p.innerHTML = icon(g.wear, 96);
    else { const i = el('i'); i.style.backgroundPosition = spriteAt(g.furniture!); p.append(i); }
    return p;
  }

  private render(): void {
    const coins = this.host.coins(), keep = this.shelf.scrollTop;
    this.purse.innerHTML = `${icon('coin', 24)}<span>老钱币</span><b>${coins}</b>`;
    this.shelf.replaceChildren(...GOODS.map((g, i) => {
      const mine = this.host.has(g), b = el('button', `trade-good${i === this.at ? ' on' : ''}${mine ? ' mine' : ''}`), price = el('span', `trade-price${!mine && coins < g.price ? ' far' : ''}`);
      b.type = 'button';
      price.innerHTML = mine ? '已经换到' : `${icon('coin', 16)}${g.price}`;
      b.append(this.pic(g), el('b', '', goodName(g)), price);
      b.addEventListener('click', () => { b.blur(); this.pick(i); });
      return b;
    }));
    this.shelf.scrollTop = keep;
    const g = GOODS[this.at], mine = this.host.has(g), short = g.price - coins, go = el('button', 'trade-go', mine ? '已经是你的了' : short > 0 ? `还差 ${short} 枚` : `用 ${g.price} 枚老钱币换`);
    go.type = 'button'; go.disabled = mine || short > 0;
    if (!go.disabled) go.prepend(el('span', 'key small', 'E'));
    go.addEventListener('click', () => { go.blur(); this.trade(); });
    this.card.replaceChildren(this.pic(g), el('h3', '', goodName(g)), el('p', '', g.blurb),
      el('p', 'use', g.wear ? (mine ? '在背包里可以取下或戴上' : '换到就戴上') : mine ? '盖房子的时候，在「摆件」里' : '换到后可以摆进自己盖的房子，想摆几件都行'), go,
      el('span', 'trade-foot', '方向键选 · E 换 · Esc 不换了'));
  }

  private pick(i: number): void { this.at = i; this.host.click(); this.render(); (this.shelf.children[i] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' }); }

  private trade(): void {
    const g = GOODS[this.at];
    if (this.host.has(g) || this.host.coins() < g.price || !this.host.trade(g)) return;
    this.render();
    this.purse.classList.remove('less'); void this.purse.offsetWidth; this.purse.classList.add('less');
  }

  update(input: Input): void {
    if (!this.open_) return;
    const step = (input.hit('ArrowRight') || input.hit('KeyD') ? 1 : 0) - (input.hit('ArrowLeft') || input.hit('KeyA') ? 1 : 0) + ((input.hit('ArrowDown') || input.hit('KeyS') ? 1 : 0) - (input.hit('ArrowUp') || input.hit('KeyW') ? 1 : 0)) * COLUMNS;
    if (step && this.at + step >= 0 && this.at + step < GOODS.length) this.pick(this.at + step);
    if (input.hit('KeyE') || input.hit('Enter')) this.trade();
    if (input.hit('Escape')) this.close();
  }
}
