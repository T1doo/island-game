import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Villa } from '../../villa/Villa';
import { ballGeometry, ballMaterial, blob } from './balls';
import { ParlourGame, wrap, type ParlourCtx } from './common';
import { ballMark } from './ParlourHud';
import { EightBall, POCKETS, POOL, Table, Thinker, kindOf, type Plan } from './pool';

const R = POOL.r, X = POOL.x, Z = POOL.z, BED = POOL.bed, TOP = POOL.top, W = POOL.w, D = POOL.d, Y = BED + R;
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
/** the way round the table for a pair of feet */
const FX = W + 0.24, FZ = D + 0.24;
/** what the cue ball is told: [name, english, what it does] */
const TIPS: [string, number][] = [['跟进', 0.75], ['定住', 0], ['拉回', -0.85]];
const FULL = 1.35;          // seconds to a full power bar
const LAMP = 1.6;           // whatever hangs lower than this over a table would be in the way of the players too
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), ZED = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);

type State = 'place' | 'aim' | 'stroke' | 'roll' | 'think' | 'his' | 'over';

/** Metres from a point to the edge of a rectangle around the middle, along (dx, dz). */
const exit = (x: number, z: number, dx: number, dz: number, hx: number, hz: number): number => Math.min(dx ? (Math.sign(dx) * hx - x) / dx : 99, dz ? (Math.sign(dz) * hz - z) / dz : 99);

/** Eight-ball at one table, against a regular of the house whose cue plays by itself. */
export class Billiards extends ParlourGame {
  readonly ride = 'pool';
  private table = new Table();
  private rules = new EightBall();
  private state: State = 'over';
  private angle = 0; private pitch = 0.3;
  private tip = 0;
  private hold = -1;
  private power = 0;
  private t = 0;
  private turned = 0;
  private thinker: Thinker | null = null; private plan: Plan | null = null;
  private want: number[] = [];
  private free = false;                 // the cue ball may be placed
  private played = false;               // there is a game on this table to come back to
  private won = false;
  private breaker: 0 | 1 = 0;
  /** where the feet are: the way round the table and how far out (1: right beside it) */
  private phi = Math.PI; private rho = 1; private pace = 0;
  private face = 0;
  private grip = 1.2;
  private slide = 0;                    // how far the cue is drawn back (negative: gone through)
  private meshes: THREE.Object3D[] = []; private set: THREE.BatchedMesh; private shades: THREE.InstancedMesh;
  private lines: THREE.Mesh[] = []; private ring: THREE.Mesh;
  private quiet = 0;
  private wasPitch = 0.3;

