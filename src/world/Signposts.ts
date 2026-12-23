import * as THREE from 'three';
import { onPhone } from '../core/phoneTextures';
import { whenRestored } from '../render/lost';
import type { Dressing } from './Dressing';
import { POIS } from './plan';
import type { Route } from './Route';
import type { World } from './World';

/**
 * One arm of a signpost. A place of the plan (its id in POIS) is enough: the arm then points the way the path sets out
 * for it and says how far it is to walk. Anything else gives its words and the point it points at.
 */
export type Arm = string | { to: string; name: string } | { text: string; sub?: string; towards: [number, number]; tint?: number };

interface Board { text: string; sub: string; yaw: number; tint: number }
interface Post { id: string; x: number; y: number; z: number; boards: Board[] }

/** What an arm is painted, as in BaySigns.ts: water, mountain and sights, houses, forest and meadows. */
const SEA = 0x27788a, HIGH = 0xb8452f, HOUSE = 0xd08a2a, GREEN = 0x4b7a3c;
const WOODS = new Set(['clearing', 'meadow', 'forestLake', 'banyan', 'mushrooms', 'bambooGrove', 'archery', 'treeHouse', 'plot', 'kitchenGarden', 'canopyWalk', 'ranch']);
/** Height of the first arm and the space between two (the models are `finger_post` and `arm` in tools/blender/bay_signs.py). */
const FIRST = 2.68, STEP = 0.245;
/** The painted face of an arm, in metres, and where its middle is along the arm. */
const FACE = { w: 1.0, h: 0.1445, at: 0.62, off: 0.0205 };
const COLS = 4;

