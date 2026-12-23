import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Anim } from '../../player/character/Animator';
import type { Player } from '../../player/Player';
import { seven } from '../../world/SevenDays';
import { Campfire } from '../Campfire';
import type { Offer } from '../Interact';
import type { Npc } from '../npc/Npc';
import { smooth } from '../play/kit';
import { Walkup } from '../play/walkup';
import { INFO } from './almanac';
import { DaySet, type DayHost } from './set';

const RING = 3.55, STEP = 0.37, BEAT = 60 / 112, SIZE = 2.2;
const HERBS: { name: string; sub: string; color: number; say: string }[] = [
  { name: '薄荷', sub: '绿色的火', color: 0x35ff7a, say: '一把薄荷撒进去，火苗绿了' },
  { name: '蓝铃花', sub: '蓝色的火', color: 0x3f8cff, say: '蓝铃花一碰到火，火苗变成了海的颜色' },
  { name: '薰衣草', sub: '紫色的火', color: 0xc04cff, say: '薰衣草撒进去，紫色的火，一股香气' },
  { name: '金盏花', sub: '金色的火花', color: 0xffc52e, say: '金盏花噼里啪啦，炸出一片金星' },
];
/** where the half trunks lie round the fire: angle, metres from it */
const BENCHES: [number, number][] = [[-0.62, 6.4], [0.42, 6.2], [2.6, 6.6], [3.55, 7.1], [-1.65, 5.9]];
const TABLE = { u: 5.4, w: 4.6 }, DRUM = { x: 97, z: 229.2, yaw: 1.81 };
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Color(), WHITE = new THREE.Color(0xfff0cc);

/** 篝火夜: a fire as tall as a man, lit with a torch; hand in hand round it; and herbs that turn the flames green, blue and violet. */
export class Bonfire extends DaySet {
  private fire: Campfire; private torch: THREE.Group; private walk: Walkup;
  private seats: { x: number; y: number; z: number; yaw: number }[] = [];
  /** seconds into lighting it or throwing something in, or -1 */
  private lighting = -1; private throwing = -1; private herb = 0; private bunch: THREE.Group;
  private colour = 0;
  /** the dance: how far the ring has gone round, and the player's place in it */
  private turn = 0; private joined = false; private beat = 0; private count = 0; private ring: Npc[] = []; private drummer: Npc | null = null;
  private step = new Map<Npc, { pos: THREE.Vector3; yaw: number; hands: ((ch: Npc['character']) => void) | null }>();
  private lit = false;

