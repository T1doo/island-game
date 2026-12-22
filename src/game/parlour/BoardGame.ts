import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Input } from '../../core/Input';
import { loadKit, type Villa } from '../../villa/Villa';
import { Board, SIZE } from '../play/fiveInRow';
import { blob } from './balls';
import { QUEEN } from './chess/chess';
import { from, promoted, to, type Move, type Position, type Side } from './chess/position';
import { Thinker, position } from './chess/think';
import { ParlourGame, tinted, type ParlourCtx } from './common';
import { SEAT, STOOL, stools, type Moment, type Rival, type Stool } from './rival';

export type BoardKind = 'xiangqi' | 'chess' | 'gomoku';

/** The boards as tools/villa/games_items.py draws them (BOARDS there): files, ranks, distance of the lines, half the width with its frame. */
const FORM: Record<BoardKind, { files: number; ranks: number; step: number; edge: number; shade: number; tall: number }> = {
  xiangqi: { files: 9, ranks: 10, step: 0.056, edge: 0.25, shade: 0.034, tall: 0.0152 },
  chess: { files: 8, ranks: 8, step: 0.058, edge: 0.262, shade: 0.032, tall: 0.05 },
  gomoku: { files: SIZE, ranks: SIZE, step: 0.034, edge: 0.258, shade: 0.02, tall: 0.008 },
};
const TOP = 0.762, TABLE = 0.7605, BOWL = 0.325;
const NAMES: Record<BoardKind, [string, string]> = { xiangqi: ['红', '黑'], chess: ['白', '黑'], gomoku: ['黑', '白'] };
const TITLE: Record<BoardKind, string> = { xiangqi: '中国象棋', chess: '国际象棋', gomoku: '五子棋' };
/** how many levels the other side has */
const LEVELS: Record<BoardKind, number> = { xiangqi: 4, chess: 4, gomoku: 3 };

const V = new THREE.Vector3(), W = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
const Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), RAY = new THREE.Raycaster(), P2 = new THREE.Vector2();
const clamp = THREE.MathUtils.clamp, ease = (k: number): number => k * k * (3 - 2 * k);

/** A piece: where it stands (`cell`, or -1 once it is taken) and where it is on its way there. */
interface Man {
  i: number; side: Side; kind: number; cell: number; tray: number;
  at: THREE.Vector3; yaw: number;
  path: { from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number; t: number; time: number; arc: number; wait: number; hand: boolean; /** carried by the islander at this end of the table */ by: number } | null;
}

let ringMap: THREE.DataTexture | null = null, dotMap: THREE.DataTexture | null = null;
function mark(n: number, size: number, color: number, opacity: number, ring: boolean): THREE.InstancedMesh {
  const draw = (f: (r: number) => number): THREE.DataTexture => {
    const s = 64, d = new Uint8Array(s * s * 4);
    for (let i = 0; i < s * s; i++) { const r = Math.hypot((i % s + 0.5) / s * 2 - 1, (Math.floor(i / s) + 0.5) / s * 2 - 1); d.fill(255, i * 4, i * 4 + 3); d[i * 4 + 3] = 255 * clamp(f(r), 0, 1); }
    const t = new THREE.DataTexture(d, s, s); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };
  ringMap ??= draw((r) => Math.min((r - 0.74) * 14, (0.96 - r) * 14));
  dotMap ??= draw((r) => (0.9 - r) * 5);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, map: ring ? ringMap : dotMap, transparent: true, opacity, depthWrite: false }), n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.renderOrder = 2; m.count = 0;
  return m;
}

/**
 * Chinese chess, chess and five in a row at a table, against the computer (furniture `xiangqi_table`, `xiangqi_stone`,
 * `chess_table`, `gomoku_table`). The player sits on the nearer stool with their own pieces before them, looks down on the
 * board, and takes each piece in hand: once to pick it up, once to set it down. The other side's pieces move by themselves.
 * Opposite sits one of the islanders where there is one to ask (rival.ts), and moves them by hand; two of them also play each other.
 * Every game starts from the first position; whoever wins in a row meets an opponent that thinks further ahead.
 */
