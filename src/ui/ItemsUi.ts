import './items.css';
import { HOTBAR, ITEMS, KEEPSAKES, RELICS, TRADED, WEARABLES, icon, type ItemId, type WearSlot } from '../game/items/defs';
import type { Inventory } from '../game/items/Inventory';
import { callIt, ROOM, type Fish, type Pantry } from '../game/Pantry';
import { FIRE_MAX } from '../game/play/fishes';
import { fishPicture } from '../game/Roast';
import { button, group, row, toggle } from './Menu';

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
  /** what was brought up from the sea: pearls and shells */
  sea: () => { pearls: number; shells: number };
  /** the parrot, the dog and the cat: do they come along? */
  along(id: Companion): boolean;
  setAlong(id: Companion, on: boolean): void;
  reset(): void;
  /** eat something out of the bag: the handbook closes for it */
  eat(what: 'coconut' | 'banana' | Fish): void;
}

export type Companion = 'parrot' | 'dog' | 'cat';
const COMPANIONS: [Companion, string, string, string][] = [
  ['parrot', '金刚鹦鹉', '站在你肩上，你飞它也飞。', '回林子里去了'],
  ['dog', '小柴', '跟着你跑，会背着喷气背包飞，也会刨水。', '在月牙湾的家里'],
  ['cat', '小猫', '跟着你走，也会飞。怕水，下水要坐小黄鸭。', '在月牙湾的家里'],
];

/** On-screen side of the items: hotbar, crosshair, the card shown when something is found, and the bag page. */
export class ItemsUi {
  private bar: HTMLElement;
  private slots = new Map<ItemId, HTMLElement>();
  private cross: HTMLElement; private dot: HTMLElement; private crossLabel: HTMLElement;
  private card: HTMLElement;
  private queue: { id: ItemId; n: number }[] = [];
  private cardTime = 0;
  private known = new Set<ItemId>();
  private bagHost: HTMLElement | null = null;
  /** The item whose card is shown at the bottom of the bag page. */
  private picked: ItemId | null = null;
  /** or the food whose card it is */
  private food: 'coconut' | 'banana' | Fish | null = null;

