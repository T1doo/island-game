import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { StoneSpot } from '../../world/Sites';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from './kit';

/** How long a statue stays awake, and the five-note scale the row of them hums. */
const AWAKE = 45, NOTES = [1, 1.122, 1.335, 1.498, 1.682, 2];
/** The dolmen's seat (tools/blender/stonework.py): its top, and how fast the hours pass for whoever sits there. */
const SEAT = 0.34, HOURS = 0.9;

/** Joining in: how near somebody has to dance or drum (metres, and up or down), the bar in seconds (sixteen steps of a groove on the
 * drums), when the first statue comes in and how long after it each of the others, and how long they go on by themselves. */
const NEAR = 13, ABOVE = 9, BAR = 2, FIRST = 1.95, NEXT = 1, ON = 2.2;
/** Where in the bar each of them hums, in the order in which they came in. */
const PLACES = [0, 1, 0.5, 1.5, 0.75, 1.25];
/** Of all the times after the first, how many they take part in. */
const AGAIN = 0.5;
/** Middle of the eyes above the foot of a statue, and the top of the lids, where they hang (stone_head, for the height of each model). */
const LIDS: Record<string, number> = { stoneHeadA: 2.27 + 0.088, stoneHeadB: (2.27 + 0.088) * 2.7 / 3.4 };

interface Statue extends StoneSpot { eyes: THREE.Group; left: number; level: number; note: number; lids: THREE.Group; shut: number; shutTo: number; place: number }
/** Statues that hum along. `in`: how many have joined; `quiet`: for how long nobody has danced or drummed; `out`: how many have fallen silent; `end`: seconds since the last one did. */
interface Band { t: number; who: Statue[]; in: number; quiet: number; out: number; end: number; blink: number }

/**
 * The old stones. A statue that is touched hums its note and opens its eyes for a while; when the whole row is awake
 * they sing together. The signs on the standing stones draw themselves in light at dusk, and for whoever sits still
 * under the dolmen in their middle the hours fly past.
 */
export class Stones implements Toy {
  private statues: Statue[];
  private signs: THREE.Group;
  private signGeo: { g: THREE.BufferGeometry; n: number }[] = [];
  private sitting = 0;
  private song = -1;
  private band: Band | null = null;
  /** they are not in the mood until the player has been away */
  private deaf = false;
  private look = new THREE.Vector3();

  constructor(private ctx: PlayCtx, statues: StoneSpot[], ring: StoneSpot[], private dolmen: { x: number; z: number; yaw: number } | null) {
    const place = (s: StoneSpot, part: string): THREE.Group => {
      const g = ctx.models.spawn(s.asset + part);
      g.position.set(s.x, s.y, s.z); g.rotation.y = s.yaw; g.scale.setScalar(s.scale);
      return g;
    };
    // from left to right as one looks at them, so that walking along the row plays the scale
    this.statues = [...statues].sort((a, b) => a.x - b.x).map((s, i) => ({ ...s, eyes: place(s, 'Eyes'), lids: place(s, 'Lids'), shut: 0, shutTo: 0, place: 0, left: 0, level: 0, note: NOTES[i % NOTES.length] }));
    for (const s of this.statues) { s.eyes.visible = s.lids.visible = false; ctx.group.add(s.eyes, s.lids); }
    this.signs = new THREE.Group();
    for (const s of ring) this.signs.add(place(s, 'Sign'));
    this.signs.visible = false;
    const seen = new Set<THREE.BufferGeometry>();
    this.signs.traverse((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (g && !seen.has(g)) { seen.add(g); this.signGeo.push({ g, n: inOrder(g) }); }
    });
    ctx.group.add(this.signs);
  }

