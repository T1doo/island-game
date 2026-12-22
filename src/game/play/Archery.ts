import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { BANK, BUTTS, GOURDS, PAVE, RAIL, SHED, STAND } from '../../world/Range';
import type { Offer } from '../Interact';
import { seat, type PlayCtx, type Toy } from './kit';
import { Walkup } from './walkup';

const ROUND = 10, POOL = 24, DRAW = 0.85, SPEED = 38, G = 6, FAR = 150;
/** The bow's own measures (tools/blender/forest_range.py): roots of the limbs, their tips from there, the string at rest and how far it is drawn. */
const ROOT = 0.17, TIP_Y = 0.6, TIP_Z = -0.125, BRACE = 0.125, PULL = 0.47, BEND = 0.32;
/** Half widths of the painted rings of a full-size face, and what they are worth. */
const RINGS: [number, number][] = [[0.1, 10], [0.2, 8], [0.3, 6], [0.4, 4], [0.5, 2]];
/** What stops an arrow at the far end: metres before the middle of the wall, from and to which height. */
const STOPS = [[1.1, 2.16, 2.36], [0.7, 2.36, 2.62], [0.42, -2, 2.16], [0.25, 2.62, 3]] as const;
/** The archer stands with the left shoulder to the target. */
const TURN = 1.05;

const Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3(), X = new THREE.Vector3(), T = new THREE.Vector3();
const M = new THREE.Matrix4(), BOW = new THREE.Matrix4(), L = new THREE.Matrix4(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), E = new THREE.Euler();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

/** A round face looking back down the range. */
interface Face { x: number; y: number; z: number; r: number; scale: number; bonus: number; slides: boolean }
interface Arrow { pos: THREE.Vector3; vel: THREE.Vector3; q: THREE.Quaternion; state: 'none' | 'fly' | 'stuck'; age: number; shake: number; on: Face | null; dz: number }
interface Gourd { x: number; y: number; z: number; swing: number; speed: number; cut: boolean; at: THREE.Vector3; vel: THREE.Vector3; spin: number; turn: number; rest: boolean }

/**
 * The archery range: take a bow from the rack, look at what is to be hit, hold to draw and let go. At full draw the arrow goes where the
 * cross on the screen is; let go early and it falls short. Ten arrows make a round.
 */
export class Archery implements Toy {
  private group = new THREE.Group();
  private grips: THREE.InstancedMesh[]; private limbs: THREE.InstancedMesh[]; private strings: THREE.InstancedMesh[]; private arrowMesh: THREE.InstancedMesh[];
  private gourdMesh: THREE.InstancedMesh[]; private cordMesh: THREE.InstancedMesh[]; private slide: THREE.Group;
  private faces: Face[] = []; private mover: Face; private gourds: Gourd[] = [];
  private arrows: Arrow[] = [];
  private on = false; private walk: Walkup;
  private y: number; private time = 0;
  /** 0..1; seconds at full draw; seconds until the next arrow is on the string; shots loosed; points; seconds since the round ended */
  private draw = 0; private full = 0; private wait = 0; private shot = 0; private score = 0; private done = 0; private snap = 0;
  private held = false; private stir = true;

