/**
 * The slow, DOM-free half of the atlas painting: the watercolour pixels and the traced lines.
 * Runs in a worker (wash.worker.ts) so the game never stutters; the painter falls back to calling it directly.
 */

/** The part of the world the atlas shows, in metres. The island sits inside with open sea around it. */
export const REGION = { x0: -760, z0: -560, w: 1500, h: 1240 };
/** Where the compass rose is painted (open sea south-east of the island) and how big it is. */
export const ROSE = { x: 468, z: 352, r: 56 };
/** Paper colour at the edge of the sheet; the atlas panel uses the same colour so the painting has no visible border. */
export const PAPER: [number, number, number] = [243, 233, 207];

export interface ChartInput {
  n: number; size: number; hMax: number;
  height: Float32Array;
  splat: Uint8ClampedArray; aux: Uint8ClampedArray; mapSize: number;
  /** pixels per metre */
  ppm: number;
}

/** Lines in world metres, each a flat [x, z, x, z, …]. */
export interface ChartLines {
  contours: { level: number; lines: Float32Array[] }[];
  water: { alpha: number; lines: Float32Array[] }[];
  coast: Float32Array[];
  /** short downhill strokes on ground too steep to walk: [x0, z0, x1, z1, …] */
  hachures: Float32Array;
}

const SUN = (() => { const v = [-0.62, 0.6, -0.5], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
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


export class Wash {
  readonly W: number; readonly H: number;
  private lit: Float32Array;
  private off: Float32Array;       // metres to the nearest land, on a coarse grid
  private offW = 0; private offH = 0;
  private noise: Float32Array;
  private seed = 7;

  constructor(private input: ChartInput) {
    this.W = Math.round(REGION.w * input.ppm); this.H = Math.round(REGION.h * input.ppm);
    const { n, size } = this.input, h = this.input.height, cell = size / (n - 1);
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
  }

  private rand(): number { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  hAt(x: number, z: number): number {
    const { n, size } = this.input, cell = size / (n - 1), H = this.input.height;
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

  /** The watercolour for `count` rows starting at `first`, as RGBA bytes. */
  rows(first: number, count: number): Uint8ClampedArray {
    const { n, size } = this.input, half = size / 2, cell = size / (n - 1);
    const H = this.input.height, lit = this.lit, off = this.off, splat = this.input.splat, aux = this.input.aux, S = this.input.mapSize;
    const W = this.W, ppm = this.input.ppm, rows = Math.min(count, this.H - first), data = new Uint8ClampedArray(W * rows * 4);
    const litFlat = SUN[1];
    const rays = 32, rayStep = (Math.PI * 2) / rays;
    {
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
    }
    return data;
  }


  /** Contours, waterlines, the coast and the hachures, traced from the height grid. */
  lines(): ChartLines {
    const { n, size, hMax } = this.input, half = size / 2, cell = size / (n - 1), H = this.input.height;
    const gi = (x: number) => Math.max(0, Math.min(n - 1, Math.round((x + half) / cell)));
    const i0 = gi(REGION.x0), i1 = gi(REGION.x0 + REGION.w), j0 = gi(REGION.z0), j1 = gi(REGION.z0 + REGION.h);
    const toWorld = (l: Float32Array, scale: number) => { for (let k = 0; k < l.length; k++) l[k] = l[k] * scale - half; return l; };
    const full = (i: number, j: number) => H[j * n + i];
    // contour lines every 20 m from a half-resolution grid (smoother lines)
    const get2 = (i: number, j: number) => H[Math.min(n - 1, j * 2) * n + Math.min(n - 1, i * 2)];
    const contours: ChartLines['contours'] = [];
    for (let level = 20; level <= hMax; level += 20) {
      contours.push({ level, lines: traceContours(get2, i0 >> 1, j0 >> 1, i1 >> 1, j1 >> 1, level).map((l) => toWorld(soften(l, 1), cell * 2)) });
    }
    // waterlines follow the sea floor just off the shore, fainter further out
    const water = ([[1.3, 0.55], [3.2, 0.36], [5.6, 0.22]] as [number, number][]).map(([depth, alpha]) => ({
      alpha, lines: traceContours(full, i0, j0, i1, j1, -depth).filter((l) => l.length > 24).map((l) => toWorld(soften(l, 2), cell)),
    }));
    const coast = traceContours(full, i0, j0, i1, j1, 0.1).map((l) => toWorld(soften(l, 2), cell));
    const hach: number[] = [];
    for (let z = REGION.z0 + 2; z < REGION.z0 + REGION.h; z += 3.6) for (let x = REGION.x0 + 2; x < REGION.x0 + REGION.w; x += 3.6) {
      const hx = x + (this.rand() - 0.5) * 3, hz = z + (this.rand() - 0.5) * 3;
      if (this.hAt(hx, hz) < 1) continue;
      const sx = (this.hAt(hx + 1.2, hz) - this.hAt(hx - 1.2, hz)) / 2.4, sz = (this.hAt(hx, hz + 1.2) - this.hAt(hx, hz - 1.2)) / 2.4, sl = Math.hypot(sx, sz);
      if (sl < 0.9) continue;
      const len = Math.min(4.2, 1.6 + sl * 1.3) / sl;
      hach.push(hx + sx * len * 0.4, hz + sz * len * 0.4, hx - sx * len * 0.6, hz - sz * len * 0.6);
    }
    return { contours, water, coast, hachures: new Float32Array(hach) };
  }
}
