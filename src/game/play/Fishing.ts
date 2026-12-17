import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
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

type Phase = 'cast' | 'wait' | 'bite' | 'reel' | 'show' | 'miss';
const V = () => new THREE.Vector3();

/**
 * Fishing: at a rod propped by the water, E takes it up and casts. The float lies on the water, twitches at a nibble
 * and is pulled under at a bite: E in that moment brings the fish in. Moving puts the rod back.
 */
export class Fishing implements Toy {
  private rod: THREE.Group;
  private bobber: THREE.Group;
  private line: THREE.Line;
  private linePos: THREE.BufferAttribute;
  private hand = new THREE.Object3D();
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
  private whip = 0;
  private tmp = V(); private tmp2 = V();
  private m = new THREE.Matrix4();

  constructor(private ctx: PlayCtx, private spots: FishingSpot[]) {
    this.rod = ctx.models.spawn('fishingRod');
    this.bobber = ctx.models.spawn('bobber');
    const g = new THREE.BufferGeometry();
    this.linePos = new THREE.BufferAttribute(new Float32Array(14 * 3), 3);
    g.setAttribute('position', this.linePos);
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf4f1e6, transparent: true, opacity: 0.75 }));
    this.line.frustumCulled = false;
    this.rod.visible = this.bobber.visible = this.line.visible = false;
    ctx.group.add(this.rod, this.bobber, this.line);
    ctx.player.character.attach(this.hand, 'handR');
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
    pl.startPose('aim', { x: s.x, z: s.z, y: s.y, yaw: s.yaw });      // the aiming stance holds the rod up in the right hand
    this.spot = s;
    this.rod.visible = true;
    this.cast();
  }

  private cast(): void {
    const s = this.spot!, w = this.ctx.world;
    this.phase = 'cast'; this.t = 0; this.caught = null; this.wantStrike = false;
    this.ctx.player.gesture('throw', 0.9);
    // somewhere out on the water in front: as far as there is water deep enough to float in
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), side = (Math.random() - 0.5) * 2.4;
    let best = 3.5;
    for (let d = 4; d <= 9.5; d += 0.5) {
      const x = s.x + fx * d + fz * side, z = s.z + fz * d - fx * side, wl = w.waterAt(x, z, 0);
      if (wl > -1e8 && wl - w.terrainAt(x, z) > 0.35) best = d; else if (d > 5) break;
    }
    const d = best * (0.75 + Math.random() * 0.25);
    this.float.set(s.x + fx * d + fz * side, 0, s.z + fz * d - fx * side);
    this.bobber.visible = false; this.line.visible = false;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.spot) return;
    if (this.phase === 'bite') { offer('提竿！', () => { this.wantStrike = true; }); hint('上钩了，快提竿！'); }
    else if (this.phase === 'wait') { offer('提竿', () => { this.wantStrike = true; }); hint('等鱼上钩… 浮漂猛地沉下去时按 E 提竿 · 按移动键收竿'); }
    else if (this.phase === 'show' && this.caught) hint(this.caught.text);
    else hint('钓鱼中 · 按移动键收竿');
  }

  private stop(): void {
    this.spot = null;
    this.rod.visible = this.bobber.visible = this.line.visible = false;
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

    // ---- the rod: butt in the right hand, pointing out over the water; it whips on the cast and bends back on the strike
    this.hand.getWorldPosition(this.tmp);
    if (this.tmp.lengthSq() < 1e-6 || Math.hypot(this.tmp.x - pl.pos.x, this.tmp.z - pl.pos.z) > 2) this.tmp.set(pl.pos.x + fz * -0.3 + fx * 0.25, pl.pos.y + 0.95, pl.pos.z + fx * 0.3 + fz * 0.25);
    let elev = 0.82, target = 0;
    if (this.phase === 'cast') target = this.t < 0.32 ? 1.0 : -0.55;
    else if (this.phase === 'reel') target = 0.75;
    else if (this.phase === 'show') target = 0.5;
    else if (this.phase === 'bite') target = -0.12 + 0.05 * Math.sin(time * 30);
    this.whip += (target - this.whip) * (1 - Math.exp(-dt * (this.phase === 'cast' ? 16 : 9)));
    elev += this.whip * 0.62;
    const ce = Math.cos(elev), se = Math.sin(elev);
    const dir = this.tmp2.set(fx * ce, se, fz * ce);
    // basis: the rod's +Y along `dir`, its +Z (the way it bends) kept in the vertical plane of the cast
    const zAxis = V().set(fx * -se, ce, fz * -se).multiplyScalar(-1), xAxis = V().crossVectors(dir, zAxis).normalize();
    this.m.makeBasis(xAxis, dir, zAxis);
    this.rod.quaternion.setFromRotationMatrix(this.m);
    this.rod.position.copy(this.tmp).addScaledVector(dir, -0.12);
    this.rod.updateMatrixWorld(true);
    this.tip.set(0, 2.7, 0.22).applyMatrix4(this.rod.matrixWorld);

    const wl = w.waterAt(this.float.x, this.float.z, time);
    const surface = wl > -1e8 ? wl : w.terrainAt(this.float.x, this.float.z);
    const bob = this.bobber.position;
    switch (this.phase) {
      case 'cast': {
        if (this.t > 0.36) {
          if (!this.bobber.visible) { this.bobber.visible = this.line.visible = true; this.from.copy(this.tip); ctx.audio.playAt('whoosh', this.tip.x, this.tip.y, this.tip.z, 0.35, 4, 30); }
          const u = Math.min(1, (this.t - 0.36) / 0.75);
          bob.lerpVectors(this.from, this.tmp.set(this.float.x, surface, this.float.z), u);
          bob.y += 2.4 * 4 * u * (1 - u);
          if (u >= 1) {
            this.phase = 'wait'; this.t = 0;
            this.biteAt = 3.5 + Math.random() * 7; this.nibbleAt = 1.2 + Math.random() * 2;
            ctx.audio.playAt('splash_small', bob.x, bob.y, bob.z, 0.45, 5, 40);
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
        const pull = Math.min(1, this.t * 7);
        bob.set(this.float.x + 0.06 * Math.sin(time * 23), surface - 0.11 * pull - 0.03 * Math.sin(time * 31), this.float.z + 0.06 * Math.cos(time * 19));
        if (this.wantStrike) { this.wantStrike = false; this.hook(); }
        else if (this.t > 1.5) this.miss('慢了一步，鱼跑掉了');
        break;
      }
      case 'reel': {
        // the catch comes up out of the water in an arc to hang from the rod tip
        const u = Math.min(1, this.t / 0.8), e = u * u * (3 - 2 * u);
        this.tmp.copy(this.tip).y -= 0.95;
        bob.lerpVectors(this.from, this.tmp, e);
        bob.y += 1.3 * 4 * u * (1 - u);
        if (u >= 1) {
          this.phase = 'show'; this.t = 0;
          pl.gesture('cheer', 1.4);
          if (this.caught) { ctx.notify(this.caught.text); ctx.audio.play('chime', { volume: 0.6 }); }
        }
        break;
      }
      case 'show': {
        this.tmp.copy(this.tip).y -= 0.95;
        bob.lerp(this.tmp, 1 - Math.exp(-dt * 10));
        if (this.t > 2.4) { if (this.caught?.mesh) this.caught.mesh.visible = false; this.cast(); }
        break;
      }
      case 'miss': {
        bob.set(this.float.x, surface + 0.01, this.float.z);
        if (this.t > 1.3) this.cast();
        break;
      }
    }
    // what hangs on the hook follows the float, head up
    const c = this.caught;
    if (c?.mesh && (this.phase === 'reel' || this.phase === 'show')) {
      c.mesh.visible = true;
      c.mesh.position.copy(bob).y -= 0.06;
      c.mesh.rotation.set(0, s.yaw + Math.PI / 2 + 0.5 * Math.sin(time * 9) * (this.phase === 'reel' ? 1 : 0.25), Math.PI / 2 + 0.25 * Math.sin(time * 14) * (this.phase === 'reel' ? 1 : 0.3));
    }
    this.bobber.visible = this.phase !== 'cast' || this.t > 0.36;
    // the line: from the tip down to the float, slack while waiting, taut on the strike
    if (this.line.visible) {
      const n = this.linePos.count, slack = this.phase === 'wait' || this.phase === 'miss' ? 0.5 : this.phase === 'cast' ? 0.25 : 0.03;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        this.linePos.setXYZ(i, this.tip.x + (bob.x - this.tip.x) * u, this.tip.y + (bob.y + 0.07 - this.tip.y) * u - slack * 4 * u * (1 - u), this.tip.z + (bob.z - this.tip.z) * u);
      }
      this.linePos.needsUpdate = true;
    }
  }

  private miss(text: string): void {
    this.phase = 'miss'; this.t = 0;
    this.ctx.notify(text);
  }

  private hook(): void {
    const ctx = this.ctx, s = this.spot!, st = ctx.store;
    this.phase = 'reel'; this.t = 0;
    this.from.copy(this.bobber.position);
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
    const total = st.add('fish.total'), first = st.get(`fish.n.${kind.id}`) === 0, best = st.get(`fish.best.${kind.id}`);
    st.add(`fish.n.${kind.id}`);
    if (cm > best) st.set(`fish.best.${kind.id}`, cm);
    const note = first ? '新品种！' : cm > best ? '新纪录！' : '';
    this.caught = { kind, cm, mesh, text: `钓到一条${kind.name} · ${cm} 厘米 ${note}（一共 ${total} 条）` };
  }
}