  constructor(private ctx: PlayCtx) {
    const w = ctx.world, m = ctx.models, y = this.y = w.terrainAt(STAND.x, STAND.z) + PAVE, at = (ahead: number, right: number) => ({ x: STAND.x + ahead, z: STAND.z + right });
    for (const b of BUTTS) { const p = at(b.ahead, b.right); this.faces.push({ x: p.x - 0.1, y: w.terrainAt(p.x, p.z) + 1.2, z: p.z, r: 0.6, scale: 1, bonus: b.bonus, slides: false }); }
    const r = at(RAIL.ahead, RAIL.right);
    this.mover = { x: r.x - 0.06, y: w.terrainAt(r.x, r.z) + RAIL.height + 0.1 - 0.62, z: r.z, r: 0.42, scale: 0.7, bonus: 5, slides: true };
    this.faces.push(this.mover);
    this.slide = m.spawn('slideTarget'); this.slide.rotation.y = -Math.PI / 2;
    this.group.add(this.slide);
    const g = at(GOURDS.ahead, GOURDS.right), gy = w.terrainAt(g.x, g.z) + GOURDS.height;
    for (const k of GOURDS.xs) this.gourds.push({ x: g.x, y: gy, z: g.z + k, swing: 0, speed: 0, cut: false, at: new THREE.Vector3(), vel: new THREE.Vector3(), spin: 0, turn: 0, rest: false });
    this.grips = m.spawnMany('bowGrip', 4); this.limbs = m.spawnMany('bowLimb', 8); this.strings = m.spawnMany('bowString', 8); this.arrowMesh = m.spawnMany('arrow', POOL + 1);
    this.gourdMesh = m.spawnMany('gourd', this.gourds.length); this.cordMesh = m.spawnMany('gourdCord', this.gourds.length);
    for (const q of [...this.grips, ...this.limbs, ...this.strings, ...this.arrowMesh, ...this.gourdMesh, ...this.cordMesh]) this.group.add(q);
    for (let i = 0; i < POOL; i++) this.arrows.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), state: 'none', age: 0, shake: 0, on: null, dz: 0 });
    // three bows hang on the rack besides the one that is taken from it
    for (let k = 0; k < 4; k++) this.rack(k);
    ctx.group.add(this.group);
    this.walk = new Walkup(ctx.player, (x, z, h) => w.groundAt(x, z, h));
    this.set();
    this.show();
  }

  get ride(): string { return this.on ? 'archery' : ''; }
  get busy(): boolean { return this.on; }
  /** The cross on the screen is wanted; whether the bow is fully drawn. */
  get aiming(): { show: boolean; ok: boolean; label: string } { return { show: this.on && this.done === 0, ok: this.full > 0, label: this.full > 0 ? '拉满了，松手' : '' }; }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.on || this.walk.busy || Math.abs(p.y - this.y) > 1) return null;
    if (Math.hypot(p.x - STAND.x, p.z - STAND.z) > 1.7 && Math.hypot(p.x - SHED.x + 0.3, p.z - SHED.z) > 1.4) return null;
    return { text: '射箭', act: () => this.begin() };
  }

  private begin(): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    this.ctx.face(Math.PI / 2, 0.03);
    this.walk.start({ x: STAND.x, z: STAND.z, yaw: Math.PI / 2 - TURN, y: this.y }, () => {
      pl.startPose('idle', { x: STAND.x, z: STAND.z, yaw: Math.PI / 2 - TURN, lock: true });
      if (pl.state !== 'pose') return;
      this.on = true; this.reset();
    });
  }

  /** A fresh round: ten arrows, all gourds on their cords. */
  private reset(): void { this.shot = 0; this.score = 0; this.done = 0; this.draw = 0; this.full = 0; this.wait = 0.7; this.held = false; this.set(); }
  private set(): void {
    for (const a of this.arrows) if (a.state === 'stuck') a.state = 'none';
    for (const g of this.gourds) { g.cut = false; g.rest = false; g.swing = 0.12; g.speed = 0; }
    this.stir = true;
  }

  private leave(): void {
    this.on = false; this.draw = 0; this.full = 0;
    this.rack(0); this.stir = true;
    this.ctx.player.endPose(STAND.x - 0.1, STAND.z);
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.on) return;
    const best = this.ctx.store.get('archery.best');
    hint(this.done > 0 ? `${this.score} 分${best ? ` · 最好 ${best} 分` : ''} · 空格 再射一轮`
      : `按住鼠标或空格拉弓，松开放箭 · 第 ${Math.min(ROUND, this.shot + 1)} / ${ROUND} 支 · ${this.score} 分`);
    offer('不射了', () => this.leave());
  }

  // ---------------------------------------------------------------- the bow
  /** Puts the parts of bow `k` where BOW says, its string drawn by `pull` (0..1); P is left at the nock, in the bow's space. */
  private pose(k: number, pull: number): void {
    const bend = BEND * pull, c = Math.cos(bend), s = Math.sin(bend);
    P.set(0, 0, -BRACE - PULL * pull);
    for (const m of this.grips) m.setMatrixAt(k, BOW);
    for (const up of [1, -1]) {
      const i = k * 2 + (up > 0 ? 0 : 1);
      L.compose(A.set(0, up * ROOT, 0), Q.setFromEuler(E.set(-up * bend, 0, up > 0 ? 0 : Math.PI, 'XYZ')), ONE);
      for (const m of this.limbs) m.setMatrixAt(i, M.multiplyMatrices(BOW, L));
      // half of the string, from the tip of the limb to the nock
      A.set(0, up * (ROOT + TIP_Y * c + TIP_Z * s), TIP_Z * c - TIP_Y * s);
      B.subVectors(P, A);
      const l = B.length();
      L.compose(A, Q.setFromUnitVectors(Y, B.divideScalar(l)), S.set(1, l, 1));
      for (const m of this.strings) m.setMatrixAt(i, M.multiplyMatrices(BOW, L));
    }
    for (const m of [...this.grips, ...this.limbs, ...this.strings]) m.instanceMatrix.needsUpdate = true;
  }

  private rack(k: number): void {
    const c = Math.cos(SHED.yaw), s = Math.sin(SHED.yaw), lx = -0.75 + 0.5 * k, lz = -0.79;
    Q.setFromEuler(E.set(-0.05, SHED.yaw + Math.PI / 2, 0, 'YXZ'));
    BOW.compose(A.set(SHED.x + lx * c + lz * s, this.y + 0.99, SHED.z - lx * s + lz * c), Q, ONE);
    this.pose(k, 0);
  }

  /** Where the eye of the archer is resting: the first thing under the cross. */
  private target(out: THREE.Vector3): THREE.Vector3 {
    const cam = this.ctx.camera;
    cam.getWorldDirection(D);
    const o = cam.position;
    let t = 60;
    if (D.x > 0.05) {
      t = Math.min(t, (STAND.x + BANK.ahead - 0.4 - o.x) / D.x);
      for (const f of this.faces) { const q = (f.x - o.x) / D.x; if (q <= 0 || q >= t) continue; const up = Math.abs(o.y + D.y * q - f.y), z = o.z + D.z * q;
        // (one aims ahead of the target that slides: anywhere along its rail counts)
        if (f.slides ? up < f.r && Math.abs(z - STAND.z - RAIL.right) < RAIL.travel + f.r : Math.hypot(up, z - f.z) < f.r) t = q; }
      const g = this.gourds[0], q = (g.x - o.x) / D.x;
      if (q > 0 && q < t) for (const u of this.gourds) if (!u.cut && Math.hypot(o.y + D.y * q - (u.y - 0.62), o.z + D.z * q - u.z) < 0.2) t = q;
    }
    if (D.y < -0.02) t = Math.min(t, (this.y - o.y) / D.y);
    return out.copy(o).addScaledVector(D, Math.max(4, t));
  }

  private loose(from: THREE.Vector3, dir: THREE.Vector3, far: number): void {
    const a = this.arrows.find((q) => q.state === 'none') ?? this.arrows.reduce((p, q) => (q.age > p.age ? q : p));
    const v = SPEED * (0.4 + 0.6 * this.draw), t = far / SPEED, loose = 0.011 * (1 - Math.min(1, this.full / 0.3)) + 0.0022;
    a.state = 'fly'; a.age = 0; a.on = null; a.shake = 0;
    a.pos.copy(from);
    // aimed so that a full draw drops exactly on to the cross; a weak one leaves the same way and falls short
    a.vel.copy(dir).multiplyScalar(SPEED); a.vel.y += 0.5 * G * t; a.vel.multiplyScalar(v / SPEED);
    a.vel.y += v * loose * (Math.random() + Math.random() - 1); a.vel.z += v * loose * (Math.random() + Math.random() - 1);
    this.shot++; this.wait = 1.15; this.snap = 1; this.stir = true;
    this.ctx.synth.twang(from.x, from.y, from.z, 0.6 + 0.4 * this.draw);
    this.ctx.audio.playAt('whoosh', from.x, from.y, from.z, 0.25, 4, 25);
  }

  private archer(dt: number, input: Input | null): void {
    const pl = this.ctx.player, h = pl.character.height;
    if (pl.state !== 'pose' || !pl.poseLock) { this.leave(); return; }
    const down = !!input && (input.down('Space') || input.down('Mouse0')), hit = !!input && (input.hit('Space') || input.hit('Mouse0'));
    if (this.done > 0) { this.done += dt; if (hit && this.done > 0.8) this.reset(); }
    this.wait = Math.max(0, this.wait - dt); this.snap *= Math.exp(-dt * 16);
    const ready = this.wait === 0 && this.done === 0 && this.shot < ROUND;
    if (ready && hit) this.held = true;
    const loosed = this.held && !down;
    if (ready && this.held && down) { this.draw = Math.min(1, this.draw + dt / DRAW); this.full = this.draw === 1 ? this.full + dt : 0; }
    // stand sideways to the aim, the bow arm along it
    const cam = this.ctx.camera;
    cam.getWorldDirection(D);
    const look = Math.atan2(D.x, D.z), aside = THREE.MathUtils.clamp(Math.atan2(Math.sin(look - Math.PI / 2), Math.cos(look - Math.PI / 2)), -0.75, 0.75), yaw = Math.PI / 2 + aside;
    seat(pl, STAND.x, this.y, STAND.z, yaw - TURN);
    this.target(H);
    // the left shoulder, then the fist an arm's length from it
    N.set(STAND.x + Math.cos(yaw - TURN) * 0.105 * h, this.y + 0.855 * h, STAND.z - Math.sin(yaw - TURN) * 0.105 * h);
    D.subVectors(H, N);
    D.normalize();
    if (Math.abs(aside) >= 0.75) D.set(Math.sin(yaw) * Math.hypot(D.x, D.z), D.y, Math.cos(yaw) * Math.hypot(D.x, D.z));
    // between shots the bow sinks a little
    const low = this.done > 0 ? 0.55 : 0.12 * (1 - this.draw) * (ready ? 1 : 0.6);
    T.copy(D); T.y -= low; T.normalize();
    X.crossVectors(Y, T).normalize(); U.crossVectors(T, X);
    U.applyAxisAngle(T, 0.14); X.applyAxisAngle(T, 0.14);      // canted, as one holds it
    K.copy(N).addScaledVector(T, 0.31 * h);
    BOW.makeBasis(X, U, T).setPosition(K);
    this.pose(0, this.draw * this.draw * (3 - 2 * this.draw) - 0.09 * this.snap);
    P.applyMatrix4(BOW);
    const c = pl.character;
    if (!c.headless) c.turnHead(this.done > 0 ? 0.35 : 0.98);
    c.reach('L', K, { stick: S.copy(U), knuckles: B.copy(T), bend: N.set(0, -1, 0).addScaledVector(X, 0.6) });
    c.fingers('L', 0.92);
    // the right hand: at the string with an arrow, back beside the hip to fetch the next one
    const nocked = this.shot < ROUND && this.done === 0 && this.wait < 0.35, fetch = THREE.MathUtils.smoothstep(this.wait, 0.1, 0.45) * (1 - THREE.MathUtils.smoothstep(this.wait, 0.85, 1.1));
    const w = this.done > 0 ? 0 : 1 - fetch;
    if (w > 0) { S.copy(P).addScaledVector(T, -0.02 - 0.05 * THREE.MathUtils.smoothstep(this.wait, 0.8, 1.15)); c.reach('R', S, { stick: U, knuckles: B.copy(T), weight: w, bend: N.copy(T).multiplyScalar(-1).addScaledVector(Y, 0.15) }); c.fingers('R', nocked ? 0.8 : 0.3, w); }
    // the arrow on the string lies on the bow's shelf
    if (nocked) { L.compose(S.copy(P).addScaledVector(X, 0.014), R.setFromRotationMatrix(M.makeBasis(X, U, T)), ONE); for (const m of this.arrowMesh) m.setMatrixAt(POOL, L); }
    else for (const m of this.arrowMesh) m.setMatrixAt(POOL, HIDE);
    this.stir = true;
    if (loosed) {
      this.held = false;
      if (this.draw > 0.25) { N.copy(P).addScaledVector(T, 0.1); D.subVectors(H, N); const l = D.length(); this.loose(N, D.divideScalar(l), l); }
      this.draw = 0; this.full = 0;
    } else if (!down) this.held = false;
    if (this.done === 0 && this.shot >= ROUND && this.wait === 0 && !this.arrows.some((a) => a.state === 'fly')) this.finish();
  }

  private finish(): void {
    const { store, notify } = this.ctx, best = store.get('archery.best');
    this.done = 0.01;
    if (this.score > best) store.set('archery.best', this.score);
    if (this.score > 0) this.ctx.audio.play('chime', { volume: 0.5 });
    notify(this.score > best && best ? `${this.score} 分，新纪录！` : this.score >= 80 ? `${this.score} 分，神箭手！` : this.score >= 40 ? `${this.score} 分，射得真准！` : `这一轮 ${this.score} 分`);
  }

  // ---------------------------------------------------------------- what flies and what is hit
  private points(f: Face, y: number, z: number): void {
    const r = Math.hypot(y - f.y, z - f.z) / f.scale, ring = RINGS.find(([w]) => r < w);
    if (!ring) { this.ctx.notify('擦到草靶的边了'); return; }
    const n = ring[1] + f.bonus;
    this.score += n;
    if (ring[1] === 10) this.ctx.synth.ding(f.x, f.y, f.z, 1.6, 1);
    this.ctx.notify(ring[1] === 10 ? `正中红心！+${n} 分` : `+${n} 分`);
  }

  private fly(a: Arrow, dt: number): void {
    const x0 = a.pos.x, y0 = a.pos.y, z0 = a.pos.z;
    a.vel.y -= G * dt; a.pos.addScaledVector(a.vel, dt);
    // tested at the point of the arrow, which runs ahead of its nock
    K.copy(a.vel).normalize().multiplyScalar(0.78);
    const cross = (x: number) => { const p0 = x0 + K.x, p1 = a.pos.x + K.x; return p0 < x && p1 >= x ? (x - p0) / (p1 - p0) : -1; }, yAt = (u: number) => y0 + (a.pos.y - y0) * u + K.y, zAt = (u: number) => z0 + (a.pos.z - z0) * u + K.z;
    const g0 = this.gourds[0], u = cross(g0.x);
    if (u >= 0) for (const g of this.gourds) if (!g.cut && Math.hypot(yAt(u) - (g.y - 0.63), zAt(u) - g.z) < 0.17) {
      g.cut = true; g.at.set(g.x, g.y - 0.4, g.z); g.vel.set(a.vel.x * 0.09, 1.1, a.vel.z * 0.09 + (Math.random() - 0.5)); g.spin = 6 + Math.random() * 5; g.turn = 0;
      this.score += 8; this.ctx.notify('射中葫芦！+8 分'); this.ctx.synth.clack(g.x, g.y - 0.6, g.z, 1.2, 1);
      a.vel.multiplyScalar(0.55);
    }
    for (const f of this.faces) { const v = cross(f.x); if (v >= 0 && Math.hypot(yAt(v) - f.y, zAt(v) - f.z) < f.r) { const y = yAt(v), z = zAt(v); this.land(a, f.x, y, z, f); this.points(f, y, z); return; } }
    // the wall of straw, and the roof over it from the eave up to the ridge
    for (const [back, low, high] of STOPS) {
      const x = STAND.x + BANK.ahead - back, v = cross(x);
      if (v >= 0 && yAt(v) > this.y + low && yAt(v) < this.y + high && Math.abs(zAt(v) - STAND.z - BANK.right) < BANK.half + (low > 0 ? 0.5 : 0)) { this.land(a, x, yAt(v), zAt(v), null); return; }
    }
    const tip = K.add(a.pos), ground = this.ctx.world.terrainAt(tip.x, tip.z);
    if (tip.y < ground) { this.land(a, tip.x, ground, tip.z, null); return; }
    if (a.age > 4) a.state = 'none';
  }

  private land(a: Arrow, x: number, y: number, z: number, f: Face | null): void {
    K.copy(a.vel).normalize();
    a.q.setFromUnitVectors(Z, K);
    a.pos.set(x, y, z).addScaledVector(K, -0.78 + 0.12);      // the point is in; the origin is the nock
    a.state = 'stuck'; a.age = 0; a.shake = 1; a.on = f?.slides ? f : null; a.dz = f ? a.pos.z - f.z : 0;
    this.ctx.synth.thunk(x, y, z);
  }

  update(dt: number, _time: number, input: Input | null): void {
    const cam = this.ctx.camera.position, far = Math.hypot(cam.x - STAND.x - 14, cam.z - STAND.z);
    this.group.visible = far < FAR;
    this.walk.update(dt);
    if (this.on) this.archer(dt, input);
    if (far > FAR) return;
    this.time += dt;
    // the sliding target runs only while somebody shoots; it eases to a stop at both ends
    if (this.on) this.mover.z = STAND.z + RAIL.right + Math.sin(this.time * 0.62) * RAIL.travel;
    this.slide.position.set(this.mover.x + 0.06, this.mover.y + 0.62, this.mover.z);
    for (const a of this.arrows) {
      if (a.state === 'none') continue;
      this.stir = true; a.age += dt;
      if (a.state === 'fly') { for (let k = 0; k < 2 && a.state === 'fly'; k++) this.fly(a, dt / 2); if (a.state === 'fly') a.q.setFromUnitVectors(Z, K.copy(a.vel).normalize()); }
      else { a.shake *= Math.exp(-dt * 7); if (a.on) a.pos.z = a.on.z + a.dz; }
    }
    this.fruit(dt);
    if (this.stir) this.show();
  }

  private fruit(dt: number): void {
    const breeze = Math.sin(this.time * 0.9) * 0.03;
    for (const [i, g] of this.gourds.entries()) {
      if (!g.cut) { g.speed += (-(g.swing - breeze * Math.sin(i * 1.7 + this.time)) * 16 - g.speed * 0.7) * dt; g.swing += g.speed * dt; continue; }
      if (g.rest) continue;
      g.vel.y -= 9.8 * dt; g.at.addScaledVector(g.vel, dt); g.turn += g.spin * dt;
      const floor = this.ctx.world.terrainAt(g.at.x, g.at.z) + 0.12;
      if (g.at.y < floor) {
        g.at.y = floor;
        if (g.vel.y < -1) { g.vel.y *= -0.32; g.vel.x *= 0.6; g.vel.z *= 0.6; g.spin *= 0.55; this.ctx.synth.clack(g.at.x, g.at.y, g.at.z, 0.8, 0.5); }
        else { g.vel.y = 0; g.vel.x *= 1 - 3 * dt; g.vel.z *= 1 - 3 * dt; g.spin *= 1 - 4 * dt; if (Math.abs(g.vel.x) + Math.abs(g.vel.z) < 0.05) { g.rest = true; } }
      }
    }
    this.gourds.forEach((g, i) => {
      L.compose(A.set(g.x, g.y, g.z), Q.setFromEuler(E.set(0, 0, g.swing)), ONE);
      for (const m of this.cordMesh) { m.setMatrixAt(i, g.cut ? L.compose(A, Q, S.set(1, 0.45, 1)) : L); m.instanceMatrix.needsUpdate = true; }
      if (!g.cut) L.compose(A.set(g.x + Math.sin(g.swing) * 0.4, g.y - Math.cos(g.swing) * 0.4, g.z), Q, ONE);
      else { Q.setFromEuler(E.set(Math.PI / 2 * Math.min(1, g.turn), 0.7 * i, g.turn, 'YXZ')); B.set(0, 0.2, 0).applyQuaternion(Q); L.compose(A.copy(g.at).add(B), Q, ONE); }
      for (const m of this.gourdMesh) { m.setMatrixAt(i, L); m.instanceMatrix.needsUpdate = true; }
    });
  }

  private show(): void {
    if (!this.on) for (const m of this.arrowMesh) m.setMatrixAt(POOL, HIDE);
    this.arrows.forEach((a, i) => {
      if (a.state === 'none') L.copy(HIDE);
      else { Q.copy(a.q); if (a.shake > 0.01) Q.multiply(R.setFromEuler(E.set(Math.sin(a.age * 75) * 0.045 * a.shake, 0, 0))); L.compose(a.pos, Q, ONE); }
      for (const m of this.arrowMesh) m.setMatrixAt(i, L);
    });
    for (const m of this.arrowMesh) m.instanceMatrix.needsUpdate = true;
    this.stir = false;
  }
}
