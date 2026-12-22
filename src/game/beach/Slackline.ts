import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { SlackSpot } from '../../world/Beaches';
import { mulberry, seat, type PlayCtx } from '../play/kit';
import { Flock, stick, type BeachToy, type Near } from './kit';

const PIECES = 14;
const PACE = 0.85, LIMIT = 0.6;        // m/s along the line, and the lean (radians) nobody comes back from
const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
const LEFT = new THREE.Vector3(), RIGHT = new THREE.Vector3();

/** Slacklines between two frames: walk across with arms out, leaning against the wobble, before it throws you off. */
export class Slacklines implements BeachToy {
  private web: Flock;
  private on = -1;
  private back = false;                // walked from b to a
  private s = 0; private lean = 0; private rate = 0; private t = 0; private wobble = 0;
  private gust: () => number = Math.random;
  private g1 = 0; private g2 = 0;
  private still: number[];
  private len: number[];

  constructor(private ctx: PlayCtx, private lines: SlackSpot[]) {
    const pieces = lines.flatMap((l) => Array.from({ length: PIECES }, () => ({ x: (l.ax + l.bx) / 2, y: l.y, z: (l.az + l.bz) / 2 })));
    this.web = new Flock(ctx, 'slackWeb', pieces, undefined, 150, 6);
    this.len = lines.map((l) => Math.hypot(l.bx - l.ax, l.bz - l.az));
    this.still = lines.map(() => 0);
    lines.forEach((_, i) => this.draw(i, 0));
  }

  get ride(): string { return this.on >= 0 ? 'slackline' : ''; }

  /** The webbing: straight to the walker's feet and on to the other end, or humming in the wind. */
  private draw(i: number, time: number): void {
    const l = this.lines[i], n = this.len[i], ridden = i === this.on, at = this.back ? n - this.s : this.s, sag = ridden ? this.sag(at, n) : 0.05;
    const h = (t: number) => {
      const d = t * n;
      if (!ridden) return l.y - 4 * sag * t * (1 - t) + this.still[i] * Math.sin(Math.PI * t) * Math.sin(time * 21);
      return l.y - (d < at ? sag * d / Math.max(at, 0.01) : sag * (n - d) / Math.max(n - at, 0.01));
    };
    for (let k = 0; k < PIECES; k++) {
      const t0 = k / PIECES, t1 = (k + 1) / PIECES;
      A.set(l.ax + (l.bx - l.ax) * t0, h(t0), l.az + (l.bz - l.az) * t0); B.set(l.ax + (l.bx - l.ax) * t1, h(t1), l.az + (l.bz - l.az) * t1);
      X.subVectors(B, A); Z.set(-X.z, 0, X.x).normalize();
      // the walker's feet twist the webbing under them
      if (ridden) { const near = Math.max(0, 1 - Math.abs((t0 + t1) / 2 * n - at) / 1.4); Z.y = Math.sin(this.lean * 0.8 * near) * (this.back ? 1 : -1); Z.normalize(); }
      Y.crossVectors(Z, X).normalize();
      this.web.set(i * PIECES + k, M.makeBasis(X, Y, Z).setPosition(A));
    }
  }

  private sag(at: number, n: number): number { const t = at / n; return 0.05 + 0.75 * t * (1 - t) + 0.02 * Math.sin(this.t * 6.5) * Math.min(1, this.wobble); }

  near(player: Player): Near | null {
    const p = player.pos;
    for (let i = 0; i < this.lines.length; i++) {
      const l = this.lines[i];
      if (Math.abs(p.y + 0.62 - l.y) > 1) continue;
      const da = Math.hypot(l.ax - p.x, l.az - p.z), db = Math.hypot(l.bx - p.x, l.bz - p.z), d = Math.min(da, db);
      if (d < 1.7) return { d: d * 0.8, text: '走扁带', act: () => this.begin(i, db < da) };
    }
    return null;
  }

