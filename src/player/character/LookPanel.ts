import './look-panel.css';
import {
  BOTTOMS, CLOTH_COLORS, EYE_COLORS, HAIR_COLORS, HAIR_STYLES, HATS, OVERS, PATTERNS, PRESETS, SHOES, SKIN_TONES, TOPS, skirted,
  normalizeLook, saveLook, type BodyKind, type Look, type Option,
} from './looks';

/** What the panel needs from the game: the current look, and a way to change it. */
export interface LookTarget {
  look: Look;
  setLook(look: Partial<Look>): Promise<void>;
}

type Group = 'body' | 'hair' | 'top' | 'bottom' | 'extras';
const GROUPS: [Group, string][] = [['body', '身体'], ['hair', '头发'], ['top', '上衣'], ['bottom', '下装'], ['extras', '配饰']];
const EYE_SWATCH: Record<string, string> = { brown: '#6b4226', dark: '#2b1d16', hazel: '#a8752e', green: '#5c8a4a', blue: '#4f86c6', grey: '#8794a0' };
const BASE = import.meta.env.BASE_URL + 'models/characters/presets/';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
const same = (a: Look, b: Look) => (Object.keys(a) as (keyof Look)[]).every((k) => a[k] === b[k]);

/** The character page of the menu: ready-made islanders on top, every choice of body, hair and outfit below. */
export class LookPanel {
  private group: Group = 'body';
  private host: HTMLElement | null = null;

  constructor(private target: LookTarget) {}

  /** Fill the menu page. Called every time the page is shown. */
  build(container: HTMLElement): void {
    this.host = container;
    this.render();
  }

  private apply(change: Partial<Look>, redraw = true): void {
    const look = normalizeLook({ ...this.target.look, ...change });
    void this.target.setLook(look);
    saveLook(look);
    if (redraw) this.render();
  }

  private render(): void {
    const host = this.host;
    if (!host) return;
    const keep = host.scrollTop;
    const look = this.target.look;
    const root = el('div', 'look');

    // ---- ready-made islanders
    root.append(el('div', 'look-heading', '选一位岛民'));
    const cards = el('div', 'look-cards');
    cards.setAttribute('role', 'radiogroup');
    cards.setAttribute('aria-label', '岛民');
    for (const p of PRESETS) {
      const on = same(look, normalizeLook(p.look));
      const b = el('button', 'look-card' + (on ? ' on' : ''));
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(on));
      const img = el('img');
      img.src = `${BASE}${p.id}.webp`;
      img.alt = '';
      img.loading = 'lazy';
      b.title = p.blurb;
      b.append(img, el('div', 'look-card-name', p.name), el('div', 'look-card-blurb', p.blurb));
      b.addEventListener('click', () => this.apply(p.look));
      cards.append(b);
    }
    root.append(cards);

    // ---- make your own
    const head = el('div', 'look-heading');
    head.append(el('span', '', '自己搭配'));
    const dice = el('button', 'menu-button look-dice', '随机一套');
    dice.type = 'button';
    dice.addEventListener('click', () => this.apply(this.random(look.body)));
    head.append(dice);
    root.append(head);

