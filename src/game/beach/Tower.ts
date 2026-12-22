import type * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { TowerSpot } from '../../world/Beaches';
import { smooth, type PlayCtx } from '../play/kit';
import { local, type BeachToy, type Near } from './kit';

const FLAGS = [
  { tint: 0x62c46c, name: '绿旗', say: '绿旗升起：风平浪静，放心下水' },
  { tint: 0xffcf3a, name: '黄旗', say: '黄旗升起：浪有点大，别游太远' },
  { tint: 0xf2523c, name: '红旗', say: '红旗升起：浪太急，先在岸上玩' },
];
const POLE: [number, number] = [-2.32, 1.3], MAST: [number, number] = [-1.82, 2.22];

/** The lifeguard's tower: slide down the pole, change the flag, blow the whistle. (Its stairs, cabin and seats are plain scenery.) */
export class Tower implements BeachToy {
  private flag: THREE.Group;
  private which = 0; private hoist = 1; private next = -1;
  private slide = -1; private v = 0; private y = 0;
  private blown = -9;

  constructor(private ctx: PlayCtx, private spot: TowerSpot) {
    this.flag = ctx.models.spawn('towerFlag', FLAGS[0].tint);
    ctx.group.add(this.flag);
    this.place();
  }

  get ride(): string { return this.slide >= 0 ? 'pole' : ''; }

  private place(): void {
    const s = this.spot, [x, z] = local(s.x, s.z, s.yaw, MAST[0], MAST[1]);
    this.flag.position.set(x, s.deck + 1.2 + 2.05 * this.hoist, z); this.flag.rotation.y = s.yaw - 0.64;
  }

  near(player: Player, time: number): Near | null {
    const s = this.spot, p = player.pos;
    if (this.slide >= 0 || Math.abs(p.y - s.deck) > 0.5 || Math.hypot(p.x - s.x, p.z - s.z) > 4) return null;
    const to = (l: [number, number]) => { const [x, z] = local(s.x, s.z, s.yaw, l[0], l[1]); return { x, z, d: Math.hypot(x - p.x, z - p.z) }; };
    const pole = to(POLE), mast = to(MAST), rail = to([0.1, 2.25]);
    const all: Near[] = [];
    if (pole.d < 1.05) all.push({ d: pole.d, text: '顺着滑杆滑下去', act: () => this.begin(player, pole.x, pole.z) });
    if (mast.d < 0.95 && this.next < 0) all.push({ d: mast.d, text: `换成${FLAGS[(this.which + 1) % FLAGS.length].name}`, act: () => { player.startPose('climb', { yaw: Math.atan2(mast.x - p.x, mast.z - p.z), duration: 1.9 }); this.next = (this.which + 1) % FLAGS.length; } });
    if (rail.d < 0.85 && time - this.blown > 1.4) all.push({ d: rail.d, text: '吹哨子', act: () => { this.blown = time; player.startPose('eat', { yaw: s.yaw, duration: 1.1 }); this.ctx.synth.pea(p.x, p.y + 1.5, p.z); } });
    return all.sort((a, b) => a.d - b.d)[0] ?? null;
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { if (this.slide >= 0) hint('抱紧滑杆 · 空格 松手跳开'); }

  private begin(player: Player, px: number, pz: number): void {
    const s = this.spot, [ox, oz] = local(0, 0, s.yaw, -1, 0);            // away from the deck
    this.slide = 0; this.v = 0; this.y = s.deck;
    player.startPose('climb', { x: px + ox * 0.3, z: pz + oz * 0.3, y: s.deck, yaw: Math.atan2(-ox, -oz), lock: true });
    if (player.state !== 'pose') this.slide = -1;
    else this.ctx.audio.playAt('whoosh', px, s.deck, pz, 0.5, 4, 40);
  }

  update(dt: number, _time: number, input: Input | null): void {
    const s = this.spot, pl = this.ctx.player;
    if (this.next >= 0) {
      // down with the old one, up with the new
      const before = this.hoist;
      this.hoist = this.which === this.next ? Math.min(1, this.hoist + dt * 1.05) : Math.max(0, this.hoist - dt * 1.5);
      if (Math.floor(before * 6) !== Math.floor(this.hoist * 6)) this.ctx.synth.creak(this.flag.position.x, this.flag.position.y, this.flag.position.z, 1.8, 0.4);
      if (this.hoist === 0) { this.which = this.next; this.ctx.models.tint(this.flag, FLAGS[this.which].tint, true); }
      if (this.hoist === 1 && this.which === this.next) { this.next = -1; this.ctx.notify(FLAGS[this.which].say); }
      this.place();
    }
    if (this.slide < 0) return;
    if (pl.state !== 'pose' || !pl.poseLock) { this.slide = -1; return; }
    this.slide += dt;
    const [ox, oz] = local(0, 0, s.yaw, -1, 0);
    if (input?.hit('Space')) { this.slide = -1; pl.launch(ox * 2.2, 2, oz * 2.2); return; }
    const foot = this.ctx.world.terrainAt(pl.pos.x, pl.pos.z) + 0.05, left = this.y - foot;
    this.v = Math.min(4.6, this.v + 7 * dt) * (0.35 + 0.65 * smooth(0, 0.9, left));          // a firm grip just above the sand
    this.y = Math.max(foot, this.y - Math.max(0.6, this.v) * dt);
    pl.pos.y = this.y; pl.character.root.position.y = this.y;
    if (this.y > foot + 0.001) return;
    this.slide = -1;
    pl.endPose(pl.pos.x + ox * 0.15, pl.pos.z + oz * 0.15);
    this.ctx.audio.playAt('step_sand', pl.pos.x, pl.pos.y, pl.pos.z, 1, 4, 30);
  }
}
