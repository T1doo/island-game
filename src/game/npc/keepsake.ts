/** Something the player left behind that turns up again on a later day: kept in the browser, and grown a day older every dawn. */
export class Keepsake<T> {
  value: T | null = null;
  /** a night has passed since */
  ripe = false;
  private hour = -1;
  constructor(private key: string, private persist: boolean) {
    if (!persist) return;
    // from an earlier visit: that was yesterday
    try { const s = localStorage.getItem(key); if (s) { this.value = JSON.parse(s) as T; this.ripe = true; } } catch { this.value = null; }
  }
  keep(value: T): void { this.value = value; this.ripe = false; this.save(); }
  save(): void { if (this.persist) { try { localStorage.setItem(this.key, JSON.stringify(this.value)); } catch { /* full or private: only for this visit */ } } }
  /** Returns true at the moment a new day begins. */
  update(hour: number): boolean {
    const dawn = this.hour >= 0 && this.hour < 5 && hour >= 5 || this.hour > hour + 1 && hour >= 5;
    this.hour = hour;
    if (dawn && this.value) this.ripe = true;
    return dawn;
  }
}