  private begin(i: number, back: boolean): void {
    const pl = this.ctx.player, l = this.lines[i];
    this.on = i; this.back = back; this.s = 0.55; this.lean = 0; this.rate = 0; this.t = 0; this.wobble = 0;
    this.gust = mulberry(Math.floor(Math.random() * 1e6)); this.g1 = this.gust() * 6; this.g2 = this.gust() * 6;
    const yaw = back ? Math.atan2(l.ax - l.bx, l.az - l.bz) : Math.atan2(l.bx - l.ax, l.bz - l.az);
    pl.startPose('walk', { yaw, y: l.y, lock: true });
    if (pl.state !== 'pose') { this.on = -1; return; }
    this.ctx.face(yaw);
    this.ctx.synth.creak(pl.pos.x, l.y, pl.pos.z, 1.3, 0.6);
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.on < 0) return;
    const best = this.ctx.store.get('beach.slack'), tip = this.lean > 0.16 ? '往左靠！' : this.lean < -0.16 ? '往右靠！' : '稳住';
    hint(`${tip} · ${this.s.toFixed(1)} / ${this.len[this.on].toFixed(0)} 米${best ? ` · 最快 ${best.toFixed(1)} 秒` : ''} · W 往前走 · A D 保持平衡 · 按 E 跳下`);
    offer('跳下扁带', () => this.off(0));
  }

  /** Off the line: `side` 0 steps down, otherwise the way one falls (1 right, -1 left). */
  private off(side: number): void {
    const i = this.on, pl = this.ctx.player, yaw = pl.yaw, rx = -Math.cos(yaw), rz = Math.sin(yaw), far = this.s;
    this.on = -1; this.still[i] = 0.09;
    const w = side || 1;
    pl.launch(rx * w * 1.5, side ? 1.2 : 2.4, rz * w * 1.5);
    this.ctx.synth.creak(pl.pos.x, pl.pos.y, pl.pos.z, 0.9, 0.8);
    if (side) this.ctx.notify(far > this.len[i] * 0.7 ? `就差一点！走了 ${far.toFixed(1)} 米` : `掉下来了，走了 ${far.toFixed(1)} 米`);
  }

  update(dt: number, time: number, input: Input | null): void {
    this.web.cull(this.ctx.camera.position);
    const pl = this.ctx.player;
    if (this.on >= 0 && (pl.state !== 'pose' || !pl.poseLock)) { this.still[this.on] = 0.06; this.on = -1; }
    for (let i = 0; i < this.lines.length; i++) if (i !== this.on && this.still[i] > 0) { this.still[i] = this.still[i] < 0.002 ? 0 : this.still[i] * Math.exp(-dt * 1.6); this.draw(i, time); }
    if (this.on < 0) return;
    const i = this.on, l = this.lines[i], n = this.len[i], k = stick(input);
    if (input?.hit('Space')) { this.off(0); return; }
    this.t += dt;
    const go = Math.max(-0.5, k.y) * PACE * (1 - 0.6 * Math.min(1, Math.abs(this.lean) / LIMIT));
    this.s = Math.max(0.4, this.s + go * dt);
    // the line pushes to one side and the other, more in the middle where it hangs loose; a lean grows by itself
    const loose = 0.45 + 2.2 * (this.s / n) * (1 - this.s / n);
    this.wobble = Math.min(1.4, this.t * 0.35) * (Math.abs(go) > 0.05 ? 1 : 0.6);
    const push = (Math.sin(this.t * 1.35 + this.g1) + 0.7 * Math.sin(this.t * 2.3 + this.g2)) * 0.62 * loose * this.wobble;
    this.rate += (push + this.lean * 1.5 + k.x * 2.7 - this.rate * 1.5) * dt;
    this.lean += this.rate * dt;
    const yaw = pl.yaw, u = this.back ? 1 - this.s / n : this.s / n;
    const x = l.ax + (l.bx - l.ax) * u, z = l.az + (l.bz - l.az) * u, y = l.y - this.sag(u * n, n) + 0.01;
    pl.poseSpeed = go;
    seat(pl, x, y, z, yaw, 0, this.lean * 0.62);
    this.draw(i, time);
    // arms out like a pole, the high one following the lean
    const lx = Math.cos(yaw), lz = -Math.sin(yaw), h = pl.character.height, tip = this.lean * 0.62, bend = this.lean * 0.7 + 0.08 * Math.sin(this.t * 5);
    const reach = 0.43 * h, up = 0.8 * h, cs = Math.cos(tip), sn = Math.sin(tip);
    LEFT.set(x + lx * (reach * cs - up * sn), y + up * cs + reach * sn + bend * 0.35, z + lz * (reach * cs - up * sn));
    RIGHT.set(x + lx * (-reach * cs - up * sn), y + up * cs - reach * sn - bend * 0.35, z + lz * (-reach * cs - up * sn));
    pl.character.reach('L', LEFT, { weight: 0.92 }); pl.character.reach('R', RIGHT, { weight: 0.92 });
    if (Math.abs(this.lean) > LIMIT) { this.off(Math.sign(this.lean)); return; }
    if (this.s > n - 0.5) {
      const st = this.ctx.store, best = st.get('beach.slack'), won = !best || this.t < best;
      this.on = -1; this.still[i] = 0.05;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      pl.endPose(x + fx * 1.5, z + fz * 1.5);
      pl.startPose('cheer', { duration: 1.6 });
      this.ctx.audio.play('chime', { volume: 0.55 });
      if (won) st.set('beach.slack', this.t);
      this.ctx.notify(`走过来了！用时 ${this.t.toFixed(1)} 秒${won && best ? ' · 新纪录' : ''}`);
    }
  }
}
