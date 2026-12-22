import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { CraftSpot } from '../../world/Beaches';
import { seat, smooth, type PlayCtx } from '../play/kit';
import { local, stick, type BeachToy, type Near } from './kit';

type Kind = CraftSpot['kind'];
interface Spec {
  model: string; name: string;
  /** half its length, how deep it sits, the least water it needs */
  half: number; draught: number; depth: number;
  /** metres a second: forward, with Shift, backward; and how fast it turns */
  top: number; hard: number; back: number; turn: number;
  /** carried to the water under the arm instead of being pushed there */
  light?: boolean;
}
const SPECS: Record<Kind, Spec> = {
  kayak: { model: 'kayak', name: '皮划艇', half: 1.9, draught: 0.085, depth: 0.17, top: 4.4, hard: 6.2, back: 1.9, turn: 0.95 },
  canoe: { model: 'canoe', name: '独木舟', half: 2.6, draught: 0.15, depth: 0.24, top: 3.9, hard: 5.4, back: 1.6, turn: 0.62 },
  dugout: { model: 'dugout', name: '小木舟', half: 2.1, draught: 0.14, depth: 0.22, top: 3.3, hard: 4.8, back: 1.6, turn: 0.95 },
  bed: { model: 'airBed', name: '气垫床', half: 1.0, draught: 0.05, depth: 0.42, top: 1.3, hard: 1.8, back: 0.8, turn: 0.8, light: true },
  ring: { model: 'swimRing', name: '泳圈', half: 0.5, draught: 0.07, depth: 0.5, top: 1.1, hard: 1.5, back: 0.8, turn: 1.1, light: true },
};
type Mode = 'home' | 'push' | 'carry' | 'ride' | 'free';
interface One {
  spec: Spec; kind: Kind; spot: CraftSpot; mesh: THREE.Group; oar: THREE.Group | null;
  mode: Mode; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; turn: number;
  /** the way to the water: corners with the metres walked up to each; null where there is no way */
  way: { x: number; z: number; s: number }[] | null | undefined;
  s: number; go: number; stroke: number; effort: number; dipped: number; away: number; calm: number;
}

const PUSH = 3.2;                      // metres a second across the sand
const GRIP = 0.32;                     // half the distance between the hands on the double paddle
const E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3(), S = new THREE.Vector3(), K = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Whatever lies on the sand and floats. Kayaks and outrigger canoes are pushed down the beach into the water, then
 * paddled; air beds and swim rings are carried there under the arm, and one lies or sits on them. They are left
 * wherever one gets off, and find their way home when nobody is near.
 */
export class Craft implements BeachToy {
  private all: One[];
  private on: One | null = null;       // pushed, carried or ridden
  private ashore = 0;                  // just came out of the water with a light one
  private said = new Set<Kind>();

  constructor(private ctx: PlayCtx, spots: CraftSpot[]) {
    this.all = spots.map((spot) => {
      const spec = SPECS[spot.kind], mesh = ctx.models.spawn(spec.model, spot.tint), oar = spot.kind === 'kayak' ? ctx.models.spawn('kayakPaddle') : spot.kind === 'canoe' || spot.kind === 'dugout' ? ctx.models.spawn('canoePaddle') : null;
      mesh.rotation.order = 'YXZ';
      ctx.group.add(mesh);
      if (oar) { oar.visible = !spot.bare; mesh.add(oar); }
      const o: One = { spec, kind: spot.kind, spot, mesh, oar, mode: 'home', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, turn: 0, way: undefined, s: 0, go: 0, stroke: 0, effort: 0, dipped: 0, away: 0, calm: 0 };
      this.rest(o);
      return o;
    });
  }

  get ride(): string { const o = this.on; return !o || o.mode === 'carry' ? '' : o.mode === 'push' ? 'launch' : o.spec.light ? 'float' : 'boat'; }
  /** For tests. */
  get list(): readonly One[] { return this.all; }

