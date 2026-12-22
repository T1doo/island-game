import * as THREE from 'three';
import type { PropPart } from '../../core/Assets';
import type { CameraRig } from '../../player/CameraRig';
import type { Player } from '../../player/Player';
import type { Block, Deck, Mover, World } from '../../world/World';
import type { Synth } from '../play/Synth';
import { clamp, ease, wrap } from '../sail/ctx';
import { buildModel, type SailMaterials } from '../sail/materials';
import { Wake, type Puffs } from '../vehicles/fx';

export interface JunkCtx { world: World; player: Player; rig: CameraRig; synth: Synth; mats: SailMaterials; puffs: Puffs }

/** Where she takes the ground: bow on the sand of Crescent Bay, heading north. */
export const BERTH = { x: 20, z: 236.4, yaw: Math.PI };
/** Her way in from the open sea and out again, as seen from the berth: the last point is far out in the haze. */
const IN: [number, number][] = [[-164, 516], [-88, 430], [-30, 345], [8, 292], [18.5, 260], [BERTH.x, BERTH.z]];
const OUT: [number, number][] = [[BERTH.x, BERTH.z], [21, 250], [10, 276], [-30, 330], [-95, 425], [-160, 520]];
/** Decks and what stands on them, in her own space: x0, x1, y0, y1, z0, z1. */
const SOLID: readonly number[][] = [
  [-1.22, 1.22, -0.4, 0.14, -2.35, 1.95], [-1.02, 1.02, -0.4, 0.72, 1.95, 3.5], [-0.95, 0.95, -0.4, 0.62, -3.4, -2.35],
  [0.1, 0.75, 0.1, 0.44, 1.62, 1.96], [-0.45, 0.45, 0.1, 0.4, -2.36, -2.1], [-0.44, 0.44, 0.7, 1.02, 2.98, 3.4], [-0.44, 0.44, 0.7, 1.31, 3.4, 3.86],      // steps up fore and aft, over the windlass and onto the plank
  [0.94, 1.36, -0.4, 1.0, -2.35, 1.95], [-1.36, -0.94, -0.4, 1.0, -2.35, 1.95],                                                // her sides
  [0.8, 1.2, -0.4, 1.25, 1.95, 3.5], [-1.2, -0.8, -0.4, 1.25, 1.95, 3.5], [0.8, 1.2, -0.4, 1.25, -3.45, -2.35], [-1.2, -0.8, -0.4, 1.25, -3.45, -2.35],
  [0.42, 1.0, -0.4, 1.3, 3.4, 3.8], [-1.0, -0.42, -0.4, 1.3, 3.4, 3.8], [-0.95, 0.95, -0.4, 1.35, -3.6, -3.35],
  [0.58, 0.96, 0.1, 1.45, -2.12, -0.42], [-0.96, -0.58, 0.1, 1.45, -2.12, -0.42],                                              // shelves
  [0.46, 0.98, 0.1, 0.85, 0.78, 1.52], [-0.98, -0.46, 0.1, 0.6, 0.85, 1.4],                                                    // chests, rolls of cloth
  [-0.09, 0.09, 0.1, 6, 1.2, 1.38],                                                                                            // mast
  [-1.2, 1.2, 1.86, 2.0, -2.3, 0.75],                                                                                          // the roof, for heads
];
const BLOCKS: Block[] = SOLID.map(([minX, maxX, y0, y1, minZ, maxZ]) => ({ minX, maxX, y0, y1, minZ, maxZ, cam: false }));
const PLANK = { z: 3.8, y: 1.33 };

const V = new THREE.Vector3(), E = new THREE.Euler();
export type Mode = 'away' | 'coming' | 'here' | 'leaving';

/** The merchant's red-sailed boat: she comes in from the sea by herself, lies on the beach with her plank out, and sails again. One may walk about on her. */
export class Junk implements Mover {
  readonly root = new THREE.Group();
  readonly matrix = new THREE.Matrix4();
  readonly inverse = new THREE.Matrix4();
  readonly radius = 5;
  mode: Mode = 'away';
  private x = 0; private y = 0; private z = 0; private yaw = 0; private pitch = 0; private roll = 0;
  speed = 0;
  private hull: THREE.Group; private sail: THREE.Group; private plank: THREE.Group;
  private set_ = 1; private laid = 0;
  private wake = new Wake();
  private deck: Deck;
  private track: THREE.CatmullRomCurve3 | null = null; private along = 0; private length = 1;
  private old = new THREE.Matrix4(); private delta = new THREE.Matrix4();
  private spray = 0; private quiet = 99;

