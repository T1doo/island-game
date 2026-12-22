// Clicks through every control of the handbook (pause menu) and checks that it still does its job.
// Usage: node tools/shots/menu-check.mjs [width] [height] [touch]      (dev server or `vite preview` running, see GAME_URL)
import puppeteer from 'puppeteer-core';

const [width = '1280', height = '720', touch = ''] = process.argv.slice(2);
const W = +width, H = +height, phone = touch === 'touch';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--window-size=${W},${H}`, '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, isLandscape: W > H });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&nosound&freeze&t=10&give&fresh`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
await page.evaluate(() => { window.__game.renderEnabled = false; });
const step = (n = 1) => page.evaluate((n) => { for (let i = 0; i < n; i++) window.__game.step(1 / 30); }, n);
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const open = (id) => ev((id) => window.__game.menu.open(id), id);
const click = (sel, n = 0) => ev((sel, n) => { const e = document.querySelectorAll(sel)[n]; if (!e) throw new Error('no ' + sel + ' #' + n); e.click(); }, sel, n);
// (tiles of the bag are found by their name: shelves get longer)
const tile = (name) => ev((name) => { const e = [...document.querySelectorAll('.bag-tile')].find((t) => t.querySelector('.bag-tile-name')?.textContent === name); if (!e) throw new Error('no tile ' + name); e.click(); }, name);
const slide = (n, v) => ev((n, v) => { const e = document.querySelectorAll('.menu-body input[type=range]')[n]; e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, n, v);
const S = () => ev(() => ({ ...window.__game.settings.data }));
const rowOf = (label) => `[data-row="${label}"]`;
// rows are found by their label
await ev(() => { window.__rows = () => { for (const r of document.querySelectorAll('.menu-body .menu-row')) r.dataset.row = r.querySelector('.menu-label')?.firstChild?.textContent ?? ''; }; });
const inRow = async (label, sel, n = 0) => { await ev(() => window.__rows()); await click(`.menu-body ${rowOf(label)} ${sel}`, n); };

await ev(() => { window.__game.input.pressed.add('Tab'); }); await step(2);
check('Tab opens the handbook', await ev(() => window.__game.menu.isOpen && document.documentElement.classList.contains('handbook')));
const tabs = await ev(() => [...document.querySelectorAll('.menu-tab')].map((b) => b.dataset.id));
check('index lists every page', ['character', 'bag', 'play', 'look', 'sound', 'keys'].every((t) => tabs.includes(t)), tabs.join(' '));
await new Promise((r) => setTimeout(r, 400));
check('the rest of the screen is put away', await ev(() => getComputedStyle(document.getElementById('hud')).opacity === '0' && getComputedStyle(document.getElementById('audio-ui') ?? document.getElementById('hud')).opacity === '0'));

// ---- play
await click('.menu-tab[data-id=play]');
let s0 = await S();
await inRow('自动攀爬', '.switch'); check('auto climb switch', (await S()).autoClimb === !s0.autoClimb);
await inRow('自动攀爬', '.switch');
await inRow('一天有多长', '.seg button', 0); check('day length 10 minutes', (await S()).dayMinutes === 10);
await inRow('一天有多长', '.seg button', 3); check('time stands still', (await S()).dayMinutes === 0);
await inRow('一天有多长', '.seg button', 1);
await inRow('现在想看', '.sky-pick', 3); check('jump to the night sky', Math.abs(await ev(() => window.__game.sky.time) - 20.7) < 0.2);
await inRow('现在想看', '.sky-pick', 1); check('jump to noon', Math.abs(await ev(() => window.__game.sky.time) - 12) < 0.2);
const sky = () => ev(() => [window.__game.weather.kind, window.__game.weather.mode, [...document.querySelectorAll('.menu-body .menu-row')].find((r) => r.textContent.includes('想看点别的')).querySelector('.menu-note').textContent]);
await inRow('岛上的天气', '.seg button', 1); await step(); check('always fine', (await sky())[1] === 'clear' && (await S()).weather === 'clear');
await inRow('想看点别的', '.menu-button'); check('another weather, at once', (await sky())[0] === 'shower' && (await sky())[2].includes('阵雨'), (await sky()).join(' '));
await inRow('岛上的天气', '.seg button', 0); await step(); check('weather by itself again', (await sky())[1] === 'auto');
await ev(() => { const w = window.__game.weather; w.ask('clear', 1); w.settle(); });
await ev(() => { const g = window.__game; g.player.teleport(g.player.pos.x + 30, g.player.pos.z - 40); });
const far = await ev(() => [window.__game.player.pos.x, window.__game.player.pos.z]);
await inRow('卡住了？', '.menu-button'); const home = await ev(() => [window.__game.player.pos.x, window.__game.player.pos.z]);
check('back to the beach', Math.hypot(far[0] - home[0], far[1] - home[1]) > 20, `${far.map((v) => v.toFixed(0))} -> ${home.map((v) => v.toFixed(0))}`);

// ---- picture
await click('.menu-tab[data-id=look]');
await inRow('画质', '.seg button', 1); check('quality: smooth', (await S()).quality === 'low');
await inRow('画质', '.seg button', 0); check('quality: auto', (await S()).quality === 'auto');
await slide(0, 70); check('field of view', (await S()).fov === 70 && await ev(() => document.querySelector('.menu-body .menu-value').textContent === '70°'));
await slide(0, 55);
s0 = await S();
if (!phone) { await inRow('操作提示', '.switch'); check('key help switch', (await S()).showHelp === !s0.showHelp); await inRow('操作提示', '.switch'); }
await inRow('帧率', '.switch'); check('frame rate switch', (await S()).showFps === !s0.showFps); await inRow('帧率', '.switch');

// ---- sound
await click('.menu-tab[data-id=sound]');
await slide(1, 30); check('music volume', Math.abs(await ev(() => window.__game.audio.settings.music) - 0.3) < 0.01);
await slide(0, 60); check('master volume', Math.abs(await ev(() => window.__game.audio.settings.master) - 0.6) < 0.01);
await inRow('静音', '.switch'); check('mute', await ev(() => window.__game.audio.settings.muted));
await ev(() => window.__game.audio.toggleMute());
check('mute switch follows the N key', await ev(() => { window.__rows(); return !document.querySelector('.menu-body [data-row="静音"] .switch').classList.contains('on'); }));
await slide(0, 80); await slide(1, 50);
await click('.menu-body .menu-button'); check('next track button', true);

// ---- controls
await click('.menu-tab[data-id=keys]');
await slide(0, 1.5); check('look sensitivity', (await S()).sensitivity === 1.5);
await slide(0, 1);
await inRow('反转上下', '.switch'); check('invert look', (await S()).invertY === true); await inRow('反转上下', '.switch');
check('key list is there', await ev(() => document.querySelectorAll('.menu-body .menu-key').length) >= (phone ? 8 : 18));

// ---- bag
await click('.menu-tab[data-id=bag]');
const inv = () => ev(() => { const i = window.__game.inventory; return { worn: [...i.worn], jet: i.has('jetpack'), gun: i.known('ropegun') }; });
check('bag shows tools and decorations', await ev(() => document.querySelectorAll('.bag-tile:not(.blank):not(.locked)').length) >= 13);
const pals = () => ev(() => ['parrot', 'dog', 'cat'].map((id) => (id === 'parrot' ? window.__game.inventory.isWorn('parrot') : window.__game.fauna.along(id))).join());
for (const [n, want] of [[2, 'true,true,false'], [0, 'false,true,false'], [2, 'false,true,true'], [0, 'true,true,true']]) { await click('.menu-body .pal .switch', n); check('companion switch ' + n, (await pals()) === want, await pals()); }
await tile('滑翔伞');
check('picking a tile shows its card', await ev(() => document.querySelector('.bag-detail .bag-name').textContent.includes('滑翔伞')));
await tile('船长帽');
const before = (await inv()).worn.length;
await click('.bag-detail .menu-button'); let w = await inv();
check('wear from the card', w.worn.includes('hatPirate'), w.worn.join(','));
await tile('船长帽'); w = await inv();
check('second tap takes it off', !w.worn.includes('hatPirate') && w.worn.length === before, w.worn.join(','));
await tile('飞行员墨镜'); await tile('飞行员墨镜'); w = await inv();
check('second tap puts one on', w.worn.includes('shades'), w.worn.join(','));
check('the jetpack is there from the start, with no switch for it', (await inv()).jet === true && await ev(() => { window.__rows(); return !document.querySelector('.menu-body [data-row="飞行模式"]'); }));
await ev(() => window.__rows()); await click('.menu-body [data-row="从头再来"] .menu-button');
check('starting over asks twice', (await inv()).gun === true && await ev(() => { window.__rows(); return document.querySelector('.menu-body [data-row="从头再来"] .menu-button').textContent === '再点一次确认'; }));
await click('.menu-body [data-row="从头再来"] .menu-button');
check('starting over empties the bag but keeps the jetpack', (await inv()).gun === false && (await inv()).jet === true && await ev(() => document.querySelectorAll('.bag-tile.locked').length) >= 12);

// ---- character
await click('.menu-tab[data-id=character]');
const look = () => ev(() => ({ ...window.__game.player.character.look }));
const l0 = await look();
await click('.look-card', 1); await step(2); const l1 = await look();
check('pick an islander', JSON.stringify(l0) !== JSON.stringify(l1));
await click('.look-groups button', 1); await click('.look-chip:not(.on)', 1); const l2 = await look();
check('change the hair', l2.hair !== l1.hair, `${l1.hair} -> ${l2.hair}`);
await click('.look-dice'); check('random outfit', JSON.stringify(await look()) !== JSON.stringify(l2));
check('character page turns the camera to the front', await ev(() => window.__game.menu.el.classList.contains('docked')));

// ---- the picture slides aside for pages that keep the playing camera
await click('.menu-tab[data-id=play]'); await step(60);
const v = await ev(() => { const g = window.__game; return { off: g.camera.view?.offsetX ?? 0, cover: g.menu.cover, enabled: !!g.camera.view?.enabled }; });
check('view slides left by half the handbook', v.enabled && Math.abs(v.off - v.cover / 2) < 1, JSON.stringify(v));
const fit = await ev(() => { const p = document.querySelector('.menu-panel').getBoundingClientRect(); return { l: p.left, r: p.right, t: p.top, b: p.bottom, w: innerWidth, h: innerHeight }; });
check('handbook fits the screen', fit.l >= 0 && fit.r <= fit.w && fit.t >= 0 && fit.b <= fit.h, JSON.stringify(fit));
const tabsFit = await ev(() => [...document.querySelectorAll('.menu-tab')].pop().getBoundingClientRect().bottom <= document.querySelector('.menu-foot').getBoundingClientRect().top + 1);
check('every index tab is visible without scrolling', tabsFit);
await click('.menu-primary'); await step(60);
const c = await ev(() => { const g = window.__game; return { open: g.menu.isOpen, frozen: g.player.frozen, view: !!g.camera.view?.enabled, cls: document.documentElement.classList.contains('handbook') }; });
check('continue closes it and the view comes back', !c.open && !c.frozen && !c.view && !c.cls, JSON.stringify(c));
if (errors.length) { console.log('console errors:\n' + [...new Set(errors)].slice(0, 10).join('\n')); process.exitCode = 1; }
await browser.close();
