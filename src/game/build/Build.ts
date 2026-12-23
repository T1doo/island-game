import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { hullTouch } from '../../world/Hull';
import type { PlacedHull, World } from '../../world/World';
import type { Offer } from '../Interact';
import type { Models } from '../play/kit';
import type { Synth } from '../play/Synth';
import { BLUEPRINTS, lay } from './blueprints';
import { BuildUi, pickLabel } from './BuildUi';
import { GIFT_KINDS, H, ITEMS, PIECES, RISE, ROOF_LOOKS, TABS, TRADE_KINDS, U, WALL_LOOKS, hangs, type ItemKind, type Kind, type Look, type WallKind } from './catalog';
import { Curios } from './Curios';
import type { Crowns } from './Crowns';
import { HouseSave, settle } from './Save';
import { Ghost, Ground, HouseView, LEGS, MAX_ITEMS, MAX_PIECES } from './HouseView';
import { DIR, HUNG, Plan, cellOf, edgeKey, isEave, isRoof, isWall, mid, round2, type Item, type Piece } from './Plan';

export interface BuildCtx {
  world: World; player: Player; audio: AudioSystem; models: Models; camera: THREE.PerspectiveCamera;
  notify: (text: string) => void;
  camYaw: () => number;
  hour: () => number;
  /** the mirror and the kitchen use what the rest of the island uses */
  onMirror: () => void; onDrink: () => void; 
  /** the player lies down in a bed; `post`: where a hat can hang at its foot */
  onBed: (post: { x: number; y: number; z: number; yaw: number }) => void;
  /** the merchant's furniture and what guests bring: is it the player's yet? */
  owned: (k: ItemKind) => boolean;
  synth: Synth;
  /** does somebody else sit here? */
  taken: (x: number, z: number) => boolean;
  /** Ground that is built over loses its grass and low plants. */
  clear: (floors: Rect[], plants: Rect[]) => void;
  hud: HTMLElement;
  /** Why nothing can be built where the player is now, or ''. */
  barred: () => string;
  /** tree crowns to stay clear of */
  crowns: Crowns;
  /** circles [x, z, radius] that stay open: where one starts, the treasure chests */
  kept: () => readonly (readonly [number, number, number])[];
  /** Something that can drive away stands within this distance of (x, z). */
  parked: (x: number, z: number, r: number) => boolean;
  /** keep the house from one visit to the next */
  persist: boolean;
}
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }

/** The builder's plot in the woods west of the clearing: [x, z, radius]. Kept free of trees; one may build anywhere else as well. */
export const PLOT: readonly [number, number, number] = [-105, 66, 15];
const BENCH = { x: PLOT[0] + 10.4, z: PLOT[1] + 9.2, yaw: -2.4 };

/** One step that can be taken back. */
interface Op { add: Piece[]; del: Piece[]; addItems: Item[]; delItems: Item[] }
/** What a press of the button would do right now. */
interface Aim { why: string | null; ghost: { name: string; x: number; y: number; z: number; yaw: number }[]; act: () => void }

/** Wall and roof finishes that go well together, for whole houses (null: what the blueprint was drawn with). */
const SCHEMES: ([number, number] | null)[] = [null, [0, 0], [1, 1], [3, 2], [4, 3], [5, 0], [6, 4]];
const PAGES = [
  '翻开一本旧航海日志：「风从东边来，今天的浪会很好。」', '一本贝壳图鉴，夹着去年夏天的一片树叶。', '翻到一张手绘海图，角落写着：「好东西都在高处。」',
  '一本菜谱，折角的那页是椰子鱼汤。', '故事讲到一个人在岛上盖了一间小屋，后来谁都想来做客。', '诗集里划了一句：「把门打开，海就进来了。」',
];

/**
 * Building one's own house: pieces that lock together on a grid, furniture that stands anywhere, whole houses from
 * a blueprint, and living in what was built (doors, seats, bed, lamp, mirror, stove).
 */
export class Build {
  readonly group = new THREE.Group();
  active = false;
  /** the line of guidance while building */
  hint = '';
  plan: Plan;
  readonly view: HouseView;
  private saved: HouseSave;
  private ghost: Ghost;
  private ground: Ground;
  private ui: BuildUi;
  private tab = 0;
  private picks = TABS.map(() => 0);
  private looks: Record<string, number> = {};
  private turn = 0;
  private pulling = false;
  private undoList: Op[] = [];
  private queue: { pieces: Piece[]; items: Item[]; op: Op; wait: number; n: number } | null = null;
  private time = 0;
  private version = 0;
  private aim: Aim | null = null;
  private itemAt = { key: '', x: 0, z: 0, y: 0, why: null as string | null, tick: 0 };
  private pullAt: { target: Piece | Item | null; version: number; aim: Aim | null } = { target: null, version: -1, aim: null };
  private dir = new THREE.Vector3();
  private page = 0;
  private curios: Curios;
  /** the pictures on the walls, the letter box and all else that belongs to a home (src/game/home) */
  living: { use(t: Item, player: Player): Offer | null; bed(t: Item): void } | null = null;
  /** called whenever the houses have changed */
  onChange: () => void = () => {};

  constructor(private ctx: BuildCtx) {
    this.saved = new HouseSave(ctx.persist, ctx.notify);
    this.plan = this.saved.load();
    this.view = new HouseView(ctx.world, ctx.models);
    this.ghost = new Ghost(ctx.models);
    this.curios = new Curios(ctx, this.view, () => this.refresh(false, true));
    this.ground = new Ground(ctx.world, PLOT, ctx.crowns, ctx.kept);
    const moved = settle(this.plan, this.ground, LEGS);
    this.saved.follow((plan) => { this.queue = null; this.undoList.length = 0; this.plan = plan; this.refresh(true, false); });
    this.group.add(this.view.group, this.ghost.group);
    this.ui = new BuildUi(ctx.hud);
    this.ui.onTab = (n) => { this.tab = n; this.turn = 0; this.pulling = false; this.click(); };
    this.ui.onPick = (n) => { this.picks[this.tab] = n; this.turn = 0; this.pulling = false; this.click(); };
    this.ui.onLook = (n) => { this.setLook(n); this.click(); };
    {
      const y = ctx.world.terrainAt(BENCH.x, BENCH.z), g = ctx.models.spawn('bBench'), hull = this.view.hullOf('bBench');
      g.position.set(BENCH.x, y, BENCH.z); g.rotation.y = BENCH.yaw;
      this.group.add(g);
      if (hull) ctx.world.addHull('builderBench', hull, BENCH.x, y, BENCH.z, BENCH.yaw, 1, false);
    }
    if (this.plan.pieces.length || this.plan.items.length) this.refresh(true, moved);
  }

