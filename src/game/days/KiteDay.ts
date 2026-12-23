import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { G } from '../../render/globals';
import { seven } from '../../world/SevenDays';
import { Kites, type KiteKind } from '../beach/Kites';
import type { Offer } from '../Interact';
import { INFO } from './almanac';
import { DaySet, handsFree, type DayHost } from './set';

const KINDS: (KiteKind & { name: string; sub: string; icon: string })[] = [
  { name: '锦鲤', sub: '红鳞金边，尾巴飘飘', model: 'kiteKoi', size: 1.9, from: [0, -1.45, 0], tail: 'kiteBow', count: 5, link: 0.4, grow: 1.7, say: '锦鲤上天啦，迎着风跑两步，它会游得更高', icon: '<path d="M8 20c6-9 16-9 22 0-6 9-16 9-22 0Z" fill="#d8392c"/><path d="M8 20 2 13v14Z" fill="#f0b93a"/>' },
  { name: '蝴蝶', sub: '两对大翅膀，风一吹就扇', model: 'kiteButterfly', size: 1.7, from: [0, -0.55, 0], tail: 'kiteBow', count: 7, link: 0.38, grow: 1.6, say: '蝴蝶上天啦，迎着风跑两步，它会飞得更高', icon: '<path d="M20 20C14 6 4 8 5 16s9 8 15 4c-6 2-10 8-6 12s7-4 6-12c-1 8 2 16 6 12s0-10-6-12c6 4 14 4 15-4S26 6 20 20Z" fill="#2f8f9b"/>' },
  { name: '章鱼', sub: '八条长飘带', model: 'kiteOctopus', size: 1.8, from: [0, -0.4, 0], tail: 'kiteBow', count: 2, link: 0.4, grow: 1.5, say: '章鱼上天啦，八条腿都在飘', icon: '<circle cx="20" cy="14" r="9" fill="#7a4fa0"/><path d="M12 20c-4 6 0 8-3 14M17 22c-2 6 1 8-1 13M23 22c2 6-1 8 1 13M28 20c4 6 0 8 3 14" stroke="#7a4fa0" stroke-width="3.4" fill="none"/>' },
  { name: '大龙', sub: '十二节身子，最威风', model: 'kiteDragon', size: 1.5, from: [0, -0.05, -0.12], tail: 'dragonDisc', count: 12, link: 0.52, grow: 1.42, strung: true, say: '大龙起飞！跑起来，让它把身子全舒展开', icon: '<circle cx="28" cy="13" r="8" fill="#2f9a6a"/><path d="M22 18C16 22 18 28 12 29s-6 5-9 5" stroke="#d8392c" stroke-width="6" fill="none" stroke-linecap="round"/>' },
];
/** the stand with the kites, and the stakes to which the residents tie theirs: where, which kite, how long the line, how steep */
const STAND = { u: -2, w: -5.4 };
const STAKES: { u: number; w: number; kind: number; line: number; steep: number }[] = [{ u: -8.4, w: 5.2, kind: 1, line: 24, steep: 0.86 }, { u: 0.6, w: 7.2, kind: 0, line: 31, steep: 0.98 }, { u: 9.2, w: 5.0, kind: 2, line: 26, steep: 0.8 }];
const CORD = 18, V = new THREE.Vector3(), W = new THREE.Vector3();

/** 风筝日: a koi, a butterfly, an octopus and a long dragon to let up into the sea wind, among those of the residents. */
export class KiteDay extends DaySet {
  private kites: Kites[]; private hung: THREE.Group[];
  private tied: { kite: THREE.Group; cord: THREE.Line; x: number; y: number; z: number; from: (typeof STAKES)[number]; roll: number }[];
  private last = -1; private started = 0;

