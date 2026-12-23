import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import { BOTTLES, DIAL, local, shadowAt, WHALE } from '../../world/coast/plan';
import type { Offer } from '../Interact';
import { glowTexture } from '../items/models';
import { smooth, type PlayCtx, type Toy } from '../play/kit';
import { Walkup } from '../play/walkup';
import { LetterCard } from './LetterCard';
import { LETTERS } from './letters';

interface Host { touch: boolean; freeMouse: () => void; takeMouse: () => void }

const NUMBER = ['十二', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
/** An hour of the day the way one says it: 下午三点一刻. */
function spoken(h: number): string {
  const q = Math.round(h * 4) / 4, n = Math.floor(q), part = n < 9 ? '早上' : n < 12 ? '上午' : n < 13 ? '中午' : n < 18 ? '下午' : '傍晚';
  return `${part}${NUMBER[n % 12]}点${['', '一刻', '半', '三刻'][Math.round((q - n) * 4)]}`;
}

/** The terrace where whoever stands in the middle is the hand of the clock: the stones round the edge lie where the shadow falls at each full hour. */
class ShadowClock implements Toy {
  private walk: Walkup;
  constructor(private ctx: PlayCtx) { this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.walk.busy || Math.hypot(p.x - DIAL.x, p.z - DIAL.z) > 1.15 || Math.abs(p.y - DIAL.y) > 0.7) return null;
    return { text: '用影子看时间', act: () => {
      const h = this.ctx.hour(), up = h > 6.4 && h < 17.7, yaw = up ? shadowAt(h) : 0;
      this.walk.start({ x: DIAL.x, z: DIAL.z, yaw }, () => {
        player.startPose('idle', { y: player.pos.y, yaw, duration: 3.2 });
        this.ctx.face(yaw, 0.42);
        this.ctx.notify(!up ? (h > 12 ? '太阳下山了，影子也回家了，明天再来问它' : '太阳还没有爬上来，影子还在睡觉') : `你的影子说：${spoken(h)}`);
      });
    } };
  }

  update(dt: number): void { this.walk.update(dt); }
}

/** The pairs of ribs along the back of the whale (`whale` in tools/blender/coast_pieces.py), and what each of them sounds like. */
const RIBS = [-4.18, -2.99, -1.81, -0.62, 0.54, 1.69, 2.85, 3.98], NOTES = [130.8, 146.8, 164.8, 196, 220, 261.6, 293.7, 329.6];
/** How far from the middle of the path they stand at the height of a hand, and how far they lean back there; the third on the side of the sea is broken off. */
const OUT = 2.02, LEAN = 0.56, HAND = 1.32, BROKEN = 2;