  /** Back where it belongs. */
  private rest(o: One): void {
    const s = o.spot;
    Object.assign(o, { mode: 'home', x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll ?? 0, speed: 0, turn: 0, s: 0, go: 0, away: 0, effort: 0 });
    o.mesh.visible = !s.hidden;
    if (o.oar) { o.oar.visible = !s.bare; if (o.kind === 'kayak') { o.oar.position.set(0.35, 0.425, 0); o.oar.rotation.set(0, 0.42, 0); } else if (o.kind === 'dugout') { o.oar.position.set(0.25, 0.46, 0.06); o.oar.rotation.set(0, 0.06, 0.01); } else { o.oar.position.set(-0.1, 0.455, 0.05); o.oar.rotation.set(0, 0.05, 0.02); } }
    this.lay(o);
  }

  /** The boats are modelled along X with the bow at +X, the bed and the ring along Z. */
  private lay(o: One): void {
    o.mesh.position.set(o.x, o.y, o.z);
    if (o.spec.light) o.mesh.rotation.set(o.pitch, o.yaw, o.roll, 'YXZ');
    else o.mesh.quaternion.setFromEuler(E.set(o.pitch, o.yaw, o.roll, 'YXZ')).multiply(Q.setFromAxisAngle(A.set(0, 1, 0), -Math.PI / 2));
  }

  // ---------------------------------------------------------------- the way to the water
  private wet(x: number, z: number, yaw: number, spec: Spec, time = 0): boolean {
    const w = this.ctx.world;
    for (const d of [0, spec.half * 0.8, -spec.half * 0.8]) {
      const px = x + Math.sin(yaw) * d, pz = z + Math.cos(yaw) * d, level = w.waterAt(px, pz, time);
      if (level < -1e8 || level - w.terrainAt(px, pz) < spec.depth) return false;
    }
    return true;
  }

  /** The shortest straight way over bare sand from (x, z) to where it floats. */
  private seek(o: One): One['way'] {
    const w = this.ctx.world, s = o.spot, [x0, z0] = s.out ? local(s.x, s.z, s.out[0], 0, s.out[1]) : [s.x, s.z];
    let best: { a: number; d: number } | null = null;
    for (let k = 0; k < 48; k++) {
      const a = k * Math.PI / 24, sx = Math.sin(a), sz = Math.cos(a);
      for (let d = 1; d < Math.min(60, best?.d ?? 60); d += 0.5) {
        const x = x0 + sx * d, z = z0 + sz * d, y = w.terrainAt(x, z);
        if (y > 4 || (d > 1.5 && (!w.isClear(x, z, 0.1) && w.blocked(x, z, 0.55, y)))) break;
        if (this.wet(x, z, a, o.spec)) { best = { a, d: d + 0.8 }; break; }
      }
    }
    if (!best) return null;
    const way = [{ x: s.x, z: s.z, s: 0 }];
    if (s.out) way.push({ x: x0, z: z0, s: s.out[1] });
    way.push({ x: x0 + Math.sin(best.a) * best.d, z: z0 + Math.cos(best.a) * best.d, s: way[way.length - 1].s + best.d });
    return way;
  }

  // ---------------------------------------------------------------- offers
  near(player: Player): Near | null {
    const p = player.pos;
    if (this.on) {
      const o = this.on, s = o.spot, d = Math.hypot(s.x - p.x, s.z - p.z);
      return o.mode === 'carry' && d < 1.7 ? { d: d * 0.5, text: `放回${o.spec.name}`, act: () => { this.on = null; this.rest(o); this.ctx.audio.playAt('bag', s.x, s.y, s.z, 0.4, 3, 20); } } : null;
    }
    let best: Near | null = null;
    for (const o of this.all) {
      const boat = !o.spec.light, d = this.gap(o, p);
      if (d > (o.mode === 'home' ? o.spot.reach ?? 1.5 : 1.4) || Math.abs(p.y - o.y) > 1.8 || (best && d >= best.d)) continue;
      if ((o.mode === 'free' || o.spot.afloat) && this.wet(o.x, o.z, o.yaw, o.spec)) { best = { d: d * 0.8, text: boat ? `坐进${o.spec.name}` : o.kind === 'bed' ? '躺到气垫床上' : '坐进泳圈', act: () => this.board(o) }; continue; }
      if (!boat) { best = { d: d * 0.9, text: o.kind === 'bed' ? '拿气垫床下水' : '拿泳圈下水', at: { x: o.x, y: o.y + 0.3, z: o.z }, act: () => this.carry(o) }; continue; }
      if (o.mode === 'home' && o.way === undefined) o.way = this.seek(o);
      if (o.mode === 'home' && o.way) best = { d: d * 0.9, text: `把${o.spec.name}推下水`, act: () => this.shove(o) };
    }
    return best;
  }

