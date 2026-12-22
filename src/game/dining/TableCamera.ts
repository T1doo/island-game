import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { CameraRig } from '../../player/CameraRig';

/** Angles from the diner's own facing at which the lens may stand, best first (0 would be straight across the table). */
const ANGLES = [0.8, -0.8, 0.5, -0.5, 1.2, -1.2, 1.7, -1.7];
const PITCH = 0.42, DIST = 2.3;
/** Looking around by this much (radians) means the player wants the camera back. */
const NUDGE = 0.05;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * While a meal stands on the table the camera glides round to the diner's front, so that the dish, the bites and the
 * face are in the picture. It gives way as soon as the player looks around or zooms, and stays away for that meal.
 */
export class TableCamera {
  private goal: { yaw: number } | null = null;
  private before: { pitch: number; dist: number } | null = null;
  private meal = '';
  private moved = 0;
  private back = 0;
  private from = new THREE.Vector3();
  private dir = new THREE.Vector3();

  /** `meal` names the meal on the table in front of the seated player, null when there is none. */
  update(dt: number, input: Input | null, rig: CameraRig, meal: string | null, eye: THREE.Vector3, facing: number): void {
    if (!meal) {
      this.meal = '';
      if (this.goal) { this.goal = null; this.back = 1.2; }
    } else if (meal !== this.meal) {
      this.meal = meal;
      const yaw = this.choose(rig, eye, facing);
      if (yaw !== null) {
        if (!this.before) this.before = { pitch: rig.pitch, dist: rig.dist };
        this.goal = { yaw }; this.moved = 0; this.back = 0;
      }
    }
    if (input && (this.goal || this.back > 0)) {
      this.moved = this.moved * Math.exp(-dt * 2) + Math.abs(input.lookX * 0.0026) + Math.abs(input.lookY * 0.0022);
      if (this.moved > NUDGE || input.wheel) { this.goal = null; this.before = null; this.back = 0; }
    }
    if (this.goal) {
      const k = 1 - Math.exp(-dt * 2.6);
      rig.yaw += wrap(this.goal.yaw - rig.yaw) * k;
      rig.pitch += (PITCH - rig.pitch) * k;
      rig.dist += (DIST - rig.dist) * k;
    } else if (this.back > 0 && this.before) {          // the meal is over: out to where the lens was, the direction stays
      const k = 1 - Math.exp(-dt * 4);
      rig.pitch += (this.before.pitch - rig.pitch) * k;
      rig.dist += (this.before.dist - rig.dist) * k;
      this.back -= dt;
      if (this.back <= 0) this.before = null;
    }
  }

  /** Forget everything at once (the picture is drawn from the player's own eyes now). */
  reset(meal: string | null): void { this.goal = this.before = null; this.back = 0; this.meal = meal ?? ''; }

  /** The first angle with a free line to the lens; none when the diner is walled in. */
  private choose(rig: CameraRig, eye: THREE.Vector3, facing: number): number | null {
    const need = DIST + 0.3, c = Math.cos(PITCH), s = Math.sin(PITCH);
    for (const a of ANGLES) {
      const yaw = facing + a;
      let free = need;
      this.from.copy(eye); this.dir.set(Math.sin(yaw) * c, s, Math.cos(yaw) * c);
      if (rig.clip) free = Math.min(free, rig.clip(this.from, this.dir, need));
      if (rig.sight) free = Math.min(free, rig.sight(this.from, this.dir, need));
      if (free > need - 0.05) return yaw;
    }
    return null;
  }
}
