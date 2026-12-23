import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Block } from '../../world/World';
import { DAY_LAMPS, SEVEN, seven } from '../../world/SevenDays';
import type { Npc } from '../npc/Npc';
import type { Spot } from '../npc/Spots';
import type { Offer } from '../Interact';
import type { PlayCtx } from '../play/kit';
import type { Sparks } from '../play/Sparks';
import type { PickCard } from '../../ui/PickCard';
import type { DayInfo } from './almanac';

/** What the sets of the seven days are handed besides the things every plaything has. */
export interface DayHost {
  ctx: PlayCtx;
  touch: boolean;
  /** the sparks of the fireworks, for whatever glitters */
  sparks: Sparks;
  /** a few things to choose from */
  card: PickCard;
  /** the residents who are taking part just now, nearest to the player first */
  guests: () => Npc[];
  /** the mouse is let go for a panel, and taken back */
  freeMouse: () => void; takeMouse: () => void;
  /** a lamp of DAY_LAMPS */
  lamp: (id: string, on: boolean) => void;
}

/** What stands on 七日滩 on one day of the week, and what can be done with it. Everything is made at the start and only shown and hidden. */
export abstract class DaySet {
  readonly group = new THREE.Group();
  protected blocks: Block[] = [];
  /** places for the residents' day, by name (npc/Spots.ts) */
  readonly spots = new Map<string, Spot>();
  protected ctx: PlayCtx;
  /** it is standing there */
  up = false;

  constructor(protected h: DayHost, readonly info: DayInfo) {
    this.ctx = h.ctx;
    this.group.visible = false;
    h.ctx.group.add(this.group);
  }

  /** the hour, going on past midnight: 25 is one at night */
  protected get late(): number { const t = this.ctx.hour(); return t < 5 ? t + 24 : t; }
  protected ground(u: number, w: number): number { const [x, z] = seven(u, w); return this.ctx.world.terrainAt(x, z); }

  /** A model at a place of the ground, `up` above the sand. */
  protected put(name: string, u: number, w: number, yaw = 0, up = 0, tint: THREE.ColorRepresentation = 0xffffff): THREE.Group {
    const g = this.ctx.models.spawn(name, tint), [x, z] = seven(u, w);
    g.position.set(x, this.ground(u, w) + up, z); g.rotation.y = yaw;
    this.group.add(g);
    return g;
  }

  /** Something to bump into, given in the model's own axes: middle, half its size, and how it is turned. A turned one is made of small blocks. */
  protected solid(u: number, w: number, yaw: number, cx: number, cz: number, hx: number, hz: number, high: number, low = -0.5): void {
    const c = Math.cos(yaw), s = Math.sin(yaw), y = this.ground(u, w), [x0, z0] = seven(u, w), square = Math.abs(Math.sin(2 * yaw)) < 0.05;
    const nx = square ? 1 : Math.max(1, Math.round(hx / 0.22)), nz = square ? 1 : Math.max(1, Math.round(hz / 0.22)), ex = hx / nx, ez = hz / nz;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const a = cx - hx + (2 * i + 1) * ex, b = cz - hz + (2 * k + 1) * ez, x = x0 + a * c + b * s, z = z0 - a * s + b * c;
      const rx = Math.abs(ex * c) + Math.abs(ez * s), rz = Math.abs(ex * s) + Math.abs(ez * c);
      this.blocks.push(this.ctx.world.addBlock({ minX: x - rx, maxX: x + rx, minZ: z - rz, maxZ: z + rz, y0: y + low, y1: y + high, off: true }));
    }
  }

  /** A place where a resident stands, facing `yaw`; with `seat` (height above the sand) they sit there. */
  protected spot(name: string, u: number, w: number, yaw: number, seat?: number): void {
    const [x, z] = seven(u, w);
    this.spots.set(`seven:${name}`, seat === undefined ? { x, z, yaw } : { x, z, yaw, seat: this.ground(u, w) + seat });
  }
  /** Does a resident sit or stand here? */
  protected taken(x: number, z: number, r = 0.6): boolean { return this.h.guests().some((n) => Math.hypot(n.pos.x - x, n.pos.z - z) < r); }

  /** Set it up or clear it away. */
  show(on: boolean): void {
    this.up = on; this.group.visible = on;
    for (const b of this.blocks) b.off = !on;
    if (!on) { this.lamps(false); this.leave(); }
  }
  protected lamps(on: boolean, name = this.lampName): void { if (name) DAY_LAMPS[name].at.forEach((_, i) => this.h.lamp(`day:${name}:${i}`, on)); }
  protected get lampName(): string { return ''; }
  /** the player lets go of everything */
  protected leave(): void { /* nothing is held */ }

  /** metres from the player to the middle of the place */
  protected get off(): number { const p = this.ctx.player.pos; return Math.hypot(p.x - SEVEN.x, p.z - SEVEN.z); }

  abstract update(dt: number, time: number, input: Input | null): void;
  /** Once the residents have moved: hands laid on things, places in a circle. */
  after(_dt: number, _time: number): void { /* most sets have none */ }
  offer(_player: Player): Offer | null { return null; }
  /** Asked after everything else on the island: what to do with the thing in the hand, wherever the player has gone with it. */
  anywhere(_player: Player): Offer | null { return null; }
  overlay(_offer: (text: string, fn: () => void) => void, _hint: (text: string) => void): void { /* only while something is being done */ }
  /** the player is busy with it and cannot do anything else */
  get busy(): boolean { return false; }
  /** carried about while walking: the day may still change */
  get carrying(): boolean { return false; }
  /** something of it is still about after the place was cleared: lanterns in the sky, a pinwheel in the hand */
  get lingers(): boolean { return false; }
  /** what the big button of the phone does just now ('' : nothing); it presses the space bar */
  get button(): string { return ''; }
  /** the player pushes a movement key: time to get up */
  protected static moved(input: Input | null): boolean {
    return !!input && (input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) !== 0 || input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) !== 0 || Math.hypot(input.stickX, input.stickY) > 0.4);
  }
  /** a panel is open and has the keys */
  get open(): boolean { return false; }
}

/** A point `side` to the left, `front` before and `high` above somebody who faces `yaw`. */
export function beside(out: THREE.Vector3, p: THREE.Vector3, yaw: number, side: number, high: number, front: number): THREE.Vector3 {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return out.set(p.x + c * side + s * front, p.y + high, p.z - s * side + c * front);
}

/** Are the hands free for a small thing carried about (a pinwheel, sugar on a stick)? Not while swimming, climbing or busy with something else. */
export const handsFree = (pl: Player): boolean => (pl.state === 'ground' || pl.state === 'air' || (pl.state === 'pose' && !pl.poseLock)) && !pl.busy;
