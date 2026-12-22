import './style.css';
import { loadAssets } from './core/Assets';
import { Game } from './game/Game';
import { preloadCharacters } from './player/Character';
import { LookPanel } from './player/character/LookPanel';
import { hasSavedLook, saveLook } from './player/character/looks';
import { detectTouch } from './ui/Touch';
import { confirmBuild, onBack, updateBeforeLoading, watchForLateUpdate } from './app/AppShell';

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
    const looks = new LookPanel(game.player.character);
    game.menu.addTab('character', '角色', (c) => looks.build(c), { onShow: () => game.setPortraitMode(true), onHide: () => game.setPortraitMode(false), group: 'me' });
    game.menu.addTab('bag', '背包', (c) => game.itemsUi.buildBag(c), { onShow: () => game.setPortraitMode(true), onHide: () => game.setPortraitMode(false), group: 'me' });
    onBack(() => {                // the phone's Back button closes the television, the map, the menu or a conversation
      if (game.tv.isOpen) { game.tv.close(); return true; }
      if (game.talk.isOpen) { game.talk.end(); return true; }
      if (game.atlas.isOpen) { game.atlas.close(); return true; }
      if (game.menu.isOpen) { game.menu.close(); return true; }
      return false;
    });
    await game.player.character.ready;
    await game.npcs.ready;
    await game.vehicles.ready;
    if (!params.has('nowarm')) {
      // everything is drawn once behind the splash, so nothing has to be compiled or uploaded in the middle of play
      label.textContent = '正在布置别墅…';
      bar.style.width = '93%';
      await game.villas.warm(game.player.pos);        // the nearest villa is drawn in the warm-up pass too
      label.textContent = '正在预热画面…';
      bar.style.width = '95%';
      await new Promise((r) => setTimeout(r, 40));
      game.step(0.016);           // one ordinary frame first: fog, lights and attachments settle into their playing state
      game.prewarm();
    }
    game.step(0.016);             // the real first frame
    (window as unknown as { __game: Game }).__game = game;      // for the console and the test scripts, once it is ready
    bar.style.width = '100%';
    label.textContent = '准备好了';
    startBtn.disabled = false;
    startBtn.classList.add('ready');
    confirmBuild();               // Android app only: this build loads, keep it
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
