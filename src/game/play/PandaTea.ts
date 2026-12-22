import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { MAZE_AT, PANDAS } from '../../world/Maze';
import type { Block } from '../../world/World';
import type { Offer } from '../Interact';
import type { PlayCtx } from './kit';
import { Walkup } from './walkup';

/** The table's place in the court, how far from it one sits, and the three who are at it (angle about the table, 0 = south). The mat to the north is free. */
const AT = { x: MAZE_AT.x - 0.25, z: MAZE_AT.z + 1.95 }, SEAT = 0.93, GUESTS = [-Math.PI / 2, 0, Math.PI / 2];
/** Measures of the models (tools/blender/wood_pandas.py): top of the table, height of a mat, height of a panda's seat over its foot. */
const TOP = 0.27, MAT = 0.045, RUMP = 0.155, CUP = 1.25;
/** The free guest's cup on the table, from its middle. */
const MINE = { x: -0.13, z: -0.3 }, SIPS = 3;
/** A sip: hand on the cup, at the lips, tipped, down again, let go. */
const TAKE = 0.6, LIPS = 1.5, TIPPED = 1.95, LOWER = 2.5, DOWN = 3.3, LET = 3.6;
/** How each finds the table when it was out of sight for a moment: how far each guest looks round to the visitor, whose cup stands on the table, where the pot is (angle and distance). */
const SCENES: { turn: number[]; down: number; pot: [number, number] }[] = [
  { turn: [0, 0, 0], down: -1, pot: [2.5, 0.06] }, { turn: [0, 0.75, 0], down: 1, pot: [0.35, 0.2] },
  { turn: [1, 1, 1], down: -1, pot: [Math.PI + 0.5, 0.2] }, { turn: [0.3, 0, 0.9], down: 0, pot: [-1.35, 0.2] },
];
const smooth = THREE.MathUtils.smoothstep;
const P = new THREE.Vector3(), M = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The three stone pandas of the maze. As a rule each sits in its dead end. Once somebody has found all three, they are
 * found on some later mornings round a small table by the gong, with a place kept free. Nobody has ever seen them move.
 */
export class PandaTea {
  /** they sit at the table today */
  party = false;
  private pandas: THREE.Group[]; private canes: THREE.Group[]; private cups: THREE.Group[]; private fills: THREE.Group[]; private pot: THREE.Group;
  private table = new THREE.Group(); private solids: { home: Block; here: Block }[]; private slab: Block;
  private y: number; private day = -1; private walk: Walkup;
  private scene = 0; private unseen = 0; private missed = 0;
  /** the visitor sits at the table; seconds into a sip (or -1), what is left in the cup */
  private sits = false; private sip = -1; private left = SIPS;

  constructor(private ctx: PlayCtx, private group: THREE.Group, private today: () => number) {
    const { models: m, world: w } = ctx, y = this.y = w.terrainAt(MAZE_AT.x, MAZE_AT.z);
    this.pandas = PANDAS.map(() => m.spawn('stonePanda')); this.canes = PANDAS.map(() => m.spawn('pandaCane'));
    this.cups = [0, 1, 2, 3].map(() => m.spawn('teaCup')); this.fills = [0, 1, 2, 3].map(() => m.spawn('teaFill')); this.pot = m.spawn('teaPot');
    this.cups.forEach((c, i) => { c.scale.setScalar(CUP); this.fills[i].scale.set(0.031, 1, 0.031); this.fills[i].position.y = 0.036; c.add(this.fills[i]); });
    this.pot.scale.setScalar(1.35);
    const slab = m.spawn('pandaTable'); slab.position.set(AT.x, y, AT.z); slab.rotation.y = 0.4;
    this.table.add(slab, this.pot, ...this.cups);
    for (const a of [...GUESTS, Math.PI]) { const g = m.spawn('pandaMat'); g.position.set(AT.x + Math.sin(a) * SEAT, y, AT.z + Math.cos(a) * SEAT); g.rotation.y = a * 1.7; this.table.add(g); }
    group.add(...this.pandas, ...this.canes, this.table);
    const block = (x: number, z: number, r: number, h: number) => w.addBlock({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, y0: y - 0.5, y1: y + h });
    this.solids = PANDAS.map((e, i) => ({ home: block(e.x - Math.sin(e.yaw) * 0.45, e.z - Math.cos(e.yaw) * 0.45, 0.27, 1.08), here: block(AT.x + Math.sin(GUESTS[i]) * SEAT, AT.z + Math.cos(GUESTS[i]) * SEAT, 0.25, 0.95) }));
    this.slab = block(AT.x, AT.z, 0.33, TOP);
    this.walk = new Walkup(ctx.player, (x, z, h) => w.groundAt(x, z, h));
    this.morning();
  }

