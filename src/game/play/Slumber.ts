import type { Player } from '../../player/Player';

export interface SlumberCtx {
  player: Player;
  hour(): number;
  /** let the day go on to this hour; one that has passed already is tomorrow's */
  sleepTill(h: number): void;
  notify(text: string): void;
}
const MORNING = 6.6, EVENING = 17.3;
/** seconds: the eyes shut, it is dark, they open */
const SHUT = 1.0, DARK = 0.8, OPEN = 1.3;

/** Sleeping in a proper bed: one's own, or one in a villa or the hotel. By day until the evening, by night until dawn. */
export class Slumber {
  private dark = document.createElement('div');
  private bed: string | null = null;
  private own = false;
  private left = 0;
  private night = true;
  /** called in the dark, when it is later already and the player still lies in bed; `own`: in a bed of the player's own house */
  onDark: (night: boolean, own: boolean) => void = () => {};
  /** what is said on waking up at home */
  words: ((night: boolean) => string) | null = null;

  constructor(private ctx: SlumberCtx) {
    this.dark.className = 'bd-night';
    this.dark.append(document.createElement('i'), document.createElement('i'));
    document.body.append(this.dark);
  }

  /** The player has lain down in a bed; `where` is how the hint line puts it. */
  lie(where: string, own = false): void { this.bed = where; this.own = own; }

  update(dt: number): void {
    const how = this.ctx.player.posing, inBed = how === 'lie' || how === 'bed';
    if (this.bed && !inBed) this.bed = null;
    if (this.left <= 0) return;
    const was = this.left;
    this.left -= dt;
    const shut = OPEN * 0.4;
    if (this.left > shut) this.ctx.player.character.face({ blink: 1 }); else if (was > shut) this.ctx.player.character.face({});
    if (was > OPEN && this.left <= OPEN) {
      this.ctx.sleepTill(this.night ? MORNING : EVENING);
      if (inBed) this.onDark(this.night, this.own);
      this.dark.classList.remove('on');
    }
    if (this.left <= 0) this.ctx.notify(this.own && this.words ? this.words(this.night) : this.night ? '天亮了，睡得真好' : '睡醒了，太阳快下山了');
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.bed || this.left > 0) return;
    const h = this.ctx.hour(), night = h > EVENING - 0.6 || h < MORNING - 0.4;
    offer(night ? '睡到天亮' : '午睡到傍晚', () => { this.night = night; this.left = SHUT + DARK + OPEN; this.dark.classList.add('on'); });
    hint(`${this.bed} · 按移动键起身`);
  }
}
