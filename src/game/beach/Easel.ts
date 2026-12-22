import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Spot } from '../../world/Beaches';
import { smooth, type PlayCtx } from '../play/kit';
import { local, type BeachToy, type Near } from './kit';

/** The canvas on the easel (painter() in tools/blender/strand_gear.py): its size, its middle and how far it leans back. */
const CANVAS = { w: 0.608, h: 0.448, lean: 0.2 }, MID = 0.915 + 0.23;
const STOOL = { ahead: 0.66, top: 0.45 };
/** what a picture is measured in, whatever its size in pixels */
const W = 512, H = 377;
/** The brushes, wide to narrow: distance between strokes, width and length of one, how much must be missing before it is worth a stroke, seconds spent, and the parts of the picture worked on one after another. */
const PASSES = [
  { step: 25, wide: 25, long: 50, worth: -1, seconds: 4, across: 4, down: 3 },
  { step: 13, wide: 11.5, long: 27, worth: 9, seconds: 6, across: 5, down: 4 },
  { step: 7, wide: 5.8, long: 14, worth: 13, seconds: 7, across: 6, down: 5 },
  { step: 4, wide: 2.9, long: 7.5, worth: 15, seconds: 5.5, across: 7, down: 5 },
];
const LOOK = 2, DIP = 0.95, TIP = 0.155;             // seconds of measuring, and of fetching colour; from the fist to the end of the brush

interface Stroke { x: number; y: number; long: number; wide: number; angle: number; color: string }
/** Where the brush is: its tip, the way it points, what is above it, and how it lies in the hand (0 along the thumb like a stick, 1.22 like a pen). */
interface Brush { tip: THREE.Vector3; way: THREE.Vector3; up: THREE.Vector3; grip: number }
const brush = (): Brush => ({ tip: new THREE.Vector3(), way: new THREE.Vector3(0, 1, 0), up: new THREE.Vector3(0, 0, 1), grip: 0 });

const F = new THREE.Vector3(), L = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Matrix4();

function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high';
  return [c, g];
}

/** A smaller copy whose every pixel is the mean of what it covers (halved step by step). */
function shrink(from: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  let c = from;
  while (c.width > w * 2) { const [n, g] = sheet(Math.max(w, c.width >> 1), Math.max(h, c.height >> 1)); g.drawImage(c, 0, 0, n.width, n.height); c = n; }
  const [n, g] = sheet(w, h); g.drawImage(c, 0, 0, w, h);
  return n;
}

function dab(g: CanvasRenderingContext2D, d: Stroke): void {
  const c = Math.cos(d.angle) * d.long / 2, s = Math.sin(d.angle) * d.long / 2;
  g.globalAlpha = 0.9; g.strokeStyle = d.color; g.lineWidth = d.wide;
  g.beginPath(); g.moveTo(d.x - c, d.y - s); g.quadraticCurveTo(d.x + s * 0.12, d.y - c * 0.12, d.x + c, d.y + s); g.stroke();
}

