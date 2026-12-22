import * as THREE from 'three';
import type { Anim } from '../player/character/Animator';
import type { Player } from '../player/Player';
import { CUES } from '../player/Character';
import { NUT_R, PALM } from '../player/character/acts';
import type { World } from '../world/World';

/** juice: a young coconut with a straw from the bar; skewer: grilled fish on a stick from the market */
type Food = 'coconut' | 'banana' | 'juice' | 'skewer';
type Hand = 'handR' | 'handL';

const V = () => new THREE.Vector3();
const A = V(), B = V(), T = V(), FL = V(), FR = V(), M = new THREE.Matrix4();
const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
const ease = (t: number) => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const pickOne = (a: string[]) => a[Math.floor(Math.random() * a.length)];

/** A stretch of banana: rings between t0 and t1 along the fruit, over the angles a0..a1, optionally capped. */
function bananaPart(t0: number, t1: number, a0: number, a1: number, scale: number, capTop: boolean, capBottom: boolean, origin?: THREE.Vector3): THREE.BufferGeometry {
  const L = 0.21, R = 0.0195 * scale, rings = Math.max(2, Math.round((t1 - t0) * 16)), sides = Math.max(3, Math.round((a1 - a0) / (Math.PI * 2) * 12));
  const centre = (t: number, out: THREE.Vector3) => out.set(-0.02 * Math.sin(Math.PI * t), L * (t - 0.3), 0);
  const radius = (t: number) => R * (t < 0.08 ? 0.42 + 0.58 * (t / 0.08) : t > 0.86 ? Math.max(0.3, Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.15) ** 2))) : 1);
  const pos: number[] = [], idx: number[] = [], c = V();
  for (let i = 0; i <= rings; i++) {
    const t = t0 + (t1 - t0) * (i / rings), r = radius(t);
    centre(t, c);
    for (let j = 0; j <= sides; j++) { const a = a0 + (a1 - a0) * (j / sides); pos.push(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r); }
  }
  const row = sides + 1;
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const k = i * row + j; idx.push(k, k + row, k + 1, k + 1, k + row, k + row + 1); }
  const cap = (t: number, ring: number, up: boolean) => {
    centre(t, c); const k = pos.length / 3; pos.push(c.x, c.y, c.z);
    for (let j = 0; j < sides; j++) { const p = ring * row + j; if (up) idx.push(k, p + 1, p); else idx.push(k, p, p + 1); }
  };
  if (capTop) cap(t1, rings, true);
  if (capBottom) cap(t0, 0, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  if (origin) { centre(t0, c); const m = (a0 + a1) / 2, r = radius(t0); origin.set(c.x + Math.cos(m) * r, c.y, c.z + Math.sin(m) * r); g.translate(-origin.x, -origin.y, -origin.z); }
  g.computeVertexNormals();
  return g;
}

interface Banana { group: THREE.Group; strips: THREE.Object3D[]; flesh: THREE.Mesh[] }
interface Loose { obj: THREE.Object3D; vel: THREE.Vector3; spin: number; life: number }
interface Step { at: number; fn: () => void }
/** Something on its way into a hand: where it was in that hand's frame as it changed over, and where it belongs. */
interface Pass { obj: THREE.Object3D; t: number; p0: THREE.Vector3; q0: THREE.Quaternion; p1: THREE.Vector3; q1: THREE.Quaternion }

/**
 * Eating and drinking, played out step by step on the character's own clips: the banana is peeled strip by strip and
 * gets shorter with every bite, the coconut is knocked open on the ground, then tipped back and drunk, and what is left
 * over is thrown away. Whatever is in both hands is placed from the two palms every frame, so it never leaves them.
 * Just for the fun of it: there are no hunger stats.
 */
