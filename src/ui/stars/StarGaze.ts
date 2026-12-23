import { FIGURES, SIGHTS, type Sight } from './catalogue';
import { dice, sight, star } from './draw';
import { MoonRabbit, PLACE } from './rabbit';
import './stars.css';

const RAD = Math.PI / 180, WIDE = 62, CLOSE = 0.9, SAVE = 'island.stars.v1';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
type V3 = [number, number, number];
const dir = (ra: number, dec: number): V3 => { const a = ra * 15 * RAD, d = dec * RAD; return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]; };
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

interface Dot { v: V3; mag: number; k: number }
/** What the eye of the great telescope sees: the sky as a ball round the looker, moved with a drag, brought nearer with the wheel, two fingers or the buttons. */
export class StarGaze {
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  onFind: (all: boolean) => void = () => {};
  onKeep: ((picture: HTMLCanvasElement) => void) | null = null;
  readonly rabbit = new MoonRabbit();
  private root = el('div', 'sg');
  private canvas = el('canvas', 'sg-sky');
  private list = el('div', 'sg-list');
  private card = el('div', 'sg-card');
  private clue = el('div', 'sg-clue');
  private count = el('span', 'sg-count');
  private lineBtn!: HTMLButtonElement;
  private rows = new Map<string, HTMLButtonElement>();
  private ra = 17.2; private dec = 44; private fov = WIDE; private fovTo = WIDE;
  private vx = 0; private vy = 0;
  private night = 1;
  private lines = true;
  private byDay = false;
  private found = new Set<string>();
  private aim: Sight | null = null;
  private shown: Sight | null = null;
  private held = 0;
  private fingers = new Map<number, { x: number; y: number }>();
  private frame = 0; private last = 0;
  private bright: (Dot & { name?: string })[] = [];
  private faint: Dot[] = [];
  private river: V3[] = [];
  private glow: HTMLCanvasElement | null = null;
  private figures = FIGURES.map((f) => ({ name: f.name, at: f.stars.map((s) => dir(s[0], s[1])), runs: f.lines.split(',').filter(Boolean).map((r) => r.trim().split(' ').map(Number)) }));
  private sights = SIGHTS.map((s) => ({ s, v: dir(s.ra, s.dec) }));
  /** the way it looks: forwards, right, up */
  private f: V3 = [1, 0, 0]; private r: V3 = [0, 1, 0]; private u: V3 = [0, 0, 1];
  private scale = 1; private size = 1;

  constructor(private touch: boolean, private persist: boolean) {
    if (persist) try { for (const id of JSON.parse(localStorage.getItem(SAVE) ?? '[]')) if (SIGHTS.some((s) => s.id === id)) this.found.add(id); } catch { /* an unreadable save counts as none */ }
    for (const f of FIGURES) for (const [ra, dec, mag, k = 0, name] of f.stars) this.bright.push({ v: dir(ra, dec), mag, k, name });
    this.scatter();
    const button = (text: string, cls: string, act: () => void) => { const b = el('button', `sg-btn ${cls}`, text); b.type = 'button'; b.addEventListener('click', act); return b; };
    const book = el('div', 'sg-book'), tube = el('div', 'sg-tube'), side = el('div', 'sg-side'), head = el('h3', '', '观星簿');
    head.append(this.count);
    for (const s of SIGHTS) { const b = button(s.name, 'sg-row', () => this.pick(s)); this.rows.set(s.id, b); this.list.append(b); }
    book.append(head, this.list);
    tube.append(this.canvas, this.clue);
    const zoom = el('div', 'sg-zoom');
    zoom.append(button('−', 'round', () => this.near(1.7)), button('＋', 'round', () => this.near(1 / 1.7)));
    this.lineBtn = button('星座连线', 'on', () => { this.lines = !this.lines; this.lineBtn.classList.toggle('on', this.lines); });
    side.append(this.card, zoom, this.lineBtn, button('拍下来', 'keep', () => this.keep()), button('离开望远镜', 'quiet', () => this.close()));
    this.root.append(book, tube, side);
    document.body.append(this.root);
    this.steer(tube);
    this.show();
  }