  /** From the skin of it to somebody. */
  private gap(o: One, p: THREE.Vector3): number {
    const dx = p.x - o.x, dz = p.z - o.z, along = dx * Math.sin(o.yaw) + dz * Math.cos(o.yaw), side = dx * Math.cos(o.yaw) - dz * Math.sin(o.yaw);
    return Math.hypot(Math.max(0, Math.abs(along) - o.spec.half), Math.max(0, Math.abs(side) - 0.35));
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    const o = this.on, pl = this.ctx.player;
    if (!o) {
      if (pl.state !== 'swim') return;
      for (const b of this.all) if ((b.mode === 'free' || b.spot.afloat) && this.gap(b, pl.pos) < 1.3) { offer(b.spec.light ? (b.kind === 'bed' ? '爬上气垫床' : '钻进泳圈') : `爬上${b.spec.name}`, () => this.board(b)); return; }
      return;
    }
    if (o.mode === 'push') { hint(`正把${o.spec.name}推下水…`); offer('不推了', () => this.giveUp(o)); }
    else if (o.mode === 'carry') hint(`拿着${o.spec.name}走进海里`);
    else if (o.mode === 'ride') {
      hint(o.spec.light ? '随浪漂着 · W S 用手划水 · A D 转向 · 按 E 下水' : 'W 向前划 · S 倒划 · A D 转向 · Shift 用力划 · 按 E 下船');
      offer(o.spec.light ? '下水' : '下船', () => this.leave());
    }
  }

