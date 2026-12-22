import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { Leaf, turnLeaf } from '../../world/Leaf';
import type { Block } from '../../world/World';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

export interface HutSpot { x: number; z: number; tint: number }
interface Hut extends HutSpot { y: number; door: THREE.Group; block: Block; leaf: Leaf; open: boolean; swing: number }

/** The changing hut of scenery_play.py: 1.9 m square, floor 0.28 m up, door 0.73 m wide hinged on the left jamb. */
const HALF = 0.95, FLOOR = 0.28, HINGE = -0.38, WALL = 2.33, WIDE = 0.73, SWING = 1.85;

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
      const door = ctx.models.spawn('beachHutDoor', s.tint);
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
      const h: Hut = { ...s, y, door, block, leaf: new Leaf(y + FLOOR, y + WALL), open: false, swing: 0 };
      this.lay(h, 0);
      w.leaves.add(h.leaf);
      this.huts.push(h);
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
        return { text: h.open ? '关门' : '开门', at: h.leaf.handle(p, h.y + FLOOR + 1.0), knob: true, act: () => this.toggle(h) };
      }
    }
    return null;
  }

  private toggle(h: Hut): void {
    h.open = !h.open;
    if (h.open) h.block.off = true;
    this.ctx.player.gesture('interact', 0.45);
    this.ctx.synth.creak(h.x, h.y + 1, h.z + HALF, h.open ? 1.1 : 0.85, 0.9);
    if (!h.open) setTimeout(() => this.ctx.audio.playAt('knock', h.x, h.y + 1, h.z + HALF, 0.5, 3, 30), 380);
  }

  /** The solid leaf, and the angle of the drawn one: it swings outwards, back against the front wall. */
  private lay(h: Hut, at: number): number {
    const a = -at * at * (3 - 2 * at) * SWING, x = h.x + HINGE, z = h.z + HALF - 0.04;
    h.leaf.set(x, z, x + Math.cos(a) * WIDE, z - Math.sin(a) * WIDE);
    return a;
  }

  update(dt: number): void {
    const pl = this.ctx.player, p = pl.pos, w = this.ctx.world, loose = pl.state === 'ground' || pl.state === 'air';
    for (const h of this.huts) {
      const want = h.open ? 1 : 0;
      // the doorway itself is solid again once the door is shut and nobody stands in it
      if (!want && !h.swing && h.block.off && !(Math.abs(p.x - h.x) < 0.75 && Math.abs(p.z - h.z - HALF + 0.04) < 0.5)) h.block.off = false;
      if (h.swing === want) continue;
      h.swing = turnLeaf(h.leaf, h.swing, want, dt * 2.6, SWING * WIDE, (at) => this.lay(h, at), p, 0.3, loose ? (x, z) => w.roomBeside(x, z, 0.28, p.y, h.leaf) : undefined, [0, 1]);
      h.door.rotation.y = this.lay(h, h.swing);
    }
  }
}
