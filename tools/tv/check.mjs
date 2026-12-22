// Asks every live station in src/game/tv/stations.ts whether it can be embedded and what it has on the air now.
// Usage: node tools/tv/check.mjs      A youtube entry marked GONE needs a new broadcast id (the page of the
// station's channel lists it under "Live"); the game itself falls back to whatever the channel has live.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);
const src = readFileSync(new URL('../../src/game/tv/stations.ts', import.meta.url), 'utf8');
const get = async (url) => (await run('curl', ['-sS', '-L', '-m', '25', '-A', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36', '-H', 'Cookie: SOCS=CAI', '-e', 'https://t1doo.github.io/island-game/', url], { maxBuffer: 2e7 }).catch(() => ({ stdout: '' }))).stdout;
const embed = async (path) => {
  const t = (await get(`https://www.youtube.com/embed/${path}`)).replaceAll('\\"', '"');
  return /"previewPlayabilityStatus":\{"status":"OK"/.test(t) && t.includes('"playableInEmbed":true') && t.includes('"liveStreamability"');
};
const yt = [...src.matchAll(/yt\('(\w+)', '([^']+)', '[^']*', '([\w-]{11})', '(UC[\w-]{22})'\)/g)].map(async ([, id, name, video, channel]) => {
  const [a, b] = await Promise.all([embed(video), embed(`live_stream?channel=${channel}`)]);
  return `${a ? 'OK  ' : b ? 'OLD ' : 'GONE'} youtube  ${id.padEnd(12)} ${name}${a && !b ? '  (no fallback through the channel)' : ''}`;
});
const bili = [...src.matchAll(/bili\('(\w+)', '([^']+)', '[^']*', (\d+)\)/g)].map(async ([, id, name, room]) => {
  let d = {};
  try { d = JSON.parse(await get(`https://api.live.bilibili.com/room/v1/Room/get_info?room_id=${room}`)).data ?? {}; } catch { /* no answer */ }
  return `${d.room_id ? 'OK  ' : 'GONE'} bilibili ${id.padEnd(12)} ${name}  ${d.live_status === 1 ? 'on the air' : 'off the air'}  ${d.new_pendants?.badge?.desc ?? 'no badge'}`;
});
for (const line of await Promise.all([...yt, ...bili])) console.log(line);
