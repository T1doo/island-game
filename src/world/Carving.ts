import * as THREE from 'three';

const BASE = import.meta.env.BASE_URL, SIZE = 1024;
const KAI = '"TrailKai", "Kaiti SC", STKaiti, KaiTi, "Noto Serif SC", serif';

export interface Inscription {
  /** the lines of writing; `tall`: one column each, read downwards, the first on the right */
  lines: string[]; tall?: boolean;
  /** how large each line is against the first (1 when left out) */
  sizes?: number[];
  /** middle of the stone's face, `w` × `h` metres, looking along +Z before `yaw` */
  x: number; y: number; z: number; yaw: number; w: number; h: number;
  /** 'cut': letters cut into the stone and painted red; 'gilt': gold on a dark lacquered board */
  style: 'cut' | 'gilt';
  /** pixels to the metre */
  fine?: number;
}

/**
 * Writing cut into stone all along the trail. Every inscription shares one picture and one mesh, so all of them
 * together cost a single draw call. The letters are drawn once more when the brush font has arrived.
 */
export class Carving {
  private list: Inscription[] = [];
  add(i: Inscription): void { this.list.push(i); }

  mesh(): THREE.Mesh {
    // equal inscriptions (both faces of the gate) share their piece of the picture
    const pieces = new Map<string, { i: Inscription; x: number; y: number; w: number; h: number }>();
    const key = (i: Inscription) => `${i.lines.join('|')}:${i.w}:${i.h}:${i.style}`;
    const sorted = [...this.list].sort((a, b) => b.h * (b.fine ?? 260) - a.h * (a.fine ?? 260));
    let x = 0, y = 0, row = 0;
    for (const i of sorted) {
      if (pieces.has(key(i))) continue;
      const k = i.fine ?? 260, w = Math.ceil(i.w * k), h = Math.ceil(i.h * k);
      if (x + w + 2 > SIZE) { x = 0; y += row + 2; row = 0; }
      if (y + h > SIZE * 2) { console.warn('carving: no room for', i.lines); continue; }
      pieces.set(key(i), { i, x, y, w, h });
      x += w + 2; row = Math.max(row, h);
    }
    const cv = document.createElement('canvas'), H = Math.ceil((y + row) / 64) * 64;      // as high as the writing needs
    cv.width = SIZE; cv.height = H;
    const g = cv.getContext('2d')!;
    const draw = () => { g.clearRect(0, 0, SIZE, H); for (const p of pieces.values()) this.write(g, p.i, p.x, p.y, p.w, p.h); };
    draw();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const font = new FontFace('TrailKai', `url(${BASE}fonts/atlas-kai.woff2)`);
    void font.load().then((f) => { document.fonts.add(f); draw(); tex.needsUpdate = true; }, () => { /* the letters stay as the system writes them */ });

    const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const i of this.list) {
      const p = pieces.get(key(i));
      if (!p) continue;
      const c = Math.cos(i.yaw), s = Math.sin(i.yaw), base = pos.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(i.x + c * a * i.w / 2, i.y + b * i.h / 2, i.z - s * a * i.w / 2);
        nrm.push(s, 0, c);
        uv.push((p.x + (a + 1) / 2 * p.w) / SIZE, 1 - (p.y + (1 - b) / 2 * p.h) / H);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.07, transparent: true, depthWrite: false, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false;
    return m;
  }

  private write(g: CanvasRenderingContext2D, i: Inscription, x: number, y: number, w: number, h: number): void {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (i.style === 'gilt') {
      const s = g.createLinearGradient(0, y, 0, y + h);
      s.addColorStop(0, '#10201f'); s.addColorStop(0.5, '#1b302d'); s.addColorStop(1, '#0e1b1a');
      g.fillStyle = s; g.fillRect(x, y, w, h);
      g.strokeStyle = '#a5843f'; g.lineWidth = Math.max(2, Math.min(w, h) * 0.018);
      const m = Math.min(w, h) * 0.07; g.strokeRect(x + m, y + m, w - 2 * m, h - 2 * m);
    }
    const glyph = (text: string, cx: number, cy: number, size: number) => {
      g.font = `700 ${size}px ${KAI}`;
      const d = Math.max(1, size * 0.022);
      if (i.style === 'cut') {
        g.fillStyle = 'rgba(255,246,228,0.6)'; g.fillText(text, cx + d, cy + d);      // the lit lower edge
        g.fillStyle = 'rgba(40,14,8,0.95)'; g.fillText(text, cx - d * 0.7, cy - d * 0.7);      // the shaded upper one
        g.fillStyle = '#a8251b'; g.fillText(text, cx, cy);
      } else {
        g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillText(text, cx + d, cy + d * 1.4);
        const s = g.createLinearGradient(0, cy - size / 2, 0, cy + size / 2);
        s.addColorStop(0, '#f7dc92'); s.addColorStop(1, '#c08e36');
        g.fillStyle = s; g.fillText(text, cx, cy);
      }
    };
    const f = i.lines.map((_, k) => i.sizes?.[k] ?? 1);
    if (i.tall) {
      const total = f.reduce((a, b) => a + b, 0), pad = i.style === 'gilt' ? 0.86 : 0.96;
      let at = x + w;
      i.lines.forEach((line, k) => {
        const cw = w * f[k] / total, n = [...line].length, size = Math.min(cw * 0.86, h * pad / n);
        const step = Math.min(size * 1.16, h * pad / n), top = y + h / 2 - step * (n - 1) / 2;
        [...line].forEach((ch, j) => glyph(ch, at - cw / 2, top + step * j, size));
        at -= cw;
      });
    } else {
      const total = f.reduce((a, b) => a + b, 0);
      let at = y + h * 0.02;
      i.lines.forEach((line, k) => {
        const lh = h * 0.96 * f[k] / total;
        let size = lh * 0.86;
        g.font = `700 ${size}px ${KAI}`;
        size *= Math.min(1, w * (i.style === 'gilt' ? 0.8 : 0.96) / g.measureText(line).width);
        glyph(line, x + w / 2, at + lh / 2, size);
        at += lh;
      });
    }
    g.restore();
  }
}
