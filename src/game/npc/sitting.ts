import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Villa } from '../../villa/Villa';
import { Keepsake } from './keepsake';
import type { Npc } from './Npc';
import { seascape } from './paintings';
import type { ThingId } from './wear';

/** A picture of the player as they stand there, taken from `turn` beside the way they face; bottom row first, four bytes a pixel (light as it is, not as a screen shows it). */
export type Likeness = (turn: number, w: number, h: number, metres: number) => Promise<Uint8Array>;
interface Kept { picture: string; /** still on the easel, or on the wall of the café */ hung: boolean; day: number }
export interface SittingHost {
  easel: { x: number; z: number };
  persist: boolean; mobile: boolean;
  likeness: Likeness;
  call: (n: Npc, line: string) => number;
  /** 'done' when the figure is on the canvas, 'hung' when the picture has gone to the café */
  tell: (what: 'done' | 'hung') => void;
}
interface Dab { x: number; y: number; long: number; wide: number; angle: number; color: string }

export const STAY = '……就这样，再站一会儿。', THERE = '好了……这一张，有你了。';
const STILL = 30, W = 512, H = 380, SCALE = 63, FOOT = { x: 0.405 * W, y: 0.935 * H };
const SHOT = { w: 192, h: 288, metres: 2.4 };
const BRUSH: readonly ThingId[] = ['brush', 'palette'], PAINT = { clip: 'n_paint', hold: BRUSH }, MEASURE = { clip: 'n_measure', hold: BRUSH };

/**
 * Whoever stays still near 米朵's easel for half a minute is painted into the lagoon: a small figure in their own clothes.
 * When a night has passed the picture hangs in the café and a new canvas stands on the easel.
 */
export class Sitting {
  /** what stands on the easel; the island is built with it */
  readonly easel: THREE.CanvasTexture;
  private blank: HTMLCanvasElement;
  private wall = new THREE.CanvasTexture(document.createElement('canvas'));
  private frame: THREE.Group | null = null;
  private cafe: THREE.Vector3 | null = null;
  private kept: Keepsake<Kept>;
  private who: Npc | null = null;
  private held = 0;
  private asked = false;
  private spot = new THREE.Vector3();
  private dabs: Dab[] = [];
  private on = 0; private painting = 0; private fresh = 0;
  private state: 'watch' | 'look' | 'paint' | 'rest' = 'watch';
  /** whether 米朵 would paint somebody today */
  private inMood = true;

