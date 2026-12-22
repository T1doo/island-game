import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { Mushrooms } from '../../world/Mushrooms';
import { GROVE } from '../../world/West';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';
import { Walkup } from './walkup';

/** Measures of the model (tools/blender/wood_tiny.py): the door's middle, the window and its radius, the mat. */
const DOOR = { x: -0.062, y: 0.105 }, WINDOW = { x: 0.098, y: 0.135, r: 0.036 }, MAT = { x: -0.05, y: 0.0058, z: 0.112 };
/** How far the front stands from the middle of the stem; which way it looks, between two of the giants in the ring. */
const OUT = 0.6, TURN = 0.35 + (Math.PI / 3) * 2.5;
/** Seconds into a visit: the three knocks, the light goes; then how long nothing happens, how long somebody looks out; when the player gets up unless they left before. */
const KNOCKS = [0.95, 1.25, 1.55], HUSH = 2.0, WAIT = 4.2, PEEP = 3, UP = HUSH + WAIT + PEEP + 1, SULK = 26;
/** Where the player lies on their belly, chin over the doormat. */
const LIE = { x: 0.02, z: 0.74 };
/** They sleep from half past eleven until half past four. */
const asleep = (h: number) => h > 23.5 || h < 4.5;
/** Where the front of the house stands at the foot of the tallest giant, and the angle it looks to. */
const place = (giants: Mushrooms['giants']) => {
  const g = giants[giants.length - 1], a = Math.atan2(GROVE.from[1] - GROVE.z, GROVE.from[0] - GROVE.x) + TURN;
  return { x: g.x + Math.cos(a) * OUT, z: g.z + Math.sin(a) * OUT, a };
};
/** The front garden, where the grass is kept short (for Grass.pave). */
export const doorGarden = (giants: Mushrooms['giants'], half = 0.36) => {
  const p = place(giants), x = p.x + Math.cos(p.a) * 0.2, z = p.z + Math.sin(p.a) * 0.2;
  return { minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half };
};
const smooth = THREE.MathUtils.smoothstep;
const P = new THREE.Vector3(), N = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

/** Somebody lives at the foot of the tallest giant mushroom. They are shy. */
export class SmallDoor implements Toy {
  private root = new THREE.Group(); private light: THREE.Group; private halves: THREE.Group[]; private eyes: THREE.Group; private boots: THREE.Group;
  private walk: Walkup;
  private yaw: number; private at = new THREE.Vector3();
  /** seconds into the knocking, below 0 when nobody lies there; seconds since the hush, below 0 when all is as usual */
  private t = -1; private since = -1; private open = 1; private day = -1;

  constructor(private ctx: PlayCtx, giants: Mushrooms['giants'], private today: () => number) {
    const m = ctx.models, p = place(giants);
    this.at.set(p.x, ctx.world.terrainAt(p.x, p.z), p.z);
    this.yaw = Math.PI / 2 - p.a;
    this.root.position.copy(this.at); this.root.rotation.y = this.yaw;
    this.light = m.spawn('tinyLight'); this.eyes = m.spawn('tinyEyes'); this.boots = m.spawn('tinyBoots');
    this.halves = [1, -1].map((s) => { const h = m.spawn('tinyCurtain'); h.position.set(WINDOW.x - s * WINDOW.r, WINDOW.y, 0.0078); h.scale.x = s; return h; });
    this.eyes.position.set(WINDOW.x, WINDOW.y - 0.004, 0.0066);
    this.boots.position.set(MAT.x, MAT.y, MAT.z); this.boots.rotation.y = 0.35;
    this.root.add(m.spawn('tinyHouse'), this.light, ...this.halves, this.eyes, this.boots);
    ctx.group.add(this.root);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.morning();
  }

  /** The player lies before the window: the camera comes close. */
  get close(): boolean { return this.t >= 0; }

  /** Boots stand outside on the day after the first knock, later on two days in five. */
  private morning(): void {
    this.day = this.today();
    const first = this.ctx.store.get('door.day', -1), h = Math.sin(this.day * 91.7 + 3.1) * 43758.5;
    this.boots.visible = first >= 0 && this.day > first && (this.ctx.store.get('door.boots') === 0 || h - Math.floor(h) < 0.4);
  }

  /** A point in front of the door, in the world. */
  private on(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return out.set(this.at.x + x * c + z * s, this.at.y + y, this.at.z - x * s + z * c);
  }

