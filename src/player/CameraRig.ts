import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { World } from '../world/World';

/** No wall makes the boom shorter than this: from closer the player would fill the picture or not be in it at all. */
const ROOM = 1.8;
/** How far behind the player the lens stays at least when the ground pushes it in (looking up). */
const BACK = 1.15;
const NEAR = 0.2;
/** How far the lens may step aside, in metres, to stay in the room when a wall runs along the view. */
const ASIDE = [0.15, 0.3, 0.45, 0.6, 0.75];
/** Points of the body that should be seen, [sideways, up from the feet]: when most of them are hidden, the lens has to come closer. */
const SEEN = [0, 1.3, -0.2, 1.5, 0.2, 1.5, -0.2, 1.05, 0.2, 1.05, -0.2, 0.6, 0.2, 0.6];

/** Third-person orbit camera that avoids terrain and stays above the water unless the player dives. */
export class CameraRig {
  yaw = 0;
  pitch = 0.2;
  dist = 6.5;
  private curDist = 6.5;
  private target = new THREE.Vector3();
  private initialised = false;
  private lift = 0;
  /** How far the lens stands to the right of the boom's end (see `aside`). */
  private side = 0; private sideTo = 0; private sideWait = 0;
  /** Sliding along a passage, or just out of one and not yet clear of the mountain behind. */
  private inPassage = false;

  constructor(readonly camera: THREE.PerspectiveCamera, private world: World) {}

  snap(): void { this.initialised = false; }

  /** Makes the boom longer without touching the distance the player chose (vehicles are bigger than a person). */
  boom = 1;
  /** Mouse look multiplier and vertical inversion, set from the settings menu. */
  sensitivity = 1;
  /** True while the picture is drawn from the character's own eyes (FirstPerson.ts): `yaw` and `pitch` still say where they look. */
  inside = false;
  invertY = false;
  /** Extra obstacles for the boom (walls and ceilings of buildings): returns the free length along a ray, at most `max`. */
  clip: ((origin: THREE.Vector3, dir: THREE.Vector3, max: number) => number) | null = null;
  /** Free length along a ray before it meets anything built, furniture included, at most `max`. */
  sight: ((origin: THREE.Vector3, dir: THREE.Vector3, max: number) => number) | null = null;
  private dir = new THREE.Vector3(); private from = new THREE.Vector3();
  private hits: number[] = [];
  /** How far the camera currently is from the player. */
  get distance(): number { return this.camera.position.distanceTo(this.target); }
  /**
   * Where the picture begins, in metres before the lens. In a narrow place the lens stands behind the wall, and
   * everything up to the wall's inner face is left out of the picture, so that the player is always seen.
   */
  near = NEAR;

  /** With the lens at this point: how far from the body half of it gets hidden, Infinity when more than half is in plain view. */
  private hidden(feet: number, x: number, y: number, z: number): number {
    const t = this.target, o = this.from, h = this.hits, sx = Math.cos(this.yaw), sz = -Math.sin(this.yaw);
    h.length = 0;
    for (let k = 0; k < SEEN.length; k += 2) {
      o.set(t.x + sx * SEEN[k], feet + SEEN[k + 1], t.z + sz * SEEN[k]);
      const d = this.dir.set(x, y, z).sub(o), far = d.length();
      const free = far > 0.05 ? this.sight!(o, d.divideScalar(far), far) : far;
      h.push(free < far - 0.01 ? free : Infinity);
    }
    h.sort((a, b) => a - b);
    return h[SEEN.length / 4 | 0];
  }

  /**
   * How long the boom (unit vector dx, dy, dz) can be, at most `max`, with most of the body in plain view of the lens.
   * A post, a rail or a table hides only a part and does not count; a wall, a door jamb or a wardrobe does.
   */
  private open(feet: number, dx: number, dy: number, dz: number, max: number): number {
    const t = this.target;
    for (let round = 0; round < 3; round++) {
      const cut = this.hidden(feet, t.x + dx * max, t.y + dy * max, t.z + dz * max);
      if (cut === Infinity) return max;
      max = Math.min(max, Math.max(ROOM, cut) - 0.01);
      if (cut <= ROOM) return cut;
    }
    return max;
  }

  /** The deck under the player moved: the camera goes along with it at once instead of trailing behind. */
  carry(dx: number, dy: number, dz: number, turn: number): void {
    this.target.x += dx; this.target.y += dy; this.target.z += dz;
    this.yaw += turn;
  }

