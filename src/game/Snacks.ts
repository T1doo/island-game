import * as THREE from 'three';
import type { Anim } from '../player/character/Animator';
import type { Player } from '../player/Player';
import { CUES } from '../player/Character';
import type { World } from '../world/World';

type Food = 'coconut' | 'banana' | 'juice';       // juice: a half shell handed over ready to drink (the beach bar)
type Hand = 'handR' | 'handL';

const V = () => new THREE.Vector3();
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

/** How far the half shell is tipped through the drink clip: seconds into it, 0 to 1. */
const TIP: [number, number][] = [[0, 0], [0.4, 0], [0.66, 0.15], [1.0, 0.6], [1.25, 0.85], [1.5, 1], [1.76, 1], [1.95, 0], [2.2, 0]];

interface Banana { group: THREE.Group; strips: THREE.Object3D[]; flesh: THREE.Mesh[] }
interface Loose { obj: THREE.Object3D; vel: THREE.Vector3; spin: number; life: number }
interface Step { at: number; fn: () => void }

/** How each thing sits in the hand that holds it: metres off the palm, metres along the fingers, and its turn there. */
export const GRIP: Record<string, { off: number; along: number; side: number; rot: [number, number, number] }> = {
  banana: { off: 0.035, along: 0.085, side: 0.005, rot: [Math.PI / 2, 0, 0] },
  peel: { off: 0.035, along: 0.085, side: 0, rot: [Math.PI / 2, 0, 0] },
  nut: { off: 0.078, along: 0.08, side: 0, rot: [0, 0, 0] },
  half: { off: 0.07, along: 0.08, side: 0, rot: [0, Math.PI, 0] },       // the round side in the palm
};

/**
 * Eating and drinking, played out step by step on the character's own clips: the banana is peeled strip by strip and
 * gets shorter with every bite, the coconut is knocked on the knee until it splits, then tipped back and drunk, and
 * what is left over is thrown away. Just for the fun of it: there are no hunger stats.
 */
export class Snacks {
  onSay: (text: string) => void = () => {};
  onSound: (name: string, volume: number, rate: number) => void = () => {};
  private meal: { t: number; steps: Step[]; end: number } | null = null;
  private banana: Banana | null = null;
  private nut: THREE.Object3D | null = null;
  private cup: { group: THREE.Group; water: THREE.Mesh } | null = null;
  private lid: THREE.Object3D | null = null;
  private loose: Loose[] = [];
  private pour: [number, number] | null = null;      // when the water starts and stops going down
  private peels: number[] = [];          // when each strip of peel starts to come down
  private sip: { t0: number; ref: THREE.Quaternion | null } | null = null;      // drinking: when the clip started, and the head's turn as it began
  private readonly marks = { head: new THREE.Object3D(), palmL: new THREE.Object3D(), palmR: new THREE.Object3D() };

  constructor(private player: Player, private world: World, private scene: THREE.Object3D) {}

  get busy(): boolean { return !!this.meal; }

