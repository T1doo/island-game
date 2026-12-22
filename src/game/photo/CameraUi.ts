import './camera.css';
import { EMOTES } from '../../player/character/emotes';
import { FILTERS } from '../../render/Lens';
import type { Photo } from './Album';
import { FACES, SHAPES, type PhotoMode } from './PhotoMode';

const svg = (body: string, o = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${o}>${body}</svg>`;
const ICON = {
  frame: svg('<path d="M7 2.8v14.2h14.2M2.8 7H17v14.2"/>'),
  filter: svg('<circle cx="12" cy="8.6" r="5.4"/><circle cx="8.2" cy="15" r="5.4"/><circle cx="15.8" cy="15" r="5.4"/>'),
  blur: svg('<circle cx="12" cy="12" r="9"/><path d="M14.6 3.4 9.4 12M20.7 10H10.6M18 18.7 12.9 10M9.4 20.6l5.2-8.6M3.3 14h10.1M6 5.3 11.1 14"/>'),
  pose: svg('<circle cx="12" cy="4.9" r="2.3"/><path d="M4.6 5.2 9 9.4h6l4.4-4.2M9 9.4v5.2l-2.2 6.6M15 9.4v5.2l2.2 6.6M9.2 14.8h5.6"/>'),
  selfie: svg('<path d="M4 9.2A8.6 8.6 0 0 1 19 7.4M20 14.8A8.6 8.6 0 0 1 5 16.6"/><path d="M19.6 3.4v4.3h-4.3M4.4 20.6v-4.3h4.3"/><circle cx="9.8" cy="10.9" r=".6" fill="currentColor"/><circle cx="14.2" cy="10.9" r=".6" fill="currentColor"/><path d="M9.4 13.8c1.5 1.6 3.7 1.6 5.2 0"/>'),
  timer: svg('<circle cx="12" cy="13.4" r="7.6"/><path d="M12 9.4v4l2.6 1.9M9.6 2.8h4.8"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>', ' style="stroke-width:2.4"'),
  up: svg('<path d="M12 19V5M5.8 11.2 12 5l6.2 6.2"/>', ' style="stroke-width:2.4"'),
  down: svg('<path d="M12 5v14M5.8 12.8 12 19l6.2-6.2"/>', ' style="stroke-width:2.4"'),
  left: svg('<path d="M4.4 11.4a7.8 7.8 0 1 1 2.4 6.2"/><path d="M4 5.6v5.8h5.8"/>'),
  right: svg('<path d="M19.6 11.4a7.8 7.8 0 1 0-2.4 6.2"/><path d="M20 5.6v5.8h-5.8"/>'),
  album: svg('<rect x="3.4" y="5" width="17.2" height="14" rx="2.4"/><path d="M4 16.4l4.6-4.4 3.6 3.2 3-2.6 4.8 4"/><circle cx="15.6" cy="9.2" r="1.3"/>'),
};
const TOOLS = [['frame', '取景'], ['filter', '滤镜'], ['blur', '虚化'], ['pose', '动作']] as const;
/** the pictures of the action wheel, in the order they stand on its sheet; crouching and somersaults do not make a pose */
const POSES = EMOTES.flatMap((p, page) => p.items.map((e, i) => ({ ...e, page, i }))).filter((e) => e.clip !== 'crouch' && e.clip !== 'e_cartwheel');
const TIMES = [0, 3, 10];
const stop = (blur: number): string => { const f = 16 * Math.pow(1.4 / 16, blur); return f < 9.5 ? f.toFixed(1) : String(Math.round(f)); };

/**
 * What is round the picture while the camera is up: the frame with everything outside it darkened, the shutter, and the tools,
 * each with a tray of its own. On a computer they stand in a bar below, on a phone in a column on the right.
 */
export class CameraUi {
  wantsSamples = false;
  private root = document.createElement('div');
  private frameEl: HTMLElement; private read: Record<'mm' | 'f' | 'who', HTMLElement>; private tool = new Map<string, HTMLElement>();
  private trays = new Map<string, HTMLElement>(); private shown = '';
  private sayEl: HTMLElement; private countEl: HTMLElement; private ring: HTMLElement; private lastEl: HTMLElement; private bar: HTMLElement;
  private samples: HTMLImageElement[] = [];
  private tilt!: HTMLInputElement; private tiltOut!: HTMLElement; private soft!: HTMLInputElement; private softOut!: HTMLElement; private strong!: HTMLInputElement;
  private wait = 0; private sayFor = 0; private tick = 0; private again = 0; private text = '';
  private rect = { x: 0, y: 0, w: 1, h: 1 };

  constructor(private mode: PhotoMode, touch: () => boolean, hold: (code: string, down: boolean) => void) {
    const r = this.root;
    r.id = 'photo'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', '相机');
    r.innerHTML = `
      <div class="pc-frame"><i></i><i></i><i></i><i></i><div class="pc-grid"></div><div class="pc-read"><b></b><b></b><em></em></div><div class="pc-white"></div></div>
      <div class="pc-ring"></div><div class="pc-count"></div><div class="pc-say"></div>
      <div class="pc-keys"><span>拖动 <kbd>鼠标</kbd> 转镜头</span><span><kbd>W A S D</kbd> 走动</span><span><kbd>空格</kbd><kbd>C</kbd> 升降</span><span><kbd>滚轮</kbd> 远近</span><span>点画面对焦</span><span><kbd>Q</kbd><kbd>E</kbd> 换滤镜</span><span><kbd>F</kbd> 拍照</span><span><kbd>O</kbd> 收起</span></div>
      <div class="pc-lift"><button type="button" data-hold="Space" aria-label="镜头升高">${ICON.up}</button><button type="button" data-hold="KeyC" aria-label="镜头降低">${ICON.down}</button></div>
      <div class="pc-bar">
        <div class="pc-tools">${TOOLS.map(([id, name]) => `<button type="button" data-tool="${id}">${ICON[id]}<span>${name}</span></button>`).join('')}<button type="button" data-tool="selfie">${ICON.selfie}<span>自拍</span></button></div>
        <div class="pc-main"><button type="button" class="pc-timer" aria-label="定时拍照">${ICON.timer}<span></span></button><button type="button" class="pc-shutter" aria-label="拍照"><u></u></button><button type="button" class="pc-last" aria-label="看刚拍的照片">${ICON.album}</button></div>
        <button type="button" class="pc-close" aria-label="收起相机">${ICON.close}</button>
      </div>`;
    const $ = <T extends HTMLElement>(s: string) => r.querySelector<T>(s)!;
    this.frameEl = $('.pc-frame'); this.sayEl = $('.pc-say'); this.countEl = $('.pc-count'); this.ring = $('.pc-ring'); this.lastEl = $('.pc-last'); this.bar = $('.pc-bar');
    { const [mm, f] = r.querySelectorAll<HTMLElement>('.pc-read b'); this.read = { mm, f, who: $('.pc-read em') }; }
    this.tray_frame(); this.tray_filter(); this.tray_blur(); this.tray_pose();
    r.querySelectorAll<HTMLElement>('[data-tool]').forEach((b) => {
      const id = b.dataset.tool!;
      this.tool.set(id, b);
      b.addEventListener('click', () => { if (id === 'selfie') { this.tray(''); mode.setSelfie(!mode.selfie); } else this.tray(this.shown === id ? '' : id); });
    });
    $('.pc-shutter').addEventListener('click', () => mode.snap(TIMES[this.wait]));
    $('.pc-timer').addEventListener('click', () => { this.wait = (this.wait + 1) % TIMES.length; this.sync(); this.say(TIMES[this.wait] ? `按下快门后等 ${TIMES[this.wait]} 秒` : '按下快门就拍'); });
    $('.pc-close').addEventListener('click', () => mode.close());
    this.lastEl.addEventListener('click', () => mode.showLast());
    r.querySelectorAll<HTMLElement>('[data-hold]').forEach((b) => {
      const code = b.dataset.hold!, up = () => { b.classList.remove('down'); hold(code, false); };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('down'); hold(code, true); });
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    });
    // a button that keeps the keyboard would answer to the space bar
    r.addEventListener('click', () => (document.activeElement as HTMLElement | null)?.blur?.());
    r.addEventListener('change', () => (document.activeElement as HTMLElement | null)?.blur?.());
    r.addEventListener('contextmenu', (e) => e.preventDefault());
    this.fingers = touch;
    document.body.append(r);
  }
  private fingers: () => boolean;

  // ------------------------------------------------------------------------------------------ trays
  private newTray(id: string, title: string): HTMLElement {
    const t = document.createElement('div');
    t.className = `pc-tray pc-tray-${id}`; t.setAttribute('role', 'group'); t.setAttribute('aria-label', title);
    this.trays.set(id, t); this.bar.append(t);
    return t;
  }
  private slider(min: number, max: number, step: number, label: string, on: (v: number) => void): HTMLInputElement {
    const i = document.createElement('input');
    i.type = 'range'; i.min = `${min}`; i.max = `${max}`; i.step = `${step}`; i.setAttribute('aria-label', label);
    i.addEventListener('input', () => { this.fill(i); on(Number(i.value)); });
    return i;
  }
  private fill(i: HTMLInputElement): void { i.style.setProperty('--fill', `${((Number(i.value) - Number(i.min)) / (Number(i.max) - Number(i.min))) * 100}%`); }
  private line(label: string, ...parts: (HTMLElement | string)[]): HTMLElement {
    const d = document.createElement('div'), s = document.createElement('span');
    d.className = 'pc-line'; s.textContent = label; d.append(s, ...parts);
    return d;
  }
  private out(): HTMLElement { const o = document.createElement('output'); return o; }

  private tray_frame(): void {
    const t = this.newTray('frame', '取景'), shapes = document.createElement('div'), flags = document.createElement('div');
    shapes.className = 'pc-shapes';
    for (const s of SHAPES) {
      const b = document.createElement('button'), k = 22 / Math.max(1, s.ratio) ;
      b.type = 'button'; b.dataset.shape = s.id; b.innerHTML = `<i style="width:${Math.round(k * Math.max(1, s.ratio) * Math.min(1, s.ratio))}px;height:${Math.round(k)}px"></i><span>${s.name}</span>`;
      b.addEventListener('click', () => this.mode.set({ shape: s.id }));
      shapes.append(b);
    }
    flags.className = 'pc-chips';
    for (const [key, name] of [['shown', '小人入镜'], ['looks', '看镜头'], ['grid', '九宫格']] as const) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.flag = key; b.textContent = name;
      b.addEventListener('click', () => this.mode.set({ [key]: !this.mode[key] }));
      flags.append(b);
    }
    this.tiltOut = this.out();
    this.tilt = this.slider(-25, 25, 0.5, '倾斜', (v) => { const d = Math.abs(v) < 1.2 ? 0 : v; this.mode.roll = -d * Math.PI / 180; this.tiltOut.textContent = `${Math.round(d)}°`; });
    t.append(shapes, flags, this.line('倾斜', this.tilt, this.tiltOut));
  }

  private tray_filter(): void {
    const t = this.newTray('filter', '滤镜'), strip = document.createElement('div');
    strip.className = 'pc-strip';
    for (const f of FILTERS) {
      const b = document.createElement('button'), i = document.createElement('img');
      b.type = 'button'; b.dataset.filter = f.id; i.alt = ''; b.append(i, f.name);
      b.addEventListener('click', () => this.mode.set({ filter: f.id }));
      this.samples.push(i); strip.append(b);
    }
    this.strong = this.slider(0.2, 1, 0.05, '滤镜浓淡', (v) => { this.mode.strength = v; });
    t.append(strip, this.line('浓淡', this.strong));
    this.sideways(strip);
  }

  private tray_blur(): void {
    const t = this.newTray('blur', '虚化'), p = document.createElement('p');
    this.softOut = this.out();
    this.soft = this.slider(0, 1, 0.02, '背景虚化', (v) => { this.mode.blur = v; this.softOut.textContent = v ? `f/${stop(v)}` : '关'; });
    p.textContent = '点一下画面里的人或东西，就对着那里清楚。拉近镜头，背景会更柔。';
    t.append(this.line('虚化', this.soft, this.softOut), p);
  }

  private tray_pose(): void {
    const t = this.newTray('pose', '动作'), turn = document.createElement('div'), faces = document.createElement('div'), strip = document.createElement('div');
    turn.className = faces.className = 'pc-chips'; strip.className = 'pc-strip pc-poses';
    const chip = (to: HTMLElement, html: string, label: string, act: () => void): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button'; b.innerHTML = html; b.setAttribute('aria-label', label); b.addEventListener('click', act); to.append(b);
      return b;
    };
    chip(turn, '面向镜头', '面向镜头', () => this.mode.turnBody('lens'));
    chip(turn, ICON.left, '往左转', () => this.mode.turnBody(-0.4)).className = 'icon';
    chip(turn, ICON.right, '往右转', () => this.mode.turnBody(0.4)).className = 'icon';
    chip(turn, '站好', '站好', () => this.mode.pose(''));
    for (const f of FACES) chip(faces, f.name, `表情：${f.name}`, () => this.mode.set({ face: f.id })).dataset.face = f.id;
    for (const e of POSES) {
      const b = chip(strip, `<i style="background-position:${(e.i / 7) * 100}% ${(e.page / 3) * 100}%"></i>${e.clip === 'n_vee' ? '比耶' : e.name}`, e.name, () => this.mode.pose(e.clip));
      b.dataset.pose = e.clip;
      if (e.clip === 'n_vee') strip.prepend(b);
    }
    t.append(strip, this.line('转身', turn), this.line('表情', faces));
    this.sideways(strip);
  }
  /** The mouse wheel moves a strip sideways. */
  private sideways(el: HTMLElement): void { el.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { el.scrollLeft += e.deltaY; e.preventDefault(); } e.stopPropagation(); }, { passive: false }); }

  tray(id: string): void {
    if (id === this.shown) return;
    this.shown = id;
    for (const [k, t] of this.trays) t.classList.toggle('open', k === id);
    for (const [k, b] of this.tool) if (k !== 'selfie') { b.classList.toggle('on', k === id); b.setAttribute('aria-expanded', String(k === id)); }
    if (id === 'filter') { this.wantsSamples = true; this.again = 1.5; }
    this.sync();
  }

  /** Bring every control to what the camera is set to. */
  sync(): void {
    const m = this.mode, r = this.root;
    this.frameEl.classList.toggle('grid', m.grid);
    this.tool.get('selfie')!.classList.toggle('on', m.selfie); this.tool.get('selfie')!.setAttribute('aria-pressed', String(m.selfie));
    r.classList.toggle('selfie', m.selfie);
    for (const b of r.querySelectorAll<HTMLElement>('[data-shape]')) b.classList.toggle('on', b.dataset.shape === m.shape);
    for (const b of r.querySelectorAll<HTMLElement>('[data-flag]')) { const on = !!m[b.dataset.flag as 'grid']; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    for (const b of r.querySelectorAll<HTMLElement>('[data-filter]')) b.classList.toggle('on', b.dataset.filter === m.filter.id);
    for (const b of r.querySelectorAll<HTMLElement>('[data-face]')) b.classList.toggle('on', b.dataset.face === m.face);
    this.tilt.value = String(Math.round(-m.roll * 180 / Math.PI)); this.tiltOut.textContent = `${this.tilt.value}°`;
    this.soft.value = String(m.blur); this.softOut.textContent = m.blur ? `f/${stop(m.blur)}` : '关';
    this.strong.value = String(m.strength);
    for (const i of [this.tilt, this.soft, this.strong]) this.fill(i);
    const t = r.querySelector<HTMLElement>('.pc-timer')!;
    t.classList.toggle('on', this.wait > 0); t.querySelector('span')!.textContent = TIMES[this.wait] ? String(TIMES[this.wait]) : '';
  }

  // ------------------------------------------------------------------------------------------ up and down
  open(): void {
    this.root.classList.add('open');
    this.tray(''); this.sync();
    this.sayFor = 0; this.sayEl.classList.remove('on'); this.text = '';
    const last = this.mode.lastThumb();
    if (last) this.thumb(last); else this.lastEl.classList.remove('has');
  }
  close(): void { this.root.classList.remove('open'); this.tray(''); this.count(0); }

  /** How much of each side the controls take. */
  room(w: number, h: number): { l: number; r: number; t: number; b: number } {
    const side = this.fingers() || h < 560;
    this.root.classList.toggle('side', side); this.root.classList.toggle('fingers', this.fingers());
    const b = this.bar.getBoundingClientRect();
    return side ? { l: 12, r: Math.max(110, w - b.left + 10), t: 10, b: 10 } : { l: 20, r: 20, t: 44, b: Math.max(80, h - b.top + 14) };
  }
  frame(r: { x: number; y: number; w: number; h: number }): void {
    this.rect = r;
    const s = this.frameEl.style;
    s.left = `${r.x}px`; s.top = `${r.y}px`; s.width = `${r.w}px`; s.height = `${r.h}px`;
    this.root.style.setProperty('--fx', `${r.x + r.w / 2}px`); this.root.style.setProperty('--fy', `${r.y}px`); this.root.style.setProperty('--fw', `${r.w}px`); this.root.style.setProperty('--fh', `${r.h}px`);
  }

  // ------------------------------------------------------------------------------------------ while composing
  say(text: string): void { this.sayEl.textContent = text; this.sayEl.classList.add('on'); this.sayFor = 1.9; }
  count(n: number): void {
    this.countEl.textContent = n > 0 ? String(n) : '';
    this.countEl.classList.remove('on');
    if (n > 0) { void this.countEl.offsetWidth; this.countEl.classList.add('on'); }
    this.root.classList.toggle('waiting', n > 0);
  }

  update(dt: number, s: { mm: number; blur: number; focus: number; who: string }): void {
    if (this.sayFor > 0 && (this.sayFor -= dt) <= 0) this.sayEl.classList.remove('on');
    if (this.shown === 'filter' && (this.again -= dt) <= 0) { this.again = 1.5; this.wantsSamples = true; }
    if ((this.tick -= dt) > 0) return;
    this.tick = 0.12;
    const far = s.focus > 60 ? '远处' : s.focus < 10 ? `${s.focus.toFixed(1)} 米` : `${Math.round(s.focus)} 米`, text = `${Math.round(s.mm)}|${s.blur ? stop(s.blur) : ''}|${s.who}|${far}`;
    if (text === this.text) return;
    this.text = text;
    this.read.mm.textContent = `${Math.round(s.mm)} mm`;
    this.read.f.textContent = s.blur ? `f/${stop(s.blur)}` : ''; this.read.f.hidden = !s.blur;
    this.read.who.textContent = s.who ? `对焦：${s.who}` : `对焦：${far}`;
  }

  reticle(x: number, y: number): void {
    const r = this.ring;
    r.style.left = `${x}px`; r.style.top = `${y}px`;
    r.classList.remove('on'); void r.offsetWidth; r.classList.add('on');
  }
  fillSamples(urls: string[]): void { urls.forEach((u, i) => { this.samples[i].src = u; }); }

  // ------------------------------------------------------------------------------------------ taken
  private print: HTMLElement | null = null;
  /** The shutter: a blink, and the print that drops out. */
  flash(small: HTMLCanvasElement): void {
    const w = this.frameEl.querySelector('.pc-white')!, r = this.rect;
    w.classList.remove('on'); void (w as HTMLElement).offsetWidth; w.classList.add('on');
    this.print?.remove();
    const p = this.print = document.createElement('div');
    p.className = 'pc-print';
    p.append(small);
    p.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
    this.root.append(p);
    const to = this.lastEl.getBoundingClientRect(), k = Math.min(to.width / r.w, to.height / r.h), dx = to.left + to.width / 2 - (r.x + r.w / 2), dy = to.top + to.height / 2 - (r.y + r.h / 2);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const a = p.animate(calm ? [{ opacity: 1 }, { opacity: 0 }] : [
      { transform: 'none', opacity: 1, offset: 0 }, { transform: 'scale(0.86) rotate(-1.2deg)', opacity: 1, offset: 0.3, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: 'scale(0.86) rotate(-1.2deg)', opacity: 1, offset: 0.52, easing: 'cubic-bezier(.6,0,.2,1)' },
      { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0.9, offset: 1 }], { duration: calm ? 500 : 1050, fill: 'forwards' });
    a.onfinish = () => { p.remove(); if (this.print === p) this.print = null; };
  }
  taken(_p: Photo, url: string): void {
    const has = this.lastEl.classList.contains('has');
    setTimeout(() => this.thumb(url), has ? 850 : 700);
  }
  private thumb(url: string): void { this.lastEl.classList.add('has'); this.lastEl.style.backgroundImage = `url("${url}")`; }
}
