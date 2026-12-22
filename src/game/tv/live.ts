import type { Station } from './stations';

/**
 * One live broadcast in the platform's own embedded player (an <iframe>). Created only once a station is chosen, so
 * nothing is downloaded before that; `destroy` ends the broadcast and its traffic.
 */
export type LiveEvent = 'ready' | 'playing' | 'tap' | 'failed';
export interface LivePlayer { setVolume(v: number): void; destroy(): void }

/** Enough rights for the players, but not the one to send the game's own page somewhere else. */
const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms';
/** How long a player may take to report back before the station counts as unreachable. */
const WAIT_MS = 14000;
/** A player that is ready but silent this long probably waits for a tap (browsers may refuse to start sound). */
const TAP_MS = 7000;

function frame(host: HTMLElement, src: string, title: string): HTMLIFrameElement {
  const f = document.createElement('iframe');
  f.title = title;
  f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
  f.allowFullscreen = true;
  f.referrerPolicy = 'strict-origin-when-cross-origin';      // YouTube refuses to play without knowing the site
  f.setAttribute('sandbox', SANDBOX);
  f.src = src;
  host.append(f);
  return f;
}

export function openLive(station: Station, host: HTMLElement, volume: number, on: (e: LiveEvent) => void): LivePlayer {
  return station.kind === 'bilibili' ? openBilibili(station, host, volume, on) : openYouTube(station, host, volume, on);
}

// ---------------------------------------------------------------- YouTube
interface YtPlayer { setVolume(v: number): void; mute(): void; unMute(): void; playVideo(): void; destroy(): void }
interface YtApi { Player: new (el: HTMLElement, o: { events: Record<string, (e: { data: number; target: YtPlayer }) => void> }) => YtPlayer }
let api: Promise<YtApi> | null = null;

/** YouTube's script for talking to its player. Loaded with the first YouTube station, and again after a failure. */
function youTubeApi(): Promise<YtApi> {
  if (api) return api;
  const w = window as unknown as { YT?: YtApi; onYouTubeIframeAPIReady?: () => void };
  const job = new Promise<YtApi>((resolve, reject) => {
    if (w.YT?.Player) { resolve(w.YT); return; }
    const s = document.createElement('script');
    const giveUp = (): void => { window.clearTimeout(timer); s.remove(); reject(new Error('YouTube cannot be reached')); };
    const timer = window.setTimeout(giveUp, WAIT_MS);
    w.onYouTubeIframeAPIReady = () => { window.clearTimeout(timer); resolve(w.YT!); };
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = giveUp;
    document.head.append(s);
  });
  api = job;
  job.catch(() => { api = null; });
  return job;
}

function openYouTube(station: Station, host: HTMLElement, volume: number, on: (e: LiveEvent) => void): LivePlayer {
  let player: YtPlayer | null = null, f: HTMLIFrameElement | null = null, over = false, level = volume, timer = 0;
  const wait = (ms: number, fn: () => void): void => { window.clearTimeout(timer); timer = window.setTimeout(() => { if (!over) fn(); }, ms); };
  const apply = (): void => { if (level <= 0) player?.mute?.(); else { player?.unMute?.(); player?.setVolume?.(Math.round(level * 100)); } };
  const clear = (): void => { try { player?.destroy(); } catch { /* not ready yet */ } player = null; f?.remove(); f = null; };
  // first the station's round-the-clock broadcast; when that has ended, whatever the channel has live now
  const tries = [`${station.ref}?`, ...(station.channel ? [`live_stream?channel=${station.channel}&`] : [])];
  const next = (yt: YtApi): void => {
    clear();
    const path = tries.shift();
    if (!path) { window.clearTimeout(timer); on('failed'); return; }
    f = frame(host, `https://www.youtube.com/embed/${path}autoplay=1&playsinline=1&rel=0&hl=zh-CN&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`, station.name);
    wait(WAIT_MS, () => next(yt));
    const mine = f, current = (): boolean => !over && f === mine;
    player = new yt.Player(f, {
      events: {
        onReady: () => { if (!current()) return; on('ready'); apply(); player?.playVideo?.(); wait(TAP_MS, () => on('tap')); },
        onStateChange: (e) => {
          if (!current()) return;
          if (e.data === 1) { window.clearTimeout(timer); on('playing'); } else if (e.data === 0) next(yt);
        },
        onAutoplayBlocked: () => { if (current()) { window.clearTimeout(timer); on('tap'); } },
        onError: () => { if (current()) next(yt); },
      },
    });
  };
  youTubeApi().then((yt) => { if (!over) next(yt); }, () => { if (!over) on('failed'); });
  return {
    setVolume: (v) => { level = v; apply(); },
    destroy: () => { over = true; window.clearTimeout(timer); clear(); },
  };
}

// ---------------------------------------------------------------- bilibili
const BILI = 'https://www.bilibili.com';

/** The live room player documented at https://live.bilibili.com/p/html/bilibili-live-player/docs/player-activity.html */
function openBilibili(station: Station, host: HTMLElement, volume: number, on: (e: LiveEvent) => void): LivePlayer {
  let over = false, level = volume, timer = 0;
  const f = frame(host, `${BILI}/blackboard/live/live-activity-player.html?cid=${station.ref}&danmaku=0&recommend=0&quality=1&send=0&entrance=1&mute=0`, station.name);
  const say = (type: string, value: unknown): void => { f.contentWindow?.postMessage(`setPlayer-${JSON.stringify({ type, value })}`, BILI); };
  const apply = (): void => say('changeVolume', { volume: Math.round(level * 100) });
  // a room with nothing on the air says nothing at all, just like a site that cannot be reached
  timer = window.setTimeout(() => { if (!over) on('failed'); }, WAIT_MS);
  const hear = (e: MessageEvent): void => {
    if (over || e.origin !== BILI || e.source !== f.contentWindow || typeof e.data !== 'string' || !e.data.startsWith('playerOperation-')) return;
    let m: { type?: string; value?: { status?: number } };
    try { m = JSON.parse(e.data.slice('playerOperation-'.length)); } catch { return; }
    if (m.type === 'liveStateChange' && m.value?.status === 0) { window.clearTimeout(timer); on('failed'); }
    else if (m.type === 'playing') { window.clearTimeout(timer); on('playing'); apply(); }
    else if (m.type === 'MutePlay' || m.type === 'NotAutoPlay') { window.clearTimeout(timer); on('tap'); }
  };
  window.addEventListener('message', hear);
  return {
    setVolume: (v) => { level = v; apply(); },
    destroy: () => { over = true; window.clearTimeout(timer); window.removeEventListener('message', hear); f.remove(); },
  };
}
