/**
 * Keyboard + mouse state. Mouse look uses pointer lock when available, drag otherwise.
 * On-screen controls (src/ui/Touch.ts) feed the same state through `setKey`, `tap`, `stick`, `addLook` and
 * `addZoom`, so game code only ever asks about key codes.
 */
import { host, whileHere } from '../app/host';

/** Keys the browser keeps even while the game has the mouse. */
const KEEP = new Set(['F5', 'F12']);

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

  /** Set while something wants the pointer visible over the picture (the camera): a drag turns the view, a click does not capture the mouse. */
  loose = false;

  /** Without an element it hears nothing: hands that do nothing, for whoever needs an input while the keys belong to someone else. */
  constructor(el: HTMLElement | null = null) {
    if (!el) return;
    window.addEventListener('keydown', (e) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !typing) e.preventDefault();
      // While the mouse is captured every key belongs to the game: a held Ctrl, Alt or ⌘ must not turn J, D, S… into
      // browser shortcuts (downloads, bookmark, save page). Reload and the developer tools stay available.
      if (this.locked && !KEEP.has(e.code) && !(e.code === 'KeyR' && (e.ctrlKey || e.metaKey))) e.preventDefault();
      // with the keyboard locked (full screen) the browser no longer frees the mouse on Esc by itself
      if (e.code === 'Escape' && this.locked) document.exitPointerLock?.();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      if (this.locked && (e.code === 'AltLeft' || e.code === 'AltRight')) e.preventDefault();      // Alt alone opens the browser menu on some systems
      this.keys.delete(e.code);
    });
    // In full screen, ask the browser to hand over its own shortcuts too (Ctrl+W, Ctrl+T… cannot be stopped any other way).
    host.document.addEventListener('fullscreenchange', () => {
      const kb = (host.navigator as Navigator & { keyboard?: { lock?: () => Promise<void>; unlock?: () => void } }).keyboard;
      if (host.document.fullscreenElement) kb?.lock?.().catch(() => {}); else kb?.unlock?.();
    }, { signal: whileHere });
    window.addEventListener('blur', () => this.keys.clear());
    el.addEventListener('mousedown', (e) => {
      if (e.button === 0 && this.locked) { this.pressed.add('Mouse0'); this.keys.add('Mouse0'); }       // a click while looking around uses the tool in hand
      if (e.button === 0 && !this.locked) { this.dragging = true; if (!this.loose) el.requestPointerLock?.()?.catch?.(() => {}); }
    });
    window.addEventListener('mouseup', (e) => { this.dragging = false; if (e.button === 0) this.keys.delete('Mouse0'); });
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
  /** the same, and nobody else gets to see it this frame */
  take(code: string): boolean { return this.pressed.delete(code); }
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

  /** The rest of this frame sees no new key presses and no turning of the camera (a wheel or panel over the game took them). */
  consume(): void { this.endFrame(); }

  endFrame(): void { this.pressed.clear(); this.lookX = 0; this.lookY = 0; this.wheel = 0; }
}
