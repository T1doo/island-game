import type { Dressing } from '../Dressing';
import type { Landmarks } from '../Landmarks';
import type { Sites } from '../Sites';
import type { World } from '../World';
import { BALES, BARROW, BEACH_GATE, BEACH_POST, BELL, BLOCK, BOXES, bridleLine, ENTRY, FRONT, GATE, HALF, HITCH, HORSES, JUMPS, jumpAt, loopLine, open, OXER, PADDOCK, RACK, STABLE, TACK, TRAY, TROUGH, WALK, YARD, YARD_FENCE, type P2 } from './plan';

const LAMP: [number, number, number] = [0.8, 0.5, 0.26];

/** What stands on 云坡牧场: the stable, the fences and gates, the course and the tying posts. The horses and what one does with them are in src/game/horse. */
export class Ranch {
  constructor(private world: World, sites: Sites, landmarks: Landmarks) {
    for (let x = 316; x <= 410; x += 2) for (let z = -76; z <= -16; z += 2) if (open(x, z) < 1) world.keepClear(x, z, 2.1);
    for (const p of bridleLine()) if (p.s % 1.5 < 0.5) world.keepClear(p.x, p.z, 2.7);
    world.keepClear(BEACH_POST.x, BEACH_POST.z, 5);
    const S = STABLE, Y = YARD.y, lamp = (x: number, y: number, z: number, r: number) => landmarks.lamps.push({ x, y, z, r, color: LAMP, floor: Y, halo: 0.8 });
    for (const x of [-4.25, 1.45, 4.3]) lamp(S.x + x, Y + 1.96, S.z + FRONT + 0.5, 6);
    for (const s of [-1, 1]) lamp(ENTRY.x + s * 1.33, Y + 2.18, ENTRY.z + 0.14, 5);
    sites.rests.push({ x: S.x - 1.4, y: Y + 0.525, z: S.z + FRONT + 0.36, yaw: 0, pose: 'chair', text: '坐在马厩门口', r: 0.8 });
    for (const [x, z] of [[-0.5, 0.42]]) sites.rests.push({ x: BALES.x + x, y: Y + 0.72, z: BALES.z + z + 0.1, yaw: 0.1, pose: 'chair', text: '坐到草垛上', r: 0.9 });
  }

  build(dressing: Dressing): void {
    if (!dressing.has('ranchStable')) return;
    const w = this.world, S = STABLE, Y = YARD.y, put = (name: string, o: { x: number; z: number; yaw?: number }, more: Parameters<Dressing['place']>[4] = {}) => dressing.place(name, o.x, o.z, o.yaw ?? 0, { solid: 'mesh', far: 260, ...more });
    put('ranchStable', S, { y: Y, far: 600 });
    HORSES.forEach((h, i) => dressing.label(h.name, S.x + BOXES[i], Y + 2.5, S.z + FRONT + 0.064, 0, 0.6, 0.17, { color: '#f6e7c4' }));
    put('ranchEntry', ENTRY, { y: Y, far: 400 });
    for (const s of [-1, 1]) dressing.label('云坡牧场', ENTRY.x, Y + 2.91, ENTRY.z + s * 0.038, s < 0 ? Math.PI : 0, 1.5, 0.34, { color: '#fff3d6' });
    put('ranchHitch', HITCH, { y: Y }); put('ranchTrough', TROUGH, { y: Y }); put('ranchBlock', BLOCK, { y: Y }); put('ranchBales', BALES, { y: Y }); put('ranchBarrow', BARROW, { y: Y });
    put('ranchTray', { x: TRAY.x, z: TRAY.z, yaw: 0.3 }, { y: Y, solid: undefined, far: 60 });
    put('ranchRack', RACK);
    put('ranchBeachPost', BEACH_POST);
    this.fences(dressing);
    // the course
    for (const j of JUMPS) {
      const p = jumpAt(j), y = w.terrainAt(p.x, p.z) - 0.02, o = { x: p.x, z: p.z, yaw: p.yaw };
      if (j.kind === 'logs') put('ranchLogs', o, { y }); else if (j.kind === 'wall') put('ranchWall', o, { y }); else if (j.kind === 'brush') put('ranchBrush', o, { y }); else if (j.kind === 'barrels') put('ranchBarrels', o, { y });
      else for (const d of j.kind === 'oxer' ? [-OXER / 2, OXER / 2] : [0]) put('ranchStands', { x: p.x + Math.sin(p.yaw) * d, z: p.z + Math.cos(p.yaw) * d, yaw: p.yaw }, { y, tint: j.kind === 'oxer' ? 0x9fd0e4 : 0xffffff });
    }
    const L = loopLine();
    for (const [i, text] of [[3, '起点'], [L.length - 4, '终点']] as const) {
      const p = L[i], yaw = Math.atan2(p.dx, p.dz);
      for (const s of [-1, 1]) {
        const x = p.x + p.dz * s * 2.4, z = p.z - p.dx * s * 2.4, y = w.terrainAt(x, z); put('ranchMark', { x, z, yaw: s > 0 ? yaw + Math.PI : yaw }, { y, solid: 'post' });
        for (const f of [0, Math.PI]) { const a = (s > 0 ? yaw + Math.PI : yaw), n = a + f; dressing.label(text, x + Math.cos(a) * 0.3 + Math.sin(n) * 0.015, y + 1.98, z - Math.sin(a) * 0.3 + Math.cos(n) * 0.015, n, 0.42, 0.2, { color: '#8c3a22' }); }
      }
    }
    put('ranchBellPost', BELL, { solid: 'post' });
    for (const f of [0, Math.PI]) dressing.label('障碍赛', BELL.x + Math.sin(BELL.yaw + f) * (f ? -0.068 : 0.102), w.terrainAt(BELL.x, BELL.z) + 1.5, BELL.z + Math.cos(BELL.yaw + f) * 0.102, BELL.yaw, f ? 0.001 : 0.56, 0.2, { color: '#fff3d6' });
  }

