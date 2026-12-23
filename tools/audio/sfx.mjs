// Sound effect check: every recorded effect loads and is heard, and the things that make a sound in the game
// (tools, doors, fishing, drums, fireworks, the jetpack…) reach the recording meant for them. Engines follow the throttle. Run on a phone-sized
// touch page as well, because the phone plays the same sounds.
//   npm run dev   then   node tools/audio/sfx.mjs        (GAME_URL=http://localhost:4173/ for a built game)
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const exe = fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : '/opt/pw-browsers/chromium';
const URL0 = process.env.GAME_URL || 'http://localhost:5173/';
const browser = await puppeteer.launch({ executablePath: exe, headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + info : ''}`); if (!ok) process.exitCode = 1; };
// PART=takes|play|phone runs one part; they do not depend on each other and can run side by side
const part = (name) => !process.env.PART || process.env.PART === name;
const errors = [];
async function open(viewport, query) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) errors.push('REQFAIL ' + r.url()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${URL0}?auto=1&manual=1&dpr=0.3&fresh&nowarm&${query}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__game !== undefined', { timeout: 180000 });
  await page.evaluate(() => {
    const g = window.__game; g.renderEnabled = false; g.sky.timeScale = 0;
    // the effects on their own: no music, no ambience
    g.audio.setVolume('music', 0); g.audio.setVolume('ambience', 0);
    window.__plays = [];
    const orig = g.audio.engine.play.bind(g.audio.engine);
    g.audio.engine.play = (n, o) => { window.__plays.push(n); orig(n, o); };
  });
  return page;
}
const step = (page, n) => page.evaluate((n) => { const g = window.__game; for (let i = 0; i < n; i++) g.step(1 / 30); }, n);
/** loudest 125 ms of the output over the next `seconds`, in dB */
const peak = async (page, seconds = 1.2) => {
  let top = 0;
  for (let i = 0; i < Math.round(seconds * 16); i++) { top = Math.max(top, await page.evaluate(() => window.__game.audio.engine.outputLevel())); await sleep(60); }
  return 20 * Math.log10(top + 1e-6);
};
/** what was played while `run` ran (and for `wait` ms after it) */
const played = async (page, run, wait = 0) => {
  await page.evaluate((run) => { window.__plays.length = 0; new Function('g', run)(window.__game); }, run);
  if (wait) await sleep(wait);
  return page.evaluate(() => window.__plays.slice());
};

/** Gets into a vehicle, holds the throttle and reports how its engine recordings play: at rest, flat out, and after getting out. */
async function drive(page, id, keys, idle, busy) {
  await page.evaluate((id) => {
    const g = window.__game, v = g.vehicles.list.find((o) => o.spot.id === id); window.__v = v; window.__plays.length = 0;
    g.player.teleport(v.sim.x, v.sim.z + 2.2); for (let i = 0; i < 12; i++) g.step(1 / 30);
    g.vehicles.enter(v);
  }, id);
  const run = async (frames) => { for (let n = 0; n < frames; n += 6) { await step(page, 6); await sleep(200); } };
  const read = () => page.evaluate(() => { const s = window.__v.voice; return s ? { rates: s.layers.map((l) => l.src?.playbackRate.value ?? 0), gains: s.layers.map((l) => l.gain.gain.value), out: s.out.gain.value } : null; });
  await run(idle);
  const rest = await read(), start = await page.evaluate(() => window.__plays.slice());
  await page.evaluate((keys) => { for (const k of keys) window.__game.input.keys.add(k); }, keys);
  await run(busy);
  const full = await read(), db = await peak(page, 0.8);
  await page.evaluate(() => { const g = window.__game; g.input.keys.clear(); g.player.stopRide(-20, 2, 200, 0); g.vehicles.riding = null; g.player.teleport(-20, 200); });
  for (let i = 0; i < 6; i++) { await step(page, 60); await sleep(150); }
  return { rest, full, db, start, after: await read() };
}
/** Strokes one animal of each kind that can be stroked (or only `kinds`): what it plays, how loud, and how much of that is rumble. */
const stroked = (page, kinds) => page.evaluate(async (kinds) => {
  const g = window.__game, f = g.fauna, an = g.audio.engine.analyser, hz = g.audio.engine.ctx.sampleRate / an.fftSize, buf = new Float32Array(an.frequencyBinCount);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], smooth = an.smoothingTimeConstant;
  an.smoothingTimeConstant = 0;
  for (const id of [...new Set(f.animals.filter((a) => a.info.pet && a.info.voice).map((a) => a.id))].filter((id) => !kinds || kinds.includes(id))) {
    const a = f.animals.find((o) => o.id === id);
    g.player.teleport(a.x + 1, a.z); for (let i = 0; i < 6; i++) g.step(1 / 30);
    g.audio.play(id === 'cat' ? 'purr' : a.info.voice[0], { volume: 0 });     // loads the recording
    await wait(700);
    a.x = g.player.pos.x + 0.6; a.z = g.player.pos.z; a.y = g.player.pos.y;
    window.__plays.length = 0; f.stroke(a);
    const names = window.__plays.slice(), sum = { rumble: 0, body: 0, all: 0 }, t0 = performance.now();
    while (performance.now() - t0 < 2600) {
      await wait(40); an.getFloatFrequencyData(buf);
      for (let i = 1; i < buf.length; i++) { const e = 10 ** (buf[i] / 10), at = i * hz; sum.all += e; if (at < 120) sum.rumble += e; if (at > 350) sum.body += e; }
    }
    out.push({ id, names, rumble: 10 * Math.log10(sum.rumble / sum.all), body: 10 * Math.log10(sum.body / sum.all), level: 10 * Math.log10(sum.body / 60 + 1e-12) });
    f.pals?.of(a) || (a.plan = 'stand'); g.player.stopPose?.(); for (let i = 0; i < 10; i++) g.step(1 / 30);
  }
  an.smoothingTimeConstant = smooth;
  return out;
}, kinds);
const tell = (o) => `${o.id}: ${o.names.join('+')}, below 120 Hz ${o.rumble.toFixed(0)} dB of the whole, above 350 Hz ${o.body.toFixed(0)} dB, level ${o.level.toFixed(0)} dB`;
const show = (v) => v && `rate ${v.rates.map((r) => r.toFixed(2)).join('/')} level ${v.gains.map((r) => r.toFixed(2)).join('/')}`;

const NEW = ['temple_bell', 'ship_bell', 'windbell', 'chime_tube', 'gong', 'foghorn', 'arrow_hit', 'horn', 'ignition', 'creak', 'door_open', 'door_shut', 'door_slide', 'chest_open', 'treasure', 'hammer', 'ting', 'switch', 'reel', 'cast', 'page', 'paper', 'cutlery', 'plate', 'canvas', 'cannon', 'firework', 'crackle', 'burner', 'drum', 'paddle', 'clack', 'ice', 'pour', 'match', 'shot', 'bag', 'purr'];

// ---- desktop
if (part('takes') || part('play')) {
  const page = await open({ width: 640, height: 360, deviceScaleFactor: 1 }, '');
  await step(page, 30); await sleep(500);
  // how many takes each effect has, from the generated table (read from disk: a built game does not serve the source)
  const source = fs.readFileSync(new URL('../../src/audio/sounds.gen.ts', import.meta.url), 'utf8');
  const table = Object.fromEntries([...source.slice(source.indexOf('SHOTS')).split('}')[0].matchAll(/^\s+(\w+): (\d+),/gm)].map((m) => [m[1], +m[2]]));
  // every take of every new effect: the file is there, decodes, and comes out of the speakers
  const quiet = [];
  for (const name of part('takes') ? NEW : []) {
    const takes = table[name];
    check(`${name} is in the table`, takes > 0, `${takes} takes`);
    let low = 0;
    for (let v = 0; v < (takes || 1); v++) {
      await page.evaluate((name, v) => window.__game.audio.play(name, { volume: 1, variant: v }), name, v);
      await sleep(350);     // the first play only loads the sample
      await page.evaluate((name, v) => window.__game.audio.play(name, { volume: 1, variant: v }), name, v);
      const db = await peak(page, 0.6);
      if (db < -45) low++;
      quiet.push(`${name}${v + 1} ${db.toFixed(0)}`);
    }
    check(`${name} is heard`, low === 0, quiet.splice(0).join(', '));
    await sleep(250);
  }

  if (part('play')) {
  // stroking the animals: the cat purrs, the others answer in their own voice, and none of them growls (a purr that is all
  // rumble below 120 Hz was heard as the roar of a monster). First of all, before the bells ring on into it
  const pets = await stroked(page);
  check('every animal answers a hand', pets.length > 6 && pets.every((o) => o.names.length === 1 && (o.id === 'cat') === (o.names[0] === 'purr')), pets.map((o) => o.id).join(','));
  for (const o of pets) check(`stroked, no growl: ${o.id}`, o.rumble < -8 && o.body > -8, tell(o));
  // the playthings' sounds that are recordings now
  const at = 'const p = g.player.pos, s = g.play.synth; s.listen(p.x, p.y + 1.6, p.z, 0);';
  for (const [call, want] of [
    ['s.creak(p.x + 1, p.y, p.z, 0.4, 1)', 'creak'], ['s.clack(p.x + 1, p.y, p.z, 1.5, 1)', 'clack'], ['s.swash(p.x + 1, p.y, p.z, 1)', 'paddle'],
    ['s.gull(p.x + 5, p.y + 8, p.z, 1)', 'gull'], ['s.drum(p.x + 1, p.y, p.z, 0, 1); s.drum(p.x + 1, p.y, p.z, 1, 1); s.drum(p.x + 1, p.y, p.z, 2, 1)', 'drum,drum,drum'],
    ['s.temple(p.x + 2, p.y + 2, p.z)', 'temple_bell'], ['s.bell(p.x + 2, p.y + 2, p.z, 1.15, 1)', 'ship_bell'], ['s.ding(p.x + 1, p.y, p.z, 1.26, 1)', 'windbell'], ['s.tube(p.x + 1, p.y, p.z, 1.5, 1)', 'chime_tube'],
    ['s.gong(p.x + 2, p.y, p.z)', 'gong'], ['s.thunk(p.x + 2, p.y, p.z)', 'arrow_hit'],
    ['s.roar(p.x, p.y + 3, p.z, 1.15)', 'burner'], ['s.boom(p.x, p.y + 60, p.z, 1, true)', 'firework,crackle'], ['s.cannon(p.x + 20, p.y, p.z)', 'cannon'],
  ]) {
    const got = await played(page, `${at} ${call};`, 900);
    check(`synth: ${call.split('(')[0].slice(2)}`, got.join(',') === want, got.join(','));
  }
  // the great bell: its log is really swung, and the stroke is followed by a ring that still carries seconds later,
  // also above 350 Hz, which is about all a phone's speaker can play
  const rang = await page.evaluate(async () => {
    const g = window.__game, ins = g.play.instruments, b = ins.bells[0], e = g.audio.engine, an = e.analyser, f = new Float32Array(an.frequencyBinCount), hz = e.ctx.sampleRate / an.fftSize, high = [];
    g.player.teleport(b.x + 2.5, b.z + 1); for (let i = 0; i < 20; i++) g.step(1 / 30);
    window.__plays.length = 0;
    ins.ringBy({ x: b.x, y: b.y, z: b.z }, g.player.character, () => true);
    for (let i = 0; i < 200 && !window.__plays.includes('temple_bell'); i++) { g.step(1 / 30); await new Promise((r) => setTimeout(r, 5)); }
    const t0 = performance.now(), smooth = an.smoothingTimeConstant; an.smoothingTimeConstant = 0;
    while (performance.now() - t0 < 4000) { await new Promise((r) => setTimeout(r, 100)); an.getFloatFrequencyData(f); let s = 0; for (let i = Math.ceil(350 / hz); i < f.length; i++) s += 10 ** (f[i] / 10); high.push(10 * Math.log10(s + 1e-12)); }
    an.smoothingTimeConstant = smooth;
    const avg = (a, b2) => high.slice(a, b2).reduce((x, y) => x + y, 0) / (b2 - a);
    return { played: window.__plays.includes('temple_bell'), stroke: Math.max(...high.slice(0, 5)), late: avg(18, 26) };
  });
  check('the great bell rings when its log strikes', rang.played && rang.stroke > -38 && rang.late > rang.stroke - 26, `above 350 Hz: stroke ${rang.stroke.toFixed(0)} dB, two seconds later ${rang.late.toFixed(0)} dB`);
  // tools and chests
  for (const [name, want] of [['open', 'chest_open'], ['loot', 'treasure,bag'], ['piton', 'ting,ting'], ['fire', 'shot,whoosh'], ['hit', 'ting,knock'], ['glider', 'canvas,whoosh'], ['jet', 'match,whoosh']]) {
    const got = await played(page, `g.gear.onSound('${name}');`, 300);
    check(`gear: ${name}`, got.join(',') === want, got.join(','));
  }
  // houses
  for (const [name, want] of [['switch', 'switch'], ['tv', 'switch'], ['door', 'door_open'], ['shut', 'door_shut'], ['slide', 'door_slide'], ['splash', 'splash_small']]) {
    const got = await played(page, `g.villas.onSound('${name}');`, 100);
    check(`villa: ${name}`, got.join(',') === want, got.join(','));
  }
  // the handbook and the map
  let got = await played(page, 'g.menu.open();', 200);
  check('handbook opens with a page turning', got.includes('page'), got.join(','));
  await page.evaluate(() => window.__game.menu.close());
  got = await played(page, 'g.atlas.toggle();', 200);
  check('map opens with paper unfolding', got.includes('paper'), got.join(','));
  await page.evaluate(() => window.__game.atlas.toggle());

  // jetpack: the flame is heard while flying and stops on landing; the wind comes with speed
  await page.evaluate(() => { const g = window.__game; g.player.teleport(-20, 200); });
  await step(page, 20);
  const before = await page.evaluate(() => ({ jet: window.__game.audio.scape.jet.level, rush: window.__game.audio.scape.rush.level }));
  await page.evaluate(() => { const g = window.__game; g.player.startFlying(); });
  for (let r = 0; r < 4; r++) { await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 15; i++) { g.player.vel.set(14, 2, 0); g.step(1 / 30); } }); await sleep(300); }
  const flying = await page.evaluate(() => ({ state: window.__game.player.state, jet: window.__game.audio.scape.jet.level, rush: window.__game.audio.scape.rush.level }));
  const loud = await peak(page, 0.8);
  check('jetpack flame while flying', before.jet < 0.01 && flying.state === 'fly' && flying.jet > 0.25, `level ${before.jet.toFixed(2)} → ${flying.jet.toFixed(2)}, output ${loud.toFixed(0)} dB`);
  check('wind past the ears at speed', before.rush < 0.01 && flying.rush > 0.1, `level ${before.rush.toFixed(2)} → ${flying.rush.toFixed(2)}`);
  await page.evaluate(() => { const g = window.__game; g.player.stopFlying(); g.player.teleport(-20, 200); });
  for (let r = 0; r < 4; r++) { await step(page, 30); await sleep(200); }
  const after = await page.evaluate(() => ({ jet: window.__game.audio.scape.jet.level, rush: window.__game.audio.scape.rush.level }));
  check('both stop on the ground', after.jet < 0.02 && after.rush < 0.02, `jet ${after.jet.toFixed(2)}, wind ${after.rush.toFixed(2)}`);
  // engines: the recordings run, rise with the throttle, hand over from idle to running, and stop
  for (const [id, keys, idle, busy] of [['car1', ['KeyW'], 30, 72], ['boat1', ['KeyW'], 30, 72], ['heli1', ['Space'], 12, 150]]) {
    const r = await drive(page, id, keys, idle, busy), top = r.full?.rates.length - 1;
    check(`${id}: engine follows the throttle`, !!r.rest && !!r.full && r.full.rates[top] > r.rest.rates[top] * 1.15 && r.full.out > r.rest.out && r.db > -40, `${show(r.rest)} → ${show(r.full)}, output ${r.db.toFixed(0)} dB`);
    if (top > 0) { check(`${id}: idle hands over to running`, r.rest.gains[0] > r.rest.gains[1] && r.full.gains[1] > r.full.gains[0]); check(`${id}: starts with an ignition`, r.start.includes('ignition')); }
    check(`${id}: quiet once left`, r.after === null || r.after.out < 0.01, r.after ? r.after.out.toFixed(3) : 'voice gone');
  }
  const horn = await played(page, "g.vehicles.sounds.horn('car');", 50);
  check('car horn', horn.join(',') === 'horn', horn.join(','));
  }
  await page.close();
}

// ---- phone (touch, landscape): same sounds
if (part('phone')) {
  const page = await open({ width: 740, height: 360, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, 'touch');
  await step(page, 30); await sleep(500);
  check('phone mode', await page.evaluate(() => document.documentElement.classList.contains('touch')));
  let low = [];
  for (const name of ['temple_bell', 'ship_bell', 'windbell', 'gong', 'chest_open', 'hammer', 'canvas', 'firework', 'drum', 'paddle', 'door_open', 'switch']) {
    await page.evaluate((name) => window.__game.audio.play(name, { volume: 1, variant: 0 }), name);
    await sleep(350);
    await page.evaluate((name) => window.__game.audio.play(name, { volume: 1, variant: 0 }), name);
    const db = await peak(page, 0.6);
    if (db < -45) low.push(`${name} ${db.toFixed(0)}`);
  }
  const [cat] = await stroked(page, ['cat']);
  check('phone: the cat purrs softly when stroked', cat.names[0] === 'purr' && cat.rumble < -15 && cat.body > -6, tell(cat));
  check('phone: effects are heard', low.length === 0, low.join(', '));
  const got = await played(page, "g.gear.onSound('open'); g.villas.onSound('door'); g.menu.open();", 300);
  check('phone: chest, door and handbook sounds', ['chest_open', 'door_open', 'page'].every((n) => got.includes(n)), got.join(','));
  await page.evaluate(() => window.__game.menu.close());
  const car = await drive(page, 'car1', ['KeyW'], 30, 72);
  check('phone: car engine follows the throttle', car.full?.rates[1] > car.rest?.rates[1] * 1.15 && car.db > -40, `${show(car.rest)} → ${show(car.full)}, output ${car.db.toFixed(0)} dB`);
  await page.close();
}

check('no errors in the console', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
