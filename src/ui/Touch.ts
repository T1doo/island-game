import './touch.css';
import type { Input } from '../core/Input';
import type { EmoteWheel } from './EmoteWheel';
import { isApp } from '../app/AppShell';

export type TouchMode = 'tap' | 'hold' | 'toggle';
type Dyn<T> = T | (() => T);
const val = <T>(v: Dyn<T>): T => (typeof v === 'function' ? (v as () => T)() : v);

/**
 * An on-screen button. It presses a key code through `Input`, so anything the keyboard can do works on a
 * phone by adding one of these: `game.touch.addButton({ id: 'glide', label: '滑翔', code: 'KeyG', show: () => hasGlider })`.
 */
export interface TouchButtonSpec {
  id: string;
  /** One or two characters shown under the icon (or alone when there is no icon). */
  label: Dyn<string>;
  /** Inline SVG shapes for a 24×24 view box, drawn with `currentColor`. */
  icon?: Dyn<string>;
  /** The keyboard code this button stands for, e.g. 'KeyF'. */
  code: Dyn<string>;
  /** tap: one press per touch (default). hold: down while the finger is down. toggle: each touch flips it. */
  mode?: Dyn<TouchMode>;
  /** Sliding the finger while it holds the button turns the camera (aiming a shot). */
  drag?: Dyn<boolean>;
  /** Return false to hide the button. Checked every frame. */
  show?: () => boolean;
  /** Return true to paint the button in the accent colour (something is available right now). */
  accent?: () => boolean;
}

/** What the built-in buttons need to know about the game. `Game` refreshes it every frame. */
export interface TouchContext {
  state: 'ground' | 'air' | 'swim' | 'wall' | 'tree' | 'pose' | string;
  /** Text of the current interaction prompt, or '' when there is nothing to interact with. */
  prompt: string;
  /** True while a menu covers the game. */
  paused: boolean;
  /** What the player is riding or busy with, when it changes what the buttons do: 'swing', 'boat', 'balloon', 'fishing', 'paddle' (lying on a surfboard), 'surf' (standing on it), 'helm' (the ship's wheel), 'gun', 'sail' (a small sailing boat). */
  ride?: string;
  /** What the big button says during a game that names its own moves. */
  main?: string;
  /** In the middle of an action from the wheel (another one can be chosen), creeping, running fast enough to roll. */
  emoting?: boolean; low?: boolean; dashing?: boolean;
}

interface Btn { spec: TouchButtonSpec; el: HTMLButtonElement; labelEl: HTMLElement; iconEl: HTMLElement; icon: string; slot: 'primary' | 'a' | 'b' | 'c' | 'extra'; pointer: number; heldCode: string; on: boolean; label: string; shown: boolean; pos: number }

const ICON = {
  jump: '<path d="M12 4l6.5 7h-4v8h-5v-8h-4z" fill="currentColor"/>',
  dive: '<path d="M12 20l-6.5-7h4V5h5v8h4z" fill="currentColor"/>',
  run: '<path d="M5 6l6 6-6 6M12.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  hand: '<path d="M8.5 11V5.6a1.4 1.4 0 0 1 2.8 0V10h.6V4.4a1.4 1.4 0 0 1 2.8 0V10h.6V5.6a1.4 1.4 0 0 1 2.8 0V14c0 4-2.4 7-6.2 7-2.7 0-4.2-1.2-5.5-3.2l-2.6-4.1a1.4 1.4 0 0 1 2.3-1.6L8.5 14z" fill="currentColor"/>',
  smile: '<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="9" cy="10" r="1.3" fill="currentColor"/><circle cx="15" cy="10" r="1.3" fill="currentColor"/><path d="M8.2 14.2c1 1.5 2.3 2.2 3.8 2.2s2.8-.7 3.8-2.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  eye: '<path d="M2.6 12S6 5.8 12 5.8 21.4 12 21.4 12 18 18.2 12 18.2 2.6 12 2.6 12z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.1" fill="currentColor"/>',
  camera: '<path d="M4.6 7.4h3L9.2 5h5.6l1.6 2.4h3a1.8 1.8 0 0 1 1.8 1.8v8a1.8 1.8 0 0 1-1.8 1.8H4.6a1.8 1.8 0 0 1-1.8-1.8v-8a1.8 1.8 0 0 1 1.8-1.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.3" fill="none" stroke="currentColor" stroke-width="2"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="18.3" r="0.9" fill="currentColor"/>',
};
const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

// Geometry of the button cluster, in units of one button width, measured from the bottom-right corner.
const PRIMARY = 1.35, CENTRE = 0.95, INNER = 1.5, OUTER = 2.65;
const INNER_ANGLE = { a: 2, b: 45, c: 88 };
const OUTER_ANGLES = [0, 24.5, 49, 73.5, 98];
/** Touch pixels turn the camera faster than mouse counts: a thumb covers far less distance than a mouse. */
const LOOK_X = 2.3, LOOK_Y = 1.7;
const DEAD = 0.14;

