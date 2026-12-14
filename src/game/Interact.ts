import * as THREE from 'three';
import type { Input } from '../core/Input';
import type { Player } from '../player/Player';
import type { Props } from '../world/Props';
import type { World } from '../world/World';
import type { Tree, Trees } from './Trees';

export interface Prompt { key: string; text: string }
/** Something the world offers the player right here: the E prompt, what it does, and optionally a line of guidance. */
export interface Offer { text: string; act: () => void; hint?: string }
export type OfferProvider = (player: Player, time: number) => Offer | null;

/** Kept as a second name for OfferProvider. */
export type Provider = OfferProvider;

const BEACH = new Set(['月牙湾', '长浪滩', '翡翠泻湖', '海滩营地', '海岸']);

/**
 * Works out what the player can do right here (climb this tree, pick that fruit, lie on this lounger…),
 * shows it as a prompt, and does it when the key is pressed.
 */
export class Interact {
  prompt: Prompt | null = null;
  /** One line of guidance for the current activity, shown at the bottom of the screen. */
  hint = '';
  readonly bag = { coconut: 0, banana: 0 };
  /**
   * For tools that work in any state (hanging on a piton, flying, gliding): each is called every frame and may `offer` an E action
   * ahead of the built-in ones, or replace the hint line. Things that only matter on foot belong in `providers`.
   */
  readonly overlays: ((offer: (text: string, fn: () => void) => void, hint: (text: string) => void) => void)[] = [];
  /** Called with a short message when something is picked up. */
  onNotice: (text: string) => void = () => {};
  /** Called with a short message that is not a pick-up (finished a snack…). */
  onSay: (text: string) => void = () => {};
  /** Called to play a sound effect: name of a one-shot, volume, playback rate. */
  onSound: (name: string, volume: number, rate: number) => void = () => {};
  /** Extra things to do, asked in order while the player stands free on the ground (ladders, benches, signs…). */
  readonly providers: OfferProvider[] = [];
  /** Lets another system word the hint while the player rests (warming up by the fire…). */
  poseHint: ((player: Player) => string | null) | null = null;
  private meal: { item: THREE.Object3D; cues: { at: number; fn: () => void }[]; end: number } | null = null;
  private items: Record<string, THREE.Object3D> = {};

  constructor(private player: Player, private world: World, private trees: Trees, private props: Props) {}

