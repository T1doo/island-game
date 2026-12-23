import * as THREE from 'three';
import { smooth, type PlayCtx } from './kit';

/** Where it sits, as the guqin sees it: on the rail beyond the table, a little to one side. And how far off it comes from. */
const RAIL = new THREE.Vector3(0.42, 0.815, -0.98), FAR = new THREE.Vector3(3.5, 8.5, -26);
/** The neck bends from here (model space) up to the head, more the higher. */
const NECK = new THREE.Vector3(0, 0.6, 0.17), HEAD = 0.84;
const IN = 4.2, OUT = 4.6, HUSH = 2.6, BOW = 2.2;
/** How it holds its head while it listens: turned, tilted, bent. */
const HEADS: [number, number, number][] = [[0.15, 0.42, 0], [-0.35, 0.08, 0.05], [0.1, -0.38, 0], [0.5, 0, -0.08], [0, 0.5, 0.06]];
const A = new THREE.Vector3(), B = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), M = new THREE.Matrix3(), M4 = new THREE.Matrix4();
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

type Phase = 'away' | 'come' | 'listen' | 'hush' | 'bow' | 'stare' | 'go';

/** An egret with an ear for music. It comes for the second half of a piece and stays until the last note has died away. */
export class Listener {
  phase: Phase = 'away';
  private t = 0;
  private willing = false;
  private stand: THREE.Group; private fly: THREE.Group;
  private wings: [THREE.Object3D, THREE.Object3D];
  /** the parts of the standing bird that have some of the neck, and which corners those are */
  private necks: { geo: THREE.BufferGeometry; pos: Float32Array; nor: Float32Array; at: number[]; k: number[] }[] = [];
  private turn = 0; private tilt = 0; private bend = 0;
  private rail = new THREE.Vector3(); private far = new THREE.Vector3();
  private front = 0; private yaw = 0;
  private pose = 0; private next = 0;

