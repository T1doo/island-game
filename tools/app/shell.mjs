// The outer page (index.html) and its way back. Serve a built copy, then  GAME_URL=http://localhost:4174/ node tools/app/shell.mjs [part…]
//   quick  nothing of the game is loaded: what happens when the island does not answer, fails, crashes twice, or is asked for alone
//   play   a real start: saves, address, focus, full screen, mouse, the way back when loading fails
//   swap   the island is taken away and put back twice: the memory must come back (SwiftShader, a few minutes)
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
import { island } from './frame.mjs';
const URL_ = process.env.GAME_URL || 'http://localhost:4174/', parts = process.argv.length > 2 ? process.argv.slice(2) : ['quick', 'play', 'swap'];
let bad = 0;
const say = (name, ok, more = '') => { console.log(ok ? 'PASS' : 'FAIL', name, more); if (!ok) bad++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'],
});
// `script`: what stands in for the island's own code; `saves`: what is in the storage before the first page
const visit = async ({ script, query = '', saves = {}, times = 1 }) => {
  const context = await browser.createBrowserContext(), page = await context.newPage();
  await page.setViewport({ width: 640, height: 360 });
  if (script !== undefined) {
    await page.setRequestInterception(true);
    page.on('request', (r) => (/assets\/island-.*\.js/.test(r.url()) ? r.respond(script === null ? { status: 404 } : { contentType: 'text/javascript', body: script }) : r.continue()));
  }
  await page.goto(`${URL_}favicon.ico`);
  await page.evaluate((s) => { for (const k in s) localStorage.setItem(k, s[k]); }, saves);
  for (let i = 0; i < times; i++) { await page.goto(URL_ + query); await wait(1200); }
  return { page, context, inside: island(page) !== page.mainFrame(), url: page.url() };
};
const HELLO = 'parent.__shell?.hello();';

if (parts.includes('quick')) {
  const v = async (name, want, how, more) => { const o = await visit(how); const extra = more ? await more(o) : true; say(name, o.inside === want && extra, `${o.url} ${extra === true ? '' : extra}`); await o.context.close(); };
  await v('an island that answers stays inside', true, { script: `${HELLO}parent.__shell?.ready()` });
  await v('the address reaches the island', true, { script: HELLO, query: '?pos=1,2&touch' }, async (o) => island(o.page).url().endsWith('island.html?pos=1,2&touch'));
  await v('no answer: the page without the shell', false, { script: '' });
  await v('its code is missing: the page without the shell', false, { script: null }, (o) => o.url.endsWith('/island.html'));
  await v('its code throws: the page without the shell', false, { script: 'throw new Error("no")' });
  await v('it reports a failure: the page without the shell', false, { script: `${HELLO}parent.__shell?.failed("no memory")`, query: '?pos=1,2' }, (o) => o.url.endsWith('/island.html?pos=1,2'));
  await v('after that the next start goes straight there', false, { script: HELLO, saves: { 'island.shell.off': String(Date.now() - 1000) } });
  await v('a day later the shell is tried again', true, { script: HELLO, saves: { 'island.shell.off': String(Date.now() - 90000000) } });
  await v('two starts that never finished are allowed', true, { script: HELLO, times: 2 });
  await v('the third goes without the shell', false, { script: HELLO, times: 3 });
  await v('finished starts are not counted', true, { script: `${HELLO}parent.__shell?.ready()`, times: 4 });
  await v('?noshell', false, { script: HELLO, query: '?noshell' }); await v('?auto', false, { script: HELLO, query: '?auto=1' });
}

if (parts.includes('play')) {
  const saves = { 'island.look.v1': '{}', 'island.settings.v1': '{"invertY":true}', 'some.old.save': 'kept' };
  const { page, context, inside } = await visit({ query: '?nowarm', saves });
  await page.waitForFunction('window.__game !== undefined', { timeout: 400000, polling: 250 });
  const game = island(page), ev = (f) => game.evaluate(f);
  say('the game runs inside the shell', inside && game !== page.mainFrame());
  await wait(500);
  const box = await (await game.$('#start-btn')).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await game.waitForFunction('window.__game.running && window.__game.handy', { timeout: 120000 });
  say('old saves are read and untouched', await ev(() => __game.settings.data.invertY === true && localStorage.getItem('some.old.save') === 'kept'));
  say('sound is on', await ev(() => { const a = __game.audio, c = a.ctx ?? a.context; return !c || c.state === 'running'; }));
  const from = await ev(() => __game.player.pos.toArray());
  await page.keyboard.down('KeyW'); await game.waitForFunction((x, z) => Math.hypot(__game.player.pos.x - x, __game.player.pos.z - z) > 0.5, { timeout: 60000 }, from[0], from[2]).catch(() => {}); await page.keyboard.up('KeyW');
  say('keys reach the game without another click', await ev(`Math.hypot(__game.player.pos.x - ${from[0]}, __game.player.pos.z - ${from[2]}) > 0.5`));
  await page.mouse.click(400, 170); await game.waitForFunction('__game.input.locked', { timeout: 20000 }).catch(() => {});
  say('the mouse is taken', await ev(() => __game.input.locked));
  await ev(() => __game.touch.toggleFullscreen()); await wait(2500);
  say('full screen belongs to the outer page', await page.evaluate(() => document.fullscreenElement === document.documentElement) && await ev(() => __game.touch.isFullscreen));
  await ev(() => __game.touch.toggleFullscreen()); await wait(2500);
  say('and is left again', await ev(() => !__game.touch.isFullscreen));
  await ev(() => __game.menu.open('settings')); say('Back closes the menu', await page.evaluate(() => window.__appBack()) && await ev(() => !__game.menu.isOpen));
  await context.close();
}

if (parts.includes('swap')) {
  const { page, context } = await visit({ query: '?nowarm', saves: { 'island.look.v1': '{}' } }), cdp = await page.createCDPSession();
  const processes = () => { const kids = execFileSync('ps', ['-eo', 'rss,args']).toString().split('\n').filter((l) => l.includes(browser.process().spawnargs.find((a) => a.startsWith('--user-data-dir')) ?? 'chrome')); const of = (k) => Math.round(Math.max(0, ...kids.filter((l) => l.includes(`--type=${k}`)).map((l) => parseInt(l))) / 1024); return { gpu: of('gpu-process'), renderer: of('renderer') }; };
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); return page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1048576)); };
  for (let round = 1; round <= 2; round++) {
    const t = Date.now();
    await page.waitForFunction('window.__game !== undefined', { timeout: 400000, polling: 250 });
    const took = Math.round((Date.now() - t) / 1000);
    // everything that listens on the outer page has been set up and used once
    await island(page).evaluate(() => { document.querySelector('#start-btn').click(); }); await wait(8000);
    const full = await heap();
    await page.evaluate(() => { __shell.close(); }); await wait(4000);
    const left = await heap();
    say(`round ${round}: the island's memory comes back`, left < 40, `script ${full} to ${left} MB, processes now ${JSON.stringify(processes())}, loaded in ${took} s`);
    if (round < 2) await page.evaluate(() => { __shell.go('island.html?nowarm'); });
  }
  await context.close();
}
await browser.close();
console.log(bad ? `${bad} FAILED` : 'OK');
process.exit(bad ? 1 : 0);