  get busy(): boolean { return this.sitting > 0; }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const s of this.statues) {
      if (s.left > AWAKE - 3 || Math.hypot(s.x - p.x, s.z - p.z) > 1.35 + 0.75 * s.scale || Math.abs(s.y - p.y) > 2.2) continue;
      return { text: s.left > 0 ? '再听它哼一声' : '摸一摸石像', at: { x: s.x, y: p.y + 1.1, z: s.z }, act: () => {
        player.startPose('interact', { yaw: Math.atan2(s.x - p.x, s.z - p.z), duration: 1.0 });
        this.wake(s);
      } };
    }
    const d = this.dolmen;
    if (d && Math.hypot(d.x - p.x, d.z - p.z) < 1.7) {
      return { text: '坐到石桌下，看日升月落', act: () => {
        const c = Math.cos(d.yaw), sn = Math.sin(d.yaw);
        player.startPose('sit', { x: d.x + sn * 0.05, z: d.z + c * 0.05, y: this.ctx.world.terrainAt(d.x, d.z) + SEAT, yaw: d.yaw, lock: true });
        if (player.state === 'pose') this.sitting = 1e-3;
      } };
    }
    return null;
  }

  private wake(s: Statue): void {
    s.left = AWAKE;
    this.ctx.synth.hum(s.x, s.y + 2, s.z, s.note, 1);
    const up = this.statues.filter((o) => o.left > 0).length, all = this.statues.length;
    if (up === all && this.song < 0) { this.song = 0; for (const o of this.statues) o.left = AWAKE; this.ctx.notify('石像全醒了：它们对着大海唱起了歌'); }
    else if (up === 1) this.ctx.notify(`石像睁开了眼睛。把 ${all} 尊都叫醒试试`);
    else if (up < all) this.ctx.notify(`醒了 ${up} 尊，还有 ${all - up} 尊`);
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.sitting) return;
    hint('时间在石阵里飞快流过 · 按 E 起身');
    offer('起身', () => this.rise());
  }

  private rise(): void {
    const d = this.dolmen;
    this.sitting = 0;
    if (d) this.ctx.player.endPose(d.x + Math.sin(d.yaw) * 1.2, d.z + Math.cos(d.yaw) * 1.2);
  }

  update(dt: number, _time: number, input: Input | null): void {
    const pl = this.ctx.player;
    if (this.sitting) {
      if (pl.state !== 'pose' || !pl.poseLock) this.sitting = 0;            // taken away by something else
      else if (input?.hit('Space')) this.rise();
      else { this.sitting += dt; this.ctx.hurry(dt * HOURS * smooth(0.8, 3, this.sitting)); }
    }
    for (const s of this.statues) {
      if (s.left <= 0 && s.level <= 0) continue;
      s.left = Math.max(0, s.left - dt);
      s.level = Math.min(1, Math.max(0, s.level + (s.left > 0 ? dt / 0.7 : -dt / 1.5)));
      s.eyes.visible = s.level > 0;
      s.eyes.scale.set(s.scale, s.scale, s.scale * (0.9 + 0.1 * s.level));     // the light comes forward out of the sockets
    }
    if (this.song >= 0) {
      // up the scale one after the other, then all of them at once
      const n = this.statues.length, was = this.song;
      this.song += dt;
      for (let k = 0; k < n; k++) { const t = 1.6 + k * 0.55; if (was < t && this.song >= t) this.hum(k); }
      const last = 1.6 + n * 0.55 + 0.9;
      if (was < last && this.song >= last) for (let k = 0; k < n; k += 2) this.hum(k);
      if (this.song > last + 6) this.song = -1;
    }
    this.along(dt);
    const h = this.ctx.hour(), k = h > 12 ? smooth(18.5, 20, h) : 1 - smooth(4.6, 5.6, h);
    this.signs.visible = k > 0;
    if (k > 0) for (const s of this.signGeo) s.g.setDrawRange(0, Math.ceil(s.n * k / 6) * 6);
  }

  /**
   * Somebody dances or drums before them: they hum along, one after another, with their eyes half shut. When it stops they
   * fall silent one by one, the one the player can see best last of all; and that one blinks.
   */
  private along(dt: number): void {
    const { player: pl, store } = this.ctx, p = pl.pos;
    let near = 1e9;
    for (const s of this.statues) if (Math.abs(s.y - p.y) < ABOVE) near = Math.min(near, Math.hypot(s.x - p.x, s.z - p.z));
    if (near > 40) { this.deaf = false; if (!this.band) return; }
    const music = near < NEAR && this.song < 0 && (pl.posing === 'dance' || pl.posing === 'drumming');
    let b = this.band;
    if (!b && music && !this.deaf) {
      if (store.get('heads.beat') > 0 && Math.random() > AGAIN) { this.deaf = true; return; }
      const far = (s: Statue) => Math.hypot(s.x - p.x, s.z - p.z);
      b = this.band = { t: 0, who: [...this.statues].sort((a, c) => far(a) - far(c)), in: 0, quiet: 0, out: 0, end: 0, blink: -1 };
    }
    if (b) this.play(b, dt, music);
    for (const s of this.statues) {
      if (s.shut === s.shutTo && !s.lids.visible) continue;
      const d = s.shutTo - s.shut, step = dt * (this.band && this.band.blink >= 0 ? 9 : 0.9);
      s.shut = Math.abs(d) <= step ? s.shutTo : s.shut + Math.sign(d) * step;
      s.lids.visible = s.shut > 0.02;
      s.lids.scale.set(s.scale, s.scale * Math.max(0.02, s.shut), s.scale);               // they come down from above
      s.lids.position.y = s.y + LIDS[s.asset] * s.scale * (1 - Math.max(0.02, s.shut));
    }
  }

  private play(b: Band, dt: number, music: boolean): void {
    const { synth, store } = this.ctx, was = b.t, voices = b.in - b.out;
    b.t += dt;
    if (b.blink >= 0) {
      const s = b.who[b.in - 1];
      b.blink += dt;
      s.shutTo = b.blink < 0.19 ? 1 : 0;
      if (b.blink > 0.6) this.band = null;
      return;
    }
    if (!music) b.quiet += dt;
    else {
      b.quiet = b.end = 0;
      // (it goes on after all: those who had stopped come in again)
      if (b.out) { b.in -= b.out; b.who.push(...b.who.splice(0, b.out)); b.out = 0; b.t = FIRST + (b.in - 1) * NEXT; return; }
    }
    if (!b.out && b.quiet < ON) {
      while (b.in < b.who.length && b.t >= FIRST + b.in * NEXT) { const s = b.who[b.in]; s.shutTo = 0.42; s.place = b.in++ % PLACES.length; }
      if (b.quiet > 0.6 && b.in < 2) { for (const s of b.who) s.shutTo = 0; this.band = null; return; }      // over before it had begun
    } else if (b.in - b.out > 1) {
      if (!b.out) this.best(b);
      while (b.out < b.in - 1 && b.quiet >= ON + (b.out + 1) * 0.55) b.who[b.out++].shutTo = 0;
    } else {
      // the last one, by itself: one long note, its eyes open, a silence; then it blinks at whoever is looking, or after a while at nobody
      const s = b.who[b.in - 1], w = b.end;
      b.end += dt;
      if (w === 0) synth.hum(s.x, s.y + 2, s.z, s.note, 0.9, 2.8);
      if (b.end > 2.2) s.shutTo = 0;
      const seen = this.sees(s) > 0.8;
      if (b.end > 4.4 && (seen || b.end > 12)) { b.blink = 0; if (seen) { store.add('heads.beat'); this.deaf = true; } }
      return;
    }
    if (!voices) return;
    for (let i = b.out; i < b.in; i++) {
      const s = b.who[i], at = PLACES[s.place];
      if (Math.floor((b.t - at) / BAR) > Math.floor((was - at) / BAR)) synth.hum(s.x, s.y + 2, s.z, s.note, 0.62, s.place % 2 ? 0.6 : 0.95);
    }
  }

  /** The one that can be seen best goes to the end of the row. */
  private best(b: Band): void {
    let k = b.in - 1, most = -1e9;
    for (let i = 0; i < b.in; i++) { const c = this.ctx.camera.position, v = this.sees(b.who[i]) - Math.hypot(b.who[i].x - c.x, b.who[i].z - c.z) * 0.03; if (v > most) { most = v; k = i; } }
    const [s] = b.who.splice(k, 1);
    b.who.splice(b.in - 1, 0, s);
  }

  /** How near the middle of the picture a statue's face is: 1 right in it, less than 0 behind the player or turned away. */
  private sees(s: Statue): number {
    const c = this.ctx.camera, dx = s.x - c.position.x, dy = s.y + 2 * s.scale - c.position.y, dz = s.z - c.position.z, l = Math.hypot(dx, dy, dz) || 1, v = c.getWorldDirection(this.look);
    return -(dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / l < 0.25 ? -1 : (dx * v.x + dy * v.y + dz * v.z) / l;
  }

  private hum(k: number): void { const s = this.statues[k]; this.ctx.synth.hum(s.x, s.y + 2, s.z, s.note, 0.8); }
}

/** Sort the triangles of a sign the way its lines were drawn (uv: how far along the line, and one less the number of the line), so that a growing draw range draws them again. */
function inOrder(g: THREE.BufferGeometry): number {
  const uv = g.attributes.uv, ix = g.index;
  if (!uv || !ix) return ix ? ix.count : g.attributes.position.count;
  const tris: [number, number, number, number][] = [];
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
    tris.push([a, b, c, Math.round(1 - uv.getY(a)) * 10 + (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3]);
  }
  tris.sort((p, q) => p[3] - q[3]).forEach(([a, b, c], i) => { ix.setX(i * 3, a); ix.setX(i * 3 + 1, b); ix.setX(i * 3 + 2, c); });
  return ix.count;
}
