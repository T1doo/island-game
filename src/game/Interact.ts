import type { Input } from '../core/Input';
import type { Emotes } from './Emotes';
import type { Player } from '../player/Player';
import { callIt, type Fish, type Pantry } from './Pantry';
import type { Hold } from '../player/Touch';
import type { Snacks } from './Snacks';
import type { World } from '../world/World';
import type { Tree, Trees } from './Trees';

export interface Prompt { key: string; text: string }
/** Something the world offers the player right here: the E prompt, what it does, and optionally a line of guidance. */
export interface Offer {
  text: string; act: () => void; hint?: string;
  /**
   * What the hand goes to when it is done (a handle, a switch, a lid; a function when it moves). Left out: whatever stands within
   * reach ahead, unless the action moves the player's hands itself. null: nothing is touched (talking).
   */
  at?: Hold | null;
  /** the hand closes round it: a handle, a rope, a cup */
  knob?: boolean;
}
/** How an overlay offers something: `at` as in `Offer` (left out: nothing is touched). */
export type OfferNow = (text: string, fn: () => void, at?: Hold) => void;
/** Clips that reach for something without knowing where it is. */
const REACHING = new Set(['interact', 'push', 'take', 'wave', 'pick']);
export type OfferProvider = (player: Player, time: number) => Offer | null;

/** Kept as a second name for OfferProvider. */
export type Provider = OfferProvider;

const BEACH = new Set(['月牙湾', '长浪滩', '翡翠泻湖', '海滩营地', '海岸', '石门岛', '双角岛', '椰影礁']);

/**
 * Works out what the player can do right here (climb this tree, pick that fruit, lie on this lounger…),
 * shows it as a prompt, and does it when the key is pressed.
 */
export class Interact {
  prompt: Prompt | null = null;
  /** One line of guidance for the current activity, shown at the bottom of the screen. */
  hint = '';
  /**
   * For tools that work in any state (hanging on a piton, flying, gliding): each is called every frame and may `offer` an E action
   * ahead of the built-in ones, or replace the hint line. Things that only matter on foot belong in `providers`.
   */
  readonly overlays: ((offer: OfferNow, hint: (text: string) => void) => void)[] = [];
  /** Called with a short message when something is picked up. */
  onNotice: (text: string) => void = () => {};
  /** Called with a short message that is not a pick-up (finished a snack…). */
  onSay: (text: string) => void = () => {};
  /** Called to play a sound effect: name of a one-shot, volume, playback rate. */
  onSound: (name: string, volume: number, rate: number) => void = () => {};
  /** Extra things to do, asked in order while the player stands free on the ground (ladders, benches, signs…). */
  readonly providers: OfferProvider[] = [];
  /** The ones that still apply inside the mountain (the cave runs under plenty of things that are only a spot on the map). */
  readonly deep: OfferProvider[] = [];
  /** Lets another system word the hint while the player rests (warming up by the fire…). */
  poseHint: ((player: Player) => string | null) | null = null;
  /** Plays out eating and drinking; set by the game. */
  snacks: Snacks | null = null;

  private edge: (() => void) | null = null;
  private edgeAt = 0;

  constructor(private player: Player, private world: World, private trees: Trees, /** the food the player carries */ readonly bag: Pantry) {}

  update(input: Input | null, time: number, hour: number): void {
    const p = this.player, pos = p.pos;
    let prompt: Prompt | null = null, hint = '', act: (() => void) | null = null, chosen: Offer | null = null;
    const offer: OfferNow = (text, fn, at) => { if (!prompt) { prompt = { key: 'E', text }; act = fn; if (at) chosen = { text, act: fn, at }; } };
    this.trees.update(time);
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
      hint = p.facade.on ? '攀爬中 · W A S D 移动，能绕过墙角 · 空格 向上蹬 · C 松手' : '攀爬中 · W A S D 移动 · 空格 向上蹬，往下走时是跳下 · C 松手';
    } else if (p.state === 'pose') {
      // under a roof nobody sunbathes, not even in a villa on the beach
      const sunny = hour > 6.5 && hour < 17.5 && BEACH.has(this.world.meta.zoneNames[this.world.zoneAt(pos.x, pos.z)]) && this.world.ceilingAt(pos.x, pos.z, 0.1, pos.y) === Infinity;
      hint = p.anim === 'lie' || p.anim === 'lounge' ? (sunny ? '晒太阳中 · 按移动键起身' : '躺一会儿 · 按移动键起身') : p.anim === 'sit' || (p.anim === 'chair' && !p.poseLock) ? '歇歇脚 · 按移动键起身' : '';
      const special = this.poseHint?.(p);
      if (special) hint = special;
    } else if (p.state === 'swim') {
      hint = p.dive > 0.5 ? '潜水中 · W 朝镜头看的方向游 · 空格 上浮 · C 下潜 · Shift 加速' : '按住 C 下潜 · Shift 加速游';
    } else if (p.state === 'ground') {
      if (p.sliding) {
        hint = '太陡了，站不住';
        if (!p.autoClimb) offer('抓住岩壁', () => p.grab());
      } else if (p.steepAhead) {
        if (p.autoClimb) hint = '前面是岩壁：继续往前走就会开始攀爬';
        else offer('攀爬岩壁', () => p.grab());
      }
      if (!p.busy && !p.sliding) {
        const deep = !!this.world.under?.active;
        for (const provide of deep ? this.deep : this.providers) {
          const o = provide(p, time);
          if (!o) continue;
          if (!prompt) chosen = o;
          offer(o.text, o.act);
          if (o.hint && !hint) hint = o.hint;
        }
        const tree = deep ? null : this.trees.nearest(pos.x, pos.z, 0.75, (t) => t !== 'banana');
        if (tree && tree.top > 1.5) offer(tree.type.startsWith('palm') ? '爬椰子树' : '爬树', () => p.startClimb(tree));
        // at the edge of a roof or a balcony (asked last, and only a few times a second: it feels about for the wall below)
        if (!prompt && !deep && pos.y > this.world.climbAt(pos.x, pos.z) + 1.5) {
          if (time > this.edgeAt) { this.edgeAt = time + 0.15; this.edge = p.wallBelow; }
          if (this.edge) offer('顺着墙爬下去', this.edge);
        }
        const banana = deep ? null : this.trees.nearest(pos.x, pos.z, 1.1, (t) => t === 'banana');
        if (banana && banana.fruit > 0) offer(`摘香蕉 · 还有 ${banana.fruit} 把`, () => this.pick(banana, 'banana', time), banana.bunch ?? undefined);
        else if (banana && !hint) hint = '这株的香蕉摘完了，过一会儿还会再长';
      }
    }

