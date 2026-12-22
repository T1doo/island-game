// The pictures on the action wheel: the characters themselves in the middle of each movement, on nothing.
//   npx vite --port 5173 &   then   node tools/characters/emote-icons.mjs [out.png]
// Order as in EMOTES (src/player/character/emotes.ts): one row of eight per page. The result is packed as public/ui/emotes.webp.
import puppeteer from 'puppeteer-core';

// clip: [seconds into it, yaw of the camera, distance, height looked at]
const SHOTS = [
  ['wave', 0.9, 0.2, 2.3, 1.32], ['e_beckon', 0.36, -0.5, 2.3, 1.28], ['e_highfive', 1.0, -0.35, 2.5, 1.38], ['e_thumbs', 0.62, 0.15, 2.2, 1.28],
  ['e_kiss', 0.85, -0.55, 2.1, 1.35], ['n_heart', 1.3, 0.1, 2.4, 1.38], ['n_bow', 1.1, 0.9, 3.0, 1.1], ['e_salute', 0.9, 0.2, 2.2, 1.36],
  ['n_laugh', 1.75, 0.35, 2.2, 1.26], ['e_clap', 0.2, 0.45, 2.2, 1.3], ['cheer', 0.6, 0.15, 3.1, 1.32], ['e_surprise', 0.6, 0.3, 2.3, 1.32],
  ['e_shrug', 0.6, 0.1, 2.5, 1.3], ['e_facepalm', 0.9, -0.35, 2.1, 1.35], ['e_stomp', 0.22, 0.45, 3.3, 0.92], ['e_cry', 0.2, 0.35, 2.2, 1.28],
  ['dance', 1.45, 0.4, 3.7, 0.92], ['e_cartwheel', 0.8, 0.0, 4.2, 0.85], ['e_backflip', 0.86, 1.4, 3.6, 1.3], ['e_handstand', 1.7, 1.2, 4.4, 0.95],
  ['e_pushup', 2.4, 1.0, 3.5, 0.3], ['e_jacks', 0.36, 0.1, 4.5, 1.05], ['e_yoga', 3.2, 0.15, 4.3, 1.08], ['n_taichi', 1.6, 0.4, 3.6, 0.88],
  ['sit', 2.4, 0.55, 3.3, 0.42], ['e_hug', 2.4, 0.8, 2.8, 0.42], ['e_meditate', 2.4, 0.25, 2.7, 0.42], ['lie', 3.2, 1.2, 4.0, 0.12],
  ['e_belly', 2.4, 1.05, 3.7, 0.2], ['e_breathe', 1.6, 0.35, 3.0, 1.2], ['n_vee', 1.2, 0.1, 2.2, 1.34], ['crouch', 1.2, 0.7, 2.9, 0.58],
  ['dance_street', 7.9, 0.15, 3.0, 1.05], ['dance_moon', 0.36, 1.15, 3.6, 0.92], ['dance_robot', 1.9, 0.2, 3.6, 0.98], ['dance_break', 7.8, 0.35, 4.9, 0.85],
  ['dance_flare', 1.6, 0.4, 4.7, 0.6], ['dance_shuffle', 0.4, 0.6, 3.5, 0.92], ['dance_kemu', 0.84, 0.15, 3.5, 0.92], ['dance_floss', 0.235, 0.15, 3.5, 0.92],
];
const CELL = 288, COLS = 8, out = process.argv[2] ?? '/tmp/emotes';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], protocolTimeout: 600000 });
try {
  await Promise.all(['kai', 'xia'].map(async (who, k) => {        // the two take turns on the wheel, like a chess board (pack_emotes.py puts them together)
    const own = SHOTS.filter((_, i) => (i % COLS + Math.floor(i / COLS)) % 2 === 1 - k);
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log('ERR', e.message));
    await page.setViewport({ width: CELL * COLS, height: CELL * Math.ceil(own.length / COLS) });
    await page.goto(`http://localhost:5173/tools/characters/stage.html?act=idle&who=${who}&cols=${COLS}&elev=0.08&icons=${own.map((s) => s.join(':')).join(',')}`);
    await page.waitForFunction('window.__done === true', { timeout: 300000, polling: 300 });
    await page.bringToFront();
    await page.screenshot({ path: `${out}-${who}.png`, omitBackground: true });
  }));
} finally { await browser.close(); }
