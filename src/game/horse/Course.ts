import './ride.css';
import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import { BELL, HALF, JUMPS, jumpAt, loopLine, nearest, OXER } from '../../world/ranch/plan';
import type { OfferNow } from '../Interact';
import { smooth, type PlayCtx } from '../play/kit';
import { clock } from '../sail/Race';
import type { HorseSim } from './HorseSim';

/** A pole that lies loose in its cups and falls when a hoof touches it. */
interface Pole { model: 'ranchPole' | 'ranchPoleB'; i: number; jump: number; x: number; z: number; /** where it lies in the cups, and where it is */ home: number; y: number; yaw: number; ox: number; oz: number; roll: number; tip: number; turn: number; vy: number; vx: number; vz: number; state: 'up' | 'falls' | 'down' | 'lifted' }

const START = 1.5, LATE = 4, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), A = new THREE.Vector3();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Seven jumps once round the paddock against the clock. Riding through the start sets it going; a pole that falls costs four seconds. */
export class Course {
  readonly group = new THREE.Group();
  private poles: Pole[] = []; private meshes: Record<Pole['model'], THREE.InstancedMesh[]>;
  private bell: THREE.Group; private ring = 0; private arrow: THREE.Mesh;
  private run: { t: number; next: number; faults: number; off: number } | null = null; private was = -1; private fetch: { pole: Pole; t: number } | null = null;
  private el: HTMLElement; private tEl: HTMLElement; private nEl: HTMLElement; private fEl: HTMLElement; private away = 0;
  /** a rider has gone round: how long it took, poles down */
  onFinish: (seconds: number, faults: number) => void = () => {};