  constructor(private host: SittingHost) {
    const fine = host.mobile ? 1.5 : 2;
    this.easel = seascape(0, W, H, fine);
    const own = this.easel.image as HTMLCanvasElement;
    this.blank = document.createElement('canvas'); this.blank.width = own.width; this.blank.height = own.height;
    this.blank.getContext('2d')!.drawImage(own, 0, 0);
    const c = this.wall.image as HTMLCanvasElement; c.width = own.width; c.height = own.height;
    this.wall.colorSpace = THREE.SRGBColorSpace; this.wall.anisotropy = 4;
    this.kept = new Keepsake('island.painting.v1', host.persist);
    const k = this.kept.value;
    if (k) {
      this.inMood = Math.random() < 0.35;
      const img = new Image();
      img.onload = () => { c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); this.wall.needsUpdate = true; this.drawn = true; if (this.frame) this.frame.visible = k.hung; };
      img.src = k.picture;
    }
  }
  private drawn = false;

  /** The café is there: a frame on its wall, empty-handed until there is something to hang. */
  furnish(v: Villa): void {
    const g = this.frame = framed(v, this.wall);
    g.scale.setScalar(1.2); g.position.set(-8.012, 1.68, -5.9); g.rotation.y = Math.PI / 2;
    g.updateMatrixWorld(true);
    v.add(g);
    this.cafe = new THREE.Vector3(0, 1.6, 0).applyMatrix4(v.group.matrixWorld);
    g.visible = this.drawn && !!this.kept.value?.hung;
  }

  /** `n`: the painter; `free`: nobody else has something to say to them. */
  update(dt: number, hour: number, n: Npc | undefined, player: Player, free: boolean): void {
    const k = this.kept, p = player.pos, e = this.host.easel;
    if (k.update(hour)) this.inMood = !k.value || Math.random() < 0.35;
    // the picture moves house while nobody is there to see it
    if (k.value && k.ripe && !k.value.hung && this.drawn && Math.hypot(p.x - e.x, p.z - e.z) > 45 && (!this.cafe || this.cafe.distanceTo(p) > 40)) {
      k.value.hung = true; k.save(); k.ripe = true;
      this.wipe();
      if (this.frame) this.frame.visible = true;
      this.host.tell('hung');
    }
    if (this.state !== 'watch') { this.go(dt, n, player); return; }
    const near = Math.hypot(p.x - e.x, p.z - e.z), calm = (player.state === 'ground' || player.state === 'pose') && this.spot.distanceToSquared(p) < 0.0025;
    if (!n || !this.inMood || n.doing !== 'paint' || n.talking || n.lookAt || near > 9.5 || Math.hypot(p.x - n.pos.x, p.z - n.pos.z) < 0.9 || Math.abs(p.y - n.pos.y) > 1.6 || !calm) {
      this.spot.copy(p); this.held = 0;
      if (n?.cue && this.who === n) n.cue = null;
      return;
    }
    const was = this.held;
    this.held += dt; this.who = n;
    // a look past the canvas, the brush held out to measure; then a word, once
    if (was < 9 && this.held >= 9) n.cue = MEASURE;
    if (was < 13.5 && this.held >= 13.5 && !this.asked && free) { this.asked = true; this.host.call(n, STAY); }
    if (was < 15.6 && this.held >= 15.6) n.cue = PAINT;
    if (this.held >= STILL && (!player.character.stirring || this.held > STILL + 12)) {          // not in the middle of a yawn
      this.state = 'look'; n.cue = PAINT;
      // from the side on which they look out over the water, to the right in the picture
      this.host.likeness(-0.8, SHOT.w, SHOT.h, SHOT.metres).then((px) => {
        this.dabs = strokes(px); this.on = 0; this.painting = 0;
        this.state = this.dabs.length > 60 ? 'paint' : 'rest';
      }, () => { this.state = 'rest'; });
    }
  }

  private go(dt: number, n: Npc | undefined, player: Player): void {
    if (this.state === 'look') return;
    if (n?.talking && this.who) { this.who.cue = null; }
    if (this.state === 'paint') {
      this.painting += dt; this.fresh -= dt;
      // slowly at first, with a pause between the first colours and the last lights
      const t = Math.min(1, this.painting / 13), upTo = Math.floor(this.dabs.length * (t * t * (3 - 2 * t)));
      if (this.fresh > 0 && t < 1) return;
      this.fresh = this.host.mobile ? 0.2 : 0.12;
      const g = (this.easel.image as HTMLCanvasElement).getContext('2d')!;
      if (upTo > this.on) { for (const d of this.dabs.slice(this.on, upTo)) dab(g, d); this.on = upTo; this.easel.needsUpdate = true; }
      if (t < 1) return;
      this.state = 'rest'; this.painting = 0; this.inMood = false; this.keep();
      this.host.tell('done');
      if (n && n === this.who && !n.talking) { n.cue = MEASURE; this.host.call(n, THERE); }
      return;
    }
    this.painting += dt;
    if (this.painting < 5 && this.dabs.length) return;
    if (this.who) this.who.cue = null;
    this.who = null; this.held = 0; this.dabs = []; this.painting = 0; this.state = 'watch'; this.spot.copy(player.pos);
  }

  private keep(): void {
    const c = this.wall.image as HTMLCanvasElement, own = this.easel.image as HTMLCanvasElement;
    if (this.kept.value?.hung && this.frame) this.frame.visible = false;            // the old one has been taken down for the new one
    c.getContext('2d')!.drawImage(own, 0, 0); this.wall.needsUpdate = true; this.drawn = true;
    own.toBlob((b) => {
      if (!b) return;
      const r = new FileReader();
      r.onload = () => this.kept.keep({ picture: r.result as string, hung: false, day: Date.now() });
      r.readAsDataURL(b);
    }, 'image/jpeg', 0.86);
  }
  /** A picture of somebody else's making stands on the easel (stories/Lagoon.ts); null: her own again. Not while she is at work on a portrait. */
  show(picture: CanvasImageSource | null): void {
    if (this.state !== 'watch' || this.kept.value?.hung === false) return;
    if (!picture) { this.wipe(); return; }
    (this.easel.image as HTMLCanvasElement).getContext('2d')!.drawImage(picture, 0, 0, W, H); this.easel.needsUpdate = true;
  }
  private wipe(): void { (this.easel.image as HTMLCanvasElement).getContext('2d')!.drawImage(this.blank, 0, 0, W, H); this.easel.needsUpdate = true; }
}