  constructor(private ctx: JunkCtx, props: Map<string, PropPart[]>) {
    const { mats, world } = ctx;
    this.hull = buildModel(props, mats, 'junk'); this.sail = buildModel(props, mats, 'junk_sail'); this.plank = buildModel(props, mats, 'junk_plank');
    this.sail.position.set(0, 2.2, 1.28);
    this.root.add(this.hull, this.sail, this.plank);
    this.plank.rotation.order = 'YXZ';
    this.root.visible = false;
    world.movers.push(this);
    // the plank's foot stands still on the sand; its upper end goes with the bow
    const foot = BERTH.z - PLANK.z - 1.97;
    this.deck = world.addDeck(BERTH.x, foot, world.terrainAt(BERTH.x, foot) + 0.06, BERTH.x, BERTH.z - PLANK.z + 0.1, PLANK.y + 0.03, -1, (t) => t * this.y, undefined, 0.5, 0.45);
    this.put(0);
  }

  get wakeMesh(): THREE.Mesh { return this.wake.mesh; }
  get at(): THREE.Vector3 { return this.root.position; }

  // ---- Mover
  near(): readonly Block[] { return this.mode === 'away' ? NONE : BLOCKS; }
  covers(p: THREE.Vector3): boolean {
    return this.mode !== 'away' && p.y > -0.6 && p.y < 7 && p.z > -3.6 && p.z < 3.85 && Math.abs(p.x) < (Math.abs(p.z) < 2.3 ? 1.36 : 1.1);
  }
  dry(p: THREE.Vector3): boolean { return p.y > -0.1; }

  get playerAboard(): boolean {
    const p = this.ctx.player;
    return this.mode !== 'away' && p.state !== 'swim' && this.covers(V.copy(p.pos).applyMatrix4(this.inverse)) && V.y > 0;
  }

  come(): void { if (this.mode === 'away') this.follow(IN, 'coming'); }
  leave(): void { if (this.mode === 'here') this.follow(OUT, 'leaving'); }
  /** She is simply there (a visit that was under way when the game was closed). */
  lie(): void { this.track = null; this.mode = 'here'; this.x = BERTH.x; this.z = BERTH.z; this.yaw = BERTH.yaw; this.set_ = 0; this.laid = 1; this.speed = 0; this.root.visible = true; }

  private follow(way: [number, number][], mode: Mode): void {
    this.track = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    this.length = this.track.getLength(); this.along = 0; this.mode = mode; this.speed = mode === 'coming' ? 7 : 0;
    this.root.visible = true;
    if (mode === 'coming') { const a = this.track.getPointAt(0), t = this.track.getTangentAt(0); this.x = a.x; this.z = a.z; this.yaw = Math.atan2(t.x, t.z); this.set_ = 1; this.laid = 0; }
  }

  /** Before the player moves. Returns what has just happened. */
  before(dt: number, time: number): 'landed' | 'gone' | null {
    if (this.mode === 'away') return null;
    const pl = this.ctx.player, aboard = pl.state !== 'fly' && this.playerAboard, yaw0 = this.yaw;
    let news: 'landed' | 'gone' | null = null;
    this.old.copy(this.matrix);
    this.set_ = ease(this.set_, this.mode === 'coming' && this.length - this.along > 34 || this.mode === 'leaving' && this.along > 5 ? 1 : 0, 0.7, dt);
    this.laid = clamp(this.laid + (this.mode === 'here' ? dt : -dt) * 0.6, 0, 1);
    if (this.track && (this.mode === 'coming' || this.laid <= 0)) {
      const left = this.length - this.along, top = this.mode === 'coming' ? clamp(0.55 + left * 0.11, 0.55, 8) : clamp(0.5 + this.along * 0.09, 0.5, 8);
      this.speed = ease(this.speed, top, 0.9, dt);
      this.along = Math.min(this.length, this.along + this.speed * dt);
      const u = this.along / this.length, p = this.track.getPointAt(u, V);
      this.x = p.x; this.z = p.z;
      const t = this.track.getTangentAt(clamp(u + 3 / this.length, 0, 1), V), way = Math.atan2(t.x, t.z);
      // she backs off the sand, then turns her bow to the sea
      const want = this.mode === 'coming' ? (left < 14 ? BERTH.yaw : way) : this.along < 12 ? BERTH.yaw : way;
      this.yaw += clamp(wrap(want - this.yaw), -0.42, 0.42) * Math.min(1, dt * 1.3);
      if (u >= 1) {
        this.track = null; this.speed = 0;
        if (this.mode === 'coming') { this.mode = 'here'; this.x = BERTH.x; this.z = BERTH.z; news = 'landed'; }
        else { this.mode = 'away'; this.root.visible = false; this.deck.half = -1; return 'gone'; }
      }
    }
    if (this.mode === 'here') this.yaw = ease(this.yaw, this.yaw + wrap(BERTH.yaw - this.yaw), 2, dt);
    this.float(dt, time);
    this.put(dt);
    if (aboard) {
      this.delta.copy(this.old).invert().premultiply(this.matrix);
      V.copy(pl.pos).applyMatrix4(this.delta).sub(pl.pos);
      pl.pos.add(V); pl.yaw += wrap(this.yaw - yaw0);
      this.ctx.rig.carry(V.x, V.y, V.z, wrap(this.yaw - yaw0));
    }
    return news;
  }

