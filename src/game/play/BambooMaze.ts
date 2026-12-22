import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { MAZE_AT, MAZE_GATES, MAZE_IN, PANDAS, mazeEdge } from '../../world/Maze';
import type { Block } from '../../world/World';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';
import { PandaTea } from './PandaTea';
import { Walkup } from './walkup';

/** The gong stands west in the court and faces east, to the gates. */
const GONG = { x: MAZE_AT.x - 2, z: MAZE_AT.z, yaw: Math.PI / 2, beam: 2.04 };
const STRIKE = 1.14, END = 2.6, FAR = 170;
/** The way of the mallet: time, grip in the gong's space, which way the head points. It hangs by its cord from a peg, head down. */
const WAY: [number, THREE.Vector3, THREE.Vector3][] = ([
  [0.5, [0.89, 1.275, 0.02], [0, -1, 0]], [0.72, [0.8, 1.2, 0.4], [0.5, -0.1, 0.5]], [0.98, [0.56, 1.24, 0.66], [0.4, 0.62, 0.62]],
  [STRIKE, [0.26, 1.26, 0.436], [-0.65, 0.15, -0.74]], [1.42, [0.46, 1.2, 0.62], [0.05, 0.9, 0.3]], [1.75, [0.8, 1.2, 0.4], [0.5, -0.1, 0.5]], [2.05, [0.89, 1.275, 0.02], [0, -1, 0]],
] as [number, [number, number, number], [number, number, number]][]).map(([t, p, d]) => [t, new THREE.Vector3(...p), new THREE.Vector3(...d).normalize()]);

const P = new THREE.Vector3(), D = new THREE.Vector3(), K = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const clock = (s: number) => { const n = Math.round(s); return n < 60 ? `${n} 秒` : `${Math.floor(n / 60)} 分 ${n % 60} 秒`; };

/**
 * The bamboo maze: the clock starts at the way in, the gong in the middle stops it and opens the gates of the straight
 * way out, which close again once everybody has left. Three stone pandas sit in the dead ends, waiting to be found.
 */
export class BambooMaze implements Toy {
  private group = new THREE.Group();
  private disc: THREE.Group; private mallet: THREE.Group;
  private leaves: { g: THREE.Group; side: number }[] = []; private blocks: Block[] = [];
  /** how far the gates are open and where they are going, 0..1 */
  private open = 0; private want = 0; private away = 0;
  private swing = 0; private speed = 0;
  /** seconds into striking, or -1 */
  private hit = -1; private pat = -1; private panda = -1;
  private y: number; private walk: Walkup;
  /** seconds since the player came in by the way in (-1: not on the clock) */
  private run = -1; private inside = false;

  readonly tea: PandaTea;

  constructor(private ctx: PlayCtx, today: () => number) {
    const y = this.y = ctx.world.terrainAt(MAZE_AT.x, MAZE_AT.z);
    this.disc = ctx.models.spawn('gongDisc'); this.mallet = ctx.models.spawn('gongMallet');
    this.disc.position.set(GONG.x, y + GONG.beam, GONG.z);
    this.group.add(this.disc, this.mallet);
    for (const g of MAZE_GATES) {
      for (const side of [-1, 1]) {
        const leaf = ctx.models.spawn('mazeGate');
        leaf.position.set(g.x, y, g.z + side * 1.08); leaf.scale.x = 0.92;
        this.leaves.push({ g: leaf, side }); this.group.add(leaf);
      }
      this.blocks.push(ctx.world.addBlock({ minX: g.x - 0.17, maxX: g.x + 0.17, minZ: g.z - 1.2, maxZ: g.z + 1.2, y0: y - 1, y1: y + 2.3 }));
    }
    this.tea = new PandaTea(ctx, this.group, today);
    ctx.group.add(this.group);
    this.walk = new Walkup(ctx.player, (x, z, h) => ctx.world.groundAt(x, z, h));
    this.place(WAY[0][1], WAY[0][2]); this.hang();
  }

