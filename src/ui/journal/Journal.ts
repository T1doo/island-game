import './journal.css';
import { captionOf, dateOf, type Album, type Photo } from '../../game/photo/Album';
import { ART, SHEETS } from './art.gen';
import { Viewer } from './Viewer';

/** One stamp of a page: somewhere, somebody or something. Until it is `got` only its outline shows. */
export interface Stamp {
  id: string; name: string; got: boolean;
  /** its picture: a name from art.gen.ts, or the address of an image */
  art?: string;
  /** drawn when there is no picture: inline SVG */
  icon?: string;
  /** a line under the name once it is got: "最大 46 厘米" */
  value?: string;
  /** what the card says about it */
  text?: string;
  /** … and while it has not been got yet: where to look. No hurry */
  hint?: string;
  /** the name may be read before it is got (the map shows it anyway) */
  open?: boolean;
  /** the one that counts today: it has a ribbon */
  now?: boolean;
  /** something that can be done from here */
  act?: { text: string; do: () => void };
  /** where it can be marked on the map */
  at?: { x: number; z: number };
}
/** One line of a list of results. */
export interface Mark { id: string; name: string; value: string; got: boolean; /** said in its place until then */ none?: string }
/** Something somebody has said, kept in a sentence: whose picture goes with it, and where on the map it leads. No boxes to tick. */
export interface Jotting { id: string; name: string; art: string; text: string; /** it has come true */ over: boolean; /** put off for now */ aside?: boolean; at?: { name: string; x: number; z: number } }
/** A chapter of the journal. Everything in it is read from the saves the systems keep anyway; nothing is written there. */
export interface Section {
  id: string; title: string;
  /** SVG shapes for a 24×24 box */
  icon: string;
  /** what the cover says about it, from how many have been got: "去过 12 处" */
  say(n: number): string;
  stamps?(): Stamp[];
  /** nothing to collect: every stamp is there from the start, and nothing is counted */
  whole?: boolean;
  /** a line above the stamps */
  note?(): string;
  /** results, listed below the stamps */
  marks?(): Mark[];
  /** sentences, above everything else */
  notes?(): Jotting[];
  /** said on the page while there are none */
  blank?: string;
}

export interface JournalHost {
  album: Album; persist: boolean;
  photo(): void;
  mark(goal: { id: string; name: string; x: number; z: number }): void;
  notify(text: string): void;
  sound(name: 'page' | 'pop'): void;
}

const KEY = 'island.journal.v1';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const button = (cls: string, text: string, act: () => void): HTMLButtonElement => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
const line = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CAMERA = line('<path d="M4.6 7.4h3L9.2 5h5.6l1.6 2.4h3a1.8 1.8 0 0 1 1.8 1.8v8a1.8 1.8 0 0 1-1.8 1.8H4.6a1.8 1.8 0 0 1-1.8-1.8v-8a1.8 1.8 0 0 1 1.8-1.8z"/><circle cx="12" cy="13" r="3.3"/>');
/** the same small tilt every time for the same thing */
const lean = (id: string, most: number): number => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return (((h >>> 0) % 1000) / 500 - 1) * most; };

/** The picture of a stamp as a background: a cell of a sheet, or an image of its own. */
export function artStyle(art: string | undefined): string {
  if (!art) return '';
  const a = ART[art];
  if (!a) return /[/.]/.test(art) ? `background:url("${art}") center / contain no-repeat` : '';
  const s = SHEETS[a[0]], x = a[1] % s.cols, y = Math.floor(a[1] / s.cols);
  return `background:url("${import.meta.env.BASE_URL}journal/${a[0]}.webp") ${s.cols > 1 ? (x / (s.cols - 1)) * 100 : 0}% ${s.rows > 1 ? (y / (s.rows - 1)) * 100 : 0}% / ${s.cols * 100}% ${s.rows * 100}% no-repeat`;
}
/** Does the picture fill the stamp (a view), or stand on it (a cut-out)? */
export const isView = (art: string | undefined): boolean => !!art && !!ART[art] && SHEETS[ART[art][0]].view;