/** Where the paths part, and what is written there. The post itself finds its place beside the path. */
const JUNCTIONS: { id: string; at: [number, number]; /** exactly here, not just near by */ fixed?: true; arms: Arm[] }[] = [
  { id: 'camp', at: [-54, 169], arms: [{ to: 'spawn', name: '月牙湾' }, 'clearing', 'cafe', 'park', { to: 'pier', name: '老栈桥渔村' }] },
  { id: 'lagoonTurn', at: [-92, 138], arms: ['clearing', { to: 'lagoonDock', name: '翡翠泻湖' }, 'park', { to: 'camp', name: '海滩营地' }] },
  { id: 'park', at: [-239.2, 201.7], arms: ['park', { to: 'lagoonDock', name: '翡翠泻湖' }, { to: 'camp', name: '海滩营地' }] },
  { id: 'clearing', at: [-88, 90], arms: [{ to: 'trailhead', name: '登山口' }, 'windmill', 'banyan', { to: 'cliffs', name: '风之崖' }, { to: 'camp', name: '海滩营地' }] },
  { id: 'fork', at: [-32, -17], fixed: true, arms: [{ to: 'summit', name: '望海峰' }, 'pool', { to: 'surf', name: '长浪滩' }, { to: 'spawn', name: '月牙湾' }] },
  { id: 'meadowTurn', at: [-176, 47], arms: ['bambooGrove', 'mirrorBeach', { to: 'cliffs', name: '风之崖' }, 'clearing'] },
  { id: 'mirrorTurn', at: [-333.4, 28.4], arms: ['mirrorBeach', 'bambooGrove', { to: 'cliffs', name: '风之崖' }, 'clearing'] },
  { id: 'mirrorBeach', at: [-446.6, 40.6], arms: [{ text: '赶海小棚', sub: '捉蛏子 · 耙花蛤', towards: [-456, 52], tint: SEA }, 'shadowDial', 'flowerGallery', 'bambooGrove', 'clearing'] },
  { id: 'lakeTurn', at: [-248, -19], arms: ['forestLake', { to: 'cliffs', name: '风之崖' }, 'clearing'] },
  { id: 'rangeTurn', at: [-321, -130], arms: [{ to: 'cliffs', name: '风之崖' }, 'basalt', 'archery', 'clearing'] },
  { id: 'lookout', at: [-414.5, -228], arms: ['basalt', { to: 'cliffs', name: '观景亭' }, { to: 'clearing', name: '林间空地' }] },
  { id: 'shore', at: [-505, -216.5], arms: [{ text: '潮池', sub: '蹲下来看看', towards: [-541, -250], tint: SEA }, { text: '海水喷泉', sub: '站上去试试', towards: [-575.3, -254.5], tint: SEA }, { to: 'cliffs', name: '风之崖' }] },
  // the two paths along the coast
  { id: 'coastWest', at: [-542.6, -209], arms: ['sunsetDeck', 'shadowDial', 'mirrorBeach', 'flowerGallery', 'basalt'] },
  { id: 'coastNorth', at: [-519.5, -284.4], arms: ['sealView', 'whaleBones', { text: '沉船湾', sub: '沙滩上有漂流瓶', towards: [-300, -354], tint: SEA }, 'basalt'] },
  { id: 'coastLagoon', at: [-322, 202.8], arms: ['flowerGallery', 'mirrorBeach', 'shadowDial', 'sunsetDeck', { to: 'lagoonDock', name: '翡翠泻湖' }] },
  { id: 'wreckBay', at: [-287.6, -351.8], arms: ['whaleBones', { to: 'sealView', name: '望帆台' }, { text: '潮音洞口', sub: '沿悬崖下的木栈道', towards: [-60, -368], tint: SEA }] },
  { id: 'cafe', at: [52, 170], arms: ['cafe', 'sevenDays', 'restaurant', { to: 'pier', name: '老栈桥渔村' }, { to: 'camp', name: '海滩营地' }] },
  { id: 'restaurant', at: [150, 219], arms: ['restaurant', 'sevenDays', { to: 'pier', name: '老栈桥渔村' }, 'cafe'] },
  { id: 'pier', at: [257.2, 290.6], fixed: true, arms: [{ text: '老栈桥', sub: '钓鱼 · 划船', towards: [252, 322], tint: SEA }, { to: 'stationHamlet', name: '小火车站' }, 'restaurant', 'cafe', { to: 'spawn', name: '月牙湾' }] },
  { id: 'raftDock', at: [170, 87], arms: ['pottery', 'village', { to: 'raftDock', name: '听竹渡' }, { to: 'raftStage', name: '潮音渡' }, { to: 'riverBridge', name: '溪谷廊桥' }] },
  { id: 'villageTurn', at: [179, 104], arms: ['village', 'pottery', { to: 'raftDock', name: '听竹渡' }, { to: 'pier', name: '老栈桥渔村' }] },
  { id: 'potteryTurn', at: [196.4, 121], arms: ['pottery', 'village', { to: 'raftDock', name: '听竹渡' }, { to: 'raftStage', name: '潮音渡' }, { to: 'pier', name: '老栈桥渔村' }] },
  { id: 'bridge', at: [88, 21], arms: [{ to: 'raftDock', name: '听竹渡' }, 'treeHouse', { to: 'surf', name: '长浪滩' }, { to: 'fork', name: '三岔口' }] },
  { id: 'canopyFoot', at: [262, 55.4], arms: ['canopyWalk', 'kitchenGarden'] },
  { id: 'gardenTurn', at: [253.6, -2], arms: ['kitchenGarden', 'treeHouse', { to: 'surf', name: '长浪滩' }, { to: 'fork', name: '三岔口' }] },
  { id: 'surf', at: [507, 70], arms: ['hotel', { to: 'surf', name: '冲浪小屋' }, { to: 'stationSurf', name: '小火车站' }, 'hotSpring', 'treeHouse', { to: 'fork', name: '三岔口' }] },
  { id: 'teaTurn', at: [390, 45], arms: ['teaHouse', { to: 'stationTea', name: '小火车站' }, { to: 'surf', name: '长浪滩' }, 'treeHouse', { to: 'fork', name: '三岔口' }] },
  { id: 'teaGate', at: [379, 132], arms: [{ text: '茶山梯田', sub: '采茶', towards: [386, 142], tint: GREEN }, { to: 'stationTea', name: '小火车站' }, { to: 'surf', name: '长浪滩' }, 'treeHouse'] },
  { id: 'turtleTurn', at: [394.6, 173.2], arms: ['turtleBeach', 'teaHouse', { to: 'surf', name: '长浪滩' }] },
  { id: 'turtleBeach', at: [427.6, 247.4], arms: ['turtleBeach', { to: 'stationTea', name: '小火车站' }, 'teaHouse', { to: 'surf', name: '长浪滩' }] },
  { id: 'springsTurn', at: [488, 62], arms: ['hotSpring', { to: 'cableLow', name: '缆车站' }, 'hotel', { to: 'fork', name: '三岔口' }] },
  { id: 'springs', at: [356.4, -196.4], arms: [{ text: '泉眼', sub: '煮温泉蛋', towards: [340, -193.8] }, 'seaFall', { to: 'surf', name: '长浪滩' }] },
  { id: 'springsTop', at: [305.4, -193], arms: ['seaFallTop', 'hotSpring'] },
  { id: 'seaFall', at: [283.4, -293.4], arms: [{ text: '水帘后面', sub: '小心脚下湿滑', towards: [259, -309], tint: SEA }, { text: '鲣鸟岩架', sub: '慢慢走近', towards: [254.7, -317.4], tint: SEA }, 'hotSpring', { to: 'surf', name: '长浪滩' }] },
  { id: 'seaFallTop', at: [249.6, -278.6], arms: [{ text: '绳降台', sub: '扣好绳子再下', towards: [245.1, -282.7], tint: SEA }, 'hotSpring'] },
  { id: 'cableTurn', at: [441, -110], arms: [{ to: 'cableLow', name: '缆车 · 听涛站' }, 'phoenix', 'ranch', 'hotSpring', { to: 'surf', name: '长浪滩' }] },
  { id: 'ranchTurn', at: [390, -88.6], arms: ['phoenix', 'ranch', { to: 'cableLow', name: '缆车 · 听涛站' }, { to: 'surf', name: '长浪滩' }] },
  { id: 'bridleEnd', at: [471, -40.4], arms: [{ to: 'ranch', name: '云坡牧场' }, 'hotSpring', { to: 'surf', name: '长浪滩' }] },
  { id: 'mangrove', at: [418.5, -146], arms: ['mangrove', 'hotSpring', { to: 'cableLow', name: '缆车 · 听涛站' }, { to: 'surf', name: '长浪滩' }] },
  { id: 'cableHill', at: [138.6, -183.6], arms: [{ to: 'cableTop', name: '缆车 · 揽云站' }, 'watchtower', { to: 'summit', name: '望海峰' }, { to: 'fork', name: '三岔口' }] },
  { id: 'lagoon', at: [-329, 236], arms: [{ to: 'lagoonDock', name: '泻湖小码头' }, 'park', { to: 'camp', name: '海滩营地' }] },
];

