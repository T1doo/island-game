import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { G } from '../../render/globals';
import { seven } from '../../world/SevenDays';
import type { Offer } from '../Interact';
import { mulberry, smooth } from '../play/kit';
import { Walkup } from '../play/walkup';
import { WishPanel } from './WishPanel';
import { INFO } from './almanac';
import { beside, DaySet, type DayHost } from './set';

const COUNT = 72, LIFE = 210, TABLES: [number, number][] = [[-3.4, -3.6], [3.4, -3.6]];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), H = new THREE.Vector3(), GONE = new THREE.Matrix4().makeScale(0, 0, 0), TINT = new THREE.Color();
/** where the residents let theirs go, besides from their own hands */
const SHORE: [number, number][] = [[-9, 7.5], [-4.6, 9.4], [0.4, 10.2], [5, 9.6], [9.4, 7.8]];

interface Light { x: number; y: number; z: number; age: number; seed: number; rise: number; heat: number; mine: boolean }
/** what the player is doing: writing, lighting the wick, carrying it about, letting go */
type Stage = 'none' | 'walk' | 'light' | 'carry' | 'release';

/** 放灯夜: write a line on a paper lantern, light the wick, hold it up in both hands and let it fly out over the bay with all the others. */
export class SkyLanterns extends DaySet {
  private mesh: THREE.InstancedMesh; private lights: Light[] = [];
  private rnd = mulberry(715);
  /** the player's own, with the words on it */
  private own = new THREE.Group(); private body: THREE.Mesh; private words: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture };
  private flown: { x: number; y: number; z: number; age: number } | null = null;
  private stage: Stage = 'none'; private t = 0; private wish = ''; private table = 0;
  private walk: Walkup; private panel: WishPanel; private next = 4; private glow = 0;

  constructor(h: DayHost) {
    super(h, INFO.get('lanterns')!);
    const { ctx } = this;
    for (const [u, w] of TABLES) { this.put('lanternTable', u, w, Math.PI); this.solid(u, w, 0, 0, 0, 1.3, 0.36, 0.56); }
    TABLES.forEach(([u, w], i) => this.spot(`desk${i}`, u + 0.7, w - 0.75, 0));
    // on the sand before the water, looking out
    [[-10.5, 5.6], [-7.6, 7], [-5.7, 6.2], [-2.6, 7.8], [2.4, 7.9], [5.6, 6.3], [7.6, 7.1], [10.6, 5.4]].forEach(([u, w], i) => this.spot(`lamp${i}`, u, w, u * -0.03));
    this.mesh = ctx.models.spawnMany('skyLantern', COUNT)[0];
    this.mesh.castShadow = false;
    // flying lanterns are seen from the whole bay: they do not go with the tables when those are put away in the morning
    ctx.group.add(this.mesh);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.wrapS = THREE.RepeatWrapping;
    this.words = { cv, tex };
    const prof = [[0.235, 0], [0.285, 0.14], [0.335, 0.34], [0.35, 0.55], [0.315, 0.75], [0.21, 0.88], [0.001, 0.94]].map(([r, y]) => new THREE.Vector2(r, y));
    this.body = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    this.own.add(this.body); this.own.visible = false;
    ctx.group.add(this.own);
    this.panel = new WishPanel(h.touch);
    this.panel.onOpen = h.freeMouse; this.panel.onClose = h.takeMouse;
    this.panel.onDone = (text) => this.written(text);
    this.draw('平安');
    this.place(0);
  }

  protected override get lampName(): string { return 'table'; }
  override get busy(): boolean { return this.stage === 'walk' || this.stage === 'light' || this.stage === 'release' || this.panel.isOpen; }
  override get carrying(): boolean { return this.stage === 'carry'; }
  override get lingers(): boolean { return this.lights.length > 0 || this.flown !== null; }
  override get open(): boolean { return this.panel.isOpen; }
  protected override leave(): void { if (this.stage !== 'none') { if (this.ctx.player.state === 'pose') this.ctx.player.endPose(); this.stage = 'none'; this.own.visible = !!this.flown; } this.panel.close(); }

  // ---------------------------------------------------------------- what the player does
  override offer(player: Player): Offer | null {
    if (this.busy) return null;
    const p = player.pos;
    if (this.stage === 'carry') return { text: '松手，放飞孔明灯', hint: '走到开阔的地方再放，更好看', at: null, act: () => { this.stage = 'release'; this.t = 0; player.startPose('idle', { y: p.y, lock: true }); this.ctx.face(player.yaw, -0.12); } };
    for (let i = 0; i < TABLES.length; i++) {
      const [x, z] = seven(...TABLES[i]);
      if (Math.abs(p.x - x) < 1.7 && p.z < z + 0.9 && p.z > z - 1.7 && Math.abs(p.y - this.ground(...TABLES[i])) < 1) return { text: '写一盏孔明灯', act: () => this.begin(i) };
    }
    return null;
  }

  private begin(i: number): void {
    if (this.ctx.player.state !== 'ground') return;
    const [x, z] = seven(TABLES[i][0] - 0.42, TABLES[i][1] - 0.72);
    this.table = i; this.stage = 'walk';
    this.ctx.face(0, 0.1);
    this.walk.start({ x, z, yaw: 0 }, () => { this.ctx.player.poseSwap('brush'); this.panel.open(); });
  }

  /** Back from the panel: no words, no lantern. */
  private written(text: string | null): void {
    const p = this.ctx.player;
    if (!text) { this.stage = 'none'; p.endPose(); return; }
    this.wish = text; this.draw(text); this.flown = null;
    this.stage = 'light'; this.t = 0; this.glow = 0; this.own.visible = true;
    p.poseSwap('idle');
  }

  private draw(text: string): void {
    const { cv, tex } = this.words, c = cv.getContext('2d')!, g = c.createLinearGradient(0, 512, 0, 0);
    g.addColorStop(0, '#ffdf94'); g.addColorStop(0.35, '#ffb14e'); g.addColorStop(0.8, '#e0692c'); g.addColorStop(1, '#a83a18');
    c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
    c.strokeStyle = 'rgba(120,50,20,0.28)'; c.lineWidth = 3;
    for (let k = 0; k < 14; k++) { c.beginPath(); c.moveTo(k * 1024 / 14, 0); c.lineTo(k * 1024 / 14, 512); c.stroke(); }
    // written twice, so that one side always shows it; two characters over each other at a time, as on a real one
    const chars = [...text], cols = Math.ceil(chars.length / 3), size = chars.length < 3 ? 124 : chars.length < 7 ? 96 : 76;
    c.fillStyle = '#2a1512'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${size}px AtlasKai, "Kaiti SC", STKaiti, KaiTi, serif`;
    const per = Math.ceil(chars.length / cols);
    for (const mid of [256, 768]) chars.forEach((ch, i) => { const col = Math.floor(i / per), row = i % per; c.fillText(ch, mid + ((cols - 1) / 2 - col) * size * 1.08, 300 + (row - (Math.min(per, chars.length) - 1) / 2) * size * 1.04); });
    tex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the sky full of them
  private send(x: number, y: number, z: number, mine = false): void {
    if (this.lights.length >= COUNT) this.lights.shift();
    this.lights.push({ x, y, z, age: 0, seed: this.rnd() * 60, rise: 0.62 + this.rnd() * 0.34, heat: 0.82 + this.rnd() * 0.36, mine });
  }

  /** How it goes up: slowly out of the hands, then with the warm air and the wind out over the water. */
  private fly(l: { x: number; y: number; z: number; age: number }, dt: number, time: number, seed: number, rise: number): void {
    l.age += dt;
    const up = rise * smooth(0, 3.5, l.age) * (1 - 0.72 * smooth(40, 170, l.age)), w = G.uWind.value, out = smooth(4, 26, l.y);
    l.y += up * dt;
    l.x += ((0.16 + 0.42 * out) * (w.x * 0.8) + 0.1 * Math.sin(time * 0.31 + seed)) * dt;
    l.z += ((0.16 + 0.42 * out) * (w.z * 0.5 + 0.8) + 0.1 * Math.cos(time * 0.27 + seed * 2)) * dt;
  }

  private place(time: number): void {
    for (let i = 0; i < COUNT; i++) {
      const l = this.lights[i];
      if (!l) { this.mesh.setMatrixAt(i, GONE); continue; }
      const k = Math.min(1, l.age * 1.4) * (1 - smooth(LIFE - 24, LIFE, l.age)) * 1.12, flick = 0.94 + 0.06 * Math.sin(time * 7 + l.seed * 3) + 0.04 * Math.sin(time * 17 + l.seed);
      M.compose(P.set(l.x, l.y, l.z), Q.setFromEuler(E.set(0.07 * Math.sin(time * 0.8 + l.seed), l.seed, 0.07 * Math.cos(time * 0.7 + l.seed))), S.setScalar(k));
      this.mesh.setMatrixAt(i, M);
      this.mesh.setColorAt(i, TINT.setRGB(1, 0.94, 0.86).multiplyScalar(l.heat * flick));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, time: number, _input: Input | null): void {
    const h = this.late, evening = this.up && h >= 18.9 && h < 23.5;
    if (this.up) this.lamps(h > 17.5 || h < 6);
    // the others send theirs up: thickest between half past seven and half past eight, a few later on
    if (evening && (this.next -= dt) <= 0) {
      const many = smooth(18.9, 19.5, h) * (1 - 0.75 * smooth(20.4, 20.9, h));
      this.next = 1.2 + 9 * (1 - many) + this.rnd() * 3;
      const who = this.h.guests().find((n) => n.mode === 'stay' && !n.talking && !this.lights.some((l) => l.age < 8 && Math.hypot(l.x - n.pos.x, l.z - n.pos.z) < 2));
      if (who && this.rnd() < 0.6) { beside(P, who.pos, who.yaw, 0, 1.45, 0.45); who.gesticulate('跳'); }
      else { const [u, w] = SHORE[Math.floor(this.rnd() * SHORE.length)], [x, z] = seven(u + (this.rnd() - 0.5) * 3, w + (this.rnd() - 0.5) * 1.5); P.set(x, this.ctx.world.terrainAt(x, z) + 1.5, z); }
      this.send(P.x, P.y, P.z);
    }
    for (let i = this.lights.length - 1; i >= 0; i--) { const l = this.lights[i]; this.fly(l, dt, time, l.seed, l.rise); if (l.age > LIFE) this.lights.splice(i, 1); }
    this.mesh.visible = this.lights.length > 0;
    if (this.mesh.visible) this.place(time);
    this.hands(dt, time);
  }

  private hands(dt: number, time: number): void {
    const pl = this.ctx.player, ch = pl.character, own = this.own;
    this.walk.update(dt); this.t += dt;
    const night = smooth(17.4, 19, this.late);
    (this.body.material as THREE.MeshBasicMaterial).color.setScalar((0.34 + this.glow * (0.7 + 0.5 * night)) * (1 + 0.05 * this.glow * Math.sin(time * 9)));
    if (this.flown) {
      const f = this.flown;
      this.fly(f, dt, time, 3, 0.7);
      own.position.set(f.x, f.y, f.z); own.rotation.set(0.05 * Math.sin(time), own.rotation.y + dt * 0.06, 0.05 * Math.cos(time * 0.9));
      if (f.age > 120) { this.flown = null; own.visible = false; this.send(f.x, f.y, f.z, true); this.lights[this.lights.length - 1].age = 100; }
      return;
    }
    if (this.stage === 'walk' && !this.walk.busy && pl.state !== 'pose' && !this.panel.isOpen) { this.stage = 'none'; return; }
    if (this.stage === 'none' || this.stage === 'walk') return;
    // both palms under the rim, the lantern in front of the chest; higher when it is let go
    const release = this.stage === 'release', lift = release ? smooth(0, 1.1, this.t) : 0, fp = ch.headless, eyes = fp ? 0.04 : 0, at = fp ? -0.36 * (1 - lift) : 0;      // to one side of one's own eyes, so that the way can be seen
    if (this.stage === 'light') {
      this.glow = smooth(0.9, 2.6, this.t);
      if (this.t > 0.7 && this.t - dt <= 0.7) this.ctx.audio.playAt('match', pl.pos.x, pl.pos.y + 1, pl.pos.z, 0.5, 2, 16);
      if (this.t > 2.8) { this.stage = 'carry'; pl.endPose(); this.ctx.notify('双手托好，走到海边再松手'); }
    }
    if (this.stage === 'carry' && (pl.state === 'swim' || pl.state === 'wall' || pl.state === 'tree' || pl.state === 'ride' || (pl.state === 'pose' && !pl.poseLock && pl.posed > 0.3))) { this.release(); return; }      // the hands are needed: up it goes
    const h = ch.height, x = beside(H, pl.pos, pl.yaw, at, h * ((fp ? 0.48 : 0.56) + 0.4 * lift), 0.46 + eyes + 0.06 * lift);
    own.position.copy(x); own.rotation.set(0.02 * Math.sin(time * 1.7), pl.yaw - Math.PI / 2, 0.02 * Math.cos(time * 1.3));
    const weight = this.stage === 'light' ? smooth(0.05, 0.6, this.t) : release ? 1 - smooth(1.35, 1.6, this.t) : 1;
    if (weight > 0) for (const s of [1, -1] as const) ch.reach(s > 0 ? 'L' : 'R', beside(P, pl.pos, pl.yaw, at + s * 0.225, h * ((fp ? 0.48 : 0.56) + 0.4 * lift) + 0.02, 0.44 + eyes + 0.06 * lift), { palm: true, weight });
    if (release && this.t > 1.3) this.release();
    if (release && this.t > 1.3 && pl.state === 'pose') { pl.poseSwap('wave'); }
  }

  private release(): void {
    const p = this.own.position, pl = this.ctx.player;
    this.flown = { x: p.x, y: p.y, z: p.z, age: 0 };
    this.stage = 'none';
    if (pl.state === 'pose' && pl.poseLock) { pl.endPose(); pl.gesture('wave', 1.6); }
    this.ctx.audio.playAt('rustle', p.x, p.y, p.z, 0.3, 3, 20);
    this.ctx.face(pl.yaw, -0.3);
    const n = this.ctx.store.add('skyLanterns');
    this.ctx.notify(n === 1 ? `「${this.wish}」飞起来了` : `「${this.wish}」飞起来了，这是你放的第 ${n} 盏灯`);
    let cheers = 0;
    for (const g of this.h.guests()) if (cheers < 3 && !g.talking) { g.gesticulate(cheers % 2 ? '心' : '跳'); cheers++; }
  }
}
