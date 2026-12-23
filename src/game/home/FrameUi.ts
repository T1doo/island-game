import type { Input } from '../../core/Input';
import type { Item, Shot } from '../build/Plan';
import { captionOf, dateOf, type Album, type Photo, type PhotoInfo } from '../photo/Album';
import { button, el } from './dom';
import { cut } from './Pictures';
import type { PrintInfo, Prints } from './Prints';
import { SLOTS } from './shapes';

export interface FrameHost {
  album: Album; prints: Prints;
  /** what hangs in this frame has changed */
  changed(t: Item): void;
  closed(): void;
  photo(): void;
  sound(name: 'page' | 'pop' | 'click'): void;
  /** the words for the keys on a touch screen */
  words(text: string): string;
}

/** What a print is called: the caption of the photo, or the name of a picture that was given. */
export const titleOf = (p: PrintInfo): string => p.name ?? captionOf(p as unknown as PhotoInfo);

type Choice = { photo: Photo } | { gift: PrintInfo };
const MOST_ZOOM = 4;

/**
 * Putting pictures into a frame: the album on the right, the frame on the left. A tap on a photo hangs it at once; in the frame
 * it can be moved and enlarged. Mouse and fingers, or arrow keys with E, + and - and Esc.
 */
export class FrameUi {
  private box = el('div', 'homebox frameui');
  private title = el('b');
  private opening = el('div', 'fr-open');
  private image = el('img');
  private hint = el('p', 'fr-hint');
  private strip = el('div', 'fr-strip');
  private zoom = el('input');
  private tools = el('div', 'fr-tools');
  private shelf = el('div', 'fr-shelf');
  private t: Item | null = null;
  private slot = 0;
  /** what was picked last for each place, while its print is being made */
  private asked = new WeakMap<Item, number[]>();
  private choices: Choice[] = [];
  private at = -1;
  private size = { w: 1, h: 1 };
  private turn = 0;
  private late = 0;

  constructor(private host: FrameHost) {
    const b = this.box;
    b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', '挂照片');
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    const head = el('div', 'home-head'), shut = button('home-close', '×', () => this.close());
    shut.setAttribute('aria-label', '关上');
    head.append(this.title, shut);
    this.zoom.type = 'range'; this.zoom.min = '1'; this.zoom.max = String(MOST_ZOOM); this.zoom.step = '0.01'; this.zoom.setAttribute('aria-label', '放大');
    this.zoom.addEventListener('input', () => this.scale(Number(this.zoom.value)));
    this.zoom.addEventListener('change', () => this.zoom.blur());
    this.tools.append(el('span', '', '放大'), this.zoom, button('fr-off', '取下来', () => this.take()));
    this.image.draggable = false; this.image.alt = '';
    this.opening.append(this.image);
    const left = el('div', 'fr-left'), wall = el('div', 'fr-wall');
    wall.append(this.opening);
    left.append(this.strip, wall, this.hint, this.tools);
    b.append(head, left, this.shelf);
    (document.getElementById('hud') ?? document.body).append(b);
    this.drag();
  }

  get isOpen(): boolean { return !!this.t; }

  open(t: Item, slot = -1): void {
    const n = SLOTS[t.k]!.length;
    this.t = t;
    this.slot = slot >= 0 ? slot : Math.max(0, Array.from({ length: n }, (_, k) => k).findIndex((k) => !t.f?.[k]));
    const { album, prints } = this.host;
    this.choices = [...[...prints.gifts].reverse().map((gift) => ({ gift })), ...album.list.map((photo) => ({ photo }))];
    this.title.textContent = t.k === 'photoLine' ? '夹在绳子上的照片' : '相框里的照片';
    this.fill(); this.show();
    this.box.classList.add('show');
    this.host.sound('page');
  }
  close(): void { if (!this.t) return; this.save(); this.t = null; this.box.classList.remove('show'); this.host.closed(); }

  private get shot(): Shot | null { return this.t?.f?.[this.slot] ?? null; }

