import type { Quality, Settings, SettingsData } from '../core/Settings';
import './menu.css';

type Build = (container: HTMLElement) => void;
type BoolKey = { [K in keyof SettingsData]: SettingsData[K] extends boolean ? K : never }[keyof SettingsData];
type NumKey = { [K in keyof SettingsData]: SettingsData[K] extends number ? K : never }[keyof SettingsData];

export interface MenuActions {
  resume(): void;
  respawn(): void;
  setHour(h: number): void;
  /** the sky: what it is like now, and a button for something else */
  weather: { now(): string; next(): string };
  /** Present on devices that can go full screen from a button. */
  fullscreen?: { isOn(): boolean; toggle(): void };
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// ---------------------------------------------------------------- building blocks for pages
// Every page of the handbook is made from these, so pages added elsewhere look like the built-in ones.

/**
 * A titled block of settings. Returns the container that rows go into.
 *   const g = group(page, '时间');  toggle(row(g, '自动攀爬', '说明'), on, onPick);
 */
export function group(parent: HTMLElement, title = '', note = ''): HTMLElement {
  const g = el('section', 'menu-group');
  if (title) {
    const h = el('div', 'menu-group-title', title);
    if (note) h.append(el('span', '', note));
    g.append(h);
  }
  const rows = el('div', 'menu-group-rows');
  g.append(rows);
  parent.append(g);
  return rows;
}

/** A labelled settings row. Returns the element the control goes into. */
export function row(parent: HTMLElement, label: string, note = ''): HTMLElement {
  const r = el('div', 'menu-row');
  const l = el('div', 'menu-label', label);
  if (note) l.append(el('div', 'menu-note', note));
  const c = el('div', 'menu-control');
  r.append(l, c);
  parent.append(r);
  return c;
}

/** A group of buttons where one is selected. */
export function segmented<T extends string | number>(parent: HTMLElement, options: [T, string][], current: T, onPick: (v: T) => void): void {
  const g = el('div', 'seg');
  g.setAttribute('role', 'radiogroup');
  for (const [value, text] of options) {
    const b = el('button', value === current ? 'on' : '', text);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(value === current));
    b.addEventListener('click', () => {
      for (const o of g.children) { o.classList.remove('on'); o.setAttribute('aria-checked', 'false'); }
      b.classList.add('on'); b.setAttribute('aria-checked', 'true');
      onPick(value);
    });
    g.append(b);
  }
  parent.append(g);
}

/** An on/off switch. `onPick` gets the new state; the switch flips by itself. */
export function toggle(parent: HTMLElement, on: boolean, onPick: (on: boolean) => void, label = ''): HTMLButtonElement {
  const b = el('button', 'switch' + (on ? ' on' : ''));
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-checked', String(on));
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', () => {
    const next = !b.classList.contains('on');
    b.classList.toggle('on', next); b.setAttribute('aria-checked', String(next));
    onPick(next);
  });
  parent.append(b);
  return b;
}

/** A slider with its value written beside it. Returns a function that moves it from outside. */
export function range(parent: HTMLElement, o: { min: number; max: number; step: number; value: number; show: (v: number) => string; onInput: (v: number) => void; onChange?: (v: number) => void; label?: string }): (v: number) => void {
  const input = el('input');
  input.type = 'range'; input.min = String(o.min); input.max = String(o.max); input.step = String(o.step);
  if (o.label) input.setAttribute('aria-label', o.label);
  const out = el('span', 'menu-value');
  const paint = (v: number) => { out.textContent = o.show(v); input.style.setProperty('--fill', `${((v - o.min) / (o.max - o.min)) * 100}%`); };
  const set = (v: number) => { if (Number(input.value) !== v) input.value = String(v); paint(v); };
  input.value = String(o.value); paint(o.value);
  input.addEventListener('input', () => { const v = Number(input.value); paint(v); o.onInput(v); });
  if (o.onChange) input.addEventListener('change', () => o.onChange!(Number(input.value)));
  parent.append(input, out);
  return set;
}

