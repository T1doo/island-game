// End-to-end test of the Android app on an emulator or a phone connected with adb (run by .github/workflows/android.yml).
// It installs the debug installer, starts the game, then plays the part of the live site: serves a newer build
// from this machine and checks that the app downloads it, restarts into it, keeps the saves, still has it after
// being closed, and goes back to its own copy when a build fails to start.
//
// With LIVE_APK (a debug installer of the version that is live now) it first plays somebody who has that version and saves in
// it: the app updates itself to this build, then this build's installer is put over it, and the saves must be there each time.
//
// Usage: npm run android && (cd android && ./gradlew assembleDebug) && node tools/app/device-test.mjs
// Needs Node 24 (built-in WebSocket) and adb on the PATH or in $ANDROID_HOME/platform-tools.
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const APK = process.argv[2] || join(root, 'android/app/build/outputs/apk/debug/app-debug.apk');
const LIVE_APK = process.env.LIVE_APK;
const APP = 'io.github.t1doo.island';
const PORT = 8099;
const HOST = 'http://127.0.0.1:' + PORT + '/';      // on the device; `adb reverse` below carries it to this machine
const shots = join(root, 'shots');
mkdirSync(shots, { recursive: true });

const adbBin = process.env.ANDROID_HOME && existsSync(join(process.env.ANDROID_HOME, 'platform-tools/adb')) ? join(process.env.ANDROID_HOME, 'platform-tools/adb') : 'adb';
const adb = (...args) => execFileSync(adbBin, args, { maxBuffer: 64 << 20 });
const sh = (cmd) => adb('shell', cmd).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
let failed = 0;
const check = (name, ok, detail = '') => { log(ok ? 'PASS' : 'FAIL', name, detail); if (!ok) failed++; };
const screen = (name) => { try { writeFileSync(join(shots, `device-${name}.png`), adb('exec-out', 'screencap', '-p')); } catch (e) { log('no screenshot', e.message); } };
// Two pictures each time: the whole screen as the device shows it (black on emulator images that do not draw,
// such as the slim "atd" ones) and the page as the WebView rendered it.
const shot = async (name) => {
  screen(name);
  try { writeFileSync(join(shots, `device-${name}-page.jpg`), Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }, 20000)).data, 'base64')); } catch (e) { log('no page picture', e.message); }
};

// ---------------------------------------------------------------- the builds the "site" will serve
const dist = join(root, 'dist');
const own = JSON.parse(readFileSync(join(dist, 'app-manifest.json'), 'utf8'));
const work = join(tmpdir(), 'island-device-test');
rmSync(work, { recursive: true, force: true });
const makeSite = (name, build, html) => {
  const dir = join(work, name);
  cpSync(dist, dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html);
  execFileSync(process.execPath, [join(root, 'tools/app/manifest.mjs'), dir, String(build)]);
  return dir;
};
const page = readFileSync(join(dist, 'index.html'), 'utf8');
const NEWER = own.build + 1000, BROKEN = own.build + 2000;
const sites = {
  newer: makeSite('newer', NEWER, page.replace('<head>', '<head>\n    <meta name="device-test" content="newer" />')),
  // a build whose page never runs the game, so it never reports that it loaded
  broken: makeSite('broken', BROKEN, '<!doctype html><html><head><meta name="device-test" content="broken" /></head><body>broken build</body></html>'),
};
let serving = LIVE_APK ? dist : sites.newer;
const requests = [];
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[/\\]+/, '');
  const file = join(serving, path);
  requests.push(path);
  if (!file.startsWith(serving) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Length': statSync(file).size });
  createReadStream(file).pipe(res);
}).listen(PORT, '127.0.0.1');

