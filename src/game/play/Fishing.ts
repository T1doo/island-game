import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { CUES } from '../../player/Character';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

export type Water = 'sea' | 'lagoon' | 'fresh';
export interface FishingSpot { x: number; z: number; yaw: number; water: Water; y?: number }
interface Kind { id: string; name: string; model: string; tint: number; min: number; max: number; weight: number; scale: number }

/** What bites where. `weight` is how common it is; sizes are centimetres. */
const FISH: Record<Water, Kind[]> = {
  sea: [
    { id: 'croaker', name: '小黄鱼', model: 'fishA', tint: 0xe8c96a, min: 14, max: 28, weight: 30, scale: 0.55 },
    { id: 'bream', name: '红鲷鱼', model: 'fishB', tint: 0xffffff, min: 22, max: 46, weight: 26, scale: 0.8 },
    { id: 'mackerel', name: '鲭鱼', model: 'fishA', tint: 0xffffff, min: 25, max: 45, weight: 22, scale: 0.8 },
    { id: 'grouper', name: '石斑鱼', model: 'fishB', tint: 0x9a8a6a, min: 35, max: 78, weight: 12, scale: 1.2 },
    { id: 'barracuda', name: '梭鱼', model: 'fishC', tint: 0xb8c8d0, min: 55, max: 110, weight: 7, scale: 1.5 },
    { id: 'tuna', name: '金枪鱼', model: 'fishA', tint: 0x6a7fb0, min: 80, max: 160, weight: 3, scale: 2.2 },
  ],
  lagoon: [
    { id: 'clown', name: '小丑鱼', model: 'fishB', tint: 0xff9a4a, min: 6, max: 12, weight: 30, scale: 0.35 },
    { id: 'tang', name: '蓝倒吊', model: 'fishB', tint: 0x5a8fff, min: 14, max: 28, weight: 26, scale: 0.55 },
    { id: 'butterfly', name: '蝴蝶鱼', model: 'fishB', tint: 0xffe36a, min: 10, max: 20, weight: 24, scale: 0.45 },
    { id: 'parrot', name: '鹦嘴鱼', model: 'fishB', tint: 0x4fd0b0, min: 25, max: 55, weight: 14, scale: 0.95 },
    { id: 'needle', name: '颌针鱼', model: 'fishC', tint: 0xa8e0d0, min: 40, max: 80, weight: 6, scale: 1.1 },
  ],
  fresh: [
    { id: 'minnow', name: '溪鱼', model: 'fishA', tint: 0xc8d8c0, min: 6, max: 14, weight: 34, scale: 0.35 },
    { id: 'tilapia', name: '罗非鱼', model: 'fishB', tint: 0x8a9a8a, min: 16, max: 34, weight: 30, scale: 0.65 },
    { id: 'carp', name: '鲤鱼', model: 'fishB', tint: 0xb07a4a, min: 28, max: 62, weight: 22, scale: 1.0 },
    { id: 'eel', name: '花鳗', model: 'fishC', tint: 0x6a5a3a, min: 45, max: 95, weight: 9, scale: 1.3 },
    { id: 'koi', name: '金色锦鲤', model: 'fishB', tint: 0xffc23a, min: 30, max: 70, weight: 5, scale: 1.0 },
  ],
};
const NAMES = new Map(Object.values(FISH).flat().map((k) => [k.id, k.name]));
const JUNK = ['一只旧靴子', '一团海草', '一个空椰子壳', '一段缠着贝壳的旧绳子'];

type Phase = 'cast' | 'wait' | 'bite' | 'strike' | 'reel' | 'show' | 'miss';
const ease = (t: number) => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** The rod in the angler's fist: origin in the middle of the grip, +Y towards the tip, +Z the side the reel hangs on. */
interface Rod { group: THREE.Group; tip: THREE.Object3D; crank: THREE.Object3D; knob: THREE.Object3D; bend: (k: number) => void }

function makeRod(ctx: PlayCtx): Rod {
  const group = new THREE.Group(), model = ctx.models.spawn('fishingRod'), tip = new THREE.Object3D(), crank = new THREE.Object3D(), knob = new THREE.Object3D();
  model.position.y = -0.2;                                  // held just below the reel
  tip.position.set(0, 2.5, 0.22);
  crank.position.set(0.1, 0.01, 0.055); knob.position.set(0, 0.035, 0);
  crank.add(knob); group.add(model, tip, crank);
  return { group, tip, crank, knob, bend: () => {} };
}
const V = () => new THREE.Vector3();

