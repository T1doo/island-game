import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Villa } from '../../villa/Villa';
import { ParlourGame, type ParlourCtx } from './common';
import { aimFor, score } from './board';

const V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), ZED = new THREE.Vector3(0, 0, 1);
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
/** the board's face, the throwing line, how high the bull hangs */
const FACE = 0.052, LINE = 2.3, HIGH = 1.73, START = 301, FLY = 0.3;

interface Dart { mesh: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; t: number; /** -1: put away, 0: in the hand, 1: in the air, 2: in the board */ s: -1 | 0 | 1 | 2; tilt: [number, number] }

/** 301 at the dartboard: three darts each, down to exactly nothing. */
export class Darts extends ParlourGame {
  readonly ride = 'darts';
  private state: 'aim' | 'throw' | 'look' | 'his' | 'over' = 'over';
  private left = [START, START];
  private who: 0 | 1 = 0;
  private from = START;                    // what was left when this turn began
  private thrown = 0; private marks: string[] = [];
  private aim = new THREE.Vector2(); private sway = new THREE.Vector2(); private wide = 0.03;
  private hold = -1; private t = 0; private time = Math.random() * 50;
  private played = false;
  /** the dart on its way, so that one turn of the arm throws one dart */
  private cur: Dart | null = null;
  private ring: THREE.Mesh; private dot: THREE.Mesh;
  private swing = 0;                       // the arm: 0 up beside the eye, below 0 drawn back, 1 stretched out

