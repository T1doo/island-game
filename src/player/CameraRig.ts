import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { World } from '../world/World';

/** Third-person orbit camera that avoids terrain and stays above the water unless the player dives. */
export class CameraRig {
  yaw = 0;
  pitch = 0.2;
  dist = 6.5;
  private curDist = 6.5;
  private target = new THREE.Vector3();
  private initialised = false;
  private lift = 0;

  constructor(readonly camera: THREE.PerspectiveCamera, private world: World) {}

  snap(): void { this.initialised = false; }

  update(dt: number, input: Input | null, focus: THREE.Vector3, eyeHeight: number, diving: boolean, time: number): void {
    if (input) {
      this.yaw -= input.lookX * 0.0026;
      this.pitch = THREE.MathUtils.clamp(this.pitch + input.lookY * 0.0022, -0.5, 1.35);
      this.dist = THREE.MathUtils.clamp(this.dist * (1 + input.wheel * 0.12), 2.2, 16);
    }
    const tx = focus.x, ty = focus.y + eyeHeight, tz = focus.z;
    if (!this.initialised) { this.target.set(tx, ty, tz); this.curDist = this.dist; this.lift = 0; this.initialised = true; }
    const k = 1 - Math.exp(-dt * 12);
    this.target.x += (tx - this.target.x) * k; this.target.z += (tz - this.target.z) * k;
    this.target.y += (ty - this.target.y) * (1 - Math.exp(-dt * 8));

    // When the hill behind the player would block the boom, swing the camera up over it before
    // resorting to pulling in: find the lowest pitch at which the whole boom is clear.
    const STEPS = 12;
    const blockedAt = (pitch: number): number => {
      const cpp = Math.cos(pitch), spp = Math.sin(pitch);
      for (let i = 1; i <= STEPS; i++) {
        const d = (this.dist * i) / STEPS;
        const x = this.target.x + Math.sin(this.yaw) * cpp * d, y = this.target.y + spp * d, z = this.target.z + Math.cos(this.yaw) * cpp * d;
        if (y < this.world.heightAt(x, z) + 0.45) return d;
      }
      return -1;
    };
    let wantPitch = this.pitch, hit = blockedAt(this.pitch);
    if (hit >= 0) {
      for (let p = this.pitch + 0.08; p <= 1.3; p += 0.08) { if (blockedAt(p) < 0) { wantPitch = p; hit = -1; break; } }
      if (hit >= 0) { wantPitch = 1.3; hit = blockedAt(1.3); }
    }
    this.lift += (wantPitch - this.pitch - this.lift) * (1 - Math.exp(-dt * (wantPitch - this.pitch > this.lift ? 14 : 3)));
    const pitch = this.pitch + this.lift;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const dx = Math.sin(this.yaw) * cp, dy = sp, dz = Math.cos(this.yaw) * cp;
    const allowed = hit >= 0 ? Math.max(0.9, hit - this.dist / STEPS) : this.dist;
    this.curDist += (allowed - this.curDist) * (1 - Math.exp(-dt * (allowed < this.curDist ? 18 : 3.5)));
    const c = this.camera.position;
    c.set(this.target.x + dx * this.curDist, this.target.y + dy * this.curDist, this.target.z + dz * this.curDist);
    const g = this.world.heightAt(c.x, c.z) + 0.3;
    if (c.y < g) c.y = g;
    if (!diving) {
      const wl = this.world.waterAt(c.x, c.z, time);
      if (c.y < wl + 0.28) c.y = wl + 0.28;
    }
    this.camera.lookAt(this.target);
  }
}
