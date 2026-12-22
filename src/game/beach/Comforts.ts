import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Spot } from '../../world/Beaches';
import { smooth, type PlayCtx } from '../play/kit';
import { bar, TUNES } from './tunes';
import { Flock, local, pose, type BeachToy, type Near } from './kit';

const M = new THREE.Matrix4(), H = new THREE.Matrix4(), L = new THREE.Matrix4(), T = new THREE.Vector3();
const FL = new THREE.Vector3(), FR = new THREE.Vector3(), KNEE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** Cool boxes: the lid goes up, a hand goes in, and out comes something cold. */
export class Coolers implements BeachToy {
  private lids: Flock;
  private on = -1;
  private t = 0;
  private poured = false;
  /** set by the game: drink something (the same drinking as at the beach bar) */
  onDrink: () => boolean = () => false;

  constructor(private ctx: PlayCtx, private spots: (Spot & { tint: number })[]) {
    this.lids = new Flock(ctx, 'coolerLid', spots, (i) => spots[i].tint, 110, 2);
    spots.forEach((_, i) => this.lid(i, 0));
  }

  private lid(i: number, open: number): void {
    const s = this.spots[i];
    pose(M, s.x, s.y, s.z, s.yaw).multiply(H.makeTranslation(0, 0.36, -0.2)).multiply(L.makeRotationX(-1.85 * open));
    this.lids.set(i, M);
  }

  near(player: Player): Near | null {
    if (this.on >= 0) return null;
    const p = player.pos;
    let best = -1, bd = 1.35;
    this.spots.forEach((s, i) => { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < bd && Math.abs(p.y - s.y) < 1) { bd = d; best = i; } });
    if (best < 0) return null;
    const s = this.spots[best];
    return {
      d: bd, text: '拿一杯冰椰汁', at: null, act: () => {
        this.on = best; this.t = 0; this.poured = false;
        player.yaw = Math.atan2(s.x - p.x, s.z - p.z);
        player.vel.set(0, 0, 0);
        player.gesture('idle', 1.05);
        this.ctx.audio.playAt('knock', s.x, s.y + 0.4, s.z, 0.4, 3, 25);
      },
    };
  }

  update(dt: number): void {
    this.lids.cull(this.ctx.camera.position);
    if (this.on < 0) return;
    const s = this.spots[this.on], pl = this.ctx.player;
    this.t += dt;
    if (this.t > 0.55 && this.t - dt <= 0.55) this.ctx.audio.playAt('ice', s.x, s.y + 0.3, s.z, 0.6, 3, 25);      // ice
    if (this.t < 1.1 && pl.busy) {      // a hand goes in among the bottles
      const deep = smooth(0.25, 0.55, this.t) * (1 - smooth(0.75, 1.05, this.t));
      const w = smooth(0.05, 0.4, this.t) * (1 - smooth(0.75, 1.05, this.t)), who = pl.character, root = who.root;
      // down on bent knees: the body leans and the hips go back, while the feet stay where they stand
      const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
      who.ankle('L', FL); who.ankle('R', FR);
      root.rotation.x = 0.8 * w;
      root.position.x -= fx * 0.7 * w; root.position.z -= fz * 0.7 * w;
      root.updateMatrixWorld(true);
      who.reachFoot('L', FL, T.set(fx + fz * 0.2, 0, fz - fx * 0.2), UP, w, KNEE.set(fx, 0.2, fz));
      who.reachFoot('R', FR, T.set(fx - fz * 0.2, 0, fz + fx * 0.2), UP, w, KNEE);
      pl.character.reach('R', T.set(s.x, s.y + 0.6 - 0.24 * deep, s.z), { weight: w });
      pl.character.reach('L', T.set(s.x + Math.cos(pl.yaw) * 0.24, s.y + 0.5, s.z - Math.sin(pl.yaw) * 0.24), { palm: true, weight: w * 0.9 });
    }
    if (!this.poured && this.t > 1.08 && !pl.busy) { this.poured = true; if (pl.state === 'ground') this.onDrink(); }
    this.lid(this.on, smooth(0, 0.35, this.t) * (1 - smooth(1.5, 1.85, this.t)));
    if (this.t > 1.86) { this.lid(this.on, 0); this.ctx.audio.playAt('knock', s.x, s.y + 0.4, s.z, 0.35, 3, 25); this.on = -1; }
  }
}

const DROPS = 130;

/** The showers by the huts: pull the chain, stand under the rose, wash off the salt. */
export class Showers implements BeachToy {
  private drops: THREE.InstancedMesh[];
  private on = -1;
  private left = 0;
  private beat = 0;
  private under = 0;

  constructor(private ctx: PlayCtx, private spots: Spot[]) {
    this.drops = ctx.models.spawnMany('waterDrop', DROPS);
    for (const m of this.drops) { m.castShadow = false; m.visible = false; ctx.group.add(m); }
  }

