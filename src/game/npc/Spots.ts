import type { Campfire } from '../Campfire';
import type { Dressing } from '../../world/Dressing';
import type { Landmarks } from '../../world/Landmarks';
import type { Route } from '../../world/Route';
import type { Sites } from '../../world/Sites';
import { FISH_HOUSE } from '../../world/Harbor';
import { byTree, ROPE as BATH_ROPE } from '../../world/Pool';
import { TENTS } from '../../world/tents';
import { HOUSES, ofHouse, STEP_DOWN, TREE, VILLAGE } from '../../world/village/plan';
import type { World } from '../../world/World';
import { ringerPlace } from '../play/Instruments';

/** A place in somebody's day. With `seat`, (x, z) is the middle of the seat and `seat` the height of its top. */
export interface Spot { x: number; z: number; yaw: number; seat?: number; y?: number;
  /** where to stand before taking it, when that is not simply in front (steps, a porch); with a third number, at that height (upstairs) */
  from?: [number, number, number?];
}

/**
 * The islanders' own bits of the island: a stool by the fire, the easel by the lagoon,
 * toys in the sand. Laid out before the plants, like Sites and Landmarks; then every named place in a schedule is looked up here.
 */
export class Spots {
  readonly named = new Map<string, Spot>();
  /** where the painter's things stand, for the pictures on them */
  readonly easel = { x: -324.6, z: 238.6, yaw: 0 };
  private items: { asset: string; x: number; z: number; yaw: number; tint?: number; solid?: 'low' | 'tall' | 'post' }[] = [];

  constructor(private world: World, private route: Route, private landmarks: Landmarks, private sites: Sites) {
    const lm = world.meta.landmarks;
    this.put('rushStool', lm.camp.x + 1.15, lm.camp.z - 2.15, 0.4, 0, 'low');
    this.put('sandToys', -28.1, 209.3, 0.5, 0);
    // the easel faces its painter, who looks past it over the lagoon
    const e = this.easel, look = Math.atan2(-440 - e.x, 265 - e.z);
    e.yaw = look + Math.PI;
    this.put('easel', e.x, e.z, e.yaw, 2.4, 'low');
    const s = Math.sin(look), c = Math.cos(look);
    this.put('paintBox', e.x - s * 0.5 - c * 0.75, e.z - c * 0.5 + s * 0.75, e.yaw + 0.4, 0, 'low');
    this.put('canvasLeaning', e.x + s * 0.1 + c * 1.05, e.z + c * 0.1 - s * 1.05, e.yaw - 0.5, 0);
    this.named.set('lagoon:easel', { x: e.x - s * 0.62, z: e.z - c * 0.62, yaw: look });
    this.named.set('lagoon:shore', { x: e.x - 5.2, z: e.z + 1.4, yaw: look });
  }

  private put(asset: string, x: number, z: number, yaw: number, clear: number, solid?: 'low' | 'tall' | 'post', tint?: number): void {
    this.items.push({ asset, x, z, yaw, solid, tint });
    if (clear > 0) this.world.keepClear(x, z, clear);
  }

  build(dressing: Dressing): void {
    for (const i of this.items) dressing.place(i.asset, i.x, i.z, i.yaw, { solid: i.solid, tint: i.tint, far: 120 });
  }

