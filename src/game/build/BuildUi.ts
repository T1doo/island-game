import './build.css';
import { ITEMS, PIECES, TABS, type Look, type Pick } from './catalog';
import { BLUEPRINTS } from './blueprints';

/** Every pick in the order of the sprite sheet public/ui/build.webp (tools/shots/build-icons.mjs draws it). */
export const ICONS: Pick[] = TABS.flatMap((t) => t.picks);
const COLUMNS = 6;

/** Where a picture lies on the sheet, as a background position. */
const cell = (i: number): string => `${(i % COLUMNS) * 100 / (COLUMNS - 1)}% ${Math.floor(i / COLUMNS) * 100 / (Math.ceil(ICONS.length / COLUMNS) - 1)}%`;
export const spriteAt = (kind: string): string => cell(ICONS.findIndex((p) => p.type === 'item' && p.kind === kind));

export const pickLabel = (p: Pick): string => (p.type === 'piece' ? PIECES[p.kind].label : p.type === 'item' ? ITEMS[p.kind].label : BLUEPRINTS.find((b) => b.id === p.id)!.label);

/** The builder's palette: tabs, the pieces of the open tab, the finish, and one line that says what is wrong. */
export class BuildUi {
  readonly el = document.createElement('div');
  onTab: (n: number) => void = () => {};
  onPick: (n: number) => void = () => {};
  onLook: (n: number) => void = () => {};
  private tabs: HTMLButtonElement[] = [];
  private strips: HTMLElement[] = [];
  private looksEl: HTMLElement;
  private sayEl: HTMLElement;
  private shown = '';
  private cells: { kind: string; el: HTMLElement }[] = [];
  private said = '';

  constructor(parent: HTMLElement) {
    this.el.className = 'builder';
    this.el.style.setProperty('--bd-icons', `url("${new URL(`${import.meta.env.BASE_URL}ui/build.webp`, document.baseURI).href}")`);
    this.el.innerHTML = '<div class="bd-say"></div><div class="bd-panel"><div class="bd-top"><div class="bd-tabs" role="tablist"></div><div class="bd-looks"></div></div><div class="bd-strips"></div></div>';
    this.sayEl = this.el.querySelector('.bd-say')!;
    this.looksEl = this.el.querySelector('.bd-looks')!;
    const tabs = this.el.querySelector('.bd-tabs')!, strips = this.el.querySelector('.bd-strips')!;
    let at = 0;
    TABS.forEach((t, n) => {
      const b = this.button('bd-tab', t.label, () => this.onTab(n));
      b.setAttribute('role', 'tab');
      this.tabs.push(b); tabs.append(b);
      const strip = document.createElement('div');
      strip.className = 'bd-strip';
      t.picks.forEach((p, k) => {
        const c = this.button('bd-pick', '', () => this.onPick(k)), i = at++;
        c.innerHTML = `<i style="background-position:${cell(i)}"></i><span>${pickLabel(p)}</span>`;
        strip.append(c);
        if (p.type === 'item') this.cells.push({ kind: p.kind, el: c });
      });
      this.strips.push(strip); strips.append(strip);
    });
    parent.append(this.el);
  }

  private button(cls: string, text: string, fn: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.textContent = text; b.tabIndex = -1;
    b.addEventListener('click', (e) => { e.preventDefault(); b.blur(); fn(); });
    return b;
  }

  show(on: boolean): void { this.el.classList.toggle('show', on); document.documentElement.classList.toggle('building', on); }

  /** Dim what cannot be used yet. */
  lock(shut: (kind: string) => boolean): void { for (const c of this.cells) c.el.classList.toggle('shut', shut(c.kind)); }

  /** Bring the palette up to date. Does nothing when it already is. */
  set(tab: number, pick: number, looks: Look[], look: number, pulling: boolean): void {
    const key = `${tab},${pick},${looks.length},${looks[0]?.name},${look},${pulling}`;
    if (key === this.shown) return;
    this.shown = key;
    this.el.classList.toggle('pulling', pulling);
    this.tabs.forEach((b, n) => { b.classList.toggle('on', n === tab); b.setAttribute('aria-selected', String(n === tab)); });
    this.strips.forEach((s, n) => {
      s.classList.toggle('on', n === tab);
      if (n === tab) [...s.children].forEach((c, k) => { c.classList.toggle('on', k === pick); if (k === pick) (c as HTMLElement).scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    });
    this.looksEl.replaceChildren();
    if (looks.length > 1) {
      looks.forEach((l, n) => {
        const b = this.button(`bd-look${n === look ? ' on' : ''}`, '', () => this.onLook(n));
        b.style.setProperty('--c', `#${l.c.toString(16).padStart(6, '0')}`);
        b.style.setProperty('--d', `#${(l.d ?? l.c).toString(16).padStart(6, '0')}`);
        b.setAttribute('aria-label', l.name);
        this.looksEl.append(b);
      });
      const name = document.createElement('span');
      name.textContent = looks[look]?.name ?? '';
      this.looksEl.append(name);
    }
  }

  /** Why the ghost is red ('' when it is not). */
  say(text: string): void {
    if (text === this.said) return;
    this.said = text;
    if (text) this.sayEl.textContent = text;
    this.sayEl.classList.toggle('show', !!text);
  }
}
