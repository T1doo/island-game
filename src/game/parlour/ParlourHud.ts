import './parlour.css';

/** The colours of the billiard balls 1 to 8, as painted by tools/villa/make_balls.py. */
const BALLS = ['', '#f2b90c', '#1642a8', '#c92a1e', '#4d2a86', '#e8681c', '#12703f', '#7c1d22', '#15161a'];
export const ballMark = (n: number, gone = false): string => `<i class="pl-ball${n > 8 ? ' half' : ''}${gone ? ' gone' : ''}" style="--c:${BALLS[n > 8 ? n - 8 : n]}">${n}</i>`;

/** The score strip of the games room, its announcements and the power bar. */
export class ParlourHud {
  private strip = document.createElement('div');
  private big = document.createElement('div');
  private power = document.createElement('div');
  private last = '';

  constructor() {
    this.strip.className = 'pl-strip'; this.big.className = 'pl-big'; this.power.className = 'pl-power';
    this.big.setAttribute('role', 'status');
    document.getElementById('hud')?.append(this.strip, this.big, this.power);
  }

  /** `turn`: whose turn it is, 0 or 1 (-1: nobody's). The parts are HTML of our own making. */
  score(left: string, middle: string, right: string, turn = -1): void {
    const html = `<span class="pl-side${turn === 0 ? ' on' : ''}">${left}</span><span class="pl-mid">${middle}</span><span class="pl-side${turn === 1 ? ' on' : ''}">${right}</span>`;
    if (html === this.last) return;
    this.last = html;
    this.strip.innerHTML = html;
    this.strip.classList.add('show');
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

  clear(): void { this.last = ''; this.strip.classList.remove('show'); this.charge(null); }
}
