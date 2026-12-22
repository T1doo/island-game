import './wheel.css';
import type { Input } from '../core/Input';
import { EMOTES } from '../player/character/emotes';

/** Hold V this long and the wheel opens; a shorter press waves. */
const HOLD = 0.2;
const N = 8, STEP = (Math.PI * 2) / N;
/** Mouse travel (pixels) that picks a sector while the mouse is captured. */
const REACH = 46;
const DIGITS = Array.from({ length: N }, (_, i) => i + 1);

const sector = (i: number, r0: number, r1: number, gap: number): string => {
  const a = i * STEP - STEP / 2 - Math.PI / 2, b = a + STEP, g0 = gap / r0, g1 = gap / r1, p = (r: number, t: number) => `${(r * Math.cos(t)).toFixed(2)} ${(r * Math.sin(t)).toFixed(2)}`;
  return `M${p(r1, a + g1)}A${r1} ${r1} 0 0 1 ${p(r1, b - g1)}L${p(r0, b - g0)}A${r0} ${r0} 0 0 0 ${p(r0, a + g0)}Z`;
};

/**
 * The action wheel: eight actions in a ring, four pages of them, each with a small picture of the character doing it
 * (public/ui/emotes.webp, made by tools/characters/emote-icons.mjs). Keyboard: hold V, point with the mouse, let go; the mouse
 * wheel or A and D turn the page, 1 to 8 pick at once. Phone: the 动作 button opens it, a tap picks.
 */
export class EmoteWheel {
  isOpen = false;
  /** Opened by a finger: stays until something is chosen or the outside is touched. */
  private sticky = false;
  private page = 0; private picked = -1; private held = 0;
  private aim = { x: 0, y: 0 };
  private root: HTMLElement; private items: HTMLElement[] = []; private paths: SVGPathElement[] = [];
  private nameEl: HTMLElement; private pageEl: HTMLElement; private dots: HTMLElement[] = []; private extraEl: HTMLElement;
  private ignore = false;