/** Hints are written for the keyboard; on a phone the same sentence names the on-screen control instead. */
const REWRITE: [RegExp, string][] = [
  [/空格 举起双手 · 鼠标 转视角 · 滚轮 拉近拉远/g, '点「举手」举起双手 · 滑动屏幕转视角 · 双指调远近'], [/空格 再来一圈/g, '点「再来一圈」'], [/停在最高处了 · 空格 继续转/g, '停在最高处了 · 点「停一停」继续转'], [/移动鼠标看风景 · 空格 到最高处停一会儿/g, '滑动屏幕看风景 · 点「停一停」到最高处停一会儿'], [/空格 再坐一圈/g, '点「停一停」再坐一圈'],
  [/按 空格 摘铜环/g, '点「摘铜环」'], [/W S 前进后退 · A D 转方向 · 空格 按喇叭/g, '摇杆前进后退、转方向'], [/空格 再来一局(?= · 按 E 下车|$)/g, '点「再来一局」'],
  [/W S 移动双手 · A D 收拢或撑开 · 按住 空格 提拉 · R 重来 · 按 E 割下来/g, '摇杆移动双手、收拢或撑开 · 按住「提拉」 · 点互动键割下来'],
  [/移动鼠标或 W A S D 摆白球 · 点击放好/g, '摇杆或滑动屏幕摆白球 · 点「放好」'],
  [/移动鼠标瞄准 · 按住左键蓄力 · 上下看换视角 · R 杆法：/g, '左右滑动瞄准，上下滑动换视角 · 按住大按钮蓄力 · 杆法：'],
  [/移动鼠标或 W S 推拉杆子 · 点击踢球/g, '摇杆或上下滑动推拉杆子 · 点「踢球」'], [/移动鼠标瞄准 · 按住左键稳住手，松开出镖/g, '滑动屏幕瞄准 · 按住大按钮稳住手，松开出镖'], [/空格 再来一局(?! · 按 E)/g, '点「再来一局」'],
  [/按数字键选菜 · 按 E 下单/g, '点菜名选菜 · 点互动键下单'],
  [/空格 落垫时用力蹬 · W S 空翻 · A D 转身 · 按 E 下来/g, '落垫时点「用力蹬」 · 摇杆前后推是空翻、左右推转身 · 点互动键下来'],
  [/W 往前走 · A D 保持平衡 · 按 E 跳下/g, '摇杆前推往前走、左右推保持平衡 · 点「跳下」离开'],
  [/A D 左右瞄准 · 空格 投圈 · 按 E 离开/g, '摇杆左右瞄准 · 点「投圈」 · 点互动键离开'], [/抓紧绳子 · 空格 松手跳进水里/g, '抓紧绳子 · 点「松手」跳进水里'], [/空格 抱膝跳/g, '点「抱膝」'], [/按住鼠标或空格拉弓，松开放箭/g, '滑动屏幕瞄准，按住「拉弓」，松开放箭'], [/空格 再射一轮/g, '点「拉弓」再射一轮'], [/空格 再来一局 · 按 E 离开/g, '点「投圈」再来一局 · 点互动键离开'],
  [/W S 用手划水 · A D 转向 · 按 E 下水/g, '摇杆前后用手划水、左右转向 · 点「下水」离开'], [/抱紧滑杆 · 空格 松手跳开/g, '抱紧滑杆 · 点「松手」跳开'],
  [/ · 再按 B 换一种舞/g, ' · 再点「动作」里的跳舞换一种'], [/ · 按 B 跟着跳舞/g, ' · 点「动作」跟着跳舞'],
  [/W 升帆 · S 收帆 · A D 转舵 · 空格 自动靠岸 · 按 E 放开船舵/g, '摇杆前推升帆 · 后拉收帆 · 左右转舵 · 点「靠岸」自动靠岸 · 点互动键放开船舵'],
  [/W 升帆 · S 收帆 · A D 转舵 · 按 E 放开船舵/g, '摇杆前推升帆 · 后拉收帆 · 左右转舵 · 点互动键放开船舵'],
  [/W 开大汽门 · S 关小 · 空格 刹车 · R 换前进后退 · Q 汽笛/g, '摇杆前推开大汽门 · 后拉关小 · 按住「刹车」停车'],
  [/W 升帆离港 · 按 E 放开船舵/g, '摇杆前推升帆离港 · 点互动键放开船舵'], [/W 升帆 · 按 E 放开船舵/g, '摇杆前推升帆 · 点互动键放开船舵'],
  [/移动鼠标瞄准 · 空格 开炮 · 按 E 离开火炮/g, '滑动屏幕瞄准 · 点「开炮」 · 点互动键离开火炮'],
  [/W 拉帆前进 · S 减速倒退 · A D 转舵 · Shift 压舷加速 · 按 E 下船/g, '摇杆前推拉帆 · 后拉减速倒退 · 左右转舵 · 点「压舷」加速 · 点互动键下船'],
  [/：按 F 或鼠标左键放下.*$/g, '：滑动屏幕对准位置，点「放置」'], [/拆除：对准后按 F 或鼠标左键.*$/g, '拆除：滑动屏幕对准，点「拆掉」 · 「返回」继续放置'], [/正在盖… · Z 停下并撤销/g, '正在盖… · 点「撤销」停下'],
  [/在哪里都能按 K 盖房子/g, '在哪里都能点「动作」里的「盖房子」'],
  [/朝镜头看的方向游 · A D 转弯 · Shift 加速 · S 慢下来 · 按 E 松手/g, '滑屏定方向 · 摇杆转弯、后拉减速 · 「快游」加速'],
  [/ · 按 R 放生/g, ' · 点「放生」放回水里'], [/ · 按 R 起锅/g, ' · 点「起锅」盛出来'], [/ · 按 R 取下来吃 · 按移动键收进鱼篓/g, ' · 点「取下来」就吃 · 推摇杆收进鱼篓'],
  [/ · 2 撒香蕉喂鱼/g, ''], [/潜水中 · W 朝镜头看的方向游 · 空格 上浮 · C 下潜 · Shift 加速/g, '潜水中 · 推摇杆朝镜头看的方向游 · 按住「上浮」「潜」 · 点「快游」加速'], [/按住 C 下潜 · Shift 加速游/g, '按住「潜」下潜 · 点「快游」加速'],
  [/移动鼠标选棋子 · 点击拿起 · R 悔棋/g, '点自己的棋子拿起来 · 再点亮起的位置'], [/移动鼠标选落点 · 点击放下 · 点原处放回/g, '点亮起的位置放下 · 点原处放回'],
  [/按住左键写字画画 · R 抹平重写 · 按 E 写好了/g, '手指在沙上写字画画 · 点「抹平」重写 · 点「写好了」结束'],
  [/移动鼠标选位置 · 点击落子 · R 悔棋/g, '点棋盘选位置 · 再点一下或点「落子」放下'], [/空格 再下一局/g, '点大按钮再下一局'],
  [/A D 换姿势 · 移动鼠标取景 · 空格 拍照/g, '摇杆左右换姿势 · 滑动屏幕取景 · 点「拍照」'],
  [/空格 摇铃/g, '点「摇铃」'], [/空格 放下斧头/g, '点「放下斧头」'], [/空格 起身/g, '点「起身」'], [/A 抬左脚 · D 抬右脚/g, '摇杆往左抬左脚，往右抬右脚'], [/空格 仰头展翅/g, '点「展翅」'], [/W S 收放绳 · A D 横移 · 空格 蹬壁/g, '摇杆上下收放绳 · 左右横移 · 点「蹬壁」荡出去'],
  [/A D 转弯 · W 加速 · S 减速 · 按住 C 蹲下等浪管 · 空格 跳起，空中按 A D 转体/g, '摇杆左右转弯 · 按住「蹲下」等浪管 · 「跳跃」后左右推转体'],
  [/按空格起乘/g, '点「起乘」'], [/W 划水 · A D 转向 · Shift 快划/g, '摇杆前推划水 · 左右转向 · 点「快划」'], [/W 划水 · A D 转向/g, '摇杆前推划水 · 左右转向'],
  [/抓稳了！· 空格 松手跳下/g, '抓稳了！· 点「松手」跳下'],
  [/W 荡高 · S 减速 · 空格 在高处松手跳出去 · 按 E 下来/g, '摇杆前推荡高 · 后拉减速 · 在高处点「跳出」松手 · 点互动键下来'],
  [/A D 撑向两边 · W 快些 · S 慢些 · Shift 用力 · 空格蹲低 · 按 E 下筏/g, '摇杆左右撑开、前推快些、后拉慢些 · 按住「蹲低」钻树 · 点互动键下筏'],
  [/W 撑篙向前 · S 后退 · A D 转向 · Shift 用力撑 · 按 E 下筏/g, '摇杆前推撑篙 · 后拉倒退 · 左右转向 · 点「用力」加速 · 点「下筏」离开'], [/A D 往两边荡 · 空格 举起双手/g, '摇杆左右推，往两边荡 · 点「举手」'],
  [/W 向前划 · S 倒划 · A D 转向 · Shift 用力划 · 按 E 下船/g, '摇杆前推划船 · 后拉倒划 · 左右转向 · 点「用力」加速 · 点互动键下船'],
  [/空格 点火上升 · C 放气下降 · W A S D 顺风飘 · 按 E 离开吊篮/g, '按住「点火」上升 · 按住「下降」放气 · 摇杆顺风飘 · 点互动键离开吊篮'],
  [/W 走 · Shift 飞奔 · S 减速 · 空格 跳/g, '摇杆走和小跑 · 点「飞奔」 · 后拉减速 · 点「跳」'],
  [/W S 骑行刹车 · A D 转弯 · 空格 跳一下 · Shift 用力蹬 · Q 车铃 · L 车灯/g, '摇杆骑车，后拉刹车 · 点「跳」越过小坎 · 点「用力」骑得更快'],
  [/W S 油门 · A D 转向 · 空格 手刹 · Shift 加速 · Q 喇叭 · L 车灯/g, '摇杆开车 · 按住「手刹」漂移 · 点「加速」跑得更快'],
  [/空格 上升 · C 下降 · W S 前后 · A D 转向 · Shift 加速 · L 灯/g, '按住「上升」「下降」 · 摇杆前后飞、左右转 · 点「加速」'],
  [/W S 油门 · A D 转向 · Shift 加速 · Q 汽笛 · L 灯/g, '摇杆开船 · 点「加速」跑得更快'],
  [/转起来以后按住空格起飞/g, '转起来以后按住「上升」起飞'], [/按住空格起飞 · E 下飞机/g, '按住「上升」起飞 · 点互动键下飞机'],
  [/W A S D 飞行 · 空格 上升 · C 下降 · Shift 加速 · J 关闭喷气背包/g, '摇杆飞行 · 按住「上升」「下降」 · 点「跑」加速 · 点「降落」收起背包'],
  [/W 俯冲加速 · S 拉起减速 · A D 转向 · G 收伞/g, '摇杆前推俯冲 · 后拉减速 · 左右转向 · 点「收伞」'],
  [/转动视角瞄准 · 按住 F 或鼠标左键蓄力，松开射门/g, '滑动屏幕瞄准 · 按住「射门」蓄力，松开出脚'],
  [/按住 F 或鼠标左键蓄力射门，轻点传球/g, '按住「射门」蓄力，轻点一下是传球'], [/按住 F 或鼠标左键蓄力，松开射门/g, '按住「射门」蓄力，松开出脚'],
  [/按 E ([弹敲吹拉])一首曲子 · 按 R 自己[弹敲吹拉] · 按移动键收起来/g, '点互动键$1一首曲子 · 点「自己$1」按谱$1 · 推摇杆收起来'], [/ · 按 R 自己([弹敲吹拉]) · 按移动键收起来/g, ' · 点「自己$1」自己来 · 推摇杆收起来'],
  [/以后随时按 I 拿出来([弹吹拉])/g, '以后随时点「动作」里的「乐器」拿出来$1'],
  [/按 R 自己弹/g, '点「自己弹」'],
  [/按 L 点亮提灯/g, '点「提灯」照路'], [/按 U 撑伞/g, '点「撑伞」'], [/按 F 或鼠标左键/g, '点「使用」'], [/R 收回岩钉/g, '点「收钉」收回岩钉'], [/按 R /g, '点「收钉」'], [/空格 松开绳子/g, '点「松手」松开绳子'], [/空格 (向上蹬|上蹬)/g, '点「上蹬」'], [/C 松手/g, '点「松手」'],
  [/按 Tab，/g, '点右上角的齿轮，'],
  [/W 往上爬 · S 往下爬/g, '摇杆前推往上爬 · 后拉往下爬'], [/在空中按 G 打开或收起。W 俯冲加速，S 拉起减速，A D 转向/g, '在空中点「开伞」「收伞」。摇杆前推俯冲加速，后拉减速，左右转向'],
  // from here on single phrases: they must come after the whole sentences above, which contain them
  [/A D 转体/g, '摇杆左右推转体'], [/A D 转向/g, '摇杆左右转向'], [/A D 是转弯/g, '摇杆左右是转弯'],
  [/W S 上下/g, '摇杆上下'], [/A D 绕/g, '左右推绕'], [/W A S D 移动/g, '摇杆移动'], [/W A S D/g, '摇杆'],
  [/空格 ?/g, '点「跳」'], [/按移动键/g, '推摇杆'], [/松开 C /g, '松开「潜」'], [/按住 C /g, '按住「潜」'],
  [/Shift ?/g, '点「跑」'], [/按 [0-9] /g, '点「动作」'], [/按 E /g, '点互动键'], [/鼠标/g, '滑动屏幕'], [/滚轮/g, '双指捏合'],
];