/**
 * Fishing: at a rod propped by the water, E takes it up and casts. The float lies on the water, twitches at a nibble
 * and is pulled under at a bite: E in that moment strikes, the fish is played in and held up to be looked at. Moving puts
 * the rod back. The rod stays in the right fist all the time; what it does is what the character's clips do.
 */
export class Fishing implements Toy {
  private rod: Rod;
  private bobber: THREE.Group;
  private line: THREE.Line;
  private linePos: THREE.BufferAttribute;
  private fish = new Map<string, THREE.Group>();
  private spot: FishingSpot | null = null;
  private phase: Phase = 'cast';
  private t = 0;
  private biteAt = 0;
  private nibbleAt = 0;
  private nibble = 0;
  private float = V();
  private from = V();
  private tip = V();
  private caught: { kind: Kind | null; cm: number; mesh: THREE.Object3D | null; text: string } | null = null;
  private wantStrike = false;
  private bent = 0;
  private winding = 0;                // how much the left hand turns the reel's handle, 0 to 1
  private playFor = 0;                // seconds until the fish is tired
  private splashAt = 0;
  private tmp = V(); private tmp2 = V();

  constructor(private ctx: PlayCtx, private spots: FishingSpot[]) {
    this.rod = makeRod(ctx);
    this.bobber = ctx.models.spawn('bobber');
    const g = new THREE.BufferGeometry();
    this.linePos = new THREE.BufferAttribute(new Float32Array(14 * 3), 3);
    g.setAttribute('position', this.linePos);
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf4f1e6, transparent: true, opacity: 0.75 }));
    this.line.frustumCulled = false;
    this.rod.group.visible = this.bobber.visible = this.line.visible = false;
    ctx.group.add(this.rod.group, this.bobber, this.line);
    for (const model of ['fishA', 'fishB', 'fishC']) {
      const f = ctx.models.spawn(model, 0xffffff, true);
      f.visible = false;
      this.fish.set(model, f); ctx.group.add(f);
    }
    for (const s of spots) {
      const stand = ctx.models.spawn('rodStand'), y = s.y ?? ctx.world.terrainAt(s.x, s.z);
      // the stand is set a step to the angler's left, its rod leaning out over the water
      const lx = s.x + Math.cos(s.yaw) * 0.85, lz = s.z - Math.sin(s.yaw) * 0.85;
      stand.position.set(lx, y, lz); stand.rotation.y = s.yaw;
      ctx.group.add(stand);
      s.y = y;
    }
  }

  get busy(): boolean { return !!this.spot; }

  /** One line about everything caught so far, for the fishmonger. */
  summary(): string {
    const st = this.ctx.store, total = st.get('fish.total');
    if (!total) return '';
    let best = '', cm = 0;
    for (const [id, v] of st.entries('fish.best.')) if (v > cm) { cm = v; best = id; }
    return `你一共钓到 ${total} 条鱼，${st.entries('fish.best.').length} 个品种 · 最大的是 ${cm} 厘米的${NAMES.get(best) ?? '鱼'}`;
  }

  offer(player: Player): Offer | null {
    if (this.spot) return null;
    const p = player.pos;
    for (const s of this.spots) {
      if (Math.hypot(s.x - p.x, s.z - p.z) > 1.6 || Math.abs(p.y - s.y!) > 1.4) continue;
      return { text: '拿起鱼竿钓鱼', act: () => this.start(s) };
    }
    return null;
  }

  private start(s: FishingSpot): void {
    const pl = this.ctx.player;
    pl.startPose('fishIdle', { x: s.x, z: s.z, y: s.y, yaw: s.yaw });
    this.spot = s;
    pl.character.grip(this.rod.group, 'handR');
    this.rod.group.visible = true;
    this.cast();
  }

  private cast(): void {
    const s = this.spot!, w = this.ctx.world;
    this.phase = 'cast'; this.t = 0; this.caught = null; this.wantStrike = false;
    this.ctx.player.poseSwap('fishCast');
    // somewhere out on the water in front: as far as there is water deep enough to float in
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), side = (Math.random() - 0.5) * 2.4;
    let best = 3.5;
    for (let d = 4; d <= 9.5; d += 0.5) {
      const x = s.x + fx * d + fz * side, z = s.z + fz * d - fx * side, wl = w.waterAt(x, z, 0);
      if (wl > -1e8 && wl - w.terrainAt(x, z) > 0.35) best = d; else if (d > 5) break;
    }
    const d = best * (0.75 + Math.random() * 0.25);
    this.float.set(s.x + fx * d + fz * side, 0, s.z + fz * d - fx * side);
    this.bobber.visible = this.line.visible = false;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.spot) return;
    if (this.phase === 'bite') { offer('提竿！', () => { this.wantStrike = true; }); hint('上钩了，快提竿！'); }
    else if (this.phase === 'wait') { offer('提竿', () => { this.wantStrike = true; }); hint('等鱼上钩… 浮漂猛地沉下去时按 E 提竿 · 按移动键收竿'); }
    else if (this.phase === 'reel') hint('鱼在挣扎，正在收线…');
    else if (this.phase === 'show' && this.caught) hint(this.caught.text);
    else hint('钓鱼中 · 按移动键收竿');
  }

  private stop(): void {
    this.spot = null;
    this.rod.group.visible = this.bobber.visible = this.line.visible = false;
    this.ctx.player.character.detach(this.rod.group);
    this.ctx.group.add(this.rod.group);
    if (this.caught?.mesh) this.caught.mesh.visible = false;
    this.caught = null;
  }

  update(dt: number, time: number, _input: Input | null): void {
    const s = this.spot;
    if (!s) return;
    const ctx = this.ctx, pl = ctx.player, w = ctx.world;
    if (pl.state !== 'pose') { this.stop(); return; }
    this.t += dt;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);

    const ch = pl.character, cue = CUES.fishCast.at.release;

    // ---- the reel: the left hand goes round with its handle while line comes in
    const wind = this.phase === 'reel' ? 1 : this.phase === 'cast' && this.t > CUES.fishCast.length ? 1 : 0;
    this.winding += (wind - this.winding) * (1 - Math.exp(-dt * 8));
    const held = this.phase === 'reel' || this.phase === 'wait' || this.phase === 'bite' ? 1 : 0;
    if (this.winding > 0.02) this.rod.crank.rotation.x += dt * 11 * this.winding;
    if (held) {
      this.rod.knob.updateWorldMatrix(true, false);
      ch.reach('L', this.rod.knob.getWorldPosition(this.tmp), { weight: this.winding });
    }
    // ---- the rod bends with what pulls on it: a twitch at a nibble, down at a bite, deep under a fish
    const pull = this.phase === 'cast' ? (this.t > cue - 0.3 && this.t < cue ? -0.35 : 0) : this.phase === 'wait' ? 0.12 * this.nibble : this.phase === 'bite' ? 0.35 + 0.12 * Math.sin(time * 30)
      : this.phase === 'strike' ? 0.8 : this.phase === 'reel' ? 0.75 + 0.2 * Math.sin(time * 2.4) + 0.06 * Math.sin(time * 21) : this.phase === 'show' && this.t < 0.7 ? 0.45 : 0.05;
    this.bent += (pull - this.bent) * (1 - Math.exp(-dt * 14));
    this.rod.bend(this.bent);
    this.rod.tip.updateWorldMatrix(true, false);
    this.rod.tip.getWorldPosition(this.tip);

    const wl = w.waterAt(this.float.x, this.float.z, time);
    const surface = wl > -1e8 ? wl : w.terrainAt(this.float.x, this.float.z);
    const bob = this.bobber.position;
    const start = CUES.fishShow.at.grab;
    switch (this.phase) {
      case 'cast': {
        if (this.t < cue) {
          // the float hangs from the tip, swinging back behind the shoulder
          bob.copy(this.tip).y -= 0.35;
          bob.x -= fx * 0.25 * ease(this.t / 0.5); bob.z -= fz * 0.25 * ease(this.t / 0.5);
          this.bobber.visible = this.line.visible = this.t > 0.15;
          this.from.copy(bob);
        } else {
          if (this.t - dt < cue) ctx.audio.playAt('whoosh', this.tip.x, this.tip.y, this.tip.z, 0.45, 4, 30);
          const u = Math.min(1, (this.t - cue) / 0.8);
          bob.lerpVectors(this.from, this.tmp.set(this.float.x, surface, this.float.z), 1 - (1 - u) ** 1.5);
          bob.y += 1.5 * 4 * u * (1 - u);
          if (this.t - dt < cue + 0.8 && u >= 1) ctx.audio.playAt('splash_small', bob.x, bob.y, bob.z, 0.45, 5, 40);
          if (this.t > CUES.fishCast.length) pl.poseSwap('fishIdle');
          // the slack is wound in, then it is waiting
          if (this.t > CUES.fishCast.length + 0.9) {
            this.phase = 'wait'; this.t = 0;
            this.biteAt = 3 + Math.random() * 7; this.nibbleAt = 1 + Math.random() * 2;
          }
        }
        break;
      }
      case 'wait': {
        if (this.t > this.nibbleAt) { this.nibble = 1; this.nibbleAt = this.t + 1.3 + Math.random() * 2.6; }
        this.nibble = Math.max(0, this.nibble - dt * 4);
        bob.set(this.float.x, surface + 0.01 - 0.035 * this.nibble * Math.abs(Math.sin(this.nibble * 9)), this.float.z);
        this.bobber.rotation.set(0.12 * Math.sin(time * 1.7), 0, 0.1 * Math.sin(time * 1.3 + 1));
        if (this.wantStrike) { this.wantStrike = false; this.miss('提早了，鱼被吓跑了'); }
        else if (this.t > this.biteAt) { this.phase = 'bite'; this.t = 0; ctx.audio.playAt('splash_small', bob.x, bob.y, bob.z, 0.7, 5, 40); ctx.audio.play('pop', { volume: 0.5, rate: 0.7 }); }
        break;
      }
      case 'bite': {
        const down = Math.min(1, this.t * 7);
        bob.set(this.float.x + 0.06 * Math.sin(time * 23), surface - 0.11 * down - 0.03 * Math.sin(time * 31), this.float.z + 0.06 * Math.cos(time * 19));
        if (this.wantStrike) { this.wantStrike = false; this.hook(); }
        else if (this.t > 1.5) this.miss('慢了一步，鱼跑掉了');
        break;
      }
      case 'strike': {
        bob.set(this.float.x, surface - 0.1, this.float.z);
        if (this.t > CUES.fishStrike.length) { this.phase = 'reel'; this.t = 0; this.splashAt = 0.1; pl.poseSwap('fishFight'); }
        break;
      }
      case 'reel': {
        // the fish runs from side to side while the line comes in, down to a couple of metres in front of the angler
        const u = Math.min(1, this.t / this.playFor), far = Math.hypot(this.float.x - s.x, this.float.z - s.z), near = Math.min(far, 3.2);
        const d = far + (near - far) * ease(u) + 0.25 * Math.sin(this.t * 5), off = Math.sin(this.t * 2.4) * (0.9 - 0.55 * u);
        const ax = (this.float.x - s.x) / far, az = (this.float.z - s.z) / far, x = s.x + ax * d + az * off, z = s.z + az * d - ax * off;
        const top = w.waterAt(x, z, time);
        bob.set(x, (top > -1e8 ? top : surface) - 0.05 - 0.05 * Math.sin(time * 13), z);
        if (this.t > this.splashAt) { this.splashAt = this.t + 0.45 + Math.random() * 0.4; ctx.audio.playAt('splash_small', bob.x, bob.y, bob.z, 0.5 + 0.3 * u, 5, 40); }
        if (u >= 1) {
          this.phase = 'show'; this.t = 0; this.from.copy(bob);
          pl.poseSwap('fishShow');
          ctx.audio.playAt('splash_mid', bob.x, bob.y, bob.z, 0.7, 6, 50);
        }
        break;
      }
      case 'show': {
        // up out of the water to the left hand, which takes the line and holds the catch up
        const u = ease(this.t / (start + 0.06));
        ch.hand('L', this.tmp).y -= 0.07;
        bob.lerpVectors(this.from, this.tmp, u);
        bob.y += 0.55 * 4 * u * (1 - u);
        if (this.t - dt < start + 0.4 && this.t >= start + 0.4 && this.caught) { ctx.notify(this.caught.text); ctx.audio.play('chime', { volume: 0.6 }); }
        if (this.t > CUES.fishShow.length) { if (this.caught?.mesh) this.caught.mesh.visible = false; this.cast(); }
        break;
      }
      case 'miss': {
        bob.set(this.float.x, surface + 0.01, this.float.z);
        if (this.t > CUES.fishMiss.length) this.cast();
        break;
      }
    }
    if (!this.spot) return;
    if (this.phase === 'reel' || this.phase === 'show' || this.phase === 'strike') this.bobber.visible = false;
    else if (this.phase !== 'cast') this.bobber.visible = true;
    // what hangs on the hook follows the float, head up
    const c = this.caught;
    if (c?.mesh && (this.phase === 'reel' || this.phase === 'show')) {
      const wild = this.phase === 'reel' ? 1 : Math.max(0.12, 1 - this.t / 1.6), flat = this.phase === 'reel' ? 0.75 : 0.75 * (1 - ease(this.t / 0.5));
      c.mesh.visible = true;
      c.mesh.position.copy(bob);
      // nose up on the line, its flank to the angler; still in the water it lies nearly flat and thrashes
      c.mesh.rotation.set(0, s.yaw + Math.PI / 2 - 0.5 * (1 - flat) + 0.5 * Math.sin(time * 9) * wild, Math.PI / 2 * (1 - flat) + 0.3 * Math.sin(time * 14) * wild);
    }
    // the line: from the tip down to the float, slack while waiting, taut on the strike
    if (this.line.visible) {
      const n = this.linePos.count, slack = this.phase === 'wait' || this.phase === 'miss' ? 0.5 : this.phase === 'cast' ? (this.t < cue ? 0 : 0.35) : this.phase === 'show' ? 0.25 * ease(this.t - start) : 0.02, end = this.bobber.visible ? 0.07 : 0;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        this.linePos.setXYZ(i, this.tip.x + (bob.x - this.tip.x) * u, this.tip.y + (bob.y + end - this.tip.y) * u - slack * 4 * u * (1 - u), this.tip.z + (bob.z - this.tip.z) * u);
      }
      this.linePos.needsUpdate = true;
    }
  }

  private miss(text: string): void {
    this.phase = 'miss'; this.t = 0;
    this.ctx.player.poseSwap('fishMiss');
    this.ctx.notify(text);
  }

  private hook(): void {
    const ctx = this.ctx, s = this.spot!, st = ctx.store;
    this.phase = 'strike'; this.t = 0; this.playFor = 2.2;
    this.from.copy(this.bobber.position);
    ctx.player.poseSwap('fishStrike');
    ctx.audio.playAt('splash_mid', this.from.x, this.from.y, this.from.z, 0.7, 6, 50);
    if (Math.random() < 0.07) {
      this.caught = { kind: null, cm: 0, mesh: null, text: `钓上来${JUNK[Math.floor(Math.random() * JUNK.length)]}…` };
      return;
    }
    const table = FISH[s.water];
    let roll = Math.random() * table.reduce((a, k) => a + k.weight, 0), kind = table[0];
    for (const k of table) { roll -= k.weight; if (roll <= 0) { kind = k; break; } }
    const cm = Math.round(kind.min + (kind.max - kind.min) * Math.random() ** 1.6);
    // one body per shape, built at the start; the species is its colour
    const mesh = this.fish.get(kind.model)!;
    ctx.models.tint(mesh, kind.tint);
    mesh.scale.setScalar(kind.scale * (0.8 + 0.4 * (cm - kind.min) / (kind.max - kind.min)));
    this.playFor = 1.8 + Math.min(2.6, cm / 45);          // the big ones fight longer
    const total = st.add('fish.total'), first = st.get(`fish.n.${kind.id}`) === 0, best = st.get(`fish.best.${kind.id}`);
    st.add(`fish.n.${kind.id}`);
    if (cm > best) st.set(`fish.best.${kind.id}`, cm);
    const note = first ? '新品种！' : cm > best ? '新纪录！' : '';
    this.caught = { kind, cm, mesh, text: `钓到一条${kind.name} · ${cm} 厘米 ${note}（一共 ${total} 条）` };
  }
}
