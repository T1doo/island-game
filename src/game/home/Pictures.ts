import * as THREE from 'three';
import type { Item, Shot } from '../build/Plan';
import type { Prints } from './Prints';
import { CARD, PLATE, SLOTS, type Slot } from './shapes';

/** The sheet is divided into this many squares each way; a picture gets a rectangle of them. */
const GRID = 24;
/** the most pictures and name boards there can be */
const MOST = 260;
interface Tile { x: number; y: number; w: number; h: number }
/** One picture to draw: where it goes and what is in it. `key` names the tile it is on. */
interface Hung { t: Item; slot: Slot; key: string; shot: Shot | null; text: string }

/** Which part of a picture of iw × ih shows in an opening of w × h: `s` 1 is as large as fills it. */
export function cut(iw: number, ih: number, w: number, h: number, shot: { u: number; v: number; s: number }): { x: number; y: number; w: number; h: number } {
  const k = Math.min(iw / w, ih / h) / Math.max(1, shot.s), cw = w * k, ch = h * k;
  return { x: THREE.MathUtils.clamp(shot.u * iw - cw / 2, 0, iw - cw), y: THREE.MathUtils.clamp(shot.v * ih - ch / 2, 0, ih - ch), w: cw, h: ch };
}

/**
 * The pictures in all the frames of the player's houses, and the names on the letter boxes: one sheet that they are painted on
 * and one batch of small planes that show their part of it, so they cost a single draw call however many there are.
 */
export class Pictures {
  readonly mesh: THREE.InstancedMesh;
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private rects: THREE.InstancedBufferAttribute;
  private cards: THREE.InstancedBufferAttribute;
  private tiles = new Map<string, Tile>();
  private used = new Uint8Array(GRID * GRID);
  private hung: Hung[] = [];
  private jobs = 0;
  /** halves the size of every picture when the walls are so full that the sheet does not hold them */
  private tight = 1;
  private fresh = false;

