import './items.css';
import { HOTBAR, ITEMS, WEARABLES, icon, type ItemId } from '../game/items/defs';
import type { Inventory } from '../game/items/Inventory';
import { row } from './Menu';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export interface BagActions {
  /** True when the game is played with on-screen controls. */
  touch: () => boolean;
  chests: () => { place: string; opened: boolean }[];
  reset(): void;
}

/** On-screen side of the items: hotbar, crosshair, the card shown when something is found, and the bag page. */
export class ItemsUi {
  private bar: HTMLElement;
  private slots = new Map<ItemId, HTMLElement>();
  private cross: HTMLElement; private crossLabel: HTMLElement;
  private card: HTMLElement;
  private queue: { id: ItemId; n: number }[] = [];
  private cardTime = 0;
  private known = new Set<ItemId>();
  private bagHost: HTMLElement | null = null;

  constructor(private inventory: Inventory, private actions: BagActions) {
    const hud = document.getElementById('hud')!;
    this.bar = el('div', 'hotbar');
    for (const id of HOTBAR) {
      const s = el('div', 'slot');
      s.innerHTML = `${icon(id)}<span class="slot-key">${ITEMS[id].key}</span><span class="slot-count"></span>`;
      s.title = ITEMS[id].name;
      this.slots.set(id, s);
      this.bar.append(s);
    }
    this.cross = el('div', 'crosshair');
    this.crossLabel = el('div', 'crosshair-label');
    this.card = el('div', 'found');
    this.card.setAttribute('role', 'status');
    hud.append(this.cross, this.crossLabel, this.bar, this.card);
    for (const id of HOTBAR) if (inventory.known(id)) this.known.add(id);
    inventory.onChange(() => { this.sync(); this.renderBag(); });
    this.sync();
  }

  /** Bring the hotbar in line with the inventory. */
  private sync(): void {
    let any = false;
    for (const [id, s] of this.slots) {
      const known = this.inventory.known(id);
      if (known && !this.known.has(id)) { this.known.add(id); s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }
      if (!known) this.known.delete(id);
      s.classList.toggle('known', known);
      any ||= known;
      if (id === 'piton') {
        s.querySelector('.slot-count')!.textContent = known ? String(this.inventory.count(id)) : '';
        s.classList.toggle('empty', this.inventory.count(id) === 0);
      }
    }
    this.bar.classList.toggle('show', any);
    this.slots.get('ropegun')!.classList.toggle('on', this.inventory.hand === 'ropegun');
    this.slots.get('piton')!.classList.toggle('on', this.inventory.hand === 'piton');
  }

  /** Queue a "you found…" card. */
  found(id: ItemId, n: number): void { this.queue.push({ id, n }); }
  get busy(): boolean { return this.cardTime > 0 || this.queue.length > 0; }

  update(dt: number, s: { crosshair: boolean; ok: boolean; label: string; gliding: boolean; flying: boolean; visible: boolean }): void {
    this.cross.classList.toggle('show', s.crosshair && s.visible);
    this.cross.classList.toggle('ok', s.ok);
    if (this.crossLabel.textContent !== s.label) this.crossLabel.textContent = s.label;
    this.crossLabel.classList.toggle('show', s.crosshair && s.visible && !!s.label);
    this.slots.get('glider')!.classList.toggle('on', s.gliding);
    this.slots.get('jetpack')!.classList.toggle('on', s.flying);
    if (this.cardTime > 0) {
      this.cardTime -= dt;
      if (this.cardTime <= 0.3) this.card.classList.remove('show');
    } else if (this.queue.length) {
      const { id, n } = this.queue.shift()!, def = ITEMS[id], how = (this.actions.touch() && def.howTouch) || def.how;
      this.card.innerHTML = `<div class="found-icon">${icon(id)}</div><div><div class="found-kicker">${def.kind === 'wear' ? '新饰品' : '发现了'}</div>
        <div class="found-name">${def.name}${n > 1 ? `<span>× ${n}</span>` : ''}</div><div class="found-blurb">${def.blurb}</div>${how ? `<div class="found-how">${how}</div>` : def.kind === 'wear' ? `<div class="found-how">已经戴上了。${this.actions.touch() ? '点右上角的齿轮' : '按 Tab 打开手册'}，在“背包”里可以换下来。</div>` : ''}</div>`;
      this.card.classList.add('show');
      this.cardTime = def.kind === 'coin' ? 2.2 : how ? 6.5 : 4.5;
    }
  }

