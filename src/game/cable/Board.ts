import '../rail/rail.css';

/** What the panel at the top says: height above the sea, where the cabin goes, how much of the way it has come (0 to 1). */
interface Shown { height: number; text: string; way: number }

/** The panel at the top while in a cabin of the cable car; it looks like the one of the train. */
export class Board {
  private el = document.createElement('div');
  private height: HTMLElement; private bar: HTMLElement; private text: HTMLElement;
  private on = false; private next = 0;

  constructor() {
    this.el.className = 'rail-hud';
    this.el.innerHTML = '<span class="rail-speed"></span><span class="rail-bar"><b><i></i></b></span><span class="rail-state"></span>';
    this.height = this.el.querySelector('.rail-speed')!; this.bar = this.el.querySelector('i')!; this.text = this.el.querySelector('.rail-state')!;
    document.getElementById('hud')?.append(this.el);
  }

  show(t: Shown | null, dt: number): void {
    if (this.on !== !!t) { this.on = !!t; this.next = 0; this.el.classList.toggle('show', this.on); }
    if (!t || (this.next -= dt) > 0) return;
    this.next = 0.15;
    const set = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
    set(this.height, `海拔 ${Math.round(t.height)} 米`); set(this.text, t.text); this.bar.style.transform = `scaleX(${t.way.toFixed(3)})`;
  }
}
