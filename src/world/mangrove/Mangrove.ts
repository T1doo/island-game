import type { Places } from '../../game/Places';
import type { Beaches } from '../Beaches';
import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { BRIDGE, bridgeY, CANOES, DECK, FLOAT, HIDE, LANDING, out, POND, RAMP, WALK, YAW } from './plan';

const WARM: [number, number, number] = [0.8, 0.5, 0.26];
/** How deep the dugout sits (SPECS in src/game/beach/Craft.ts). */
export const DRAUGHT = 0.14;

/** What is built in 红树湾: the gangway and landing 听潮埠, the walk along the mud, the bridge and the hide 望鹭台. What can be done there is in src/game/mangrove. */
export class Mangrove {
  constructor(world: World, sites: Sites, landmarks: Landmarks, beaches: Beaches) {
    const deck = (a: readonly [number, number, number], b: readonly [number, number, number], half: number, lift?: (t: number) => number) => {
      const [ax, az] = out(a[0], a[2]), [bx, bz] = out(b[0], b[2]);
      world.addDeck(ax, az, a[1], bx, bz, b[1], half, lift, undefined, 0.05, 0.05).wood = true;
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2);
      for (let i = 0; i <= n; i++) world.keepClear(ax + (bx - ax) * i / n, az + (bz - az) * i / n, half + 0.15);
    };
    const L = LANDING, F = FLOAT, midU = (L.u0 + L.u1) / 2, midW = (L.w0 + L.w1) / 2;
    deck([RAMP.u, RAMP.y0, RAMP.w0], [RAMP.u, DECK, RAMP.w1], RAMP.half);
    deck([L.u0, DECK, midW], [L.u1, DECK, midW], (L.w1 - L.w0) / 2);
    deck([midU, (DECK + F.y) / 2, F.w0], [midU, (DECK + F.y) / 2, F.w0 + 0.28], 0.9);
    deck([F.u0, F.y, (F.w0 + F.w1) / 2], [F.u1, F.y, (F.w0 + F.w1) / 2], (F.w1 - F.w0) / 2);
    deck([WALK.u0 - WALK.half, DECK, WALK.w], [WALK.u1, DECK, WALK.w], WALK.half);
    deck([BRIDGE.u, DECK, BRIDGE.w0], [BRIDGE.u, HIDE.y, BRIDGE.w1], BRIDGE.half, (t) => bridgeY(BRIDGE.w0 + (BRIDGE.w1 - BRIDGE.w0) * t) - DECK - (HIDE.y - DECK) * t);
    deck([HIDE.u, HIDE.y, HIDE.w - HIDE.half], [HIDE.u, HIDE.y, HIDE.w + HIDE.half], HIDE.half);

    const lamp = (u: number, y: number, w: number, r: number, floor: number) => { const [x, z] = out(u, w); landmarks.lamps.push({ x, y, z, r, color: WARM, floor, halo: 0.8 }); };
    for (const s of [-1, 1]) { lamp(RAMP.u + s * 1.42, RAMP.y0 + 1.98, RAMP.w0 + 0.3, 5, RAMP.y0); lamp(s < 0 ? L.u0 + 0.55 : L.u1 - 0.53, DECK + 1.78, L.w1 + 0.26, 7, DECK); }
    lamp(HIDE.u, HIDE.y + 2.43, HIDE.w, 6, HIDE.y);

    const rest = (u: number, y: number, w: number, yaw: number, text: string) => { const [x, z] = out(u, w); sites.rests.push({ x, y, z, yaw: YAW + yaw, pose: 'chair', text, r: 0.85 }); };
    for (const u of [-7.65, -6.75]) rest(u, DECK + 0.442, L.w0 + 0.42, 0, '坐在码头的长凳上');
    for (const s of [-1, 1]) for (const w of [-1.1, 0.75]) rest(HIDE.u + s * 1.96, HIDE.y + 0.452, HIDE.w + w, -s * Math.PI / 2, '坐下来等白鹭');

    for (const c of CANOES) { const [x, z] = out(c.u, c.w); beaches.spots.craft.push({ kind: 'dugout', x, y: -DRAUGHT, z, yaw: YAW + c.turn, tint: c.tint, pitch: 0, afloat: true, reach: 1.1 }); }
  }

  build(dressing: Dressing): void {
    const [ax, az] = out(-15, -27.5), [bx, bz] = out(-34, -18);          // (origins of the models in wood_mangrove.py)
    dressing.place('mangroveDock', ax, az, YAW, { y: 0, solid: 'mesh', far: 420 });
    dressing.place('mangroveHide', bx, bz, YAW, { y: 0, solid: 'mesh', far: 420 });
    for (const s of [-1, 1]) { const [x, z] = out(RAMP.u, RAMP.w0 + 0.3 + s * 0.0865); dressing.label('红树湾', x, RAMP.y0 + 2.36, z, YAW + (s < 0 ? Math.PI : 0), 0.92, 0.3, { color: '#fff6e0' }); }
  }

  /** The telescope of the hide, pointed at the far bank of the pond. */
  look(places: Places): void {
    const [x, z] = out(HIDE.u + 0.9, HIDE.w + 1.7), [px, pz] = out(POND.u, POND.w + 5), y = HIDE.y;
    places.telescope(x, z, Math.atan2(px - x, pz - z), Math.atan2(0.9 - y - 1.44, Math.hypot(px - x, pz - z)), '望鹭台', y);
  }
}
