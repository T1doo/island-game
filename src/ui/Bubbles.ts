import * as THREE from 'three';
import './bubbles.css';

interface Bubble { el: HTMLDivElement; name: HTMLDivElement; text: HTMLDivElement; said: string; shown: boolean; words: boolean; near: boolean }
const V = new THREE.Vector3();

/** Name tags and speech bubbles over people's heads. Plain elements over the picture; only those in use are moved. */
export class Bubbles {
  private root = document.createElement('div');
  private all = new Map<string, Bubble>();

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
    this.all.set(id, { el, name: n, text: t, said: '', shown: false, words: false, near: false });
  }

  /** `head` in the world; `near` shows the name, `said` the bubble (null: nothing said). */
  place(id: string, head: THREE.Vector3, camera: THREE.PerspectiveCamera, w: number, h: number, near: boolean, said: string | null): void {
    const b = this.all.get(id)!;
    V.copy(head).project(camera);
    const on = (near || !!said) && V.z < 1 && V.z > -1 && Math.abs(V.x) < 1.05 && Math.abs(V.y) < 1.15;
    if (on !== b.shown) { b.shown = on; b.el.classList.toggle('on', on); }
    if (!on) return;
    if (near !== b.near) { b.near = near; b.name.classList.toggle('on', near); }
    if (!!said !== b.words) { b.words = !!said; b.text.classList.toggle('on', b.words); }
    if (said && said !== b.said) { b.said = said; b.text.textContent = said; }
    b.el.style.transform = `translate(${((V.x + 1) * 0.5 * w).toFixed(1)}px,${((1 - V.y) * 0.5 * h).toFixed(1)}px)`;
  }

  hide(id: string): void { const b = this.all.get(id); if (b?.shown) { b.shown = false; b.el.classList.remove('on'); } }
  set visible(on: boolean) { this.root.style.display = on ? '' : 'none'; }
}
