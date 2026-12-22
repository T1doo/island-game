import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { ClimbLine, NorthFace } from '../../world/NorthFace';
import type { Offer } from '../Interact';
import { seat, type PlayCtx, type Toy } from '../play/kit';

interface Rope { line: ClimbLine; time: number; started: boolean; done: boolean; far: number }
/** hanging on the rope: where the feet are on the wall, how far they are off it, and how fast that changes */
interface Hang { line: ClimbLine; x: number; y: number; off: number; push: number; side: number; caught: boolean }
interface Bell { line: ClimbLine; mesh: THREE.Group; swing: number; speed: number }

const ROPE_PARTS = 14, REACH = 1.5;
/** in the `hang` pose the body leans back: its origin stays this far off the rock the feet stand on */
const STANCE = 0.34;
const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * Climbing the lines of coloured holds on a safety rope. Rope up at the foot with E and climb the rock as usual: the
 * holds make it quick, the clock runs, and a fall (or letting go) ends in the rope, from where one lowers oneself,
 * bounces off the wall with the jump key or takes hold of the rock again. At the top there is a bell to ring, and the
 * rope to go back down on.
 */
export class Lines implements Toy {
  private roped: Rope | null = null;
  private hanging: Hang | null = null;
  private bells: Bell[] = [];
  private rope: THREE.InstancedMesh[];
  private air = 0;
  private note = 0; private noteText = '';

  constructor(private ctx: PlayCtx, private north: NorthFace) {
    this.rope = ctx.models.spawnMany('ropeLine', ROPE_PARTS, 0xf08a35);
    for (const m of this.rope) { m.castShadow = false; m.visible = false; ctx.group.add(m); }
    for (const line of north.spots.lines) {
      const mesh = ctx.models.spawn('summitBell', line.color);
      mesh.position.copy(line.bell); mesh.rotation.y = Math.PI * 0.12;
      ctx.group.add(mesh);
      ctx.world.addCollider(line.bell.x, line.bell.z, 0.09);
      this.bells.push({ line, mesh, swing: 0, speed: 0 });
    }
  }

  get busy(): boolean { return !!this.hanging; }

