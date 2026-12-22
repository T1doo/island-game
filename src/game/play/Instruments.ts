import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { Character } from '../../player/Character';
import { BELL, bellLogAt, bellRise } from '../../player/character/acts';
import type { PlayCtx, Toy } from './kit';
import { Walkup } from './walkup';

export interface BellSpot { x: number; y: number; z: number; yaw: number }
/** Where to stand to ring it, with the log on the right. */
export function ringerPlace(b: BellSpot): { x: number; y: number; z: number; yaw: number } {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = LOG_X + PULL_X + BELL.ahead, z = BELL.side;
  return { x: b.x + x * c + z * s, y: b.y + FLOOR, z: b.z - x * s + z * c, yaw: b.yaw - Math.PI / 2 };
}
interface Bell extends BellSpot {
  /** somebody else than the player at the rope */
  by: { character: Character; holds: () => boolean } | null;
  body: THREE.Group; log: THREE.Group; ropes: THREE.Group; pull: THREE.Group;
  /** seconds since the ringer took the rope (-1: nobody does), and the side of the log they stand on (+1: +Z) */
  t: number; side: number; struck: boolean; quiet: number;
  /** the log: metres back from its place at rest, and its speed */
  at: number; speed: number;
  /** the pull rope: its slant along and across the log when it hangs free, with their speeds */
  slant: THREE.Vector2; slantSpeed: THREE.Vector2;
  sway: number; swaySpeed: number; rings: number;
}
/** A ship's bell on its hook at (x, y, z), rung by hand from the floor below it. */
export interface DeckBellSpot { x: number; y: number; z: number; floor: number }
interface DeckBell extends DeckBellSpot { body: THREE.Group; clapper: THREE.Group; t: number; strokes: number; sway: number; speed: number }
/** the lanyard of the deck bell: how far below the hook the hand takes it, how far from it the ringer stands, how long they ring */
const LANYARD = 0.78, BESIDE = 0.37, RINGING = 1.75;
/** `y`: the floor they stand on, for places in or on a building; left out, they stand on the ground. */
export interface DrumSpot { x: number; z: number; yaw: number; y?: number }
interface DrumSet extends DrumSpot { y: number; mesh: THREE.Group; kick: number; cave: boolean }
/** Drums further away than this are not drawn. */
const DRUMS_SEEN = 120;

