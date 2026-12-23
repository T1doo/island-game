/**
 * Where the pictures of the places are taken from. Each: [direction in degrees, distance, height of the camera, height looked at],
 * heights above the ground of the site. 0 degrees: the camera stands south of it (+Z), 90: east. `at` moves the middle, `y` gives the
 * height of the middle where the ground does not (bridges: 'deck', or a number: metres above the sea), `sea` counts from the sea floor.
 * `jet`: the moment of the blowhole's round. `train`: the little train stands at that station. `cable`: a cabin in either station. `trade`: the trader's boat is in.
 */
export const VIEWS = {
  camp: [204, 11, 3, 1.2], market: [300, 21, 4, 1.6], lifeguard: [62, 13, 2.6, 2.4], beachsports: [236, 12, 2.8, 1.2], sevenDays: [30, 9.5, 2.8, 1.9, { at: [106.4, 219.4] }], football: [338, 46, 7, 4], restaurant: [303, 40, 8, 5],
  cafe: [0, 34, 7, 5], hotel: [62, 40, 9, 6], swimPlatform: [330, 10, 3, 0.4], ship: [305, 52, 9, 7], sailRace: [240, 15, 3, 1.2], pier: [312, 15, 3.6, 1.6, { at: [247.0, 286.6] }], surf: [52, 34, 7, 5.5], lodge: [14, 27, 5, 4.2], grove: [58, 25, 6, 4],
  lagoonDock: [20, 26, 7, 2], lighthouse: [312, 36, 5, 9], islet: [312, 13, 2.6, 2.6], clearing: [96, 14, 3.4, 2.2], plot: [185, 22, 4, 2], meadow: [240, 17, 3.6, 0.6], forestLake: [42, 19, 6, 0.6],
  banyan: [118, 17, 3, 3.6], mushrooms: [110, 9, 3, 1], bambooGrove: [205, 27, 17, 0], balloon: [122, 25, 3.6, 8], fork: [188, 11, 7, 0.6], pool: [32, 27, 7, 3.4, { at: [7, -58] }], riverBridge: [58, 15, 3.6, 2], waterMill: [20, 13, 4.4, 2],
  windmill: [128, 27, 4, 7], treeHouse: [30, 11, 8.6, 7.4, { at: [335, 36] }], canopyWalk: [32, 16.5, 5, 0.8, { at: [302.4, 65.4], y: 30.4 }], wreck: [52, 20, 4, 1.8], trailhead: [58, 11, 3, 1.8], pavilion: [120, 13, 3.4, 2.6], bell: [104, 8, 2.4, 1.9], cave: [226, 10.5, 2.6, 2], caveTide: [178, 13, 3, 2],
  cavePine: [196, 9, 3, 1.4], caveGully: [8, 11, 4, 1.2], caveEast: [18, 9.5, 2.6, 1.4], caveSky: [118, 10, 4, 1.4], stoneHeads: [120, 13, 2.6, 1.8], climbing: [152, 26, 4, 7], watchtower: [246, 22, 11, 8],
  hotSpring: [68, 17, 3.4, 3.4, { at: [336, -204] }],
  raftDock: [98, 13, 3.6, 1.7], raftStage: [62, 13, 3.4, 1.5],
  star: [215, 21, 8.6, 2.9, { y: 100.69 }], study: [307, 17, 6.6, 2.4, { y: 79.18 }], perch: [311, 19, 5, 1.4, { y: 149.9 }], spring: [208, 24, 8, 2.2, { y: 84.95 }], teaHouse: [38, 27, 5.5, 3.6, { y: 20.4 }],
  pottery: [292, 29, 7, 3.4, { at: [222, 100], y: 10.95 }],
  village: [34, 21.6, 7, 2, { at: [138, 113], y: 11.7 }],
  stationHamlet: [80, 17, 5, 2.2, { at: [246, 257.6], train: 0 }], stationTea: [120, 19, 5, 2.2, { train: 1 }], stationSurf: [84, 20, 6, 2, { train: 2 }],
  cableTop: [250, 21, 5.4, 3.0, { at: [170, -190.5], y: 103.05, cable: true }], cableLow: [62, 18, 4.4, 2.9, { at: [400, -105.5], y: 7.35, cable: true }],
  phoenix: [150, 21, 5, 4.4],
  seaFall: [108, 47, 9, 14.5, { at: [255, -301], y: 0 }], seaFallTop: [84, 13, 4.6, 0.7, { at: [243, -283.5], y: 47 }],
  mangrove: [60, 11, 2.5, 1.2, { at: [425.3, -159.9], y: 0 }],
  mirrorBeach: [270, 16, 3.2, 1.8, { at: [-468, 44], y: 0.9 }],
  stoneRing: [176, 12.5, 4.4, 0.9], trader: [44, 15, 4.2, 1.6, { at: [19.4, 231], trade: true }],
  kitchenGarden: [318, 14, 3.9, 0.9, { at: [261.5, 25.5], y: 19.4 }],
  ranch: [330, 17.5, 4, 1.9, { at: [388, -55], y: 11.25 }],
  park: [186, 10.5, 2, 3.5], parkCarousel: [150, 15, 3.4, 2.6, { y: 2.5 }], parkWheel: [307, 44.6, 4.5, 16.5, { y: 2.5 }], parkArena: [172, 15.5, 4, 2.2, { y: 1.85 }], parkCoaster: [101, 68, 5, 16, { at: [-268, 302], y: 0 }],
  turtleBeach: [228, 13.5, 3.6, 1.9, { at: [434.2, 257.6], y: 1.9 }],
  haulBeach: [215, 14, 3.2, 0.9, { at: [297, 298], y: 1.4 }],
  sunsetDeck: [122, 9, 3.2, 1.5, { y: 2.42 }], shadowDial: [340, 7.6, 4.2, 0.3, { y: 1.46 }], flowerGallery: [222, 13, 2.4, 2.1, { y: 2.2 }], sealView: [318, 11, 3.6, 1.2, { at: [-431.5, -335], y: 5.46 }], whaleBones: [118, 17, 3.2, 1.9, { at: [-244, -350.4], y: 1.74 }],
  ropeBridge: [276, 27, 5, 0.2, { y: 'deck' }], summit: [48, 27, 11, 5], cliffs: [60, 17, 5, 2], basalt: [48, 21, 6, 3.4, { at: [-570, -255], jet: 13.6 }], stoneArch: [62, 13, 3, 2.4], fall: [0, 27, 5, 1], archery: [262, 8.5, 2, 1.45, { at: [-211, -208.6] }],
  gateIsle: [200, 75, 16, 8], hornIsle: [200, 75, 16, 12], palmIsle: [200, 34, 7, 2],
  'villa-V1': [8, 34, 8, 4], 'villa-V5': [300, 33, 8, 5], 'villa-V6': [20, 47, 10, 7], 'villa-V7': [166, 36, 7, 4], 'villa-V8': [12, 34, 7, 6],
  seaTemple: [40, 21, 6, 2.5, { sea: true }], seaArch: [20, 24, 7, 7, { sea: true }], blueHole: [30, 40, 100, 45, { sea: true }],
  seaWall: [20, 14, 12, 14, { sea: true, at: [-80, 428] }], seaTrench: [120, 8, 3, 2, { sea: true, at: [142, 650] }],
};

