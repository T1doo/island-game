import type { Album, Photo } from '../photo/Album';

/** What is written on the back of a print, so that whoever looks at it knows what they see. */
export interface PrintInfo {
  id: string;
  w: number; h: number;
  /** a photo of the player's: when (ms), and the island's hour, place and people at the time */
  at?: number; hour?: number; place?: string; poi?: string; weather?: string; selfie?: boolean; note?: string;
  who: { id: string; name: string }[];
  /** a picture that somebody gave: what it is called, and who made it */
  name?: string; by?: string;
}
interface Print extends PrintInfo { file: Blob }

const DB = 'island-home', STORE = 'prints', LONG = 1280, GIFT = 'g:';
const done = <T>(r: IDBRequest<T>): Promise<T> => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

/** A picture no longer than LONG on its long side, as a JPEG. */
async function print(src: Blob | HTMLCanvasElement): Promise<{ file: Blob; w: number; h: number }> {
  const im = src instanceof Blob ? await createImageBitmap(src) : src, k = Math.min(1, LONG / Math.max(im.width, im.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
  if (im instanceof ImageBitmap) im.close();
  const file = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.9));
  const out = { file, w: c.width, h: c.height };
  c.width = c.height = 0;
  return out;
}

/**
 * The pictures that hang in the player's house. They are copies, kept apart from the album: a photo may be deleted there and
 * stays on the wall. Pictures that others gave (`give`) are here for good, whether they hang or not.
 */
export class Prints {
  readonly ready: Promise<void>;
  /** pictures that were given to the player, newest last */
  readonly gifts: PrintInfo[] = [];
  /** somebody has given a picture */
  onGift: (p: PrintInfo) => void = () => {};
  private db: IDBDatabase | null = null;
  private known = new Map<string, Print>();
  private urls = new Map<string, string>();

  constructor(persist: boolean) { this.ready = persist ? this.open() : Promise.resolve(); }

  private async open(): Promise<void> {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: 'id' }); };
      const db = await done(r);
      db.onversionchange = () => db.close();
      for (const p of await done(db.transaction(STORE).objectStore(STORE).getAll(IDBKeyRange.bound(GIFT, `${GIFT}\uffff`)) as IDBRequest<Print[]>)) { this.known.set(p.id, p); this.gifts.push(p); }
      this.db = db;
    } catch (e) { console.warn('[home] pictures last for this visit only', e); }
  }

  private async keep(p: Print): Promise<void> {
    this.known.set(p.id, p);
    if (!this.db) return;
    const t = this.db.transaction(STORE, 'readwrite');
    t.objectStore(STORE).put(p);
    await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error); });
  }

  /** One print, from memory or from the browser's store; null when there is none (any more). */
  async get(id: string): Promise<Print | null> {
    await this.ready;
    const p = this.known.get(id);
    if (p) return p;
    try {
      const q = this.db && (await done(this.db.transaction(STORE).objectStore(STORE).get(id) as IDBRequest<Print | undefined>));
      if (q) this.known.set(id, q);
      return q ?? null;
    } catch { return null; }
  }

  /** What is known about a print that has been looked up before. */
  info(id: string): PrintInfo | undefined { return this.known.get(id); }

  /** An address for the picture, good for the whole visit. */
  async url(id: string): Promise<string> {
    let u = this.urls.get(id);
    if (!u) { const p = await this.get(id); if (!p) return ''; this.urls.set(id, u = URL.createObjectURL(p.file)); }
    return u;
  }

  /** Have a photo of the album printed. Returns its id; '' when its file is gone or there is no room for a copy. */
  async from(photo: Photo, album: Album): Promise<string> {
    const id = `a:${photo.id}`;
    if (await this.get(id)) return id;
    try {
      const file = await album.file(photo.id);
      const { at, hour, place, poi, weather, selfie, note, who } = photo;
      await this.keep({ id, at, hour, place, poi, weather, selfie, note, who, ...(await print(file ?? photo.thumb)) });
      return id;
    } catch (e) { console.warn('[home] no print', e); this.known.delete(id); return ''; }
  }

  /**
   * Somebody gives the player a picture: `prints.give({ id: 'miduo.lagoon', name: '米朵的画', by: 'miduo', picture: canvas })`.
   * It can then be put into any frame. Given again under the same id it changes nothing. True when it is new.
   */
  async give(o: { id: string; name: string; by?: string; picture: Blob | HTMLCanvasElement }): Promise<boolean> {
    await this.ready;
    const id = GIFT + o.id;
    if (this.known.has(id)) return false;
    const p: Print = { id, name: o.name, by: o.by, at: Date.now(), who: [], ...(await print(o.picture)) };
    if (this.known.has(id)) return false;
    this.gifts.push(p);
    try { await this.keep(p); } catch (e) { console.warn('[home] the picture lasts for this visit only', e); }
    this.onGift(p);
    return true;
  }

  /** Throw away the prints that hang nowhere: `used` says which do. Gifts stay. */
  async tidy(used: (id: string) => boolean): Promise<void> {
    await this.ready;
    if (!this.db) return;
    try {
      const all = (await done(this.db.transaction(STORE).objectStore(STORE).getAllKeys())) as string[];
      const old = all.filter((id) => !id.startsWith(GIFT) && !used(id));
      if (!old.length) return;
      const t = this.db.transaction(STORE, 'readwrite');
      for (const id of old) t.objectStore(STORE).delete(id);
    } catch { /* another time */ }
  }
}