  constructor(private ctx: PlayCtx) {
    const m = ctx.models;
    this.stand = m.spawn('egret'); this.fly = m.spawn('egretFly'); this.wings = [m.spawn('egretWingL'), m.spawn('egretWingR')];
    for (const o of this.stand.children as THREE.Mesh[]) {
      const geo = o.geometry = o.geometry.clone(), p = geo.getAttribute('position') as THREE.BufferAttribute, n = geo.getAttribute('normal') as THREE.BufferAttribute, at: number[] = [], k: number[] = [];
      for (let i = 0; i < p.count; i++) if (p.getY(i) > NECK.y) { at.push(i); k.push(smooth(NECK.y, HEAD, p.getY(i))); }
      if (!at.length) continue;
      const pos = new Float32Array(p.count * 3), nor = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { pos.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); nor.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3); }
      geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(nor.slice(), 3).setUsage(THREE.DynamicDrawUsage));
      this.necks.push({ geo, pos, nor, at, k });
    }
    this.wings[0].position.set(0.05, 0.045, 0.02); this.wings[1].position.set(-0.05, 0.045, 0.02); this.fly.add(...this.wings);
    for (const o of [this.stand, this.fly]) o.rotation.order = 'YXZ';
    this.stand.visible = this.fly.visible = false;
    ctx.group.add(this.stand, this.fly);
  }

  /** A piece begins at the instrument that stands at `at`. */
  begin(at: THREE.Matrix4): void {
    if (this.phase !== 'away') return;
    this.willing = this.ctx.store.get('egret.heard') === 0 || Math.random() < 0.3;
    this.rail.copy(RAIL).applyMatrix4(at); this.far.copy(FAR).applyMatrix4(at);
    A.set(-0.25, 0, 1).transformDirection(at); this.front = Math.atan2(A.x, A.z);
  }
  /** It is being played: `t` of `length` seconds. */
  play(t: number, length: number): void { if (this.willing && this.phase === 'away' && t > length * 0.5 - IN && t < length * 0.75) { this.willing = false; this.to('come'); } }
  /** The piece is over, or somebody broke it off. */
  end(whole: boolean): void {
    this.willing = false;
    if (this.phase === 'listen') this.to(whole ? 'hush' : 'stare');
    else if (this.phase === 'come') this.to('go', 1 - this.t);
  }

  private to(phase: Phase, t = 0): void { this.phase = phase; this.t = t; }

  update(dt: number, time: number): void {
    if (this.phase === 'away') return;
    const { stand, fly } = this;
    if (this.phase === 'come' || this.phase === 'go') {
      const come = this.phase === 'come';
      this.t = Math.min(1, this.t + dt / (come ? IN : OUT));
      // along one curve both ways: down out of the sky, the last part nearly level, in under the eaves
      const s = come ? 1 - (1 - this.t) ** 1.7 : 1 - this.t ** 1.7, near = 1 - s, land = smooth(0.86, 1, s);
      A.lerpVectors(this.far, this.rail, s); A.y = this.rail.y + (this.far.y - this.rail.y) * near ** 1.5 + 0.42 + 0.12 * Math.sin(Math.PI * s);
      B.subVectors(this.rail, this.far); if (!come) B.negate();
      const way = Math.atan2(B.x, B.z);
      this.yaw += wrap(way - this.yaw) * (this.t < 0.02 && come ? 1 : 1 - Math.exp(-dt * 7));
      fly.position.copy(A); fly.rotation.set(-0.7 * land, this.yaw, 0.12 * Math.sin(time * 1.3) * near);
      const glide = come ? smooth(0.35, 0.5, s) * (1 - smooth(0.8, 0.9, s)) : 0, flap = Math.sin(time * (12 + 8 * land)) * (0.55 + 0.25 * land) * (1 - glide) + 0.14;
      this.wings[0].rotation.z = flap; this.wings[1].rotation.z = -flap;
      fly.visible = true; stand.visible = false;
      if (this.t >= 1) {
        fly.visible = false;
        if (come) { this.to('listen'); this.pose = 0; this.next = 2; this.ctx.audio.playAt('flap', this.rail.x, this.rail.y + 0.4, this.rail.z, 0.3, 3, 25); } else this.to('away');
      }
      return;
    }
    this.t += dt;
    stand.visible = true; stand.position.copy(this.rail);
    this.yaw += wrap(this.front - this.yaw) * (1 - Math.exp(-dt * 4));
    let lean = 0.012 * Math.sin(time * 0.9), turn = 0, tilt = 0, bend = 0;
    if (this.phase === 'listen') {
      if ((this.next -= dt) < 0) { this.pose = (this.pose + 1 + Math.floor(Math.random() * (HEADS.length - 1))) % HEADS.length; this.next = 2.2 + Math.random() * 3; }
      [turn, tilt, bend] = HEADS[this.pose];
    } else if (this.phase === 'hush') {
      [turn, tilt, bend] = [0.15, 0.42, 0];                                   // until nothing is to be heard any more
      if (this.t > HUSH) this.to('bow');
    } else if (this.phase === 'bow') {
      const k = smooth(0.1, 0.8, this.t) * (1 - smooth(1.35, 1.9, this.t));
      lean += 0.62 * k; bend = 0.55 * k;
      if (this.t > BOW) { this.ctx.store.add('egret.heard'); this.leave(); return; }
    } else {
      turn = -0.35; bend = -0.12;                                             // straight at whoever stopped
      if (this.t > 1.7) { this.leave(); return; }
    }
    stand.rotation.set(lean, this.yaw, 0);
    const quick = 1 - Math.exp(-dt * (this.phase === 'bow' ? 14 : 7));
    this.turn += (turn - this.turn) * quick; this.tilt += (tilt - this.tilt) * quick; this.bend += (bend - this.bend) * quick;
    this.hold();
  }
  /** Bends the neck as it should be held now: every ring of it a little further than the one below. */
  private hold(): void {
    for (const { geo, pos, nor, at, k } of this.necks) {
      const p = geo.getAttribute('position') as THREE.BufferAttribute, n = geo.getAttribute('normal') as THREE.BufferAttribute;
      let last = -1;
      at.forEach((i, j) => {
        if (k[j] !== last) { last = k[j]; M.setFromMatrix4(M4.makeRotationFromQuaternion(Q.setFromEuler(E.set(this.bend * last, this.turn * last, this.tilt * last)))); }
        A.fromArray(pos, i * 3).sub(NECK).applyMatrix3(M).add(NECK); p.setXYZ(i, A.x, A.y, A.z);
        A.fromArray(nor, i * 3).applyMatrix3(M); n.setXYZ(i, A.x, A.y, A.z);
      });
      p.needsUpdate = n.needsUpdate = true;
    }
  }
  private leave(): void { this.to('go'); this.ctx.audio.playAt('flap', this.rail.x, this.rail.y + 0.4, this.rail.z, 0.45, 3, 35); }
}