/** The ribs over the path ring like the bars of a marimba. */
class WhaleBones implements Toy {
  private walk: Walkup;
  private hit: { t: number; rib: number; side: number } | null = null;
  private next = 0; private since = 0; private song = -1; private sung = 0;
  private v = new THREE.Vector3();
  constructor(private ctx: PlayCtx) { this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); }

  /** where the player is, along the whale and across it */
  private place(p: THREE.Vector3): [number, number] {
    const dx = p.x - WHALE.x, dz = p.z - WHALE.z, c = Math.cos(WHALE.yaw), s = Math.sin(WHALE.yaw);
    return [dx * c - dz * s, dx * s + dz * c];
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    if (this.hit || this.walk.busy || Math.abs(p.x - WHALE.x) > 8 || Math.abs(p.z - WHALE.z) > 5) return null;
    const [a, b] = this.place(p), side = b < 0 ? -1 : 1;
    let rib = -1, best = 0.62;
    RIBS.forEach((x, i) => { const d = Math.abs(x - LEAN - a); if (d < best && !(i === BROKEN && side < 0)) { best = d; rib = i; } });
    if (rib < 0 || Math.abs(b) < 0.35 || Math.abs(b) > OUT + 1.3) return null;
    return { text: '敲敲鲸鱼的肋骨', act: () => {
      const within = Math.abs(b) < OUT, at = local(WHALE, RIBS[rib] - LEAN, side * (OUT + (within ? -0.52 : 0.52))), yaw = Math.atan2(Math.sin(WHALE.yaw), Math.cos(WHALE.yaw)) + (side > 0 === within ? 0 : Math.PI);
      this.walk.start({ ...at, yaw }, () => { player.startPose('idle', { y: player.pos.y, yaw, duration: 0.95 }); this.hit = { t: 0, rib, side }; });
    } };
  }

  update(dt: number): void {
    this.walk.update(dt);
    this.since += dt;
    const { synth, player } = this.ctx, h = this.hit;
    if (h) {
      const was = h.t; h.t += dt;
      const q = local(WHALE, RIBS[h.rib] - LEAN, h.side * OUT), y = player.pos.y + HAND, away = 1 - smooth(0.12, 0.3, h.t) + smooth(0.34, 0.62, h.t);
      if (was < 0.3 && h.t >= 0.3) { synth.bone(q.x, y, q.z, NOTES[h.rib]); this.count(h.rib); }
      if (player.posing === 'idle') {
        const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
        player.character.reach('R', this.v.set(q.x - fx * (0.08 + 0.26 * away), y + 0.1 * away, q.z - fz * (0.08 + 0.26 * away)), { weight: smooth(0, 0.12, h.t) * (1 - smooth(0.6, 0.9, h.t)) });
      }
      if (h.t > 0.9) this.hit = null;
    }
    // a long way out, something large answers
    if (this.song >= 0) {
      const was = this.song; this.song += dt;
      CALL.forEach(([at, pitch, len]) => { if (was < at && this.song >= at) synth.whale(WHALE.x - 30, 0, WHALE.z - 78, pitch, len); });
      if (this.song > 14) this.song = -1;
    }
  }

  /** From the tail to the head without leaving one out. */
  private count(rib: number): void {
    if (this.since > 14) this.next = 0;
    this.since = 0;
    this.next = rib === this.next ? rib + 1 : rib === 0 ? 1 : 0;
    if (this.next < RIBS.length) return;
    this.next = 0;
    if (this.song >= 0) return;
    this.song = 0; this.sung = this.ctx.store.add('whale.song');
    if (this.sung === 1) this.ctx.synth.later(12, () => this.ctx.notify('海里有谁，跟着你唱了一遍'));
  }
}
/** The answer: when (seconds), how high, how long. */
const CALL: [number, number, number][] = [[2.2, 1, 3.4], [6.1, 1.5, 2.2], [8.6, 0.75, 4.4]];

/** Every morning the sea leaves a bottle on the sand of the bay with the wreck, with a letter in it. */
class DriftBottle implements Toy {
  private body: THREE.Group; private glint: THREE.Sprite;
  private day = -1; private found = false;
  private at = new THREE.Vector3();
  private walk: Walkup;
  private kneel = -1; private fly = -1;
  private from = new THREE.Vector3(); private spin = 0;

  constructor(private ctx: PlayCtx, private card: LetterCard, private today: () => number) {
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.body = ctx.models.spawn('seaBottle'); this.body.scale.setScalar(1.3);
    // the same kind of sprite as on the treasure chests, so that nothing new is compiled for it
    this.glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xe8fff4, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    ctx.group.add(this.body, this.glint);
    this.wash();
  }

  /** A new day, another place on the sand. */
  private wash(): void {
    this.day = this.today();
    this.found = this.ctx.store.get('bottle.day', -1) === this.day;
    const [x, z] = BOTTLES[((this.day * 5) % BOTTLES.length + BOTTLES.length) % BOTTLES.length], w = this.ctx.world;
    this.at.set(x, w.terrainAt(x, z) - 0.018, z);
    this.body.position.copy(this.at); this.body.rotation.set(-0.1, this.day * 2.4, 0.3, 'YXZ');
    this.body.visible = !this.found;
  }

  offer(player: Player): Offer | null {
    if (this.found || this.walk.busy || this.kneel >= 0 || this.card.isOpen) return null;
    const p = player.pos;
    if (Math.hypot(p.x - this.at.x, p.z - this.at.z) > 1.9 || Math.abs(p.y - this.at.y) > 1) return null;
    return { text: '捡起漂流瓶', act: () => {
      const d = Math.hypot(p.x - this.at.x, p.z - this.at.z) || 1, yaw = Math.atan2(this.at.x - p.x, this.at.z - p.z);
      this.walk.start({ x: this.at.x - (this.at.x - p.x) / d * 0.55, z: this.at.z - (this.at.z - p.z) / d * 0.55, yaw }, () => { player.startPose('kneel', { y: player.pos.y, yaw, lock: true }); this.kneel = 0; });
    } };
  }