  update(input: Input | null, time: number, hour: number): void {
    const p = this.player, pos = p.pos;
    let prompt: Prompt | null = null, hint = '', act: (() => void) | null = null;
    const offer = (text: string, fn: () => void) => { if (!prompt) { prompt = { key: 'E', text }; act = fn; } };
    this.trees.update(time);
    this.serve(time);
    let override = '';
    for (const overlay of this.overlays) overlay(offer, (text) => { override = text; });

    if (p.state === 'tree' && p.tree) {
      const t = p.tree as Tree;
      hint = t.type === 'ladder' ? 'W 往上爬 · S 往下爬 · 空格 上蹬 · C 松手' : 'W S 上下 · A D 绕着树干转 · 空格 上蹬 · C 松手';
      if (p.atTreeTop && t.type.startsWith('palm')) {
        if (t.fruit > 0) offer(`摘椰子 · 树上还有 ${t.fruit} 个`, () => this.pick(t, 'coconut', time));
        else hint = '这棵树的椰子摘完了，过一会儿还会再长';
      }
    } else if (p.state === 'wall') {
      hint = '攀爬中 · W A S D 移动 · 空格 向上蹬 · C 松手';
    } else if (p.state === 'pose') {
      const sunny = hour > 6.5 && hour < 17.5 && BEACH.has(this.world.meta.zoneNames[this.world.zoneAt(pos.x, pos.z)]);
      hint = p.anim === 'lie' || p.anim === 'lounge' ? (sunny ? '晒太阳中 · 按移动键起身' : '躺一会儿 · 按移动键起身') : p.anim === 'sit' ? '歇歇脚 · 按移动键起身' : '';
      const special = this.poseHint?.(p);
      if (special) hint = special;
    } else if (p.state === 'swim') {
      hint = p.dive > 0.5 ? '松开 C 上浮' : '按住 C 下潜，Shift 加速游';
    } else if (p.state === 'ground') {
      if (p.sliding) {
        hint = '太陡了，站不住';
        if (!p.autoClimb) offer('抓住岩壁', () => p.grab());
      } else if (p.steepAhead) {
        if (p.autoClimb) hint = '前面是岩壁：继续往前走就会开始攀爬';
        else offer('攀爬岩壁', () => p.grab());
      }
      if (!p.busy && !p.sliding) {
        for (const provide of this.providers) {
          const o = provide(p, time);
          if (!o) continue;
          offer(o.text, o.act);
          if (o.hint && !hint) hint = o.hint;
        }
        const tree = this.trees.nearest(pos.x, pos.z, 0.75, (t) => t !== 'banana');
        if (tree && tree.top > 1.5) offer(tree.type.startsWith('palm') ? '爬椰子树' : '爬树', () => p.startClimb(tree));
        const banana = this.trees.nearest(pos.x, pos.z, 1.1, (t) => t === 'banana');
        if (banana && banana.fruit > 0) offer(`摘香蕉 · 还有 ${banana.fruit} 把`, () => this.pick(banana, 'banana', time));
        else if (banana && !hint) hint = '这株的香蕉摘完了，过一会儿还会再长';
        for (const s of this.props.seats) {
          if (Math.hypot(s.x - pos.x, s.z - pos.z) < 1.7) offer('躺到躺椅上', () => p.startPose('lounge', { x: s.x - Math.sin(s.yaw) * 0.02, z: s.z - Math.cos(s.yaw) * 0.02, y: s.y + 0.02, yaw: s.yaw }));
        }
      }
    }

    if (input && !p.frozen && !p.busy) {
      if (act && input.hit('KeyE')) (act as () => void)();
      else if (p.state === 'ground' && !p.sliding) {
        if (input.hit('KeyZ')) p.startPose('sit', { align: 0.6 });
        else if (input.hit('KeyX')) p.startPose('lie', { align: 1 });
        else if (input.hit('KeyV')) p.startPose('wave', { duration: 2.4 });
        else if (input.hit('KeyB')) { p.startPose('dance'); this.sayDance(p.character.danceName); }
        else if (input.hit('Digit1') || input.hit('Numpad1')) this.eat('coconut', time);
        else if (input.hit('Digit2') || input.hit('Numpad2')) this.eat('banana', time);
      } else if (p.state === 'pose' && p.anim === 'dance' && input.hit('KeyB')) this.sayDance(p.character.nextDance());     // B again: the next dance
    }
    if (this.meal) hint = '';
    this.prompt = prompt; this.hint = override || hint;
  }

  private sayDance(name: string): void { if (name) this.onSay(`${name} · 再按 B 换一种舞`); }

  private pick(t: Tree, what: 'coconut' | 'banana', time: number): void {
    if (!this.trees.pick(t, time)) return;
    const n = what === 'banana' ? 3 : 1;      // a hand of bananas is three to eat
    this.bag[what] += n;
    this.player.gesture(what === 'coconut' ? 'pick' : 'wave', what === 'coconut' ? 0.8 : 0.7);
    this.onNotice(what === 'coconut' ? '椰子 +1 · 按 1 敲开喝' : `香蕉 +${n} · 按 2 吃掉`);
  }

