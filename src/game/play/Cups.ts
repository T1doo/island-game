import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { ASK, CUPS_WHO, RIGHT, TASKS, WAITING } from '../npc/cups';
import { spoken } from '../npc/Voices';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

/** Where the two cups hang: on their pegs at either end of the plank walk, and the floor below them. */
export interface CupSpot { a: { x: number; y: number; z: number }; b: { x: number; y: number; z: number }; floor: number }

const PIECES = 18, SLACK = 0.12, LEASH = 1.7;
const EAR = new THREE.Vector3(), SIDE = new THREE.Vector3(), FWD = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), H = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), REST = new THREE.Quaternion(), KNUCKLES = new THREE.Vector3(), BEND = new THREE.Vector3();

/**
 * Two cups on a string between the tree house and its look-out. Hold one to your ear and somebody may be at the other end.
 * The player stays free all the while: walking off lets the cup slip back to its peg.
 */
export class Cups implements Toy {
  private cups: THREE.Group[]; private string: THREE.InstancedMesh[];
  private pegs: THREE.Vector3[]; private length: number;
  private held = -1; private last = 0; private lift = 0; private t = 0; private stage: 'quiet' | 'listen' | 'ask' | 'right' | 'task' | 'done' = 'quiet'; private since = 0; private emoted = 0; private text = ''; private nagged = false;

  constructor(private ctx: PlayCtx, spot: CupSpot, private floor = spot.floor) {
    this.pegs = [spot.a, spot.b].map((p) => new THREE.Vector3(p.x, p.y, p.z));
    this.length = this.pegs[0].distanceTo(this.pegs[1]) + SLACK;
    this.cups = [0, 1].map((k) => { const c = ctx.models.spawn('stringCup'); ctx.group.add(c); this.hang(c, k); return c; });
    this.string = ctx.models.spawnMany('cable', PIECES);
    for (const m of this.string) { m.castShadow = false; ctx.group.add(m); }
    this.lay();
    for (const m of this.string) { m.computeBoundingSphere(); m.boundingSphere!.radius += 2; }
  }

  /** On its peg: mouth down, a little askew. */
  private hang(c: THREE.Group, k: number): void {
    c.position.copy(this.pegs[k]); c.quaternion.setFromEuler(new THREE.Euler(1.75, k ? -Math.PI / 2 : Math.PI / 2, 0, 'YXZ'));
  }

  /** The string between the bottoms of the cups. */
  private lay(): void {
    const [c, d] = this.cups;
    c.updateMatrixWorld(); d.updateMatrixWorld();
    c.localToWorld(A.set(0, 0, -0.088)); d.localToWorld(B.set(0, 0, -0.088));
    const far = A.distanceTo(B), sag = Math.sqrt(0.375 * far * Math.max(0.004, this.length - far));
    const at = (t: number, out: THREE.Vector3) => { out.lerpVectors(A, B, t); out.y -= sag * 4 * t * (1 - t); return out; };
    for (let i = 0; i < PIECES; i++) {
      at(i / PIECES, P); at((i + 1) / PIECES, H);
      Z.subVectors(H, P); X.crossVectors(UP, Z).normalize().multiplyScalar(0.36); Y.crossVectors(Z, X).normalize().multiplyScalar(0.36);
      M.makeBasis(X, Y, Z).setPosition(P);
      for (const m of this.string) { m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true; }
    }
  }

  offer(player: Player): Offer | null {
    if (this.held >= 0 || this.lift > 0.02 || Math.abs(player.pos.y - this.floor) > 0.6) return null;
    const k = this.pegs.findIndex((p) => Math.hypot(p.x - player.pos.x, p.z - player.pos.z) < 0.95);
    if (k < 0) return null;
    return { text: '把杯子放到耳边', act: () => { this.held = this.last = k; this.t = this.since = 0; this.text = ''; this.nagged = false; this.stage = 'listen'; this.ctx.synth.clack(this.pegs[k].x, this.pegs[k].y, this.pegs[k].z, 2.4, 0.2); } };
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.held < 0) return;
    if (this.text) hint(this.text);
    offer('放下杯子', () => { this.held = -1; });
  }

  private say(line: string): void {
    this.text = `杯子里：「${spoken(line)}」`; this.since = 0;
    const at = this.pegs[this.last];
    this.ctx.whisper?.(CUPS_WHO, line, () => at);
  }

  update(dt: number): void {
    const pl = this.ctx.player, on = this.held >= 0;
    if (!on && this.lift === 0) return;
    if (on) {
      const p = this.pegs[this.held];
      if (Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z) > LEASH || (pl.state !== 'ground' && pl.state !== 'pose')) this.held = -1;
      else this.talk(dt, pl);
    }
    this.lift = Math.max(0, Math.min(1, this.lift + (this.held >= 0 ? dt * 2.6 : -dt * 3.4)));
    const c = this.cups[this.last], ch = pl.character, k = THREE.MathUtils.smoothstep(this.lift, 0, 1);
    this.hang(c, this.last);
    if (k > 0) {
      // beside the left ear, its mouth towards it; the hand goes with it
      REST.copy(c.quaternion); P.copy(c.position);
      ch.root.getWorldQuaternion(Q);
      SIDE.set(1, 0, 0).applyQuaternion(Q); FWD.set(0, 0, 1).applyQuaternion(Q);
      ch.mouth(EAR).addScaledVector(FWD, -0.075).addScaledVector(UP, 0.055).addScaledVector(SIDE, 0.105);
      c.position.lerpVectors(P, EAR, k); c.position.y += 0.06 * Math.sin(k * Math.PI);
      Z.copy(SIDE).multiplyScalar(-1).addScaledVector(FWD, -0.12).normalize(); X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X);
      c.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); c.quaternion.slerpQuaternions(REST, Q.copy(c.quaternion), k);
      if (this.held >= 0 || k > 0.5) {
        H.copy(c.position).addScaledVector(SIDE, 0.045);
        ch.reach('L', H, { stick: SIDE, knuckles: KNUCKLES.copy(UP).addScaledVector(FWD, -0.35).normalize(), weight: Math.min(1, k * 1.6), bend: BEND.copy(SIDE).multiplyScalar(0.7).addScaledVector(UP, -1).addScaledVector(FWD, 0.35) });
        ch.fingers('L', 0.72, k);
      }
    }
    this.lay();
  }

  private talk(dt: number, pl: Player): void {
    this.t += dt; this.since += dt;
    const store = this.ctx.store, met = store.get('cups.pass');
    switch (this.stage) {
      case 'listen':
        if (this.t < 1.3) break;
        // the first time there is always somebody; later they have other things to do as well
        if (!met || Math.random() < 0.6) { this.emoted = performance.now() / 1000; this.stage = 'ask'; this.say(ASK); } else { this.stage = 'done'; this.text = '（只有风声，沙沙的）'; }
        break;
      case 'ask': {
        const e = pl.emote;
        if ((e && e.at > this.emoted) || (pl.posing === 'dance' && this.since > 0.6)) { this.stage = 'right'; this.since = 0; } else if (!this.nagged && this.since > 9) { this.nagged = true; this.say(WAITING); }
        break;
      }
      case 'right': if (this.since > 1 && !this.text.includes(spoken(RIGHT))) { this.say(RIGHT); store.add('cups.pass'); } else if (this.text.includes(spoken(RIGHT)) && this.since > 2.6) { this.stage = 'task'; this.say(TASKS[met % TASKS.length]); } break;
      case 'task': if (this.since > 9) { this.stage = 'done'; this.text = ''; } break;
      default: break;
    }
  }
}