  static async make(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }): Promise<Darts> {
    const list = await Promise.all([0, 1, 2, 3, 4, 5].map((i) => this.piece(villa, i < 3 ? 'dart_a' : 'dart_b')));
    return new Darts(c, villa, item, list);
  }

  private darts: Dart[];
  private constructor(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }, list: THREE.Group[]) {
    super(c, villa, item);
    this.floor = HIGH;
    this.darts = list.map((mesh, i) => ({ mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, s: -1, tilt: [0.1 + 0.05 * Math.sin(i * 9), 0.07 * Math.sin(i * 5)] }));
    const mat = (o: number) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false, depthTest: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), mat(0.75)); this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 20), mat(0.95));
    this.ring.visible = this.dot.visible = false; this.ring.renderOrder = this.dot.renderOrder = 4;
    this.group.add(...list, this.ring, this.dot);
    this.rack();
  }

  /** Nobody plays: the darts wait in the board, as someone left them. */
  private rack(): void {
    [[0.021, 0.108], [-0.014, 0.103], [0.062, -0.052], [-0.075, 0.03], [0.012, -0.118], [0.004, 0.006]].forEach(([x, y], i) => { const d = this.darts[i]; d.s = 2; d.to.set(x, y, FACE - 0.011); this.pin(d); });
  }

  /** Stuck in the board, tail a little up. */
  private pin(d: Dart): void {
    d.mesh.visible = true;
    d.mesh.position.copy(d.to);
    d.mesh.quaternion.setFromUnitVectors(ZED, V.set(Math.sin(d.tilt[1]), -Math.sin(d.tilt[0]), -1).normalize());
  }

  get button(): string { return this.state === 'over' ? '再来一局' : this.state === 'aim' ? (this.hold >= 0 ? '松手出镖' : '按住稳住') : '看镖'; }

  offer(at: THREE.Vector3): string | null {
    const p = this.local(at, V);
    if (Math.abs(p.y + HIGH) > 0.5 || Math.abs(p.x) > 0.75 || p.z < 0.2 || p.z > 3) return null;
    return this.played ? '接着玩飞镖' : '玩一局飞镖';
  }

  begin(): void {
    if (!this.played) this.restart(); else { this.state = this.who ? 'his' : 'aim'; this.t = 0; for (const d of this.darts) if (d.s === 1) { d.s = 2; this.pin(d); } }
    this.score();
  }

  private restart(): void {
    this.left = [START, START]; this.who = 0; this.played = true;
    this.c.hud.say('301', '从 301 分往下扣，正好扣到 0 就赢');
    this.fresh();
  }

  /** Three darts for whoever is next. */
  private fresh(): void {
    this.from = this.left[this.who]; this.thrown = 0; this.marks = []; this.t = 0; this.hold = -1;
    for (let i = 0; i < 3; i++) { const d = this.darts[this.who * 3 + i]; d.s = -1; d.mesh.visible = false; }
    if (this.left[0] === START && this.left[1] === START) for (const d of this.darts) { d.s = -1; d.mesh.visible = false; }
    this.state = this.who ? 'his' : 'aim';
    this.score();
  }

  private score(): void { this.c.hud.score(`你 <b>${this.left[0]}</b>`, [0, 1, 2].map((i) => this.marks[i] ?? '·').join('　'), `<b>${this.left[1]}</b> 球友`, this.state === 'over' ? -1 : this.who); }

  update(dt: number, input: Input | null): void {
    this.t += dt; this.time += dt;
    const t = this.time;
    if (input && this.state !== 'over') {
      const kx = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, ky = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, fine = this.hold >= 0 ? 0.55 : 1;
      this.aim.x = clamp(this.aim.x + (input.lookX * 0.00042 + kx * dt * 0.13) * fine, -0.24, 0.24);
      this.aim.y = clamp(this.aim.y + (-input.lookY * 0.00042 + ky * dt * 0.13) * fine, -0.24, 0.24);
    }
    // the hand is never quite still; holding steadies it for a while, then the arm tires
    const h = this.hold, want = h < 0 ? 0.028 : h < 2.3 ? 0.028 - 0.022 * smooth(h, 0, 0.85) : 0.006 + 0.05 * Math.min(1, (h - 2.3) / 2.5);
    this.wide += (want - this.wide) * (1 - Math.exp(-dt * 9));
    this.sway.set(Math.sin(t * 1.9) * 0.62 + Math.sin(t * 4.3 + 1) * 0.38, Math.sin(t * 2.3 + 2) * 0.62 + Math.sin(t * 3.7) * 0.38).multiplyScalar(this.wide);
    switch (this.state) {
      case 'aim': {
        const down = !!input && (input.down('Space') || (input.locked && input.down('Mouse0')));
        if (this.hold < 0) { if (down && this.t > 0.3 && (input!.hit('Space') || input!.hit('Mouse0'))) this.hold = 0; this.swing += (0 - this.swing) * (1 - Math.exp(-dt * 10)); }
        else if (down) { this.hold += dt; this.swing += (-1 - this.swing) * (1 - Math.exp(-dt * 7)); }
        else if (input) { this.state = 'throw'; this.t = 0; this.hold = -1; }
        break;
      }
      case 'throw': {
        this.swing = Math.min(1, this.swing + dt * 15);
        const d = this.cur ?? this.darts[this.thrown];
        if (!this.cur && this.swing > 0.55) this.let(d, this.aim.x + this.sway.x + (Math.random() - 0.5) * 0.007, this.aim.y + this.sway.y + (Math.random() - 0.5) * 0.007, d.mesh.position);
        if (this.cur?.s === 2) { this.cur = null; this.state = 'look'; this.t = 0; }
        break;
      }
      case 'look': {
        this.swing += (0 - this.swing) * (1 - Math.exp(-dt * 6));
        if (this.t > (this.thrown >= 3 || this.left[this.who] === 0 ? 1.7 : 0.55)) this.on();
        break;
      }
      case 'his': {
        this.swing += (0 - this.swing) * (1 - Math.exp(-dt * 6));
        const d = this.cur ?? this.darts[3 + this.thrown];
        if (!this.cur && this.t > (this.thrown ? 0.9 : 1.5)) {
          const [x, y] = aimFor(this.left[1]), e = [0.052, 0.034, 0.021][clamp(this.c.store.get('darts.streak'), 0, 2)], g = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.6 * e;
          this.let(d, x + g(), y + g(), V.set(0.55, -0.12, LINE - 0.45));
        }
        if (this.cur?.s === 2) { this.cur = null; this.state = 'look'; this.t = 0; }
        break;
      }
      case 'over': if (input && (input.hit('Space') || input.hit('Enter') || (input.locked && input.hit('Mouse0')))) this.restart();
    }
    if (!this.active) return;
    this.fly(dt);
    this.body();
    this.film();
    const show = this.state === 'aim';
    this.ring.visible = this.dot.visible = show;
    if (show) { this.ring.position.set(this.aim.x, this.aim.y, FACE + 0.006); this.ring.scale.setScalar(Math.max(0.007, this.wide * 1.02)); this.dot.position.set(this.aim.x + this.sway.x, this.aim.y + this.sway.y, FACE + 0.006); }
  }

  private let(d: Dart, x: number, y: number, from: THREE.Vector3): void { this.cur = d; d.s = 1; d.t = 0; d.from.copy(from); d.to.set(x, y, FACE - 0.011); d.mesh.visible = true; }

  private fly(dt: number): void {
    for (const d of this.darts) {
      if (d.s !== 1) continue;
      d.t += dt;
      const k = Math.min(1, d.t / FLY), at = (q: number, out: THREE.Vector3) => { out.lerpVectors(d.from, d.to, q); out.y += 0.24 * q * (1 - q); return out; };
      if (k < 1) { at(k, d.mesh.position); d.mesh.quaternion.setFromUnitVectors(ZED, at(Math.min(1, k + 0.05), V).sub(d.mesh.position).normalize()); continue; }
      d.s = 2; this.pin(d);
      this.world(d.to.x, d.to.y, d.to.z, V); this.c.sound.thud(V.x, V.y, V.z);
      this.count(d);
    }
  }

  private count(d: Dart): void {
    const h = score(d.to.x, d.to.y), left = this.left[this.who] - h.points, hud = this.c.hud, mine = !this.who;
    this.thrown++;
    this.marks.push(h.points ? `${h.points}` : '✕');
    if (left < 0) { this.left[this.who] = this.from; this.thrown = 3; hud.say('扣过头了', `这一轮不算，还剩 ${this.from} 分`, '#ffb3a0'); }
    else {
      this.left[this.who] = left;
      if (left === 0) this.win();
      else if (mine && h.points >= 40) hud.say(h.name, `${h.points} 分！还剩 ${left}`, '#ffe08a');
      else if (mine && h.points === 0) hud.say('脱靶', '', '#ffb3a0');
      else if (mine && h.name.length > 2) hud.say(h.name, `${h.points} 分`, '#9ff0c4');
    }
    this.score();
  }

  private win(): void {
    const { store, hud, sound } = this.c;
    if (!this.who) {
      const n = store.add('darts.win'), row = store.add('darts.streak');
      hud.say('正好归零，你赢了！', row > 1 ? `连赢 ${row} 局 · 一共赢过 ${n} 局` : '', '#ffe08a');
      this.world(0, 0, 0.3, V); [1, 1.26, 1.5, 2].forEach((k, i) => sound.ding(V.x, V.y, V.z, k, 0.8 - i * 0.1));
    } else { store.set('darts.streak', Math.max(0, Math.min(2, store.get('darts.streak')) - 1)); hud.say('球友先归零了', '再来一局？'); }
  }

  /** The next dart, the other player, or the end. */
  private on(): void {
    if (this.left[this.who] === 0) { this.state = 'over'; this.played = false; this.score(); return; }
    this.t = 0;
    if (this.thrown < 3) { this.state = this.who ? 'his' : 'aim'; return; }
    this.who = (1 - this.who) as 0 | 1;
    this.fresh();
  }

  /** At the line, the dart beside the eye: the arm goes back, then straight at the board. */
  private body(): void {
    const p = this.c.player, ch = p.character;
    this.stand(-0.02, LINE + 0.12, Math.PI);
    if (p.posing !== 'dartAim') p.poseSwap('dartAim');
    const eye = this.eye(A), s = this.swing, f = s < 0 ? 0.47 + 0.09 * s : 0.47 + 0.2 * s, up = -0.07 - 0.05 * Math.max(0, s) ** 2, side = 0.1 - 0.03 * Math.max(0, s);
    B.set(this.aim.x, this.aim.y, FACE).sub(eye).normalize();                      // the way to the board
    V.copy(eye).addScaledVector(B, f); V.x += side; V.y += up;
    const d = this.darts[this.thrown];
    const held = !this.who && !this.cur && this.thrown < 3 && d.s < 1 && (this.state === 'aim' || this.state === 'throw');
    if (held) { d.s = 0; d.mesh.visible = true; d.mesh.position.copy(V).addScaledVector(D.set(this.aim.x, this.aim.y, FACE).sub(V).normalize(), 0.06); d.mesh.quaternion.setFromUnitVectors(ZED, D); }
    this.world(V.x + 0.036, V.y - 0.014, V.z + 0.005, N);
    const rest = this.who || this.state === 'over' ? 0 : 1;
    ch.reach('R', N, { stick: this.turn(-0.15, 0.1, 1, this.s3).normalize(), knuckles: this.turn(-0.25, 1 - 0.7 * Math.max(0, s), -0.1 - 0.6 * Math.max(0, s), this.k3).normalize(), bend: this.turn(0.5, -1, 0.1, this.b3), weight: rest });
  }
  private s3 = new THREE.Vector3(); private k3 = new THREE.Vector3(); private b3 = new THREE.Vector3();

  /** The thrower's eye, in the board's space. */
  private eye(out: THREE.Vector3): THREE.Vector3 { return out.set(0, -HIGH + 0.935 * this.c.player.character.height, LINE - 0.02); }

  private film(): void {
    const o = this.shot, e = this.eye(A);
    this.world(e.x, e.y, e.z, o.at);
    const near = this.state === 'look' || this.state === 'his' ? 1 : 0;
    this.world(this.aim.x * 0.4 * (1 - near), this.aim.y * 0.4 * (1 - near), FACE, o.to);
    o.fov = near ? 21 : 31;
  }

  hint(): string { return this.state === 'over' ? '空格 再来一局' : this.state === 'aim' ? (this.hold >= 0 ? '圈最小的时候松开' : '移动鼠标瞄准 · 按住左键稳住手，松开出镖') : this.who ? '球友在投…' : ''; }

  rest(): void {}

  stop(): void {
    super.stop();
    this.hold = -1; this.swing = 0; this.cur = null; this.ring.visible = this.dot.visible = false;
    for (const d of this.darts) { if (d.s === 1) { d.s = 2; this.pin(d); this.count(d); } if (d.s === 0) { d.s = -1; d.mesh.visible = false; } }
    this.c.hud.clear();
    if (!this.played) this.rack();
    else if (this.thrown >= 3) { this.who = (1 - this.who) as 0 | 1; this.from = this.left[this.who]; this.thrown = 0; this.marks = []; }
  }
}