/**
 * The travel journal: a page of the handbook, like an album of stamps. The systems register their chapters with `add`
 * (all present ones: sections.ts); photos come from the camera. It keeps one small save of its own, the day each stamp was
 * first seen in it; what had been done before it existed carries no date.
 */
export class Journal {
  readonly viewer: Viewer;
  private sections: Section[] = [];
  private page: HTMLElement | null = null;
  /** '' = the cover, 'photos', or a chapter */
  private at = '';
  private save: { since: number; days: Record<string, number>; known: string[] } = { since: Date.now(), days: {}, known: [] };
  private tick = 0; private turn = 0;

  constructor(private host: JournalHost) {
    if (host.persist) try { this.save = { ...this.save, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* a new one */ }
    this.viewer = new Viewer(host.album, host);
    host.album.onChange(() => this.refresh());
  }

  /** Register a chapter: `journal.add({ id: 'fish', title: '钓到的鱼', icon, say: (n) => `钓到过 ${n} 种`, stamps: () => [...] })`. */
  add(s: Section): void { this.sections.push(s); this.refresh(); }

  /** While the game goes on: one chapter a second is looked through for something new, to know its day. */
  update(dt: number): void {
    if ((this.tick -= dt) > 0 || !this.sections.length) return;
    this.tick = 1;
    this.look(this.sections[this.turn++ % this.sections.length]);
  }
  private look(s: Section): void {
    if (!s.stamps) return;
    const first = !this.save.known.includes(s.id);
    let changed = first;
    if (first) this.save.known.push(s.id);
    for (const t of s.stamps()) {
      const k = `${s.id}/${t.id}`;
      if (!t.got || k in this.save.days) continue;
      this.save.days[k] = first ? 0 : Date.now();         // 0: from before the journal, nobody wrote the day down
      changed = true;
    }
    if (changed && this.host.persist) try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* private browsing */ }
  }
  private day(s: Section, t: Stamp): string { const d = this.save.days[`${s.id}/${t.id}`]; return d ? dateOf(d) : ''; }

  // ------------------------------------------------------------------------------------------ pages
  /** Fill the page of the handbook (Menu.addTab). */
  build(page: HTMLElement): void {
    this.page = page;
    for (const s of this.sections) this.look(s);
    this.fill();
  }
  private refresh(): void { if (this.showing) this.fill(true); }
  private get showing(): boolean { return !!this.page?.isConnected && this.page.dataset.page === 'journal' && this.page.childElementCount > 0; }

  /** Turn to a chapter ('' = the cover). */
  go(id: string): void {
    this.at = id;
    this.host.sound('page');
    if (!this.showing) return;
    this.fill();
    this.page!.classList.remove('turn'); void this.page!.offsetWidth; this.page!.classList.add('turn');
  }

  private fill(stay = false): void {
    const p = this.page!, top = p.scrollTop, s = this.sections.find((x) => x.id === this.at);
    p.replaceChildren();
    const box = el('div', 'jn');
    if (this.at === 'photos') this.photos(box); else if (s) this.chapter(box, s); else this.cover(box);
    p.append(box);
    p.scrollTop = stay ? top : 0;
  }

  private back(title: string, side = ''): HTMLElement {
    const h = el('div', 'jn-head'), b = button('jn-back', '', () => this.go(''));
    b.innerHTML = line('<path d="M14.5 5.5 8 12l6.5 6.5"/>'); b.setAttribute('aria-label', '回到手账封面');
    h.append(b, el('h2', '', title));
    if (side) h.append(el('span', '', side));
    return h;
  }

