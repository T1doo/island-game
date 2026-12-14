import type { Quality, Settings, SettingsData } from '../core/Settings';

type Build = (container: HTMLElement) => void;
type BoolKey = { [K in keyof SettingsData]: SettingsData[K] extends boolean ? K : never }[keyof SettingsData];
type NumKey = { [K in keyof SettingsData]: SettingsData[K] extends number ? K : never }[keyof SettingsData];

export interface MenuActions {
  resume(): void;
  respawn(): void;
  setHour(h: number): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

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

/** The pause / settings panel. Other systems add their own pages with `addTab`. */
export class Menu {
  readonly el: HTMLElement;
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  private tabsEl: HTMLElement;
  private bodyEl: HTMLElement;
  private tabs: { id: string; button: HTMLButtonElement; build: Build; onShow?: () => void; onHide?: () => void }[] = [];
  private current = '';

  constructor(private settings: Settings, private actions: MenuActions) {
    this.el = el('div', 'menu');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', '设置');
    const panel = el('div', 'menu-panel');
    const head = el('div', 'menu-head');
    head.append(el('div', 'menu-title', '海岛手册'));
    this.tabsEl = el('div', 'menu-tabs');
    this.tabsEl.setAttribute('role', 'tablist');
    head.append(this.tabsEl);
    this.bodyEl = el('div', 'menu-body');
    const foot = el('div', 'menu-foot');
    const resume = el('button', 'menu-primary', '继续游戏');
    resume.type = 'button';
    resume.addEventListener('click', () => this.actions.resume());
    foot.append(el('div', 'menu-foot-note', '按 Tab 或 Esc 也可以回到游戏'), resume);
    panel.append(head, this.bodyEl, foot);
    this.el.append(panel);
    this.el.addEventListener('mousedown', (e) => { if (e.target === this.el) this.actions.resume(); });
    document.body.append(this.el);

    this.addTab('play', '玩法', (c) => this.buildPlay(c));
    this.addTab('look', '画面', (c) => this.buildLook(c));
    this.addTab('keys', '操作', (c) => this.buildKeys(c));
  }

  /**
   * Add a page. `build` fills the page each time it is shown, so it always reflects the current state.
   * `onShow` / `onHide` run when the page becomes visible or is left (also when the menu closes).
   */
  addTab(id: string, title: string, build: Build, hooks: { onShow?: () => void; onHide?: () => void; before?: string } = {}): void {
    const button = el('button', 'menu-tab', title);
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.addEventListener('click', () => this.select(id));
    const at = hooks.before ? this.tabs.findIndex((t) => t.id === hooks.before) : -1;
    if (at >= 0) { this.tabsEl.insertBefore(button, this.tabs[at].button); this.tabs.splice(at, 0, { id, button, build, ...hooks }); }
    else { this.tabsEl.append(button); this.tabs.push({ id, button, build, ...hooks }); }
  }

  select(id: string): void {
    const next = this.tabs.find((t) => t.id === id) ?? this.tabs[0];
    const prev = this.tabs.find((t) => t.id === this.current);
    if (prev && prev !== next && this.isOpen) prev.onHide?.();
    this.current = next.id;
    for (const t of this.tabs) { t.button.classList.toggle('on', t === next); t.button.setAttribute('aria-selected', String(t === next)); }
    this.bodyEl.replaceChildren();
    next.build(this.bodyEl);
    if (this.isOpen && prev !== next) next.onShow?.();
  }

  open(tab?: string): void {
    if (this.isOpen) { if (tab) this.select(tab); return; }
    this.isOpen = true;
    this.el.classList.add('open');
    this.select(tab ?? (this.current || this.tabs[0].id));
    this.tabs.find((t) => t.id === this.current)?.onShow?.();
    this.onOpen();
  }

  close(): void {
    if (!this.isOpen) return;
    this.tabs.find((t) => t.id === this.current)?.onHide?.();
    this.isOpen = false;
    this.el.classList.remove('open');
    this.onClose();
  }

