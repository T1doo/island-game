import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Contact } from '../../player/Touch';
import type { Offer } from '../Interact';
import { Mount } from '../items/Rig';
import { BLOSSOMS } from './blossoms';
import { smooth, type PlayCtx, type Toy } from './kit';
import { Walkup } from './walkup';

/** The driftwood gate one walks through down to the water (along z), on the sand at height y. */
export interface GateSpot { x: number; y: number; z: number }

/** What grows on it where a hand gets to it: beside the gate's middle and above the sand, and the colours of its petals. */
const KINDS = [
  { model: 'earFrangipani', name: '鸡蛋花', x: 1.73, up: 1.7, petals: [0xffffff, 0xffe9a8], worn: 1.0 },
  { model: 'earBougainvillea', name: '三角梅', x: -1.88, up: 1.62, petals: [0xe0218a, 0xc01a78], worn: 1.0 },
];
/** Seconds: the hand is at the flower, it comes off, is looked at, is at the ear, stays there, lets go. */
const T = { at: 0.7, off: 1.1, near: 1.75, turned: 2.35, ear: 3.0, in: 3.15, end: 3.5 };
/** Where it sits, from the head bone, in the character's own axes: behind the left ear, or behind the right one when something is worn at the left already. (The parrot sits on the right shoulder.) */
const EAR = new THREE.Vector3(0.086, 0.094, 0.004);
/** from the middle of the fist to the flower */
const STEM = 0.088;
const PETALS = 9, FALL = 3.2, KEY = 'earFlower';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();