  offer(player: Player): Offer | null {
    if (this.t >= 0 || this.walk.busy || (this.since >= 0 && this.since < WAIT + PEEP)) return null;
    this.on(DOOR.x, 0, 0.62, P);
    if (Math.hypot(player.pos.x - P.x, player.pos.z - P.z) > 0.8 || Math.abs(player.pos.y - this.at.y) > 0.6) return null;
    return { text: '敲敲小门', act: () => this.visit() };
  }

  private visit(): void {
    const pl = this.ctx.player, to = this.yaw + Math.PI;
    if (pl.state !== 'ground') return;
    this.on(DOOR.x + LIE.x, 0, LIE.z, P);
    const y = this.ctx.world.groundAt(P.x, P.z, this.at.y + 0.3);
    this.walk.start({ x: P.x, z: P.z, yaw: to, y }, () => { pl.startPose('e_belly', { y, yaw: to }); this.ctx.face(to, pl.character.headless ? 0.85 : 0.3, 0.95); this.t = 0; });
  }

  update(dt: number): void {
    const cam = this.ctx.camera.position, far = Math.hypot(cam.x - this.at.x, cam.z - this.at.z), pl = this.ctx.player;
    this.walk.update(dt);
    this.root.visible = far < 45;
    if (far > 30) { if (this.today() !== this.day) this.morning(); this.since = -1; }
    if (!this.root.visible) return;
    if (this.boots.visible && !this.ctx.store.get('door.boots') && Math.hypot(pl.pos.x - this.at.x, pl.pos.z - this.at.z) < 4) this.ctx.store.set('door.boots', 1);
    if (this.t >= 0) this.knock(dt);
    if (this.since >= 0 && (this.since += dt) > SULK) this.since = -1;
    const hour = this.ctx.hour(), dark = Mushrooms.night(hour) > 0.25, sleeps = asleep(hour), hushed = this.since >= 0;
    // the light goes out at a knock; whoever is asleep puts it on to see who that is
    this.light.visible = dark && (sleeps ? hushed && this.since < WAIT + PEEP + 1.2 : !hushed);
    const s = this.since - WAIT, slit = s > 0 && s < PEEP ? smooth(s, 0, 0.5) * (1 - smooth(s, PEEP - 0.25, PEEP)) : 0;
    const want = slit > 0 ? 0.3 * slit : hushed || (dark && sleeps) ? 0 : 0.62;
    this.open += (want - this.open) * (1 - Math.exp(-dt * (hushed && slit === 0 ? 16 : 9)));
    this.halves.forEach((h, i) => { h.scale.x = (i ? -1 : 1) * (1.02 - this.open); });
    // two eyes behind the slit, looking first at one side, then at the other
    this.eyes.visible = slit > 0.2;
    if (this.eyes.visible) this.eyes.position.x = WINDOW.x + 0.0035 * Math.sin(smooth(s, 0.9, 1.3) * Math.PI - Math.PI / 2) * (pl.pos.x > this.at.x ? 1 : -1);
  }

  private knock(dt: number): void {
    const pl = this.ctx.player, was = this.t, t = this.t += dt;
    if (pl.posing !== 'e_belly') { this.t = -1; return; }
    let tap = 0;
    for (const k of KNOCKS) {
      tap = Math.max(tap, 1 - Math.min(1, Math.abs(t - k) / 0.1));
      if (was < k && t >= k) this.ctx.synth.clack(this.at.x, this.at.y + 0.1, this.at.z, 1.9, 0.5);
    }
    const w = smooth(t, 0.3, 0.8) * (1 - smooth(t, HUSH - 0.2, HUSH + 0.3));
    if (w > 0) {
      const c = pl.character, x = Math.sin(this.yaw), z = Math.cos(this.yaw);
      c.reach('R', this.on(DOOR.x, DOOR.y + 0.03, 0.035 + 0.05 * (1 - tap), P), { stick: Y, knuckles: N.set(-x, -0.1, -z).normalize(), weight: w });
      c.fingers('R', 0.8, w);
    }
    if (was < HUSH && t >= HUSH) { this.since = 0; if (this.ctx.store.get('door.day', -1) < 0) this.ctx.store.set('door.day', this.today()); }
    if (t > UP) { this.t = -1; pl.endPose(); }
  }
}
