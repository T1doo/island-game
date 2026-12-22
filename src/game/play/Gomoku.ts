import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import { Board, SIZE, type Side } from './fiveInRow';
import { smooth, type PlayCtx, type Toy } from './kit';

/** A stone table with a game board cut into it. `who`: the unseen opponent. `y`: the floor it stands on. */
export interface BoardSpot { x: number; y: number; z: number; yaw: number; who: string }

// the table as modelled in tools/blender/scenery_finery.py (stone_table): the board lies turned by 45°, its sides to the four stools
const TOP = 0.764, STEP = 0.05, TURN = Math.PI / 4, STOOL = 0.98, SEAT = 0.44, BOWL = 0.485;
const MAX = Math.ceil(SIZE * SIZE / 2);
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), RAY = new THREE.Raycaster(), UP = new THREE.Vector3(0, 1, 0);

interface Flight { cell: number; side: Side; t: number; time: number; from: THREE.Vector3 }

/**
 * Five in a row at the stone tables. The player sits down on the nearest stool and looks on to the board; the other
 * side's pieces rise out of their bowl by themselves. Whoever wins often meets an opponent that takes more care.
 * The keys, the mouse and a finger on the board all move the same ghost of a piece.
 */
export class Gomoku implements Toy {
  private board = new Board();
  private at: BoardSpot | null = null;
  /** from the middle of the table towards the player's stool */
  private dir = new THREE.Vector2(1, 0);
  private me: Side = 1;
  private turn: Side = 1;
  /** the way the board lies in the world */
  private cos = 1; private sin = 0;
  private cursor = 7 * SIZE + 7;
  private drift = new THREE.Vector2();
  private repeat = 0;
  private flight: Flight | null = null;
  private wait = 0;
  private won: number[] | null = null;
  private over = false;
  private undone = 0;
  private time = 0;
  private zoom = 0;
  private stones: THREE.InstancedMesh[][];
  private ghosts: THREE.Group[];
  private mark: THREE.Group; private aim: THREE.Group; private five: THREE.Group[];
  private table = new THREE.Group();
  private finger = -1;

