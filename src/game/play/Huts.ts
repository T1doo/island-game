import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Block } from '../../world/World';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

export interface HutSpot { x: number; z: number; tint: number }
interface Hut extends HutSpot { y: number; door: THREE.Group; block: Block; open: boolean; swing: number }

/** The changing hut of scenery_play.py: 1.9 m square, floor 0.28 m up, door 0.73 m wide hinged on the left jamb. */
const HALF = 0.95, FLOOR = 0.28, HINGE = -0.38, WALL = 2.33;

/**
 * The changing huts on the beach: the door opens and shuts (E), there is room to step inside, and the mirror on the
 * back wall opens the character page to change clothes.
 */
export class Huts implements Toy {
  private huts: Hut[] = [];
  /** set by the game: open the outfit page */
  onMirror: () => void = () => {};

  constructor(private ctx: PlayCtx, spots: HutSpot[]) {
    const w = ctx.world;
    for (const s of spots) {
      const y = w.terrainAt(s.x, s.z);
      const door = ctx.models.spawn('cabanaDoor', s.tint);
      door.position.set(s.x + HINGE, y, s.z + HALF - 0.04);
      ctx.group.add(door);
      const box = (minX: number, maxX: number, minZ: number, maxZ: number, y0: number, y1: number): Block => w.addBlock({ minX: s.x + minX, maxX: s.x + maxX, minZ: s.z + minZ, maxZ: s.z + maxZ, y0: y + y0, y1: y + y1 });
      box(-HALF - 0.05, HALF + 0.05, -HALF, HALF + 0.75, -1, FLOOR);                 // floor and porch
      box(-0.55, 0.55, HALF + 0.75, HALF + 1.1, -1, FLOOR * 0.55);                   // the step up
      box(-HALF - 0.24, HALF + 0.24, -HALF - 0.24, -HALF + 0.08, -1, WALL);          // back wall
      for (const sx of [-1, 1]) {
        box(sx > 0 ? HALF - 0.08 : -HALF - 0.24, sx > 0 ? HALF + 0.24 : -HALF + 0.08, -HALF, HALF, -1, WALL);       // side walls
        box(sx > 0 ? 0.4 : -HALF, sx > 0 ? HALF : -0.4, HALF - 0.2, HALF + 0.12, -1, WALL);                             // the front, either side of the door
      }
      const block = box(-0.4, 0.4, HALF - 0.2, HALF + 0.12, -1, WALL);               // the door itself
      this.huts.push({ ...s, y, door, block, open: false, swing: 0 });
    }
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const h of this.huts) {
      const dx = p.x - h.x, dz = p.z - h.z;
      if (Math.abs(dx) > 1.6 || dz < -1.2 || dz > 2.6 || Math.abs(p.y - h.y) > 1.5) continue;
      const inside = Math.abs(dx) < HALF && dz < HALF - 0.2;
      if (inside && dz < -0.1) return { text: '照镜子换衣服', act: () => { player.yaw = Math.PI; this.onMirror(); } };
      if (Math.abs(dx) < 1.1 && dz > HALF - 1.0 && dz < HALF + 1.6) {
        // do not shut the door on somebody standing in the doorway
        const inWay = Math.abs(dx) < 0.5 && Math.abs(dz - HALF) < 0.45;
        if (h.open && inWay) continue;
        return { text: h.open ? '关门' : '开门', act: () => this.toggle(h) };
      }
    }
    return null;
  }

  private toggle(h: Hut): void {
    h.open = !h.open;
    h.block.off = h.open;
    this.ctx.player.gesture('interact', 0.45);
    this.ctx.synth.creak(h.x, h.y + 1, h.z + HALF, h.open ? 1.1 : 0.85, 0.9);
    if (!h.open) setTimeout(() => this.ctx.audio.playAt('knock', h.x, h.y + 1, h.z + HALF, 0.5, 3, 30), 380);
  }

  update(dt: number): void {
    for (const h of this.huts) {
      const want = h.open ? 1 : 0;
      if (h.swing === want) continue;
      h.swing += Math.sign(want - h.swing) * Math.min(Math.abs(want - h.swing), dt * 2.6);
      const e = h.swing * h.swing * (3 - 2 * h.swing);
      h.door.rotation.y = -e * 1.85;              // swings outwards, back against the front wall
    }
  }
}
