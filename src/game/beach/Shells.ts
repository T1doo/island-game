import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { StaticBatch, type BatchItem } from '../../render/StaticBatch';
import { dressMaterial } from '../../world/dressMaterials';
import type { Strand } from '../../world/Strand';
import { smooth, type PlayCtx } from '../play/kit';
import type { BeachToy, Near } from './kit';

/** What the tide leaves: its name, and what one sees with it in the hand. */
const KINDS: Record<string, [name: string, look: string]> = {
  shellFan: ['扇贝', '一道一道的棱，像把小扇子'],
  shellFanB: ['紫扇贝', '淡紫和白，一圈就是它长的一岁'],
  shellBowl: ['蛤蜊壳', '里面滑得像瓷碗'],
  shellWhelk: ['大海螺', '贴在耳边听听'],
  shellAuger: ['锥螺', '细细尖尖，转了十几圈'],
  shellMoon: ['玉螺', '圆鼓鼓的，中间一只小眼睛'],
  shellTurban: ['蝾螺', '裹得像一条头巾'],
  shellCone: ['芋螺', '花纹像有人写的字'],
  shellCowrie: ['宝贝', '亮得像打过蜡，从前的人拿它当钱用'],
  sandDollar: ['沙钱', '背上天生一朵五瓣的花'],
  urchinCase: ['海胆壳', '刺都掉光了，像一盏小灯笼'],
  coralBit: ['珊瑚枝', '被海浪磨得雪白'],
  starOrange: ['橙海星', '它还活着，脚尖在你手心里慢慢动'],
  starRed: ['红海星', '它还活着，一只角翘了起来'],
  starBlue: ['蓝海星', '少见的蓝色，摸着有点粗'],
};
/** The twelve kinds that have a box on the collector's table, from its left front corner. */
const BOXED = ['shellFan', 'shellFanB', 'shellBowl', 'coralBit', 'shellAuger', 'shellMoon', 'shellTurban', 'shellCone', 'shellCowrie', 'sandDollar', 'urchinCase', 'shellWhelk'];
const HEAP = 3;                               // so many of one kind lie in a box
const live = (kind: string): boolean => kind.startsWith('star');
const count = (kind: string): string => `shell.${kind}`;

const DOWN = 1.75, GRAB = 1.05;              // seconds on one knee, and when the fingers close
const KNEEL = -0.55;                          // first person: the kneeling clip leans forward and would bring the eyes too close
const NEARBY = [0.62, 0.06] as const;         // how far before one, and to the right, it lies then
const EAR = [2.1, 7.2] as const;              // a whelk is held to the ear meanwhile
const LONG = 26;                              // then it goes into the pocket by itself
const AWAY = 60, AGAIN = 240;                 // the sea brings new ones when nobody is near
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), F = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const Q = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4();

/**
 * Picking up what lies on the tide line: down on one knee, up again with it on the open palm, a look at it from all
 * sides. Shells go into the pocket and turn up on the collector's table; starfish are alive and are laid back.
 */
export class Shells implements BeachToy {
  private i = -1;
  private kind = '';
  private t = 0;
  private stage: 'none' | 'stoop' | 'look' | 'away' | 'return' = 'none';
  private yaw = 0;
  private from = new THREE.Vector3();
  private at = new THREE.Vector3();
  private lift = new THREE.Vector3();
  private stood = new THREE.Vector3();
  private seen = new THREE.Vector3();
  private models = new Map<string, THREE.Group>();
  private gone: { i: number; at: number }[] = [];
  private time = 0;
  private told = false;
  private swells = 0;
  /** how near the camera comes for a look, 0 to 1 */
  close = 0;
  private box: StaticBatch | null = null;

  constructor(private ctx: PlayCtx, private strand: Strand, private table: { x: number; y: number; z: number; yaw: number } | undefined) { this.lay(); }

  private get found(): number { return BOXED.filter((k) => this.ctx.store.get(count(k)) > 0).length; }

