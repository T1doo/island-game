import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { seven } from '../../world/SevenDays';
import type { Offer } from '../Interact';
import type { Npc } from '../npc/Npc';
import { smooth } from '../play/kit';
import { INFO } from './almanac';
import { DaySet, type DayHost } from './set';

/** the table as the model has it: its middle lies half a metre up the beach, places every metre from -4 to 4 on both sides */
const MID = -0.5, OUT = 0.95, TOP = 0.752, STOOL = 0.447, STICK = 0.17;
/** what stands down the middle, from one end to the other: where, how high the food is, and its colour between the chopsticks */
const DISHES: { x: number; y: number; name: string; color: number; say: string }[] = [
  { x: -4.2, y: 0.1, name: '水果', color: 0xf0a030, say: '杨桃和芒果，凉凉的' },
  { x: -3.35, y: 0.09, name: '烤鲷鱼', color: 0xf3dcc0, say: '鱼皮脆脆的，一股炭火香' },
  { x: -2.35, y: 0.16, name: '菠萝饭', color: 0xf4dfa0, say: '米饭里都是菠萝的甜味' },
  { x: -1.15, y: 0.1, name: '白灼虾', color: 0xf08a5a, say: '虾是早上刚捞上来的' },
  { x: -0.25, y: 0.17, name: '酸汤鱼', color: 0xf6ead2, say: '酸酸辣辣，喝得额头冒汗' },
  { x: 0.55, y: 0.16, name: '菠萝饭', color: 0xf4dfa0, say: '再来一口，刚好有一颗腰果' },
  { x: 1.35, y: 0.22, name: '蒸包子', color: 0xfbf4e4, say: '一咬开，汤汁差点溅出来' },
  { x: 2.1, y: 0.09, name: '红烧石斑', color: 0xefd6b4, say: '石斑鱼蘸着酱汁，特别下饭' },
  { x: 3.5, y: 0.13, name: '清蒸螃蟹', color: 0xe8693f, say: '蟹黄满满的，不用蘸料就很鲜' },
  { x: 4.3, y: 0.1, name: '烤玉米', color: 0xf3c13c, say: '玉米烤得焦香，粒粒都甜' },
];
type Doing = 'none' | 'eat' | 'toast';
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), MOUTH = new THREE.Vector3(), HAND = new THREE.Vector3(), K = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** 长桌宴: eighteen places at one long table on the sand. Whoever sits down takes bites of what stands in reach, and raises a cup with everybody. */
export class LongTable extends DaySet {
  private cups: { group: THREE.Group; home: THREE.Vector3 }[] = [];
  private stools: { x: number; z: number; yaw: number }[] = [];
  private sticks: THREE.Group; private morsel: THREE.Group;
  /** the player's place, or -1 */
  private place = -1; private doing: Doing = 'none'; private t = 0; private was = 0; private dish = 0; private near: number[] = []; private turn = 0;
  private wait = 25; private table: number;

  constructor(h: DayHost) {
    super(h, INFO.get('table')!);
    const { ctx } = this;
    this.table = this.ground(0, MID);
    this.put('longTable', 0, MID);
    this.solid(0, MID, 0, 0, 0, 4.7, 0.5, 0.75);
    for (let i = 0; i < 18; i++) {
      const s = i < 9 ? 1 : -1, u = (i % 9) - 4, [x, z] = seven(u, MID + s * OUT), yaw = s > 0 ? Math.PI : 0;
      const stool = this.put('feastStool', u, MID + s * OUT, i * 1.7);
      stool.position.y = this.table;
      this.stools.push({ x, z, yaw });
      const cup = ctx.models.spawn('feastCup'), home = new THREE.Vector3(x + s * 0.24, this.table + TOP, z - s * 0.56);
      cup.position.copy(home); this.group.add(cup);
      this.cups.push({ group: cup, home });
      this.spots.set(`seven:table${i}`, { x, z, yaw, seat: this.table + STOOL });
    }
    this.sticks = ctx.models.spawn('dayChopsticks'); this.morsel = ctx.models.spawn('dayMorsel', 0xffffff, true);
    this.sticks.add(this.morsel); this.sticks.visible = false;
    ctx.group.add(this.sticks);
  }

  protected override get lampName(): string { return 'table'; }
  override get busy(): boolean { return this.place >= 0; }
  override get button(): string { return this.place >= 0 ? '举杯' : ''; }
  protected override leave(): void { this.stand(); }