  // ---------------------------------------------------------------- the cover
  private cover(box: HTMLElement): void {
    const { album } = this.host, head = el('div', 'jn-cover');
    head.append(el('h2', '', '海岛旅行手账'), el('p', '', `从 ${dateOf(this.save.since)} 记起`));
    box.append(head);

    const strip = el('div', 'jn-prints'), foot = el('div', 'jn-acts');
    if (album.list.length) for (const p of album.list.slice(0, 3)) strip.append(this.print(p, true));
    else {
      const b = button('jn-print empty', '', () => this.host.photo());
      b.innerHTML = `<span>${CAMERA}</span><em>拍下第一张照片，它会贴在这里</em>`;
      strip.append(b);
    }
    foot.append(button('jn-act go', '举起相机', () => this.host.photo()));
    if (album.list.length) foot.append(button('jn-act', `全部照片 · ${album.list.length} 张`, () => this.go('photos')));
    box.append(strip, foot);

    const grid = el('div', 'jn-chapters');
    for (const s of this.sections) {
      const all = s.stamps?.() ?? [], notes = s.notes?.() ?? [], got = [...all.filter((t) => t.got), ...notes.map((o): Stamp => ({ id: o.id, name: o.name, got: true, art: o.art }))], n = got.length + (s.marks?.().filter((m) => m.got).length ?? 0);
      const b = button('jn-chapter', '', () => this.go(s.id)), fan = el('span', 'jn-fan');
      // the newest ones look out of the pocket
      const best = got.filter((t) => t.art && (ART[t.art] || /[/.]/.test(t.art))).sort((a, c) => (this.save.days[`${s.id}/${c.id}`] ?? 0) - (this.save.days[`${s.id}/${a.id}`] ?? 0)).slice(0, 3);
      if (best.length) for (const t of best) { const i = el('i', isView(t.art) ? 'view' : ''); i.innerHTML = `<u style='${artStyle(t.art)}'></u>`; fan.append(i); } else fan.innerHTML = `<b>${line(s.icon)}</b>`;
      const words = el('span', 'jn-words');
      words.append(el('strong', '', s.title), el('small', '', s.say(n)));
      b.append(fan, words);
      grid.append(b);
    }
    box.append(grid);
  }

  /** A photo as a print with a white edge; on the cover it is held with tape. */
  private print(p: Photo, tape = false): HTMLElement {
    const b = button(`jn-print${tape ? ' taped' : ''}`, '', () => this.viewer.show(p)), i = el('img');
    i.src = this.host.album.thumb(p); i.alt = captionOf(p); i.draggable = false; i.style.aspectRatio = `${p.w} / ${p.h}`;
    b.style.setProperty('--lean', `${lean(p.id, 2.6).toFixed(2)}deg`);
    b.append(i, el('em', '', p.note || p.place));
    return b;
  }

  private photos(box: HTMLElement): void {
    const { album } = this.host;
    box.append(this.back('照片', album.list.length ? `${album.list.length} 张` : ''));
    if (!album.list.length) { const e = el('div', 'jn-none'); e.append(el('p', '', '还没有照片。'), button('jn-act go', '举起相机', () => this.host.photo())); box.append(e); return; }
    if (!album.lasting && this.host.persist) box.append(el('p', 'jn-note', '这个浏览器不让网页存照片，关掉游戏就没有了。喜欢的请先存到自己的设备里。'));
    let day = '', wall: HTMLElement | null = null;
    for (const p of album.list) {
      const d = dateOf(p.at);
      if (d !== day || !wall) { day = d; box.append(el('div', 'jn-day', d)); box.append(wall = el('div', 'jn-wall')); }
      wall.append(this.print(p));
    }
  }

  // ---------------------------------------------------------------- a chapter
  private chapter(box: HTMLElement, s: Section): void {
    const all = s.stamps?.() ?? [], marks = s.marks?.() ?? [], got = all.filter((t) => t.got).length, notes = s.notes?.();
    box.append(this.back(s.title, all.length && !s.whole ? `${got} / ${all.length}` : ''));
    if (notes) box.append(this.jotted(s, notes));
    if (s.note) box.append(el('p', 'jn-note', s.note()));
    if (marks.length && !all.length) box.append(this.list(marks));
    if (all.length) {
      const grid = el('div', 'jn-sheet');
      for (const t of all) grid.append(this.stamp(s, t));
      box.append(grid);
    }
    if (marks.length && all.length) box.append(this.list(marks));
  }

