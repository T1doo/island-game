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

  constructor(readonly camera: THREE.PerspectiveCamera, private world: World) {}

  snap(): void { this.initialised = false; }

  update(dt: number, input: Input | null, focus: THREE.Vector3, eyeHeight: number, diving: boolean, time: number): void {
    if (input) {
      this.yaw -= input.lookX * 0.0026;
      this.pitch = THREE.MathUtils.clamp(this.pitch + input.lookY * 0.0022, -0.5, 1.35);
      this.dist = THREE.MathUtils.clamp(this.dist * (1 + input.wheel * 0.12), 2.2, 16);
    }
    const tx = focus.x, ty = focus.y + eyeHeight, tz = focus.z;
    if (!this.initialised) { this.target.set(tx, ty, tz); this.curDist = this.dist; this.initialised = true; }
    const k = 1 - Math.exp(-dt * 12);
    this.target.x += (tx - this.target.x) * k; this.target.z += (tz - this.target.z) * k;
    this.target.y += (ty - this.target.y) * (1 - Math.exp(-dt * 8));

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = Math.sin(this.yaw) * cp, dy = sp, dz = Math.cos(this.yaw) * cp;
    // pull in when the boom would poke through the ground
    let allowed = this.dist;
    const STEPS = 12;
    for (let i = 1; i <= STEPS; i++) {
      const d = (this.dist * i) / STEPS;
      const x = this.target.x + dx * d, y = this.target.y + dy * d, z = this.target.z + dz * d;
      if (y < this.world.heightAt(x, z) + 0.35) { allowed = Math.max(0.9, d - this.dist / STEPS); break; }
    }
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