export class Snacks {
  onSay: (text: string) => void = () => {};
  onSound: (name: string, volume: number, rate: number) => void = () => {};
  private meal: { t: number; steps: Step[]; end: number } | null = null;
  private banana: Banana | null = null;
  private nut: THREE.Object3D | null = null;
  private cup: { group: THREE.Group; water: THREE.Mesh } | null = null;
  private lid: THREE.Object3D | null = null;
  private drink: THREE.Group | null = null;
  private skewer: { group: THREE.Group; bits: THREE.Object3D[] } | null = null;
  private loose: Loose[] = [];
  private pour: [number, number] | null = null;      // when the water starts and stops going down
  private peels: number[] = [];          // when each strip of peel starts to come down
  private both: THREE.Object3D | null = null;        // what lies between the two palms
  private brought = 0;                               // 0 to 1 while the hands come together around it
  private passing: Pass | null = null;

  constructor(private player: Player, private world: World, private scene: THREE.Object3D) {}

  get busy(): boolean { return !!this.meal; }

  /** Start a snack. Returns false when one is already under way. */
  eat(what: Food): boolean {
    if (this.meal) return false;
    const c = this.player.character, steps: Step[] = [];
    const len = (name: string) => c.duration(name) || CUES[name].length;
    const on = (at: number, fn: () => void) => steps.push({ at, fn });
    const sound = (at: number, name: string, volume: number, rate = 1) => on(at, () => this.onSound(name, volume, rate * (0.95 + Math.random() * 0.1)));
    // the clips run as the player's gesture one after another: each starts from its first frame as the one before ends
    const play = (at: number, name: string) => { const n = len(name); on(Math.max(0, at - 0.03), () => this.player.gesture(name as Anim, n + 0.2)); return at + n; };
    const say = (at: number, lines: string[]) => on(at, () => this.onSay(pickOne(lines)));
    const munch = (at: number, bit: () => void) => on(at, () => { bit(); this.onSound('munch', 0.8, 0.95 + Math.random() * 0.1); });
    let t = 0;
    this.peels = []; this.pour = null; this.passing = null;
    if (what === 'banana') {
      const b = this.bananaItem();
      b.strips.forEach((s) => { s.rotation.x = 0; (s.userData.curl as THREE.Object3D).rotation.x = 0; });
      b.flesh.forEach((f) => { f.visible = true; });
      // out of the pocket, peeled with three pulls, one strip each
      this.take(b.group, 'handL');
      const peel = CUES.peel.at;
      for (const at of [peel.pull1, peel.pull2, peel.pull3]) { this.peels.push(at); sound(at + 0.05, 'rustle', 0.3, 1.6); }
      t = play(0, 'peel');
      // three bites: each takes a piece off the top, then two chews
      ['bite', 'bite2', 'bite3'].forEach((name, i) => {
        const at = CUES.bite.at;
        munch(t + at.bite + 0.04, () => { b.flesh[b.flesh.length - 1 - i].visible = false; });
        sound(t + at.chew1, 'munch', 0.4, 1.1); sound(t + at.chew2, 'munch', 0.32, 1.18);
        t = play(t, name);
      });
      on(t + 0.1, () => this.pass(b.group, 'handR'));
      on(t + CUES.toss.at.release, () => { this.fling(b.group); this.onSound('whoosh', 0.25, 1.4); });
      say(t + 0.2, ['香蕉真甜', '软软糯糯，好吃', '吃完一根香蕉']);
      t = play(t, 'toss');
    } else if (what === 'skewer') {
      const k = this.skewerItem(), at = CUES.nibble.at;
      k.bits.forEach((o) => { o.visible = true; });
      this.take(k.group, 'handR');
      [at.bite1, at.bite2].forEach((bite, i) => {
        munch(bite + 0.05, () => { k.bits[k.bits.length - 1 - i].visible = false; });
        sound(bite + 0.5, 'munch', 0.4, 1.1); sound(bite + 0.8, 'munch', 0.32, 1.18);
      });
      t = play(0, 'nibble');
      on(t + CUES.toss.at.release, () => { this.fling(k.group); this.onSound('whoosh', 0.25, 1.4); });
      t = play(t, 'toss');
    } else if (what === 'juice') {
      const d = CUES.sip.at;
      this.cradle(this.drinkItem());
      for (const u of [0.15, 0.5, 0.85]) sound(d.lips + u * (d.done - d.lips), 'gulp', 0.5);
      say(d.done + 0.3, ['冰镇椰子汁，透心凉', '再来一杯也不嫌多', '吧台的椰子汁真不错']);
      t = play(0, 'sip');
      t = play(t, 'sip');
      for (const u of [0.15, 0.5, 0.85]) sound(t - len('sip') + d.lips + u * (d.done - d.lips), 'gulp', 0.5);
      t -= 0.9;
    } else {
      const nut = this.nutItem(), at = CUES.crack.at;
      this.cradle(nut);
      // squat down, two knocks on the ground: the second one cracks it, and the top half falls away as the hands part it
      on(at.hit1, () => { this.onSound('knock', 0.85, 1); this.onSound('crack', 0.28, 1.2); });
      on(at.hit2, () => { this.onSound('knock', 0.75, 1.15); this.onSound('crack', 0.7, 0.95); });
      on(at.split, () => {
        this.onSound('crack', 0.9, 0.85);
        const cup = this.cupItem(); cup.water.scale.setScalar(1); cup.water.visible = true;
        const lid = this.lidItem();
        nut.updateWorldMatrix(true, false);
        nut.getWorldPosition(lid.position); nut.getWorldQuaternion(lid.quaternion);
        lid.quaternion.multiply(HALF_TURN); lid.scale.setScalar(1);
        this.scene.add(lid);
        this.loose = this.loose.filter((l) => l.obj !== lid);
        this.loose.push({ obj: lid, vel: this.aim(0.5, 1.5, 1.1), spin: 6, life: 3.2 });
        this.scene.remove(nut);
        this.cradle(cup.group);
      });
      t = play(0, 'crack');
      const d = CUES.drink.at;
      this.pour = [t + d.lips, t + d.tipped + 0.35];
      for (const u of [0.12, 0.42, 0.72, 1.0]) sound(t + d.lips + u * (d.tipped + 0.3 - d.lips), 'gulp', 0.55);
      say(t + d.breath - 0.1, ['椰子汁清甜解渴', '咕咚咕咚，真凉快', '喝完一个椰子']);
      t = play(t, 'drink');
      on(t + 0.06, () => { this.cupItem().water.visible = false; this.pass(this.cupItem().group, 'handR', true); });
      on(t + CUES.toss.at.release, () => { this.fling(this.cupItem().group); this.onSound('whoosh', 0.25, 1.2); });
      t = play(t, 'toss');
    }
    steps.sort((a, b) => a.at - b.at);
    this.meal = { t: 0, steps, end: t };
    return true;
  }

