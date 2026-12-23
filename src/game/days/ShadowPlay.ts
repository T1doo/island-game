import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { takeLampLight } from '../../render/lamps';
import type { Player } from '../../player/Player';
import { Builder, rgb } from '../../sea/geo';
import { seven } from '../../world/SevenDays';
import type { Offer } from '../Interact';
import type { Npc } from '../npc/Npc';
import { smooth } from '../play/kit';
import { Walkup } from '../play/walkup';
import { INFO } from './almanac';
import { DaySet, type DayHost } from './set';
import * as art from './shadowArt';

/** the stage stands in the east of the place with its cloth to the west: a point (x, z) of the model lies at (AT.u - z, AT.w + x) */
const AT = { u: 9, w: -1 }, YAW = -Math.PI / 2, DECK = 0.3, LOW = 1.12, BEHIND = -1.05, RATE = 1 / 16;
const ROWS = [3.4, 1.1, -1.2], SIDES = [-2.55, 0.55];
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), K = new THREE.Vector3();

/** The tale of the fisherman and the great fish: when each picture begins, in seconds, and what the teller says. */
const TALE: [number, string][] = [
  [0, '皮影戏《渔夫和大鱼》，开演啦'],
  [6, '从前有个老渔夫，天不亮就摇着小船出海'],
  [18, '这一天，他钓上来一条会发光的大鱼'],
  [30, '大鱼说：老人家，放我回去吧，家里还在等我'],
  [39, '老渔夫笑了笑，剪断鱼线：那就快回家吧'],
  [49, '到了夜里，海上忽然起了大风浪'],
  [61, '大鱼游了回来，用背驮着小船，一路送到岸边'],
  [75, '从那以后，每到月圆，大鱼都来听他讲故事'],
  [87, '戏演完了，谢谢大家'],
];
const LENGTH = 94, PAUSE = 24;

const PUPPETS = [
  { id: 'fisher', name: '老渔夫', sub: '摇着小船，空格甩竿', icon: '<path d="M4 24h32l-5 8H9Z" fill="#7a3a18"/><path d="M12 12 20 6l8 6Z" fill="#e08a1c"/><path d="M15 13h10v11H15Z" fill="#18684e"/>' },
  { id: 'fish', name: '大鱼', sub: '在浪里游，空格跃出水面', icon: '<path d="M6 20c6-10 18-10 24-1l6-6v14l-6-6c-6 9-18 9-24-1Z" fill="#b02216"/><circle cx="13" cy="18" r="2" fill="#ffe2a0"/>' },
  { id: 'crane', name: '仙鹤', sub: '飞过月亮，空格长鸣', icon: '<path d="M5 22c10-2 14-14 24-16-2 10-6 16-12 18l14 4-26 0Z" fill="#e9dcc0"/><path d="M29 6l7 1" stroke="#26100a" stroke-width="2"/>' },
  { id: 'dragon', name: '小龙', sub: '拖着长尾巴，空格喷火', icon: '<path d="M4 28c6-14 10 4 16-8s10-8 16-10" fill="none" stroke="#18684e" stroke-width="6" stroke-linecap="round"/><circle cx="34" cy="10" r="4" fill="#b02216"/>' },
] as const;
type Puppet = (typeof PUPPETS)[number]['id'];

/** 皮影夜: a lit cloth on which the fisherman and the great fish are told over and over, and four puppets for whoever wants to play behind it. */
export class ShadowPlay extends DaySet {
  private cv = document.createElement('canvas'); private c: CanvasRenderingContext2D; private tex: THREE.CanvasTexture; private cloth: THREE.Mesh;
  private seats: { x: number; y: number; z: number; yaw: number }[] = [];
  private rods: THREE.Group[]; private walk: Walkup; private deck: number;
  /** seconds into the tale; above LENGTH: the pause until the next time */
  private tale = LENGTH + PAUSE - 3; private drawn = 0; private said = ''; private beat = 0; private note = 0; private lamp = 0;
  /** the player's puppet */
  private mine: Puppet | null = null; private p = { x: 0, y: 1, vx: 0, vy: 0, face: 1, act: 0, played: 0 }; private bodyX = 0;
  private chain = new Float32Array(44);