  /** Look up the places that belong to other parts of the island, once those are laid out. */
  resolve(campfire: Campfire): void {
    const { named, landmarks: lm, sites, world: w } = this, L = lm.spots, m = w.meta.landmarks;
    const seat = (name: string, x: number, z: number, list: { x: number; y: number; z: number; yaw: number }[] = lm.seats) => {
      let best: { x: number; y: number; z: number; yaw: number } | null = null, d = 3;
      for (const s of list) { const k = Math.hypot(s.x - x, s.z - z); if (k < d && ![...named.values()].some((n) => n.x === s.x && n.z === s.z)) { d = k; best = s; } }
      if (best) named.set(name, { x: best.x, z: best.z, yaw: best.yaw, seat: best.y });
      else console.warn('[npc] no seat for', name);
    };
    // behind the counters, looking over them
    const behind = (name: string, x: number, z: number, yaw: number, back: number) => named.set(name, { x: x - Math.sin(yaw) * back, z: z - Math.cos(yaw) * back, yaw });
    for (const s of L.stalls) if (!named.has(`stall:${s.kind}`)) behind(`stall:${s.kind}`, s.x, s.z, s.yaw, s.kind === 'grill' ? 0.78 : 0.95);
    // and a customer's place on the other side, a little to one side so that the player can get to the middle
    for (const s of L.stalls) if (!named.has(`visit:${s.kind}`)) named.set(`visit:${s.kind}`, { x: s.x + Math.sin(s.yaw) * 1.45 + Math.cos(s.yaw) * 0.6, z: s.z + Math.cos(s.yaw) * 1.45 - Math.sin(s.yaw) * 0.6, yaw: s.yaw + Math.PI });
    behind('pier:stall', m.pier.x - 9, m.pier.z - 17, 0.5, 0.95);
    seat('market:benchA', 4.2, 200.6); seat('market:benchA2', 4.2, 200.6); seat('market:benchB', 20.8, 200.6);
    seat('bay:bench', -14.5, 199.6);
    seat('bay:picnicA', 38, 203.8); seat('bay:picnicB', 38, 205.4);
    seat('pier:bench', 254.5, 280.5); seat('pier:bench2', 255.3, 280.3);
    seat('pier:log', m.pier.x + 1.5, m.pier.z - 24, sites.rests);
    const c = m.clearing;
    seat('clearing:bench', c.x + 11.5, c.z + 3); seat('clearing:bench2', c.x + 11.5, c.z + 3.8);
    seat('clearing:picnic', c.x - 4.5, c.z + 17);
    seat('surf:bench', 519.5, 99.5); seat('lagoon:bench', -322.5, 231.5);
    seat('pavilion:0', -99, -122, sites.rests.filter((r) => r.pose === 'chair' && Math.hypot(r.x + 95, r.z + 120) < 16));
    seat('pavilion:1', -99, -122, sites.rests.filter((r) => r.pose === 'chair' && Math.hypot(r.x + 95, r.z + 120) < 16));
    campfire.seats.forEach((s, i) => named.set(`fire:${i}`, { x: s.x, z: s.z, seat: s.y, yaw: Math.atan2(m.camp.x - s.x, m.camp.z - s.z) }));
    { const x = m.camp.x + 1.15, z = m.camp.z - 2.15; named.set('fire:stool', { x, z, seat: w.terrainAt(x, z) + 0.41, yaw: Math.atan2(m.camp.x - x, m.camp.z - z) }); }
    { const by = (name: string, dx: number, dz: number) => named.set(name, { x: m.camp.x + dx, z: m.camp.z + dz, yaw: Math.atan2(-dx, -dz) }); by('fire:a', -2.7, -1.1); by('fire:b', -0.9, -3.0); }
    named.set('fire:dance', { x: m.camp.x + 3.1, z: m.camp.z + 1.9, yaw: -2.2 });
    named.set('sand:treat', { x: -26.6, z: 207.9, yaw: -0.785 });
    named.set('sand:a', { x: -28.35, z: 208.5, yaw: 0.35 }); named.set('sand:b', { x: -27.1, z: 209.9, yaw: -2.2 });
    named.set('clearing:flowers', { x: c.x + 8.7, z: c.z + 6.7, yaw: 0.95 }); named.set('clearing:well', { x: c.x + 11.4, z: c.z - 0.9, yaw: 1.0 });
    if (L.balloon) { const b = L.balloon; named.set('balloon:a', { x: b.x + 3.3, z: b.z + 0.9, yaw: 1.3 }); named.set('balloon:b', { x: b.x + 1.2, z: b.z + 3.4, yaw: 0.3 }); }
    if (L.bells[0]) { const b = L.bells[0]; named.set('bell:front', { x: b.x + 0.6, z: b.z + 5.2, yaw: 0.2 }); named.set('bell:side', { x: b.x + 3.2, z: b.z + 2.2, yaw: 1.2 }); named.set('bell:rope', ringerPlace(b)); }
    // at the rail of the bathing deck, looking over to the jumping rock
    for (const [k, x, z] of [['a', 1.5, 3.32], ['b', 1.58, 2.74], ['c', 1.5, 2.12]] as const) named.set(`pool:${k}`, { ...byTree(x, z), y: BATH_ROPE.y + BATH_ROPE.deck, yaw: BATH_ROPE.yaw + 1.05 });
    named.set('pier:end', { x: m.pier.x - 1.15, z: m.pier.z + 44, yaw: -Math.PI / 2, y: m.pier.deck });
    named.set('pier:end2', { x: m.pier.x - 1.15, z: m.pier.z + 41.4, yaw: -Math.PI / 2, y: m.pier.deck });
    {
      const near = (x: number, z: number, off: number): Spot => {
        const S = this.route.plan.stations;
        let b = S[0];
        for (const s of S) if (Math.hypot(s.x - x, s.z - z) < Math.hypot(b.x - x, b.z - z)) b = s;
        return { x: b.x - b.dz * off, z: b.z + b.dx * off, yaw: Math.atan2(-b.dx, -b.dz) };
      };
      const h = this.route.plan.stations[this.route.plan.gate - 4];      // on the forecourt of the gate, out of the way
      named.set('trail:head', { ...near(h.x, h.z, 1.3), y: h.y });
      named.set('trail:fork', { x: -27.6, z: -12.2, yaw: 0.4 });
    }
    // doors: they go in and are gone until morning
    named.set('home:hut', { x: -69.65, z: 151.2, y: 4.05, yaw: 0 });                         // the lodge's back door
    // the tents: over the veranda and in at the door
    for (const t of TENTS) {
      const s = Math.sin(t.yaw), c = Math.cos(t.yaw);
      named.set(`home:${t.id}Tent`, { x: t.x + s * 1.9, z: t.z + c * 1.9, y: w.terrainAt(t.x, t.z) + 0.18, yaw: t.yaw + Math.PI, from: [t.x + s * 4.1, t.z + c * 4.1] });
    }
    { const h = FISH_HOUSE; named.set('home:shed', { x: h.x, z: h.z + h.wall + 0.5, y: w.groundAt(h.x, h.z + h.wall + 0.5, w.terrainAt(h.x, h.z) + 0.9), yaw: Math.PI, from: [h.x, h.z + h.steps] }); }
    // 半山村: the doorsteps, two seats on the bench round its big tree, and in front of 石头's chopping block
    for (const h of HOUSES) {
      const [x, z] = ofHouse(h, h.gate, h.d + 0.55), [fx, fz] = ofHouse(h, h.gate, h.foot + 0.35);
      named.set(`home:${h.id}`, { x: VILLAGE.x + x, z: VILLAGE.z + z, y: VILLAGE.y + h.y, yaw: h.q * Math.PI / 2 + Math.PI, from: [VILLAGE.x + fx, VILLAGE.z + fz, VILLAGE.y + h.y - STEP_DOWN] });
      if (h.id === 'shi') { const [bx, bz] = ofHouse(h, -5, 4.7); named.set('village:block', { x: VILLAGE.x + bx, z: VILLAGE.z + bz, y: VILLAGE.y + h.y - STEP_DOWN, yaw: h.q * Math.PI / 2 }); }
    }
    for (const [name, a] of [['village:tree', 1.9], ['village:tree2', 0.7]] as const) named.set(name, { x: VILLAGE.x + TREE.x + Math.sin(a), z: VILLAGE.z + TREE.z + Math.cos(a), yaw: a, seat: VILLAGE.y + 0.45 });
    named.set('home:villa', { x: -157, z: 206.5, yaw: -2 });
    named.set('home:surf', { x: 503.2, z: 47.3, yaw: Math.PI / 2 });                      // the surf house's back door
    {
      // up the steps to the windmill's door
      const mill = L.mills.find((k) => k.kind === 'wind');
      if (mill) { const sx = Math.sin(mill.yaw), cz = Math.cos(mill.yaw), at = (d: number): [number, number] => [mill.x + sx * d, mill.z + cz * d]; const [x, z] = at(4.85); named.set('home:mill', { x, z, y: w.groundAt(x, z, w.terrainAt(x, z) + 0.8), yaw: mill.yaw + Math.PI, from: at(5.75) }); }
    }
  }
}
