// Logs how much memory the emulator takes on this machine while the device test runs, and what the kernel says when it is
// killed. The emulator draws in software, so everything the game puts on the graphics card lies in the emulator's own
// process here, on top of the memory of the phone it plays. Imported by device-test.mjs; does nothing outside Linux.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const run = (cmd, ...args) => { try { return execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return ''; } };
const mb = (kb) => Math.round(kb / 1024);
let peak = 0, gone = false;

function look() {
  const mem = readFileSync('/proc/meminfo', 'utf8'), kb = (name) => Number(mem.match(new RegExp(`^${name}:\\s+(\\d+)`, 'm'))?.[1] ?? 0);
  const rows = run('ps', '-eo', 'rss=,comm=').split('\n').map((l) => l.trim().match(/^(\d+) (.*)$/)).filter((m) => m && /qemu|emulator/.test(m[2]));
  const emulator = Math.max(0, ...rows.map((m) => Number(m[1])));
  peak = Math.max(peak, emulator);
  console.log(`host: emulator ${mb(emulator)} MB (peak ${mb(peak)}), free ${mb(kb('MemAvailable'))} of ${mb(kb('MemTotal'))} MB, swap used ${mb(kb('SwapTotal') - kb('SwapFree'))} MB`);
  if (!emulator && peak && !gone) {
    gone = true;
    const said = run('sudo', '-n', 'dmesg').split('\n').filter((l) => /oom|out of memory|killed process|segfault|general protection|trap/i.test(l));
    console.log('host: the emulator is gone. The kernel says:\n' + (said.slice(-12).join('\n') || '(nothing)'));
  }
}

if (process.platform === 'linux') {
  look();
  setInterval(look, 15000).unref();
  process.on('exit', look);
}