  /** Once a frame, after the character has moved. */
  update(dt: number): void {
    this.fall(dt);
    const m = this.meal;
    if (!m) return;
    const p = this.player;
    if (p.state !== 'ground' || p.sliding) { this.stop(); return; }
    while (m.steps.length && m.steps[0].at <= m.t) m.steps.shift()!.fn();
    const t = m.t;
    if (this.banana) this.peels.forEach((at, i) => {
      const fold = this.banana!.strips[i], k = ease((t - at) / CUES.peel.pull!);
      fold.rotation.x = 1.75 * k; (fold.userData.curl as THREE.Object3D).rotation.x = 0.95 * k;
    });
    if (this.pour && this.cup) this.cup.water.scale.setScalar(Math.max(0.04, 1 - 0.96 * ease((t - this.pour[0]) / (this.pour[1] - this.pour[0]))));
    if (this.passing) {
      const g = this.passing, k = ease((g.t += dt) / 0.16);
      g.obj.position.lerpVectors(g.p0, g.p1, k); g.obj.quaternion.slerpQuaternions(g.q0, g.q1, k);
      if (k >= 1) this.passing = null;
    }
    this.brought = Math.min(1, m.t / 0.5);
    if (this.both) this.between(this.both);
    m.t += dt;
    if (m.t >= m.end) this.stop();
  }

  private stop(): void {
    const c = this.player.character, inAir = new Set(this.loose.map((l) => l.obj));
    for (const o of this.warm()) if (o.parent && !inAir.has(o)) { c.detach(o); this.scene.remove(o); }
    this.both = null; this.passing = null;
    if (this.meal && this.meal.t < this.meal.end - 0.05) this.player.gesture('idle', 0);
    this.meal = null;
  }

