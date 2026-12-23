import { canShare, fileName, installer, save, saveWord, share, type Outcome } from '../../game/photo/save';
import { clockOf, dateOf, partOfDay, skyOf, type Album, type Photo } from '../../game/photo/Album';
import { host as outer, whileHere } from '../../app/host';
import { filterOf } from '../../render/Lens';
import { postcard, STYLES, type Style } from './postcard';

const svg = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const LEFT = svg('<path d="M14.8 5 8 12l6.8 7"/>'), RIGHT = svg('<path d="M9.2 5 16 12l-6.8 7"/>'), CLOSE = svg('<path d="M6 6l12 12M18 6 6 18"/>');

/**
 * A photo by itself, over everything else: what is known about it, a line to write on it, and the ways out of the game (a file, the
 * share sheet, a postcard made from it). While it is open the keyboard belongs to it.
 */
export class Viewer {
  isOpen = false;
  onClose: () => void = () => {};
  private root = document.createElement('div');
  private stage: HTMLElement; private side: HTMLElement; private picture: HTMLImageElement;
  private photo: Photo | null = null;
  private url = ''; private blob: Blob | null = null; private turn = 0;
  private style: Style = 'card'; private words = ''; private card: HTMLCanvasElement | null = null; private drawIn = 0;
  private mode: 'photo' | 'card' = 'photo';