  constructor(private inventory: Inventory, private actions: BagActions, private pantry: Pantry) {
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
    this.dot = el('div', 'eye-dot');
    this.crossLabel = el('div', 'crosshair-label');
    this.card = el('div', 'found');
    this.card.setAttribute('role', 'status');
    hud.append(this.dot, this.cross, this.crossLabel, this.bar, this.card);
    for (const id of HOTBAR) if (inventory.known(id)) this.known.add(id);
    inventory.onChange(() => { this.sync(); this.renderBag(); });
    pantry.onChange(() => this.renderBag());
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

  update(dt: number, s: { crosshair: boolean; ok: boolean; label: string; gliding: boolean; flying: boolean; lantern: boolean; umbrella: boolean; visible: boolean; dot: boolean }): void {
    this.dot.classList.toggle('show', s.dot && s.visible && !s.crosshair);
    this.cross.classList.toggle('show', s.crosshair && s.visible);
    this.cross.classList.toggle('ok', s.ok);
    if (this.crossLabel.textContent !== s.label) this.crossLabel.textContent = s.label;
    this.crossLabel.classList.toggle('show', s.crosshair && s.visible && !!s.label);
    this.slots.get('glider')!.classList.toggle('on', s.gliding);
    this.slots.get('jetpack')!.classList.toggle('on', s.flying);
    this.slots.get('lantern')!.classList.toggle('on', s.lantern);
    this.slots.get('umbrella')!.classList.toggle('on', s.umbrella);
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
    if (!host || !host.isConnected || host.dataset.page !== 'bag') return;
    const inv = this.inventory, keep = host.scrollTop, touch = this.actions.touch();
    const root = el('div', 'bag');
    const chests = this.actions.chests(), opened = chests.filter((c) => c.opened).length;

    // ---- how the treasure hunt is going
    const top = el('div', 'bag-top');
    top.innerHTML = `<div class="bag-stat chests"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.5V8a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4v2.5z" fill="#c98a3c"/><path d="M3.5 10.5h17V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" fill="#a86a2c"/><path d="M3.5 10.5h17" stroke="#f2c84b" stroke-width="1.6"/><rect x="10.2" y="8.8" width="3.6" height="4.6" rx="1" fill="#f2c84b"/></svg>
      <span>宝箱</span><b>${opened}</b><i>/ ${chests.length}</i><div class="bag-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${chests.length}" aria-valuenow="${opened}" aria-label="已打开的宝箱"><div style="width:${chests.length ? (opened / chests.length) * 100 : 0}%"></div></div></div>
      <div class="bag-stat coins">${icon('coin', 24)}<span>老钱币</span><b>${inv.count('coin')}</b></div>`;
    root.append(top);

    const tools: ItemId[] = ['ropegun', 'piton', 'glider', 'jetpack', 'lantern', 'umbrella', 'gloves', 'fins', 'map'];
    if (!this.picked) this.picked = [...tools, ...WEARABLES, ...KEEPSAKES, ...RELICS].find((id) => inv.known(id)) ?? tools[0];
    const tile = (id: ItemId) => {
      const def = ITEMS[id], known = inv.known(id), worn = known && def.kind === 'wear' && inv.isWorn(id), on = this.picked === id && !this.food;
      const b = el('button', 'bag-tile' + (known ? '' : ' locked') + (worn ? ' worn' : '') + (on ? ' on' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', known ? def.name + (worn ? '，戴着' : '') : '还没找到的东西');
      const ic = el('span', 'bag-icon');
      ic.innerHTML = icon(id);
      b.append(ic, el('span', 'bag-tile-name', known ? def.name : '？？？'));
      if (known && id === 'piton') b.append(el('span', 'bag-count', `×${inv.count(id)}`));
      if (known && def.key && !touch) b.append(el('span', 'key small', def.key));
      b.addEventListener('click', () => {
        // a second tap on a decoration puts it on or takes it off
        if (on && known && def.kind === 'wear') inv.wear(id, !worn);
        else { this.picked = id; this.food = null; this.renderBag(); }
      });
      return b;
    };
    const grid = (parent: HTMLElement, ids: ItemId[]) => {
      const g = el('div', 'bag-grid');
      for (const id of ids) g.append(tile(id));
      for (let i = ids.length; i % COLS; i++) g.append(el('div', 'bag-tile blank'));     // the rest of the shelf
      parent.append(g);
    };

    const toolBox = group(root, '道具', `找到 ${tools.filter((id) => inv.known(id)).length} / ${tools.length}`);
    grid(toolBox, tools);

    this.foodShelf(root, touch);

    const palBox = group(root, '伙伴', '选谁跟着你');
    for (const [id, name, with_, home] of COMPANIONS) {
      const on = this.actions.along(id), slot = row(palBox, name, on ? with_ : home), r = slot.parentElement!, pic = el('img', 'bag-pal' + (on ? '' : ' away'));
      pic.src = `${import.meta.env.BASE_URL}icons/items/${id}.webp`; pic.alt = ''; pic.draggable = false;
      r.classList.add('pal'); r.prepend(pic);
      toggle(slot, on, (v) => { this.actions.setAlong(id, v); this.renderBag(); }, `${name}跟着我`);
    }

    const wearBox = group(root, '饰品', `找到 ${WEARABLES.filter((id) => inv.known(id)).length} / ${WEARABLES.length}`);
    grid(wearBox, WEARABLES);

    const landBox = group(root, '岛上收藏', `找到 ${KEEPSAKES.filter((id) => inv.known(id)).length} / ${KEEPSAKES.length}`);
    grid(landBox, KEEPSAKES);

    const catchOf = this.actions.sea();
    const seaBox = group(root, '海底收藏', `找到 ${RELICS.filter((id) => inv.known(id)).length} / ${RELICS.length} · 珍珠 ${catchOf.pearls} · 贝壳 ${catchOf.shells}`);
    grid(seaBox, RELICS);

    // ---- the picked item, pinned to the bottom of the page while the shelves scroll
    if (this.food) root.append(this.foodCard(this.food)); else {
      const id = this.picked, def = ITEMS[id], known = inv.known(id), worn = known && def.kind === 'wear' && inv.isWorn(id);
      const card = el('div', 'bag-detail' + (known ? '' : ' locked'));
      const ic = el('div', 'bag-detail-icon');
      ic.innerHTML = icon(id);
      const text = el('div', 'bag-detail-text');
      const name = el('div', 'bag-name', known ? def.name : '还没找到');
      if (known && id === 'piton') name.append(el('em', '', `× ${inv.count(id)}`));
      if (known && def.key && !touch) name.append(el('span', 'key', def.key));
      if (known && def.wear) name.append(el('span', 'bag-slot', SLOT[def.wear]));
      text.append(name);
      if (known) {
        text.append(el('div', 'bag-desc', def.blurb));
        const how = (touch && def.howTouch) || def.how;
        if (how) { text.append(el('div', 'bag-how', how)); card.classList.add('has-how'); }
      } else {
        text.append(el('div', 'bag-desc', TRADED.includes(id) ? '红帆的货郎船上有。带着老钱币去滩头找罗伯，或者敲敲岸边的铜钟叫船来。' : RELICS.includes(id) ? (id === 'seaPearl' ? '海神殿在月牙湾外的礁盘边上，点亮四块石碑就能见到它。' : '它躺在海底的某个宝箱里。潜得深一点，留意闪光的地方。') : `岛上的某个宝箱里有它。${inv.has('map') ? (touch ? '点小地图' : '按 M ') + '打开大地图，红色的叉就是还没打开的宝箱。' : '多往高处、岸边和小屋里找找。'}`));
      }
      card.append(ic, text);
      if (known && def.kind === 'wear') {
        const b = button(card, worn ? '取下' : '戴上', () => inv.wear(id, !worn));
        b.classList.toggle('worn', worn);
      }
      root.append(card);
    }

    // ---- where the chests are
    const log = group(root, '寻宝记录', inv.has('map') ? '' : '找到藏宝图，就能看到所有地点');
    const places = el('div', 'bag-places');
    for (const c of chests) places.append(el('div', 'bag-place' + (c.opened ? ' done' : ''), c.opened || inv.has('map') ? c.place : '？？？'));
    log.append(places);
    let armed = false;
    const reset = button(row(log, '从头再来', '清空背包，所有宝箱重新合上，岩壁上的岩钉也会消失。'), '重新开始寻宝', (b) => {
      if (!armed) { armed = true; b.textContent = '再点一次确认'; b.classList.add('armed'); return; }
      this.picked = null;
      this.actions.reset();
    });
    reset.classList.add('warn');
    host.replaceChildren(root);
    host.scrollTop = keep;
  }

  // ---------------------------------------------------------------- food: fruit, and every fish in the basket with its size
  private foodShelf(root: HTMLElement, touch: boolean): void {
    const p = this.pantry, box = group(root, '吃的和鱼篓', p.fish.length ? `鱼篓里 ${p.fish.length} / ${ROOM} 条` : '钓到的鱼可以放进鱼篓');
    if (this.food && (typeof this.food === 'string' ? !p[this.food] : !p.fish.includes(this.food))) this.food = null;
    const g = el('div', 'bag-grid');
    const tile = (what: 'coconut' | 'banana' | Fish, pic: string, name: string, badge: string, key = '') => {
      const on = this.food === what, b = el('button', 'bag-tile' + (on ? ' on' : '')), ic = el('span', 'bag-icon');
      b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', `${name}，${badge}`);
      ic.innerHTML = pic;
      b.append(ic, el('span', 'bag-tile-name', name), el('span', 'bag-count', badge));
      if (key && !touch) b.append(el('span', 'key small', key));
      b.addEventListener('click', () => { this.food = what; this.renderBag(); });
      g.append(b);
    };
    let n = 0;
    for (const [what, name, key] of [['coconut', '椰子', '1'], ['banana', '香蕉', '2']] as const) if (p[what]) { tile(what, picture(what), name, `×${p[what]}`, key); n++; }
    const order = [...p.fish].sort((a, b) => +!!b.cook - +!!a.cook || b.cm - a.cm);
    for (const f of order) { tile(f, fishPicture(f), callIt(f), `${f.cm}厘米`, f.cook && f === order[0] ? '5' : ''); n++; }
    for (; n === 0 || n % COLS; n++) g.append(el('div', 'bag-tile blank'));
    box.append(g);
  }

  private foodCard(what: 'coconut' | 'banana' | Fish): HTMLElement {
    const card = el('div', 'bag-detail'), ic = el('div', 'bag-detail-icon'), text = el('div', 'bag-detail-text'), fish = typeof what === 'string' ? null : what;
    ic.innerHTML = fish ? fishPicture(fish) : picture(what as string);
    const name = el('div', 'bag-name', fish ? callIt(fish) : what === 'coconut' ? '椰子' : '香蕉');
    name.append(el('em', '', fish ? `${fish.cm} 厘米` : `× ${this.pantry[what as 'coconut' | 'banana']}`));
    text.append(name, el('div', 'bag-desc', !fish ? (what === 'coconut' ? '敲开就能喝，也可以送人，或者喂山羊和小猪。' : '剥开就能吃。鹦鹉、小猪和海里的鱼都喜欢。')
      : fish.cook === 'burnt' ? '烤过头了，黑乎乎的。想吃也能吃，就是表情不太好看。' : fish.cook ? '热乎乎的烤鱼，自己吃或者送给岛上的人都行。'
        : fish.cm > FIRE_MAX ? '这么大一条，营地的火堆架不下。交给集市的阿贵烤，或者送给爱吃鱼的人。' : '到营地的火堆旁串起来烤，或者交给阿贵。陈伯、大鹏、福叔和小猫也爱吃鱼。'));
    card.append(ic, text);
    if (!fish || fish.cook) button(card, what === 'coconut' ? '喝掉' : '吃掉', () => this.actions.eat(what));
    else {
      let sure = false;
      button(card, '放走', (b) => { if (!sure) { sure = true; b.textContent = '真的放走？'; return; } this.food = null; this.pantry.take(fish); });
    }
    return card;
  }
}

const picture = (id: string): string => `<img src="${import.meta.env.BASE_URL}icons/items/${id}.webp" width="48" height="48" alt="" draggable="false">`;
/** Tiles on one shelf of the bag (items.css lays the grid out to match). */
const COLS = 6;
const SLOT: Record<WearSlot, string> = { head: '戴在头上', face: '戴在脸上', ear: '别在耳边', neck: '挂在脖子上', shoulder: '站在肩上' };
