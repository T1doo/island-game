import { LOOPS, MUSIC, SHOTS, type LoopName, type MusicName, type ShotName } from './sounds.gen';

const BASE = import.meta.env.BASE_URL;
const STORE_KEY = 'island.audio.v1';

export type Bus = 'master' | 'music' | 'ambience' | 'sfx' | 'voice';
/** the buses sound can be sent to (master is only a volume) */
export type MixBus = Exclude<Bus, 'master'>;
export interface AudioSettings { master: number; music: number; ambience: number; sfx: number; voice: number; muted: boolean }
export const DEFAULT_SETTINGS: AudioSettings = { master: 0.8, music: 0.5, ambience: 0.8, sfx: 0.8, voice: 0.8, muted: false };

export interface PlayOpts {
  /** 0..1, default 1 */
  volume?: number;
  /** playback rate, default 1 */
  rate?: number;
  /** -1 (left) .. 1 (right) */
  pan?: number;
  /** seconds from now */
  delay?: number;
  /** low-pass cutoff in Hz (for far or muffled sounds) */
  lowpass?: number;
  bus?: 'sfx' | 'ambience' | 'voice';
  /** force one variation (0-based) instead of a random one */
  variant?: number;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** slider position → gain; squared so the lower half of the slider is useful */
const curve = (v: number) => clamp01(v) ** 2;
/** makes the default slider positions (0.8 master × 0.8 bus) come out at unity; the limiter catches the top of the range */
const MASTER_BOOST = 1 / (0.8 ** 2 * 0.8 ** 2);

function loadSettings(): AudioSettings {
  const s = { ...DEFAULT_SETTINGS };
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Partial<AudioSettings>;
    for (const k of ['master', 'music', 'ambience', 'sfx', 'voice'] as const) if (typeof raw[k] === 'number' && isFinite(raw[k]!)) s[k] = clamp01(raw[k]!);
    if (typeof raw.muted === 'boolean') s.muted = raw.muted;
  } catch { /* private mode or bad JSON: keep defaults */ }
  return s;
}

interface Sample { buffer: AudioBuffer; offset: number }

/**
 * Web Audio plumbing: context, mix buses, volume settings, sample loading, one-shots.
 * Nothing here knows about the game world; see Soundscape for that.
 *
 *   sfx, voice ─┐
 *   ambience ───┴─ worldFilter ──────┐
 *   music ─ duck ─ musicFilter ──────┴─ master ─ limiter ─ speakers
 *
 * `duck` pulls the music down while somebody is talking (see duck()).
 */
export class AudioEngine {
  ctx: AudioContext | null = null;
  readonly settings: AudioSettings = loadSettings();
  private listeners = new Set<(s: AudioSettings) => void>();
  private master: GainNode | null = null;
  private buses: Record<MixBus, GainNode> | null = null;
  private ducker: GainNode | null = null;
  private duckDepth = 1; private duckUntil = 0; private duckApplied = 1;
  private worldFilter: BiquadFilterNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private cache = new Map<string, Promise<Sample | null>>();
  private samples = new Map<string, Sample>();
  private lastVariant = new Map<string, number>();
  private underwater = -1;
  private unlockCallbacks: (() => void)[] = [];
  private hidden = false;

