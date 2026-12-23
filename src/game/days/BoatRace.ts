import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { seven } from '../../world/SevenDays';
import type { Offer } from '../Interact';
import { smooth } from '../play/kit';
import { INFO } from './almanac';
import { beside, DaySet, handsFree, type DayHost } from './set';

const PAINTS: { name: string; sub: string; color: number; hex: string }[] = [
  { name: '珊瑚红', sub: '船身圆，跑得稳', color: 0xd8432f, hex: '#d8432f' }, { name: '海湾蓝', sub: '和海一个颜色', color: 0x2f7fb0, hex: '#2f7fb0' }, { name: '柠檬黄', sub: '远远就能看见', color: 0xf0bd35, hex: '#f0bd35' },
  { name: '青竹绿', sub: '安安静静地漂', color: 0x4d9a58, hex: '#4d9a58' }, { name: '丁香紫', sub: '黄昏里最好看', color: 0x8f66b8, hex: '#8f66b8' }, { name: '贝壳白', sub: '帆和船都是白的', color: 0xf2ece0, hex: '#f2ece0' },
];
/** the course in the shallows, in metres of the place: two gates of flags, half a metre of water all the way */
const FROM = { u: -18, w: 31.2 }, TO = { u: 12, w: 38.2 }, LONG = Math.hypot(TO.u - FROM.u, TO.w - FROM.w), YAW = Math.atan2(TO.u - FROM.u, TO.w - FROM.w), LANES = [-1.65, -0.55, 0.55, 1.65], WIDE = 2.9, MINE = 1;
const RACK = { u: -6.4, w: 4.2, yaw: 0.35 }, SIZE = 1.25;
interface Boat { group: THREE.Group; /** metres run, metres aside, and their speeds */ s: number; o: number; v: number; vo: number; done: number; nerve: number; heel: number; back: number }
type Stage = 'idle' | 'held' | 'launch' | 'ready' | 'race' | 'over';
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), K = new THREE.Vector3();

/** 小帆船日: toy boats race through the shallows from one pair of chequered flags to the other. The player wades behind the own one and fans wind into its sail. */
export class BoatRace extends DaySet {
  private rack: THREE.Group[] = []; private boats: Boat[]; private fan: THREE.Group;
  private stage: Stage = 'idle'; private t = 0; private pick = 0; private swing = -1; private quiet = 6; private others = false; private place = 0;
  private down = new THREE.Vector3(); private far = 0;

  constructor(h: DayHost) {
    super(h, INFO.get('boats')!);
    const { ctx } = this, c = Math.cos(RACK.yaw), s = Math.sin(RACK.yaw);
    this.put('toyRack', RACK.u, RACK.w, RACK.yaw); this.solid(RACK.u, RACK.w, RACK.yaw, 0, 0, 1.2, 0.26, 1.7);
    for (let i = 0; i < 6; i++) {
      const x = i % 2 ? 0.62 : -0.62, y = [0.42, 0.98, 1.54][Math.floor(i / 2)], g = this.put('toyBoat', RACK.u + x * c, RACK.w - x * s, RACK.yaw + Math.PI / 2, 0, PAINTS[i].color);
      g.position.y = this.ground(RACK.u, RACK.w) + y; this.rack.push(g);
    }
    for (const [g, tint] of [[FROM, 0], [TO, 1]] as const) for (const side of [-1, 1]) {
      const u = g.u - Math.cos(YAW) * WIDE * side, w = g.w + Math.sin(YAW) * WIDE * side, flag = this.put('raceFlag', u, w, YAW + (side > 0 ? Math.PI : 0) + 0.2 * tint);
      flag.position.y = 0; this.solid(u, w, 0, 0, 0, 0.08, 0.08, 4);
    }
    this.boats = LANES.map((o, i) => {
      const group = ctx.models.spawn('toyBoat', PAINTS[[0, 0, 2, 4][i]].color); group.scale.setScalar(SIZE); this.group.add(group);
      return { group, s: 0, o, v: 0, vo: 0, done: -1, nerve: i * 1.9, heel: 0, back: 0 };
    });
    this.boats[MINE].group.visible = false;
    this.fan = ctx.models.spawn('dayFan'); this.fan.visible = false; ctx.group.add(this.fan);
    this.spot('rack', RACK.u + 0.4, RACK.w - 1.3, 0.35); this.spot('rack2', RACK.u - 1.1, RACK.w - 1.6, 0.7); this.spot('shore0', -13.5, 15.2, 0.1); this.spot('shore1', -4.5, 17.2, 0.2); this.spot('shore2', 4.6, 19.2, 0.3); this.spot('shore3', -9.2, 16.0, -0.1);
  }