  get busy(): boolean { return this.walk.busy || this.sits; }

  /** The visitor sits at the table: the camera stays inside the court. */
  get close(): boolean { return this.sits; }

  /** Where they are today: at the table the first day after all three were found, later on three days in ten. */
  private morning(): void {
    this.day = this.today();
    const s = this.ctx.store, h = Math.sin(this.day * 57.3 + 1.9) * 43758.5;
    if (s.get('maze.pandas') === 7 && s.get('maze.tea', -1) < 0) s.set('maze.tea', this.day);
    const found = s.get('maze.tea', -1), met = s.get('maze.party', -1);
    this.party = found >= 0 && this.day > found && (met < 0 || met === this.day || h - Math.floor(h) < 0.3);
    this.scene = 0; this.left = SIPS; this.unseen = this.missed = 0;
    this.slab.off = !this.party;
    for (const s of this.solids) { s.home.off = this.party; s.here.off = !this.party; }
    this.arrange();
  }

  /** All three have been patted: from tomorrow on they may be somewhere else. */
  found(): void { this.ctx.store.set('maze.tea', this.today()); }

  private arrange(): void {
    const s = SCENES[this.scene], v = this.ctx.player.pos, y = this.y;
    PANDAS.forEach((e, i) => {
      const g = this.pandas[i], c = this.canes[i], sx = Math.sin(e.yaw), cz = Math.cos(e.yaw), hx = e.x - sx * 0.45, hz = e.z - cz * 0.45;
      if (!this.party) {
        g.position.set(hx, y, hz); g.rotation.y = e.yaw;
        c.position.set(hx + sx * 0.335 + cz * 0.02, y + 0.58, hz + cz * 0.335 - sx * 0.02); c.rotation.set(0, e.yaw, 0.464, 'YXZ');
        return;
      }
      // the cane waits on the block
      c.position.set(hx, y + RUMP + 0.022, hz); c.rotation.set(0, e.yaw + 0.35 - i * 0.3, 0, 'YXZ');
      const a = GUESTS[i], x = AT.x + Math.sin(a) * SEAT, z = AT.z + Math.cos(a) * SEAT, to = a + Math.PI, look = THREE.MathUtils.clamp(turn(Math.atan2(v.x - x, v.z - z) - to), -1.1, 1.1) * s.turn[i];
      g.position.set(x, y + MAT - RUMP, z); g.rotation.y = to + look;
      if (s.down === i) this.cups[i].position.set(AT.x + Math.sin(a + 0.25) * 0.3, y + TOP, AT.z + Math.cos(a + 0.25) * 0.3);
      else this.cups[i].position.set(x + Math.sin(to + look) * 0.335, y + MAT - RUMP + 0.475, z + Math.cos(to + look) * 0.335);
    });
    this.pot.position.set(AT.x + Math.sin(s.pot[0]) * s.pot[1], y + TOP, AT.z + Math.cos(s.pot[0]) * s.pot[1]); this.pot.rotation.y = s.pot[0] * 1.3 + 0.4;
    this.rest();
  }