  update(dt: number, input: Input | null, focus: THREE.Vector3, eyeHeight: number, diving: boolean, time: number): void {
    if (input) {
      this.yaw -= input.lookX * 0.0026 * this.sensitivity;
      this.pitch = THREE.MathUtils.clamp(this.pitch + input.lookY * 0.0022 * this.sensitivity * (this.invertY ? -1 : 1), -1.3, 1.35);
      this.dist = THREE.MathUtils.clamp(this.dist * (1 + input.wheel * 0.12), 2.2, 16);
    }
    const tx = focus.x, ty = focus.y + eyeHeight, tz = focus.z, reach = this.dist * this.boom;
    if (!this.initialised) { this.target.set(tx, ty, tz); this.curDist = reach; this.lift = 0; this.side = 0; this.inPassage = false; this.initialised = true; }
    const k = 1 - Math.exp(-dt * 12);
    this.target.x += (tx - this.target.x) * k; this.target.z += (tz - this.target.z) * k;
    this.target.y += (ty - this.target.y) * (1 - Math.exp(-dt * 8));

    const STEPS = 14;
    const blockedAt = (pitch: number): number => {
      const cpp = Math.cos(pitch), spp = Math.sin(pitch);
      for (let i = 1; i <= STEPS; i++) {
        const d = (reach * i) / STEPS;
        const x = this.target.x + Math.sin(this.yaw) * cpp * d, y = this.target.y + spp * d, z = this.target.z + Math.cos(this.yaw) * cpp * d;
        if (this.world.lensRoom(x, y, z) < 0.3) return d;
      }
      return -1;
    };
    // Camera above the player and a hill in the way: swing up over the hill.
    // Camera below the player (looking up at the sky or up a slope): slide in along the ground instead,
    // and keep the view direction, so the player can always look up.
    // In a cave, or with the boom still in the mouth behind the player: slide in along the passage, never up through the mountain.
    const cave = this.world.under;
    let passage = false;
    if (cave) for (let i = 0; i <= STEPS && !passage; i++) {
      const d = (reach * i) / STEPS, cpp = Math.cos(this.pitch) * d;
      const x = this.target.x + Math.sin(this.yaw) * cpp, y = this.target.y + Math.sin(this.pitch) * d, z = this.target.z + Math.cos(this.yaw) * cpp;
      if (i > 0 && this.world.lensRoom(x, y, z) < 0.3) break;
      passage = cave.airAt(x, y, z) > 0.3;
    }
    let wantPitch = this.pitch, hit = passage ? -1 : blockedAt(this.pitch);
    this.inPassage = passage || (this.inPassage && hit >= 0);
    if (this.inPassage) { passage = true; hit = -1; }
    if (hit >= 0 && this.pitch > 0.12) {
      for (let p = this.pitch + 0.08; p <= 1.3; p += 0.08) { if (blockedAt(p) < 0) { wantPitch = p; hit = -1; break; } }
      if (hit >= 0) { wantPitch = 1.3; hit = blockedAt(1.3); }
    }
    this.lift += (wantPitch - this.pitch - this.lift) * (1 - Math.exp(-dt * (wantPitch - this.pitch > this.lift ? 14 : 3)));
    const pitch = this.pitch + this.lift;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const dx = Math.sin(this.yaw) * cp, dy = sp, dz = Math.cos(this.yaw) * cp;
    const feet = this.target.y - eyeHeight;
    let allowed = hit >= 0 ? Math.max(0.3, hit - reach / STEPS) : reach;
    let walled = false;
    let rock = Infinity;                 // where the boom meets the rock itself: the lens never goes past it
    if (passage) {
      // the boom shortens little by little as rock comes near it, so that a bump in the wall never makes the picture jump
      let free = reach;
      for (let d = 0.2; d < free; d += 0.2) {
        const room = this.world.lensRoom(this.target.x + dx * d, this.target.y + dy * d, this.target.z + dz * d);
        if (room < 0.16) { rock = Math.max(0.25, d - 0.2); free = Math.min(free, rock); break; }
        if (room < 0.62) free = Math.min(free, d + (reach - d) * THREE.MathUtils.smoothstep(room, 0.26, 0.62));
      }
      if (free < allowed) allowed = Math.max(0.3, free - 0.1);
    }
    // indoors: stop a little short of whatever the boom would pass through, but never too close to see the player
    let free = allowed + 0.35;
    if (this.clip) free = this.clip(this.target, this.dir.set(dx, dy, dz), free);
    if (this.sight && !passage) free = this.open(feet, dx, dy, dz, free);
    if (free < allowed + 0.35) { allowed = Math.max(Math.min(allowed, ROOM), free - 0.35); walled = true; }
    if (passage && rock < ROOM) { allowed = Math.max(allowed, Math.min(ROOM, reach)); rock = ROOM; }
    // a wall between the lens and the player: in at once, or the picture passes through it on the way
    this.curDist += (allowed - this.curDist) * (allowed < this.curDist ? (walled ? 1 : 1 - Math.exp(-dt * (passage ? 12 : 18))) : 1 - Math.exp(-dt * 3.5));
    if (this.curDist > rock) this.curDist = rock;
    const c = this.camera.position;
    // pushed in by the ground: stay behind the player all the same; the ground lifts the lens below
    const back = passage ? 0 : Math.max(0, Math.min(BACK, cp * reach) - cp * this.curDist);
    c.set(this.target.x + dx * this.curDist + Math.sin(this.yaw) * back, this.target.y + dy * this.curDist, this.target.z + dz * this.curDist + Math.cos(this.yaw) * back);
    if (!walled || passage || this.curDist > ROOM + 0.05) { this.sideTo = 0; this.sideWait = 0; }
    else if ((this.sideWait -= dt) <= 0) { this.sideTo = this.aside(); this.sideWait = 0.1; }
    this.side += (this.sideTo - this.side) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.side) < 0.005) this.side = 0;
    c.x += Math.cos(this.yaw) * this.side; c.z -= Math.sin(this.yaw) * this.side;
    const inRock = passage && !!cave && cave.airAt(c.x, c.y, c.z) < 0.1;      // the ground and the water found there are those of the mountain above
    let g = this.world.lensFloor(c.x, c.y, c.z) + 0.3;
    if (passage && (inRock || g - c.y > 1)) g = -Infinity;      // that is the top of the mountain, not the ground under the lens
    if (walled && !passage && !diving) g = Math.max(g, feet + 0.2);           // behind a wall the floor goes on as it is here
    if (c.y < g) c.y = g;
    if (!diving && !inRock) {
      const wl = this.world.lensWater(c.x, c.y, c.z, time);
      if (c.y < wl + 0.28) c.y = wl + 0.28;
    }
    this.near = this.begin(feet, dx, dy, dz, passage);
    // look along the boom rather than at the player, so a shortened boom still looks where the mouse points
    // (and half round to the player when the lens has stepped aside)
    const turn = this.side / Math.max(1, this.curDist) / 2;
    this.camera.lookAt(c.x - dx - Math.cos(this.yaw) * turn, c.y - dy, c.z - dz + Math.sin(this.yaw) * turn);
  }

  /**
   * The boom ends behind a wall. When that wall faces the lens it does no harm: the picture begins at its inner face. But one that runs
   * along the view would split the picture, half room and half garden. This is how far to the right (or left, negative) the lens
   * has to go to be in the room again; 0 when it is there, or when no such place is near (a corner behind the player).
   */
  private aside(): number {
    const c = this.camera.position, rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw), first = this.sideTo < 0 ? -1 : 1;
    if (this.inRoom(c.x, c.y, c.z)) return 0;
    for (const a of ASIDE) for (const s of [a * first, -a * first]) if (this.inRoom(c.x + rx * s, c.y, c.z + rz * s)) return s;
    return 0;
  }

  /** Could the lens stand here with nothing between it and the player, and a hand's breadth to spare behind it? */
  private inRoom(x: number, y: number, z: number): boolean {
    const t = this.target, d = this.dir.set(x, y, z).sub(t), far = d.length() + 0.12;
    d.divideScalar(far - 0.12);
    return (!this.clip || this.clip(t, d, far) >= far) && (!this.sight || this.sight(t, d, far) >= far);
  }

  /** Is the lens behind a wall? Then begin the picture at the wall's inner face, measured along the view, or a little nearer to the player for walls at an angle. */
  private begin(feet: number, dx: number, dy: number, dz: number, passage: boolean): number {
    const t = this.target, d = this.dir.copy(this.camera.position).sub(t), far = d.length();
    if (far < 0.05) return NEAR;
    d.divideScalar(far);
    let free = far + 0.05;
    if (passage) { for (let s = 0.1; s < far; s += 0.1) if (this.world.lensRoom(t.x + d.x * s, t.y + d.y * s, t.z + d.z * s) < 0.06) { free = s - 0.1; break; } } else {
      if (this.clip) free = this.clip(t, d, free);
      if (this.sight && far < ROOM + 0.1) {
        const c = this.camera.position;
        free = Math.min(this.sight(t, d, free), this.hidden(feet, c.x, c.y, c.z));
        d.copy(c).sub(t).divideScalar(far);
      }
    }
    if (free >= far + 0.05) return NEAR;
    const along = d.x * dx + d.y * dy + d.z * dz;
    return THREE.MathUtils.clamp(Math.min((far - free) * along + 0.25, far * along - 0.5), NEAR, ROOM);
  }
}