function dab(g: CanvasRenderingContext2D, d: Dab): void {
  const c = Math.cos(d.angle) * d.long / 2, s = Math.sin(d.angle) * d.long / 2;
  g.strokeStyle = d.color; g.lineWidth = d.wide; g.lineCap = 'round'; g.globalAlpha = 0.9;
  g.beginPath(); g.moveTo(d.x - c, d.y - s); g.lineTo(d.x + c, d.y + s); g.stroke();
  g.globalAlpha = 1;
}

/** The likeness in strokes of a brush: first the shadow on the sand and the large colours from the feet up, then the smaller ones, then the lights. */
export function strokes(px: Uint8Array): Dab[] {
  const { w, h, metres } = SHOT, per = h / metres / SCALE;          // pixels of the likeness to one of the canvas
  const at = (x: number, y: number) => 4 * (Math.floor(y) * w + Math.floor(x));
  let low = h, left = w, right = 0, top = 0;
  const light: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 4 * (y * w + x);
    if (px[i + 3] < 128) continue;
    low = Math.min(low, y); top = Math.max(top, y); left = Math.min(left, x); right = Math.max(right, x);
    if ((x + y) % 5 === 0) light.push(px[i] * 0.21 + px[i + 1] * 0.72 + px[i + 2] * 0.07);
  }
  if (!light.length) return [];
  light.sort((a, b) => a - b);
  // whatever the hour, the painting is in the light of morning
  const gain = 0.6 / Math.max(0.02, light[Math.floor(light.length * 0.93)] / 255), mid = (left + right) / 2, col = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
  let seed = 11;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pick = (cx: number, cy: number, r: number, lift = 1): string | null => {
    let a = 0, R = 0, G = 0, B = 0, n = 0;
    for (let y = cy - r; y <= cy + r; y += 1) for (let x = cx - r; x <= cx + r; x += 1) {
      n++;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = at(x, y); if (px[i + 3] < 128) continue;
      a++; R += px[i]; G += px[i + 1]; B += px[i + 2];
    }
    if (a < n * 0.5) return null;
    const k = gain * lift * (0.93 + rnd() * 0.14) / a / 255;
    col.setRGB(Math.min(1, R * k), Math.min(1, G * k), Math.min(1, B * k)).getHSL(hsl, THREE.SRGBColorSpace);
    col.setHSL(hsl.h, Math.min(1, hsl.s * 1.18), 0.06 + hsl.l * 0.92, THREE.SRGBColorSpace);
    return `#${col.getHexString()}`;
  };
  const out: Dab[] = [], cx = (x: number) => FOOT.x + (x - mid) / per, cy = (y: number) => FOOT.y - (y - low) / per;
  for (let i = 0; i < 26; i++) out.push({ x: FOOT.x - 4 - rnd() * 34, y: FOOT.y + 1 + rnd() * 5 - i * 0.05, long: 13, wide: 4, angle: 0.1, color: i % 3 ? '#b39468' : '#a3855e' });
  const pass = (step: number, r: number, long: number, wide: number, some: number, from = low) => {
    for (let y = from; y <= top; y += step * per) for (let x = left; x <= right; x += step * per) {
      if (rnd() > some) continue;
      const jx = x + (rnd() - 0.5) * step * per, jy = y + (rnd() - 0.5) * step * per, color = pick(jx, jy, Math.max(1, r * per));
      if (color) out.push({ x: cx(jx), y: cy(jy), long: long * (0.7 + rnd() * 0.6), wide, angle: -1.35 + (rnd() - 0.5) * 0.9, color });
    }
  };
  pass(3.2, 1.6, 6, 4.2, 1);
  pass(1.7, 0.7, 3, 2, 1);
  pass(1.15, 0.35, 1.5, 1.25, 0.8);
  pass(0.85, 0.3, 0.8, 1, 0.9, low + (top - low) * 0.82);          // the head with the smallest brush
  // a few touches of sun along the side it comes from
  for (let y = low + (top - low) * 0.3; y <= top; y += 2.6 * per) for (let x = right; x > left; x--) {
    if (px[at(x, y) + 3] < 128) continue;
    const color = pick(x - 1.5 * per, y, per, 1.5);
    if (color && rnd() < 0.75) out.push({ x: cx(x) - 1.1, y: cy(y), long: 2.4, wide: 1.1, angle: -1.4, color });
    break;
  }
  return out;
}

