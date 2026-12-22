import type { Player } from '../player/Player';

/** The beat of the player's dance, for animals that move to it. */
export class Rhythm {
  /** the player is dancing; for how many seconds, and how long the last dance was */
  on = false; t = 0;
  /** beats since it began (a whole number on every beat; goes on across rounds and changes of the dance), and since the last frame */
  beats = 0; step = 0;
  private at = 0; private clip = '';

  update(dt: number, player: Player): void {
    const c = player.character, b = player.state === 'pose' && player.anim === 'dance' ? c.danceBeat : null;
    this.step = 0;
    if (player.state !== 'pose' || player.anim !== 'dance') { this.on = false; return; }
    if (!this.on) { this.on = true; this.t = this.beats = 0; this.clip = ''; }
    this.t += dt;
    if (!b) return;
    if (this.clip !== c.danceClip) { this.clip = c.danceClip; this.at = b.at; const to = b.at - Math.floor(b.at) - (this.beats - Math.floor(this.beats)); this.step = to < -0.02 ? to + 1 : Math.max(0, to); }
    else { let d = b.at - this.at; if (d < -b.round / 2) d += b.round; this.step = Math.max(0, d); this.at = b.at; }
    this.beats += this.step;
  }
}