/** Runs in the page: puts the camera there and gives the picture back. */
export async function view(id, spec) {
  const g = window.__game, w = g.world, [deg, dist, up, look, o = {}] = spec, site = o.at ? { x: o.at[0], z: o.at[1] } : null;
  const { collectSites } = await import('/src/ui/atlas/sites.ts'), s = site ?? collectSites(w.meta).find((x) => x.id === id);
  if (!window.__stage) {
    window.__stage = document.createElement('canvas');
    g.renderEnabled = false; g.player.character.root.scale.setScalar(0.0001); g.npcs.overlay = () => {};
    g.fauna.setAlong('dog', false); g.fauna.setAlong('cat', false); g.inventory.wear('parrot', false);
    document.head.append(Object.assign(document.createElement('style'), { textContent: '#hud,#audio-ui,#touch,.bubbles{display:none!important}' }));
  }
  if (o.train !== undefined) { const t = g.train; await t.ready; t.nose = [26.6, 225.6, 372.6][o.train]; t.speed = 0; t.mode = 'stand'; t.goal = o.train; t.wait = 1e4; }      // the little train is in
  if (o.cable) { const c = g.cable; c.at = 0; c.goal = 242.05; c.speed = 0; c.mode = 'stand'; c.wait = 1e4; }                      // a cabin in either station
  if (o.trade) { const t = g.trade; for (let i = 0; i < 100 && !t.boat; i++) await new Promise((r) => setTimeout(r, 200)); t.boat.lie(); t.stayed = 5; }      // the trader's boat has landed
  g.player.teleport(s.x + 6, s.z + 6);
  for (let i = 0; i < 40; i++) g.step(1 / 30);
  await new Promise((r) => setTimeout(r, 1500));
  // houses load one after the other once somebody is near; a picture before that shows the plain far model
  for (let i = 0, idle = 0; i < 200 && idle < 4; i++) {
    g.step(1 / 30);
    await new Promise((r) => setTimeout(r, 150));
    idle = g.villas.villas.some((v) => v.loading) ? 0 : idle + 1;
  }
  for (let i = 0; i < 10; i++) g.step(1 / 30);
  const ground = o.sea ? w.terrainAt(s.x, s.z) : typeof o.y === 'number' ? o.y : Math.max(0, o.y === 'deck' ? w.groundAt(s.x, s.z, 400) : w.surfaceTerrainAt(s.x, s.z)), a = (deg * Math.PI) / 180, x = s.x + Math.sin(a) * dist, z = s.z + Math.cos(a) * dist;
  const y = Math.max(ground + up, (o.sea ? w.terrainAt(x, z) : w.surfaceTerrainAt(x, z)) + 1.5, o.sea ? -400 : 1.3);
  g.debugCam = [x, y, z, s.x, ground + look, s.z];
  if (o.jet) g.play.blowhole.phase = o.jet;
  for (let i = 0; i < 4; i++) g.step(1 / 30);
  g.renderEnabled = true; g.step(1 / 30); g.renderEnabled = false;
  const c = window.__stage; c.width = 480; c.height = 360; const x2 = c.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(g.canvas, 0, 0, 480, 360);
  return c.toDataURL('image/jpeg', 0.94);
}