/** The view in strokes of ever finer brushes: each only where the one before it has left something out, along the edges of what it paints. */
export function strokesOf(view: HTMLCanvasElement): Stroke[][] {
  let seed = 29;
  const [so, sg] = sheet(W, H);                     // painted along, to see what each brush leaves to the next
  sg.lineCap = 'round'; sg.fillStyle = '#efe8d9'; sg.fillRect(0, 0, W, H);
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  return PASSES.map((p) => {
    const w = Math.round(W / p.step), h = Math.round(H / p.step), read = (c: HTMLCanvasElement) => shrink(c, w, h).getContext('2d')!.getImageData(0, 0, w, h).data, px = read(view), old = read(so);
    // brighter and a little more colourful than it looks: a picture hangs in the light of the day as well
    for (let i = 0; i < px.length; i += 4) { const grey = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; for (let c = 0; c < 3; c++) px[i + c] = 255 * Math.min(1, Math.max(0, (grey + (px[i + c] - grey) * 1.22) / 255)) ** 0.8; }
    const light = (x: number, y: number) => { const i = 4 * (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))); return px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; };
    const parts: Stroke[][] = Array.from({ length: p.across * p.down }, () => []);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      if (Math.abs(px[i] - old[i]) + Math.abs(px[i + 1] - old[i + 1]) + Math.abs(px[i + 2] - old[i + 2]) < p.worth * 3) continue;
      const gx = light(x + 1, y) - light(x - 1, y), gy = light(x, y + 1) - light(x, y - 1), edge = Math.hypot(gx, gy);
      // along an edge where there is one, else as the hand likes it: nearly level
      const angle = edge > 14 ? Math.atan2(gx, -gy) + (rnd() - 0.5) * 0.3 : (rnd() - 0.5) * 0.55 - 0.08;
      const k = 0.95 + rnd() * 0.1, paint = (v: number) => Math.round(Math.min(255, v * k));
      const sx = (x + 0.5 + (rnd() - 0.5) * 0.8) * W / w, sy = (y + 0.5 + (rnd() - 0.5) * 0.8) * H / h;
      const row = Math.min(p.down - 1, Math.floor(y / h * p.down)), col = Math.min(p.across - 1, Math.floor(x / w * p.across));
      parts[row * p.across + (row % 2 ? p.across - 1 - col : col)].push({ x: sx, y: sy, long: p.long * (0.75 + rnd() * 0.5), wide: p.wide * (0.85 + rnd() * 0.3), angle, color: `rgb(${paint(px[i])},${paint(px[i + 1])},${paint(px[i + 2])})` });
    }
    for (const part of parts) for (let i = part.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [part[i], part[j]] = [part[j], part[i]]; }
    const all = parts.flat();
    for (const d of all) dab(sg, d);
    return all;
  });
}

/** One of the easels, with the picture on it. */
class Picture {
  readonly mesh: THREE.Mesh;
  readonly canvas: HTMLCanvasElement; readonly g: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;

  constructor(ctx: PlayCtx, spot: Spot, private key: string, fine: number) {
    [this.canvas, this.g] = sheet(Math.round(W * fine), Math.round(H * fine));
    this.g.scale(fine, fine); this.g.lineCap = 'round';
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(CANVAS.w, CANVAS.h), new THREE.MeshStandardMaterial({ map: this.texture, roughness: 0.75 }));
    this.mesh.receiveShadow = true;
    const holder = new THREE.Group();
    this.mesh.position.set(0, 0.915 + 0.23 * Math.cos(CANVAS.lean) + 0.0004, 0.075 - Math.tan(CANVAS.lean) * (MID - 0.9) + 0.0142); this.mesh.rotation.x = -CANVAS.lean;
    holder.position.set(spot.x, spot.y, spot.z); holder.rotation.y = spot.yaw; holder.add(this.mesh); ctx.group.add(holder);
    holder.updateMatrixWorld(true);
    this.prime();
    if (this.key) try {
      const kept = localStorage.getItem(this.key);
      if (kept) { const img = new Image(); img.onload = () => { this.g.drawImage(img, 0, 0, W, H); this.texture.needsUpdate = true; }; img.src = kept; }
    } catch { /* private browsing */ }
  }

  /** Bare linen under a thin white ground. */
  prime(): void {
    const { g } = this;
    g.globalAlpha = 1; g.fillStyle = '#efe8d9'; g.fillRect(0, 0, W, H);
    let s = 5; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 420; i++) { g.strokeStyle = i % 3 ? '#f6f1e6' : '#e6dcc8'; g.globalAlpha = 0.35; g.lineWidth = 6 + rnd() * 8; const x = rnd() * W, y = rnd() * H; g.beginPath(); g.moveTo(x - 30, y); g.lineTo(x + 30, y + (rnd() - 0.5) * 8); g.stroke(); }
    g.globalAlpha = 1; this.texture.needsUpdate = true;
  }

  dab(d: Stroke): void { dab(this.g, d); }

  /** A small red seal in the corner, as painters here sign. */
  seal(): void {
    const { g } = this, x = W - 34, y = H - 36;
    g.globalAlpha = 0.92; g.fillStyle = '#b8342a'; g.beginPath(); g.roundRect(x, y, 20, 21, 2.5); g.fill();
    g.fillStyle = '#f6ead6'; g.font = '16px "Ma Shan Zheng", "Kaiti SC", "KaiTi", "Noto Serif SC", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('岛', x + 10, y + 11.5);
    g.globalAlpha = 1; this.texture.needsUpdate = true;
  }

  save(): void { if (this.key) try { localStorage.setItem(this.key, this.canvas.toDataURL('image/jpeg', 0.82)); } catch { /* full or private: it stays for this visit */ } }
}