  // ---------------------------------------------------------------- into the water
  private shove(o: One): void {
    const pl = this.ctx.player;
    pl.startPose('push', { x: pl.pos.x, z: pl.pos.z, yaw: pl.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = o; o.mode = 'push'; o.s = 0; o.go = 0; o.mesh.visible = true;
    if (o.oar) o.oar.visible = true;
    this.ctx.audio.playAt('slide', o.x, o.y, o.z, 0.5, 4, 40, 0.8);
  }

  private giveUp(o: One): void { this.on = null; this.ctx.player.endPose(); this.rest(o); }

  /** Nobody walks through a boat on the sand (those on a rack stand behind its posts). */
  private keepOut(): void {
    const p = this.ctx.player.pos;
    for (const o of this.all) {
      if (o.spec.light || (o.mode === 'home' && o.spot.out) || Math.abs(p.x - o.x) > 4 || Math.abs(p.z - o.z) > 4 || p.y > o.y + 0.5) continue;
      const sx = Math.sin(o.yaw), sz = Math.cos(o.yaw), dx = p.x - o.x, dz = p.z - o.z, along = THREE.MathUtils.clamp(dx * sx + dz * sz, -o.spec.half, o.spec.half);
      const ox = dx - sx * along, oz = dz - sz * along, d = Math.hypot(ox, oz), r = 0.58 - 0.22 * (Math.abs(along) / o.spec.half) ** 3;
      if (d < r && d > 1e-3) { p.x += ox / d * (r - d); p.z += oz / d * (r - d); }
    }
  }

  private pushing(o: One, dt: number): void {
    const pl = this.ctx.player, w = this.ctx.world, way = o.way!, end = way[way.length - 1], s0 = o.spot;
    o.go = Math.min(1, o.go + dt * 1.1);
    const was = o.s;
    o.s = Math.min(end.s, o.s + dt * PUSH * (0.25 + 0.75 * o.go));
    let i = 1; while (i < way.length - 1 && way[i].s < o.s) i++;
    const a = way[i - 1], b = way[i], k = (o.s - a.s) / Math.max(0.01, b.s - a.s), first = s0.out ? way[1].s : 0;
    o.x = a.x + (b.x - a.x) * k; o.z = a.z + (b.z - a.z) * k;
    // out of the rack sideways, then bow first
    const last = way[way.length - 2], head = Math.atan2(end.x - last.x, end.z - last.z), swing = smooth(first * 0.6, first + 2.4, o.s), flip = Math.abs(wrap(head - s0.yaw)) > Math.PI / 2;
    const aim = flip ? wrap(head + Math.PI) : head;           // whichever end is nearer goes first
    o.yaw = s0.yaw + wrap(aim - s0.yaw) * swing;
    const sx = Math.sin(o.yaw), sz = Math.cos(o.yaw), h = o.spec.half * 0.7, level = w.waterAt(o.x, o.z, 0), at = (d: number) => Math.max(w.terrainAt(o.x + sx * d, o.z + sz * d) + 0.02, level > -1e8 ? level - o.spec.draught : -1e9);
    const bow = at(h), stern = at(-h), ground = Math.max((bow + stern) / 2, at(0)), down = first ? smooth(0.15, first, o.s) : smooth(0, 0.5, o.s);
    o.y = s0.y + (ground - s0.y) * (first ? down : 1); o.pitch = Math.atan2(stern - bow, 2 * h) * down + s0.pitch * (1 - down); o.roll = (s0.roll ?? 0) * (1 - down);
    this.lay(o);
    if (Math.floor(o.s / 1.1) !== Math.floor(was / 1.1)) this.ctx.audio.playAt(level - w.terrainAt(o.x, o.z) > 0.05 ? 'step_water' : 'step_sand', o.x, o.y, o.z, 0.6, 4, 40);
    // whoever pushes has both hands on the end that goes last
    const tall = o.kind === 'canoe', near = tall ? 0.56 : 0.4, back = flip ? 1 : -1, r = o.spec.half * 0.93, face = Math.atan2(-back * sx, -back * sz), by = tall ? back * 0.36 : 0,
      px = o.x + sx * back * (r + near) + sz * by, pz = o.z + sz * back * (r + near) - sx * by;     // (beside the tall end piece of the canoe, on the side away from its float)
    const come = smooth(0, 0.35, o.go);
    pl.poseSpeed = PUSH * o.go;
    seat(pl, pl.pos.x + (px - pl.pos.x) * come, 0, pl.pos.z + (pz - pl.pos.z) * come, pl.yaw + wrap(face - pl.yaw) * come);
    pl.pos.y = w.terrainAt(pl.pos.x, pl.pos.z); pl.character.root.position.y = pl.pos.y;
    pl.character.bow((o.kind === 'kayak' ? 0.6 : 0.3) * come);
    for (const side of ['L', 'R'] as const) {
      const l = side === 'L', a = tall ? (l ? r : r - 0.3) : r, q = tall ? by * (l ? 0.2 : 0.62) : (l ? 1 : -1) * 0.16 * -back;
      A.set(o.x + sx * back * a + sz * q, 0, o.z + sz * back * a - sx * q); A.y = o.y + (tall ? (l ? 0.74 : 0.66) : 0.36) + o.pitch * -back * a;
      pl.character.reach(side, A, { palm: true, weight: come, idle: true });
      pl.character.fingers(side, 0.4, come);
    }
    if (o.s < end.s) return;
    o.mode = 'free';
    if (flip) { o.yaw = wrap(o.yaw + Math.PI); o.pitch *= -1; }
    this.ctx.audio.playAt('splash_mid', o.x, o.y, o.z, 0.7, 5, 50);
    this.on = null; pl.poseLock = false; pl.endPose();
    this.board(o);
    o.speed = 1.6;
  }

  private carry(o: One): void { this.on = o; o.mode = 'carry'; o.mesh.visible = true; this.ashore = 0; this.ctx.audio.playAt('bag', o.x, o.y, o.z, 0.45, 3, 20, 1.2); if (!this.said.has(o.kind)) { this.said.add(o.kind); this.ctx.notify(`拿着${o.spec.name}走进海里，就能${o.kind === 'bed' ? '躺' : '坐'}上去`); } }

  private carrying(o: One, dt: number): void {
    const pl = this.ctx.player, p = pl.pos, w = this.ctx.world, ch = pl.character;
    this.ashore = Math.max(0, this.ashore - dt);
    const depth = w.waterAt(p.x, p.z, 0) - w.terrainAt(p.x, p.z);
    if (this.ashore <= 0 && (pl.state === 'swim' || (pl.state === 'ground' && depth > o.spec.depth + 0.1 && this.wet(p.x, p.z, pl.yaw, o.spec)))) { this.on = null; o.x = p.x; o.z = p.z; o.yaw = pl.yaw; o.y = w.waterAt(p.x, p.z, 0); o.pitch = o.roll = 0; o.mode = 'free'; this.board(o); return; }
    if ((pl.state !== 'ground' && pl.state !== 'air') || Math.hypot(p.x - o.spot.x, p.z - o.spot.z) > 140) {
      this.on = null;
      if (pl.state === 'pose' && !pl.poseLock) { [o.x, o.z] = local(p.x, p.z, pl.yaw, -1.05, 0); o.y = w.terrainAt(o.x, o.z); o.yaw = pl.yaw; o.pitch = o.roll = 0; o.mode = 'free'; this.lay(o); }      // it is laid down beside
      else { this.rest(o); this.ctx.notify(`${o.spec.name}放回去了`); }
      return;
    }
    const k = ch.height / 1.7, root = ch.root, bob = Math.sin(ch.gaitPhase * Math.PI * 4 || 0) * Math.min(1, pl.speed / 4) * 0.02, bed = o.kind === 'bed';
    root.updateWorldMatrix(true, false);
    // on edge at the right side; the ring hangs from the hand
    o.mesh.position.copy(root.localToWorld(A.set((bed ? -0.4 : -0.36) * k, (bed ? 0.98 + bob : 0.62 + bob) * k, bed ? 0.08 : 0.04)));
    o.mesh.quaternion.copy(root.quaternion).multiply(Q.setFromEuler(E.set(bed ? -0.08 : 0, 0.02, Math.PI / 2 - 0.06, 'YXZ')));
    o.x = o.mesh.position.x; o.y = p.y; o.z = o.mesh.position.z;
    root.localToWorld(A.set((bed ? -0.52 : -0.33) * k, (bed ? 0.72 : 0.98) * k + bob, bed ? 0.16 : 0.06));
    ch.reach('R', A, { palm: bed, stick: S.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)), knuckles: K.set(0, -1, 0), idle: true });
    ch.fingers('R', bed ? 0.35 : 0.8);
  }

