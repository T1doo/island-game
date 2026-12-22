import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { FeastSpot } from '../../world/Landmarks';
import { NEW_YEAR } from '../festival';
import { FootSound } from '../football/FootSound';
import type { Islanders } from '../npc/Islanders';
import { HOME, SHOW } from '../npc/bayNight';
import { FROM, TO } from '../npc/newYear';
import type { Offer } from '../Interact';
import type { Fireworks, Shell } from './Fireworks';
import type { PlayCtx, Toy } from './kit';
import { SIGN_COUNT, sign, word, type Dots } from './skyPictures';
import { Sparkler } from './Sparkler';

const FONT = '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", "Heiti SC", sans-serif';
const AQUA = new THREE.Color(0x4ad8ff), RED = new THREE.Color(0xff3a2a), GOLD = new THREE.Color(0xffc45a), WHITE = new THREE.Color(0xfff2d8), PINK = new THREE.Color(0xff5a9a);
/** the lit panel of the model `feastRaft`, metres before scaling */
const PANEL = { w: 5.7, h: 2.5, y: 4.05, z: 0.745 };
/** the mortars on the raft, in the model's own axes */
const TUBES = [-3.47, -3.1, -2.72, -2.35, -1.98, -1.6, -1.23, 1.23, 1.6, 1.98, 2.35, 2.72, 3.1, 3.47];
/** residents who wave a sparkler of their own while they wait */
const WAVERS = ['doudou', 'yuer', 'tang'];

interface Cue { t: number; go: () => void }

/** what the last picture in the sky says on ordinary evenings, one after the other */
const GOODBYE = ['晚安', '明天见', '好梦', '月牙湾'];

/**
 * The fireworks over 月牙湾. Every evening the raft with its lit board counts down to nine, the residents who have come to
 * the beach count along (npc/bayNight.ts), and up they go: another programme every night. When it rains there is none.
 * On New Year's nights (festival.ts, npc/newYear.ts) it is midnight instead, with the year and the wish in the sky, and on
 * the last evening of the year the island's own clock is set so that its midnight is the real one.
 */
export class NightShow implements Toy {
  /** set by the game */
  npcs: Islanders | null = null;
  /** seconds a game hour takes; 0 while time stands still */
  hourLength: () => number = () => 50;

  private canvas = document.createElement('canvas');
  private pen: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;
  private panel: THREE.MeshBasicMaterial;
  private shown = '';
  private digits: Dots[] = [];
  /** the first and the last picture of a show: on ordinary evenings one of each */
  private openings: Dots[]; private endings: Dots[];
  /** the hour it begins */
  private at0 = NEW_YEAR.on ? 24 : SHOW;
  private looked = false;
  private cues: Cue[] = []; private showing = -1;
  private last = -1; private hour = -1;
  private told = new Set<string>(); private invited = false;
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
    for (let i = 0; i <= 10; i++) this.digits.push(word(String(i), 150 * few));
    this.openings = NEW_YEAR.on ? [word(String(NEW_YEAR.year), 560 * few)] : Array.from({ length: SIGN_COUNT }, (_, k) => sign(k, 520 * few));
    this.endings = NEW_YEAR.on ? [word('新年快乐', 900 * few)] : GOODBYE.map((t) => word(t, 260 * few * t.length));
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
  /** which evening it is, so that no two in a row are alike */
  private get day(): number { return this.npcs?.day ?? 1; }
  /** no fireworks in the rain */
  private get off(): boolean { return !NEW_YEAR.on && !!this.npcs && (this.npcs.raining || this.npcs.tonight?.on === false); }
  private get far(): number { const p = this.ctx.player.pos, r = this.spot.raft; return Math.hypot(p.x - r.x, p.z - r.z); }
  private once(key: string, text: string): void { if (!this.told.has(key)) { this.told.add(key); this.ctx.notify(text); } }