/** A plain button for one-off actions. */
export function button(parent: HTMLElement, text: string, onClick: (b: HTMLButtonElement) => void): HTMLButtonElement {
  const b = el('button', 'menu-button', text);
  b.type = 'button';
  b.addEventListener('click', () => onClick(b));
  parent.append(b);
  return b;
}

/**
 * A list of keys and what they do, two to a line: the action on the left, its keys on the right.
 * With `guide` each entry takes a whole line, the control first and a longer explanation after it.
 */
export function keyList(parent: HTMLElement, list: [string[], string][], guide = false): void {
  const keys = el('div', guide ? 'menu-keys guide' : 'menu-keys');
  for (const [ks, text] of list) {
    const item = el('div', 'menu-key');
    const caps = el('span', 'menu-key-caps');
    for (const k of ks) caps.append(el('span', k.length > 1 ? 'key wide' : 'key', k));
    item.append(el('span', 'menu-key-text', text), caps);
    keys.append(item);
  }
  parent.append(keys);
}

const svg = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
/** Pictures for the index tabs, by page id. A page added with its own `icon` uses that instead. */
const TAB_ICONS: Record<string, string> = {
  character: svg('<circle cx="12" cy="8" r="3.7"/><path d="M4.8 20.2c.6-4.2 3.5-6.4 7.2-6.4s6.6 2.2 7.2 6.4"/>'),
  bag: svg('<path d="M6.5 10.5a5.5 5.5 0 0 1 11 0V18a2.5 2.5 0 0 1-2.5 2.5H9A2.5 2.5 0 0 1 6.5 18z"/><path d="M9.5 5.6V5a2.5 2.5 0 0 1 5 0v.6"/><path d="M9.3 13h5.4v3.2H9.3z"/>'),
  play: svg('<circle cx="12" cy="12" r="8.6"/><path d="M15.7 8.3l-2.1 5.3-5.3 2.1 2.1-5.3z"/>'),
  look: svg('<circle cx="12" cy="8.5" r="3.3"/><path d="M12 2.3v1.2M5.6 8.5H4.4M19.6 8.5h-1.2M7.3 3.8l.9.9M16.7 3.8l-.9.9"/><path d="M3 16.2c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0M3 20.2c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0"/>'),
  sound: svg('<path d="M4 9.5h3.2l4.8-4v13l-4.8-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a7.8 7.8 0 0 1 0 11"/>'),
  keys: svg('<rect x="2.5" y="6" width="19" height="12" rx="2.6"/><path d="M6.2 10h.01M9.9 10h.01M13.6 10h.01M17.3 10h.01M7.5 14.2h9" stroke-width="2.1"/>'),
  touch: svg('<rect x="2.5" y="6" width="19" height="12" rx="3.2"/><circle cx="8" cy="12" r="2.2"/><path d="M14.8 12h3.4M16.5 10.3v3.4"/>'),
  other: svg('<path d="M5 19c0-8.2 5.2-13.3 14-14-.8 9-6 14-14 14z"/><path d="M5 19l8.2-8.2"/>'),
};

export interface TabHooks {
  onShow?: () => void;
  onHide?: () => void;
  /** Put the page before the page with this id (within the same part of the index). */
  before?: string;
  /** Inner markup of a 24 x 24 line icon (stroke = currentColor), or a whole <svg>. */
  icon?: string;
  /** Which part of the index the page belongs to: 'me' (the traveller: looks, bag…) or 'settings' (default). */
  group?: 'me' | 'settings';
}
interface Tab extends TabHooks { id: string; group: 'me' | 'settings'; button: HTMLButtonElement; build: Build }

/**
 * The pause panel: a handbook that slides in from the right, with an index of pages down its left edge.
 * Other systems add their own pages with `addTab` and build them from `group`, `row`, `toggle`, `segmented`, `range`…
 */
export class Menu {
  readonly el: HTMLElement;
  isOpen = false;
  /** True when the game is played with on-screen controls: pages describe those instead of keys. */
  touch = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  private panel: HTMLElement;
  private tabsEl: HTMLElement;
  private bodyEl: HTMLElement;
  private tabs: Tab[] = [];
  private current = '';