/**
 * Marks the page as a phone or tablet before anything is drawn, so the loading screen already has the phone
 * layout and the "turn your phone" overlay. Call once at start-up.
 */
export function detectTouch(params: URLSearchParams): boolean {
  const mobile = params.has('touch') || (window.matchMedia?.('(pointer: coarse)').matches ?? false);
  if (mobile) {
    document.documentElement.classList.add('mobile', 'touch');
    const keys = document.querySelector('.splash-keys');
    if (keys) keys.innerHTML = '<span><b>左手</b>摇杆移动</span><span><b>右手</b>滑动转视角</span><span><b>双指</b>捏合拉远近</span>';
  }
  return mobile;
}

/**
 * On-screen controls for phones and tablets: a joystick under the left thumb, swipe to look and pinch to zoom
 * on the rest of the screen, and a cluster of buttons under the right thumb. Also owns the "turn your phone"
 * overlay and full screen. Nothing here is visible until `enable()` runs, so desktop play is untouched.
 */
export class TouchControls {
  /** True once the on-screen controls are showing. */
  active = false;
  /** True on phones and tablets (the main pointer is a finger). Used to pick lighter graphics. */
  readonly mobile: boolean;
  readonly ctx: TouchContext = { state: 'ground', prompt: '', paused: false };
  private root: HTMLElement;
  private pad: HTMLElement;
  private stickEl: HTMLElement; private knobEl: HTMLElement;
  private rotateEl: HTMLElement;
  private viewEl: HTMLButtonElement;
  /** The eye button: change between third and first person. */
  onView: () => void = () => {};
  /** The camera button beside it: take a photo. */
  onCamera: () => void = () => {};
  private buttons: Btn[] = [];
  private stick = { id: -1, cx: 0, cy: 0 };
  private looks = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private wasPaused = false;
  private unit = 56;

