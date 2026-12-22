// Writes dist/app-manifest.json: the list of every built file with its SHA-256 and size.
// The Android app reads the copy inside its own package to know what it has, and the copy on the
// live site to learn what changed, then downloads only the files that differ. Runs after `vite build`.
// Usage: node tools/app/manifest.mjs [folder] [build number]   (defaults: dist, the time of the last commit)
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const dist = process.argv[2] ? resolve(process.argv[2]) : join(root, 'dist');
const NAME = 'app-manifest.json';

const git = (args) => {
  try { return execSync(`git ${args}`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
};

// Builds are ordered by the time of the commit they were made from, so the site and an installer built from
// the same commit carry the same number and nothing is downloaded twice.
const build = Number(process.argv[3] || process.env.APP_BUILD || git('log -1 --format=%ct') || Math.floor(Date.now() / 1000));
const commit = process.env.APP_COMMIT || git('rev-parse --short HEAD') || 'dev';
// The lowest installer ("shell") that can run this build. Raise android/shell-version when the web code
// starts to need something only a new installer has.
const shell = Number(readFileSync(join(root, 'android', 'shell-version'), 'utf8').trim());

const files = {};
let bytes = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) { walk(path); continue; }
    const rel = relative(dist, path).split(sep).join('/');
    if (rel === NAME) continue;
    files[rel] = [createHash('sha256').update(readFileSync(path)).digest('hex'), st.size];
    bytes += st.size;
  }
};
walk(dist);

const manifest = {
  format: 1,
  build,
  commit,
  shell,
  apk: 'https://github.com/T1doo/island-game/releases/download/android/haidao.apk',
  files,
};
writeFileSync(join(dist, NAME), JSON.stringify(manifest));
console.log(`${NAME}: build ${build} (${commit}), ${Object.keys(files).length} files, ${(bytes / 1048576).toFixed(1)} MB`);
