// The game runs in a frame inside index.html (src/app/host.ts). `?auto` and `?noshell` open it as a page of its own, so
// most scripts notice nothing. A script that starts the game like a player asks here for the page the game is in:
//   const game = island(page);  await game.evaluate(() => window.__game.frame);  await game.click('#start-btn');
export const island = (page) => page.frames().find((f) => f !== page.mainFrame() && /\/island\.html/.test(f.url())) ?? page.mainFrame();