  private board(o: One): void {
    const pl = this.ctx.player;
    if (pl.state === 'swim') { pl.state = 'ground'; pl.dive = 0; }
    pl.startPose(o.kind === 'kayak' ? 'sit' : o.kind === 'bed' ? 'prone' : 'chair', { x: o.x, z: o.z, y: o.y, yaw: o.yaw, lock: true });
    if (pl.state !== 'pose') return;
    this.on = o; o.mode = 'ride'; o.calm = 0; o.stroke = 0; o.away = 0; o.mesh.visible = true;
    this.ctx.audio.playAt(o.spec.light ? 'splash_small' : 'step_wood', o.x, o.y, o.z, 0.6, 4, 40);
    if (o.spec.light) this.ctx.synth.creak(o.x, o.y, o.z, 2.4, 0.5);
    else if (!this.said.has(o.kind)) { this.said.add(o.kind); this.ctx.notify(o.spot.afloat ? '划到哪儿都能下船，船会自己回码头' : '划到哪儿都能下船，船会自己回沙滩'); }
  }

  private leave(): void {
    const o = this.on, pl = this.ctx.player, w = this.ctx.world;
    if (!o) return;
    o.mode = 'free'; o.speed *= 0.3; o.away = 0; this.on = null;
    // onto the shallowest ground or a jetty within a stride, else over the side to swim
    let best: [number, number, number] | null = null, score = Infinity;
    for (let a = 0; a < 12; a++) for (const d of [1.1, 1.7]) {
      const x = o.x + Math.sin(o.yaw + a * Math.PI / 6) * d, z = o.z + Math.cos(o.yaw + a * Math.PI / 6) * d, g = w.groundAt(x, z, o.y + 1.6), depth = w.waterAt(x, z, 0) - g;
      if (g - o.y > 1.6 || w.blocked(x, z, 0.3, g)) continue;
      const sc = Math.max(-0.2, depth) + d * 0.05;
      if (depth < 1.0 && sc < score) { score = sc; best = [x, z, g]; }
    }
    if (best && o.spec.light) { pl.endPose(best[0], best[1], best[2]); this.on = o; o.mode = 'carry'; this.ashore = 3; return; }      // under the arm with it
    if (best) pl.endPose(best[0], best[1], best[2]);
    else { const [x, z] = local(o.x, o.z, o.yaw, 1.05, 0); pl.endPose(x, z, o.y - 0.9); this.ctx.audio.playAt('splash_mid', x, o.y, z, 0.7, 5, 50); }
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number, time: number, input: Input | null): void {
    const pl = this.ctx.player, cam = this.ctx.camera.position, on = this.on;
    if (on && on.mode !== 'carry' && (pl.state !== 'pose' || !pl.poseLock)) { this.on = null; if (on.mode === 'push') this.rest(on); else on.mode = 'free'; }
    if (this.on?.mode === 'push' && input?.hit('Space')) this.giveUp(this.on);
    if (pl.state === 'ground' && !this.on) this.keepOut();
    if (this.on?.mode === 'push') this.pushing(this.on, dt);
    if (this.on?.mode === 'carry') this.carrying(this.on, dt);
    for (const o of this.all) {
      const far = Math.hypot(o.x - cam.x, o.z - cam.z);
      if (o.mode === 'home') {
        o.mesh.visible = !o.spot.hidden && far < 300;
        if (o.spot.afloat && far < 60) { o.y = o.spot.y + 0.012 * Math.sin(time * 0.9 + o.spot.x); o.roll = 0.014 * Math.sin(time * 0.7 + o.spot.z); this.lay(o); }      // it rocks at its line
        continue;
      }
      if (o.mode !== 'ride' && o.mode !== 'free') continue;
      if (o === this.on && input?.hit('Space')) { this.leave(); continue; }
      this.sail(o, dt, time, o === this.on ? input : null);
      if (o === this.on) { this.sitIn(o, dt, time); continue; }
      o.away = Math.hypot(o.x - pl.pos.x, o.z - pl.pos.z) > 70 ? o.away + dt : 0;
      if (o.away > 20) this.rest(o);
    }
  }

