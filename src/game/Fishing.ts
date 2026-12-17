import * as THREE from 'three';
import type { Player } from '../player/Player';
import type { World } from '../world/World';
import type { Offer } from './Interact';

interface Kind { name: string; min: number; max: number; body: number; fin: number; odds: number; deep?: boolean }

/** What bites in the sea, and in the island's fresh water. Lengths in centimetres; `odds` are relative. */
const SEA: Kind[] = [
  { name: '小丑鱼', min: 7, max: 12, body: 0xf07a2a, fin: 0xf5f0e6, odds: 16 },
  { name: '蝴蝶鱼', min: 11, max: 18, body: 0xf3cf3f, fin: 0x2c2c34, odds: 16 },
  { name: '红鲷鱼', min: 24, max: 42, body: 0xd9533f, fin: 0xa8372a, odds: 20 },
  { name: '鹦嘴鱼', min: 28, max: 52, body: 0x2fa8a0, fin: 0xe8739a, odds: 16 },
  { name: '石斑鱼', min: 35, max: 72, body: 0x8a6a48, fin: 0x5c452e, odds: 12 },
  { name: '鲣鱼', min: 45, max: 80, body: 0x4a6f9a, fin: 0x2f4666, odds: 7, deep: true },
  { name: '黄鳍金枪鱼', min: 70, max: 125, body: 0x35557f, fin: 0xf2c83a, odds: 3, deep: true },
];
const FRESH: Kind[] = [
  { name: '溪石斑', min: 9, max: 17, body: 0x8c9a6a, fin: 0x5f6c44, odds: 20 },
  { name: '罗非鱼', min: 15, max: 32, body: 0x8e8f95, fin: 0x5d5f68, odds: 16 },
  { name: '锦鲤', min: 28, max: 55, body: 0xf2f0ea, fin: 0xe2582f, odds: 6 },
];
const JUNK = ['一只旧靴子', '一团海草', '一个空罐头'];

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
const ROD = 2.3;

/** A fish hanging by the mouth: nose up, origin at the mouth. */
function fishModel(kind: Kind, cm: number): THREE.Group {
  const L = THREE.MathUtils.clamp(cm / 100, 0.16, 0.85), g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: kind.body, roughness: 0.35, metalness: 0.25 });
  const fin = new THREE.MeshStandardMaterial({ color: kind.fin, roughness: 0.6, side: THREE.DoubleSide });
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), body);
  b.scale.set(L * 0.26, L * 0.8, L * 0.11);
  b.position.y = -L * 0.4;
  const tri = (pts: number[]) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); geo.computeVertexNormals(); return new THREE.Mesh(geo, fin); };
  const tail = tri([0, -L * 0.74, 0, -L * 0.17, -L, 0, 0, -L * 0.9, 0, 0, -L * 0.74, 0, 0, -L * 0.9, 0, L * 0.17, -L, 0]);
  const back = tri([-L * 0.11, -L * 0.22, 0, -L * 0.24, -L * 0.52, 0, -L * 0.1, -L * 0.62, 0]);
  const belly = tri([L * 0.11, -L * 0.36, 0, L * 0.2, -L * 0.5, 0, L * 0.1, -L * 0.55, 0]);
  g.add(b, tail, back, belly);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(L * 0.022, 6, 5), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.2 }));
    eye.position.set(-L * 0.04, -L * 0.14, s * L * 0.05);
    g.add(eye);
  }
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

/**
 * Angling. Anywhere the water in front is deep enough (the pier head is the best place) E casts a line; the float
 * settles, twitches when something noses the bait and goes under when it bites: E then lands it. Walking away
 * reels in. Just for the fun of it: the catch is counted and the longest of each kind remembered, nothing more.
 */
export class Fishing {
  readonly group = new THREE.Group();
  onSay: (text: string) => void = () => {};
  onNotice: (text: string) => void = () => {};
  onSound: (name: string, volume: number, rate: number) => void = () => {};
  /** How many fish have been landed, and the longest of each kind. */
  count = 0;
  readonly best: Record<string, number> = {};
  private mode: 'off' | 'cast' | 'wait' | 'bite' | 'land' | 'show' = 'off';
  private t = 0;
  private until = 0;
  private nibble = 0;
  private sea = true;
  private far = false;
  private readonly spot = new THREE.Vector3();
  private readonly rod = new THREE.Group();
  private readonly float = new THREE.Group();
  private readonly line: THREE.Line;
  private readonly ring: THREE.Mesh;
  private catchObj: THREE.Object3D | null = null;
  private catchText = '';

