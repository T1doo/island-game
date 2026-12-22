import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Spot } from '../../world/Beaches';
import { seat, type PlayCtx } from '../play/kit';
import { local, stick, type BeachToy, type Near } from './kit';

const RINGS = 5, FLIGHT = 0.62, TINTS = [0xe2604a, 0xf0bd45, 0x4fa9bd, 0x6fa562, 0xef8fa0];
const HOLD = 0.105;                    // a ring this close to a peg drops over it (its hole is 0.12 wide)
/** the pegs in the board's axes: x, z, points */
const PEGS: [number, number, number][] = [[0, 0, 5], ...[0, 1, 2, 3].map((k) => { const a = -Math.PI / 4 + k * Math.PI / 2; return [Math.cos(a) * 0.45, Math.sin(a) * 0.45, 2] as [number, number, number]; })];
const T = new THREE.Vector3();

interface Ring { mesh: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; t: number; state: 'hand' | 'fly' | 'drop' | 'down'; peg: number; spin: number; rest: number }

/** Ring toss: a pale ring swings to and fro over the board and shows where the next throw will come down. */
export class RingToss implements BeachToy {
  private on: Spot | null = null;
  private rings: Ring[] = [];
  private ghost: THREE.Group;
  private aim = 0; private swing = 0; private thrown = 0; private score = 0; private wait = 0; private done = 0;
  private stacked = [0, 0, 0, 0, 0];

  constructor(private ctx: PlayCtx, private spots: Spot[]) {
    this.ghost = ctx.models.spawn('tossRing', 0xffffff);
    this.ghost.visible = false; this.ghost.traverse((o) => { o.castShadow = false; });
    ctx.group.add(this.ghost);
    for (let i = 0; i < RINGS; i++) {
      const mesh = ctx.models.spawn('tossRing', TINTS[i]);
      ctx.group.add(mesh);
      this.rings.push({ mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, state: 'hand', peg: -1, spin: 0, rest: 0 });
    }
    this.rack();
  }

  get ride(): string { return this.on ? 'rings' : ''; }

  /** Unused rings hang on the crossbar of the stand. */
  private rack(): void {
    const s = this.on ?? this.spots[0];
    if (!s) return;
    const [x, z] = local(s.x, s.z, s.yaw, 1.1, -4), y = this.ctx.world.terrainAt(x, z);
    this.rings.forEach((r, i) => {
      if (r.state !== 'hand' || (this.on && i === this.thrown)) return;
      const side = i % 2 ? 1 : -1, [rx, rz] = local(x, z, s.yaw, side * (0.15 - 0.02 * Math.floor(i / 2)), -0.03 - 0.018 * Math.floor(i / 2));
      r.mesh.position.set(rx, y + 0.51, rz); r.mesh.rotation.set(Math.PI / 2 - 0.08, s.yaw, 0, 'YXZ');
    });
  }

  near(player: Player): Near | null {
    const p = player.pos;
    for (const s of this.spots) {
      const [x, z] = local(s.x, s.z, s.yaw, 0.7, -3.9), d = Math.hypot(x - p.x, z - p.z);
      if (d < 1.7 && Math.abs(p.y - s.y) < 1.2) return { d, text: '玩套圈', act: () => this.begin(s) };
    }
    return null;
  }

