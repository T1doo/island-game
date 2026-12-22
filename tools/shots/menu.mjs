// Screenshots of every menu page. Usage: node tools/shots/menu.mjs <prefix> [width] [height] [touch] ["<query>"]
//   node tools/shots/menu.mjs desk 1280 720
//   node tools/shots/menu.mjs phone 844 390 touch "give&fresh"
// Saves shots/<prefix>-<tab>.png (plus -2, -3… when the page scrolls) and reports anything that overflows sideways.
import puppeteer from 'puppeteer-core';

const [prefix = 'menu', width = '1280', height = '720', touch = '', query = 'give&fresh'] = process.argv.slice(2);
const W = +width, H = +height, phone = touch === 'touch';
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--window-size=${W},${H}`, '--hide-scrollbars'],
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: +(process.env.DPR || 1), isMobile: phone, hasTouch: phone, isLandscape: W > H });
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?auto=1&manual=1&nosound&freeze&t=10&${query}`, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
await new Promise((r) => setTimeout(r, 1200));
const step = (n) => page.evaluate((n) => { const g = window.__game; g.renderEnabled = false; for (let i = 0; i < n - 1; i++) g.step(1 / 30); g.renderEnabled = true; g.step(1 / 30); }, n);
const only = (process.env.TABS || '').split(',').filter(Boolean);
const tabs = await page.evaluate(() => [...document.querySelectorAll('.menu-tab')].map((b) => b.dataset.id || b.textContent));
const ids = await page.evaluate(() => window.__game.menu.tabs.map((t) => t.id));
console.log('tabs:', tabs.join(' '), '|', ids.join(' '));
for (const id of ids) {
  if (only.length && !only.includes(id)) continue;
  await page.evaluate((id) => window.__game.menu.open(id), id);
  await step(45);
  await new Promise((r) => setTimeout(r, 500));
  const info = await page.evaluate(() => {
    const body = document.querySelector('.menu-body'), panel = document.querySelector('.menu-panel').getBoundingClientRect();
    const wide = [...document.querySelectorAll('.menu-panel *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > panel.right + 1 || r.left < panel.left - 1); }).map((e) => e.className || e.tagName);
    return { scroll: body.scrollHeight, view: body.clientHeight, wide: [...new Set(wide)].slice(0, 6) };
  });
  const pages = Math.min(+(process.env.PAGES || 4), Math.ceil(info.scroll / Math.max(1, info.view) - 0.05));
  for (let i = 0; i < pages; i++) {
    await page.evaluate((y) => { document.querySelector('.menu-body').scrollTop = y; }, i * (info.view - 30));
    await new Promise((r) => setTimeout(r, 150));
    await page.screenshot({ path: `shots/${prefix}-${id}${i ? '-' + (i + 1) : ''}.png` });
  }
  console.log(id, JSON.stringify(info));
}
await browser.close();