  constructor() {
    // Browsers only allow sound after a user gesture; keep trying until the context runs.
    const kick = () => { if (this.ctx && this.ctx.state === 'suspended' && !this.hidden) void this.ctx.resume().catch(() => {}); };
    for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(ev, kick, { passive: true });
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.hidden;
      if (!this.ctx) return;
      if (this.hidden) void this.ctx.suspend().catch(() => {});
      else void this.ctx.resume().catch(() => {});
      for (const cb of this.visibilityCallbacks) cb(this.hidden);
    });
  }
  private visibilityCallbacks: ((hidden: boolean) => void)[] = [];
  onVisibility(cb: (hidden: boolean) => void): void { this.visibilityCallbacks.push(cb); }

  /** Create the audio graph. Call from a click/key handler. Safe to call more than once. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      let ctx: AudioContext;
      try { ctx = new Ctor({ latencyHint: 'interactive' }); } catch { return; }
      this.ctx = ctx;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -9; limiter.knee.value = 9; limiter.ratio.value = 8; limiter.attack.value = 0.004; limiter.release.value = 0.22;
      const master = ctx.createGain();
      master.connect(limiter); limiter.connect(ctx.destination);
      this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 2048;
      limiter.connect(this.analyser);
      const worldFilter = ctx.createBiquadFilter(); worldFilter.type = 'lowpass'; worldFilter.frequency.value = 20000; worldFilter.Q.value = 0.4;
      const musicFilter = ctx.createBiquadFilter(); musicFilter.type = 'lowpass'; musicFilter.frequency.value = 20000; musicFilter.Q.value = 0.4;
      worldFilter.connect(master); musicFilter.connect(master);
      const mk = (to: AudioNode) => { const g = ctx.createGain(); g.connect(to); return g; };
      this.ducker = mk(musicFilter);
      this.buses = { music: mk(this.ducker), ambience: mk(worldFilter), sfx: mk(worldFilter), voice: mk(worldFilter) };
      this.master = master; this.worldFilter = worldFilter; this.musicFilter = musicFilter;
      this.applySettings(0);
      for (const cb of this.unlockCallbacks) cb();
      this.unlockCallbacks.length = 0;
    }
    if (this.ctx.state === 'suspended' && !this.hidden) void this.ctx.resume().catch(() => {});
  }
  /** Run once the audio graph exists (immediately if it already does). */
  whenUnlocked(cb: () => void): void { if (this.ctx) cb(); else this.unlockCallbacks.push(cb); }

  get running(): boolean { return this.ctx?.state === 'running'; }
  get now(): number { return this.ctx ? this.ctx.currentTime : 0; }
  bus(name: MixBus): GainNode { return this.buses![name]; }

  // ------------------------------------------------------------------ settings
  getVolume(bus: Bus): number { return this.settings[bus]; }
  setVolume(bus: Bus, v: number): void { this.settings[bus] = clamp01(v); this.changed(); }
  setMuted(m: boolean): void { this.settings.muted = m; this.changed(); }
  toggleMute(): boolean { this.setMuted(!this.settings.muted); return this.settings.muted; }
  resetSettings(): void { Object.assign(this.settings, DEFAULT_SETTINGS); this.changed(); }
  /** Subscribe to volume/mute changes; returns an unsubscribe function. */
  onChange(cb: (s: AudioSettings) => void): () => void { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; }

  /** Turns the music and the island down (0..1) while something else is being listened to. Not saved. */
  setDuck(level: number): void { if (level === this.focus) return; this.focus = level; this.applySettings(0.35); }
  private focus = 1;

  private changed(): void {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
    this.applySettings(0.04);
    for (const cb of this.listeners) cb(this.settings);
  }
  private applySettings(tau: number): void {
    if (!this.ctx || !this.master || !this.buses) return;
    const t = this.ctx.currentTime, s = this.settings;
    const set = (p: AudioParam, v: number) => { if (tau > 0) p.setTargetAtTime(v, t, tau); else p.value = v; };
    set(this.master.gain, s.muted ? 0 : curve(s.master) * MASTER_BOOST);
    set(this.buses.music.gain, curve(s.music) * this.focus);
    set(this.buses.ambience.gain, curve(s.ambience) * this.focus);
    set(this.buses.sfx.gain, curve(s.sfx));
    set(this.buses.voice.gain, curve(s.voice));
  }
  /**
   * Make room for speech: the music drops to `depth` of its level (1 = untouched), stays there until `hold`
   * seconds after the latest call, then comes back. Call it for every syllable or line that should be heard.
   */
  duck(depth = 0.5, hold = 1.5): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.duckDepth = t < this.duckUntil ? Math.min(this.duckDepth, clamp01(depth)) : clamp01(depth);
    this.duckUntil = Math.max(this.duckUntil, t + hold);
  }
  /** Once a frame: moves the music towards its ducked or full level. */
  updateDuck(): void {
    if (!this.ctx || !this.ducker) return;
    const t = this.ctx.currentTime, target = t < this.duckUntil ? this.duckDepth : 1;
    if (Math.abs(target - this.duckApplied) < 0.01) return;
    // down quickly so the first word is clear, back up gently
    this.ducker.gain.setTargetAtTime(target, t, target < this.duckApplied ? 0.09 : 0.5);
    this.duckApplied = target;
  }
  /** how far the music is pulled down right now, 1 = not at all (for tests) */
  get ducked(): number { return this.ctx && this.ctx.currentTime < this.duckUntil ? this.duckDepth : 1; }

  get musicAudible(): boolean { return !this.settings.muted && this.settings.master > 0.001 && this.settings.music > 0.001; }

  /** 0 = in the air, 1 = head under water: muffles the world and, less so, the music. */
  setUnderwater(amount: number): void {
    if (!this.ctx || !this.worldFilter || !this.musicFilter) return;
    const a = clamp01(amount);
    if (Math.abs(a - this.underwater) < 0.01) return;
    this.underwater = a;
    const t = this.ctx.currentTime;
    this.worldFilter.frequency.setTargetAtTime(20000 * (560 / 20000) ** a, t, 0.06);
    this.musicFilter.frequency.setTargetAtTime(20000 * (1500 / 20000) ** a, t, 0.1);
  }

  // ------------------------------------------------------------------ samples
  load(url: string): Promise<Sample | null> {
    let p = this.cache.get(url);
    if (!p) {
      p = fetch(BASE + url)
        .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
        .then((data) => this.ctx!.decodeAudioData(data))
        .then((buffer) => {
          // skip any encoder padding / lead-in so one-shots start on time
          const d = buffer.getChannelData(0);
          let i = 0;
          const limit = Math.min(d.length, Math.floor(buffer.sampleRate * 0.12));
          while (i < limit && Math.abs(d[i]) < 0.004) i++;
          const s: Sample = { buffer, offset: i >= limit ? 0 : Math.max(0, i / buffer.sampleRate - 0.002) };
          this.samples.set(url, s);
          return s;
        })
        .catch((err) => { console.warn('[audio] could not load', url, err); return null; });
      this.cache.set(url, p);
    }
    return p;
  }
  loadLoop(name: LoopName): Promise<Sample | null> { return this.load(`audio/amb/${name}.mp3`); }

  /** Fetch and decode one-shots ahead of time so the first footstep is not silent. */
  preload(names: readonly ShotName[]): void {
    if (!this.ctx) return;
    for (const name of names) for (let i = 1; i <= SHOTS[name]; i++) void this.load(`audio/sfx/${name}_${i}.mp3`);
  }

  makePanner(pan: number): StereoPannerNode | null {
    if (!this.ctx || typeof this.ctx.createStereoPanner !== 'function') return null;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    return p;
  }

  /** Where synthesised sounds (src/game/play/Synth.ts) connect: the bus's input, or null while the sound is off. */
  output(bus: MixBus = 'sfx'): AudioNode | null {
    return this.ctx && this.ctx.state === 'running' && this.buses && !this.settings.muted ? this.buses[bus] : null;
  }

  /** Play a one-shot. Picks a random variation that differs from the previous one. */
  play(name: ShotName, o: PlayOpts = {}): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.buses || this.settings.muted) return;
    const count = SHOTS[name];
    let i = o.variant ?? Math.floor(Math.random() * count);
    if (o.variant === undefined && count > 1 && i === this.lastVariant.get(name)) i = (i + 1 + Math.floor(Math.random() * (count - 1))) % count;
    this.lastVariant.set(name, i);
    const url = `audio/sfx/${name}_${i + 1}.mp3`;
    const s = this.samples.get(url);
    if (!s) { void this.load(url); return; }      // first use: fetch it for next time
    const volume = o.volume ?? 1;
    if (volume <= 0.001) return;
    const src = ctx.createBufferSource();
    src.buffer = s.buffer;
    src.playbackRate.value = o.rate ?? 1;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    let tail: AudioNode = gain;
    const nodes: AudioNode[] = [src, gain];
    if (o.lowpass && o.lowpass < 18000) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lowpass; f.Q.value = 0.5;
      tail.connect(f); tail = f; nodes.push(f);
    }
    if (o.pan) { const p = this.makePanner(o.pan); if (p) { tail.connect(p); tail = p; nodes.push(p); } }
    tail.connect(this.buses[o.bus ?? 'sfx']);
    src.onended = () => { for (const n of nodes) n.disconnect(); };
    src.start(ctx.currentTime + (o.delay ?? 0), s.offset);
  }

  /** Output level right now (RMS, 0..1). Used by tests and the debug overlay. */
  outputLevel(): number {
    if (!this.analyser) return 0;
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / buf.length);
  }
}