export class BoardGame extends ParlourGame {
  readonly ride = 'board';
  readonly leave = '起身离开棋盘';
  private form: (typeof FORM)[BoardKind];
  private pos: Position | null;
  private five = new Board();
  private men: Man[] = [];
  private shapes: number[];
  private batch: THREE.BatchedMesh; private shades: THREE.InstancedMesh;
  private dots: THREE.InstancedMesh; private last: THREE.InstancedMesh; private aim: THREE.InstancedMesh; private alarm: THREE.InstancedMesh;
  /** which end of the table the player sits at (+1: the item's front), and the side they play */
  private seat: 1 | -1 = 1; private me: Side = 0;
  /** the board turned round, so that the player's pieces lie before them */
  private flip = 1;
  /** where the player points, in metres on the board: to their right, and away from them */
  private aimAt = new THREE.Vector2(); private cursor = 0;
  private repeat = 0;
  private held: Man | null = null; private targets: Move[] = [];
  private wait = 0; private asked = false; private answer: Move | null | undefined;
  private over = false; private undone = 0; private line: number[] | null = null;
  private thinker = new Thinker();
  private time = 0; private grip = 0; private hand = new THREE.Vector3(); private dirty = true;
  private taps: (() => void) | null = null; private finger = -1;
  /** who sits opposite the player, how long since they were asked, and how long the player has been thinking */
  private rival: Rival | null = null; private since = 0; private idle = 0;
  /** 1: the picture is on the other player's face, not on the board; and for how much longer it should be */
  private lift = 0; private meet = 0; private met = false;
  private readonly places: [Stool, Stool];
  /** two islanders at this table by themselves, front and back */
  private pair: [Rival, Rival] | null = null; private look = 0; private pause = 0;
  private arms = [1, -1].map((end) => ({ end, grip: 0, at: new THREE.Vector3() }));

