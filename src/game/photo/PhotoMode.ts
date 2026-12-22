import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Mood } from '../../player/character/face';
import type { Player } from '../../player/Player';
import { FILTERS, filterOf, tone, type Filter } from '../../render/Lens';
import type { Post } from '../../render/Post';
import type { World } from '../../world/World';
import type { Album, Photo, PhotoInfo } from './Album';
import { CameraUi } from './CameraUi';
import type { Shot } from './Guests';

/** Somebody or something that can be in a picture. */
export interface Subject { id: string; kind: 'me' | 'person' | 'pet' | 'animal'; name: string; head: THREE.Vector3; r: number; /** can strike a pose */ pose?: () => void }
export interface PhotoHost {
  world: World; player: Player; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; post: Post; album: Album;
  /** fingers on the screen; a phone or tablet (lighter work) */
  touch(): boolean; mobile: boolean;
  /** hold a key down for as long as an on-screen button is pressed */
  hold(code: string, down: boolean): void;
  /** how far a camera can go this way before a wall */
  clip(o: THREE.Vector3, d: THREE.Vector3, max: number): number;
  hour(): number; time(): number;
  /** was the player looking through the character's eyes? */
  inside(): boolean;
  /** everybody close to a point */
  subjects(near: THREE.Vector3, reach: number): Subject[];
  /** where that is: the nearest place of the map, or the region */
  where(x: number, z: number): { poi: string; place: string; zone: string };
  weather(): string | undefined;
  /** do an action of the wheel; false when the hands are not free */
  emote(clip: string): boolean;
  canEmote(): boolean;
  sound(name: 'shutter' | 'open' | 'close' | 'tick' | 'saved'): void;
  /** put the picture back to the size of the window */
  resize(): void;
  opened(): void; closed(): void;
  /** around the drawing of a photo, but not of the window */
  guests?: { enter(shot: Shot): void; leave(): void };
  /** open the photo that was just taken */
  view(p: Photo): void;
}

export type Shape = 'wide' | 'land' | 'square' | 'tall';
export const SHAPES: { id: Shape; name: string; ratio: number }[] = [
  { id: 'land', name: '横幅', ratio: 3 / 2 }, { id: 'tall', name: '竖幅', ratio: 2 / 3 }, { id: 'square', name: '方形', ratio: 1 }, { id: 'wide', name: '宽幅', ratio: 16 / 9 },
];
export const FACES: { id: string; name: string; mood: Mood }[] = [
  { id: 'auto', name: '自然', mood: {} }, { id: 'smile', name: '微笑', mood: { smile: 0.75, brow: 0.15 } }, { id: 'laugh', name: '大笑', mood: { smile: 1, jaw: 0.55, brow: 0.4, blink: 0.25 } },
  { id: 'kiss', name: '嘟嘴', mood: { pucker: 1, brow: 0.35 } }, { id: 'wow', name: '惊讶', mood: { jaw: 0.75, brow: 1 } }, { id: 'eyes', name: '闭眼', mood: { blink: 1, smile: 0.45 } },
];
/** The moment of a short movement that makes the picture (seconds into it): there the body keeps still until the shutter. */
const BEST: Record<string, number> = {
  wave: 0.9, e_beckon: 0.36, e_highfive: 1.0, e_thumbs: 0.62, e_kiss: 0.85, n_heart: 1.3, n_bow: 1.1, e_salute: 0.9, n_laugh: 1.75, e_clap: 0.2, cheer: 0.6, e_surprise: 0.6,
  e_shrug: 0.6, e_facepalm: 0.9, e_stomp: 0.22, e_cry: 0.2, e_backflip: 0.86, e_handstand: 1.7, e_breathe: 1.6,
};
/** the eyes are this much nearer than the middle of a head */
const FACE = 0.08;
const SMALL = 320, FAR = 14, MIN_FOV = 11, MAX_FOV = 78;
const clamp = THREE.MathUtils.clamp, wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const V = new THREE.Vector3(), W = new THREE.Vector3(), D = new THREE.Vector3(), HEAD = new THREE.Vector3(), E = new THREE.Euler();
const NOTHING: Mood = {};

