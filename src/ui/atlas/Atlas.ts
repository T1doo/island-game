import './atlas.css';
import type { GameAssets } from '../../core/Assets';
import type { World } from '../../world/World';
import { AtlasPainter, PAPER, REGION, ROSE } from './paint';
import { KINDS, REGIONS, SHORT, collectByways, collectSites, collectTrails, CABLE, LOOP, RAILWAY, type AtlasSite, type AtlasTrail, type SiteKind } from './sites';
import { along, Wayfinder, type Walk } from './wayfinder';

/** A treasure chest as the atlas needs it. Unopened chests are drawn as "?". */
export interface AtlasChest {
  id: string;
  /** Where it is, as a phrase: "老栈桥的尽头". */
  place: string;
  x: number; z: number; opened: boolean;
  /** Not on the map yet (the player has no treasure map), but still counted. */
  hidden?: boolean;
}
export interface AtlasPlayer { x: number; z: number; yaw: number; camYaw: number; /** in the air, on the water or under the mountain: no path to follow */ off?: boolean }
export interface AtlasOptions {
  /** Phone or tablet: smaller painting, touch hints. */
  mobile: boolean;
  /** Short message on the HUD ("到访新地点：望海亭"). */
  notify: (text: string) => void;
}

const KAI = '"AtlasKai", "Kaiti SC", STKaiti, KaiTi, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
/** The places by how much they are wanted: where names would touch, on the map and on the board in the bay, the later one is left out. */
const WANTED = ['summit', 'market', 'ship', 'restaurant', 'hotel', 'cafe', 'football', 'park', 'cave', 'teaHouse', 'hotSpring', 'pool', 'lighthouse', 'villa-V1', 'forestLake', 'pottery', 'banyan', 'cableLow', 'cableTop', 'stationTea', 'stationHamlet', 'stationSurf',
  'mangrove', 'turtleBeach', 'ranch', 'haulBeach', 'mirrorBeach', 'windmill', 'balloon', 'treeHouse', 'kitchenGarden', 'pier', 'raftDock', 'raftStage', 'climbing', 'basalt', 'star', 'spring', 'study', 'meadow', 'watchtower', 'wreck', 'cliffs', 'villa-V5', 'villa-V6', 'riverBridge', 'surf', 'perch', 'ropeBridge', 'pavilion',
  'archery', 'mushrooms', 'lodge', 'grove', 'beachsports', 'bambooGrove', 'plot', 'lagoonDock', 'gateIsle', 'hornIsle', 'palmIsle', 'seaTemple', 'blueHole', 'islet', 'stoneHeads', 'stoneRing', 'villa-V8', 'villa-V7', 'trailhead', 'fork', 'bell', 'camp', 'trader'];
const wanted = new Map(WANTED.map((id, i) => [id, i]));
const want = (id: string): number => wanted.get(id) ?? WANTED.length;
const BRUSH = `"AtlasBrush", ${KAI}`;
/** Cave passages by storey: by the sea, the lake level, the main level, the high galleries, under the summit. */
const CAVE_INK = ['#2c5f7a', '#3d5b6e', '#4a4038', '#7a5230', '#96652a'];
const INK = '#43291a', SEA_INK = '#1d6a8c', HALO = 'rgba(248, 240, 219, 0.92)', CORAL = '#f0705a';
const SAVE_KEY = 'island.atlas.v1';
/** How close (metres) counts as having been somewhere. */
const REACH = 20;
const DIRS = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];

type Box = [number, number, number, number];
interface Placed { site: AtlasSite; x: number; y: number; r: number; dot: boolean; label: boolean }

const glyphs = new Map<string, Path2D>();
const glyph = (kind: SiteKind): Path2D => {
  let p = glyphs.get(kind);
  if (!p) glyphs.set(kind, p = new Path2D(KINDS[kind].d));
  return p;
};
const svgBadge = (kind: SiteKind, solid = false): string => {
  const k = KINDS[kind], fg = solid ? '#fff8e6' : k.color;
  const body = kind === 'chest'
    ? `<text x="12" y="17.5" text-anchor="middle" font-size="17" font-weight="700" fill="${fg}" style="font-family: ${KAI.replace(/"/g, "'")}">?</text>`
    : k.line ? `<path d="${k.d}" fill="none" stroke="${fg}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${k.d}" fill="${fg}" fill-rule="evenodd"/>`;
  return `<svg viewBox="-5 -5 34 34" aria-hidden="true"><circle cx="12" cy="12" r="15.5" fill="${solid ? k.color : '#fbf4e0'}" stroke="#43291a" stroke-width="1.6"${kind === 'chest' ? ' stroke-dasharray="3.2 2.6"' : ''}/>${body}</svg>`;
};

/**
 * The big map (M): a hand-tinted chart of the whole island that can be dragged and zoomed, with the trails,
 * region names, places worth a visit, treasure chests, the player's position and a destination pointer.
 * Also draws the round minimap, so both always agree.
 */
export class Atlas {
  isOpen = false;
  /** Set by the game: the chests that should be on the map right now. Read every time the map is drawn. */
  chestSource: (() => AtlasChest[]) | null = null;
  /** Set by the game: things that move about (cars, helicopters, boats), read a few times a second. */
  vehicleSource: (() => Omit<AtlasSite, 'rank'>[]) | null = null;
  private vehicles: AtlasSite[] = [];
  onOpen: () => void = () => {};
  onClose: () => void = () => {};