  private sail(o: One, dt: number, time: number, input: Input | null): void {
    const w = this.ctx.world, sp = o.spec, k = stick(input), hard = !!input && (input.down('ShiftLeft') || input.down('ShiftRight'));
    const level = w.waterAt(o.x, o.z, time), afloat = level > -1e8 && level - w.terrainAt(o.x, o.z) > sp.draught + 0.02;
    if (!afloat && o.mode === 'free') { o.y = w.terrainAt(o.x, o.z) + 0.01; o.speed = 0; this.lay(o); return; }
    const top = k.y >= 0 ? (hard ? sp.hard : sp.top) : sp.back;
    o.effort += (Math.min(1, Math.max(Math.abs(k.y), Math.abs(k.x) * 0.8)) - o.effort) * (1 - Math.exp(-dt * 6));
    // the pull comes with each stroke
    const beat = sp.light ? 1 : 0.7 + 0.6 * Math.abs(Math.sin(o.stroke));
    o.speed += (k.y * top - o.speed) * (1 - Math.exp(-dt * (k.y ? 0.9 * beat : 0.4)));
    o.turn += (-k.x * sp.turn * (0.65 + 0.35 * Math.min(1, Math.abs(o.speed) / 2)) * (o.speed < -0.2 ? -1 : 1) + (sp.light ? 0.05 * Math.sin(time * 0.3 + o.spot.x) : 0) - o.turn) * (1 - Math.exp(-dt * 2.2));
    o.yaw += o.turn * dt;
    if (o.effort > 0.08) { o.stroke += dt * (hard ? 4.4 : 3.3) * (sp.light ? 0.8 : 1) * (k.y < -0.1 ? -1 : 1); o.calm = 0; } else o.calm += dt;
    const drift = sp.light ? 0.07 : 0.02, nx = o.x + (Math.sin(o.yaw) * o.speed + drift * Math.sin(time * 0.5 + o.spot.x)) * dt, nz = o.z + (Math.cos(o.yaw) * o.speed + drift * Math.cos(time * 0.4 + o.spot.z)) * dt;
    if (this.wet(nx, nz, o.yaw, sp, time)) { o.x = nx; o.z = nz; }
    else {
      if (this.wet(nx, o.z, o.yaw, sp, time)) o.x = nx; else if (this.wet(o.x, nz, o.yaw, sp, time)) o.z = nz;
      if (Math.abs(o.speed) > 1.2) this.ctx.audio.playAt('step_sand', o.x, o.y, o.z, 0.6, 4, 30);
      o.speed *= Math.exp(-dt * 6);
    }
    const r = Math.hypot(o.x, o.z), p = A.set(o.x, 0, o.z);
    if (r > 760) p.multiplyScalar(760 / r);
    w.resolveColliders(p, sp.light ? 0.5 : 0.7);
    this.ctx.offShip?.(p, 0.8);
    if (p.x !== o.x || p.z !== o.z) { o.x = p.x; o.z = p.z; o.speed *= Math.exp(-dt * 3); }
    // on the swell
    const sx = Math.sin(o.yaw), sz = Math.cos(o.yaw), h = (d: number, q: number) => { const v = w.waterAt(o.x + sx * d + sz * q, o.z + sz * d - sx * q, time); return v < -1e8 ? 0 : v; };
    const a = sp.half * 0.75, bow = h(a, 0), stern = h(-a, 0), left = h(0, 0.5), right = h(0, -0.5), ease = 1 - Math.exp(-dt * 6), ridden = o === this.on;
    o.y += ((h(0, 0) + bow + stern) / 3 - sp.draught - (ridden && sp.light ? 0.05 : 0) - o.y) * ease;
    o.pitch += (THREE.MathUtils.clamp(Math.atan2(stern - bow, 2 * a), -0.4, 0.4) - o.speed * 0.008 - o.pitch) * ease;
    o.roll += (THREE.MathUtils.clamp(Math.atan2(left - right, 1), -0.35, 0.35) * (o.kind === 'canoe' ? 0.5 : 0.8) + o.turn * 0.1 - (ridden && !sp.light ? 0.05 * Math.sin(o.stroke) * o.effort : 0) - o.roll) * ease;
    this.lay(o);
  }

