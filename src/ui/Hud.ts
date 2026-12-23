import type { GameAssets } from '../core/Assets';

const ZONE_BLURB: Record<string, string> = {
  月牙湾: '白沙与椰影的弯月形海湾', 海滩营地: '火塘边可以歇歇脚', 翡翠泻湖: '沙洲环抱的碧绿浅湖', 椰林: '海风吹过高高的椰子树',
  林间空地: '雨林深处的一片草地', 热带雨林: '树冠遮天，蕨类丛生', 瀑布潭: '瀑布从山崖落入深潭', 望海峰: '沿山路可以登上全岛最高点',
  回声洞: '山肚子里四通八达，洞口不止一个', 风之崖: '开满野花的临海高地', 石柱海岸: '几千根六角石柱，伸进海里', 长浪滩: '面向外海的长长沙滩', 老栈桥: '伸进海里的木栈桥', 海岸: '海浪轻轻拍着岸边', 大海: '',
  石门岛: '山顶看得见整个海湾', 双角岛: '两座尖峰守着一小片沙滩', 椰影礁: '几棵椰子树，四面都是海', 鲸歌游乐园: '远远就听见手风琴声和尖叫声',
};

export class Hud {
  private root: HTMLElement;
  private clockEl: HTMLElement; private zoneEl: HTMLElement; private toast: HTMLElement; private hint: HTMLElement;
  private help: HTMLElement; private fpsEl: HTMLElement; private iconEl: HTMLElement;
  private mini: HTMLCanvasElement; private miniCtx: CanvasRenderingContext2D;
  private lastZone = '';
  private toastTimer = 0;
  private mapTimer = 0;
  private frames = 0; private fpsTime = 0;
  showFps = false;

  constructor(_assets: GameAssets) {
    this.root = document.getElementById('hud')!;
    this.root.innerHTML = `
      <div class="hud-top-left">
        <div class="chip"><span id="hud-icon" class="sun"></span><span id="hud-clock">09:00</span></div>
        <div class="chip zone" id="hud-zone">月牙湾</div>
        <div class="chip bag" id="hud-bag"></div>
      </div>
      <button class="gear" id="hud-gear" type="button" aria-label="设置" title="设置 (Tab)"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6 1.7.7 2.2-1.5 2.4 2.4-1.5 2.2.7 1.7 2.6.5v3.4l-2.6.5-.7 1.7 1.5 2.2-2.4 2.4-2.2-1.5-1.7.7-.5 2.6h-3.4l-.5-2.6-1.7-.7-2.2 1.5-2.4-2.4 1.5-2.2-.7-1.7L2 13.7v-3.4l2.6-.5.7-1.7-1.5-2.2 2.4-2.4 2.2 1.5 1.7-.7zM12 8.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z"/></svg></button>
      <div class="minimap" id="hud-mini-wrap" title="打开地图 (M)"><canvas id="hud-mini" width="360" height="360"></canvas><span class="north">北</span><span class="map-tag">地图<b>M</b></span></div>
      <div class="toast" id="hud-toast"><div class="toast-name"></div><div class="toast-sub"></div></div>
      <div class="notice" id="hud-notice"></div>
      <div class="prompt" id="hud-prompt"><span class="key" id="hud-prompt-key">E</span><span id="hud-prompt-text"></span></div>
      <div class="hint" id="hud-hint"></div>
      <div class="help" id="hud-help">
        <div class="help-title">操作 <span class="key small">H</span></div>
        <div class="help-body">
          <div><span class="key">W</span><span class="key">A</span><span class="key">S</span><span class="key">D</span> 移动</div>
          <div><span class="key wide">Shift</span> 奔跑　<span class="key wide">空格</span> 跳跃</div>
          <div><span class="key wide">鼠标</span> 转动视角　<span class="key wide">滚轮</span> 远近　<span class="key">P</span> 第一人称</div>
          <div><span class="key">E</span> 互动：开宝箱、爬树、摘果子、坐下</div>
          <div><span class="key">Z</span> 坐　<span class="key">X</span> 躺　<span class="key">B</span> 跳舞　<span class="key">V</span> 更多动作</div>
          <div><span class="key">1</span> 喝椰子　<span class="key">2</span> 吃香蕉</div>
          <div><span class="key">3</span><span class="key">4</span> 拿道具　<span class="key">F</span> 使用　<span class="key">G</span> 滑翔伞　<span class="key">J</span> 喷气背包　<span class="key">L</span> 提灯</div>
          <div><span class="key">K</span> 盖房子　<span class="key">M</span> 大地图　<span class="key">O</span> 拍照　<span class="key">C</span> 蹲走 / 跑动时翻滚 / 下潜</div>
          <div><span class="key wide">Tab</span> 设置　<span class="key">T</span> 加快时间</div>
        </div>
      </div>
      <div class="fps" id="hud-fps"></div>`;
    this.clockEl = document.getElementById('hud-clock')!;
    this.zoneEl = document.getElementById('hud-zone')!;
    this.toast = document.getElementById('hud-toast')!;
    this.hint = document.getElementById('hud-hint')!;
    this.help = document.getElementById('hud-help')!;
    this.fpsEl = document.getElementById('hud-fps')!;
    this.iconEl = document.getElementById('hud-icon')!;
    this.mini = document.getElementById('hud-mini') as HTMLCanvasElement;
    this.miniCtx = this.mini.getContext('2d')!;
    this.promptEl = document.getElementById('hud-prompt')!;
    this.noticeEl = document.getElementById('hud-notice')!;
    this.bagEl = document.getElementById('hud-bag')!;
    document.getElementById('hud-gear')!.addEventListener('click', () => this.onGear());
    document.getElementById('hud-mini-wrap')!.addEventListener('click', () => this.onMap());
  }

