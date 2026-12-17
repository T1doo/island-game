import './style.css';
import { loadAssets } from './core/Assets';
import { Game } from './game/Game';
import { preloadCharacters } from './player/Character';
import { LookPanel } from './player/character/LookPanel';
import { hasSavedLook, saveLook } from './player/character/looks';
import { detectTouch } from './ui/Touch';
import { onBack, updateBeforeLoading, watchForLateUpdate } from './app/AppShell';

const params = new URLSearchParams(location.search);
detectTouch(params);       // before loading starts, so the loading screen already fits a phone
const $ = (id: string) => document.getElementById(id)!;
const bar = $('load-bar'), label = $('load-label'), startBtn = $('start-btn') as HTMLButtonElement, splash = $('splash');

async function boot() {
  try {
    await updateBeforeLoading(label, bar);   // Android app only: fetch a newer build first if there is one
    const characters = preloadCharacters();
    const assets = await loadAssets((f, what) => {
      bar.style.width = `${Math.round(f * 90)}%`;
      label.textContent = `正在加载${what}…`;
    });
    label.textContent = '正在布置海岛…';
    await characters;
    await new Promise((r) => setTimeout(r, 30));
    const game = new Game($('game') as HTMLCanvasElement, assets, params);
    (window as unknown as { __game: Game }).__game = game;
    const looks = new LookPanel(game.player.character);
    game.menu.addTab('character', '角色', (c) => looks.build(c), { onShow: () => game.setPortraitMode(true), onHide: () => game.setPortraitMode(false), before: 'play' });
    game.menu.addTab('bag', '背包', (c) => game.itemsUi.buildBag(c), { onShow: () => game.setPortraitMode(true), onHide: () => game.setPortraitMode(false), before: 'play' });
    onBack(() => {                // the phone's Back button closes the map or the menu
      if (game.atlas.isOpen) { game.atlas.close(); return true; }
      if (game.menu.isOpen) { game.menu.close(); return true; }
      return false;
    });
    await game.player.character.ready;
    game.step(0.016);             // compile shaders & draw a first frame behind the splash
    bar.style.width = '100%';
    label.textContent = '准备好了';
    startBtn.disabled = false;
    startBtn.classList.add('ready');
    const begin = () => {
      if (!params.has('nosound')) game.audio.unlock();   // browsers only allow sound after a click
      if (game.touch.mobile && !params.has('auto')) void game.touch.enterFullscreen();   // same for full screen
      splash.classList.add('hidden');
      setTimeout(() => splash.remove(), 900);
      if (!params.has('manual')) game.start();
      watchForLateUpdate();
      if (!hasSavedLook() && !params.has('auto')) {      // first visit: choose who to be
        saveLook(game.player.character.look);
        game.menu.open('character');
      }
    };
    startBtn.addEventListener('click', begin);
    if (params.has('auto')) begin();
  } catch (err) {
    console.error(err);
    label.textContent = `出错了：${(err as Error).message}`;
  }
}
boot();
