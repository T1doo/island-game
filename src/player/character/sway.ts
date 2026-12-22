import * as THREE from 'three';
import { Skirt } from './skirt';

/**
 * Loose things that lag behind the body: the skirt and long hair. A damped spring says how far the free end has travelled to the left,
 * forwards and outwards (metres). Hair follows through three morph targets; a skirt has to mind the legs, see skirt.ts.
 */
const SOFT: Record<string, { bone: string; hair: boolean }> = {
  Bottom_Skirt: { bone: 'pelvis', hair: false }, Dress_Skirt: { bone: 'pelvis', hair: false }, Hair_Pony: { bone: 'Head', hair: true }, Hair_Pony_Hat: { bone: 'Head', hair: true }, Hair_Long: { bone: 'Head', hair: true }, Hair_Long_Hat: { bone: 'Head', hair: true },
};

const meshesOf = (model: THREE.Object3D, name: string): THREE.Mesh[] => { const out: THREE.Mesh[] = []; model.getObjectByName(name)?.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; };

/** Work out the targets once per body, on the geometries every copy of it shares. */
export function addSwayShapes(model: THREE.Object3D): void {
  for (const [name, s] of Object.entries(SOFT)) {
    const parts = meshesOf(model, name), box = new THREE.Box3();
    for (const m of parts) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox!); }
    if (!s.hair || !parts.length || parts[0].geometry.morphAttributes.position) continue;
    // hair is free from the ears down
    const y0 = box.min.y + (box.max.y - box.min.y) * 0.55, len = y0 - box.min.y, mid = box.getCenter(new THREE.Vector3());
    for (const m of parts) {
      const p = m.geometry.getAttribute('position'), loose = m.geometry.getAttribute('_free') as THREE.BufferAttribute | undefined, side = new Float32Array(p.count * 3), fwd = new Float32Array(p.count * 3), wide = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        // (a pony tail says itself how far down it a point is, and swings wider)
        const w = loose ? 1.7 * loose.getX(i) ** 1.4 : THREE.MathUtils.clamp((y0 - p.getY(i)) / len, 0, 1) ** 1.5, dx = p.getX(i) - mid.x, dz = p.getZ(i) - mid.z, r = Math.hypot(dx, dz) || 1;
        side[i * 3] = w; fwd[i * 3 + 2] = w;
        wide[i * 3] = (dx / r) * w; wide[i * 3 + 2] = (dz / r) * w; wide[i * 3 + 1] = 0.55 * w;
      }
      m.geometry.morphAttributes.position = [side, fwd, wide].map((a) => new THREE.BufferAttribute(a, 3));
      m.geometry.morphTargetsRelative = true;
    }
  }
}

const G = new THREE.Vector3(), Q = new THREE.Quaternion(), L = new THREE.Vector3();

interface Strand { part: THREE.Object3D; meshes: THREE.Mesh[]; bone: THREE.Object3D; rest: THREE.Quaternion; hair: boolean; skirt?: Skirt; x: THREE.Vector3; v: THREE.Vector3 }

export class Sway {
  private strands: Strand[] = [];
  private pos = new THREE.Vector3(NaN, 0, 0); private vel = new THREE.Vector3(); private acc = new THREE.Vector3();

  /** `model` stands in its rest pose. */
  constructor(model: THREE.Object3D) {
    model.updateMatrixWorld(true);
    for (const [name, s] of Object.entries(SOFT)) {
      const part = model.getObjectByName(name), meshes = meshesOf(model, name), bone = model.getObjectByName(s.bone);
      if (!part || !bone || !meshes.length) continue;
      let skirt: Skirt | undefined;
      if (s.hair) for (const m of meshes) m.updateMorphTargets(); else skirt = new Skirt(meshes as THREE.SkinnedMesh[], model.getObjectByName('Body') as THREE.SkinnedMesh);
      this.strands.push({ part, meshes, bone, skirt, hair: s.hair, rest: bone.getWorldQuaternion(new THREE.Quaternion()).invert(), x: new THREE.Vector3(), v: new THREE.Vector3() });
    }
  }

  /** After the bones are in place. `turn`: how fast the character turns (rad/s); `gait`: its step cycle 0..1 or NaN; `water`: it swims. */
  update(dt: number, root: THREE.Object3D, turn: number, gait: number, water: boolean): void {
    if (dt <= 0 || !this.strands.some((s) => s.part.visible)) { this.pos.x = NaN; return; }
    root.getWorldPosition(L);
    if (isNaN(this.pos.x) || L.distanceToSquared(this.pos) > 4) { this.pos.copy(L); this.vel.set(0, 0, 0); }
    // speed and its change, evened out: the controller moves in steps
    const k = 1 - Math.exp(-dt * 14);
    G.copy(L).sub(this.pos).divideScalar(dt).sub(this.vel).multiplyScalar(k);
    this.pos.copy(L); this.vel.add(G); this.acc.lerp(G.divideScalar(dt), k);
    for (const s of this.strands) {
      if (!s.part.visible) continue;
      // the frame the shapes were made in, as the bone carries it now
      s.bone.updateWorldMatrix(true, false);
      s.bone.getWorldQuaternion(Q).multiply(s.rest).invert();
      const down = L.set(0, -1, 0).applyQuaternion(Q), gx = down.x, gz = down.z, up = 1 + down.y;
      const v = L.copy(this.vel).applyQuaternion(Q), drag = water ? 0.03 : s.hair ? 0.013 : 0.008;
      const vx = v.x, vy = v.y, vz = v.z, a = G.copy(this.acc).applyQuaternion(Q), step = isNaN(gait) ? 0 : Math.sin(gait * Math.PI * 4) * Math.min(1, Math.hypot(vx, vz) / 5);
      const hang = s.hair ? 0.13 : 0.1, lim = s.hair ? 0.11 : 0.075;
      const tx = THREE.MathUtils.clamp(gx * hang - vx * drag - a.x * 0.0022 + (s.hair ? turn * 0.008 : 0), -lim, lim) * (s.hair ? 0.6 : 1);
      const tz = THREE.MathUtils.clamp(gz * hang - vz * drag - a.z * 0.0022, -lim, s.hair ? 0.012 : lim);
      const wide = THREE.MathUtils.clamp(Math.abs(turn) * (s.hair ? 0.004 : 0.009) - vy * (s.hair ? 0.012 : 0.011) + step * (s.hair ? 0.012 : 0.009) + up * 0.02, -0.012, s.hair ? 0.06 : 0.035);
      const w = water ? 4 : s.hair ? 13 : 15, zeta = 0.38;
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60);
        s.v.x += (w * w * (tx - s.x.x) - 2 * zeta * w * s.v.x) * h; s.v.y += (w * w * (tz - s.x.y) - 2 * zeta * w * s.v.y) * h; s.v.z += (w * w * (wide - s.x.z) - 2 * zeta * w * s.v.z) * h;
        s.x.addScaledVector(s.v, h);
      }
      if (s.hair) s.x.y = Math.min(s.x.y, 0.018);
      if (!s.hair) { for (const b of ['thigh_l', 'thigh_r']) s.bone.getObjectByName(b)?.updateWorldMatrix(false, false); s.skirt?.update(s.x.x, s.x.y, s.x.z); continue; }
      for (const m of s.meshes) { const i = m.morphTargetInfluences!; i[0] = s.x.x; i[1] = s.x.y; i[2] = s.x.z; }
    }
  }

  dispose(): void { for (const s of this.strands) s.skirt?.dispose(); }
}
