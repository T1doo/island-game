// The small surprise of the camera (src/game/photo/Guests.ts), in the real order of things: node tools/shots/session.mjs tools/journal/guests.session.mjs "fresh&nosound&t=10&freeze"      (with the warm-up: shaders are counted)
// Each picture with somebody in it is compared with the window: they are in the saved file only.
export default async ({ page }) => {
  let bad = 0;
  const ok = (name, good, more = '') => { if (!good) bad++; console.log(good ? 'PASS ' : 'FAIL ', name, more); };
  await page.waitForFunction(() => ['goat', 'macaw_blue', 'flamingo', 'rabbit', 'rooster'].every((k) => window.__game.fauna.kinds.get(k)?.skel), { timeout: 60000 });
  await page.evaluate(() => {
    const g = window.__game, G = g.guests, enter = G.enter;
    g.renderEnabled = false;
    G.enter = function (s) { return (window.__who = enter.call(this, s)); };
    window.__snap = async () => {
      const n = g.album.list.length;
      window.__who = '';
      g.photo.snap(); g.renderEnabled = true; g.step(1 / 30); g.renderEnabled = false;
      for (let k = 0; k < 200 && (g.album.list.length === n || g.photo.busy); k++) await new Promise((r) => setTimeout(r, 25));
      return window.__who;
    };
    g.photo.open();
    for (let i = 0; i < 30; i++) g.step(1 / 30);
  });
  const three = [];
  for (let i = 0; i < 3; i++) three.push(await page.evaluate(() => window.__snap()));
  ok('nobody in the first two photos, somebody in the third', !three[0] && !three[1] && !!three[2], JSON.stringify(three));
  const later = await page.evaluate(async () => { const g = window.__game, s = g.play.store; const next = s.get('guest.next'), n = s.get('guest.photos'); return { gap: next - n, seen: s.get('guest.seen'), fourth: await window.__snap() }; });
  ok('then a while without', later.gap >= 6 && later.gap <= 14 && later.seen === 1 && !later.fourth, JSON.stringify(later));
  const inside = await page.evaluate(async () => {
    const g = window.__game, G = g.guests, was = G.host.outdoors, n = g.play.store.get('guest.photos');
    G.host.outdoors = () => false; const who = await window.__snap(); G.host.outdoors = was;
    return { who, counted: g.play.store.get('guest.photos') - n };
  });
  ok('not indoors, and such a photo does not count', !inside.who && !inside.counted, JSON.stringify(inside));
  const all = await page.evaluate(async () => {
    const g = window.__game, G = g.guests, out = {}, boy = g.npcs.byId('doudou'), at = () => boy.character.root.position.toArray().map((v) => v.toFixed(2)).join(), counts = () => ['goat', 'macaw_blue', 'flamingo', 'rabbit', 'rooster'].map((k) => g.fauna.kinds.get(k).nNear).join();
    g.photo.turnBody('lens');
    for (const id of ['goat', 'macaw_blue', 'flamingo', 'rabbit', 'rooster', 'doudou']) {
      g.step(1 / 30);
      const p = g.renderer.info.programs.length, leave = G.leave;
      G.force = id;
      let during = '', after = '';
      G.leave = function () { const had = !!this.undo; if (had) during = counts() + '|' + at(); leave.call(this); if (had) after = counts() + '|' + at(); };
      const who = await window.__snap();
      delete G.leave; G.force = '';
      out[id] = { who, gone: during !== '' && during !== after, compiled: g.renderer.info.programs.length - p, detail: id === 'doudou' ? boy.detail : undefined };
    }
    return out;
  });
  for (const [id, r] of Object.entries(all)) ok(`${id}: comes, is gone again, no shader compiled`, r.who === id && r.gone && r.compiled === 0, JSON.stringify(r));
  console.log(bad ? `${bad} failed` : 'all fine');
};