  constructor(h: DayHost) {
    super(h, INFO.get('fire')!);
    const { ctx } = this, [x, z] = seven(0, 0), y = this.ground(0, 0);
    this.put('nightPyre', 0, 0);
    this.solid(0, 0, 0, 0, 0, 1.15, 1.15, 1.2); this.solid(0, 0, 0, 0, 0, 1.6, 0.8, 0.3); this.solid(0, 0, 0, 0, 0, 0.8, 1.6, 0.3);
    this.fire = new Campfire({ x, y: y + 0.1, z }, 0, false, 2.6);
    this.fire.group.scale.setScalar(SIZE);
    this.group.add(this.fire.group);
    BENCHES.forEach(([a, r], k) => {
      const u = Math.cos(a) * r, w = Math.sin(a) * r, yaw = Math.atan2(-u, -w), c = Math.cos(yaw), s = Math.sin(yaw), top = this.ground(u, w) + 0.444, [bx, bz] = seven(u, w);
      this.put('dayBench', u, w, yaw); this.solid(u, w, yaw, 0, 0, 1.15, 0.2, 0.42);
      for (const e of [-0.55, 0.55]) this.seats.push({ x: bx + c * e, y: top, z: bz - s * e, yaw });
      this.spot(`log${k}`, u + c * 0.55, w - s * 0.55, yaw, 0.444);
    });
    // round the fire, and behind the drums
    for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.3; this.spot(`round${k}`, Math.sin(a) * 3.9, Math.cos(a) * 3.9, a + Math.PI); }
    this.spots.set('seven:drums', { x: DRUM.x - Math.sin(DRUM.yaw) * 0.5, z: DRUM.z - Math.cos(DRUM.yaw) * 0.5, yaw: DRUM.yaw });
    this.put('herbTable', TABLE.u, TABLE.w, 0.4); this.solid(TABLE.u, TABLE.w, 0, 0, 0, 0.42, 0.42, 0.6);
    this.torch = ctx.models.spawn('dayTorch'); this.torch.visible = false; ctx.group.add(this.torch);
    this.bunch = ctx.models.spawn('herbBunch'); this.bunch.visible = false; ctx.group.add(this.bunch);
    this.walk = new Walkup(ctx.player, (px, pz, py) => ctx.world.groundAt(px, pz, py));
  }

  override get busy(): boolean { return this.joined || this.lighting >= 0 || this.throwing >= 0 || this.walk.busy; }
  protected override get lampName(): string { return 'fire'; }
  protected override leave(): void {
    if (this.joined || this.lighting >= 0 || this.throwing >= 0) this.ctx.player.endPose();
    this.joined = false; this.lighting = this.throwing = -1; this.torch.visible = this.bunch.visible = false;
    this.disband(); this.fire.set(false); this.lit = false;
  }

  /** free ends of the trunks */
  private seat(p: THREE.Vector3): { x: number; y: number; z: number; yaw: number } | null {
    let best = null, near = 1.15;
    for (const s of this.seats) { const d = Math.hypot(s.x - p.x, s.z - p.z); if (d < near && !this.taken(s.x, s.z, 0.7)) { near = d; best = s; } }
    return best;
  }

  override offer(player: Player): Offer | null {
    if (this.busy) return null;
    const p = player.pos, [x, z] = seven(0, 0), d = Math.hypot(p.x - x, p.z - z), [tx, tz] = seven(TABLE.u, TABLE.w);
    if (Math.abs(p.y - this.fire.at.y) > 1.5 || d > 9) return null;
    if (Math.hypot(p.x - tx, p.z - tz) < 1.35) return this.lit ? { text: '挑一把香草撒进火里', act: () => this.choose() } : { text: '拿火把去点篝火', act: () => this.begin() };
    if (!this.lit && d < 3.4) return { text: '点燃篝火', hint: '篝火还没点着', act: () => this.begin() };
    const s = this.seat(p);
    if (s) return { text: '坐到木头上', act: () => player.sitOn(s.x, s.z, s.y, s.yaw) };
    if (this.lit && d < 5.2) return { text: this.ring.length ? '拉起手，一起跳舞' : '围着篝火跳舞', act: () => this.join() };
    return null;
  }

  override overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.joined) return;
    offer('松开手', () => this.part());
    hint(this.h.touch ? '拖动屏幕看看四周 · 点一下松开手' : '移动鼠标看看四周 · 按 E 或移动键松开手');
  }

  // ---------------------------------------------------------------- the torch, the herbs
  private standAt(p: THREE.Vector3, r: number): { x: number; z: number; yaw: number } {
    const [x, z] = seven(0, 0), a = Math.atan2(p.x - x, p.z - z);
    return { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, yaw: a + Math.PI };
  }
  private begin(): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    pl.character.grip(this.torch, 'handR'); this.torch.visible = true;
    this.ctx.audio.playAt('match', pl.pos.x, pl.pos.y + 1, pl.pos.z, 0.6, 2, 18);
    this.walk.start(this.standAt(pl.pos, 2.05), () => { this.lighting = 0; pl.poseSwap('idle'); });
  }
  private choose(): void {
    this.h.card.open('往火里撒一把香草', '每一种烧起来颜色都不一样', HERBS.map((e, i) => ({ icon: `<svg viewBox="0 0 40 40"><path d="M20 3c4 8 12 13 12 22a12 12 0 0 1-24 0c0-5 3-7 4-12 3 2 4 4 4 6 3-4 5-9 4-16Z" fill="#${e.color.toString(16).padStart(6, '0')}"/></svg>`, name: e.name, sub: e.sub, act: () => { this.herb = i; this.toss(); } })));
  }
  private toss(): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    this.ctx.models.tint(this.bunch, HERBS[this.herb].color, true);
    pl.character.grip(this.bunch, 'handR'); this.bunch.visible = true;
    this.walk.start(this.standAt(pl.pos, 2.75), () => { this.throwing = 0; pl.poseSwap('idle'); pl.gesture('throw', 1.1); });
  }

  /** Sparks out of the top of the fire. */
  private burst(color: THREE.Color, n: number, high: number): void {
    const f = this.fire.at;
    for (let i = 0; i < (this.h.touch ? n * 0.5 : n); i++) {
      const a = Math.random() * 6.283, r = Math.random() * 1.3;
      this.h.sparks.add({ x: f.x + Math.cos(a) * 0.4, y: f.y + 0.7 + Math.random() * 0.8, z: f.z + Math.sin(a) * 0.4, vx: Math.cos(a) * r, vy: high * (0.5 + Math.random() * 0.7), vz: Math.sin(a) * r, color, to: C.set(0xff8a30).clone(), bright: 1.5, size: 0.09, span: 1.2 + Math.random() * 1.4, wait: Math.random() * 0.5, drag: 0.9, fall: 2.2, twinkle: 0.7 });
    }
  }

  // ---------------------------------------------------------------- the ring
  private join(): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    this.gather();
    const [x, z] = seven(0, 0), a = Math.atan2(pl.pos.x - x, pl.pos.z - z);
    this.turn = a;       // at the head of the chain
    this.walk.start(this.standAt(pl.pos, RING), () => { this.joined = true; this.ctx.face(a + 2.4, 0.16); this.ctx.player.poseSwap('n_groove' as Anim); if (this.ctx.store.add('ringDance') === 1) this.ctx.notify('跟着鼓点，一圈一圈跳起来'); });
  }
  private part(): void { this.joined = false; if (this.ctx.player.state === 'pose') this.ctx.player.endPose(); }

  /** Whoever stands about the fire and has nothing else to do takes part. */
  private gather(): void {
    const [x, z] = seven(0, 0), all = this.h.guests().filter((n) => n.mode === 'stay' && !n.asleep && !n.talking && (!n.cue || this.step.has(n)) && Math.hypot(n.pos.x - x, n.pos.z - z) < 5.4);
    this.drummer = this.h.guests().find((n) => n.mode === 'stay' && Math.hypot(n.pos.x - DRUM.x, n.pos.z - DRUM.z) < 1.4) ?? null;
    const old = this.ring;
    this.ring = all.filter((n) => n !== this.drummer);
    this.ring.sort((a, b) => this.angle(a) - this.angle(b));
    for (const n of old) if (!this.ring.includes(n)) this.free(n);
  }
  private angle(n: Npc): number { const [x, z] = seven(0, 0); return (Math.atan2(n.pos.x - x, n.pos.z - z) - this.turn + 12.566) % 6.283; }
  private free(n: Npc): void { if (n.carried === this.step.get(n)) n.carried = null; if (n.cue?.clip === 'n_groove') n.cue = null; this.step.delete(n); }
  private disband(): void { for (const n of this.ring) this.free(n); this.ring = []; if (this.drummer?.cue?.clip === 'drumming') this.drummer.cue = null; this.drummer = null; }

  update(dt: number, time: number, input: Input | null): void {
    if (!this.up) return;
    const h = this.late, pl = this.ctx.player, f = this.fire;
    this.walk.update(dt);
    // the fire burns from seven until two, whoever lights it; the player may be quicker
    if (!this.lit && h >= 19.05 && h < 25.5 && this.lighting < 0) this.kindle(false);
    if (this.lit && (h >= 26 || h < 17)) { this.lit = false; f.set(false); this.lamps(false); }
    if (this.lighting >= 0) {
      if (pl.state !== 'pose') { this.lighting = -1; this.torch.visible = false; }
      else {
        this.lighting += dt;
        const t = this.lighting, w = smooth(0.1, 0.8, t) * (1 - smooth(1.9, 2.4, t)), F = A.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw));
        pl.character.reach('R', B.copy(pl.pos).addScaledVector(F, 0.52).setY(pl.pos.y + 0.78), { stick: A.set(F.x * 0.86, -0.42, F.z * 0.86), weight: w });
        if (t > 1.5 && t - dt <= 1.5) this.kindle(true);
        if (t > 2.6) { this.lighting = -1; this.torch.visible = false; pl.endPose(); }
      }
    } else if (this.torch.visible && !this.walk.busy) this.torch.visible = false;
    if (this.throwing >= 0) {
      this.throwing += dt;
      if (this.throwing > 0.55 && this.throwing - dt <= 0.55) {
        const e = HERBS[this.herb]; this.bunch.visible = false; this.colour = 1;
        C.set(e.color); f.tint.set(C.r * 1.5, C.g * 1.5, C.b * 1.5, 0); f.flare = 1.6;
        this.burst(new THREE.Color(e.color), 90, this.herb === 3 ? 6.5 : 4.4);
        this.ctx.synth.sizzle(f.at.x, f.at.y + 1, f.at.z, 1); this.ctx.audio.playAt('whoosh', f.at.x, f.at.y + 1, f.at.z, 0.6, 5, 40, 0.7);
        this.ctx.store.add('fireHerbs'); this.ctx.notify(e.say);
        let k = 0; for (const n of this.h.guests()) if (k < 3 && !n.talking && !n.carried) { n.gesticulate(k++ % 2 ? '心' : '跳'); }
      }
      if (this.throwing > 1.15) { this.throwing = -1; pl.endPose(); }
    }
    if (this.colour > 0) { this.colour = Math.max(0, this.colour - dt / 16); f.tint.w = Math.min(1, smooth(0, 0.35, this.colour) * 0.92); }
    f.update(dt, time, THREE.MathUtils.clamp(1 - smooth(17.5, 19, h) + smooth(29, 30, h), 0, 1));
    this.dance(dt, input);
  }

  private kindle(mine: boolean): void {
    this.lit = true; this.fire.set(true); this.lamps(true); this.burst(WHITE, 60, 4);
    const f = this.fire.at;
    this.ctx.audio.playAt('whoosh', f.x, f.y + 1, f.z, 0.8, 6, 60, 0.6);
    if (mine) { this.ctx.store.add('bigFires'); this.ctx.notify('篝火点着了！'); let k = 0; for (const n of this.h.guests()) if (k++ < 4 && !n.talking) n.gesticulate('跳'); }
  }

  /** The chain goes round to the drum, two steps on and one back. */
  private dance(dt: number, input: Input | null): void {
    const h = this.late, pl = this.ctx.player, on = this.lit && h < 24.5 && (this.joined || h >= 19.15);
    if (!on || this.off > 90) { if (this.ring.length) this.disband(); if (this.joined && !on) this.part(); return; }
    if ((this.beat += dt) >= BEAT / 2) {
      this.beat -= BEAT / 2; const k = this.count++ % 16;
      if (k === 0) this.gather();
      const play = this.joined || (this.drummer !== null && this.ring.length > 1), tone = [0, -1, 1, 1, 0, 0, 1, -1, 0, -1, 1, 1, 0, 2, 1, 2][k];
      if (play && tone >= 0) this.ctx.synth.drum(DRUM.x, this.ground(-13, 3.2) + 0.6, DRUM.z, tone, k % 4 ? 0.5 : 0.85);
      if (play && this.drummer && !this.drummer.talking) this.drummer.cue ??= { clip: 'drumming' };
    }
    const calm = this.ring.some((n) => n.talking), n = this.ring.length + (this.joined ? 1 : 0);
    if (!n) return;
    const phase = (this.count % 8 + this.beat / (BEAT / 2)) / 8;
    if (!calm) this.turn += dt * (0.3 * (0.55 + 0.45 * Math.sin(phase * 6.283)));
    const [x, z] = seven(0, 0);
    const put = (i: number, to: THREE.Vector3): number => { const a = this.turn + i * STEP; to.set(x + Math.sin(a) * RING, 0, z + Math.cos(a) * RING); to.y = this.ctx.world.terrainAt(to.x, to.z) + 0.045 * Math.abs(Math.sin(phase * 12.566)); return a + Math.PI; };
    this.ring.forEach((p, i) => {
      let s = this.step.get(p);
      if (!s) { s = { pos: p.pos.clone(), yaw: p.yaw, hands: null }; this.step.set(p, s); }
      s.yaw = put(i + (this.joined ? 1 : 0), A);
      s.pos.lerp(A, 1 - Math.exp(-dt * 3)); p.carried = s; if (!p.talking) p.cue ??= { clip: 'n_groove' };
    });
    if (this.joined) {
      if (pl.state !== 'pose' || DaySet.moved(input)) { this.part(); return; }
      pl.yaw = put(0, A); pl.pos.x += (A.x - pl.pos.x) * (1 - Math.exp(-dt * 6)); pl.pos.z += (A.z - pl.pos.z) * (1 - Math.exp(-dt * 6)); pl.pos.y = A.y;
    }
  }

  /** Hand in hand: each pair of palms meets half-way between the two, swinging with the beat. */
  override after(): void {
    const n = this.ring.length + (this.joined ? 1 : 0);
    if (n < 2) return;
    const who = [...(this.joined ? [this.ctx.player] : []), ...this.ring], swing = 0.09 * Math.sin((this.count + this.beat / (BEAT / 2)) / 4 * 3.1416);
    for (let i = 0; i < n - 1; i++) {
      const a = who[i], b = who[i + 1], gap = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
      if (gap > 2.1 || gap < 0.5) continue;
      const sa = 'def' in a ? a.def.size ?? 1 : 1, sb = 'def' in b ? b.def.size ?? 1 : 1;
      A.addVectors(a.pos, b.pos).multiplyScalar(0.5); A.y += 0.86 * Math.min(sa, sb) + 0.12 + swing;
      // the next one round stands to the right of whoever faces the fire
      if (!('def' in a) || a.detail === 2) a.character.reach('R', A, { palm: true, idle: true });
      if (!('def' in b) || b.detail === 2) b.character.reach('L', A, { palm: true, idle: true });
    }
  }
}
