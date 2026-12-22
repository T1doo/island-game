import * as THREE from 'three';
import './bubbles.css';

interface Bubble { el: HTMLDivElement; name: HTMLDivElement; text: HTMLDivElement; said: string; shown: boolean; words: boolean; near: boolean; tag: number; w: number; h: number; dx: number }
const V = new THREE.Vector3();
/** Space kept to the edges of the picture, and between a name and the bubble over it. */
const EDGE = 10, LIFT = 28;

/** Name tags and speech bubbles over people's heads. Plain elements over the picture; only those in use are moved. */
export class Bubbles {
  private root = document.createElement('div');
  private all = new Map<string, Bubble>();
  /** bubbles already placed in this frame, so that another one can keep off them */
  private taken: { l: number; r: number; t: number; b: number }[] = [];

  constructor() {
    this.root.className = 'bubbles';
    const hud = document.getElementById('hud');
    if (hud) hud.before(this.root); else document.body.append(this.root);
  }

  add(id: string, name: string, role: string): void {
    const el = document.createElement('div'), n = document.createElement('div'), t = document.createElement('div');
    el.className = 'bubble'; n.className = 'bubble-name'; t.className = 'bubble-text';
    const b = document.createElement('b'), i = document.createElement('i');
    b.textContent = name; i.textContent = role;
    n.append(b, i); el.append(t, n); this.root.append(el);
    this.all.set(id, { el, name: n, text: t, said: '', shown: false, words: false, near: false, tag: 0, w: 0, h: 0, dx: NaN });
  }

  /** Before the first `place` of a frame. */
  begin(): void { this.taken.length = 0; }

  /** `head` in the world; `named` shows the name, `said` the bubble (null: nothing said); `d` metres away. */
  place(id: string, head: THREE.Vector3, camera: THREE.PerspectiveCamera, w: number, h: number, named: boolean, said: string | null, d: number): void {
    const b = this.all.get(id)!;
    V.copy(head).project(camera);
    // somebody who speaks just outside the picture is still read at its edge
    const on = (named || !!said) && V.z < 1 && V.z > -1 && Math.abs(V.x) < (said ? 1.25 : 1.05) && V.y > -1.15 && V.y < (said ? 1.6 : 1.15);
    if (on !== b.shown) { b.shown = on; b.el.classList.toggle('on', on); }
    if (!on) return;
    if (named) {
      // a name gives way to whatever has been placed before it
      b.tag ||= b.name.offsetWidth;
      const px = (V.x + 1) * 0.5 * w, py = (1 - V.y) * 0.5 * h, l = px - b.tag / 2, r = px + b.tag / 2;
      if (!said && this.taken.some((o) => l < o.r && r > o.l && py - 24 < o.b && py > o.t)) named = false;
      else this.taken.push({ l, r, t: py - 24, b: py });
    }
    if (named !== b.near) { b.near = named; b.name.classList.toggle('on', named); }
    if (!!said !== b.words) { b.words = !!said; b.text.classList.toggle('on', b.words); b.el.style.zIndex = b.words ? '1' : ''; }
    if (said && said !== b.said) { b.said = said; b.text.textContent = said; b.w = b.text.offsetWidth; b.h = b.text.offsetHeight; }
    let x = (V.x + 1) * 0.5 * w, y = (1 - V.y) * 0.5 * h, dx = 0;
    if (said) {
      const half = b.w / 2 + EDGE;
      x = Math.min(w - EDGE - 14, Math.max(EDGE + 14, x));
      dx = Math.min(w - half, Math.max(half, x)) - x;
      y = Math.min(h - EDGE, Math.max(b.h + LIFT + EDGE, y));
      const l = x + dx - b.w / 2, r = l + b.w;
      for (const o of this.taken) if (o.b < y - 1 && l < o.r && r > o.l && y - LIFT - b.h < o.b && y - LIFT > o.t) y = Math.max(b.h + LIFT + EDGE, o.t + LIFT - 6);
      this.taken.push({ l, r, t: y - LIFT - b.h, b: y - LIFT });
      if (Math.abs(dx - b.dx) > 0.5 || b.dx !== b.dx) { b.dx = dx; b.text.style.setProperty('--dx', `${dx.toFixed(0)}px`); }
    }
    // further off a little smaller, but never too small to read
    const size = d > 9 ? Math.max(0.88, 1 - (d - 9) * 0.012) : 1;
    b.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${size.toFixed(3)})`;
  }

  hide(id: string): void { const b = this.all.get(id); if (b?.shown) { b.shown = false; b.el.classList.remove('on'); } }
  set visible(on: boolean) { this.root.style.display = on ? '' : 'none'; }
}
