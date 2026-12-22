import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { Walkup } from './walkup';
import { smooth, type PlayCtx, type PointSpot, type Toy } from './kit';

export interface StallSpot { x: number; z: number; yaw: number; kind: 'fruit' | 'drinks' | 'fish' | 'grill' }

/** A well: `yaw` turns its windlass, whose crank is on the +X side. */
export interface WellSpot extends PointSpot { yaw: number }
interface Well extends WellSpot { y: number; axle: THREE.Group; pail: THREE.Group; rope: THREE.Group; t: number; splashed: boolean; turn: number }
/** Heights in the well's own space (tools/blender/scenery_market.py): the axle, the pail at rest and at the bottom; how long it goes down and up. */
const AXLE = 1.4, HANG = 0.3, DEEP = 0.77, DOWN = 1.5, UP = 2.1, CRANK = 1.75;
/** the crank's handle: how far out along the axle, how far from it, and how far from the axle the one who turns it stands */
const HANDLE = 1.335, THROW = 0.28, STAND = 0.44;
const WATER = ['打上来满满一桶井水，清凉透了', '井水甜甜的，洗把脸精神多了', '桶里映着一小片天空'];

/** A wayside shrine: its altar is on the side it faces. */
export interface ShrineSpot extends PointSpot { yaw: number }
const LOTS = [
  '上上签：云开见月。往高处走，今天的日落会很美', '上签：顺水行舟。去老栈桥放一竿，好事自己上钩', '中吉：柳暗花明。没走过的小路尽头藏着东西',
  '上签：灯火可亲。天黑后去灯塔顶上坐一会儿', '中签：静水流深。在水边慢慢走，宝箱不会跑', '上上签：风正帆悬。带上滑翔伞，从望海峰出发',
];

const WISHES = ['愿望已经沉到井底：今天会有好天气', '硬币闪了一下：也许下一竿就是大鱼', '井水轻轻响了一声：山顶的风景在等你', '愿望收到了：去敲一下半山亭的钟吧', '扑通一声：今晚的烟花会很好看', '井里传来回声：有些宝箱藏在水边'];
const GRILL = ['刚烤好的鱼，外焦里嫩', '撒了海盐的烤鱼，真香', '烤鱼还烫嘴，慢点吃'];
const NEWS = [
  '告示：林间空地新到一只热气球，登上吊篮就能看遍全岛',
  '告示：老栈桥、泻湖和海上浮台边都立了鱼竿，随手就能钓',
  '告示：月牙湾和栈桥边的小木船可以划出海，靠岸随意',
  '告示：半山亭旁新挂了一口铜钟，路过请撞一下',
  '告示：更衣小屋的门可以打开，里面有镜子能换装',
  '告示：天黑以后，沙滩上的烟花箱欢迎自取',
  '告示：路边的石堆可以接着往上叠，看谁叠得高',
];

/**
 * Small things to do in the villages: take fruit or a drink at a stall, grilled fish from the grill, make a wish
 * at the well, read the notice board.
 */
export class Sundries implements Toy {
  private restock = new Map<StallSpot, number>();
  private wishes = 0;
  private news = 0;
  private grills = 0;
  private draws = 0;
  private lot = Math.floor(Math.random() * LOTS.length);
  private wells: Well[];
  private walk: Walkup;
  private at = new THREE.Vector3(); private stick = new THREE.Vector3(); private fingers = new THREE.Vector3();
  /** set by the game: a drink was asked for (plays the same drinking as the beach bar) */
  onDrink: () => boolean = () => false;
  /** set by the game: a grilled skewer was handed over, eat it */
  onSkewer: () => void = () => {};
  /** set by the game: fruit handed over */
  onFruit: (what: 'coconut' | 'banana', n: number) => void = () => {};
  /** set by the fishing: one line about the catch so far */
  catchLine: () => string = () => '';