  // ---------------------------------------------------------------- built-in pages
  private toggle(parent: HTMLElement, key: BoolKey): void {
    const b = el('button', 'switch');
    b.type = 'button';
    b.setAttribute('role', 'switch');
    const sync = () => { b.classList.toggle('on', this.settings.data[key]); b.setAttribute('aria-checked', String(this.settings.data[key])); };
    b.addEventListener('click', () => { this.settings.set(key, !this.settings.data[key]); sync(); });
    sync();
    parent.append(b);
  }

  private slider(parent: HTMLElement, key: NumKey, min: number, max: number, step: number, show: (v: number) => string): void {
    const input = el('input');
    input.type = 'range'; input.min = String(min); input.max = String(max); input.step = String(step);
    input.value = String(this.settings.data[key]);
    const out = el('span', 'menu-value', show(this.settings.data[key]));
    input.addEventListener('input', () => { const v = Number(input.value); out.textContent = show(v); this.settings.set(key, v); });
    parent.append(input, out);
  }

  private buildPlay(c: HTMLElement): void {
    const d = this.settings.data;
    this.toggle(row(c, '自动攀爬', '走到岩壁上就自动抓住往上爬。关掉以后要按 E 才会抓住，否则会滑下来。'), 'autoClimb');
    segmented<number>(row(c, '一天有多长', '游戏里从日出到下一个日出要多少分钟。'), [[10, '10 分钟'], [20, '20 分钟'], [40, '40 分钟'], [0, '时间静止']], d.dayMinutes, (v) => this.settings.set('dayMinutes', v));
    const hours = row(c, '现在想看', '直接跳到一天里的某个时刻。');
    const g = el('div', 'seg plain');
    for (const [h, text] of [[6, '清晨'], [12, '正午'], [17.6, '黄昏'], [22, '星空']] as [number, string][]) {
      const b = el('button', '', text);
      b.type = 'button';
      b.addEventListener('click', () => this.actions.setHour(h));
      g.append(b);
    }
    hours.append(g);
    const back = el('button', 'menu-button', '回到出生点');
    back.type = 'button';
    back.addEventListener('click', () => this.actions.respawn());
    row(c, '卡住了？', '把小人送回月牙湾的沙滩。').append(back);
  }

  private buildLook(c: HTMLElement): void {
    const d = this.settings.data;
    segmented<Quality>(row(c, '画质', '“自动”会根据帧率自己调整清晰度和草木数量。'), [['auto', '自动'], ['low', '流畅'], ['medium', '均衡'], ['high', '精细']], d.quality, (v) => this.settings.set('quality', v));
    this.slider(row(c, '视野', '越大看到的范围越广。'), 'fov', 45, 80, 1, (v) => `${v}°`);
    this.toggle(row(c, '显示操作提示'), 'showHelp');
    this.toggle(row(c, '显示帧率'), 'showFps');
  }

  private buildKeys(c: HTMLElement): void {
    this.slider(row(c, '鼠标灵敏度'), 'sensitivity', 0.3, 2.5, 0.05, (v) => `${v.toFixed(2)}×`);
    this.toggle(row(c, '反转上下视角', '打开后，鼠标往前推是低头。'), 'invertY');
    const keys = el('div', 'menu-keys');
    const list: [string[], string][] = [
      [['W', 'A', 'S', 'D'], '移动'], [['Shift'], '奔跑 / 快游'], [['空格'], '跳跃 / 松手'], [['E'], '互动：开宝箱、爬树、摘果子'], [['1', '2'], '拿出绳索枪 / 岩钉'], [['F'], '使用手里的道具（或鼠标左键）'], [['G'], '空中打开滑翔伞'], [['J'], '喷气背包起飞 / 降落'],
      [['Z'], '坐下'], [['X'], '躺下'], [['V'], '挥手'], [['B'], '跳舞'], [['C'], '游泳时下潜'], [['M'], '大地图'], [['T'], '加快时间'], [['Tab'], '打开这个手册'],
    ];
    for (const [ks, text] of list) {
      const item = el('div', 'menu-key');
      for (const k of ks) item.append(el('span', k.length > 1 ? 'key wide' : 'key', k));
      item.append(el('span', '', text));
      keys.append(item);
    }
    c.append(keys);
  }
}
