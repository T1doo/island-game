// writes tools/voices/lines.json (see lines.ts)
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
const { default: lines } = await vite.ssrLoadModule('/tools/voices/lines.ts');
await vite.close();
writeFileSync(new URL('lines.json', import.meta.url), JSON.stringify(lines, null, 1));
const all = Object.values(lines).flatMap((x) => Object.values(x));
console.log(`${Object.keys(lines).length} people, ${all.length} lines, ${all.join('').length} characters`);
process.exit(0);
