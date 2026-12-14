import type { Input } from '../core/Input';
import type { Player } from '../player/Player';
import type { Props } from '../world/Props';
import type { World } from '../world/World';
import type { Tree, Trees } from './Trees';

export interface Prompt { key: string; text: string }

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
   * Other systems (chests, tools) add what they offer here. Each is called every frame and may `offer` an E action
   * (the first offer wins, ahead of the built-in ones) or replace the hint line.
   */
  readonly providers: ((offer: (text: string, fn: () => void) => void, hint: (text: string) => void) => void)[] = [];
  /** Called with a short message when something is picked up. */
  onNotice: (text: string) => void = () => {};

  constructor(private player: Player, private world: World, private trees: Trees, private props: Props) {}

  update(input: Input | null, time: number, hour: number): void {
    const p = this.player, pos = p.pos;
    let prompt: Prompt | null = null, hint = '', act: (() => void) | null = null;
    const offer = (text: string, fn: () => void) => { if (!prompt) { prompt = { key: 'E', text }; act = fn; } };
    this.trees.update(time);
    let override = '';
    for (const provide of this.providers) provide(offer, (text) => { override = text; });

    if (p.state === 'tree' && p.tree) {
      const t = p.tree as Tree;
      hint = 'W S 上下 · A D 绕着树干转 · 空格 跳下';
      if (p.atTreeTop && t.type.startsWith('palm')) {
        if (t.fruit > 0) offer('摘椰子', () => this.pick(t, 'coconut', time));
        else hint = '这棵树的椰子摘完了，过一会儿还会再长';
      }
    } else if (p.state === 'wall') {
      hint = '攀爬中 · W A S D 移动 · 空格 松手';
    } else if (p.state === 'pose') {
      const sunny = hour > 6.5 && hour < 17.5 && BEACH.has(this.world.meta.zoneNames[this.world.zoneAt(pos.x, pos.z)]);
      hint = p.anim === 'lie' || p.anim === 'lounge' ? (sunny ? '晒太阳中 · 按移动键起身' : '躺一会儿 · 按移动键起身') : p.anim === 'sit' ? '歇歇脚 · 按移动键起身' : '';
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
        const tree = this.trees.nearest(pos.x, pos.z, 0.75, (t) => t !== 'banana');
        if (tree && tree.top > 1.5) offer(tree.type.startsWith('palm') ? '爬椰子树' : '爬树', () => p.startClimb(tree));
        const banana = this.trees.nearest(pos.x, pos.z, 1.1, (t) => t === 'banana');
        if (banana && banana.fruit > 0) offer('摘香蕉', () => this.pick(banana, 'banana', time));
        for (const s of this.props.seats) {
          if (Math.hypot(s.x - pos.x, s.z - pos.z) < 1.7) offer('躺到躺椅上', () => p.startPose('lounge', { x: s.x - Math.sin(s.yaw) * 0.02, z: s.z - Math.cos(s.yaw) * 0.02, y: s.y + 0.02, yaw: s.yaw }));
        }
        const f = this.props.campfire, fd = Math.hypot(f.x - pos.x, f.z - pos.z);
        if (fd < 3.6) offer('在火堆旁坐下', () => {
          const d = 1.45, ux = (pos.x - f.x) / (fd || 1), uz = (pos.z - f.z) / (fd || 1);
          p.startPose('sit', { x: f.x + ux * d, z: f.z + uz * d, yaw: Math.atan2(-ux, -uz), align: 0.6 });
        });
      }
    }

    if (input && !p.frozen && !p.busy) {
      if (act && input.hit('KeyE')) (act as () => void)();
      else if (p.state === 'ground' && !p.sliding) {
        if (input.hit('KeyZ')) p.startPose('sit', { align: 0.6 });
        else if (input.hit('KeyX')) p.startPose('lie', { align: 1 });
        else if (input.hit('KeyV')) p.startPose('wave', { duration: 2.4 });
        else if (input.hit('KeyB')) p.startPose('dance');
      }
    }
    this.prompt = prompt; this.hint = override || hint;
  }

  private pick(t: Tree, what: 'coconut' | 'banana', time: number): void {
    if (t.fruit <= 0) return;
    t.fruit--;
    if (!t.regrowAt) t.regrowAt = time + 90;
    this.bag[what]++;
    this.player.gesture(what === 'coconut' ? 'pick' : 'wave', what === 'coconut' ? 1.0 : 0.7);
    this.onNotice(what === 'coconut' ? '椰子 +1' : '香蕉 +1');
  }
}