/**
 * One looping layer. Set `gain` (0..1), `pan` and `cutoff` every frame and call update();
 * the sample is fetched the first time the layer is needed and the source is stopped when silent.
 */
export class LoopVoice {
  /** target level 0..1 (before trim) */
  gain = 0;
  pan = 0;
  /** low-pass cutoff in Hz; 20000 = open */
  cutoff = 20000;
  /** current smoothed level, for debugging */
  level = 0;
  private gainNode: GainNode | null = null;
  private panNode: StereoPannerNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private sample: Sample | null = null;
  private loading = false;
  private src: AudioBufferSourceNode | null = null;
  private silent = 0;
  private sentGain = -1; private sentPan = -2; private sentCut = -1;

  /**
   * @param trim  static mix level of this layer
   * @param tau   seconds to follow a change of gain
   */
  constructor(private engine: AudioEngine, readonly name: LoopName, private trim: number, private tau = 0.8,
              private bus: 'ambience' | 'sfx' = 'ambience', private filtered = false) {}

  private build(ctx: AudioContext): void {
    this.gainNode = ctx.createGain();
    this.gainNode.gain.value = 0;
    let tail: AudioNode = this.gainNode;
    if (this.filtered) {
      this.filterNode = ctx.createBiquadFilter(); this.filterNode.type = 'lowpass'; this.filterNode.frequency.value = 20000; this.filterNode.Q.value = 0.3;
      tail.connect(this.filterNode); tail = this.filterNode;
    }
    this.panNode = this.engine.makePanner(0);
    if (this.panNode) { tail.connect(this.panNode); tail = this.panNode; }
    tail.connect(this.engine.bus(this.bus));
  }