  constructor(private prints: Prints, mobile: boolean, private name: () => string) {
    this.unit = mobile ? 72 : 128;
    this.canvas.width = this.canvas.height = 8;
    this.g = this.canvas.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.55, alphaTest: 0.5 });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aRect; attribute vec2 aCard;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aRect.xy + uv * aRect.zw;')
        // a card on the string is bent as its model is
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (aCard.x > 0.0) { float a = 2.0 * position.x * aCard.x / ${CARD.w.toFixed(4)}, b = (${(CARD.top - CARD.mid).toFixed(4)} - position.y * aCard.x) / ${CARD.h.toFixed(4)}; transformed.z += 0.004 * a * a + 0.007 * b * b; }`);
    };
    mat.customProgramCacheKey = () => 'home-pictures';
    const quad = new THREE.PlaneGeometry(1, 1, 5, 5);
    this.rects = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
    this.cards = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2);
    quad.setAttribute('aRect', this.rects); quad.setAttribute('aCard', this.cards);
    this.mesh = new THREE.InstancedMesh(quad, mat, MOST);
    this.mesh.count = 0; this.mesh.visible = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false;
  }
  private unit: number;

  /** One picture for the warm-up frames, so that the shader is ready. Returns the undo. */
  warm(): () => void {
    const m = this.mesh, was = [m.count, m.visible, m.frustumCulled] as const;
    m.count = Math.max(1, m.count); m.visible = true; m.frustumCulled = false;
    return () => { [m.count, m.visible, m.frustumCulled] = was; };
  }

  /** Bring the walls up to date with what hangs in the houses. */
  sync(items: readonly Item[]): void {
    this.hung.length = 0;
    for (const t of items) {
      if (t.k === 'mailbox') this.hung.push({ t, slot: PLATE, key: `n:${this.name()}`, shot: null, text: this.name() });
      SLOTS[t.k]?.forEach((slot, n) => {
        const s = t.f?.[n] ?? null;
        this.hung.push({ t, slot, shot: s, text: '', key: `${slot.cells}:${s ? `${s.p}:${s.u.toFixed(3)},${s.v.toFixed(3)},${s.s.toFixed(3)}` : ''}` });
      });
    }
    this.hung.length = Math.min(this.hung.length, MOST);
    if (this.hung.length) this.paint();
    this.place();
  }

  // ------------------------------------------------------------------ the sheet
  private paint(): void {
    if (this.canvas.width < 100) {      // the first picture of all: the sheet is made now
      this.canvas.width = this.canvas.height = GRID * this.unit;
      this.tex.dispose();
    }
    const want = new Set(this.hung.map((h) => h.key));
    for (const [key, t] of this.tiles) if (!want.has(key)) { this.mark(t, 0); this.tiles.delete(key); }
    for (;;) {
      const todo: Hung[] = [];
      let room = true;
      // large ones first, so that they find a place
      for (const h of [...this.hung].sort((a, b) => b.slot.cells[0] * b.slot.cells[1] - a.slot.cells[0] * a.slot.cells[1])) {
        if (this.tiles.has(h.key)) continue;
        const t = this.find(Math.max(1, Math.ceil(h.slot.cells[0] * this.tight)), Math.max(1, Math.ceil(h.slot.cells[1] * this.tight)));
        if (!t) { room = false; break; }
        this.mark(t, 1); this.tiles.set(h.key, t); todo.push(h);
      }
      if (room || this.tight < 0.3) { for (const h of todo) void this.draw(h, this.tiles.get(h.key)!); break; }
      this.tight /= 2; this.tiles.clear(); this.used.fill(0);
    }
  }

  private mark(t: Tile, v: number): void { for (let j = 0; j < t.h; j++) this.used.fill(v, (t.y + j) * GRID + t.x, (t.y + j) * GRID + t.x + t.w); }
  private find(w: number, h: number): Tile | null {
    for (let y = 0; y + h <= GRID; y++) next: for (let x = 0; x + w <= GRID; x++) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (this.used[(y + j) * GRID + x + i]) continue next;
      return { x, y, w, h };
    }
    return null;
  }

  private async draw(h: Hung, t: Tile): Promise<void> {
    const x = t.x * this.unit, y = t.y * this.unit, w = t.w * this.unit, hh = t.h * this.unit;
    if (h.text) this.board(h.text, x, y, w, hh); else this.blank(x, y, w, hh);
    this.fresh = true;
    if (!h.shot) return;
    this.jobs++;
    try {
      const p = await this.prints.get(h.shot.p);
      if (!p) return;
      const im = await createImageBitmap(p.file), c = cut(im.width, im.height, h.slot.w, h.slot.h, h.shot);
      if (this.tiles.get(h.key) === t) { this.g.imageSmoothingQuality = 'high'; this.g.drawImage(im, c.x, c.y, c.w, c.h, x, y, w, hh); this.fresh = true; }
      im.close();
    } catch (e) { console.warn('[home] a picture could not be read', e); } finally { this.jobs--; }
  }

  /** A frame with nothing in it yet: a pencil sketch of the island on the backing paper. */
  private blank(x: number, y: number, w: number, h: number): void {
    const g = this.g, k = Math.min(w, h) / 100;
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = '#e9dfc8'; g.fillRect(x, y, w, h);
    g.translate(x + w / 2, y + h / 2); g.scale(k, k);
    g.strokeStyle = '#a8977a'; g.lineWidth = 1.5; g.lineCap = g.lineJoin = 'round';
    const line = (d: string) => g.stroke(new Path2D(d));
    line('M-34 16 Q-20 10 -8 11 Q8 12 16 16'); line('M-42 20 H40'); line('M-30 26 H-12 M-2 26 H20 M28 26 H36'); line('M-14 32 H6');
    line('M-10 11 Q-9 -4 -3 -15'); line('M-3 -15 Q-14 -22 -21 -12 M-3 -15 Q-13 -14 -16 -4 M-3 -15 Q0 -26 11 -23 M-3 -15 Q8 -17 13 -6 M-3 -15 Q2 -10 2 -3');
    line('M22 -8 A8 8 0 1 0 22.1 -8'); line('M22 -28 V-24 M35 -16 L38 -18 M9 -16 L6 -18 M31 -25 L33 -28');
    g.restore();
  }

  /** The name on the letter box, burnt into its board: only the letters are drawn, the board shows between them. */
  private board(text: string, x: number, y: number, w: number, h: number): void {
    const g = this.g;
    g.clearRect(x, y, w, h);
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    let size = h * 0.62;
    const font = () => { g.font = `700 ${size}px "Kaiti SC", KaiTi, STKaiti, "LXGW WenKai", "Noto Serif CJK SC", serif`; };
    font();
    const wide = g.measureText(text).width;
    if (wide > w * 0.9) { size *= (w * 0.9) / wide; font(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2e1c10';
    g.fillText(text, x + w / 2, y + h * 0.53);
    g.restore();
  }

  // ------------------------------------------------------------------ the planes
  private place(): void {
    const m = new THREE.Matrix4(), q = new THREE.Matrix4(), e = new THREE.Vector3(), full = GRID * this.unit;
    this.hung.forEach((h, n) => {
      const { t, slot: s } = h, tile = this.tiles.get(h.key) ?? { x: 0, y: 0, w: 1, h: 1 };
      m.makeRotationY(t.a).setPosition(t.x, t.y, t.z).multiply(q.makeRotationZ(s.turn).setPosition(s.x, s.y, s.z)).scale(e.set(s.w, s.h, 1));
      this.mesh.setMatrixAt(n, m);
      const inset = 1.5 / full;
      this.rects.setXYZW(n, tile.x / GRID + inset, 1 - (tile.y + tile.h) / GRID + inset, tile.w / GRID - 2 * inset, tile.h / GRID - 2 * inset);
      this.cards.setXY(n, s.card ? s.w : 0, 0);
    });
    this.mesh.count = this.hung.length;
    this.mesh.instanceMatrix.needsUpdate = this.rects.needsUpdate = this.cards.needsUpdate = true;
    if (this.hung.length) this.mesh.computeBoundingSphere();
  }

  /** Once a frame. Freshly painted pictures go to the graphics card together, when the last of them is done. */
  update(cam: THREE.Vector3): void {
    const b = this.mesh.boundingSphere;
    this.mesh.visible = this.mesh.count > 0 && !!b && b.center.distanceTo(cam) < b.radius + 75;
    if (this.fresh && !this.jobs) { this.fresh = false; this.tex.needsUpdate = true; }
  }
}