  override offer(player: Player): Offer | null {
    if (this.busy || Math.abs(player.pos.y - this.table) > 1) return null;
    let best = -1, near = 1.15;
    this.stools.forEach((s, i) => { const d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z); if (d < near && !this.taken(s.x, s.z, 0.75)) { near = d; best = i; } });
    return best < 0 ? null : { text: '入座，一起吃', act: () => this.sit(best) };
  }

  override overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.place < 0) return;
    if (this.doing === 'none') offer(`夹一口${DISHES[this.near[this.turn % this.near.length]].name}`, () => this.eat());
    hint(this.h.touch ? '点「举杯」和大家碰杯 · 推摇杆起身' : '空格 举杯 · 按移动键起身');
  }

  private sit(i: number): void {
    const s = this.stools[i], pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    pl.sitOn(s.x, s.z, this.table + STOOL, s.yaw); pl.poseLock = true; pl.poseSwap('chairTable');
    this.place = i; this.doing = 'none'; this.t = 0; this.turn = 0;
    // what the arm reaches from here, the nearest first
    const u = i % 9 - 4;
    this.near = DISHES.map((_, k) => k).sort((a, b) => Math.abs(DISHES[a].x - u) - Math.abs(DISHES[b].x - u)).slice(0, 3);
    pl.character.grip(this.sticks, 'handR'); this.sticks.visible = false;
    this.ctx.face(s.yaw, 0.22, 0.5);
    this.ctx.audio.playAt('creak', s.x, this.table + 0.4, s.z, 0.25, 2, 14, 1.3);
  }
  private stand(): void {
    if (this.place < 0) return;
    const s = this.stools[this.place], c = this.cups[this.place], pl = this.ctx.player;
    c.group.position.copy(c.home); c.group.rotation.set(0, 0, 0);
    this.sticks.visible = false; this.place = -1; this.doing = 'none';
    if (pl.state === 'pose') pl.endPose(s.x - Math.sin(s.yaw) * 0.55, s.z - Math.cos(s.yaw) * 0.55);
  }

  private eat(): void { if (this.doing !== 'none') return; this.dish = this.near[this.turn++ % this.near.length]; this.doing = 'eat'; this.t = 0; this.ctx.models.tint(this.morsel, DISHES[this.dish].color); }
  private toast(): void {
    if (this.doing !== 'none') return;
    this.doing = 'toast'; this.t = 0;
    const p = this.ctx.player.pos;
    let k = 0;
    for (const n of this.h.guests()) if (k < 8 && n.mode === 'stay' && !n.talking && !n.cue && Math.hypot(n.pos.x - p.x, n.pos.z - p.z) < 9) { this.lift(n, 0.25 + 0.12 * k); k++; }
  }
  /** a resident takes a sip as well */
  private raised: { n: Npc; wait: number; left: number }[] = [];
  private lift(n: Npc, wait: number): void { if (!this.raised.some((r) => r.n === n)) this.raised.push({ n, wait, left: 2.9 }); }

  update(dt: number, _time: number, input: Input | null): void {
    if (!this.up) return;
    this.lamps(this.late > 17.4 || this.late < 6);
    // the others drink to each other now and then
    if ((this.wait -= dt) < 0) { this.wait = 26 + Math.random() * 20; const all = this.h.guests().filter((n) => n.mode === 'stay' && !n.talking && !n.cue); if (all.length > 2) all.slice(0, 3).forEach((n, i) => this.lift(n, i * 0.2)); }
    for (let i = this.raised.length - 1; i >= 0; i--) {
      const r = this.raised[i];
      if (r.wait > 0) { if ((r.wait -= dt) <= 0 && r.n.mode === 'stay' && !r.n.talking) r.n.cue = { clip: 'chairSip', hold: ['feastCup'] }; continue; }
      if ((r.left -= dt) <= 0 || r.n.mode !== 'stay') { if (r.n.cue?.clip === 'chairSip') r.n.cue = null; this.raised.splice(i, 1); }
    }
    if (this.place < 0) return;
    const pl = this.ctx.player;
    if (pl.state !== 'pose') { this.stand(); return; }
    if (DaySet.moved(input)) { this.stand(); return; }
    if (input?.hit('Space')) this.toast();
    this.was = this.t; this.t += dt;
    if (this.doing === 'eat') this.bite(); else if (this.doing === 'toast') this.drink();
  }

  /** a moment of what is being done goes by just now */
  private at(moment: number): boolean { return this.was < moment && this.t >= moment; }

  /** The tips of the chopsticks go to the dish, close on a piece and bring it to the mouth. `side`: 1 on the side of the sea, whose right hand is in the east. */
  private bite(): void {
    const ch = this.ctx.player.character, s = this.stools[this.place], d = DISHES[this.dish], t = this.t, side = this.place < 9 ? 1 : -1, [mx, mz] = seven(0, MID);
    ch.mouth(MOUTH);
    this.sticks.visible = true; this.morsel.visible = t > 0.95 && t < 1.92;
    // rest beside the bowl, over the dish, on the food, at the lips
    const rest = A.set(s.x + side * 0.16, this.table + TOP + 0.13, s.z - side * 0.5), food = B.set(THREE.MathUtils.clamp(mx + d.x, s.x - 0.42, s.x + 0.42), this.table + TOP + d.y - 0.02, mz + side * 0.12);
    const home = smooth(1.1, 1.72, t), back = smooth(2.0, 2.6, t);
    D.lerpVectors(rest, food, smooth(0.1, 0.62, t)); D.y += 0.06 * smooth(0.1, 0.62, t) * (1 - smooth(0.62, 0.9, t)) + 0.05 * Math.sin(Math.PI * home);
    D.lerp(MOUTH, home).lerp(rest, back);
    // from the fist to the tips: down and ahead at the table, up and back at the mouth
    K.set(-0.1 * side, -0.55, -0.8 * side).lerp(HAND.set(-0.5 * side, 0.25, 0.55 * side), home * (1 - back)).normalize();
    HAND.copy(D).addScaledVector(K, -STICK);
    ch.reach('R', HAND, { stick: K, knuckles: across(A.set(-0.6 * side, 0.2, -0.5 * side)), weight: smooth(0, 0.25, t) * (1 - smooth(2.45, 2.75, t)) });
    if (this.at(1.8)) { this.ctx.audio.playAt('munch', MOUTH.x, MOUTH.y, MOUTH.z, 0.4, 2, 12); if (this.ctx.store.add('feastBites') % 3 === 1) this.ctx.notify(d.say); }
    if (t > 2.8) { this.doing = 'none'; this.sticks.visible = false; }
  }

  /** The cup from the table, out over the middle, to the lips, and back to where it stood. */
  private drink(): void {
    const ch = this.ctx.player.character, c = this.cups[this.place], s = this.stools[this.place], t = this.t, side = this.place < 9 ? 1 : -1;
    ch.mouth(MOUTH); MOUTH.y -= 0.035; MOUTH.z -= side * 0.035;
    const grab = A.copy(c.home).addScaledVector(UP, 0.04), out = B.set(s.x + side * 0.08, this.table + (ch.headless ? 1.12 : 1.28), s.z - side * 0.72);
    D.copy(grab).lerp(out, smooth(0.4, 1.0, t)).lerp(MOUTH, smooth(1.55, 2.1, t)).lerp(grab, smooth(3.0, 3.6, t));
    // the axis of the cup leans back towards the face
    K.set(0, 1, 0).applyAxisAngle(A.set(1, 0, 0), side * 0.95 * smooth(2.1, 2.5, t) * (1 - smooth(2.75, 3.1, t)));
    ch.reach('R', D, { stick: K, knuckles: across(A.set(-0.75 * side, 0, -0.65 * side)), weight: smooth(0, 0.38, t) * (1 - smooth(3.65, 3.95, t)) });
    if (t > 0.38 && t < 3.62) { ch.hand('R', HAND); c.group.position.copy(HAND).addScaledVector(K, -0.04); c.group.quaternion.setFromUnitVectors(UP, K); }
    else { c.group.position.copy(c.home); c.group.rotation.set(0, 0, 0); }
    if (this.at(1.05)) { this.ctx.synth.ding(HAND.x, HAND.y, HAND.z, 1.4, 0.5); const n = this.ctx.store.add('toasts'); this.ctx.notify(n === 1 ? '干杯！' : ['为今天的海干杯！', '为大家干杯！', '为好天气干杯！'][n % 3]); }
    if (this.at(2.3)) this.ctx.audio.playAt('gulp', MOUTH.x, MOUTH.y, MOUTH.z, 0.5, 2, 12);
    if (t > 4) this.doing = 'none';
  }
}
/** Square to the stick in the fist (`K`). */
const across = (v: THREE.Vector3): THREE.Vector3 => v.addScaledVector(K, -v.dot(K)).normalize();