  private root: HTMLElement; private sheet: HTMLElement;
  private canvas: HTMLCanvasElement; private g: CanvasRenderingContext2D;
  private live: HTMLCanvasElement; private lg: CanvasRenderingContext2D;
  private cardEl: HTMLElement; private legendEl: HTMLElement; private titleSub: HTMLElement; private scaleEl: HTMLElement; private loadEl: HTMLElement;
  private goalEl: HTMLElement;
  private painter: AtlasPainter;
  private sites: AtlasSite[]; private trails: AtlasTrail[];
  private trailPaths = new Map<string, Path2D>();
  /** the small ways to the houses, piers and boardwalks */
  private byways: number[][][] = [];
  private bywayPath = new Path2D();
  private finder: Wayfinder | null = null;
  /** what the net of paths was last measured from */
  private aimed: Atlas['goal'] = null;
  /** the way to the destination along the paths, from where the player was a moment ago */
  private walk: Walk | null = null;
  private walkPath: Path2D | null = null;
  private walkFrom = { x: 0, z: 0 };
  /** the kind of place whose names are unfolded in the legend */
  private unfolded: SiteKind | '' = '';
  private ladders: { x: number; z: number; ang: number }[] = [];
  /** Passages of 回声洞, drawn as dotted lines: the deeper ones first. */
  private caveLines: { path: Path2D; level: number }[] = [];
  private chests: AtlasSite[] = [];
  private chestKey = '';
  private chestCount = [0, 0];
  private seen = new Set<string>();
  /** ids of the places the player has been to (see collectSites) */
  get visited(): ReadonlySet<string> { return this.seen; }
  private goal: { id: string; name: string; x: number; z: number } | null = null;
  private cw = 0; private ch = 0; private dpr = 1;
  private view = { x: 0, z: 0, s: 1 };
  private want = { x: 0, z: 0, s: 1 };
  private opened = false;
  private dirty = true;
  private placed: Placed[] = [];
  private selected: AtlasSite | null = null;
  private hover: AtlasSite | null = null;
  private focusTrail = '';
  /** Show the cave passages on the round minimap (while the player is in them). */
  caveOnMini = false;
  private player: AtlasPlayer = { x: 0, z: 0, yaw: 0, camYaw: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private dragMoved = 0; private pinch = 0;
  private keys = new Set<string>();
  private clock = 0; private seenTimer = 0; private openedAt = 0;
  private legendBuilt = '';

  constructor(private world: World, private assets: GameAssets, private opts: AtlasOptions) {
    this.painter = new AtlasPainter(assets, opts.mobile ? 1.4 : 1.8);
    this.sites = collectSites(assets.meta);
    this.trails = collectTrails(assets.meta);
    for (const t of this.trails) this.trailPaths.set(t.id, this.smoothPath(t.pts));
    this.addWays(collectByways(assets.meta));
    this.load();

    const root = this.root = document.createElement('div');
    root.id = 'atlas';
    root.innerHTML = `
      <div class="atlas-sheet" role="dialog" aria-label="海岛地图">
        <canvas class="atlas-map"></canvas>
        <canvas class="atlas-live"></canvas>
        <div class="atlas-frame"></div>
        <div class="atlas-title"><b>海岛全图</b><span></span></div>
        <div class="atlas-tools">
          <button type="button" data-act="close" aria-label="关闭地图" title="关闭 (M)">✕</button>
          <button type="button" data-act="in" aria-label="放大" title="放大">＋</button>
          <button type="button" data-act="out" aria-label="缩小" title="缩小">－</button>
          <button type="button" data-act="me" aria-label="回到我的位置" title="我的位置 (空格)"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/><path d="M12 1.500v4M12 18.500v4M1.500 12h4M18.500 12h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
          <button type="button" data-act="all" aria-label="看全岛" title="看全岛"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <button type="button" data-act="legend" class="wide" aria-label="图例">图例</button>
        </div>
        <div class="atlas-legend"></div>
        <div class="atlas-card"></div>
        <div class="atlas-scale"><i></i><span></span></div>
        <div class="atlas-hint">${opts.mobile ? '拖动地图 · 双指缩放 · 点图标看介绍' : '拖动地图 · 滚轮缩放 · 点图标看介绍 · 按 M 关闭'}</div>
        <div class="atlas-loading">正在铺开地图…</div>
      </div>`;
    document.body.append(root);
    this.sheet = root.querySelector('.atlas-sheet')!;
    this.canvas = root.querySelector('.atlas-map')!; this.g = this.canvas.getContext('2d')!;
    this.live = root.querySelector('.atlas-live')!; this.lg = this.live.getContext('2d')!;
    this.cardEl = root.querySelector('.atlas-card')!;
    this.legendEl = root.querySelector('.atlas-legend')!;
    this.titleSub = root.querySelector('.atlas-title span')!;
    this.scaleEl = root.querySelector('.atlas-scale')!;
    this.loadEl = root.querySelector('.atlas-loading')!;
    if (!opts.mobile && window.innerWidth >= 1180) root.classList.add('legend-open');

    // the destination pointer lives on the HUD, under the minimap
    this.goalEl = document.createElement('div');
    this.goalEl.className = 'atlas-goal';
    this.goalEl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500 19 20l-7-4-7 4z" fill="currentColor"/></svg><span></span>';
    document.getElementById('hud')?.append(this.goalEl);

    root.addEventListener('pointerdown', (e) => { if (e.target === root) this.close(); });
    root.querySelector('.atlas-tools')!.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest('button')?.dataset.act;
      if (act === 'close') this.close();
      else if (act === 'in') this.zoomBy(1.6);
      else if (act === 'out') this.zoomBy(1 / 1.6);
      else if (act === 'me') this.centreOn(this.player.x, this.player.z, Math.max(this.want.s, 1.6));
      else if (act === 'all') { this.focusTrail = ''; this.fit(); }
      else if (act === 'legend') { const whole = this.want.s <= this.fitScale * 1.02; root.classList.toggle('legend-open'); if (whole) this.fit(); else this.clampView(this.want); }
    });
    this.legendEl.addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-trail]')?.dataset.trail;
      if (id) this.showTrail(id);
      const kind = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]')?.dataset.kind as SiteKind | undefined;
      if (kind) { this.unfolded = this.unfolded === kind ? '' : kind; this.fillLegend(true); }
      const site = this.allSites().find((s) => s.id === (e.target as HTMLElement).closest<HTMLElement>('[data-site]')?.dataset.site);
      if (site) this.showSite(site);
    });
    this.cardEl.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest('button')?.dataset.act;
      if (act === 'x') this.select(null);
      else if (act === 'go' && this.selected) { this.setGoal(this.goal?.id === this.selected.id ? null : this.selected); this.fillCard(); }
    });
    this.bindPointer();
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('resize', () => { if (this.isOpen) this.measure(); });

    // paint in the background from the first moment, a few milliseconds at a time
    const tick = () => {
      if (this.painter.work(this.isOpen ? 26 : 7)) { this.dirty = true; this.loadEl.classList.add('done'); return; }
      this.loadEl.textContent = `正在铺开地图… ${Math.round(this.painter.progress * 100)}%`;
      setTimeout(tick, this.isOpen ? 0 : 12);
    };
    setTimeout(tick, 400);
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts?.load) void Promise.all([fonts.load('20px "AtlasKai"', '海岛'), fonts.load('20px "AtlasBrush"', '海岛')]).then(() => { this.dirty = true; }, () => {});
  }

  /**
   * The summit trail as it is really walked (boards, ladders, rope bridge): replaces the baked line of the
   * `summit` trail and marks the ladders. `stations` are a metre apart; `kind` 2 is a ladder.
   */
  setRoute(plan: { stations: { x: number; z: number; dist: number }[]; ladders: { foot: number; head: number }[] }): void {
    const S = plan.stations, summit = this.trails.find((t) => t.id === 'summit'), main = this.trails.find((t) => t.id === 'main');
    if (!summit || S.length < 2) return;
    // the route starts on the beach: the summit trail is the part after the main trail ends
    let from = 0;
    if (main) {
      const end = main.pts[main.pts.length - 1];
      let best = Infinity;
      S.forEach((st, i) => { const d = Math.hypot(st.x - end[0], st.z - end[2]); if (d < best) { best = d; from = i; } });
    }
    const pts: number[][] = [];
    for (let i = from; i < S.length; i += 3) pts.push([S[i].x, 0, S[i].z]);
    const last = S[S.length - 1];
    pts.push([last.x, 0, last.z]);
    summit.pts = pts;
    summit.length = last.dist - S[from].dist;
    this.trailPaths.set('summit', this.smoothPath(pts));
    this.ladders = plan.ladders.map((l) => {
      const a = S[Math.min(l.foot, l.head)], b = S[Math.max(l.foot, l.head)];
      return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, ang: Math.atan2(b.z - a.z, b.x - a.x) };
    });
    this.finder = null;
    this.dirty = true; this.legendBuilt = '';
  }

  /** More small ways for the map: each a line of points [x, y, z]. */
  addWays(lines: number[][][]): void {
    this.byways.push(...lines.filter((l) => l.length > 1));
    this.bywayPath = new Path2D();
    for (const l of this.byways) this.bywayPath.addPath(this.smoothPath(l));
    this.finder = null; this.dirty = true;
  }

  // ------------------------------------------------------------------ the way to the destination
  private findWay(): void {
    const g = this.goal, p = this.player, was = this.walk;
    if (!g || p.off) this.walk = null;
    else {
      if (was && this.finder && this.aimed === g && Math.hypot(p.x - this.walkFrom.x, p.z - this.walkFrom.z) < 1.5) return;
      if (!this.finder) {
        this.finder = new Wayfinder([...this.trails.filter((t) => t.id !== RAILWAY && t.id !== CABLE && t.id !== LOOP).map((t) => t.pts), ...this.byways], (x, z) => this.world.heightAt(x, z));
        this.aimed = null;
      }
      if (!this.finder.work(this.isOpen ? 1e4 : 3)) return;         // in play a little at a time; until then the arrow points straight
      if (this.aimed !== g) { this.finder.aim(g.x, g.z); this.aimed = g; }
      this.walkFrom = { x: p.x, z: p.z };
      this.walk = this.finder.from(p.x, p.z);
    }
    this.walkPath = this.walk ? this.smoothPath(this.walk.pts.map(([x, z]) => [x, 0, z])) : null;
    if (this.walk || was) this.dirty = true;
  }

  // ------------------------------------------------------------------ open / close
  toggle(): void { if (this.isOpen) this.close(); else this.open(); }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.classList.add('open');
    document.documentElement.classList.add('atlas-open');
    this.openedAt = this.clock;
    this.measure();
    if (!this.opened) { this.opened = true; this.fit(true); }      // first time: the whole island
    else this.centreOn(this.player.x, this.player.z, this.want.s, true);
    this.refreshChests();
    this.findWay();
    this.fillLegend();
    this.dirty = true;
    this.onOpen();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('open');
    document.documentElement.classList.remove('atlas-open');
    this.pointers.clear(); this.keys.clear();
    this.hover = null;
    this.onClose();
  }

  /** While true the map hides the world and the game can skip most of its 3D frames. */
  get covers(): boolean { return this.isOpen && this.clock - this.openedAt > 0.35; }

  // ------------------------------------------------------------------ saved state
  private load(): void {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as { seen?: string[]; goal?: string };
      for (const id of d.seen ?? []) this.seen.add(id === 'surfShack' ? 'surf' : id);          // (the name of the first hut there)
      const g = d.goal ? this.sites.find((s) => s.id === d.goal) : null;
      if (g) this.goal = { id: g.id, name: g.name, x: g.x, z: g.z };
    } catch { /* no saved map yet */ }
    for (const s of this.sites) if (s.kind === 'spawn') this.seen.add(s.id);
  }

  private save(): void {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ seen: [...this.seen], goal: this.goal?.id })); } catch { /* private mode */ }
  }

  /** Point the HUD at a place (or pass null to stop). */
  setGoal(site: { id: string; name: string; x: number; z: number } | null): void {
    this.goal = site ? { id: site.id, name: site.name, x: site.x, z: site.z } : null;
    this.save();
    this.walk = null; this.walkPath = null;
    this.findWay();
    this.dirty = true;
  }

  private refreshChests(): void {
    const list = this.chestSource?.() ?? [];
    const key = list.map((c) => `${c.id}${c.opened ? 1 : 0}${c.hidden ? 'h' : ''}`).join(',');
    if (key === this.chestKey) return;
    this.chestKey = key;
    this.chests = list.filter((c) => !c.hidden).map((c) => ({ id: `chest-${c.id}`, name: c.opened ? '打开过的宝箱' : '没打开的宝箱', kind: c.opened ? 'chestOpen' : 'chest', x: c.x, z: c.z, rank: 3, blurb: c.opened ? `在${c.place}，里面的东西已经拿走了` : `藏在${c.place}，去找找看` }));
    this.chestCount = [list.filter((c) => c.opened).length, list.length];
    if (this.selected?.kind.startsWith('chest')) this.selected = this.chests.find((c) => c.id === this.selected!.id) ?? null;
    if (this.goal?.id.startsWith('chest-') && !this.chests.some((c) => c.id === this.goal!.id && c.kind === 'chest')) this.setGoal(null);
    this.dirty = true;
    this.legendBuilt = '';
  }

  // ------------------------------------------------------------------ view
  private measure(): void {
    const r = this.canvas.getBoundingClientRect();
    // the sheet is scaled while it opens: offsetWidth is the settled size
    const w = this.canvas.offsetWidth || r.width, h = this.canvas.offsetHeight || r.height;
    if (!w || !h) return;
    this.cw = w; this.ch = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [this.canvas, this.live]) { c.width = Math.round(w * this.dpr); c.height = Math.round(h * this.dpr); }
    this.clampView(this.want); this.clampView(this.view);
    this.dirty = true;
  }

  /** Width the open legend takes from the sheet (it slides over the map on a phone instead). */
  private get legendPad(): number { return !this.opts.mobile && this.root.classList.contains('legend-open') ? 320 : 0; }
  private get fitScale(): number { return Math.min((this.cw - this.legendPad) / 1200, this.ch / 1080); }
  private get maxScale(): number { return this.opts.mobile ? 3.4 : 4.4; }

  private clampView(v: { x: number; z: number; s: number }): void {
    v.s = Math.min(this.maxScale, Math.max(this.fitScale, v.s));
    // the middle of the view never leaves the island; beyond the painting there is only more paper
    v.x = Math.min(640, Math.max(-640, v.x));
    v.z = Math.min(600, Math.max(-440, v.z));
  }

  private fit(now = false): void {
    this.want.s = this.fitScale; this.want.x = -8 + this.legendPad / 2 / this.fitScale; this.want.z = 106;     // (the rocky islands in the south are on the sheet too)
    this.clampView(this.want);
    if (now) Object.assign(this.view, this.want);
    this.dirty = true;
  }

  private centreOn(x: number, z: number, s: number, now = false): void {
    this.want.x = x; this.want.z = z; this.want.s = s;
    this.clampView(this.want);
    if (now) Object.assign(this.view, this.want);
    this.dirty = true;
  }

  /** Zoom keeping the point under (px, py) where it is. */
  private zoomBy(f: number, px = this.cw / 2, py = this.ch / 2): void {
    const w = this.want, s0 = w.s, s1 = Math.min(this.maxScale, Math.max(this.fitScale, s0 * f));
    const wx = w.x + (px - this.cw / 2) / s0, wz = w.z + (py - this.ch / 2) / s0;
    w.s = s1; w.x = wx - (px - this.cw / 2) / s1; w.z = wz - (py - this.ch / 2) / s1;
    this.clampView(w);
  }

  private sx(x: number): number { return (x - this.view.x) * this.view.s + this.cw / 2; }
  private sy(z: number): number { return (z - this.view.z) * this.view.s + this.ch / 2; }

  private showTrail(id: string): void {
    if (this.focusTrail === id) { this.focusTrail = ''; this.dirty = true; this.fillLegend(true); return; }
    const t = this.trails.find((q) => q.id === id);
    if (!t) return;
    this.focusTrail = id;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of t.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
    this.centreOn((x0 + x1) / 2, (z0 + z1) / 2, Math.min(this.cw / (x1 - x0 + 160), this.ch / (z1 - z0 + 160)));
    this.fillLegend(true);
    if (this.opts.mobile) this.root.classList.remove('legend-open');
  }

  /** From the list in the legend: goes there and opens its card. */
  private showSite(site: AtlasSite): void {
    this.centreOn(site.x, site.z, Math.max(this.want.s, this.opts.mobile ? 1.3 : 1.5));
    this.want.x += this.legendPad / 2 / this.want.s;
    this.clampView(this.want);
    if (this.opts.mobile) this.root.classList.remove('legend-open');
    this.select(null); this.select(site);
  }

  // ------------------------------------------------------------------ input
  private bindPointer(): void {
    const c = this.live;
    const pos = (e: PointerEvent | WheelEvent | MouseEvent): [number, number] => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { c.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      const [x, y] = pos(e);
      this.pointers.set(e.pointerId, { x, y });
      if (this.pointers.size === 1) this.dragMoved = 0;
      this.pinch = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const [x, y] = pos(e), p = this.pointers.get(e.pointerId);
      if (!p) {
        if (e.pointerType === 'mouse') { const h = this.hit(x, y, 14); if (h !== this.hover) { this.hover = h; this.dirty = true; c.style.cursor = h ? 'pointer' : ''; } }
        return;
      }
      if (this.pointers.size === 1) {
        const dx = x - p.x, dy = y - p.y;
        this.dragMoved += Math.abs(dx) + Math.abs(dy);
        if (this.dragMoved > 5) {
          this.want.x -= dx / this.want.s; this.want.z -= dy / this.want.s;
          this.clampView(this.want);
          this.view.x = this.want.x; this.view.z = this.want.z;       // a drag follows the finger exactly
          this.dirty = true;
        }
        p.x = x; p.y = y;
      } else {
        p.x = x; p.y = y;
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch > 0 && d > 0) { this.zoomBy(d / this.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); Object.assign(this.view, this.want); this.dirty = true; }
        this.pinch = d;
        this.dragMoved = 99;
      }
    });
    const up = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId)) return;
      this.pinch = 0;
      if (e.type === 'pointerup' && this.pointers.size === 0 && this.dragMoved <= 5) {
        const [x, y] = pos(e);
        this.select(this.hit(x, y, e.pointerType === 'mouse' ? 14 : 22));
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = pos(e); this.zoomBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0035), x, y); }, { passive: false });
    c.addEventListener('dblclick', (e) => { const [x, y] = pos(e); if (!this.hit(x, y, 14)) this.zoomBy(1.8, x, y); });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (!this.isOpen) return;
    if (!down) { this.keys.delete(e.code); return; }
    if (e.code === 'Escape') { if (this.selected) this.select(null); else this.close(); }
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') this.zoomBy(1.5);
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.zoomBy(1 / 1.5);
    else if (e.code === 'Space') this.centreOn(this.player.x, this.player.z, Math.max(this.want.s, 1.6));
    else this.keys.add(e.code);
  }

  private hit(x: number, y: number, reach: number): AtlasSite | null {
    let best: AtlasSite | null = null, bd = Infinity;
    for (const p of this.placed) {
      const d = Math.hypot(p.x - x, p.y - y) - (p.dot ? 0 : p.r);
      if (d < reach && d < bd) { bd = d; best = p.site; }
    }
    return best;
  }

  private select(site: AtlasSite | null): void {
    if (site === this.selected) return;
    this.selected = site;
    this.fillCard();
    this.dirty = true;
  }

  // ------------------------------------------------------------------ per frame
  /** Call every frame: tracks visited places and the destination, and redraws the open map. */
  update(dt: number, p: AtlasPlayer): void {
    this.clock += dt;
    this.player = p;
    this.seenTimer -= dt;
    if (this.seenTimer <= 0) {
      this.seenTimer = 0.3;
      for (const s of this.sites) {
        if (this.seen.has(s.id) || Math.hypot(s.x - p.x, s.z - p.z) > REACH) continue;
        this.seen.add(s.id);
        this.save();
        this.opts.notify(`到访新地点：${s.name}`);
        this.dirty = true; this.legendBuilt = '';
      }
      if (this.chestSource) this.refreshChests();
      if (this.vehicleSource) {
        const list = this.vehicleSource();
        if (list.length !== this.vehicles.length || list.some((v, i) => Math.hypot(v.x - this.vehicles[i].x, v.z - this.vehicles[i].z) > 1.5)) this.dirty = true;
        if (list.length !== this.vehicles.length) this.legendBuilt = '';
        this.vehicles = list.map((v) => ({ ...v, rank: 2 }));
        for (const v of list) this.seen.add(v.id);           // nothing to discover: they are simply there
        if (this.selected?.id.startsWith('veh-')) this.selected = this.vehicles.find((v) => v.id === this.selected!.id) ?? null;
      }
      this.updateGoal();
    }
    if (!this.isOpen) return;

    // keyboard panning and eased zoom
    const pan = (520 / this.view.s) * dt, k = this.keys;
    const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const kz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    if (kx || kz) { this.want.x += kx * pan; this.want.z += kz * pan; this.clampView(this.want); }
    const v = this.view, w = this.want, e = 1 - Math.exp(-dt * 14);
    if (Math.abs(v.s - w.s) > w.s * 0.001 || Math.abs(v.x - w.x) + Math.abs(v.z - w.z) > 0.05) {
      v.s += (w.s - v.s) * e; v.x += (w.x - v.x) * e; v.z += (w.z - v.z) * e;
      this.dirty = true;
    } else if (v.s !== w.s || v.x !== w.x || v.z !== w.z) { Object.assign(v, w); this.dirty = true; }

    if (this.dirty) { this.dirty = false; this.drawStatic(); }
    this.drawLive();
    if (this.selected) this.cardDistance();
  }

  private updateGoal(): void {
    const g = this.goal, el = this.goalEl;
    if (!g) { el.classList.remove('show'); return; }
    const p = this.player, straight = Math.hypot(g.x - p.x, g.z - p.z);
    if (straight < 9) { this.opts.notify(`到达目的地：${g.name}`); this.setGoal(null); el.classList.remove('show'); return; }
    this.findWay();
    // it points along the path, a few steps ahead; the arrow turns with the camera: up means straight ahead
    const [ax, az] = this.walk ? along(this.walk, 16) : [g.x, g.z], dx = ax - p.x, dz = az - p.z, d = this.walk?.length ?? straight;
    const ahead = Math.atan2(-Math.sin(p.camYaw), Math.cos(p.camYaw)), to = Math.atan2(dx, -dz);
    (el.firstElementChild as SVGElement).style.transform = `rotate(${(to - ahead).toFixed(3)}rad)`;
    el.lastElementChild!.textContent = `${g.name} ${d >= 1000 ? `${(d / 1000).toFixed(1)} 公里` : `${Math.round(d / 5) * 5} 米`}`;
    el.classList.add('show');
  }

  // ------------------------------------------------------------------ drawing: the sheet
  private smoothPath(pts: number[][]): Path2D {
    const p = new Path2D();
    p.moveTo(pts[0][0], pts[0][2]);
    for (let k = 1; k < pts.length - 1; k++) p.quadraticCurveTo(pts[k][0], pts[k][2], (pts[k][0] + pts[k + 1][0]) / 2, (pts[k][2] + pts[k + 1][2]) / 2);
    const l = pts[pts.length - 1];
    p.lineTo(l[0], l[2]);
    return p;
  }

  /** The cave under the mountain: each passage as the line a walker follows, with the storey it is on (0 = by the sea). */
  setCave(paths: { level: number; pts: { x: number; z: number }[] }[]): void {
    this.caveLines = paths.map((p) => ({ level: p.level, path: this.smoothPath(p.pts.map((q) => [q.x, 0, q.z])) })).sort((a, b) => a.level - b.level);
    this.dirty = true; this.legendBuilt = '';
  }

  private drawCave(g: CanvasRenderingContext2D, s: number, thin = false): void {
    if (!this.caveLines.length) return;
    g.lineJoin = 'round'; g.lineCap = 'round';
    const w = thin ? 1.5 : 1.9;
    for (const pass of [0, 1]) for (const c of this.caveLines) {
      if (pass === 0) { g.setLineDash([]); g.strokeStyle = 'rgba(250, 243, 222, 0.62)'; g.lineWidth = (w + 2.4) / s; }
      else { g.setLineDash([0.01, (w * 2.1) / s]); g.strokeStyle = CAVE_INK[Math.min(c.level, CAVE_INK.length - 1)]; g.lineWidth = w / s; }
      g.stroke(c.path);
    }
    g.setLineDash([]);
  }

  private allSites(): AtlasSite[] { return this.chests.length || this.vehicles.length ? [...this.sites, ...this.vehicles, ...this.chests] : this.sites; }

  private drawTrails(g: CanvasRenderingContext2D, s: number, thin = false): void {
    g.lineJoin = 'round'; g.lineCap = 'round'; g.setLineDash([]);
    const fine = thin ? 0.8 : 1, faint = !thin && this.focusTrail !== '';
    if (thin || s >= 0.5) for (const [color, w] of [[`rgba(250, 243, 222, ${faint ? 0.3 : 0.78})`, 3.6], [`rgba(122, 82, 50, ${faint ? 0.35 : 0.95})`, 1.3]] as const) { g.strokeStyle = color; g.lineWidth = w * fine / s; g.stroke(this.bywayPath); }
    for (const pass of [0, 1]) for (const t of this.trails) {
      const path = this.trailPaths.get(t.id)!;
      const focus = this.focusTrail === t.id, faded = !thin && this.focusTrail !== '' && !focus;
      const w = (t.id === 'main' ? 2.6 : 2.1) * (focus ? 1.5 : 1) * (thin ? 0.8 : 1);
      if (pass === 0) {
        g.setLineDash([]); g.lineCap = 'round';
        g.strokeStyle = `rgba(250, 243, 222, ${faded ? 0.3 : 0.78})`; g.lineWidth = (t.id === LOOP ? w : w + 3) / s;
      } else {
        g.setLineDash([(w * 2.6) / s, (w * 2.1) / s]); g.lineCap = 'butt';
        g.globalAlpha = faded ? 0.35 : 1;
        g.strokeStyle = t.color; g.lineWidth = w / s;
        if (t.id === CABLE) {            // a thin rope with a cabin's mark now and then
          g.setLineDash([(w * 1.2) / s, (w * 7) / s]); g.lineWidth = (w * 2.6) / s; g.stroke(path);
          g.setLineDash([]); g.lineWidth = (w * 0.7) / s;
        }
        if (t.id === LOOP) { g.setLineDash([]); g.lineWidth = (w * 0.7) / s; }
        if (t.id === RAILWAY) {          // sleepers first, the rails over them
          g.setLineDash([(w * 0.7) / s, (w * 2) / s]); g.lineWidth = (w * 3) / s; g.stroke(path);
          g.setLineDash([]); g.lineWidth = (w * 0.85) / s;
        }
      }
      g.stroke(path);
      g.globalAlpha = 1;
    }
    g.setLineDash([]);
    if (this.walkPath) {                 // the way to the destination
      g.lineCap = 'round';
      for (const [color, w] of [['#fffaf0', 7.5], [CORAL, 4.6]] as const) { g.strokeStyle = color; g.lineWidth = w * fine / s; g.stroke(this.walkPath); }
    }
  }

  private drawStatic(): void {
    const g = this.g, { cw, ch, dpr } = this, s = this.view.s;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = `rgb(${PAPER.join(',')})`;
    g.fillRect(0, 0, cw, ch);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (this.painter.ready) g.drawImage(this.painter.canvas, this.sx(REGION.x0), this.sy(REGION.z0), REGION.w * s, REGION.h * s);

    g.save();
    g.translate(cw / 2 - this.view.x * s, ch / 2 - this.view.z * s); g.scale(s, s);
    if (s >= 0.75 && !this.focusTrail) this.drawCave(g, s);
    this.drawTrails(g, s);
    g.restore();

    // ladders on the summit trail
    if (s >= 0.85 && (!this.focusTrail || this.focusTrail === 'summit')) for (const l of this.ladders) {
      const k = Math.min(1.35, 0.6 + s * 0.3);
      g.save();
      g.translate(this.sx(l.x), this.sy(l.z)); g.rotate(l.ang + Math.PI / 2); g.scale(k, k);
      g.fillStyle = '#fbf4e0'; g.strokeStyle = INK; g.lineWidth = 1.2; g.lineJoin = 'round';
      g.beginPath(); g.rect(-5.5, -10, 11, 20); g.fill(); g.stroke();
      g.strokeStyle = '#8a5a2b'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-2.8, -8); g.lineTo(-2.8, 8); g.moveTo(2.8, -8); g.lineTo(2.8, 8);
      for (const y of [-5, 0, 5]) { g.moveTo(-2.8, y); g.lineTo(2.8, y); }
      g.stroke();
      g.restore();
    }

    // "北" over the compass rose
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const rs = Math.max(13, Math.min(30, ROSE.r * s * 0.3));
    g.font = `${rs}px ${BRUSH}`;
    this.text(g, '北', this.sx(ROSE.x), this.sy(ROSE.z - ROSE.r * 1.02) - rs * 0.62, '#b5472f', 4);

    // ---- decide what fits
    const boxes: Box[] = [];
    const free = (b: Box) => !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const placed: Placed[] = this.placed = [];
    const iconR = Math.max(this.opts.mobile ? 8 : 9, Math.min(14, 6.2 + s * 6.4));
    const sites = this.allSites().slice().sort((a, b) => (a === this.selected ? -1 : b === this.selected ? 1 : a.rank - b.rank || want(a.id) - want(b.id)));
    for (const site of sites) {
      const x = this.sx(site.x), y = this.sy(site.z);
      if (x < -30 || y < -30 || x > cw + 30 || y > ch + 30) continue;
      const pick = site === this.selected || site === this.hover;
      const big = pick || s >= [0, 0, 0.3, 1.15][site.rank];
      const clash = placed.some((o) => !o.dot && Math.hypot(o.x - x, o.y - y) < o.r + iconR - 4);
      const dot = !big || (clash && !pick);
      const wantLabel = pick || (!dot && s >= [0, 0, 0, 1.9][site.rank]);
      placed.push({ site, x, y, r: dot ? 4.5 : iconR, dot, label: wantLabel });
      const r = dot ? 5 : iconR + 1;
      boxes.push([x - r, y - r, x + r, y + r]);
    }

    // region names: brushed, widely spaced; they step aside for an icon on the same spot
    const zs = Math.max(17, Math.min(34, 13 + s * 13));
    g.font = `${zs}px ${BRUSH}`;
    const shownZones: { name: string; x: number; z: number }[] = [];
    for (const zn of REGIONS) {
      const x = this.sx(zn.x); let y = this.sy(zn.z);
      if (x < -80 || y < -40 || x > cw + 80 || y > ch + 40) continue;
      const w = this.spacedWidth(g, zn.name, zs * 0.22);
      const under = (yy: number) => placed.find((p) => !p.dot && Math.abs(p.x - x) < w / 2 + p.r && Math.abs(p.y - yy) < zs * 0.6 + p.r);
      const first = under(y);
      if (first) {
        // step above the icon, or below it; if neither is clear the icon speaks for the place
        const up = first.y - first.r - zs * 0.62 - 3, down = first.y + first.r + zs * 0.62 + 3;
        if (!under(up)) y = up; else if (!under(down)) y = down; else continue;
      }
      const box: Box = [x - w / 2 - 3, y - zs * 0.55, x + w / 2 + 3, y + zs * 0.55];
      if (boxes.slice(placed.length).some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue;   // another region name is already there
      boxes.push(box);
      shownZones.push(zn);
      this.spaced(g, zn.name, x, y, zs * 0.22, zn.water ? SEA_INK : INK, Math.max(4, zs * 0.2));
    }

    // trail names along the paths
    if (s >= 0.8) {
      const ts = Math.max(11.5, Math.min(15, 9 + s * 3));
      g.font = `${ts}px ${KAI}`;
      for (const t of this.trails) {
        if (this.focusTrail ? this.focusTrail !== t.id : t.length < SHORT) continue;
        const k = Math.floor(t.pts.length * (t.id === 'summit' ? 0.3 : 0.5)), a = t.pts[Math.max(0, k - 2)], b = t.pts[Math.min(t.pts.length - 1, k + 2)], m = t.pts[k];
        let ang = Math.atan2(b[2] - a[2], b[0] - a[0]);
        if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
        const x = this.sx(m[0]) + Math.sin(ang) * (ts * 0.95), y = this.sy(m[2]) - Math.cos(ang) * (ts * 0.95);
        const w = g.measureText(t.name).width + ts * 0.4 * (t.name.length - 1), hw = (Math.abs(Math.cos(ang)) * w + Math.abs(Math.sin(ang)) * ts) / 2 + 2, hh = (Math.abs(Math.sin(ang)) * w + Math.abs(Math.cos(ang)) * ts) / 2 + 2;
        const box: Box = [x - hw, y - hh, x + hw, y + hh];
        if (x < 0 || y < 0 || x > cw || y > ch || !free(box)) continue;
        boxes.push(box);
        g.save(); g.translate(x, y); g.rotate(ang);
        this.spaced(g, t.name, 0, 0, ts * 0.4, t.color, 3.5);
        g.restore();
      }
    }

    // place names beside their icons, wherever there is room
    const ls = this.opts.mobile ? 11.5 + Math.min(1, Math.max(0, s - 0.4) * 2) : 12.5 + Math.min(1.5, Math.max(0, s - 0.6) * 2);
    g.font = `${ls}px ${KAI}`;
    const labels: [string, number, number, CanvasTextAlign][] = [];
    for (const p of placed.slice().sort((a, b) => Number(b.site === this.selected) - Number(a.site === this.selected) || want(a.site.id) - want(b.site.id))) {
      if (!p.label) continue;
      const pick = p.site === this.selected || p.site === this.hover;
      // the region name already says it
      if (!pick && shownZones.some((zn) => Math.hypot(zn.x - p.site.x, zn.z - p.site.z) < 60 && zn.name.includes(p.site.name))) continue;
      const w = g.measureText(p.site.name).width, r = p.r;
      const spots: [number, number, CanvasTextAlign][] = [[p.x, p.y + r + ls * 0.72, 'center'], [p.x + r + 4, p.y, 'left'], [p.x - r - 4, p.y, 'right'], [p.x, p.y - r - ls * 0.66, 'center']];
      for (const [x, y, align] of spots) {
        const x0 = align === 'center' ? x - w / 2 : align === 'left' ? x : x - w;
        const box: Box = [x0 - 2, y - ls * 0.55, x0 + w + 2, y + ls * 0.55];
        if ((!free(box) || y < ls + 12 || y > ch - ls - 12) && !pick) continue;
        boxes.push(box);
        labels.push([p.site.name, x, y, align]);
        break;
      }
    }
    for (const [name, x, y, align] of labels) { g.textAlign = align; this.text(g, name, x, y, INK, 3.5); }
    g.textAlign = 'center';

    // icons, least important first so the important ones end up on top
    for (let k = placed.length - 1; k >= 0; k--) this.badge(g, placed[k]);

    this.updateScale();
    this.titleSub.textContent = this.progressText();
  }

  private text(g: CanvasRenderingContext2D, t: string, x: number, y: number, color: string, halo: number): void {
    g.lineJoin = 'round'; g.strokeStyle = HALO; g.lineWidth = halo;
    g.strokeText(t, x, y);
    g.fillStyle = color; g.fillText(t, x, y);
  }

  private spacedWidth(g: CanvasRenderingContext2D, t: string, gap: number): number {
    let w = 0; for (const c of t) w += g.measureText(c).width + gap;
    return w - gap;
  }

  /** Centred text with extra space between the characters, the way names are lettered on a chart. */
  private spaced(g: CanvasRenderingContext2D, t: string, x: number, y: number, gap: number, color: string, halo: number): void {
    const chars = [...t], widths = chars.map((c) => g.measureText(c).width);
    let cx = x - (widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1)) / 2;
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = HALO; g.lineWidth = halo;
    const xs = widths.map((w) => { const at = cx; cx += w + gap; return at; });
    chars.forEach((c, k) => g.strokeText(c, xs[k], y));
    g.fillStyle = color;
    chars.forEach((c, k) => g.fillText(c, xs[k], y));
    g.textAlign = 'center';
  }

  private badge(g: CanvasRenderingContext2D, p: Placed, known = false): void {
    const { site, x, y, r } = p, def = KINDS[site.kind], seen = known || this.seen.has(site.id) || site.kind === 'chestOpen';
    const pick = site === this.selected;
    if (p.dot) {
      g.beginPath(); g.arc(x, y, r, 0, 6.283);
      g.fillStyle = seen ? def.color : '#fbf4e0'; g.fill();
      g.lineWidth = 1.4; g.strokeStyle = seen ? '#fbf4e0' : def.color; g.stroke();
      g.lineWidth = 0.8; g.strokeStyle = 'rgba(67, 41, 26, 0.7)'; g.beginPath(); g.arc(x, y, r + 1, 0, 6.283); g.stroke();
      return;
    }
    g.save();
    g.shadowColor = 'rgba(50, 30, 12, 0.35)'; g.shadowBlur = 5; g.shadowOffsetY = 1.5;
    g.beginPath(); g.arc(x, y, r, 0, 6.283);
    g.fillStyle = seen ? def.color : '#fbf4e0'; g.fill();
    g.restore();
    g.lineWidth = pick ? 2.6 : 1.5; g.strokeStyle = pick ? CORAL : INK;
    if (site.kind === 'chest') g.setLineDash([3.2, 2.6]);
    g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke();
    g.setLineDash([]);
    const fg = seen ? '#fff8e6' : def.color;
    if (site.kind === 'chest') {
      g.font = `${r * 1.5}px ${BRUSH}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = fg; g.fillText('?', x, y + r * 0.06);
      return;
    }
    const k = (r * 1.24) / 24;
    g.save(); g.translate(x - 12 * k, y - 12 * k); g.scale(k, k);
    if (def.line) { g.strokeStyle = fg; g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(glyph(site.kind)); }
    else { g.fillStyle = fg; g.fill(glyph(site.kind), 'evenodd'); }
    g.restore();
  }

  /** The chart is painted: a board that asked for it earlier may ask again. */
  get painted(): boolean { return this.painter.ready; }

  /**
   * The whole island for a board that stands in the world: the chart, the trails, and the places worth a walk with their
   * names, large enough to be read from a few steps away. `here`: where the board stands.
   */
  paintBoard(cv: HTMLCanvasElement, here: { x: number; z: number }): void {
    const g = cv.getContext('2d')!, W = cv.width, H = cv.height, k = W / 1536;
    const s = W / 1290, x0 = -8 - W / s / 2, z0 = -18 - H / s / 2;       // the island with a margin of sea
    const X = (x: number) => (x - x0) * s, Y = (z: number) => (z - z0) * s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = `rgb(${PAPER.join(',')})`; g.fillRect(0, 0, W, H);
    if (this.painter.ready) g.drawImage(this.painter.canvas, X(REGION.x0), Y(REGION.z0), REGION.w * s, REGION.h * s);
    g.save(); g.scale(s, s); g.translate(-x0, -z0); this.drawTrails(g, s / (1.9 * k), true); g.restore();
    g.textBaseline = 'middle'; g.textAlign = 'center';
    const r = 17 * k, ls = 32 * k, boxes: Box[] = [];
    const free = (b: Box) => b[0] > 6 && b[1] > 6 && b[2] < W - 6 && b[3] < H - 6 && !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    // the pin with 你在这里 comes first: nothing may cover it
    const px = X(here.x), py = Y(here.z);
    g.font = `${40 * k}px ${KAI}`;
    const pw = g.measureText('你在这里').width + 34 * k, top = py + 34 * k;
    boxes.push([px - pw / 2, top - 6 * k, px + pw / 2, top + 58 * k], [px - 18 * k, py - 20 * k, px + 18 * k, py + 40 * k]);
    for (const [name, x, z, size] of [['月牙湾', 150, 392, 62], ['翡翠泻湖', -548, 226, 44], ['长浪滩', 578, -58, 44]] as const) {
      g.font = `${size * k}px ${BRUSH}`; this.text(g, name, X(x), Y(z), '#2f6f8f', 7 * k);
      const w = g.measureText(name).width / 2;
      boxes.push([X(x) - w, Y(z) - size * k * 0.5, X(x) + w, Y(z) + size * k * 0.5]);
    }
    const shown: AtlasSite[] = [];
    for (const id of WANTED) {
      const site = this.sites.find((q) => q.id === id);
      if (!site) continue;
      const x = X(site.x), y = Y(site.z), b: Box = [x - r, y - r, x + r, y + r];
      if (!free(b)) continue;
      g.font = `${ls}px ${KAI}`;
      const w = g.measureText(site.name).width, d = r + 5 * k;
      for (const [cx, cy] of [[x, y + r + ls * 0.62], [x + d + w / 2, y], [x - d - w / 2, y], [x, y - r - ls * 0.62]]) {
        const t: Box = [cx - w / 2 - 3 * k, cy - ls * 0.52, cx + w / 2 + 3 * k, cy + ls * 0.52];
        if (!free(t)) continue;
        boxes.push(b, t); shown.push(site);
        this.text(g, site.name, cx, cy, INK, 7 * k);
        break;
      }
    }
    g.save(); g.scale(k, k);
    for (const site of shown) this.badge(g, { site, x: X(site.x) / k, y: Y(site.z) / k, r: 17, dot: false, label: true }, true);
    g.restore();
    g.fillStyle = '#d8402c'; g.strokeStyle = '#fff6e0'; g.lineWidth = 5 * k;
    g.beginPath(); g.arc(px, py, 15 * k, 0, 6.283); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(px, py + 18 * k); g.lineTo(px - 14 * k, top); g.lineTo(px + 14 * k, top); g.closePath(); g.fill();
    g.beginPath(); g.roundRect(px - pw / 2, top - 2 * k, pw, 54 * k, 12 * k); g.fill(); g.stroke();
    g.font = `${40 * k}px ${KAI}`; g.fillStyle = '#fff6e0'; g.fillText('你在这里', px, top + 26 * k);
    // sun-bleached edges
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.66);
    v.addColorStop(0, 'rgba(120, 78, 30, 0)'); v.addColorStop(1, 'rgba(120, 78, 30, 0.34)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
  }

  private updateScale(): void {
    const s = this.view.s;
    const m = [25, 50, 100, 200, 500].find((v) => v * s >= 64) ?? 500;
    (this.scaleEl.firstElementChild as HTMLElement).style.width = `${m * s}px`;
    this.scaleEl.lastElementChild!.textContent = `${m} 米`;
  }

  private progressText(): string {
    const total = this.sites.length, seen = this.sites.filter((s) => this.seen.has(s.id)).length;
    return `已到访 ${seen} / ${total} 处` + (this.chestCount[1] ? ` · 宝箱 ${this.chestCount[0]} / ${this.chestCount[1]}` : '');
  }

  // ------------------------------------------------------------------ drawing: what moves
  private drawLive(): void {
    const g = this.lg, { cw, ch, dpr } = this, p = this.player, t = this.clock;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    const px = this.sx(p.x), py = this.sy(p.z);

    if (this.goal) {
      const gx = this.sx(this.goal.x), gy = this.sy(this.goal.z);
      g.lineCap = 'round';
      if (this.walkPath) {               // small dots wander along the way
        const s = this.view.s;
        g.save(); g.translate(cw / 2 - this.view.x * s, ch / 2 - this.view.z * s); g.scale(s, s);
        g.strokeStyle = '#fffaf0'; g.lineWidth = 2 / s; g.setLineDash([0.01, 9 / s]); g.lineDashOffset = -t * 14 / s;
        g.stroke(this.walkPath); g.restore();
      } else {
        g.strokeStyle = CORAL; g.lineWidth = 2.2; g.setLineDash([2, 7]); g.lineDashOffset = -t * 14;
        g.beginPath(); g.moveTo(px, py); g.lineTo(gx, gy); g.stroke();
      }
      g.strokeStyle = CORAL;
      g.setLineDash([]);
      const pulse = (t * 0.9) % 1;
      g.globalAlpha = 1 - pulse; g.lineWidth = 2.5;
      g.beginPath(); g.arc(gx, gy, 16 + pulse * 14, 0, 6.283); g.stroke();
      g.globalAlpha = 1;
    }
    if (this.selected) {
      const x = this.sx(this.selected.x), y = this.sy(this.selected.z), r = 17 + Math.sin(t * 4) * 1.5;
      g.strokeStyle = 'rgba(240, 112, 90, 0.85)'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, r, 0, 6.283); g.stroke();
    }

    // which way the camera looks: a soft fan
    const look = -p.camYaw - Math.PI / 2;
    const fan = g.createRadialGradient(px, py, 4, px, py, 62);
    fan.addColorStop(0, 'rgba(240, 112, 90, 0.42)'); fan.addColorStop(1, 'rgba(240, 112, 90, 0)');
    g.fillStyle = fan;
    g.beginPath(); g.moveTo(px, py); g.arc(px, py, 62, look - 0.5, look + 0.5); g.closePath(); g.fill();
    const pulse = (t * 0.7) % 1;
    g.strokeStyle = `rgba(240, 112, 90, ${0.7 * (1 - pulse)})`; g.lineWidth = 2;
    g.beginPath(); g.arc(px, py, 10 + pulse * 20, 0, 6.283); g.stroke();
    this.arrow(g, px, py, p.yaw, 1);
  }

  private arrow(g: CanvasRenderingContext2D, x: number, y: number, yaw: number, k: number): void {
    g.save();
    g.translate(x, y); g.rotate(Math.PI - yaw); g.scale(k, k);
    g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath();
    g.shadowColor = 'rgba(40, 20, 10, 0.4)'; g.shadowBlur = 5;
    g.fillStyle = '#ff5a4d'; g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.lineJoin = 'round';
    g.stroke(); g.shadowColor = 'transparent'; g.fill();
    g.restore();
  }

  // ------------------------------------------------------------------ the card and the legend
  private bearing(x: number, z: number): string {
    const dx = x - this.player.x, dz = z - this.player.z, d = Math.hypot(dx, dz);
    if (d < REACH) return '你就在这里';
    const dir = DIRS[Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8];
    return `在你${dir}方 ${d >= 1000 ? `${(d / 1000).toFixed(1)} 公里` : `${Math.round(d / 5) * 5} 米`}`;
  }

  private fillCard(): void {
    const s = this.selected, el = this.cardEl;
    el.classList.toggle('show', !!s);
    this.root.classList.toggle('picked', !!s);
    if (!s) return;
    const zone = this.assets.meta.zoneNames[this.world.zoneAt(s.x, s.z)] ?? '';
    const chest = s.kind === 'chest' || s.kind === 'chestOpen', seen = this.seen.has(s.id);
    const state = chest ? (s.kind === 'chest' ? '还没打开' : '已打开') : seen ? '已到访' : '还没去过';
    const h = Math.round(this.world.heightAt(s.x, s.z));
    el.innerHTML = `
      <div class="ac-head">
        <span class="ac-badge">${svgBadge(s.kind, seen || s.kind === 'chestOpen')}</span>
        <div class="ac-names"><div class="ac-name"></div><div class="ac-kind"></div></div>
        <button type="button" class="ac-x" data-act="x" aria-label="关闭">✕</button>
      </div>
      <div class="ac-blurb"></div>
      <div class="ac-meta"><span class="ac-state${seen || s.kind === 'chestOpen' ? ' yes' : ''}">${state}</span><span>海拔 ${Math.max(0, h)} 米</span><span class="ac-dist"></span></div>
      <button type="button" class="ac-go${this.goal?.id === s.id ? ' on' : ''}" data-act="go">${this.goal?.id === s.id ? '取消目的地' : '设为目的地'}</button>`;
    el.querySelector('.ac-name')!.textContent = s.name;
    el.querySelector('.ac-kind')!.textContent = [KINDS[s.kind].label, zone !== s.name && zone !== '大海' ? zone : ''].filter(Boolean).join(' · ');
    const blurb = el.querySelector<HTMLElement>('.ac-blurb')!;
    blurb.textContent = s.blurb ?? ''; blurb.style.display = s.blurb ? '' : 'none';
    this.cardDistance(true);
  }

  private lastDist = '';
  private cardDistance(force = false): void {
    if (!this.selected) return;
    const way = this.goal?.id === this.selected.id ? this.walk : null, t = way ? `沿路走 ${way.length >= 1000 ? `${(way.length / 1000).toFixed(1)} 公里` : `${Math.round(way.length / 10) * 10} 米`}` : this.bearing(this.selected.x, this.selected.z);
    if (t === this.lastDist && !force) return;
    this.lastDist = t;
    const el = this.cardEl.querySelector('.ac-dist');
    if (el) el.textContent = t;
  }

  private fillLegend(force = false): void {
    const all = this.allSites();
    const kinds = (Object.keys(KINDS) as SiteKind[]).filter((k) => all.some((s) => s.kind === k));
    const key = kinds.join() + this.focusTrail + this.unfolded;
    if (key === this.legendBuilt && !force) return;
    this.legendBuilt = key;
    const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} 公里` : `${Math.round(m / 10) * 10} 米`);
    this.legendEl.innerHTML = `
      <div class="al-h">地点<small>点开看名字 · 实心 = 去过了</small></div>
      <div class="al-kinds">${kinds.map((k) => { const list = all.filter((q) => q.kind === k); return `<button type="button" data-kind="${k}" class="${this.unfolded === k ? 'on' : ''}">${svgBadge(k)}<span>${KINDS[k].label}</span><small>${list.length}</small></button>${this.unfolded === k ? `<div class="al-list">${list.sort((p, q) => want(p.id) - want(q.id)).map((q) => `<button type="button" data-site="${q.id}">${q.name}</button>`).join('')}</div>` : ''}`; }).join('')}</div>
      <div class="al-h">路线<small>点一下看全程</small></div>
      <div class="al-trails">${this.trails.filter((t) => t.length >= SHORT).sort((p, q) => Number(q.id === 'main') - Number(p.id === 'main') || q.length - p.length).map((t) => `<button type="button" data-trail="${t.id}" class="${this.focusTrail === t.id ? 'on' : ''}"><i style="--c:${t.color}"></i><span>${t.name}</span><small>${km(t.length)}</small></button>`).join('')}</div>
      ${this.ladders.length ? '<div class="al-note"><svg viewBox="0 0 14 22" aria-hidden="true"><rect x="1" y="1" width="12" height="20" fill="#fbf4e0" stroke="#43291a" stroke-width="1.2"/><path d="M4.500 3v16M9.500 3v16M4.500 6.500h5M4.500 11h5M4.500 15.500h5" stroke="#8a5a2b" stroke-width="1.400" fill="none"/></svg><span>登顶步道上的梯子</span></div>' : ''}
      ${this.caveLines.length ? `<div class="al-note"><svg class="wide" viewBox="0 0 30 22" aria-hidden="true"><path d="M2 15c6-9 12 3 17-3s6-5 9-5" stroke="rgba(250,243,222,.9)" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M2 15c6-9 12 3 17-3s6-5 9-5" stroke="${CAVE_INK[2]}" stroke-width="2.2" stroke-dasharray="0.01 4.4" stroke-linecap="round" fill="none"/></svg><span>回声洞的地下通道（放大可见）</span></div>` : ''}
      <div class="al-h">地形</div>
      <div class="al-land">
        <div><i class="contour"></i><span>等高线，每 20 米一条</span></div>
        <div><i class="river"></i><span>溪流 · 水潭</span></div>
        <div><i class="steep"></i><span>陡崖，要攀爬才能上</span></div>
        <div><i class="wood"></i><span>雨林</span><i class="palm"></i><span>椰林</span><i class="sand"></i><span>沙滩</span></div>
      </div>`;
  }

  // ------------------------------------------------------------------ minimap
  /**
   * Draws the round HUD minimap in the same style: the chart around the player, trails, nearby places and the
   * destination. Falls back to the baked overview image until the chart is painted.
   */
  drawMini(g: CanvasRenderingContext2D, W: number, x: number, z: number, yaw: number): void {
    const span = 300, s = W / span;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.painter.ready) {
      g.fillStyle = `rgb(${PAPER.join(',')})`; g.fillRect(0, 0, W, W);
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.painter.canvas, (REGION.x0 - x) * s + W / 2, (REGION.z0 - z) * s + W / 2, REGION.w * s, REGION.h * s);
    } else {
      const im = this.assets.mapImage, world = this.assets.meta.size;
      g.fillStyle = '#165f9f'; g.fillRect(0, 0, W, W);
      g.drawImage(im, ((x - span / 2 + world / 2) / world) * im.width, ((z - span / 2 + world / 2) / world) * im.height, (span / world) * im.width, (span / world) * im.height, 0, 0, W, W);
    }
    g.save();
    g.translate(W / 2 - x * s, W / 2 - z * s); g.scale(s, s);
    if (this.caveOnMini) this.drawCave(g, s / 1.6, true);
    this.drawTrails(g, s / 1.6, true);
    g.restore();
    const R = W / 2;
    for (const site of this.allSites()) {
      const dx = (site.x - x) * s, dy = (site.z - z) * s;
      if (Math.hypot(dx, dy) > R - 8 || site.rank > 2) continue;
      const def = KINDS[site.kind], seen = this.seen.has(site.id);
      g.beginPath(); g.arc(R + dx, R + dy, 7, 0, 6.283);
      g.fillStyle = seen ? def.color : '#fbf4e0'; g.fill();
      g.lineWidth = 2.4; g.strokeStyle = seen ? '#fbf4e0' : def.color; g.stroke();
    }
    if (this.goal) {
      let dx = (this.goal.x - x) * s, dy = (this.goal.z - z) * s;
      const d = Math.hypot(dx, dy), lim = R - 16;
      if (d > lim) { dx *= lim / d; dy *= lim / d; }
      g.fillStyle = CORAL; g.strokeStyle = '#fff'; g.lineWidth = 3;
      g.beginPath(); g.arc(R + dx, R + dy, 9, 0, 6.283); g.stroke(); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(R + dx, R + dy, 3.2, 0, 6.283); g.fill();
    }
    this.arrow(g, R, R, yaw, 1.15);
  }
}
