import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { Villa } from '../../villa/Villa';
import { write } from '../play/pianoSongs';
import { frame, lay, lerp, smooth, type TeaCtx } from './common';

/** The strings of `zither_table` (tools/villa/teahill_items.py): seven of them, the thickest far from the player; the bridge is at their right (-x). */
const STRING = { y: 0.753, z: 0.063, step: -0.021 };
interface Note { t: number; d: number; f: number; v: number; /** 0..6 */ on: number; /** where the left hand stops it; the open strings have none */ x: number | null }
interface Tune { name: string; notes: Note[]; length: number }

function tune(name: string, beat: number, melody: string, low: string): Tune {
  const notes = [...write(melody, 'R', 0.8), ...write(low, 'L', 0.55)].map((b): Note => {
    const key = b.key - 12, open = b.hand === 'L', high = THREE.MathUtils.clamp((key - 48) / 19, 0, 1);
    return { t: b.at * beat, d: b.len * beat, f: 440 * 2 ** ((key - 69) / 12), v: b.v, on: open ? 0 : 2 + Math.round(4 * high), x: open ? null : lerp(0.36, -0.12, ((key * 5) % 7) / 6 * 0.45 + high * 0.55) };
  }).sort((a, b) => a.t - b.t);
  return { name, notes, length: Math.max(...notes.map((n) => n.t + n.d)) + 1.5 };
}
const TUNES: (() => Tune)[] = [
  () => tune('云岫', 0.8, `
    F4/1 A4 C5/2 | D5/1 C5/.5 A4 C5/2 | A4/1 G4/.5 F4 G4 A4 D4/1 | F4/4 | A4/1 C5 F5/2 | D5/.5 F5 D5 C5 A4/2 | G4/1 A4/.5 C5 G4 F4 D4/1 | C4/4 |
    C5/1.5 D5/.5 F5/2 | G5/1 F5/.5 D5 C5/2 | A4/.5 C5 D5 C5 A4 G4 F4/1 | G4/4 | C4/1 D4 F4 G4 | A4/1 C5/.5 A4 G4/2 | F4/.5 G4 F4 D4 C4/1 D4 | F4/4 | C5/2 F5/4`,
  'F3/4 C3 D3 F3 | F3 D3 G3 C3 | F3 C3 D3 G3 | F3 D3 C3 F3 | F3'),
  () => tune('采茶时节', 0.52, `
    C5/1 D5/.5 C5 A4/1 C5 | D5/.5 F5 D5 C5 A4/2 | G4/1 A4/.5 G4 F4/1 A4 | G4/.5 A4 C5 A4 G4/2 | C5/1 D5/.5 C5 A4/1 C5 | F5/.5 D5 C5 A4 C5/2 | A4/.5 G4 F4 D4 F4/1 G4 | F4/4 |
    F5/1 F5/.5 D5 C5/1 D5 | C5/.5 A4 G4 A4 C5/2 | F5/1 F5/.5 D5 C5/1 A4 | G4/.5 A4 G4 F4 D4/2 | F4/.5 G4 A4 C5 D5/1 C5 | A4/.5 C5 A4 G4 F4/1 D4 | F4/.5 A4 G4 D4 F4/3`,
  'F3/2 C3 F3 D3 C3 F3 G3 C3 | F3 C3 D3 C3 F3 G3 F3 F3 | F3 C3 G3 C3 F3 D3 G3 D3 | F3 C3 D3 C3 F3'),
];

/** The seven-stringed zither upstairs: sit down behind it and both hands play, with the terraces and the sea outside. */
export class Zither {
  private at: THREE.Group; private seat: THREE.Vector3; private yaw: number;
  private seated = false; private no = 0; private song: Tune | null = null; private t = 0; private next = 0;
  private right = { z: 0, y: 0, x: 0 }; private left = { x: 0.15, z: 0, y: 0 }; private flick = 0; private P = new THREE.Vector3();
  private tunes: Tune[] = [];

