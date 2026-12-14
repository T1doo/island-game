/** Keyboard + mouse state. Mouse look uses pointer lock when available, drag otherwise. */
export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  lookX = 0; lookY = 0; wheel = 0;
  locked = false;
  private dragging = false;

  constructor(private el: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    el.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.locked) this.pressed.add('Mouse0');       // a click while looking around uses the tool in hand
      if (e.button === 0 && !this.locked) { this.dragging = true; el.requestPointerLock?.()?.catch?.(() => {}); }
    });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; });
    window.addEventListener('mousemove', (e) => {
      if (this.locked || this.dragging) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
    el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  down(code: string): boolean { return this.keys.has(code); }
  /** true once per key press */
  hit(code: string): boolean { return this.pressed.has(code); }
  axis(neg: string[], pos: string[]): number {
    return (pos.some((k) => this.keys.has(k)) ? 1 : 0) - (neg.some((k) => this.keys.has(k)) ? 1 : 0);
  }
  endFrame(): void { this.pressed.clear(); this.lookX = 0; this.lookY = 0; this.wheel = 0; }
}
