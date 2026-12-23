import { host, whileHere } from '../app/host';
import './summit.css';
import { holds } from '../game/npc/facts';
import { ARTS, NOTES, type Art, type Note } from '../game/play/guestNotes';

const KEY = 'island.guestbook.v1', MOST = 40, PHOTOS = 6, PER_PAGE = 3;
const STAMPS: [Art, string][] = [['sun', '日出'], ['wave', '海浪'], ['bird', '海鸥'], ['flower', '小花'], ['shell', '贝壳'], ['boat', '小船'], ['star', '彩虹']];

interface Mine { text: string; when: string; by: string; art: Art }
interface Saved { notes: Mine[]; photos: string[] }
/** A book that somebody else has written: a page for each entry, and nothing to add. */
export interface Diary { title: string; under: string; pages: { when: string; text: string; art?: Art }[] }
type Leaf = { kind: 'notes'; notes: Note[] } | { kind: 'photos'; photos: string[] } | { kind: 'write' };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; };
/** What the residents have written so far. */
const written = (): Note[] => NOTES.filter((n) => holds(n.once));
const drawing = (art: Art): string => `<svg class="gb-art" viewBox="0 0 40 28" aria-hidden="true"><path d="${ARTS[art]}"/></svg>`;

/**
 * The guest book on the summit: an open book with two pages. The islanders have written in it, then come the player's
 * own notes and the pictures pasted in, and on the last page there is room for a new line.
 */
export class GuestBook {
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  onPage: () => void = () => {};
  /** the date that goes under a new note */
  stamp = '';
  private saved: Saved = { notes: [], photos: [] };
  private leaves: Leaf[] = [];
  private at = 0;
  private art: Art = 'sun';
  private draft = '';
  private root = el('div', 'gb');
  private pages = [el('div', 'gb-page left'), el('div', 'gb-page right')];
  private prev = el('button', 'gb-turn prev'); private next = el('button', 'gb-turn next');
  private count = el('span', 'gb-count');