  update(dt: number, time: number): void {
    this.clock += dt;
    const eye = this.ctx.camera.position;
    this.sound.listen(eye.x, eye.y, eye.z, this.ctx.camYaw());
    this.align(dt);
    const h = this.ctx.hour(), per = this.hourLength(), was = this.hour;
    this.hour = h;
    const left = per > 0 && h < this.at0 && !this.off ? (this.at0 - h) * per : 1e9;
    if (!NEW_YEAR.on) { if (h >= 19.6 && h < 20.8 && !this.off && !this.invited) { this.invited = true; this.ctx.notify('今晚九点，月牙湾放烟花'); } }
    else if (h >= 17.5 && h < 22.8) this.once('evening', NEW_YEAR.eve ? '今晚跨年！零点在月牙湾放烟花，大家都会来' : '新年快乐！今晚零点月牙湾有烟花');
    else if (h >= 22.8 && left > 20 && this.far > 110) this.once('soon', '快零点了，去月牙湾看烟花吧');
    if (left < 42 && left > 12 && !this.told.has('call')) { this.told.add('call'); this.npcs?.count(40); }
    const k = Math.ceil(left);
    if (k <= 10 && k !== this.last && k > 0) this.count(k);
    if (left < 10.5) this.spray(dt, 2.6 + (10.5 - left) * 0.25);
    this.last = k;
    if (NEW_YEAR.on ? was > 23 && h < 1 : was > SHOW - 0.6 && was < SHOW && h >= SHOW && h < SHOW + 0.5 && !this.off) this.start();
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
    const h = this.ctx.hour(), out = NEW_YEAR.on ? h >= FROM + 0.4 || h < TO - 0.4 : h > 20 && h < HOME && !this.off;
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
    if (k === 6 && !this.looked) { this.looked = !NEW_YEAR.on; this.lookUp(); }
  }

  /** Whoever stands on the beach and looks out to sea anyway has the view raised to the sky. */
  private lookUp(): void {
    const p = this.ctx.player, r = this.spot.raft, yaw = Math.atan2(r.x - p.pos.x, r.z - p.pos.z), off = Math.abs(Math.atan2(Math.sin(this.ctx.camYaw() + Math.PI - yaw), Math.cos(this.ctx.camYaw() + Math.PI - yaw)));
    if (p.state === 'ground' && this.far < 90 && off < 1.2) this.ctx.face(yaw, -0.2);
  }

  private spray(dt: number, height: number): void {
    for (const x of [-4.6, -2.9, 2.9, 4.6]) { const [a, b, c] = this.at(x, 0.7, 2.4); this.fireworks.fountain(a, b, c, dt, height, x * x > 12 ? GOLD : WHITE); }
  }

  private start(): void {
    this.npcs?.count(0);
    this.sound.crowd(this.spot.table.x, this.spot.table.y + 1.5, this.spot.table.z + 3, 'cheer', 1);
    this.ctx.store.add(NEW_YEAR.on ? 'newYears' : 'bayShows');
    this.begin();
  }

  // ---------------------------------------------------------------- the show
  /** Everything is laid down beforehand, like a real one: about seventy seconds on New Year's nights, forty-five on others. */
  begin(): void {
    const cues: Cue[] = this.cues = [], fw = this.fireworks, on = (t: number, go: () => void): void => { cues.push({ t, go }); };
    let tube = 0;
    /** `u`: where in the sky it opens, metres to the right of the raft; `v`: how high; `w`: how far behind it */
    const up = (t: number, u: number, v: number, shell: Shell, pal: number, size = 1, w = 36): void => on(t, () => {
      const [x, y, z] = this.at(TUBES[(tube += 5) % TUBES.length], 1.5, tube % 2 ? -1.35 : -2.35), [a, , c] = this.sky(u, v, w);
      fw.launch(x, y, z, v - y, shell, pal, size, [a - x, c - z], tube % 3 !== 0);
    });
    const text = (t: number, pts: Dots, half: number, v: number, a: THREE.Color, b: THREE.Color, span: number, size: number): void => on(t, () => {
      const [x, y, z] = this.sky(0, v, 38);
      fw.picture(x, y, z, pts, half, a, b, span, size, 7); fw.shine(x, y, z, a, 1.1); this.ctx.synth.boom(x, y, z, 1.2, true);
    });
    if (!NEW_YEAR.on) {
      this.evening(up, text);
      on(this.length - 6, () => { this.sound.crowd(this.spot.table.x, this.spot.table.y + 1.5, this.spot.table.z + 3, 'clap', 1); this.npcs?.cheer(); });
      on(16, () => this.npcs?.cheer());
      cues.sort((a, b) => a.t - b.t);
      this.showing = 0;
      return;
    }
    // midnight: the year, between two flowers
    text(0.1, this.openings[0], 22, 33, RED, GOLD, 5.2, 0.72);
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
    text(65.5, this.endings[0], 28, 31, PINK, GOLD, 5.5, 0.72);
    on(67, () => { this.sound.crowd(this.spot.table.x, this.spot.table.y + 1.5, this.spot.table.z + 3, 'clap', 1); this.npcs?.cheer(); });
    for (const t of [14, 34, 52]) on(t, () => this.npcs?.cheer());
    cues.sort((a, b) => a.t - b.t);
    this.showing = 0;
  }
  /** seconds from the first shell until the last sparks are out */
  private length = NEW_YEAR.on ? 72 : 46;