  // ---------------------------------------------------------------- snacks
  private item(name: 'coconut' | 'coconutOpen' | 'banana'): THREE.Object3D {
    if (this.items[name]) return this.items[name];
    const g = new THREE.Group();
    const mat = (color: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough });
    if (name === 'banana') {
      const peel = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.019, 8, 14, 1.7), mat(0xf4cf3a, 0.6));
      peel.rotation.z = -0.85;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), mat(0x4a3a1e));
      tip.position.set(Math.cos(0.85) * 0.085, Math.sin(0.85) * 0.085, 0);
      g.add(peel, tip);
    } else if (name === 'coconut') {
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), mat(0x6b4a2f, 0.95));
      nut.scale.set(1, 1.12, 1);
      g.add(nut);
    } else {                                   // half shell with white flesh
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0x6b4a2f, 0.95));
      const flesh = new THREE.Mesh(new THREE.SphereGeometry(0.076, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfaf6ea, roughness: 0.5, side: THREE.BackSide }));
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.074, 0.085, 16), mat(0xfaf6ea, 0.5));
      rim.rotation.x = -Math.PI / 2;
      g.add(shell, flesh, rim);
    }
    g.traverse((o) => { o.castShadow = true; });
    return (this.items[name] = g);
  }

  private hold(name: 'coconut' | 'coconutOpen' | 'banana', hand: 'handR' | 'handL'): THREE.Object3D {
    const c = this.player.character, obj = this.item(name);
    if (this.meal?.item && this.meal.item !== obj) c.detach(this.meal.item);
    c.attach(obj, hand);
    // bones carry the scale of the rig: keep the item at its real size, sitting in the palm
    // (hand bones: fingers along +Y, palm facing -X on the right hand and +X on the left)
    const s = new THREE.Vector3(1, 1, 1);
    obj.parent?.getWorldScale(s);
    const k = 1 / (s.x || 1), side = hand === 'handR' ? -1 : 1;
    obj.scale.setScalar(k);
    obj.position.set(side * (name === 'banana' ? 0.035 : 0.075) * k, 0.085 * k, 0.005 * k);
    obj.rotation.set(0, 0, name === 'coconutOpen' ? -side * Math.PI / 2 : 0);      // the open half faces the mouth
    return obj;
  }

  /** Eat a banana, or knock a coconut open and drink it. Just for the fun of it: there are no hunger stats. */
  private eat(what: 'coconut' | 'banana', time: number): void {
    const p = this.player, c = p.character;
    if (this.meal || this.bag[what] <= 0) { if (!this.meal) this.onSay(what === 'coconut' ? '还没有椰子：爬到椰子树顶去摘' : '还没有香蕉：去香蕉树下摘'); return; }
    this.bag[what]--;
    const bite = c.duration('eat') || 1.3, eatLen = bite < 1.6 ? bite * 2 : bite;      // short clips play twice
    const cues: { at: number; fn: () => void }[] = [];
    let end: number;
    if (what === 'banana') {
      const item = this.hold('banana', 'handL');
      p.gesture('eat', eatLen);
      for (const u of [0.3, 0.5, 0.7]) cues.push({ at: time + eatLen * u, fn: () => this.onSound('munch', 0.7, 0.95 + Math.random() * 0.12) });
      end = time + eatLen;
      cues.push({ at: end - 0.05, fn: () => this.onSay(pickOne(['香蕉真甜', '软软糯糯，好吃', '吃了一根香蕉'])) });
      this.meal = { item, cues, end };
    } else {
      const knock = THREE.MathUtils.clamp(c.duration('chop') || 1.1, 0.9, 1.5);
      const item = this.hold('coconut', 'handR');
      p.gesture('chop', knock + eatLen);
      for (const u of [0.4, 0.8]) cues.push({ at: time + knock * u, fn: () => { this.onSound('knock', 0.8, 0.95 + Math.random() * 0.1); this.onSound('crack', 0.3, 1.15); } });
      cues.push({ at: time + knock, fn: () => { if (this.meal) this.meal.item = this.hold('coconutOpen', 'handL'); p.gesture('eat', eatLen); this.onSound('crack', 0.8, 0.85); this.onSound('knock', 0.4, 1.3); } });
      for (const u of [0.35, 0.55, 0.75]) cues.push({ at: time + knock + eatLen * u, fn: () => this.onSound('gulp', 0.5, 0.95 + Math.random() * 0.12) });
      end = time + knock + eatLen;
      cues.push({ at: end - 0.05, fn: () => this.onSay(pickOne(['椰子汁清甜解渴', '咕咚咕咚，真凉快', '喝完一个椰子'])) });
      this.meal = { item, cues, end };
    }
  }

  private serve(time: number): void {
    const m = this.meal;
    if (!m) return;
    const p = this.player;
    const interrupted = p.state !== 'ground' || p.sliding;
    while (!interrupted && m.cues.length && m.cues[0].at <= time) m.cues.shift()!.fn();
    if (interrupted || time >= m.end) {
      p.character.detach(this.meal!.item);
      this.meal = null;
    }
  }
}

const pickOne = (a: string[]) => a[Math.floor(Math.random() * a.length)];