  constructor(h: DayHost) {
    super(h, INFO.get('kites')!);
    const { ctx } = this;
    this.put('kiteStand', STAND.u, STAND.w); this.solid(STAND.u, STAND.w, 0, 0, 0, 1.75, 0.5, 0.55);
    for (const e of [-1.65, 1.65]) this.solid(STAND.u, STAND.w, 0, e, 0, 0.08, 0.3, 2.3);
    this.kites = KINDS.map((k) => new Kites(ctx, [], k));
    // three of them hang on the stand, half as large
    this.hung = [0, 1, 2].map((k) => { const g = this.put(KINDS[k].model, STAND.u + (k - 1) * 1.08, STAND.w + 0.06, 0, 2.26 - 0.8 * 0.58); g.scale.setScalar(0.58); return g; });
    this.tied = STAKES.map((s) => {
      this.put('kiteStake', s.u, s.w); this.solid(s.u, s.w, 0, 0, 0, 0.1, 0.1, 0.62);
      const kite = ctx.models.spawn(KINDS[s.kind].model), [x, z] = seven(s.u, s.w), y = this.ground(s.u, s.w) + 0.42;
      kite.scale.setScalar(KINDS[s.kind].size);
      const cord = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(CORD * 3), 3).setUsage(THREE.DynamicDrawUsage)), new THREE.LineBasicMaterial({ color: 0xf4f1e6, transparent: true, opacity: 0.6 }));
      cord.frustumCulled = false; this.group.add(kite, cord);
      this.spot(`stake${s.kind}`, s.u - 0.7, s.w - 0.8, 0.3);
      return { kite, cord, x, y, z, from: s, roll: 0 };
    });
    this.spot('kiteStand', STAND.u + 1.2, STAND.w + 1.1, 0); this.spot('kiteLook0', -5.2, 1.6, 0.2); this.spot('kiteLook1', -4.2, 1.9, -0.3); this.spot('kiteLook2', 4.6, 1.2, 0.1); this.spot('kiteLook3', 5.6, 1.5, -0.2);
  }

  private get flying(): Kites | null { return this.kites.find((k) => k.flying) ?? null; }
  override get lingers(): boolean { return !!this.flying; }
  override get carrying(): boolean { return !!this.flying; }
  protected override leave(): void { this.flying?.wind(); }

  override offer(player: Player): Offer | null {
    const p = player.pos, [x, z] = seven(STAND.u, STAND.w + 0.95);
    if (Math.abs(p.x - x) > 1.9 || Math.abs(p.z - z) > 1 || Math.abs(p.y - this.ground(STAND.u, STAND.w)) > 1) return null;
    if (this.flying) return { text: '把风筝收回来', act: () => this.flying?.wind() };
    return { text: '挑一只大风筝', act: () => this.h.card.open('挑一只大风筝', '拿着它跑起来，飞得更高', KINDS.map((k, i) => ({ icon: `<svg viewBox="0 0 40 40">${k.icon}</svg>`, name: k.name, sub: k.sub, act: () => this.fly(player, i) }))) };
  }
  override anywhere(player: Player): Offer | null { return this.flying && handsFree(player) && this.started > 4 ? { text: '收起风筝', act: () => this.flying?.wind() } : null; }

  private fly(player: Player, i: number): void {
    if (player.state !== 'ground') return;
    this.last = i; this.started = 0; this.kites[i].begin(player); this.ctx.store.add('bigKites');
    let k = 0; for (const n of this.h.guests()) if (k < 3 && !n.talking && Math.hypot(n.pos.x - player.pos.x, n.pos.z - player.pos.z) < 14) { n.gesticulate(k++ % 2 ? '跳' : '指'); }
  }

  update(dt: number, time: number, input: Input | null): void {
    this.started += dt;
    for (const k of this.kites) k.update(dt, time, input);
    if (!this.up) return;
    const out = this.flying ? this.last : -1;
    this.hung.forEach((g, i) => { g.visible = i !== out; g.rotation.x = -0.06 + 0.05 * Math.sin(time * 1.4 + i * 2); });
    if (this.off > 220) return;
    // those on the stakes: down the wind, up by the angle of the line, swinging slowly from side to side
    W.set(G.uWind.value.x, 0, G.uWind.value.z).normalize();
    this.tied.forEach((t, i) => {
      const side = 0.3 * Math.sin(time * 0.31 + i * 2.1) + 0.12 * Math.sin(time * 0.87 + i), rise = t.from.steep + 0.09 * Math.sin(time * 0.43 + i * 1.3) + 0.03 * Math.sin(time * 1.3 + i), c = Math.cos(rise) * t.from.line;
      t.kite.position.set(t.x + (W.x * Math.cos(side) - W.z * Math.sin(side)) * c, t.y + Math.sin(rise) * t.from.line, t.z + (W.z * Math.cos(side) + W.x * Math.sin(side)) * c);
      t.kite.lookAt(V.set(t.x, t.y, t.z)); t.kite.rotateX(-0.42);
      t.kite.rotateZ(0.3 * Math.cos(time * 0.31 + i * 2.1) + 0.05 * Math.sin(time * 4 + i));
      const line = t.cord.geometry.getAttribute('position') as THREE.BufferAttribute, k = t.kite.position;
      for (let q = 0; q < CORD; q++) { const u = q / (CORD - 1); line.setXYZ(q, t.x + (k.x - t.x) * u, t.y + (k.y - t.y) * u - 4.4 * u * (1 - u), t.z + (k.z - t.z) * u); }
      line.needsUpdate = true;
    });
  }
}
