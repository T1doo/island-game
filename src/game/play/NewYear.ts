import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { FeastSpot } from '../../world/Landmarks';
import { NEW_YEAR } from '../festival';
import { FootSound } from '../football/FootSound';
import type { Islanders } from '../npc/Islanders';
import { FROM, TO } from '../npc/newYear';
import type { Offer } from '../Interact';
import type { Fireworks, Shell } from './Fireworks';
import type { PlayCtx, Toy } from './kit';
import { Sparkler } from './Sparkler';

const FONT = '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", "Heiti SC", sans-serif';
const RED = new THREE.Color(0xff3a2a), GOLD = new THREE.Color(0xffc45a), WHITE = new THREE.Color(0xfff2d8), PINK = new THREE.Color(0xff5a9a);
/** the lit panel of the model `feastRaft`, metres before scaling */
const PANEL = { w: 5.7, h: 2.5, y: 4.05, z: 0.745 };
/** the mortars on the raft, in the model's own axes */
const TUBES = [-3.47, -3.1, -2.72, -2.35, -1.98, -1.6, -1.23, 1.23, 1.6, 1.98, 2.35, 2.72, 3.1, 3.47];
/** residents who wave a sparkler of their own while they wait */
const WAVERS = ['doudou', 'yuer', 'tang'];

type Points = [number, number][];
interface Cue { t: number; go: () => void }

