import * as THREE from 'three';

export type Anim = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'swim' | 'tread';

interface Pose {
  hipsY: number; hipsPitch: number; hipsRoll: number;
  spine: number; spineTwist: number; head: number; headYaw: number;
  armL: [number, number, number]; armR: [number, number, number]; // shoulder pitch, shoulder roll(out), elbow
  legL: [number, number]; legR: [number, number];                 // hip pitch, knee
}
const zeroPose = (): Pose => ({ hipsY: 0, hipsPitch: 0, hipsRoll: 0, spine: 0, spineTwist: 0, head: 0, headYaw: 0, armL: [0, 0.12, 0.15], armR: [0, 0.12, 0.15], legL: [0, 0], legR: [0, 0] });

const SKIN = 0xf2c29b, SHIRT = 0x3fb5b0, SHORTS = 0xf0705a, HAIR = 0x4a2f22, STRAW = 0xe7c873, BAND = 0xd9503f, SANDAL = 0x8a5a3a;

/** A small cartoon islander built from primitives and animated procedurally (no external assets). */
export class Character {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private spine = new THREE.Group();
  private head = new THREE.Group();
  private arms: { shoulder: THREE.Group; elbow: THREE.Group }[] = [];
  private legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private pose = zeroPose();
  private target = zeroPose();
  private phase = 0;
  private idleT = 0;
  private blink = 0;
  private eyes: THREE.Mesh[] = [];
  readonly height = 1.52;

