import * as THREE from 'three';

/** Where the camera passes on its way in and what it looks at, as x, y, z; the last leg ends at the player's own view. */
const PASS = [[104, 25, 486], [66, 15, 392], [17, 9, 306], [14, 6.6, 256], [5, 4.8, 217], [2.6, 5.1, 207], [-6, 3.9, 202.6]].map((p) => new THREE.Vector3(...p));
const LOOK = [[4, 8, 214], [-6, 6, 208], [-16, 4, 203], [-19, 2.6, 206], [-17.5, 1.9, 211], [-17.5, 1.9, 214], [-19, 1.9, 222]].map((p) => new THREE.Vector3(...p));
const SECONDS = 9;

/**
 * The first seconds of a visit: the camera glides in from the open sea, past the islands and the ship, over the shallows
 * and round to the player's back. A key, a click, a finger or the wheel ends it at once, and nothing else waits for it:
 * the player can be moved all the while.
 */
export class Arrival {
  private t = -1;                 // seconds under way; below zero: not on
  /** 0..1: held at this point of the way, for the pictures drawn before it begins (Game.rehearse); below zero: not. */
  still = -1;
  private landed: () => void = () => {};
  private over = 0;               // 1 → 0 while it gives way to the player's view after an interruption
  private readonly path: THREE.CatmullRomCurve3;
  private readonly aim: THREE.CatmullRomCurve3;
  private readonly at = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly to = new THREE.Vector3();

  constructor() {
    this.path = new THREE.CatmullRomCurve3(PASS, false, 'centripetal');
    this.aim = new THREE.CatmullRomCurve3(LOOK, false, 'centripetal');
  }

  get on(): boolean { return this.t >= 0; }

  get wanted(): boolean { return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; }

  /** `landed` is called once, when it is over or has been cut short. */
  play(landed: () => void = () => {}): void {
    this.t = 0; this.over = 0; this.landed = landed;
    document.body.classList.add('arriving');
  }

  private readonly skip = (): void => { if (this.t > 0 && !this.over) this.over = 1; };

  /** No flight after all: the player looks through their own eyes now. */
  cut(): void { if (this.t >= 0) this.end(); }

  private end(): void {
    this.t = -1;
    document.body.classList.remove('arriving');
    for (const e of ['keydown', 'pointerdown', 'touchstart', 'wheel']) window.removeEventListener(e, this.skip, true);
    this.landed();
  }

  /** After the player's camera has been set for this frame. `wait`: something else is open (the choice of a character), it begins afterwards. */
  update(dt: number, camera: THREE.PerspectiveCamera, wait: boolean): void {
    if (this.still >= 0) { this.place(this.still, 1, camera); return; }
    if (this.t < 0) return;
    if (wait) { if (this.t > 0) this.end(); return; }
    if (this.t === 0) for (const e of ['keydown', 'pointerdown', 'touchstart', 'wheel']) window.addEventListener(e, this.skip, { capture: true, passive: true });
    this.t += THREE.MathUtils.clamp(dt, 0, 0.05);
    if (this.over && (this.over -= dt / 0.45) <= 0) { this.end(); return; }
    const u = this.t / SECONDS;
    if (u >= 1) { this.end(); return; }
    this.place(u, this.over ? THREE.MathUtils.smoothstep(this.over, 0, 1) : 1, camera);
  }

  /** The camera at `u` (0..1) of the time; `share` is how far it is the flight's and not the player's. */
  private place(u: number, share: number, camera: THREE.PerspectiveCamera): void {
    // quick over the open sea, slower and slower towards the beach
    const e = 1 - (1 - u) ** 1.45, along = Math.min(1, e / 0.93), last = THREE.MathUtils.smootherstep(e, 0.84, 1);
    this.path.getPoint(along, this.at);
    this.aim.getPoint(along, this.to);
    this.m.lookAt(this.at, this.to, camera.up);
    this.q.setFromRotationMatrix(this.m);
    const mine = (1 - last) * share;
    camera.position.lerp(this.at, mine);
    camera.quaternion.slerp(this.q, mine);
    camera.updateMatrixWorld();
  }
}
