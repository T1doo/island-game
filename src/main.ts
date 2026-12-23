import './style.css';
import { shell } from './app/host';
import { loadAssets } from './core/Assets';
import { halveTextures } from './core/phoneTextures';
import { Game } from './game/Game';
import { preloadCharacters } from './player/Character';
import { LookPanel } from './player/character/LookPanel';
import { hasSavedLook, saveLook } from './player/character/looks';
import { detectTouch } from './ui/Touch';
import { Splash } from './ui/splash/Splash';
import { confirmBuild, onBack, updateBeforeLoading, watchForLateUpdate } from './app/AppShell';

shell.hello();
const params = new URLSearchParams(location.search);
detectTouch(params);       // before loading starts, so the loading screen already fits a phone
halveTextures();
const $ = (id: string) => document.getElementById(id)!;
const splash = new Splash(params);

async function boot() {
  try {
    await updateBeforeLoading(splash);   // Android app only: fetch a newer build first if there is one
    const characters = preloadCharacters();
    const assets = await loadAssets((f, what) => {
      splash.progress(f * 0.9, `正在加载${what}…`);
    });
    splash.say('正在布置海岛…');
    await characters;
    await new Promise((r) => setTimeout(r, 30));
    const game = new Game($('game') as HTMLCanvasElement, assets, params);
    const looks = new LookPanel(game.player.character);
    game.menu.addTab('character', '角色', (c) => looks.build(c), { onShow: () => game.setPortraitMode(true), onHide: () => game.setPortraitMode(false), group: 'me' });
    game.menu.addTab('bag', '背包', (c) => game.itemsUi.buildBag(c), { onShow: () => game.setPortraitMode(true), onHide: () => game.setPortraitMode(false), group: 'me' });
    game.menu.addTab('journal', '手账', (c) => game.journal.build(c), { group: 'me', icon: '<path d="M7 3.5h10.5A1.5 1.5 0 0 1 19 5v14a1.5 1.5 0 0 1-1.5 1.5H7A2.5 2.5 0 0 1 4.5 18V6A2.5 2.5 0 0 1 7 3.5z"/><path d="M4.5 17.5A2.5 2.5 0 0 1 7 15.5h12"/><path d="M12 6.2l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2L8.8 8.5l2.2-.3z"/>' });
    onBack(() => {                // the phone's Back button closes the television, the map, the menu or a conversation
      if (game.journal.viewer.isOpen) { game.journal.viewer.close(); return true; }
      if (game.photo.isOpen) { game.photo.close(); return true; }
      if (game.tv.isOpen) { game.tv.close(); return true; }
      if (game.talk.isOpen) { game.talk.end(); return true; }
      if (game.atlas.isOpen) { game.atlas.close(); return true; }
      if (game.menu.isOpen) { game.menu.close(); return true; }
      return false;
    });
    await game.player.character.ready;
    await game.npcs.ready;
    await Promise.all([game.vehicles.ready, game.bikes.ready]);
    await game.train.ready;
    const merchant = game.trade.load(import.meta.env.BASE_URL).catch((e) => console.warn('[trade] the merchant stays at sea', e));
    const music = game.play.music.load();          // a ukulele stands beside the starting point
    if (!params.has('nowarm')) {
      // everything is drawn once behind the splash, so nothing has to be compiled or uploaded in the middle of play
      splash.progress(0.93, '正在布置别墅…');
      // what the opening flight sees is all there before it begins: the houses round the bay, the merchant's boat and the instruments
      await Promise.all([game.villas.warm(game.player.pos), Promise.race([Promise.all([merchant, music]), new Promise((r) => setTimeout(r, 25000))])]);
      splash.progress(0.95, '正在预热画面…');
      await new Promise((r) => setTimeout(r, 40));
      // one ordinary frame first, not drawn yet: fog, lights and attachments settle into their playing state
      game.villas.hold = true; game.renderEnabled = false;
      game.step(0.016);
      game.renderEnabled = true;
      await game.prewarm((f) => splash.progress(0.95 + 0.04 * f, '正在预热画面…'));
      await game.rehearse((f) => splash.progress(0.99 + 0.01 * f, '正在预热画面…'));
    }
    game.step(0.016);             // the real first frame
    (window as unknown as { __game: Game }).__game = game;      // for the console and the test scripts, once it is ready
    const begin = () => {
      if (!params.has('nosound')) game.audio.unlock();   // browsers only allow sound after a click
      if (game.touch.mobile && !params.has('auto')) void game.touch.enterFullscreen();   // same for full screen
      splash.leave();
      game.villas.hold = false;         // the houses farther off may come now, or after the flight (arrive)
      if (!params.has('auto') || params.has('fly')) game.arrive();
      if (!params.has('manual')) game.start();
      watchForLateUpdate();
      if (!hasSavedLook() && !params.has('auto')) {      // first visit: choose who to be
        saveLook(game.player.character.look);
        game.menu.open('character');
      }
    };
    splash.ready(begin);
    shell.ready();
    confirmBuild();               // Android app only: this build loads, keep it
    if (params.has('auto')) begin();
  } catch (err) {
    console.error(err);
    splash.failed(err as Error);
    shell.failed((err as Error).message);        // once more without the outer page, in case that was the trouble
  }
}
boot();