/**
 * Signposts at the junctions of the paths. Directions and distances are worked out from the paths themselves, so they
 * stay right when a path is moved. Made before the plants (it keeps them off), built with the dressing; all the
 * lettering is one picture and one mesh. The posts of the bay itself are in BaySigns.ts, with the same models.
 */
export class Signposts {
  readonly posts: Post[] = [];
  private net: { x: number; z: number; next: [number, number][] }[] = [];
  private paint: THREE.MeshStandardMaterial | null = null;

  constructor(private world: World, route: Route) {
    const lines = world.meta.paths.filter((p) => p.id !== 'main' && p.id !== 'summit').map((p) => p.pts.map((q) => [q[0], q[2]]));
    lines.push(route.plan.stations.map((s) => [s.x, s.z]));        // the trail as it is really walked, in place of the baked one
    const starts = lines.map((l) => { const first = this.net.length; this.line(l); return first; });
    this.close(starts.flatMap((a, i) => [a, (starts[i + 1] ?? this.net.length) - 1]), (i) => starts.filter((a) => a <= i).length);
    for (const j of JUNCTIONS) { const p = j.fixed ? { x: j.at[0], z: j.at[1] } : this.beside(...j.at); this.add(j.id, p.x, p.z, j.arms); route.openRail(p.x, p.z, 2.6); }
  }

