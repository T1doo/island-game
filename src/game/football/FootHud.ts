import './football.css';

export interface StripPk { you: boolean[]; them: boolean[] }
export interface StripTarget { left: number; score: number; combo: number }

/** What the football hall writes on the screen: the score strip on top, announcements, the power bar. */
export class FootHud {
  private strip = document.createElement('div');
  private big = document.createElement('div');
  private power = document.createElement('div');
  private last = '';

  constructor() {
    this.strip.className = 'foot-strip'; this.big.className = 'foot-big'; this.power.className = 'foot-power';
    this.big.setAttribute('role', 'status');
    document.getElementById('hud')?.append(this.strip, this.big, this.power);
  }

  private set(html: string): void {
    if (html === this.last) return;
    this.last = html;
    this.strip.classList.toggle('show', !!html);
    if (html) this.strip.innerHTML = html;
  }

  clear(): void { this.set(''); }

  pk(s: StripPk): void {
    const n = Math.max(5, s.you.length, s.them.length), from = Math.max(0, n - 5);
    const marks = (m: boolean[]) => { let h = ''; for (let i = from; i < n; i++) h += `<i class="${m[i] === undefined ? '' : m[i] ? 'in' : 'out'}"></i>`; return `<span class="foot-marks">${h}</span>`; };
    const sum = (m: boolean[]) => m.filter(Boolean).length;
    this.set(`<span class="foot-side">你 ${marks(s.you)}</span><span class="foot-score">${sum(s.you)} : ${sum(s.them)}</span><span class="foot-side">${marks(s.them)} 海鸥队</span>`);
  }

  target(s: StripTarget): void {
    this.set(`<span class="foot-side">限时打靶</span><span class="foot-score${s.left <= 10 ? ' hurry' : ''}">${s.left}<small>秒</small></span><span class="foot-score">${s.score}<small>分</small></span>${s.combo > 1 ? `<span class="foot-side">连中 ×${s.combo}</span>` : ''}`);
  }

  say(big: string, small = '', color = '#fff'): void {
    this.big.innerHTML = '<b></b><span></span>';
    (this.big.firstChild as HTMLElement).textContent = big; (this.big.firstChild as HTMLElement).style.color = color;
    (this.big.lastChild as HTMLElement).textContent = small;
    this.big.classList.remove('show'); void this.big.offsetWidth; this.big.classList.add('show');
  }

  charge(p: number | null): void {
    this.power.classList.toggle('show', p !== null);
    if (p !== null) this.power.style.setProperty('--p', `${(p * 100).toFixed(1)}%`);
  }
}