  // ---------------------------------------------------------------- things held
  /** Into one fist: see `Character.grip` for how things sit in it. */
  private take(obj: THREE.Object3D, hand: Hand): void {
    this.drop(obj);
    this.player.character.grip(obj, hand);
  }

  /** Into both hands: from here on it is placed between the palms every frame. */
  private cradle(obj: THREE.Object3D): void {
    this.drop(obj);
    this.scene.add(obj);
    obj.scale.setScalar(1);
    this.both = obj;
  }

  private drop(obj: THREE.Object3D): void {
    this.player.character.detach(obj);
    this.loose = this.loose.filter((l) => l.obj !== obj);
    if (this.both === obj) this.both = null;
  }

  /** Between the palms. The clips lay them on either side of it: its +X is the way its top faces, its +Y the way away from the body. */
  private between(obj: THREE.Object3D): void {
    const c = this.player.character;
    c.root.updateWorldMatrix(true, true);
    c.hand('L', A, true); c.hand('R', B, true);
    c.handAxes('L', T, FL); c.handAxes('R', T, FR);
    const left = T.subVectors(A, B).normalize(), far = FL.add(FR), k = ease(this.brought);
    if (k < 1) {
      // the arms are still on their way up from the sides: it comes up level in front of the belly
      const fwd = this.aim(0, 0, 1);
      A.addScaledVector(fwd, 0.5 * (1 - k)); far.multiplyScalar(0.5 * k).addScaledVector(fwd, 1 - k);
    }
    far.addScaledVector(left, -far.dot(left)).normalize();
    const open = FR.crossVectors(far, left);
    obj.position.addVectors(A, B).multiplyScalar(0.5).addScaledVector(open, obj === this.nut ? 0.012 : obj === this.drink ? 0.02 : 0.03);
    obj.quaternion.setFromRotationMatrix(M.makeBasis(open, far, left));
  }