  constructor(h: DayHost) {
    super(h, INFO.get('shadow')!);
    const { ctx } = this, y = this.ground(AT.u, AT.w);
    this.deck = y + DECK;
    this.put('shadowStage', AT.u, AT.w, YAW);
    // the floor of the stage, the frame with the apron, posts and side walls, drum and gong
    this.solid(AT.u, AT.w, YAW, 0, -0.58, 2.6, 1.1, DECK);
    this.solid(AT.u, AT.w, YAW, 0, 0.05, 2.05, 0.16, 3.4); this.solid(AT.u, AT.w, YAW, 0, 0.45, 2.6, 0.1, DECK);
    for (const s of [-1, 1]) this.solid(AT.u, AT.w, YAW, s * 2.06, -0.75, 0.07, 0.8, 3.4);
    this.solid(AT.u, AT.w, YAW, -3.05, 0.1, 0.3, 0.3, 0.8); this.solid(AT.u, AT.w, YAW, 3.0, 0.05, 0.5, 0.1, 1.5);
    const w = h.touch ? 768 : 1024;
    this.cv.width = w; this.cv.height = Math.round(w * art.CLOTH.h / art.CLOTH.w); this.c = this.cv.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
    this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(art.CLOTH.w, art.CLOTH.h), new THREE.MeshBasicMaterial({ map: this.tex, side: THREE.DoubleSide }));
    const [cx, cz] = this.on(0, 0.02);
    this.cloth.position.set(cx, y + LOW + 1, cz); this.cloth.rotation.y = YAW;
    this.group.add(this.cloth, this.name('皮影戏台', y), this.rack(y));
    ROWS.forEach((u, r) => SIDES.forEach((sw, k) => {
      this.put('dayBench', u, sw, Math.PI / 2); this.solid(u, sw, Math.PI / 2, 0, 0, 1.15, 0.2, 0.42);
      for (const e of [-0.55, 0.55]) {
        const [x, z] = seven(u, sw - e), top = this.ground(u, sw) + 0.444;
        this.seats.push({ x, y: top, z, yaw: Math.PI / 2 });
        this.spots.set(`seven:row${r * 4 + k * 2 + (e > 0 ? 1 : 0)}`, { x, z, yaw: Math.PI / 2, seat: top });
      }
    }));
    const [px, pz] = this.on(0.95, BEHIND), [dx, dz] = this.on(-3.05, -0.45);
    this.spots.set('seven:puppets', { x: px, z: pz, y: this.deck, yaw: YAW }); this.spots.set('seven:stageDrum', { x: dx, z: dz, yaw: YAW });
    ctx.models.add('shadowRod', () => { const b = new Builder(); b.tube([[0, -0.12, 0], [0, 0.2, 0], [0, 0.62, 0]], (t) => 0.008 - 0.004 * t, 6, (t) => rgb(t < 0.3 ? 0x6b3a1e : 0xc9a66b)); return b.build(); });
    this.rods = [0, 1].map(() => { const r = ctx.models.spawn('shadowRod'); r.visible = false; ctx.group.add(r); return r; });
    this.walk = new Walkup(ctx.player, (x, z, fy) => ctx.world.groundAt(x, z, fy));
    this.paint(0);
  }

  /** A point of the model in the world. */
  private on(x: number, z: number): [number, number] { return seven(AT.u - z, AT.w + x); }

  private name(text: string, y: number): THREE.Mesh {
    const cv = document.createElement('canvas'); cv.width = 768; cv.height = 100;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const draw = () => {
      const c = cv.getContext('2d')!; c.fillStyle = '#5a1412'; c.fillRect(0, 0, 768, 100);
      c.fillStyle = '#eccb74'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 82px AtlasKai, "Kaiti SC", STKaiti, KaiTi, serif';
      [...text].forEach((ch, i) => c.fillText(ch, 384 + (i - (text.length - 1) / 2) * 148, 54)); tex.needsUpdate = true;
    };
    draw(); void document.fonts?.load('40px AtlasKai', text).then(draw, () => {});
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.26), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })), [x, z] = this.on(0, 0.095);
    takeLampLight(m.material);
    m.position.set(x, y + 3.36, z); m.rotation.y = YAW;
    return m;
  }

  /** The four puppets, hung on the line at the back; out of the way while somebody plays, who is watched from there. */
  private rack(y: number): THREE.Mesh {
    const cv = document.createElement('canvas'); cv.width = 1536; cv.height = 400;
    const c = cv.getContext('2d')!, tex = new THREE.CanvasTexture(cv), k = cv.width / 3.84, chain = new Float32Array(44); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    for (let i = 0; i < 22; i++) { chain[i * 2] = 0.44 - i * 0.05; chain[i * 2 + 1] = 0.1 * Math.sin(i * 0.62) + 0.02; }
    const draw = () => {
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
      PUPPETS.forEach((e, i) => {
        c.setTransform(k * 0.68, 0, 0, -k * 0.68, (i + 0.5) * cv.width / 4, cv.height * 0.52);
        // loops over the line and the two rods it is moved by
        c.strokeStyle = '#c9a66b'; c.lineCap = 'round'; c.lineWidth = 0.02;
        for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.2, 0.74); c.lineTo(s * 0.12, 0.1); c.stroke(); c.beginPath(); c.moveTo(s * 0.1, 0); c.lineTo(s * 0.26, -0.68); c.stroke(); }
        if (e.id === 'fisher') art.fisher(c, { x: -0.04, y: -0.3, tilt: 0, face: 1, row: 0.3, rod: 0 });
        else if (e.id === 'fish') art.fish(c, { x: 0.05, y: 0, turn: 0.1, face: 1, size: 0.95, swim: 0.6 });
        else if (e.id === 'crane') art.crane(c, { x: 0, y: -0.08, face: 1, flap: 0.4, size: 0.95 });
        else art.dragon(c, chain, 0, 0.6);
      });
      tex.needsUpdate = true;
    };
    draw();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.84, 1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, alphaTest: 0.4, side: THREE.DoubleSide })), [x, z] = this.on(0, -1.49);
    takeLampLight(m.material);
    m.position.set(x, y + 2.09, z); m.rotation.y = YAW; m.castShadow = true;
    this.hang = () => { m.visible = !this.mine; };
    return m;
  }
  private hang: () => void = () => {};

  protected override get lampName(): string { return 'stage'; }
  override get busy(): boolean { return this.mine !== null || this.walk.busy; }
  override get button(): string { return this.mine === 'fisher' ? '甩竿' : this.mine === 'fish' ? '跃起' : this.mine === 'crane' ? '长鸣' : this.mine === 'dragon' ? '喷火' : ''; }
  protected override leave(): void { this.stop(); }

  override offer(player: Player): Offer | null {
    if (this.busy) return null;
    const p = player.pos, [bx, bz] = this.on(0, BEHIND);
    if (Math.abs(p.y - this.deck) < 0.6 && Math.abs(p.z - bz) < 2 && p.x > bx - 0.7 && p.x < bx + 1.5) return { text: '拿起皮影，自己演一段', act: () => this.choose() };
    let best = null, near = 1.15;
    for (const s of this.seats) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < near && !this.taken(s.x, s.z, 0.7)) { near = d; best = s; } }
    if (!best) return null;
    const s = best;
    return { text: '坐下看皮影戏', act: () => { player.sitOn(s.x, s.z, s.y, s.yaw); this.ctx.face(s.yaw, 0.2); if (this.tale > LENGTH) this.tale = LENGTH + PAUSE - 1.5; } };
  }

  /** the player sits before the cloth */
  private get watching(): boolean { const pl = this.ctx.player; return pl.state === 'pose' && !pl.poseLock && this.seats.some((s) => Math.hypot(s.x - pl.pos.x, s.z - pl.pos.z) < 0.6); }

  override overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.mine) {
      offer('放下皮影', () => this.stop());
      hint(this.h.touch ? `摇杆操纵皮影 · 点「${this.button}」 · 点互动键放下` : `W A S D 操纵皮影 · 空格 ${this.button} · 按 E 放下`);
    } else if (this.said && this.watching) hint(this.said);
  }

  // ---------------------------------------------------------------- behind the cloth
  private choose(): void {
    this.h.card.open('选一个皮影', '站在幕布后面，观众看到的是影子', PUPPETS.map((e) => ({ icon: `<svg viewBox="0 0 40 40">${e.icon}</svg>`, name: e.name, sub: e.sub, act: () => this.take(e.id) })));
  }
  private take(id: Puppet): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    const [x, z] = this.on(0, BEHIND);
    this.walk.start({ x, z, yaw: YAW, y: this.deck }, () => {
      this.mine = id; this.hang(); this.bodyX = 0; this.p = { x: 0, y: id === 'crane' || id === 'dragon' ? 1.2 : 0.75, vx: 0, vy: 0, face: 1, act: 0, played: 0 };
      for (let i = 0; i < 22; i++) { this.chain[i * 2] = -i * 0.085; this.chain[i * 2 + 1] = 1.2; }
      pl.poseSwap('idle'); this.ctx.face(YAW, 0.02);
      this.rods.forEach((r, i) => { pl.character.grip(r, i ? 'handL' : 'handR'); r.visible = true; });
      this.gong(0.5);
      if (this.ctx.store.add('puppets') === 1) this.ctx.notify('幕布后面归你了，想怎么演就怎么演');
    });
  }
  private stop(): void {
    if (!this.mine) return;
    const long = this.p.played > 8;
    this.mine = null; this.hang(); for (const r of this.rods) r.visible = false;
    if (this.ctx.player.state === 'pose') this.ctx.player.endPose();
    this.tale = LENGTH + PAUSE - 8;
    if (long) this.applause();
  }
  private applause(): void {
    let k = 0;
    for (const n of this.h.guests()) if (k < 8 && !n.talking) { this.clap(n, 0.2 * k); k++; }
    if (k) { const [x, z] = seven(1, AT.w); for (let i = 0; i < 12; i++) this.ctx.synth.later(0.15 + i * 0.17 + Math.random() * 0.08, () => this.ctx.synth.clap(x, this.deck + 0.8, z)); }
  }
  private clap(n: Npc, wait: number): void { this.ctx.synth.later(wait, () => { if (n.mode === 'stay' && !n.talking) n.gesticulate(Math.random() < 0.5 ? '跳' : '耶'); }); }
  private gong(v: number): void { const [x, z] = this.on(3, 0.05); this.ctx.synth.gong(x, this.deck + 0.7, z, v * 0.5); }
  private drum(tone: number, v: number): void { const [x, z] = this.on(-3.05, 0.1); this.ctx.synth.drum(x, this.deck + 0.5, z, tone, v); }

  update(dt: number, time: number, input: Input | null): void {
    if (!this.up) return;
    const h = this.late, dark = h > 17.6 || h < 6;
    this.walk.update(dt); this.lamps(dark);
    this.lamp += ((dark ? 1 : 0.62) - this.lamp) * (1 - Math.exp(-dt * 2));
    (this.cloth.material as THREE.MeshBasicMaterial).color.setScalar(this.lamp * (dark ? 1.18 + 0.02 * Math.sin(time * 9) : 1));
    if (this.mine) this.play(dt, input);
    else {
      const on = (h >= 18.95 && h < 21) || this.watching;
      if (on || this.tale < LENGTH) {
        const was = this.tale; this.tale += dt;
        if (this.tale > LENGTH + PAUSE) this.tale = 0;
        this.sounds(was, dt);
      }
      let k = -1; while (k + 1 < TALE.length && this.tale >= TALE[k + 1][0]) k++;
      this.said = this.tale < LENGTH ? TALE[k][1] : on ? '下一场马上就开演' : '';
    }
    if ((this.drawn += dt) >= RATE && this.off < 60) { this.drawn = Math.min(this.drawn - RATE, RATE); this.paint(time); }
  }

  /** The gong opens, the drum walks along with the pictures, a zither in between. */
  private sounds(was: number, dt: number): void {
    const t = this.tale, by = (m: number) => was < m && t >= m;
    if (this.off > 45 || t > LENGTH) return;
    if (by(0.3) || t < was) this.gong(0.8);
    for (const m of [30, 49, 87]) if (by(m)) this.gong(m === 49 ? 0.9 : 0.4);
    if (by(88)) { this.applause(); if (this.off < 16) this.ctx.store.add('shadowSeen'); }
    const storm = t > 49 && t < 61;
    if ((this.beat -= dt) <= 0) { this.beat = storm ? 0.22 : 0.62; const k = this.note++; if (storm) this.drum(k % 3 ? 1 : 0, 0.35 + 0.3 * Math.sin(k)); else if (k % 4 === 0) this.drum(0, 0.3); else if (k % 8 === 3) this.drum(2, 0.22);
      if (!storm && t > 3 && k % 2 === 0) { const [x, z] = this.on(-2.4, -0.6), run = [294, 330, 392, 440, 494, 588, 494, 392, 330, 392, 294, 247]; this.ctx.synth.zither(x, this.deck + 0.6, z, run[(k / 2 * 5 + Math.floor(k / 16) * 3) % run.length] * (t > 75 ? 1 : 0.75), 0.42); }
    }
  }

  private play(dt: number, input: Input | null): void {
    const pl = this.ctx.player, p = this.p, id = this.mine!;
    if (pl.state !== 'pose') { this.stop(); return; }
    // seen from behind, the cloth is the other way round: right on the keys is right for the player
    const ax = -(input?.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) ?? 0) - (input?.stickX ?? 0), ay = (input?.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) ?? 0) + (input?.stickY ?? 0);
    const quick = id === 'fisher' ? 1.6 : 3.4, ease = Math.exp(-dt * 2.6), going = THREE.MathUtils.clamp(ax, -1, 1), lift = THREE.MathUtils.clamp(ay, -1, 1);
    p.vx = p.vx * ease + going * quick * dt; p.vy = p.vy * ease + lift * quick * 0.8 * dt;
    if (going || lift) p.played += dt;
    p.act = Math.max(0, p.act - dt);
    if (input?.hit('Space') && p.act <= 0) {
      p.act = id === 'fish' ? 1.3 : 1.6; p.played += 2; this.drum(0, 0.7); this.ctx.synth.later(0.16, () => this.drum(1, 0.5));
      if (id === 'fish') { p.vy = 2.3; const [x, z] = this.on(p.x, 0); this.ctx.audio.playAt('splash_small', x, this.deck + 1, z, 0.35, 4, 30, 1.3); }
      if (id === 'dragon') { const [x, z] = this.on(p.x, 0); this.ctx.audio.playAt('whoosh', x, this.deck + 1, z, 0.5, 4, 30, 0.8); }
      if (id === 'crane') { const [x, z] = this.on(p.x, 0); this.ctx.synth.whistle(x, this.deck + 1.6, z, 0.7); }
    }
    if (id === 'fish' && p.y > 0.85) p.vy -= 3.4 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const [lo, hi] = id === 'fisher' ? [0.6, 0.82] : id === 'fish' ? [0.28, 1.7] : [0.55, 1.7];
    if (Math.abs(p.x) > 1.35) { p.x = Math.sign(p.x) * 1.35; p.vx = 0; }
    if (p.y < lo || p.y > hi) { p.y = THREE.MathUtils.clamp(p.y, lo, hi); p.vy = 0; }
    if (Math.abs(p.vx) > 0.12) p.face = Math.sign(p.vx);
    // the dragon's body follows its head
    const c = this.chain; c[0] = p.x; c[1] = p.y + 0.05 * Math.sin(performance.now() / 300);
    for (let i = 1; i < 22; i++) { const dx = c[i * 2] - c[i * 2 - 2], dy = c[i * 2 + 1] - c[i * 2 - 1], d = Math.hypot(dx, dy) || 1; c[i * 2] = c[i * 2 - 2] + dx / d * 0.085; c[i * 2 + 1] = c[i * 2 - 1] + dy / d * 0.085 - 0.06 * dt; }
    // the player walks along behind it
    const to = THREE.MathUtils.clamp(p.x, -1.45, 1.45), step = THREE.MathUtils.clamp(to - this.bodyX, -1.3 * dt, 1.3 * dt);
    this.bodyX += step; pl.poseSpeed = Math.abs(step) / Math.max(dt, 1e-4);
    const walking = pl.poseSpeed > 0.25;
    if (walking !== (pl.posing === 'walk')) pl.poseSwap(walking ? 'walk' : 'idle');
    const [x, z] = this.on(this.bodyX, BEHIND); pl.pos.set(x, this.deck, z); pl.yaw = YAW;
    // both fists on the rods, whose tips touch the puppet
    for (const s of [1, -1] as const) {
      const tip = this.tip(A, p.x + 0.12 * s, p.y - 0.05), hx = THREE.MathUtils.clamp(p.x + 0.2 * s, this.bodyX + (s > 0 ? 0.05 : -0.42), this.bodyX + (s > 0 ? 0.42 : -0.05)), high = THREE.MathUtils.clamp(LOW + p.y - DECK - 0.42, 0.75, 1.5);
      const [ax2, az2] = this.on(hx, BEHIND + 0.42); B.set(ax2, this.deck + high, az2);
      D.subVectors(tip, B).normalize();
      pl.character.reach(s > 0 ? 'L' : 'R', B, { stick: D, knuckles: K.set(-1, 0, 0).addScaledVector(D, D.x).normalize() });
    }
  }
  private tip(out: THREE.Vector3, x: number, y: number): THREE.Vector3 { const [wx, wz] = this.on(x, -0.03); return out.set(wx, this.deck - DECK + LOW + y, wz); }

  // ---------------------------------------------------------------- the pictures
  private paint(time: number): void {
    const c = this.c, k = this.cv.width / art.CLOTH.w;
    c.setTransform(k, 0, 0, -k, this.cv.width / 2, this.cv.height);
    if (this.mine) this.free(c, time); else if (this.tale < LENGTH) this.scene(c, this.tale, time); else { art.backdrop(c, 0, 0.9); art.hills(c, 0); art.sea(c, 0.45, 0, time, true); art.cloud(c, -1, 1.55, 0.8, 'rgba(176,34,22,0.4)'); art.cloud(c, 0.95, 1.4, 1, 'rgba(24,104,78,0.4)'); }
    // the weave of the cloth and its darker rim
    const g = c.createRadialGradient(0, 1, 0.9, 0, 1, 2.1); g.addColorStop(0, 'rgba(60,20,10,0)'); g.addColorStop(1, 'rgba(60,20,10,0.42)'); c.fillStyle = g; c.fillRect(-1.8, 0, 3.6, 2);
    this.tex.needsUpdate = true;
  }

  private free(c: CanvasRenderingContext2D, time: number): void {
    const p = this.p, id = this.mine!, night = id === 'crane' || id === 'dragon' ? 0.8 : 0, u = p.act > 0 ? p.act / (id === 'fish' ? 1.3 : 1.6) : 0;
    art.backdrop(c, night, 1); if (night) art.moon(c, 0.7, 1.4, 0.24, 0.95); art.hills(c, night);
    art.cloud(c, -1.15 + 0.1 * Math.sin(time * 0.2), 1.62, 0.8, 'rgba(176,34,22,0.45)'); art.cloud(c, 1.2 + 0.1 * Math.sin(time * 0.17), 1.5, 0.7, 'rgba(24,104,78,0.45)');
    art.sea(c, 0.5, 0.05, time, false);
    if (id === 'fisher') {
      // a fish comes to the line when it is cast
      const f: art.Fisher = { x: p.x, y: p.y - 0.13 + 0.02 * Math.sin(time * 2), tilt: 0.05 * Math.sin(time * 1.5) - p.vx * 0.08, face: p.face, row: Math.sin(time * 5) * Math.min(1, Math.abs(p.vx) * 1.4), rod: u > 0 ? smooth(0, 0.25, 1 - u) * (1 - smooth(0.85, 1, 1 - u)) : 0 }, out = smooth(0.1, 0.4, 1 - u);
      f.line = [p.x + p.face * (0.8 + 0.5 * out), 0.35 + 0.3 * Math.sin(out * 3.14)];
      art.fisher(c, f); if (u > 0) art.fish(c, { x: f.line[0], y: f.line[1] - 0.1, turn: 0.3, face: -p.face, size: 0.45, swim: time * 9 });
    } else if (id === 'fish') {
      art.fish(c, { x: p.x, y: p.y, turn: THREE.MathUtils.clamp(p.vy * 0.5, -1.1, 1.1) * p.face, face: p.face, size: 0.95, swim: time * (3 + 7 * Math.hypot(p.vx, p.vy)), glow: 0.4 });
    } else if (id === 'crane') art.crane(c, { x: p.x, y: p.y, face: p.face, flap: time * (2.4 + 3 * Math.max(0, p.vy) + 4 * u), size: 1 + 0.12 * Math.sin(Math.PI * u) });
    else art.dragon(c, this.chain, smooth(0, 0.2, u) * (1 - smooth(0.85, 1, u)), time);
    art.sea(c, 0.5, 0.05, time, true);
  }

  private scene(c: CanvasRenderingContext2D, t: number, time: number): void {
    const night = smooth(47, 51, t) * (1 - 0.25 * smooth(74, 78, t)), rough = smooth(49, 52, t) * (1 - smooth(66, 74, t)), bob = (0.02 + 0.13 * rough) * Math.sin(time * 1.9), roll = (0.04 + 0.2 * rough) * Math.sin(time * 1.6 + 1);
    // each picture comes up out of a blink of the lamp
    let blink = 1; for (const [m] of TALE) if (m > 0) blink *= 1 - 0.75 * Math.exp(-((t - m) ** 2) / 0.08);
    art.backdrop(c, night, blink * (rough > 0.5 && Math.sin(time * 1.3) > 0.985 ? 1.3 : 1));
    const calm = smooth(74, 77, t);
    if (calm) art.moon(c, 0.35, 1.36, 0.36, calm);
    art.hills(c, night);
    const drift = 0.05 * t;
    if (rough > 0.05) for (let k = 0; k < 5; k++) art.cloud(c, ((k * 0.85 + time * 0.12) % 4.2) - 2.1, 1.58 + 0.12 * Math.sin(k * 2.3), 1.1, `rgba(44,34,60,${0.8 * rough})`);
    else { art.cloud(c, -1.2 + (drift % 1) * 0.3, 1.62, 0.8, 'rgba(176,34,22,0.5)'); art.cloud(c, 1.1 - (drift % 1) * 0.2, 1.7, 0.65, 'rgba(24,104,78,0.45)'); }
    if (rough > 0.3) { c.strokeStyle = `rgba(40,30,60,${0.4 * rough})`; c.lineWidth = 0.007; c.beginPath(); for (let k = 0; k < 46; k++) { const x = ((k * 0.37 + time * 0.9) % 3.8) - 1.9, y = 2 - ((k * 0.53 + time * 2.6) % 1.7); c.moveTo(x, y); c.lineTo(x - 0.05, y - 0.15); } c.stroke(); }
    const land = smooth(62, 73, t);
    if (land) { const x = 1.9 - 0.75 * land; c.beginPath(); c.moveTo(x - 0.55, 0.2); c.quadraticCurveTo(x, 0.68, x + 1, 0.72); c.lineTo(x + 1, 0); c.lineTo(x - 0.55, 0); c.closePath(); c.fillStyle = 'rgba(150,92,44,0.85)'; c.fill(); art.palm(c, x + 0.25, 0.62, 0.95, time); }
    if (t < 6) {
      const u = smooth(0.4, 2.2, t) * (1 - smooth(5.2, 6, t));
      art.sea(c, 0.4, 0, time, true);
      art.crane(c, { x: -1.5 + t * 0.32, y: 1.45 + 0.05 * Math.sin(time), face: 1, flap: time * 4, size: 0.7 }); art.crane(c, { x: -1.95 + t * 0.32, y: 1.25, face: 1, flap: time * 4 + 1, size: 0.55 });
      c.save(); c.globalAlpha = u; c.scale(1, -1); c.fillStyle = 'rgba(120,24,16,0.95)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 0.34px AtlasKai, "Kaiti SC", STKaiti, KaiTi, serif'; c.fillText('渔夫和大鱼', 0, -1.02); c.restore();
      return;
    }
    art.sea(c, 0.55, rough, time, false);
    // where the boat is, and what he does
    const x = t < 18 ? -2.6 + 2.15 * smooth(6, 17, t) : t < 61 ? -0.45 : -0.45 + 0.85 * smooth(62, 73, t), rowing = (t < 17 ? 1 : 0) * Math.sin(time * 3.2) + (t > 50 && t < 61 ? 0.7 * Math.sin(time * 6) : 0);
    const rod = smooth(18.6, 20, t) * (1 - smooth(40, 41.5, t)), up = smooth(22, 26, t), cut = smooth(41, 41.2, t);
    const f: art.Fisher = { x, y: 0.6 + bob + 0.12 * smooth(61, 64, t) * (1 - smooth(72, 75, t)), tilt: roll, face: 1, row: rowing, rod, wave: Math.max(smooth(42, 43, t) * (1 - smooth(47, 48.5, t)) * (0.7 + 0.3 * Math.sin(time * 7)), smooth(76, 77, t) * (0.6 + 0.3 * Math.sin(time * 3)) * (1 - smooth(86, 87, t))) };
    const [rx, ry] = art.rodTip(f), swing = 0.1 * Math.sin(time * 2.4);
    if (t > 19 && t < 41.2) f.line = [rx + 0.04 + swing * up, THREE.MathUtils.lerp(0.25, ry - 0.42, up)];
    art.fisher(c, f);
    if (t > 20 && t < 49) {
      const [hx, hy] = f.line ?? [rx, ry - 0.42], fall = smooth(41.2, 42.3, t), away = smooth(42.6, 48, t);
      const fx = hx + 0.03 + 0.28 * fall + 1.6 * away, fy = THREE.MathUtils.lerp(hy - 0.3, 0.3, fall) + 0.28 * Math.sin(Math.PI * Math.min(1, away * 1.6)) * (away < 0.63 ? 1 : 0);
      art.fish(c, { x: cut ? fx : hx + 0.02, y: cut ? fy : hy - 0.3 * up, turn: cut ? 0.25 * (1 - away) : THREE.MathUtils.lerp(0.25, 1.35, up) + swing, face: 1, size: 0.82, swim: time * (t < 30 ? 12 : 5), glow: 0.6 + 0.4 * Math.sin(time * 3) });
    }
    if (t > 60 && t < 75) { const u = smooth(60, 62.5, t); art.fish(c, { x: x - 0.05 - 1.7 * (1 - u) + 1.2 * smooth(73, 75, t), y: 0.33 + bob * 0.8 - 0.3 * smooth(73, 75, t), turn: 0.05 * Math.sin(time * 2), face: 1, size: 1.35, swim: time * 7, glow: 1 }); }
    if (t > 76 && t < 87) { const u = ((t - 76) % 3.6) / 3.6; if (u < 0.62) { const q = u / 0.62; art.fish(c, { x: -1.15 + 1.5 * q, y: 0.25 + 1.15 * Math.sin(Math.PI * q), turn: 1.1 * Math.cos(Math.PI * q), face: 1, size: 0.72, swim: time * 9, glow: 0.8 }); } }
    art.sea(c, 0.55, rough, time, true);
    if (t > 87) { c.save(); c.globalAlpha = smooth(87.5, 89, t); c.scale(1, -1); c.fillStyle = 'rgba(120,24,16,0.95)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 0.5px AtlasKai, "Kaiti SC", STKaiti, KaiTi, serif'; c.fillText('完', -0.9, -1.3); c.restore(); }
  }
}
