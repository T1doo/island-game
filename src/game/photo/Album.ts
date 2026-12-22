/** What is known about a photo. The picture itself is kept apart, so that listing them stays quick. */
export interface PhotoInfo {
  id: string;
  /** when it was taken, by the clock of the device (ms) */
  at: number;
  w: number; h: number;
  /** the island's own time and place */
  hour: number;
  place: string;
  /** id of the nearest place of the map, '' in between */
  poi: string;
  zone: string;
  x: number; z: number;
  weather?: string;
  filter: string;
  selfie?: boolean;
  /** ids and names of who can be seen in it */
  who: { id: string; name: string }[];
  /** what the player wrote on it */
  note?: string;
}
export interface Photo extends PhotoInfo { thumb: Blob }

const DB = 'island-photos', LIST = 'photos', FILES = 'files';
const done = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = (t: IDBTransaction): Promise<void> => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error); });

/**
 * The photos the player has taken, newest first. They live in IndexedDB, away from the saves in localStorage, which has no
 * room for pictures. Without it (a private window, `?fresh`) they last for this visit.
 */
export class Album {
  readonly list: Photo[] = [];
  readonly ready: Promise<void>;
  private db: IDBDatabase | null = null;
  private files = new Map<string, Blob>();
  private urls = new Map<string, string>();
  private listeners: (() => void)[] = [];

  constructor(persist: boolean) { this.ready = persist ? this.open() : Promise.resolve(); }

  /** True while photos outlive this visit. */
  get lasting(): boolean { return !!this.db; }
  onChange(fn: () => void): void { this.listeners.push(fn); }
  private changed(): void { for (const fn of this.listeners) fn(); }

  private async open(): Promise<void> {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(LIST, { keyPath: 'id' }); r.result.createObjectStore(FILES); };
      const db = await done(r);
      db.onversionchange = () => db.close();
      const all = await done(db.transaction(LIST).objectStore(LIST).getAll() as IDBRequest<Photo[]>);
      this.db = db;
      this.list.push(...all);
      this.list.sort((a, b) => b.at - a.at);
      if (all.length) this.changed();
    } catch (e) { console.warn('[album] photos last for this visit only', e); }
  }

  /** Keep a photo. Rejects when the device has no room left; it can then still be saved as a file. */
  async add(info: PhotoInfo, file: Blob, thumb: Blob): Promise<Photo> {
    await this.ready;
    const photo: Photo = { ...info, thumb };
    if (this.db) {
      if (!this.list.length) void navigator.storage?.persist?.().catch(() => {});       // ask the browser not to clear them away
      const t = this.db.transaction([LIST, FILES], 'readwrite');
      t.objectStore(LIST).put(photo); t.objectStore(FILES).put(file, photo.id);
      await finished(t);
    } else this.files.set(photo.id, file);
    this.list.unshift(photo);
    this.changed();
    return photo;
  }

  async file(id: string): Promise<Blob | null> {
    if (!this.db) return this.files.get(id) ?? null;
    return (await done(this.db.transaction(FILES).objectStore(FILES).get(id) as IDBRequest<Blob | undefined>)) ?? null;
  }

  async write(id: string, note: string): Promise<void> {
    const p = this.list.find((x) => x.id === id);
    if (!p || (p.note ?? '') === note) return;
    p.note = note;
    if (this.db) { const t = this.db.transaction(LIST, 'readwrite'); t.objectStore(LIST).put(p); await finished(t); }
  }

  async remove(id: string): Promise<void> {
    if (this.db) { const t = this.db.transaction([LIST, FILES], 'readwrite'); t.objectStore(LIST).delete(id); t.objectStore(FILES).delete(id); await finished(t); }
    this.files.delete(id);
    const k = this.list.findIndex((p) => p.id === id);
    if (k >= 0) this.list.splice(k, 1);
    const u = this.urls.get(id);
    if (u) { URL.revokeObjectURL(u); this.urls.delete(id); }
    this.changed();
  }

  /** An address for the small picture, good for the whole visit. */
  thumb(p: Photo): string {
    let u = this.urls.get(p.id);
    if (!u) this.urls.set(p.id, u = URL.createObjectURL(p.thumb));
    return u;
  }
}

/** The part of the day in a word. */
export const partOfDay = (h: number): string => (h < 4.8 ? '深夜' : h < 6.6 ? '清晨' : h < 11 ? '上午' : h < 13.2 ? '正午' : h < 16.6 ? '午后' : h < 19 ? '黄昏' : h < 23 ? '夜晚' : '深夜');
/** What the sky was doing, if it is worth a word. */
const SKY: Record<string, string> = { cloudy: '多云', shower: '阵雨', storm: '雷雨', mist: '晨雾', rainbow: '有彩虹', meteors: '流星雨', glow: '海浪发光' };
export const skyOf = (p: { weather?: string }): string => SKY[p.weather ?? ''] ?? '';
export const clockOf = (h: number): string => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
export const dateOf = (at: number): string => { const d = new Date(at); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`; };
/** 月牙湾 · 黄昏，和小林、小雅 */
export function captionOf(p: PhotoInfo): string {
  const names = p.who.map((w) => w.name);
  return `${p.place} · ${partOfDay(p.hour)}${names.length ? `，和${names.slice(0, 3).join('、')}${names.length > 3 ? `等 ${names.length} 位` : ''}` : ''}`;
}