  warm(): () => void {
    const undo = this.view.warm(), was = this.ghost.group.visible;
    this.ghost.group.visible = true;
    return () => { undo(); this.ghost.group.visible = was; };
  }

  // ------------------------------------------------------------------ the tools
  start(): void {
    if (this.active || this.ctx.player.state !== 'ground') return;
    this.active = true; this.pulling = false; this.turn = 0;
    this.ui.lock((k) => this.shut(k));
    this.ui.show(true);
    this.ctx.audio.play('pop', { volume: 0.5 });
  }

  /** Is this something that has to be traded for or given first? */
  private shut(k: string): boolean { return ((TRADE_KINDS as string[]).includes(k) || (GIFT_KINDS as string[]).includes(k)) && !this.ctx.owned(k as ItemKind); }
  /** Where it is to be had. */
  private whence(k: ItemKind): string { return (GIFT_KINDS as string[]).includes(k) ? '请居民来家里做客，会有人带来这个' : '这件要用老钱币和货郎船换'; }

  stop(): void {
    if (!this.active) return;
    this.active = false; this.aim = null;
    this.ui.show(false); this.ui.say(''); this.ghost.hide();
    this.ctx.audio.play('pop', { volume: 0.4, rate: 0.8 });
  }

  private click(): void { this.ctx.audio.play('click', { volume: 0.35, rate: 1.3 }); }

  private get pick() { return TABS[this.tab].picks[this.picks[this.tab]]; }
  private get family(): string { const p = this.pick; return p.type === 'piece' ? PIECES[p.kind].family : p.type === 'item' ? p.kind : `house.${p.id}`; }
  private get lookList(): Look[] {
    const p = this.pick;
    if (p.type === 'piece') return PIECES[p.kind].looks;
    if (p.type === 'item') return ITEMS[p.kind].looks;
    const b = BLUEPRINTS.find((q) => q.id === p.id)!;
    return SCHEMES.map((s) => { const w = WALL_LOOKS[s ? s[0] : b.wall], r = ROOF_LOOKS[s ? s[1] : b.roof]; return { name: `${w.name}·${r.name}`, c: w.f === 'timber' ? 0xb98a58 : w.f === 'plaster' ? 0xf3ead8 : w.c, d: r.f === 'thatch' ? 0xc9ab6c : r.c }; });
  }
  private get look(): number { return Math.min(this.looks[this.family] ?? 0, this.lookList.length - 1); }
  private setLook(n: number): void { this.looks[this.family] = n; }

  /** Reads the keys while the builder is at work; call it before anything else that listens. `input` is null while a menu is open. */
  control(input: Input | null): void {
    if (!input) return;
    const p = this.ctx.player;
    if (!this.active) { if (input.hit('KeyK') && !p.frozen) { const no = this.ctx.barred(); if (no) this.ctx.notify(no); else if (p.state === 'ground') this.start(); else this.ctx.notify('先站稳再盖房子'); } return; }
    if (input.hit('KeyK') || (p.state !== 'ground' && p.state !== 'air') || this.ctx.barred()) { this.stop(); return; }
    const step = (input.hit('KeyE') ? 1 : 0) - (input.hit('KeyQ') ? 1 : 0), n = TABS[this.tab].picks.length;
    if (step) this.ui.onTab((this.tab + step + TABS.length) % TABS.length);
    else if (input.wheel) this.ui.onPick((this.picks[this.tab] + Math.sign(input.wheel) + n) % n);
    input.wheel = 0;
    for (let k = 1; k <= 9; k++) if (input.hit(`Digit${k}`) && k <= n) this.ui.onPick(k - 1);
    if (input.hit('KeyT') && this.lookList.length > 1) { this.setLook((this.look + 1) % this.lookList.length); this.click(); }
    if (input.hit('KeyR')) { this.turn++; this.click(); }
    if (input.hit('KeyX')) { this.pulling = !this.pulling; this.click(); }
    if (input.hit('KeyZ')) this.undo();
    if (input.hit('KeyF') || input.hit('Mouse0')) {
      if (this.queue) return;
      if (this.aim && !this.aim.why) this.aim.act();
      else { this.ctx.audio.play('click', { volume: 0.5, rate: 0.6 }); if (!this.aim) this.ctx.notify(this.pulling ? '对准要拆的东西' : '这附近没有能放的位置'); }
    }
  }

  get isPulling(): boolean { return this.pulling; }
  get canTurn(): boolean { const p = this.pick; return !this.pulling && !(p.type === 'piece' && (p.kind === 'floor' || p.kind === 'steps' || p.kind === 'rail')) && !(p.type === 'item' && hangs(p.kind)); }
  get canPaint(): boolean { return !this.pulling && this.lookList.length > 1; }
  get canUndo(): boolean { return this.undoList.length > 0 || !!this.queue; }
  get ready(): boolean { return !!this.aim && !this.aim.why; }

  /** Call once a frame after the camera has moved. */
  update(dt: number, time: number): void {
    this.time = time;
    const { camera, player } = this.ctx;
    this.work(dt);
    if (this.saved.news && time > 4) { this.ctx.notify(this.saved.news); this.saved.news = ''; }
    this.view.update(dt, time, camera.position, this.ctx.player);
    this.curios.update(dt, this.plan.items);
    if (this.active || this.plan.pieces.length) this.view.warmHull();
    if (!this.active) return;
    this.ui.set(this.tab, this.picks[this.tab], this.pulling ? [] : this.lookList, this.look, this.pulling);
    if (this.queue) { this.aim = null; this.ghost.hide(); this.ui.say(''); this.hint = '正在盖… · Z 停下并撤销'; return; }
    camera.getWorldDirection(this.dir);
    this.aim = this.pulling ? this.aimPull() : this.pick.type === 'piece' ? this.aimPiece(this.pick.kind) : this.pick.type === 'item' ? (hangs(this.pick.kind) ? this.aimWall(this.pick.kind) : this.aimItem(this.pick.kind)) : this.aimHouse(this.pick.id);
    if (this.aim) this.ghost.show(this.aim.ghost, !this.aim.why && !this.pulling, time, this.pulling ? 0.012 : 0); else this.ghost.hide();
    this.ui.say(this.aim?.why ?? '');
    this.hint = this.aim?.why ? '' : this.pulling ? '拆除：对准后按 F 或鼠标左键 · X 回到放置 · Z 撤销 · K 完成'
      : `${pickLabel(this.pick)}：按 F 或鼠标左键放下${this.canTurn ? ' · R 旋转' : ''}${this.canPaint ? ' · T 换样式' : ''} · Q E 滚轮 换构件 · X 拆除 · Z 撤销 · K 完成`;
  }