const jpeg = (c: HTMLCanvasElement, q: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', q));

/**
 * The player's camera. It floats freely about the character (or is held at arm's length for a picture of oneself) while the
 * island goes on around it; the shutter draws the part inside the frame once more at the size of a photo.
 *
 * Each frame: `body` once the character is in its pose, `view` after everything else that moves the camera, `shutter` after the
 * picture has been drawn.
 */
export class PhotoMode {
  isOpen = false;
  /** For taking a picture of oneself: the character holds the camera. */
  selfie = false;
  shape: Shape = 'land';
  grid = false;
  /** the character is in the picture at all */
  shown = true;
  /** … and looks into the lens */
  looks = true;
  /** 0 = everything sharp … 1 */
  blur = 0;
  roll = 0;
  filter: Filter = FILTERS[0];
  strength = 1;
  face = 'auto';
  readonly ui: CameraUi;
  /** the frame, in pixels of the window */
  rect = { x: 0, y: 0, w: 1, h: 1 };
  private at = new THREE.Vector3();             // from the character's feet to the lens
  private feet = new THREE.Vector3();
  private yaw = 0; private pitch = 0;
  private fov = 55; private wantFov = 55;
  private vel = new THREE.Vector3();
  private rollNow = 0; private blurNow = 0;
  private turn = new THREE.Vector2(); private regard = 0;
  private arm = 0;
  private aim: { subject: string; point: THREE.Vector3 } | null = null;
  private focus = 5; private wantFocus = 5; private focusTick = 0;
  private due = false; private busy = false;
  private best = -1; private asked = '';
  private around: Subject[] = []; private aroundIn = 0;
  private readonly mood: Mood = {};
  private cheerIn = 0; private left = 0;
  private press: { x: number; y: number; t: number } | null = null;

  constructor(private host: PhotoHost, canvas: HTMLElement) {
    this.ui = new CameraUi(this, host.touch, host.hold);
    canvas.addEventListener('pointerdown', (e) => { this.press = this.isOpen && e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null; this.ui.tray(''); });
    canvas.addEventListener('pointerup', (e) => {
      const p = this.press; this.press = null;
      if (p && this.isOpen && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 7 && performance.now() - p.t < 350) this.focusAt(e.clientX, e.clientY);
    });
  }

  get touch(): boolean { return this.host.touch(); }
  get canPose(): boolean { return this.host.canEmote(); }

  // ------------------------------------------------------------------------------------------ up and down
  open(): void {
    if (this.isOpen) return;
    const { camera, player } = this.host, inside = this.host.inside();
    this.isOpen = true; this.selfie = false; this.shown = !inside; this.aim = null; this.best = -1; this.left = 0;
    E.setFromQuaternion(camera.quaternion, 'YXZ');
    this.yaw = E.y; this.pitch = clamp(E.x, -1.4, 1.4); this.roll = this.rollNow = 0;
    this.feet.copy(player.pos);
    this.at.copy(camera.position).sub(player.pos);
    this.fov = this.wantFov = clamp(camera.fov, MIN_FOV, MAX_FOV);
    this.vel.set(0, 0, 0); this.regard = 0; this.arm = 0; this.blurNow = 0; this.around = []; this.aroundIn = 0; this.cheerIn = 1.2; this.focusTick = 0;
    this.host.sound('open');
    this.host.opened();
    this.ui.open();
    this.layout();
    this.samplesDue = true;
  }

  close(): void {
    if (!this.isOpen) return;
    const { player, post } = this.host;
    this.isOpen = false; this.due = false;
    player.character.hold = false; player.character.face(NOTHING);
    post.shoot(false, false); post.lens.release();
    this.ui.close();
    this.host.sound('close');
    this.host.closed();
  }

  /** The keys while the camera is up (called with the whole input: nothing else gets it). */
  control(input: Input): void {
    if (input.hit('Escape') || input.hit('KeyO')) { this.close(); return; }
    if (input.hit('Enter') || input.hit('NumpadEnter') || input.hit('KeyF')) this.snap();
    if (input.hit('KeyG')) this.set({ grid: !this.grid });
    if (input.hit('KeyR')) { const k = SHAPES.findIndex((s) => s.id === this.shape); this.set({ shape: SHAPES[(k + 1) % SHAPES.length].id }); }
    if (input.hit('KeyX')) this.setSelfie(!this.selfie);
    const f = (input.hit('KeyE') ? 1 : 0) - (input.hit('KeyQ') ? 1 : 0);
    if (f) { const k = FILTERS.indexOf(this.filter); this.set({ filter: FILTERS[(k + f + FILTERS.length) % FILTERS.length].id }); this.ui.say(this.filter.name); }
  }

  set(o: { shape?: Shape; grid?: boolean; shown?: boolean; looks?: boolean; blur?: number; roll?: number; filter?: string; strength?: number; face?: string }): void {
    const { filter, ...rest } = o;
    Object.assign(this, rest);
    if (filter !== undefined) this.filter = filterOf(filter);
    if (o.shape) this.layout();
    this.ui.sync();
  }

  setSelfie(on: boolean): void {
    if (on === this.selfie) return;
    const p = this.host.player;
    if (on && (p.state !== 'ground' && !(p.state === 'pose' && this.canPose))) { this.ui.say('站稳了才能自拍'); return; }
    this.selfie = on; this.aim = null; this.wantFov = on ? 64 : 50;
    if (on) {
      this.release(); if (p.state === 'pose') p.endPose();
      this.shown = true;
      this.pitch = clamp(this.pitch, -0.5, 0.25);
      p.yaw = this.yaw;                      // the lens looks back at whoever holds it
      this.yaw = wrap(p.yaw + Math.PI);
    } else {
      // a step back, the character still in front of it
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      this.at.set(s * 2.6, 1.45, c * 2.6); this.pitch = -0.08;
    }
    this.ui.sync();
  }

  /** Let the body go on moving. */
  private release(): void { this.host.player.character.hold = false; this.best = -1; }

  /** Strike a pose: long ones go on, short ones are kept at their best moment. '' stands up again. */
  pose(clip: string): void {
    const p = this.host.player;
    this.release();
    if (this.selfie && clip) this.setSelfie(false);
    if (!clip) { if (p.state === 'pose' && this.canPose) p.endPose(); this.asked = ''; return; }
    if (!this.host.emote(clip)) { this.ui.say('现在腾不出手'); return; }
    this.best = BEST[clip] ?? -1; this.asked = clip;
    this.host.sound('tick');
  }

  /** Turn the character to the lens, or by a step. */
  turnBody(by: number | 'lens'): void {
    const p = this.host.player;
    if (!this.canPose || this.selfie) { this.ui.say('现在转不了身'); return; }
    p.yaw = by === 'lens' ? Math.atan2(this.at.x, this.at.z) : p.yaw + by;
  }

  /** Where the frame lies on the screen: as large as the controls leave room for. */
  layout(): void {
    const w = window.innerWidth, h = window.innerHeight, ratio = SHAPES.find((s) => s.id === this.shape)!.ratio;
    const pad = this.ui.room(w, h);
    const rw = w - pad.l - pad.r, rh = h - pad.t - pad.b, fw = Math.min(rw, rh * ratio), fh = fw / ratio;
    this.rect = { x: Math.round(pad.l + (rw - fw) / 2), y: Math.round(pad.t + (rh - fh) / 2), w: Math.round(fw), h: Math.round(fh) };
    this.ui.frame(this.rect);
  }

  // ------------------------------------------------------------------------------------------ every frame
  /** After the character has its pose for this frame: the look into the lens, the arm that holds it. */
  body(dt: number): void {
    if (!this.isOpen) return;
    const p = this.host.player, c = p.character;
    if (this.best >= 0 && !c.hold) {
      if (p.state === 'pose' && p.posing === this.asked && p.posed >= this.best) c.hold = true;
      else if (p.state !== 'pose') this.best = -1;
    }
    if (c.hold && p.state !== 'pose') this.release();
    { const mood = FACES.find((f) => f.id === this.face)!.mood;
      Object.assign(this.mood, { smile: undefined, brow: undefined, jaw: undefined, blink: undefined, pucker: undefined }, mood === FACES[0].mood && this.selfie ? { smile: 0.95, brow: 0.2 } : mood);
      this.mood.lookX = this.mood.lookY = this.regard > 0.5 ? 0 : undefined;      // the eyes rest on the lens
      c.face(this.mood); }

    // ---- eyes on the lens
    c.neck(HEAD); HEAD.y += 0.1;
    this.lensAt(W);
    D.subVectors(W, HEAD);
    const flat = Math.hypot(D.x, D.z), yaw = wrap(Math.atan2(D.x, D.z) - p.yaw), lying = /^(lie|lounge|e_belly|e_handstand|e_backflip|e_pushup)$/.test(p.anim);
    const on = this.looks && this.shown && !lying && (p.state === 'ground' || p.state === 'pose') && Math.abs(yaw) < 1.9 && flat > 0.2 && flat < 12;
    this.regard += ((on ? 1 : 0) - this.regard) * (1 - Math.exp(-dt * 5));
    if (on) this.turn.lerp(new THREE.Vector2(clamp(yaw, -1.15, 1.15), clamp(Math.atan2(D.y, flat), -0.6, 0.6)), 1 - Math.exp(-dt * 8));
    if (this.regard > 0.02) c.turnHead(this.turn.x * this.regard, this.turn.y * this.regard);

    // ---- at arm's length: the right hand is just below the lens, out of the picture or at its edge
    this.arm += ((this.selfie ? 1 : 0) - this.arm) * (1 - Math.exp(-dt * 9));
    if (this.arm > 0.02) {
      const s = Math.sin(p.yaw), k = Math.cos(p.yaw);
      V.set(W.x + s * 0.1 - k * 0.1, W.y - 0.17, W.z + k * 0.1 + s * 0.1);        // behind the lens and beside it: only the arm is in the picture
      c.reach('R', V, { stick: D.set(0, 1, 0), knuckles: HEAD.set(-s, 0.1, -k).normalize(), weight: this.arm });
      c.fingers('R', 0.75, this.arm);
    }
  }

  /** The lens in the world. */
  private lensAt(out: THREE.Vector3): THREE.Vector3 { return out.copy(this.host.player.pos).add(this.at); }

  /** Can the lens be here? */
  private free(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const w = this.host.world;
    if (w.lensRoom(to.x, to.y, to.z) < 0.22) return false;
    if (this.at.lengthSq() > FAR * FAR && to.distanceToSquared(this.host.player.pos) > from.distanceToSquared(this.host.player.pos)) return false;
    const d = D.subVectors(to, from), l = d.length();
    return l < 1e-5 || this.host.clip(from, d.divideScalar(l), l + 0.12) >= l + 0.119;
  }

  view(dt: number, input: Input): void {
    if (!this.isOpen) return;
    const { player, camera, post } = this.host, c = player.character, slow = Math.tan(THREE.MathUtils.degToRad(this.fov / 2)) / 0.52;
    const lookX = input.lookX * (this.touch ? 1 : 1.25) * slow, lookY = input.lookY * (this.touch ? 1 : 1.25) * slow;
    const ax = clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1), az = clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
    const ay = (input.down('Space') ? 1 : 0) - (input.down('KeyC') ? 1 : 0), fast = input.down('ShiftLeft') || input.down('ShiftRight') ? 2.4 : 1;
    if (input.wheel) this.wantFov = clamp(this.wantFov * (1 + clamp(input.wheel, -3, 3) * 0.07), this.selfie ? 34 : MIN_FOV, MAX_FOV);
    this.fov += (this.wantFov - this.fov) * (1 - Math.exp(-dt * 14));

    if (this.selfie) {
      // the pair turns together: whoever holds the camera, and the camera
      player.yaw = wrap(player.yaw - lookX * 0.0026 - ax * dt * 1.4);
      this.pitch = clamp(this.pitch - lookY * 0.0018 + az * dt * 0.5, -0.62, 0.5);
      const s = Math.sin(player.yaw), k = Math.cos(player.yaw), far = 0.54 * c.height / 1.6, h = c.height;
      c.root.updateWorldMatrix(true, false);
      // up on the right, looking down a little; lower when it looks up
      V.set(s * far - k * 0.24, h * 0.9 - this.pitch * 0.62, k * far + s * 0.24);
      this.at.lerp(V, 1 - Math.exp(-dt * 14));
      HEAD.set(s * 0.02 + k * 0.05, h * 0.885, k * 0.02 - s * 0.05);
      D.subVectors(HEAD, this.at).normalize();
      this.yaw = Math.atan2(-D.x, -D.z);
      E.set(Math.asin(clamp(D.y, -1, 1)), this.yaw, 0, 'YXZ');
    } else {
      this.yaw = wrap(this.yaw - lookX * 0.0022); this.pitch = clamp(this.pitch - lookY * 0.002, -1.5, 1.5);
      const s = Math.sin(this.yaw), k = Math.cos(this.yaw), speed = 2.3 * fast * clamp(slow, 0.35, 1);
      V.set((k * ax - s * az) * speed, ay * speed * 0.8, (-s * ax - k * az) * speed);
      this.vel.lerp(V, 1 - Math.exp(-dt * 9));
      this.lensAt(W);
      for (const [x, y, z] of [[this.vel.x, 0, 0], [0, this.vel.y, 0], [0, 0, this.vel.z]]) {
        if (!x && !y && !z) continue;
        V.set(W.x + x * dt, W.y + y * dt, W.z + z * dt);
        if (this.free(W, V)) { W.copy(V); } else if (y) this.vel.y = 0;
      }
      // whatever carries the character must not drag the lens through the ground, nor leave it half in the water
      const w = this.host.world, floor = w.lensFloor(W.x, W.y, W.z) + 0.2, wl = w.lensWater(W.x, W.y, W.z, this.host.time());
      if (W.y < floor && floor - W.y < 3) W.y = floor;
      if (Math.abs(W.y - wl) < 0.14) W.y = wl + (W.y > wl || this.vel.y > 0.05 ? 0.14 : -0.14);
      this.at.subVectors(W, player.pos);
      E.set(this.pitch, this.yaw, 0, 'YXZ');
    }
    this.rollNow += (this.roll - this.rollNow) * (1 - Math.exp(-dt * 12));
    E.z = this.rollNow;
    this.lensAt(camera.position);
    camera.quaternion.setFromEuler(E);
    camera.fov = this.fov;
    this.offset(this.taking);
    camera.updateMatrixWorld();

    // the character: out of the picture when it is not wanted, or when the lens is inside it
    const close = Math.hypot(this.at.x, this.at.z) < 0.4 && this.at.y > -0.2 && this.at.y < c.height + 0.25;
    c.root.visible = this.shown && (!close || this.selfie);

    this.company(dt);
    this.focusing(dt);
    this.blurNow += (this.blur - this.blurNow) * (1 - Math.exp(-dt * 10));
    const l = post.lens;
    l.opening = this.blurNow; l.focus = this.focus; l.reach = clamp(26 / this.fov, 0.45, 2.2); l.part = this.taking ? window.innerHeight / this.rect.h : 1; l.samples = this.taking ? (this.host.mobile ? 110 : 220) : this.host.mobile ? 44 : 84;
    post.filter.set(this.filter); post.filter.strength = this.strength;
    post.shoot(this.blurNow > 0.02, this.filter !== FILTERS[0]);
    if (this.left > 0) { const was = Math.ceil(this.left); this.left -= dt; const now = Math.ceil(this.left); if (now !== was) { this.ui.count(now); if (now > 0) this.host.sound('tick'); } if (this.left <= 0) this.due = true; }
    this.ui.update(dt, { mm: 12 / Math.tan(THREE.MathUtils.degToRad(this.fov / 2)), blur: this.blur, focus: this.focus, who: this.focusName });
  }

  /** The picture on the screen has its middle in the middle of the frame; the photo is just the part in the frame. */
  private offset(photo: boolean): void {
    const w = window.innerWidth, h = window.innerHeight, r = this.rect, dx = w / 2 - (r.x + r.w / 2), dy = h / 2 - (r.y + r.h / 2), cam = this.host.camera;
    if (photo) cam.setViewOffset(w, h, r.x + dx, r.y + dy, r.w, r.h); else cam.setViewOffset(w, h, dx, dy, w, h);
  }

  /** Who is near, and now and then one of them strikes a pose. */
  private company(dt: number): void {
    if ((this.aroundIn -= dt) <= 0) { this.aroundIn = 0.25; this.around = this.host.subjects(this.host.camera.position, 16); }
    if ((this.cheerIn -= dt) <= 0) {
      this.cheerIn = 1.6 + Math.random() * 2;
      const ready = this.around.filter((s) => s.pose && this.inFrame(s.head, 0.95) && s.head.distanceTo(this.host.camera.position) < 7);
      ready[Math.floor(Math.random() * ready.length)]?.pose!();
    }
  }

  // ------------------------------------------------------------------------------------------ focus
  private focusName = '';

  /** Is a point inside the frame (`part` 1: up to its edges)? */
  private inFrame(p: THREE.Vector3, part = 1): boolean {
    const n = V.copy(p).project(this.host.camera), r = this.rect;
    if (n.z > 1 || n.z < -1) return false;
    const x = (n.x + 1) / 2 * window.innerWidth, y = (1 - n.y) / 2 * window.innerHeight;
    return Math.abs(x - (r.x + r.w / 2)) < r.w / 2 * part && Math.abs(y - (r.y + r.h / 2)) < r.h / 2 * part;
  }
  private depth(p: THREE.Vector3): number { return D.subVectors(p, this.host.camera.position).dot(V.set(0, 0, -1).applyQuaternion(this.host.camera.quaternion)); }
  private clearTo(p: THREE.Vector3, slack: number): boolean {
    const cam = this.host.camera.position, d = W.subVectors(p, cam), l = d.length();
    if (l < 0.3) return true;
    d.divideScalar(l);
    return this.reach(cam, d.clone(), l) > l - slack;
  }

  /** How far a line of sight goes before it meets the ground, the water or something built. */
  private reach(o: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    const w = this.host.world, t = this.host.time();
    let far = this.host.clip(o, dir, Math.min(max, 60));
    if (far >= 60) far = max;
    for (let d = 0.3; d < far; d += Math.max(0.12, d * 0.03)) {
      const x = o.x + dir.x * d, y = o.y + dir.y * d, z = o.z + dir.z * d;
      if (w.lensRoom(x, y, z) < 0.02 || (dir.y < 0 && o.y > 0 && y < 1 && y < w.lensWater(x, y, z, t))) return d;
    }
    return far;
  }

  private me(): Subject { const p = this.host.player, head = new THREE.Vector3(); p.character.neck(head); head.y += 0.08; return { id: 'me', kind: 'me', name: '我', head, r: 0.3 }; }
  private people(): Subject[] { return this.shown ? [this.me(), ...this.around] : this.around; }

  /** Touch or click the picture: sharp here. */
  private focusAt(x: number, y: number): void {
    const cam = this.host.camera, o = cam.position, dir = new THREE.Vector3((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2, 0.5).unproject(cam).sub(o).normalize();
    let far = this.reach(o, dir, 2000), who = '';
    for (const s of this.people()) {
      // the whole figure answers, not just the head
      for (const drop of [0, 0.4, 0.8, 1.2]) {
        const c = W.copy(s.head); c.y -= drop; c.sub(o);
        const along = c.dot(dir);
        if (along > 0.2 && along < far + 0.6 && c.lengthSq() - along * along < s.r * s.r) { far = along; who = s.id; break; }
      }
    }
    this.aim = { subject: who, point: o.clone().addScaledVector(dir, far) };
    this.focusTick = 0;
    if (this.blur === 0) { this.blur = 0.55; this.ui.sync(); }          // choosing what is sharp only means something when the rest is not
    this.ui.reticle(x, y);
    this.host.sound('tick');
  }

  private focusing(dt: number): void {
    if ((this.focusTick -= dt) <= 0) {
      this.focusTick = 0.12;
      const near = this.people();
      let name = '';
      if (this.aim) {
        const s = this.aim.subject ? near.find((n) => n.id === this.aim!.subject) : null;
        if (s) { this.aim.point.copy(s.head); name = s.name; }
        if (this.inFrame(this.aim.point, 1.15)) this.wantFocus = this.depth(this.aim.point) - (s ? FACE : 0); else this.aim = null;
      }
      if (!this.aim) {
        // by itself: the face nearest to the middle, or whatever is in the middle
        let best: Subject | null = null, least = Infinity;
        for (const s of near) {
          if (!this.inFrame(s.head, 0.9) || (s.id !== 'me' && !this.clearTo(s.head, 0.5))) continue;
          const d = this.depth(s.head), n = V.copy(s.head).project(this.host.camera), v = d * (0.6 + Math.hypot(n.x, n.y)) * (s.id === 'me' ? 0.7 : 1);
          if (d > 0.2 && d < 14 && v < least) { least = v; best = s; }
        }
        if (best) { this.wantFocus = this.depth(best.head) - FACE; name = best.name; } else {
          const cam = this.host.camera;
          this.wantFocus = this.reach(cam.position, new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), 800);
        }
      }
      this.focusName = name;
    }
    // in dioptres, the way a lens is turned
    const now = 1 / this.focus, want = 1 / clamp(this.wantFocus, 0.25, 900);
    this.focus = 1 / (now + (want - now) * (1 - Math.exp(-dt * 11)));
  }

  // ------------------------------------------------------------------------------------------ the shutter
  /** While a photo is being drawn: how high the whole view would be in its pixels, of which it is a part. */
  height = 0;
  private taking = false;

  /** At the start of a frame: when the shutter goes, this whole frame is worked out and drawn at the size of the photo. */
  prepare(): void {
    if (!this.isOpen || !this.due) return;
    const { renderer, post, mobile } = this.host, ratio = this.rect.w / this.rect.h, long = mobile ? 1600 : 2160;
    const w = Math.round(ratio >= 1 ? long : long * ratio), h = Math.round(ratio >= 1 ? long / ratio : long);
    this.due = false; this.taking = this.busy = true;
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); post.setSize(w, h, 1);
    this.height = (h * window.innerHeight) / this.rect.h;
  }

  /** Press the button; `after` seconds later it goes. */
  snap(after = 0): void {
    if (!this.isOpen || this.busy || this.due) return;
    if (this.left > 0) { this.left = 0; this.ui.count(0); return; }
    if (after) { this.left = after; this.ui.count(after); this.host.sound('tick'); } else this.due = true;
  }

  private samplesDue = false;
  private samples = document.createElement('canvas');

  /** Just before the picture is drawn. */
  before(): void {
    if (!this.taking) return;
    const cam = this.host.camera.position;
    this.host.guests?.enter({ camera: this.host.camera, faces: this.people().filter((s) => s.head.distanceTo(cam) < (s.kind === 'me' || s.kind === 'person' ? 9 : 3.5)).map((s) => s.head), clear: (to, max) => this.reach(cam, new THREE.Vector3().subVectors(to, cam).normalize(), max) });
  }

  /** After the frame has been drawn, while it is still in the canvas. */
  shutter(): void {
    if (!this.isOpen) return;
    if (this.taking) { void this.take(); return; }
    // with a filter on, a sample takes another two drawings: then only when the tray opens
    if (this.samplesDue || (this.ui.wantsSamples && this.filter === FILTERS[0])) { this.samplesDue = this.ui.wantsSamples = false; this.sample(); }
  }

  /** Small copies of what is in the frame, one for each filter. */
  private sample(): void {
    const cv = this.host.renderer.domElement, k = cv.width / window.innerWidth, r = this.rect, s = Math.min(r.w, r.h), n = 72, was = this.filter;
    this.samples.width = this.samples.height = n;
    const g = this.samples.getContext('2d', { willReadFrequently: true })!;
    if (was !== FILTERS[0]) { this.host.post.shoot(this.blurNow > 0.02, false); this.host.post.render(0); }        // from the plain picture
    g.drawImage(cv, (r.x + (r.w - s) / 2) * k, (r.y + (r.h - s) / 2) * k, s * k, s * k, 0, 0, n, n);
    if (was !== FILTERS[0]) { this.host.post.shoot(this.blurNow > 0.02, true); this.host.post.render(0); }
    const plain = g.getImageData(0, 0, n, n);
    this.ui.fillSamples(FILTERS.map((f) => { const d = new ImageData(new Uint8ClampedArray(plain.data), n, n); tone(d.data, f); g.putImageData(d, 0, 0); return this.samples.toDataURL('image/jpeg', 0.8); }));
  }

  private async take(): Promise<void> {
    const { renderer, post, camera, mobile, album } = this.host, { full, small } = this.copy(renderer.domElement), w = full.width, h = full.height;
    this.taking = false; this.height = 0;
    this.host.guests?.leave();
    this.host.resize(); this.offset(false); camera.updateMatrixWorld();
    post.lens.part = 1; post.lens.samples = mobile ? 44 : 84;
    post.render(0);                      // the window shows a whole picture again before the browser gets to look
    this.host.sound('shutter');
    this.ui.flash(small);
    const at = Date.now(), here = camera.position, spot = this.shown ? this.host.player.pos : here;
    const who = this.around.filter((s) => s.kind !== 'me' && this.inFrame(s.head, 0.98) && s.head.distanceTo(here) < 15 && this.clearTo(s.head, 0.6)).map((s) => ({ id: s.id, name: s.name }));
    const info: PhotoInfo = {
      id: `p${at.toString(36)}`, at, w, h, hour: this.host.hour(), ...this.host.where(spot.x, spot.z), x: Math.round(spot.x), z: Math.round(spot.z),
      weather: this.host.weather(), filter: this.filter.id, selfie: this.selfie || undefined, who: who.filter((s, i) => who.findIndex((o) => o.id === s.id) === i),
    };
    try {
      const photo = await album.add(info, await jpeg(full, 0.92), await jpeg(small, 0.85));
      this.ui.taken(photo, album.thumb(photo));
    } catch (e) {
      console.warn('[photo]', e);
      this.ui.say(/quota/i.test(`${(e as Error)?.name}`) ? '存不下了，去手账里删几张照片吧' : '这张没有存好，再拍一次吧');
    } finally { this.busy = false; full.width = full.height = 0; }
  }

  /** What has just been drawn, in full and small. */
  private copy(cv: HTMLCanvasElement): { full: HTMLCanvasElement; small: HTMLCanvasElement } {
    const full = document.createElement('canvas'), small = document.createElement('canvas'), k = SMALL / Math.max(cv.width, cv.height);
    full.width = cv.width; full.height = cv.height; full.getContext('2d')!.drawImage(cv, 0, 0);
    small.width = Math.round(cv.width * k); small.height = Math.round(cv.height * k);
    const g = small.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(full, 0, 0, small.width, small.height);
    return { full, small };
  }

  /** A picture somebody else's camera took (the wooden frame on the summit): it goes into the journal as well. */
  async keep(cv: HTMLCanvasElement): Promise<void> {
    const { full, small } = this.copy(cv), at = Date.now(), p = this.host.player.pos;
    try {
      await this.host.album.add({ id: `p${at.toString(36)}`, at, w: full.width, h: full.height, hour: this.host.hour(), ...this.host.where(p.x, p.z), x: Math.round(p.x), z: Math.round(p.z), weather: this.host.weather(), filter: FILTERS[0].id, who: [] }, await jpeg(full, 0.92), await jpeg(small, 0.85));
    } catch (e) { console.warn('[photo]', e); }
  }

  lastThumb(): string { const p = this.host.album.list[0]; return p ? this.host.album.thumb(p) : ''; }
  showLast(): void { const p = this.host.album.list[0]; if (p) this.host.view(p); }
}
