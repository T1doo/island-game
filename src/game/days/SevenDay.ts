import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { takeLampLight } from '../../render/lamps';
import type { Player } from '../../player/Player';
import { restWhenHidden } from '../../render/passes';
import type { PickCard } from '../../ui/PickCard';
import { DAY_BOARD, SEVEN } from '../../world/SevenDays';
import type { Offer } from '../Interact';
import type { Npc } from '../npc/Npc';
import type { Spot } from '../npc/Spots';
import type { PlayCtx, Toy } from '../play/kit';
import type { Sparks } from '../play/Sparks';
import { INFO, kindOf, rhythmDay, WEEK, type DayInfo, type DayKind } from './almanac';
import { BoatRace } from './BoatRace';
import { Bonfire } from './Bonfire';
import { Fair } from './Fair';
import { KiteDay } from './KiteDay';
import { LongTable } from './LongTable';
import type { DayHost, DaySet } from './set';
import { ShadowPlay } from './ShadowPlay';
import { SkyLanterns } from './SkyLanterns';

export interface SevenDayHost { ctx: PlayCtx; day: () => number; touch: boolean; sparks: Sparks; card: PickCard; freeMouse: () => void; takeMouse: () => void; lamp: (id: string, on: boolean) => void }
const V = new THREE.Vector3(), D = new THREE.Vector3(), BIG = 1024;

/**
 * 七日滩: which of the seven days it is, what stands on the sand for it, and the board with the week. The set is changed
 * at five in the morning, or as soon as nobody looks; any day can be called back from the board or the journal, for as long as that day lasts.
 */
export class SevenDay implements Toy {
  readonly sets = new Map<DayKind, DaySet>();
  /** set by the game once the residents are there */
  npcs: { all: readonly Npc[]; nav: { forget(): void } } | null = null;
  /** what stands there now */
  standing: DaySet | null = null;
  /** asked last of all, wherever the player is: what is still in the hand */
  readonly last: Toy = { update: () => {}, offer: (p) => this.standing?.anywhere(p) ?? null };
  private near: Npc[] = []; private count = 0; private told = -1; private wait = 14; private stubborn = 0;
  private cv = document.createElement('canvas'); private tex: THREE.CanvasTexture; private drawn = '';
  private board: THREE.Vector3;

  constructor(private host: SevenDayHost) {
    const { ctx } = host, h: DayHost = { ctx, touch: host.touch, sparks: host.sparks, card: host.card, guests: () => this.near, freeMouse: host.freeMouse, takeMouse: host.takeMouse, lamp: host.lamp };
    for (const s of [new Fair(h), new KiteDay(h), new BoatRace(h), new Bonfire(h), new ShadowPlay(h), new LongTable(h), new SkyLanterns(h)]) { this.sets.set(s.info.id, s); restWhenHidden(s.group); }
    this.board = new THREE.Vector3(DAY_BOARD.x, ctx.world.terrainAt(DAY_BOARD.x, DAY_BOARD.z), DAY_BOARD.z);
    this.cv.width = this.cv.height = BIG;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.sign();
    this.change();
  }

  // ---------------------------------------------------------------- which day it is
  private get rhythm(): number { return rhythmDay(this.host.day(), this.host.ctx.hour()); }
  /** What is on, on the day with this number: what the calendar says, unless the player chose something else for it. */
  kindFor(rhythm: number): DayKind {
    const s = this.host.ctx.store, k = s.get('week.pick') - 1;
    return s.get('week.pickDay', -1e9) === rhythm && WEEK[k] ? WEEK[k].id : kindOf(rhythm);
  }
  get kind(): DayKind { return this.kindFor(this.rhythm); }
  get today(): DayInfo { return INFO.get(this.kind)!; }
  /** Have another day today; it lasts until five in the morning like any other. */
  choose(kind: DayKind): void {
    const s = this.host.ctx.store, info = INFO.get(kind)!;
    s.set('week.pick', WEEK.findIndex((d) => d.id === kind) + 1); s.set('week.pickDay', this.rhythm);
    this.told = this.rhythm;
    if (this.standing?.info.id !== kind) this.change();
    this.host.ctx.notify(info.from > 12 ? `今天就过${info.name}，${info.when}在七日滩开始` : `今天就过${info.name}，七日滩已经摆好了`);
  }