  // ------------------------------------------------------------------ where the next piece goes
  /** How far off the middle of the picture a point is, with a little preference for what is close. Infinity when it is out of reach. */
  private off(x: number, y: number, z: number, reach = 9): number {
    const c = this.ctx.camera.position, p = this.ctx.player.pos, vx = x - c.x, vy = y - c.y, vz = z - c.z, d = Math.hypot(vx, vy, vz) || 1, far = Math.hypot(x - p.x, z - p.z);
    if (far > reach) return Infinity;
    const cos = (vx * this.dir.x + vy * this.dir.y + vz * this.dir.z) / d;
    return cos < 0.2 ? Infinity : Math.acos(Math.min(1, cos)) + far * 0.02;
  }

  private aimPiece(k: Kind): Aim | null {
    const pos = this.ctx.player.pos, plan = this.plan, l = this.look, ci = cellOf(pos.x), cj = cellOf(pos.z);
    const high = isRoof(k) || k === 'floor';
    let best: Piece | null = null, bestOff = high ? 1.2 : 0.7;
    const consider = (p: Piece, x: number, y: number, z: number, extra = 0) => { const o = this.off(x, y, z) + extra; if (o < bestOff) { bestOff = o; best = p; } };
    const near = plan.pieces.filter((p) => Math.abs(p.i - ci) <= 4 && Math.abs(p.j - cj) <= 4), floors = near.filter((p) => p.k === 'floor');
    /** heights at which something could be laid on walls */
    const tops = [...new Set(floors.map((f) => round2(f.y + H)))];
    const seen = new Set<string>();

    if (k === 'floor') {
      for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) {
        const [lo, hi] = this.ground.range(i, j);
        if (!floors.some((f) => f.i === i && f.j === j && f.ground)) {
          let y = round2(hi + 0.3);
          // next to something: level with it, or whole storeys up or down
          const f = floors.find((q) => q.ground && Math.abs(q.i - i) + Math.abs(q.j - j) === 1) ?? floors.find((q) => Math.abs(q.i - i) <= 1 && Math.abs(q.j - j) <= 1);
          if (f) { const up = Math.ceil((hi + 0.02 - f.y) / H); y = f.y - lo <= LEGS && up <= 0 ? f.y : round2(f.y + up * H); }
          consider({ k, i, j, s: 0, y, l: 0, ground: true }, mid(i), y, mid(j));
        }
        for (const y of tops) { const p: Piece = { k, i, j, s: 0, y, l: 0 }; if (!plan.floor(i, j, y) && !plan.roof(i, j, y) && plan.holds(p)) consider(p, mid(i), y, mid(j), plan.floor(i, j, y - H) ? 0 : 0.5); }
      }
    } else if (isWall(k) || k === 'rail') {
      const wells = near.filter((p) => p.k === 'stairs').map((p) => ({ i: p.i, j: p.j, y: round2(p.y + H) }));
      for (const f of [...floors, ...wells]) for (let s = 0; s < 4; s++) {
        const key = edgeKey(f.i, f.j, s, f.y);
        if (seen.has(key)) continue;
        seen.add(key);
        const old = plan.edge(f.i, f.j, s, f.y);
        if (old && old.k === k && old.l === l && !(this.turn % 2 && isWall(k))) continue;
        const ex = mid(f.i) + DIR[s][0] * U / 2, ez = mid(f.j) + DIR[s][1] * U / 2, other: [number, number, number] = [f.i + DIR[s][0], f.j + DIR[s][1], (s + 2) % 4];
        // the good side looks out of the house, or away from whoever is building between two rooms
        const out = !plan.storey(other[0], other[1], f.y) || DIR[s][0] * (ex - pos.x) + DIR[s][1] * (ez - pos.z) > 0;
        const [i, j, d] = out !== (this.turn % 2 === 1) ? [f.i, f.j, s] : other;
        if (old && old.k === k && old.l === l && old.i === i && old.s === d) continue;
        consider({ k, i, j, s: d, y: f.y, l, open: k === 'door' }, ex, f.y + (k === 'rail' ? 0.6 : 1.3), ez, old ? 0.1 : 0);
      }
    } else if (k === 'steps') {
      for (const f of floors) if (f.ground) for (let s = 0; s < 4; s++) if (!plan.floor(f.i + DIR[s][0], f.j + DIR[s][1], f.y) && !plan.steps.has(edgeKey(f.i, f.j, s, f.y))) consider({ k, i: f.i, j: f.j, s, y: f.y, l: 0 }, mid(f.i) + DIR[s][0] * 2.2, f.y - 0.3, mid(f.j) + DIR[s][1] * 2.2);
    } else if (k === 'stairs') {
      const away = Math.round((this.ctx.camYaw() + Math.PI) / (Math.PI / 2)) + 8;
      for (const f of floors) if (!plan.stair(f.i, f.j, f.y)) {
        let p: Piece = { k, i: f.i, j: f.j, s: (away + this.turn) % 4, y: f.y, l: 0 };
        for (let t = 0; t < 4 && !this.turn; t++) { const q = { ...p, s: (away + t) % 4 }; if (!plan.clash(q)) { p = q; break; } }
        consider(p, mid(f.i), f.y + 1, mid(f.j));
      }
    } else {
      const ys = [...tops, ...near.filter((p) => p.k === 'slope').map((p) => round2(p.y + RISE))];
      for (const y of new Set(ys)) for (let i = ci - 4; i <= ci + 4; i++) for (let j = cj - 4; j <= cj + 4; j++) {
        const p: Piece = { k, i, j, s: 0, y, l };
        if (plan.floor(i, j, y) || plan.roofs.get(`${i},${j}`)?.some((r) => Math.abs(r.y - y) < H - 0.05) || !plan.holds(p)) continue;
        const extra = plan.floor(i, j, y - H) || plan.floor(i, j, y - H - RISE) ? 0 : 0.5;      // rather over a room than out over the grass
        if (this.off(mid(i), y + 0.7, mid(j)) + extra >= bestOff) continue;
        p.s = this.roofSide(p);
        consider(p, mid(i), y + 0.7, mid(j), extra);
      }
      // no free place: a roof in another finish goes over the one there is
      for (const r of near) if (isRoof(r.k) && (r.k !== k || r.l !== l || this.turn)) consider({ ...r, k, l, s: r.k === k ? (r.s + this.turn) % 4 : this.roofSide({ ...r, k }) }, mid(r.i), r.y + 0.7, mid(r.j), 0.12);
    }
    if (!best) return null;
    const p = best as Piece;
    return { why: this.whyNot(p), ghost: this.shapes(p), act: () => this.place(p) };
  }

  /** The way a roof falls most sensibly here: the eaves outwards, the high end towards the rest of the house. R turns it on. */
  private roofSide(p: Piece): number {
    const plan = this.plan, cam = this.ctx.camYaw(), order = [0, 1, 2, 3].map((s) => {
      const q = { ...p, s };
      let score = plan.clash(q) ? -10 : 0;
      for (let d = 0; d < 4; d++) {
        const i = p.i + DIR[d][0], j = p.j + DIR[d][1], o = plan.roof(i, j, p.y), inside = !!o || !!plan.floor(i, j, p.y - H);
        score += isEave(q, d) ? (inside ? -2 : 2) : inside ? 1 : -1;
        if (o && o.k === p.k && o.s === s) score += 1.5;
      }
      return { s, score: score + 0.3 * Math.cos(s * Math.PI / 2 - cam) };
    }).sort((a, b) => b.score - a.score);
    return order[this.turn % 4].s;
  }

  private shapes(p: Piece): Aim['ghost'] {
    const list = new Plan([{ ...p }]).derive().filter((q) => q.of && (q.of as Piece).k === p.k && !/^bBeam|^bVerge|^bRidge/.test(q.name));
    if (p.k === 'door') list.push({ name: 'bDoor', ...this.view.leafAt(p, 0), tint: 0, of: p });
    return list;
  }

  private isItem = (h: PlacedHull): boolean => { const o = this.view.owner.get(h); return !!o && 'a' in o; };

  private whyNot(p: Piece): string | null {
    const { plan, ground } = this;
    if (plan.pieces.length >= MAX_PIECES) return '构件已经用到上限了，先拆掉一些';
    const old = this.replaced(p), test = old.length ? new Plan(plan.pieces.filter((q) => !old.includes(q))) : plan, why = test.clash(p);
    if (why) return why;
    if (p.k === 'floor') { const b = ground.bad(p.i, p.j, p.y, H, p.ground ? LEGS : plan.floor(p.i, p.j, p.y - H) ? Infinity : H + LEGS); if (b) return b; }
    if (isRoof(p.k)) { const b = ground.bad(p.i, p.j, p.y, RISE, plan.floor(p.i, p.j, p.y - H) || plan.floor(p.i, p.j, p.y - H - RISE) ? Infinity : H + LEGS); if (b) return b; }
    if (p.k === 'steps') {
      const w = this.ctx.world, d = DIR[p.s], x = mid(p.i) + d[0] * U / 2, z = mid(p.j) + d[1] * U / 2;
      if (p.y - w.terrainAt(x + d[0] * 3.6, z + d[1] * 3.6) > 2.5) return '这边离地太高，台阶够不到';
      for (let a = 0.4; a < 3.6; a += 0.4) for (const b of [-0.6, 0, 0.6]) {
        const px = x + d[0] * a + d[1] * b, pz = z + d[1] * a + d[0] * b, y = p.y - a * 0.69;
        if (y < w.terrainAt(px, pz) - 0.2) break;
        if (w.solidTopAt(px, pz) > y + 0.3 || w.hullAt(px, y + 0.4, pz, (s) => s.name !== 'build')) return '台阶前面有东西挡着';
      }
    }
    if ((p.k === 'floor' && p.ground || p.k === 'steps') && this.ctx.parked(mid(p.i) + (p.k === 'steps' ? DIR[p.s][0] * 3 : 0), mid(p.j) + (p.k === 'steps' ? DIR[p.s][1] * 3 : 0), 4)) return '有车停在这里，先开走';
    if (p.k === 'floor' && p.ground && plan.items.some((t) => t.y < p.y - 0.05 && t.y > p.y - LEGS && Math.abs(t.x - mid(p.i)) < U / 2 + 0.6 && Math.abs(t.z - mid(p.j)) < U / 2 + 0.6)) return '这里放着家具，先收掉';
    if (p.k === 'door' && !this.view.swings(p, (h) => { const o = this.view.owner.get(h); return !!o && ('a' in o || isRoof(o.k)); })) return '门打不开，会撞到旁边的东西';
    const s = this.shapes(p)[0];
    if (s && p.k !== 'floor' && !this.view.fits(s.name, s.x, s.y, s.z, s.yaw, this.isItem)) return '被家具挡住了';
    if (s && isRoof(p.k)) for (const d of this.view.doors) if (this.view.meets(s.name, s, d)) return '会挡住旁边的门';
    if (s && p.k === 'steps' && !this.view.fits(s.name, s.x, s.y, s.z, s.yaw, (h) => h.name !== 'build', 'solids')) return '台阶前面有东西挡着';
    if (s && p.k !== 'floor' && this.stoodIn(s)) return '你站在这里了，退开一点';
    if (s && p.k === 'stairs') {
      const up = plan.floor(p.i, p.j, p.y + H);
      if (up && plan.items.some((t) => cellOf(t.x) === p.i && cellOf(t.z) === p.j && Math.abs(t.y - up.y) < 0.1)) return '楼上这里放着家具';
    }
    return null;
  }

  /** Is the player standing where this would go? */
  private stoodIn(s: { name: string; x: number; y: number; z: number; yaw: number }): boolean {
    const hull = this.view.hullOf(s.name), p = this.ctx.player.pos;
    return !!hull && hullTouch({ hull, x: s.x, y: s.y, z: s.z, cos: Math.cos(s.yaw), sin: Math.sin(s.yaw), scale: 1 }, p.x, p.z, 0.3, p.y + 0.15, p.y + 1.6, { x: 0, z: 0, depth: 0 });
  }

  /** What has to go when this comes: the wall it replaces, the ceiling over a stair, the roof under a new finish. */
  private replaced(p: Piece): Piece[] {
    const plan = this.plan;
    if (isWall(p.k) || p.k === 'rail') { const e = plan.edge(p.i, p.j, p.s, p.y); return e ? [e] : []; }
    if (p.k === 'stairs') { const f = plan.floor(p.i, p.j, p.y + H); return f ? [f] : []; }
    if (isRoof(p.k)) { const r = plan.roof(p.i, p.j, p.y); return r ? [r] : []; }
    return [];
  }

  private place(p: Piece): void {
    const op: Op = { add: [{ ...p }], del: this.replaced(p), addItems: [], delItems: [] };
    this.commit(op);
    this.view.drop(op.add[0], this.time);
    this.ctx.audio.play('hammer', { volume: 0.75, rate: isRoof(p.k) ? 0.85 : 1 + (p.i * 7 + p.j * 3) % 5 * 0.04 });
    if (p.k !== 'slope' && p.k !== 'gable' && p.k !== 'hip') this.turn = 0;
  }

  // ---- furniture
  private aimItem(k: ItemKind): Aim | null {
    const { world, camera, player } = this.ctx, c = camera.position, p = player.pos, d = this.dir, def = ITEMS[k];
    // follow the line of sight from beside the player until it meets a floor, a wall or the ground
    let t = Math.max(0.5, (p.x - c.x) * d.x + (p.y + 1 - c.y) * d.y + (p.z - c.z) * d.z), x = 0, y = 0, z = 0;
    for (const end = t + 7; t < end; t += 0.07) {
      x = c.x + d.x * t; y = c.y + d.y * t; z = c.z + d.z * t;
      if (Math.hypot(x - p.x, z - p.z) > 5.5 || y < world.terrainAt(x, z) || world.hullAt(x, y, z, (h) => !this.isItem(h))) break;
    }
    const flat = Math.hypot(d.x, d.z) || 1, a = (Math.round(this.ctx.camYaw() / (Math.PI / 2)) * 4 + this.turn) * Math.PI / 8, at = this.itemAt;
    const key = `${k},${Math.round(x * 12)},${Math.round(z * 12)},${Math.round(p.y * 4)},${a.toFixed(2)},${this.version}`;
    if (key !== at.key && at.tick-- <= 0) {
      at.tick = 2; at.key = key; at.why = '这里放不下，换个位置';
      // up against a wall: step back towards the player until it fits
      for (let n = 0; n < 8; n++) {
        const px = x - d.x / flat * n * 0.16, pz = z - d.z / flat * n * 0.16, py = world.groundAt(px, pz, p.y + 0.3), floor = this.plan.floor(cellOf(px), cellOf(pz), py);
        if (n === 0) { at.x = px; at.y = py; at.z = pz; }
        const why = this.itemWhy(def.model, px, py, pz, a, !!floor);
        if (why === null) { at.x = px; at.y = py; at.z = pz; at.why = null; break; }
        if (n === 0) at.why = why;
      }
    }
    const item: Item = { k, x: at.x, y: at.y, z: at.z, a, l: this.look, on: true };
    let why = at.why;
    if (this.shut(k)) why = this.whence(k);
    else if (this.plan.items.length >= MAX_ITEMS) why = '家具已经用到上限了，先收掉一些';
    else if (!why && k !== 'rug' && this.stoodIn({ name: def.model, x: at.x, y: at.y, z: at.z, yaw: a })) why = '你站在这里了，退开一点';
    return { why, ghost: [{ name: def.model, x: at.x, y: at.y, z: at.z, yaw: a }], act: () => {
      this.commit({ add: [], del: [], addItems: [item], delItems: [] });
      this.view.drop(item, this.time);
      this.ctx.audio.play('knock', { volume: 0.5, rate: 0.75 });
    } };
  }

  // ---- what hangs on a wall
  /** The face of a wall that the line of sight meets first, and where. */
  private wallSeen(): { p: Piece; a: number; x: number; y: number; t: number } | null {
    const c = this.ctx.camera.position, pos = this.ctx.player.pos, d = this.dir, start = Math.max(0.2, (pos.x - c.x) * d.x + (pos.y + 1 - c.y) * d.y + (pos.z - c.z) * d.z - 0.4);
    let best: { p: Piece; a: number; x: number; y: number; t: number } | null = null;
    for (const p of this.plan.pieces) {
      if (!isWall(p.k)) continue;
      const [nx, nz] = DIR[p.s], out = d.x * nx + d.z * nz < 0 ? 1 : -1, wx = mid(p.i) + nx * U / 2 + nx * out * HUNG, wz = mid(p.j) + nz * U / 2 + nz * out * HUNG, away = d.x * nx + d.z * nz;
      if (Math.abs(away) < 0.02) continue;
      const t = ((wx - c.x) * nx + (wz - c.z) * nz) / away;
      if (t < start || t > (best?.t ?? 9)) continue;
      const x = c.x + d.x * t, y = c.y + d.y * t, z = c.z + d.z * t, a = (p.s + (out > 0 ? 0 : 2)) % 4 * Math.PI / 2, [along, up] = Plan.onWall(p, { x, y, z, a });
      if (Math.abs(along) > U / 2 || up < 0 || up > H || Math.hypot(x - pos.x, z - pos.z) > 5.5) continue;
      best = { p, a, x: along, y: up, t };
    }
    return best;
  }

  private aimWall(k: WallKind): Aim | null {
    const seen = this.wallSeen(), def = ITEMS[k], w = def.wall!;
    if (!seen) return null;
    const { p, a } = seen, others = this.plan.items.filter((t) => hangs(t.k) && Math.cos(t.a - a) > 0.9 && this.plan.wallOf(t) === p).map((t) => { const [x, y] = Plan.onWall(p, t), o = ITEMS[t.k].wall!; return { x, y, w: o }; });
    // as near to where one looks as the wall allows; close to the middle, or level with its neighbour, it goes there exactly
    let x = THREE.MathUtils.clamp(seen.x, w[0] - 1.39, 1.39 - w[0]), y = THREE.MathUtils.clamp(seen.y, 0.16 + w[1], 2.62 - w[2]);
    if (p.k === 'door') x = Math.sign(x || 1) * Math.max(Math.abs(x), Math.min(0.74 + w[0], 1.39 - w[0]));
    else if (Math.abs(x) < 0.07) x = 0;
    for (const o of others) { if (Math.abs(o.y - y) < 0.06) y = o.y; if (Math.abs(o.x - x) < 0.05) x = o.x; }
    const [nx, nz] = DIR[p.s], face = Math.cos(a - p.s * Math.PI / 2) > 0 ? 1 : -1, wx = mid(p.i) + nx * (U / 2 + face * HUNG), wz = mid(p.j) + nz * (U / 2 + face * HUNG);
    const at = { x: round2(wx + x * Math.cos(a)), y: round2(p.y + y), z: round2(wz - x * Math.sin(a)) };
    let why: string | null = null;
    if (this.shut(k)) why = this.whence(k);
    else if (this.plan.items.length >= MAX_ITEMS) why = '家具已经用到上限了，先收掉一些';
    else if (p.k === 'window') why = '窗户上挂不了，换一面墙';
    else if (!Plan.carries(p, k, x, y)) why = p.k === 'door' ? '门边太窄，挂不下这个' : '这里挂不下，往中间挪一挪';
    else if (others.some((o) => Math.abs(o.x - x) < o.w[0] + w[0] + 0.015 && y - w[1] < o.y + o.w[2] + 0.015 && o.y - o.w[1] < y + w[2] + 0.015)) why = '会和旁边挂着的叠在一起';
    else if (!this.view.bare(k, at, a)) why = '被家具挡住了';
    const item: Item = { k, ...at, a, l: this.look, on: true };
    return { why, ghost: [{ name: def.model, ...at, yaw: a }], act: () => {
      this.commit({ add: [], del: [], addItems: [item], delItems: [] });
      this.view.drop(item, this.time);
      this.ctx.audio.play('hammer', { volume: 0.4, rate: 1.5 });
    } };
  }

  private itemWhy(model: string, x: number, y: number, z: number, a: number, indoors: boolean): string | null {
    const w = this.ctx.world;
    if (!indoors) {
      if (w.terrainAt(x, z) < 0.6) return '太靠近水了';
      if (w.terrainSteepAt(x, z) < 0.96) return '这里不平，先铺块地板';
      if (y > w.terrainAt(x, z) + 0.12) return '这里放不稳';
      if (w.isClear(x, z, 0, PLOT) || w.solidTopAt(x, z) > y + 0.1 || w.blockIn(x - 0.5, x + 0.5, z - 0.5, z + 0.5, y + 0.1, y + 1.5)) return '这里放不下，换个位置';
    } else if (model === 'bRug') { const i = cellOf(x), j = cellOf(z); if (!this.plan.floor(i, j, y)) return '地毯要铺在地板上'; }
    for (const d of this.view.doors) if (this.view.meets(model, { x, y, z, yaw: a }, d)) return '会挡住门';
    for (const t of this.plan.items) if (hangs(t.k) && Math.abs(t.y - y) < 3 && Math.hypot(t.x - x, t.z - z) < 2.4 && !this.view.bare(t.k, t, t.a, { model, x, y, z, a })) return '会挡住墙上挂的东西';
    return this.view.fits(model, x, y, z, a, () => true, 'ground') ? null : '这里放不下，换个位置';
  }

  // ---- whole houses
  private aimHouse(id: string): Aim {
    const b = BLUEPRINTS.find((q) => q.id === id)!, p = this.ctx.player.pos, yaw = this.ctx.camYaw(), q = Math.round(yaw / (Math.PI / 2)) + this.turn + 8;
    const deep = (this.turn % 2 ? b.w : b.d) * U / 2 + 2.4, ci = cellOf(p.x - Math.sin(yaw) * deep), cj = cellOf(p.z - Math.cos(yaw) * deep), scheme = SCHEMES[this.look];
    const flat = lay(b, q, ci, cj, 0), cells = flat.pieces.filter((c) => c.ground);
    let y = -Infinity;
    for (const c of cells) y = Math.max(y, this.ground.range(c.i, c.j)[1] + 0.3);
    y = round2(y);
    const plan = lay(b, q, ci, cj, y, scheme?.[0] ?? b.wall, scheme?.[1] ?? b.roof);
    let why: string | null = null;
    for (const c of cells) {
      if (this.plan.pieces.some((o) => Math.abs(o.i - c.i) <= 1 && Math.abs(o.j - c.j) <= 1)) why = '这里已经盖了东西，离远一点';
      why ??= this.ground.bad(c.i, c.j, y);
      if (why) break;
    }
    if (!why) for (const c of plan.pieces) if ((c.k === 'floor' && !c.ground) || isRoof(c.k)) { why = this.ground.bad(c.i, c.j, c.y, c.k === 'floor' ? H : RISE, Infinity); if (why) break; }
    if (!why && cells.some((c) => this.ctx.parked(mid(c.i), mid(c.j), 4))) why = '有车停在这里，先开走';
    if (!why && this.plan.items.some((t) => cells.some((c) => Math.abs(t.x - mid(c.i)) < U && Math.abs(t.z - mid(c.j)) < U))) why = '这里放着家具，先收掉';
    if (!why && (this.plan.pieces.length + plan.pieces.length > MAX_PIECES || this.plan.items.length + plan.items.length > MAX_ITEMS)) why = '构件已经用到上限了，先拆掉一些';
    const ghost = new Plan(plan.pieces).derive();
    return { why, ghost, act: () => {
      const order = (c: Piece) => c.y * 10 + (c.k === 'floor' ? 0 : isRoof(c.k) ? 3 : c.k === 'steps' || c.k === 'stairs' ? 1 : 2);
      plan.pieces.sort((m, n) => order(m) - order(n));
      this.queue = { pieces: plan.pieces, items: plan.items, op: { add: [], del: [], addItems: [], delItems: [] }, wait: 0, n: 0 };
      this.save();
      this.ctx.notify(`开始盖${b.label}`);
    } };
  }

  /** A house from a blueprint goes up a piece at a time. */
  private work(dt: number): void {
    const q = this.queue;
    if (!q) return;
    q.wait -= dt;
    if (q.wait > 0) return;
    q.wait = 0.07;
    const piece = q.pieces.shift();
    if (piece) { this.plan.pieces.push(piece); q.op.add.push(piece); this.view.drop(piece, this.time); this.plan.index(); }
    else { const t = q.items.shift(); if (t) { this.plan.items.push(t); q.op.addItems.push(t); this.view.drop(t, this.time); } }
    if (q.n++ % 2 === 0) this.ctx.audio.play('hammer', { volume: 0.55, rate: 0.85 + (q.n * 7 % 6) * 0.06 });
    const done = !q.pieces.length && !q.items.length;
    this.refresh(!piece || piece.k === 'floor' || piece.k === 'steps', done);
    if (done) { this.queue = null; this.remember(q.op); this.ctx.audio.play('chime', { volume: 0.7 }); this.stop(); this.ctx.notify(this.plan.items.some((t) => t.k === 'bed') ? '盖好了，进去看看吧 · 在床上睡一晚，这里就是你的家了' : '盖好了，进去看看吧'); }
  }

  // ---- pulling down
  private aimPull(): Aim | null {
    const { world, camera, player } = this.ctx, c = camera.position, p = player.pos, d = this.dir, at = this.pullAt;
    let target: Piece | Item | null = null;
    let t = Math.max(0.3, (p.x - c.x) * d.x + (p.y + 1 - c.y) * d.y + (p.z - c.z) * d.z - 0.2);
    for (const end = t + 9; t < end && !target; t += 0.06) {
      const h = world.hullAt(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t, (s) => s.name === 'build');
      if (h) { target = this.view.owner.get(h) ?? null; if (!target) break; }
      if (c.y + d.y * t < world.terrainAt(c.x + d.x * t, c.z + d.z * t)) break;
    }
    // rugs have no shape to hit: take the one under the line of sight
    if (!target || (!('a' in target) && target.k === 'floor')) for (const r of this.plan.items) if (r.k === 'rug') {
      const u = (r.y - c.y) / (d.y || 1e-6), x = c.x + d.x * u, z = c.z + d.z * u;
      if (u > 0 && Math.hypot(x - r.x, z - r.z) < 0.95 && Math.hypot(r.x - p.x, r.z - p.z) < 7) target = r;
    }
    // … and what hangs on the wall that is looked at
    const seen = this.wallSeen();
    if (seen && (!target || !('a' in target))) for (const r of this.plan.items) {
      const w = ITEMS[r.k].wall;
      if (!w || Math.cos(r.a - seen.a) < 0.9 || this.plan.wallOf(r) !== seen.p) continue;
      const [x, y] = Plan.onWall(seen.p, r);
      if (Math.abs(seen.x - x) < w[0] && seen.y > y - w[1] && seen.y < y + w[2]) target = r;
    }
    if (!target) return null;
    if (at.target === target && at.version === this.version) return at.aim;
    const op: Op = { add: [], del: [], addItems: [], delItems: [] };
    if ('a' in target) op.delItems.push(target);
    else {
      const gone = target as Piece, rest = new Plan(this.plan.pieces.filter((q) => q !== gone));
      op.del.push(gone, ...rest.prune());
      op.delItems.push(...this.plan.items.filter((i) => this.homeless(i, rest)));
    }
    const out = new Set<Piece | Item | null>([...op.del, ...op.delItems]);
    const ghost: Aim['ghost'] = this.plan.derive().filter((q) => q.of && out.has(q.of));
    for (const q of op.del) if (q.k === 'door') ghost.push({ name: 'bDoor', ...this.view.leafAt(q, q.open ? 1 : 0) });
    for (const i of op.delItems) ghost.push({ name: ITEMS[i.k].model, x: i.x, y: i.y, z: i.z, yaw: i.a });
    at.target = target; at.version = this.version;
    at.aim = { why: null, ghost, act: () => { this.commit(op); this.ctx.audio.play('crack', { volume: 0.6 }); this.ctx.audio.play('knock', { volume: 0.4, rate: 0.6 }); } };
    return at.aim;
  }

  /** Did this piece of furniture stand on a floor, or hang on a wall, that is no longer in `rest`? */
  private homeless(t: Item, rest: Plan): boolean { return this.plan.housed(t) && !rest.housed(t); }

  // ------------------------------------------------------------------ changing the plan
  private commit(op: Op): void {
    this.apply(op.add, op.del, op.addItems, op.delItems, op);
    this.remember(op);
  }

  private remember(op: Op): void { this.undoList.push(op); if (this.undoList.length > 40) this.undoList.shift(); }

  /** Put in and take out; whatever no longer holds goes too and is written down in `log`. */
  private apply(add: Piece[], del: Piece[], addItems: Item[], delItems: Item[], log?: Op): void {
    const plan = this.plan, before = plan.items.filter((t) => plan.housed(t));
    plan.pieces = plan.pieces.filter((p) => !del.includes(p)).concat(add);
    plan.index();
    const loose = plan.prune();
    plan.items = plan.items.filter((t) => !delItems.includes(t)).concat(addItems);
    const lost = before.filter((t) => plan.items.includes(t) && !plan.housed(t));
    plan.items = plan.items.filter((t) => !lost.includes(t));
    if (log) { log.del = [...log.del, ...loose]; log.delItems = [...log.delItems, ...lost]; }
    this.refresh(true, true);
  }

  private undo(): void {
    if (this.queue) { const op = this.queue.op; this.queue = null; this.apply(op.del, op.add, op.delItems, op.addItems); this.ctx.audio.play('pop', { volume: 0.5, rate: 0.7 }); return; }
    const op = this.undoList.pop();
    if (!op) { this.ctx.notify('没有可以撤销的了'); return; }
    this.apply(op.del, op.add, op.delItems, op.addItems);
    this.ctx.audio.play('pop', { volume: 0.5, rate: 0.7 });
  }

  private refresh(ground: boolean, save: boolean): void {
    this.version++;
    this.view.rebuild(this.plan, this.time);
    if (ground) {
      const floors: Rect[] = [], plants: Rect[] = [];
      for (const p of this.plan.pieces) {
        if (p.k === 'floor' && p.ground) {
          const r = { minX: p.i * U, maxX: (p.i + 1) * U, minZ: p.j * U, maxZ: (p.j + 1) * U };
          floors.push(r); plants.push({ minX: r.minX - 0.6, maxX: r.maxX + 0.6, minZ: r.minZ - 0.6, maxZ: r.maxZ + 0.6 });
        } else if (p.k === 'steps') {
          const d = DIR[p.s], x = mid(p.i) + d[0] * 3.2, z = mid(p.j) + d[1] * 3.2, a = d[0] ? 1.75 : 1, b = d[0] ? 1 : 1.75, r = { minX: x - a, maxX: x + a, minZ: z - b, maxZ: z + b };
          floors.push(r); plants.push({ minX: r.minX - 0.5, maxX: r.maxX + 0.5, minZ: r.minZ - 0.5, maxZ: r.maxZ + 0.5 });
        }
      }
      this.ctx.clear(floors, plants);
      // a floor laid where the player stands lifts them on to it
      const p = this.ctx.player;
      if (p.state === 'ground') { const f = this.plan.pieces.find((q) => q.k === 'floor' && q.i === cellOf(p.pos.x) && q.j === cellOf(p.pos.z) && q.y > p.pos.y && q.y < p.pos.y + 1.6); if (f) p.pos.y = f.y; }
    }
    if (save) this.save();
    this.onChange();
  }

  /** Open this door, or shut it. */
  swing(p: Piece): void {
    this.view.toggleDoor(p); this.save();
    this.ctx.audio.playAt(p.open ? 'door_open' : 'door_shut', mid(p.i) + DIR[p.s][0] * U / 2, p.y + 1, mid(p.j) + DIR[p.s][1] * U / 2, 0.45, 4, 40);
  }
  /** The colour something was made in. */
  colour(t: Item): number { const l = ITEMS[t.k].looks; return (l[t.l] ?? l[0]).c; }
  /** The gramophone that is playing. */
  get tune(): Item | null { return this.curios.playing; }

  /** The pictures in the frames have changed: keep them. */
  keep(): void { this.save(); }

  /** A house that is still going up is saved whole, so that closing the page halfway does not cost the rest. */
  private save(): void { const q = this.queue; this.saved.store(q ? new Plan([...this.plan.pieces, ...q.pieces], [...this.plan.items, ...q.items]) : this.plan); }

  /** Windows and shut doors stop the camera like the wall around them: the boom must not slip out through the opening. */
  clipCamera(o: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    for (const p of this.plan.pieces) {
      if ((p.k !== 'window' && p.k !== 'door') || p.open) continue;
      const [nx, nz] = DIR[p.s], x = mid(p.i) + nx * U / 2, z = mid(p.j) + nz * U / 2, away = dir.x * nx + dir.z * nz;
      if (Math.abs(x - o.x) + Math.abs(z - o.z) > max + U || Math.abs(away) < 1e-4) continue;
      const t = ((x - o.x) * nx + (z - o.z) * nz) / away;
      if (t <= 0.05 || t >= max) continue;
      const along = (o.x + dir.x * t - x) * nz - (o.z + dir.z * t - z) * nx, h = o.y + dir.y * t - p.y;
      if (Math.abs(along) < 0.85 && h > 0 && h < H) max = t;
    }
    return max;
  }

  // ------------------------------------------------------------------ living in it
  offer(player: Player): Offer | null {
    if (this.active) return null;
    const { x, y, z } = player.pos;
    if (Math.hypot(x - BENCH.x, z - BENCH.z) < 1.9) return { text: '开始盖房子', act: () => this.start(), hint: '在哪里都能按 K 盖房子，这块空地最宽敞' };
    let best: Offer | null = null, near = 9;
    for (const p of this.plan.pieces) {
      if (p.k !== 'door' || Math.abs(p.y - y) > 0.9) continue;
      const d = Math.hypot(mid(p.i) + DIR[p.s][0] * U / 2 - x, mid(p.j) + DIR[p.s][1] * U / 2 - z);
      if (d < 1.45 && d < near) { near = d; best = { text: p.open ? '关门' : '开门', at: this.view.handle(p, player.pos), knob: true, act: () => this.swing(p) }; }
    }
    for (const t of this.plan.items) {
      const def = ITEMS[t.k];
      if (!def.reach || (def.wall ? t.y - y < 0.2 || t.y - y > 2.9 || (x - t.x) * Math.sin(t.a) + (z - t.z) * Math.cos(t.a) < 0.1 : Math.abs(t.y - y) > 0.9)) continue;
      const dx = x - t.x, dz = z - t.z, sin = Math.sin(t.a), cos = Math.cos(t.a);
      const d = t.k === 'bed' ? Math.hypot(Math.max(0, Math.abs(dx * cos - dz * sin) - 0.72), Math.max(0, Math.abs(dx * sin + dz * cos) - 1)) + 0.3      // from its edge, not from the middle
        : Math.hypot(dx, dz) + (def.wall ? 0.25 : 0);      // rather the chair under a picture than the picture
      if (d > def.reach || d >= near) continue;
      const o = this.use(t, player);
      if (o) { near = d; best = o; }
    }
    return best;
  }

  private use(t: Item, player: Player): Offer | null {
    const { audio, notify } = this.ctx, fx = Math.sin(t.a), fz = Math.cos(t.a);
    switch (t.k) {
      case 'chair': if (this.ctx.taken(t.x, t.z)) return null; return { text: '坐下', act: () => player.sitOn(t.x, t.z, t.y + 0.46, t.a) };
      case 'armchair': if (this.ctx.taken(t.x, t.z)) return null; return { text: '坐到藤椅上', act: () => player.sitOn(t.x + fx * 0.02, t.z + fz * 0.02, t.y + 0.455, t.a) };
      case 'bed': return { text: '躺到床上', act: () => { player.startPose('bed', { x: t.x + fx * 0.02, z: t.z + fz * 0.02, y: t.y + 0.5, yaw: t.a }); this.living?.bed(t); this.ctx.onBed({ x: t.x + fz * -0.82 + fx * 1.02, y: t.y + 0.715, z: t.z + fx * 0.82 + fz * 1.02, yaw: t.a - 0.6 }); } };
      case 'lamp': return { text: t.on === false ? '开灯' : '关灯', at: { x: t.x, y: t.y + 1.15, z: t.z }, act: () => { t.on = t.on === false; this.refresh(false, true); audio.play('switch', { volume: 0.6 }); } };
      case 'dresser': return { text: '照镜子换装', act: () => this.ctx.onMirror() };
      case 'kitchen': return { text: '倒一杯果汁', act: () => this.ctx.onDrink() };
      case 'shelf': return { text: '翻翻书', at: { x: t.x, y: t.y + 1.3, z: t.z }, act: () => { notify(PAGES[this.page++ % PAGES.length]); audio.play('page', { volume: 0.55 }); } };
      case 'plant': return { text: '浇浇水', at: { x: t.x, y: t.y + 0.55, z: t.z }, act: () => { player.gesture('pick', 0.8); audio.play('pour', { volume: 0.55 }); notify('叶子精神多了'); } };
      default: return this.living?.use(t, player) ?? this.curios.use(t, player);
    }
  }
}