  constructor(private settings: Settings, private actions: MenuActions) {
    this.el = el('div', 'menu');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', '海岛手册');
    const panel = this.panel = el('div', 'menu-panel');
    const rail = el('nav', 'menu-rail');
    rail.append(el('div', 'menu-title', '海岛手册'));
    this.tabsEl = el('div', 'menu-tabs');
    this.tabsEl.setAttribute('role', 'tablist');
    this.tabsEl.setAttribute('aria-orientation', 'vertical');
    const shore = el('div', 'menu-shore');
    shore.innerHTML = `<svg viewBox="0 0 160 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30C28 12 56 44 92 26s52-8 68 2v92H0z" fill="#fff" fill-opacity=".16"/><path d="M0 44C28 26 56 58 92 40s52-8 68 2v78H0z" fill="#f6e7c1"/><path d="M0 44C28 26 56 58 92 40s52-8 68 2" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="3.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
    const resume = el('button', 'menu-primary', '继续游戏');
    resume.type = 'button';
    resume.addEventListener('click', () => this.actions.resume());
    const foot = el('div', 'menu-foot');
    foot.append(resume, el('div', 'menu-foot-note', 'Tab 或 Esc 也能回去'));
    rail.append(this.tabsEl, shore, foot);
    this.bodyEl = el('div', 'menu-body');
    this.bodyEl.setAttribute('role', 'tabpanel');
    const page = el('div', 'menu-page');
    page.append(this.bodyEl);
    panel.append(rail, page);
    this.el.append(panel);
    this.el.addEventListener('mousedown', (e) => { if (e.target === this.el) this.actions.resume(); });
    document.body.append(this.el);

    this.addTab('play', '玩法', (c) => this.buildPlay(c));
    this.addTab('look', '画面', (c) => this.buildLook(c));
    this.addTab('keys', '操作', (c) => this.buildKeys(c));
  }

  /** How many pixels of the right side of the screen the open handbook covers (0 when closed). */
  get cover(): number {
    if (!this.isOpen) return 0;
    return Math.max(0, window.innerWidth - this.panel.getBoundingClientRect().left);
  }

  /**
   * Add a page. `build` fills the page each time it is shown, so it always reflects the current state.
   * `onShow` / `onHide` run when the page becomes visible or is left (also when the menu closes).
   */
  addTab(id: string, title: string, build: Build, hooks: TabHooks = {}): void {
    const group = hooks.group ?? 'settings';
    const button = el('button', `menu-tab in-${group}`);
    button.type = 'button';
    button.dataset.id = id;
    button.setAttribute('role', 'tab');
    const picture = hooks.icon ? (hooks.icon.trimStart().startsWith('<svg') ? hooks.icon : svg(hooks.icon)) : (id === 'keys' && this.touchLike() ? TAB_ICONS.touch : TAB_ICONS[id] ?? TAB_ICONS.other);
    const ic = el('span', 'menu-tab-icon');
    ic.innerHTML = picture;
    button.append(ic, el('span', 'menu-tab-text', title));
    button.addEventListener('click', () => this.select(id));
    const tab: Tab = { ...hooks, id, group, button, build };
    // 'me' pages come first, then the settings; `before` works inside each part
    let at = hooks.before ? this.tabs.findIndex((t) => t.id === hooks.before && t.group === group) : -1;
    if (at < 0) { at = group === 'me' ? this.tabs.findIndex((t) => t.group === 'settings') : -1; }
    if (at >= 0) { this.tabsEl.insertBefore(button, this.tabs[at].button); this.tabs.splice(at, 0, tab); }
    else { this.tabsEl.append(button); this.tabs.push(tab); }
  }

  private touchLike(): boolean { return this.touch || document.documentElement.classList.contains('touch'); }

  select(id: string): void {
    const next = this.tabs.find((t) => t.id === id) ?? this.tabs[0];
    const prev = this.tabs.find((t) => t.id === this.current);
    if (prev && prev !== next && this.isOpen) prev.onHide?.();
    this.current = next.id;
    for (const t of this.tabs) { t.button.classList.toggle('on', t === next); t.button.setAttribute('aria-selected', String(t === next)); }
    next.button.scrollIntoView?.({ block: 'nearest' });      // a long index on a small phone scrolls
    this.bodyEl.replaceChildren();
    this.bodyEl.dataset.page = next.id;
    this.bodyEl.setAttribute('aria-label', next.button.textContent ?? '');
    this.bodyEl.scrollTop = 0;
    next.build(this.bodyEl);
    if (prev !== next) { this.bodyEl.classList.remove('turn'); void this.bodyEl.offsetWidth; this.bodyEl.classList.add('turn'); }
    if (this.isOpen && prev !== next) next.onShow?.();
  }

  open(tab?: string): void {
    if (this.isOpen) { if (tab) this.select(tab); return; }
    this.isOpen = true;
    this.el.classList.add('open');
    document.documentElement.classList.add('handbook');
    this.select(tab ?? (this.current || this.tabs[0].id));
    this.tabs.find((t) => t.id === this.current)?.onShow?.();
    this.onOpen();
  }

  close(): void {
    if (!this.isOpen) return;
    this.tabs.find((t) => t.id === this.current)?.onHide?.();
    this.isOpen = false;
    this.el.classList.remove('open');
    document.documentElement.classList.remove('handbook');
    this.onClose();
  }

  // ---------------------------------------------------------------- built-in pages
  private toggle(parent: HTMLElement, key: BoolKey, label = ''): void {
    toggle(parent, this.settings.data[key], (on) => this.settings.set(key, on), label);
  }

  private slider(parent: HTMLElement, key: NumKey, min: number, max: number, step: number, show: (v: number) => string, label = ''): void {
    range(parent, { min, max, step, value: this.settings.data[key], show, label, onInput: (v) => this.settings.set(key, v) });
  }

  private fullscreenRow(parent: HTMLElement): void {
    const fs = this.actions.fullscreen;
    if (fs) {
      const name = () => (fs.isOn() ? '退出全屏' : '进入全屏');
      const note = this.touch ? '占满整个屏幕，并自动转成横屏。' : '按 F11 也可以。全屏后浏览器的快捷键（Ctrl+W、Ctrl+T 这类）都归游戏，不会误关网页；长按 Esc 退出。';
      button(row(parent, '全屏', note), name(), (b) => { fs.toggle(); setTimeout(() => { b.textContent = name(); }, 400); });
    } else if (this.touch) {
      row(parent, '想要全屏？', '用 Safari 打开，点“分享”再选“添加到主屏幕”，以后从桌面图标进来就是全屏。');
    }
  }

  private buildPlay(c: HTMLElement): void {
    const d = this.settings.data;
    const climb = group(c, '攀爬');
    this.toggle(row(climb, '自动攀爬', `走到岩壁上就自动抓住往上爬。关掉以后要${this.touch ? '点互动键' : '按 E '}才会抓住，否则会滑下来。`), 'autoClimb', '自动攀爬');

    const time = group(c, '时间');
    segmented<number>(row(time, '一天有多长', '从日出到下一个日出，要过多少分钟。'), [[10, '10 分钟'], [20, '20 分钟'], [40, '40 分钟'], [0, '静止']], d.dayMinutes, (v) => this.settings.set('dayMinutes', v));
    const hours = row(time, '现在想看', '直接跳到一天里的某个时刻。');
    hours.parentElement!.classList.add('stack');
    const g = el('div', 'sky-picks');
    for (const [h, text, cls] of [[6, '清晨', 'dawn'], [12, '正午', 'noon'], [17.6, '黄昏', 'dusk'], [20.7, '星空', 'night']] as [number, string, string][]) {
      const b = el('button', `sky-pick ${cls}`, text);
      b.type = 'button';
      b.addEventListener('click', () => this.actions.setHour(h));
      g.append(b);
    }
    hours.append(g);

    const sky = group(c, '天气');
    segmented<SettingsData['weather']>(row(sky, '岛上的天气', '“自动”大多是晴天，偶尔下一场两三分钟的雨，傍晚多半会放晴。'), [['auto', '自动'], ['clear', '总是晴天']], d.weather, (v) => this.settings.set('weather', v));
    const now = (k: string) => `现在：${k}。换了以后天色慢慢变，过几分钟再接着自动。`;
    const other = row(sky, '想看点别的', now(this.actions.weather.now()));
    button(other, '换个天气', () => { const k = this.actions.weather.next(), note = other.parentElement!.querySelector('.menu-note, small, p'); if (note) note.textContent = now(k); });

    const help = group(c, '遇到麻烦');
    button(row(help, '卡住了？', '把小人送回月牙湾的沙滩。'), '回到出生点', () => this.actions.respawn());
  }

  private buildLook(c: HTMLElement): void {
    const d = this.settings.data;
    const picture = group(c, '画面');
    segmented<Quality>(row(picture, '画质', '“自动”会根据帧率自己调整阴影、草木和清晰度。'), [['auto', '自动'], ['low', '流畅'], ['medium', '均衡'], ['high', '精细']], d.quality, (v) => this.settings.set('quality', v));
    this.fullscreenRow(picture);

    const view = group(c, '视角');
    segmented<SettingsData['view']>(row(view, '从哪里看', this.touch ? '第一人称是从小人的眼睛往外看。屏幕右上角的眼睛按钮随时能换，两指一直放大也会进去。' : '第一人称是从小人的眼睛往外看。游戏里按 P 随时能换，滚轮一直拉近也会进去。'), [['third', '第三人称'], ['first', '第一人称']], d.view, (v) => this.settings.set('view', v));
    this.slider(row(view, '第三人称视野', '越大看到的范围越广。'), 'fov', 45, 80, 1, (v) => `${v}°`, '第三人称视野');
    this.slider(row(view, '第一人称视野', '觉得头晕就调大一些。'), 'fovFirst', 50, 90, 1, (v) => `${v}°`, '第一人称视野');
    this.toggle(row(view, '走路时画面起伏', '第一人称里跟着脚步轻轻晃动，容易晕可以关掉。'), 'headMotion', '走路时画面起伏');

    const hud = group(c, '屏幕上的信息');
    if (!this.touch) this.toggle(row(hud, '操作提示', '左下角的按键说明，游戏里按 H 也能开关。'), 'showHelp', '操作提示');
    this.toggle(row(hud, '帧率', '在角落显示每秒画多少帧。'), 'showFps', '帧率');
  }

  private buildKeys(c: HTMLElement): void {
    const view = group(c, '视角');
    if (this.touch) {
      this.slider(row(view, '灵敏度', '手指滑动屏幕时镜头转得多快。'), 'sensitivity', 0.3, 2.5, 0.05, (v) => `${v.toFixed(2)}×`, '视角灵敏度');
      this.toggle(row(view, '反转上下', '打开后，手指往上滑是低头。'), 'invertY', '反转上下视角');
      keyList(group(c, '手势'), [
        [['摇杆'], '左手拇指：推一点慢走，推到底正常走'], [['滑动'], '右边屏幕滑动：转动视角'], [['捏合'], '两根手指捏合：镜头远近，一直放大就进入第一人称'],
      ], true);
      keyList(group(c, '按钮'), [
        [['跳'], '跳跃；攀爬时变成「上蹬」，旁边的「松手」可以放开；水里按住下潜'], [['跑'], '点一下开始奔跑，再点一下停'], [['互动'], '出现时点它：爬树、摘果子、坐下'],
        [['动作'], '打开动作轮盘，左右换页，点一下就做：打招呼、心情、运动、坐和躺；右边是喝椰子、吃香蕉、拿出乐器'], [['翻滚'], '奔跑时出现，点一下向前翻滚；蹲着走时变成「起身」'], [['眼睛'], '右上角的眼睛按钮：第一人称和第三人称来回切换'], [['地图'], '点右上角小地图放大或缩小'],
        [['骑马'], '摇杆轻推是走，推到底是小跑，点「跑」飞奔，点「跳」跳过障碍；动作轮盘右边的「吹哨叫马」能把马叫来'],
        [['相机'], '右上角眼睛下面的相机图标：摇杆走动、滑动转镜头、捏合远近、点画面对焦，红圆点拍照，照片自动贴进手账'],
        [['射门'], '足球馆里带球时按住蓄力，松开出脚，手指滑动微调方向；轻点是传球'],
      ], true);
      return;
    }
    this.slider(row(view, '鼠标灵敏度'), 'sensitivity', 0.3, 2.5, 0.05, (v) => `${v.toFixed(2)}×`, '鼠标灵敏度');
    this.toggle(row(view, '反转上下', '打开后，鼠标往前推是低头。'), 'invertY', '反转上下视角');
    keyList(group(c, '镜头'), [
      [['P'], '第一人称 / 第三人称'], [['滚轮'], '远近，拉到最近就是第一人称'],
    ]);
    // one block per kind of thing you do; add new keys to the block they belong to, and keep the wording short
    keyList(group(c, '走动'), [
      [['W', 'A', 'S', 'D'], '移动'], [['Shift'], '奔跑 / 快游'], [['空格'], '跳跃 / 攀爬时上蹬'], [['C'], '蹲下慢走，再按起身 / 奔跑时翻滚 / 攀爬松手 / 下潜'],
    ]);
    keyList(group(c, '互动和动作', '出现提示时按 E：开宝箱、爬树、摘果子、坐下'), [
      [['E'], '互动'], [['B'], '跳舞，再按换一种'], [['Z'], '坐下，再按换坐姿'], [['X'], '躺下，再按趴下'], [['V'], '打开动作轮盘，再按关上；移动鼠标选，点一下就做，滚轮换页'], [['1'], '喝椰汁'], [['2'], '吃香蕉'],
    ]);
    keyList(group(c, '道具'), [
      [['3'], '绳索枪'], [['4'], '岩钉'], [['F', '左键'], '使用手里的道具'], [['G'], '空中开滑翔伞'], [['J'], '喷气背包起降'], [['L'], '点亮 / 收起提灯'], [['U'], '撑开 / 收起油纸伞'], [['I'], '拿出乐器，再按换一件，再按收起'],
    ]);
    keyList(group(c, '开车、开船、开直升机', '走到旁边按 E 上去，停稳后再按 E 下来'), [
      [['W', 'S'], '油门 / 倒退'], [['A', 'D'], '转向'], [['Shift'], '加速'], [['空格'], '手刹 / 直升机上升'], [['C'], '直升机下降'], [['Q'], '喇叭 / 汽笛'], [['L'], '车灯'],
    ]);
    keyList(group(c, '骑马', '云坡牧场的马，走到旁边按 E 骑上去，停下来再按 E 下马'), [
      [['W'], '走和小跑'], [['Shift'], '飞奔'], [['S'], '慢下来 / 后退'], [['A', 'D'], '转弯'], [['空格'], '跳'], [['Y'], '吹口哨，上次骑的马会跑过来'],
    ]);
    keyList(group(c, '盖房子', '按 K 开始，再按 K 完成'), [
      [['F', '左键'], '放下构件'], [['Q', 'E'], '换一类构件'], [['滚轮'], '换构件'], [['R'], '旋转'], [['T'], '换颜色'], [['X'], '拆除'], [['Z'], '撤销'],
    ]);
    keyList(group(c, '足球馆', '走近足球就能带球，站到罚球点按 E 开始比赛'), [
      [['F', '左键'], '按住蓄力，松开射门'], [['F', '左键'], '轻点传球'],
    ]);
    keyList(group(c, '相机', '按 O 举起，画面里的人会看镜头；照片自动贴进手账'), [
      [['F', '回车'], '拍照'], [['左键'], '点画面对焦，拖动转镜头'], [['空格', 'C'], '镜头升降'], [['滚轮'], '远近'], [['Q', 'E'], '换滤镜'], [['R'], '换画幅'], [['X'], '自拍'], [['G'], '九宫格'],
    ]);
    keyList(group(c, '其他'), [
      [['M'], '大地图'], [['K'], '盖房子'], [['O'], '举起相机 / 收起'], [['T'], '加快时间'], [['N'], '静音'], [['H'], '操作提示'], [['Tab'], '打开这本手册'], [['F11'], '全屏'],
    ]);
  }
}
