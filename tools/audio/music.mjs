// Music check: every track loads and plays, day and night sets follow the clock, no track repeats before the
// others have played, talking pulls the music down, and the sound panel fits a phone screen.
//   npm run dev   then   node tools/audio/music.mjs        (GAME_URL=http://localhost:4173/ for a built game)
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const exe = fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : '/opt/pw-browsers/chromium';
const URL0 = process.env.GAME_URL || 'http://localhost:5173/';
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
const errors = [];
async function open(viewport, query) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) errors.push('REQFAIL ' + r.url()); });
  await page.goto(`${URL0}?auto=1&manual=1&dpr=0.3&${query}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
  await page.evaluate(() => { const g = window.__game; g.renderEnabled = false; g.sky.timeScale = 0; });
  return page;
}
const step = (page, n) => page.evaluate((n) => { const g = window.__game; for (let i = 0; i < n; i++) g.step(1 / 30); }, n);
const level = async (page, seconds = 1.5) => {
  let sum = 0; const n = Math.round(seconds * 8);
  for (let i = 0; i < n; i++) { sum += (await page.evaluate(() => window.__game.audio.engine.outputLevel())) ** 2; await sleep(125); }
  return 10 * Math.log10(sum / n + 1e-12);
};
/** Skip to the next track and wait until it is really playing; returns its name line. */
async function nextTrack(page) {
  await page.evaluate(() => window.__game.audio.skipTrack());
  for (let i = 0; i < 80; i++) {
    await step(page, 15); await sleep(120);
    const t = await page.evaluate(() => { const m = window.__game.audio.music; return m.nowPlaying && m.el && !m.el.paused && m.el.currentTime > 0.05 ? m.nowPlaying : ''; });
    if (t) return t;
  }
  return '';
}

// ---- desktop: files, sets, order, ducking
const page = await open({ width: 900, height: 500, deviceScaleFactor: 1 }, '');
// the track table, straight from the source
const src = fs.readFileSync(new URL('../../src/audio/sounds.gen.ts', import.meta.url), 'utf8');
const table = Object.fromEntries([...src.matchAll(/^  (\w+): (\{"title".*\}),$/gm)].map((m) => [m[1], JSON.parse(m[2])]));
const names = Object.keys(table);
check('track table', names.length >= 8 && names.every((n) => table[n].author && table[n].mood), `${names.length} tracks`);
const files = await page.evaluate(async (names) => {
  const out = {};
  for (const n of names) {
    out[n] = await new Promise((res) => { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => res(a.duration); a.onerror = () => res(-1); a.src = `audio/music/${n}.mp3`; });
  }
  return out;
}, names);
for (const n of names) check(`file ${n}`, Math.abs(files[n] - table[n].duration) < 1.5, `${files[n].toFixed(1)} s, table says ${table[n].duration}`);

// only the music is audible for the level checks
await page.evaluate(() => { const a = window.__game.audio; a.setVolume('ambience', 0); a.setVolume('sfx', 0); a.setVolume('voice', 0); window.__game.sky.time = 10; });
await step(page, 150); await sleep(1500); await step(page, 30);
const first = await page.evaluate(() => window.__game.audio.music.nowPlaying);
check('music starts by itself within a few seconds', !!first, first);
const title = (line) => line.split(' · ')[0];
const moodOf = (line) => (Object.values(table).find((t) => t.title === title(line)) ?? {}).mood;
check('credit shown with the title', / · Kevin MacLeod$/.test(first), first);

const day = Object.values(table).filter((t) => t.mood === 'day').length, night = names.length - day;
const heard = [first];
for (let i = 0; i < day; i++) heard.push(await nextTrack(page));
check('daytime plays the day set', heard.every((h) => moodOf(h) === 'day'), heard.map(title).join(' | '));
check('every day track once before any repeats', new Set(heard.slice(0, day)).size === day, `${new Set(heard.slice(0, day)).size} of ${day}`);
check('no track twice in a row', heard.every((h, i) => i === 0 || h !== heard[i - 1]));
await sleep(1500);
const loud = await level(page);
check('music is audible', loud > -45, `${loud.toFixed(1)} dB`);

// talking: the music drops, then returns
await page.evaluate(() => window.__game.audio.duck(0.3, 2.5));
await step(page, 3); await sleep(600);
const ducked = await level(page, 1.2);
await sleep(1200); await step(page, 3); await sleep(2500);
const back = await level(page);
check('talking pulls the music down', loud - ducked > 5, `${loud.toFixed(1)} → ${ducked.toFixed(1)} dB`);
check('and it comes back', Math.abs(back - loud) < 4, `${back.toFixed(1)} dB`);
check('voice bus exists with its own volume', await page.evaluate(() => { const a = window.__game.audio; a.setVolume('voice', 0.6); return !!a.engine.output('voice') && a.getVolume('voice') === 0.6 && a.engine.bus('voice').gain !== a.engine.bus('sfx').gain; }));

await page.evaluate(() => { window.__game.sky.time = 21; });
const dusk = [];
for (let i = 0; i < night; i++) dusk.push(await nextTrack(page));
check('after sunset the laid-back set plays', dusk.every((h) => moodOf(h) === 'night') && new Set(dusk).size === night, dusk.map(title).join(' | '));

// the corner panel on a desktop screen
await page.evaluate(() => { window.__game.renderEnabled = true; window.__game.step(1 / 30); document.querySelector('.audio-btn').click(); });
await sleep(400);
fs.mkdirSync('shots', { recursive: true });
await page.screenshot({ path: 'shots/music-panel.png' });
await page.close();

// ---- phone: the panel has one more row now and must still fit a small landscape screen
const phone = await open({ width: 740, height: 360, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true }, 'touch');
await phone.evaluate(() => { window.__game.audio.unlock(); });
await step(phone, 150); await sleep(1500); await step(phone, 30);
await phone.evaluate(() => { window.__game.renderEnabled = true; window.__game.step(1 / 30); document.querySelector('.audio-btn').click(); });
await sleep(400);
const box = await phone.evaluate(() => { const r = document.querySelector('.audio-panel').getBoundingClientRect(); const rows = document.querySelectorAll('.audio-row').length; return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, rows, h: innerHeight, w: innerWidth, playing: window.__game.audio.music.nowPlaying }; });
check('phone: music plays', !!box.playing, box.playing);
check('phone: sound panel fits the screen', box.top >= 0 && box.bottom <= box.h && box.left >= 0 && box.right <= box.w && box.rows === 5, JSON.stringify(box));
await phone.screenshot({ path: 'shots/music-panel-phone.png' });
await phone.close();

if (errors.length) { console.log('console:\n' + [...new Set(errors)].slice(0, 15).join('\n')); process.exitCode = 1; }
await browser.close();