  /** A path becomes a string of points at most 2 m apart, tied to every other path it touches. */
  private line(pts: number[][]): void {
    const net = this.net, first = net.length;
    for (let i = 0; i < pts.length; i++) {
      const [bx, bz] = pts[i], [ax, az] = pts[Math.max(0, i - 1)], n = i ? Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 2)) : 1;
      for (let k = 1; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, me = net.length;
        net.push({ x, z, next: [] });
        if (me > first) this.tie(me, me - 1);
      }
    }
    for (let i = first; i < net.length; i++) for (let k = 0; k < first; k++) if (Math.abs(net[i].x - net[k].x) < 4.5 && Math.abs(net[i].z - net[k].z) < 4.5) this.tie(i, k);
  }
  /** Some paths only begin across a meadow from the next one: their loose ends are tied to the nearest other path. */
  private close(ends: number[], line: (i: number) => number): void {
    const gaps: [number, number][] = [];
    for (const e of ends) {
      const me = this.net[e];
      if (me.next.some(([k]) => line(k) !== line(e))) continue;
      let best = -1, d = 32;
      this.net.forEach((p, i) => { const r = Math.hypot(p.x - me.x, p.z - me.z); if (line(i) !== line(e) && r < d) { d = r; best = i; } });
      if (best >= 0) gaps.push([e, best]);
    }
    for (const [a, b] of gaps) {
      const p = this.net[a], q = this.net[b], n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 2);
      let last = a;
      for (let k = 1; k < n; k++) { this.net.push({ x: p.x + (q.x - p.x) * k / n, z: p.z + (q.z - p.z) * k / n, next: [] }); this.tie(this.net.length - 1, last); last = this.net.length - 1; }
      this.tie(last, b);
    }
  }
  private tie(a: number, b: number): void {
    const d = Math.hypot(this.net[a].x - this.net[b].x, this.net[a].z - this.net[b].z);
    this.net[a].next.push([b, d]); this.net[b].next.push([a, d]);
  }
  private nearest(x: number, z: number): number {
    let best = 0, d = Infinity;
    this.net.forEach((p, i) => { const e = Math.hypot(p.x - x, p.z - z); if (e < d) { d = e; best = i; } });
    return best;
  }

  /** The first level place beside a junction that is off every path and not taken by anything else. */
  private beside(x: number, z: number): { x: number; z: number } {
    const w = this.world, y = w.terrainAt(x, z);
    let best = { x: x + 1.9, z }, cost = Infinity;
    for (let r = 1.5; r <= 6; r += 0.5) for (let a = 0; a < 24; a++) {
      const px = x + Math.cos(a * Math.PI / 12) * r, pz = z + Math.sin(a * Math.PI / 12) * r, q = this.net[this.nearest(px, pz)], off = Math.hypot(q.x - px, q.z - pz);
      if (off < 1.5 || w.isClear(px, pz, 0.25) && w.insideBuilt(px, pz, 0.5, w.terrainAt(px, pz) + 0.4, w.terrainAt(px, pz) + 3) > 0) continue;
      const c = r + Math.abs(off - 1.7) * 2 + Math.abs(w.terrainAt(px, pz) - y) * 3 + (1 - w.terrainSteepAt(px, pz)) * 8 + (w.isClear(px, pz, 0.4) ? 2.5 : 0);
      if (c < cost) { cost = c; best = { x: px, z: pz }; }
    }
    return best;
  }

  /** The way each arm points and how far it is, along the paths. */
  private ways(x: number, z: number): { from: number[]; far: Float64Array } {
    const net = this.net, n = net.length, far = new Float64Array(n).fill(Infinity), from = new Array<number>(n).fill(-1), done = new Uint8Array(n);
    const start = this.nearest(x, z);
    far[start] = 0;
    const open = [start];
    while (open.length) {
      let k = 0;
      for (let i = 1; i < open.length; i++) if (far[open[i]] < far[open[k]]) k = i;
      const at = open[k];
      open[k] = open[open.length - 1]; open.pop();
      if (done[at]) continue;
      done[at] = 1;
      for (const [to, d] of net[at].next) if (far[at] + d < far[to]) { far[to] = far[at] + d; from[to] = at; open.push(to); }
    }
    return { from, far };
  }

  /** Set up a post at (x, z), standing on the ground or at the height `y`. Call before the plants are placed. */
  add(id: string, x: number, z: number, arms: Arm[], y = this.world.terrainAt(x, z)): void {
    const ways = this.ways(x, z), boards: Board[] = [];
    for (const arm of arms) {
      if (typeof arm === 'object' && 'text' in arm) { boards.push({ text: arm.text, sub: arm.sub ?? '', yaw: Math.atan2(z - arm.towards[1], arm.towards[0] - x), tint: arm.tint ?? HIGH }); continue; }
      const place = POIS.find((p) => p.id === (typeof arm === 'string' ? arm : arm.to));
      if (!place) { console.warn('signpost: no place', arm); continue; }
      let at = this.nearest(place.x, place.z), tx = place.x, tz = place.z;
      const q = this.net[at], far = ways.far[at] + Math.hypot(q.x - place.x, q.z - place.z);
      // the point about nine metres along the way is the one to point at
      if (ways.far[at] > 9) { while (ways.from[at] >= 0 && ways.far[at] > 9) at = ways.from[at]; tx = this.net[at].x; tz = this.net[at].z; }
      const sub = far < 60 ? '' : far < 995 ? `${Math.round(far / 10) * 10} 米` : `${(far / 1000).toFixed(1)} 公里`;
      const tint = WOODS.has(place.id) ? GREEN : place.kind === 'water' || place.kind === 'boat' || place.kind === 'spawn' ? SEA : place.kind === 'building' || place.kind === 'village' || place.kind === 'camp' ? HOUSE : HIGH;
      boards.push({ text: typeof arm === 'string' ? place.name : arm.name, sub, yaw: Math.atan2(z - tz, tx - x), tint });
    }
    this.posts.push({ id, x, y, z, boards });
    this.world.keepClear(x, z, 1.5);
  }

  /** Where somebody stands who looks after the post `id`: between it and the path, facing it. */
  keeper(id: string): { x: number; z: number; yaw: number } {
    const p = this.posts.find((q) => q.id === id) ?? this.posts[0], q = this.net[this.nearest(p.x, p.z)], yaw = Math.atan2(p.x - q.x, p.z - q.z);
    return { x: p.x - Math.sin(yaw) * 0.68, z: p.z - Math.cos(yaw) * 0.68, yaw };
  }

  build(dressing: Dressing): void {
    const faces: { u: number; v: number }[] = [], words = new Map<string, number>();
    for (const p of this.posts) {
      dressing.place('fingerPost', p.x, p.z, 0.4, { y: p.y, far: 320 });
      this.world.addCollider(p.x, p.z, 0.2);
      p.boards.forEach((b, i) => dressing.place('fingerArm', p.x, p.z, b.yaw, { y: p.y + FIRST - i * STEP, tint: b.tint, far: 260 }));
      for (const b of p.boards) { const key = `${b.text}|${b.sub}`; if (!words.has(key)) words.set(key, words.size); }
    }
    const rows = Math.ceil(words.size / COLS), W = onPhone() ? 1024 : 2048, cw = W / COLS, ch = Math.floor(cw * FACE.h / FACE.w), H = rows * ch;
    for (const k of words.values()) faces.push({ u: (k % COLS) / COLS, v: Math.floor(k / COLS) / rows });
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d')!, tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const write = () => {
      g.clearRect(0, 0, W, H);
      g.textBaseline = 'middle'; g.fillStyle = '#fff4d8';
      for (const [key, k] of words) {
        const [text, sub] = key.split('|'), x = (k % COLS) * cw, y = (Math.floor(k / COLS) + 0.53) * ch, pad = cw * 0.05;
        g.font = `600 ${ch * 0.46}px AtlasKai, "Noto Serif SC", "KaiTi", serif`;
        const small = sub ? g.measureText(sub).width : 0, room = cw - pad * 2 - (small ? small + cw * 0.04 : 0);
        g.textAlign = 'right'; if (sub) g.fillText(sub, x + cw - pad, y + ch * 0.08);
        let size = ch * 0.74;
        g.font = `700 ${size}px AtlasKai, "Noto Serif SC", "KaiTi", serif`;
        size *= Math.min(1, room / g.measureText(text).width);
        g.font = `700 ${size}px AtlasKai, "Noto Serif SC", "KaiTi", serif`;
        g.textAlign = sub ? 'left' : 'center'; g.fillText(text, sub ? x + pad : x + cw / 2, y);
      }
      tex.needsUpdate = true;
    };
    write();
    void document.fonts?.load('700 40px AtlasKai', '海岛').then(write, () => {});
    whenRestored(write);

    const pos: number[] = [], nrm: number[] = [], uv: number[] = [], index: number[] = [];
    for (const p of this.posts) p.boards.forEach((b, i) => {
      const f = faces[words.get(`${b.text}|${b.sub}`)!], c = Math.cos(b.yaw), s = Math.sin(b.yaw), y = p.y + FIRST - i * STEP;
      for (const side of [1, -1]) {
        const at = pos.length / 3;
        for (const [a, h] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const lx = FACE.at + a * side * FACE.w / 2, lz = FACE.off * side;
          pos.push(p.x + c * lx + s * lz, y + h * FACE.h / 2, p.z - s * lx + c * lz);
          nrm.push(s * side, 0, c * side);
          uv.push(f.u + (a + 1) / 2 / COLS, 1 - f.v - (1 - h) / 2 / rows);
        }
        index.push(at, at + 1, at + 2, at, at + 2, at + 3);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    this.paint = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0, emissive: 0xffe2a8, emissiveMap: tex, emissiveIntensity: 0 });
    const mesh = new THREE.Mesh(geo, this.paint);
    mesh.name = 'signpost lettering'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    dressing.group.add(mesh);
  }

  /** The lettering is gilt: it can still be read when the lamps are lit. */
  update(hour: number): void {
    if (this.paint) this.paint.emissiveIntensity = 0.3 * THREE.MathUtils.clamp(Math.max((hour - 17.6) / 1.2, 6.4 - hour), 0, 1);
  }
}
