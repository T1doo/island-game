// Pictures of the umbrella (dev server running): node tools/items/umbrella.mjs            shots/umbrella.png
//                                                node tools/items/umbrella.mjs icon       public/icons/items/umbrella.webp
import puppeteer from 'puppeteer-core';
const icon = process.argv[2] === 'icon', views = !icon && process.argv[2] ? `views=${process.argv[2]}&` : '';
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text()); });
await p.setViewport(icon ? { width: 192, height: 192, deviceScaleFactor: 1 } : { width: 1400, height: 1100, deviceScaleFactor: 1 });
await p.goto(`http://localhost:5173/tools/items/umbrella.html?${views}${icon ? 'icon' : ''}`); await p.waitForFunction('window.__done', { timeout: 60000 });
await p.screenshot(icon ? { path: 'public/icons/items/umbrella.webp', type: 'webp', quality: 92, omitBackground: true } : { path: 'shots/umbrella.png' });
await b.close();