  constructor(private c: TeaCtx, v: Villa, item: { p: number[]; r: number }) {
    this.at = frame(v, item); v.add(this.at); this.at.updateWorldMatrix(true, false);
    this.seat = this.at.localToWorld(new THREE.Vector3(0, 0, 0.05)); this.yaw = v.site.rot * Math.PI / 2 + item.r;
  }
  /** Somebody sits at it. */
  get here(): boolean { return this.seated; }
  private get upcoming(): Tune { const n = this.no % TUNES.length; return (this.tunes[n] ??= TUNES[n]()); }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.seated) return;
    offer(this.song ? `换一首《${this.upcoming.name}》` : `弹《${this.upcoming.name}》`, () => this.play());
    hint(this.song ? `正在弹《${this.song.name}》 · 按移动键起身` : '按 E 弹一首古琴曲 · 按移动键起身');
  }

  private play(): void {
    this.song = this.upcoming; this.no++; this.t = -0.9; this.next = 0;
    this.c.play.player.touch.start({ seconds: this.song.length + 1.2, bow: 0.25, back: -0.32, eyes: this.at.localToWorld(new THREE.Vector3(-0.04, STRING.y, 0.06)), R: (_t, k) => this.pluck(k), L: (_t, k) => this.stop(k) });
  }
  private pluck(k: Contact): boolean {
    const h = this.right;
    lay(k, this.at, [-0.36 + h.x, STRING.y + 0.038 + h.y, h.z - 0.075], [0.15, -1, 0.12], [0.32, -0.5 - h.y * 4, 1], 0.24 + 0.32 * this.flick);
    return !!this.song;
  }
  private stop(k: Contact): boolean {
    const h = this.left;
    lay(k, this.at, [h.x, STRING.y + 0.034 + h.y, h.z - 0.075], [-0.12, -1, 0.1], [-0.3, -0.36, 1], 0.18);
    return !!this.song;
  }

  update(dt: number): void {
    const { play } = this.c, pl = play.player, was = this.seated;
    this.seated = (pl.posing === 'chair' || pl.posing === 'chairTable') && Math.hypot(pl.pos.x - this.seat.x, pl.pos.z - this.seat.z) < 0.3 && Math.abs(pl.pos.y - this.seat.y) < 0.8;
    if (this.seated && !was) { pl.poseSwap('chairTable'); play.face(this.yaw, 0.4, 2.4); }
    if (!this.seated && was) { this.song = null; pl.touch.stop(); }
    const s = this.song;
    if (!s) return;
    this.t += dt;
    const { t } = this, at = this.at.localToWorld(this.P.set(-0.1, STRING.y, 0));
    // sounds are ordered a moment early and start on the dot, however uneven the frames are
    while (this.next < s.notes.length && s.notes[this.next].t <= t + 0.12) {
      const n = s.notes[this.next++];
      play.synth.zither(at.x, at.y, at.z, n.f, n.v * (0.92 + Math.random() * 0.14), Math.max(0, n.t - t), n.x === null ? 0 : n.d, n.x !== null && n.d > 1.2 ? 2 : 0);
    }
    play.audio.duck(0.04, 1.5);
    let last: Note | undefined, next: Note | undefined, sung: Note | undefined, coming: Note | undefined;
    for (const n of s.notes) if (n.t <= t) { last = n; if (n.x !== null) sung = n; } else { next ??= n; if (n.x !== null) { coming = n; break; } }
    const since = last ? t - last.t : 9, until = next ? next.t - t : 9, z = (n: number) => STRING.z + n * STRING.step, k = (r: number) => 1 - Math.exp(-dt * r);
    const to = until < 0.22 || since > 0.2 ? next ?? last : last;
    this.flick = smooth(since, 0, 0.05) * (1 - smooth(since, 0.08, 0.3));
    this.right.z += (z(to?.on ?? 3) - this.flick * 0.02 - this.right.z) * k(16);
    this.right.x += ((to?.x === null ? 0.03 : 0) - this.right.x) * k(8);
    this.right.y += ((until < 0.09 || since < 0.05 ? 0 : 0.016 + 0.012 * Math.min(1, since)) - this.right.y) * k(26);
    // the left hand goes along the strings to where the next note is stopped, and trembles on a long one
    const slide = coming && coming.t - t < 0.28 ? coming : sung ?? coming, d = (slide?.x ?? 0.15) - this.left.x;
    this.left.x += d * k(11) + (sung && sung.d > 1 && since > 0.45 && since < sung.d ? Math.sin(t * 34) * 0.0012 : 0);
    this.left.z += (z(slide?.on ?? 3) - this.left.z) * k(11);
    this.left.y += (Math.min(0.02, Math.abs(d) * 0.25) - this.left.y) * k(18);
    if (t > s.length) { this.song = null; play.store.add('tea.zither', 1); play.notify(`《${s.name}》弹完了，余音还绕着屋梁`); }
  }
}
