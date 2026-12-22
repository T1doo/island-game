// Renders tools/icons/icon.svg to the home-screen icons in public/icons and to the Android app's launcher icon.
// Usage: node tools/icons/build.mjs   (CHROME=<path to a Chrome or Chromium> if it is not /usr/bin/google-chrome)
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const here = path.dirname(new URL(import.meta.url).pathname);
const svg = fs.readFileSync(path.join(here, 'icon.svg'), 'utf8');
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
for (const size of [180, 192, 512]) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: path.join(here, `../../public/icons/icon-${size}.png`) });
}

// Android cuts its own shape (circle, squircle…) out of the middle two thirds of a 108dp picture, so the scene is
// drawn at two thirds of the canvas and the sky, sea and sand are carried on to the edges behind it.
const wide = svg
  .replace('viewBox="0 0 512 512"', 'viewBox="-128 -128 768 768"')
  .replace('<rect width="512" height="512" fill="url(#sky)"/>', '<rect x="-128" y="-128" width="768" height="768" fill="#c8eef2"/><rect x="-128" y="-128" width="768" height="640" fill="url(#sky)"/>')
  .replace('<rect y="300" width="512" height="212" fill="url(#sea)"/>', '<rect x="-128" y="300" width="768" height="340" fill="url(#sea)"/>')
  .replace('<path d="M-20 512c', '<rect x="-128" y="508" width="768" height="132" fill="#efd19a"/><path d="M-20 512c');
if (wide === svg || !wide.includes('y="508"')) throw new Error('icon.svg changed: update the Android replacements in tools/icons/build.mjs');
for (const [dpi, size] of [['mdpi', 108], ['hdpi', 162], ['xhdpi', 216], ['xxhdpi', 324], ['xxxhdpi', 432]]) {
  await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${wide}`);
  await page.screenshot({ path: path.join(here, `../../android/app/src/main/res/mipmap-${dpi}/ic_launcher_foreground.png`) });
}
await browser.close();
