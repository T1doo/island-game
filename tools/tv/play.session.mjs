// Plays the televisions: list, keys, a live station, leaving, a film, no network, a blocked platform.
// node tools/shots/session.mjs tools/tv/play.session.mjs "nosound&freeze&t=10&fresh"        (phone: PHONE=1)
// Needs a network that reaches YouTube and bilibili. Shots: shots/tv-*.png
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export default async ({ page, run, shot }) => {
  const phone = !!process.env.PHONE, tag = phone ? 'tv-phone' : 'tv';
  if (phone) {          // turning into a phone loads the page again
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: true });
    await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
  }
  let bad = 0;
  const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info}`); if (!ok) { bad++; process.exitCode = 1; } };
  const step = (n = 1, dt = 1 / 30) => run((g, n, dt) => { g.renderEnabled = false; for (let i = 0; i < n; i++) g.step(dt); g.renderEnabled = true; }, n, dt);
  const draw = () => run((g) => { g.frame = 19; g.step(0.001); });
  const key = async (k) => { await page.keyboard.down(k); await step(1); await page.keyboard.up(k); await step(1); };
  const state = () => run((g) => { const s = g.villas.villas[0].screens; return { open: g.tv.isOpen, near: g.tv.near, frozen: g.player.frozen, on: s.map((x) => x.station), film: s.some((x) => x.film), prompt: g.interact.prompt?.text ?? '', hint: g.interact.hint, status: document.querySelector('.tv-status').textContent, frames: document.querySelectorAll('.tv-glass iframe').length, notice: document.body.innerText.match(/收不到「.*/)?.[0] ?? '', menu: g.menu.isOpen }; });
  const press = async (text) => {
    const box = await page.evaluate((text) => { const b = [...document.querySelectorAll('.tv-row, .tv-btn, .tv-off, .tv-x')].find((e) => e.offsetParent && (e.querySelector('.tv-row-name') ?? e).textContent === text); b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, text);
    if (phone) await page.touchscreen.tap(...box); else await page.mouse.click(...box);
  };
  const until = async (fn, ms) => { for (let t = 0; t < ms; t += 400) { await step(1); const s = await state(); if (fn(s)) return s; await wait(400); } return state(); };

  await run(async (g) => { const v = g.villas.villas[0]; await g.villas.warm({ x: v.site.x, y: 0, z: v.site.z }); });
  await run((g) => {
    const v = g.villas.villas[0], sc = v.screens[0], p = sc.at.clone().addScaledVector(sc.n, 1.3);
    v.group.localToWorld(p);
    g.player.teleport(p.x, p.z); g.player.pos.y = v.group.position.y + 0.02;
    g.rig.yaw = Math.atan2(sc.n.x, sc.n.z) + v.site.rot * Math.PI / 2; g.player.yaw = g.rig.yaw + Math.PI; g.rig.pitch = 0.1; g.rig.dist = 3; g.rig.snap();
  });
  await step(20);
  let s = await state();
  check('the set offers itself', s.prompt === '打开电视', JSON.stringify(s));

  if (phone) await run((g) => g.input.tap('KeyE')); else await page.keyboard.down('e');
  await step(1); if (!phone) await page.keyboard.up('e');
  await step(1); s = await state();
  check('the list opens, nothing is loaded yet', s.open && s.frozen && s.frames === 0 && !(await page.$('script[src*=youtube]')));
  await draw(); await wait(300); await shot(`${tag}-list`);
  if (phone) {
    const top = () => page.evaluate(() => document.querySelector('.tv-body').scrollTop), c = await page.createCDPSession(), a = await top();
    const finger = (type, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: 400, y }] : [] });
    await finger('touchStart', 300);
    for (let y = 290; y > 100; y -= 15) { await finger('touchMove', y); await wait(30); }
    await finger('touchEnd'); await wait(500);
    const b = await top();
    check('a finger scrolls the list', b > a + 80, `${a} > ${b}`);
  }
  if (!phone) {
    const at = () => page.evaluate(() => document.querySelector('.tv-row.on .tv-row-name').textContent);
    const a = await at(); await key('ArrowDown'); const b = await at(); await key('d'); const c = await at();
    check('keys move through the list', new Set([a, b, c]).size === 3, [a, b, c].join(' > '));
  }

  // first with YouTube out of reach, before its script has been loaded
  const stop = (q) => (/youtube|ytimg/.test(q.url()) ? q.abort() : q.continue());
  await page.setRequestInterception(true); page.on('request', stop);
  await press('公视新闻'); await step(30); s = await until((x) => !x.open, 20000);
  check('platform blocked: a film instead', !s.open && s.film && s.notice.includes('公视新闻'), s.notice);
  page.off('request', stop); await page.setRequestInterception(false);
  await step(20); await run((g) => g.input.tap('KeyE')); await step(2);

  await press('凤凰卫视'); await step(30); s = await until((x) => x.status === '直播中', 20000);
  check('a live station plays', s.status === '直播中' && s.frames === 1, JSON.stringify(s));
  const r = await page.evaluate(() => { const g = document.querySelector('.tv-glass').getBoundingClientRect(), b = document.querySelector('.tv-rail').getBoundingClientRect(); return { w: g.width, h: g.height, ratio: g.width / g.height, clear: b.left >= g.right, inside: g.top >= 0 && g.left >= 0 && g.bottom <= innerHeight }; });
  check('the picture is 16:9, big enough and uncovered', Math.abs(r.ratio - 16 / 9) < 0.03 && r.h > 200 && r.w > 200 && r.clear && r.inside, JSON.stringify(r));
  await draw(); await wait(5000); await shot(`${tag}-live`);

  await press('离开'); await step(30); s = await state();
  check('leaving a YouTube station ends it and gives the game back', !s.open && !s.frozen && s.frames === 0 && s.near === 0 && !s.menu && s.on[0] === 'phoenix', JSON.stringify(s));
  await draw(); await shot(`${tag}-card`);
  const open = async () => { await run((g) => g.input.tap('KeyE')); await step(2); };
  await open();
  await press('CCTV-13 新闻频道'); await step(30); s = await until((x) => x.status === '直播中' || x.notice, 20000);
  check('the first station, on bilibili, plays', s.status === '直播中' && s.frames === 1, JSON.stringify(s));
  await draw(); await wait(5000); await shot(`${tag}-bili`);
  await press('边走边看'); await step(30); s = await state();
  check('leaving a bilibili station: it plays on, the game is back', !s.open && !s.frozen && s.frames === 1 && s.near === 0 && !s.menu && s.prompt === '坐近看或换台', JSON.stringify(s));
  await open(); await step(30); s = await state();
  check('E sits down close to it again', s.open && s.near === 1 && s.frames === 1);
  await press('换台'); await step(2); s = await state();
  check('changing stations stops the stream and shows the list', s.open && s.frames === 0);
  await page.setOfflineMode(true); await press('NHK World'); await step(3); s = await state();
  check('no network: a film instead', !s.open && s.film && s.notice.includes('没有网络'), s.notice);
  await page.setOfflineMode(false);

  await draw(); await shot(`${tag}-film`);
  await open(); await press('关掉电视'); await step(2); s = await state();
  check('the set goes off', !s.open && s.on.every((x) => !x), JSON.stringify(s));
  console.log(bad ? `${bad} failed` : 'all passed');
};