  /** An ordinary evening: one of the island's signs, two acts of six, a short finale and a word to sleep on. */
  private evening(up: (t: number, u: number, v: number, shell: Shell, pal: number, size?: number, w?: number) => void, text: (t: number, pts: Dots, half: number, v: number, a: THREE.Color, b: THREE.Color, span: number, size: number) => void): void {
    const d = this.day, [a, b] = [[GOLD, WHITE], [PINK, GOLD], [AQUA, WHITE], [RED, GOLD]][d % 4], pal = (i: number): number => (i * 3 + d * 5) % 8;
    const acts: ((t: number) => void)[] = [
      (t) => { for (let i = 0; i < 9; i++) up(t + i * 1.1, [-16, 12, -4, 22, -24, 6][(i + d) % 6], 33 + ((i * 7) % 11), (['chrysanthemum', 'peony', 'ring', 'glitter'] as const)[(i + d) % 4], pal(i), 0.85 + (i % 3) * 0.1); },
      (t) => { for (let i = 0; i < 6; i++) up(t + i * 1.6, [0, -20, 20, -9, 11, 0][i], 42 + (i % 2) * 5, 'willow', 2, i === 5 ? 1.3 : 1); },
      (t) => { for (let i = 0; i < 5; i++) up(t + i * 0.9, (i - 2) * 13, 37 - Math.abs(i - 2) * 4, 'ring', pal(i), 0.85); for (const [i, u] of [-14, 14, 0].entries()) up(t + 5.6 + i, u, 31 + (i === 2 ? 9 : 0), 'heart', 8, i === 2 ? 1.25 : 0.9, 34); },
      (t) => { for (let i = 0; i < 6; i++) up(t + i * 1.5, [-20, 20, -7, 9, -28, 26][i], 40, 'palm', pal(i), 1); },
      (t) => { for (let i = 0; i < 8; i++) up(t + i * 1.2, [18, -18, 6, -6, 26, -26, 0, 12][i], 36 + (i % 3) * 4, i % 2 ? 'cross' : 'glitter', pal(i), 0.9); },
      (t) => { for (let i = 0; i < 8; i++) up(t + Math.floor(i / 2) * 2.4, i % 2 ? 22 - i : i - 22, 38 + i, i % 4 < 2 ? 'crackle' : 'peony', pal(i >> 1), 0.95); },
    ];
    text(0.1, this.openings[d % this.openings.length], 11.5, 34, a, b, 4.6, 0.62);
    for (const u of [-34, 34]) up(0.2, u, 33, 'peony', pal(1), 0.85);
    // neither act comes back the next evening
    acts[d % 6](5.5); acts[(d + 1 + 2 * (Math.floor(d / 6) % 2)) % 6](16.5);
    for (let i = 0, t = 28; i < 15; i++, t += 0.55 - i * 0.016) up(t, Math.sin(i * 2.4 + d) * 30, 28 + ((i * 11) % 20), (['peony', 'chrysanthemum', 'cross', 'glitter', 'ring', 'crackle'] as const)[(i * 5 + d) % 6], pal(i), 0.75 + (i % 4) * 0.1);
    up(36.2, 0, 46, 'willow', 2, 1.5);
    text(40, this.endings[d % this.endings.length], 8 * GOODBYE[d % GOODBYE.length].length, 31, b, a, 5, 0.66);
  }

