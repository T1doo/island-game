import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Villa } from '../../villa/Villa';
import { blob } from './balls';
import { ParlourGame, type ParlourCtx } from './common';
import { FOOS, Opponent, Pitch, RODS, SLIDE, type Rod } from './foos';

const V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
const clamp = THREE.MathUtils.clamp, GOALS = 5;

/** Table football: every rod of the player's side slides together, the one at the ball strikes. */
export class Foosball extends ParlourGame {
  readonly ride = 'foos';
  private pitch = new Pitch();
  private foe = new Opponent(this.pitch, 1);
  private side: 0 | 1 = 0;
  private goals = [0, 0];
  private slide = 0;                     // -1 towards the player … 1 away
  private wait = 0;
  private over = false; private played = false;
  private shade = blob(1, FOOS.r * 1.8);
  private stand0 = 0;
  private hands = [new THREE.Vector3(), new THREE.Vector3()]; private fresh = true;
  private quiet = 0;

  static async make(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }): Promise<Foosball> {
    const rods = await Promise.all(RODS.map((r) => this.piece(villa, `foos_${r.men}${r.side ? 'b' : 'a'}`)));
    return new Foosball(c, villa, item, rods, await this.piece(villa, 'foos_ball'));
  }

  private constructor(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }, private rods: THREE.Group[], private ball: THREE.Group) {
    super(c, villa, item);
    this.group.add(...rods, ball, this.shade);
    this.pitch.onHit = (kind, force) => {
      if (this.quiet > 0 && kind !== 'goal') return;
      this.quiet = 0.03;
      this.world(this.pitch.ball.x, FOOS.pitch, this.pitch.ball.z, V);
      if (kind === 'goal') c.sound.pocket(V.x, V.y, V.z); else if (force > 0.12) c.sound.knock(V.x, V.y, V.z, force, kind === 'wall');
    };
    this.pitch.ball.x = 0.03; this.pitch.ball.z = 0.06;
    this.draw(0);
  }

  get button(): string { return this.over ? '再来一局' : '踢球'; }

  offer(at: THREE.Vector3): string | null {
    const p = this.local(at, V);
    if (Math.abs(p.y) > 0.5 || Math.abs(p.x) > 0.95 || Math.abs(p.z) > 1.35) return null;
    return this.played ? '接着踢桌上足球' : '踢一局桌上足球';
  }

  begin(): void {
    const side = this.local(this.c.player.pos, V).z >= 0 ? 0 : 1;
    if (!this.played || side !== this.side) this.restart(side);
    this.fresh = true; this.stand0 = clamp(V.x, -0.3, 0.3);
    this.score();
  }

  private restart(side: 0 | 1): void {
    this.side = side; this.goals = [0, 0]; this.over = false; this.played = true;
    this.foe = new Opponent(this.pitch, (1 - side) as 0 | 1, Math.min(2, this.c.store.get('foos.streak')));
    this.c.hud.say('开球', `先进 ${GOALS} 球获胜`);
    this.pitch.serve(side); this.wait = 0;
    this.pitch.ball.vz *= 0; this.wait = 1.1;          // held at the rim for a moment
    this.score();
  }

  private score(): void { const me = this.side; this.c.hud.score(`你 <b>${this.goals[me]}</b>`, ':', `<b>${this.goals[1 - me]}</b> 对手`); }

  update(dt: number, input: Input | null): void {
    const p = this.pitch, s = this.side ? -1 : 1;
    this.quiet -= dt;
    if (input) {
      const k = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY;
      this.slide = clamp(this.slide + k * dt * 3.4 - input.lookY * 0.0062, -1, 1);
      const go = input.hit('Space') || input.hit('Enter') || (input.locked && input.hit('Mouse0'));
      if (go) {
        if (this.over) this.restart(this.side);
        else { p.kick(p.busiest(this.side)); for (const r of p.rods) if (r.side === this.side && p.within(r)) p.kick(r); }
      }
    }
    for (const r of p.rods) if (r.side === this.side) p.slide(r, -s * this.slide * SLIDE[r.men], 1.3, dt);
    if (!this.active) return;
    if (this.wait > 0 && p.goal < 0) { this.wait -= dt; if (this.wait <= 0) p.serve(this.side); }
    else if (!this.over) {
      this.foe.update(dt);
      p.step(Math.min(dt, 0.05));
      if (p.goal >= 0) {
        if (!this.wait) { this.scored(p.goal as 0 | 1); this.wait = 1.7; }
        else if ((this.wait -= dt) <= 0) { this.wait = 0; if (!this.over) p.serve(p.goal ? 0 : 1); }
      }
    } else p.step(Math.min(dt, 0.05));
    this.body(dt);
    this.draw(dt);
    this.film();
  }

  private scored(side: 0 | 1): void {
    const { hud, store, sound } = this.c, mine = side === this.side;
    this.goals[side]++;
    this.score();
    if (this.goals[side] < GOALS) { hud.say(mine ? '进球！' : '丢了一球', `${this.goals[this.side]} : ${this.goals[1 - this.side]}`, mine ? '#ffe08a' : '#ffb3a0'); if (mine) sound.ding(...this.world(0, 1, 0, V).toArray(), 1.3, 0.6); return; }
    this.over = true; this.played = false;
    if (mine) {
      const n = store.add('foos.win'), row = store.add('foos.streak');
      hud.say('你赢了！', row > 1 ? `连赢 ${row} 局 · 一共赢过 ${n} 局` : '下一局对手会更认真', '#ffe08a');
      this.world(0, 1.2, 0, V); [1, 1.26, 1.5, 2].forEach((k, i) => sound.ding(V.x, V.y, V.z, k, 0.8 - i * 0.1));
    } else { store.set('foos.streak', Math.max(0, Math.min(2, store.get('foos.streak')) - 1)); hud.say('对手赢了', '再来一局？'); }
  }

  /** Both hands on the grips: the rod at the ball and the one beside it. */
  private body(dt: number): void {
    const p = this.pitch, s = this.side ? -1 : 1, mine = p.rods.filter((r) => r.side === this.side), i = mine.indexOf(p.busiest(this.side));
    const front = s > 0 ? 1 : -1;                                                       // towards the other goal is towards higher x for side 0
    const j = this.side ? Math.max(1, i) : Math.min(mine.length - 2, i), pair = this.side ? [mine[j], mine[j - 1]] : [mine[j], mine[j + 1]];
    const mid = (pair[0].x + pair[1].x) / 2, ch = this.c.player.character;
    this.stand0 += (clamp(mid, -0.42, 0.42) - this.stand0) * (1 - Math.exp(-dt * 6));
    this.stand(this.stand0, s * 0.86, s > 0 ? Math.PI : 0);
    if (this.c.player.posing !== 'rodsHold') this.c.player.poseSwap('rodsHold');
    // left hand: the rod nearer the own goal
    pair.forEach((r: Rod, k) => {
      const h = this.hands[k];
      V.set(r.x, FOOS.rod, s * (0.37 + SLIDE[r.men] + 0.07) + r.z);
      if (this.fresh) h.copy(V); else h.lerp(V, 1 - Math.exp(-dt * 16));
      ch.reach(k ? 'R' : 'L', this.world(h.x, h.y, h.z, A), { stick: this.turn(k ? -front * 0.25 : front * 0.25, 0, -s, B), knuckles: this.turn(k ? -front : front, -0.5 - 0.6 * Math.max(0, r.a), 0, N), bend: this.turn(k ? front : -front, -0.7, s * 0.4, V) });
    });
    this.fresh = false;
  }

  private film(): void {
    const s = this.side ? -1 : 1, o = this.shot;
    this.world(this.stand0 * 0.35, 1.6, s * 0.62, o.at);
    this.world(this.stand0 * 0.12, 0.72, s * 0.03, o.to);
    o.fov = 60; o.near = 0.05;
  }

  private draw(dt: number): void {
    const b = this.pitch.ball, v = Math.hypot(b.vx, b.vz);
    this.pitch.rods.forEach((r, i) => { const g = this.rods[i]; g.position.set(r.x, FOOS.rod, r.z); g.rotation.set(0, r.side ? Math.PI : 0, r.a); });
    if (v > 1e-3 && dt) this.ball.quaternion.premultiply(Q.setFromAxisAngle(V.set(b.vz / v, 0, -b.vx / v), v * dt / FOOS.r));
    this.ball.position.set(b.x, FOOS.pitch + FOOS.r + b.y, b.z);
    this.shade.setMatrixAt(0, M.compose(V.set(b.x, FOOS.pitch + 0.002, b.z), Q.identity(), ONE)); this.shade.instanceMatrix.needsUpdate = true;
  }

  hint(): string { return this.over ? '空格 再来一局' : '移动鼠标或 W S 推拉杆子 · 点击踢球'; }

  rest(dt: number, near: boolean): void {
    // the rods hang still, the ball rolls out
    if (near && this.pitch.goal < 0 && Math.hypot(this.pitch.ball.vx, this.pitch.ball.vz) > 0.02) { this.pitch.step(Math.min(dt, 0.05)); this.draw(dt); }
  }

  stop(): void { super.stop(); for (const r of this.pitch.rods) { r.lift = 0; r.kick = -1; r.a = 0; } if (this.pitch.goal >= 0 && !this.over) { this.pitch.serve(this.side); this.wait = 0; } this.draw(0); }
}