  update(dt: number): void {
    const ctx = this.engine.ctx;
    if (!ctx) return;
    const k = 1 - Math.exp(-dt / this.tau);
    this.level += (this.gain - this.level) * k;
    if (this.gain <= 0 && this.level < 0.002) this.level = 0;
    const wanted = this.level > 0 || this.gain > 0;
    if (!wanted) {
      this.silent += dt;
      if (this.src && this.silent > 1.5) { try { this.src.stop(); } catch { /* not started */ } this.src.disconnect(); this.src = null; }
      if (this.gainNode && this.sentGain !== 0) { this.gainNode.gain.setTargetAtTime(0, ctx.currentTime, 0.05); this.sentGain = 0; }
      return;
    }
    this.silent = 0;
    if (!this.sample) {
      if (!this.loading) {
        this.loading = true;
        void this.engine.loadLoop(this.name).then((s) => { this.sample = s; });
      }
      this.level = 0;         // fade in from silence once it arrives
      return;
    }
    if (!this.gainNode) this.build(ctx);
    if (!this.src) {
      const src = ctx.createBufferSource();
      src.buffer = this.sample.buffer;
      const len = LOOPS[this.name], lead = 0.12;
      src.loop = true; src.loopStart = lead; src.loopEnd = lead + len;
      src.connect(this.gainNode!);
      src.start(0, lead + Math.random() * len * 0.9);
      this.src = src;
    }
    const t = ctx.currentTime, g = this.level * this.trim;
    if (Math.abs(g - this.sentGain) > 0.0015) { this.gainNode!.gain.setTargetAtTime(g, t, 0.06); this.sentGain = g; }
    if (this.panNode && Math.abs(this.pan - this.sentPan) > 0.01) { this.panNode.pan.setTargetAtTime(Math.max(-1, Math.min(1, this.pan)), t, 0.12); this.sentPan = this.pan; }
    if (this.filterNode && Math.abs(this.cutoff - this.sentCut) > this.sentCut * 0.03) { this.filterNode.frequency.setTargetAtTime(this.cutoff, t, 0.15); this.sentCut = this.cutoff; }
  }
}

