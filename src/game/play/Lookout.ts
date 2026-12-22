import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Anim } from '../../player/character/Animator';
import type { Player } from '../../player/Player';
import { GuestBook } from '../../ui/GuestBook';
import { PhotoCard, type Print } from '../../ui/PhotoCard';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from './kit';

/**
 * Where one stands to be photographed (facing the lens) beside something with words on it: the middle of the picture is `side`
 * metres to their left and `back` metres behind them. `frame`: what has to be in it, half its height, the middle of that above the
 * ground, and half its width.
 */
export interface PhotoSpot {
  x: number; y: number; z: number; yaw: number; side: number; back: number;
  frame: { half: number; mid: number; wide: number };
  /** how near one has to be to be asked, and with what words */
  near: number; ask: string;
  print: Print;
}
/** The look-out on the summit: where the reader of the guest book stands, and the picture beside the stone with the name of the peak. */
export interface LookoutSpot { book: { x: number; y: number; z: number; yaw: number }; photo: PhotoSpot }

interface Host { persist: boolean; touch: boolean; freeMouse: () => void; takeMouse: () => void; postcard: () => void }

const POSES: [Anim, string][] = [['wave', '挥手'], ['n_vee', '比耶'], ['n_heart', '真心'], ['cheer', '欢呼'], ['foldArms', '抱着手臂'], ['idle', '站好'], ['dance', '跳起来'], ['sit', '坐下']];
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

/** The guest book on the summit, and the places where one has a picture taken: beside the stone up there, beside the blue sign in the bay. */
export class Lookout implements Toy {
  readonly book: GuestBook;
  readonly card: PhotoCard;
  private posing = false;
  private pose = 0;
  private count = 0;          // seconds until the shutter; 0: not counting
  private zoom = 0;
  private flick = 0;
  private pan = new THREE.Vector2();
  private spots: PhotoSpot[];
  /** the one in use, or the last */
  private spot: PhotoSpot;
  /** The next frame is the picture: the game draws it once more in full sharpness and hands it to `take`. */
  due = false;

  constructor(private ctx: PlayCtx, private at: LookoutSpot, more: PhotoSpot[], host: Host) {
    this.spots = [at.photo, ...more]; this.spot = at.photo;
    this.book = new GuestBook(host.persist, host.touch);
    this.card = new PhotoCard(host.touch);
    this.book.onOpen = this.card.onOpen = host.freeMouse;
    this.book.onClose = this.card.onClose = host.takeMouse;
    this.book.onPage = () => ctx.audio.play('click', { rate: 0.7, volume: 0.5 });
    this.card.onKeep = (small) => this.book.paste(small);
    this.card.onLeave = () => this.leave();
    this.card.onPost = () => { this.leave(); host.postcard(); };
  }

  /** A picture is being taken or looked at: the lens has the camera. */
  get busy(): boolean { return this.posing; }
  /** A panel is open and has the keys. */
  get open(): boolean { return this.book.isOpen || this.card.isOpen; }

  offer(player: Player): Offer | null {
    if (this.posing || this.open) return null;
    const p = player.pos, { book } = this.at;
    const near = (s: { x: number; y: number; z: number }, r: number) => Math.hypot(s.x - p.x, s.z - p.z) < r && Math.abs(s.y - p.y) < 0.8;
    if (near(book, 0.95)) return { text: '翻开留言簿', act: () => this.read(player) };
    const spot = this.spots.find((s) => near(s, s.near));
    return spot ? { text: spot.ask, act: () => this.begin(player, spot) } : null;
  }

  private read(player: Player): void {
    const s = this.at.book;
    player.startPose('idle', { x: s.x, z: s.z, y: s.y, yaw: s.yaw });
    this.ctx.face(s.yaw);
    this.book.stamp = this.stamp();
    this.book.open();
  }

  /** Today's date and the time of day on the island, as one writes it under a note. */
  private stamp(): string {
    const h = this.ctx.hour(), d = new Date();
    const part = h < 5 ? '深夜' : h < 7 ? '日出' : h < 11 ? '上午' : h < 14 ? '中午' : h < 17 ? '下午' : h < 19.2 ? '日落' : h < 22 ? '晚上' : '深夜';
    return `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${part}`;
  }