  /** From wherever it is now into another hand, without a jump: into the fist, or lying in the open palm. */
  private pass(obj: THREE.Object3D, hand: Hand, inPalm = false): void {
    obj.updateWorldMatrix(true, false);
    const c = this.player.character, p = obj.getWorldPosition(V()), q = obj.getWorldQuaternion(new THREE.Quaternion());
    this.take(obj, hand);
    const bone = obj.parent;
    if (!bone) return;
    if (inPalm) {
      const s = hand === 'handL' ? 1 : -1;
      obj.position.set(s * (PALM.off + NUT_R * obj.scale.x), PALM.along, 0);
      obj.quaternion.setFromAxisAngle(T.set(0, 1, 0), s > 0 ? 0 : Math.PI);          // the hollow side away from the palm
    }
    const p1 = obj.position.clone(), q1 = obj.quaternion.clone();
    obj.position.copy(bone.worldToLocal(p));
    obj.quaternion.copy(bone.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
    this.passing = { obj, t: 0, p0: obj.position.clone(), q0: obj.quaternion.clone(), p1, q1 };
    c.root.updateWorldMatrix(true, true);
  }

  /** A velocity in the character's own frame: metres per second to its right, up and forwards. */
  private aim(right: number, up: number, forward: number): THREE.Vector3 {
    const yaw = this.player.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    return V().set(fx * forward - fz * right, up, fz * forward + fx * right);
  }

  /** Let go of something mid-throw: it flies off to the right, lands and is cleared away a moment later. */
  private fling(obj: THREE.Object3D): void {
    if (!obj.parent || obj.parent === this.scene) return;
    obj.updateWorldMatrix(true, false);
    const pos = obj.getWorldPosition(V()), q = obj.getWorldQuaternion(new THREE.Quaternion());
    this.passing = null;
    this.player.character.detach(obj);
    this.scene.add(obj);
    obj.position.copy(pos); obj.quaternion.copy(q); obj.scale.setScalar(1);
    this.loose.push({ obj, vel: this.aim(3.4, 2.4, 1.2), spin: 9, life: 3.2 });
  }

  private fall(dt: number): void {
    if (!this.loose.length) return;
    for (const l of this.loose) {
      l.life -= dt;
      const o = l.obj, ground = this.world.groundAt(o.position.x, o.position.z, o.position.y + 0.5) + 0.04;
      if (o.position.y > ground || l.vel.y > 0) {
        l.vel.y -= 14 * dt;
        o.position.addScaledVector(l.vel, dt);
        o.rotateX(l.spin * dt);
        if (o.position.y <= ground) { o.position.y = ground; l.vel.set(0, 0, 0); }
      }
      if (l.life < 0.35) o.scale.setScalar(Math.max(0.01, l.life / 0.35));
      if (l.life <= 0) this.scene.remove(o);
    }
    this.loose = this.loose.filter((l) => l.life > 0);
  }

  /** Everything that is held while eating, built now, so that `Game.prewarm` can draw it once behind the loading screen. */
  warm(): THREE.Object3D[] { return [this.bananaItem().group, this.nutItem(), this.cupItem().group, this.lidItem(), this.drinkItem(), this.skewerItem().group]; }

  private bananaItem(): Banana {
    if (this.banana) return this.banana;
    const group = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xf2c832, roughness: 0.55, side: THREE.DoubleSide });
    const inside = new THREE.MeshStandardMaterial({ color: 0xf7efc9, roughness: 0.7 });
    const stem = new THREE.MeshStandardMaterial({ color: 0x6b5a2a, roughness: 0.8 });
    const SPLIT = 0.54, MID = 0.77;
    group.add(new THREE.Mesh(bananaPart(0.07, SPLIT, 0, Math.PI * 2, 1, false, false), skin));
    group.add(new THREE.Mesh(bananaPart(0, 0.07, 0, Math.PI * 2, 1, false, true), stem));
    const flesh = [[SPLIT - 0.02, 0.7], [0.7, 0.85], [0.85, 0.985]].map(([a, b]) => { const m = new THREE.Mesh(bananaPart(a, b, 0, Math.PI * 2, 0.8, true, false), inside); group.add(m); return m; });
    const strips: THREE.Object3D[] = [];
    for (let i = 0; i < 3; i++) {
      // a third of the upper skin in two pieces: the lower one hinged where the unpeeled half ends, the upper one
      // hinged on the lower, so the strip curls outwards and hangs over the fist
      const a0 = i * Math.PI * 2 / 3 + 0.3, a1 = a0 + Math.PI * 2 / 3, turn = Math.PI / 2 - (a0 + a1) / 2;
      const h1 = V(), h2 = V();
      const lower = new THREE.Mesh(bananaPart(SPLIT, MID, a0, a1, 1.04, false, false, h1), skin);
      const upper = new THREE.Mesh(bananaPart(MID, 1, a0, a1, 1.04, false, false, h2), skin);
      const pivot = new THREE.Group(), fold = new THREE.Group(), curl = new THREE.Group();
      pivot.position.copy(h1); pivot.rotation.y = turn;                 // the pivot's own z points outwards
      lower.rotation.y = -turn; upper.rotation.y = -turn;
      curl.position.copy(h2).sub(h1).applyAxisAngle(new THREE.Vector3(0, 1, 0), -turn);
      curl.add(upper); fold.add(lower, curl); pivot.add(fold); group.add(pivot);
      fold.userData.curl = curl;
      strips.push(fold);
    }
    group.traverse((o) => { o.castShadow = true; });
    return (this.banana = { group, strips, flesh });
  }

  private nutItem(): THREE.Object3D {
    if (this.nut) return this.nut;
    const g = new THREE.Group();
    const husk = new THREE.MeshStandardMaterial({ color: 0x6f4d30, roughness: 0.95 });
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), husk);
    nut.scale.set(1.08, 1, 1);
    g.add(nut);
    for (let i = 0; i < 3; i++) {                  // the three eyes
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), new THREE.MeshStandardMaterial({ color: 0x2e1f14, roughness: 1 }));
      const a = i * Math.PI * 2 / 3;
      eye.position.set(0.086, Math.cos(a) * 0.022, Math.sin(a) * 0.022);
      g.add(eye);
    }
    g.traverse((o) => { o.castShadow = true; });
    return (this.nut = g);
  }

  /** Half a shell, open towards its own +X. */
  private half(): THREE.Group {
    const g = new THREE.Group(), tip = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6f4d30, roughness: 0.95 }));
    const flesh = new THREE.Mesh(new THREE.SphereGeometry(0.077, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfaf6ea, roughness: 0.5, side: THREE.BackSide }));
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.085, 20), new THREE.MeshStandardMaterial({ color: 0xfaf6ea, roughness: 0.5, side: THREE.DoubleSide }));
    rim.rotation.x = -Math.PI / 2;
    tip.add(shell, flesh, rim);
    tip.rotation.z = -Math.PI / 2;                 // sphere halves open towards +Y: lay them over to +X
    g.add(tip);
    g.traverse((o) => { o.castShadow = true; });
    return g;
  }

  private cupItem(): { group: THREE.Group; water: THREE.Mesh } {
    if (this.cup) return this.cup;
    const group = this.half();
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.068, 18), new THREE.MeshStandardMaterial({ color: 0xe9f1ec, roughness: 0.15, transparent: true, opacity: 0.85 }));
    water.rotation.y = Math.PI / 2; water.position.x = -0.012;
    group.add(water);
    return (this.cup = { group, water });
  }

  /** A young coconut with its top cut off and a straw: the top faces +X, the straw leans back to the drinker (-Y). */
  private drinkItem(): THREE.Group {
    if (this.drink) return this.drink;
    const g = new THREE.Group(), body = new THREE.Group();
    const green = new THREE.MeshStandardMaterial({ color: 0x7fa24a, roughness: 0.6 }), white = new THREE.MeshStandardMaterial({ color: 0xf6f1de, roughness: 0.7 });
    const profile = [[0.001, -0.085], [0.04, -0.08], [0.066, -0.05], [0.079, -0.012], [0.078, 0.02], [0.066, 0.045], [0.044, 0.062]].map(([x, y]) => new THREE.Vector2(x, y));
    const top = [[0.044, 0.062], [0.034, 0.063], [0.03, 0.05], [0.001, 0.046]].map(([x, y]) => new THREE.Vector2(x, y));
    body.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 24), green), new THREE.Mesh(new THREE.LatheGeometry(top, 24), white));
    const straw = new THREE.CatmullRomCurve3([V().set(0, 0.04, 0.012), V().set(0, 0.13, -0.012), V().set(0, 0.165, -0.026), V().set(0, 0.2, -0.055)]);
    body.add(new THREE.Mesh(new THREE.TubeGeometry(straw, 16, 0.0042, 8), new THREE.MeshStandardMaterial({ color: 0xe86a5a, roughness: 0.45 })));
    // drawn standing up with the drinker at -Z: lay it into the axes of `between`
    body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().set(0, 0, 1), V().set(1, 0, 0), V().set(0, 1, 0)));
    g.add(body);
    g.traverse((o) => { o.castShadow = true; });
    return (this.drink = g);
  }

  /** Grilled fish on a bamboo stick, held by the lower end. The upper two pieces go with the two bites. */
  private skewerItem(): { group: THREE.Group; bits: THREE.Object3D[] } {
    if (this.skewer) return this.skewer;
    const group = new THREE.Group(), bits: THREE.Object3D[] = [];
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.34, 6), new THREE.MeshStandardMaterial({ color: 0xd8b67a, roughness: 0.8 }));
    stick.position.y = 0.08; group.add(stick);
    const meat = new THREE.MeshStandardMaterial({ color: 0xb8763a, roughness: 0.6 }), char = new THREE.MeshStandardMaterial({ color: 0x7a4522, roughness: 0.7 });
    [0.085, 0.125, 0.165, 0.205].forEach((y, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.021, 14, 10), i % 2 ? char : meat);
      m.scale.set(1.15, 0.92, 0.75); m.position.y = y; group.add(m);
      if (i >= 2) bits.push(m);
    });
    group.traverse((o) => { o.castShadow = true; });
    return (this.skewer = { group, bits });
  }

  private lidItem(): THREE.Object3D { return (this.lid ??= this.half()); }
}