  private near(p: THREE.Vector3, q: THREE.Vector3, r: number): boolean { return Math.hypot(p.x - q.x, p.z - q.z) < r && Math.abs(p.y - q.y) < 1.3; }
  private best(l: ClimbLine): number { return this.ctx.store.get(`cliff.best.${l.id}`); }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (p.z > -300) return null;
    for (const b of this.bells) {
      const l = b.line;
      if (this.near(p, l.bell, 1.15)) return { text: '敲响登顶铃', at: this.cord(l.bell, p), knob: true, act: () => this.ring(b) };
      if (this.near(p, l.stand, REACH)) return { text: `系好安全绳，沿${l.name}速降`, act: () => this.lower(l) };
      if (this.near(p, l.foot, REACH) && this.roped?.line !== l) {
        const best = this.best(l);
        return { text: `系上安全绳，攀登${l.name}（${l.grade} · ${Math.round(l.height)} 米${best ? ` · 最快 ${clock(best)}` : ''}）`, act: () => this.start(l) };
      }
    }
    return null;
  }

  /** The near side of the bell's rim, as far off its middle as the bell swings. */
  private cord(bell: THREE.Vector3, p: THREE.Vector3): { x: number; y: number; z: number } {
    const dx = p.x - bell.x, dz = p.z - bell.z, d = Math.hypot(dx, dz) || 1, r = Math.min(d, 0.3) / d;
    return { x: bell.x + dx * r, y: bell.y + 1.42, z: bell.z + dz * r };
  }

  private start(line: ClimbLine): void {
    this.roped = { line, time: 0, started: false, done: false, far: 0 };
    this.ctx.synth.clack(line.foot.x, line.foot.y + 1, line.foot.z, 1.7, 0.5);
    const p = this.ctx.player, a = line.path[0];
    // one step up to the first holds, already on the rock
    p.pos.set(a.x, this.ctx.world.terrainAt(a.x, a.z + 0.05), a.z + 0.05);
    p.yaw = 0; p.vel.set(0, 0, 0); p.state = 'wall'; p.grab();
    this.say('绳子系好了，跟着同色岩点往上爬，离开岩点会变慢', 4);
  }

  private say(text: string, seconds: number): void { this.noteText = text; this.note = seconds; }

  private finish(r: Rope): void {
    r.done = true;
    const best = this.best(r.line), record = !best || r.time < best;
    if (record) this.ctx.store.set(`cliff.best.${r.line.id}`, r.time);
    this.ctx.notify(`登顶${r.line.name}！用时 ${clock(r.time)}${record && best ? '，新纪录' : ''} · 敲响旁边的铃吧`);
  }

  private ring(b: Bell): void {
    const n = this.ctx.store.add('cliff.bells');
    b.speed = 7;
    this.ctx.synth.bell(b.line.bell.x, b.line.bell.y + 1.6, b.line.bell.z, 2.4, 0.8);
    if (this.roped?.done && this.roped.line === b.line) { this.ctx.notify(`铃声传遍了海湾 · 第 ${n} 次敲响`); this.roped = null; }
  }

  /** Go over the edge at the top of a line, in the rope. */
  private lower(line: ClimbLine): void {
    const top = line.path[line.path.length - 1];
    this.roped = { line, time: 0, started: true, done: true, far: 0 };
    this.hang(line, top.x, top.y - 1.9, false);
  }

  private hang(line: ClimbLine, x: number, y: number, caught: boolean): void {
    const p = this.ctx.player;
    this.north.surface(x, y, A);
    this.hanging = { line, x, y, off: caught ? 0.7 : 0.3, push: caught ? 0.8 : 0, side: 0, caught };
    p.state = 'ground';                       // out of the fall: the rope has the climber now
    p.startPose('hang', { x, y, z: A.z - STANCE, yaw: 0, lock: true });
    this.ctx.synth.clack(x, y, A.z, 0.8, 0.7);
  }

  private letGo(): void { this.hanging = null; }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const h = this.hanging, r = this.roped, p = this.ctx.player;
    if (h) {
      const up = Math.max(0, h.y - this.ctx.world.terrainAt(h.x, h.line.foot.z));
      hint(`${h.caught ? '安全绳拉住了你' : '绳降中'} · 离地 ${Math.round(up)} 米 · W S 收放绳 · A D 横移 · 空格 蹬壁`);
      if (h.off < 0.2 && up > 1.5) offer('抓回岩壁继续爬', () => this.regrab());
      return;
    }
    if (!r || (p.state !== 'wall' && this.note <= 0)) return;
    if (this.note > 0) { hint(this.noteText); return; }
    const y = p.pos.y - r.line.foot.y;
    hint(`${r.line.name} · ${Math.max(0, Math.round(y))} / ${Math.round(r.line.height)} 米 · ${clock(r.time)} · 空格 上蹬 · C 松手`);
  }

  private regrab(): void {
    const h = this.hanging, p = this.ctx.player;
    if (!h) return;
    this.letGo();
    this.north.surface(h.x, h.y + 0.1, A);
    p.endPose();
    p.pos.set(h.x, h.y + 0.1, A.z + 0.03); p.state = 'wall'; p.yaw = 0; p.grab();
    if (this.roped) this.roped.done = false;
  }

  update(dt: number, _time: number, input: Input | null): void {
    const pl = this.ctx.player, p = pl.pos;
    this.note = Math.max(0, this.note - dt);
    for (const b of this.bells) {
      if (b.swing === 0 && b.speed === 0) continue;
      b.speed += (-b.swing * 60 - b.speed * 1.3) * dt; b.swing += b.speed * dt;
      if (Math.abs(b.swing) < 0.002 && Math.abs(b.speed) < 0.02) b.swing = b.speed = 0;
      b.mesh.rotation.z = b.swing * 0.03;       // the post shakes a little under it
    }
    if (this.hanging && (pl.state !== 'pose' || !pl.poseLock)) this.letGo();
    if (this.hanging) this.swing(this.hanging, dt, input);
    const r = this.roped;
    pl.holdBoost = 1;
    if (r && !this.hanging) {
      const l = r.line, floor = l.foot.y;
      if (pl.state === 'wall') {
        const i = THREE.MathUtils.clamp(Math.round((p.y - l.path[0].y) / 0.5), 0, l.path.length - 1);
        // good holds under the hands along the line, bare rock beside it
        pl.holdBoost = Math.abs(l.path[i].x - p.x) < 1 ? 1 : 0.55;
        if (!r.done) { r.started = true; r.time += dt; }
        // over the top: step across onto the landing beside the line
        const top = l.path[l.path.length - 1];
        if (l.deck && p.y > top.y - 0.25 && Math.abs(p.x - top.x) < 2) { p.copy(l.stand); pl.state = 'ground'; pl.vel.set(0, 0, 0); }
      }
      this.air = pl.state === 'air' ? this.air + dt : 0;
      if (this.air > 0.16 && !pl.gliding && p.y > floor + 2.2 && p.y < l.stand.y + 0.5 && Math.abs(p.x - l.x) < 8) { this.air = 0; this.hang(l, p.x, p.y, true); }
      if (r.started && !r.done && pl.state === 'ground' && p.y > l.stand.y - 0.6 && Math.abs(p.x - l.x) < 5) this.finish(r);
      // walked away, flew off, or back on the beach: unclip
      const up = THREE.MathUtils.clamp(Math.round((p.y - l.path[0].y) / 0.5), 0, l.path.length - 1);
      const away = Math.hypot(p.x - l.path[up].x, p.z - l.path[up].z) > 7;
      r.far = away || pl.state === 'fly' || pl.state === 'swim' ? r.far + dt : 0;
      if (r.far > 1.2) this.roped = null;
    }
    this.drawRope();
  }

  private swing(h: Hang, dt: number, input: Input | null): void {
    const w = this.ctx.world, top = h.line.path[h.line.path.length - 1].y;
    let ix = 0, iz = 0;
    if (input) {
      ix = THREE.MathUtils.clamp(input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, -1, 1);
      iz = THREE.MathUtils.clamp(input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, -1, 1);
      if (input.hit('Space') && h.off < 0.25) { h.push = 4.2; this.ctx.synth.clack(h.x, h.y, h.line.foot.z, 0.55, 0.4); }
    }
    // kicked off: out in an arc, dropping fast, then back in with the feet first
    h.push -= 7.5 * dt; h.off += h.push * dt;
    if (h.off <= 0) { if (h.push < -1.2) this.ctx.synth.clack(h.x, h.y, h.line.foot.z, 0.7, 0.35); h.off = 0; h.push = 0; }
    const free = h.off > 0.12;
    h.y += (iz > 0 ? iz * 1.1 : iz * (free ? 6.5 : 2.6)) * dt - (free && h.push < 3 ? 1.6 * dt : 0);
    h.y = Math.min(h.y, top - 1.5);
    const across = ix * Math.cos(this.ctx.camYaw());
    h.side += (across * (free ? 3.2 : 1.7) - h.side) * (1 - Math.exp(-dt * 5));
    h.x = THREE.MathUtils.clamp(h.x + h.side * dt, h.line.x - 5, h.line.x + 5);
    this.north.surface(h.x, h.y + 0.35, A);
    let z = A.z - STANCE - h.off, ground = w.groundAt(h.x, z, h.y + 0.6);
    // where the rock leans back the feet hang further out; one only lands where one can stand
    for (let k = 0; k < 14 && h.y <= ground + 0.12 && w.terrainSteepAt(h.x, z) < 0.62; k++) { z -= 0.1; ground = w.groundAt(h.x, z, h.y + 0.6); }
    if (h.y <= ground + 0.12) {
      this.letGo();
      this.ctx.player.endPose(h.x, z - 0.3, w.groundAt(h.x, z - 0.3, h.y + 0.6));
      this.roped = null;
      this.ctx.notify('稳稳落地，安全绳已解开');
      return;
    }
    seat(this.ctx.player, h.x, h.y, z, 0, 0, -h.side * 0.12);
  }

  /** The rope: from the anchor above the line down the rock to the climber's harness. */
  private drawRope(): void {
    const r = this.roped, show = !!r && !(r.done && !this.hanging);
    for (const m of this.rope) m.visible = show;
    if (!show || !r) return;
    const p = this.ctx.player.pos, l = r.line, top = l.path[l.path.length - 1];
    const hy = p.y + (this.hanging ? 0.98 : 0.85), hz = p.z - (this.hanging ? 0.02 : 0.12);
    this.north.surface(top.x, top.y - 0.2, A); A.z -= 0.07;
    for (let i = 0; i < ROPE_PARTS; i++) {
      const t = (i + 1) / ROPE_PARTS, y = top.y - 0.2 + (hy - top.y + 0.2) * t, x = top.x + (p.x - top.x) * t;
      this.north.surface(x, y, B);
      B.z = Math.min(B.z - 0.06, top.z - 0.07 + (hz - top.z + 0.07) * t);
      if (i === ROPE_PARTS - 1) B.z = hz;
      Z.subVectors(B, A); X.set(1, 0, 0); Y.crossVectors(Z, X).normalize();
      if (Z.lengthSq() < 1e-5) M.copy(ZERO); else M.makeBasis(X, Y, Z).setPosition(A);
      for (const m of this.rope) m.setMatrixAt(i, M);
      A.copy(B);
    }
    for (const m of this.rope) m.instanceMatrix.needsUpdate = true;
  }
}