  // ------------------------------------------------------------------ the picture
  private begin(player: Player, s: PhotoSpot): void {
    this.spot = s;
    player.startPose(POSES[this.pose][0], { x: s.x, z: s.z, y: s.y, yaw: s.yaw, lock: true });
    if (player.state !== 'pose') return;
    this.posing = true; this.count = 0; this.pan.set(0, 0);
    this.ctx.face(s.yaw + Math.PI);
  }

  private leave(): void {
    if (!this.posing) return;
    this.posing = false; this.count = 0; this.due = false;
    this.card.counting('');
    const s = this.spot;
    if (this.ctx.player.state === 'pose') this.ctx.player.endPose(s.x, s.z, s.y);
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.posing || this.open) return;
    offer('离开镜头', () => this.leave());
    hint(this.count > 0 ? '看镜头，别动…' : `${POSES[this.pose][1]} · A D 换姿势 · 移动鼠标取景 · 空格 拍照`);
  }

  update(dt: number, _time: number, input: Input | null): void {
    this.zoom += ((this.posing ? 1 : 0) - this.zoom) * (1 - Math.exp(-dt * 4.5));
    if (!this.posing) return;
    const p = this.ctx.player;
    if (p.state !== 'pose') { this.posing = false; this.card.counting(''); return; }       // carried off by something else
    if (this.count > 0) {
      const before = Math.ceil(this.count);
      this.count -= dt;
      if (this.count <= 0) { this.count = 0; this.due = true; this.card.counting(''); return; }
      const now = Math.ceil(this.count);
      if (now !== before) { this.card.counting(String(now)); this.beep(now); }
      return;
    }
    if (!input || this.open) return;
    const x = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX;
    this.flick -= dt;
    if (Math.abs(x) < 0.4) this.flick = 0;
    else if (this.flick <= 0) {
      this.flick = 0.45;
      this.pose = (this.pose + Math.sign(x) + POSES.length) % POSES.length;
      p.poseSwap(POSES[this.pose][0]);
      this.ctx.audio.play('click', { volume: 0.5 });
    }
    this.pan.x = THREE.MathUtils.clamp(this.pan.x + input.lookX * 0.0022, -1, 1);
    this.pan.y = THREE.MathUtils.clamp(this.pan.y - input.lookY * 0.0022, -1, 1);
    if (input.hit('Space') || input.hit('Enter') || (input.locked && input.hit('Mouse0'))) { this.count = 3; this.card.counting('3'); this.beep(3); }
  }

  private beep(n: number): void { const s = this.spot; this.ctx.synth.ding(s.x + Math.sin(s.yaw) * 3, s.y + 1.5, s.z + Math.cos(s.yaw) * 3, n === 1 ? 1.5 : 1, 0.35); }

  /** The game has just drawn the frame that is to be kept. */
  take(canvas: HTMLCanvasElement): void {
    this.due = false;
    const s = this.spot;
    this.ctx.synth.clack(s.x + Math.sin(s.yaw) * 3, s.y + 1.5, s.z + Math.cos(s.yaw) * 3, 1.7, 1);
    this.ctx.store.add('photos');
    this.card.show(canvas, this.stamp(), s.print);
  }

  /** Once a frame after the camera rig: from where the picture is taken. */
  view(camera: THREE.PerspectiveCamera): void {
    if (this.zoom < 0.004) { if (!this.posing) this.zoom = 0; return; }
    const s = this.spot, FRAME = s.frame, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), k = smooth(0, 1, this.zoom);
    // as far away as it takes to have the stone and the player in the picture, whatever the field of view and the shape of the screen
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), far = Math.max(FRAME.half / t, FRAME.wide / (t * camera.aspect)) - s.back;
    const a = this.pan.x * 0.42, d = Math.max(1.6, far) + s.back, bx = s.x - fx * s.back + fz * s.side, bz = s.z - fz * s.back - fx * s.side;
    V.set(bx + Math.sin(s.yaw + a) * d, s.y + FRAME.mid + 0.1 - this.pan.y * 0.55, bz + Math.cos(s.yaw + a) * d);
    W.set(bx, s.y + FRAME.mid + this.pan.y * 0.25, bz);
    M.lookAt(V, W, UP);
    camera.position.lerp(V, k);
    camera.quaternion.slerp(Q.setFromRotationMatrix(M), k);
  }
}