  constructor(private player: Player, private world: World) {
    const cane = new THREE.MeshStandardMaterial({ color: 0x7a5a2e, roughness: 0.6 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.015, ROD, 7), cane);
    pole.position.y = ROD / 2 - 0.22;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.9 }));
    grip.position.y = -0.08;
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), new THREE.MeshStandardMaterial({ color: 0xb9b4a8, metalness: 0.7, roughness: 0.35 }));
    reel.rotation.z = Math.PI / 2; reel.position.set(0.03, 0.14, 0);
    this.rod.add(pole, grip, reel);
    this.rod.traverse((o) => { o.castShadow = true; });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe23b2e, roughness: 0.4 }));
    const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.4 }));
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 5), new THREE.MeshStandardMaterial({ color: 0xe23b2e }));
    stick.position.y = 0.06;
    this.float.add(top, bottom, stick);
    this.line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(16 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xf2f2ee, transparent: true, opacity: 0.75 }));
    this.line.frustumCulled = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2;
    this.group.add(this.float, this.line, this.ring);
    this.group.visible = false;
  }

  get active(): boolean { return this.mode !== 'off'; }

  /** On foot with deep enough water in front: offer to cast. */
  offer(player: Player, time: number): Offer | null {
    if (this.mode !== 'off' || player.state !== 'ground' || player.sliding) return null;
    const p = player.pos, w = this.world, fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    for (const d of [5.5, 4.2, 7]) {
      const x = p.x + fx * d, z = p.z + fz * d, level = w.waterAt(x, z, time), depth = level - w.terrainAt(x, z);
      if (depth < 0.7 || p.y - level > 4.5 || p.y < level - 0.25 || w.groundAt(x, z, level + 2.5) > level + 0.1) continue;
      // nothing but water on the way there
      if (w.terrainAt(p.x + fx * d * 0.6, p.z + fz * d * 0.6) > level + 0.3) continue;
      return { text: '甩竿钓鱼', act: () => this.start(x, level, z, depth, time) };
    }
    return null;
  }

  /** While a line is out: the hint line, and E when the float goes under. */
  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.mode === 'off') return;
    if (this.mode === 'bite') { offer('咬钩了！收竿', () => this.strike()); hint('浮漂沉下去了，快按 E 收竿'); }
    else if (this.mode === 'wait' || this.mode === 'cast') hint('等鱼咬钩 · 浮漂一沉就按 E 收竿 · 按移动键收起鱼竿');
    else hint(this.catchText);
  }

  update(dt: number, time: number): void {
    if (this.mode === 'off') return;
    const p = this.player, w = this.world;
    if (p.state !== 'pose') { this.stop(); return; }
    this.t += dt;
    p.character.root.updateWorldMatrix(true, true);
    const tip = this.rod.localToWorld(A.set(0, ROD - 0.22, 0));
    const level = w.waterAt(this.spot.x, this.spot.z, time), f = this.float.position;
    let slack = 0.35;
    this.float.visible = true;
    if (this.mode === 'cast') {
      // out with the swing of the arm, in an arc
      const u = THREE.MathUtils.clamp((this.t - 0.5) / 0.6, 0, 1);
      f.lerpVectors(tip, B.set(this.spot.x, level, this.spot.z), u);
      f.y += Math.sin(u * Math.PI) * 1.6;
      slack = 0.1;
      if (u >= 1) {
        this.mode = 'wait'; this.t = 0;
        this.until = 2.5 + Math.random() * 6.5; this.nibble = 1 + Math.random() * 2;
        this.onSound('splash_small', 0.45, 1.25);
        this.ripple(0.5);
      }
    } else if (this.mode === 'wait') {
      // now and then something noses the bait
      const k = this.t - this.nibble, tug = k > 0 && k < 0.35 ? Math.sin(k / 0.35 * Math.PI) * 0.05 : 0;
      if (k > 0.35) { this.nibble = this.t + 0.8 + Math.random() * 2.4; }
      if (k > 0 && k < dt * 1.5 && this.t < this.until - 0.4) this.ripple(0.25);
      f.set(this.spot.x, level + 0.012 - tug, this.spot.z);
      if (this.t >= this.until) {
        this.mode = 'bite'; this.t = 0;
        this.onSound('splash_small', 0.7, 0.9); this.onSound('pop', 0.5, 0.7);
        this.ripple(0.9);
      }
    } else if (this.mode === 'bite') {
      f.set(this.spot.x + Math.sin(this.t * 23) * 0.04, level - 0.09 + Math.sin(this.t * 31) * 0.02, this.spot.z + Math.cos(this.t * 19) * 0.04);
      slack = 0;
      if (this.t > 1.9) {
        this.mode = 'wait'; this.t = 0; this.until = 3 + Math.random() * 6; this.nibble = 1.2;
        this.onSay(pickOne(['慢了一步，鱼跑了', '鱼把饵叼走了，再等等', '脱钩了，下次快一点']));
      }
    } else {
      // landed: up out of the water in an arc, then dangling from the rod's tip
      this.float.visible = false;
      const o = this.catchObj;
      if (o) {
        const u = THREE.MathUtils.clamp(this.t / 0.75, 0, 1), e = u * u * (3 - 2 * u);
        B.set(tip.x, tip.y - 0.55, tip.z);
        o.position.lerpVectors(C.set(this.spot.x, level, this.spot.z), B, e);
        o.position.y += Math.sin(u * Math.PI) * 0.9;
        o.rotation.set(0, this.t * (u < 1 ? 9 : 0.6), u < 1 ? 0 : Math.sin(this.t * 14) * 0.25 * Math.exp(-(this.t - 0.75) * 1.6));
        f.copy(o.position);
        slack = 0;
        if (this.mode === 'land' && u >= 1) { this.mode = 'show'; this.onNotice(this.catchText); }
      }
      if (this.t > 3.1) { if (o) { this.group.remove(o); this.catchObj = null; } this.cast(); }
    }
    // the line: from the rod's tip to the float, hanging slack unless something pulls on it
    const pos = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < 16; i++) {
      const u = i / 15;
      pos.setXYZ(i, tip.x + (f.x - tip.x) * u, tip.y + (f.y - tip.y) * u - Math.sin(u * Math.PI) * slack * Math.min(1, tip.distanceTo(f) / 4), tip.z + (f.z - tip.z) * u);
    }
    pos.needsUpdate = true;
    const ring = this.ring, m = ring.material as THREE.MeshBasicMaterial;
    if (m.opacity > 0.004) { m.opacity *= Math.exp(-dt * 2.4); ring.scale.multiplyScalar(1 + dt * 1.9); ring.position.set(this.spot.x, level + 0.03, this.spot.z); } else ring.visible = false;
  }

  // ---------------------------------------------------------------- steps
  private start(x: number, level: number, z: number, depth: number, time: number): void {
    const p = this.player, c = p.character;
    void time;
    this.spot.set(x, level, z);
    this.sea = level < 0.9; this.far = depth > 2.2;
    p.startPose('idle', { yaw: Math.atan2(x - p.pos.x, z - p.pos.z) });
    c.attach(this.rod, 'handR');
    // bones carry the scale of the rig: keep the rod at its real size. It runs through the fist (the hand's own Z),
    // tipped up and a little outwards
    const s = new THREE.Vector3(1, 1, 1);
    this.rod.parent?.getWorldScale(s);
    const k = 1 / (s.x || 1);
    this.rod.scale.setScalar(k);
    this.rod.position.set(-0.03 * k, 0.085 * k, 0);
    this.rod.rotation.set(ROD_TURN[0], ROD_TURN[1], ROD_TURN[2]);
    this.group.visible = true;
    this.cast();
  }

  private cast(): void {
    this.mode = 'cast'; this.t = 0;
    this.player.character.playOnce('throw');
    this.onSound('whoosh', 0.35, 1.3);
  }

  /** E while the float is under: the fish is on. */
  private strike(): void {
    if (this.mode !== 'bite') return;
    const c = this.player.character;
    this.mode = 'land'; this.t = 0;
    this.onSound('splash_mid', 0.6, 1.1);
    this.ripple(1);
    if (Math.random() < 0.1) {
      const what = JUNK[Math.floor(Math.random() * JUNK.length)];
      const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), new THREE.MeshStandardMaterial({ color: what.includes('海草') ? 0x3d6b3a : 0x5a4a3c, roughness: 0.95, flatShading: true }));
      lump.scale.set(1, 1.5, 0.8); lump.castShadow = true;
      this.catchObj = lump;
      this.catchText = `钓上来${what}，哭笑不得`;
    } else {
      const pool = (this.sea ? SEA : FRESH).filter((k) => !k.deep || this.far);
      let r = Math.random() * pool.reduce((s, k) => s + k.odds, 0), kind = pool[0];
      for (const k of pool) { r -= k.odds; if (r <= 0) { kind = k; break; } }
      const cm = Math.round(kind.min + (kind.max - kind.min) * Math.random() ** 1.6);
      const record = cm > (this.best[kind.name] ?? 0);
      const first = this.best[kind.name] === undefined;
      this.best[kind.name] = Math.max(cm, this.best[kind.name] ?? 0);
      this.count++;
      this.catchObj = fishModel(kind, cm);
      this.catchText = `钓到一条${kind.name} · ${cm} 厘米${first ? ' · 第一次钓到' : record ? ' · 新纪录' : ''} · 一共 ${this.count} 条`;
      this.onSound('chime', 0.5, 1);
      if (cm >= 45) c.playOnce('cheer');
    }
    this.group.add(this.catchObj);
    this.catchObj.position.copy(this.spot);
  }

  private ripple(strength: number): void {
    const m = this.ring.material as THREE.MeshBasicMaterial;
    m.opacity = 0.55 * strength; this.ring.scale.setScalar(0.12); this.ring.visible = true;
  }

  private stop(): void {
    this.player.character.detach(this.rod);
    if (this.catchObj) { this.group.remove(this.catchObj); this.catchObj = null; }
    this.group.visible = false;
    this.mode = 'off';
  }
}

/** How the rod sits in the right hand (see `start`). */
export const ROD_TURN: [number, number, number] = [Math.PI / 2 - 0.75, 0, 0.12];

const pickOne = (a: string[]) => a[Math.floor(Math.random() * a.length)];