/** Where the bell hangs and where its striking log is tied, in the bell house's own space (see scenery_play.py). */
const BELL_X = -0.45, LOG_X = 1.25, BEAM = 3.25, FLOOR = 0.5;
/** On the log: height of its ropes' lower ends, where the pull rope is tied on the model (x, y) and where it hangs in the game. */
const ROPES = -1.0, PULL = [0.9, -1.2], PULL_X = -0.45;
/** The hand drums (scenery_play.py `drums`), low, high and slap: middle of each head and its radius; the drummer stands `BEHIND` them. */
const HEADS = [{ x: 0, y: 0.965, z: 0.1, r: 0.24 }, { x: 0.52, y: 1.115, z: 0, r: 0.19 }, { x: -0.48, y: 0.815, z: 0.02, r: 0.2 }], BEHIND = 0.5;
/** Grooves for the drums: [beat, drum (0 low, 1 high, 2 slap)], sixteen steps to the bar. */
const GROOVES: [number, number][][] = [
  [[0, 0], [3, 1], [4, 2], [6, 0], [8, 0], [10, 1], [11, 1], [12, 2], [14, 1], [16, 0], [19, 1], [20, 2], [22, 0], [24, 0], [26, 2], [27, 1], [28, 2], [30, 1], [31, 1]],
  [[0, 0], [2, 1], [3, 1], [4, 2], [6, 1], [8, 0], [9, 0], [10, 1], [12, 2], [14, 1], [15, 1], [16, 0], [18, 1], [19, 1], [20, 2], [22, 1], [24, 0], [25, 0], [26, 1], [28, 2], [29, 2], [30, 2], [31, 2]],
  [[0, 0], [4, 1], [6, 1], [8, 2], [12, 0], [14, 0], [16, 0], [20, 1], [22, 1], [24, 2], [26, 1], [28, 0], [30, 2]],
  // samba: the low drum answers on the second beat, the high one never stops
  [[0, 1], [2, 1], [3, 1], [4, 0], [6, 1], [7, 1], [8, 2], [10, 1], [11, 1], [12, 0], [13, 0], [14, 1], [16, 2], [18, 1], [19, 1], [20, 0], [22, 1], [23, 2], [24, 1], [26, 2], [27, 1], [28, 0], [29, 0], [30, 2], [31, 2]],
  // in triplets, rolling like the swell
  [[0, 0], [8 / 3, 1], [4, 2], [20 / 3, 1], [8, 0], [28 / 3, 0], [32 / 3, 1], [12, 2], [40 / 3, 1], [44 / 3, 1], [16, 0], [56 / 3, 1], [20, 2], [68 / 3, 1], [24, 0], [76 / 3, 1], [80 / 3, 2], [28, 0], [88 / 3, 1], [92 / 3, 2]],
  // a solo: sparse at first, a roll from drum to drum, three strokes to end it
  [[0, 0], [6, 2], [8, 0], [11, 1], [14, 2], [16, 1], [17, 1], [18, 1], [19, 1], [20, 2], [21, 2], [22, 2], [23, 2], [24, 0], [25, 1], [26, 2], [27, 0], [28, 0], [29.5, 1], [31, 0]],
];
const STEP = 0.125;
interface Stroke { t: number; tone: number }
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), T = new THREE.Vector3(), K = new THREE.Vector3();
const M = new THREE.Matrix4();
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

/** Which hand plays which stroke: the high drum is on the drummer's left, the slap on the right, the low one in the middle goes to the hand that rested longest. */
function share(groove: [number, number][]): [Stroke[], Stroke[]] {
  const left: Stroke[] = [], right: Stroke[] = [], since = (h: Stroke[]) => h[h.length - 1]?.t ?? -1;
  for (const [beat, tone] of groove) {
    const t = beat * STEP, hand = tone === 1 ? left : tone === 2 ? right : since(left) < since(right) ? left : right;
    // the same drum twice in quick succession: the other hand helps out
    const other = hand === left ? right : left;
    (t - since(hand) < STEP * 1.5 && since(other) < since(hand) ? other : hand).push({ t, tone });
  }
  return [left, right];
}

/**
 * The bronze bell (pull the log back and let it swing: the note carries across the island) and the hand drums all
 * over the island (each E plays a different groove).
 */
export class Instruments implements Toy {
  private bells: Bell[] = [];
  private deckBells: DeckBell[] = [];
  private drums: DrumSet[] = [];
  private playing: { set: DrumSet; groove: [number, number][]; hands: [Stroke[], Stroke[]]; t: number; next: number } | null = null;
  /** what stands in the cave: shown there, while the island above is hidden */
  readonly below = new THREE.Group();
  private walk: Walkup;
  private grooveNo = 0;

