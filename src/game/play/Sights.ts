import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, PointSpot, Toy } from './kit';

export interface MillSpot { x: number; y: number; z: number; yaw: number }
interface Mill extends MillSpot { sails: THREE.Group; angle: number; speed: number; braked: boolean; hub: THREE.Vector3; wx: number; wz: number; creaked: number }

/** Where the wind shaft leaves the cap and where the winch of the tail pole stands, in the mill's own space (tools/blender/scenery_sights.py). */
const HUB = { y: 8.3, z: 2.5 }, WINCH = -5.4;
/** radians a second in a steady breeze: a turn in eleven seconds */
const TURN = 0.56;

/** What is left of the log in the wreck's cabin, a page for every search. */
const LOG = [
  '船舱里有一本泡烂的航海日志：「……第四十七天，淡水只剩两桶。」',
  '日志第二页：「瞭望手说北面有岛，山顶终年有云。我们转舵了。」',
  '日志第三页：「夜里起了大浪，龙骨撞上了暗礁。人都上了岸，船留在了这片小湾。」',
  '日志最后一页：「岛上有淡水、椰子，山腰还有一口古钟。也许不必急着回去。」',
];

/**
 * Sights that are worth the walk for their own sake: the windmill, whose sails turn with the breeze until someone
 * throws the brake at the winch behind it, and the wreck on the north cove with what is left of the ship's log.
 */
export class Sights implements Toy {
  private mills: Mill[] = [];

  constructor(private ctx: PlayCtx, mills: MillSpot[], private wrecks: PointSpot[]) {
    for (const m of mills) {
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw);
      const sails = ctx.models.spawn('windmillSails');
      const hub = new THREE.Vector3(m.x + s * HUB.z, m.y + HUB.y, m.z + c * HUB.z);
      sails.position.copy(hub);
      ctx.group.add(sails);
      this.mills.push({ ...m, sails, angle: m.x * 0.37, speed: TURN, braked: false, hub, wx: m.x + s * WINCH, wz: m.z + c * WINCH, creaked: 0 });
    }
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const m of this.mills) {
      if (Math.hypot(m.wx - p.x, m.wz - p.z) > 1.8 || Math.abs(p.y - m.y) > 2.5) continue;
      return {
        text: m.braked ? '松开刹车，让风车转起来' : '扳下刹车，让风车停下',
        act: () => {
          m.braked = !m.braked;
          player.gesture('interact', 0.8);
          this.ctx.synth.clack(m.wx, m.y + 1, m.wz, 0.7, 0.9);
          this.ctx.notify(m.braked ? '风帆慢慢停了下来' : '风一吹，风帆又转起来了');
        },
      };
    }
    for (const w of this.wrecks) {
      if (Math.hypot(w.x - p.x, w.z - p.z) > 2.4) continue;
      return {
        text: '翻找沉船的船舱',
        act: () => {
          const page = this.ctx.store.get('wreck.page');
          player.gesture('take', 1.0);
          this.ctx.synth.creak(w.x, p.y + 0.5, w.z, 0.7, 0.6);
          if (page < LOG.length) { this.ctx.store.set('wreck.page', page + 1); this.ctx.notify(LOG[page]); }
          else this.ctx.notify('船舱里只剩沙子和几只小螃蟹了');
        },
      };
    }
    return null;
  }

  update(dt: number, time: number, _input: Input | null): void {
    for (const m of this.mills) {
      // the breeze comes and goes; the brake takes a few turns of the winch to bite
      const want = m.braked ? 0 : TURN * (0.85 + 0.25 * Math.sin(time * 0.11 + m.x));
      m.speed += (want - m.speed) * Math.min(1, dt * (m.braked ? 0.9 : 0.35));
      if (m.braked && m.speed < 0.004) m.speed = 0;
      m.angle += m.speed * dt;
      m.sails.rotation.set(0, m.yaw, m.angle, 'YXZ');
      // the wooden gear groans each time an arm comes over the top
      const quarter = Math.floor(m.angle / (Math.PI / 2));
      if (quarter !== m.creaked) { m.creaked = quarter; if (m.speed > 0.1) this.ctx.synth.creak(m.hub.x, m.hub.y, m.hub.z, 0.5 + 0.1 * (quarter & 1), 0.55 * Math.min(1, m.speed / TURN)); }
    }
  }
}
