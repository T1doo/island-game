import { clockOf, dateOf, partOfDay, skyOf, type Photo } from '../../game/photo/Album';
import { ART, SHEETS } from './art.gen';

export type Style = 'card' | 'instant' | 'full';
export const STYLES: [Style, string][] = [['card', '明信片'], ['instant', '拍立得'], ['full', '整幅']];

const KAI = `'AtlasKai', 'Kaiti SC', STKaiti, KaiTi, serif`, INK = '#35312a', BLUE = '#2d5f78', CORAL = '#e0664f';
type G = CanvasRenderingContext2D;

const cover = (g: G, img: CanvasImageSource, iw: number, ih: number, x: number, y: number, w: number, h: number): void => {
  const k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
  g.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
};
const load = (src: string): Promise<HTMLImageElement> => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/** Paper that is not quite even: a few thousand faint fibres. */
function paper(g: G, w: number, h: number, color: string): void {
  g.fillStyle = color; g.fillRect(0, 0, w, h);
  let s = 5;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  g.lineWidth = 1;
  for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h, a = r() * 6.3, l = 4 + r() * 16; g.strokeStyle = r() < 0.5 ? 'rgba(120, 96, 58, 0.055)' : 'rgba(255, 255, 255, 0.4)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
}

/** The striped edge of an air mail card. */
function airmail(g: G, w: number, h: number, t: number): void {
  g.save();
  g.beginPath(); g.rect(0, 0, w, h); g.rect(t, t, w - 2 * t, h - 2 * t); g.clip('evenodd');
  const step = t * 1.9;
  for (let i = -Math.ceil(h / step) - 1, k = 0; i * step < w + h; i++, k++) {
    if (k % 2) continue;
    g.fillStyle = k % 4 ? CORAL : BLUE;
    g.beginPath(); g.moveTo(i * step, 0); g.lineTo(i * step + step, 0); g.lineTo(i * step + step - h, h); g.lineTo(i * step - h, h); g.fill();
  }
  g.restore();
}

/** A stamp with the picture of the place, or the island when there is none. */
async function stamp(g: G, p: Photo, x: number, y: number, w: number, turn: number): Promise<void> {
  const h = w * 1.16, hole = w * 0.034, a = p.poi ? ART[p.poi] : undefined;
  g.save();
  g.translate(x + w / 2, y + h / 2); g.rotate(turn); g.translate(-w / 2, -h / 2);
  g.shadowColor = 'rgba(40, 30, 14, 0.35)'; g.shadowBlur = w * 0.05; g.shadowOffsetY = w * 0.02;
  g.fillStyle = '#fffdf6';
  g.beginPath(); g.rect(0, 0, w, h);
  const nx = Math.round(w / (hole * 3)), ny = Math.round(h / (hole * 3)), dot = (cx: number, cy: number) => { g.moveTo(cx + hole, cy); g.arc(cx, cy, hole, 0, 7, true); };
  for (let i = 0; i <= nx; i++) { dot((i * w) / nx, 0); dot((i * w) / nx, h); }
  for (let i = 1; i < ny; i++) { dot(0, (i * h) / ny); dot(w, (i * h) / ny); }
  g.fill('evenodd');
  g.shadowColor = 'transparent';
  const m = w * 0.09, iw = w - 2 * m, ih = iw * 0.86;
  g.save(); g.beginPath(); g.rect(m, m, iw, ih); g.clip();
  let drawn = false;
  if (a) try {
    const s = SHEETS[a[0]], img = await load(`${import.meta.env.BASE_URL}journal/${a[0]}.webp`), cw = img.width / s.cols, ch = img.height / s.rows, k = Math.max(iw / cw, ih / ch), sw = iw / k, sh = ih / k;
    g.drawImage(img, (a[1] % s.cols) * cw + (cw - sw) / 2, Math.floor(a[1] / s.cols) * ch + (ch - sh) / 2, sw, sh, m, m, iw, ih);
    drawn = true;
  } catch { /* the island instead */ }
  if (!drawn) {        // sun, sea and the peak
    const sky = g.createLinearGradient(0, m, 0, m + ih); sky.addColorStop(0, '#7cc8dc'); sky.addColorStop(1, '#fbe3b4');
    g.fillStyle = sky; g.fillRect(m, m, iw, ih);
    g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(m + iw * 0.72, m + ih * 0.36, iw * 0.11, 0, 7); g.fill();
    g.fillStyle = '#4e8a68'; g.beginPath(); g.moveTo(m + iw * 0.08, m + ih * 0.72); g.quadraticCurveTo(m + iw * 0.3, m + ih * 0.6, m + iw * 0.42, m + ih * 0.3); g.quadraticCurveTo(m + iw * 0.56, m + ih * 0.62, m + iw * 0.92, m + ih * 0.72); g.fill();
    g.fillStyle = '#2f93ad'; g.fillRect(m, m + ih * 0.7, iw, ih * 0.3);
  }
  g.restore();
  g.fillStyle = BLUE; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.font = `${w * 0.115}px ${KAI}`; g.fillText('海岛邮政', m, h - m * 1.45);
  g.textAlign = 'right'; g.font = `700 ${w * 0.12}px ${KAI}`; g.fillText('80', w - m, h - m * 1.45);
  g.restore();
}

