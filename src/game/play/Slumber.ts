import type { Player } from '../../player/Player';

/** Sleeping till dawn in a proper bed: one's own, or one in a villa or the hotel. The picture goes dark, and it is morning. */
export class Slumber {
  private dark = document.createElement('div');
  private bed: string | null = null;
  private left = 0;
  /** called in the dark, when it is morning already and the player still lies in bed */
  onDawn: () => void = () => {};

  constructor(private ctx: { player: Player; setHour(h: number): void; notify(text: string): void }) {
    this.dark.className = 'bd-night';
    document.body.append(this.dark);
  }

  /** The player has lain down in a bed; `where` is how the hint line puts it. */
  lie(where: string): void { this.bed = where; }

  update(dt: number): void {
    const inBed = this.ctx.player.posing === 'lie';
    if (this.bed && !inBed) this.bed = null;
    if (this.left <= 0) return;
    const was = this.left;
    this.left -= dt;
    if (was > 1.2 && this.left <= 1.2) { this.ctx.setHour(6.6); if (inBed) this.onDawn(); this.dark.classList.remove('on'); }
    if (this.left <= 0) this.ctx.notify('天亮了，睡得真好');
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.bed || this.left > 0) return;
    offer('睡到天亮', () => { this.left = 2.6; this.dark.classList.add('on'); });
    hint(`${this.bed} · 按移动键起身`);
  }
}