    const tabs = el('div', 'seg look-groups');
    tabs.setAttribute('role', 'tablist');
    for (const [id, title] of GROUPS) {
      const b = el('button', id === this.group ? 'on' : '', title);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(id === this.group));
      b.addEventListener('click', () => { this.group = id; this.render(); });
      tabs.append(b);
    }
    root.append(tabs);

    const form = el('div', 'look-form');
    const forBody = (list: Option[]) => list.filter((o) => !o.bodies || o.bodies.includes(look.body));
    if (this.group === 'body') {
      this.choice(form, '体型', [{ id: 'male', label: '男生' }, { id: 'female', label: '女生' }], look.body, (v) => this.apply({ body: v as BodyKind }));
      this.swatches(form, '肤色', SKIN_TONES.map((t, i) => ({ value: String(i), color: `rgb(${t.color.join(',')})`, label: t.label })), String(look.skin), (v) => this.apply({ skin: Number(v) }));
      this.swatches(form, '眼睛', EYE_COLORS.map((e) => ({ value: e.id, color: EYE_SWATCH[e.id], label: e.label })), look.eyes, (v) => this.apply({ eyes: v }));
    } else if (this.group === 'hair') {
      this.choice(form, '发型', forBody(HAIR_STYLES), look.hair, (v) => this.apply({ hair: v }));
      if (look.hair !== 'none' || look.beard || look.moustache) this.colors(form, '发色', HAIR_COLORS, look.hairColor, (v) => this.apply({ hairColor: v }));
      if (look.body === 'male') this.choice(form, '胡子', [{ id: 'none', label: '不留' }, { id: 'moustache', label: '八字胡' }, { id: 'beard', label: '络腮胡' }], look.beard ? 'beard' : look.moustache ? 'moustache' : 'none', (v) => this.apply({ beard: v === 'beard', moustache: v === 'moustache' }));
    } else if (this.group === 'top') {
      this.choice(form, '款式', forBody(TOPS), look.top, (v) => this.apply({ top: v }));
      if (look.top !== 'none') {
        this.colors(form, '颜色', CLOTH_COLORS, look.topColor, (v) => this.apply({ topColor: v }));
        this.choice(form, '花纹', PATTERNS, look.topPattern, (v) => this.apply({ topPattern: v }));
        this.colors(form, look.topPattern === 'none' ? '滚边' : '花纹颜色', CLOTH_COLORS, look.topAccent, (v) => this.apply({ topAccent: v }));
      }
      if (!skirted(look)) this.choice(form, '外搭', forBody(OVERS), look.over, (v) => this.apply({ over: v }));
      if (look.over !== 'none') this.colors(form, '外搭颜色', CLOTH_COLORS, look.overColor, (v) => this.apply({ overColor: v }));
    } else if (this.group === 'bottom') {
      const dress = look.top === 'Top_Dress';
      if (dress) form.append(el('div', 'look-note', '现在穿的是连衣裙，下装会在换下连衣裙后显示'));
      this.choice(form, '款式', forBody(BOTTOMS), look.bottom, (v) => this.apply({ bottom: v }));
      if (look.bottom !== 'none') {
        this.colors(form, '颜色', CLOTH_COLORS, look.bottomColor, (v) => this.apply({ bottomColor: v }));
        this.choice(form, '花纹', PATTERNS, look.bottomPattern, (v) => this.apply({ bottomPattern: v }));
        this.colors(form, look.bottomPattern === 'none' ? '滚边' : '花纹颜色', CLOTH_COLORS, look.bottomAccent, (v) => this.apply({ bottomAccent: v }));
      }
      this.colors(form, '泳装颜色', CLOTH_COLORS, look.swimColor, (v) => this.apply({ swimColor: v }), '穿在最里面，下水、晒太阳时看得到');
    } else {
      this.choice(form, '帽子', HATS, look.hat, (v) => this.apply({ hat: v }));
      if (look.hat !== 'none') this.colors(form, look.hat === 'Hat_Straw' ? '帽带' : '帽子颜色', CLOTH_COLORS, look.hatColor, (v) => this.apply({ hatColor: v }));
      this.choice(form, '鞋子', SHOES, look.shoes, (v) => this.apply({ shoes: v }));
      if (look.shoes !== 'none') this.colors(form, '鞋带颜色', CLOTH_COLORS, look.shoesColor, (v) => this.apply({ shoesColor: v }));
      this.toggle(form, '墨镜', look.glasses, (v) => this.apply({ glasses: v }));
      this.toggle(form, '鬓边花', look.flower, (v) => this.apply({ flower: v }));
      if (look.flower) this.colors(form, '花的颜色', CLOTH_COLORS, look.flowerColor, (v) => this.apply({ flowerColor: v }));
    }
    root.append(form);
    host.replaceChildren(root);
    host.scrollTop = keep;
  }

  private field(parent: HTMLElement, label: string, note = ''): HTMLElement {
    const f = el('div', 'look-field');
    const l = el('div', 'look-label', label);
    const c = el('div', 'look-control');
    if (note) c.append(el('div', 'look-note', note));
    f.append(l, c);
    parent.append(f);
    return c;
  }

  private choice(parent: HTMLElement, label: string, options: Option[] | { id: string; label: string }[], current: string, onPick: (v: string) => void): void {
    const c = this.field(parent, label);
    const g = el('div', 'look-chips');
    g.setAttribute('role', 'radiogroup');
    g.setAttribute('aria-label', label);
    for (const o of options) {
      const b = el('button', 'look-chip' + (o.id === current ? ' on' : ''), o.label);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(o.id === current));
      b.addEventListener('click', () => onPick(o.id));
      g.append(b);
    }
    c.append(g);
  }

  private swatches(parent: HTMLElement, label: string, options: { value: string; color: string; label: string }[], current: string, onPick: (v: string) => void, note = ''): void {
    const c = this.field(parent, label, note);
    const g = el('div', 'look-swatches');
    g.setAttribute('role', 'radiogroup');
    g.setAttribute('aria-label', label);
    for (const o of options) {
      const b = el('button', 'look-swatch' + (o.value === current ? ' on' : ''));
      b.type = 'button';
      b.style.setProperty('--c', o.color);
      b.title = o.label;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-label', o.label);
      b.setAttribute('aria-checked', String(o.value === current));
      // colours change often and in a row: update in place so the row does not jump under the pointer
      b.addEventListener('click', () => {
        for (const s of g.children) { s.classList.remove('on'); s.setAttribute('aria-checked', 'false'); }
        b.classList.add('on'); b.setAttribute('aria-checked', 'true');
        onPick(o.value);
      });
      g.append(b);
    }
    c.append(g);
  }

  private colors(parent: HTMLElement, label: string, list: string[], current: string, onPick: (v: string) => void, note = ''): void {
    this.swatches(parent, label, list.map((c) => ({ value: c, color: c, label: c })), current, onPick, note);
  }

  private toggle(parent: HTMLElement, label: string, on: boolean, onPick: (v: boolean) => void): void {
    const c = this.field(parent, label);
    c.parentElement!.classList.add('inline');
    const b = el('button', 'switch' + (on ? ' on' : ''));
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-checked', String(on));
    b.addEventListener('click', () => onPick(!on));
    c.append(b);
  }

  /** A random but wearable outfit for the given body. */
  private random(body: BodyKind): Partial<Look> {
    const ok = (list: Option[]) => list.filter((o) => !o.bodies || o.bodies.includes(body));
    const main = pick(CLOTH_COLORS), second = pick(CLOTH_COLORS.filter((c) => c !== main));
    const light = ['#f6f1e7', '#e8d9bd'];
    const printed = Math.random() < 0.45;
    const top = pick(ok(TOPS).filter((o) => o.id !== 'none'));
    const hat = Math.random() < 0.45 ? pick(HATS.slice(1)).id : 'none';
    return {
      body, skin: Math.floor(Math.random() * SKIN_TONES.length), eyes: pick(EYE_COLORS).id,
      hair: pick(HAIR_STYLES.filter((h) => h.id !== 'none')).id, hairColor: pick(HAIR_COLORS.slice(0, 8)), beard: body === 'male' && Math.random() < 0.25, moustache: false,
      over: Math.random() < 0.12 ? 'Over_Vest' : 'none', overColor: pick(CLOTH_COLORS),
      top: top.id, topColor: printed ? pick(light) : main, topAccent: printed ? main : pick(light), topPattern: printed ? pick(PATTERNS.slice(1)).id : 'none',
      bottom: top.id === 'Suit_Swim' && Math.random() < 0.5 ? 'none' : pick(ok(BOTTOMS).filter((o) => o.id !== 'none')).id,
      bottomColor: printed ? main : second, bottomAccent: pick(light), bottomPattern: !printed && Math.random() < 0.4 ? pick(PATTERNS.slice(1)).id : 'none',
      swimColor: main, shoes: Math.random() < 0.7 ? 'Shoes_Sandals' : 'none', shoesColor: pick(['#8a5a3a', '#e8d9bd', '#22242b', main]),
      hat, hatColor: hat === 'Hat_Straw' ? main : pick(light), glasses: Math.random() < 0.25,
      flower: body === 'female' && hat === 'none' && Math.random() < 0.35, flowerColor: pick(['#e2574c', '#e8799a', '#f2c84b', '#f6f1e7']),
    };
  }
}