    if (input && !p.frozen && !p.busy) {
      if (act && input.hit('KeyE')) this.carryOut(act, chosen);
      else if (p.state === 'ground' && !p.sliding) {
        if (input.hit('KeyZ')) this.emotes?.key('KeyZ');
        else if (input.hit('KeyX')) this.emotes?.key('KeyX');
        else if (input.hit('KeyB')) this.emotes?.do('dance');
        else if (input.hit('Digit1') || input.hit('Numpad1')) this.eat('coconut');
        else if (input.hit('Digit2') || input.hit('Numpad2')) this.eat('banana');
        else if (input.hit('Digit5') || input.hit('Numpad5')) this.eatFish();
      } else if (p.state === 'pose' && p.anim === 'dance' && input.hit('KeyB')) this.dance();     // B again: the next dance
      else if (p.state === 'pose' && this.emotes?.ready) { if (input.hit('KeyZ')) this.emotes.key('KeyZ'); else if (input.hit('KeyX')) this.emotes.key('KeyX'); }     // again: another way of sitting or lying
    }
    if (this.snacks?.busy) hint = '';
    this.prompt = prompt; this.hint = override || hint;
  }

  /** Does it, with a hand on the thing it is done to. */
  private carryOut(act: () => void, o: Offer | null): void {
    const p = this.player, was = p.state;
    act();
    if (!o || o.at === null || p.touch.busy || (was !== 'ground' && was !== 'swim')) return;
    const clip = p.state === 'pose' ? p.posing ?? '' : p.busy ? p.gestured : '';
    if (p.state !== 'pose' ? clip === '' || REACHING.has(clip) || o.at : p.state === 'pose' && REACHING.has(clip)) p.touch.press(o.at ?? null, { knob: o.knob, seconds: clip ? 0.8 : 0.7 });
  }

  /** Sitting, lying, dancing and the rest (the action wheel does the same ones). */
  emotes: Emotes | null = null;
  /** `clip`: that dance; otherwise the one danced last, or the next one while dancing. */
  dance(clip?: string): void {
    const p = this.player, c = p.character, going = p.posing === 'dance';
    const name = clip ? c.setDance(clip) : going ? c.nextDance() : this.danced ? c.danceName : c.setDance('dance_street');
    this.danced = true;
    if (!going) p.startPose('dance');
    p.poseAlign = c.danceOnFloor ? 1 : c.danceClip === 'dance_moon' ? 0.5 : 0;      // on a slope: what goes over the ground goes along it
    this.sayDance(name);
  }
  private danced = false;

  private sayDance(name: string): void { if (name) this.onSay(`${name} · 再按 B 换一种舞`); }

  private pick(t: Tree, what: 'coconut' | 'banana', time: number): void {
    if (!this.trees.pick(t, time)) return;
    const n = what === 'banana' ? 3 : 1;      // a hand of bananas is three to eat
    this.bag[what] += n;
    this.player.gesture(what === 'coconut' ? 'pick' : 'interact', what === 'coconut' ? 0.8 : 0.7);
    this.onNotice(what === 'coconut' ? '椰子 +1 · 按 1 敲开喝' : `香蕉 +${n} · 按 2 吃掉`);
  }

  // ---------------------------------------------------------------- snacks
  /** One of the roasted fish in the basket, the best first; or the one asked for. */
  eatFish(f?: Fish): void {
    if (!this.snacks || this.snacks.busy) return;
    const order = ['perfect', 'done', 'half', 'burnt'], one = f ?? [...this.bag.cooked].sort((a, b) => order.indexOf(a.cook!) - order.indexOf(b.cook!) || b.cm - a.cm)[0];
    if (!one) { this.onSay(this.bag.fish.length ? '鱼还是生的：去营地的火堆烤一烤，或者交给阿贵' : '还没有烤鱼：先去水边钓一条'); return; }
    if (this.player.state !== 'ground') { this.onSay('先站稳了再吃'); return; }
    if (this.snacks.eatFish(one)) { this.bag.take(one); this.onNotice(`吃掉一条${callIt(one)}`); }
  }

  /** Eat a banana, or knock a coconut open and drink it (see Snacks). */
  eat(what: 'coconut' | 'banana'): void {
    if (!this.snacks || this.snacks.busy) return;
    if (this.bag[what] <= 0) { this.onSay(what === 'coconut' ? '还没有椰子：爬到椰子树顶去摘' : '还没有香蕉：去香蕉树下摘'); return; }
    if (this.snacks.eat(what)) this.bag[what]--;
  }
}