  private change(): void {
    this.standing?.show(false);
    this.standing = this.sets.get(this.kind)!;
    this.standing.show(true); this.stubborn = 0;
    this.npcs?.nav.forget();
    this.face();
  }

  /** every place for the residents, whichever day it belongs to */
  spots(to: Map<string, Spot>): void { for (const s of this.sets.values()) for (const [name, at] of s.spots) to.set(name, at); }

  // ---------------------------------------------------------------- the board
  /** Names, characters and today's line, all in one picture: seven tablets, the plank above and the one below. */
  private sign(): void {
    const { ctx } = this.host, pos: number[] = [], uv: number[] = [], index: number[] = [];
    const quad = (x: number, y: number, z: number, w: number, h: number, px: number, py: number, pw: number, ph: number) => {
      const k = pos.length / 3;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x + a * w / 2, y + b * h / 2, z); uv.push((px + (a > 0 ? pw : 0)) / BIG, 1 - (py + (b > 0 ? 0 : ph)) / BIG); }
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const plaques = ctx.models.spawnMany('dayPlaque', 7), m = new THREE.Matrix4(), g = new THREE.Group();
    for (let k = 0; k < 7; k++) {
      const x = (k - 3) * 0.475; m.makeTranslation(x, 2.335, 0.075); for (const p of plaques) p.setMatrixAt(k, m);
      quad(x, 2.335 - 0.72, 0.075 + 0.0165, 0.375, 0.98, k * 146, 0, 146, 382);
    }
    for (const p of plaques) { p.instanceMatrix.needsUpdate = true; p.computeBoundingSphere(); p.frustumCulled = true; }
    quad(0, 2.71, 0.0285, 3.3, 0.33, 0, 392, 1024, 102); quad(0, 0.86, 0.0325, 3.36, 0.38, 0, 504, 1024, 116);
    // from behind: the name of the place
    const first = pos.length / 3; quad(0, 2.71, -0.0285, 3.3, 0.33, 0, 634, 1024, 102);
    for (let v = first; v < first + 4; v++) pos[v * 3] *= -1;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index); geo.computeVertexNormals();
    const paint = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: this.tex, transparent: true, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2 }));
    takeLampLight(paint.material); paint.receiveShadow = true;
    g.add(...plaques, paint); g.position.copy(this.board); g.rotation.y = DAY_BOARD.yaw; ctx.group.add(g);
    void document.fonts?.load('40px AtlasKai', WEEK.map((d) => d.mark + d.name + d.short).join('') + '岛上的一周今天七日滩').then(() => { this.drawn = ''; this.face(); }, () => {});
  }

  private face(): void {
    const kind = this.standing?.info.id ?? this.kind;
    if (this.drawn === kind) return;
    this.drawn = kind;
    const c = this.cv.getContext('2d')!, KAI = 'AtlasKai, "Kaiti SC", STKaiti, KaiTi, serif';
    c.clearRect(0, 0, BIG, BIG); c.textAlign = 'center'; c.textBaseline = 'middle';
    WEEK.forEach((d, k) => {
      const x = k * 146 + 73, on = d.id === kind;
      c.save(); c.beginPath(); c.roundRect(x - 70, 4, 140, 372, 12);
      c.fillStyle = on ? d.color : 'rgba(247,232,200,0.92)'; c.fill(); c.lineWidth = 5; c.strokeStyle = on ? '#f4d27a' : 'rgba(120,70,36,0.55)'; c.stroke(); c.restore();
      c.beginPath(); c.arc(x, 88, 54, 0, 6.284); c.fillStyle = on ? '#fbeecb' : d.color; c.fill();
      c.fillStyle = on ? d.color : '#fff3d8'; c.font = `700 74px ${KAI}`; c.fillText(d.mark, x, 92);
      c.fillStyle = on ? '#fff3d8' : '#4a2a1a'; const size = d.name.length > 3 ? 46 : 52; c.font = `700 ${size}px ${KAI}`;
      [...d.name].forEach((ch, i) => c.fillText(ch, x, 186 + i * (d.name.length > 3 ? 47 : 60)));
    });
    c.fillStyle = '#f6dca0'; c.font = `700 80px ${KAI}`; [...'岛上的一周'].forEach((ch, i) => c.fillText(ch, 512 + (i - 2) * 140, 446));
    const d = INFO.get(kind)!;
    c.fillStyle = '#fbeecb'; c.font = `700 56px ${KAI}`; c.fillText(`今天${d.name}：${d.short}`, 512, 566, 990);
    c.fillStyle = '#f6dca0'; c.font = `700 84px ${KAI}`; [...'七日滩'].forEach((ch, i) => c.fillText(ch, 512 + (i - 1) * 190, 688));
    this.tex.needsUpdate = true;
  }

  private atBoard(p: THREE.Vector3): boolean { return Math.abs(p.y - this.board.y) < 1.2 && Math.hypot(p.x - this.board.x - Math.sin(DAY_BOARD.yaw) * 1.1, p.z - this.board.z - Math.cos(DAY_BOARD.yaw) * 1.1) < 1.7; }
  private week(): void {
    const now = this.kind;
    this.host.card.open('岛上的一周', '想过哪一天，今天就过哪一天', WEEK.map((d) => ({ icon: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="${d.color}"/><text x="20" y="27" font-size="20" font-weight="700" text-anchor="middle" fill="#fff3d8">${d.mark}</text></svg>`, name: d.name, sub: d.short, off: d.id === now ? '就是今天' : undefined, act: () => this.choose(d.id) })));
  }

  // ---------------------------------------------------------------- as a plaything
  get busy(): boolean { return this.standing?.busy ?? false; }
  /** something lies in the hands, or both are needed */
  get hands(): boolean { return !!this.standing && (this.standing.busy || this.standing.carrying); }
  get open(): boolean { return this.standing?.open ?? false; }
  get button(): string { return this.standing?.busy ? this.standing.button : ''; }

  offer(player: Player): Offer | null {
    if (this.standing?.busy) return null;
    if (this.atBoard(player.pos)) return { text: '看看这一周', act: () => this.week() };
    return this.standing?.offer(player) ?? null;
  }
  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { this.standing?.overlay(offer, hint); }

  update(dt: number, time: number, input: Input | null): void {
    const { ctx } = this.host, p = ctx.player.pos, now = this.standing!, off = Math.hypot(p.x - SEVEN.x, p.z - SEVEN.z);
    // those who are here, the nearest first; looked up a few times a second
    if (this.npcs && --this.count <= 0) {
      this.count = 12;
      this.near = off > 130 ? [] : this.npcs.all.filter((n) => !n.hidden && Math.hypot(n.pos.x - SEVEN.x, (n.pos.z - SEVEN.z) * 1.1) < 25).sort((a, b) => Math.hypot(a.pos.x - p.x, a.pos.z - p.z) - Math.hypot(b.pos.x - p.x, b.pos.z - p.z));
    }
    if (now.info.id !== this.kind && !now.busy) {
      V.set(SEVEN.x, p.y + 1, SEVEN.z).sub(ctx.camera.position).normalize();
      const unseen = V.dot(ctx.camera.getWorldDirection(D)) < 0.1;
      this.stubborn += dt;
      if (off > 55 || (off > 21 && unseen) || (this.stubborn > 150 && !now.carrying)) this.change();
    }
    // once a day, when the morning is there and nothing else is going on: what is on today
    const hour = ctx.hour(), today = this.rhythm;
    if (this.told !== today && hour >= 7 && hour < 20 && (this.wait -= dt) < 0 && ctx.player.state === 'ground') {
      this.told = today; this.wait = 6;
      const d = INFO.get(this.kind)!; ctx.notify(`今天是${d.name}：${d.when}，七日滩上${d.short}`);
    }
    // carried things go on working after the day they belong to has been cleared away
    for (const s of this.sets.values()) if (s === this.standing || s.lingers) s.update(dt, time, input);
  }

  /** Once the residents have moved: hands that hold each other. */
  after(dt: number, time: number): void { this.standing?.after(dt, time); }
}
