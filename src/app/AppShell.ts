/**
 * The Android app is this same web game wrapped in a full-screen window (see android/). The files are stored on
 * the phone, so it starts without a network. This module is the page's side of what the wrapper adds:
 *
 * - Updates: at start-up the app asks the live site which build is current. If it is newer, only the files that
 *   changed are downloaded, checked and stored, and the page restarts into the new build. Saves live in
 *   localStorage of the same origin, so they are untouched. When the web code needs a newer wrapper than the
 *   one installed, the player is offered the new installer instead.
 * - The phone's Back button closes whatever panel is open (`onBack`).
 *
 * In a browser `isApp` is false and nothing here does anything.
 */
import './app.css';
import { host } from './host';
import type { Splash } from '../ui/splash/Splash';

/** Where the newest build of the game is published (GitHub Pages, deployed on every push to main). */
const SITE: string = import.meta.env.VITE_LIVE_SITE ?? 'https://t1doo.github.io/island-game/';
/** How long start-up waits for the site to answer before going ahead with the build already on the phone. */
const CHECK_WAIT_MS = 2500;

interface NativeBridge {
  isNativePlatform?: () => boolean;
  nativePromise<T>(plugin: string, method: string, options?: unknown): Promise<T>;
  addListener(plugin: string, event: string, callback: (data: never) => void): { remove?: () => unknown } | undefined;
}
const bridge = (host as unknown as { Capacitor?: NativeBridge }).Capacitor;

/** True inside the Android app. */
export const isApp = !!bridge?.isNativePlatform?.();
if (isApp) document.documentElement.classList.add('app');

const call = <T>(method: string, options?: unknown) => bridge!.nativePromise<T>('LiveUpdate', method, options);

interface Info { build: number; commit: string; downloaded: boolean; shell: number; version: string }
interface SyncResult { status: 'current' | 'ready' | 'shell'; build: number; apk?: string }

const mb = (bytes: number) => (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0);
const two = (n: number) => String(n).padStart(2, '0');
/** Builds are numbered by the time of their commit: show that as a date the player can compare. */
function buildDate(build: number): string {
  const d = new Date(build * 1000);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/**
 * Call once the game has loaded: the build is good and its trial ends. Until then the app counts every start, and a
 * downloaded build that keeps failing to load (a crash, no memory left) is dropped for the installer's own copy.
 */
export function confirmBuild(): void {
  if (isApp) void call('confirm').catch(() => {});
}

let laterReady: (() => void) | null = null;

/**
 * Run before the game starts loading. Resolves when loading should go ahead with the build on the phone; if a
 * newer build was fetched in time, the page restarts instead and this never resolves.
 *
 * @param screen the start screen, which shows how the download goes
 */
export async function updateBeforeLoading(screen: Pick<Splash, 'say' | 'progress'>): Promise<void> {
  if (!isApp) return;
  const corner = document.querySelector('.splash-corner'), below = document.querySelector('.splash-load');
  try {
    const info = await call<Info>('info');
    const version = document.createElement('div');
    version.className = 'app-version';
    version.textContent = `版本 ${info.version} · ${buildDate(info.build)}`;
    corner?.append(version);
  } catch (err) {
    console.warn('app: no update support', err);
    return;
  }

  let waiting = true;                     // still holding the loading screen for the update
  let found = false;
  let proceed!: () => void;
  const gate = new Promise<void>((r) => { proceed = r; });
  const skip = document.createElement('button');
  skip.type = 'button'; skip.className = 'app-skip'; skip.textContent = '先玩，稍后再更新';
  // the button stands where the lines about the island are, so those step aside while it is there
  const offer = (on: boolean) => { below?.classList.toggle('asking', on); if (on) below?.append(skip); else skip.remove(); };
  skip.addEventListener('click', () => { waiting = false; offer(false); proceed(); });

  const heard = [bridge!.addListener('LiveUpdate', 'found', ((e: { size: number }) => {
    found = true;
    if (!waiting) return;
    screen.say(`发现新版本，正在准备（${mb(e.size)} MB）…`);
    offer(true);
  }) as (data: never) => void), bridge!.addListener('LiveUpdate', 'progress', ((e: { done: number; total: number }) => {
    if (!waiting) return;
    screen.say(`正在下载新版本 ${mb(e.done)} / ${mb(e.total)} MB`);
    screen.progress(e.total ? e.done / e.total : 1);
  }) as (data: never) => void)];

  screen.say('正在检查更新…');
  setTimeout(() => { if (!found && waiting) { waiting = false; proceed(); } }, navigator.onLine === false ? 0 : CHECK_WAIT_MS);

  call<SyncResult>('sync', { url: SITE }).then(async (res) => {
    if (res.status === 'shell' && res.apk) offerInstaller(res.apk);
    if (res.status !== 'ready') return;
    if (!waiting) { laterReady?.(); pendingRestart = true; return; }
    screen.say('更新好了，正在进入新版本…');
    screen.progress(1);
    offer(false);
    const done = await call<{ applied: boolean }>('apply');
    if (done.applied) return new Promise<void>(() => {});   // the app reloads the page: hold the loading screen
  }).catch((err) => {
    console.warn('app: update check failed', err);          // offline or the site is unreachable: play what is here
  }).then(() => { waiting = false; offer(false); proceed(); });

  await gate;
  for (const h of heard) void h?.remove?.();       // the bridge belongs to the outer page: nothing of the island stays in it
  screen.progress(0, '正在加载…');
}

let pendingRestart = false;

/**
 * Call once the game is running. If an update finished downloading after the player chose not to wait, a small
 * pill offers to restart into it now; otherwise it is used the next time the app is opened.
 */
export function watchForLateUpdate(): void {
  if (!isApp) return;
  const show = () => {
    const pill = document.createElement('button');
    pill.type = 'button'; pill.className = 'app-pill';
    pill.textContent = '新版本已下载好 · 点这里重启生效';
    pill.addEventListener('click', () => { pill.textContent = '正在重启…'; void call('apply'); });
    document.body.append(pill);
    setTimeout(() => pill.classList.add('gone'), 20000);
    setTimeout(() => pill.remove(), 21000);
  };
  if (pendingRestart) show(); else laterReady = show;
}

/** The web code needs a newer wrapper: offer the installer. Installing over the old app keeps the saves. */
function offerInstaller(apk: string): void {
  const a = document.createElement('a');
  a.className = 'app-installer';
  a.href = apk;
  a.textContent = '有新的安装包，点这里下载后安装（存档会保留）';
  document.querySelector('.splash-corner')?.prepend(a);
}

/**
 * The phone's Back button. `handler` returns true when it closed something; when it returns false the app shows
 * "press again to leave" and a second press goes to the home screen.
 */
export function onBack(handler: () => boolean): void {
  (host as unknown as { __appBack?: () => boolean }).__appBack = handler;
}