/** A slim oak frame with mitred corners round a pale mount, and a small brass plate under the picture. */
function framed(v: Villa, map: THREE.Texture): THREE.Group {
  const g = new THREE.Group(), pw = 0.62, ph = 0.46, mount = 0.055, bar = 0.032;
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; g.add(o); return o; };
  // the profile of the bar, from the inner edge outwards: a lip, a hollow, a rounded back
  const profile: [out: number, up: number][] = [[0, 0.008], [0, 0.017], [0.004, 0.02], [0.009, 0.0185], [0.014, 0.021], [0.021, 0.027], [0.027, 0.0275], [0.031, 0.024], [bar, 0.018], [bar, 0]];
  const hw = pw / 2 + mount, hh = ph / 2 + mount, pos: number[] = [], uv: number[] = [];
  const ends: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let s = 0; s < 4; s++) {
    const a = ends[s], b = ends[(s + 1) % 4], long = s % 2 ? hh * 2 : hw * 2;
    for (let i = 0; i + 1 < profile.length; i++) {
      const [o0, u0] = profile[i], [o1, u1] = profile[i + 1], P = (e: [number, number], o: number, u: number) => [e[0] * (hw + o), e[1] * (hh + o), u];
      const q = [P(a, o0, u0), P(b, o0, u0), P(b, o1, u1), P(a, o1, u1)], v0 = i * 0.02, v1 = v0 + 0.02;
      for (const [k, U, V] of [[0, 0, v0], [2, long, v1], [1, long, v0], [0, 0, v0], [3, 0, v1], [2, long, v1]] as const) { pos.push(...q[k]); uv.push(U * 1.4 + s * 0.37, V * 1.4 + s * 0.21); }
    }
  }
  const frame = new THREE.BufferGeometry();
  frame.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); frame.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); frame.computeVertexNormals();
  mesh(frame, v.material('oak', 'probe'));
  mesh(new THREE.PlaneGeometry(hw * 2, hh * 2), v.material('ceramic', 'probe')).position.z = 0.009;
  mesh(new THREE.PlaneGeometry(pw, ph), v.picture(map)).position.z = 0.0115;
  const c = document.createElement('canvas'); c.width = 320; c.height = 48;
  const x = c.getContext('2d')!, brass = x.createLinearGradient(0, 0, 320, 48);
  brass.addColorStop(0, '#b8955a'); brass.addColorStop(0.45, '#e2c68c'); brass.addColorStop(1, '#a98548');
  x.fillStyle = brass; x.fillRect(0, 0, 320, 48); x.strokeStyle = '#7d6132'; x.lineWidth = 2; x.strokeRect(4, 4, 312, 40);
  x.fillStyle = '#4a3718'; x.font = '24px "Noto Serif SC", "Songti SC", "Noto Sans CJK SC", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('泻湖 第四十四  米朵', 160, 25);
  const plate = new THREE.CanvasTexture(c); plate.colorSpace = THREE.SRGBColorSpace; plate.anisotropy = 4;
  const p = mesh(new THREE.BoxGeometry(0.12, 0.018, 0.003), v.picture(plate)); p.position.set(0, -hh - bar / 2, 0.0285);
  g.traverse((o) => { o.castShadow = false; });
  return g;
}