  /** The body on it, and the paddle in the hands. */
  private sitIn(o: One, dt: number, time: number): void {
    const pl = this.ctx.player, ch = pl.character, h = ch.height, sx = Math.sin(o.yaw), sz = Math.cos(o.yaw), put = (ahead: number, up: number) => seat(pl, o.x + sx * ahead, o.y + up - Math.sin(o.pitch) * ahead, o.z + sz * ahead, o.yaw, o.pitch, o.roll);
    if (o.kind === 'bed') {
      const anim = o.effort > 0.1 ? 'paddle' : o.calm > 5 ? 'lie' : 'prone';
      if (pl.posing !== anim && !(anim === 'prone' && pl.posing === 'lie')) pl.poseSwap(anim);
      put(anim === 'lie' ? -0.02 : -0.05, 0.13);
      if (o.effort > 0.2 && Math.floor(o.stroke / Math.PI) !== o.dipped) { o.dipped = Math.floor(o.stroke / Math.PI); this.ctx.synth.swash(o.x, o.y, o.z, 0.5); }
      return;
    }
    if (o.kind === 'ring') {
      put(-0.13 + 0.2 * h, 0.24 - 0.285 * h);
      if (o.effort > 0.2) for (const side of ['L', 'R'] as const) {
        const q = side === 'L' ? 1 : -1, a = o.stroke * 1.2 + (side === 'L' ? 0 : 0.5);
        A.set(o.x + sz * q * 0.56 + sx * (0.12 + 0.24 * Math.cos(a)), o.y + 0.1 + 0.12 * Math.sin(a), o.z - sx * q * 0.56 + sz * (0.12 + 0.24 * Math.cos(a)));
        ch.reach(side, A, { palm: true, weight: Math.min(1, o.effort * 1.4), idle: true });
      }
      if (o.effort > 0.2 && Math.floor(o.stroke / Math.PI) !== o.dipped) { o.dipped = Math.floor(o.stroke / Math.PI); this.ctx.synth.swash(o.x, o.y, o.z, 0.45); }
      return;
    }
    if (o.kind === 'kayak') {
      put(-0.28, 0.13);
      // legs stretched out under the deck
      for (const side of ['L', 'R'] as const) { const q = side === 'L' ? 1 : -1; A.set(q * 0.11, 0.17, 0.78).applyMatrix4(this.frame(o)); ch.reachFoot(side, A, B.set(0, 0.8, 0.6).transformDirection(this.frame(o)), S.set(0, 0.6, -0.8).transformDirection(this.frame(o)), 1, K.set(0, 1, 0)); }
    } else {
      put(-0.45 + 0.2 * h, 0.43 - 0.285 * h);
      // the seat is a low one: feet on the bottom boards, one before the other
      const m = this.frame(o);
      for (const side of ['L', 'R'] as const) ch.reachFoot(side, A.set(side === 'L' ? 0.11 : -0.1, 0.295, side === 'L' ? 0.1 : -0.02).applyMatrix4(m), B.set(0, 0, 1).transformDirection(m), S.set(0, 1, 0).transformDirection(m), 1, K.set(side === 'L' ? 0.25 : -0.25, 1, 0.5).transformDirection(m));
    }
    this.paddle(o, dt);
  }