  near(player: Player): Near | null {
    const p = player.pos;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i], [cx, cz] = local(s.x, s.z, s.yaw, 0.1, 0.5), [rx, rz] = local(s.x, s.z, s.yaw, 0.1, 0.2), d = Math.hypot(cx - p.x, cz - p.z);
      if (d > 1.2 || Math.abs(p.y - s.y) > 1) continue;
      const running = this.on === i;
      return {
        d, text: running ? '关水' : '拉绳冲个澡', at: { x: rx, y: s.y + 1.5, z: rz }, knob: true, act: () => {
          player.gesture('interact', 0.8);
          this.ctx.synth.creak(s.x, s.y + 1.6, s.z, 2, 0.5);
          if (running) this.left = 0; else { this.on = i; this.left = 14; this.under = 0; this.beat = 0; }
        },
      };
    }
    return null;
  }

  update(dt: number, time: number): void {
    if (this.on < 0) return;
    const s = this.spots[this.on], p = this.ctx.player.pos, [rx, rz] = local(s.x, s.z, s.yaw, 0, 0.42);
    this.left -= dt; this.beat -= dt;
    if (this.left <= 0) { this.on = -1; for (const m of this.drops) m.visible = false; return; }
    if (this.beat <= 0) { this.beat = 0.45; this.ctx.synth.patter(rx, s.y + 0.4, rz); }
    const beneath = Math.hypot(p.x - rx, p.z - rz) < 0.55;
    if (beneath) { this.under += dt; if (this.under > 3 && this.under - dt <= 3) this.ctx.notify('海盐和沙子都冲干净了，真舒服'); }
    const thin = Math.min(1, this.left / 0.8);          // the last drops when the water is turned off
    for (let i = 0; i < DROPS; i++) {
      const a = i * 4.7430, r = 0.14 * Math.sqrt((i + 0.5) / DROPS), t = ((time * 1.75 + i * 0.5698) % 1) * 0.62;
      const fall = 1.1 * t + 4.9 * t * t, y = s.y + 2.17 - fall, wide = 1 + t * 1.3;
      let x = rx + Math.cos(a) * r * wide, z = rz + Math.sin(a) * r * wide;
      const under = p.y + 1.72 - y;
      if (beneath && under > 0) {      // what lands on somebody bounces off their head and shoulders and falls round them
        const out = 0.1 + 0.3 * Math.sqrt(Math.min(1, under / 0.5)) + 0.06 * Math.sin(i * 5.1);
        x = p.x + Math.cos(a) * out; z = p.z + Math.sin(a) * out;
      }
      const show = i / DROPS < thin && y > s.y + 0.05;
      if (show) pose(M, x, y, z, 0, 0, 0, 1.8, 1.4 + t * 2.8, 1.8); else M.makeScale(0, 0, 0);
      for (const m of this.drops) m.setMatrixAt(i, M);
    }
    for (const m of this.drops) { m.visible = true; m.instanceMatrix.needsUpdate = true; }
  }
}

/** Portable radios: three tunes and off. */
export class Radios implements BeachToy {
  private sets: Flock;
  private top: number;
  private on = -1;
  private tune = 0;
  private barNo = 0;
  private next = 0;
  private said = false;

  constructor(private ctx: PlayCtx, private spots: Spot[]) {
    this.top = ctx.models.top('crateStack') * 0.62;
    this.sets = new Flock(ctx, 'beachRadio', spots, undefined, 90, 2);
    spots.forEach((_, i) => this.draw(i, 1));
  }

  private draw(i: number, k: number): void { const s = this.spots[i]; this.sets.set(i, pose(M, s.x, s.y + this.top, s.z, s.yaw + 0.25, 0, 0, 1.15, 1.15 * k, 1.15)); }

  near(player: Player): Near | null {
    const p = player.pos;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i], d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d > 1.5 || Math.abs(p.y - s.y) > 1) continue;
      const mine = this.on === i, last = mine && this.tune === TUNES.length - 1;
      return {
        d: d * 0.6, text: !mine ? '打开收音机' : last ? '关掉收音机' : '换一首曲子', at: { x: s.x, y: s.y + this.top + 0.12, z: s.z }, act: () => {
          player.gesture('interact', 0.7);
          this.ctx.audio.playAt('switch', s.x, s.y + 0.8, s.z, 0.7, 3, 25);
          if (last) { this.on = -1; this.draw(i, 1); return; }
          if (mine) this.tune++; else { if (this.on >= 0) this.draw(this.on, 1); this.on = i; this.tune = 0; }
          this.barNo = 0; this.next = 0.25;
          this.ctx.notify(`正在播放：${TUNES[this.tune].name}${this.said ? '' : ' · 按 B 跟着跳舞'}`); this.said = true;
        },
      };
    }
    return null;
  }

  update(dt: number, time: number): void {
    this.sets.cull(this.ctx.camera.position);
    if (this.on < 0) return;
    const s = this.spots[this.on], tune = TUNES[this.tune], cam = this.ctx.camera.position;
    const beat = (time * tune.bpm / 60) % 1;
    this.draw(this.on, 1 + 0.03 * Math.max(0, 1 - beat * 3));      // it jumps a little on the beat
    this.next -= dt;
    if (this.next > 0) return;
    const { notes, seconds } = bar(tune, this.barNo++);
    this.next = Math.max(0, this.next + seconds);
    if (Math.hypot(cam.x - s.x, cam.z - s.z) < 55) this.ctx.synth.phrase(s.x, s.y + 0.8, s.z, notes, 0.8);
  }
}