  /** Start a snack. Returns false when one is already under way. */
  eat(what: Food): boolean {
    if (this.meal) return false;
    const c = this.player.character, steps: Step[] = [];
    const len = (name: string) => c.duration(name) || CUES[name].length;
    const sound = (at: number, name: string, volume: number, rate = 1) => steps.push({ at, fn: () => this.onSound(name, volume, rate * (0.95 + Math.random() * 0.1)) });
    // the clips run as the player's gesture one after another: each starts from its first frame as the one before ends
    const play = (at: number, name: string) => { const n = len(name); steps.push({ at: Math.max(0, at - 0.03), fn: () => this.player.gesture(name as Anim, n + 0.2) }); return at + n; };
    let t = 0;
    this.peels = []; this.sip = null; this.pour = null;
    if (what === 'banana') {
      const b = this.bananaItem();
      b.strips.forEach((s) => { s.rotation.x = 0; (s.userData.curl as THREE.Object3D).rotation.x = 0; });
      b.flesh.forEach((f) => { f.visible = true; });
      this.hold(b.group, 'handL', 'banana');
      // peel: three pulls, one strip each
      const peel = CUES.peel.at;
      for (const at of [peel.pull1, peel.pull2, peel.pull3]) { this.peels.push(at); sound(at + 0.05, 'rustle', 0.3, 1.6); }
      t = play(0, 'peel');
      // three bites: each takes a piece off the top, then two chews
      for (let i = 0; i < 3; i++) {
        const at = CUES.bite.at;
        steps.push({ at: t + at.bite, fn: () => { b.flesh[b.flesh.length - 1 - i].visible = false; this.onSound('munch', 0.8, 0.95 + Math.random() * 0.1); } });
        sound(t + at.chew1, 'munch', 0.4, 1.1); sound(t + at.chew2, 'munch', 0.32, 1.18);
        t = play(t, 'bite');
      }
      steps.push({ at: t - 0.02, fn: () => this.hold(b.group, 'handR', 'peel') });
      steps.push({ at: t + CUES.toss.at.release, fn: () => { this.fling(b.group); this.onSound('whoosh', 0.25, 1.4); } });
      steps.push({ at: t + 0.2, fn: () => this.onSay(pickOne(['香蕉真甜', '软软糯糯，好吃', '吃完一根香蕉'])) });
      t = play(t, 'toss');
    } else if (what === 'juice') {
      const cup = this.cupItem(); cup.water.scale.setScalar(1); cup.water.visible = true;
      const d = CUES.drink.at;
      steps.push({ at: 0, fn: () => this.cradle(0) });
      this.pour = [d.lips, d.tipped + 0.2];
      for (const u of [0.12, 0.42, 0.72, 1.0]) sound(d.lips + u * (d.tipped + 0.15 - d.lips), 'gulp', 0.55);
      steps.push({ at: d.breath - 0.1, fn: () => this.onSay(pickOne(['冰镇椰子汁，透心凉', '再来一杯也不嫌多', '吧台的椰子汁真不错'])) });
      t = play(0, 'drink');
      steps.push({ at: t - 0.03, fn: () => { this.sip = null; this.scene.remove(cup.group); } });
    } else {
      const nut = this.nutItem();
      this.hold(nut, 'handR', 'nut');
      // two knocks on the knee: the second one splits it, and the half that comes off drops to the ground
      const hit = CUES.crack.at.impact;
      steps.push({ at: hit, fn: () => { this.onSound('knock', 0.85, 1); this.onSound('crack', 0.28, 1.2); } });
      t = play(0, 'crack');
      steps.push({
        at: t + hit, fn: () => {
          this.onSound('knock', 0.6, 1.2); this.onSound('crack', 0.9, 0.85);
          c.detach(nut);
          const cup = this.cupItem(); cup.water.scale.setScalar(1); cup.water.visible = true;
          this.hold(cup.group, 'handR', 'half');
          const lid = this.lidItem();
          this.scene.add(lid); cup.group.getWorldPosition(lid.position); lid.scale.setScalar(1); lid.rotation.set(0, Math.random() * 6, Math.PI);
          this.loose = this.loose.filter((l) => l.obj !== lid);
          this.loose.push({ obj: lid, vel: this.aim(0.9, 1.6, 0.5), spin: 7, life: 3.2 });
        },
      });
      t = play(t, 'crack');
      // both hands lift the half that is left to the lips
      const d = CUES.drink.at;
      const t0 = t;
      steps.push({ at: t0 - 0.02, fn: () => this.cradle(t0) });
      this.pour = [t + d.lips, t + d.tipped + 0.2];
      for (const u of [0.12, 0.42, 0.72, 1.0]) sound(t + d.lips + u * (d.tipped + 0.15 - d.lips), 'gulp', 0.55);
      steps.push({ at: t + d.breath - 0.1, fn: () => this.onSay(pickOne(['椰子汁清甜解渴', '咕咚咕咚，真凉快', '喝完一个椰子'])) });
      t = play(t, 'drink');
      steps.push({ at: t - 0.03, fn: () => { this.sip = null; if (this.cup) { this.cup.water.visible = false; this.hold(this.cup.group, 'handR', 'half'); } } });
      steps.push({ at: t + CUES.toss.at.release, fn: () => { if (this.cup) this.fling(this.cup.group); this.onSound('whoosh', 0.25, 1.2); } });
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
      const fold = this.banana!.strips[i], k = ease((t - at) / 0.22);
      fold.rotation.x = 1.75 * k; (fold.userData.curl as THREE.Object3D).rotation.x = 0.95 * k;
    });
    if (this.pour && this.cup) this.cup.water.scale.setScalar(Math.max(0.04, 1 - 0.96 * ease((t - this.pour[0]) / (this.pour[1] - this.pour[0]))));
    if (this.sip && this.cup) this.carry(this.cup.group, t - this.sip.t0);
    m.t += dt;
    if (m.t >= m.end) this.stop();
  }

  private stop(): void {
    const c = this.player.character;
    for (const o of [this.banana?.group, this.nut, this.cup?.group, this.lid]) if (o && o.parent && o.parent !== this.scene) c.detach(o);
    if (this.sip && this.cup) this.scene.remove(this.cup.group);
    for (const m of Object.values(this.marks)) c.detach(m);
    this.sip = null;
    if (this.meal && this.meal.t < this.meal.end - 0.05) this.player.gesture('idle', 0);
    this.meal = null;
  }

  // ---------------------------------------------------------------- things held
  private hold(obj: THREE.Object3D, hand: Hand, grip: string): void {
    const c = this.player.character, g = GRIP[grip];
    c.detach(obj);
    this.loose = this.loose.filter((l) => l.obj !== obj);
    c.attach(obj, hand);
    // bones carry the scale of the rig: keep the item at its real size
    // (hand bones: fingers along +Y, palm facing -X on the right hand and +X on the left)
    const s = V().set(1, 1, 1);
    obj.parent?.getWorldScale(s);
    const k = 1 / (s.x || 1), side = hand === 'handR' ? -1 : 1;
    obj.scale.setScalar(k);
    obj.position.set(side * g.off * k, g.along * k, g.side * k);
    obj.rotation.set(g.rot[0], side * g.rot[1], side * g.rot[2]);
  }

  /** Both hands take the half shell: from here until the drink is over it is placed by `carry`, not by one hand. */
  private cradle(t0: number): void {
    const c = this.player.character, cup = this.cup;
    if (!cup) return;
    c.detach(cup.group);
    this.scene.add(cup.group);
    cup.group.scale.setScalar(1);
    const m = this.marks;
    c.attach(m.head, 'head'); c.attach(m.palmL, 'handL'); c.attach(m.palmR, 'handR');
    const s = V().set(1, 1, 1);
    m.palmL.parent?.getWorldScale(s);
    const k = 1 / (s.x || 1);
    m.palmL.position.set(0.035 * k, 0.085 * k, 0); m.palmR.position.set(-0.035 * k, 0.085 * k, 0);
    this.sip = { t0, ref: null };
  }

  /**
   * The half shell during the drink, `u` seconds into the clip: between the palms on the way up and down, and at the
   * mouth its near rim rests on the lips while it tips towards the face, following the head as it goes back.
   */
  private carry(cup: THREE.Object3D, u: number): void {
    const p = this.player, c = p.character, m = this.marks, sip = this.sip!;
    c.root.updateWorldMatrix(true, true);
    const H = c.height / 1.7, R = 0.085;
    const fwd = V().set(Math.sin(p.yaw), 0, Math.cos(p.yaw)), up = V().set(0, 1, 0);
    const hands = m.palmL.getWorldPosition(V()).add(m.palmR.getWorldPosition(V())).multiplyScalar(0.5);
    // how far the head has gone back since the shell came up
    const headQ = m.head.getWorldQuaternion(new THREE.Quaternion()), lean = new THREE.Quaternion();
    if (u >= 0.4) { sip.ref ??= headQ.clone().invert(); lean.multiplyQuaternions(headQ, sip.ref); }
    let tip = 0;
    for (let i = 1; i < TIP.length; i++) if (u <= TIP[i][0] || i === TIP.length - 1) { tip = THREE.MathUtils.lerp(TIP[i - 1][1], TIP[i][1], THREE.MathUtils.clamp((u - TIP[i - 1][0]) / (TIP[i][0] - TIP[i - 1][0]), 0, 1)); break; }
    const a = 1.08 * tip, at = ease((u - 0.42) / 0.24) * (1 - ease((u - 1.76) / 0.19));
    const open = V().copy(up).multiplyScalar(Math.cos(a)).addScaledVector(fwd, -Math.sin(a)).applyQuaternion(lean);      // the way the shell opens
    const far = V().copy(up).multiplyScalar(Math.sin(a)).addScaledVector(fwd, Math.cos(a)).applyQuaternion(lean);        // from the near rim to the far one
    const lips = m.head.getWorldPosition(V()).add(V().copy(fwd).multiplyScalar(0.112 * H).addScaledVector(up, 0.036 * H).applyQuaternion(lean));
    cup.position.copy(lips).addScaledVector(far, R * 0.86).lerp(hands, 1 - at);
    cup.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(open, far, V().crossVectors(open, far)));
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
  warm(): THREE.Object3D[] { return [this.bananaItem().group, this.nutItem(), this.cupItem().group, this.lidItem()]; }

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

  private lidItem(): THREE.Object3D { return (this.lid ??= this.half()); }
}