  // ---------------------------------------------------------------- the table
  /** Every find that could lie in the boxes, in one batch; what has not been found yet is hidden. */
  private lay(): void {
    const s = this.table;
    if (!s) return;
    const items: BatchItem[] = [], stand = new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y, s.z), new THREE.Quaternion().setFromAxisAngle(UP, s.yaw), new THREE.Vector3(1, 1, 1));
    let mat: ReturnType<typeof dressMaterial> | null = null;
    BOXED.forEach((kind, n) => {
      const part = this.ctx.models.parts(kind)[0];
      if (!part) return;
      mat ??= dressMaterial(part, this.ctx.models.textures);
      const g = part.lods[0];
      if (!g.boundingBox) g.computeBoundingBox();
      const b = g.boundingBox!, wide = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), size = Math.min(1, 0.1 / wide);
      for (let k = 0; k < HEAP; k++) {
        const a = n * 2.4 + k * 2.1, x = -0.525 + 0.35 * (n % 4) + (k - 1) * 0.105, z = 0.2 - 0.2 * Math.floor(n / 4) + (k === 1 ? -0.022 : 0.018);
        items.push({ geometry: g, matrix: stand.clone().multiply(M.compose(A.set(x, 0.666, z), Q.setFromAxisAngle(UP, a), B.setScalar(size * (k === 1 ? 1 : 0.82)))), far: 26, shade: 0 });
      }
    });
    if (!mat) return;
    this.box = new StaticBatch(items, (mat as ReturnType<typeof dressMaterial>).mat, false, ['position', 'normal', 'color', 'uv']);
    this.box.receiveShadow = true;
    this.ctx.group.add(this.box);
    this.fill();
  }
  private fill(): void { BOXED.forEach((kind, n) => { const have = this.ctx.store.get(count(kind)); for (let k = 0; k < HEAP; k++) this.box?.hide(n * HEAP + k, have <= [1, 0, 2][k]); }); }

  private read(): void {
    const s = this.table!, have = this.found, missing = BOXED.filter((k) => !this.ctx.store.get(count(k))).map((k) => KINDS[k][0]);
    this.ctx.audio.playAt('clack', s.x, s.y + 0.7, s.z, 0.3, 2, 14, 1.3);
    this.ctx.notify(have === 0 ? '十二个空格子。沿着涨潮线走走，捡到的贝壳会摆在这里' : missing.length ? `已经有 ${have} 种，还差：${missing.slice(0, 5).join('、')}${missing.length > 5 ? '……' : ''}` : '十二种都齐了，一格也不空');
  }

  // ---------------------------------------------------------------- picking up
  near(player: Player): Near | null {
    if (this.stage !== 'none') return null;
    const p = player.pos, s = this.table;
    if (s) {
      const x = s.x + Math.sin(s.yaw) * 0.6, z = s.z + Math.cos(s.yaw) * 0.6, d = Math.hypot(p.x - x, p.z - z);
      if (d < 0.9 && Math.abs(p.y - s.y) < 1) return { d, text: `看看贝壳桌 · ${this.found} / ${BOXED.length}`, at: { x: s.x + Math.sin(s.yaw) * 0.3, y: s.y + 0.74, z: s.z + Math.cos(s.yaw) * 0.3 }, act: () => this.read() };
    }
    const i = this.strand.near(p.x, p.z, 1.1, this.lifted);
    if (i < 0) return null;
    const f = this.strand.finds[i];
    if (Math.abs(f.y - p.y) > 0.6) return null;
    return { d: 0.35 + 1.4 * Math.hypot(f.x - p.x, f.z - p.z), text: `捡起${KINDS[f.kind]?.[0] ?? '贝壳'}`, act: () => this.stoop(player, i) };
  }
  private lifted = (i: number): boolean => this.gone.some((g) => g.i === i);

  private stoop(player: Player, i: number): void {
    const f = this.strand.finds[i], a = Math.atan2(player.pos.x - f.x, player.pos.z - f.z), sa = Math.sin(a), ca = Math.cos(a);
    // before the right knee, within reach of the arm
    player.startPose('kneel', { x: f.x + sa * NEARBY[0] - ca * NEARBY[1], z: f.z + ca * NEARBY[0] + sa * NEARBY[1], yaw: a + Math.PI, duration: DOWN });
    if (player.state !== 'pose') return;
    this.i = i; this.kind = f.kind; this.t = 0; this.stage = 'stoop'; this.yaw = a + Math.PI; this.told = false; this.swells = 0;
    this.from.set(f.x, f.y, f.z); this.at.copy(this.from); this.seen.copy(this.from); this.stood.copy(player.pos);
    this.down(player);
  }

  /** The hand goes down to the sand in front of the knees, and the back with it; what is in the hand goes with `at`. */
  private down(player: Player): void {
    const eyes = player.character.headless, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), what = this.stage;
    player.touch.start({ seconds: DOWN - 0.1, bow: eyes ? 0.45 : 1.0, back: KNEEL, eyes: this.seen, R: (_t, h) => {
      if (this.stage !== what) return false;
      h.weight = this.t < 0.3 && what === 'stoop' ? 0 : 1;
      h.at.copy(this.at).addScaledVector(UP, 0.045); h.into.set(fx * 0.35, -1, fz * 0.35).normalize(); h.fingers.set(fx, -0.25, fz);
      h.curl = what === 'stoop' ? 0.2 + 0.4 * smooth(GRAB - 0.2, GRAB, this.t) : 0.6 - 0.45 * smooth(GRAB - 0.1, GRAB + 0.1, this.t);
      return;
    } });
  }

  private get model(): THREE.Group {
    let g = this.models.get(this.kind);
    if (!g) { g = this.ctx.models.spawn(this.kind); g.visible = false; this.models.set(this.kind, g); this.ctx.group.add(g); }
    return g;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (this.stage === 'stoop') { hint(''); return; }
    if (this.stage !== 'look') return;
    offer(live(this.kind) ? '放回沙滩' : '收进口袋', () => this.end());
    if (this.kind === 'shellWhelk' && this.t > EAR[0] && this.t < EAR[1]) hint('海螺里有海的声音');
  }

  private end(): void {
    if (this.stage !== 'look') return;
    const p = this.ctx.player;
    this.t = 0;
    if (live(this.kind)) {
      if (p.state === 'ground' && Math.hypot(p.pos.x - this.stood.x, p.pos.z - this.stood.z) < 0.5) p.startPose('kneel', { x: this.stood.x, z: this.stood.z, yaw: this.yaw, duration: DOWN });
      if (!p.posing) { this.lose(); this.done(); return; }           // walked on with it: it is let go of
      this.stage = 'return'; this.lift.copy(this.at);
      if (p.gaze === this.seen) p.gaze = null;
      this.down(p);
      return;
    }
    this.stage = 'away';
    const had = this.ctx.store.get(count(this.kind)), all = this.found, boxed = BOXED.includes(this.kind);
    this.ctx.store.add(count(this.kind));
    if (boxed) this.fill();
    if (had || !boxed) return;
    this.ctx.notify(all + 1 === BOXED.length ? '十二种贝壳都找齐了，去沙滩上的贝壳桌看看' : `贝壳桌多了一种：${KINDS[this.kind][0]} · ${all + 1} / ${BOXED.length}`);
    this.ctx.synth.ding(this.at.x, this.at.y, this.at.z, 1.2 + 0.05 * all, 0.4);
  }

  update(dt: number, time: number): void {
    this.time = time;
    if (this.gone.length) this.tide();
    const looking = this.stage === 'look';
    this.close += ((looking ? 1 : 0) - this.close) * (1 - Math.exp(-dt * 3.2));
    if (this.close < 0.004) this.close = 0;
    if (this.stage !== 'none') this.hold(dt);
  }

  /** What was taken comes back with the water, once the player is far off. */
  private tide(): void {
    const p = this.ctx.player.pos, g = this.gone[0], f = this.strand.finds[g.i];
    if (this.time - g.at < AGAIN || Math.hypot(p.x - f.x, p.z - f.z) < AWAY) { if (this.gone.length > 1) this.gone.push(this.gone.shift()!); return; }
    this.gone.shift(); this.strand.take(g.i, false);
  }

  private done(): void {
    const p = this.ctx.player;
    this.model.visible = false; this.stage = 'none';
    if (p.gaze === this.seen) p.gaze = null;
  }

  private hold(dt: number): void {
    const p = this.ctx.player, ch = p.character, head = ch.bone('Head');
    if (!head) { this.done(); return; }
    this.t += dt;
    const g = this.model, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;       // to the front, and to the right hand
    const free = p.state === 'ground' || p.state === 'pose';
    // somebody who swims, falls or is carried off has let go of it
    if (!free) { if (this.stage === 'stoop') { if (this.t > GRAB) this.lose(); } else if (this.stage !== 'away') this.lose(); this.done(); return; }
    if (this.stage === 'stoop') {
      if (this.t > GRAB && !g.visible) {
        this.strand.take(this.i); this.gone.push({ i: this.i, at: this.time });
        g.visible = true; g.scale.setScalar(this.size());
        this.ctx.audio.playAt('pebbles', this.from.x, this.from.y, this.from.z, 0.25, 2, 12, 1.5);
      }
      this.at.copy(this.from); this.at.y += 0.24 * smooth(GRAB + 0.05, DOWN, this.t);
      if (g.visible) this.pose(g, 0, 0);
      if (this.t >= DOWN || (this.t > GRAB && p.state === 'ground')) { this.stage = 'look'; this.t = 0; this.lift.copy(this.at); this.stood.copy(p.pos); p.gaze = this.seen; this.ctx.face(this.yaw, 0.16, 2.35); }
      return;
    }
    if (this.stage === 'return') {                                      // back where it lay
      this.at.lerpVectors(this.lift, this.from, smooth(0.15, GRAB - 0.05, this.t));
      if (g.visible) this.pose(g, 0, 0);
      this.seen.copy(this.at);
      if (this.t > GRAB && g.visible) { this.lose(); g.visible = false; }
      if (this.t > DOWN) this.done();
      return;
    }
    head.getWorldPosition(C);
    // where it is looked at: on the palm in front of the chin; the whelk goes to the ear and comes back
    const ear = this.kind === 'shellWhelk' && this.stage === 'look' ? smooth(EAR[0], EAR[0] + 0.8, this.t) * (1 - smooth(EAR[1] - 0.8, EAR[1], this.t)) : 0;
    B.set(C.x + fx * 0.36, C.y - 0.045, C.z + fz * 0.36);
    const up = this.stage === 'look' ? smooth(0, 0.75, this.t) : 1;
    if (this.stage === 'look') this.at.lerpVectors(this.lift, B, up);
    if (ear > 0) this.at.lerp(A.set(C.x + rx * 0.125 + fx * 0.02, C.y + 0.045, C.z + rz * 0.125 + fz * 0.02), ear);
    let w = 1;
    if (this.stage === 'away') {                                        // down to the pocket at the hip
      const k = smooth(0, 0.45, this.t);
      this.at.lerpVectors(B, A.set(p.pos.x + rx * 0.2 + fx * 0.06, p.pos.y + 0.52 * ch.height, p.pos.z + rz * 0.2 + fz * 0.06), k);
      w = 1 - smooth(0.5, 0.75, this.t);
      if (this.t > 0.42 && g.visible) { g.visible = false; this.ctx.audio.playAt('pop', this.at.x, this.at.y, this.at.z, 0.25, 2, 10, 0.8); }
      if (this.t > 0.75) { this.done(); return; }
    } else {
      if (!this.told && this.t > 0.7) { this.told = true; const k = KINDS[this.kind]; this.ctx.notify(`${k[0]} · ${k[1]}`); }
      if (ear > 0.6 && this.swells < 3 && this.t > EAR[0] + 0.5 + this.swells * 1.5) { this.ctx.synth.shellSea(C.x, C.y, C.z, this.swells); this.swells++; }
      if (Math.hypot(p.pos.x - this.stood.x, p.pos.z - this.stood.z) > 0.45 || this.t > LONG || p.posing) { this.end(); return; }
    }
    // the open hand carries it, palm up; at the ear the hand is closed round it
    const turn = this.stage === 'look' ? Math.sin(Math.max(0, this.t - 0.9) * 0.9) * 1.9 * (1 - ear) : 0, tip = this.stage === 'look' ? 0.5 * Math.sin(Math.max(0, this.t - 0.9) * 0.63) * (1 - ear) : 0;
    this.pose(g, turn, tip + ear * 1.2);
    if (g.visible || w < 1) {
      A.set(rx, 0.1, rz); F.set(fx, 0.12 + ear * 0.9, fz).normalize();
      if (ear > 0) A.lerp(B.set(-fx, 0.2, -fz), ear).normalize();
      ch.reach('R', C.copy(this.at).addScaledVector(UP, -0.02), { stick: A, knuckles: F, palm: true, weight: w });
      ch.fingers('R', 0.28 + 0.2 * ear, w);
    }
    this.seen.copy(this.at);
  }

  private lose(): void { if (this.i >= 0 && live(this.kind)) { this.strand.take(this.i, false); this.gone = this.gone.filter((q) => q.i !== this.i); } }
  private size(): number { return this.strand.finds[this.i].scale; }
  private pose(g: THREE.Group, turn: number, tip: number): void {
    g.position.copy(this.at); g.quaternion.setFromEuler(E.set(tip, this.yaw + 0.5 + turn, tip * 0.5, 'YXZ'));
  }
}
