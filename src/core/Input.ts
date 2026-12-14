/**
 * Keyboard + mouse state. Mouse look uses pointer lock when available, drag otherwise.
 * On-screen controls (src/ui/Touch.ts) feed the same state through `setKey`, `tap`, `stick`, `addLook` and
 * `addZoom`, so game code only ever asks about key codes.
 */
export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  /** Keys held by on-screen buttons. Kept apart from the keyboard so a window blur does not release them. */
  private held = new Set<string>();
  lookX = 0; lookY = 0; wheel = 0;
  /** Analog movement from the on-screen joystick, each -1..1 (x: right, y: forward). Adds to the keyboard axes. */
  stickX = 0; stickY = 0;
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

  down(code: string): boolean { return this.keys.has(code) || this.held.has(code); }
  /** true once per key press */
  hit(code: string): boolean { return this.pressed.has(code); }
  axis(neg: string[], pos: string[]): number {
    return (pos.some((k) => this.down(k)) ? 1 : 0) - (neg.some((k) => this.down(k)) ? 1 : 0);
  }

  // ---- on-screen controls
  /** Hold or release a key from an on-screen button. Pressing also counts as a `hit`. */
  setKey(code: string, down: boolean): void {
    if (down) { if (!this.held.has(code)) this.pressed.add(code); this.held.add(code); }
    else this.held.delete(code);
  }
  /** Press a key for one frame. */
  tap(code: string): void { this.pressed.add(code); }
  /** Turn the camera by this many mouse-equivalent pixels. */
  addLook(dx: number, dy: number): void { this.lookX += dx; this.lookY += dy; }
  /** Zoom by this many wheel notches (positive = further away). */
  addZoom(notches: number): void { this.wheel += notches; }

  endFrame(): void { this.pressed.clear(); this.lookX = 0; this.lookY = 0; this.wheel = 0; }
}
