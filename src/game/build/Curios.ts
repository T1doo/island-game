import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { bar, type Tune } from '../beach/tunes';
import type { BuildCtx } from './Build';
import type { HouseView } from './HouseView';
import type { Item } from './Plan';

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
/** The records in the gramophone's cabinet, written for this game. */
const RECORDS: Tune[] = [
  {
    name: '老港口的灯', bpm: 84, root: 60, scale: MAJOR, style: 'night', chords: [[0, 4, 7, 11], [9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]],
    lead: ['4---5-4-', '2---..2.', '3-4-5-7-', '6-----..', '9---8-7-', '5---..5.', '3-5-4-1-', '0-----..'],
  },
  {
    name: '慢船', bpm: 96, root: 57, scale: MINOR, style: 'hula', chords: [[0, 3, 7], [5, 8, 12], [7, 10, 14], [0, 3, 7]],
    lead: ['7-8-9---', '7---5-4-', '6-7-8-6-', '7-----..', '9-8-7-5-', '3---4-5-', '4-6-8-6-', '7-----..'],
  },
  {
    name: '月牙湾的风', bpm: 100, root: 62, scale: MAJOR, style: 'reggae', chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],
    lead: ['7.9-8.7.', '5-7-9---', '8.6-4.6.', '7-----..', '4.5-7.9.', 'a-9-7---', '6.8-6.4.', '7-----..'],
  },
];
/** Same numbers as tools/blender/trade_items.py: the circle the runners roll on, and what turns in the globe and the gramophone. */
const ROCK_R = 1.25, GLOBE_Y = 0.75, GLOBE_TILT = 0.41;
const PLACES = ['手指停在一片蓝色中间，这里大概就是咱们的岛', '停在了北极，光看着就觉得凉快', '停在一条很长的海岸线上，罗伯说那里有卖糖画的', '停在赤道上，从这儿一直往东，能绕回原地', '停在南边的大洋里，那里的浪有房子那么高', '停在一座没有名字的小岛上，说不定也有人在转地球仪'];
const VASE = ['枝头的梅花开得正好', '瓶身上的牡丹，一笔一笔都是手画的', '凑近闻了闻，有一点淡淡的香'];
const SHIP = ['三根桅杆，十几面帆，连炮窗都没有落下', '底座的铜牌上刻着「一帆风顺」', '船舷上那道金线，是用一根头发粗的笔描的'];
const TEA = ['茶汤金黄，先苦后甜', '第二泡最香，慢慢喝', '茶宠也浇了一杯，它好像更亮了一点', '海风配热茶，刚刚好'];

const A = new THREE.Matrix4(), B = new THREE.Matrix4();

/** What the merchant's furniture does when it is used: it rocks, turns, plays and pours. */
export class Curios {
  private rocking: { t: Item; seat: { x: number; z: number; y: number }; a: number; v: number; time: number } | null = null;
  private spins = new Map<Item, { at: number; v: number }>();
  private record: { t: Item; n: number; bar: number; next: number; turn: number } | null = null;
  private said = 0;

  /** what plays a record just now */
  get playing(): Item | null { return this.record?.t ?? null; }

  constructor(private ctx: BuildCtx, private view: HouseView, private changed: () => void) {}

  use(t: Item, player: Player): Offer | null {
    const { audio, notify, synth } = this.ctx, line = (a: string[]) => a[this.said++ % a.length], up = (h: number) => ({ x: t.x, y: t.y + h, z: t.z });
    switch (t.k) {
      case 'rocker': return { text: '坐上摇椅', act: () => this.sit(t, player) };
      case 'shipLamp': return { text: t.on === false ? '点亮船灯' : '熄掉船灯', at: up(1), act: () => { player.gesture('interact', 0.7); t.on = t.on === false; this.changed(); audio.play('switch', { volume: 0.5, rate: 0.8 }); } };
      case 'globe': return { text: '转一转地球仪', at: up(0.8), act: () => {
        player.gesture('interact', 0.7);
        const s = this.spins.get(t) ?? { at: 0, v: 0 };
        s.v = Math.min(14, s.v + 7); this.spins.set(t, s);
        synth.creak(t.x, t.y + 0.8, t.z, 1.6, 0.35);
      } };
      case 'teaTable': return { text: '泡一壶茶', at: up(0.5), act: () => { player.gesture('pick', 0.9); audio.play('pour', { volume: 0.6 }); synth.ding(t.x, t.y + 0.5, t.z, 1.5, 0.12); notify(line(TEA)); } };
      case 'vase': return { text: '看看花瓶', at: up(0.6), act: () => { player.gesture('interact', 0.7); notify(line(VASE)); } };
      case 'shipModel': return { text: '看看帆船模型', at: up(0.72), act: () => { player.gesture('interact', 0.7); notify(line(SHIP)); } };
      case 'gramophone': {
        const r = this.record?.t === t ? this.record : null, last = r?.n === RECORDS.length - 1;
        return { text: !r ? '放一张唱片' : last ? '把唱针抬起来' : '换一张唱片', at: up(0.85), act: () => {
          player.gesture('interact', 0.8);
          audio.playAt('switch', t.x, t.y + 0.8, t.z, 0.5, 3, 25);
          if (last) { this.record = null; return; }
          this.record = { t, n: r ? r.n + 1 : 0, bar: 0, next: 0.9, turn: r?.turn ?? 0 };
          notify(`唱片转起来了：《${RECORDS[this.record.n].name}》`);
        } };
      }
      default: return null;
    }
  }

