/** Seconds of play that one judgement is made from, and how many of the last frames it can hold at most. */
const SPAN = 2, MOST = 512;

/**
 * Decides when "auto" quality takes a step on its ladder: down while the frames are slow, back up while there is room.
 * It goes by the median frame, not by the average: a stall while something loads says nothing about what a picture costs, and
 * changing the level because of it only adds another stall (the shadow map and the render targets are made again).
 * A step up that turns out to be too much is not tried again for a while, and for longer each time, so the picture does
 * not keep flipping between two levels.
 */
export class Pace {
  private readonly times = new Float32Array(MOST);
  private n = 0;
  private since = 0;
  private last = 0;
  private good = 0;
  private ceiling = -1;
  private until = 0;
  private wait = 30;

  /** Nothing is judged across a pause (a menu, the map). */
  pause(): void { this.since = 0; }

  /**
   * One frame at `now` (ms) on `level` of a ladder whose last level is `lowest`; returns the level to go on with.
   * `settling`: a moment in which much is still loading. Only frames that are slow throughout count then, and nothing goes up.
   */
  frame(now: number, level: number, lowest: number, settling: boolean): number {
    if (!this.since) { this.since = this.last = now; this.n = 0; return level; }
    if (this.n < MOST) this.times[this.n++] = now - this.last;
    this.last = now;
    const span = (now - this.since) / 1000;
    if (span < SPAN) return level;
    const n = this.n, median = this.times.subarray(0, n).sort()[n >> 1];
    this.since = now; this.n = 0;
    if (span > SPAN * 2) return level;          // the page was in the background, or something else held it up
    const fps = 1000 / Math.max(median, 0.1);
    if (fps < (settling ? 35 : 50)) {
      this.good = 0;
      if (level >= lowest) return level;
      if (this.ceiling === level) this.wait = Math.min(480, this.wait * 2);      // the same step failed again
      this.ceiling = level; this.until = now + this.wait * 1000;
      return Math.min(lowest, level + (fps < 30 ? 2 : 1));
    }
    if (settling) return level;
    if (fps > 57 && level > 0 && ++this.good >= 2 && (level - 1 > this.ceiling || now > this.until)) { this.good = 0; return level - 1; }
    return level;
  }
}
