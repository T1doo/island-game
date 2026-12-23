// Pictures of the start screen without loading the game: the models never arrive, the progress is set by hand.
//   node tools/splash/look.mjs [prefix]      (with npm run dev running) -> shots/<prefix>-<size>-<way>.png
import puppeteer from 'puppeteer-core';
const prefix = process.argv[2] || 'splash';
const only = process.env.ONLY?.split(',');
const SIZES = { desk: [1600, 900, false, +(process.env.DPR || 1)], phone: [844, 390, true, 2], tablet: [1024, 768, true, 1], wide: [1720, 720, false, 1], small: [640, 360, true, 2], upright: [390, 844, true, 1] };
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
for (const [name, [w, h, touch, dpr]] of Object.entries(SIZES)) {
  if (only && !only.includes(name)) continue;
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  page.on('console', (m) => { if (m.type() !== 'debug') console.log(name, m.text().slice(0, 200)); });
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr });
  await page.setRequestInterception(true);
  page.on('request', (r) => { if (!/^\/(models|textures|data|villa|audio)\//.test(new URL(r.url()).pathname)) r.continue(); });
  await page.goto(`${process.env.GAME_URL || 'http://localhost:5173/'}?noshell&livesea${touch ? '&touch' : ''}`, { waitUntil: 'domcontentloaded' });
  // the "turn your phone" card is made by the game, which is not loaded here: the same markup
  if (h > w) await page.evaluate(() => { const d = document.createElement('div'); d.id = 'rotate'; d.innerHTML = '<div class="rotate-inner"><div class="rotate-title">请把手机横过来</div><div class="rotate-sub">海岛要横着屏幕玩。如果转过来没有反应，请先关掉手机的“竖屏锁定”。</div><button type="button" class="rotate-go">点这里横屏全屏</button></div>'; document.body.append(d); });
  await page.waitForSelector('.splash-sea.on', { timeout: 20000 }).catch(() => console.log(name, 'the sea did not start'));
  for (const way of [0.45, 1]) {
    await page.evaluate((f) => {
      const root = document.getElementById('splash'), b = document.getElementById('start-btn');
      document.getElementById('load-bar').style.transform = `scaleX(${f})`; root.style.setProperty('--way', f);
      document.getElementById('load-label').textContent = '正在加载植被…';
      if (f === 1) { root.classList.add('ready'); b.disabled = false; }
    }, way);
    await new Promise((r) => setTimeout(r, 3300));
    await page.screenshot({ path: `shots/${prefix}-${name}-${way}.png` });
  }
  await page.close();
}
await browser.close();