  private sit(t: Item, player: Player): void {
    player.sitOn(t.x + Math.sin(t.a) * 0.03, t.z + Math.cos(t.a) * 0.03, t.y + 0.47, t.a);
    if (player.posing !== 'chair') return;
    this.rocking = { t, seat: { x: player.pos.x, z: player.pos.z, y: player.pos.y }, a: 0, v: -0.42, time: 0 };
  }

  /** Call once a frame, after the player has moved. `items`: what stands in the house. */
  update(dt: number, items: readonly Item[]): void {
    const r = this.rocking, { player, synth, camera } = this.ctx;
    if (r) {
      const sat = player.posing === 'chair' && items.includes(r.t) && Math.hypot(player.pos.x - r.seat.x, player.pos.z - r.seat.z) < 0.5;
      // a slow swing that the sitter keeps going; left alone the chair comes to rest
      const w = 2.35, side = Math.sign(r.a);
      r.v += (-w * w * r.a - (sat ? (r.v * r.v + w * w * r.a * r.a > 0.045 ? 0.25 : -0.35) : 1.1) * r.v) * dt;
      r.a += r.v * dt; r.time += dt;
      if (sat && side !== 0 && Math.sign(r.a) !== side) synth.creak(r.t.x, r.t.y + 0.1, r.t.z, r.v > 0 ? 0.9 : 0.75, 0.13);
      this.view.stir(r.t, A.makeRotationX(r.a).setPosition(0, ROCK_R - ROCK_R * Math.cos(r.a), ROCK_R * r.a - ROCK_R * Math.sin(r.a)));
      if (sat) {
        const c = Math.cos(r.a), s = Math.sin(r.a), h = r.seat.y - r.t.y - ROCK_R, fx = Math.sin(r.t.a), fz = Math.cos(r.t.a), d = (r.seat.x - r.t.x) * fx + (r.seat.z - r.t.z) * fz, go = ROCK_R * r.a + h * s + d * c - d;
        player.pos.set(r.seat.x + fx * go, r.t.y + ROCK_R + h * c - d * s, r.seat.z + fz * go);
        player.poseRock = r.a;
      } else if (player.posing || player.state !== 'pose') player.poseRock = 0; else player.poseRock *= Math.exp(-dt * 6);
      if (!sat && Math.abs(r.a) < 0.004 && Math.abs(r.v) < 0.01) { this.view.stir(r.t, A.identity()); this.rocking = null; }
    }
    for (const [t, s] of this.spins) {
      s.at += s.v * dt; s.v *= Math.exp(-dt * 0.9);
      A.makeRotationZ(GLOBE_TILT).setPosition(0, GLOBE_Y, 0).multiply(B.makeRotationY(s.at)).multiply(B.makeRotationZ(-GLOBE_TILT)).multiply(B.makeTranslation(0, -GLOBE_Y, 0));
      this.view.stir(t, A, 'art');
      if (s.v < 0.05) { s.v = 0; this.spins.delete(t); if (items.includes(t) && Math.hypot(player.pos.x - t.x, player.pos.z - t.z) < 3) this.ctx.notify(PLACES[this.said++ % PLACES.length]); }
    }
    const g = this.record;
    if (g) {
      if (!items.includes(g.t)) { this.record = null; return; }
      g.turn -= dt * 3.4;
      this.view.stir(g.t, A.makeRotationY(g.turn), 'art');
      g.next -= dt;
      if (g.next > 0) return;
      const { notes, seconds } = bar(RECORDS[g.n], g.bar++);
      g.next = Math.max(0, g.next + seconds);
      if (Math.hypot(camera.position.x - g.t.x, camera.position.z - g.t.z) < 40) synth.phrase(g.t.x, g.t.y + 1.1, g.t.z, notes, 0.7);
    }
  }
}
