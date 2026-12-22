import './splash.css';
import SeaWorker from './sea.worker.ts?worker';

/**
 * The start screen. index.html already holds the picture, the title and the first status line, so they show
 * before any script has arrived; this adds what moves: 远航号 sails towards the island as loading goes on, the
 * sea ripples (sea.worker.ts) and a few lines tell what there is to do ashore.
 *
 * The picture, its masks and the ship are shots of the game itself: tools/splash/.
 */

/** [place, what to do there]. Facts only, in words that hold on a phone as well as on a keyboard. */
const LINES: [string, string][] = [
  ['远航号', '敲响船钟，三桅大帆船就载着你绕岛一圈'],
  ['长浪滩', '从架子上拿块冲浪板，等一道好浪'],
  ['回声洞', '山肚子里上下四层，从晶洞一直通到峰顶'],
  ['望海峰', '穿过石牌坊沿石阶一路走，能登上全岛最高处'],
  ['望潮餐厅', '在海边的桌子旁坐下，就可以点菜了'],
  ['山茶咖啡馆', '山坡上的山茶花开了，进来喝杯咖啡'],
  ['热气球场', '登上吊篮点起火，飞到哪里都能降落'],
  ['海神殿', '十来米深的海底，有四块石碑等人点亮'],
  ['林中树屋', '爬梯子，过索桥，再坐滑索穿过树林'],
  ['灯塔', '在泻湖沙嘴的尽头，夜里会亮起来'],
  ['海风足球馆', '面朝大海踢一场点球大战'],
  ['造屋空地', '木墙、门窗、屋顶和家具，自己盖一间房子'],
  ['石人坡', '北坡上有一排望着大海的石像'],
  ['古钟亭', '撞一下铜钟，钟声会传遍全岛'],
  ['沉船湾', '搁浅的老商船里，还留着航海日志'],
  ['北崖攀岩场', '沿着栈道和岩点往上爬，再坐吊篮下来'],
  ['老栈桥', '钓一会儿鱼，或者划条小船出海'],
  ['月牙湾集市', '荡荡秋千，天黑以后来放烟花'],
];
/** seconds each line stays */
const EACH = 5.5;

const $ = (id: string) => document.getElementById(id)!;

export class Splash {
  private root = $('splash');
  private label = $('load-label');
  private bar = $('load-bar');
  private button = $('start-btn') as HTMLButtonElement;
  private worker: Worker | null = null;

  constructor(params: URLSearchParams) {
    this.lines();
    if (!params.has('auto') || params.has('livesea')) this.sea(params.has('livesea'));
  }

  /** How far loading has come (0..1) and, if it changed, what is being done now. */
  progress(f: number, what?: string): void {
    this.bar.style.transform = `scaleX(${f.toFixed(3)})`;
    this.root.style.setProperty('--way', f.toFixed(3));
    if (what) this.label.textContent = what;
  }
  say(what: string): void { this.label.textContent = what; }

  /** Loading is done: the start button takes the place of the progress line. */
  ready(begin: () => void): void {
    this.progress(1, '准备好了');
    this.button.disabled = false;
    this.button.classList.add('ready');
    this.root.classList.add('ready');
    this.button.addEventListener('click', begin, { once: true });
    this.button.focus({ preventScroll: true });          // Enter or the space bar start the game too
  }

  failed(err: Error): void {
    this.label.textContent = `出错了：${err.message}`;
    this.root.classList.add('failed', 'ready');
    this.button.textContent = '重新加载';
    this.button.disabled = false;
    this.button.addEventListener('click', () => location.reload(), { once: true });
  }

  /** Lifts the screen off the running game. */
  leave(): void {
    this.root.classList.add('hidden');
    setTimeout(() => { this.worker?.terminate(); this.root.remove(); }, 1300);
  }

  /** A few places of the island, in a new order every time. The turns are CSS animations: they go on while the page is busy. */
  private lines(): void {
    const box = this.root.querySelector<HTMLElement>('.splash-lines')!;
    const order = LINES.map((l) => ({ l, r: Math.random() })).sort((a, b) => a.r - b.r).map((o) => o.l);
    box.style.setProperty('--turn', `${EACH * order.length}s`);
    order.forEach(([place, text], i) => {
      const p = document.createElement('p'), b = document.createElement('b');
      b.textContent = place;
      p.append(b, text);
      p.style.animationDelay = `${i * EACH}s`;
      box.append(p);
    });
  }

  private sea(force: boolean): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || typeof OffscreenCanvas === 'undefined' || !HTMLCanvasElement.prototype.transferControlToOffscreen) return;
    const pic = $('splash-pic') as HTMLImageElement, phone = document.documentElement.classList.contains('mobile');
    const go = () => {
      if (!pic.isConnected || !pic.naturalWidth) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.className = 'splash-sea';
        const width = Math.min(phone ? 1280 : 1920, Math.round(pic.clientWidth * (devicePixelRatio || 1))), height = Math.round(width * 9 / 16);
        const off = canvas.transferControlToOffscreen();
        this.worker = new SeaWorker();
        this.worker.onmessage = () => canvas.classList.add('on');
        this.worker.onerror = () => canvas.remove();
        this.worker.postMessage({ canvas: off, picture: pic.currentSrc, mask: new URL(`${import.meta.env.BASE_URL}ui/splash/mask.webp`, location.href).href, width, height, fps: 30, force }, [off]);
        pic.closest('picture')!.after(canvas);
      } catch (err) { console.warn('start screen: the sea stays still', err); }
    };
    if (pic.complete) go(); else pic.addEventListener('load', go, { once: true });
  }
}