  get busy(): boolean { return this.hit >= 0 || this.pat >= 0 || this.tea.busy; }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { this.tea.overlay(offer, hint); }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.busy || this.walk.busy || mazeEdge(p.x, p.z) > 0 || Math.abs(p.y - this.y) > 0.6) return null;
    const seat = this.tea.offer(player);
    if (seat) return seat;
    if (Math.hypot(p.x - GONG.x - 0.8, p.z - GONG.z) < 1.5) return { text: '敲铜锣', act: () => this.strike() };
    if (this.tea.party) return null;
    const k = PANDAS.findIndex((e) => Math.hypot(p.x - e.x, p.z - e.z) < 1.35);
    return k >= 0 ? { text: '摸摸石熊猫', act: () => this.greet(k) } : null;
  }

  private strike(): void {
    const pl = this.ctx.player;
    if (pl.state !== 'ground') return;
    this.local(P.set(0.16, 0, 0.82));
    this.walk.start({ x: P.x, z: P.z, yaw: GONG.yaw + Math.PI }, () => { pl.startPose('idle', { yaw: GONG.yaw + Math.PI, lock: true }); this.hit = 0;
      pl.touch.start({
        seconds: 2.3, bow: 0.12, eyes: this.local(new THREE.Vector3(0, 1.28, 0)),
        R: (t, c) => { this.follow(t); c.fist = true; c.curl = 1; c.at.copy(this.mallet.position); c.into.copy(D); c.fingers.set(-0.3, 0, -1).applyAxisAngle(Y, GONG.yaw); },
      });
    });
    this.ctx.face(GONG.yaw + Math.PI);
  }

  private greet(k: number): void {
    const pl = this.ctx.player, e = PANDAS[k];
    if (pl.state !== 'ground') return;
    this.walk.start({ x: e.x + Math.sin(e.yaw) * 0.42, z: e.z + Math.cos(e.yaw) * 0.42, yaw: e.yaw + Math.PI }, () => { pl.startPose('idle', { yaw: e.yaw + Math.PI, lock: true }); this.pat = 0; this.panda = k;
      const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
      pl.touch.start({
        seconds: 2.1,
        R: (t, h) => { const rub = Math.sin(t * 6.5) * 0.07; h.at.set(e.x - s * 0.4 + c * rub, this.y + 1.125 - rub * rub * 2, e.z - c * 0.4 - s * rub); h.into.set(0, -1, 0); h.fingers.set(-s, 0, -c); h.curl = 0.12; },
      });
    });
    this.ctx.face(e.yaw + Math.PI);
  }

  /** A point of the gong's own space in the world. */
  private local(p: THREE.Vector3): THREE.Vector3 {
    const c = Math.cos(GONG.yaw), s = Math.sin(GONG.yaw), x = p.x, z = p.z;
    return p.set(GONG.x + x * c + z * s, this.y + p.y, GONG.z - x * s + z * c);
  }

  private place(grip: THREE.Vector3, head: THREE.Vector3): void {
    this.local(P.copy(grip));
    D.copy(head).applyAxisAngle(Y, GONG.yaw);
    this.mallet.position.copy(P); this.mallet.quaternion.setFromUnitVectors(Y, D);
  }

  private hang(): void {
    this.disc.rotation.set(this.swing, GONG.yaw, 0, 'YXZ');
    for (const l of this.leaves) l.g.rotation.y = l.side * Math.PI / 2 * (1 - this.open);
  }

  update(dt: number): void {
    const cam = this.ctx.camera.position, pl = this.ctx.player, p = pl.pos;
    const far = Math.hypot(cam.x - MAZE_AT.x, cam.z - MAZE_AT.z), seen = far < FAR;
    this.group.visible = seen;
    this.walk.update(dt);
    this.tea.update(dt, far);
    // the clock
    const was = this.inside, edge = mazeEdge(p.x, p.z);
    this.inside = edge < -0.3 && p.y < this.y + 1.2;
    if (this.inside && !was && pl.state === 'ground' && Math.hypot(p.x - MAZE_IN.x, p.z - MAZE_IN.z) < 2) { this.run = 0; this.ctx.notify('进了迷宫，去找中间的铜锣吧'); }
    else if (edge > 3 || p.y > this.y + 2.2) this.run = -1;
    if (this.run >= 0) this.run += dt;
    // the gates stay open until nobody is left inside
    if (this.want && edge > 1.2) { this.away += dt; if (this.away > 6) { this.want = 0; this.creak(); } } else this.away = 0;
    if (this.open !== this.want) {
      this.open = THREE.MathUtils.clamp(this.open + Math.sign(this.want - this.open) * dt / 1.5, 0, 1);
      for (const b of this.blocks) b.off = this.open > 0.55;
    }
    if (this.hit >= 0) this.striking(dt);
    if (this.pat >= 0) this.patting(dt);
    if (!seen) return;
    this.speed += (-this.swing * 14 - this.speed * 0.55) * dt; this.swing += this.speed * dt;
    this.hang();
  }

  private creak(): void { for (const g of MAZE_GATES) this.ctx.synth.creak(g.x, this.y + 1.2, g.z, 0.7, 0.9); }

  /** The mallet at `t` seconds into the stroke; D is left pointing to its head. */
  private follow(t: number): void {
    let k = 1;
    while (k < WAY.length - 1 && WAY[k][0] < t) k++;
    const [t0, p0, d0] = WAY[k - 1], [t1, p1, d1] = WAY[k], f = THREE.MathUtils.clamp((t - t0) / (t1 - t0), 0, 1), s = t1 === STRIKE ? f * f : f * f * (3 - 2 * f);
    this.place(K.lerpVectors(p0, p1, s), D.lerpVectors(d0, d1, s).normalize());
  }

  private striking(dt: number): void {
    const pl = this.ctx.player, p = pl.pos, was = this.hit, t = this.hit += dt;
    if (pl.state !== 'pose') { this.hit = -1; this.place(WAY[0][1], WAY[0][2]); return; }
    if (was < STRIKE && t >= STRIKE) {
      this.speed -= 0.85;
      this.ctx.synth.gong(GONG.x, this.y + 1.3, GONG.z);
      this.score();
    }
    // look round to the gates as they open
    if (was < 1.7 && t >= 1.7) { if (!this.want) this.creak(); this.want = 1; }
    if (t > END) { this.hit = -1; this.place(WAY[0][1], WAY[0][2]); pl.endPose(p.x, p.z); this.ctx.face(GONG.yaw); }
  }

  private score(): void {
    const { store, notify } = this.ctx;
    if (this.run < 0) { notify('铜锣响了，出口的竹门打开了'); return; }
    const best = store.get('maze.best'), now = Math.max(1, Math.round(this.run));
    this.run = -1;
    if (!best || now < best) store.set('maze.best', now);
    notify(!best ? `找到铜锣了，用了 ${clock(now)}！出口的竹门打开了` : now < best ? `新纪录：${clock(now)}！出口的竹门打开了` : `用了 ${clock(now)}，最好成绩是 ${clock(best)}。出口的竹门打开了`);
  }

  private patting(dt: number): void {
    const pl = this.ctx.player, e = PANDAS[this.panda], was = this.pat, t = this.pat += dt;
    if (pl.state !== 'pose') { this.pat = -1; return; }
    if (was < 0.6 && t >= 0.6) this.ctx.audio.playAt('step_rock', e.x, this.y + 1.1, e.z, 0.15, 2, 10);
    if (was < 1.5 && t >= 1.5) {
      const store = this.ctx.store, had = store.get('maze.pandas'), now = had | (1 << this.panda), n = [0, 1, 2].filter((k) => now & (1 << k)).length;
      if (now === had) this.ctx.notify('石熊猫抱着竹子，好像在笑');
      else {
        store.set('maze.pandas', now);
        if (n === 3) this.tea.found();
        this.ctx.notify(n < 3 ? `找到第 ${n} 只石熊猫，还有 ${3 - n} 只躲在迷宫里` : '三只石熊猫都找到了，你真会找！');
        (n < 3 ? [1.5] : [1, 1.26, 1.5, 2]).forEach((f, i) => setTimeout(() => this.ctx.synth.ding(e.x, this.y + 1, e.z, f, 0.6), i * 140));
      }
    }
    if (t > 2.4) { this.pat = -1; pl.endPose(pl.pos.x, pl.pos.z); }
  }
}