  static async make(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }): Promise<Billiards> {
    const [mine, his, chalk] = [await this.piece(villa, 'pool_cue'), await this.piece(villa, 'pool_cue'), await this.piece(villa, 'pool_chalk')];
    return new Billiards(c, villa, item, mine, his, chalk);
  }

  private constructor(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }, private mine: THREE.Group, private his: THREE.Group, chalk: THREE.Group) {
    super(c, villa, item);
    // all sixteen in one draw; `meshes` are only where they are and how they are turned
    const geos = Array.from({ length: 16 }, (_, n) => ballGeometry(n)), v = geos[0].getAttribute('position').count, idx = geos[0].index!.count;
    this.set = new THREE.BatchedMesh(16, v * 16, idx * 16, ballMaterial(villa));
    this.set.receiveShadow = true; this.set.sortObjects = false; this.set.perObjectFrustumCulled = false; this.set.frustumCulled = false;
    geos.forEach((g, n) => {
      this.set.addInstance(this.set.addGeometry(g)); g.dispose();
      const m = new THREE.Object3D();
      m.quaternion.setFromAxisAngle(V.set(Math.sin(n * 7.1), Math.sin(n * 3.3), Math.cos(n * 5.7)).normalize(), n * 2.1);
      this.meshes.push(m);
    });
    this.shades = blob(16);
    chalk.position.set(0.31, TOP, 0.665); chalk.rotation.y = 0.5;
    const line = (o: number) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false });
    for (const o of [0.5, 0.85, 0.35]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), line(o)); this.lines.push(m); }
    this.ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.86, R, 40).rotateX(-Math.PI / 2), line(0.85));
    for (const m of [...this.lines, this.ring]) { m.visible = false; m.renderOrder = 3; }
    this.group.add(this.set, this.shades, mine, his, chalk, ...this.lines, this.ring);
    this.table.onHit = (kind, force, x, z) => {
      if (force < 0.03) return;
      this.world(x, BED, z, V2);
      if (kind === 'ball') { if (this.quiet > 0 && force < 1) return; this.quiet = 0.02; c.sound.balls(V2.x, V2.y, V2.z, force); }
      else if (kind === 'cushion') c.sound.cushion(V2.x, V2.y, V2.z, force); else c.sound.pocket(V2.x, V2.y, V2.z);
    };
    this.table.rack();
    this.draw(0);
    this.lay(this.mine, 1); this.lay(this.his, -1);
  }

  get button(): string { return this.state === 'over' ? '再来一局' : this.state === 'place' ? '放好' : this.state === 'aim' ? (this.hold >= 0 ? '松手击球' : '按住蓄力') : '看球'; }
  /** The phone's extra button: where the cue meets the ball. */
  get tipName(): string { return TIPS[this.tip][0]; }
  get aiming(): boolean { return this.active && this.state === 'aim'; }

  offer(at: THREE.Vector3): string | null {
    const p = this.local(at, V);
    if (Math.abs(p.y) > 0.5 || Math.abs(p.x) > W + 0.95 || Math.abs(p.z) > D + 0.95) return null;
    return this.played ? '接着打台球' : '打一局台球';
  }

  begin(): void {
    const p = this.local(this.c.player.pos, V);
    this.toRound(p.x, p.z);
    if (!this.played) this.fresh();
    else this.next();
  }

  private fresh(): void {
    this.table.rack();
    this.rules.start(this.breaker); this.breaker = (1 - this.breaker) as 0 | 1;
    this.played = true; this.won = false; this.free = this.rules.turn === 0;
    this.meshes.forEach((m) => m.quaternion.random());
    this.c.hud.say(this.rules.turn ? '对方开球' : '你来开球', this.rules.turn ? '' : '打散球堆，谁先进球谁挑花色');
    this.next();
  }

  /** Whoever's turn it is gets ready. */
  private next(): void {
    this.want = this.rules.targets(this.table);
    this.hold = -1; this.slide = 0; this.t = 0;
    if (this.rules.turn) {
      if (this.free && !this.table.balls[0].on) this.spot();
      this.thinker = new Thinker(this.table, this.want, this.free && !this.rules.opening, this.rules.opening); this.plan = null;
      this.state = 'think';
      if (this.pitch < 0.8) this.wasPitch = this.pitch;
    } else {
      if (this.free && !this.table.balls[0].on) this.spot();
      this.state = this.free ? 'place' : 'aim';
      this.pitch = this.wasPitch;
      this.turnToBest();
    }
    this.score();
  }

  /** The cue ball back on the table, where there is room. */
  private spot(): void {
    for (let i = 0; i < 60; i++) { const x = -X / 2 - 0.02 * (i % 9), z = (i % 2 ? 1 : -1) * 0.03 * Math.floor(i / 2) % 0.5; if (this.table.free(x, z, 0)) { this.table.put(0, x, z); return; } }
    this.table.put(0, -X / 2, 0);
  }

  /** Begin by looking at something worth hitting. */
  private turnToBest(): void {
    const c = this.table.balls[0];
    let best = Infinity;
    for (const n of this.want) {
      const b = this.table.balls[n], d = Math.hypot(b.x - c.x, b.z - c.z);
      const score = d + (this.table.clear2(c.x, c.z, b.x, b.z, [0, n]) ? 0 : 5);
      if (score < best) { best = score; this.angle = Math.atan2(b.z - c.z, b.x - c.x); }
    }
    if (this.rules.opening) this.angle = Math.atan2(-c.z, X / 2 - c.x);
  }

  private score(): void {
    const t = this.table, side = (who: 0 | 1) => {
      const k = this.rules.kind[who], list = k === 'low' ? [1, 2, 3, 4, 5, 6, 7, 8] : k === 'high' ? [9, 10, 11, 12, 13, 14, 15, 8] : [];
      return list.map((n) => ballMark(n, !t.balls[n].on)).join('');
    };
    const [a, b] = [side(0), side(1)];
    this.c.hud.score(`你 ${a}`, a ? '' : '还没分花色', `${b} 球友`, this.state === 'over' ? -1 : this.rules.turn);
  }

  // ---------------------------------------------------------------- the game
  update(dt: number, input: Input | null): void {
    this.t += dt; this.quiet -= dt;
    const c = this.table.balls[0];
    if (input && this.state !== 'think' && this.state !== 'his') this.look(dt, input);
    switch (this.state) {
      case 'place': if (input) this.place(dt, input); break;
      case 'aim': if (input) this.charge(dt, input); break;
      case 'stroke': {
        // back at once, then through the ball
        const speed = 0.35 + 6.4 * this.power ** 1.5;
        this.slide -= Math.max(1.2, speed * 0.85) * dt;
        if (this.slide <= 0) this.hit(this.angle, speed, TIPS[this.tip][1]);
        break;
      }
      case 'roll': {
        this.slide = Math.max(-0.1, this.slide - dt * 1.4);
        this.table.step(Math.min(dt, 0.05));
        if (!this.table.moving && this.t > 0.5) this.done();
        break;
      }
      case 'think': {
        if (!this.plan) this.plan = this.thinker!.think();
        if (this.plan && this.t > 1.1) {
          this.thinker = null;
          if (this.free && !this.rules.opening) this.table.put(0, this.plan.x, this.plan.z);
          this.angle = this.plan.angle + 0.5 * (Math.random() < 0.5 ? 1 : -1); this.state = 'his'; this.t = 0; this.slide = 0.05;
        }
        break;
      }
      case 'his': {
        const p = this.plan!, k = 1 - Math.exp(-dt * 5);
        this.angle += wrap(p.angle - this.angle) * k;
        const back = 0.06 + 0.035 * Math.min(5, p.speed);
        if (this.t < 1.7) this.slide = 0.035 + 0.03 * Math.sin(this.t * 5.5);
        else if (this.t < 2.25) this.slide += (back - this.slide) * (1 - Math.exp(-dt * 7));
        else {
          this.slide -= p.speed * 0.85 * dt;
          if (this.slide <= 0) { const e = this.error; this.hit(p.angle + (Math.random() + Math.random() + Math.random() - 1.5) * e, p.speed * (1 + (Math.random() - 0.5) * 0.1), p.english); }
        }
        break;
      }
      case 'over': if (input && (input.hit('Space') || input.hit('Enter') || (input.locked && input.hit('Mouse0')))) this.fresh();
    }
    if (!this.active) return;
    this.body(dt, c);
    this.draw(dt);
    this.guides();
    this.film();
  }

  /** How crooked the other one shoots: carefully enough to be worth beating, more so for someone who keeps winning. */
  private get error(): number { return [0.028, 0.017, 0.009][clamp(this.c.store.get('pool.streak'), 0, 2)]; }

  private hit(angle: number, speed: number, english: number): void {
    this.table.strike(angle, speed, english);
    const b = this.table.balls[0];
    this.world(b.x, Y, b.z, V2);
    this.c.sound.cue(V2.x, V2.y, V2.z, Math.min(1, speed / 6));
    this.state = 'roll'; this.t = 0; this.free = false;
  }

  /** Everything lies still again. */
  private done(): void {
    const who = this.rules.turn, was = this.want, o = this.rules.judge(this.table, was), hud = this.c.hud, name = (k: string) => (k === 'low' ? '全色球（1 到 7）' : '花色球（9 到 15）');
    this.free = !!o.foul;
    if (o.win) {
      const mine = (o.win > 0) === (who === 0);
      this.state = 'over'; this.played = false; this.won = mine;
      const s = this.c.store;
      if (mine) {
        const n = s.add('pool.win'), row = s.add('pool.streak');
        hud.say('你赢了！', row > 1 ? `连赢 ${row} 局 · 一共赢过 ${n} 局` : '黑八入袋，漂亮', '#ffe08a');
        this.world(0, 1.2, 0, V2); [1, 1.26, 1.5, 2].forEach((k, i) => this.c.sound.ding(V2.x, V2.y, V2.z, k, 0.8 - i * 0.1));
      } else { s.set('pool.streak', Math.max(0, Math.min(2, s.get('pool.streak')) - 1)); hud.say('球友赢了', o.foul ? `${who ? '' : `打进黑八时${o.foul}`}` : who ? '对方把黑八打进了' : '黑八进早了'); }
      this.score();
      return;
    }
    if (o.foul) hud.say(who ? '对方犯规' : '犯规', `${o.foul} · ${who ? '白球随你摆' : '对方可以随意摆白球'}`, who ? '#9ff0c4' : '#ffb3a0');
    else if (o.taken) hud.say(who ? '对方进球' : '好球！', `${who ? '你' : '接下来你'}打${name(this.rules.kind[0])}`);
    else if (o.again && !who) hud.say(this.table.shot.potted.length > 1 ? `一杆 ${this.table.shot.potted.length} 球！` : '好球！', '接着打');
    this.next();
    if (!this.rules.turn && this.want[0] === 8) this.c.hud.say('打黑八', '进了就赢');
  }

  // ---------------------------------------------------------------- the player's hands
  private look(dt: number, input: Input): void {
    const fine = this.hold >= 0 ? 0.35 : input.down('ShiftLeft') ? 0.3 : 1, near = 0.45 + 0.55 * smooth(this.pitch, 0.4, 1.2);
    if (this.state === 'aim' || this.state === 'roll' || this.state === 'over') {
      if (this.state === 'aim') {
        this.angle = wrap(this.angle + input.lookX * 0.0021 * fine * near);
        const k = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX;
        this.turned = Math.abs(k) > 0.15 ? Math.min(1, this.turned + dt * 0.8) : 0;
        this.angle = wrap(this.angle + k * dt * (0.05 + 1.1 * this.turned ** 2) * fine);
      }
      const up = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + (Math.abs(input.stickY) > 0.3 ? input.stickY : 0);
      this.pitch = clamp(this.pitch + input.lookY * 0.0024 * (this.hold >= 0 ? 0.3 : 1) + up * dt * 0.9, 0.17, 1.42);
    } else if (this.state === 'place') this.pitch += (1.05 - this.pitch) * (1 - Math.exp(-dt * 3));
    if (input.hit('KeyR') && this.state === 'aim') { this.tip = (this.tip + 1) % TIPS.length; this.c.notify(['跟进：白球撞到以后继续往前', '定住：白球撞到以后停下来', '拉回：白球撞到以后往回滚'][this.tip]); }
  }

  private place(dt: number, input: Input): void {
    const b = this.table.balls[0], cos = Math.cos(this.angle), sin = Math.sin(this.angle);
    const kx = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, ky = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY;
    const r = kx * dt * 0.55 + input.lookX * 0.0011, f = ky * dt * 0.55 - input.lookY * 0.0011;
    if (r || f) {
      const half = this.rules.opening ? -X / 2 : X - R - 0.002;
      const x = clamp(b.x + cos * f - sin * r, -X + R + 0.002, half), z = clamp(b.z + sin * f + cos * r, -Z + R + 0.002, Z - R - 0.002);
      if (this.table.free(x, z, 0)) this.table.put(0, x, z); else if (this.table.free(x, b.z, 0)) this.table.put(0, x, b.z); else if (this.table.free(b.x, z, 0)) this.table.put(0, b.x, z);
    }
    if (input.hit('Space') || input.hit('Enter') || (input.locked && input.hit('Mouse0'))) { this.state = 'aim'; this.free = false; this.pitch = Math.min(0.4, this.wasPitch); this.turnToBest(); this.t = 0; }
  }

  private charge(dt: number, input: Input): void {
    const down = input.down('Space') || (input.locked && input.down('Mouse0'));
    if (this.hold < 0) { if (down && this.t > 0.25 && (input.hit('Space') || input.hit('Mouse0'))) this.hold = 0; else { this.slide += (0.025 + 0.012 * Math.sin(this.t * 2.2) - this.slide) * (1 - Math.exp(-dt * 8)); return; } }
    if (input.hit('KeyC') || input.hit('Backspace')) { this.hold = -1; this.c.hud.charge(null); return; }
    this.hold += dt;
    const u = (this.hold / FULL) % 2;
    this.power = u < 1 ? u : 2 - u;
    this.slide = 0.025 + 0.24 * this.power;
    this.c.hud.charge(this.power);
    if (!down) { this.c.hud.charge(null); this.hold = -1; if (this.pitch < 0.8) this.wasPitch = this.pitch; this.state = 'stroke'; this.t = 0; }
  }

  // ---------------------------------------------------------------- where the player stands
  private toRound(x: number, z: number): void { this.rho = Math.max(1, Math.max(Math.abs(x) / FX, Math.abs(z) / FZ)); this.phi = Math.atan2(z / FZ, x / FX); }
  private feet(out: THREE.Vector3): THREE.Vector3 {
    const c = Math.cos(this.phi), s = Math.sin(this.phi), m = Math.max(Math.abs(c), Math.abs(s));
    return out.set(c / m * FX * this.rho, 0, s / m * FZ * this.rho);
  }

  /** The feet go to where this shot is played from, round the table and never through it; the hands go to the cue. */
  private body(dt: number, ball: { x: number; z: number }): void {
    const p = this.c.player, ch = p.character, cos = Math.cos(this.angle), sin = Math.sin(this.angle), over = this.state === 'aim' || this.state === 'stroke' || (this.state === 'roll' && this.rules.turn === 0 && this.t < 0.45);
    const e = exit(ball.x, ball.z, -cos, -sin, W, D);
    let fx: number, fz: number;
    if (e < 1.12) { const d = Math.max(1.12, e + 0.26); fx = ball.x - cos * d + sin * -0.08; fz = ball.z - sin * d + cos * 0.08 * -1; }
    else {
      // from the side, where the ball lies too far from the end
      const qx = ball.x - cos * 0.95, qz = ball.z - sin * 0.95, here = this.feet(V).z, side = Math.abs(qz) > 0.12 ? Math.sign(qz) : Math.sign(here || 1);
      fx = clamp(qx, -W, W); fz = side * FZ;
    }
    const px = this.phi, pr = this.rho;
    this.toRound(fx, fz);
    const tPhi = this.phi, tRho = this.rho;
    this.phi = px; this.rho = pr;
    if (over || this.state === 'place') {
      const step = wrap(tPhi - px), most = dt * (over ? 7 : 2.4);
      this.phi = wrap(px + clamp(step * (1 - Math.exp(-dt * 9)), -most, most));
      this.rho += (tRho - pr) * (1 - Math.exp(-dt * 8));
      this.pace += (Math.abs(step) > 0.25 ? 1.6 : 0) - this.pace > 0 ? dt * 6 : -Math.min(this.pace, dt * 6);
    } else { this.rho += (Math.max(1.12, pr) - pr) * (1 - Math.exp(-dt * 4)); this.pace = Math.max(0, this.pace - dt * 6); }
    const at = this.feet(V);
    const look = over ? Math.atan2(ball.x - cos * 0.5 - at.x, ball.z - sin * 0.5 - at.z) : Math.atan2(-at.x * 0.6, -at.z);
    this.face = wrap(this.face + wrap(look - this.face) * (1 - Math.exp(-dt * 9)));
    this.stand(at.x, at.z, this.face);
    const anim = over ? 'cueAim' : this.pace > 0.5 ? 'walk' : 'idle';
    if (p.posing !== anim) p.poseSwap(anim);
    p.poseSpeed = this.pace;
    const share = over ? smooth(this.state === 'aim' ? this.t : 1, 0.05, 0.4) : 1;
    if (over) {
      this.aim(this.mine, ball, this.angle, this.slide);
      this.hands(ball, cos, sin, share);
    } else {
      // upright beside them, the butt on the floor
      const s = Math.sin(this.face), c = Math.cos(this.face), x = at.x - c * 0.3 + s * 0.16, z = at.z + s * 0.3 + c * 0.16;
      this.mine.position.set(x, 1.465, z); this.mine.quaternion.setFromUnitVectors(ZED, UP);
      this.world(x, ch.height * 0.62, z, A); this.turn(-c * 0.3 + s, 0, s * 0.3 + c, B);
      ch.reach('R', A, { stick: UP, knuckles: B.normalize(), bend: this.turn(-c - s * 0.4, -0.9, s - c * 0.4, N) });
    }
    const his = this.state === 'his' || (this.state === 'roll' && this.rules.turn === 1 && this.t < 0.5);
    this.his.visible = his;
    if (his) this.aim(this.his, ball.x === undefined ? { x: 0, z: 0 } : this.state === 'roll' ? this.struck : ball, this.angle, this.slide);
    if (this.state !== 'roll') this.struck = { x: ball.x, z: ball.z };
  }
  /** where the cue ball lay when it was hit */
  private struck = { x: 0, z: 0 };

  /** How steep the cue has to be to clear the cushion, the rail and the balls behind the cue ball. */
  private slope(ball: { x: number; z: number }, angle: number): number {
    const dx = -Math.cos(angle), dz = -Math.sin(angle);
    let k = 0.05;
    const over = (d: number, h: number) => { if (d < 1.4) k = Math.max(k, (h - Y) / Math.max(d, 0.03)); };
    over(exit(ball.x, ball.z, dx, dz, X, Z), BED + 0.05); over(exit(ball.x, ball.z, dx, dz, X + 0.045, Z + 0.045), TOP + 0.012); over(exit(ball.x, ball.z, dx, dz, W, D), TOP + 0.013);
    for (const b of this.table.balls) {
      if (!b.on || !b.n) continue;
      const ox = b.x - ball.x, oz = b.z - ball.z, d = ox * dx + oz * dz;
      if (d > R && d < 1.3 && Math.abs(ox * dz - oz * dx) < R + 0.012) over(d, BED + 2 * R + 0.012);
    }
    return Math.min(k, 0.95);
  }

  private dir = new THREE.Vector3();
  private aim(cue: THREE.Group, ball: { x: number; z: number }, angle: number, back: number): void {
    const from = this.state === 'roll' ? this.struck : ball, k = this.state === 'roll' ? this.steep : (this.steep += (this.slope(ball, angle) - this.steep) * 0.35), l = Math.hypot(1, k);
    this.dir.set(Math.cos(angle) / l, -k / l, Math.sin(angle) / l);
    cue.position.set(from.x, Y, from.z).addScaledVector(this.dir, -(R + 0.004 + back));
    cue.quaternion.setFromUnitVectors(ZED, this.dir);
  }
  private steep = 0.05;

  /** The left hand is the bridge on the cloth or the rail, the right one holds the butt. */
  private hands(ball: { x: number; z: number }, cos: number, sin: number, weight: number): void {
    const ch = this.c.player.character, from = this.state === 'roll' ? this.struck : ball, k = this.steep, arm = 0.31 * ch.height;
    ch.shoulder('L', A); this.local(A, A);
    let s = 0.16;
    for (; s < 1.1; s += 0.03) { const x = from.x - cos * s, z = from.z - sin * s; if (Math.hypot(x - A.x, z - A.z, (Math.abs(x) < X && Math.abs(z) < Z ? BED : TOP) - A.y) < arm) break; }
    if (s < 1.1) {
      // the palm a little to the left of the cue, which lies in the crook of the thumb
      const x = from.x - cos * s + sin * 0.022, z = from.z - sin * s - cos * 0.022, on = Math.abs(x) < X + 0.02 && Math.abs(z) < Z + 0.02 ? BED : TOP;
      this.world(x, Math.max(on + 0.02, Y + k * s - 0.045), z, B);
      ch.reach('L', B, { palm: true, stick: this.turn(-sin, 0.25, cos, V), knuckles: this.turn(cos, -0.12, sin, V2), weight, bend: this.turn(sin * 0.8, -0.6, -cos * 0.8, N) });
    }
    ch.shoulder('R', A); this.local(A, A);
    const back = (A.x - from.x) * -cos + (A.z - from.z) * -sin;
    this.grip = clamp(back + 0.14, 0.95, 1.36);
    const g = this.grip + this.slide;
    V.set(from.x, Y, from.z).addScaledVector(this.dir, -(g + R));
    if (V.distanceTo(A) < 0.36 * ch.height) {
      this.world(V.x, V.y, V.z, B);
      ch.reach('R', B, { stick: this.turn(this.dir.x, this.dir.y, this.dir.z, V), knuckles: this.turn(sin * 0.35, -1, -cos * 0.35, V2), weight, bend: this.turn(-sin * 0.6 - cos * 0.5, 0.9, cos * 0.6 - sin * 0.5, N) });
    }
  }

  // ---------------------------------------------------------------- pictures
  private draw(dt: number): void {
    let any = false;
    this.table.balls.forEach((b, i) => {
      const m = this.meshes[i];
      if (b.on) {
        const v = Math.hypot(b.sx, b.sz);
        if (v > 1e-4 && dt) m.quaternion.premultiply(Q.setFromAxisAngle(V.set(b.sz / v, 0, -b.sx / v), v * dt / R));
        m.position.set(b.x, Y, b.z); m.visible = true;
        M.compose(V.set(b.x, BED + 0.0012, b.z), Q.identity(), ONE);
      } else {
        const p = POCKETS[Math.max(0, b.pocket)], k = Math.min(1, b.drop / 0.12);
        m.visible = b.drop < 0.45;
        m.position.set(b.x + (p.x - b.x) * k, Y - Math.min(0.125, 4.4 * b.drop * b.drop), b.z + (p.z - b.z) * k);
        M.makeScale(0, 0, 0);
      }
      this.shades.setMatrixAt(i, M); any = true;
      if (this.set.getVisibleAt(i) !== m.visible) this.set.setVisibleAt(i, m.visible);
      m.updateMatrix(); this.set.setMatrixAt(i, m.matrix);
    });
    if (any) this.shades.instanceMatrix.needsUpdate = true;
  }

  /** The way of the cue ball up to what it meets, and where the two go from there. */
  private guides(): void {
    const show = this.state === 'aim' && this.slide >= 0;
    this.ring.visible = this.lines[0].visible = show; this.lines[1].visible = this.lines[2].visible = false;
    if (!show) return;
    const t = this.table, c = t.balls[0], hit = t.ray(this.angle), y = BED + 0.0022;
    const line = (m: THREE.Mesh, x0: number, z0: number, dx: number, dz: number, l: number, w: number) => { m.visible = l > 0.004; m.position.set(x0 + dx * l / 2, y, z0 + dz * l / 2); m.scale.set(l, 1, w); m.rotation.y = -Math.atan2(dz, dx); };
    const cos = Math.cos(this.angle), sin = Math.sin(this.angle);
    line(this.lines[0], c.x + cos * R, c.z + sin * R, cos, sin, Math.hypot(hit.x - c.x, hit.z - c.z) - 2 * R, 0.0035);
    this.ring.position.set(hit.x, y, hit.z);
    const own = !hit.n || this.want.includes(hit.n), tint = own ? 0xffffff : 0xff7a5c;
    for (const m of [this.ring, this.lines[1]]) (m.material as THREE.MeshBasicMaterial).color.setHex(tint);
    if (!hit.n) return;
    const b = t.balls[hit.n], nx = (b.x - hit.x) / (2 * R), nz = (b.z - hit.z) / (2 * R), full = cos * nx + sin * nz;
    line(this.lines[1], b.x + nx * R, b.z + nz * R, nx, nz, 0.08 + 0.34 * full, 0.0045);
    const tx = cos - nx * full, tz = sin - nz * full, l = Math.hypot(tx, tz);
    if (l > 0.02) line(this.lines[2], hit.x + tx / l * R, hit.z + tz / l * R, tx / l, tz / l, 0.26 * l, 0.003);
  }

  private film(): void {
    const s = this.shot, b = this.state === 'roll' || this.state === 'stroke' ? this.struck : this.table.balls[0], cos = Math.cos(this.view0), sin = Math.sin(this.view0);
    const mine = this.state === 'aim' || this.state === 'stroke' || (this.state === 'roll' && this.rules.turn === 0 && this.t < 0.35);
    if (mine || this.state === 'place') {
      this.view0 = this.angle;
      const p = Math.max(this.pitch, Math.atan(this.steep) + 0.2), high = smooth(p, 0.5, 1.35), d = 0.78 + 1.75 * high, tx = (b.x + cos * 0.3) * (1 - high * 0.85), tz = (b.z + sin * 0.3) * (1 - high * 0.85);
      this.world(tx, BED + 0.02, tz, s.to);
      this.world(tx - cos * (Math.cos(p) * d + 0.25 * (1 - high)), BED + 0.05 + Math.sin(p) * d, tz - sin * (Math.cos(p) * d + 0.25 * (1 - high)), s.at);
      s.fov = 52;
    } else {
      // stood up: the whole table from the side the player is on
      const f = this.feet(V), l = Math.hypot(f.x, f.z), k = (l - 0.12) / l, y = 1.72;
      this.world(f.x * k, y, f.z * k, s.at); this.world(f.x * 0.12, BED - 0.05, f.z * 0.12, s.to);
      A.copy(this.world(f.x * 0.75, y, f.z * 0.75, A)); B.copy(s.at).sub(A); const m = B.length(), room = this.c.clip(A, B.multiplyScalar(1 / m), m + 0.15);
      if (room < m + 0.15) s.at.copy(A).addScaledVector(B, Math.max(0, room - 0.15));
      s.fov = 62;
    }
    // over the lamp: begin the picture below it
    const y = s.at.y - this.centre.y;
    s.near = y > LAMP ? Math.max(0.05, (y - LAMP) / Math.max(0.35, (s.at.y - s.to.y) / s.at.distanceTo(s.to))) : 0.05;
  }
  private view0 = 0;

  hint(): string {
    switch (this.state) {
      case 'place': return '移动鼠标或 W A S D 摆白球 · 点击放好';
      case 'aim': return this.hold >= 0 ? '松开就击球' : `移动鼠标瞄准 · 按住左键蓄力 · 上下看换视角 · R 杆法：${TIPS[this.tip][0]}`;
      case 'think': case 'his': return '球友在看球…';
      case 'over': return '空格 再来一局';
      default: return '';
    }
  }

  // ---------------------------------------------------------------- nobody at it
  stop(): void {
    super.stop();
    if (this.state === 'over') { this.table.rack(); this.played = false; }
    else if (this.state === 'roll') { for (let i = 0; i < 1500 && this.table.moving; i++) this.table.step(1 / 60); this.done(); if (!this.played) this.table.rack(); }
    this.table.balls.forEach((b) => { if (!b.on) b.drop = 9; });
    this.thinker = null; this.hold = -1;
    this.c.hud.clear();
    for (const m of [...this.lines, this.ring]) m.visible = false;
    this.lay(this.mine, 1); this.lay(this.his, -1);
    this.draw(0);
  }

  /** A cue at rest along the rail. */
  private lay(cue: THREE.Group, side: number): void { cue.visible = true; cue.position.set(-0.78 * side, TOP + 0.0072, side * 0.69); cue.quaternion.setFromUnitVectors(ZED, V.set(-side, 0.0052, 0).normalize()); }

  rest(_dt: number, _near: boolean): void {}
}
export { kindOf };
