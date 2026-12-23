import './print.css';

/** Something on paper held up for a moment: a photo that is shown to somebody, a sheet that was found. A tap puts it away. */
export class Print {
  private box = document.createElement('div');
  private left = 0;
  constructor() {
    this.box.className = 'tale-print';
    this.box.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.close(); });
    document.body.append(this.box);
  }
  get isOpen(): boolean { return this.left > 0; }
  /** `sheet`: no white edge, as large as the screen has room for; 'low': with room for a conversation below it */
  show(what: HTMLElement, words = '', seconds = 9, sheet: boolean | 'low' = false): void {
    const em = document.createElement('em');
    em.textContent = words;
    this.box.replaceChildren(what, ...(words ? [em] : []));
    this.box.classList.toggle('sheet', !!sheet); this.box.classList.toggle('low', sheet === 'low');
    this.left = seconds;
    requestAnimationFrame(() => { if (this.left > 0) this.box.classList.add('on'); });
  }
  close(): void { this.left = 0; this.box.classList.remove('on'); }
  update(dt: number): void { if (this.left > 0 && (this.left -= dt) <= 0) this.close(); }
}