  constructor(private ctx: PlayCtx) {
    const { world, models } = ctx, count = { ranchPole: 0, ranchPoleB: 0 };
    JUMPS.forEach((j, jump) => {
      if (j.kind !== 'rails' && j.kind !== 'oxer') return;
      const p = jumpAt(j), y = world.terrainAt(p.x, p.z) - 0.02, put = (model: Pole['model'], d: number, h: number) => { const x = p.x + Math.sin(p.yaw) * d, z = p.z + Math.cos(p.yaw) * d; this.poles.push({ model, i: count[model]++, jump, x, z, home: y + h, y: y + h, yaw: p.yaw, ox: 0, oz: 0, roll: 0, tip: 0, turn: 0, vy: 0, vx: 0, vz: 0, state: 'up' }); };
      if (j.kind === 'rails') { put('ranchPoleB', 0, 0.34 + 0.05); put('ranchPole', 0, 0.68 + 0.05); } else { put('ranchPoleB', -OXER / 2, 0.34 + 0.05); put('ranchPole', -OXER / 2, 0.68 + 0.05); put('ranchPole', OXER / 2, 0.68 + 0.05); }
    });
    this.meshes = { ranchPole: models.spawnMany('ranchPole', count.ranchPole), ranchPoleB: models.spawnMany('ranchPoleB', count.ranchPoleB) };
    this.bell = models.spawn('ranchBell'); const y = world.terrainAt(BELL.x, BELL.z); this.bell.position.set(BELL.x + Math.cos(BELL.yaw) * 0.56, y + 2.22, BELL.z - Math.sin(BELL.yaw) * 0.56); this.bell.rotation.y = BELL.yaw;
    const g = new THREE.ConeGeometry(0.34, 0.75, 4); g.rotateX(Math.PI); this.arrow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd257, fog: false })); this.arrow.visible = false;
    this.group.add(...this.meshes.ranchPole, ...this.meshes.ranchPoleB, this.bell, this.arrow); this.draw();
    const el = this.el = document.createElement('div'); el.className = 'ride-hud'; el.innerHTML = '<b></b><span></span><span></span>'; document.getElementById('hud')?.append(el);
    this.tEl = el.children[0] as HTMLElement; this.nEl = el.children[1] as HTMLElement; this.fEl = el.children[2] as HTMLElement;
  }

  get running(): boolean { return !!this.run; }

  private draw(): void {
    for (const p of this.poles) { M.compose(P.set(p.x + p.ox, p.y, p.z + p.oz), Q.setFromEuler(E.set(p.roll, p.yaw + p.turn, p.tip, 'YXZ')), ONE); for (const m of this.meshes[p.model]) m.setMatrixAt(p.i, M); }
    for (const m of [...this.meshes.ranchPole, ...this.meshes.ranchPoleB]) m.instanceMatrix.needsUpdate = true;
  }

  private reset(): void { for (const p of this.poles) { p.state = 'up'; p.y = p.home; p.ox = p.oz = p.roll = p.tip = p.turn = 0; } this.draw(); }
  private drop(p: Pole, s: HorseSim): void {
    p.state = 'falls'; p.vy = 0.5; p.vx = s.vx * 0.3; p.vz = s.vz * 0.3; const y = p.home;
    this.ctx.audio.playAt('clack', p.x, y, p.z, 0.8, 5, 70, 0.7); this.ctx.synth.later(0.35, () => this.ctx.audio.playAt('clack', p.x, y - 0.6, p.z, 0.5, 5, 60, 0.6));
  }

  /** On foot: put a pole back into its cups, or ring the bell and have the whole course set up. */
  offer(offer: OfferNow): boolean {
    if (this.fetch) return true;
    const p = this.ctx.player.pos, b = this.bell.position;
    if (Math.hypot(p.x - b.x, p.z - b.z) < 1.3) { offer(this.poles.some((q) => q.state === 'down') ? '敲钟，把横木都摆好' : '敲钟', () => this.strike(), { x: b.x, y: b.y - 0.6, z: b.z }); return true; }
    for (const q of this.poles) if (q.state === 'down') { const dx = p.x - q.x, dz = p.z - q.z, a = dx * Math.cos(q.yaw) - dz * Math.sin(q.yaw), f = dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw), o = q.ox * Math.sin(q.yaw) + q.oz * Math.cos(q.yaw); if (Math.abs(a) < HALF && Math.min(Math.abs(f), Math.abs(f - o)) < 1.5) { offer('把横木放回去', () => this.lift(q)); return true; } }
    return false;
  }

  private strike(): void {
    const b = this.bell.position, down = this.poles.some((q) => q.state === 'down'), best = this.ctx.store.get('ranch.best');
    this.ctx.player.touch.press({ x: b.x, y: b.y - 0.62, z: b.z }, { knob: true, seconds: 0.9 }); this.toll(1);
    if (down) this.reset(); this.ctx.notify(best ? `七道障碍都摆好了。最好成绩 ${clock(best)}，骑马穿过起点就开始计时` : '七道障碍都摆好了，骑马穿过起点就开始计时');
  }
  private toll(volume: number): void { this.ring = 1; const b = this.bell.position; this.ctx.synth.bell(b.x, b.y, b.z, 2.2, volume * 0.5); }

  /** Metres to the last standing pole of a jump right ahead of a horse, 0 when there is none. */
  ahead(s: HorseSim): number {
    let far = 0; const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    for (const q of this.poles) if (q.state === 'up') { const dx = q.x - s.x, dz = q.z - s.z, f = dx * fx + dz * fz; if (f > 0.3 && f < 4.4 && Math.abs(dx * fz - dz * fx) < HALF) far = Math.max(far, f); }
    return far;
  }

  private lift(q: Pole): void {
    const pl = this.ctx.player, f = (pl.pos.x - q.x) * Math.sin(q.yaw) + (pl.pos.z - q.z) * Math.cos(q.yaw) > 0 ? 1 : -1, x = q.x + Math.sin(q.yaw) * f * 0.62, z = q.z + Math.cos(q.yaw) * f * 0.62, yaw = q.yaw + (f > 0 ? Math.PI : 0), long = 2.6;
    pl.startPose('idle', { x, z, y: this.ctx.world.groundAt(x, z, pl.pos.y + 0.3), yaw, lock: true }); if (pl.state !== 'pose') return;
    this.fetch = { pole: q, t: 0 }; q.state = 'lifted'; this.ctx.face(yaw, 0.3, 0.7);
    const hand = (k: 1 | -1) => (t: number, c: Contact) => {
      if (!this.fetch || t > long - 0.3) return false;
      const s = Math.cos(q.yaw + q.turn), n = -Math.sin(q.yaw + q.turn), side = k * f * -0.34;      // left and right along the pole, as the player stands
      c.fist = true; c.at.set(q.x + q.ox + s * side, q.y + 0.005, q.z + q.oz + n * side); c.into.set(s, 0, n).multiplyScalar(k * f); c.fingers.set(Math.sin(yaw), -0.8, Math.cos(yaw)).normalize(); c.curl = 1; return true;
    };
    pl.touch.start({ seconds: long, bow: pl.character.headless ? 0.7 : 1.25, eyes: new THREE.Vector3(q.x + q.ox + Math.sin(yaw) * 0.45, q.y + 0.35, q.z + q.oz + Math.cos(yaw) * 0.45), L: hand(1), R: hand(-1) });
  }

  /** `s`: the ridden horse. */
  update(dt: number, time: number, s: HorseSim | null): void {
    const { player, camera } = this.ctx, mid = Math.hypot(camera.position.x - 352, camera.position.z + 43), near = mid < 110; this.group.visible = near;
    if (this.fetch) {
      const { pole: q } = this.fetch, was = this.fetch.t, t = this.fetch.t += dt, go = 1 - Math.exp(-dt * 5);
      if (player.state !== 'pose') { player.touch.stop(); q.state = 'up'; }
      else if (t > 0.75) { const k = smooth(0.75, 1.9, t); q.ox *= 1 - go * k; q.oz *= 1 - go * k; q.turn *= 1 - go * k; q.tip *= 1 - go; q.roll *= 1 - go; q.y += (q.home + 0.07 * (1 - smooth(1.9, 2.15, t)) - q.y) * Math.min(1, k * 0.16 + (t > 1.9 ? go * 2 : 0)); }
      if (was < 2.15 && t >= 2.15) this.ctx.audio.playAt('clack', q.x, q.home, q.z, 0.5, 4, 40, 0.8);
      if (q.state === 'up' || t > 2.6) { q.state = 'up'; q.y = q.home; q.ox = q.oz = q.turn = q.tip = q.roll = 0; this.fetch = null; if (player.state === 'pose') player.endPose(player.pos.x, player.pos.z); }
      this.draw();
    }
    let moved = false;
    for (const q of this.poles) if (q.state === 'falls') {
      moved = true; q.vy -= 9.8 * dt; q.y += q.vy * dt; q.ox += q.vx * dt; q.oz += q.vz * dt; q.roll += (q.vx * Math.sin(q.yaw) + q.vz * Math.cos(q.yaw)) * 6 * dt; const floor = this.ctx.world.terrainAt(q.x + q.ox, q.z + q.oz) + 0.045;
      if (q.y < q.home - 0.1) { q.turn += dt * 0.25 * Math.sign(q.vx || 1); }
      if (q.y <= floor) { q.y = floor; q.vy = q.vy < -1.4 ? -q.vy * 0.3 : 0; q.vx *= 0.55; q.vz *= 0.55; if (Math.hypot(q.vx, q.vz) < 0.12 && !q.vy) q.state = 'down'; }
    }
    if (moved) this.draw();
    // out of sight they are put back in the end
    this.away = !near && this.poles.some((q) => q.state === 'down') ? this.away + dt : 0; if (this.away > 20) { this.away = 0; this.reset(); }
    this.ring *= Math.exp(-dt * 0.9); this.bell.rotation.z = 0.5 * this.ring * Math.sin(time * 5.2);
    this.ride(dt, time, near ? s : null);
  }

  private ride(dt: number, time: number, s: HorseSim | null): void {
    const L = loopLine(), r = this.run, { notify } = this.ctx; let next: { x: number; z: number } | null = null;
    if (!s) { if (r) { this.run = null; notify('计时停了，再骑过起点就能重来'); } this.was = -1; }
    else {
      const { p, d } = nearest(L, s.x, s.z), at = p.s + (s.x - p.x) * p.dx + (s.z - p.z) * p.dz, side = (s.x - p.x) * p.dz - (s.z - p.z) * p.dx, along = Math.cos(wrap(s.yaw - Math.atan2(p.dx, p.dz))) > 0, before = this.was, on = before >= 0 && Math.abs(at - before) < 3;
      const past = (m: number) => on && before < m && at >= m && d < 3.4;
      // poles: the horse is over them, but not high enough
      for (const q of this.poles) if (q.state === 'up') {
        const dx = s.x - q.x, dz = s.z - q.z, a = dx * Math.cos(q.yaw) - dz * Math.sin(q.yaw), f = dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw);
        if (Math.abs(a) < HALF + 0.1 && Math.abs(f) < (s.air ? 0.5 : 0.72) && s.y + (s.air ? 0.3 : 0.16) < q.home) { const first = !this.poles.some((o) => o.jump === q.jump && o.state !== 'up'); this.drop(q, s); s.forward *= 0.93; if (r && first) r.faults++; }
      }
      if (along && past(START)) { this.run = { t: 0, next: 0, faults: 0, off: 0 }; this.toll(0.8); if (!r) notify('开始！沿着跑道跳过七道障碍，回到终点'); }
      else if (r) {
        r.t += dt; r.off = d > 7 ? r.off + dt : 0;
        while (r.next < JUMPS.length && at > JUMPS[r.next].at + 0.6 && at < JUMPS[r.next].at + 14) { const j = JUMPS[r.next]; if (Math.abs(side) > HALF + 0.35) { r.faults++; notify('绕过了一道障碍，加罚四秒'); } else if (j.kind !== 'rails' && j.kind !== 'oxer') this.ctx.synth.ding(s.x, s.y + 1.6, s.z, 1 + r.next * 0.1, 0.5); r.next++; }
        if (past(L[L.length - 4].s) && r.next >= JUMPS.length) this.finish(r.t + r.faults * LATE, r.faults);
        else if (r.off > 5 || r.t > 150) { this.run = null; notify('离开跑道了，计时停了'); }
        else { const j = r.next < JUMPS.length ? jumpAt(JUMPS[r.next]) : L[L.length - 4]; next = j; }
      }
      this.was = at;
    }
    this.arrow.visible = !!next; if (next) { this.arrow.position.set(next.x, this.ctx.world.terrainAt(next.x, next.z) + 2.5 + Math.sin(time * 3.4) * 0.12, next.z); this.arrow.rotation.y = time * 1.7; }
    const u = this.run; this.el.classList.toggle('show', !!u);
    if (u) { const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }; set(this.tEl, clock(u.t)); set(this.nEl, u.next < JUMPS.length ? `障碍 ${u.next + 1}/${JUMPS.length}` : '冲向终点'); set(this.fEl, u.faults ? `罚 ${u.faults * LATE} 秒` : ''); }
  }

  private finish(t: number, faults: number): void {
    const { store, notify } = this.ctx, best = store.get('ranch.best'), record = !best || t < best; this.run = null; this.toll(1);
    if (record) store.set('ranch.best', t); store.add('ranch.rounds'); if (!faults) store.add('ranch.clear');
    notify(`${faults ? `到终点！${clock(t)}（含罚时 ${faults * LATE} 秒）` : `到终点！${clock(t)}，一根横木都没碰掉`}${record ? '，新纪录' : `，最好成绩 ${clock(best)}`}`);
    this.onFinish(t, faults);
  }
}
