import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, PointSpot, Toy } from './kit';

/** A mill whose wheel or sails turn: the windmill on its knoll, the water mill by the bridge. */
export interface MillSpot { kind: 'wind' | 'water'; x: number; y: number; z: number; yaw: number; scale?: number }
interface Mill extends MillSpot { wheel: THREE.Group; angle: number; speed: number; stopped: boolean; hub: THREE.Vector3; lx: number; lz: number; step: number }

/**
 * Per kind: the model that turns, where its axle is and where the lever stands in the mill's own space (they follow
 * tools/blender/scenery_sights.py), radians a second at full run, how many beats a turn makes, and the words.
 */
const KINDS = {
  wind: { model: 'windmillSails', hub: [0, 8.3, 2.5], lever: [0, -5.4], turn: 0.56, beats: 4, stop: '扳下刹车，让风车停下', go: '松开刹车，让风车转起来', stopped: '风帆慢慢停了下来', going: '风一吹，风帆又转起来了' },
  water: { model: 'waterWheel', hub: [0, -1.35, 2.75], lever: [1.75, -2.5], turn: 0.5, beats: 14, stop: '压下闸杆，让水车停下', go: '提起闸杆，让水车转起来', stopped: '水闸落下，水车慢慢停了', going: '溪水推着水车，吱呀吱呀转起来了' },
} as const;

/** What is left of the log in the wreck's cabin, a page for every search. */
const LOG = [
  '船舱里有一本泡烂的航海日志：「……第四十七天，淡水只剩两桶。」',
  '日志第二页：「瞭望手说北面有岛，山顶终年有云。我们转舵了。」',
  '日志第三页：「夜里起了大浪，龙骨撞上了暗礁。人都上了岸，船留在了这片小湾。」',
  '日志最后一页：「岛上有淡水、椰子，山腰还有一口古钟。也许不必急着回去。」',
];

/**
 * Sights that are worth the walk for their own sake: the windmill and the water mill, which run until someone throws
 * the lever, and the wreck on the north cove with what is left of the ship's log.
 */
export class Sights implements Toy {
  private mills: Mill[] = [];

  constructor(private ctx: PlayCtx, mills: MillSpot[], private wrecks: PointSpot[]) {
    for (const m of mills) {
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw), k = KINDS[m.kind], f = m.scale ?? 1;
      const at = (lx: number, lz: number): [number, number] => [m.x + (c * lx + s * lz) * f, m.z + (c * lz - s * lx) * f];
      const [hx, hz] = at(k.hub[0], k.hub[2]), [lx, lz] = at(k.lever[0], k.lever[1]);
      const wheel = ctx.models.spawn(k.model), hub = new THREE.Vector3(hx, m.y + k.hub[1] * f, hz);
      wheel.position.copy(hub); wheel.scale.setScalar(f);
      ctx.group.add(wheel);
      this.mills.push({ ...m, wheel, angle: m.x * 0.37, speed: k.turn, stopped: false, hub, lx, lz, step: 0 });
    }
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const m of this.mills) {
      if (Math.hypot(m.lx - p.x, m.lz - p.z) > 1.8 || Math.abs(p.y - m.y) > 2.5) continue;
      const k = KINDS[m.kind];
      return {
        text: m.stopped ? k.go : k.stop, at: { x: m.lx, y: m.y + 1.0, z: m.lz }, knob: true,
        act: () => {
          m.stopped = !m.stopped;
          player.gesture('interact', 0.8);
          this.ctx.synth.clack(m.lx, m.y + 1, m.lz, 0.7, 0.9);
          this.ctx.notify(m.stopped ? k.stopped : k.going);
        },
      };
    }
    for (const w of this.wrecks) {
      if (Math.hypot(w.x - p.x, w.z - p.z) > 2.4) continue;
      return {
        text: '翻找沉船的船舱', at: { x: w.x, y: p.y + 0.3, z: w.z },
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
      const k = KINDS[m.kind];
      // the breeze comes and goes (the river hardly does); a stopped mill runs down over a few seconds
      const want = m.stopped ? 0 : k.turn * (m.kind === 'wind' ? 0.85 + 0.25 * Math.sin(time * 0.11 + m.x) : 1 + 0.05 * Math.sin(time * 0.7));
      m.speed += (want - m.speed) * Math.min(1, dt * (m.stopped ? 0.9 : 0.35));
      if (m.stopped && m.speed < 0.004) m.speed = 0;
      m.angle += m.speed * dt;
      m.wheel.rotation.set(0, m.yaw, m.angle, 'YXZ');
      const step = Math.floor(m.angle / (Math.PI * 2 / k.beats));
      if (step === m.step) continue;
      m.step = step;
      if (m.speed < 0.1) continue;
      const run = Math.min(1, m.speed / k.turn);
      // the wooden gear groans each time an arm comes over the top; a paddle slaps the river, the axle groans now and then
      if (m.kind === 'wind') this.ctx.synth.creak(m.hub.x, m.hub.y, m.hub.z, 0.5 + 0.1 * (step & 1), 0.55 * run);
      else { this.ctx.synth.swash(m.hub.x, m.hub.y - 1.8, m.hub.z, run); if (step % 5 === 0) this.ctx.synth.creak(m.hub.x, m.hub.y, m.hub.z, 0.6, 0.4 * run); }
    }
  }
}