/** Sitting down at an easel and painting what lies in front of it: the sea of this very hour, stroke by stroke, with the brush in the hand. */
export class Easels implements BeachToy {
  /** set by the game: a finished picture goes into the travel journal too */
  keep: (picture: HTMLCanvasElement) => void = () => {};
  private pictures: Picture[];
  /** what is in the hands */
  readonly tools = new THREE.Group();
  private brush: THREE.Group; private palette: THREE.Group;
  private wet: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private on = -1;
  private phase: 'look' | 'dip' | 'paint' | 'done' = 'look';
  private t = 0;
  private pass = 0; private next = 0; private fresh = 0;
  private work: Stroke[][] = [];
  private now = brush(); private want = brush();
  private spot = new THREE.Vector3();                // where on the canvas the brush is at work, in the picture's own measure
  private asked = false;
  private near_ = 0;

  constructor(private ctx: PlayCtx, private spots: Spot[], persist: boolean, touch: boolean) {
    this.pictures = spots.map((s, i) => new Picture(ctx, s, persist ? `island.easel.v1.${i}` : '', touch ? 1.25 : 2));
    this.brush = ctx.models.spawn('brush'); this.palette = ctx.models.spawn('palette');
    this.wet = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 10, 8).scale(1, 1.9, 1), new THREE.MeshStandardMaterial({ roughness: 0.4 }));
    this.wet.position.y = 0.147; this.brush.add(this.wet);
    this.brush.visible = this.palette.visible = false;
    this.tools.add(this.brush, this.palette); ctx.group.add(this.tools);
  }

  get ride(): string { return this.on >= 0 ? 'paint' : ''; }
  /** 0 to 1: how near the camera comes */
  get close(): number { return this.near_; }

  /** The game is asked for a picture of the view: from where and which way. Null when none is wanted. */
  get wish(): { x: number; y: number; z: number; yaw: number } | null {
    if (!this.asked || this.on < 0) return null;
    const s = this.spots[this.on], [x, z] = local(s.x, s.z, s.yaw, 0, -0.75);
    return { x, y: s.y + 1.62, z, yaw: s.yaw + Math.PI };
  }

  /** What the painter sees, still on the screen's canvas. */
  take(screen: HTMLCanvasElement): void {
    this.asked = false;
    const [c, g] = sheet(W, H), h = Math.min(screen.height, screen.width * H / W), w = h * W / H;
    g.drawImage(screen, (screen.width - w) / 2, (screen.height - h) / 2, w, h, 0, 0, W, H);
    this.work = strokesOf(c);
  }

  near(player: Player): Near | null {
    if (this.on >= 0) return null;
    const p = player.pos;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i], [x, z] = local(s.x, s.z, s.yaw, 0, STOOL.ahead), d = Math.hypot(x - p.x, z - p.z);
      if (d < 1.4 && Math.abs(p.y - s.y) < 1) return { d: d * 0.8, text: '坐下来画画', at: null, act: () => this.begin(i) };
    }
    return null;
  }

  private begin(i: number): void {
    const s = this.spots[i], pl = this.ctx.player, [x, z] = local(s.x, s.z, s.yaw, 0, STOOL.ahead);
    pl.sitOn(x, z, s.y + STOOL.top, s.yaw + Math.PI);
    if (pl.state !== 'pose') return;
    this.on = i;
    this.brush.visible = this.palette.visible = true;
    this.ctx.audio.playAt('bag', x, s.y + 0.6, z, 0.35, 3, 20, 1.2);
    this.ctx.face(s.yaw + Math.PI, 0.16, 0.62);
    this.start();
    this.aim(); this.copy(1);
  }

  private start(): void { this.phase = 'look'; this.t = 0; this.pass = 0; this.next = 0; this.work = []; this.asked = true; this.spot.set(W * 0.5, H * 0.5, 0); }

  private end(): void {
    const pl = this.ctx.player;
    if (this.on < 0) return;
    if (this.phase !== 'done' && this.pass > 0) this.pictures[this.on].save();       // left half done, and it stays that way
    this.on = -1; this.asked = false; this.work = []; this.brush.visible = this.palette.visible = false; pl.gaze = null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.on < 0) return;
    hint(this.phase === 'done' ? '画好了，旅行手账里也留了一张 · 空格 起身' : this.phase === 'look' ? '先看看眼前的海 · 空格 起身' : '一笔一笔画下来 · 空格 起身');
    if (this.phase === 'done' && this.t > 1.5) offer('换一张画布再画', () => { this.pictures[this.on].prime(); this.start(); this.ctx.audio.playAt('rustle', this.ctx.player.pos.x, this.ctx.player.pos.y + 1, this.ctx.player.pos.z, 0.5, 3, 20, 0.9); });
  }

  /** A point of the picture in the world, `off` metres in front of it. */
  private place(out: THREE.Vector3, x: number, y: number, off: number): THREE.Vector3 {
    return this.pictures[this.on].mesh.localToWorld(out.set((x / W - 0.5) * CANVAS.w, (0.5 - y / H) * CANVAS.h, off));
  }

  /** Where the brush should be now. */
  private aim(): void {
    const pl = this.ctx.player, { want, phase, t } = this, h = pl.character.height / 1.7, p = pl.pos;
    F.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)); L.set(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw));
    const body = (out: THREE.Vector3, left: number, up: number, ahead: number) => out.copy(p).addScaledVector(L, left * h).addScaledVector(UP, up * h).addScaledVector(F, ahead * h);
    if (phase === 'look') {                        // held upright at arm's length beside the canvas, to measure
      body(want.tip, -0.4, 1.34 + 0.015 * Math.sin(t * 3), 0.36); want.way.set(0, 1, 0); want.up.copy(F).negate(); want.grip = 0;
    } else if (phase === 'dip') {
      this.palette.localToWorld(want.tip.set(-0.06 + 0.1 * Math.cos(this.pass * 1.4), 0.012 + 0.02 * (1 - smooth(0.3, 0.45, t) * smooth(0.95, 0.75, t)), 0.05 + 0.075 * Math.sin(this.pass * 1.4) + 0.012 * Math.sin(t * 16)));
      want.way.copy(L).multiplyScalar(0.55).addScaledVector(UP, -0.75).addScaledVector(F, 0.15); want.up.copy(UP); want.grip = 1.22;
    } else if (phase === 'paint') {
      const lift = 0.004 + 0.012 * Math.max(0, Math.sin(t * 13)), fine = PASSES[this.pass].long;
      this.place(want.tip, this.spot.x + Math.sin(t * 6.5) * fine * 0.5, this.spot.y + Math.sin(t * 4.1) * fine * 0.2, lift);
      want.way.copy(F).multiplyScalar(0.78).addScaledVector(UP, 0.36).addScaledVector(L, 0.42); want.up.copy(UP); want.grip = 1.22;
    } else {                                      // the hand down on the knee
      body(want.tip, -0.13, 0.76, 0.2); want.way.copy(F).multiplyScalar(0.7).addScaledVector(UP, 0.6).addScaledVector(L, 0.3); want.up.copy(UP); want.grip = 1.22;
    }
    want.way.normalize();
  }

  private copy(k: number): void {
    const { now, want } = this;
    now.tip.lerp(want.tip, k); now.way.lerp(want.way, k).normalize(); now.up.lerp(want.up, k); now.grip += (want.grip - now.grip) * k;
  }

  update(dt: number, _time: number, input: Input | null): void {
    const pl = this.ctx.player, i = this.on;
    this.near_ += ((i >= 0 ? 0.72 : 0) - this.near_) * (1 - Math.exp(-dt * 2.5));
    if (this.near_ < 0.003) this.near_ = 0;
    const cam = this.ctx.camera.position;
    this.pictures.forEach((q, k) => { q.mesh.visible = Math.hypot(cam.x - this.spots[k].x, cam.z - this.spots[k].z) < 200; });
    if (i < 0) return;
    if (pl.posing !== 'chair') { this.end(); return; }
    if (input?.hit('Space')) { this.end(); pl.endPose(); return; }
    this.t += dt;
    const pic = this.pictures[i], s = this.spots[i];
    if (this.phase === 'look' && this.t > LOOK && this.work.length) { this.phase = 'dip'; this.t = 0; }
    else if (this.phase === 'dip' && this.t > DIP) { this.phase = 'paint'; this.t = 0; this.next = 0; this.fresh = 0; }
    else if (this.phase === 'paint') {
      const all = this.work[this.pass], k = Math.min(1, this.t / PASSES[this.pass].seconds), upTo = Math.floor(all.length * k);
      this.fresh -= dt;
      if (this.fresh <= 0 || k >= 1) {
        this.fresh = 0.1;
        for (let n = this.next; n < upTo; n++) pic.dab(all[n]);
        if (upTo > this.next) {
          pic.texture.needsUpdate = true; this.wet.material.color.set(all[upTo - 1].color);
          this.ctx.audio.playAt('rustle', s.x, s.y + 1.1, s.z, 0.07 + 0.02 * this.pass, 2, 12, 1.9 + Math.random() * 0.5);
        }
        this.next = upTo;
      }
      // the hand goes where the last strokes went
      let x = 0, y = 0, n = 0;
      for (let q = Math.max(0, upTo - 14); q < Math.min(all.length, upTo + 14); q++) { x += all[q].x; y += all[q].y; n++; }
      if (n) this.spot.lerp(A.set(x / n, y / n, 0), 1 - Math.exp(-dt * 5));
      if (k >= 1) {
        this.t = 0; this.pass++;
        this.phase = this.pass < PASSES.length ? 'dip' : 'done';
        if (this.phase === 'done') { pic.seal(); pic.save(); this.keep(pic.canvas); this.ctx.store.add('painted'); this.pass = 0; }
      }
    }
    this.hold(dt);
  }

  private hold(dt: number): void {
    const pl = this.ctx.player, ch = pl.character, h = ch.height / 1.7;
    // the palette on the left hand, before the chest
    F.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)); L.set(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw));
    const at = A.copy(pl.pos).addScaledVector(L, 0.2 * h).addScaledVector(UP, 0.8 * h).addScaledVector(F, 0.1 * h);
    const y = B.copy(UP).addScaledVector(F, -0.28).addScaledVector(L, -0.12).normalize(), z = C.copy(F).addScaledVector(L, -0.62);
    z.addScaledVector(y, -z.dot(y)).normalize();
    const x = D.crossVectors(y, z);
    this.palette.quaternion.setFromRotationMatrix(M.makeBasis(x, y, z)); this.palette.position.copy(at).addScaledVector(y, 0.014);
    this.palette.updateMatrixWorld(true);
    ch.bow(this.phase === 'paint' ? 0.1 : this.phase === 'dip' ? 0.14 : 0);
    ch.reach('L', at, { palm: true, stick: x, knuckles: z, bend: C2.copy(L).multiplyScalar(0.6).addScaledVector(UP, -1), idle: true });
    ch.fingers('L', 0.22);
    this.aim(); this.copy(1 - Math.exp(-dt * (this.phase === 'paint' && this.t > 0.4 ? 22 : 7)));
    const { now } = this, up = B.copy(now.up).addScaledVector(now.way, -now.up.dot(now.way)).normalize(), c = Math.cos(now.grip), s = Math.sin(now.grip);
    const fist = A.copy(now.tip).addScaledVector(now.way, -TIP);
    this.brush.position.copy(fist); this.brush.quaternion.setFromUnitVectors(UP, now.way);
    ch.reach('R', fist, { stick: C.copy(now.way).multiplyScalar(c).addScaledVector(up, s), knuckles: D.copy(now.way).multiplyScalar(s).addScaledVector(up, -c), bend: C2.copy(L).multiplyScalar(-0.8).addScaledVector(UP, -1), idle: true });
    ch.fingers('R', 0.85);
    // first person: over the canvas to the sea, then at the work
    pl.gaze = pl.gaze ?? (this.phase === 'look' && this.t < 0.1 ? new THREE.Vector3() : null);
    if (pl.gaze) { if (this.phase === 'look') this.place(pl.gaze, W * 0.55, -H * 0.16, -0.4); else this.place(C2, this.phase === 'paint' ? W * 0.5 + (this.spot.x - W * 0.5) * 0.2 : W * 0.5, H * 0.56, 0), pl.gaze.lerp(C2, 1 - Math.exp(-dt * 3)); }
  }
}
const C2 = new THREE.Vector3();