  constructor(private persist: boolean, private touch: boolean, private diary: Diary | null = null) {
    if (persist) try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null; if (s) this.saved = { notes: Array.isArray(s.notes) ? s.notes : [], photos: Array.isArray(s.photos) ? s.photos : [] }; } catch { /* starts empty */ }
    this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', diary?.title ?? '望海峰留言簿');
    const book = el('div', 'gb-book'), foot = el('div', 'gb-foot'), write = el('button', 'gb-write'), close = el('button', 'gb-close');
    for (const b of [this.prev, this.next, write, close]) b.type = 'button';
    this.prev.setAttribute('aria-label', '上一页'); this.next.setAttribute('aria-label', '下一页');
    this.prev.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>'; this.next.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
    write.innerHTML = touch ? '写一句' : '写一句<b class="key small">W</b>'; close.innerHTML = touch ? '合上' : '合上<b class="key small">Esc</b>';
    foot.append(this.count, ...(diary ? [] : [write]), close);
    book.append(...this.pages, this.prev, this.next);
    this.root.append(book, foot);
    document.body.append(this.root);
    this.prev.addEventListener('click', () => this.turn(-1)); this.next.addEventListener('click', () => this.turn(1));
    write.addEventListener('click', () => this.toWrite());
    close.addEventListener('click', () => this.close());
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
    window.addEventListener('keydown', (e) => { if (this.isOpen) this.key(e); }, true);
    // a swipe turns the page
    let from: { x: number; y: number } | null = null;
    book.addEventListener('pointerdown', (e) => { from = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null; });
    book.addEventListener('pointerup', (e) => { if (from && Math.abs(e.clientX - from.x) > 46 && Math.abs(e.clientX - from.x) > 1.6 * Math.abs(e.clientY - from.y)) this.turn(e.clientX < from.x ? 1 : -1); from = null; });
    const vv = host.visualViewport, fit = () => this.root.style.setProperty('--keys', `${vv ? Math.round(Math.max(0, window.innerHeight - vv.height - vv.offsetTop)) : 0}px`);
    for (const kind of ['resize', 'scroll']) vv?.addEventListener(kind, fit, { signal: whileHere });
  }

  open(): void {
    this.lay(); this.at = 0; this.isOpen = true;
    this.root.classList.add('open'); document.documentElement.classList.add('talking');
    this.draw(); this.onOpen();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.root.classList.remove('open'); document.documentElement.classList.remove('talking');
    this.onClose();
  }

  /** Paste a small picture into the book. */
  paste(picture: string): void { this.saved.photos.push(picture); this.saved.photos.splice(0, this.saved.photos.length - PHOTOS); this.save(); }

  private save(): void {
    if (!this.persist) return;
    // a full store gives up its oldest pictures first
    for (let n = 0; n <= PHOTOS; n++) try { localStorage.setItem(KEY, JSON.stringify(this.saved)); return; } catch { if (!this.saved.photos.shift()) return; }
  }

  private lay(): void {
    if (this.diary) { this.leaves = this.diary.pages.map((d) => ({ kind: 'notes', notes: [{ by: '', when: d.when, text: d.text, art: d.art, ink: '#2f3f57' }] })); if (this.leaves.length % 2) this.leaves.push({ kind: 'notes', notes: [] }); return; }
    const mine: Note[] = this.saved.notes.map((n) => ({ by: n.by, when: n.when, text: n.text, art: n.art, ink: '#1f5f86' })), all = [...written(), ...mine];
    this.leaves = [];
    for (let i = 0; i < all.length; i += PER_PAGE) this.leaves.push({ kind: 'notes', notes: all.slice(i, i + PER_PAGE) });
    for (let i = 0; i < this.saved.photos.length; i += 2) this.leaves.push({ kind: 'photos', photos: this.saved.photos.slice(i, i + 2) });
    if (this.leaves.length % 2 === 0) this.leaves.push({ kind: 'notes', notes: [] });
    this.leaves.push({ kind: 'write' });
  }

  private get last(): number { return this.leaves.length / 2 - 1; }

  private turn(by: number): void {
    const to = Math.max(0, Math.min(this.last, this.at + by));
    if (to === this.at) return;
    this.at = to; this.draw(by); this.onPage();
  }

  private toWrite(): void {
    if (this.at !== this.last) { const by = this.last - this.at; this.at = this.last; this.draw(by); this.onPage(); }
    this.pages[1].querySelector('textarea')?.focus();
  }

  private key(e: KeyboardEvent): void {
    e.stopPropagation();
    const typing = document.activeElement instanceof HTMLTextAreaElement;
    if (e.isComposing) return;
    if (e.code === 'Escape') { e.preventDefault(); if (typing) (document.activeElement as HTMLElement).blur(); else this.close(); return; }
    if (typing) { if (e.code === 'Enter' && !e.shiftKey) { e.preventDefault(); this.sign(); } return; }
    if (e.code === 'Tab') return;
    if (['KeyA', 'ArrowLeft', 'PageUp'].includes(e.code)) this.turn(-1);
    else if (['KeyD', 'ArrowRight', 'PageDown', 'Space'].includes(e.code)) this.turn(1);
    else if (e.code === 'KeyW') { if (!this.diary) this.toWrite(); }
    else if (e.code === 'KeyE' && !e.repeat) this.close();
    else if (e.code === 'Enter') return;           // presses the button that has the focus
    e.preventDefault();
  }

  private draw(by = 0): void {
    this.pages.forEach((p, i) => {
      p.replaceChildren();
      this.fill(p, this.leaves[this.at * 2 + i], this.at * 2 + i);
      p.classList.remove('from-left', 'from-right');
      if (by) { void p.offsetWidth; p.classList.add(by > 0 ? 'from-right' : 'from-left'); }
    });
    this.prev.disabled = this.at === 0; this.next.disabled = this.at === this.last;
    this.count.textContent = this.touch ? `第 ${this.at + 1} / ${this.last + 1} 页 · 左右滑动翻页` : `第 ${this.at + 1} / ${this.last + 1} 页 · A D 翻页`;
  }

  private fill(p: HTMLElement, leaf: Leaf, n: number): void {
    if (n === 0) { const h = el('div', 'gb-title'); h.innerHTML = this.diary ? `<b>${this.diary.title}</b><i>${this.diary.under}</i>` : '<b>望海峰留言簿</b><i>海拔 201 米，走上来的都不容易，留一句吧</i>'; p.append(h); }
    if (leaf.kind === 'write') this.form(p);
    else if (leaf.kind === 'photos') leaf.photos.forEach((src, i) => { const f = el('div', 'gb-photo'), im = el('img', ''); im.src = src; im.alt = '在山顶拍的照片'; f.style.setProperty('--tilt', `${i % 2 ? 2.2 : -1.8}deg`); f.append(im); p.append(f); });
    else if (!leaf.notes.length) p.append(el('div', 'gb-blank', '这一页还空着'));
    else leaf.notes.forEach((note, i) => {
      const d = el('div', 'gb-note'), text = el('p', '', note.text), by = el('div', 'gb-by', note.by ? `${note.by} · ${note.when}` : note.when);
      d.style.setProperty('--ink-of', note.ink ?? '#33343d'); d.style.setProperty('--tilt', `${(((n * 7 + i * 5) % 5) - 2) * 0.35}deg`);
      if (note.art) d.insertAdjacentHTML('beforeend', drawing(note.art));
      d.append(text, by); p.append(d);
    });
    p.append(el('span', 'gb-no', String(n + 1)));
  }

  private form(p: HTMLElement): void {
    const f = el('form', 'gb-form'), ta = el('textarea', ''), row = el('div', 'gb-stamps'), go = el('button', 'gb-sign', '写进留言簿'), left = el('span', 'gb-left');
    f.append(el('div', 'gb-ask', '轮到你了'));
    ta.maxLength = 70; ta.placeholder = '站在这里，想说点什么？'; ta.value = this.draft; ta.setAttribute('aria-label', '你的留言'); ta.enterKeyHint = 'done'; ta.rows = 4;
    const tell = () => { this.draft = ta.value; left.textContent = `还能写 ${70 - ta.value.length} 个字`; go.disabled = !ta.value.trim(); };
    ta.addEventListener('input', tell);
    row.setAttribute('role', 'group'); row.setAttribute('aria-label', '盖一个印章');
    for (const [art, name] of STAMPS) {
      const b = el('button', 'gb-stamp' + (art === this.art ? ' on' : '')); b.type = 'button'; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', String(art === this.art)); b.innerHTML = drawing(art);
      b.addEventListener('click', () => { this.art = art; for (const o of row.children) { const on = o === b; o.classList.toggle('on', on); o.setAttribute('aria-pressed', String(on)); } });
      row.append(b);
    }
    go.type = 'submit';
    const foot = el('div', 'gb-form-foot'); foot.append(left, go);
    f.append(ta, row, foot);
    f.addEventListener('submit', (e) => { e.preventDefault(); this.sign(); });
    tell(); p.append(f);
  }

  private sign(): void {
    const text = this.draft.trim().replace(/\s+/g, ' ').slice(0, 70);
    if (!text) return;
    this.saved.notes.push({ text, when: this.stamp, by: '我', art: this.art });
    this.saved.notes.splice(0, this.saved.notes.length - MOST);
    this.save(); this.draft = '';
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.lay();
    // to the page it is on now
    this.at = Math.floor(Math.floor((written().length + this.saved.notes.length - 1) / PER_PAGE) / 2);
    this.draw(-1); this.onPage();
    const fresh = [...this.root.querySelectorAll('.gb-note')].filter((d) => d.querySelector('.gb-by')?.textContent?.startsWith('我 ·')).pop();
    fresh?.classList.add('fresh');
  }
}