/** Flowers for the ear: pick one from the gate, look at it, tuck it behind the ear. It stays there on later visits, until it is put back. */
export class FlowerGate implements Toy {
  private walk: Walkup;
  private ear: Mount;
  private worn: THREE.Object3D[]; private held: THREE.Object3D[];
  private fall: THREE.InstancedMesh[]; private falling = -1;
  private bits = Array.from({ length: PETALS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, turn: 0, spin: 0 }));
  /** the kind behind the ear, 0 = none */
  private on: number;
  /** what the hands are doing: which kind, picking or putting back, and for how long already */
  private job: { kind: number; back: boolean; t: number; bloom: THREE.Vector3; from: number } | null = null;
  private eyes = new THREE.Vector3();
  /** 1: the left ear and hand, -1: the right */
  private hand = 1;
  /** the middle of the closed hand (the arm is only laid there after this has run) */
  private fist = new THREE.Vector3();

  constructor(private ctx: PlayCtx, private at: GateSpot) {
    for (const [name, make] of Object.entries(BLOSSOMS)) ctx.models.add(name, make);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.ear = new Mount(ctx.player.character, 'head');
    this.worn = KINDS.map((k) => { const g = ctx.models.spawn(k.model); g.scale.setScalar(k.worn); this.ear.slot.add(g); return g; });
    this.held = KINDS.map((k) => { const g = ctx.models.spawn(k.model); g.visible = false; ctx.group.add(g); return g; });
    this.fall = ctx.models.spawnMany('loosePetal', PETALS);
    for (const m of this.fall) { m.visible = m.castShadow = false; ctx.group.add(m); }
    this.on = THREE.MathUtils.clamp(ctx.store.get(KEY), 0, KINDS.length);
    this.show();
  }

  get busy(): boolean { return !!this.job; }

  private show(): void { this.worn.forEach((g, i) => { g.visible = this.on === i + 1; g.position.copy(EAR); g.position.x *= this.hand; g.rotation.set(0.5, 0, -1.12 * this.hand, 'YXZ'); }); }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.job || this.walk.busy || Math.abs(p.z - this.at.z) > 1.5 || Math.abs(p.y - this.at.y) > 1) return null;
    const i = KINDS.findIndex((k) => Math.abs(p.x - this.at.x - k.x) < 0.95);
    if (i < 0) return null;
    const back = this.on === i + 1;
    return { text: back ? `取下耳边的${KINDS[i].name}` : `摘一朵${KINDS[i].name}别在耳边`, act: () => this.begin(player, i, back) };
  }

  private begin(player: Player, kind: number, back: boolean): void {
    if (player.state !== 'ground') return;
    const { x, y, z } = this.at, side = player.pos.z < z ? -1 : 1, yaw = side < 0 ? 0 : Math.PI, h = player.character.height;
    const bloom = new THREE.Vector3(x + KINDS[kind].x, 0, z + side * 0.25);
    // the body stands a little to the other side than the hand that reaches
    const sx = bloom.x + side * this.hand * 0.13;
    let sz = bloom.z + side * 0.41;
    if (this.ctx.world.blocked(sx, sz, 0.28, y)) sz += side * 0.14;
    bloom.y = this.ctx.world.groundAt(sx, sz, y + 0.5) + Math.min(KINDS[kind].up, h * 1.02);
    this.walk.start({ x: sx, z: sz, yaw }, () => {
      player.startPose('idle', { yaw, lock: true });
      this.job = { kind, back, t: 0, bloom, from: this.on };
      this.eyes.copy(bloom);
      player.touch.start({ seconds: T.end, eyes: this.eyes, bow: 0.12, [this.hand > 0 ? 'L' : 'R']: (t: number, c: Contact) => this.guide(back ? T.end - t : t, c) });
    });
    this.ctx.face(yaw, undefined, 0.5);
  }

  /** The hand's way from the branch to the ear. Putting the flower back is the same way backwards. */
  private guide(t: number, c: Contact): void {
    const pl = this.ctx.player, ch = pl.character, h = ch.height, sn = Math.sin(pl.yaw), cs = Math.cos(pl.yaw), { bloom } = this.job!;
    ch.root.updateWorldMatrix(true, false);
    const s = this.hand, own = (out: THREE.Vector3, left: number, up: number, ahead: number) => out.set(pl.pos.x + cs * left + sn * ahead, pl.pos.y + up, pl.pos.z - sn * left + cs * ahead);
    const head = ch.bone('Head');
    if (head) { head.updateWorldMatrix(true, false); head.getWorldPosition(C); } else own(C, 0, h * 0.88, 0);
    const pull = smooth(T.at, T.off, t), near = smooth(T.off, T.near, t), ear = smooth(T.turned, T.ear, t);
    A.set(bloom.x - sn * 0.09 * pull, bloom.y - 0.05 - 0.03 * pull, bloom.z - cs * 0.09 * pull);
    A.lerp(own(B, 0.05 * s, h * 0.755, 0.42), near);
    B.set(C.x + s * cs * 0.15 + sn * 0.03, C.y + 0.05, C.z - s * sn * 0.15 + cs * 0.03);
    A.lerp(B, ear);
    // it goes round the cheek, not through it
    const wide = Math.sin(ear * Math.PI) * 0.13;
    c.at.set(A.x + s * cs * wide, A.y, A.z - s * sn * wide);
    // the palm: towards the branch, then towards the face, then towards the ear
    c.into.set(sn, 0.1, cs).lerp(B.set(-s * cs * 0.75 - sn * 0.55, 0.25, s * sn * 0.75 - cs * 0.55), near).lerp(B.set(-s * cs, 0, s * sn), ear).normalize();
    c.fingers.set(sn * 0.35, 1, cs * 0.35).lerp(B.set(sn * 0.15, 1, cs * 0.15), ear);
    c.curl = 0.22 + 0.5 * smooth(T.at - 0.12, T.at + 0.12, t) * (1 - smooth(T.in - 0.1, T.in + 0.1, t));
    this.fist.copy(c.at).addScaledVector(c.into, 0.03);
    // the eyes stay with the flower until it goes to the ear, then look on past the branch
    if (t < T.turned) this.eyes.copy(c.at).y += 0.08; else own(this.eyes, 0, h * 0.86, 1.2);
  }

  /** The flower between the fingers. */
  private hold(kind: number, t: number): void {
    const g = this.held[kind], ch = this.ctx.player.character;
    A.copy(this.fist);
    const near = smooth(T.off, T.near, t), ear = smooth(T.turned, T.ear, t), yaw = this.ctx.player.yaw;
    // its stem is in the fist and it looks out over the fingers, towards the eyes; it turns once while it is looked at
    B.set(-Math.sin(yaw) * 0.55 * near, 1, -Math.cos(yaw) * 0.55 * near).normalize();
    C.set(this.hand * Math.cos(yaw), 0.45, -this.hand * Math.sin(yaw)).normalize();
    B.lerp(C, ear).normalize();
    g.position.copy(A).addScaledVector(B, STEM - 0.03 * ear);
    g.quaternion.setFromUnitVectors(X.set(0, 1, 0), B).multiply(Q.setFromAxisAngle(X, 1.9 * smooth(T.off + 0.2, T.turned, t)));
    g.scale.setScalar(ch.root.scale.y || 1);
  }

  private shed(kind: number, at: THREE.Vector3): void {
    const { petals } = KINDS[kind], tint = new THREE.Color();
    this.falling = 0;
    this.bits.forEach((b, i) => {
      b.x = at.x + (Math.random() - 0.5) * 0.3; b.y = at.y + (Math.random() - 0.3) * 0.22; b.z = at.z + (Math.random() - 0.5) * 0.2;
      b.vx = (Math.random() - 0.5) * 0.3; b.vz = (Math.random() - 0.5) * 0.3; b.turn = Math.random() * 6; b.spin = 1.5 + Math.random() * 2.5;
      for (const m of this.fall) m.setColorAt(i, tint.set(petals[i % petals.length]));
    });
    for (const m of this.fall) { m.visible = true; m.instanceColor!.needsUpdate = true; }
  }

  update(dt: number): void {
    this.walk.update(dt);
    const hand = this.ctx.earTaken?.() ? -1 : 1;
    if (hand !== this.hand && !this.job) { this.hand = hand; this.show(); }
    this.ear.update();
    if (this.falling >= 0) this.drift(dt);
    const j = this.job, pl = this.ctx.player;
    if (!j) return;
    if (pl.state !== 'pose') { this.finish(j.back ? 0 : j.t >= T.off ? j.kind + 1 : j.from); return; }       // called away: it is where it would have gone
    const was = j.t;
    j.t += dt;
    const passed = (at: number) => was < at && j.t >= at, t = j.back ? T.end - j.t : j.t;
    if (passed(j.back ? T.end - T.off : T.off)) {
      this.ctx.audio.playAt('rustle', j.bloom.x, j.bloom.y, j.bloom.z, 0.45, 2, 14);
      if (!j.back) this.shed(j.kind, j.bloom);
    }
    const between = t > T.off - 0.05 && t < T.in;
    this.held[j.kind].visible = between;
    if (between) this.hold(j.kind, t);
    if (passed(j.back ? T.end - T.in : T.in)) {
      this.on = j.back ? 0 : j.kind + 1; this.show();
      if (!j.back) { const p = pl.pos; this.ctx.synth.ding(p.x, p.y + 1.6, p.z, 1.5, 0.3); }
    }
    if (j.t > T.end + 0.35) { pl.endPose(pl.pos.x, pl.pos.z); this.finish(j.back ? 0 : j.kind + 1); }
  }

  private finish(on: number): void {
    for (const g of this.held) g.visible = false;
    this.job = null; this.on = on; this.show();
    this.ctx.store.set(KEY, on);
  }

  /** A few petals come down with it and lie on the sand for a moment. */
  private drift(dt: number): void {
    const t = this.falling += dt, gone = t > FALL + 1.4;
    this.bits.forEach((b, i) => {
      const floor = this.at.y + 0.012, down = b.y > floor;
      if (down) {
        b.y = Math.max(floor, b.y - (0.42 + 0.18 * Math.sin(t * 5 + i)) * dt);
        b.x += (b.vx + Math.sin(t * 3.1 + i * 2) * 0.22) * dt; b.z += (b.vz + Math.cos(t * 2.7 + i) * 0.18) * dt; b.turn += b.spin * dt;
      }
      M.compose(A.set(b.x, b.y, b.z), Q.setFromEuler(E.set(down ? Math.sin(t * 4 + i) * 0.7 : 0, b.turn, down ? Math.cos(t * 3.3 + i) * 0.6 : 0, 'YXZ')), S.setScalar(1 - smooth(FALL + 0.4, FALL + 1.4, t)));
      for (const m of this.fall) m.setMatrixAt(i, M);
    });
    for (const m of this.fall) { m.instanceMatrix.needsUpdate = true; if (gone) m.visible = false; }
    if (gone) this.falling = -1;
  }
}