/** Dots along the shape of a text, -1..1 across and in the same measure up and down; about `count` of them. */
function dots(text: string, count: number): Points {
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true })!, size = 120;
  g.font = `800 ${size}px ${FONT}`;
  const w = cv.width = Math.ceil(g.measureText(text).width) + 8, h = cv.height = Math.round(size * 1.25);
  g.font = `800 ${size}px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2);
  const px = g.getImageData(0, 0, w, h).data, on = (x: number, y: number): boolean => px[(Math.round(y) * w + Math.round(x)) * 4 + 3] > 120;
  let area = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (on(x, y)) area += 4;
  const step = Math.sqrt(area / count), out: Points = [];
  for (let y = step / 2, r = 0; y < h - 1; y += step, r++) for (let x = step / 2 + (r % 2) * step / 2; x < w - 1; x += step) if (on(x, y)) out.push([(x / w) * 2 - 1, (h / 2 - y) / (w / 2)]);
  return out;
}

/**
 * New Year's nights at 月牙湾: the raft with its lit board counts down to midnight, the residents count along on the
 * beach (npc/newYear.ts), and at midnight the fireworks go up. On the last evening of the year the island's own clock is
 * set so that its midnight is the real one. Only made on those days (festival.ts).
 */
export class NewYear implements Toy {
  /** set by the game */
  npcs: Islanders | null = null;
  /** seconds a game hour takes; 0 while time stands still */
  hourLength: () => number = () => 50;

  private canvas = document.createElement('canvas');
  private pen: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private panel: THREE.MeshBasicMaterial;
  private shown = '';
  private digits: Points[] = [];
  private year: Points; private wish: Points;
  private cues: Cue[] = []; private showing = -1;
  private last = -1; private hour = -1;
  private told = new Set<string>();
  private sound: FootSound;
  private mine: Sparkler; private theirs = new Map<string, Sparkler>();
  private aligning = false;
  private clock = 0;

  constructor(private ctx: PlayCtx, private spot: FeastSpot, private fireworks: Fireworks, private touch: boolean) {
    this.canvas.width = 1024; this.canvas.height = 448;
    this.pen = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4;
    this.panel = new THREE.MeshBasicMaterial({ map: this.texture });
    const r = spot.raft, mesh = new THREE.Mesh(new THREE.PlaneGeometry(PANEL.w, PANEL.h), this.panel), g = new THREE.Group();
    mesh.position.set(0, PANEL.y, PANEL.z);
    g.add(mesh); g.position.set(r.x, r.y, r.z); g.rotation.y = r.yaw; g.scale.setScalar(r.scale);
    ctx.group.add(g);
    const few = touch ? 0.6 : 1;
    for (let i = 0; i <= 10; i++) this.digits.push(dots(String(i), 150 * few));
    this.year = dots(String(NEW_YEAR.year), 560 * few); this.wish = dots('新年快乐', 900 * few);
    this.sound = new FootSound(ctx.audio);
    this.mine = new Sparkler(ctx, fireworks.sparks);
    for (const id of WAVERS) this.theirs.set(id, new Sparkler(ctx, fireworks.sparks));
    this.draw(12);
  }

  // ---------------------------------------------------------------- sparklers
  offer(player: Player): Offer | null {
    const t = this.spot.table, p = player.pos;
    if (Math.hypot(t.x - p.x, t.z - p.z) > 1.9 || Math.abs(p.y - t.y) > 1.2 || this.mine.left > 4) return null;
    return {
      text: '点一根仙女棒', act: () => {
        player.gesture('interact', 0.6);
        this.ctx.audio.playAt('match', t.x, t.y + 0.9, t.z, 0.5, 2, 16);
        this.mine.light(player.character, 'L', 45, 0.55);
        if (this.ctx.store.add('sparklers') === 1) this.ctx.notify('仙女棒点着了，拿着到处走走吧');
      },
    };
  }

  // ---------------------------------------------------------------- the evening
  private get far(): number { const p = this.ctx.player.pos, r = this.spot.raft; return Math.hypot(p.x - r.x, p.z - r.z); }
  private once(key: string, text: string): void { if (!this.told.has(key)) { this.told.add(key); this.ctx.notify(text); } }

  update(dt: number, time: number): void {
    this.clock += dt;
    const eye = this.ctx.camera.position;
    this.sound.listen(eye.x, eye.y, eye.z, this.ctx.camYaw());
    this.align(dt);
    const h = this.ctx.hour(), per = this.hourLength(), was = this.hour;
    this.hour = h;
    const left = per > 0 ? (24 - h) * per : 1e9;
    if (h >= 17.5 && h < 22.8) this.once('evening', NEW_YEAR.eve ? '今晚跨年！零点在月牙湾放烟花，大家都会来' : '新年快乐！今晚零点月牙湾有烟花');
    else if (h >= 22.8 && left > 20 && this.far > 110) this.once('soon', '快零点了，去月牙湾看烟花吧');
    if (left < 42 && left > 12 && !this.told.has('call')) { this.told.add('call'); this.npcs?.count(40); }
    const k = Math.ceil(left);
    if (k <= 10 && k !== this.last && k > 0) this.count(k);
    if (left < 10.5) this.spray(dt, 2.6 + (10.5 - left) * 0.25);
    this.last = k;
    if (was > 23 && h < 1) this.midnight();
    if (h > 3 && h < 17) this.told.clear();
    this.play(dt);
    this.draw(h);
    // brighter than paper white, so that it glows in the dark; the last seconds beat like a heart
    const night = THREE.MathUtils.clamp(Math.max((h - 17.4) / 1.2, (6.4 - h) / 1), 0, 1), beat = left <= 10 ? 0.75 * Math.pow(1 - (k - left), 3) : 0;
    this.panel.color.setScalar(1 + night * 0.75 + beat);
    this.mine.update(dt, time);
  }

  /** After the residents have moved: the sparklers in their hands. */
  after(dt: number, time: number): void {
    const h = this.ctx.hour(), out = h >= FROM + 0.4 || h < TO - 0.4;
    for (const [id, s] of this.theirs) {
      const n = this.npcs?.byId(id);
      if (!n) continue;
      const there = out && n.mode === 'stay' && !n.hidden && !!n.character.model && this.near(n.pos) < 38 && Math.hypot(n.pos.x - this.spot.table.x, n.pos.z - this.spot.table.z) < 30;
      if (there && s.left <= 0 && (s.rest -= dt) <= 0) { s.light(n.character, 'R', 26 + Math.random() * 14, 0); s.rest = 2 + Math.random() * 7; }
      if (!there && s.left > 0) s.out();
      s.update(dt, time);
    }
  }
  private near(p: THREE.Vector3): number { return p.distanceTo(this.ctx.player.pos); }

  /** A point of the raft in the world. */
  private at(x: number, y: number, z: number): [number, number, number] {
    const r = this.spot.raft, s = Math.sin(r.yaw), c = Math.cos(r.yaw), k = r.scale;
    return [r.x + (x * c + z * s) * k, r.y + y * k, r.z + (z * c - x * s) * k];
  }
  /** A place in the sky behind the raft, seen from the beach: `u` to the right, `v` up, `w` further out. */
  private sky(u: number, v: number, w: number): [number, number, number] {
    const r = this.spot.raft, s = Math.sin(r.yaw), c = Math.cos(r.yaw);
    return [r.x + u * c - w * s, v, r.z - u * s - w * c];
  }

  private count(k: number): void {
    this.npcs?.count(k);
    const [x, y, z] = this.sky(0, 21, 16);
    this.fireworks.picture(x, y, z, this.digits[k], k === 10 ? 6 : 3.6, k <= 3 ? RED : GOLD, k <= 3 ? GOLD : WHITE, 1.0, 0.44, 4);
    const [bx, by, bz] = this.at(0, 1, 0);
    this.ctx.synth.drum(bx, by, bz, 0.4, 1.6);
    if (k === 6) this.lookUp();
  }

  /** Whoever stands on the beach and looks out to sea anyway has the view raised to the sky. */
  private lookUp(): void {
    const p = this.ctx.player, r = this.spot.raft, yaw = Math.atan2(r.x - p.pos.x, r.z - p.pos.z), off = Math.abs(Math.atan2(Math.sin(this.ctx.camYaw() + Math.PI - yaw), Math.cos(this.ctx.camYaw() + Math.PI - yaw)));
    if (p.state === 'ground' && this.far < 90 && off < 1.2) this.ctx.face(yaw, -0.2);
  }

  private spray(dt: number, height: number): void {
    for (const x of [-4.6, -2.9, 2.9, 4.6]) { const [a, b, c] = this.at(x, 0.7, 2.4); this.fireworks.fountain(a, b, c, dt, height, x * x > 12 ? GOLD : WHITE); }
  }

  private midnight(): void {
    this.npcs?.count(0);
    this.sound.crowd(this.spot.table.x, this.spot.table.y + 1.5, this.spot.table.z + 3, 'cheer', 1);
    this.ctx.store.add('newYears');
    this.begin();
  }

  // ---------------------------------------------------------------- the show
  /** About seventy seconds; everything is laid down beforehand, like a real one. */
  begin(): void {
    const cues: Cue[] = this.cues = [], fw = this.fireworks, on = (t: number, go: () => void): void => { cues.push({ t, go }); };
    let tube = 0;
    /** `u`: where in the sky it opens, metres to the right of the raft; `v`: how high; `w`: how far behind it */
    const up = (t: number, u: number, v: number, shell: Shell, pal: number, size = 1, w = 36): void => on(t, () => {
      const [x, y, z] = this.at(TUBES[(tube += 5) % TUBES.length], 1.5, tube % 2 ? -1.35 : -2.35), [a, , c] = this.sky(u, v, w);
      fw.launch(x, y, z, v - y, shell, pal, size, [a - x, c - z], tube % 3 !== 0);
    });
    const text = (t: number, pts: Points, half: number, v: number, a: THREE.Color, b: THREE.Color, span: number, size: number): void => on(t, () => {
      const [x, y, z] = this.sky(0, v, 38);
      fw.picture(x, y, z, pts, half, a, b, span, size, 7); fw.shine(x, y, z, a, 1.1); this.ctx.synth.boom(x, y, z, 1.2, true);
    });
    // midnight: the year, between two flowers
    text(0.1, this.year, 22, 33, RED, GOLD, 5.2, 0.72);
    for (const [i, u] of [-38, 38, -52, 52].entries()) up(0.2 + (i >> 1) * 0.5, u, 32 + (i >> 1) * 7, 'peony', i >> 1 ? 5 : 0, 0.9);
    // one after the other, in all colours
    const first: [Shell, number][] = [['chrysanthemum', 0], ['ring', 1], ['peony', 3], ['cross', 6], ['glitter', 4], ['peony', 7], ['chrysanthemum', 2], ['ring', 5], ['crackle', 0], ['peony', 1], ['cross', 3], ['glitter', 7]];
    first.forEach(([s, p], i) => up(6 + i * 1.15, [-16, 12, -4, 22, -24, 6][i % 6], 34 + ((i * 7) % 11), s, p, 0.9 + (i % 3) * 0.1));
    // quiet: golden willows that hang down to the water
    for (let i = 0; i < 6; i++) up(21 + i * 1.5, [0, -20, 20, -9, 11, 0][i], 42 + (i % 2) * 5, 'willow', 2, i === 5 ? 1.35 : 1.05);
    // hearts, rings and palms
    for (const [i, u] of [-14, 14, 0].entries()) up(32 + i * 1.1, u, 31 + (i === 2 ? 9 : 0), 'heart', 8, i === 2 ? 1.3 : 0.95, 34);
    for (let i = 0; i < 5; i++) up(37 + i * 0.9, (i - 2) * 13, 37 - Math.abs(i - 2) * 4, 'ring', [1, 3, 5, 6, 4][i], 0.85);
    for (let i = 0; i < 4; i++) up(43 + i * 1.2, [-20, 20, -7, 9][i], 40, 'palm', [0, 2, 3, 6][i], 1.05);
    // the finale: faster and faster, then one great golden one, then the wish
    for (let i = 0, t = 50; i < 26; i++, t += 0.52 - i * 0.012) up(t, Math.sin(i * 2.4) * 32, 28 + ((i * 11) % 20), first[(i * 5) % first.length][0], i, 0.75 + (i % 4) * 0.1);
    for (const u of [-26, 0, 26]) up(61, u, u ? 40 : 48, u ? 'crackle' : 'willow', u ? 5 : 2, u ? 1.1 : 1.6);
    text(65.5, this.wish, 28, 31, PINK, GOLD, 5.5, 0.72);
    on(67, () => { this.sound.crowd(this.spot.table.x, this.spot.table.y + 1.5, this.spot.table.z + 3, 'clap', 1); this.npcs?.cheer(); });
    for (const t of [14, 34, 52]) on(t, () => this.npcs?.cheer());
    cues.sort((a, b) => a.t - b.t);
    this.showing = 0;
  }

  private play(dt: number): void {
    if (this.showing < 0) return;
    const t = this.showing += dt;
    while (this.cues.length && this.cues[0].t <= t) this.cues.shift()!.go();
    if (t > 4 && t < 71) this.npcs?.watch(1.5);
    if (t < 5 || (t > 50 && t < 62)) this.spray(dt, 6.5);
    if (!this.cues.length && t > 72) this.showing = -1;
  }

  // ---------------------------------------------------------------- real midnight
  /** On the last evening of the year, from five and a half minutes before twelve: game midnight falls on the real one. */
  private align(dt: number): void {
    const per = this.hourLength();
    if (!NEW_YEAR.real || per < 20) return;
    const now = new Date();
    if (now.getMonth() !== 11 || now.getDate() !== 31) return;
    const left = (new Date(now.getFullYear() + 1, 0, 1).getTime() - now.getTime()) / 1000;
    if (left > 330 || left < 11) return;
    let off = 24 - left / per - this.ctx.hour();
    if (off < -3) off += 24;
    if (!this.aligning) { this.aligning = true; if (Math.abs(off) > 0.2) this.ctx.notify('真正的零点快到了，岛上的钟也跟着对好了'); }
    this.ctx.hurry(THREE.MathUtils.clamp(off * dt * 1.5, -0.6 * dt, 5 * dt));
  }

  // ---------------------------------------------------------------- the board
  private draw(h: number): void {
    const per = this.hourLength(), left = per > 0 ? (24 - h) * per : 1e9, after = h < 5, mins = Math.max(1, Math.ceil((24 - h) * 60));
    const key = after ? `y${Math.floor(this.clock * 1.6) % 2}` : left <= 10 ? `c${Math.ceil(left)}` : h >= 16 ? `m${mins >= 60 ? Math.ceil(mins / 5) * 5 : mins}` : 'day';
    if (key === this.shown) return;
    this.shown = key;
    const g = this.pen, W = 1024, H = 448, line = (text: string, y: number, size: number, color: string, max = W * 0.92): void => {
      g.font = `800 ${size}px ${FONT}`; const w = g.measureText(text).width;
      if (w > max) g.font = `800 ${size * max / w}px ${FONT}`;
      g.fillStyle = color; g.fillText(text, W / 2, y);
    };
    g.fillStyle = '#16060a'; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (after) {
      const odd = key === 'y1';
      line('新年快乐', 128, 168, odd ? '#ffd75e' : '#ff5238'); line(String(NEW_YEAR.year), 316, 214, odd ? '#ff5238' : '#ffd75e');
    } else if (left <= 10) line(String(Math.ceil(left)), H / 2 + 14, 430, left <= 3 ? '#ff4a30' : '#ffd75e');
    else {
      const m = mins >= 60 ? Math.ceil(mins / 5) * 5 : mins, H1 = Math.floor(m / 60), M1 = m % 60;
      line(NEW_YEAR.eve ? `距离 ${NEW_YEAR.year} 年还有` : '新年烟花 · 今晚零点', 96, 96, '#ff7a52');
      if (key === 'day') { line('月牙湾', 236, 150, '#ffd75e'); line('今晚零点 · 海边见', 372, 84, '#ffb24a'); }
      else line(`${H1 ? `${H1} 小时 ` : ''}${M1 || !H1 ? `${M1} 分` : ''}`.trim(), 282, 210, '#ffd75e');
    }
    // the grid of the lamps it is made of
    g.fillStyle = 'rgba(8, 2, 4, 0.5)';
    for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 2, H);
    for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 2);
    this.texture.needsUpdate = true;
  }
}