  /** Small stars, most of them along the Milky Way, always the same ones. */
  private scatter(): void {
    const rnd = dice(1), pole = dir(12.857, 27.13), c = dir(17.761, -29), q: V3 = [pole[1] * c[2] - pole[2] * c[1], pole[2] * c[0] - pole[0] * c[2], pole[0] * c[1] - pole[1] * c[0]];
    const along = (l: number, b: number): V3 => [0, 1, 2].map((i) => Math.cos(b) * (Math.cos(l) * c[i] + Math.sin(l) * q[i]) + Math.sin(b) * pole[i]) as V3;
    for (let i = 0; i < 6200; i++) {
      const way = rnd() < 0.62, l = rnd() * Math.PI * 2, b = way ? (rnd() + rnd() + rnd() - 1.5) * 0.24 : Math.asin(rnd() * 2 - 1);
      this.faint.push({ v: along(l, b), mag: 7.6 - 3 * rnd() ** 2.6, k: rnd() * 1.5 - 0.7 });
    }
    for (let i = 0; i < 1000; i++) { const l = rnd() * Math.PI * 2; if (rnd() < 0.35 + 0.65 * Math.cos(l / 2) ** 2) this.river.push(along(l, (rnd() + rnd() - 1) * 0.12)); }
  }

  open(night: number): void {
    if (this.isOpen) return;
    this.isOpen = true; this.night = night;
    this.root.classList.toggle('day', night < 0.3);
    this.root.classList.add('open'); document.documentElement.classList.add('talking'); this.onOpen();
    if (night < 0.3) { const m = SIGHTS[0]; this.ra = m.ra - 0.35; this.dec = m.dec - 4; this.fov = this.fovTo = 30; this.aim = null; this.byDay = true; }
    else if (this.byDay) { this.byDay = false; this.ra = 17.2; this.dec = 44; this.fov = this.fovTo = WIDE; }
    this.show(); this.last = performance.now();
    const tick = (now: number): void => { if (!this.isOpen) return; this.step(Math.min(0.05, (now - this.last) / 1000)); this.last = now; this.frame = requestAnimationFrame(tick); };
    this.frame = requestAnimationFrame(tick);
  }
  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false; this.rabbit.reset(); cancelAnimationFrame(this.frame); this.fingers.clear();
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.root.classList.remove('open'); document.documentElement.classList.remove('talking'); this.onClose();
  }

  private near(k: number): void { this.fovTo = Math.min(WIDE, Math.max(CLOSE, this.fovTo * k)); }
  private pick(s: Sight): void {
    this.shown = this.found.has(s.id) ? s : null; this.aim = s; this.held = 0;
    if (this.night < 0.3 && s.kind !== 'moon') this.aim = null;
    this.show();
  }

  // ---------------------------------------------------------------- hands
  private steer(tube: HTMLElement): void {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => { e.preventDefault(); this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { c.setPointerCapture(e.pointerId); } catch { /* gone already */ } this.vx = this.vy = 0; });
    c.addEventListener('pointermove', (e) => {
      const p = this.fingers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (this.fingers.size === 1) this.pan(dx, dy);
      else {
        const o = [...this.fingers.entries()].find(([id]) => id !== e.pointerId)![1], was = Math.hypot(p.x - o.x, p.y - o.y), is = Math.hypot(e.clientX - o.x, e.clientY - o.y);
        if (was > 10 && is > 10) { this.near(was / is); this.fov = this.fovTo; }
        this.pan(dx / 2, dy / 2);
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel'] as const) c.addEventListener(t, (e) => { this.fingers.delete(e.pointerId); });
    tube.addEventListener('wheel', (e) => { e.preventDefault(); this.near(Math.exp(Math.sign(e.deltaY) * 0.16)); }, { passive: false });
    for (const type of ['touchstart', 'touchmove', 'mousedown', 'wheel', 'contextmenu'] as const) this.root.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'contextmenu') e.preventDefault(); }, { passive: type !== 'contextmenu' });
    window.addEventListener('keydown', (e) => {
      if (!this.isOpen || /^F\d/.test(e.code)) return;
      e.stopImmediatePropagation();
      if (e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space') return;
      e.preventDefault();
      if (e.code === 'Escape' || (e.code === 'KeyE' && !e.repeat)) this.close();
      else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.near(1 / 1.4); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.near(1.4);
      else if (e.code === 'KeyL') this.lineBtn.click();
      const s = this.size * 0.035;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.pan(s, 0); else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.pan(-s, 0);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.pan(0, s); else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.pan(0, -s);
    }, true);
  }
  /** Drags the sky along by so many pixels of the page. */
  private pan(dx: number, dy: number): void {
    const px = this.canvas.getBoundingClientRect().width || 1, k = this.fov / px;
    this.vx = dx * k; this.vy = dy * k;
    this.move(this.vx, this.vy);
  }
  private move(x: number, y: number): void {
    // seen from inside the ball, right ascension grows to the left
    this.dec = Math.max(-89.5, Math.min(89.5, this.dec + y));
    this.ra = (this.ra + x / 15 / Math.max(0.12, Math.cos(this.dec * RAD)) + 24) % 24;
  }

  // ---------------------------------------------------------------- the picture
  private step(dt: number): void {
    this.fov += (this.fovTo - this.fov) * (1 - Math.exp(-dt * 9));
    if (!this.fingers.size && (Math.abs(this.vx) > 1e-4 || Math.abs(this.vy) > 1e-4)) { const k = Math.exp(-dt * 5); this.vx *= k; this.vy *= k; this.move(this.vx, this.vy); }
    this.draw(); this.look(dt); this.rabbit.step(dt, this.moonWatched());
  }
  /** The moon large and in the middle, its dark patch well inside the glass. */
  private moonWatched(): boolean {
    if (this.night < 0.6 || this.fov > 4.5) return false;
    const { s, v } = this.sights[0], p = this.spot(v), n = this.size, half = s.size * RAD * this.scale / 2;
    return !!p && Math.hypot(p[0] - n / 2, p[1] - n / 2) < Math.max(n * 0.2, half * 0.6) && Math.hypot(p[0] + PLACE.x * half - n / 2, p[1] + PLACE.y * half - n / 2) < n * 0.4;
  }
  private spot(v: V3): [number, number] | null {
    const z = dot(v, this.f);
    if (z < 0.35) return null;
    const m = (2 * this.scale) / (1 + z);                                    // stereographic: figures keep their shape near the rim
    return [this.size / 2 + dot(v, this.r) * m, this.size / 2 - dot(v, this.u) * m];
  }
  private draw(): void {
    const box = this.canvas.getBoundingClientRect(), n = Math.max(200, Math.min(1400, Math.round(box.width * Math.min(2, devicePixelRatio || 1))));
    if (this.canvas.width !== n) this.canvas.width = this.canvas.height = n;
    const x = this.canvas.getContext('2d')!, a = this.ra * 15 * RAD, d = this.dec * RAD, N = this.night, unit = n / 640;
    this.size = n; this.scale = n / 2 / (2 * Math.tan((this.fov / 4) * RAD));
    this.f = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]; this.r = [Math.sin(a), -Math.cos(a), 0]; this.u = [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)];
    const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2), mix = (p: number[], q: number[]) => `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * N)).join()})`;
    g.addColorStop(0, mix([112, 172, 226], [13, 20, 44])); g.addColorStop(1, mix([74, 138, 204], [5, 8, 22]));
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, n, n);
    if (N > 0.02) {
      // the Milky Way, as light in the wide view, as many small stars close by
      const haze = Math.min(1, this.fov / 24) * 0.3 * N;
      if (haze > 0.02) {
        const g = this.glow ??= this.puff(), R = 7.5 * RAD * this.scale; x.globalCompositeOperation = 'lighter'; x.globalAlpha = haze;
        for (const v of this.river) { const p = this.spot(v); if (p && p[0] > -R && p[1] > -R && p[0] < n + R && p[1] < n + R) x.drawImage(g, p[0] - R, p[1] - R, R * 2, R * 2); }
      }
      const deep = Math.log2(WIDE / this.fov);                               // fainter ones come out as it gets nearer
      for (const s of this.faint) {
        const b = 6.9 + deep * 0.75 - s.mag;
        if (b < 0) continue;
        const p = this.spot(s.v);
        if (!p || p[0] < 0 || p[1] < 0 || p[0] > n || p[1] > n) continue;
        const r = Math.min(2.4, 0.8 + b * 0.36) * unit;
        x.globalAlpha = Math.min(1, 0.22 + b * 0.24) * N; x.fillStyle = s.k < -0.2 ? '#cfe0ff' : s.k > 0.5 ? '#ffe2c4' : '#fff'; x.fillRect(p[0] - r / 2, p[1] - r / 2, r, r);
      }
      if (this.fov < 16) { this.dust(x, n, unit, 0.7, Math.min(1, (16 - this.fov) / 6) * N, 1); if (this.fov < 4) this.dust(x, n, unit, 0.16, Math.min(1, (4 - this.fov) / 1.5) * N, 2); }
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
      if (this.lines && this.fov > 6) this.joined(x, n, unit, N);
      for (const s of this.bright) {
        const p = this.spot(s.v);
        if (!p || p[0] < -20 || p[1] < -20 || p[0] > n + 20 || p[1] > n + 20) continue;
        const r = Math.max(1.8, 7.4 - s.mag * 1.25) * unit * (1 + deep * 0.13), tw = 0.86 + 0.14 * Math.sin(this.last * 0.004 + s.mag * 99 + s.v[0] * 70);
        star(x, p[0], p[1], r * 1.5, s.k, N * tw, s.mag < 1.2 ? r * 2.6 : 0);
        if (s.name && this.fov > 5 && (s.mag < 1.6 || this.fov < 40)) this.word(x, s.name, p[0] + r * 1.4, p[1] - r * 0.9, 12.5 * unit, 'rgba(214,226,255,.72)', 'left');
      }
    }
    for (const { s, v } of this.sights) {
      if (N < 0.3 && s.kind !== 'moon') continue;
      const p = this.spot(v), w = s.size * RAD * this.scale;
      if (!p || p[0] < -w * 3 || p[1] < -w * 3 || p[0] > n + w * 3 || p[1] > n + w * 3) continue;
      sight(x, s.kind, p[0], p[1], w, Math.min(1, Math.max(0, (s.near * 2.2 - this.fov) / (s.near * 1.6))), N < 0.3 ? 0 : N);
      if (s.kind === 'moon') this.rabbit.draw(x, p[0], p[1], w);
      if (this.found.has(s.id) && w < n * 0.4 && s.kind !== 'star') this.word(x, s.name, p[0], p[1] + Math.max(16 * unit, w * 0.62 + 12 * unit), 13 * unit, 'rgba(255,217,145,.92)', 'center');
    }
    // cross hairs, very fine
    x.strokeStyle = 'rgba(255,226,170,.2)'; x.lineWidth = 1; x.beginPath();
    for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { x.moveTo(n / 2 + i * n * 0.035, n / 2 + j * n * 0.035); x.lineTo(n / 2 + i * n * 0.07, n / 2 + j * n * 0.07); }
    x.stroke();
    if (this.aim) this.arrow(x, n, unit);
  }
  /** The stars that only a telescope shows: a grid over the sky with a star somewhere in most of its squares (`cell` degrees wide). */
  private dust(x: CanvasRenderingContext2D, n: number, unit: number, cell: number, alpha: number, seed: number): void {
    const half = this.fov * 0.52, d0 = Math.floor((this.dec - half) / cell), d1 = Math.ceil((this.dec + half) / cell);
    for (let j = d0; j <= d1; j++) {
      const wide = cell / 15 / Math.max(0.05, Math.cos(j * cell * RAD)), a0 = Math.floor((this.ra - (half / cell) * wide) / wide), a1 = Math.ceil((this.ra + (half / cell) * wide) / wide);
      for (let i = a0; i <= a1; i++) {
        const h = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453, a = h - Math.floor(h), b = (a * 917.3) % 1, c = (a * 5381.7) % 1;
        if (c < 0.25) continue;
        const p = this.spot(dir((i + a) * wide, (j + b) * cell));
        if (!p) continue;
        const r = (0.9 + 1.7 * c ** 9) * unit;
        x.globalAlpha = alpha * (0.2 + 0.7 * c ** 5); x.fillStyle = b < 0.3 ? '#ffe0c0' : b > 0.7 ? '#cfe0ff' : '#fff'; x.beginPath(); x.arc(p[0], p[1], r, 0, Math.PI * 2); x.fill();
      }
    }
  }
  /** One soft patch of the Milky Way. */
  private puff(): HTMLCanvasElement {
    const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = 128;
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(150,164,214,.09)'); g.addColorStop(0.5, 'rgba(150,164,214,.035)'); g.addColorStop(1, 'rgba(150,164,214,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return c;
  }
  private word(x: CanvasRenderingContext2D, text: string, px: number, py: number, size: number, colour: string, align: CanvasTextAlign): void { x.font = `600 ${size}px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`; x.textAlign = align; x.fillStyle = colour; x.fillText(text, px, py); }
  private joined(x: CanvasRenderingContext2D, n: number, unit: number, N: number): void {
    x.strokeStyle = `rgba(140,176,238,${0.34 * N * Math.min(1, (this.fov - 6) / 8)})`; x.lineWidth = 1.1 * unit; x.beginPath();
    for (const f of this.figures) {
      const at = f.at.map((v) => this.spot(v));
      for (const run of f.runs) for (let i = 1; i < run.length; i++) { const p = at[run[i - 1]], q = at[run[i]]; if (p && q && Math.hypot(p[0] - n / 2, p[1] - n / 2) < n && Math.hypot(q[0] - n / 2, q[1] - n / 2) < n) { x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); } }
      if (f.name && this.fov > 24) { let sx = 0, sy = 0, m = 0; for (const p of at) if (p) { sx += p[0]; sy += p[1]; m++; } if (m === at.length) this.word(x, f.name, sx / m, sy / m + 15 * unit, 13 * unit, `rgba(140,176,238,${0.62 * N})`, 'center'); }
    }
    x.stroke();
  }
  /** Points from the rim of the view to the thing looked for, or rings it once it is in sight. */
  private arrow(x: CanvasRenderingContext2D, n: number, unit: number): void {
    const v = dir(this.aim!.ra, this.aim!.dec), p = this.spot(v), dx = dot(v, this.r), dy = -dot(v, this.u);
    x.strokeStyle = x.fillStyle = '#ffd991'; x.lineWidth = 2 * unit; x.globalAlpha = 0.75 + 0.25 * Math.sin(this.last * 0.005);
    if (p && Math.hypot(p[0] - n / 2, p[1] - n / 2) < n * 0.42) { const r = Math.max(20 * unit, this.aim!.size * RAD * this.scale * 0.72); if (r < n * 0.4 && this.fov > this.aim!.near) { x.setLineDash([7 * unit, 6 * unit]); x.beginPath(); x.arc(p[0], p[1], r, 0, Math.PI * 2); x.stroke(); x.setLineDash([]); } }
    else { const a = Math.atan2(dy, dx), R = n * 0.435, s = 13 * unit; x.save(); x.translate(n / 2 + Math.cos(a) * R, n / 2 + Math.sin(a) * R); x.rotate(a); x.beginPath(); x.moveTo(s, 0); x.lineTo(-s * 0.7, -s * 0.8); x.lineTo(-s * 0.3, 0); x.lineTo(-s * 0.7, s * 0.8); x.fill(); x.restore(); }
    x.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- finding things
  private look(dt: number): void {
    let hit: Sight | null = null;
    for (const { s, v } of this.sights) {
      if (this.night < 0.3 && s.kind !== 'moon') continue;
      if (this.fov < s.near * 1.02 && Math.acos(Math.min(1, dot(v, this.f))) / RAD < Math.max(this.fov * 0.2, s.size * 0.3)) hit = s;
    }
    if (!hit) { this.held = 0; return; }
    if (hit === this.shown || (this.held += dt) < 0.45) return;
    const fresh = !this.found.has(hit.id);
    this.found.add(hit.id); this.shown = hit; if (this.aim === hit) this.aim = null;
    if (fresh) {
      if (this.persist) try { localStorage.setItem(SAVE, JSON.stringify([...this.found])); } catch { /* the store is full */ }
      this.card.classList.remove('fresh'); void this.card.offsetWidth; this.card.classList.add('fresh');
      this.onFind(this.found.size === SIGHTS.length);
    }
    this.show();
  }
  private show(): void {
    this.count.textContent = ` ${this.found.size} / ${SIGHTS.length}`;
    for (const s of SIGHTS) { const b = this.rows.get(s.id)!; b.classList.toggle('sg-found', this.found.has(s.id)); b.classList.toggle('on', this.aim === s || this.shown === s); }
    const day = this.night < 0.3, s = this.shown;
    if (s) { this.card.replaceChildren(el('b', '', s.name), el('p', '', s.say)); this.clue.textContent = this.aim && this.aim !== s ? `找${this.aim.name}：${this.aim.where}` : ''; }
    else {
      this.card.replaceChildren(el('b', '', day ? '天还亮着' : this.found.size === SIGHTS.length ? '十二样都找到了' : '找一找'), el('p', '', day ? '太阳太亮，星星都躲起来了，只看得见月亮。天黑了再来，满天都是。' : this.touch ? '手指拖动天空，两指张开看得更近。点左边的名字，箭头会告诉你往哪边找。' : '按住鼠标拖动天空，滚轮看得更近。点左边的名字，箭头会告诉你往哪边找。'));
      this.clue.textContent = this.aim ? `${this.aim.name}：${this.aim.where}` : '';
    }
    if (this.aim && !this.clue.textContent) this.clue.textContent = `${this.aim.name}：${this.aim.where}`;
  }
  /** The round picture as it is in the glass, on black, for the album. */
  private keep(): void {
    if (!this.onKeep) return;
    const aim = this.aim; this.aim = null; this.draw(); this.aim = aim;
    const n = this.canvas.width, c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = c.height = n;
    x.fillStyle = '#05070d'; x.fillRect(0, 0, n, n); x.beginPath(); x.arc(n / 2, n / 2, n * 0.485, 0, Math.PI * 2); x.clip(); x.drawImage(this.canvas, 0, 0);
    this.onKeep(c);
  }
}
