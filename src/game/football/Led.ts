import * as THREE from 'three';

const W = 880, H = 300;
const FONT = "'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', 'Source Han Sans SC', sans-serif";
export const AMBER = '#ffc04a', GREEN = '#59f0a8', RED = '#ff6a55', WHITE = '#f4fbff', DIM = '#35506a';

/** Shots of a shoot-out so far: true went in, false did not. */
export type Marks = boolean[];
export type Screen =
  | { kind: 'idle'; clock: string; goals: number; best: string }
  | { kind: 'pk'; you: Marks; them: Marks; line: string; color?: string }
  | { kind: 'target'; left: number; score: number; line: string; best: number }
  | { kind: 'flash'; big: string; small: string; color: string };

/** The picture on both LED walls: one canvas, drawn again only when something on it changes. */
export class Led {
  readonly group = new THREE.Group();
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;
  private tex: THREE.CanvasTexture;
  private last = '';
  private grid: CanvasPattern;

  constructor(walls: { x: number; y: number; z: number; yaw: number }[], w: number, h: number) {
    this.canvas.width = W; this.canvas.height = H;
    this.g = this.canvas.getContext('2d')!;
    const dot = document.createElement('canvas');
    dot.width = dot.height = 4;
    const d = dot.getContext('2d')!;
    d.fillStyle = 'rgba(0, 0, 0, 0.5)'; d.fillRect(3, 0, 1, 4); d.fillRect(0, 3, 4, 1);
    this.grid = this.g.createPattern(dot, 'repeat')!;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(1.5, 1.5, 1.5) }), geo = new THREE.PlaneGeometry(w, h);
    for (const p of walls) { const m = new THREE.Mesh(geo, mat); m.position.set(p.x, p.y, p.z); m.rotation.y = p.yaw; this.group.add(m); }
    this.show({ kind: 'idle', clock: '--:--', goals: 0, best: '' });
  }

  private text(s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', weight = 800): void {
    const g = this.g;
    g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color;
    g.fillText(s, x, y);
  }

  private dots(marks: Marks, x: number, y: number, n: number): void {
    const g = this.g;
    for (let i = 0; i < n; i++) {
      const m = marks[i], cx = x + i * 46;
      g.lineWidth = 6; g.lineCap = 'round';
      if (m === undefined) { g.strokeStyle = DIM; g.beginPath(); g.arc(cx, y, 13, 0, 7); g.stroke(); }
      else if (m) { g.fillStyle = GREEN; g.beginPath(); g.arc(cx, y, 16, 0, 7); g.fill(); }
      else { g.strokeStyle = RED; g.beginPath(); g.moveTo(cx - 12, y - 12); g.lineTo(cx + 12, y + 12); g.moveTo(cx + 12, y - 12); g.lineTo(cx - 12, y + 12); g.stroke(); }
    }
  }

  show(s: Screen): void {
    const key = JSON.stringify(s);
    if (key === this.last) return;
    this.last = key;
    const g = this.g;
    g.fillStyle = '#050b14'; g.fillRect(0, 0, W, H);
    if (s.kind === 'idle') {
      this.text('海 风 足 球 馆', W / 2, 74, 74, WHITE);
      g.fillStyle = AMBER; g.fillRect(90, 128, W - 180, 4);
      this.text(s.clock, 210, 210, 104, AMBER);
      this.text('今日进球', 520, 176, 34, '#9fc4dd', 'center', 600); this.text(String(s.goals), 520, 234, 66, GREEN);
      this.text('最佳战绩', 740, 176, 34, '#9fc4dd', 'center', 600); this.text(s.best, 740, 234, 40, WHITE);
    } else if (s.kind === 'pk') {
      const n = Math.max(5, s.you.length, s.them.length), from = Math.max(0, n - 5), cut = (m: Marks) => m.slice(from);
      this.text('点球大战', W / 2, 38, 40, AMBER);
      this.text('你', 60, 116, 56, WHITE, 'left'); this.dots(cut(s.you), 330, 116, 5); this.text(String(s.you.filter(Boolean).length), 700, 116, 92, GREEN);
      this.text('海鸥队', 60, 200, 56, WHITE, 'left'); this.dots(cut(s.them), 330, 200, 5); this.text(String(s.them.filter(Boolean).length), 700, 200, 92, AMBER);
      this.text(s.line, W / 2, 266, 38, s.color ?? '#9fc4dd');
    } else if (s.kind === 'target') {
      this.text('限时打靶', W / 2, 38, 40, AMBER);
      this.text(String(s.left), 200, 148, 150, s.left <= 10 ? RED : WHITE); this.text('秒', 335, 188, 40, '#9fc4dd');
      this.text(String(s.score), 640, 148, 150, GREEN);
      this.text(s.line, W / 2, 262, 38, '#9fc4dd');
    } else {
      this.text(s.big, W / 2, 128, 150, s.color); this.text(s.small, W / 2, 246, 44, WHITE);
    }
    g.fillStyle = this.grid; g.fillRect(0, 0, W, H);
    this.tex.needsUpdate = true;
  }
}