  constructor(private album: Album, private host: { sound(name: 'page' | 'pop'): void }) {
    const r = this.root;
    r.id = 'photo-viewer'; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', '照片');
    r.innerHTML = `<div class="pv-stage"><button type="button" class="pv-go prev" aria-label="上一张">${LEFT}</button><img alt="" draggable="false"><button type="button" class="pv-go next" aria-label="下一张">${RIGHT}</button></div><aside class="pv-side"></aside><button type="button" class="pv-close" aria-label="关上">${CLOSE}</button>`;
    this.stage = r.querySelector('.pv-stage')!; this.side = r.querySelector('.pv-side')!; this.picture = r.querySelector('img')!;
    r.querySelector('.pv-close')!.addEventListener('click', () => this.close());
    r.querySelector('.prev')!.addEventListener('click', () => this.step(-1)); r.querySelector('.next')!.addEventListener('click', () => this.step(1));
    this.stage.addEventListener('click', (e) => { if (e.target === this.stage) this.close(); });
    window.addEventListener('keydown', (e) => { if (this.isOpen) this.key(e); }, true);
    // phones: the writing line stays above the on-screen keyboard
    const vv = outer.visualViewport;
    vv?.addEventListener('resize', () => r.style.setProperty('--keys', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`), { signal: whileHere });
    document.body.append(r);
  }

  private key(e: KeyboardEvent): void {
    e.stopPropagation();
    if (e.isComposing) return;
    const typing = /^(TEXTAREA|INPUT)$/.test((e.target as HTMLElement)?.tagName ?? '');
    if (e.code === 'Escape' || (!typing && e.code === 'Tab')) { e.preventDefault(); if (typing) (e.target as HTMLElement).blur(); else if (this.mode === 'card') this.toPhoto(); else this.close(); }
    else if (!typing && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); this.step(e.code === 'ArrowLeft' ? -1 : 1); }
  }

  /** `card`: straight to the postcard. */
  show(p: Photo, card = false): void {
    this.isOpen = true;
    this.root.classList.add('open'); document.documentElement.classList.add('viewing');
    this.mode = 'photo';
    void this.load(p).then(() => { if (card && this.isOpen && this.photo === p) this.toCard(); });
  }
  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false; this.turn++;
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.root.classList.remove('open'); document.documentElement.classList.remove('viewing');
    this.forget(); this.photo = null; this.card = null;
    this.onClose();
  }
  private forget(): void { if (this.url) URL.revokeObjectURL(this.url); this.url = ''; this.blob = null; }

  private step(by: number): void {
    if (this.mode === 'card' || !this.photo) return;
    const k = this.album.list.indexOf(this.photo) + by, p = this.album.list[k];
    if (p) { this.host.sound('page'); void this.load(p); }
  }

  private async load(p: Photo): Promise<void> {
    const mine = ++this.turn, k = this.album.list.indexOf(p);
    this.photo = p; this.words = p.note ?? '';
    this.root.querySelector<HTMLButtonElement>('.prev')!.hidden = k <= 0; this.root.querySelector<HTMLButtonElement>('.next')!.hidden = k < 0 || k >= this.album.list.length - 1;
    this.picture.src = this.album.thumb(p); this.picture.style.setProperty('--ratio', `${p.w / p.h}`);
    this.facts();
    const f = await this.album.file(p.id).catch(() => null);
    if (mine !== this.turn) return;
    this.forget();
    if (!f) return;
    this.blob = f; this.url = URL.createObjectURL(f);
    this.picture.src = this.url;
  }

  // ------------------------------------------------------------------------------------------ beside the photo
  private button(cls: string, text: string, act: (b: HTMLButtonElement) => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.textContent = text; b.addEventListener('click', () => act(b));
    return b;
  }
  private put(tag: string, cls: string, text: string): HTMLElement { const e = document.createElement(tag); e.className = cls; e.textContent = text; this.side.append(e); return e; }

  private pen(label: string, hint: string, value: string, on: (v: string) => void): void {
    const l = document.createElement('label'), t = document.createElement('textarea');
    l.className = 'pv-pen'; l.textContent = label;
    t.rows = 2; t.maxLength = 48; t.placeholder = hint; t.value = value; t.enterKeyHint = 'done';
    t.addEventListener('input', () => on(t.value));
    t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); t.blur(); } });
    l.append(t); this.side.append(l);
  }

  private facts(): void {
    const p = this.photo!, s = this.side;
    this.root.classList.remove('making'); this.picture.classList.remove('card');
    s.replaceChildren();
    this.put('h2', '', p.place);
    this.put('p', 'pv-when', `${[`${partOfDay(p.hour)} ${clockOf(p.hour)}`, skyOf(p), dateOf(p.at)].filter(Boolean).join(' · ')}`);
    const bits = [p.who.length ? `照片里有${p.who.slice(0, 4).map((w) => w.name).join('、')}${p.who.length > 4 ? `等 ${p.who.length} 位` : ''}` : '', p.filter !== 'none' ? `滤镜：${filterOf(p.filter).name}` : ''].filter(Boolean);
    if (bits.length) this.put('p', 'pv-who', bits.join('　'));
    this.pen('写一句', '想记住什么？', p.note ?? '', (v) => { this.words = v; void this.album.write(p.id, v.trim()).catch(() => {}); });
    const acts = document.createElement('div');
    acts.className = 'pv-acts';
    acts.append(this.button('pv-act main', '做成明信片', () => this.toCard()), this.button('pv-act', saveWord(), (b) => this.out(b, 'save')));
    if (canShare()) acts.append(this.button('pv-act', '发给朋友', (b) => this.out(b, 'share')));
    acts.append(this.button('pv-act bin', '删掉这张', (b) => {
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = '再点一下就删掉'; setTimeout(() => { b.classList.remove('sure'); b.textContent = '删掉这张'; }, 3000); return; }
      const k = this.album.list.indexOf(p);
      void this.album.remove(p.id).then(() => { const next = this.album.list[Math.min(k, this.album.list.length - 1)]; if (next) void this.load(next); else this.close(); });
    }));
    s.append(acts);
  }

  // ------------------------------------------------------------------------------------------ a postcard of it
  private toPhoto(): void { this.mode = 'photo'; this.card = null; this.host.sound('page'); void this.load(this.photo!); }
  private toCard(): void {
    if (!this.blob) return;
    this.mode = 'card'; this.host.sound('page');
    this.root.classList.add('making');
    this.root.querySelectorAll<HTMLButtonElement>('.pv-go').forEach((b) => { b.hidden = true; });
    const s = this.side;
    s.replaceChildren();
    this.put('h2', '', '做一张明信片');
    const pick = document.createElement('div');
    pick.className = 'pv-styles'; pick.setAttribute('role', 'radiogroup');
    for (const [id, name] of STYLES) {
      const b = this.button('', name, () => { this.style = id; for (const o of pick.children) o.setAttribute('aria-checked', String(o === b)); void this.draw(); });
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === this.style));
      pick.append(b);
    }
    s.append(pick);
    this.pen('上面写什么', '不写也可以', this.words, (v) => { this.words = v; clearTimeout(this.drawIn); this.drawIn = window.setTimeout(() => void this.draw(), 260); });
    const acts = document.createElement('div');
    acts.className = 'pv-acts';
    acts.append(this.button('pv-act main', saveWord(), (b) => this.out(b, 'save')));
    if (canShare()) acts.append(this.button('pv-act', '发给朋友', (b) => this.out(b, 'share')));
    acts.append(this.button('pv-act', '回到照片', () => this.toPhoto()));
    s.append(acts);
    void this.draw();
  }

  private async draw(): Promise<void> {
    const p = this.photo, mine = ++this.turn;
    if (!p || !this.blob) return;
    const bmp = await createImageBitmap(this.blob), c = await postcard(p, bmp, this.style, this.words.trim());
    bmp.close();
    if (mine !== this.turn || this.mode !== 'card') return;
    this.card = c;
    const url = URL.createObjectURL(await this.jpeg(c));
    if (mine !== this.turn) { URL.revokeObjectURL(url); return; }
    this.picture.onload = () => { this.picture.onload = null; URL.revokeObjectURL(url); };
    this.picture.style.setProperty('--ratio', `${c.width / c.height}`); this.picture.classList.add('card'); this.picture.src = url;
  }
  private jpeg(c: HTMLCanvasElement): Promise<Blob> { return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.93)); }

  /** Out of the game with it; the button tells how that went. */
  private async out(b: HTMLButtonElement, how: 'save' | 'share'): Promise<void> {
    const p = this.photo!, was = b.textContent!, say = (t: string, ms = 2600) => { b.textContent = t; setTimeout(() => { b.textContent = was; b.disabled = false; }, ms); };
    b.disabled = true;
    try {
      const blob = this.mode === 'card' ? this.card && (await this.jpeg(this.card)) : this.blob;
      if (!blob) { say('稍等一下再点'); return; }
      const done: Outcome = await (how === 'save' ? save : share)(blob, fileName(p.at, this.mode === 'card' ? '明信片' : ''));
      if (done === 'saved') say('存好了'); else if (done === 'old') { say('要先更新应用', 6000); this.update(); } else { b.disabled = false; }
    } catch (e) {
      const why = (e as Error)?.message ?? '';
      say(/[\u4e00-\u9fff]/.test(why) ? why : '没有存成，再试一次', 4200);
    }
  }
  /** An app installed before it could save pictures. */
  private update(): void {
    if (this.side.querySelector('.pv-old')) return;
    const n = this.put('p', 'pv-old', '这个版本的应用还不会往相册里存照片。装一次新的安装包就可以了，存档和照片都会留着。'), a = document.createElement('a');
    a.href = installer; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '下载安装包';
    n.append(a);
  }
}
