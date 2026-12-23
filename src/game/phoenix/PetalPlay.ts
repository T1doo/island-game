import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Contact } from '../../player/Touch';
import { OLD, HEAPS } from '../../world/phoenix/plan';
import type { Valley } from '../../world/phoenix/Valley';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from '../play/kit';
import type { Swings } from '../play/Swings';
import { AHEAD, Knees, LEFT, UP } from '../turtles/kneel';
import { handful, PetalFall } from './PetalFall';

/** Seconds on the knees: the hands are down beside the heap, have come together under the petals, are up at the chest. */
const DOWN = 0.75, CLOSED = 1.45, UPON = 2.35, KNEEL = 2.6;
/** Seconds of the throw: the hands dip, let go, are wide open over the head, come down. */
const DIP = 0.26, GO = 0.5, WIDE = 0.72, SINK = 1.7, END = 2.15;

const H = new THREE.Vector3(), V = new THREE.Vector3();

/** What can be done in 凤凰花谷 besides swinging: scoop up a double handful of fallen petals and throw them into the air. Swinging high shakes more out of the old tree. */
export class PetalPlay implements Toy {
  readonly fall: PetalFall;
  private knees: Knees;
  private full: THREE.Group[];
  /** petals in the hands: golden or red */
  private load: { gold: boolean } | null = null;
  private stage: 'none' | 'scoop' | 'hold' | 'throw' = 'none';
  private t = 0; private away = 0;
  private eyes = new THREE.Vector3();
  private high = 0;

  constructor(private ctx: PlayCtx, valley: Valley, private swings: Swings) {
    this.fall = new PetalFall(ctx, valley);
    this.knees = new Knees(ctx);
    this.full = [false, true].map((gold) => {
      const name = gold ? 'handfulGold' : 'handfulRed';
      ctx.models.add(name, () => handful(gold));
      const g = ctx.models.spawn(name);
      g.visible = false; ctx.group.add(g);
      return g;
    });
  }

  get busy(): boolean { return this.stage !== 'none'; }