  private begin(s: Spot): void {
    const pl = this.ctx.player, [x, z] = local(s.x, s.z, s.yaw, 0, -3.6);
    pl.startPose('idle', { x, z, yaw: s.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = s; this.ctx.face(s.yaw);
    this.reset();
  }

  private reset(): void {
    this.thrown = 0; this.score = 0; this.wait = 0.4; this.done = 0; this.aim = 0; this.swing = -1.2;
    this.stacked.fill(0);
    for (const r of this.rings) { r.state = 'hand'; r.peg = -1; }
    this.rack();
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.on) return;
    const best = this.ctx.store.get('beach.rings');
    hint(this.done > 0 ? `${this.score} 分${best ? ` · 最好 ${best} 分` : ''} · 空格 再来一局 · 按 E 离开`
      : `第 ${Math.min(RINGS, this.thrown + 1)} / ${RINGS} 个圈 · ${this.score} 分 · A D 左右瞄准 · 空格 投圈 · 按 E 离开`);
    offer('不玩了', () => this.leave());
  }

  private leave(): void {
    this.on = null; this.ghost.visible = false;
    for (const r of this.rings) { r.state = 'hand'; }
    this.thrown = -1; this.rack(); this.thrown = 0;
    this.ctx.player.endPose();
  }

  /** Where the board's surface is under a point in its own axes. */
  private spot(s: Spot, lx: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    const [x, z] = local(s.x, s.z, s.yaw, lx, lz), r = Math.hypot(lx, lz);
    return out.set(x, r < 0.72 ? s.y + (this.ctx.world.terrainAt(x, z) - s.y) * 0.9 + 0.1 : this.ctx.world.terrainAt(x, z) + 0.02, z);
  }

  private throwRing(s: Spot): void {
    const r = this.rings[this.thrown], d = this.depth();
    const lx = this.aim + (Math.random() - 0.5) * 0.05, lz = d + (Math.random() - 0.5) * 0.05;
    r.state = 'fly'; r.t = -0.32; r.spin = Math.random() * 6; r.peg = -1;
    this.spot(s, lx, lz, r.to);
    PEGS.forEach(([px, pz], k) => { if (Math.hypot(px - lx, pz - lz) < HOLD) { r.peg = k; this.spot(s, px, pz, r.to); } });
    r.rest = r.to.y;
    if (r.peg >= 0) r.to.y += 0.2 + (r.peg === 0 ? 0.12 : 0.03);          // over the tip first, then down the peg
    this.thrown++; this.wait = 1.25; this.swing = -1.2 + Math.random() * 0.8;
    this.ctx.player.poseSwap('throw');
  }

  private depth(): number { return Math.sin(this.swing * (1.45 + 0.13 * this.thrown)) * 0.82; }

  update(dt: number, _time: number, input: Input | null): void {
    const pl = this.ctx.player, s = this.on;
    if (s && (pl.state !== 'pose' || !pl.poseLock)) { this.leave(); return; }
    if (!s) return;
    const k = stick(input), fire = !!input?.hit('Space');
    if (this.done > 0) { this.done += dt; if (fire && this.done > 0.6) { this.reset(); pl.poseSwap('idle'); } }
    this.wait = Math.max(0, this.wait - dt);
    seat(pl, pl.pos.x, this.ctx.world.terrainAt(pl.pos.x, pl.pos.z), pl.pos.z, s.yaw - this.aim * 0.25);
    const ready = this.thrown < RINGS && this.wait === 0 && this.done === 0;
    // left on the screen is the thrower's left hand, +x of the board
    this.aim = Math.max(-0.75, Math.min(0.75, this.aim - k.x * dt * 0.7));
    this.ghost.visible = ready;
    if (ready) {
      if (pl.posing !== 'idle') pl.poseSwap('idle');
      this.swing += dt;
      this.spot(s, this.aim, this.depth(), T); T.y += 0.42;
      this.ghost.position.copy(T); this.ghost.rotation.set(0, this.swing * 2, 0);
      const held = this.rings[this.thrown];
      pl.character.hand('R', held.mesh.position); held.mesh.rotation.set(0.2, s.yaw, 1.3);
      if (fire) this.throwRing(s);
    }
    let moving = false;
    for (const r of this.rings) {
      if (r.state !== 'fly' && r.state !== 'drop') continue;
      moving = true;
      r.t += dt;
      const m = r.mesh;
      if (r.state === 'fly') {
        if (r.t < 0) { pl.character.hand('R', m.position); r.from.copy(m.position); continue; }
        if (r.t - dt < 0) this.ctx.audio.playAt('whoosh', m.position.x, m.position.y, m.position.z, 0.22, 4, 25);
        const u = Math.min(1, r.t / FLIGHT);
        m.position.lerpVectors(r.from, r.to, u); m.position.y += 0.75 * 4 * u * (1 - u);
        m.rotation.set(0.35 * Math.sin(u * 9) * (1 - u), r.spin + u * 9, 0.3 * (1 - u));
        if (u >= 1) { r.state = 'drop'; r.t = 0; r.from.copy(r.to); this.ctx.synth.clack(r.to.x, r.to.y, r.to.z, r.peg >= 0 ? 1.4 : 0.8, 0.8); }
      } else if (r.peg >= 0) {
        // rattles down the peg on to the rings that lie there already
        const floor = r.rest + 0.02 + 0.026 * this.stacked[r.peg], u = Math.min(1, r.t / 0.28);
        m.position.y = r.from.y + (floor - r.from.y) * u * u; m.rotation.set(0.16 * Math.sin(r.t * 40) * (1 - u), r.spin + 9 + r.t * 3 * (1 - u), 0.12 * Math.cos(r.t * 34) * (1 - u));
        if (u >= 1) {
          r.state = 'down'; this.stacked[r.peg]++;
          const pts = PEGS[r.peg][2];
          this.score += pts;
          this.ctx.synth.ding(m.position.x, m.position.y, m.position.z, pts === 5 ? 1.6 : 1.2, 0.8);
          this.ctx.notify(pts === 5 ? '正中红心！+5 分' : '套中了！+2 分');
        }
      } else {
        // a miss hops once and lies flat
        const u = Math.min(1, r.t / 0.35);
        m.position.y = r.rest + 0.018 + 0.09 * 4 * u * (1 - u); m.rotation.set(0.25 * Math.sin(u * 8) * (1 - u), r.spin + 9 + u, 0);
        if (u >= 1) { r.state = 'down'; this.ctx.synth.clack(m.position.x, m.position.y, m.position.z, 0.7, 0.4); }
      }
    }
    if (this.thrown >= RINGS && !moving && this.done === 0) {
      this.done = 0.01;
      const st = this.ctx.store, best = st.get('beach.rings');
      if (this.score > best) st.set('beach.rings', this.score);
      if (this.score > 0) this.ctx.audio.play('chime', { volume: 0.5 });
      pl.poseSwap(this.score >= 6 ? 'cheer' : 'idle');
      this.ctx.notify(this.score > best && best ? `${this.score} 分，新纪录！` : this.score >= 12 ? `${this.score} 分，太准了！` : this.score ? `一共 ${this.score} 分` : '一个都没套中，再来一局吧');
    }
  }
}