  // ---------------------------------------------------------------- bag page of the menu
  buildBag(container: HTMLElement): void { this.bagHost = container; this.renderBag(); }

  private renderBag(): void {
    const host = this.bagHost;
    if (!host || !host.isConnected) return;
    const inv = this.inventory, keep = host.scrollTop;
    const root = el('div', 'bag');
    const chests = this.actions.chests(), opened = chests.filter((c) => c.opened).length;
    const top = el('div', 'bag-top');
    top.innerHTML = `<div class="bag-stat"><b>${opened} / ${chests.length}</b><span>已打开的宝箱</span></div><div class="bag-stat"><b>${inv.count('coin')}</b><span>金币</span></div>`;
    root.append(top);

    const item = (id: ItemId, control?: HTMLElement) => {
      const def = ITEMS[id], known = inv.known(id);
      const r = el('div', 'bag-item' + (known ? '' : ' locked'));
      const text = el('div', 'bag-text');
      const name = el('div', 'bag-name', known ? def.name : '？？？');
      if (known && id === 'piton') name.append(el('em', '', `× ${inv.count(id)}`));
      if (known && def.key && !this.actions.touch()) name.append(el('span', 'key', def.key));
      text.append(name, el('div', 'bag-desc', known ? ((this.actions.touch() && def.howTouch) || def.how || def.blurb) : '还没找到。岛上的某个宝箱里有它。'));
      const ic = el('div', 'bag-icon');
      ic.innerHTML = icon(id);
      r.append(ic, text);
      if (control && known) r.append(control);
      return r;
    };

    root.append(el('div', 'bag-heading', '道具'));
    const jet = el('button', 'switch' + (inv.freeFlight ? ' on' : ''));
    jet.type = 'button'; jet.setAttribute('role', 'switch'); jet.setAttribute('aria-checked', String(inv.freeFlight)); jet.setAttribute('aria-label', '飞行模式');
    jet.addEventListener('click', () => inv.setFreeFlight(!inv.freeFlight));
    row(root, '飞行模式', `不用找宝箱，直接背上喷气背包。回到游戏后${this.actions.touch() ? '点「飞行」' : '按 J '}起飞。`).append(jet);
    for (const id of ['ropegun', 'piton', 'glider', 'jetpack', 'gloves', 'map'] as ItemId[]) root.append(item(id));

    root.append(el('div', 'bag-heading', '饰品'));
    for (const id of WEARABLES) {
      const on = inv.isWorn(id);
      const b = el('button', 'switch' + (on ? ' on' : ''));
      b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-label', `戴上${ITEMS[id].name}`);
      b.addEventListener('click', () => inv.wear(id, !on));
      root.append(item(id, b));
    }

    root.append(el('div', 'bag-heading', '宝箱'));
    const places = el('div', 'bag-places');
    for (const c of chests) places.append(el('div', 'bag-place' + (c.opened ? ' done' : ''), c.opened || inv.has('map') ? c.place : '？？？'));
    root.append(places);
    const reset = el('button', 'menu-button', '重新开始寻宝');
    reset.type = 'button';
    let armed = false;
    reset.addEventListener('click', () => {
      if (!armed) { armed = true; reset.textContent = '再点一次确认'; return; }
      this.actions.reset();
    });
    row(root, '从头再来', '清空背包，所有宝箱重新合上，岩壁上的岩钉也会消失。').append(reset);
    host.replaceChildren(root);
    host.scrollTop = keep;
  }
}