  offer(player: Player): Offer | null {
    if (this.busy || this.knees.busy || player.state !== 'ground') return null;
    const p = player.pos, heap = HEAPS.find((h) => Math.hypot(h.x - p.x, h.z - p.z) < 1.55);
    if (!heap || Math.abs(this.ctx.world.terrainAt(heap.x, heap.z) - p.y) > 1.2) return null;
    return { text: '捧起一把落花', act: () => this.scoop(heap) };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.stage === 'hold') { offer('往上一撒', () => this.toss()); hint('E 往上一撒 · 走开就从指缝里漏掉'); } else if (this.stage === 'scoop') hint('两只手捧起来…');
  }

  /** Both hands together, hollow, under what lies in them, the middle of it at H. `open`: how far they are apart. */
  private cup(s: 1 | -1, c: Contact, open: number): void {
    c.fist = false; c.weight = 1; c.curl = 0.4 - 0.28 * open;
    c.at.copy(H).addScaledVector(LEFT, s * (0.05 + 0.13 * open)).addScaledVector(AHEAD, -0.02).addScaledVector(UP, -0.012);
    c.into.copy(UP).addScaledVector(LEFT, -s * (0.5 + 0.9 * open)).normalize();
    c.fingers.copy(AHEAD).addScaledVector(LEFT, -s * 0.35 * (1 - open)).addScaledVector(UP, -0.5 * open);
  }
  /** In front of the chest, where they are carried and looked at. */
  private chest(out: THREE.Vector3): THREE.Vector3 {
    const pl = this.ctx.player, h = pl.character.height, own = pl.character.headless;
    return out.copy(pl.pos).addScaledVector(UP, h * (own ? 0.66 : 0.7)).addScaledVector(AHEAD, own ? 0.36 : 0.3);
  }

  private scoop(heap: (typeof HEAPS)[number]): void {
    const { world, audio } = this.ctx, y = world.terrainAt(heap.x, heap.z), at = { x: heap.x, y: y + 0.08, z: heap.z }, g = this.full[heap.gold ? 1 : 0];
    this.stage = 'scoop'; this.load = { gold: !!heap.gold };
    const hand = (s: 1 | -1) => (t: number, c: Contact) => {
      const pl = this.ctx.player, up = smooth(CLOSED + 0.05, UPON, t), open = 1 - smooth(DOWN, CLOSED, t);
      // down on both sides of the heap, together under it, and up with it
      H.set(at.x, at.y + 0.02 - 0.03 * smooth(DOWN, CLOSED, t) + 0.12 * (1 - smooth(0.2, DOWN, t)), at.z);
      V.copy(pl.pos).addScaledVector(UP, 0.62).addScaledVector(AHEAD, 0.38);
      H.lerp(V, up);
      this.cup(s, c, open);
    };
    this.knees.start({ at, seconds: KNEEL, far: 0.64, hands: { R: hand(-1), L: hand(1) },
      run: (t, was) => {
        if (was < CLOSED - 0.25 && t >= CLOSED - 0.25) { audio.playAt('step_leaves', at.x, at.y, at.z, 0.4, 3, 16, 1.25); this.fall.shake(at.x, at.y + 0.1, at.z, 0.2, 5, heap.gold ? 1 : 0); }
        g.visible = t > CLOSED - 0.1;
        g.scale.setScalar(0.55 + 0.45 * smooth(CLOSED - 0.1, CLOSED + 0.25, t));
        g.position.copy(H).addScaledVector(UP, 0.006); g.rotation.y = this.ctx.player.yaw;
        // a few slip away on the way up
        if (was < 1.8 && t >= 1.8) this.fall.shake(H.x, H.y, H.z, 0.08, 4, heap.gold ? 1 : 0);
      },
      done: (ok) => { if (ok) this.hold(); else this.letGo(false); } });
  }

  /** On the feet again, the petals in both hands. */
  private hold(): void {
    const pl = this.ctx.player;
    pl.startPose('idle', { yaw: pl.yaw, lock: true });
    if (pl.state !== 'pose') { this.letGo(true); return; }
    this.stage = 'hold'; this.t = 0;
    AHEAD.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)); LEFT.set(Math.cos(pl.yaw), 0, -Math.sin(pl.yaw));
    const hand = (s: 1 | -1) => (_t: number, c: Contact) => { if (this.stage === 'throw') this.throwing(s, c); else { this.chest(H); H.y += 0.006 * Math.sin(this.t * 1.9); this.cup(s, c, 0); } };
    pl.touch.start({ seconds: 1e4, bow: 0.12, eyes: this.eyes, R: hand(-1), L: hand(1), held: () => this.carry() });
    this.chest(this.eyes);
    this.ctx.face(pl.yaw, undefined, 0.45);
  }

  /** Once the arms are where they belong: what lies in them. */
  private carry(): void {
    if (!this.load || (this.stage === 'throw' && this.t > GO)) return;
    const g = this.full[this.load.gold ? 1 : 0];
    if (this.stage === 'throw') this.lift(this.t); else { this.chest(H); H.y += 0.006 * Math.sin(this.t * 1.9); }
    g.visible = true; g.scale.setScalar(1); g.position.copy(H).addScaledVector(UP, 0.006); g.rotation.y = this.ctx.player.yaw;
  }

  /** The way of the hands during the throw: a dip, then up over the head. */
  private lift(t: number): void {
    const h = this.ctx.player.character.height;
    this.chest(H).addScaledVector(UP, -0.13 * smooth(0, DIP, t) + (h * 0.42 + 0.13) * smooth(DIP, WIDE, t)).addScaledVector(AHEAD, 0.06 * smooth(DIP, WIDE, t));
  }
  private throwing(s: 1 | -1, c: Contact): void {
    const t = this.t, back = smooth(SINK, END, t);
    this.lift(t);
    const open = smooth(GO - 0.06, WIDE + 0.1, t);
    this.cup(s, c, open * 0.75);
    c.at.addScaledVector(LEFT, s * 0.16 * open).addScaledVector(UP, -0.55 * back);
    c.into.copy(UP).addScaledVector(LEFT, -s * 0.35).normalize(); c.fingers.copy(AHEAD).addScaledVector(LEFT, s * 0.7 * open).addScaledVector(UP, 0.4 * open);
    c.weight = 1 - back;
  }

  private toss(): void {
    if (this.stage !== 'hold') return;
    this.stage = 'throw'; this.t = 0;
  }

  /** The petals are gone from the hands. `spill`: they fall where the player stands. */
  private letGo(spill: boolean): void {
    const pl = this.ctx.player;
    if (spill && this.load) { this.chest(H); this.fall.shake(H.x, H.y, H.z, 0.14, 26, this.load.gold ? 1 : 0); }
    for (const g of this.full) g.visible = false;
    if (this.stage !== 'none') pl.touch.stop();
    if (pl.state === 'pose' && this.stage !== 'scoop') pl.endPose(pl.pos.x, pl.pos.z);
    this.stage = 'none'; this.load = null; this.away = 0;
  }

  update(dt: number, time: number, input: Input | null): void {
    this.knees.update(dt);
    this.shaken();
    this.t += dt;
    const pl = this.ctx.player;
    if (this.stage === 'hold' || this.stage === 'throw') {
      if (pl.state !== 'pose') this.letGo(this.stage === 'hold' || this.t < GO);
      else if (this.stage === 'hold') {
        this.chest(this.eyes);
        const go = input ? Math.hypot(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY) > 0.4 : false;
        this.away = go && this.t > 0.5 ? this.away + dt : 0;
        if (this.away > 0.15) this.letGo(true);
      } else {
        const was = this.t - dt, { audio } = this.ctx;
        this.eyes.copy(pl.pos).addScaledVector(AHEAD, 1.1).addScaledVector(UP, pl.character.height * (0.75 + 0.75 * smooth(DIP, WIDE, this.t) - 0.55 * smooth(SINK - 0.2, END, this.t)));
        if (was < GO && this.t >= GO && this.load) {
          this.lift(GO);
          this.fall.burst(H, pl.yaw, this.load.gold ? 1 : 0, 140);
          for (const g of this.full) g.visible = false;
          audio.playAt('whoosh', H.x, H.y, H.z, 0.22, 3, 16, 1.5); audio.playAt('brush_bush', H.x, H.y, H.z, 0.4, 3, 18, 1.35);
          this.ctx.store.set('phoenix.thrown', this.ctx.store.get('phoenix.thrown') + 1);
        }
        if (this.t >= END) this.letGo(false);
      }
    }
    this.fall.update(dt, time);
  }

  /** At both ends of a high swing the old tree lets go of some petals. */
  private shaken(): void {
    const s = this.swings.rattan;
    if (!s) { this.high = 0; return; }
    const side = Math.sign(s.angle), far = Math.abs(s.angle);
    if (far > 0.5 && side !== this.high && Math.sign(s.speed) !== side) {
      this.high = side;
      const y = s.pivotY + 1.1, n = Math.round(12 + 60 * (far - 0.5));
      this.fall.shake(s.x + (OLD.x - s.x) * 0.2, y, s.z + (OLD.z - s.z) * 0.2, 4.2, n, 0);
      this.ctx.audio.playAt('brush_bush', s.x, y, s.z, 0.35, 5, 24, 0.9);
    } else if (far < 0.3) this.high = 0;
  }
}
