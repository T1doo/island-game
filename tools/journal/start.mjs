// A real start of a built copy, as a player does it: the button, frames that go on, a photo, the journal. Stepped tests never see a loop that stands still.
//   npm run build && npx vite preview --port 4190 &   then   node tools/journal/start.mjs   and   node tools/journal/start.mjs phone
import puppeteer from 'puppeteer-core';
import { island } from '../app/frame.mjs';
const phone = process.argv[2] === 'phone';
const b = await puppeteer.launch({ executablePath: '/opt/pw-browsers/chromium', protocolTimeout: 200000, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] });
const p = await b.newPage(); await p.setViewport(phone ? { width: 568, height: 320, hasTouch: true, isMobile: true, isLandscape: true } : { width: 480, height: 270 }); const err = [];
p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') err.push(m.text()); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), ev = (f) => island(p).evaluate(f), fr = () => ev(() => window.__game.frame);
const say = (n, ok, i = '') => { console.log(ok ? 'PASS' : 'FAIL', phone ? 'phone' : 'desk', n, i); if (!ok) process.exitCode = 1; };
const until = async (f, ms = 60000) => { try { await island(p).waitForFunction(f, { timeout: ms, polling: 200 }); return true; } catch { return false; } };
await p.goto('http://localhost:4190/' + (phone ? '?nowarm' : ''), { waitUntil: 'load' }); await until('window.__game !== undefined', 170000);
if (!await until(() => document.querySelector('#start-btn')?.classList.contains('ready'), 170000)) throw new Error('never ready'); await wait(1200);
await island(p).click('#splash button'); await wait(6000); const a = await fr(); await wait(5000); const c = await fr(); say('frames go on after the button', c > a, [a, c]);
await ev(() => { const g = window.__game; g.menu.close(); g.renderEnabled = false; }); await until(() => !document.querySelector('#splash') && window.__game.running && window.__game.handy && !window.__game.menu.isOpen, 40000); await wait(8000);
if (phone) await island(p).tap('.tc-cam'); else await p.keyboard.press('KeyO', { delay: 600 });
say('camera opens', await until(() => window.__game.photo.isOpen, 20000));
await ev(() => { window.__game.renderEnabled = true; }); if (phone) await island(p).tap('.pc-shutter'); else await p.keyboard.press('KeyF', { delay: 600 });
say('a photo is kept', await until(() => window.__game.album.list.length === 1 && !window.__game.photo.busy, 40000));
await ev(() => { window.__game.renderEnabled = false; }); if (phone) await island(p).tap('.pc-close'); else await p.keyboard.press('KeyO', { delay: 600 });
say('camera closes', await until(() => !window.__game.photo.isOpen, 20000)); const d = await fr();
await ev(() => window.__game.menu.open('journal')); await wait(2500); say('journal shows the photo', await ev(() => !!document.querySelector('.jn .jn-print')) && (await fr()) > d);
await ev(() => { window.__game.renderEnabled = true; }); await wait(3000); say('no errors', !err.length, err.slice(0, 4)); await b.close();