  private play(dt: number): void {
    if (this.showing < 0) return;
    const t = this.showing += dt;
    while (this.cues.length && this.cues[0].t <= t) this.cues.shift()!.go();
    if (t > 4 && t < this.length - 1) this.npcs?.watch(1.5);
    if (t < 5 || (t > this.length - 22 && t < this.length - 10 && (NEW_YEAR.on || t > 28))) this.spray(dt, 6.5);
    if (!this.cues.length && t > this.length) this.showing = -1;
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
    const per = this.hourLength(), on = this.at0, off = this.off, left = per > 0 && h < on ? (on - h) * per : 1e9, after = NEW_YEAR.on ? h < 5 : h >= on || h < 5, mins = Math.max(1, Math.ceil((on - h) * 60));
    const key = h > 12 && (this.npcs?.tonight?.on === false || (off && h > 19 && h < on)) ? 'rain' : after ? NEW_YEAR.on ? `y${Math.floor(this.clock * 1.6) % 2}` : this.showing >= 0 ? 'show' : 'night' : left <= 10 ? `c${Math.ceil(left)}` : h >= 16 ? `m${mins >= 60 ? Math.ceil(mins / 5) * 5 : mins}` : 'day';
    if (key === this.shown) return;
    this.shown = key;
    const g = this.pen, W = 1024, H = 448, line = (text: string, y: number, size: number, color: string, max = W * 0.92): void => {
      g.font = `800 ${size}px ${FONT}`; const w = g.measureText(text).width;
      if (w > max) g.font = `800 ${size * max / w}px ${FONT}`;
      g.fillStyle = color; g.fillText(text, W / 2, y);
    };
    g.fillStyle = '#16060a'; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (key === 'rain') { line('今晚有雨', 158, 150, '#7fd0ff'); line('明晚九点 · 海边见', 336, 92, '#ffb24a'); }
    else if (key === 'show') { line('月牙湾', H / 2 + 6, 250, '#ffd75e'); }
    else if (key === 'night') { line('晚安', 170, 196, '#ffd75e'); line('明晚九点见', 356, 92, '#ff7a52'); }
    else if (after) {
      const odd = key === 'y1';
      line('新年快乐', 128, 168, odd ? '#ffd75e' : '#ff5238'); line(String(NEW_YEAR.year), 316, 214, odd ? '#ff5238' : '#ffd75e');
    } else if (left <= 10) line(String(Math.ceil(left)), H / 2 + 14, 430, left <= 3 ? '#ff4a30' : '#ffd75e');
    else {
      const m = mins >= 60 ? Math.ceil(mins / 5) * 5 : mins, H1 = Math.floor(m / 60), M1 = m % 60;
      if (NEW_YEAR.on || key !== 'day') line(!NEW_YEAR.on ? '离烟花还有' : NEW_YEAR.eve ? `距离 ${NEW_YEAR.year} 年还有` : '新年烟花 · 今晚零点', 96, 96, '#ff7a52');
      if (key === 'day') { line('月牙湾', 236, 150, '#ffd75e'); line(NEW_YEAR.on ? '今晚零点 · 海边见' : '今晚九点 · 海边见', 372, 84, '#ffb24a'); }
      else line(`${H1 ? `${H1} 小时 ` : ''}${M1 || !H1 ? `${M1} 分` : ''}`.trim(), 282, 210, '#ffd75e');
    }
    // the grid of the lamps it is made of
    g.fillStyle = 'rgba(8, 2, 4, 0.5)';
    for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 2, H);
    for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 2);
    this.texture.needsUpdate = true;
  }
}