  constructor(private ctx: PlayCtx, private stalls: StallSpot[], wells: WellSpot[], private boards: PointSpot[], private shrines: ShrineSpot[] = []) {
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.wells = wells.map((w) => {
      const axle = ctx.models.spawn('wellWindlass'), pail = ctx.models.spawn('wellPail'), rope = ctx.models.spawn('wellRope'), y = ctx.world.terrainAt(w.x, w.z);
      axle.position.set(w.x, y + AXLE, w.z); axle.rotation.y = w.yaw;
      rope.position.copy(axle.position); pail.rotation.y = w.yaw + 0.4;
      ctx.group.add(axle, pail, rope);
      const well: Well = { ...w, y, axle, pail, rope, t: -1, splashed: false, turn: 0 };
      this.hang(well, 0);
      return well;
    });
  }

  /** `k`: how far the pail is let down, 0..1. The axle turns with the rope it pays out. */
  private hang(w: Well, k: number): void {
    const len = HANG + (DEEP - HANG) * k;
    w.rope.scale.y = len;
    w.pail.position.set(w.x, w.y + AXLE - len, w.z);
    w.axle.rotation.set(k * 6.2, w.yaw, 0, 'YXZ');
  }

  offer(player: Player, time: number): Offer | null {
    const p = player.pos;
    for (const s of this.stalls) {
      // in front of the counter
      const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), dx = p.x - s.x, dz = p.z - s.z;
      const front = dx * fx + dz * fz, side = dx * fz - dz * fx;
      if (front < 0.6 || front > 2.4 || Math.abs(side) > 1.5) continue;
      const face = () => { player.yaw = s.yaw + Math.PI; };
      if (s.kind === 'drinks') return { text: '来一杯椰子汁', act: () => { face(); this.onDrink(); } };
      if (s.kind === 'fish') return { text: '看看今天的渔获', at: null, act: () => { face(); player.gesture('talk', 1.2); this.ctx.notify(this.catchLine() || '摊主说：栈桥尽头的鱼最大，浮漂一沉就提竿'); } };
      const wait = (this.restock.get(s) ?? 0) - time;
      if (wait > 0) return { text: s.kind === 'grill' ? '烤鱼还没熟' : '水果刚被拿完', at: null, act: () => this.ctx.notify(s.kind === 'grill' ? '再等一会儿，鱼还在烤' : '摊主正在补货，过一会儿再来') };
      if (s.kind === 'grill') return { text: '尝一串烤鱼', act: () => { face(); this.onSkewer(); this.restock.set(s, time + 25); this.ctx.audio.play('pop', { volume: 0.5 }); this.ctx.notify(GRILL[this.grills++ % GRILL.length]); } };
      const coconut = Math.floor(time / 7) % 2 === 0;
      return {
        text: coconut ? '拿一个椰子' : '拿一串香蕉', at: { x: s.x + side * fz + fx * 0.25, y: p.y + 0.95, z: s.z - side * fx + fz * 0.25 }, knob: true, act: () => {
          face(); player.gesture('take', 0.9); this.restock.set(s, time + 18);
          if (coconut) { this.onFruit('coconut', 1); this.ctx.notify('椰子 +1 · 按 1 敲开喝'); } else { this.onFruit('banana', 3); this.ctx.notify('香蕉 +3 · 按 2 吃掉'); }
        },
      };
    }
    for (const w of this.wells) {
      const d = Math.hypot(w.x - p.x, w.z - p.z);
      if (d > 2.4 || w.t >= 0) continue;
      // at the crank: draw water; anywhere else round the rim: a wish
      const cx = w.x + Math.cos(w.yaw) * CRANK, cz = w.z - Math.sin(w.yaw) * CRANK;
      if (Math.hypot(cx - p.x, cz - p.z) < 0.9) return {
        text: '摇辘轳打水', act: () => {
          // beside the crank, on the side of the axle the player is on, facing across it
          const c = Math.cos(w.yaw), s = Math.sin(w.yaw), side = (p.x - w.x) * s + (p.z - w.z) * c < 0 ? -1 : 1, z = side * STAND, yaw = w.yaw + (side > 0 ? Math.PI : 0);
          this.walk.start({ x: w.x + HANDLE * c + z * s, z: w.z - HANDLE * s + z * c, yaw }, () => {
            player.startPose('cranking', { y: player.pos.y, yaw, duration: DOWN + UP });
            w.t = 0; w.splashed = false;
          });
        },
      };
      if (d > 2.0) continue;
      return {
        text: '往井里投一枚硬币', act: () => {
          player.startPose('throw', { yaw: Math.atan2(w.x - p.x, w.z - p.z), duration: 1.1 });
          const y = this.ctx.world.terrainAt(w.x, w.z);
          setTimeout(() => { this.ctx.audio.playAt('splash_small', w.x, y, w.z, 0.5, 4, 30); this.ctx.synth.ding(w.x, y + 0.5, w.z, 1.5, 0.7); this.ctx.notify(WISHES[this.wishes++ % WISHES.length]); }, 650);
        },
      };
    }
    for (const s of this.shrines) {
      const ax = s.x + Math.sin(s.yaw) * 1.15, az = s.z + Math.cos(s.yaw) * 1.15;
      if (Math.hypot(ax - p.x, az - p.z) > 1.2) continue;
      return {
        text: '摇签筒，求一支签', at: { x: ax, y: p.y + 0.85, z: az }, knob: true, act: () => {
          player.startPose('interact', { yaw: Math.atan2(s.x - p.x, s.z - p.z), duration: 1.6 });
          for (let k = 0; k < 6; k++) setTimeout(() => this.ctx.synth.clack(ax, p.y + 0.8, az, 1.5 + 0.2 * (k % 3), 0.35), 150 + k * 170);
          setTimeout(() => this.ctx.notify(LOTS[this.lot++ % LOTS.length]), 1350);
        },
      };
    }
    for (const b of this.boards) {
      if (Math.hypot(b.x - p.x, b.z - p.z) > 2.0) continue;
      return { text: '看告示', at: { x: b.x, y: p.y + 1.35, z: b.z }, act: () => { player.yaw = Math.atan2(b.x - p.x, b.z - p.z); this.ctx.notify(NEWS[this.news++ % NEWS.length]); } };
    }
    return null;
  }

  /** Both hands on the handle of the crank, wherever the axle has turned it. */
  private crank(w: Well): void {
    const pl = this.ctx.player;
    if (pl.posing !== 'cranking') return;
    const weight = smooth(0, 0.25, w.t) * (1 - smooth(DOWN + UP - 0.25, DOWN + UP, w.t));
    if (weight <= 0) return;
    const c = Math.cos(w.yaw), s = Math.sin(w.yaw), a = w.axle.rotation.x, y = -THROW * Math.cos(a), z = -THROW * Math.sin(a);
    const left = Math.sin(pl.yaw) * -s + Math.cos(pl.yaw) * -c > 0 ? -1 : 1;             // the player's left along the axle
    this.fingers.set(Math.sin(pl.yaw), 0.15, Math.cos(pl.yaw));
    for (const side of ['L', 'R'] as const) {
      const k = side === 'L' ? 1 : -1, x = HANDLE + left * k * 0.045;
      this.at.set(w.x + x * c + z * s, w.y + AXLE + y, w.z - x * s + z * c);
      this.stick.set(c, 0, -s).multiplyScalar(-left * k);                                   // thumbs together, knuckles away
      pl.character.reach(side, this.at, { stick: this.stick, knuckles: this.fingers, weight });
    }
  }

  update(dt: number): void {
    this.walk.update(dt);
    for (const w of this.wells) {
      if (w.t < 0) continue;
      w.t += dt;
      const k = w.t < DOWN ? smooth(0, DOWN, w.t) : 1 - smooth(DOWN + 0.25, DOWN + UP, w.t);
      this.hang(w, k);
      this.crank(w);
      const step = Math.floor(w.t / 0.42);
      if (step !== w.turn) { w.turn = step; this.ctx.synth.creak(w.x, w.y + AXLE, w.z, 0.7 + 0.12 * (step & 1), 0.6); }
      if (!w.splashed && w.t > DOWN - 0.15) { w.splashed = true; this.ctx.audio.playAt('splash_small', w.x, w.y, w.z, 0.6, 4, 30); }
      if (w.t > DOWN + UP) { w.t = -1; this.hang(w, 0); this.ctx.notify(WATER[this.draws++ % WATER.length]); }
    }
  }
}