  constructor() {
    const mat = (c: number, rough = 0.75) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0 });
    const skin = mat(SKIN, 0.6), shirt = mat(SHIRT, 0.85), shorts = mat(SHORTS, 0.85), hair = mat(HAIR, 0.7), straw = mat(STRAW, 0.9);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 14);

    this.root.add(this.hips);
    this.hips.position.y = 0.62;
    // pelvis / shorts
    add(this.hips, new THREE.SphereGeometry(0.2, 18, 12), shorts, 0, 0, 0).scale.set(1.05, 0.8, 0.9);
    // torso
    this.hips.add(this.spine);
    this.spine.position.y = 0.06;
    const torso = add(this.spine, capsule(0.19, 0.2), shirt, 0, 0.21, 0);
    torso.scale.set(1.0, 1.0, 0.82);
    add(this.spine, new THREE.CylinderGeometry(0.2, 0.215, 0.07, 18), shirt, 0, 0.03, 0).scale.set(1, 1, 0.84);  // shirt hem
    add(this.spine, new THREE.CylinderGeometry(0.065, 0.075, 0.08, 12), skin, 0, 0.44, 0);                       // neck
    // head
    this.spine.add(this.head);
    this.head.position.y = 0.5;
    add(this.head, new THREE.SphereGeometry(0.215, 24, 18), skin, 0, 0.16, 0).scale.set(1, 0.96, 0.95);
    const hairCap = add(this.head, new THREE.SphereGeometry(0.225, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.175, -0.012);
    hairCap.rotation.x = -0.28;
    add(this.head, new THREE.SphereGeometry(0.1, 12, 10), hair, 0, 0.1, -0.2).scale.set(1.5, 1.2, 0.7);     // hair bun at the back
    for (const s of [-1, 1]) {
      const eye = add(this.head, new THREE.SphereGeometry(0.026, 10, 8), mat(0x2a1c18, 0.3), 0.075 * s, 0.17, 0.192);
      eye.scale.set(1, 1.35, 0.6); eye.castShadow = false;
      this.eyes.push(eye);
      const glint = add(this.head, new THREE.SphereGeometry(0.008, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.082 * s, 0.182, 0.208);
      glint.castShadow = false;
      const cheek = add(this.head, new THREE.CircleGeometry(0.034, 12), new THREE.MeshStandardMaterial({ color: 0xf59a8a, roughness: 1, transparent: true, opacity: 0.55 }), 0.125 * s, 0.105, 0.172);
      cheek.rotation.y = 0.55 * s; cheek.castShadow = false;
      add(this.head, new THREE.SphereGeometry(0.035, 8, 8), skin, 0.21 * s, 0.15, 0.0).scale.set(0.5, 1, 0.8);      // ears
    }
    const mouth = add(this.head, new THREE.TorusGeometry(0.03, 0.007, 6, 12, Math.PI), mat(0x8a3a32, 0.5), 0, 0.105, 0.2);
    mouth.rotation.set(0.15, 0, Math.PI); mouth.castShadow = false;
    // straw hat
    const hat = new THREE.Group();
    hat.position.set(0, 0.3, -0.01); hat.rotation.x = -0.16;
    this.head.add(hat);
    const brim = add(hat, new THREE.CylinderGeometry(0.4, 0.42, 0.018, 28), straw, 0, 0, 0);
    brim.scale.set(1, 1, 1);
    add(hat, new THREE.SphereGeometry(0.2, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), straw, 0, 0.0, 0).scale.set(1, 0.72, 1);
    add(hat, new THREE.CylinderGeometry(0.202, 0.204, 0.045, 20), mat(BAND, 0.8), 0, 0.03, 0);

    // arms
    for (const s of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(0.225 * s, 0.37, 0);
      this.spine.add(shoulder);
      add(shoulder, new THREE.SphereGeometry(0.078, 12, 10), shirt, 0, 0, 0);                      // sleeve cap
      add(shoulder, capsule(0.062, 0.12), shirt, 0, -0.08, 0);                                     // short sleeve
      add(shoulder, capsule(0.052, 0.14), skin, 0, -0.15, 0);                                      // upper arm
      const elbow = new THREE.Group();
      elbow.position.y = -0.25;
      shoulder.add(elbow);
      add(elbow, capsule(0.047, 0.15), skin, 0, -0.1, 0);
      add(elbow, new THREE.SphereGeometry(0.058, 10, 8), skin, 0, -0.23, 0).scale.set(0.9, 1.05, 0.8);  // hand
      this.arms.push({ shoulder, elbow });
    }
    // legs
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.1 * s, -0.04, 0);
      this.hips.add(hip);
      add(hip, capsule(0.085, 0.12), shorts, 0, -0.1, 0);                                         // shorts leg
      add(hip, capsule(0.068, 0.12), skin, 0, -0.2, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.29;
      hip.add(knee);
      add(knee, capsule(0.06, 0.17), skin, 0, -0.13, 0);
      const foot = add(knee, new THREE.SphereGeometry(0.07, 12, 8), skin, 0, -0.285, 0.035);
      foot.scale.set(0.85, 0.5, 1.5);
      add(knee, new THREE.BoxGeometry(0.115, 0.022, 0.21), mat(SANDAL, 0.9), 0, -0.322, 0.035);     // sandal sole
      add(knee, new THREE.BoxGeometry(0.12, 0.02, 0.03), mat(BAND, 0.8), 0, -0.29, 0.07);          // strap
      this.legs.push({ hip, knee });
    }
  }

  /**
   * @param speed horizontal speed in m/s (drives the gait)
   * @param vy vertical speed (for jump/fall poses)
   */
  update(dt: number, anim: Anim, speed: number, vy: number, time: number): void {
    const t = this.target;
    Object.assign(t, zeroPose());
    this.idleT += dt;
    const breathe = Math.sin(this.idleT * 1.6);
    if (anim === 'idle') {
      t.spine = 0.02 + breathe * 0.015; t.hipsY = breathe * 0.004;
      t.armL = [0.03 + breathe * 0.02, 0.1 + breathe * 0.012, 0.18]; t.armR = [0.03 - breathe * 0.02, 0.1 + breathe * 0.012, 0.18];
      t.headYaw = Math.sin(this.idleT * 0.37) * 0.35 * Math.max(0, Math.sin(this.idleT * 0.11)); t.head = Math.sin(this.idleT * 0.5) * 0.04;
      t.hipsRoll = Math.sin(this.idleT * 0.45) * 0.02;
    } else if (anim === 'walk' || anim === 'run') {
      const run = THREE.MathUtils.clamp((speed - 2.6) / 3.2, 0, 1);
      const stride = THREE.MathUtils.lerp(0.72, 1.25, run);              // metres per step
      this.phase += (speed * dt * Math.PI) / stride;
      const p = this.phase, s = Math.sin(p), c = Math.cos(p);
      const amp = THREE.MathUtils.lerp(0.5, 0.95, run);
      const kneeAmp = THREE.MathUtils.lerp(0.75, 1.55, run);
      t.legL = [s * amp, Math.max(0, -c) * kneeAmp * (0.55 + 0.45 * Math.max(0, s)) + 0.08];
      t.legR = [-s * amp, Math.max(0, c) * kneeAmp * (0.55 + 0.45 * Math.max(0, -s)) + 0.08];
      const armAmp = THREE.MathUtils.lerp(0.42, 0.95, run), elbow = THREE.MathUtils.lerp(0.3, 1.45, run);
      t.armL = [s * armAmp, 0.1, elbow + Math.max(0, s) * 0.3];
      t.armR = [-s * armAmp, 0.1, elbow + Math.max(0, -s) * 0.3];
      t.hipsY = Math.abs(c) * THREE.MathUtils.lerp(0.025, 0.07, run) - 0.02;
      t.hipsPitch = THREE.MathUtils.lerp(0.04, 0.2, run);
      t.spine = THREE.MathUtils.lerp(0.02, 0.08, run); t.spineTwist = s * THREE.MathUtils.lerp(0.08, 0.18, run);
      t.hipsRoll = s * 0.035; t.head = -THREE.MathUtils.lerp(0.02, 0.14, run);
    } else if (anim === 'jump' || anim === 'fall') {
      const up = THREE.MathUtils.clamp(vy / 6, -1, 1);
      t.legL = [0.55 + up * 0.25, 0.9 - up * 0.3]; t.legR = [-0.1 + up * 0.2, 0.55 - up * 0.2];
      t.armL = [-0.6 - up * 0.9, 0.5, 0.5]; t.armR = [-0.4 - up * 0.9, 0.55, 0.5];
      t.spine = -0.06 + up * 0.06; t.hipsPitch = 0.05; t.head = -0.1 * up;
    } else if (anim === 'swim') {
      this.phase += dt * (2.6 + speed * 0.9);
      const p = this.phase, s = Math.sin(p), c = Math.cos(p);
      t.hipsPitch = 1.28; t.hipsY = -0.02 + Math.sin(p * 2) * 0.015;
      t.spine = -0.12; t.head = -0.95;                                 // keep the face out of the water
      // front crawl: arms windmill alternately, flutter kick
      t.armL = [-1.7 + s * 1.5, 0.25 + Math.max(0, c) * 0.25, 0.35 + Math.max(0, -c) * 0.9];
      t.armR = [-1.7 - s * 1.5, 0.25 + Math.max(0, -c) * 0.25, 0.35 + Math.max(0, c) * 0.9];
      const k = Math.sin(p * 2.6);
      t.legL = [0.1 + k * 0.32, 0.2 + Math.max(0, k) * 0.35]; t.legR = [0.1 - k * 0.32, 0.2 + Math.max(0, -k) * 0.35];
      t.hipsRoll = s * 0.16; t.spineTwist = -s * 0.12;
    } else if (anim === 'tread') {
      const p = time * 3.2, s = Math.sin(p), c = Math.cos(p);
      t.hipsPitch = 0.12; t.hipsY = Math.sin(time * 2.1) * 0.02;
      t.armL = [-0.5 + c * 0.2, 1.05 + s * 0.3, 0.6 + s * 0.25]; t.armR = [-0.5 - c * 0.2, 1.05 - s * 0.3, 0.6 - s * 0.25];
      t.legL = [0.35 + s * 0.4, 0.7 - s * 0.35]; t.legR = [0.35 - s * 0.4, 0.7 + s * 0.35];
      t.head = -0.12;
    }

    // critically damped blend towards the target pose
    const k = 1 - Math.exp(-dt * (anim === 'swim' || anim === 'tread' ? 9 : 14));
    const P = this.pose;
    const L = (a: number, b: number) => a + (b - a) * k;
    P.hipsY = L(P.hipsY, t.hipsY); P.hipsPitch = L(P.hipsPitch, t.hipsPitch); P.hipsRoll = L(P.hipsRoll, t.hipsRoll);
    P.spine = L(P.spine, t.spine); P.spineTwist = L(P.spineTwist, t.spineTwist); P.head = L(P.head, t.head); P.headYaw = L(P.headYaw, t.headYaw);
    for (let i = 0; i < 3; i++) { P.armL[i] = L(P.armL[i], t.armL[i]); P.armR[i] = L(P.armR[i], t.armR[i]); }
    for (let i = 0; i < 2; i++) { P.legL[i] = L(P.legL[i], t.legL[i]); P.legR[i] = L(P.legR[i], t.legR[i]); }

    this.hips.position.y = 0.62 + P.hipsY;
    this.hips.rotation.set(P.hipsPitch, 0, P.hipsRoll);
    this.spine.rotation.set(P.spine, P.spineTwist, -P.hipsRoll * 0.6);
    this.head.rotation.set(P.head, P.headYaw - P.spineTwist * 0.7, 0);
    const arm = (i: number, a: [number, number, number], side: number) => {
      this.arms[i].shoulder.rotation.set(a[0], 0, a[1] * side);
      this.arms[i].elbow.rotation.set(-a[2], 0, 0);
    };
    arm(0, P.armL, -1); arm(1, P.armR, 1);
    const leg = (i: number, l: [number, number]) => { this.legs[i].hip.rotation.x = -l[0]; this.legs[i].knee.rotation.x = l[1]; };
    leg(0, P.legL); leg(1, P.legR);

    // blink
    this.blink -= dt;
    const closed = this.blink < 0.09;
    if (this.blink < 0) this.blink = 2 + Math.random() * 3.5;
    for (const e of this.eyes) e.scale.y = closed ? 0.15 : 1.35;
  }
}
