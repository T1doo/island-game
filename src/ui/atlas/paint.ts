import type { GameAssets } from '../../core/Assets';

/** The part of the world the atlas shows, in metres. The island sits inside with open sea around it. */
export const REGION = { x0: -760, z0: -560, w: 1500, h: 1120 };
/** Where the compass rose is painted (open sea south-east of the island) and how big it is. */
export const ROSE = { x: 468, z: 352, r: 56 };
/** Paper colour at the edge of the sheet; the atlas panel uses the same colour so the painting has no visible border. */
export const PAPER: [number, number, number] = [243, 233, 207];

const SUN = (() => { const v = [-0.62, 0.6, -0.5], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
const TREE_R: Record<string, number> = { treeA: 4.4, treeB: 3.9, treeC: 5.8, palm: 3.3, palmB: 3.1 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sat = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Traces the lines where a height grid crosses `level` and joins them into polylines.
 * `get(i, j)` reads the grid; the result is in grid units.
 */
export function traceContours(get: (i: number, j: number) => number, i0: number, j0: number, i1: number, j1: number, level: number): Float32Array[] {
  const W = i1 - i0 + 1;
  const px = new Map<number, [number, number]>();
  const links = new Map<number, number[]>();
  // an edge id: 2 * cell index for the edge going right from (i, j), + 1 for the edge going down
  const point = (i: number, j: number, down: boolean, a: number, b: number): number => {
    const id = ((j - j0) * W + (i - i0)) * 2 + (down ? 1 : 0);
    if (!px.has(id)) { const t = (level - a) / (b - a); px.set(id, down ? [i, j + t] : [i + t, j]); }
    return id;
  };
  const link = (p: number, q: number) => {
    let l = links.get(p); if (!l) links.set(p, l = []); l.push(q);
    l = links.get(q); if (!l) links.set(q, l = []); l.push(p);
  };
  for (let j = j0; j < j1; j++) {
    let a = get(i0, j), d = get(i0, j + 1);
    for (let i = i0; i < i1; i++) {
      const b = get(i + 1, j), c = get(i + 1, j + 1);
      const k = (a > level ? 1 : 0) | (b > level ? 2 : 0) | (c > level ? 4 : 0) | (d > level ? 8 : 0);
      if (k !== 0 && k !== 15) {
        const T = () => point(i, j, false, a, b), R = () => point(i + 1, j, true, b, c), B = () => point(i, j + 1, false, d, c), L = () => point(i, j, true, a, d);
        switch (k) {
          case 1: case 14: link(T(), L()); break;
          case 2: case 13: link(T(), R()); break;
          case 3: case 12: link(L(), R()); break;
          case 4: case 11: link(R(), B()); break;
          case 6: case 9: link(T(), B()); break;
          case 7: case 8: link(L(), B()); break;
          case 5: link(T(), L()); link(R(), B()); break;
          case 10: link(T(), R()); link(L(), B()); break;
        }
      }
      a = b; d = c;
    }
  }
  const out: Float32Array[] = [];
  const used = new Set<number>();
  const walk = (start: number) => {
    const line: number[] = [];
    let prev = -1, cur = start;
    for (;;) {
      used.add(cur);
      const p = px.get(cur)!; line.push(p[0], p[1]);
      const next = links.get(cur)!.find((q) => q !== prev && !used.has(q));
      if (next === undefined) {
        if (links.get(cur)!.includes(start) && line.length > 4) line.push(line[0], line[1]);     // closed ring
        break;
      }
      prev = cur; cur = next;
    }
    if (line.length >= 6) out.push(new Float32Array(line));
  };
  for (const [id, l] of links) if (l.length === 1 && !used.has(id)) walk(id);     // open lines first, from an end
  for (const id of links.keys()) if (!used.has(id)) walk(id);
  return out;
}

/** Rounds the corners of a traced line (Chaikin), so grid steps read as a pen stroke. */
export function soften(line: Float32Array, times = 2): Float32Array {
  let l = line;
  for (let t = 0; t < times; t++) {
    const n = l.length / 2, closed = l[0] === l[l.length - 2] && l[1] === l[l.length - 1];
    const out: number[] = [];
    if (!closed) out.push(l[0], l[1]);
    for (let k = 0; k < n - 1; k++) {
      const ax = l[k * 2], az = l[k * 2 + 1], bx = l[k * 2 + 2], bz = l[k * 2 + 3];
      out.push(ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25, ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75);
    }
    if (closed) out.push(out[0], out[1]); else out.push(l[l.length - 2], l[l.length - 1]);
    l = new Float32Array(out);
  }
  return l;
}

/**
 * Paints the island as a hand-tinted chart: watercolour sea and land from the baked terrain, hill shading,
 * contour lines, the river, every tree where it really stands, and a compass rose. The painting is done a
 * few milliseconds at a time (`work`) so it never stalls a frame; `ready` turns true when it is finished.
 */
export class AtlasPainter {
  readonly canvas: HTMLCanvasElement;
  ready = false;
  /** 0..1 */
  progress = 0;
  private g: CanvasRenderingContext2D;
  private W: number; private H: number;
  private row = 0;
  private stage = 0;
  private lit!: Float32Array;
  private off!: Float32Array;       // metres to the nearest land, on a coarse grid
  private offW = 0; private offH = 0;
  private noise!: Float32Array;
  private strip!: ImageData;
  private trees: number[] = [];       // x, z, r, kind (0 broadleaf, 1 palm), shade
  private treeAt = 0;
  private seed = 7;

  constructor(private assets: GameAssets, readonly ppm: number) {
    this.W = Math.round(REGION.w * ppm); this.H = Math.round(REGION.h * ppm);
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.W; this.canvas.height = this.H;
    this.g = this.canvas.getContext('2d')!;
    this.g.fillStyle = `rgb(${PAPER.join(',')})`;
    this.g.fillRect(0, 0, this.W, this.H);
  }

  private rand(): number { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  /** Paint for about `ms` milliseconds. Returns true once the chart is complete. */
  work(ms: number): boolean {
    if (this.ready) return true;
    const end = performance.now() + ms;
    do {
      if (this.stage === 0) { this.prepare(); this.stage = 1; }
      else if (this.stage === 1) {
        this.wash(Math.min(this.H, this.row + 24));
        this.progress = 0.05 + 0.75 * (this.row / this.H);
        if (this.row >= this.H) this.stage = 2;
      } else if (this.stage === 2) { this.ink(); this.stage = 3; this.progress = 0.86; }
      else if (this.stage === 3) {
        if (this.plant(600)) this.stage = 4;
        this.progress = 0.86 + 0.12 * (this.treeAt / Math.max(1, this.trees.length));
      } else { this.rose(); this.progress = 1; this.ready = true; return true; }
    } while (performance.now() < end);
    return false;
  }

  // ------------------------------------------------------------------ stage 0: lookups
  private prepare(): void {
    const { n, size } = this.assets.meta, h = this.assets.height, cell = size / (n - 1);
    // light from the north-west, as on a printed relief map
    const lit = this.lit = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const il = i > 0 ? i - 1 : i, ir = i < n - 1 ? i + 1 : i, ju = j > 0 ? j - 1 : j, jd = j < n - 1 ? j + 1 : j;
      const nx = h[j * n + il] - h[j * n + ir], nz = h[ju * n + i] - h[jd * n + i], ny = (ir - il) * cell;
      lit[j * n + i] = (nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / Math.hypot(nx, ny, nz);
    }
    // how far offshore each spot is: two chamfer passes over a 4 m grid
    const D = 4, gw = this.offW = Math.ceil(REGION.w / D) + 1, gh = this.offH = Math.ceil(REGION.h / D) + 1;
    const off = this.off = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) off[j * gw + i] = this.hAt(REGION.x0 + i * D, REGION.z0 + j * D) > 0.1 ? 0 : 1e6;
    const relax = (k: number, o: number, w: number) => { if (off[o] + w < off[k]) off[k] = off[o] + w; };
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const k = j * gw + i;
      if (i > 0) relax(k, k - 1, D);
      if (j > 0) { relax(k, k - gw, D); if (i > 0) relax(k, k - gw - 1, D * 1.414); if (i < gw - 1) relax(k, k - gw + 1, D * 1.414); }
    }
    for (let j = gh - 1; j >= 0; j--) for (let i = gw - 1; i >= 0; i--) {
      const k = j * gw + i;
      if (i < gw - 1) relax(k, k + 1, D);
      if (j < gh - 1) { relax(k, k + gw, D); if (i < gw - 1) relax(k, k + gw + 1, D * 1.414); if (i > 0) relax(k, k + gw - 1, D * 1.414); }
    }

    const N = 256, src = new Float32Array(N * N);
    for (let k = 0; k < N * N; k++) src[k] = this.rand();
    this.noise = src;
    this.strip = this.g.createImageData(this.W, 24);

    const veg = this.assets.veg, x1 = REGION.x0 + REGION.w, z1 = REGION.z0 + REGION.h;
    const list: number[][] = [];
    for (const [type, r] of Object.entries(TREE_R)) {
      const info = this.assets.meta.veg[type];
      if (!info) continue;
      const start = info.offset / 4;
      for (let k = 0; k < info.count; k++) {
        const x = veg[start + k * 4], z = veg[start + k * 4 + 1], s = veg[start + k * 4 + 3];
        if (x < REGION.x0 || x > x1 || z < REGION.z0 || z > z1) continue;
        list.push([x, z, r * s, type.startsWith('palm') ? 1 : 0, this.rand()]);
      }
    }
    list.sort((a, b) => a[1] - b[1]);          // north first, so each crown overlaps the one behind it
    for (const t of list) this.trees.push(...t);
  }

  private hAt(x: number, z: number): number {
    const { n, size } = this.assets.meta, cell = size / (n - 1), H = this.assets.height;
    let fx = (x + size / 2) / cell, fz = (z + size / 2) / cell;
    fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx; fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
    return H[k] * (1 - u) * (1 - v) + H[k + 1] * u * (1 - v) + H[k + n] * (1 - u) * v + H[k + n + 1] * u * v;
  }

  /** Smooth noise 0..1 with features about `scale` metres across. */
  private nz(x: number, z: number, scale: number): number {
    const N = 256, t = this.noise;
    let fx = x / scale, fz = z / scale;
    fx -= Math.floor(fx / N) * N; fz -= Math.floor(fz / N) * N;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, i1 = (i + 1) & 255, j1 = (j + 1) & 255;
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    const a = t[j * N + i], b = t[j * N + i1], c = t[j1 * N + i], d = t[j1 * N + i1];
    return a + (b - a) * su + (c - a + (a - b - c + d) * su) * sv;
  }

  // ------------------------------------------------------------------ stage 1: watercolour
  private wash(toRow: number): void {
    const { n, size } = this.assets.meta, half = size / 2, cell = size / (n - 1);
    const H = this.assets.height, lit = this.lit, off = this.off, splat = this.assets.splat, aux = this.assets.aux, S = this.assets.mapSize;
    const W = this.W, ppm = this.ppm, data = this.strip.data;
    const litFlat = SUN[1];
    const rays = 32, rayStep = (Math.PI * 2) / rays;
    while (this.row < toRow) {
      const first = this.row, rows = Math.min(24, toRow - first);
      for (let r = 0; r < rows; r++) {
        const z = REGION.z0 + (first + r + 0.5) / ppm;
        // height grid row
        let fz = (z + half) / cell; fz = fz < 0 ? 0 : fz > n - 1.001 ? n - 1.001 : fz;
        const hj = fz | 0, hv = fz - hj;
        // splat / aux row (texel centres)
        let tz = ((z + half) / size) * S - 0.5; tz = tz < 0 ? 0 : tz > S - 1.001 ? S - 1.001 : tz;
        const tj = tz | 0, tv = tz - tj;
        const edgeZ = Math.min(z - REGION.z0, REGION.z0 + REGION.h - z);
        for (let c = 0; c < W; c++) {
          const x = REGION.x0 + (c + 0.5) / ppm;
          let fx = (x + half) / cell; fx = fx < 0 ? 0 : fx > n - 1.001 ? n - 1.001 : fx;
          const hi = fx | 0, hu = fx - hi, k = hj * n + hi;
          const w00 = (1 - hu) * (1 - hv), w10 = hu * (1 - hv), w01 = (1 - hu) * hv, w11 = hu * hv;
          const h = H[k] * w00 + H[k + 1] * w10 + H[k + n] * w01 + H[k + n + 1] * w11;
          let tx = ((x + half) / size) * S - 0.5; tx = tx < 0 ? 0 : tx > S - 1.001 ? S - 1.001 : tx;
          const ti = tx | 0, tu = tx - ti, o = (tj * S + ti) * 4, o2 = o + S * 4;
          const a00 = (1 - tu) * (1 - tv), a10 = tu * (1 - tv), a01 = (1 - tu) * tv, a11 = tu * tv;
          const coast = ((aux[o] * a00 + aux[o + 4] * a10 + aux[o2] * a01 + aux[o2 + 4] * a11) / 255 - 0.5) * 128;   // metres inland (+) or offshore (-)
          const big = this.nz(x, z, 85), mid = this.nz(x + 311, z + 97, 13);
          let R: number, G: number, B: number;
          if (h < 0.1) {
            // ---- sea: bright shallows, a deeper teal band, then the wash thins out to bare paper
            const depth = -h;
            const gx = (x - REGION.x0) / 4, gz = (z - REGION.z0) / 4, di = Math.min(this.offW - 2, gx | 0), dj = Math.min(this.offH - 2, gz | 0), du = gx - di, dv = gz - dj, dk = dj * this.offW + di;
            const away = off[dk] * (1 - du) * (1 - dv) + off[dk + 1] * du * (1 - dv) + off[dk + this.offW] * (1 - du) * dv + off[dk + this.offW + 1] * du * dv;
            const t1 = smooth(0.5, 7, depth), t2 = smooth(5, 24, depth), t3 = Math.max(smooth(22, 38, depth), smooth(45, 170, away));
            R = mix(mix(mix(168, 104, t1), 190, t2), PAPER[0] - 14, t3);
            G = mix(mix(mix(226, 192, t1), 221, t2), PAPER[1] - 3, t3);
            B = mix(mix(mix(212, 204, t1), 214, t2), PAPER[2] + 3, t3);
            const tone = 0.955 + 0.07 * big + 0.03 * mid;
            R *= tone; G *= tone; B *= tone;
            const surf = smooth(1.1, 0.15, depth) * smooth(9, 3, away) * 0.75;         // a pale band of surf against the beach
            if (surf > 0) { R = mix(R, 252, surf); G = mix(G, 251, surf); B = mix(B, 240, surf); }
            // rhumb lines fanning out from the compass rose, as on old sea charts
            const dx = x - ROSE.x, dz = z - ROSE.z, dist = Math.hypot(dx, dz);
            if (dist > ROSE.r + 6) {
              const ang = Math.atan2(dz, dx), off = Math.abs(ang / rayStep - Math.round(ang / rayStep)) * rayStep;
              const line = (1 - sat((Math.sin(off) * dist) / 0.55)) * 0.16 * smooth(6, 16, depth);
              if (line > 0) { R = mix(R, 120, line); G = mix(G, 92, line); B = mix(B, 62, line); }
            }
          } else {
            // ---- land
            const sand = (splat[o] * a00 + splat[o + 4] * a10 + splat[o2] * a01 + splat[o2 + 4] * a11) / 255;
            const dirt = (splat[o + 1] * a00 + splat[o + 5] * a10 + splat[o2 + 1] * a01 + splat[o2 + 5] * a11) / 255;
            const rock = (splat[o + 2] * a00 + splat[o + 6] * a10 + splat[o2 + 2] * a01 + splat[o2 + 6] * a11) / 255;
            const canopy = (aux[o + 2] * a00 + aux[o + 6] * a10 + aux[o2 + 2] * a01 + aux[o2 + 6] * a11) / 255;
            const grass = sat(1 - sand - rock - dirt * 0.55);
            const wood = smooth(0.1, 0.75, canopy);
            // meadow → forest floor; drier and paler with height
            let gr = mix(203, 138, wood), gg = mix(219, 184, wood), gb = mix(139, 112, wood);
            const high = smooth(70, 170, h);
            gr = mix(gr, 196, high * 0.55); gg = mix(gg, 198, high * 0.55); gb = mix(gb, 146, high * 0.55);
            const rr = mix(176, 205, high), rg = mix(165, 194, high), rb = mix(148, 176, high);
            const d = dirt * 0.55;
            R = 244 * sand + rr * rock + 205 * d + gr * grass;
            G = 229 * sand + rg * rock + 176 * d + gg * grass;
            B = 186 * sand + rb * rock + 128 * d + gb * grass;
            const sum = sand + rock + d + grass;
            R /= sum; G /= sum; B /= sum;
            // relief: violet-grey shadow on slopes facing away from the light, warm highlight towards it
            const l = (lit[k] * w00 + lit[k + 1] * w10 + lit[k + n] * w01 + lit[k + n + 1] * w11) - litFlat;
            if (l < 0) { const s = sat(-l * 1.7); R *= 1 - 0.44 * s; G *= 1 - 0.43 * s; B *= 1 - 0.3 * s; }
            else { const s = sat(l * 2.2) * 0.2; R = mix(R, 255, s); G = mix(G, 248, s); B = mix(B, 214, s); }
            const tone = 0.95 + 0.075 * big + 0.035 * mid;
            R *= tone; G *= tone; B *= tone;
            // pigment gathers along the shore
            const rim = smooth(3.2, 0, coast) * 0.16;
            R *= 1 - rim; G *= 1 - rim * 0.9; B *= 1 - rim * 0.7;
          }
          // paper: grain, soft blotches, and edges that have yellowed
          this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
          const grain = 0.985 + (this.seed / 4294967296) * 0.03;
          const edge = smooth(90, 0, Math.min(edgeZ, x - REGION.x0, REGION.x0 + REGION.w - x));
          R = mix(R, PAPER[0], edge) * grain; G = mix(G, PAPER[1], edge) * grain; B = mix(B, PAPER[2], edge) * grain;
          const q = (r * W + c) * 4;
          data[q] = R; data[q + 1] = G; data[q + 2] = B; data[q + 3] = 255;
        }
      }
      this.g.putImageData(this.strip, 0, first, 0, 0, W, rows);
      this.row += rows;
    }
  }

  private world(): void {
    const p = this.ppm;
    this.g.setTransform(p, 0, 0, p, -REGION.x0 * p, -REGION.z0 * p);
  }

  private strokeLines(lines: Float32Array[], scale: number, off: number): void {
    const g = this.g;
    g.beginPath();
    for (const l of lines) {
      g.moveTo(l[0] * scale + off, l[1] * scale + off);
      for (let k = 2; k < l.length; k += 2) g.lineTo(l[k] * scale + off, l[k + 1] * scale + off);
    }
    g.stroke();
  }

  // ------------------------------------------------------------------ stage 2: ink
  private ink(): void {
    const g = this.g, meta = this.assets.meta, { n, size } = meta, half = size / 2, cell = size / (n - 1), H = this.assets.height;
    this.world();
    g.lineJoin = 'round'; g.lineCap = 'round';
    const gi = (x: number) => Math.max(0, Math.min(n - 1, Math.round((x + half) / cell)));
    const i0 = gi(REGION.x0), i1 = gi(REGION.x0 + REGION.w), j0 = gi(REGION.z0), j1 = gi(REGION.z0 + REGION.h);

    // contour lines every 20 m from a half-resolution grid (smoother lines), every 100 m drawn heavier
    const half2 = (v: number) => v >> 1;
    const get2 = (i: number, j: number) => H[Math.min(n - 1, j * 2) * n + Math.min(n - 1, i * 2)];
    for (let level = 20; level <= meta.hMax; level += 20) {
      const lines = traceContours(get2, half2(i0), half2(j0), half2(i1), half2(j1), level).map((l) => soften(l, 1));
      const index = level % 100 === 0;
      g.strokeStyle = index ? 'rgba(104, 64, 38, 0.62)' : 'rgba(116, 76, 46, 0.4)';
      g.lineWidth = index ? 0.8 : 0.5;
      this.strokeLines(lines, cell * 2, -half);
    }

    // hachures: short pen strokes running downhill wherever the ground is too steep to walk (climbing only)
    g.strokeStyle = 'rgba(66, 46, 34, 0.42)'; g.lineWidth = 0.34;
    g.beginPath();
    for (let z = REGION.z0 + 2; z < REGION.z0 + REGION.h; z += 3.6) for (let x = REGION.x0 + 2; x < REGION.x0 + REGION.w; x += 3.6) {
      const hx = x + (this.rand() - 0.5) * 3, hz = z + (this.rand() - 0.5) * 3;
      if (this.hAt(hx, hz) < 1) continue;
      const sx = (this.hAt(hx + 1.2, hz) - this.hAt(hx - 1.2, hz)) / 2.4, sz = (this.hAt(hx, hz + 1.2) - this.hAt(hx, hz - 1.2)) / 2.4, sl = Math.hypot(sx, sz);
      if (sl < 0.9) continue;
      const len = Math.min(4.2, 1.6 + sl * 1.3) / sl;
      g.moveTo(hx + sx * len * 0.4, hz + sz * len * 0.4); g.lineTo(hx - sx * len * 0.6, hz - sz * len * 0.6);
    }
    g.stroke();

    // waterlines: fine blue lines following the sea floor just off the shore, fainter further out
    for (const [depth, alpha] of [[1.3, 0.55], [3.2, 0.36], [5.6, 0.22]]) {
      g.strokeStyle = `rgba(44, 116, 146, ${alpha})`; g.lineWidth = 0.5;
      this.strokeLines(traceContours((i, j) => H[j * n + i], i0, j0, i1, j1, -depth).filter((l) => l.length > 24).map((l) => soften(l, 2)), cell, -half);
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
    stream(meta.upper); stream(meta.river);
    const pool = meta.landmarks.pool, fall = meta.landmarks.fall;
    g.fillStyle = '#9fd6e4'; g.strokeStyle = 'rgba(44, 104, 136, 0.9)'; g.lineWidth = 0.8;
    g.beginPath(); g.arc(pool.x, pool.z, pool.r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(44, 104, 136, 0.45)'; g.lineWidth = 0.45;
    for (const r of [0.72, 0.45]) { g.beginPath(); g.arc(pool.x + 1, pool.z - 1.5, pool.r * r, 0.4, Math.PI * 1.6); g.stroke(); }
    // the fall itself: white streaks down the cliff, seen from above
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.1;
    for (let s = -1; s <= 1; s++) {
      const ox = -fall.dirZ * s * fall.width * 0.36, oz = fall.dirX * s * fall.width * 0.36;
      g.beginPath(); g.moveTo(fall.x + ox - fall.dirX * 9, fall.z + oz - fall.dirZ * 9); g.lineTo(fall.x + ox + fall.dirX * 7, fall.z + oz + fall.dirZ * 7); g.stroke();
    }

    // coastline in dark ink, slightly heavier on the south-east side like a pen held at an angle
    const coast = traceContours((i, j) => H[j * n + i], i0, j0, i1, j1, 0.1).map((l) => soften(l, 2));
    g.strokeStyle = 'rgba(38, 58, 62, 0.35)'; g.lineWidth = 1.5;
    g.save(); g.translate(0.5, 0.6); this.strokeLines(coast, cell, -half); g.restore();
    g.strokeStyle = 'rgba(38, 58, 62, 0.92)'; g.lineWidth = 0.9;
    this.strokeLines(coast, cell, -half);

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

  // ------------------------------------------------------------------ stage 3: trees
  private plant(count: number): boolean {
    const g = this.g, t = this.trees;
    this.world();
    g.lineCap = 'round';
    const end = Math.min(t.length, this.treeAt + count * 5);
    for (let k = this.treeAt; k < end; k += 5) {
      const x = t[k], z = t[k + 1], r = t[k + 2], palm = t[k + 3] === 1, v = t[k + 4];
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
        g.fillStyle = `rgb(${(88 + v * 34) | 0}, ${(150 + v * 26) | 0}, ${(86 + v * 20) | 0})`;
        g.beginPath(); g.arc(x, z, r, 0, 6.283); g.fill();
        g.fillStyle = 'rgba(196, 224, 142, 0.42)';
        g.beginPath(); g.arc(x - r * 0.26, z - r * 0.28, r * 0.56, 0, 6.283); g.fill();
        g.strokeStyle = 'rgba(36, 76, 52, 0.5)'; g.lineWidth = 0.32;
        g.beginPath(); g.arc(x, z, r, -0.5, 2.3); g.stroke();
      }
    }
    this.treeAt = end;
    g.setTransform(1, 0, 0, 1, 0, 0);
    return end >= t.length;
  }

  // ------------------------------------------------------------------ stage 4: compass rose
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