  private on(s: number, o: number): [number, number] { return seven(FROM.u + Math.sin(YAW) * s - Math.cos(YAW) * o, FROM.w + Math.cos(YAW) * s + Math.sin(YAW) * o); }
  override get busy(): boolean { return this.stage === 'launch'; }
  override get carrying(): boolean { return this.stage !== 'idle' && this.stage !== 'over'; }
  protected override leave(): void { this.home(); }

  /** The player's boat goes back to the rack. */
  private home(): void {
    if (this.stage === 'launch' && this.ctx.player.state === 'pose') this.ctx.player.endPose();
    this.stage = 'idle'; this.quiet = 14; this.fan.visible = false; this.swing = -1;
    this.boats[MINE].group.visible = false; this.rack.forEach((g) => { g.visible = true; });
  }

  // ---------------------------------------------------------------- what the player does
  override offer(player: Player): Offer | null {
    const p = player.pos, [x, z] = seven(RACK.u, RACK.w);
    if (this.stage === 'held') {
      const [sx, sz] = this.on(0, LANES[MINE]), d = Math.hypot(p.x - sx, p.z - sz);
      if (d < 5 && this.ctx.world.terrainAt(p.x, p.z) < -0.12) return { text: '把小帆船放下水', act: () => this.launch(player) };
    }
    if (Math.hypot(p.x - x, p.z - z) > 2.1 || Math.abs(p.y - this.ground(RACK.u, RACK.w)) > 1) return null;
    if (this.stage === 'idle') return { text: '挑一只小帆船去比赛', act: () => this.h.card.open('挑一只小帆船', '带到水边的格子旗下，放下水就开赛', PAINTS.map((e, i) => ({ icon: `<svg viewBox="0 0 40 40"><path d="M5 27h30l-6 8H11Z" fill="${e.hex}"/><path d="M19 5v20H8Z" fill="#fff6e4"/><path d="M22 9v16h9Z" fill="#fff6e4"/></svg>`, name: e.name, sub: e.sub, act: () => this.lift(i) }))) };
    if (this.stage === 'held' || this.stage === 'over') return { text: '把小帆船放回架子', act: () => this.home() };
    return null;
  }

