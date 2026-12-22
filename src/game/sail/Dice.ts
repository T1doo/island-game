import * as THREE from 'three';
import { smooth } from '../play/kit';
import type { SailCtx } from './ctx';
import { buildModel, Many } from './materials';
import type { Ship } from './Ship';

/** The mess table on the gun deck (`table` in tools/boats/gundeck.py): the height of its top, and where along it the dice are. */
const TOP = 1.651, Z = 3.4, DICE = 5;
/** how far off the middle of the table the mat lies for whoever sits there, where the cup stands beside it, its half width at the grip */
const NEAR = 0.2, ASIDE = 0.215, GRIP = { y: 0.075, r: 0.062 };
/** seconds: the hand on the cup, the cup over the dice, shaken until, still until, lifted off and set down, the hand gone */
const T = { grab: 0.4, over: 0.95, shake: 2.35, rest: 2.75, aside: 3.45, end: 3.85 };
const UP = new THREE.Vector3(0, 1, 0);
/** what turns each number up: +Y 1, -Y 6, +Z 2, -Z 5, +X 3, -X 4 (`dice` in gundeck.py) */
const FACES = ([[0, 0], [-Math.PI / 2, 0], [0, Math.PI / 2], [0, -Math.PI / 2], [Math.PI / 2, 0], [Math.PI, 0]] as const).map(([x, z]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z)));
const NAMES = ['散牌', '一对', '两对', '三条', '顺子', '葫芦', '四条', '五个一样！'];

/** How good a throw is: an index into NAMES. */
export function rank(dice: readonly number[]): number {
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) n[d]++;
  const most = Math.max(...n), pairs = n.filter((c) => c === 2).length;
  if (most === 5) return 7;
  if (most === 4) return 6;
  if (most === 3) return pairs ? 5 : 3;
  if (most === 1 && (!n[1] || !n[6])) return 4;
  return pairs;
}

/** The dice on the crew's table: whoever sits down beside them takes the leather cup, rattles it over the mat and lifts it off. */
export class Dice {
  /** how close the camera comes to the table (0..1) */
  close = 0;
  private group = new THREE.Group(); private cup: THREE.Group; private dice: Many;
  private shown: number[] = [6, 3, 3, 1, 5];
  private turns = [0.3, 1.9, 0.8, 2.6, 1.2];
  private t = -1;
  /** 1 to port, -1 to starboard: the side the mat was last drawn to */
  private side = 1; private x = NEAR; private rattle = 0; private seated = false;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  private ahead = new THREE.Vector3(); private up = new THREE.Vector3();

  constructor(private ctx: SailCtx, private ship: Ship) {
    const { props, mats } = ctx;
    this.cup = buildModel(props, mats, 'dice_cup', false);
    this.dice = new Many(props, mats, 'die', DICE, { cast: false });
    this.group.add(buildModel(props, mats, 'dice_mat', false), this.cup, ...this.dice.meshes);
    ship.root.add(this.group);
  }