  // ------------------------------------------------------------------ the album
  private fill(): void {
    const nodes: HTMLElement[] = [];
    const cell = (c: Choice, n: number) => {
      const b = button('fr-pick', '', () => void this.pick(n)), i = el('img');
      i.draggable = false; i.loading = 'lazy'; i.decoding = 'async';
      if ('photo' in c) { i.src = this.host.album.thumb(c.photo); i.alt = captionOf(c.photo); } else { i.alt = c.gift.name ?? ''; void this.host.prints.url(c.gift.id).then((u) => { i.src = u; }); }
      b.append(i); b.title = i.alt; b.setAttribute('aria-label', i.alt);
      return b;
    };
    const gifts = this.choices.filter((c) => 'gift' in c).length;
    if (gifts) { nodes.push(el('h4', '', '收到的画')); this.choices.slice(0, gifts).forEach((c, n) => nodes.push(cell(c, n))); nodes.push(el('h4', '', '相册')); }
    this.choices.slice(gifts).forEach((c, n) => nodes.push(cell(c, gifts + n)));
    if (this.choices.length === gifts) {
      const none = el('div', 'fr-none');
      none.append(el('p', '', this.host.words('相册里还没有照片。按 O 举起相机，拍下喜欢的地方和人，再回来挂到墙上。')), button('home-go', '现在去拍一张', () => { this.close(); this.host.photo(); }));
      nodes.push(none);
    }
    this.shelf.replaceChildren(...nodes);
    this.shelf.scrollTop = 0;
  }
  private get cells(): HTMLElement[] { return [...this.shelf.querySelectorAll<HTMLElement>('.fr-pick')]; }

  private async pick(n: number): Promise<void> {
    const c = this.choices[n], t = this.t, slot = this.slot;
    if (!c || !t) return;
    const asked = this.asked.get(t) ?? []; this.asked.set(t, asked); asked[slot] = n;
    this.at = n; this.host.sound('pop');
    // on to the next empty clip at once: the prints take a moment to make
    const many = SLOTS[t.k]!.length, next = Array.from({ length: many - 1 }, (_, k) => (slot + 1 + k) % many).find((k) => !t.f?.[k] && asked[k] === undefined);
    if (next !== undefined) { this.save(); this.slot = next; this.show(); }
    const id = 'gift' in c ? c.gift.id : await this.host.prints.from(c.photo, this.host.album);
    if (asked[slot] !== n) return;                          // another was picked meanwhile
    delete asked[slot];
    const open = this.t === t;
    if (!id) { if (open) this.hint.textContent = '这张照片洗不出来，换一张试试'; return; }
    // a face is rather in the upper half of an upright cut
    this.put(t, slot, { p: id, u: 0.5, v: 0.5, s: 1 });      // also when the album has been shut already
    if (!open) return;
    this.show();
  }

  private put(t: Item, slot: number, s: Shot | null): void {
    const f = (t.f ??= []);
    while (f.length <= slot) f.push(null);
    f[slot] = s;
    if (!f.some(Boolean)) delete t.f;
    this.host.changed(t);
  }
  private take(): void { if (!this.shot) return; this.put(this.t!, this.slot, null); this.host.sound('click'); this.show(); }

  // ------------------------------------------------------------------ the frame
  private show(): void {
    const t = this.t!, slots = SLOTS[t.k]!, s = slots[this.slot], shot = this.shot, turn = ++this.turn;
    this.opening.style.setProperty('--ar', String(s.w / s.h));
    this.opening.classList.toggle('wide', s.w / s.h > 1.45);
    this.strip.classList.toggle('on', slots.length > 1);
    if (slots.length > 1) this.strip.replaceChildren(...slots.map((_, k) => {
      const b = button(`fr-peg${k === this.slot ? ' on' : ''}`, '', () => { this.save(); this.slot = k; this.host.sound('click'); this.show(); }), q = t.f?.[k];
      b.setAttribute('aria-label', `第 ${k + 1} 张`);
      if (q) { const i = el('img'); i.alt = ''; b.append(i); void this.host.prints.url(q.p).then((u) => { i.src = u; }); }
      return b;
    }));
    const p = shot && this.host.prints.info(shot.p);
    this.tools.classList.toggle('off', !shot);
    this.opening.classList.toggle('empty', !shot);
    this.zoom.value = String(shot?.s ?? 1);
    this.hint.textContent = p ? `${titleOf(p)}${p.at && !p.name ? ` · ${dateOf(p.at)}` : ''}` : shot ? '' : slots.length > 1 ? `第 ${this.slot + 1} 个夹子还空着，挑一张照片` : '还空着，挑一张照片';
    this.cells.forEach((c, n) => { const q = this.choices[n]; c.classList.toggle('on', !!shot && ('gift' in q ? q.gift.id : `a:${q.photo.id}`) === shot.p); c.classList.toggle('at', n === this.at); });
    this.image.removeAttribute('src');
    if (!shot) return;
    void this.host.prints.get(shot.p).then(async (q) => {
      const url = await this.host.prints.url(shot.p);
      if (turn !== this.turn) return;
      if (!q) { this.hint.textContent = '这张照片已经找不到了，换一张吧'; return; }
      this.size = { w: q.w, h: q.h }; this.image.src = url; this.lay();
      if (!this.hint.textContent) this.hint.textContent = titleOf(q);
    });
  }