// ---------------------------------------------------------------- talking to the page inside the app
let ws, nextId = 0;
const pending = new Map();
async function connect() {
  ws?.close();
  for (let i = 0; i < 90; i++) {
    try {
      const pid = sh(`pidof ${APP}`).split(/\s+/)[0];
      if (pid) {
        adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
        const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
        const target = targets.find((t) => t.type === 'page' && t.url.startsWith('https://localhost'));
        if (target) {
          ws = new WebSocket(target.webSocketDebuggerUrl);
          await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('socket')); });
          ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d); pending.delete(d.id); };
          return;
        }
      }
    } catch { /* not up yet */ }
    await sleep(1000);
  }
  throw new Error('the app did not show its page');
}
function send(method, params, timeout) {
  return new Promise((res, rej) => {
    const id = ++nextId;
    const timer = setTimeout(() => { pending.delete(id); rej(new Error('timed out: ' + method + ' ' + JSON.stringify(params).slice(0, 80))); }, timeout);
    pending.set(id, (d) => {
      clearTimeout(timer);
      if (d.error || d.result?.exceptionDetails) rej(new Error(JSON.stringify(d.error ?? d.result.exceptionDetails).slice(0, 400)));
      else res(d.result);
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
const js = async (expression, timeout = 120000) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeout)).result.value;
// the game is in a frame of that page (src/app/host.ts); older versions and the way back are the page themselves
const game = (expression, timeout) => js(`(document.querySelector('iframe')?.contentWindow ?? window).eval(${JSON.stringify(expression)})`, timeout);
const native = (method, options = {}) => js(`Capacitor.nativePromise('LiveUpdate', '${method}', ${JSON.stringify(options)})`, 300000);
// While the game loads: its status line, the app's memory, and this machine's memory (an emulator keeps the pictures
// and shapes meant for the graphics chip in its own process here, so it can run out while the "phone" has plenty).
const run = (bin, args) => new Promise((res) => execFile(bin, args, { timeout: 15000, maxBuffer: 16 << 20 }, (err, out) => res(err ? '' : out.toString().trim())));
function watchLoading() {
  let busy = false, last = '';
  const look = async () => {
    if (busy) return;
    busy = true;
    const label = await game(`document.getElementById('load-label')?.textContent`, 4000).catch(() => 'page busy');
    const [mem, emulator, app] = await Promise.all([
      run('free', ['-m']), run('ps', ['-C', 'qemu-system-x86_64-headless,qemu-system-x86_64,qemu-system-x86', '-o', 'rss=']),
      run(adbBin, ['shell', `dumpsys meminfo ${APP} | grep "TOTAL PSS"; for p in $(pgrep -f webview.*sandboxed); do grep VmRSS /proc/$p/status; done; grep MemAvailable /proc/meminfo`]),
    ]);
    const line = `${label} | this machine free: ${mem.split('\n')[1]?.split(/\s+/)[6] ?? '?'} MB, emulator: ${emulator ? Math.round(emulator.split('\n').reduce((a, v) => a + +v, 0) / 1024) + ' MB' : 'not running'} | app: ${app.replace(/\s+/g, ' ') || 'no answer'}`;
    if (line !== last) log('  loading:', line);
    last = line;
    busy = false;
  };
  const timer = setInterval(look, 10000);
  look();
  return () => clearInterval(timer);
}
async function until(expression, seconds, what) {
  // by the clock: while the page is busy every question takes its full five seconds
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    try { const v = await game(expression, 5000); if (v) return v; } catch { await connect().catch(() => {}); }
    await sleep(1000);
  }
  throw new Error('waited too long for ' + what);
}
// (asked only once the page is there: right after a start it may still be blank, which would look like no marker)
const marker = async () => {
  await until(`parent.document.readyState !== 'loading' && !!parent.document.body?.textContent.trim()`, 90, 'the page to open');
  return js(`document.querySelector('meta[name=device-test]')?.content ?? ''`);
};
const LOADED = `(() => { const l = document.getElementById('load-label')?.textContent ?? ''; return l.startsWith('出错了') ? l : document.getElementById('start-btn')?.disabled === false ? 'ready' : ''; })()`;
const start = () => { sh(`am start -n ${APP}/.MainActivity`); };
const restart = async () => { ws?.close(); sh(`am force-stop ${APP}`); await sleep(1500); start(); await sleep(2500); await connect(); };

// ---------------------------------------------------------------- the test
try {
  log('installing', APK);
  try { adb('uninstall', APP); } catch { /* not installed */ }
  adb('install', '-r', LIVE_APK || APK);
  adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
  log('WebView on the device:', sh('dumpsys webviewupdate | grep "Current WebView package" || true'));
  sh('settings put secure immersive_mode_confirmations confirmed');   // no "viewing full screen" card over the pictures
  sh('settings put global hide_error_dialogs 1');                     // nor "Quickstep isn't responding", which takes the Back key
  sh('logcat -c');
  start();
  await connect();

  // 0. somebody who has the version that is live now, with saves in it
  if (LIVE_APK) {
    await until(`!!document.querySelector('.app-version')`, 120, 'the version line of the live version');
    const live = await native('info');
    check('the live version is older than this build', live.build < own.build, JSON.stringify(live));
    let watched = watchLoading();
    check('the live version loads', await until(LOADED, 600, 'the live version to load').finally(watched) === 'ready');
    const SAVES = { 'island.settings.v1': '{"invertY":true}', 'island.play.v1': '{"race.best":61.5}', 'device-test-old': '海岛存档 kept' };
    await js(`(() => { const s = ${JSON.stringify(SAVES)}; for (const k in s) localStorage.setItem(k, s[k]); })()`);
    const before = JSON.parse(await js(`JSON.stringify(localStorage)`));
    // the running game may add entries of its own to a save; what was in it must be there with the same value
    const same = (was, is) => {
      if (was === is) return true;
      try { const a = JSON.parse(was), b = JSON.parse(is); return Object.keys(a).every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k])); } catch { return false; }
    };
    const kept = async (when) => {
      const now = JSON.parse(await js(`JSON.stringify(localStorage)`)), lost = Object.keys(before).filter((k) => !(k in now)), changed = Object.keys(SAVES).filter((k) => !same(SAVES[k], now[k]));
      check(`old saves are there and unchanged ${when}`, !lost.length && !changed.length, lost.length || changed.length ? `lost: ${lost} changed: ${changed.map((k) => `${k} ${now[k]}`.slice(0, 300))}` : `${Object.keys(before).length} entries`);
    };
    const got = await native('sync', { url: HOST });
    check('the live version downloads this build', got.status === 'ready' && got.build === own.build, JSON.stringify(got));
    await Promise.race([native('apply').catch(() => null), sleep(8000)]);
    await until(`parent.document.querySelector('iframe') !== null && !!document.querySelector('.app-version')`, 120, 'this build inside the live version');
    check('the live version updated itself to this build', (await native('info')).build === own.build);
    await kept('after the app updated itself');
    watched = watchLoading();
    check('this build loads in the live version', await until(LOADED, 600, 'this build to load').finally(watched) === 'ready');
    check('and runs inside the outer page', await js(`!!document.querySelector('iframe')?.contentWindow.__game`));
    check('the game reads the old saves', await game(`__game.settings.data.invertY === true && __game.play.store.get('race.best') === 61.5`));
    await kept('after it loaded');
    await shot('0-updated-live');
    ws?.close(); sh(`am force-stop ${APP}`);
    adb('install', '-r', APK);
    serving = sites.newer;
    start(); await sleep(2500); await connect();
    await until(`!!document.querySelector('.app-version')`, 120, 'the version line of the new installer');
    await kept('after installing over it');
    await js(`localStorage.removeItem('island.look.v1')`);      // what follows is a first visit
  }

  // 1. the game starts from the files inside the installer
  await until(`!!document.querySelector('.app-version')`, 120, 'the version line');
  check('runs as the app', await game(`document.documentElement.classList.contains('app')`));
  const first = await native('info');
  check('shows the build packed in the installer', first.build === own.build && first.downloaded === false, JSON.stringify(first));
  await shot('1-loading');
  // the page must fill the screen up to and under the camera cut-out, and be told how much to keep its buttons clear of
  const inset = JSON.parse(await game(`(() => { const e = document.createElement('div'); e.style.cssText = 'position:fixed;padding-left:var(--inset-left, env(safe-area-inset-left));padding-right:var(--inset-right, env(safe-area-inset-right))'; document.body.append(e); const c = getComputedStyle(e); const v = [parseFloat(c.paddingLeft), parseFloat(c.paddingRight)]; e.remove(); return JSON.stringify(v); })()`));
  const cutout = /DisplayCutout\{insets=Rect\((?!0, 0 - 0, 0\))/.test(sh('dumpsys window displays'));
  check('the page knows where the camera cut-out is', !cutout || inset[0] + inset[1] > 0, `cut-out on the device: ${cutout}, insets: ${inset}`);
  const view = JSON.parse(await game(`JSON.stringify({ w: innerWidth, h: innerHeight, sw: screen.width, sh: screen.height })`));
  check('landscape and full screen', view.w > view.h && view.w === view.sw && view.h === view.sh, JSON.stringify(view));
  const watched = watchLoading();
  const state = await until(LOADED, 600, 'the game to load').finally(watched);
  check('the game loads', state === 'ready', state);
  await shot('2-loaded');
  // A few seconds of play for the pictures. An emulator draws in software and the page then hardly answers, so the
  // steps are set as timers in the page: Back closes the first visit's character page, then drawing is switched off.
  check('the game is inside the outer page', await js(`!!document.querySelector('iframe')?.contentWindow.__game`));
  await game(`(() => {
    setTimeout(() => parent.__appBack(), 25000);
    setTimeout(() => { __game.renderEnabled = false; }, 60000);
    document.getElementById('start-btn').click();
  })()`);
  await sleep(20000);
  screen('2b-character');
  await sleep(35000);
  screen('2c-playing');
  await until(`__game.renderEnabled === false`, 240, 'drawing to be switched off');
  check('Back closed the character page', await game(`__game.menu.isOpen`) === false);
  await js(`localStorage.setItem('device-test-save', 'kept')`);

  // painted while the game loads; on Android a canvas on the graphics chip came out empty, and the skin was black
  const skin = await game(`(() => { const c = __game.player.character.avatar.skinCanvas; return [...c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data].join(); })()`);
  check("the player's skin is painted", /,255$/.test(skin) && !skin.startsWith('0,0,0'), skin);

  // photos: into the phone's gallery (album 海岛), and out through the system's share sheet
  const photo = (method, name, data) => js(`(async () => {
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    const g = c.getContext('2d'); g.fillStyle = '#e8804a'; g.fillRect(0, 0, 320, 180);
    const data = ${data ? JSON.stringify(data) : "c.toDataURL('image/jpeg', 0.9).split(',')[1]"};
    try { return JSON.stringify(await Capacitor.nativePromise('Photos', '${method}', { name: ${JSON.stringify(name)}, data })); } catch (e) { return 'refused: ' + e.message; }
  })()`);
  check('the page can tell that this app saves photos', await js(`Capacitor.PluginHeaders.some((p) => p.name === 'Photos')`));
  const gallery = () => sh('content query --uri content://media/external/images/media --projection _display_name:relative_path:is_pending:_size');
  const savedPhoto = await photo('save', '海岛-20261222-153012.jpg');
  const rows = gallery();
  check('photo saved to the gallery', savedPhoto === '{"saved":true}' && /_display_name=海岛-20261222-153012\.jpg, relative_path=Pictures\/海岛\/, is_pending=0, _size=[1-9]/.test(rows), savedPhoto + ' | ' + rows);
  const refused = await photo('save', 'x.jpg', 'bm90IGEgcGljdHVyZQ==');
  check('something that is not a picture is refused, nothing is left behind', refused === 'refused: 照片数据不完整' && gallery() === rows, refused);
  const shared = await photo('share', '海岛-分享.jpg');
  await sleep(4000);
  const front = sh('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity"');
  check('share sheet opens', shared === '{"opened":true}' && /chooser|resolver/i.test(front), shared + ' | ' + front);
  screen('2d-share');
  sh('input keyevent 4');
  const top = () => sh('dumpsys activity activities | grep -m1 -E "topResumedActivity|mResumedActivity" || true');
  for (let i = 0; i < 40 && !top().includes(APP); i++) { if (i === 20) sh('input keyevent 4'); await sleep(1000); }      // a slow emulator takes its time, and can lose a key pressed while the sheet is still opening
  check('back in the game after the share sheet', top().includes(APP), top());

  // 2. a newer build appears on the site: only the changed file is fetched, the page restarts into it, saves stay
  requests.length = 0;
  const sync = await native('sync', { url: HOST });
  check('newer build downloaded', sync.status === 'ready' && sync.build === NEWER, JSON.stringify(sync));
  check('only the changed file was downloaded', requests.filter((p) => p !== 'app-manifest.json').join() === 'index.html', requests.join());
  // the page reloads right after this call, so the answer may never arrive
  const applied = await Promise.race([native('apply').catch(() => null), sleep(8000).then(() => null)]);
  check('switch accepted', applied === null || applied.applied === true);
  await until(`parent.document.querySelector('meta[name=device-test]')?.content === 'newer' && !!document.querySelector('.app-version')`, 120, 'the newer build');
  const second = await native('info');
  check('running the downloaded build', second.build === NEWER && second.downloaded === true, JSON.stringify(second));
  check('save kept across the update', await js(`localStorage.getItem('device-test-save')`) === 'kept');
  check('nothing more to fetch', (await native('sync', { url: HOST })).status === 'current');
  const loaded = await until(LOADED, 600, 'the updated game to load');
  check('the updated game loads from the downloaded files', loaded === 'ready', loaded);
  await shot('3-updated');

  // 3. still there after the app is closed and opened again
  await restart();
  await until(`!!document.querySelector('.app-version')`, 120, 'the version line after a restart');
  check('downloaded build survives a restart', await marker() === 'newer' && (await native('info')).build === NEWER);
  check('save survives a restart', await js(`localStorage.getItem('device-test-save')`) === 'kept');

  // 4. a build that cannot start is tried, then dropped for the installer's own copy
  serving = sites.broken;
  check('broken build downloaded', (await native('sync', { url: HOST })).status === 'ready');
  await Promise.race([native('apply').catch(() => null), sleep(8000)]);
  await until(`parent.document.querySelector('meta[name=device-test]')?.content === 'broken'`, 60, 'the broken build');
  await shot('4-broken');
  let runs = 0;
  for (; runs < 5 && await marker() === 'broken'; runs++) await restart();
  check('went back after the broken build failed to load three times', await marker() === '' && runs === 3, `restarts: ${runs}`);
  await until(`!!document.querySelector('.app-version')`, 120, 'the version line after going back');
  const back = await native('info');
  check('back on the installer copy', back.build === own.build && back.downloaded === false, JSON.stringify(back));
  check('the broken build is not fetched again', (await native('sync', { url: HOST })).status === 'current');
  check('save survives going back', await js(`localStorage.getItem('device-test-save')`) === 'kept');
  await shot('5-recovered');
} catch (err) {
  failed++;
  log('FAIL', err.message, '| requests seen by the test site:', requests.length);
  await shot('error');
  try { log('last status line:', await game(`document.getElementById('load-label')?.textContent + ' | visible: ' + document.visibilityState`, 20000)); } catch (e) { log('the page does not answer:', e.message); }
  try { log(sh(`dumpsys meminfo ${APP} | grep -E "TOTAL PSS|TOTAL:|Native Heap|GL mtrack|Unknown" | head -8`)); log(sh('free -m | head -2')); } catch { /* no device */ }
} finally {
  // a crash or a kill for lack of memory shows here, not in the page
  try { log('processes that died:\n' + sh(`logcat -d | grep -iE "has died|exited due to signal|Fatal signal|lowmemorykiller|OutOfMemory|onRenderProcessGone" | grep -iE "island|webview|sandboxed|OutOfMemory" | tail -12 || true`)); } catch { /* no device */ }
  try { writeFileSync(join(shots, 'device-logcat.txt'), sh('logcat -d -s Capacitor:* LiveUpdate:* chromium:* AndroidRuntime:* Capacitor/Console:*')); } catch { /* no device */ }
  ws?.close();
  server.close();
}
log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