  /** Strips of paper, each with a face and a sentence in the player's own hand. */
  private jotted(s: Section, notes: Jotting[]): HTMLElement {
    const l = el('div', 'jn-notes');
    if (!notes.length && s.blank) l.append(el('p', 'jn-blank', s.blank));
    for (const o of notes) {
      const r = el('div', `jn-jot${o.over ? ' over' : ''}${o.aside ? ' aside' : ''}`), face = el('span', 'jn-face'), words = el('div', 'jn-jot-words');
      r.style.setProperty('--lean', `${lean(o.id, 0.7).toFixed(2)}deg`);
      face.innerHTML = `<u style='${artStyle(o.art)}'></u>`;
      words.append(el('strong', '', o.name), el('p', '', o.text));
      const at = o.at;
      if (at && !o.aside) words.append(button('jn-act', `在地图上标出${at.name}`, () => { this.host.mark({ id: `tale-${o.id}`, name: at.name, x: at.x, z: at.z }); this.host.notify(`地图上标好了：${at.name}`); }));
      r.append(face, words); l.append(r);
    }
    return l;
  }

  private list(marks: Mark[]): HTMLElement {
    const l = el('div', 'jn-list');
    for (const m of [...marks.filter((x) => x.got), ...marks.filter((x) => !x.got)]) {
      const r = el('div', m.got ? 'jn-row' : 'jn-row no');
      r.append(el('span', '', m.name), el('i'), el('b', '', m.got ? m.value : m.none ?? '还没有'));
      l.append(r);
    }
    return l;
  }

  private picture(t: Stamp): HTMLElement {
    const pic = el('span', 'jn-pic'), known = artStyle(t.art);
    if (known && (t.got || !isView(t.art))) pic.innerHTML = `<u style='${known}'></u>`;
    else if (t.icon) pic.innerHTML = t.icon;
    return pic;
  }

  private stamp(s: Section, t: Stamp): HTMLElement {
    const name = t.got || t.open ? t.name : '？', b = button(`jn-stamp ${t.got || s.whole ? 'got' : 'blank'}${isView(t.art) ? ' view' : ''}${t.now ? ' now' : ''}`, '', () => this.card(s, t)), paper = el('span', 'jn-paper'), day = this.day(s, t);
    b.setAttribute('aria-label', t.got || s.whole ? t.name : `${name}，还没有收进来`);
    paper.append(this.picture(t), el('span', 'jn-name', name));
    b.append(paper);
    if (t.got && day) { const m = el('span', 'jn-mark'); m.style.setProperty('--lean', `${lean(t.id, 16).toFixed(1)}deg`); m.textContent = day.slice(2); b.append(m); }
    return b;
  }

  /** A stamp taken out to look at. */
  private card(s: Section, t: Stamp): void {
    this.page!.querySelector('.jn-card')?.remove();
    this.host.sound('pop');
    const c = el('div', 'jn-card'), in_ = el('div', 'jn-card-in'), words = el('div', 'jn-card-words'), close = () => c.remove(), day = this.day(s, t);
    c.setAttribute('role', 'dialog'); c.addEventListener('click', (e) => { if (e.target === c) close(); });
    const big = el('div', `jn-stamp ${t.got || s.whole ? 'got' : 'blank'} big${isView(t.art) ? ' view' : ''}`), paper = el('span', 'jn-paper');
    paper.append(this.picture(t)); big.append(paper);
    words.append(el('h3', '', t.got || t.open ? t.name : '还没遇见'));
    if ((t.got || s.whole) && t.value) words.append(el('strong', '', t.value));
    const text = t.got ? t.text : t.hint ?? t.text;
    if (text) words.append(el('p', '', text));
    if (day) words.append(el('small', '', `${day} 收进手账`));
    const acts = el('div', 'jn-acts');
    if (t.act) acts.append(button('jn-act go', t.act.text, () => { t.act!.do(); close(); this.fill(true); }));
    if (t.at && (t.got || t.open)) acts.append(button('jn-act', '在地图上标出来', () => { this.host.mark({ id: `journal-${t.id}`, name: t.name, x: t.at!.x, z: t.at!.z }); this.host.notify(`地图上标好了：${t.name}`); close(); }));
    acts.append(button('jn-act plain', '合上', close));
    words.append(acts);
    in_.append(big, words); c.append(in_);
    this.page!.append(c);
  }
}
