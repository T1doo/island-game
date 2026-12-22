import { STOPS } from '../../world/rail/line';
import './rail.css';

/** What the panel shows. */
interface Shown { speed: number; steam: number; fire: number; driving: boolean; inCab: boolean; status: string }

/** The panel at the top while aboard, and the ticket that is held up for a moment after it was stamped. */
export class Gauges {
  private el = document.createElement('div');
  private card = document.createElement('canvas');
  private speedEl: HTMLElement; private steamEl: HTMLElement; private fireEl: HTMLElement; private stateEl: HTMLElement;
  private on = false; private left = 0; private next = 0;

  constructor() {
    const el = this.el;
    el.className = 'rail-hud';
    el.innerHTML = '<span class="rail-speed"></span><span class="rail-bar steam">汽压<b><i></i></b></span><span class="rail-bar fire">炉火<b><i></i></b></span><span class="rail-state"></span>';
    const q = (s: string) => el.querySelector<HTMLElement>(s)!;
    this.speedEl = q('.rail-speed'); this.steamEl = q('.steam'); this.fireEl = q('.fire'); this.stateEl = q('.rail-state');
    this.card.className = 'rail-ticket'; this.card.width = 800; this.card.height = 380;
    document.getElementById('hud')?.append(el, this.card);
  }

  show(t: Shown | null, dt: number): void {
    if (this.left > 0 && (this.left -= dt) <= 0) this.card.classList.remove('show');
    if (this.on !== !!t) { this.on = !!t; this.el.classList.toggle('show', this.on); }
    if (!t || (this.next -= dt) > 0) return;
    this.next = 0.12;
    const set = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; }, bar = (e: HTMLElement, v: number) => { e.querySelector('i')!.style.transform = `scaleX(${Math.min(1, v).toFixed(2)})`; e.classList.toggle('off', !t.inCab && !t.driving); };
    set(this.speedEl, `${Math.round(Math.abs(t.speed) * 3.6)} km/h`); set(this.stateEl, t.status);
    bar(this.steamEl, t.steam); bar(this.fireEl, t.fire);
  }

  /** Print ticket number `n` with today's date; the stations already ridden to have their hole. */
  ticket(n: number, been: boolean[]): void {
    const c = this.card.getContext('2d')!, KAI = '"Kaiti SC", STKaiti, KaiTi, "Noto Serif CJK SC", "Songti SC", serif', W = 800, H = 380, d = new Date();
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#f3e6c6'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 18); c.fill();
    c.strokeStyle = '#a8432f'; c.lineWidth = 3; c.beginPath(); c.roundRect(22, 22, W - 44, H - 44, 10); c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.roundRect(30, 30, W - 60, H - 60, 7); c.stroke();
    c.fillStyle = '#8c3324'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = `700 52px ${KAI}`; c.fillText('茶山小火车', W / 2, 78);
    c.font = `500 25px ${KAI}`; c.fillText('全线通票 · 当日有效 · 可随时上下车', W / 2, 122);
    const xs = [170, 400, 630], y = 196;
    c.lineWidth = 5; c.beginPath(); c.moveTo(xs[0], y); c.lineTo(xs[2], y); c.stroke();
    STOPS.forEach((s, i) => {
      c.fillStyle = '#f3e6c6'; c.beginPath(); c.arc(xs[i], y, 17, 0, 7); c.fill(); c.stroke();
      if (been[i]) { c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(xs[i], y, 11, 0, 7); c.fill(); c.restore(); }
      c.fillStyle = '#4a3324'; c.font = `700 38px ${KAI}`; c.fillText(s.name, xs[i], y + 50);
    });
    c.textAlign = 'left'; c.fillStyle = '#6b4a34'; c.font = '600 26px ui-monospace, Menlo, Consolas, monospace'; c.fillText(`No. ${String(n).padStart(5, '0')}`, 56, 320);
    // the date stamp, a little askew as stamps are
    c.save(); c.translate(664, 306); c.rotate(-0.16 + ((n * 37) % 10) * 0.012); c.globalAlpha = 0.82; c.strokeStyle = c.fillStyle = '#c23a2a'; c.textAlign = 'center';
    c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 60, 0, 7); c.stroke(); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 51, 0, 7); c.stroke();
    c.font = `700 24px ${KAI}`; c.fillText('渔村站', 0, -24); c.font = '700 22px ui-monospace, Menlo, Consolas, monospace'; c.fillText(`${d.getMonth() + 1}.${d.getDate()}`, 0, 4); c.font = `700 20px ${KAI}`; c.fillText('纪念', 0, 30); c.restore();
    this.card.classList.add('show'); this.left = 5;
  }
}
