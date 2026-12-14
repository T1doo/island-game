import './style.css';
import { loadAssets } from './core/Assets';
import { Game } from './game/Game';

const params = new URLSearchParams(location.search);
const $ = (id: string) => document.getElementById(id)!;
const bar = $('load-bar'), label = $('load-label'), startBtn = $('start-btn') as HTMLButtonElement, splash = $('splash');

async function boot() {
  try {
    const assets = await loadAssets((f, what) => {
      bar.style.width = `${Math.round(f * 90)}%`;
      label.textContent = `正在加载${what}…`;
    });
    label.textContent = '正在布置海岛…';
    await new Promise((r) => setTimeout(r, 30));
    const game = new Game($('game') as HTMLCanvasElement, assets, params);
    (window as unknown as { __game: Game }).__game = game;
    game.step(0.016);             // compile shaders & draw a first frame behind the splash
    bar.style.width = '100%';
    label.textContent = '准备好了';
    startBtn.disabled = false;
    startBtn.classList.add('ready');
    const begin = () => {
      if (!params.has('nosound')) game.audio.unlock();   // browsers only allow sound after a click
      splash.classList.add('hidden');
      setTimeout(() => splash.remove(), 900);
      if (!params.has('manual')) game.start();
    };
    startBtn.addEventListener('click', begin);
    if (params.has('auto')) begin();
  } catch (err) {
    console.error(err);
    label.textContent = `出错了：${(err as Error).message}`;
  }
}
boot();