  constructor(private input: Input, private canvas: HTMLCanvasElement, params: URLSearchParams) {
    this.mobile = detectTouch(params);
    const root = this.root = document.createElement('div');
    root.id = 'touch';
    root.innerHTML = `
      <div class="tc-stick"><div class="tc-knob"></div></div>
      <div class="tc-pad"></div>`;
    this.stickEl = root.querySelector('.tc-stick')!;
    this.knobEl = root.querySelector('.tc-knob')!;
    this.pad = root.querySelector('.tc-pad')!;
    document.body.insertBefore(root, document.getElementById('hud'));

    if (this.canFullscreen) {
      const fs = document.createElement('button');
      fs.type = 'button'; fs.className = 'tc-fs'; fs.innerHTML = svg(ICON.full);
      fs.setAttribute('aria-label', '全屏');
      fs.addEventListener('click', () => this.toggleFullscreen());
      root.append(fs);
      root.classList.add('has-fs');
      document.documentElement.classList.add('can-fullscreen');
    }

    this.viewEl = document.createElement('button');
    this.viewEl.type = 'button'; this.viewEl.className = 'tc-view'; this.viewEl.innerHTML = svg(ICON.eye);
    this.viewEl.setAttribute('aria-label', '第一人称视角');
    // (a finger lifted off it counts at once: right after a swipe some browsers leave the click out)
    let lifted = -1e9;
    const change = (): void => { this.buzz(); this.onView(); };
    this.viewEl.addEventListener('pointerup', () => { lifted = performance.now(); change(); });
    this.viewEl.addEventListener('click', () => { if (performance.now() - lifted > 400) change(); });
    root.append(this.viewEl);
    const cam = document.createElement('button');
    cam.type = 'button'; cam.className = 'tc-view tc-cam'; cam.innerHTML = svg(ICON.camera);
    cam.setAttribute('aria-label', '拍照');
    cam.addEventListener('click', () => { this.buzz(); this.onCamera(); });
    root.append(cam);

    this.rotateEl = document.createElement('div');
    this.rotateEl.id = 'rotate';
    this.rotateEl.innerHTML = `
      <div class="rotate-inner">
        <div class="rotate-phone">${svg(ICON.phone)}</div>
        <div class="rotate-title">请把手机横过来</div>
        <div class="rotate-sub">海岛要横着屏幕玩。如果转过来没有反应，请先关掉手机的“竖屏锁定”。</div>
        <button type="button" class="rotate-go">点这里横屏全屏</button>
      </div>`;
    document.body.append(this.rotateEl);
    const go = this.rotateEl.querySelector<HTMLButtonElement>('.rotate-go')!;
    if (!this.canLockLandscape) go.remove();
    else go.addEventListener('click', () => { void this.enterFullscreen(); });

    const st = () => this.ctx.state, ride = () => this.ctx.ride ?? '';
    const RIDE: Record<string, string> = { swing: '跳出', boat: '下船', balloon: '点火', fishing: '收竿', zip: '松手', paddle: '起乘', surf: '跳跃', rappel: '蹬壁', birddance: '展翅', basket: '摇铃', chess: '落子', write: '写好了', photo: '拍照', trampoline: '用力蹬', slackline: '跳下', rings: '投圈', float: '下水', launch: '不推了', chop: '放下斧头', paint: '起身', pole: '松手', sand: '稍等', raft: '下筏', river: '蹲低', slide: '举手', coaster: '举手', coasterStand: '再来一圈', ferris: '停一停', carousel: '摘铜环', bumper: '再来一局', archery: '拉弓', rope: '松手', dive: '抱膝', helm: '靠岸', gun: '开炮', sail: '下船', footplate: '刹车', stoke: '稍等' };
    this.add({
      id: 'primary', icon: () => (st() === 'swim' ? ICON.dive : ICON.jump),
      label: () => (this.ctx.main || (RIDE[ride()] ?? (st() === 'swim' ? '潜' : st() === 'fly' || st() === 'heli' ? '上升' : st() === 'car' ? '手刹' : st() === 'speedboat' ? '汽笛' : st() === 'zip' ? '松手' : st() === 'wall' || st() === 'tree' ? '上蹬' : st() === 'pose' ? '起身' : '跳'))),
      code: () => (st() === 'swim' ? 'KeyC' : st() === 'speedboat' ? 'KeyQ' : 'Space'), mode: () => (st() === 'swim' || st() === 'fly' || st() === 'heli' || st() === 'car' || ride() === 'balloon' || ride() === 'river' || ride() === 'pool' || ride() === 'darts' || ride() === 'archery' || ride() === 'footplate' || ride() === 'wheel' || (ride() === '' && (st() === 'ground' || st() === 'air')) ? 'hold' : 'tap'), drag: () => ride() === 'archery',
    }, 'primary');
    this.add({ id: 'sprint', icon: ICON.run, label: () => (ride() === 'boat' || ride() === 'raft' || ride() === 'river' ? '用力' : ride() === 'sail' ? '压舷' : ride() === 'paddle' ? '快划' : st() === 'swim' ? '快游' : st() === 'car' || st() === 'heli' || st() === 'speedboat' ? '加速' : st() === 'bike' ? '用力' : st() === 'horse' ? '飞奔' : '跑'), code: 'ShiftLeft', mode: 'toggle', show: () => ride() === '' || ride() === 'build' || ride() === 'boat' || ride() === 'raft' || ride() === 'river' || ride() === 'sail' || ride() === 'paddle' }, 'a');
    this.add({ id: 'tuck', icon: ICON.dive, label: '蹲下', code: 'KeyC', mode: 'hold', show: () => ride() === 'surf' }, 'extra');
    this.add({ id: 'vent', icon: ICON.dive, label: '下降', code: 'KeyC', mode: 'hold', show: () => ride() === 'balloon' }, 'extra');
    this.add({ id: 'interact', icon: ICON.hand, label: '互动', code: 'KeyE', show: () => !!this.ctx.prompt, accent: () => true }, 'b');
    this.add({ id: 'emote', icon: ICON.smile, label: '动作', code: '', show: () => (st() === 'ground' || this.ctx.emoting === true) && ride() !== 'build' }, 'c');
    this.add({ id: 'low', icon: ICON.dive, label: () => (this.ctx.low ? '起身' : '翻滚'), code: 'KeyC', show: () => st() === 'ground' && !ride() && !!(this.ctx.low || this.ctx.dashing) }, 'extra');
    for (const [label, code] of [['喝椰子', 'Digit1'], ['吃香蕉', 'Digit2'], ['吃烤鱼', 'Digit5']]) this.addAction(label, code);

    // the first finger on the screen switches the controls on, also on laptops with a touch screen
    if (this.mobile) this.enable();
    else window.addEventListener('touchstart', () => this.enable(), { once: true, passive: true });
  }

