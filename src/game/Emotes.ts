import type { Player } from '../player/Player';
import { CARTWHEEL, EMOTES, type Emote } from '../player/character/emotes';
import type { Anim } from '../player/Character';

export interface EmoteHost {
  player: Player;
  /** A dance by its clip, or the next one. */
  dance: (clip?: string) => void;
  /** Whoever a greeting is meant for: the nearest resident, if one is close. */
  neighbour: () => { x: number; z: number } | null;
  /** The way to the camera from the player, or null in first person. */
  toCamera: () => number | null;
}

/** On the ground the body follows the slope: how much (0 upright, 1 lying on it). */
const ALIGN: Record<string, number> = { sit: 0.6, e_hug: 0.6, e_meditate: 0.6, lie: 1, e_belly: 1, e_pushup: 1 };
/** One key goes through several: Z the ways of sitting, X the ways of lying. */
const ROUND: Record<string, string[]> = { KeyZ: ['sit', 'e_hug', 'e_meditate'], KeyX: ['lie', 'e_belly'] };
const ALL = new Map(EMOTES.flatMap((p, page) => p.items.map((e) => [e.clip, { ...e, page }] as const)));

/** Does what the action wheel and the keys ask for. */
export class Emotes {
  private face: number | null = null;
  constructor(private host: EmoteHost) {}

  /** On foot with free hands, or in the middle of another of these. */
  get ready(): boolean {
    const p = this.host.player;
    return !p.frozen && !p.busy && ((p.state === 'ground' && !p.sliding) || this.going);
  }
  private get going(): boolean { const a = this.host.player.posing; return !!a && ALL.has(a) && !this.host.player.poseLock; }

  do(clip: string): boolean {
    const p = this.host.player, e = ALL.get(clip), dance = clip.startsWith('dance');
    if (!e || !this.ready) return false;
    p.crouching = clip === 'crouch' && !p.crouching;
    if (clip === 'crouch') { if (p.state === 'pose') p.endPose(); return true; }
    // greetings and moods are for somebody: the resident close by, otherwise whoever is looking
    this.face = null;
    if (e.page < 2 || clip === 'n_vee') { const n = this.host.neighbour(); this.face = n ? Math.atan2(n.x - p.pos.x, n.z - p.pos.z) : this.host.toCamera(); }
    if (clip === 'e_cartwheel') { if (p.state === 'pose') p.endPose(); p.startDash(clip as Anim, CARTWHEEL.length, p.yaw + Math.PI / 2, CARTWHEEL.speed); }
    else if (dance) this.host.dance(clip === 'dance' ? undefined : clip);
    else p.startPose(clip as Anim, { duration: e.length || undefined, align: ALIGN[clip] });
    p.emote = { name: dance ? 'dance' : clip, at: performance.now() / 1000 };
    return true;
  }

  /** Z and X: the first press sits or lies down, each further one changes how. */
  key(code: 'KeyZ' | 'KeyX'): void {
    const list = ROUND[code], now = list.indexOf(this.host.player.posing ?? '');
    this.do(list[(now + 1) % list.length]);
  }

  /** Before `player.update`: turning to whom it is meant for. */
  update(dt: number): void {
    const p = this.host.player;
    if (this.face === null) return;
    if (p.state !== 'pose' || p.look !== null) { this.face = null; return; }
    const d = Math.atan2(Math.sin(this.face - p.yaw), Math.cos(this.face - p.yaw));
    p.yaw += d * (1 - Math.exp(-dt * 10));
    if (Math.abs(d) < 0.02) this.face = null;
  }
}

export type { Emote };
