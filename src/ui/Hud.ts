import type { GameAssets } from '../core/Assets';

const ZONE_BLURB: Record<string, string> = {
  月牙湾: '白沙与椰影的弯月形海湾', 海滩营地: '火塘边可以歇歇脚', 翡翠泻湖: '沙洲环抱的碧绿浅湖', 椰林: '海风吹过高高的椰子树',
  林间空地: '雨林深处的一片草地', 热带雨林: '树冠遮天，蕨类丛生', 瀑布潭: '瀑布从山崖落入深潭', 望海峰: '沿山路可以登上全岛最高点',
  回声洞: '洞里很黑，以后再来探索', 风之崖: '开满野花的临海高地', 长浪滩: '面向外海的长长沙滩', 老栈桥: '伸进海里的木栈桥', 海岸: '海浪轻轻拍着岸边', 大海: '',
};

export class Hud {
  private root: HTMLElement;
  private clockEl: HTMLElement; private zoneEl: HTMLElement; private toast: HTMLElement; private hint: HTMLElement;
  private help: HTMLElement; private fpsEl: HTMLElement; private iconEl: HTMLElement;
  private mini: HTMLCanvasElement; private miniCtx: CanvasRenderingContext2D;
  private bigMap = false;
  private lastZone = '';
  private toastTimer = 0;
  private mapTimer = 0;
  private frames = 0; private fpsTime = 0;
  showFps = false;

  constructor(private assets: GameAssets) {
    this.root = document.getElementById('hud')!;
    this.root.innerHTML = `
      <div class="hud-top-left">
        <div class="chip"><span id="hud-icon" class="sun"></span><span id="hud-clock">09:00</span></div>
        <div class="chip zone" id="hud-zone">月牙湾</div>
      </div>
      <div class="minimap" id="hud-mini-wrap"><canvas id="hud-mini" width="360" height="360"></canvas><span class="north">北</span></div>
      <div class="toast" id="hud-toast"><div class="toast-name"></div><div class="toast-sub"></div></div>
      <div class="hint" id="hud-hint"></div>
      <div class="help" id="hud-help">
        <div class="help-title">操作 <span class="key small">H</span></div>
        <div class="help-body">
          <div><span class="key">W</span><span class="key">A</span><span class="key">S</span><span class="key">D</span> 移动</div>
          <div><span class="key wide">Shift</span> 奔跑　<span class="key wide">空格</span> 跳跃</div>
          <div><span class="key wide">鼠标</span> 转动视角　<span class="key wide">滚轮</span> 远近</div>
          <div><span class="key">C</span> 游泳时下潜　<span class="key">M</span> 大地图</div>
          <div><span class="key">T</span> 加快时间　<span class="key wide">Esc</span> 释放鼠标</div>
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
  }

  toggleHelp(): void { this.help.classList.toggle('collapsed'); }
  toggleMap(): void {
    this.bigMap = !this.bigMap;
    document.getElementById('hud-mini-wrap')!.classList.toggle('big', this.bigMap);
    this.mapTimer = 0;
  }
  setVisible(v: boolean): void { this.root.style.display = v ? '' : 'none'; }

  update(dt: number, s: { clock: string; hour: number; zone: string; x: number; z: number; yaw: number; camYaw: number; swimming: boolean; diving: boolean; fast: boolean }): void {
    this.clockEl.textContent = s.clock + (s.fast ? ' ⏩' : '');
    const night = s.hour < 5.6 || s.hour > 18.6;
    this.iconEl.className = night ? 'moon' : 'sun';
    if (s.zone !== this.lastZone) {
      this.lastZone = s.zone;
      this.zoneEl.textContent = s.zone;
      if (s.zone !== '大海' && s.zone !== '海岸') {
        (this.toast.querySelector('.toast-name') as HTMLElement).textContent = s.zone;
        (this.toast.querySelector('.toast-sub') as HTMLElement).textContent = ZONE_BLURB[s.zone] ?? '';
        this.toast.classList.add('show');
        this.toastTimer = 3.6;
      }
    }
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toast.classList.remove('show'); }
    const hint = s.swimming ? (s.diving ? '松开 C 上浮' : '按住 C 下潜，Shift 加速游') : '';
    if (this.hint.textContent !== hint) { this.hint.textContent = hint; this.hint.classList.toggle('show', !!hint); }

    this.mapTimer -= dt;
    if (this.mapTimer <= 0) { this.mapTimer = 0.08; this.drawMap(s.x, s.z, s.yaw); }

    this.frames++; this.fpsTime += dt;
    if (this.fpsTime > 0.5) {
      if (this.showFps) this.fpsEl.textContent = `${Math.round(this.frames / this.fpsTime)} FPS`;
      else if (this.fpsEl.textContent) this.fpsEl.textContent = '';
      this.frames = 0; this.fpsTime = 0;
    }
  }

  private drawMap(x: number, z: number, yaw: number): void {
    const g = this.miniCtx, W = this.mini.width, im = this.assets.mapImage;
    const world = this.assets.meta.size;
    g.clearRect(0, 0, W, W);
    const span = this.bigMap ? 1400 : 330;                        // metres shown across
    const cx = this.bigMap ? 0 : x, cz = this.bigMap ? 0 : z;
    const sx = ((cx - span / 2 + world / 2) / world) * im.width, sz = ((cz - span / 2 + world / 2) / world) * im.height;
    const sw = (span / world) * im.width;
    g.fillStyle = '#165f9f'; g.fillRect(0, 0, W, W);
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, sx, sz, sw, sw, 0, 0, W, W);
    // player arrow
    const px = ((x - cx) / span + 0.5) * W, pz = ((z - cz) / span + 0.5) * W;
    g.save();
    g.translate(px, pz);
    g.rotate(Math.PI - yaw);
    g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath();
    g.fillStyle = '#ff5a4d'; g.strokeStyle = '#ffffff'; g.lineWidth = 3.5; g.lineJoin = 'round';
    g.stroke(); g.fill();
    g.restore();
  }
}
