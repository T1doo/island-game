import './days.css';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
/** a point of a line of sugar: x and y from -0.5 to 0.5 (y up), and how thick the sugar lies there */
export type Drop = [number, number, number];
export type Stroke = Drop[];

/** The figures to trace, as lines through points of the same square; one spoonful is enough for each of them. */
const GUIDES: { name: string; lines: [number, number][][] }[] = [
  { name: '小鱼', lines: [[[0.4, 0.02], [0.27, 0.17], [0.05, 0.21], [-0.14, 0.12], [-0.25, 0.01], [-0.42, -0.17], [-0.36, 0.01], [-0.42, 0.2], [-0.25, 0.03], [-0.13, -0.1], [0.06, -0.17], [0.28, -0.12], [0.4, 0.02]], [[0.2, 0.15], [0.14, 0.02], [0.2, -0.13]], [[0.02, 0.21], [-0.04, 0.33], [-0.14, 0.26], [-0.1, 0.15]], [[0.02, 0.1], [-0.04, 0.02], [0.02, -0.07]], [[0.29, 0.06], [0.31, 0.08], [0.29, 0.09], [0.28, 0.07]]] },
  { name: '兔子', lines: [[[-0.02, 0.1], [-0.12, 0.3], [-0.1, 0.43], [-0.02, 0.34], [0.03, 0.14], [0.09, 0.34], [0.17, 0.43], [0.19, 0.29], [0.12, 0.1], [0.19, 0.0], [0.13, -0.1], [0.16, -0.24], [0.1, -0.38], [-0.12, -0.4], [-0.27, -0.3], [-0.25, -0.12], [-0.08, -0.04], [-0.06, 0.04], [-0.02, 0.1]], [[-0.27, -0.24], [-0.37, -0.22], [-0.37, -0.32], [-0.27, -0.31]], [[0.1, 0.02], [0.12, 0.035], [0.1, 0.045]], [[-0.1, -0.38], [-0.13, -0.26], [-0.02, -0.2], [0.05, -0.28]]] },
  { name: '蝴蝶', lines: [[[0, 0.17], [0, -0.22]], [[0, 0.1], [0.14, 0.32], [0.36, 0.33], [0.38, 0.12], [0.2, 0.0], [0, 0.02], [0.2, -0.05], [0.28, -0.22], [0.15, -0.32], [0.02, -0.12]], [[0, 0.1], [-0.14, 0.32], [-0.36, 0.33], [-0.38, 0.12], [-0.2, 0.0], [0, 0.02], [-0.2, -0.05], [-0.28, -0.22], [-0.15, -0.32], [-0.02, -0.12]], [[0, 0.17], [0.07, 0.3], [0.12, 0.31]], [[0, 0.17], [-0.07, 0.3], [-0.12, 0.31]], [[0.2, 0.2], [0.27, 0.23], [0.27, 0.16], [0.2, 0.2]], [[-0.2, 0.2], [-0.27, 0.23], [-0.27, 0.16], [-0.2, 0.2]]] },
  { name: '海星', lines: [[...Array(21)].map((_, i) => { const a = Math.PI / 2 + i * Math.PI / 10, r = [0.4, 0.29, 0.17, 0.29][i % 4]; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number]; }), [[0.0, 0.24], [0.0, 0.05], [0.18, 0.06]], [[0.0, 0.05], [0.12, -0.13]], [[0.0, 0.05], [-0.12, -0.13]], [[0.0, 0.05], [-0.18, 0.06]]] },
  { name: '随便画', lines: [] },
];
/** length of sugar in the ladle, in widths of the slab */
const LADLE = 7, STEP = 0.012;

/** The marble slab: a thin thread of hot sugar runs wherever the finger or the mouse is drawn, thicker where the hand lingers. */
export class SugarPanel {
  isOpen = false;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  /** the finished figure, or null */
  onDone: (lines: Stroke[] | null, name: string) => void = () => {};
  /** sugar is running (for the sound) */
  onRun: () => void = () => {};
  private root = el('div', 'dy-panel sugar'); private slab = el('canvas', 'dy-slab'); private c: CanvasRenderingContext2D;
  private meter = el('i', ''); private tabs: HTMLButtonElement[] = []; private go = el('button', 'dy-btn main', '沾上竹签，拿走');
  private lines: Stroke[] = []; private now: Stroke | null = null; private used = 0; private guide = 0; private last = 0; private ran = 0;

