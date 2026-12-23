import * as THREE from 'three';
import type { Anim } from '../player/character/Animator';
import type { Player } from '../player/Player';
import { CUES } from '../player/Character';
import { NUT_R, PALM } from '../player/character/acts';
import type { World } from '../world/World';
import * as held from './held';
import { BITES, CookedFish } from './held/cooked';
import { COOKED_LOOK, type Fish } from './Pantry';
import { FIRE_MAX } from './play/fishes';

/** juice: a young coconut with a straw from the bar; skewer: grilled fish on a stick from the market; floss, popcorn: from the amusement park */
type Food = 'coconut' | 'banana' | 'juice' | 'skewer' | 'floss' | 'popcorn';
type Hand = 'handR' | 'handL';

const SHARE = new THREE.Vector3();
const V = () => new THREE.Vector3();
const A = V(), B = V(), T = V(), FL = V(), FR = V(), M = new THREE.Matrix4();
const HALF_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
const ease = (t: number) => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const SWEET = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const show = (states: THREE.Object3D[], k: number) => states.forEach((o, i) => { o.visible = i === k; });
const pickOne = (a: string[]) => a[Math.floor(Math.random() * a.length)];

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
  private banana: held.Banana | null = null;
  private nut: THREE.Object3D | null = null;
  private cup: { group: THREE.Group; water: THREE.Object3D } | null = null;
  private lid: THREE.Object3D | null = null;
  private drink: THREE.Group | null = null;
  private skewer: { group: THREE.Group; bits: THREE.Object3D[] } | null = null;
  /** a whole roasted fish on a short stick */
  private roast: { group: THREE.Group; fish: CookedFish } | null = null;
  /** set by the game before the prewarm: makes a model out of the packs of the scenery */
  spawn: ((name: string) => THREE.Object3D) | null = null;
  /** candy floss and a bag of popcorn: the same thing full, bitten into, empty */
  private floss: { group: THREE.Group; states: THREE.Object3D[] } | null = null;
  private popcorn: { group: THREE.Group; states: THREE.Object3D[] } | null = null;
  private faceUntil = -1;
  private loose: Loose[] = [];
  private pour: [number, number] | null = null;      // when the water starts and stops going down
  private peels: number[] = [];          // when each strip of peel starts to come down
  private both: THREE.Object3D | null = null;        // what lies between the two palms
  private brought = 0;                               // 0 to 1 while the hands come together around it
  private passing: Pass | null = null;

  constructor(private player: Player, private world: World, private scene: THREE.Object3D) {}

  get busy(): boolean { return !!this.meal; }

  private kind: Food | 'fish' | null = null;
  private left = 0;                                  // bites of the banana, or pieces on the stick, that are still there
  /** something a gull would like is being eaten */
  get tempting(): boolean { return !!this.meal && (this.kind === 'banana' || this.kind === 'fish' || this.kind === 'skewer'); }
  /** The food in the hand while there is some of it left, for somebody else to take a bite. */
  share(): { at: THREE.Vector3; color: number; bite: () => void } | null {
    const m = this.meal;
    if (!m || this.left < 1) return null;
    if (this.kind === 'banana' && this.banana?.parent) return { at: this.banana.tip(SHARE), color: 0xf7ecc0, bite: () => { this.left--; this.banana!.setBites(3 - this.left); } };
    if (this.kind === 'skewer' && this.skewer?.group.parent) { const o = this.skewer.bits[this.left - 1]; return { at: o.getWorldPosition(SHARE), color: 0xd9a066, bite: () => { this.left--; o.visible = false; } }; }
    const r = this.roast;
    if (this.kind === 'fish' && r?.group.parent) return { at: r.fish.localToWorld(SHARE.set(-r.fish.length * 0.3, -r.fish.length * 0.08, 0)), color: 0xe8c79a, bite: () => { r.fish.bite(BITES - 1, r.fish.length * 0.3, -0.12, Math.max(0.03, r.fish.length * 0.13)); } };
    return null;
  }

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
      b.reset();
      // out of the pocket, peeled with three pulls, one strip each
      this.take(b, 'handL');
      const peel = CUES.peel.at;
      for (const at of [peel.pull1, peel.pull2, peel.pull3]) { this.peels.push(at); sound(at + 0.05, 'rustle', 0.3, 1.6); }
      t = play(0, 'peel');
      on(t, () => { this.left = 3; });
      // three bites: each takes a piece off the top, then two chews
      ['bite', 'bite2', 'bite3'].forEach((name, i) => {
        const at = CUES.bite.at;
        munch(t + at.bite + 0.04, () => { this.left = Math.min(this.left, 2 - i); b.setBites(3 - this.left); });
        sound(t + at.chew1, 'munch', 0.4, 1.1); sound(t + at.chew2, 'munch', 0.32, 1.18);
        t = play(t, name);
      });
      on(t + 0.1, () => this.pass(b, 'handR'));
      on(t + CUES.toss.at.release, () => { this.fling(b); this.onSound('whoosh', 0.25, 1.4); });
      say(t + 0.2, ['香蕉真甜', '软软糯糯，好吃', '吃完一根香蕉']);
      t = play(t, 'toss');
    } else if (what === 'skewer') {
      const k = this.skewerItem(), at = CUES.nibble.at;
      k.bits.forEach((o) => { o.visible = true; });
      this.take(k.group, 'handR'); on(0.3, () => { this.left = 2; });
      [at.bite1, at.bite2].forEach((bite, i) => {
        munch(bite + 0.05, () => { this.left = Math.min(this.left, 1 - i); k.bits.forEach((o, j) => { o.visible = j < this.left; }); });
        sound(bite + 0.5, 'munch', 0.4, 1.1); sound(bite + 0.8, 'munch', 0.32, 1.18);
      });
      t = play(0, 'nibble');
      on(t + CUES.toss.at.release, () => { this.fling(k.group); this.onSound('whoosh', 0.25, 1.4); });
      t = play(t, 'toss');
    } else if (what === 'floss') {
      const k = this.flossItem(), at = CUES.nibble.at, len1 = len('nibble');
      if (!k) return false;
      show(k.states, 0);
      this.take(k.group, 'handR');
      for (const round of [0, 1]) {
        [at.bite1, at.bite2].forEach((bite, i) => {
          on(t + bite + 0.05, () => { show(k.states, Math.min(2, round * 2 + i + 1)); this.onSound('munch', 0.4, 1.5); });
          sound(t + bite + 0.45, 'rustle', 0.1, 2.2);
        });
        play(t, 'nibble'); t += len1;
      }
      on(t - 0.7, () => { this.faceUntil = 1; c.face({ smile: 1, brow: 0.35, blink: 0.4 }); });
      say(t - 0.5, ['入口就化，全是甜的', '粘到鼻尖上了', '像咬了一口晚霞']);
      on(t + CUES.toss.at.release, () => { this.fling(k.group); this.onSound('whoosh', 0.25, 1.4); });
      t = play(t, 'toss');
    } else if (what === 'popcorn') {
      const k = this.popcornItem(), d = CUES.drink.at;
      if (!k) return false;
      show(k.states, 0);
      this.cradle(k.group);
      for (const u of [0.1, 0.4, 0.7]) sound(d.lips + u * (d.tipped - d.lips), 'rustle', 0.25, 1.9);
      on(d.tipped, () => show(k.states, 1));
      for (const u of [0.05, 0.35, 0.65]) sound(d.tipped + u, 'munch', 0.5, 1.25);
      say(d.breath, ['嘎嘣脆，还热着呢', '一口气全倒进嘴里了', '焦糖味的，香！']);
      t = play(0, 'drink');
      on(t + 0.06, () => this.pass(k.group, 'handR', true));
      on(t + CUES.toss.at.release, () => { this.fling(k.group); this.onSound('whoosh', 0.25, 1.2); });
      t = play(t, 'toss');
    } else if (what === 'juice') {
      const d = CUES.sip.at;
      this.cradle(this.drinkItem());
      for (const u of [0.15, 0.5, 0.85]) { sound(d.lips + u * (d.done - d.lips), 'gulp', 0.5); sound(d.lips2 + u * (d.done2 - d.lips2), 'gulp', 0.5); }
      say(d.done2 + 0.3, ['冰镇椰子汁，透心凉', '再来一杯也不嫌多', '吧台的椰子汁真不错']);
      t = play(0, 'sip');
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
    this.meal = { t: 0, steps, end: t }; this.kind = what; this.left = 0;
    return true;
  }

  /**
   * A roasted fish, held by the stick: bites out of its back until there are only bones, and those are thrown away.
   * A burnt one is eaten with a frown and a shake of the head. (The very big ones come from the grill in pieces.)
   */
  eatFish(f: Fish): boolean {
    if (this.meal) return false;
    if (f.cm > FIRE_MAX) return this.eat('skewer');
    const c = this.player.character, r = this.roastItem(), steps: Step[] = [], N = CUES.nibble.at, len = c.duration('nibble') || CUES.nibble.length;
    const on = (at: number, fn: () => void) => steps.push({ at, fn }), sound = (at: number, name: string, volume: number, rate = 1) => on(at, () => this.onSound(name, volume, rate * (0.95 + Math.random() * 0.1)));
    const [a, b] = COOKED_LOOK[f.cook ?? 'done'], burnt = f.cook === 'burnt', raw = f.cook === 'half', rounds = f.cm > 24 ? 2 : 1;
    r.fish.setFish(f.id, Math.min(f.cm, 40)); r.fish.setCook(a, b);          // a longer one would stand far above the head
    // the clip bites at 0.2 and 0.16 m above the fist: the fish hangs there with its back to the mouth, tail just above the hand
    const mouth = Math.max(0.045 + r.fish.length, 0.18 + r.fish.length * 0.42), deep = 0.15;
    r.fish.position.y = mouth;
    this.peels = []; this.pour = null; this.passing = null;
    this.take(r.group, 'handR');
    let n = 0;
    for (let round = 0; round < rounds; round++) {
      const t0 = round * len;
      on(Math.max(0, t0 - 0.03), () => this.player.gesture('nibble', len + 0.2));
      [N.bite1, N.bite2].forEach((bite, i) => {
        const last = round === rounds - 1 && i === 1, k = n++;
        on(t0 + bite + 0.05, () => { if (last) { r.fish.picked(); this.left = 0; } else r.fish.bite(k, mouth - (i ? 0.16 : 0.2) - round * 0.05, deep, Math.max(0.026, r.fish.length * 0.12)); this.onSound('munch', 0.8, burnt ? 1.25 : 0.95 + Math.random() * 0.1); });
        if (burnt) sound(t0 + bite + 0.12, 'crack', 0.22, 1.7);
        sound(t0 + bite + 0.5, 'munch', 0.4, 1.1); sound(t0 + bite + 0.8, 'munch', 0.32, 1.18);
      });
    }
    let t = rounds * len;
    if (burnt || raw) { on(N.bite1 + 0.35, () => { this.faceUntil = 1; c.face({ smile: -0.8, brow: -0.7, blink: burnt ? 0.55 : 0.2 }); }); on(t - 0.03, () => this.player.gesture('no', 1.3)); t += 1.2; }
    else on(t - 0.6, () => { this.faceUntil = 1; c.face({ smile: 1, brow: 0.35, blink: 0.5 }); });
    on(t - 0.5, () => this.onSay(pickOne(burnt ? ['焦是焦了点……也不是不能吃', '一嘴的炭，下次早点翻面', '外面是炭，里面还是香的'] : raw ? ['中间还有点生，下次多烤一会儿', '嚼起来滑溜溜的'] : f.cook === 'perfect' ? ['外焦里嫩，香！', '鱼皮脆，鱼肉甜，绝了', '自己烤的就是香'] : ['烤鱼真香', '热乎乎的，好吃'])));
    on(t + CUES.toss.at.release, () => { this.fling(r.group); this.onSound('whoosh', 0.25, 1.4); });
    on(Math.max(0, t - 0.03), () => this.player.gesture('toss', CUES.toss.length + 0.2));
    t += CUES.toss.length;
    steps.sort((x, y) => x.at - y.at);
    this.meal = { t: 0, steps, end: t }; this.kind = 'fish'; this.left = 1;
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
      this.banana!.setPeel(i, ease((t - at) / CUES.peel.pull!));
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
    if (this.faceUntil > 0) { this.faceUntil = -1; c.face({}); }
    this.player.gesture('idle', 0);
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
  warm(): THREE.Object3D[] { return [this.bananaItem(), this.nutItem(), this.cupItem().group, this.lidItem(), this.drinkItem(), this.skewerItem().group, this.roastItem().group, ...[this.flossItem(), this.popcornItem()].flatMap((k) => (k ? [k.group] : []))]; }

  private bananaItem(): held.Banana { return (this.banana ??= held.make('banana')); }
  private nutItem(): THREE.Object3D { return (this.nut ??= held.make('coconut')); }

  /** Half a shell, open towards its own +X, with the water in it. */
  private cupItem(): { group: THREE.Group; water: THREE.Object3D } {
    if (this.cup) return this.cup;
    const group = held.make('cocoHalf');
    return (this.cup = { group, water: group.part('water') });
  }
  private lidItem(): THREE.Object3D { return (this.lid ??= held.make('cocoLid')); }

  /** A young coconut with its top cut off and a straw. The model stands up with the drinker at -Z: laid into the axes of `between` (top +X, drinker -Y). */
  private drinkItem(): THREE.Group {
    if (this.drink) return this.drink;
    const g = new THREE.Group(), nut = held.make('cocoDrink');
    nut.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().set(0, 0, 1), V().set(1, 0, 0), V().set(0, 1, 0)));
    g.add(nut);
    return (this.drink = g);
  }

  private roastItem(): { group: THREE.Group; fish: CookedFish } {
    if (this.roast) return this.roast;
    const group = new THREE.Group(), stick = held.make('roastStick'), fish = new CookedFish();
    stick.scale.set(0.8, 0.62, 0.8); fish.quaternion.set(Math.SQRT1_2, Math.SQRT1_2, 0, 0);         // the mouth up, the back towards the eater
    group.add(stick, fish);
    return (this.roast = { group, fish });
  }

  /** Grilled fish on a bamboo stick, held by the lower end. The upper two pieces go with the two bites. */
  private skewerItem(): { group: THREE.Group; bits: THREE.Object3D[] } {
    if (this.skewer) return this.skewer;
    const group = held.make('skewer');
    return (this.skewer = { group, bits: [group.part('bit0'), group.part('bit1')] });
  }

  /** Held by the stick, the side that is eaten towards the mouth. */
  private flossItem(): { group: THREE.Group; states: THREE.Object3D[] } | null {
    return (this.floss ??= this.stages(['candyFloss', 'candyFloss1', 'candyFloss2'], (o) => { o.position.setY(-0.17); o.rotation.y = Math.PI / 2; }));
  }
  /** Between the palms: its open top to +X, like the coconut with the straw. */
  private popcornItem(): { group: THREE.Group; states: THREE.Object3D[] } | null {
    return (this.popcorn ??= this.stages(['popBag', 'popBagEmpty'], (o) => { o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().set(0, 0, 1), V().set(1, 0, 0), V().set(0, 1, 0))); o.position.setX(-0.1); }));
  }
  private stages(names: string[], lay: (o: THREE.Object3D) => void): { group: THREE.Group; states: THREE.Object3D[] } | null {
    if (!this.spawn) return null;
    const states = names.map(this.spawn), group = new THREE.Group();
    // (scenery is thinned out right in front of the lens; this is held there)
    for (const o of states) o.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).material = SWEET; });
    states.forEach(lay); group.add(...states); show(states, 0);
    return { group, states };
  }
}