  override overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.stage === 'ready') hint('准备……听到铃声就出发');
    if (this.stage !== 'race') return;
    if (this.far < 4.6 && this.boats[MINE].done < 0) { if (this.swing < 0 || this.swing > 0.42) offer('扇风', () => { this.swing = 0; }); hint(this.h.touch ? '跟在小船后面，点互动键扇风' : '跟在小船后面，按 E 扇风'); }
    else if (this.boats[MINE].done < 0) hint('跟上你的小帆船');
  }

  private lift(i: number): void {
    if (this.stage !== 'idle' || this.ctx.player.state !== 'ground') return;
    const b = this.boats[MINE];
    this.pick = i; this.stage = 'held'; this.t = 0; this.rack[i].visible = false; b.group.visible = true; this.ctx.models.tint(b.group, PAINTS[i].color, true);
    this.ctx.player.gesture('take', 0.7); this.ctx.audio.playAt('knock', this.ctx.player.pos.x, this.ctx.player.pos.y + 1, this.ctx.player.pos.z, 0.3, 2, 14, 1.5);
    this.ctx.notify(`带上${PAINTS[i].name}小帆船，去水边的第一对格子旗`);
  }

  private launch(player: Player): void {
    if (this.stage !== 'held' || player.state !== 'ground') return;
    this.stage = 'launch'; this.t = 0; this.down.copy(this.boats[MINE].group.position);
    const [x, z] = this.on(-1.15, LANES[MINE]);
    player.startPose('kneel', { x, z, yaw: YAW, lock: true }); this.ctx.face(YAW, 0.2);
    this.others = false; this.place = 0; for (const b of this.boats) { b.s = 0; b.v = b.vo = b.back = 0; b.done = -1; }
  }

  update(dt: number, time: number, _input: Input | null): void {
    if (!this.up) return;
    const pl = this.ctx.player, ch = pl.character, mine = this.boats[MINE];
    this.t += dt;
    if (this.stage === 'held') {
      if (this.t > 1.2 && !handsFree(pl)) { this.home(); return; }
      const h = ch.height, fp = ch.headless, at = fp ? -0.4 : 0, m = beside(mine.group.position, pl.pos, pl.yaw, at, h * (fp ? 0.44 : 0.54) + 0.01 * Math.sin(time * 6) * Math.min(1, Math.hypot(pl.vel.x, pl.vel.z)), fp ? 0.52 : 0.42), w = smooth(0.1, 0.5, this.t);
      mine.group.rotation.set(0, pl.yaw + Math.PI / 2, 0);
      for (const s of [1, -1] as const) ch.reach(s > 0 ? 'L' : 'R', beside(B, pl.pos, pl.yaw, at + s * 0.2, m.y - pl.pos.y - 0.03, (fp ? 0.52 : 0.42) - 0.03), { palm: true, weight: w });
    } else if (this.stage === 'launch') {
      if (pl.state !== 'pose') { this.home(); return; }
      const u = smooth(0.1, 1.0, this.t), [x, z] = this.on(0, LANES[MINE]), g = mine.group;
      g.position.lerpVectors(this.down, A.set(x, this.ctx.world.waterAt(x, z, time) + 0.01, z), u); g.rotation.set(0, THREE.MathUtils.lerp(YAW + Math.PI / 2, YAW, u), 0);
      for (const s of [1, -1] as const) ch.reach(s > 0 ? 'L' : 'R', B.set(g.position.x + Math.cos(YAW) * s * 0.17 - Math.sin(YAW) * 0.22, g.position.y + 0.08, g.position.z - Math.sin(YAW) * s * 0.17 - Math.cos(YAW) * 0.22), { palm: true, weight: smooth(0, 0.2, this.t) * (1 - smooth(1.15, 1.5, this.t)) });
      if (this.t > 1.6) { pl.endPose(); this.stage = 'ready'; this.t = 0; ch.grip(this.fan, 'handR'); this.fan.visible = true; this.ctx.audio.playAt('splash_small', x, 0.1, z, 0.4, 3, 24); }
    } else if (this.stage === 'ready') {
      for (const m of [0.6, 1.5, 2.4]) if (this.t - dt < m && this.t >= m) { const [x, z] = this.on(0, WIDE); this.ctx.synth.ding(x, 1.5, z, m > 2 ? 1.6 : 1, m > 2 ? 1 : 0.6); }
      if (this.t > 2.4) { this.stage = 'race'; this.t = 0; this.ctx.notify('出发！'); }
    } else if (this.stage === 'race' || this.stage === 'over') {
      if (this.stage === 'over' && (this.t > 45 || this.off > 90)) this.home();
      if (this.stage === 'race' && (this.far > 40 || this.t > 180)) { this.home(); this.ctx.notify('小帆船先收回架子上了'); }
    } else if (!this.others) {
      // nobody plays: the residents race by themselves now and then
      if ((this.quiet -= dt) < 0 && this.h.guests().length > 1) { this.others = true; this.place = 0; for (const b of this.boats) { b.s = Math.max(0, b.s); b.done = -1; b.back = 0; } }
    } else if (this.boats.every((b, i) => i === MINE || b.done >= 0)) { this.others = false; this.quiet = 30; }
    this.sail(dt, time);
    this.blow(dt);
  }

  /** The boats: some wind of their own, gusts one after the other, waves that hold them up. */
  private sail(dt: number, time: number): void {
    const racing = this.stage === 'race' || this.stage === 'over', p = this.ctx.player.pos;
    this.boats.forEach((b, i) => {
      if (i === MINE && !racing && this.stage !== 'ready') return;
      const go = racing || (this.others && i !== MINE), gust = 0.5 + 0.5 * Math.sin(time * 0.7 + b.nerve) * Math.sin(time * 0.31 + b.nerve * 2);
      let want = go && b.done < 0 ? (i === MINE ? 0.5 + 0.2 * gust : 0.62 + 0.3 * gust + (racing ? 0.3 + THREE.MathUtils.clamp((this.boats[MINE].s - b.s) * 0.05, -0.12, 0.2) : 0)) : 0;
      if (go && b.done >= 0) want = b.s < LONG + 1.4 + (i % 2) * 0.7 ? 0.3 : 0;
      // back to the start, outside the flags, when the others have had their race
      if (!go && i !== MINE && b.s > 0.1) { b.back = Math.min(1, b.back + dt * 0.3); b.s = Math.max(0, b.s - dt * 0.75 * b.back); } else if (!go) b.back = Math.max(0, b.back - dt * 0.5);
      b.v += (want - b.v) * (1 - Math.exp(-dt * 0.8)); b.s += Math.max(0, b.v) * dt;
      b.vo += (LANES[i] - b.o) * 0.35 * dt; b.vo *= Math.exp(-dt * 0.9); b.o = THREE.MathUtils.clamp(b.o + b.vo * dt, -2.6, 2.6);
      if (go && b.done < 0 && b.s >= LONG) { b.done = this.place++; if (i === MINE) this.finish(b.done); else if (racing || this.off < 40) { const [x, z] = this.on(LONG, 0); this.ctx.synth.ding(x, 0.5, z, 1.3, 0.4); } }
      const [x, z] = this.on(b.s, b.o), w = this.ctx.world, y = w.waterAt(x, z, time), fore = w.waterAt(x + Math.sin(YAW) * 0.4, z + Math.cos(YAW) * 0.4, time);
      b.heel += (0.1 + 0.16 * gust * Math.min(1, b.v + 0.3) - b.heel) * (1 - Math.exp(-dt * 2));
      b.group.position.set(x, y + 0.02, z);
      b.group.rotation.set(-Math.atan2(fore - y, 0.4) * 0.6 + 0.03 * Math.sin(time * 2.6 + b.nerve), YAW - b.vo * 0.5 + (b.back > 0.02 && b.s > 0.1 ? Math.PI * b.back : 0) + 0.06 * Math.sin(time * 0.9 + b.nerve), b.heel * (b.back > 0.5 ? -1 : 1) + 0.05 * Math.sin(time * 1.9 + b.nerve), 'YXZ');
      if (i === MINE) this.far = Math.hypot(p.x - x, p.z - z);
    });
  }

  /** One stroke of the fan: from the right shoulder across the body, and the sail takes it. */
  private blow(dt: number): void {
    const pl = this.ctx.player, ch = pl.character, on = this.stage === 'race' || this.stage === 'ready';
    this.fan.visible = on && handsFree(pl);
    if (!this.fan.visible) { if (this.swing >= 0) this.swing = -1; return; }
    const b = this.boats[MINE], h = ch.height, fp = ch.headless;
    let u = 0;
    if (this.swing >= 0) {
      const was = this.swing; this.swing += dt; u = smooth(0, 0.16, this.swing) - smooth(0.16, 0.34, this.swing) * 2 + smooth(0.4, 0.62, this.swing);
      if (was < 0.24 && this.swing >= 0.24) {
        this.ctx.audio.playAt('whoosh', pl.pos.x, pl.pos.y + 1, pl.pos.z, 0.35, 2, 16, 1.5);
        // how well it is behind the boat decides where the push goes
        const [x, z] = this.on(b.s, b.o), dx = x - pl.pos.x, dz = z - pl.pos.z, d = Math.hypot(dx, dz) || 1, ahead = (dx * Math.sin(YAW) + dz * Math.cos(YAW)) / d, aside = (-dx * Math.cos(YAW) + dz * Math.sin(YAW)) / d, k = 1 - smooth(2.6, 4.8, d);
        b.v = Math.min(1.7, b.v + 0.38 * k * Math.max(-0.2, ahead)); b.vo += 0.45 * k * aside; b.heel += 0.12 * k;
      }
      if (this.swing > 0.64) this.swing = -1;
    }
    const f = A.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw));
    beside(B, pl.pos, pl.yaw, -0.26 + (u < 0 ? -0.2 * u : -0.08 * u), h * (0.6 + 0.09 * u), (fp ? 0.44 : 0.34) + -0.1 * u);
    D.copy(f).multiplyScalar(0.55 - 0.75 * u); D.y = 0.85 + 0.2 * u; D.normalize(); K.copy(f).addScaledVector(D, -f.dot(D)).normalize();
    if (!pl.busy) ch.reach('R', B, { stick: D, knuckles: K, idle: this.swing < 0 });
  }

  private finish(place: number): void {
    const b = this.boats[MINE], [x, z] = this.on(b.s, b.o), n = this.ctx.store.add('boatRaces');
    this.stage = 'over'; this.t = 0; this.ctx.player.gesture('cheer', 1.8);
    if (place === 0) this.ctx.store.add('boatWins');
    this.ctx.notify(place === 0 ? `${PAINTS[this.pick].name}小帆船第一个穿过格子旗！` : `${PAINTS[this.pick].name}小帆船第 ${place + 1} 个到，一路漂亮${n === 1 ? '，还想再来一次吗' : ''}`);
    for (const m of [0, 0.18, 0.36]) this.ctx.synth.later(m, () => this.ctx.synth.ding(x, 0.6, z, 1 + m * 1.4, 0.8));
    let k = 0; for (const g of this.h.guests()) if (k < 4 && !g.talking) { g.gesticulate(k++ % 2 ? '耶' : '跳'); }
  }
}