/** The postmark: place above, date in the middle, waves that cancel the stamp. */
function postmark(g: G, p: Photo, x: number, y: number, r: number, color: string, alpha: number): void {
  g.save();
  g.translate(x, y); g.rotate(-0.16); g.globalAlpha = alpha; g.strokeStyle = g.fillStyle = color; g.lineCap = 'round';
  g.lineWidth = r * 0.035; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
  g.lineWidth = r * 0.02; g.beginPath(); g.arc(0, 0, r * 0.62, 0, 7); g.stroke();
  const round = (text: string, at: number, size: number, up: boolean) => {
    g.font = `${size}px ${KAI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = (size * 1.12) / (r * 0.81), n = [...text];
    n.forEach((c, i) => { const a = at + (i - (n.length - 1) / 2) * step * (up ? 1 : -1); g.save(); g.translate(Math.cos(a) * r * 0.81, Math.sin(a) * r * 0.81); g.rotate(a + (up ? Math.PI / 2 : -Math.PI / 2)); g.fillText(c, 0, 0); g.restore(); });
  };
  const name = p.place.slice(0, 9);
  round(name, -Math.PI / 2, Math.min(r * 0.25, (r * 2.5) / name.length), true); round('海岛', Math.PI / 2, r * 0.22, false);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `600 ${r * 0.245}px ${KAI}`; g.fillText(dateOf(p.at), 0, -r * 0.11); g.font = `${r * 0.23}px ${KAI}`; g.fillText(clockOf(p.hour), 0, r * 0.2);
  g.lineWidth = r * 0.035;
  for (let k = -2; k <= 2; k++) { g.beginPath(); for (let i = 0; i <= 40; i++) { const px = r * 1.08 + (i / 40) * r * 1.9, py = k * r * 0.24 + Math.sin(i * 0.5) * r * 0.055; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); }
  g.restore();
}

/** Text in as many lines as it needs, at most `rows`; returns how many. */
function write(g: G, text: string, x: number, y: number, w: number, lead: number, rows: number): number {
  const out: string[] = [''];
  for (const c of text.replace(/\s*\n\s*/g, '\n')) {
    if (c === '\n') { out.push(''); continue; }
    if (g.measureText(out[out.length - 1] + c).width > w && !/[，。！？、；：」”…)）]/.test(c)) out.push('');
    out[out.length - 1] += c;
  }
  const lines = out.slice(0, rows);
  if (out.length > rows) lines[rows - 1] = `${lines[rows - 1].slice(0, -1)}…`;
  lines.forEach((l, i) => g.fillText(l, x, y + i * lead));
  return lines.length;
}

/** A postcard of a photo, about 1800 pixels on its longer side. */
export async function postcard(p: Photo, picture: ImageBitmap, style: Style, words: string): Promise<HTMLCanvasElement> {
  await Promise.all([document.fonts.load(`40px AtlasKai`, `${p.place}${words}海岛邮政`), document.fonts.ready]).catch(() => {});
  const c = document.createElement('canvas'), g = c.getContext('2d')!, iw = picture.width, ih = picture.height, tall = ih > iw * 1.05;
  g.imageSmoothingQuality = 'high';
  const when = [dateOf(p.at), `${partOfDay(p.hour)} ${clockOf(p.hour)}`, skyOf(p)].filter(Boolean).join(' · ');
  if (style === 'instant') {
    const w = 1240, m = 78, pw = w - 2 * m, ph = Math.round(pw * (tall ? 1.18 : 1)), foot = 300;
    c.width = w; c.height = m + ph + foot;
    paper(g, w, c.height, '#fbf8f0');
    cover(g, picture, iw, ih, m, m, pw, ph);
    g.strokeStyle = 'rgba(60, 48, 26, 0.22)'; g.lineWidth = 2; g.strokeRect(m, m, pw, ph);
    g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const y = m + ph;
    if (words) { g.font = `66px ${KAI}`; write(g, words, m + 6, y + 104, pw - 12, 78, 2); g.font = `38px ${KAI}`; g.fillStyle = '#8b8371'; g.textAlign = 'right'; g.fillText(`${p.place} · ${when}`, w - m, y + foot - 44); }
    else { g.font = `82px ${KAI}`; g.fillText(p.place, m + 6, y + 136); g.font = `42px ${KAI}`; g.fillStyle = '#8b8371'; g.fillText(when, m + 8, y + 210); }
  } else if (style === 'full') {
    const k = 1800 / Math.max(iw, ih), w = c.width = Math.round(iw * k), h = c.height = Math.round(ih * k), u = Math.min(w, h) / 1200;
    g.drawImage(picture, 0, 0, w, h);
    const shade = g.createLinearGradient(0, h - 460 * u, 0, h); shade.addColorStop(0, 'rgba(8, 28, 38, 0)'); shade.addColorStop(1, 'rgba(8, 28, 38, 0.72)');
    g.fillStyle = shade; g.fillRect(0, h - 460 * u, w, 460 * u);
    g.fillStyle = '#fff9ec'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const x = 74 * u, b = h - 78 * u;
    g.font = `${42 * u}px ${KAI}`; g.fillText(when, x, b);
    if (words) { g.font = `${50 * u}px ${KAI}`; g.fillText(words.replace(/\n/g, ' '), x, b - 72 * u, w - 460 * u); }
    g.font = `${118 * u}px ${KAI}`; g.fillText(p.place, x, b - (words ? 152 : 76) * u);
    postmark(g, p, w - 330 * u, h - 200 * u, 118 * u, '#fff9ec', 0.86);
  } else {
    const w = c.width = tall ? 1240 : 1800, h = c.height = tall ? 1760 : 1240, t = 34, m = 78, foot = tall ? 330 : 262;
    paper(g, w, h, '#fbf4e4'); airmail(g, w, h, t);
    const pw = w - 2 * m, ph = h - m - foot;
    g.save(); g.shadowColor = 'rgba(50, 36, 14, 0.35)'; g.shadowBlur = 16; g.shadowOffsetY = 4; g.fillStyle = '#fff'; g.fillRect(m, m, pw, ph); g.restore();
    cover(g, picture, iw, ih, m, m, pw, ph);
    const y = m + ph, sw = tall ? 226 : 236, sx = w - m - sw + 6, room = pw - sw - 230;
    g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.font = `${tall ? 76 : 84}px ${KAI}`; g.fillText(p.place, m + 4, y + 104, room);
    g.font = `36px ${KAI}`; g.fillStyle = '#8a7c60'; g.fillText(when, m + 6, y + 158);
    if (words) { g.font = `44px ${KAI}`; g.fillStyle = '#5a4c34'; write(g, words, m + 6, y + 214, tall ? pw - sw - 60 : room + 40, 54, tall ? 2 : 1); }
    await stamp(g, p, sx, y - 92, sw, 0.045);
    g.globalCompositeOperation = 'multiply';
    postmark(g, p, sx - 78, y + 92, 104, '#2f4b5a', 0.8);
    g.globalCompositeOperation = 'source-over';
  }
  return c;
}
