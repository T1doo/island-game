import * as THREE from 'three';
import { BALL, GH, GW, GZ, PX } from './pitch';

export interface Target { group: THREE.Group; y: number; z: number; r: number; points: number; on: boolean; t: number; fall: number; vel: number }
/** Hanging places in the goal: up, across (-1..1), points. Corners are worth more. */
const PLACES: [number, number, number][] = [[1.78, -0.78, 50], [1.78, 0.78, 50], [0.5, -0.76, 30], [0.5, 0.76, 30], [1.62, 0, 30], [1.0, -0.36, 10], [1.0, 0.36, 10], [0.55, 0, 10]];
const COLOR: Record<number, [string, string]> = { 10: ['#2aa7b8', '#eafcff'], 30: ['#f2a53a', '#fff7e2'], 50: ['#ee5f4b', '#fff1ec'] };

function face(points: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!, [ring, pale] = COLOR[points];
  for (const [r, fill] of [[128, '#fffdf6'], [118, ring], [92, pale], [66, ring], [44, '#fffdf6']] as const) { g.fillStyle = fill; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); }
  g.fillStyle = '#17323d'; g.font = "800 50px 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(points), 128, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Round target boards on cords in the mouth of the west goal. Three hang at a time; a hit one swings up and another comes down. */
export class Targets {
  readonly group = new THREE.Group();
  readonly list: Target[] = [];
  active = false;
  private x = -(PX - 0.02);

  constructor() {
    const faces = new Map<number, THREE.Material[]>();
    const rim = new THREE.MeshStandardMaterial({ color: 0xf6f1e7, roughness: 0.6 }), cordMat = new THREE.MeshStandardMaterial({ color: 0x4a4a52, roughness: 0.8 });
    for (const [y, u, points] of PLACES) {
      const r = points === 50 ? 0.25 : points === 30 ? 0.29 : 0.33;
      let mats = faces.get(points);
      if (!mats) { const m = new THREE.MeshStandardMaterial({ map: face(points), roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.28 }); m.emissiveMap = m.map; mats = [rim, m, rim]; faces.set(points, mats); }
      const g = new THREE.Group(), top = GH - y;                                   // hangs from the crossbar: the group turns about it
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.035, 40), mats);
      disc.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ'); disc.rotation.set(Math.PI / 2, 0, -Math.PI / 2, 'XYZ');
      disc.position.y = -top;
      g.add(disc);
      for (const s of [-1, 1]) { const len = Math.max(0.02, top - r * 0.75), cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, len, 6), cordMat); cord.position.set(0, -len / 2, s * r * 0.62); g.add(cord); }
      const z = GZ + u * (GW / 2 - 0.36);
      g.position.set(this.x, GH, z);
      g.scale.setScalar(0.001);
      this.group.add(g);
      this.list.push({ group: g, y, z, r, points, on: false, t: 0, fall: 0, vel: 0 });
    }
  }

  start(): void { this.active = true; for (const t of this.list) t.on = false; for (let i = 0; i < 3; i++) this.next(); }
  stop(): void { this.active = false; for (const t of this.list) t.on = false; }

  private next(skip?: Target): void {
    const up = this.list.filter((t) => t.on), z = (t: Target) => up.every((o) => Math.hypot(o.z - t.z, o.y - t.y) > o.r + t.r + 0.06);
    const free = this.list.filter((t) => !t.on && t !== skip && z(t));
    if (free.length) { const t = free[Math.floor(Math.random() * free.length)]; t.on = true; t.vel = 0; t.fall = 0; }
  }

  /** The ball moved from `a` to `b`: which target did it go through? */
  hit(a: THREE.Vector3, b: THREE.Vector3): Target | null {
    if (!this.active || !(a.x > this.x && b.x <= this.x + BALL)) return null;
    const k = THREE.MathUtils.clamp((a.x - this.x - BALL) / Math.max(1e-4, a.x - b.x), 0, 1), y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k;
    for (const t of this.list) if (t.on && t.t > 0.6 && Math.hypot(y - t.y, z - t.z) < t.r + BALL * 0.7) {
      t.on = false; t.vel = 11;
      this.next(t);
      return t;
    }
    return null;
  }

  update(dt: number, time: number): void {
    for (const t of this.list) {
      const want = t.on ? 1 : 0;
      if (t.t === want && !t.on && !t.vel) continue;
      // a hit board swings back into the goal first, then goes up
      if (!t.on && t.vel > 0) { t.fall = Math.min(1.35, t.fall + t.vel * dt); t.vel = Math.max(0, t.vel - 26 * dt); }
      else t.t = THREE.MathUtils.clamp(t.t + Math.sign(want - t.t) * dt * 4, 0, 1);
      const e = t.t < 1 && t.on ? 1 + 2.2 * (t.t - 1) ** 3 + 1.2 * (t.t - 1) ** 2 : t.t;
      t.group.scale.setScalar(Math.max(0.001, e));
      t.group.rotation.z = -t.fall + (t.on ? Math.sin(time * 1.7 + t.z * 3) * 0.03 : 0);
    }
  }
}