  /** Posts at every corner and every 2.4 m between, the rails lying along the ground from one to the next. */
  private fences(dressing: Dressing): void {
    const w = this.world, tris: number[] = []; let k = 0;
    const run = (line: readonly P2[]) => {
      const at: { x: number; z: number; y: number }[] = [];
      for (let i = 0; i + 1 < line.length; i++) {
        const [ax, az] = line[i], [bx, bz] = line[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.36));
        for (let q = i ? 1 : 0; q <= n; q++) { const x = ax + (bx - ax) * q / n, z = az + (bz - az) * q / n; at.push({ x, z, y: w.terrainAt(x, z) }); }
      }
      at.forEach((p, i) => {
        const next = at[i + 1], last = at[i - 1] ?? p, face = Math.atan2(-((next ?? p).z - last.z), (next ?? p).x - last.x);
        dressing.place('ranchPost', p.x, p.z, face, { y: p.y, far: 220 }); w.addCollider(p.x, p.z, 0.1);
        if (!next) return;
        const dx = next.x - p.x, dz = next.z - p.z, l = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx), s = l / 2.4;
        dressing.place(k++ % 2 ? 'ranchRailsB' : 'ranchRailsA', (p.x + next.x) / 2, (p.z + next.z) / 2, yaw + (k % 3 === 0 ? Math.PI : 0), { y: (p.y + next.y) / 2 + (1 - Math.max(1, s)) * 0.75, roll: (k % 3 === 0 ? -1 : 1) * Math.atan2(next.y - p.y, l), scale: Math.max(1, s), far: 220 });
        // solid as a thin wall along the rails
        const ox = -dz / l * 0.06, oz = dx / l * 0.06, c = (q: typeof p, side: number, y: number): [number, number, number] => [q.x + ox * side, q.y + y, q.z + oz * side];
        const v = [c(p, -1, -0.2), c(next, -1, -0.2), c(next, 1, -0.2), c(p, 1, -0.2), c(p, -1, 1.12), c(next, -1, 1.12), c(next, 1, 1.12), c(p, 1, 1.12)];
        for (const [a, b, e, f] of [[4, 7, 6, 5], [0, 4, 5, 1], [2, 6, 7, 3], [1, 5, 6, 2], [3, 7, 4, 0]]) tris.push(...v[a], ...v[b], ...v[e], ...v[a], ...v[e], ...v[f]);
      });
    };
    run(PADDOCK); for (const line of YARD_FENCE) run(line);
    dressing.solid('ranchFence', tris);
    for (const g of [GATE, BEACH_GATE]) dressing.place('ranchJambs', g.x, g.z, Math.PI / 2, { y: w.terrainAt(g.x, g.z), far: 260, solid: undefined });
    for (const g of [GATE, BEACH_GATE]) for (const s of [-1, 1]) w.addCollider(g.x, g.z + s * 1.56, 0.12);
  }
}

export { HALF, TACK, WALK };