  private read(): void {
    const { store, player } = this.ctx, n = store.get('bottles');
    store.set('bottles', n + 1); store.set('bottle.day', this.day);
    this.found = true; this.body.visible = false;
    if (player.state === 'pose') player.endPose(player.pos.x, player.pos.z, player.pos.y);
    this.card.open(LETTERS[n % LETTERS.length], () => this.send());
  }

  /** Back into the sea with it. */
  private send(): void {
    const pl = this.ctx.player;
    pl.startPose('throw', { yaw: Math.PI, duration: 1.1 });
    this.ctx.face(Math.PI, 0.12, 0.35);
    this.fly = -0.5;
  }

  update(dt: number, time: number, _input: Input | null): void {
    this.walk.update(dt);
    const { player: pl, camera, audio } = this.ctx;
    if (this.kneel >= 0) {
      this.kneel += dt;
      if (pl.state !== 'pose') this.kneel = -1;
      else {
        const up = smooth(0.75, 1.3, this.kneel);
        this.from.set(pl.pos.x + Math.sin(pl.yaw) * 0.42, 0, pl.pos.z + Math.cos(pl.yaw) * 0.42);
        this.body.position.set(THREE.MathUtils.lerp(this.at.x, this.from.x, up), this.at.y + up * 0.62, THREE.MathUtils.lerp(this.at.z, this.from.z, up));
        this.body.rotation.y += dt * up * 0.8;
        for (const s of ['L', 'R'] as const) {
          const k = s === 'L' ? 1 : -1, fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw);
          pl.character.reach(s, this.from.set(this.body.position.x + fz * 0.09 * k, this.body.position.y + 0.07, this.body.position.z - fx * 0.09 * k), { weight: smooth(0.35, 0.75, this.kneel) });
        }
        if (this.kneel > 1.75) { this.kneel = -1; this.read(); }
      }
    }
    if (this.fly > -1) {
      const was = this.fly; this.fly += dt;
      if (was < 0 && this.fly >= 0) { this.from.set(pl.pos.x, pl.pos.y + 1.75, pl.pos.z - 0.3); this.body.visible = true; }
      if (this.fly >= 0) {
        const t = this.fly, y = this.from.y + 7.2 * t - 4.9 * t * t;
        this.body.position.set(this.from.x + 0.8 * t, y, this.from.z - 13.5 * t);
        this.body.rotation.set((this.spin += dt * 8), 0.3, 0);
        if (y < 0.05) { audio.playAt('splash_small', this.body.position.x, 0, this.body.position.z, 0.6, 9, 90, 1); this.body.visible = false; this.fly = -1; this.ctx.notify('瓶子一浮一沉，跟着海浪走远了'); }
      }
    }
    const d = Math.hypot(camera.position.x - this.at.x, camera.position.z - this.at.z);
    if (this.day !== this.today() && this.kneel < 0 && this.fly <= -1 && !this.card.isOpen && d > 30) this.wash();
    // now and then the sun catches the glass
    const c = (time * 0.42) % 1, on = !this.found && this.kneel < 0 && d < 60 && c < 0.34;
    this.glint.visible = on;
    if (on) {
      const s = Math.sin(c / 0.34 * Math.PI);
      this.glint.position.set(this.at.x, this.at.y + 0.13, this.at.z); this.glint.scale.setScalar((0.24 + d * 0.016) * s); this.glint.material.opacity = s * 0.9;
    }
  }
}

/** What there is to do along the two coast paths: the clock one is the hand of oneself, the ribs of the whale, the bottle of the day. */
export class CoastPlay implements Toy {
  private card: LetterCard;
  private toys: Toy[];

  constructor(ctx: PlayCtx, host: Host, day: () => number) {
    this.card = new LetterCard(host.touch);
    this.card.onOpen = host.freeMouse; this.card.onClose = host.takeMouse;
    this.toys = [new ShadowClock(ctx), new WhaleBones(ctx), new DriftBottle(ctx, this.card, day)];
  }

  /** The letter is open and has the keys. */
  get open(): boolean { return this.card.isOpen; }

  offer(player: Player, time: number): Offer | null {
    if (this.card.isOpen) return null;
    for (const t of this.toys) { const o = t.offer?.(player, time); if (o) return o; }
    return null;
  }

  update(dt: number, time: number, input: Input | null): void { for (const t of this.toys) t.update(dt, time, input); }
}