  /** Rewrites hint text before it is shown (phones name on-screen buttons instead of keys). */
  hintFilter: (text: string) => string = (t) => t;
  /** Called when the settings button is clicked. */
  onGear: () => void = () => {};
  /** Called when the minimap is clicked. */
  onMap: () => void = () => {};
  /** Paints the minimap (the atlas does, so the two always agree). */
  drawMini: ((g: CanvasRenderingContext2D, size: number, x: number, z: number, yaw: number) => void) | null = null;
  private promptEl: HTMLElement; private noticeEl: HTMLElement; private bagEl: HTMLElement;
  private noticeTimer = 0; private promptText = ''; private bagText = '';
  private clockText = ''; private icon = '';

  /** Brief message above the prompt, e.g. after picking something up. */
  notify(text: string): void {
    this.noticeEl.textContent = this.hintFilter(text);
    this.noticeEl.classList.remove('show');
    void this.noticeEl.offsetWidth;           // restart the pop animation
    this.noticeEl.classList.add('show');
    this.noticeTimer = 2.2;
  }
  setHelp(open: boolean): void { this.help.classList.toggle('collapsed', !open); }

  toggleHelp(): void {
    if (this.help.classList.contains('tucked')) this.help.classList.remove('tucked', 'collapsed');
    else this.help.classList.toggle('collapsed');
  }

  private tucked = false;
  /** Folds the list of keys away while something with keys of its own goes on (driving, a talk, a match); H still opens it. */
  tuckHelp(on: boolean): void {
    if (on === this.tucked) return;
    this.tucked = on;
    this.help.classList.toggle('tucked', on);
  }
  setVisible(v: boolean): void { this.root.style.display = v ? '' : 'none'; }

  update(dt: number, s: { clock: string; hour: number; weather: string; zone: string; zoneBlurb?: string; x: number; z: number; yaw: number; camYaw: number; fast: boolean; hint: string; prompt: { key: string; text: string } | null; bag: { coconut: number; banana: number; raw: number; cooked: number } }): void {
    // (the page is only touched when something changes: writing the same text again still costs a layout)
    const clock = s.clock + (s.fast ? ' ⏩' : '');
    if (clock !== this.clockText) { this.clockText = clock; this.clockEl.textContent = clock; }
    const night = s.hour < 5.6 || s.hour > 18.6;
    const icon = s.weather === 'clear' ? (night ? 'moon' : 'sun') : `sky-${s.weather}`;
    if (icon !== this.icon) { this.icon = icon; this.iconEl.className = icon; }
    if (s.zone !== this.lastZone) {
      this.lastZone = s.zone;
      this.zoneEl.textContent = s.zone;
      if (s.zone !== '大海' && s.zone !== '海岸') {
        (this.toast.querySelector('.toast-name') as HTMLElement).textContent = s.zone;
        (this.toast.querySelector('.toast-sub') as HTMLElement).textContent = s.zoneBlurb ?? ZONE_BLURB[s.zone] ?? '';
        this.toast.classList.add('show');
        this.toastTimer = 3.6;
      }
    }
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toast.classList.remove('show'); }
    const hint = this.hintFilter(s.hint);
    if (this.hint.textContent !== hint) { if (hint) this.hint.textContent = hint; this.hint.classList.toggle('show', !!hint); }
    const pt = s.prompt ? s.prompt.text : '';
    if (pt !== this.promptText) {
      this.promptText = pt;
      if (s.prompt) { document.getElementById('hud-prompt-key')!.textContent = s.prompt.key; document.getElementById('hud-prompt-text')!.textContent = pt; }
      this.promptEl.classList.toggle('show', !!pt);
    }
    const b = s.bag, bag = [b.coconut && `<span class="key small">1</span>椰子 × ${b.coconut}`, b.banana && `<span class="key small">2</span>香蕉 × ${b.banana}`, b.cooked && `<span class="key small">5</span>烤鱼 × ${b.cooked}`, b.raw && `鱼 × ${b.raw}`].filter(Boolean).join('　');
    if (bag !== this.bagText) { this.bagText = bag; this.bagEl.innerHTML = bag; this.bagEl.classList.toggle('show', !!bag); }
    if (this.noticeTimer > 0) { this.noticeTimer -= dt; if (this.noticeTimer <= 0) this.noticeEl.classList.remove('show'); }

    this.mapTimer -= dt;
    if (this.mapTimer <= 0) { this.mapTimer = 0.08; this.drawMini?.(this.miniCtx, this.mini.width, s.x, s.z, s.yaw); }

    this.frames++; this.fpsTime += dt;
    if (this.fpsTime > 0.5) {
      if (this.showFps) this.fpsEl.textContent = `${Math.round(this.frames / this.fpsTime)} FPS`;
      else if (this.fpsEl.textContent) this.fpsEl.textContent = '';
      this.frames = 0; this.fpsTime = 0;
    }
  }
}
