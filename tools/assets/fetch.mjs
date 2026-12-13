// Downloads third-party source assets into a local cache (not committed).
//   node tools/assets/fetch.mjs ph-tex <id> [res=1k] [maps=diff,nor_gl,arm,disp]
//   node tools/assets/fetch.mjs ph-model <id> [res=1k]
//   node tools/assets/fetch.mjs acg <id> [variant=1K-JPG]
// Cache dir: $ASSET_CACHE or .cache/assets
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const CACHE = process.env.ASSET_CACHE || path.resolve('.cache/assets');
const UA = 'island-game-asset-fetch/1.0';

async function get(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return dest;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      fs.writeFileSync(dest + '.part', Buffer.from(await r.arrayBuffer()));
      fs.renameSync(dest + '.part', dest);
      return dest;
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
    }
  }
}
const json = async (url) => (await fetch(url, { headers: { 'User-Agent': UA } })).json();

const PH_MAPS = { diff: 'Diffuse', nor_gl: 'nor_gl', arm: 'arm', disp: 'Displacement', rough: 'Rough', ao: 'AO' };

export async function phTexture(id, res = '1k', maps = ['diff', 'nor_gl', 'arm', 'disp']) {
  const dir = path.join(CACHE, 'ph-tex', id, res);
  const marker = path.join(dir, 'files.json');
  const have = fs.existsSync(marker) ? JSON.parse(fs.readFileSync(marker)) : {};
  const missing = maps.filter((m) => !have[m]);
  if (missing.length) {
    const files = await json(`https://api.polyhaven.com/files/${id}`);
    for (const m of missing) {
      const entry = files[PH_MAPS[m]]?.[res];
      if (!entry) continue;
      const f = entry.jpg || entry.png;
      have[m] = path.basename(await get(f.url, path.join(dir, `${m}${path.extname(f.url)}`)));
    }
    fs.writeFileSync(marker, JSON.stringify(have));
  }
  const out = {};
  for (const m of maps) if (have[m]) out[m] = path.join(dir, have[m]);
  return out;
}

export async function phModel(id, res = '1k') {
  const dir = path.join(CACHE, 'ph-model', id, res);
  const marker = path.join(dir, 'done.json');
  if (!fs.existsSync(marker)) {
    const files = await json(`https://api.polyhaven.com/files/${id}`);
    const g = files.gltf[res].gltf;
    const main = await get(g.url, path.join(dir, path.basename(g.url)));
    for (const [rel, inc] of Object.entries(g.include || {})) await get(inc.url, path.join(dir, rel));
    fs.writeFileSync(marker, JSON.stringify({ gltf: path.basename(main) }));
  }
  return path.join(dir, JSON.parse(fs.readFileSync(marker)).gltf);
}

export async function acg(id, variant = '1K-JPG') {
  const dir = path.join(CACHE, 'acg', id, variant);
  if (!fs.existsSync(path.join(dir, 'done'))) {
    const zip = await get(`https://ambientcg.com/get?file=${id}_${variant}.zip`, path.join(dir, 'src.zip'));
    execFileSync('unzip', ['-o', '-q', zip, '-d', dir]);
    fs.writeFileSync(path.join(dir, 'done'), '');
  }
  return dir;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [kind, id, a, b] = process.argv.slice(2);
  if (kind === 'ph-tex') console.log(await phTexture(id, a || '1k', b ? b.split(',') : undefined));
  else if (kind === 'ph-model') console.log(await phModel(id, a || '1k'));
  else if (kind === 'acg') console.log(await acg(id, a || '1K-JPG'));
  else console.log('usage: fetch.mjs ph-tex|ph-model|acg <id> ...');
}