  private frameM = new THREE.Matrix4();
  /** From the boat's axes as a sitter has them (x left, z ahead) to the world. */
  private frame(o: One): THREE.Matrix4 { return this.frameM.compose(B.set(o.x, o.y, o.z), Q.setFromEuler(E.set(o.pitch, o.yaw, o.roll, 'YXZ')), S.set(1, 1, 1)).clone(); }

  private dir = new THREE.Vector3(1, 0, 0);
  private paddle(o: One, dt: number): void {
    const oar = o.oar;
    if (!oar) return;
    const ch = this.ctx.player.character, m = this.frame(o), s = Math.sin(o.stroke), c = Math.cos(o.stroke), w = o.effort, kayak = o.kind === 'kayak', soft = 1 - Math.exp(-dt * 12);
    let L: THREE.Vector3, R: THREE.Vector3;
    if (kayak) {
      // across the chest: one blade goes down beside the feet and is drawn back while the other comes forward
      const tilt = 0.12 + (0.6 * s - 0.12) * w, sweep = -0.5 * c * w, mid = A.set(0.05 * s * w, 0.68 + 0.03 * w, 0.24);
      this.dir.lerp(B.set(Math.cos(tilt) * Math.cos(sweep), -Math.sin(tilt), Math.cos(tilt) * Math.sin(sweep)), soft).normalize();       // towards the left blade
      L = mid.clone().addScaledVector(this.dir, GRIP); R = mid.clone().addScaledVector(this.dir, -GRIP);
      oar.position.copy(mid);
    } else {
      // on the side away from the float (the right one): upper hand on the grip, the other low on the shaft
      const reach = w * c, top = A.set(-0.16, 1.02 - 0.05 * w * Math.max(0, s), 0.3 + 0.16 * reach), low = B.set(-0.52, 0.18 + 0.42 * (1 - w * Math.max(0, s)), 0.2 + 0.62 * reach);
      this.dir.lerp(low.sub(top).normalize(), soft).normalize();
      L = top.clone(); R = top.clone().addScaledVector(this.dir, 0.62);
      oar.position.copy(top).addScaledVector(this.dir, 0.76);
    }
    // (the paddle hangs in the hull, which is modelled with its bow at +X)
    oar.quaternion.setFromUnitVectors(X, K.copy(this.dir));
    M.makeRotationY(-Math.PI / 2).invert();
    oar.position.applyMatrix4(M); oar.quaternion.premultiply(Q.setFromRotationMatrix(M));
    L.applyMatrix4(m); R.applyMatrix4(m); S.copy(this.dir).transformDirection(m);
    K.set(0, -0.35, 1).transformDirection(m);
    if (kayak) { ch.reach('L', L, { stick: S.clone().negate(), knuckles: K, bend: B.set(0.7, -0.8, -0.3).transformDirection(m) }); ch.reach('R', R, { stick: S, knuckles: K, bend: B.set(-0.7, -0.8, -0.3).transformDirection(m) }); }
    else { ch.reach('L', L, { stick: A.set(-1, 0, 0).transformDirection(m), knuckles: K, bend: B.set(0.8, -0.3, -0.3).transformDirection(m) }); ch.reach('R', R, { stick: S.clone().negate(), knuckles: K, bend: B.set(-0.8, -0.5, -0.4).transformDirection(m) }); }
    ch.fingers('L', 0.95); ch.fingers('R', 0.95);
    const n = Math.floor(o.stroke / Math.PI + 0.35);
    if (w > 0.2 && n !== o.dipped) { o.dipped = n; if (kayak || n % 2 === 0) this.ctx.synth.swash(o.x, o.y, o.z, 0.75); }
  }
}