  /** The picture behind the opening, as it will hang. */
  private lay(): void {
    const s = this.shot, slot = this.t && SLOTS[this.t.k]![this.slot];
    if (!s || !slot) return;
    const c = cut(this.size.w, this.size.h, slot.w, slot.h, s);
    Object.assign(this.image.style, { width: `${(this.size.w / c.w) * 100}%`, height: `${(this.size.h / c.h) * 100}%`, left: `${(-c.x / c.w) * 100}%`, top: `${(-c.y / c.h) * 100}%` });
  }

  /** Move the picture by a part of the opening. */
  private shift(dx: number, dy: number): void {
    const s = this.shot, slot = this.t && SLOTS[this.t.k]![this.slot];
    if (!s || !slot) return;
    const c = cut(this.size.w, this.size.h, slot.w, slot.h, s), { w, h } = this.size;
    s.u = Math.min(1 - c.w / w / 2, Math.max(c.w / w / 2, (c.x + c.w / 2 - dx * c.w) / w));
    s.v = Math.min(1 - c.h / h / 2, Math.max(c.h / h / 2, (c.y + c.h / 2 - dy * c.h) / h));
    this.lay(); this.soon();
  }
  private scale(k: number): void {
    const s = this.shot;
    if (!s) return;
    s.s = Math.min(MOST_ZOOM, Math.max(1, k)); this.zoom.value = String(s.s);
    this.shift(0, 0);
  }
  /** The wall is painted again a moment after the last touch. */
  private soon(): void { clearTimeout(this.late); this.late = window.setTimeout(() => this.save(), 350); }
  private save(): void { if (!this.late) return; clearTimeout(this.late); this.late = 0; if (this.t) this.host.changed(this.t); }

  private drag(): void {
    const at = new Map<number, { x: number; y: number }>(), o = this.opening;
    const apart = () => { const [a, b] = [...at.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    let from = 0, was = 1;
    o.addEventListener('pointerdown', (e) => { at.set(e.pointerId, { x: e.clientX, y: e.clientY }); o.setPointerCapture(e.pointerId); if (at.size === 2) { from = apart(); was = this.shot?.s ?? 1; } });
    o.addEventListener('pointermove', (e) => {
      const p = at.get(e.pointerId);
      if (!p) return;
      const r = o.getBoundingClientRect(), dx = (e.clientX - p.x) / r.width, dy = (e.clientY - p.y) / r.height;
      p.x = e.clientX; p.y = e.clientY;
      if (at.size === 2 && from > 10) this.scale(was * apart() / from);
      this.shift(dx / at.size, dy / at.size);
    });
    for (const n of ['pointerup', 'pointercancel'] as const) o.addEventListener(n, (e) => { at.delete(e.pointerId); });
    o.addEventListener('wheel', (e) => { e.preventDefault(); this.scale((this.shot?.s ?? 1) * Math.exp(-e.deltaY * 0.0012)); }, { passive: false });
  }

  update(input: Input): void {
    if (!this.t) return;
    if (input.hit('Escape')) { this.close(); return; }
    const cells = this.cells, dx = (input.hit('ArrowRight') || input.hit('KeyD') ? 1 : 0) - (input.hit('ArrowLeft') || input.hit('KeyA') ? 1 : 0), dy = (input.hit('ArrowDown') || input.hit('KeyS') ? 1 : 0) - (input.hit('ArrowUp') || input.hit('KeyW') ? 1 : 0);
    if ((dx || dy) && cells.length) {
      let to = this.at < 0 ? 0 : this.at + dx;
      if (dy && this.at >= 0) {       // the nearest one in the row above or below
        const a = cells[this.at].getBoundingClientRect(), rows = cells.map((c, n) => ({ n, r: c.getBoundingClientRect() })).filter(({ r }) => (r.top - a.top) * dy > 4).sort((p, q) => Math.abs(p.r.top - a.top) * 100 + Math.abs(p.r.left - a.left) - Math.abs(q.r.top - a.top) * 100 - Math.abs(q.r.left - a.left));
        to = rows[0]?.n ?? this.at;
      }
      this.at = Math.min(cells.length - 1, Math.max(0, to));
      cells.forEach((c, n) => c.classList.toggle('at', n === this.at));
      cells[this.at].scrollIntoView({ block: 'nearest' });
    }
    if ((input.hit('KeyE') || input.hit('Enter')) && this.at >= 0) void this.pick(this.at);
    const z = (input.hit('Equal') || input.hit('NumpadAdd') ? 1 : 0) - (input.hit('Minus') || input.hit('NumpadSubtract') ? 1 : 0);
    if (z) this.scale((this.shot?.s ?? 1) * (z > 0 ? 1.15 : 1 / 1.15));
    if (input.hit('Delete') || input.hit('Backspace')) this.take();
  }
}