  /** The visitor's cup in its place. */
  private rest(): void {
    this.cups[3].position.set(AT.x + MINE.x, this.y + TOP, AT.z + MINE.z); this.cups[3].rotation.set(0, 0, 0);
    this.level();
  }
  private level(): void { const k = this.left / SIPS; this.fills[3].visible = this.left > 0; this.fills[3].position.y = 0.016 + 0.02 * k; this.fills[3].scale.setScalar(0.022 + 0.009 * k); }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (!this.party || this.busy || Math.hypot(p.x - AT.x, p.z - AT.z + SEAT) > 0.75) return null;
    return { text: '坐下喝杯茶', act: () => {
      const x = AT.x, z = AT.z - SEAT - 0.04;
      if (player.state !== 'ground') return;
      this.walk.start({ x, z, yaw: 0 }, () => { player.startPose('e_meditate', { x, z, y: this.y + MAT, yaw: 0 }); this.sits = true; });
      this.ctx.face(0, 0.3, player.character.headless ? 0 : 0.5);
    } };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.sits) return;
    if (this.sip < 0 && this.left > 0) offer('喝一口茶', () => this.drink());
    hint(this.left > 0 ? '喝茶中 · 按移动键起身' : '茶喝完了 · 按移动键起身');
  }

  private drink(): void {
    const pl = this.ctx.player, cup = this.cups[3], home = new THREE.Vector3(AT.x + MINE.x, this.y + TOP, AT.z + MINE.z), side = 0.05;
    if (this.sip >= 0) return;
    this.sip = 0;
    pl.touch.start({
      seconds: LET, eyes: null, bow: 0.5,
      R: (t, c) => {
        const up = smooth(t, TAKE + 0.1, LIPS) * (1 - smooth(t, LOWER, DOWN)), tip = smooth(t, LIPS - 0.05, TIPPED) * (1 - smooth(t, LOWER - 0.15, LOWER + 0.2));
        // the rim comes to the lips from below, and the foot of the cup is lifted
        pl.character.mouth(M); M.z += 0.045; M.y -= 0.05 - tip * 0.018;
        P.lerpVectors(home, M, up); P.y += Math.sin(up * Math.PI) * 0.03;
        Q.setFromEuler(E.set(-tip * 0.85, 0, 0));
        cup.position.copy(P); cup.quaternion.copy(Q);
        c.fist = true; c.curl = 0.62; c.at.set(-side, 0.026 * CUP, 0).applyQuaternion(Q).add(P); c.into.set(0.15, 1, 0).applyQuaternion(Q); c.fingers.set(0.75, 0, 0.66);
      },
    });
  }

  update(dt: number, far: number): void {
    const { player: pl, camera, store } = this.ctx, p = pl.pos;
    this.walk.update(dt);
    for (const g of this.pandas) g.visible = far < 70;
    for (const g of this.canes) g.visible = far < 70;
    this.table.visible = this.party && far < 70;
    if (far > 45 && this.today() !== this.day) this.morning();
    if (this.sits && pl.posing !== 'e_meditate') { this.sits = false; if (this.sip >= 0) { this.sip = -1; pl.touch.stop(); this.rest(); } }
    if (this.sip >= 0) {
      const was = this.sip, t = this.sip += dt;
      if (was < TIPPED && t >= TIPPED) { this.left--; this.level(); this.ctx.audio.playAt('gulp', p.x, p.y + 0.7, p.z, 0.4, 2, 12); }
      if (t > LET) { this.sip = -1; this.rest(); }
    }
    if (!this.party || far > 14) return;
    // whatever changes at the table changes while nobody looks
    const m = camera.matrixWorld.elements, seen = this.pandas.some((g) => { P.set(g.position.x, this.y + 0.5, g.position.z).project(camera); return P.z < 1 && Math.abs(P.x) < 1.25 && Math.abs(P.y) < 1.35; });
    const near = Math.abs(p.x - MAZE_AT.x) < 3.9 && Math.abs(p.z - MAZE_AT.z) < 3.9;
    if (seen && near && store.get('maze.party', -1) !== this.day && Math.hypot(m[12] - AT.x, m[14] - AT.z) < 9) store.set('maze.party', this.day);
    if (seen || !near || this.sip >= 0) { if (seen && this.unseen > 0) this.missed = 0; this.unseen = 0; return; }
    this.unseen += dt;
    if (this.unseen > 1.1 && !this.missed) {
      this.missed = 1; this.scene = (this.scene + 1) % SCENES.length; this.left = SIPS;
      this.arrange();
      this.ctx.synth.clack(AT.x, this.y + TOP, AT.z, 2.6, 0.22);
    }
  }
}