  /** `pick`: do it. `can`: whether the player could do any of them now. */
  constructor(private pick: (clip: string) => void, private can: () => boolean) {
    const root = this.root = document.createElement('div');
    root.id = 'emote-wheel'; root.setAttribute('role', 'menu'); root.setAttribute('aria-label', '动作');
    root.innerHTML = `<div class="ew-ring">
      <svg viewBox="-100 -100 200 200" aria-hidden="true">${DIGITS.map((_, i) => `<path d="${sector(i, 40, 98, 0.9)}"/>`).join('')}</svg>
      ${DIGITS.map((n, i) => { const a = i * STEP - Math.PI / 2; return `<button type="button" class="ew-item" role="menuitem" style="left:${(50 + 35.2 * Math.cos(a)).toFixed(2)}%;top:${(50 + 35.2 * Math.sin(a)).toFixed(2)}%"><i></i><span></span><kbd>${n}</kbd></button>`; }).join('')}
      <div class="ew-hub"><button type="button" class="ew-turn" aria-label="上一页">‹</button><div><b></b><em></em><p>${EMOTES.map(() => '<u></u>').join('')}</p></div><button type="button" class="ew-turn" aria-label="下一页">›</button></div>
    </div><div class="ew-extra"></div><div class="ew-tip">移动鼠标选 · 松开 <kbd>V</kbd> 做动作 · 滚轮换一页</div>`;
    this.items = [...root.querySelectorAll<HTMLElement>('.ew-item')]; this.paths = [...root.querySelectorAll<SVGPathElement>('path')];
    this.nameEl = root.querySelector('.ew-hub em')!; this.pageEl = root.querySelector('.ew-hub b')!; this.dots = [...root.querySelectorAll<HTMLElement>('u')];
    this.extraEl = root.querySelector('.ew-extra')!;
    this.items.forEach((el, i) => {
      el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.select(i); });
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.select(i); });
      el.addEventListener('pointerup', (e) => { e.stopPropagation(); if (this.picked !== i) return; this.select(i); this.finish(); });
    });
    root.querySelectorAll('.ew-turn').forEach((b, k) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.turn(k ? 1 : -1); }); });
    root.addEventListener('pointerdown', (e) => { if (e.target === root) { e.preventDefault(); this.close(); } });
    document.body.append(root);
    this.show(0);
  }

  /** Another thing to choose on a phone, beside the ring (eating, building). */
  addExtra(label: string, act: () => void): void {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tc-emote'; b.textContent = label; b.setAttribute('role', 'menuitem');
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.close(); act(); });
    this.extraEl.append(b);
  }

  open(sticky: boolean): void {
    this.isOpen = true; this.sticky = sticky; this.aim.x = this.aim.y = 0;
    this.select(-1);
    this.root.classList.toggle('sticky', sticky); this.root.classList.add('open');
  }
  close(): void { this.isOpen = false; this.root.classList.remove('open'); }
  toggle(): void { if (this.isOpen) this.close(); else this.open(true); }

  /** Before anything else reads the keys: while the wheel is open the mouse, the wheel, A, D and the digits are its own. */
  update(dt: number, input: Input | null): void {
    if (!input) { this.held = 0; this.ignore = true; if (this.isOpen) this.close(); return; }
    const down = input.down('KeyV');
    if (!down) this.ignore = false;
    if (!this.isOpen) {
      if (input.hit('KeyV') && !down) { if (this.can()) this.pick('wave'); this.held = 0; return; }      // pressed and let go within one frame, or an on-screen key
      if (down && !this.ignore && (this.held > 0 || input.hit('KeyV'))) { this.held += dt; if (this.held > HOLD) { if (this.can()) this.open(false); else { this.held = 0; this.ignore = true; } } } else { if (this.held > 0) { if (this.can()) this.pick('wave'); } this.held = 0; }
      if (!this.isOpen) return;
    }
    if (!this.can()) { this.held = 0; this.ignore = true; this.close(); return; }
    this.aim.x += input.lookX; this.aim.y += input.lookY;
    const d = Math.hypot(this.aim.x, this.aim.y);
    if (d > REACH * 1.6) { this.aim.x *= (REACH * 1.6) / d; this.aim.y *= (REACH * 1.6) / d; }
    if (input.locked && d > REACH * 0.45 && (input.lookX || input.lookY)) this.select(Math.round((Math.atan2(this.aim.y, this.aim.x) + Math.PI / 2) / STEP + N) % N);
    const roll = this.sticky ? 0 : input.wheel;          // (on a phone that is a pinch from before it opened)
    if (roll || input.hit('KeyA') || input.hit('KeyD')) this.turn(roll > 0 || input.hit('KeyD') ? 1 : -1);
    const n = DIGITS.find((k) => input.hit(`Digit${k}`) || input.hit(`Numpad${k}`));
    if (n) { this.select(n - 1); this.ignore = true; this.finish(); }
    else if (!this.sticky && !down) this.finish();
    else if (input.hit('Mouse0') && input.locked) { this.ignore = true; this.finish(); }
    input.consume();
  }

  private finish(): void {
    const e = this.picked >= 0 ? EMOTES[this.page].items[this.picked] : null;
    this.held = 0; this.close();
    if (e) this.pick(e.clip);
  }
  private turn(by: number): void { this.show((this.page + by + EMOTES.length) % EMOTES.length); }
  private show(page: number): void {
    this.page = page;
    EMOTES[page].items.forEach((e, i) => {
      const [pic, name] = this.items[i].children as unknown as HTMLElement[];
      pic.style.backgroundPosition = `${(i / (N - 1)) * 100}% ${(page / (EMOTES.length - 1)) * 100}%`;
      name.textContent = e.name;
    });
    this.dots.forEach((u, i) => u.classList.toggle('on', i === page));
    this.select(this.picked);
  }
  private select(i: number): void {
    this.picked = i;
    this.items.forEach((el, k) => el.classList.toggle('on', k === i)); this.paths.forEach((el, k) => el.classList.toggle('on', k === i));
    this.pageEl.textContent = EMOTES[this.page].page; this.nameEl.textContent = i < 0 ? '选一个动作' : EMOTES[this.page].items[i].name;
  }
}
