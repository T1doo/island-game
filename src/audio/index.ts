import type * as THREE from 'three';
import type { GameAssets } from '../core/Assets';
import type { World } from '../world/World';
import { AudioEngine, MusicPlayer, type AudioSettings, type Bus, type PlayOpts } from './AudioEngine';
import { AudioPanel } from './AudioPanel';
import { Soundscape, type AudioFrame, type Emitter, type EmitterOpts, type Surface } from './Soundscape';
import type { LoopName, ShotName } from './sounds.gen';

export type { AudioFrame, AudioSettings, Bus, Emitter, EmitterOpts, PlayOpts, Surface, LoopName, ShotName };

/**
 * Everything that makes noise. One instance lives on the Game as `game.audio`.
 *
 * Game code calls unlock() from the start button and update() once a frame; the ambience, footsteps,
 * splashes and music follow from the frame data on their own. Other systems can use the hooks:
 *
 *   audio.play('pop')                                   // UI / pickup one-shot (see SHOTS in sounds.gen.ts)
 *   audio.playAt('rustle', x, y, z)                     // one-shot somewhere in the world
 *   audio.playFootstep('wood')                          // a step on a surface (see Surface in Ground.ts)
 *   const fire = audio.addEmitter('fire', x, y, z, { ref: 2.5, max: 30 }); fire.active = lit;
 *   audio.setVolume('music', 0.4); audio.getVolume('sfx'); audio.toggleMute(); audio.onChange(cb)
 *   audio.engine.output('voice')                        // where speech goes: its own slider (说话声)
 *   audio.duck(0.5, 1.5)                                // …and call this per syllable so the music makes room
 */
export class AudioSystem {
  readonly engine = new AudioEngine();
  readonly music = new MusicPlayer(this.engine);
  readonly scape: Soundscape;
  readonly panel: AudioPanel | null;

  /** `plants` is the vegetation's instance table; with it, bushes, ferns and fallen branches make their own sounds. */
  constructor(world: World, assets: GameAssets, opts: { ui?: boolean; plants?: Record<string, number[]> } = {}) {
    this.scape = new Soundscape(this.engine, world, assets, opts.plants);
    this.panel = opts.ui === false ? null : new AudioPanel(this);
  }

  /** Call from a user gesture (the start button). Browsers stay silent until then. */
  unlock(): void { this.engine.unlock(); }

  update(dt: number, frame: AudioFrame): void {
    if (!this.engine.ctx) return;
    this.scape.update(dt, frame);
    this.engine.updateDuck();
    // the laid-back set takes over from sunset to first light
    this.music.update(dt, frame.hour < 5.6 || frame.hour > 18.4);
  }

  // ---- hooks for the rest of the game
  play(name: ShotName, opts?: PlayOpts): void { this.engine.play(name, opts); }
  /** `ref`: full volume within this many metres; `max`: silent beyond; `rate`: playback speed (pitch); `variant`: which take, from 0; `tuned`: keep the pitch exact */
  playAt(name: ShotName, x: number, y: number, z: number, volume = 1, ref = 4, max = 60, rate = 1, variant?: number, tuned = false): void { this.scape.playAt(name, x, y, z, volume, ref, max, rate, variant, tuned); }
  playFootstep(surface: Surface, volume = 1): void { this.scape.footstep(surface, volume); }
  surfaceAt(pos: THREE.Vector3, time: number): Surface { return this.scape.surfaceAt(pos.x, pos.z, pos.y, time); }
  addEmitter(loop: LoopName, x: number, y: number, z: number, opts?: EmitterOpts): Emitter { return this.scape.addEmitter(loop, x, y, z, opts); }
  removeEmitter(e: Emitter): void { this.scape.removeEmitter(e); }

  /** Lightning struck `far` metres away: the thunder takes its time to arrive, and rolls when it comes from afar. */
  thunder(far: number, at: THREE.Vector3): void { this.scape.thunder(far, at.x, at.z); }

  // ---- volume (0..1 slider positions), saved in the browser
  get settings(): Readonly<AudioSettings> { return this.engine.settings; }
  getVolume(bus: Bus): number { return this.engine.getVolume(bus); }
  setVolume(bus: Bus, v: number): void { this.engine.setVolume(bus, v); }
  setMuted(m: boolean): void { this.engine.setMuted(m); }
  toggleMute(): boolean { return this.engine.toggleMute(); }
  onChange(cb: (s: AudioSettings) => void): () => void { return this.engine.onChange(cb); }
  skipTrack(): void { this.music.skip(); }
  /** Pull the music down while someone speaks: to `depth` of its level until `hold` seconds after the latest call. */
  duck(depth = 0.5, hold = 1.5): void { this.engine.duck(depth, hold); }
}