type Mood = 'day' | 'night';
const TRACKS = (mood: Mood) => (Object.keys(MUSIC) as MusicName[]).filter((n) => MUSIC[n].mood === mood);
/** quiet between two tracks, seconds: long enough to hear the island, short enough to feel like a holiday */
const GAP: [number, number] = [16, 38];

/** Streams the background music one track at a time, with quiet gaps in between. */
export class MusicPlayer {
  /** title and composer of the track playing right now, or '' */
  nowPlaying = '';
  private el: HTMLAudioElement | null = null;
  private fade: GainNode | null = null;
  private wait = 3.5;                // seconds until the next track starts
  private last: MusicName | null = null;
  // every track of a mood plays once, in a fresh order, before any of them comes round again
  private queue: Record<Mood, MusicName[]> = { day: [], night: [] };
  private playing = false;
  private pausedBySettings = false;
  private listeners = new Set<(title: string) => void>();

  constructor(private engine: AudioEngine) {
    engine.whenUnlocked(() => this.build());
    engine.onVisibility((hidden) => {
      if (!this.el || !this.playing) return;
      if (hidden) this.el.pause(); else if (!this.pausedBySettings) void this.el.play().catch(() => {});
    });
  }
  onTrack(cb: (title: string) => void): void { this.listeners.add(cb); }
  private setTitle(t: string): void { this.nowPlaying = t; for (const cb of this.listeners) cb(t); }

  private build(): void {
    const ctx = this.engine.ctx!;
    const el = new Audio();
    el.preload = 'auto';
    this.fade = ctx.createGain();
    this.fade.connect(this.engine.bus('music'));
    try { ctx.createMediaElementSource(el).connect(this.fade); } catch (e) { console.warn('[audio] music routing failed', e); return; }
    el.addEventListener('ended', () => { this.playing = false; this.setTitle(''); this.wait = GAP[0] + Math.random() * (GAP[1] - GAP[0]); });
    el.addEventListener('error', () => { if (this.playing) { this.playing = false; this.setTitle(''); this.wait = 30; } });
    this.el = el;
  }

  private next(mood: Mood): MusicName {
    const q = this.queue[mood];
    if (!q.length) {
      q.push(...TRACKS(mood));
      for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
      // the new round must not open with the track that just played
      if (q.length > 1 && q[q.length - 1] === this.last) [q[0], q[q.length - 1]] = [q[q.length - 1], q[0]];
    }
    return q.pop()!;
  }

  /** Fade the current track out and start another one shortly. */
  skip(): void {
    if (!this.el || !this.fade || !this.engine.ctx) return;
    const el = this.el;
    if (this.playing) {
      this.fade.gain.setTargetAtTime(0, this.engine.ctx.currentTime, 0.25);
      // unless the next track has already taken over the player by then
      setTimeout(() => { if (!this.playing) el.pause(); }, 900);
      this.playing = false;
      this.setTitle('');
    }
    this.wait = 1.2;
  }

  update(dt: number, night: boolean): void {
    const el = this.el;
    if (!el || !this.fade || !this.engine.running) return;
    const audible = this.engine.musicAudible;
    if (this.playing) {
      // do not stream music nobody can hear; pick it up again when the volume returns
      if (!audible && !this.pausedBySettings) { el.pause(); this.pausedBySettings = true; }
      else if (audible && this.pausedBySettings) { this.pausedBySettings = false; void el.play().catch(() => {}); }
      return;
    }
    if (!audible) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    const name = this.next(night ? 'night' : 'day');
    this.last = name;
    this.playing = true; this.pausedBySettings = false;
    el.src = `${BASE}audio/music/${name}.mp3`;
    const t = this.engine.ctx!.currentTime;
    this.fade.gain.cancelScheduledValues(t);
    this.fade.gain.setValueAtTime(0, t);
    this.fade.gain.linearRampToValueAtTime(1, t + 1.2);
    this.setTitle(`${MUSIC[name].title} · ${MUSIC[name].author}`);
    void el.play().catch(() => { this.playing = false; this.setTitle(''); this.wait = 6; });
  }
}