  constructor(private ctx: PlayCtx, bells: BellSpot[], drums: DrumSpot[], deckBells: DeckBellSpot[] = [], caveDrums: DrumSpot[] = []) {
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    for (const b of deckBells) {
      const body = ctx.models.spawn('deckBell'), clapper = ctx.models.spawn('deckClapper');
      body.position.set(b.x, b.y, b.z); clapper.position.copy(body.position);
      ctx.group.add(body, clapper);
      this.deckBells.push({ ...b, body, clapper, t: -1, strokes: 0, sway: 0, speed: 0 });
    }
    for (const b of bells) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const body = ctx.models.spawn('bellBody'), log = ctx.models.spawn('bellLog');
      body.position.set(b.x + BELL_X * c, b.y + BEAM, b.z - BELL_X * s);
      log.position.set(b.x + LOG_X * c, b.y + BEAM, b.z - LOG_X * s);
      body.rotation.y = b.yaw; log.rotation.y = b.yaw;
      // the log stays level on its two ropes: they lean while it is carried along; the pull rope goes to the ringer's hands
      const pull = ctx.models.detach(log, (min) => min.y < -1.4), ropes = ctx.models.detach(log, (_min, max) => max.y > ROPES);
      for (const c of pull.children) c.position.set(-PULL[0], -PULL[1], 0);
      pull.rotation.order = 'YXZ'; ropes.matrixAutoUpdate = false;
      ctx.group.add(body, log, ropes, pull);
      const bell: Bell = { ...b, body, log, ropes, pull, t: -1, side: 1, struck: false, quiet: 0, at: 0, speed: 0, slant: new THREE.Vector2(), slantSpeed: new THREE.Vector2(), sway: 0, swaySpeed: 0, rings: 0, by: null };
      this.bells.push(bell); this.hang(bell);
    }
    for (const d of [...drums, ...caveDrums]) {
      const cave = caveDrums.includes(d);
      const mesh = ctx.models.spawn('drums'), y = d.y ?? ctx.world.terrainAt(d.x, d.z);
      mesh.position.set(d.x, y, d.z); mesh.rotation.y = d.yaw;
      (cave ? this.below : ctx.group).add(mesh);
      this.drums.push({ ...d, y, mesh, kick: 0, cave });
      if (cave) continue;        // (the cave has solids of its own, see Game)
      // (a collider has no height: upstairs it would stand in the rooms below as well)
      if (d.y === undefined) ctx.world.addCollider(d.x, d.z, 0.55);
      else ctx.world.addBlock({ minX: d.x - 0.45, maxX: d.x + 0.45, minZ: d.z - 0.45, maxZ: d.z + 0.45, y0: y, y1: y + 1.1 });
    }
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.walk.busy) return null;
    for (const b of this.bells) {
      // on the floor of the bell house, on the log's side of the bell: beside the log, on whichever side the player is
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = p.x - b.x, dz = p.z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (lx < -0.2 || lx > 2.2 || Math.abs(lz) > 1.9 || p.y < b.y + FLOOR - 0.3 || p.y > b.y + 1.6 || b.t >= 0 || b.quiet > 0) continue;
      const side = lz < 0 ? -1 : 1, x = LOG_X + PULL_X + BELL.ahead, z = side * BELL.side;
      return {
        text: '撞钟', act: () => this.walk.start({ x: b.x + x * c + z * s, z: b.z - x * s + z * c, y: b.y + FLOOR, yaw: b.yaw - Math.PI / 2 }, () => {
          // facing the bell (-X) with the log on the ringer's right when they stand on its +Z side
          player.startPose(side > 0 ? 'bellPullR' : 'bellPullL', { y: player.pos.y, yaw: b.yaw - Math.PI / 2, duration: BELL.length });
          b.t = 0; b.side = side; b.struck = false;
        }),
      };
    }
    for (const b of this.deckBells) {
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d > 1.3 || Math.abs(p.y - b.floor) > 1 || b.t >= 0) continue;
      return {
        text: '敲响铜钟', act: () => {
          const yaw = d > 0.05 ? Math.atan2(b.x - p.x, b.z - p.z) : player.yaw;
          this.walk.start({ x: b.x - Math.sin(yaw) * BESIDE, z: b.z - Math.cos(yaw) * BESIDE, yaw }, () => {
            player.startPose('ropeRing', { y: player.pos.y, yaw, duration: RINGING });
            b.t = 0; b.strokes = 0;
          });
        },
      };
    }
    return this.offerDrums(player, false);
  }

  /** `cave`: ask for the drums in the cave instead of those above ground. */
  offerDrums(player: Player, cave: boolean): Offer | null {
    const p = player.pos;
    if (this.walk.busy) return null;
    for (const d of this.drums) {
      if (d.cave !== cave) continue;
      const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw);      // the player stands behind the drums
      if (Math.hypot(d.x - p.x, d.z - p.z) > 1.9 || Math.abs(p.y - d.y) > 1.3) continue;
      if (this.playing?.set === d) continue;
      return {
        text: '打手鼓', act: () => this.walk.start({ x: d.x - fx * BEHIND, z: d.z - fz * BEHIND, yaw: d.yaw }, () => {
          const groove = GROOVES[this.grooveNo++ % GROOVES.length];
          player.startPose('drumming', { y: player.pos.y, yaw: d.yaw, duration: 32 * STEP + 0.7 });
          this.playing = { set: d, groove, hands: share(groove), t: -0.6, next: 0 };
        }),
      };
    }
    return null;
  }

  update(dt: number): void {
    const synth = this.ctx.synth, player = this.ctx.player;
    this.walk.update(dt);
    for (const d of this.drums) d.mesh.visible = Math.abs(d.x - player.pos.x) < DRUMS_SEEN && Math.abs(d.z - player.pos.z) < DRUMS_SEEN;
    for (const b of this.bells) {
      this.swing(b, dt);
      if (b.sway !== 0 || b.swaySpeed !== 0) {
        b.swaySpeed += (-9 * b.sway - 0.9 * b.swaySpeed) * dt; b.sway += b.swaySpeed * dt;
        if (Math.abs(b.sway) < 1e-4 && Math.abs(b.swaySpeed) < 1e-3) { b.sway = 0; b.swaySpeed = 0; }
        b.body.rotation.set(0, b.yaw, -b.sway * 0.09, 'YXZ');
      }
    }
    for (const b of this.deckBells) {
      const held = b.t >= 0 && player.posing === 'ropeRing';
      if (b.t >= 0) {
        b.t += dt;
        // the hand throws the lanyard to and fro; the bell speaks at the end of each throw
        if (held && b.t > 0.35 && b.t < 1.1) { const a = 0.2 * Math.sin((b.t - 0.35) / 0.3 * Math.PI); b.speed = (a - b.sway) / Math.max(dt, 1e-3); b.sway = a; }
        if (held && b.strokes < 2 && b.t > 0.5 + b.strokes * 0.3) { b.strokes++; synth.bell(b.x, b.y, b.z, 4.4, 0.55); }
        if (b.t > RINGING || !held) { b.t = -1; b.speed = THREE.MathUtils.clamp(b.speed, -2, 2); }
        const w = smooth(0.12, 0.32, b.t) * (1 - smooth(1.25, 1.45, b.t));
        if (held && w > 0) {
          T.set(0, -LANYARD * Math.cos(b.sway), -LANYARD * Math.sin(b.sway));
          player.character.reach('R', A.set(b.x, b.y, b.z).add(T), { weight: w });
        }
        if (held && b.t > 0.35 && b.t < 1.1) { b.body.rotation.x = b.sway * 0.35; b.clapper.rotation.x = b.sway; continue; }
      }
      if (b.sway === 0 && b.speed === 0) continue;
      b.speed += (-26 * b.sway - 1.1 * b.speed) * dt; b.sway += b.speed * dt;
      if (Math.abs(b.sway) < 1e-3 && Math.abs(b.speed) < 1e-2) { b.sway = 0; b.speed = 0; }
      b.body.rotation.x = b.sway * 0.5; b.clapper.rotation.x = b.sway;
    }
    const pl = this.playing;
    if (pl) {
      const d = pl.set;
      if (player.posing !== 'drumming') { this.playing = null; d.mesh.position.y = d.y; return; }
      pl.t += dt;
      while (pl.next < pl.groove.length && pl.groove[pl.next][0] * STEP <= pl.t) {
        const [, tone] = pl.groove[pl.next++];
        synth.drum(d.x, d.y + 1, d.z, tone, 0.8 + Math.random() * 0.2);
        d.kick = 1;
      }
      this.strike(pl.hands, pl.t, d);
      d.kick = Math.max(0, d.kick - dt * 9);
      d.mesh.position.y = d.y - d.kick * 0.012;
      if (pl.t > 32 * STEP + 0.1) { this.playing = null; this.ctx.notify('再按一次换个节奏'); }
    }
  }

  /** Somebody else rings the bell nearest to them (they stand at `ringerPlace` and play `bellPullR`); `holds` says whether they still have the rope in their hands. */
  ringBy(at: THREE.Vector3, character: Character, holds: () => boolean): void {
    const b = this.bells.find((k) => Math.hypot(k.x - at.x, k.z - at.z) < 3);
    if (!b || b.t >= 0) return;
    b.t = 0; b.side = 1; b.struck = false; b.by = { character, holds };
  }

  /** The bell's log: held, it goes with the ringer; let go, it swings by itself and dies down. */
  private swing(b: Bell, dt: number): void {
    const player = this.ctx.player, other = b.by, mine = player.posing === 'bellPullL' || player.posing === 'bellPullR', held = b.t >= 0 && b.t < BELL.strike && (other ? other.holds() : mine);
    b.quiet = Math.max(0, b.quiet - dt);
    if (b.t < 0 && b.at === 0 && b.speed === 0) return;
    if (b.t >= 0) b.t += dt;
    const before = b.at;
    if (held) {
      b.at = THREE.MathUtils.lerp(b.at, bellLogAt(b.t), smooth(0.05, BELL.grab + 0.15, b.t));
      b.speed = (b.at - before) / Math.max(dt, 1e-3);
      if (b.t >= BELL.strike) {
        b.struck = true; b.swaySpeed = 0.85; b.rings++; b.quiet = 2.6; b.speed = 0.5;
        this.ctx.synth.temple(b.x, b.y + 2, b.z);
        if (b.rings === 1 && !other) this.ctx.notify('钟声传遍了整座岛');
      }
    } else {
      b.speed += (-8.2 * b.at - 1.7 * b.speed) * dt; b.at += b.speed * dt;
      if (b.at < -BELL.reach) { b.at = -BELL.reach; b.speed = Math.abs(b.speed) * 0.3; }
      if (Math.abs(b.at) < 2e-3 && Math.abs(b.speed) < 0.01) { b.at = 0; b.speed = 0; b.slant.set(0, 0); b.slantSpeed.set(0, 0); }
    }
    const w = b.t < 0 ? 0 : smooth(0.12, BELL.grab, b.t) * (1 - smooth(BELL.strike + 0.02, BELL.strike + 0.12, b.t));
    // the pull rope trails behind the log's jerks while nobody holds it
    const push = -THREE.MathUtils.clamp((b.speed - (b.at - before) / Math.max(dt, 1e-3)) * 0.4, -1, 1);
    b.slantSpeed.x += (-14 * b.slant.x - 1.8 * b.slantSpeed.x + push - b.speed * 1.5) * dt; b.slantSpeed.y += (-14 * b.slant.y - 1.8 * b.slantSpeed.y) * dt;
    b.slant.addScaledVector(b.slantSpeed, dt);
    this.hang(b);
    if (w > 0 && (held || (other ? other.holds() : player.posing))) {
      // from the knot to the upper hand; the lower hand is put on that line
      const c = other ? other.character : player.character, up = b.side > 0 ? 'R' : 'L', low = b.side > 0 ? 'L' : 'R';
      c.hand(up, B); D.subVectors(B, b.pull.position);
      const far = D.length(); D.multiplyScalar(1 / far);
      A.copy(DOWN).applyQuaternion(b.pull.quaternion).lerp(D, w).normalize();
      b.pull.quaternion.setFromUnitVectors(DOWN, A);
      if (!other) {           // (an islander is posed after this: the rope goes to where the clip has their hands)
        c.reach(up, T.copy(b.pull.position).addScaledVector(A, far), { weight: w });
        c.reach(low, T.copy(b.pull.position).addScaledVector(A, far + 0.112), { weight: w });
      }
      // where the rope goes on from when it is let go
      const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw), ax = A.x * cos - A.z * sin, az = A.x * sin + A.z * cos;
      K.set(Math.asin(THREE.MathUtils.clamp(ax, -1, 1)), Math.asin(THREE.MathUtils.clamp(az, -1, 1)), 0);
      b.slantSpeed.set(THREE.MathUtils.clamp((K.x - b.slant.x) / Math.max(dt, 1e-3), -2, 2), 0); b.slant.set(K.x, K.y);
    }
    if (b.t > BELL.length || (b.t >= 0 && !held && b.t < BELL.strike)) { b.t = -1; b.by = null; }
  }

  /** Put the log, its ropes and the pull rope where they belong. */
  private hang(b: Bell): void {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), rise = bellRise(b.at);
    const x0 = b.x + LOG_X * c, z0 = b.z - LOG_X * s, y0 = b.y + BEAM;
    b.log.position.set(x0 + b.at * c, y0 + rise, z0 - b.at * s);
    // the two ropes lean: sheared along the log, a little shorter in height
    b.ropes.matrix.makeRotationY(b.yaw).setPosition(x0, y0, z0).multiply(M.makeShear(0, 0, -b.at / BELL.arm, 0, 0, 0)).scale(T.set(1, 1 - rise / BELL.arm, 1));
    b.ropes.matrixWorldNeedsUpdate = true;
    const px = b.at + PULL_X;
    b.pull.position.set(x0 + px * c, y0 + rise + PULL[1], z0 - px * s);
    // hanging free it slants by `slant`: along the log (x) and across it (y)
    A.set(Math.sin(b.slant.x), 0, Math.sin(b.slant.y)); A.y = -Math.sqrt(Math.max(0.05, 1 - A.x * A.x - A.z * A.z));
    b.pull.quaternion.setFromUnitVectors(DOWN, A.set(A.x * c + A.z * s, A.y, -A.x * s + A.z * c));
  }

  /** Both hands over the drums: up between the strokes, down on the skin on the beat. */
  private strike(hands: [Stroke[], Stroke[]], t: number, d: DrumSet): void {
    const c = this.ctx.player.character, fx = Math.sin(d.yaw), fz = Math.cos(d.yaw), w = smooth(-0.55, -0.2, t) * (1 - smooth(32 * STEP - 0.05, 32 * STEP + 0.3, t));
    if (w <= 0) return;
    hands.forEach((list, i) => {
      const side = i === 0 ? 'L' : 'R', s = i === 0 ? 1 : -1;
      let k = list.findIndex((h) => h.t > t);
      if (k < 0) k = list.length;
      const last = list[k - 1], next = list[k], from = last ?? next, to = next ?? last;
      // it stays on the skin for a moment, travels, and falls fast on the next stroke
      const gap = last && next ? next.t - last.t : 1, u = !last ? 1 : !next ? 0 : (t - last.t) / gap;
      const since = last ? t - last.t : 1, until = next ? next.t - t : 1, travel = smooth(0.15, 0.8, u);
      const high = Math.min(0.17, 0.05 + gap * 0.22) * smooth(0.02, 0.12, since) * smooth(0, 0.09, until);
      const spot = (h: Stroke, out: THREE.Vector3) => {
        const q = HEADS[h.tone], x = q.x + (h.tone === 0 ? 0.09 * s : -Math.sign(q.x) * 0.03), z = q.z - q.r * (h.tone === 2 ? 0.62 : 0.4);
        return out.set(d.x + x * fz + z * fx, d.y + q.y + 0.012 - d.kick * 0.012, d.z - x * fx + z * fz);
      };
      spot(from, A).lerp(spot(to, B), travel); A.y += high;
      // palm down, fingers ahead and a little inward, the wrist leading on the way up
      K.set(fx - s * 0.25 * fz, 0.1 - high * 2.2, fz + s * 0.25 * fx).normalize();
      T.crossVectors(DOWN, K).multiplyScalar(s);
      c.reach(side, A, { palm: true, stick: T, knuckles: K, weight: w });
    });
  }
}