  /** Show on the eye button which view is in use. */
  setView(first: boolean): void { this.viewEl.classList.toggle('on', first); this.viewEl.setAttribute('aria-pressed', String(first)); }

  /** Add a button to the outer ring of the cluster, or to the big place of the interact button (`b`, for when that one is hidden). See `TouchButtonSpec`. */
  addButton(spec: TouchButtonSpec, slot: 'extra' | 'b' = 'extra'): void { this.add(spec, slot); }

  /** The action wheel, which the 动作 button opens. */
  wheel: EmoteWheel | null = null;
  private extras: [string, string][] = [];
  setWheel(w: EmoteWheel): void { this.wheel = w; for (const [label, code] of this.extras) this.addAction(label, code); }
  /** Add an entry beside the wheel that 动作 opens: choosing it presses `code` once. */
  addAction(label: string, code: string): void {
    if (this.wheel) this.wheel.addExtra(label, () => { this.input.tap(code); this.buzz(); }); else this.extras.push([label, code]);
  }

  private add(spec: TouchButtonSpec, slot: Btn['slot']): void {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `tc-btn tc-${slot}`;
    el.dataset.id = spec.id;
    el.innerHTML = '<span class="tc-icon"></span><span class="tc-label"></span>';
    if (!spec.icon) el.classList.add('text');
    const b: Btn = { spec, el, labelEl: el.querySelector('.tc-label')!, iconEl: el.querySelector('.tc-icon')!, icon: '', slot, pointer: -1, heldCode: '', on: false, label: '', shown: true, pos: -1 };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (b.pointer >= 0) return;
      b.pointer = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      this.press(b);
    });
    if (spec.drag !== undefined) {
      let x = 0, y = 0;
      el.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; });
      el.addEventListener('pointermove', (e) => {
        if (e.pointerId !== b.pointer || !val(spec.drag!)) return;
        this.input.addLook((e.clientX - x) * LOOK_X * 0.7, (e.clientY - y) * LOOK_Y * 0.7);
        x = e.clientX; y = e.clientY;
      });
    }
    const up = (e: PointerEvent) => { if (e.pointerId === b.pointer) { b.pointer = -1; this.release(b); } };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.buttons.push(b);
    this.pad.append(el);
    this.place(b, slot === 'extra' ? this.buttons.filter((o) => o.slot === 'extra').length - 1 : 0);
  }

  private press(b: Btn): void {
    this.buzz();
    if (b.spec.id === 'emote') { this.setEmotes(!this.wheel?.isOpen); return; }
    this.setEmotes(false);
    const code = val(b.spec.code), mode = val(b.spec.mode ?? 'tap');
    b.el.classList.add('down');
    if (mode === 'tap') this.input.tap(code);
    else if (mode === 'hold') { b.heldCode = code; this.input.setKey(code, true); }
    else {
      b.on = !b.on; b.heldCode = b.on ? code : '';
      this.input.setKey(code, b.on);
      b.el.classList.toggle('on', b.on);
    }
  }

  private release(b: Btn): void {
    b.el.classList.remove('down');
    if (b.heldCode && !b.on) { this.input.setKey(b.heldCode, false); b.heldCode = ''; }
  }

  /** Put a button on its arc around the primary button. */
  private place(b: Btn, index: number): void {
    if (b.pos === index) return;
    b.pos = index;
    if (b.slot === 'primary') return;
    const deg = b.slot === 'extra' ? OUTER_ANGLES[index % OUTER_ANGLES.length] : INNER_ANGLE[b.slot];
    const r = b.slot === 'extra' ? OUTER + Math.floor(index / OUTER_ANGLES.length) * 1.15 : INNER;
    const a = (deg * Math.PI) / 180;
    b.el.style.right = `calc(var(--tc-u) * ${(CENTRE + r * Math.cos(a) - 0.5).toFixed(3)})`;
    b.el.style.bottom = `calc(var(--tc-u) * ${(CENTRE + r * Math.sin(a) - 0.5).toFixed(3)})`;
  }

  private setEmotes(open: boolean): void {
    if (!this.wheel || open === this.wheel.isOpen) return;
    if (open) this.wheel.open(true); else this.wheel.close();
  }

  private buzz(): void { try { navigator.vibrate?.(8); } catch { /* not allowed here: no feedback */ } }

  /** Show the controls and start listening for fingers on the game view. */
  enable(): void {
    if (this.active) return;
    this.active = true;
    document.documentElement.classList.add('touch');
    const c = this.canvas;
    // stops the browser turning touches into mouse clicks, which would try to capture the mouse
    c.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => this.up(e));
    // the HUD's own prompt answers to a finger too (the minimap opens the map by itself, see Hud.ts)
    document.getElementById('hud-prompt')?.addEventListener('pointerdown', (e) => { e.preventDefault(); this.input.tap('KeyE'); this.buzz(); });
    document.addEventListener('gesturestart', (e) => e.preventDefault());        // Safari page zoom
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    const measure = () => { this.unit = this.knobEl.offsetWidth || this.unit; };
    window.addEventListener('resize', measure);
    measure();
  }

  // ---------------------------------------------------------------- joystick, look, zoom
  private down(e: PointerEvent): void {
    if (e.pointerType === 'mouse') return;
    this.setEmotes(false);
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    if (this.stick.id < 0 && e.clientX < window.innerWidth * 0.4) {
      const r = this.unit * 1.2;
      this.stick.id = e.pointerId;
      this.stick.cx = Math.max(r, e.clientX);
      this.stick.cy = Math.min(window.innerHeight - r, Math.max(r, e.clientY));
      this.stickEl.classList.add('on');
      this.drawStick(e.clientX, e.clientY);
    } else {
      this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pinch = 0;
    }
  }

  private move(e: PointerEvent): void {
    if (e.pointerId === this.stick.id) {
      const s = this.stick, travel = this.unit * 0.9;
      let dx = e.clientX - s.cx, dy = e.clientY - s.cy;
      const d = Math.hypot(dx, dy);
      if (d > travel) {            // the base trails the thumb, so there is never a need to lift and re-centre
        s.cx += (dx / d) * (d - travel); s.cy += (dy / d) * (d - travel);
        dx = e.clientX - s.cx; dy = e.clientY - s.cy;
      }
      const m = Math.min(1, Math.hypot(dx, dy) / travel);
      const out = m <= DEAD ? 0 : (m - DEAD) / (1 - DEAD) / (m * travel);
      this.input.stickX = dx * out;
      this.input.stickY = -dy * out;
      this.drawStick(e.clientX, e.clientY);
      return;
    }
    const p = this.looks.get(e.pointerId);
    if (!p) return;
    if (this.looks.size >= 2) {      // two fingers: pinch to move the camera in and out
      p.x = e.clientX; p.y = e.clientY;
      const [a, b] = [...this.looks.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinch > 0 && d > 0) this.input.addZoom((this.pinch / d - 1) / 0.12);
      this.pinch = d;
    } else {
      this.input.addLook((e.clientX - p.x) * LOOK_X, (e.clientY - p.y) * LOOK_Y);
      p.x = e.clientX; p.y = e.clientY;
    }
  }

  private up(e: PointerEvent): void {
    if (e.pointerId === this.stick.id) {
      this.stick.id = -1;
      this.input.stickX = 0; this.input.stickY = 0;
      this.stickEl.classList.remove('on');
      this.restStick();
    } else if (this.looks.delete(e.pointerId)) this.pinch = 0;
  }

  private drawStick(x: number, y: number): void {
    const s = this.stick, st = this.stickEl.style;
    st.left = `${s.cx}px`; st.top = `${s.cy}px`; st.bottom = 'auto';
    this.knobEl.style.transform = `translate(${x - s.cx}px, ${y - s.cy}px)`;
  }

  /** Back to where the style sheet keeps it, under the resting thumb. */
  private restStick(): void {
    if (this.stick.id >= 0) return;
    const st = this.stickEl.style;
    st.left = ''; st.top = ''; st.bottom = '';
    this.knobEl.style.transform = '';
  }

  /** Let go of everything (the game was paused or lost focus with fingers still down). */
  private releaseAll(): void {
    this.stick.id = -1; this.input.stickX = 0; this.input.stickY = 0;
    this.stickEl.classList.remove('on');
    this.looks.clear(); this.pinch = 0;
    for (const b of this.buttons) { b.pointer = -1; if (b.heldCode && !b.on) { this.input.setKey(b.heldCode, false); b.heldCode = ''; } b.el.classList.remove('down'); }
    this.setEmotes(false);
    this.restStick();
  }

  /** Call once per frame after filling in `ctx`. */
  update(): void {
    if (!this.active) return;
    const paused = this.ctx.paused;
    if (paused !== this.wasPaused) {
      this.wasPaused = paused;
      this.root.classList.toggle('paused', paused);
      document.documentElement.classList.toggle('menu-open', paused);
      if (paused) this.releaseAll();
    }
    let extra = 0;
    for (const b of this.buttons) {
      const shown = b.spec.show ? b.spec.show() : true;
      if (shown !== b.shown) {
        b.shown = shown;
        b.el.classList.toggle('gone', !shown);
        if (!shown) {             // a hidden button must not keep its key down
          b.pointer = -1; b.el.classList.remove('down', 'on');
          if (b.heldCode) { this.input.setKey(b.heldCode, false); b.heldCode = ''; }
          b.on = false;
          if (b.spec.id === 'emote') this.setEmotes(false);
        }
      }
      if (!shown) continue;
      if (b.slot === 'extra') this.place(b, extra++);
      const label = val(b.spec.label);
      if (label !== b.label) { b.label = label; b.labelEl.textContent = label; b.el.setAttribute('aria-label', label); }
      const icon = b.spec.icon ? val(b.spec.icon) : '';
      if (icon !== b.icon) { b.icon = icon; b.iconEl.innerHTML = icon ? svg(icon) : ''; }
      b.el.classList.toggle('accent', !!b.spec.accent?.());
      // a held key follows the button's meaning: leaving the water lets go of "dive"
      if (b.heldCode && !b.on && b.pointer >= 0 && val(b.spec.code) !== b.heldCode) { this.input.setKey(b.heldCode, false); b.heldCode = ''; }
    }
  }

  /** Rewrites a keyboard hint ("空格 松手") for the on-screen controls. Text without key names passes through. */
  rewrite = (text: string): string => {
    if (!this.active || !text) return text;
    for (const [from, to] of REWRITE) text = text.replace(from, to);
    return text;
  };

  // ---------------------------------------------------------------- full screen and orientation
  /** True when the phone is upright and the game is hidden behind the "turn your phone" overlay. */
  get upright(): boolean { return this.active && this.mobile && window.innerHeight > window.innerWidth; }

  get canFullscreen(): boolean { return !isApp && !!document.documentElement.requestFullscreen && document.fullscreenEnabled !== false; }   // the app is always full screen
  private get canLockLandscape(): boolean {
    return this.canFullscreen && typeof (screen.orientation as unknown as { lock?: unknown } | undefined)?.lock === 'function';
  }
  get isFullscreen(): boolean { return !!document.fullscreenElement; }

  /** Fill the screen and, where the browser allows it, turn to landscape even if the phone's rotation is locked. */
  async enterFullscreen(): Promise<void> {
    if (!this.canFullscreen) return;
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await (screen.orientation as unknown as { lock(o: string): Promise<void> }).lock('landscape');
    } catch { /* refused (iPhone, desktop, embedded page): the game still plays in the browser window */ }
  }

  toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void this.enterFullscreen();
  }
}
