/**
 * Every line there is a voice for, by person and file name: `node tools/voices/lines.mjs` writes tools/voices/lines.json,
 * which say.py records. Lines that are only written (brackets, Zzz) are left out.
 */
import { CAST } from '../../src/game/npc/cast';
import { CHATTER } from '../../src/game/npc/chatter';
import { COMMON, intro, ORDERS, SERVED } from '../../src/game/npc/common';
import { WEEK_LINES, WEEK_TALK } from '../../src/game/npc/weekDays';
import { CALL, HOORAY, LEADS, NIGHTLY, TONIGHT } from '../../src/game/npc/bayNight';
import { COUNT, FESTIVE, HAPPY, SOON, WISHES } from '../../src/game/npc/newYear';
import { FAVOURITES, FISH_GIFT, GRILL, GRILL_NONE } from '../../src/game/npc/fishtalk';
import { AFTER, AGAIN, HEARD } from '../../src/game/npc/recital';
import { STAY, THERE } from '../../src/game/npc/sitting';
import { ASK, CUPS_WHO, RIGHT, TASKS, WAITING } from '../../src/game/npc/cups';
import { LATTE } from '../../src/game/npc/latte';
import { BOARD_LINES } from '../../src/game/npc/boardTalk';
import { NEWS } from '../../src/game/npc/news';
import { PEOPLE } from '../../src/game/npc/people';
import { SKY_LINES } from '../../src/game/npc/weatherLines';
import { keyOf, spoken } from '../../src/game/npc/Voices';
import { ANY, VISIT } from '../../src/game/home/visitLines';
import { spokenHere } from '../../src/game/stories/tales';
import { DOORSTEP } from '../../src/game/village/lines';
import { MENUS } from '../../src/game/dining/menus';

const out: Record<string, Record<string, string>> = {};
const add = (who: string, line: string): void => { for (const page of line.split('|')) { const text = spoken(page), key = keyOf(page), mine = (out[who] ??= {}); if (/[\u4e00-\u9fff]/.test(text)) { if (mine[key] && mine[key] !== text) throw new Error(`two lines, one name: ${mine[key]} / ${text}`); mine[key] = text; } } };

for (const x of [...CHATTER, ...FESTIVE, ...NIGHTLY, ...Object.values(WEEK_TALK).flat()]) for (const l of x.lines) add(x.who[l.by], l.text);
for (const [id, w] of Object.entries(WISHES)) for (const line of [w.before, w.after, HAPPY]) add(id, line);
for (const [id, line] of Object.entries(SOON)) add(id, line);
for (const line of COUNT.lines) add(COUNT.who, line);
for (const day of Object.values(WEEK_LINES)) for (const [id, line] of Object.entries(day)) add(id, line!);
for (const [id, w] of Object.entries(TONIGHT)) for (const line of [w.before, w.after, HOORAY]) add(id, line);
for (const id of LEADS) for (const line of [CALL, ...COUNT.lines]) add(id, line);
for (const p of CAST) for (const line of [...p.hello, ...Object.values(p.greet).flat(), ...p.topics.flatMap((t) => t.a), ...p.small, ...p.bye, ...p.mutter, intro(p), ...Object.values(COMMON).flat(), ...Object.values(FISH_GIFT).flat()]) add(p.id, line as string);
for (const line of [...Object.values(GRILL), GRILL_NONE]) add('agui', line);
for (const [who, f] of Object.entries(FAVOURITES)) for (const line of [...Object.values(f.lines), f.roasted]) add(who, line);
for (const l of Object.values(SKY_LINES).flat()) add(l.who, l.text);
for (const x of NEWS) add(x.who, x.line);
for (const [who, b] of Object.entries(BOARD_LINES)) for (const line of Object.values(b).flat()) add(who, line);
for (const l of [HEARD, AGAIN, AFTER]) add('ayin', l);
for (const l of [STAY, THERE]) add('miduo', l);
for (const l of [ASK, WAITING, RIGHT, ...TASKS]) add(CUPS_WHO, l);
add(LATTE.who, LATTE.line);
for (const [who, v] of Object.entries(VISIT)) for (const line of [v.yes, v.knock, v.first, v.again, v.photos, v.me, ...v.sit, ...(v.since ? [v.since.sit] : []), v.bye, ...Object.values(ANY)]) add(who, line);      // (their letters are only read)
for (const [who, line] of spokenHere()) add(who, line);
for (const [who, lines] of Object.entries(DOORSTEP)) for (const line of lines) add(who, line);
/** which menus are served in a building */
const SERVES: Record<string, string[]> = { rest: ['rest', 'bar'], cafe: ['cafe'], hotel: ['hotel', 'bar'], surf: ['surfbar'] };
for (const p of PEOPLE) {
  if (!p.post) continue;
  const o = ORDERS[p.post.role];
  if (o) for (const m of SERVES[p.post.building] ?? []) for (const s of MENUS[m].sections) for (const d of s.dishes) if (d.kind === o.kind) for (const l of o.lines) add(p.id, l.replace('%', d.name));
  if (p.post.role === 'waiter') for (const l of SERVED[p.post.building] ?? SERVED.other) add(p.id, l);
}
export default out;