  constructor() {
    this.slab.width = this.slab.height = 900; this.c = this.slab.getContext('2d')!;
    const box = el('div', 'dy-card'), kinds = el('div', 'dy-ready'), row = el('div', 'dy-row'), stop = el('button', 'dy-btn', '不画了'), again = el('button', 'dy-btn', '刮掉重来'), gauge = el('div', 'dy-gauge');
    GUIDES.forEach((g, i) => { const b = el('button', 'dy-word', g.name); b.type = 'button'; b.addEventListener('click', () => this.pick(i)); this.tabs.push(b); kinds.append(b); });
    this.go.type = stop.type = again.type = 'button';
    this.go.addEventListener('click', () => this.finish(true)); stop.addEventListener('click', () => this.finish(false)); again.addEventListener('click', () => this.pick(this.guide));
    gauge.append(el('span', '', '糖勺'), this.meter);
    row.append(stop, again);
    box.append(el('h3', '', '画一支糖画'), el('p', 'dy-tip', '按住石板慢慢拖，糖丝就跟着流下来。手慢一点，线就粗一点。'), kinds, gauge, row, this.go);
    this.root.append(this.slab, box);
    document.body.append(this.root);
    for (const type of ['pointerdown', 'touchstart', 'touchmove', 'mousedown', 'wheel'] as const) this.root.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'touchmove') e.preventDefault(); }, { passive: false });
    const s = this.slab;
    s.addEventListener('pointerdown', (e) => { s.setPointerCapture(e.pointerId); this.now = null; this.pour(e); });
    s.addEventListener('pointermove', (e) => { if (e.buttons || e.pressure > 0) for (const p of e.getCoalescedEvents?.() ?? [e]) this.pour(p); });
    for (const t of ['pointerup', 'pointercancel'] as const) s.addEventListener(t, () => { this.now = null; });
    window.addEventListener('keydown', (e) => { if (!this.isOpen || /^F\d/.test(e.code)) return; e.stopImmediatePropagation(); if (e.code === 'Escape') { e.preventDefault(); this.finish(false); } else if (e.code === 'Enter' && this.lines.length) { e.preventDefault(); this.finish(true); } }, true);
    window.addEventListener('keyup', (e) => { if (this.isOpen) e.stopImmediatePropagation(); }, true);
  }

  open(): void { if (this.isOpen) return; this.isOpen = true; this.pick(this.guide); this.root.classList.add('open'); document.documentElement.classList.add('talking'); this.onOpen(); }
  close(): void { this.finish(false); }

  private finish(keep: boolean): void {
    if (!this.isOpen) return;
    this.isOpen = false; this.now = null;
    this.root.classList.remove('open'); document.documentElement.classList.remove('talking');
    this.onClose(); this.onDone(keep && this.lines.some((l) => l.length > 1) ? this.lines : null, GUIDES[this.guide].name);
  }

  private pick(i: number): void { this.guide = i; this.lines = []; this.now = null; this.used = 0; this.tabs.forEach((t, k) => t.classList.toggle('on', k === i)); this.draw(); }

  private pour(e: PointerEvent): void {
    const r = this.slab.getBoundingClientRect(), x = Math.min(0.48, Math.max(-0.48, (e.clientX - r.left) / r.width - 0.5)), y = Math.min(0.48, Math.max(-0.48, 0.5 - (e.clientY - r.top) / r.height)), t = e.timeStamp;
    if (this.used >= LADLE) return;
    if (!this.now) { this.now = [[x, y, 0.016]]; this.lines.push(this.now); this.last = t; this.draw(); return; }
    const p = this.now[this.now.length - 1], d = Math.hypot(x - p[0], y - p[1]);
    if (d < STEP) { p[2] = Math.min(0.022, p[2] + 0.00004 * Math.min(60, t - this.last)); return; }
    const speed = d / Math.max(4, t - this.last) * 1000, w = p[2] + (Math.min(0.018, Math.max(0.0075, 0.0165 - speed * 0.0065)) - p[2]) * 0.35;
    const n = Math.max(1, Math.round(d / (STEP * 2)));
    for (let k = 1; k <= n; k++) this.now.push([p[0] + (x - p[0]) * k / n, p[1] + (y - p[1]) * k / n, w]);
    this.last = t; this.used += d;
    if (this.used - this.ran > 0.5 || this.used < this.ran) { this.ran = this.used; this.onRun(); }
    this.draw();
  }

  private due = false;
  /** Drawn once a frame however many points the finger sent. */
  private draw(): void { if (this.due) return; this.due = true; requestAnimationFrame(() => { this.due = false; this.paint(); }); }
  private paint(): void {
    const { c } = this, S = 900, at = (p: readonly number[]): [number, number] => [(p[0] + 0.5) * S, (0.5 - p[1]) * S];
    // white marble with grey veins, a little oil on it
    const g = c.createLinearGradient(0, 0, S, S); g.addColorStop(0, '#f3efe8'); g.addColorStop(0.5, '#e6e1d8'); g.addColorStop(1, '#f1ece4');
    c.fillStyle = g; c.fillRect(0, 0, S, S); c.lineCap = c.lineJoin = 'round';
    for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(-20, k * 130 - 90); c.bezierCurveTo(260, k * 118 + 40 * Math.sin(k * 2), 520, k * 140 - 150, 930, k * 125 - 40 + 60 * Math.cos(k)); c.lineWidth = 1.5 + (k % 3); c.strokeStyle = `rgba(120,118,116,${0.08 + 0.05 * (k % 3)})`; c.stroke(); }
    c.setLineDash([3, 15]); c.lineWidth = 7; c.strokeStyle = 'rgba(150,96,40,0.42)';
    for (const l of GUIDES[this.guide].lines) {
      c.beginPath(); c.moveTo(...at(l[0]));
      for (let i = 1; i < l.length - 1; i++) { const a = at(l[i]), b = at(l[i + 1]); c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
      c.lineTo(...at(l[l.length - 1])); c.stroke();
    }
    c.setLineDash([]);
    // the sugar: a dark rim, the amber, and a thread of light on it
    for (const [grow, dx, color] of [[1.5, 5, 'rgba(90,50,20,0.22)'], [1.18, 0, '#8f4a12'], [0.86, 0, '#d98a26'], [0.28, -2.5, 'rgba(255,238,190,0.9)']] as const) for (const l of this.lines) {
      c.strokeStyle = c.fillStyle = color;
      if (l.length === 1) { const [x, y] = at(l[0]); c.beginPath(); c.arc(x + dx, y + dx, l[0][2] * S * grow, 0, 6.284); c.fill(); continue; }
      for (let i = 1; i < l.length; i++) { const a = at(l[i - 1]), b = at(l[i]); c.beginPath(); c.moveTo(a[0] + dx, a[1] + dx); c.lineTo(b[0] + dx, b[1] + dx); c.lineWidth = (l[i - 1][2] + l[i][2]) * S * grow; c.stroke(); }
    }
    this.meter.style.setProperty('--left', String(Math.max(0, 1 - this.used / LADLE)));
    this.go.disabled = !this.lines.some((l) => l.length > 1);
  }
}
