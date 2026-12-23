import { isApp } from '../../app/AppShell';
import { host } from '../../app/host';

/**
 * Getting a picture out of the game and onto the device. A computer and most phone browsers download it; an iPhone opens
 * its share sheet, which has "save image"; the Android app hands it to the wrapper (plugin `Photos`), because a page
 * inside an app has no downloads.
 */
interface Bridge { nativePromise<T>(plugin: string, method: string, options?: unknown): Promise<T>; PluginHeaders?: { name: string }[] }
const bridge = (host as unknown as { Capacitor?: Bridge }).Capacitor;
const native = isApp && !!bridge?.PluginHeaders?.some((p) => p.name === 'Photos');
const INSTALLER = 'https://github.com/T1doo/island-game/releases/download/android/haidao.apk';

const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const touch = (): boolean => document.documentElement.classList.contains('touch');

/** `saved`: it is on the device. `shared`: handed over. `closed`: the player closed the sheet. `old`: this app cannot do it yet. */
export type Outcome = 'saved' | 'shared' | 'closed' | 'old';
export const saveWord = (): string => (touch() ? '存到手机' : '存到电脑');
export const installer = INSTALLER;

const two = (n: number): string => String(n).padStart(2, '0');
export function fileName(at: number, kind = ''): string {
  const d = new Date(at);
  return `海岛${kind}-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.jpg`;
}

const base64 = (b: Blob): Promise<string> => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});
const sheet = async (b: Blob, name: string): Promise<Outcome> => {
  try { await navigator.share({ files: [new File([b], name, { type: b.type })] }); return 'shared'; } catch (e) {
    if ((e as Error).name === 'AbortError') return 'closed';
    throw e;
  }
};
const canSheet = (b: Blob, name: string): boolean => { try { return !!navigator.canShare?.({ files: [new File([b], name, { type: b.type })] }); } catch { return false; } };

export async function save(b: Blob, name: string): Promise<Outcome> {
  if (isApp) {
    if (!native) return 'old';
    await bridge!.nativePromise('Photos', 'save', { name, data: await base64(b) });
    return 'saved';
  }
  if (ios && canSheet(b, name)) return sheet(b, name);
  const a = document.createElement('a'), url = URL.createObjectURL(b);
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'saved';
}

/** Can it be sent to somebody straight from here? */
export const canShare = (): boolean => (isApp ? native : touch() && canSheet(new Blob(['x'], { type: 'image/jpeg' }), 'a.jpg'));
export async function share(b: Blob, name: string): Promise<Outcome> {
  if (isApp) { await bridge!.nativePromise('Photos', 'share', { name, data: await base64(b) }); return 'shared'; }
  return sheet(b, name);
}
