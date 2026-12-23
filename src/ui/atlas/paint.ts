import type { GameAssets } from '../../core/Assets';
import { BROOK, FALL, LAKE_CENTRE, lakeEdge } from '../../world/Lake';
import { springBrook } from '../../world/springs/ground';
import { PAPER, REGION, ROSE, Wash, type ChartInput, type ChartLines } from './wash';

export { PAPER, REGION, ROSE };

const TREE_R: Record<string, number> = { treeA: 4.4, treeB: 3.9, treeC: 5.8, palm: 3.3, palmB: 3.1, flameTree: 4.6, phoenixTree: 8.4, goldTree: 3.6, violetTree: 4, pinkTree: 3.6, bambooA: 2.6, bambooB: 2.1 };
/** Crowns that are not plain green: the trees in blossom, and bamboo. */
const TREE_TINT: Record<string, [number, number, number]> = { flameTree: [214, 98, 52], phoenixTree: [214, 86, 44], goldTree: [232, 186, 58], violetTree: [150, 118, 196], pinkTree: [228, 146, 176], bambooA: [150, 184, 78], bambooB: [162, 192, 88] };
const TINTS = Object.keys(TREE_TINT);
const STRIP = 24;

/**
 * Paints the island as a hand-tinted chart: watercolour sea and land from the baked terrain, hill shading,
 * contour lines, hachures on the cliffs, the river, every tree where it really stands, and a compass rose.
 * The heavy part (wash.ts) runs in a worker; the canvas strokes are done here a few milliseconds at a time
 * (`work`), so the game never stalls. `ready` turns true when the chart is finished.
 */
export class AtlasPainter {
  readonly canvas: HTMLCanvasElement;
  ready = false;
  /** 0..1 */
  progress = 0;
  private g: CanvasRenderingContext2D;
  private W: number; private H: number;
  private stage = 0;                  // 0 wash, 1 ink, 2 trees, 3 rose
  /** How long the ink pass held the main thread (for the tests). */
  inkMs = 0;
  private rowsDone = 0;
  private lines: ChartLines | null = null;
  /** Set when there is no worker: the wash is then done here, in slices. */
  private local: Wash | null = null;
  private input: ChartInput;
  private trees: number[] = [];       // x, z, r, kind (0 broadleaf, 1 palm, 2 + index in TINTS), shade
  private treeAt = 0;
  private seed = 7;