  /** The player sits at the table, within reach of the mat. */
  private get here(): boolean {
    const pl = this.ctx.player;
    if (pl.posing !== 'chair' && pl.posing !== 'chairTable') return false;
    const l = this.ship.toLocal(pl.pos, this.p);
    return Math.abs(l.z - Z) < 0.3 && Math.abs(l.x) < 1 && l.y > 0.5 && l.y < 1.8;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.seated) return;
    hint(this.t < 0 ? '水手们的骰子 · 按 E 摇一把 · 按移动键起身' : '按移动键起身');
    if (this.t < 0) offer('摇骰子', () => { this.t = 0; });
  }

  private roll(): void {
    this.shown = this.shown.map(() => 1 + Math.floor(Math.random() * 6));
    this.turns = this.turns.map(() => Math.random() * Math.PI * 2);
  }

  private tell(): void {
    const { store, notify } = this.ctx, r = rank(this.shown), old = store.get('dice.best');
    // (kept one higher than the rank, so that 0 means never thrown)
    if (r + 1 > old) store.set('dice.best', r + 1);
    notify(`${[...this.shown].sort((a, b) => a - b).join(' ')}：${NAMES[r]}${old && r + 1 > old ? ' · 到现在最好的一把' : ''}`);
  }

  /** Call after the player's own update: the hand follows the cup. */
  update(dt: number, cam: THREE.Vector3): void {
    const { player: pl, synth } = this.ctx, was = this.seated;
    this.seated = this.here;
    if (this.seated && !was) {
      this.side = this.ship.toLocal(pl.pos, this.p).x > 0 ? 1 : -1;
      if (pl.posing === 'chair') pl.poseSwap('chairTable');
      this.ctx.face(this.ship.yaw - this.side * Math.PI / 2, 0.6, 0.85);
    }
    if (!this.seated) this.t = -1;                              // got up in the middle of it: everything is back in its place
    this.close += ((this.seated ? 1 : 0) - this.close) * (1 - Math.exp(-dt * 3.5));
    const near = this.ship.toWorld(0, TOP, Z, this.p).distanceTo(cam) < 16;
    this.group.visible = near; this.dice.visible = near;
    if (!near && !this.seated) return;

    const before = this.t, t = this.t < 0 ? -1 : (this.t += dt), past = (at: number) => before >= 0 && before < at && t >= at, s = this.side;
    this.x += (s * NEAR - this.x) * (1 - Math.exp(-dt * 6));
    this.group.position.set(this.x, TOP, Z);
    // the cup: beside the mat at the right hand, over the dice, round and round on the mat, and off again
    const over = t < 0 ? 0 : smooth(T.grab, T.over, t) * (1 - smooth(T.rest, T.aside, t)), busy = t < 0 ? 0 : smooth(T.over, T.over + 0.2, t) * (1 - smooth(T.shake - 0.15, T.shake, t));
    const a = t * 17, c = this.cup.position;
    c.set(busy * 0.038 * Math.sin(a), Math.sin(Math.min(1, over) * Math.PI) * 0.13 + busy * 0.012 * Math.abs(Math.sin(a * 0.9)), -s * ASIDE * (1 - over) + busy * 0.045 * Math.cos(a * 0.93));
    if (over > 0.99) c.y += 0.003;
    this.cup.rotation.set(busy * 0.1 * Math.cos(a), 0, busy * 0.1 * Math.sin(a));
    if (past(T.shake)) this.roll();
    if (past(T.over) || past(T.shake)) this.sound(() => synth.thunk(this.p.x, this.p.y, this.p.z, 0.35));
    if (busy > 0.5 && (this.rattle -= dt) < 0) { this.rattle = 0.055 + Math.random() * 0.05; this.sound(() => synth.clack(this.p.x, this.p.y, this.p.z, 1.9 + Math.random() * 0.8, 0.28)); }
    if (past(T.aside)) { this.sound(() => synth.thunk(this.p.x, this.p.y, this.p.z, 0.25)); this.tell(); }

    for (let i = 0; i < DICE; i++) {
      const b = i * Math.PI * 2 / DICE + this.turns[0], r = 0.031 + 0.004 * Math.sin(this.turns[i] * 5);
      this.q.setFromAxisAngle(UP, this.turns[i]).multiply(FACES[this.shown[i] - 1]);
      this.dice.set(i, this.m.compose(this.p.set(r * Math.cos(b), 0.015, r * Math.sin(b)).addScaledVector(c, busy), this.q, this.one));
    }

    if (t >= 0) {
      const w = smooth(0.05, T.grab, t) * (1 - smooth(T.aside, T.end, t)), m = this.ship.matrix, ch = pl.character;
      this.ahead.set(-s, 0, 0).transformDirection(m); this.up.copy(UP).transformDirection(m);
      this.ship.toWorld(this.x + c.x, TOP + c.y + GRIP.y, Z + c.z - s * GRIP.r, this.p);
      ch.reach('R', this.p, { palm: true, stick: this.up, knuckles: this.ahead, weight: w });
      ch.fingers('R', 0.55, w);
      if (t > T.end) this.t = -1;
    }
  }

  private sound(play: () => void): void { this.ship.toWorld(this.x, TOP, Z, this.p); play(); }
}
