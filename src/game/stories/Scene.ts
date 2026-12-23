import type { Player } from '../../player/Player';
import type { Islanders } from '../npc/Islanders';
import type { Npc } from '../npc/Npc';
import type { ThingId } from '../npc/wear';

/** A moment of a scene: who strikes which pose and looks where, who says something, and how long until the next one. */
export interface Beat {
  pose?: Record<string, string | { clip: string; hold?: readonly ThingId[] }>;
  /** whom or what somebody turns to: another one of them, or a place */
  turn?: Record<string, string | { x: number; z: number }>;
  /** where somebody goes, a step or two at the most */
  go?: Record<string, { x: number; z: number }>;
  who?: string; say?: string;
  /** seconds after that (and after what is said) */
  wait?: number;
  act?: () => void;
}
interface Play { cast: Map<string, Npc>; beats: Beat[]; at: { x: number; y: number; z: number }; reach: number; over: (whole: boolean) => void }

/**
 * Two or three residents playing something out while the player stands by. Nobody is held: whoever walks off breaks it up,
 * and it begins again when they are back (the story sees to that). Nothing else is said meanwhile and no names hang about.
 */
export class Scene {
  private now: Play | null = null;
  private next = 0; private left = 0;
  private speaker: Npc | null = null; private speech = 0;
  private turns = new Map<Npc, { x: number; z: number }>();
  private ways = new Map<Npc, { x: number; z: number }>();

  constructor(private npcs: Islanders, private player: Player) {}

  get on(): boolean { return this.now !== null; }

  /** `over` is told whether it was played to the end. False when somebody of the cast is not free. */
  play(cast: string[], beats: Beat[], at: { x: number; y: number; z: number }, over: (whole: boolean) => void, reach = 24): boolean {
    if (this.now) return false;
    const all = new Map<string, Npc>();
    for (const id of cast) { const n = this.npcs.byId(id); if (!n || n.hidden || n.away || n.talking) return false; all.set(id, n); }
    this.npcs.hushAll();
    for (const n of all.values()) { n.staged = true; const first = beats[0].pose?.[n.def.id]; n.cue = !first ? { clip: 'idle' } : typeof first === 'string' ? { clip: first } : first; n.lookAt = null; this.npcs.met(n); }
    // the first words are fetched while they still get into place
    for (const b of beats) if (b.who && b.say) this.npcs.voices.prepare(b.who, b.say);
    this.now = { cast: all, beats, at, reach, over };
    this.next = 0; this.left = 0; this.turns.clear(); this.ways.clear();
    return true;
  }

  /** Break it off. */
  stop(whole = false): void {
    const p = this.now;
    if (!p) return;
    this.now = null; this.hush();
    for (const n of p.cast.values()) { n.staged = false; n.cue = null; n.lookAt = null; }
    if (!whole) this.npcs.hushAll();
    p.over(whole);
  }
  private hush(): void { if (this.speaker) { this.speaker.speaking = false; this.speaker = null; } }

  update(dt: number): void {
    const p = this.now;
    if (!p) return;
    const q = this.player.pos;
    if (Math.hypot(q.x - p.at.x, q.z - p.at.z) > p.reach || Math.abs(q.y - p.at.y) > 9 || [...p.cast.values()].some((n) => n.talking)) { this.stop(); return; }
    this.npcs.watch(1);
    if (this.speaker && (this.speech -= dt) <= 0) this.hush();
    for (const [n, at] of this.turns) {
      const off = Math.atan2(at.x - n.pos.x, at.z - n.pos.z) - n.yaw;
      n.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * 4));
    }
    for (const [n, to] of this.ways) {
      const dx = to.x - n.pos.x, dz = to.z - n.pos.z, d = Math.hypot(dx, dz), step = Math.min(d, Math.max(0.12, Math.min(0.75, d * 2.4)) * dt);
      if (d < 0.004) { this.ways.delete(n); continue; }
      n.pos.x += dx / d * step; n.pos.z += dz / d * step;
    }
    this.left -= dt;
    while (this.left <= 0) {
      const b = p.beats[this.next++];
      if (!b) { this.stop(true); return; }
      this.step(p, b);
      if (this.now !== p) return;
    }
  }

  private step(p: Play, b: Beat): void {
    for (const [id, what] of Object.entries(b.pose ?? {})) { const n = p.cast.get(id); if (n) n.cue = typeof what === 'string' ? { clip: what } : what; }
    for (const [id, to] of Object.entries(b.turn ?? {})) {
      const n = p.cast.get(id), other = typeof to === 'string' ? p.cast.get(to) : null, at = other ? other.pos : typeof to === 'string' ? null : to;
      if (!n || !at) continue;
      this.turns.set(n, at);
      n.lookAt = other ? other.headAt(other.pos.clone()) : null;
    }
    for (const [id, to] of Object.entries(b.go ?? {})) { const n = p.cast.get(id); if (n) this.ways.set(n, to); }
    this.left = b.wait ?? 0;
    const n = b.who ? p.cast.get(b.who) : null;
    if (n && b.say) {
      this.hush();
      const long = this.npcs.call(n, b.say) || 1.5 + b.say.length * 0.17;
      this.speaker = n; this.speech = long; n.speaking = true;
      this.left += long;
    }
    b.act?.();
  }
}