  private float(dt: number, time: number): void {
    const w = this.ctx.world, s = Math.sin(this.yaw), c = Math.cos(this.yaw), calm = this.mode === 'here' ? 0.45 : 0.85, k = 1 - Math.exp(-dt * 2.4);
    const at = (lx: number, lz: number) => { const h = w.waterAt(this.x + lx * c + lz * s, this.z - lx * s + lz * c, time); return h < -1e8 ? 0 : h; };
    const mid = at(0, 0), bow = at(0, 3), stern = at(0, -3), port = at(1.1, 0), star = at(-1.1, 0);
    this.y += (0.06 + (mid + bow + stern) / 3 * calm - this.y) * k;
    this.pitch += (clamp((stern - bow) / 6, -0.12, 0.12) * calm - this.speed * 0.002 - this.pitch) * k;
    this.roll += (clamp((port - star) / 2.2, -0.16, 0.16) * calm * 0.6 - this.roll) * k;
  }

  private put(_dt: number): void {
    this.root.position.set(this.x, this.y, this.z);
    this.root.quaternion.setFromEuler(E.set(this.pitch, this.yaw, this.roll, 'YXZ'));
    this.root.updateMatrix();
    this.matrix.copy(this.root.matrix); this.inverse.copy(this.matrix).invert();
    this.sail.scale.y = 0.32 + 0.68 * this.set_;
    this.sail.rotation.y = 0.32 * this.set_;
    // the plank rides on the foredeck at sea and is run out over the bow when she has landed
    const g = this.laid * this.laid * (3 - 2 * this.laid);
    this.plank.position.set(0.5 * (1 - g), PLANK.y + 0.06 * (1 - g), 1.75 + (PLANK.z - 1.75) * g);
    this.plank.rotation.x = -0.5 * (1 - g) + 0.11 * g;
    this.deck.half = this.mode === 'here' && this.laid > 0.95 ? 0.36 : -1;
  }

  /** After the player has moved: foam, wake, and no swimmer inside her hull. */
  after(dt: number, time: number, cam: THREE.Vector3): void {
    if (this.mode === 'away' && (this.quiet += dt) > 20) return;
    if (this.mode !== 'away') this.quiet = 0;
    const { player: pl, puffs, synth } = this.ctx, s = Math.sin(this.yaw), c = Math.cos(this.yaw), moving = this.mode !== 'away' && this.speed > 1;
    this.wake.update(time, this.x - s * 3.4, this.z - c * 3.4, c * 0.9, -s * 0.9, moving ? clamp(this.speed / 10, 0, 0.75) : 0, (x, z) => { const h = this.ctx.world.waterAt(x, z, time); return h < -1e8 ? 0 : h; });
    if (pl.state === 'swim' && this.mode !== 'away') {
      V.copy(pl.pos).applyMatrix4(this.inverse);
      if (Math.abs(V.x) < 1.6 && Math.abs(V.z) < 3.9 && V.y > -2) { const k = V.x >= 0 ? 1 : -1; pl.pos.x += c * k * dt * 4; pl.pos.z -= s * k * dt * 4; }
    }
    if (!moving || Math.hypot(cam.x - this.x, cam.z - this.z) > 90) return;
    this.spray -= dt * this.speed;
    if (this.spray < 0) {
      this.spray = 1.4;
      for (const k of [1, -1]) puffs.emit(this.x + s * 3.3 + c * k * 0.8, this.y + 0.25, this.z + c * 3.3 - s * k * 0.8, c * k * 0.8, 0.7 + this.speed * 0.08, -s * k * 0.8, 0.12, 0.5, 0.5, 0.94, 0.98, 1, 0.4, 1.4, 4);
      if (Math.random() < 0.12) synth.swash(this.x, 0.3, this.z, 0.35);
    }
  }
}
const NONE: Block[] = [];