  constructor(private assets: GameAssets, readonly ppm: number) {
    this.W = Math.round(REGION.w * ppm); this.H = Math.round(REGION.h * ppm);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.g = this.canvas.getContext('2d')!;
    this.g.fillStyle = `rgb(${PAPER.join(',')})`;
    this.g.fillRect(0, 0, this.W, this.H);
    const m = assets.meta;
    this.input = { n: m.n, size: m.size, hMax: m.hMax, height: assets.height, splat: assets.splat, aux: assets.aux, mapSize: assets.mapSize, ppm };
    this.listTrees();
    try {
      const worker = new Worker(new URL('./wash.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e: MessageEvent<{ row?: number; data?: Uint8ClampedArray; lines?: ChartLines }>) => {
        if (this.local) return;                    // gave up on the worker meanwhile
        if (e.data.lines) { this.lines = e.data.lines; worker.terminate(); return; }
        const data = e.data.data!, rows = data.length / 4 / this.W;
        this.g.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, this.W, rows), 0, e.data.row!);
        this.rowsDone += rows;
      };
      worker.onerror = () => { worker.terminate(); if (!this.lines) this.local = new Wash(this.input); };
      worker.postMessage(this.input);
    } catch {
      this.local = new Wash(this.input);
    }
  }

  private rand(): number { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  /** Paint for about `ms` milliseconds. Returns true once the chart is complete. */
  work(ms: number): boolean {
    if (this.ready) return true;
    const end = performance.now() + ms;
    do {
      if (this.stage === 0) {
        const w = this.local;
        if (w) {
          if (this.rowsDone < this.H) {
            const rows = Math.min(STRIP, this.H - this.rowsDone);
            this.g.putImageData(new ImageData(w.rows(this.rowsDone, rows) as Uint8ClampedArray<ArrayBuffer>, this.W, rows), 0, this.rowsDone);
            this.rowsDone += rows;
          } else this.lines = w.lines();
        }
        this.progress = 0.85 * (this.rowsDone / this.H);
        if (!this.lines) { if (w) continue; return false; }          // still waiting for the worker
        this.stage = 1;
      } else if (this.stage === 1) { const t = performance.now(); this.ink(this.lines!); this.inkMs = performance.now() - t; this.lines = null; this.stage = 2; this.progress = 0.88; }
      else if (this.stage === 2) {
        if (this.plant(500)) this.stage = 3;
        this.progress = 0.88 + 0.11 * (this.treeAt / Math.max(1, this.trees.length));
      } else { this.rose(); this.progress = 1; this.ready = true; return true; }
    } while (performance.now() < end);
    return false;
  }

  private listTrees(): void {
    const veg = this.assets.veg, x1 = REGION.x0 + REGION.w, z1 = REGION.z0 + REGION.h;
    const list: number[][] = [];
    for (const [type, r] of Object.entries(TREE_R)) {
      const info = this.assets.meta.veg[type];
      if (!info) continue;
      const start = info.offset / 4;
      for (let k = 0; k < info.count; k++) {
        const x = veg[start + k * 4], z = veg[start + k * 4 + 1], s = veg[start + k * 4 + 3];
        if (x < REGION.x0 || x > x1 || z < REGION.z0 || z > z1) continue;
        list.push([x, z, r * s, type.startsWith('palm') ? 1 : TREE_TINT[type] ? 2 + TINTS.indexOf(type) : 0, this.rand()]);
      }
    }
    list.sort((a, b) => a[1] - b[1]);          // north first, so each crown overlaps the one behind it
    for (const t of list) this.trees.push(...t);
  }

  private world(): void {
    const p = this.ppm;
    this.g.setTransform(p, 0, 0, p, -REGION.x0 * p, -REGION.z0 * p);
  }

  private strokeLines(lines: Float32Array[]): void {
    const g = this.g;
    g.beginPath();
    for (const l of lines) {
      g.moveTo(l[0], l[1]);
      for (let k = 2; k < l.length; k += 2) g.lineTo(l[k], l[k + 1]);
    }
    g.stroke();
  }

  // ------------------------------------------------------------------ ink
  private ink(lines: ChartLines): void {
    const g = this.g, meta = this.assets.meta, { n, size } = meta, half = size / 2, cell = size / (n - 1), H = this.assets.height;
    this.world();
    g.lineJoin = 'round'; g.lineCap = 'round';
    const gi = (x: number) => Math.max(0, Math.min(n - 1, Math.round((x + half) / cell)));

    // contour lines every 20 m, every 100 m drawn heavier
    for (const c of lines.contours) {
      const index = c.level % 100 === 0;
      g.strokeStyle = index ? 'rgba(104, 64, 38, 0.62)' : 'rgba(116, 76, 46, 0.4)';
      g.lineWidth = index ? 0.8 : 0.5;
      this.strokeLines(c.lines);
    }

    // hachures: short pen strokes running downhill wherever the ground is too steep to walk (climbing only)
    g.strokeStyle = 'rgba(66, 46, 34, 0.42)'; g.lineWidth = 0.34;
    g.beginPath();
    const hc = lines.hachures;
    for (let k = 0; k < hc.length; k += 4) { g.moveTo(hc[k], hc[k + 1]); g.lineTo(hc[k + 2], hc[k + 3]); }
    g.stroke();

    // waterlines: fine blue lines just off the shore
    for (const w of lines.water) {
      g.strokeStyle = `rgba(44, 116, 146, ${w.alpha})`; g.lineWidth = 0.5;
      this.strokeLines(w.lines);
    }

    // river, upper stream and the pool under the waterfall
    const stream = (pts: number[][]) => {
      for (const [col, grow] of [['rgba(44, 104, 136, 0.9)', 1.5], ['#a9dbe6', 0]] as [string, number][]) {
        g.strokeStyle = col;
        for (let k = 1; k < pts.length; k++) {
          g.lineWidth = Math.max(2.2, (pts[k][3] + pts[k - 1][3]) / 2) + grow;
          g.beginPath(); g.moveTo(pts[k - 1][0], pts[k - 1][2]); g.lineTo(pts[k][0], pts[k][2]); g.stroke();
        }
      }
    };
    stream(meta.upper); stream(meta.river); stream(BROOK.map(([x, z, w]) => [x, 0, z, w])); stream(springBrook().map((q) => [...q]));
    const pool = meta.landmarks.pool, fall = meta.landmarks.fall;
    g.fillStyle = '#9fd6e4'; g.strokeStyle = 'rgba(44, 104, 136, 0.9)'; g.lineWidth = 0.8;
    g.beginPath(); g.arc(pool.x, pool.z, pool.r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(44, 104, 136, 0.45)'; g.lineWidth = 0.45;
    for (const r of [0.72, 0.45]) { g.beginPath(); g.arc(pool.x + 1, pool.z - 1.5, pool.r * r, 0.4, Math.PI * 1.6); g.stroke(); }
    // the lake in the western forest
    g.fillStyle = '#9fd6e4'; g.lineWidth = 0.8; g.strokeStyle = 'rgba(44, 104, 136, 0.9)';
    const shore = (k: number) => {
      g.beginPath();
      for (let s = 0; s <= 72; s++) { const a = s / 72 * Math.PI * 2; let d = 6; while (d < 26 && lakeEdge(LAKE_CENTRE.x + Math.cos(a) * d, LAKE_CENTRE.z + Math.sin(a) * d) < 0) d += 0.25; g.lineTo(LAKE_CENTRE.x + Math.cos(a) * d * k, LAKE_CENTRE.z + Math.sin(a) * d * k); }
    };
    shore(1); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(44, 104, 136, 0.4)'; g.lineWidth = 0.45;
    for (const k of [0.74, 0.46]) { shore(k); g.stroke(); }
    g.strokeStyle = '#ffffff'; g.lineWidth = 0.9;
    for (const s of [-1.1, 0, 1.1]) { g.beginPath(); g.moveTo(FALL.x - FALL.dirZ * s - FALL.dirX * 1.5, FALL.z + FALL.dirX * s - FALL.dirZ * 1.5); g.lineTo(FALL.x - FALL.dirZ * s + FALL.dirX * 3, FALL.z + FALL.dirX * s + FALL.dirZ * 3); g.stroke(); }
    // the fall itself: white streaks down the cliff, seen from above
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.1;
    for (let s = -1; s <= 1; s++) {
      const ox = -fall.dirZ * s * fall.width * 0.36, oz = fall.dirX * s * fall.width * 0.36;
      g.beginPath(); g.moveTo(fall.x + ox - fall.dirX * 9, fall.z + oz - fall.dirZ * 9); g.lineTo(fall.x + ox + fall.dirX * 7, fall.z + oz + fall.dirZ * 7); g.stroke();
    }

    // coastline in dark ink, slightly heavier on the south-east side like a pen held at an angle
    g.strokeStyle = 'rgba(38, 58, 62, 0.35)'; g.lineWidth = 1.5;
    g.save(); g.translate(0.5, 0.6); this.strokeLines(lines.coast); g.restore();
    g.strokeStyle = 'rgba(38, 58, 62, 0.92)'; g.lineWidth = 0.9;
    this.strokeLines(lines.coast);

    // the old pier
    const pier = meta.landmarks.pier;
    g.fillStyle = '#b98f62'; g.strokeStyle = 'rgba(70, 46, 28, 0.9)'; g.lineWidth = 0.5;
    g.beginPath(); g.rect(pier.x - pier.width / 2 - 0.4, pier.z - 2, pier.width + 0.8, pier.len + 8); g.fill(); g.stroke();
    g.beginPath();
    for (let d = 2; d < pier.len + 6; d += 4) { g.moveTo(pier.x - pier.width / 2 - 0.4, pier.z + d); g.lineTo(pier.x + pier.width / 2 + 0.4, pier.z + d); }
    g.lineWidth = 0.3; g.stroke();

    // little waves pencilled on the open sea
    g.strokeStyle = 'rgba(52, 112, 140, 0.34)'; g.lineWidth = 0.7;
    const depthAt = (x: number, z: number) => -H[gi(z) * n + gi(x)];
    for (let z = REGION.z0 + 50; z < REGION.z0 + REGION.h - 30; z += 58) for (let x = REGION.x0 + 50; x < REGION.x0 + REGION.w - 30; x += 74) {
      const wx = x + (this.rand() - 0.5) * 50, wz = z + (this.rand() - 0.5) * 40;
      if (depthAt(wx, wz) < 13 || depthAt(wx + 14, wz) < 13 || depthAt(wx - 8, wz) < 13) continue;
      if (Math.hypot(wx - ROSE.x, wz - ROSE.z) < ROSE.r + 30) continue;
      const s = 3.2 + this.rand() * 1.6;
      g.beginPath();
      for (let q = 0; q < 2 + ((this.rand() * 2) | 0); q++) {
        const bx = wx + q * s * 2.1 - (q % 2) * 1.5, bz = wz + (q % 2) * 3.4;
        g.moveTo(bx - s, bz); g.quadraticCurveTo(bx - s / 2, bz - s * 0.75, bx, bz); g.quadraticCurveTo(bx + s / 2, bz + s * 0.75, bx + s, bz);
      }
      g.stroke();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ------------------------------------------------------------------ trees
  private plant(count: number): boolean {
    const g = this.g, t = this.trees;
    this.world();
    g.lineCap = 'round';
    const end = Math.min(t.length, this.treeAt + count * 5);
    for (let k = this.treeAt; k < end; k += 5) {
      const x = t[k], z = t[k + 1], r = t[k + 2], palm = t[k + 3] === 1, v = t[k + 4], tint = t[k + 3] > 1 ? TREE_TINT[TINTS[t[k + 3] - 2]] : null;
      if (palm) {
        // coconut palm from above: a star of fronds
        const fronds = 7, a0 = v * 6.28;
        g.strokeStyle = 'rgba(40, 70, 52, 0.26)'; g.lineWidth = 1.25;
        g.beginPath();
        for (let f = 0; f < fronds; f++) { const a = a0 + (f / fronds) * 6.283; g.moveTo(x + 0.7, z + 0.9); g.lineTo(x + 0.7 + Math.cos(a) * r, z + 0.9 + Math.sin(a) * r); }
        g.stroke();
        g.strokeStyle = `rgb(${(96 + v * 26) | 0}, ${(158 + v * 20) | 0}, ${(78 + v * 16) | 0})`; g.lineWidth = 1.05;
        g.beginPath();
        for (let f = 0; f < fronds; f++) { const a = a0 + (f / fronds) * 6.283; g.moveTo(x, z); g.lineTo(x + Math.cos(a) * r, z + Math.sin(a) * r); }
        g.stroke();
        g.fillStyle = 'rgba(92, 66, 40, 0.9)';
        g.beginPath(); g.arc(x, z, 0.55, 0, 6.283); g.fill();
      } else {
        g.fillStyle = 'rgba(34, 62, 50, 0.24)';
        g.beginPath(); g.arc(x + r * 0.24, z + r * 0.3, r, 0, 6.283); g.fill();
        const [cr, cg, cb] = tint ?? [88, 150, 86];
        g.fillStyle = `rgb(${(cr + v * (tint ? 18 : 34)) | 0}, ${(cg + v * (tint ? 18 : 26)) | 0}, ${(cb + v * 20) | 0})`;
        g.beginPath(); g.arc(x, z, r, 0, 6.283); g.fill();
        g.fillStyle = tint ? 'rgba(255, 246, 214, 0.34)' : 'rgba(196, 224, 142, 0.42)';
        g.beginPath(); g.arc(x - r * 0.26, z - r * 0.28, r * 0.56, 0, 6.283); g.fill();
        g.strokeStyle = tint ? 'rgba(84, 56, 52, 0.45)' : 'rgba(36, 76, 52, 0.5)'; g.lineWidth = 0.32;
        g.beginPath(); g.arc(x, z, r, -0.5, 2.3); g.stroke();
      }
    }
    this.treeAt = end;
    g.setTransform(1, 0, 0, 1, 0, 0);
    return end >= t.length;
  }

  // ------------------------------------------------------------------ compass rose
  private rose(): void {
    const g = this.g, R = ROSE.r;
    this.world();
    g.translate(ROSE.x, ROSE.z);
    g.lineJoin = 'round';
    const ink = 'rgba(74, 50, 32, 0.9)', red = '#b5472f', paper = '#f6edd6';
    g.fillStyle = 'rgba(246, 237, 214, 0.55)';
    g.beginPath(); g.arc(0, 0, R * 0.8, 0, 6.283); g.fill();
    g.strokeStyle = ink;
    g.lineWidth = 0.7; g.beginPath(); g.arc(0, 0, R * 0.8, 0, 6.283); g.stroke();
    g.lineWidth = 0.35; g.beginPath(); g.arc(0, 0, R * 0.72, 0, 6.283); g.stroke();
    g.beginPath();
    for (let k = 0; k < 64; k++) { const a = (k / 64) * 6.283, r0 = k % 4 === 0 ? 0.64 : 0.68; g.moveTo(Math.cos(a) * R * r0, Math.sin(a) * R * r0); g.lineTo(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72); }
    g.stroke();
    // points: 8 small, 4 diagonal, 4 cardinal; each split into a dark and a light half
    const pointAt = (a: number, len: number, wid: number, dark: string) => {
      const c = Math.cos(a), s = Math.sin(a), tx = c * len, tz = s * len;
      for (const side of [-1, 1]) {
        const bx = Math.cos(a + side * Math.PI / 2) * wid + c * wid, bz = Math.sin(a + side * Math.PI / 2) * wid + s * wid;
        g.fillStyle = side < 0 ? dark : paper;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(bx, bz); g.lineTo(tx, tz); g.closePath(); g.fill();
        g.lineWidth = 0.3; g.stroke();
      }
    };
    for (let k = 0; k < 8; k++) pointAt((k + 0.5) * Math.PI / 4, R * 0.5, R * 0.05, 'rgba(74, 50, 32, 0.75)');
    for (let k = 0; k < 4; k++) pointAt(Math.PI / 4 + k * Math.PI / 2, R * 0.66, R * 0.075, '#3f7f93');
    for (let k = 0; k < 4; k++) pointAt(k * Math.PI / 2, R * (k === 3 ? 1.02 : 0.9), R * 0.095, k === 3 ? red : 'rgba(74, 50, 32, 0.92)');
    g.fillStyle = paper; g.lineWidth = 0.4;
    g.beginPath(); g.arc(0, 0, R * 0.055, 0, 6.283); g.fill(); g.stroke();
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
}