  static async make(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }, kind: BoardKind): Promise<BoardGame> {
    const kit = await loadKit('games_kit'), names = kind === 'gomoku' ? ['go_a', 'go_b'] : ['a', 'b'].flatMap((t) => Array.from({ length: kind === 'chess' ? 6 : 7 }, (_, k) => `${kind === 'chess' ? 'chess' : 'xq'}_${k + 1}${t}`));
    const white = villa.spec('white')!.color;
    const shapes = names.map((n) => mergeGeometries((kit.get(n) ?? []).map((p) => tinted(p.geometry, villa.spec(p.material)?.color ?? [1, 1, 1], white)), false));
    return new BoardGame(c, villa, item, kind, shapes);
  }

  private constructor(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }, private kind: BoardKind, shapes: THREE.BufferGeometry[]) {
    super(c, villa, item);
    const step = (this.form = FORM[kind]).step;
    this.dots = mark(40, step * 0.42, 0x3fae7a, 0.85, false); this.last = mark(5, step * 1.06, 0xf0a63c, 0.9, true);
    this.aim = mark(1, step * 1.16, 0xffffff, 0.95, true); this.alarm = mark(1, step * 1.2, 0xe5402f, 0.95, true);
    this.pos = kind === 'gomoku' ? null : position(kind);
    const max = kind === 'gomoku' ? SIZE * SIZE : 32, sum = (f: (g: THREE.BufferGeometry) => number) => shapes.reduce((n, g) => n + f(g), 0);
    this.batch = new THREE.BatchedMesh(max, sum((g) => g.getAttribute('position').count), sum((g) => g.index?.count ?? 0), villa.material('white', 'kit'));
    this.batch.receiveShadow = true; this.batch.sortObjects = false; this.batch.perObjectFrustumCulled = false; this.batch.frustumCulled = false;
    this.shapes = shapes.map((g) => { const id = this.batch.addGeometry(g); g.dispose(); return id; });
    this.shades = blob(max, this.form.shade); this.shades.count = 0;
    for (let i = 0; i < max; i++) { this.batch.addInstance(this.shapes[0]); this.batch.setVisibleAt(i, false); }
    this.group.add(this.batch, this.shades, this.dots, this.last, this.aim, this.alarm);
    this.places = stools(this.centre, this.yaw);
    this.tidy();
  }

  // ------------------------------------------------------------------ where things lie
  private get now(): Side { return this.pos ? this.pos.turn : (this.five.moves.length % 2) as Side; }
  private get mine(): boolean { return this.active && !this.over && this.now === this.me && !this.moving; }
  private get moving(): boolean { return this.men.some((m) => m.path); }
  private get level(): number { return Math.min(LEVELS[this.kind] - 1, this.c.store.get(`${this.kind}.streak`)); }

  /** The middle of a cell, on the board. */
  private spot(c: number, out: THREE.Vector3): THREE.Vector3 {
    const { files, ranks, step } = this.form, x = (c % files - (files - 1) / 2) * step, z = ((ranks - 1) / 2 - Math.floor(c / files)) * step;
    return out.set(x * this.flip, TOP, z * this.flip);
  }
  /** Taken pieces stand in two rows on the table, at the right hand of whoever took them. */
  private tray(m: Man, out: THREE.Vector3): THREE.Vector3 {
    const s = m.side === this.me ? -this.seat : this.seat, row = m.tray % 8, col = Math.floor(m.tray / 8);
    return out.set(s * (0.303 + col * 0.048 + (this.kind === 'chess' ? 0.006 : 0)), TABLE, s * (0.175 - row * 0.05));
  }
  /** Which way a piece is turned: horses face the other side, and everybody can read the characters who sits there. */
  private facing(m: Man): number {
    const own = (m.side === this.me ? this.seat : -this.seat) > 0 ? 0 : Math.PI, wobble = Math.sin(m.i * 12.9 + m.cell * 7.3) * 0.07;
    if (this.kind === 'chess') return own + Math.PI + wobble;
    return (this.active ? (this.seat > 0 ? 0 : Math.PI) : own) + wobble;
  }
  /** The cell nearest to a point of the board (item space), or -1 when it is off the board. */
  private cellAt(x: number, z: number, slack = 0.8): number {
    const { files, ranks, step } = this.form, f = x * this.flip / step + (files - 1) / 2, r = (ranks - 1) / 2 - z * this.flip / step, i = Math.round(f), j = Math.round(r);
    if (f < -slack || r < -slack || f > files - 1 + slack || r > ranks - 1 + slack) return -1;
    return clamp(j, 0, ranks - 1) * files + clamp(i, 0, files - 1);
  }
  private point(c: number): void { this.spot(c, V); this.aimAt.set(V.x * this.seat, -V.z * this.seat); this.cursor = c; }
  private follow(): void {
    const { files, ranks, step } = this.form, a = this.aimAt;
    a.set(clamp(a.x, -(files - 1) / 2 * step, (files - 1) / 2 * step), clamp(a.y, -(ranks - 1) / 2 * step, (ranks - 1) / 2 * step));
    this.cursor = this.cellAt(a.x * this.seat, -a.y * this.seat);
  }

  // ------------------------------------------------------------------ the men
  private code(c: number): number { const v = this.pos ? this.pos.cells[c] : this.five.cells[c]; return this.pos ? v : v === 1 ? 1 : v === 2 ? -1 : 0; }
  private dress(m: Man): void {
    this.batch.setGeometryIdAt(m.i, this.shapes[this.kind === 'gomoku' ? m.side : (this.kind === 'chess' ? 6 : 7) * m.side + m.kind - 1]);
    this.batch.setVisibleAt(m.i, true);
  }

  /** After any change of the position: who stands where. Men that need not move stay; `now`: no walking, they are simply there. */
  private settle(now = false): void {
    const n = this.form.files * this.form.ranks, free: Man[] = [], open: number[] = [], stands = new Map<number, Man>();
    for (const m of this.men) { if (m.cell >= 0 && this.code(m.cell) === (m.side ? -m.kind : m.kind) && !stands.has(m.cell)) stands.set(m.cell, m); else free.push(m); }
    for (let c = 0; c < n; c++) if (this.code(c) && !stands.has(c)) open.push(c);
    for (const c of open) {
      const v = this.code(c), side: Side = v < 0 ? 1 : 0, kind = Math.abs(v);
      this.spot(c, V);
      // the nearest of its kind that has no place; otherwise one that is somebody else now (a pawn that became a queen, and back)
      const score = (m: Man) => (m.kind === kind ? 0 : 100) + (m.cell < 0 ? 1 : 0) + m.at.distanceTo(V);
      let m = free.filter((q) => q.side === side).sort((a, b) => score(a) - score(b))[0];
      if (m) free.splice(free.indexOf(m), 1);
      else { m = { i: this.men.length, side, kind, cell: c, tray: -1, at: new THREE.Vector3(side ? BOWL : -BOWL, TABLE + 0.05, 0), yaw: 0, path: null }; this.men.push(m); }
      m.kind = kind; m.cell = c; m.tray = -1;
      this.dress(m);
    }
    for (const m of free) {
      if (this.kind === 'gomoku') { m.cell = -1; continue; }
      if (m.cell >= 0 || m.tray < 0) { m.cell = -1; const used = this.men.filter((q) => q !== m && q.side === m.side && q.tray >= 0).map((q) => q.tray); m.tray = 0; while (used.includes(m.tray)) m.tray++; }
    }
    if (this.kind === 'gomoku' && free.length) {                                       // stones taken back go into their bowl again
      for (const m of free) this.batch.setVisibleAt(m.i, false);
      this.men = this.men.filter((m) => !free.includes(m));
      this.men.forEach((m, i) => { m.i = i; this.dress(m); });
      for (let i = this.men.length; i < this.men.length + free.length; i++) this.batch.setVisibleAt(i, false);
    }
    for (const m of this.men) {
      if (m.cell >= 0) this.spot(m.cell, V); else this.tray(m, V);
      const yaw = this.facing(m);
      if (now) { m.at.copy(V); m.yaw = yaw; m.path = null; }
      else if (m.at.distanceTo(V) > 1e-4 || Math.abs(m.yaw - yaw) > 1e-3) this.send(m, V, yaw, { time: 0.34 + m.at.distanceTo(V) * 0.5, arc: m.cell < 0 ? 0.1 : 0.045 });
    }
    this.dirty = true;
  }

  private send(m: Man, at: THREE.Vector3, yaw: number, o: { time: number; arc: number; wait?: number; hand?: boolean; by?: number }): void {
    m.path = { from: m.at.clone(), to: at.clone(), yaw0: m.yaw, yaw1: yaw, t: 0, time: o.time, arc: o.arc, wait: o.wait ?? 0, hand: !!o.hand, by: o.by ?? 0 };
  }

  // ------------------------------------------------------------------ playing
  offer(at: THREE.Vector3): string | null {
    const p = this.local(at, V);
    if (Math.abs(p.y) > 0.6 || Math.hypot(p.x, Math.abs(p.z) - STOOL) > 0.75) return null;
    if (this.places.every((s) => this.c.rivals.taken(s))) return null;
    return `下一盘${TITLE[this.kind]}`;
  }

  begin(): void {
    const p = this.c.player, h = p.character.height;
    this.seat = this.local(p.pos, V).z >= 0 ? 1 : -1;
    if (this.c.rivals.taken(this.place(this.seat))) this.seat = this.seat > 0 ? -1 : 1;
    this.unwatch();
    this.rival = this.c.rivals.rival(this.villa.site.id, this.place(-this.seat)); this.since = 0; this.met = false; this.meet = this.rival ? 60 : 0; this.lift = 0;
    this.world(0, SEAT - 0.285 * h, this.seat * (STOOL - 0.2 * h), V);              // as Player.sitOn, but held until the player gets up
    p.startPose('chairTable', { x: V.x, z: V.z, y: V.y, yaw: this.yaw + (this.seat > 0 ? Math.PI : 0), lock: true });
    this.grip = 0; this.listen();
    this.fresh(0);
  }

  private place(end: number): Stool { return this.places[end > 0 ? 0 : 1]; }
  private get other(): string { return this.rival?.name ?? '对手'; }

  private fresh(me: Side): void {
    this.me = me; this.over = false; this.undone = 0; this.line = null; this.held = null; this.targets = [];
    this.reset();
    this.wait = 0.9;
    this.point(this.pos ? this.home() : 7 * SIZE + 7);
    this.c.hud.say(`你执${NAMES[this.kind][me]}`, me ? `${this.other}先走` : '你先走');
    this.score();
  }

  /** Somewhere to begin: the middle of the second row. */
  private home(): number { const { files, ranks } = this.form, r = this.kind === 'chess' ? 1 : 3; return (this.me ? ranks - 1 - r : r) * files + 4; }

  private reset(): void {
    this.thinker.drop(); this.asked = false; this.answer = undefined;
    this.flip = this.me ? -this.seat : this.seat;
    this.pos?.reset(); this.five.clear();
    this.men.forEach((m) => { m.cell = -1; });
    this.settle(true);
  }

  /** Laid out as before the first move, the first side at the front of the table. */
  tidy(): void { this.me = 0; this.seat = 1; this.held = null; this.line = null; this.over = false; this.reset(); this.marks(); this.draw(); }

  start(): void { super.start(); if (this.active && this.c.player.state !== 'pose') { this.active = false; this.hush(); } }
  stop(): void { this.hush(); this.rival?.leave(); this.rival = null; this.held = null; this.targets = []; super.stop(); this.marks(); }
  private hush(): void { this.thinker.stop(); this.taps?.(); this.taps = null; this.finger = -1; }

  private score(): void {
    const n = this.pos ? this.pos.past.length : this.five.moves.length, [a, b] = NAMES[this.kind], me = this.me;
    this.c.hud.score(`你 <b>${me ? b : a}</b>`, n ? `第 ${Math.floor(n / 2) + 1} 手` : TITLE[this.kind], `<b>${me ? a : b}</b> ${this.other}`, this.over ? -1 : this.now === me ? 0 : 1);
  }

  /** The big button, the click, the space bar. */
  private press(): void {
    if (this.over) { this.fresh((1 - this.me) as Side); return; }
    if (!this.mine) return;
    const c = this.cursor;
    if (!this.pos) { if (this.five.free(c)) this.lay(c, true); return; }
    const own = this.men.find((m) => m.cell === c && m.side === this.me), h = this.held;
    if (h) {
      if (c === h.cell) { this.lower(); return; }
      const go = this.targets.filter((m) => to(m) === c);
      if (go.length) { this.play(go.find((m) => promoted(m) === QUEEN) ?? go[0], true); return; }
      if (!own) { this.click(c, 0.6, 0.3); return; }
      this.lower();
    }
    if (!own) return;
    this.targets = this.pos.legal().filter((m) => from(m) === c);
    if (!this.targets.length) { this.c.notify(this.pos.checked(this.me) ? '正被将军，先解将' : '这个棋子现在走不动'); return; }
    this.held = own; own.path = null;
    this.click(c, 1.2, 0.35);
    this.marks();
  }

  /** The piece in hand goes back to where it stood. */
  private lower(): void {
    const h = this.held;
    if (!h) return;
    this.held = null; this.targets = [];
    this.send(h, this.spot(h.cell, V), this.facing(h), { time: 0.16, arc: 0.01, hand: true });
    this.marks();
  }

  private play(m: Move, hand: boolean): void {
    const p = this.pos!, a = from(m), b = to(m), man = this.held ?? this.men.find((q) => q.cell === a)!;
    this.held = null; this.targets = [];
    p.play(m);
    const hit = this.men.find((q) => q !== man && q.cell === b);
    man.cell = b;
    if (hit) hit.cell = -1;
    this.settle();
    const by = hand ? 0 : this.by(1 - p.turn);
    if (man.path) Object.assign(man.path, hand ? { time: 0.2, arc: 0.012, hand: true } : { time: 0.55 + man.at.distanceTo(man.path.to) * 0.6, arc: 0.07, by, wait: by ? 0.42 : 0 });
    for (const q of this.men) if (q.path && q !== man) q.path.wait = hand ? 0.05 : by ? 0.75 : 0.3;
    this.after(!!hit);
  }

  private lay(c: number, hand: boolean): void {
    const side = this.now;
    this.five.play(c, side ? 2 : 1);
    this.settle();
    const man = this.men.find((m) => m.cell === c)!;
    if (man.path) Object.assign(man.path, hand ? { time: 0.42, arc: 0.06, hand: true } : { time: 0.75, arc: 0.1, by: this.by(side), wait: this.by(side) ? 0.42 : 0 });
    this.after(false);
  }

  /** Which islander moves this side's pieces: the end of the table where they sit, 0 when nobody does. */
  private by(side: number): number {
    const end = side === this.me ? this.seat : -this.seat, who = this.pair ? this.pair[end > 0 ? 0 : 1] : end === -this.seat ? this.rival : null;
    return who?.there ? end : 0;
  }
  /** The other player says something about it. */
  private word(what: Moment): void { const w = this.rival?.there ? this.rival.say(what) : null; if (w) this.c.hud.word(this.other, w.text, w.seconds); }

  /** A move was made; `took`: and a piece with it. */
  private after(took: boolean): void {
    this.asked = false; this.answer = undefined; this.wait = 0.6 + Math.random() * 0.6; this.idle = 0;
    const p = this.pos;
    if (this.pair) { this.passed(); this.marks(); return; }
    const mine = this.now !== this.me;                                                  // the player has just moved
    if (p && !p.end()) { if (p.checked(p.turn)) this.word(mine ? 'checked' : 'check'); else if (took && Math.random() < 0.7) this.word(mine ? 'lost' : 'take'); }
    if (p) {
      const e = p.end();
      if (e) this.finish(e.winner, e.why);
      else if (p.checked(p.turn)) this.c.hud.say('将军！', p.turn === this.me ? '你的王正受攻击' : '', p.turn === this.me ? '#ffb3a0' : '#ffe08a');
    } else {
      const five = this.five.five(this.five.moves[this.five.moves.length - 1]);
      if (five) { this.line = five; this.finish((1 - this.now) as Side, '五子连珠'); } else if (this.five.full) this.finish(-1, '棋盘下满了，和棋');
    }
    this.score(); this.marks();
  }

  private finish(winner: Side | -1, why: string): void {
    const { hud, store, sound } = this.c, k = this.kind;
    this.over = true;
    if (this.rival) { this.word(winner < 0 ? 'draw' : winner === this.me ? 'lose' : 'win'); this.meet = -2.2; }
    if (winner < 0) { hud.say('和棋', why.replace(/，?和棋$/, '')); return; }
    if (winner === this.me) {
      const n = store.add(`${k}.win`), row = this.undone ? store.get(`${k}.streak`) : store.add(`${k}.streak`);
      hud.say(`${why}，你赢了！`, row > 1 ? `连赢 ${row} 局 · 一共赢过 ${n} 局` : '下一局对手会更认真', '#ffe08a');
      this.world(0, 1.1, 0, V); [1, 1.26, 1.5, 2].forEach((q, i) => sound.ding(V.x, V.y, V.z, q, 0.8 - i * 0.1));
    } else { store.set(`${k}.streak`, Math.max(0, Math.min(LEVELS[k] - 1, store.get(`${k}.streak`)) - 1)); hud.say(`${this.other}赢了`, `${why} · 再来一局？`); }
  }

  /** May the player take back their last move and the answer to it? */
  get undoable(): boolean { return this.mine && (this.pos ? this.pos.past.length : this.five.moves.length) >= 2; }
  private undo(): void {
    if (this.held) this.lower();
    if (!this.undoable) return;
    for (let i = 0; i < 2; i++) if (this.pos) this.pos.undo(); else this.five.undo();
    this.undone++;
    this.settle(); this.score(); this.marks();
    this.click(this.cursor, 0.9, 0.4);
    this.word('undo');
  }

  private think(dt: number): void {
    if (this.over || this.now === this.me || this.moving) return;
    if (this.rival && !this.rival.there && this.since < 16) return;                       // on the way
    this.wait -= dt;
    if (!this.pos) { if (this.wait <= 0) this.lay(this.five.choose(this.now ? 2 : 1, this.level), false); return; }
    if (!this.asked) { this.asked = true; this.thinker.ask(this.kind as 'chess' | 'xiangqi', this.pos.past, this.level, (m) => { this.answer = m; }); }
    if (this.wait <= 0 && this.answer !== undefined) { const m = this.answer; this.answer = undefined; if (m !== null) this.play(m, false); }
  }

  // ------------------------------------------------------------------ steering
  private steer(dt: number, input: Input): void {
    if (input.hit('Space') || input.hit('Enter') || (input.locked && input.hit('Mouse0'))) this.press();
    if (input.hit('KeyR')) this.undo();
    const kx = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, ky = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY;
    if (Math.hypot(kx, ky) > 0.35) {
      this.repeat -= dt;
      if (this.repeat <= 0) {
        this.repeat = this.repeat < -0.5 ? 0.28 : 0.12;
        this.point(this.cursor);
        this.aimAt.x += (Math.abs(kx) > 0.35 ? Math.sign(kx) : 0) * this.form.step; this.aimAt.y += (Math.abs(ky) > 0.35 ? Math.sign(ky) : 0) * this.form.step;
        this.follow();
      }
    } else this.repeat = -1;
    if (this.finger < 0 && (input.lookX || input.lookY)) { this.aimAt.x += input.lookX * 0.0011; this.aimAt.y -= input.lookY * 0.0011; this.follow(); }
  }

  /** A finger or a free mouse points at the board itself; caught before the joystick or the look control gets it. */
  private listen(): void {
    this.taps?.();
    const under = (e: PointerEvent): number => {
      RAY.setFromCamera(P2.set(e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2), this.c.camera);
      const { origin: o, direction: d } = RAY.ray, y = this.world(0, TOP + (this.kind === 'chess' ? 0.012 : 0.006), 0, V).y, k = (y - o.y) / d.y;
      if (!(k > 0)) return -1;
      this.local(V.copy(d).multiplyScalar(k).add(o), W);
      const c = this.cellAt(W.x, W.z);
      if (c >= 0) { this.aimAt.set(W.x * this.seat, -W.z * this.seat); this.follow(); }
      return c;
    };
    const free = (e: PointerEvent) => this.active && !document.pointerLockElement && e.target instanceof HTMLCanvasElement;
    const down = (e: PointerEvent) => {
      if (!free(e)) return;
      const was = this.cursor, c = under(e);
      if (c < 0) return;
      e.stopPropagation();
      this.finger = e.pointerId;
      if (e.pointerType === 'mouse' || this.pos || c === was) this.press();
    };
    const move = (e: PointerEvent) => {
      if (!free(e) || (e.pointerType !== 'mouse' && e.pointerId !== this.finger)) return;
      under(e);
      if (e.pointerId === this.finger) e.stopPropagation();
    };
    const up = (e: PointerEvent) => { if (e.pointerId === this.finger) this.finger = -1; };
    window.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    this.taps = () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
  }

  // ------------------------------------------------------------------ every frame
  update(dt: number, input: Input | null): void {
    this.time += dt;
    if (input) this.steer(dt, input);
    if (!this.active) return;
    this.company(dt);
    this.think(dt);
    this.walk(dt);
    this.arm(dt);
    if (this.rival) this.reach(this.arms[this.seat > 0 ? 1 : 0], this.rival, dt);
    this.marks();
    this.draw();
    const s = this.seat, o = this.shot;
    this.world(0, TOP + 0.7, s * 0.4, o.at); this.world(0, TOP, s * 0.094, o.to);        // the prompt at the foot of the screen lies below the board
    if (this.lift > 0 && this.rival) {                                                    // up to the face of whoever sits there
      const k = ease(this.lift);
      o.at.lerp(this.world(0, TOP + 0.5, s * 0.6, V), k); this.rival.head(W).y += 0.05; o.to.lerp(W, k);                                      // the announcements stand above the head
    }
    o.fov = window.innerHeight < 500 ? 56 : 50; o.near = 0.05;                          // a phone's buttons and strips take more of the picture
  }

  /** The other player comes, sits down and says hello; now and then they have a word to say. */
  private company(dt: number): void {
    const r = this.rival;
    this.since += dt; this.c.hud.tick(dt);
    if (!r) return;
    r.think(this.now !== this.me && !this.over, this.centre);
    if (!this.met && r.there) { this.met = true; const w = r.say('hello'); if (w) this.c.hud.word(r.name, w.text, w.seconds); this.meet = Math.min(3, w?.seconds ?? 0); this.wait = Math.max(this.wait, 2.4); }
    // the picture goes up to them while they come and greet, and again when the game is over
    if (this.meet < 0) { if ((this.meet += dt) >= 0) this.meet = 4.5; } else this.meet = Math.max(0, this.meet - dt);
    const up = this.meet > 0 && (this.over || (this.since < 8 && !this.held));
    this.lift = clamp(this.lift + (up ? dt : -dt) / 0.8, 0, 1);
    if (this.mine && (this.idle += dt) > 45) { this.idle = -60; this.word('slow'); }
  }

  /** The hand of an islander at the piece they are moving. */
  private reach(a: { end: number; grip: number; at: THREE.Vector3 }, who: Rival, dt: number): void {
    const man = this.men.find((m) => m.path?.by === a.end && m.path.wait < 0.42) ?? null, s = a.end;
    a.grip = clamp(a.grip + (man ? dt / 0.36 : -dt / 0.45), 0, 1);
    if (man) a.at.set(man.at.x + s * 0.042, man.at.y + this.form.tall + 0.066, man.at.z + s * 0.062);
    who.hand(this.world(a.at.x, a.at.y, a.at.z, A), this.turn(-s, 0, s * 0.5, B), this.turn(-s * 0.3, -0.75, -s * 0.6, N), this.turn(s, -0.6, s * 0.3, W), ease(a.grip));
  }

  rest(dt: number, near: boolean): void {
    if (near || this.pair) this.watch(dt, near);
    if (near && this.moving) { this.walk(dt); this.draw(); }
  }

  // ------------------------------------------------------------------ two islanders by themselves
  private unwatch(): void { if (!this.pair) return; for (const r of this.pair) { r.think(false, this.centre); r.leave(); } this.pair = null; this.thinker.stop(); }

  /** While two of them sit here they play a game of their own, for whoever comes by; what they leave behind stays on the board. */
  private watch(dt: number, near: boolean): void {
    if ((this.look -= dt) <= 0) {
      this.look = 1;
      const two = near ? this.c.rivals.pair(this.places[0], this.places[1]) : null;
      if (!two) this.unwatch();
      else if (!this.pair) { this.pair = two; this.asked = false; this.answer = undefined; this.pause = 3; if (this.over) this.again(); }
    }
    const two = this.pair;
    if (!two) return;
    this.arms.forEach((a, i) => this.reach(a, two[i], dt));
    if (this.moving) return;
    this.pause -= dt;
    if (this.over) { if (this.pause <= 0) this.again(); return; }
    const who = two[this.now === this.me ? 0 : 1];
    if (!who.there) return;
    if (this.pos && !this.asked) { this.asked = true; this.thinker.ask(this.kind as 'chess' | 'xiangqi', this.pos.past, 1, (m) => { this.answer = m; }); }
    if (this.pause > 0) return;
    if (!this.pos) this.lay(this.five.choose(this.now ? 2 : 1, 1), false);
    else if (this.answer) { const m = this.answer; this.answer = undefined; this.play(m, false); }
  }
  /** After a move of theirs: a word now and then, and the end of the game. */
  private passed(): void {
    const two = this.pair!, next = this.now === this.me ? 0 : 1, e = this.pos?.end(), n = this.pos ? this.pos.past.length : this.five.moves.length;
    const five = this.pos ? null : this.five.five(this.five.moves[n - 1]);
    // the opening goes quickly, after that they take their time
    this.pause = n < 8 ? 2 + Math.random() * 3 : 4 + Math.random() * 9;
    if (e || five || (!this.pos && this.five.full) || n > 160) {
      const winner = e ? (e.winner < 0 ? -1 : e.winner === this.me ? 0 : 1) : five ? 1 - next : -1;
      this.over = true; this.pause = 14;
      if (winner < 0) two[0].say('draw'); else two[winner].say('win');
    } else if (this.pos?.checked(this.pos.turn)) two[1 - next].say('check');
  }
  /** Everything back to its place, one after the other. */
  private again(): void {
    this.over = false; this.line = null; this.thinker.drop(); this.asked = false; this.answer = undefined; this.pause = 5;
    this.pos?.reset(); this.five.clear();
    this.settle();
    this.men.forEach((m, i) => { if (m.path) { m.path.wait = i * 0.07; m.path.time = 0.6; } });
  }

  private walk(dt: number): void {
    for (const m of this.men) {
      const p = m.path;
      if (!p) continue;
      this.dirty = true;
      if (p.wait > 0) { p.wait -= dt; continue; }
      p.t += dt / p.time;
      const k = ease(Math.min(1, p.t));
      m.at.lerpVectors(p.from, p.to, k); m.at.y += Math.sin(Math.min(1, p.t) * Math.PI) * p.arc;
      m.yaw = p.yaw0 + Math.atan2(Math.sin(p.yaw1 - p.yaw0), Math.cos(p.yaw1 - p.yaw0)) * k;
      if (p.t >= 1) { m.path = null; m.at.copy(p.to); this.click(-1, m.cell < 0 ? 0.85 : 1.1, m.cell < 0 ? 0.45 : 0.9, m.at); }
    }
    const h = this.held;
    if (h) {                                                                           // it hangs from the hand and follows where the player points
      V.set(this.aimAt.x * this.seat, TOP + 0.045 + Math.sin(this.time * 2.6) * 0.002, -this.aimAt.y * this.seat);
      h.at.lerp(V, 1 - Math.exp(-dt * 18));
      this.dirty = true;
    }
  }

  private click(c: number, pitch: number, volume: number, at?: THREE.Vector3): void {
    const p = at ? V.copy(at) : this.spot(c, V);
    this.world(p.x, p.y, p.z, W);
    if (this.kind === 'chess') this.c.sound.knock(W.x, W.y, W.z, volume * 3.2, true); else this.c.sound.clack(W.x, W.y, W.z, pitch, volume);
  }

  /** The right hand on the piece it carries; at rest it lies on the edge of the table. */
  private arm(dt: number): void {
    const man = this.held ?? this.men.find((m) => m.path?.hand && m.path.wait <= 0) ?? null, s = this.seat, ch = this.c.player.character;
    this.grip = clamp(this.grip + (man ? dt / 0.16 : -dt / 0.3), 0, 1);
    if (man) { V.set(man.at.x + s * 0.042, man.at.y + this.form.tall + 0.066, man.at.z + s * 0.062); if (this.grip < 0.2) this.hand.copy(V); else this.hand.lerp(V, 1 - Math.exp(-dt * 26)); }
    if (this.grip <= 0) return;
    ch.reach('R', this.world(this.hand.x, this.hand.y, this.hand.z, A), {
      stick: this.turn(-s, 0, s * 0.5, B), knuckles: this.turn(-s * 0.3, -0.75, -s * 0.6, N), bend: this.turn(s, -0.6, s * 0.3, W), weight: ease(this.grip),
    });
    ch.fingers('R', 0.38, this.grip);
  }

  /** Rings and dots: where the piece in hand may go, the last move, a king in danger, and where the player points. */
  private marks(): void {
    const set = (m: THREE.InstancedMesh, cells: number[], y: number, k = 1) => {
      m.count = Math.min(cells.length, m.instanceMatrix.count);
      for (let i = 0; i < m.count; i++) m.setMatrixAt(i, M.compose(this.spot(cells[i], V).setY(TOP + y), Q.identity(), S.setScalar(k)));
      if (m.count) m.instanceMatrix.needsUpdate = true;
      S.setScalar(1);
    };
    const p = this.pos, past = p ? p.past : this.five.moves, l = past[past.length - 1], on = this.active;
    const flat = this.kind === 'xiangqi' ? this.form.tall + 0.0012 : this.kind === 'gomoku' ? this.form.tall + 0.002 : 0.0014;
    // chess pieces hide what lies under them, so rings lie round their feet; on flat pieces they lie on top
    const over = (c: number): number => (this.code(c) && !(this.held && this.held.cell === c) ? flat : 0.0014);
    this.dots.count = 0;
    if (on && this.held) { const list = [...new Set(this.targets.map(to))]; list.forEach((c, i) => this.dots.setMatrixAt(i, M.compose(this.spot(c, V).setY(TOP + over(c) + 0.0003), Q.identity(), S.setScalar(this.code(c) ? (this.kind === 'chess' ? 2.35 : 1.2) : 1)))); S.setScalar(1); this.dots.count = list.length; this.dots.instanceMatrix.needsUpdate = true; }
    if (this.line) set(this.last, this.line.slice(0, 5), flat, 1 + 0.12 * Math.sin(this.time * 5));
    else set(this.last, on && l !== undefined ? (p ? [from(l), to(l)] : [l]) : [], p ? 0.001 : flat);
    const king = on && p && !this.over && p.checked(p.turn) ? this.men.find((m) => m.cell >= 0 && m.side === p.turn && m.kind === (this.kind === 'chess' ? 6 : 1)) : null;
    set(this.alarm, king ? [king.cell] : [], flat + 0.0004, 1 + 0.06 * Math.sin(this.time * 6));
    set(this.aim, this.mine ? [this.cursor] : [], over(this.cursor) + 0.0008);
  }

  private draw(): void {
    if (!this.dirty) return;
    this.dirty = false;
    let n = 0;
    for (const m of this.men) {
      this.batch.setMatrixAt(m.i, M.compose(m.at, Q.setFromAxisAngle(UP, m.yaw), S));
      const base = m.cell < 0 && !m.path ? TABLE : TOP, up = Math.max(0, m.at.y - base), k = 1 + up * 5;
      this.shades.setMatrixAt(n++, M.compose(V.set(m.at.x, base + 0.0008, m.at.z), Q.identity(), S.set(k, 1, k))); S.setScalar(1);
    }
    this.shades.count = n; this.shades.instanceMatrix.needsUpdate = true;
  }

  get button(): string { return this.over ? '再来一局' : !this.pos ? '落子' : this.held ? '放下' : '拿起'; }

  hint(): string {
    if (this.over) return '空格 再下一局';
    if (this.now !== this.me) return this.rival && !this.met ? `${this.other}正走过来…` : `${this.other}在想…`;
    if (!this.pos) return `你执${NAMES.gomoku[this.me]} · 移动鼠标选位置 · 点击落子 · R 悔棋`;
    return this.held ? '移动鼠标选落点 · 点击放下 · 点原处放回' : '移动鼠标选棋子 · 点击拿起 · R 悔棋';
  }
}