  constructor(private ctx: PlayCtx, private spots: BoardSpot[]) {
    this.stones = [ctx.models.spawnMany('goBlack', MAX), ctx.models.spawnMany('goWhite', MAX)];
    for (const im of this.stones.flat()) { im.count = 0; im.frustumCulled = false; this.table.add(im); }
    this.ghosts = [ctx.models.spawn('goBlack'), ctx.models.spawn('goWhite')];
    this.mark = ctx.models.spawn('goMark'); this.aim = ctx.models.spawn('goMark');
    this.five = [0, 1, 2, 3, 4].map(() => ctx.models.spawn('goMark'));
    this.table.add(...this.ghosts, this.mark, this.aim, ...this.five);
    this.table.visible = false;
    ctx.group.add(this.table);
    // a finger or a free mouse points at the board directly; caught before the joystick or the look control gets it
    window.addEventListener('pointerdown', (e) => {
      if (!this.at || ctx.input.locked || !(e.target instanceof HTMLCanvasElement)) return;
      const c = this.under(e);
      if (c < 0) return;
      e.stopPropagation();
      const again = c === this.cursor && this.mine;
      this.cursor = c; this.finger = e.pointerId;
      if (again || e.pointerType === 'mouse') this.put();
    }, true);
    window.addEventListener('pointermove', (e) => {
      if (!this.at || ctx.input.locked || (e.pointerType !== 'mouse' && e.pointerId !== this.finger)) return;
      const c = this.under(e);
      if (c >= 0) this.cursor = c;
      if (e.pointerId === this.finger) e.stopPropagation();
    }, true);
    for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (e) => { if (e.pointerId === this.finger) this.finger = -1; }, true);
  }

  get busy(): boolean { return !!this.at; }
  /** The player may lay a piece now. */
  private get mine(): boolean { return !!this.at && !this.over && !this.flight && this.turn === this.me; }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const s of this.spots) {
      if (Math.hypot(s.x - p.x, s.z - p.z) > 1.75 || Math.abs(s.y - p.y) > 0.9) continue;
      return { text: `和${s.who}下盘五子棋`, act: () => this.sit(player, s) };
    }
    return null;
  }

  private sit(player: Player, s: BoardSpot): void {
    const dx = player.pos.x - s.x, dz = player.pos.z - s.z, h = player.character.height;
    const turn = s.yaw + TURN, a = turn + Math.round((Math.atan2(dx, dz) - turn) / (Math.PI / 2)) * (Math.PI / 2);      // the nearest of the four stools
    this.dir.set(Math.sin(a), Math.cos(a));
    this.cos = Math.cos(turn); this.sin = Math.sin(turn);
    const r = STOOL - 0.2 * h;                   // as Player.sitOn, but held until the player gets up
    player.startPose('chair', { x: s.x + this.dir.x * r, z: s.z + this.dir.y * r, y: s.y + SEAT - 0.285 * h, yaw: Math.atan2(-this.dir.x, -this.dir.y), lock: true });
    if (player.state !== 'pose') return;
    const again = this.at === null && this.table.visible && Math.hypot(this.table.position.x - s.x, this.table.position.z - s.z) < 1 && !this.over && this.board.moves.length > 0;
    this.at = s;
    this.table.position.set(s.x, s.y + TOP, s.z);
    this.table.rotation.y = turn;
    this.table.visible = true;
    this.ctx.face(Math.atan2(-this.dir.x, -this.dir.y));
    if (!again) this.fresh(1);                   // a game that was left lying is taken up where it stood
  }

  private fresh(me: Side): void {
    this.board.clear(); this.me = me; this.turn = 1; this.won = null; this.over = false; this.flight = null; this.undone = 0;
    this.cursor = 7 * SIZE + 7; this.wait = 0.7;
    this.lay();
  }

  private leave(): void {
    const s = this.at;
    if (!s) return;
    this.at = null; this.finger = -1;
    if (this.flight) this.land(this.flight);
    const r = STOOL + 0.5;
    this.ctx.player.endPose(s.x + this.dir.x * r, s.z + this.dir.y * r);
    if (this.over) { this.table.visible = false; this.board.clear(); this.lay(); }
  }

  /** How seriously the opponent plays: it starts out careless and learns from the games it loses. */
  private get level(): number { const up = this.ctx.store.get('gomoku.streak'); return up >= 2 ? 2 : up >= 1 ? 1 : 0; }

  private put(): void {
    if (!this.mine || !this.board.free(this.cursor)) return;
    this.point(this.cursor, V).y += 0.03;
    this.flight = { cell: this.cursor, side: this.me, t: 0, time: 0.09, from: V.clone() };
  }

  /** Take back the last move of the player and the answer to it. */
  private back(): void {
    if (this.over || this.flight || this.turn !== this.me || this.board.moves.length < 2) return;
    this.board.undo(); this.cursor = this.board.undo();
    this.undone++;
    this.lay();
    this.sound(1.5, 0.5);
  }

  private land(f: Flight): void {
    this.flight = null;
    this.board.play(f.cell, f.side);
    this.turn = (3 - f.side) as Side;
    this.wait = 0.45 + Math.random() * 0.7;
    this.sound(f.side === this.me ? 1.25 : 1.1, 0.9);
    this.won = this.board.five(f.cell);
    if (this.won || this.board.full) this.finish(f.side);
    this.lay();
  }

  private finish(side: Side): void {
    const { store, notify, synth } = this.ctx, who = this.at?.who ?? '对手', p = this.table.position;
    this.over = true;
    if (!this.won) { notify('棋盘下满了，这一局是和棋'); return; }
    if (side === this.me) {
      const n = store.add('gomoku.win'), row = this.undone ? store.get('gomoku.streak') : store.add('gomoku.streak');
      [1, 1.26, 1.5, 2].forEach((k, i) => synth.ding(p.x, p.y, p.z, k, 0.8 - i * 0.1));
      notify(row === 1 ? `五子连珠！你赢了${who}。下一局它会更认真` : row > 1 ? `五子连珠！已经连赢 ${row} 局，一共赢过 ${n} 局` : `五子连珠！你赢了${who}`);
    } else {
      store.set('gomoku.streak', Math.max(0, Math.min(2, store.get('gomoku.streak')) - 1));
      synth.hum(p.x, p.y + 0.4, p.z, 1.12, 0.8);
      notify(`${who}连成了五子，再来一局？`);
    }
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.at) return;
    offer(this.over ? '起身' : '起身离开棋盘', () => this.leave());
    hint(this.over ? '空格 再下一局' : this.mine ? `你执${this.me === 1 ? '黑' : '白'} · 移动鼠标选位置 · 点击落子 · R 悔棋` : `${this.at.who}在想…`);
  }

  update(dt: number, time: number, input: Input | null): void {
    this.time = time;
    this.zoom += ((this.at ? 1 : 0) - this.zoom) * (1 - Math.exp(-dt * 5));
    if (!this.at) {
      if (!this.table.visible) return;
      const p = this.ctx.player.pos, t = this.table.position;
      this.aim.visible = this.ghosts[0].visible = this.ghosts[1].visible = false;
      if (Math.hypot(p.x - t.x, p.z - t.z) > 60) { this.table.visible = false; this.board.clear(); this.lay(); }       // cleared away once nobody is near
      return;
    }
    if (this.ctx.player.state !== 'pose') { this.at = null; return; }       // carried off by something else
    if (input) this.steer(dt, input);
    const f = this.flight;
    if (f) {
      f.t += dt;
      if (f.t >= f.time) this.land(f);
    } else if (!this.over && this.turn !== this.me && (this.wait -= dt) <= 0) {
      const side = this.turn, cell = this.board.choose(side, this.level);
      // out of its bowl: black lies on one side of the board, white on the other
      this.flight = { cell, side, t: 0, time: 0.75, from: new THREE.Vector3(side === 1 ? -BOWL : BOWL, 0.05, 0) };
    }
    this.show();
  }

  private steer(dt: number, input: Input): void {
    if (input.hit('Space') || input.hit('Enter') || input.hit('Mouse0')) { if (this.over) this.fresh((3 - this.me) as Side); else this.put(); }
    if (input.hit('KeyR')) this.back();
    // right and away from the player, in cells: keys and stick step, the mouse glides
    const kx = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX, ky = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY;
    if (Math.hypot(kx, ky) > 0.35) {
      this.repeat -= dt;
      if (this.repeat <= 0) { this.repeat = this.repeat < -0.5 ? 0.28 : 0.11; this.step(Math.abs(kx) > 0.35 ? Math.sign(kx) : 0, Math.abs(ky) > 0.35 ? Math.sign(ky) : 0); }
    } else this.repeat = -1;
    if (this.finger < 0 && (input.lookX || input.lookY)) {
      this.drift.x += input.lookX / 22; this.drift.y -= input.lookY / 22;
      const sx = Math.trunc(this.drift.x), sy = Math.trunc(this.drift.y);
      if (sx || sy) { this.drift.x -= sx; this.drift.y -= sy; this.step(sx, sy); }
    }
  }

  /** Move the ghost: `a` cells to the player's right, `b` away from the player. */
  private step(a: number, b: number): void {
    const fx = -this.dir.x, fz = -this.dir.y, wx = -fz * a + fx * b, wz = fx * a + fz * b;
    const i = Math.round(wx * this.cos - wz * this.sin), j = Math.round(wx * this.sin + wz * this.cos);
    const x = THREE.MathUtils.clamp((this.cursor % SIZE) + i, 0, SIZE - 1), y = THREE.MathUtils.clamp(((this.cursor / SIZE) | 0) + j, 0, SIZE - 1);
    this.cursor = y * SIZE + x;
  }

  /** The point of the board under a finger or a free mouse, or -1. */
  private under(e: PointerEvent): number {
    const cam = this.ctx.camera, t = this.table.position;
    RAY.setFromCamera(new THREE.Vector2(e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2), cam);
    const { origin: o, direction: d } = RAY.ray, k = (t.y - o.y) / d.y;
    if (!(k > 0)) return -1;
    const wx = o.x + d.x * k - t.x, wz = o.z + d.z * k - t.z;
    const i = Math.round((wx * this.cos - wz * this.sin) / STEP) + 7, j = Math.round((wx * this.sin + wz * this.cos) / STEP) + 7;
    return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? -1 : j * SIZE + i;
  }

  /** Where a cell lies, in the space of the board. */
  private point(c: number, out: THREE.Vector3): THREE.Vector3 { return out.set(((c % SIZE) - 7) * STEP, 0, (((c / SIZE) | 0) - 7) * STEP); }

  /** Set out the pieces that lie on the board. */
  private lay(): void {
    const n = [0, 0];
    for (const c of this.board.moves) {
      const side = this.board.cells[c] - 1;
      this.point(c, V); V.x += Math.sin(c * 12.9) * 0.0016; V.z += Math.sin(c * 7.3) * 0.0016;          // laid by hand
      M.compose(V, Q.setFromAxisAngle(UP, c), ONE);
      for (const im of this.stones[side]) im.setMatrixAt(n[side], M);
      n[side]++;
    }
    this.stones.forEach((ims, side) => { for (const im of ims) { im.count = n[side]; im.instanceMatrix.needsUpdate = true; } });
    const last = this.board.moves[this.board.moves.length - 1];
    this.mark.visible = last !== undefined && !this.won;
    if (last !== undefined) this.point(last, this.mark.position).y = 0.0125;
    this.five.forEach((g, i) => { g.visible = !!this.won; if (this.won) this.point(this.won[Math.min(i, this.won.length - 1)], g.position).y = 0.0125; });
  }

  /** The ghost, its ring, and the piece in the air. */
  private show(): void {
    const free = this.mine && this.board.free(this.cursor), mine = this.me - 1, f = this.flight;
    this.ghosts[0].visible = this.ghosts[1].visible = false;
    this.aim.visible = this.mine;
    if (this.mine) {
      this.point(this.cursor, this.aim.position).y = free ? 0.0012 : 0.013;
      this.aim.scale.set(1.75, 1, 1.75);
    }
    if (free) {
      const g = this.ghosts[mine];
      g.visible = true;
      this.point(this.cursor, g.position).y = 0.03 + Math.sin(this.time * 3.2) * 0.004;
    }
    if (f) {
      const g = this.ghosts[f.side - 1], k = smooth(0, 1, f.t / f.time);
      g.visible = true;
      this.point(f.cell, W);
      g.position.lerpVectors(f.from, W, k);
      if (f.side !== this.me) g.position.y += Math.sin(Math.min(1, f.t / f.time) * Math.PI) * 0.11;
    }
    for (const [i, g] of this.five.entries()) if (g.visible) { const s = 1.15 + 0.3 * Math.sin(this.time * 5 - i * 0.7); g.scale.set(s, 1, s); }
  }

  private sound(pitch: number, volume: number): void { const p = this.table.position; this.ctx.synth.clack(p.x, p.y, p.z, pitch, volume); }

  /** Once a frame after the camera rig: the view on to the board. True while it has the camera. */
  view(camera: THREE.PerspectiveCamera): boolean {
    if (this.zoom < 0.004) { this.zoom = this.at ? this.zoom : 0; return false; }
    const t = this.table.position, k = smooth(0, 1, this.zoom), d = 0.55 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // a little towards the player, so that the prompt at the foot of the screen lies below the board
    V.set(t.x + this.dir.x * (0.4 * d + 0.075), t.y + 0.92 * d, t.z + this.dir.y * (0.4 * d + 0.075));
    W.set(t.x + this.dir.x * 0.075, t.y, t.z + this.dir.y * 0.075);
    M.lookAt(V, W, UP);
    camera.position.lerp(V, k);
    camera.quaternion.slerp(Q.setFromRotationMatrix(M), k);
    return true;
  }
}
