import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Contact } from '../../player/Touch';
import type { Chip } from '../../ui/TalkPanel';
import type { Offer } from '../Interact';
import type { Npc } from '../npc/Npc';
import type { Spot } from '../npc/Spots';
import { smooth } from '../play/kit';
import { AHEAD, Knees, LEFT, UP } from '../turtles/kneel';
import { Pit } from '../turtles/Pit';
import { childMap } from './childMap';
import { Follow } from './Follow';
import { flat, type Progress, type Story, type StoryCtx } from './kit';
import type { Stories } from './Stories';
import { TUNNEL } from './tales';

/** where the bottle is buried, a stone's throw from where the two of them dig */
const BURIED = { x: -50, z: 207.5 };
/** the big mouth of the cave, and where they wait for the player, looking out */
const MOUTH = { x: -77, z: -240 };
const WAIT: Record<'doudou' | 'yuer', Spot> = { doudou: { x: -79.2, z: -242.2, yaw: -1.75 }, yuer: { x: -78.8, z: -240.5, yaw: -1.3 } };
/** the other end: the foot of the last bend, the opening, and the sand before the waves */
const TIDE = { x: -15, y: 3, z: -354 }, OUT = { x: -16.6, z: -372.5 };
const SEA: Record<'doudou' | 'yuer', Spot> = { doudou: { x: -15.9, z: -380.4, yaw: Math.PI }, yuer: { x: -17.2, z: -379.9, yaw: Math.PI } };
/** where something is said on the way (cave/plan.ts) */
const PLACES: [string, number, number, number, number][] = [['hall', -34, 73, -232, 14], ['rift', 30, 82, -250, 17], ['thousand', -22, 38, -304, 14]];
const DIG = 3.4, LIFT = 1.9;

/** 豆豆 wants to dig a tunnel to the sea and lacks the map. 小鱼儿 has drawn one, of a way that is there: the player digs it up, and goes through the mountain with them. */
export class Tunnel implements Story {
  readonly id = 'tunnel';
  readonly first = 'ask';
  private ring: THREE.Object3D; private cross: THREE.Object3D; private bottle: THREE.Object3D;
  private pit = new Pit(0.62);
  private knees: Knees;
  private follow: Follow;
  private at: '' | 'wait' | 'sea' = '';
  private going = false;
  /** 0 on the way, 1 running out into the light, 2 at the water */
  private run = 0;
  private tick = 0; private hailed = 0; private strayed = 0; private rest = 0;
  private words: [string, string][] = []; private quiet = 0;
  private map: HTMLCanvasElement | null = null;

  constructor(private ctx: StoryCtx, private all: Stories) {
    const { models, group, world } = ctx, y = world.terrainAt(BURIED.x, BURIED.z);
    this.knees = new Knees(ctx); this.follow = new Follow(ctx);
    this.ring = models.spawn('taleRing'); this.cross = models.spawn('taleCross'); this.bottle = models.spawn('taleBottle');
    for (const o of [this.ring, this.cross, this.bottle]) { o.position.set(BURIED.x, y + 0.015, BURIED.z); group.add(o); }
    this.bottle.visible = false;
    group.add(this.pit.mesh);
    // lies there from the beginning, for whoever wonders
    const p = all.of(this.id), dug = !!p && p.step !== 'ask' && p.step !== 'dig';
    this.ring.visible = this.cross.visible = !dug;
  }

  private who(id: string): Npc { return this.ctx.npcs.byId(id)!; }
  /** Are both of them at the big hole, ready to go? */
  private get here(): boolean { return this.at === 'wait' && !this.follow.on && (['doudou', 'yuer'] as const).every((id) => flat(this.who(id).pos, WAIT[id]) < 3); }
  private sheet(): HTMLCanvasElement { return this.map ??= childMap(); }

  // ---------------------------------------------------------------- said
  chips(who: string, p: Progress): Chip[] {
    const { tell } = this.ctx;
    if (who === 'yuer' && p.step === 'ask') return [{ kind: 'do', text: TUNNEL.ask, act: () => { this.all.to(this.id, 'dig'); tell(TUNNEL.ask, TUNNEL.secret); } }];
    if (who === 'doudou' && p.step === 'show') return [{ kind: 'do', text: TUNNEL.show, act: () => { this.all.to(this.id, 'meet'); this.ctx.print.show(this.sheet(), '', 9, 'low'); this.ctx.audio.play('page', { volume: 0.5 }); tell(TUNNEL.show, TUNNEL.yes); } }];
    if (p.step === 'meet' && this.here && (who === 'doudou' || who === 'yuer')) return [{ kind: 'do', text: TUNNEL.start, act: () => { this.ctx.leave(); this.setOff(); } }];
    return [];
  }

  offer(player: Player, p: Progress): Offer | null {
    if (player.state !== 'ground') return null;
    if (p.step === 'dig' && !this.knees.busy && flat(player.pos, BURIED) < 1.7) return { text: '挖开看看', at: this.ring.position, act: () => this.dig() };
    if (p.step === 'meet' && this.here && !this.going && Math.min(...['doudou', 'yuer'].map((id) => flat(player.pos, this.who(id).pos))) < 2.6 && Math.abs(player.pos.y - this.who('doudou').pos.y) < 1.5)
      return { text: '带他们进洞', at: null, act: () => this.setOff() };
    return null;
  }

  note(p: Progress): { text: string; at?: { name: string; x: number; z: number } } {
    const beach = { name: '孩子们的沙坑', x: -28, z: 209 };
    if (p.step === 'ask') return { text: '豆豆挖隧道缺一张图。他说小鱼儿看的书多，去问问她。', at: beach };
    if (p.step === 'dig') return { text: '小鱼儿画了一张隧道地图，装在瓶子里埋进了沙滩。找摆成一圈的贝壳。', at: { name: '一圈贝壳', ...BURIED } };
    if (p.step === 'show') return { text: '瓶子挖出来了，地图是真的。拿去给豆豆看！', at: beach };
    if (this.follow.on) return { text: '带着豆豆和小鱼儿穿过山洞：回声大厅、一线天，再沿千回梯一直往下，走到底就是海。', at: { name: '潮音洞', x: OUT.x, z: OUT.z } };
    return { text: '工程队在山腰的大洞口集合。带上豆豆和小鱼儿，一直往下走，走到看见海。', at: { name: '大洞口', ...MOUTH } };
  }
  past(): string { return '从大洞口走到潮音洞，隧道真的通到了海边。豆豆说，从今天起我是总工程师。'; }

  // ---------------------------------------------------------------- the bottle
  private dig(): void {
    const { world, audio } = this.ctx, y = world.terrainAt(BURIED.x, BURIED.z), a = new THREE.Vector3(BURIED.x, y, BURIED.z), side = new THREE.Vector3(), turn = this.cross.rotation.y;
    const hand = (s: 1 | -1) => (t: number, c: Contact) => {
      const q = t * 7 + (s > 0 ? 0 : Math.PI);
      c.weight = 1; c.fist = false;
      if (t < 0.9) {          // the sticks are put aside
        if (s > 0) { c.weight = 0; return false; }
        c.at.copy(this.cross.position).addScaledVector(UP, 0.05).addScaledVector(AHEAD, -0.04); c.into.copy(UP).multiplyScalar(-1); c.fingers.copy(AHEAD); c.curl = 0.5; return true;
      }
      if (t < DIG) { c.at.copy(a).addScaledVector(LEFT, s * 0.085).addScaledVector(AHEAD, 0.08 * Math.sin(q)).addScaledVector(UP, 0.05 + 0.07 * Math.max(0, Math.cos(q))); c.into.copy(AHEAD).multiplyScalar(-0.7).addScaledVector(UP, -0.7).normalize(); c.fingers.copy(AHEAD).multiplyScalar(0.4).addScaledVector(UP, -1); c.curl = 0.5; return true; }
c.at.copy(this.bottle.position).addScaledVector(UP, 0.005).addScaledVector(LEFT, s * 0.062).addScaledVector(AHEAD, -0.015); c.into.copy(UP).addScaledVector(LEFT, -s * 0.45).normalize(); c.fingers.copy(AHEAD).addScaledVector(LEFT, -s * 0.35); c.curl = 0.45;
      return true;
    };
    this.knees.start({ at: a, seconds: DIG + LIFT + 1.3, hint: '沙子底下好像有个硬硬的东西…', hands: { R: hand(-1), L: hand(1) },
      run: (t, was) => {
        const k = smooth(0.35, 0.95, t), up = smooth(DIG + 0.25, DIG + LIFT - 0.4, t);
        side.copy(LEFT).multiplyScalar(-0.52 * k).addScaledVector(UP, 0.1 * Math.sin(Math.PI * k));
        this.cross.position.copy(a).add(side); this.cross.rotation.y = turn + 0.9 * k;
        this.pit.at(a.x, y, a.z, smooth(1, DIG - 0.3, t));
        this.bottle.visible = t > DIG - 0.7;
        this.bottle.position.copy(a).addScaledVector(UP, -0.02 + 0.04 * smooth(DIG - 0.7, DIG, t) + 0.4 * up).addScaledVector(AHEAD, -0.12 * up);
        this.bottle.rotation.set(0.5 * (1 - up) - 0.35 * up, Math.atan2(LEFT.x, LEFT.z) + 0.35 * (1 - up), 0);
        for (const q of [1.1, 1.55, 2, 2.45, 2.9]) if (was < q && t >= q) audio.playAt('step_sand', a.x, y, a.z, 0.5, 3, 18, 0.9);
        if (was < DIG + 0.2 && t >= DIG + 0.2) audio.playAt('ice', a.x, y, a.z, 0.35, 2, 14, 0.8);
      },
      done: (ok) => {
        this.bottle.visible = false;
        if (!ok) { this.pit.mesh.visible = false; this.cross.position.copy(a); this.cross.rotation.y = turn; return; }
        this.all.to(this.id, 'show');
        audio.play('page', { volume: 0.6 });
        this.ctx.print.show(this.sheet(), '瓶子里真的有一张图', 12, true);
      } });
  }
  /** What is left on the beach goes once the player has. */
  private tidy(): void { if (this.pit.mesh.visible && !this.knees.busy && flat(this.ctx.player.pos, BURIED) > 40) this.pit.mesh.visible = this.ring.visible = this.cross.visible = false; }

  // ---------------------------------------------------------------- through the mountain
  overlay(_offer: unknown, hint: (text: string) => void): void { if (this.knees.down) hint(this.knees.hint); }

  update(dt: number, p: Progress): void {
    this.knees.update(dt);
    if (this.follow.on) { this.lead(dt, p); return; }
    this.rest -= dt; this.hailed -= dt; this.quiet -= dt;
    if (this.going && this.quiet <= 0 && !this.who('doudou').talking && !this.who('yuer').talking) { this.going = false; if (this.at === 'wait' && flat(this.ctx.player.pos, this.who('doudou').pos) < 12) this.set(p); }
    if ((this.tick -= dt) > 0 || this.ctx.scene.on) return;
    this.tick = 0.5;
    this.tidy();
    const h = this.ctx.hour(), { npcs, player } = this.ctx;
    if (p.step !== 'meet' || p.aside || h < 6.5 || h > 20.5) { this.go(); return; }
    if (this.at === 'sea' && this.rest < 0) { if (flat(player.pos, SEA.doudou) < 9 && player.pos.y < 5) this.tell(); else if (flat(player.pos, SEA.doudou) > 60) this.go(); return; }
    if (this.at === '') { this.at = 'wait'; for (const id of ['doudou', 'yuer'] as const) { const s = WAIT[id]; npcs.bring(id, { ...s, y: this.ctx.world.surfaceTerrainAt(s.x, s.z) }, 'stand'); } return; }
    const d = this.who('doudou');
    if (this.at === 'wait' && this.hailed < 0 && d.doing === 'stand' && !d.talking && !this.going && flat(player.pos, d.pos) < 15 && Math.abs(player.pos.y - d.pos.y) < 4) { this.hailed = 60; npcs.call(d, TUNNEL.meet); d.respond('wave', 0, 0.1); }
  }
  private setOff(): void { const d = this.who('doudou'); this.ctx.npcs.watch(3); this.going = true; this.ctx.npcs.call(d, TUNNEL.go); d.gesticulate('跳'); this.quiet = 2.6; }
  private go(): void {
    if (!this.at) return;
    this.at = '';
    for (const id of ['doudou', 'yuer']) this.ctx.npcs.dismiss(id);
  }

  private set(p: Progress): void {
    this.ctx.below(true);
    for (const id of ['doudou', 'yuer']) this.ctx.npcs.byId(id)!.invite(null);
    this.follow.start([[this.who('yuer'), 1.7], [this.who('doudou'), 2.9]]);
    p.got = []; this.words = []; this.quiet = 1; this.run = 0; this.strayed = 0;
    this.all.keep();
  }

  private lead(dt: number, p: Progress): void {
    const { player, npcs, world } = this.ctx, me = player.pos, under = !!world.under?.active;
    this.follow.update(dt);
    npcs.watch(1);
    // off to somewhere else altogether: they turn back, and wait at the big hole again
    const away = !under && Math.min(flat(me, MOUTH), flat(me, OUT)) > 40;
    this.strayed = away || p.aside || this.follow.behind > 70 ? this.strayed + dt : 0;
    if (this.strayed > 6 || p.aside) { this.end(); this.at = 'wait'; this.go(); return; }
    if ((this.quiet -= dt) <= 0 && this.words.length) { const [who, line] = this.words.shift()!; this.quiet = (npcs.call(this.who(who), line) || 1.4 + line.length * 0.17) + 0.7; }
    if (this.run === 0) {
      for (const [id, x, y, z, r] of PLACES) if (!p.got.includes(id) && Math.hypot(me.x - x, me.z - z) < r && Math.abs(me.y - y) < 14) this.reach(p, id);
      if (under && Math.hypot(me.x - TIDE.x, me.z - TIDE.z) < 11 && me.y < 9) {
        if (!p.got.includes('tide')) this.reach(p, 'tide');
        if (!this.words.length && this.quiet <= 0) this.dash();
      } else if (!under && flat(me, OUT) < 14 && me.y < 8) this.dash();
    } else if (this.follow.there) {
      // at the water's edge
      for (const id of ['doudou', 'yuer'] as const) this.who(id).invite({ spot: { ...SEA[id], y: world.surfaceTerrainAt(SEA[id].x, SEA[id].z) }, act: 'gaze' });
      this.end(); this.at = 'sea'; this.rest = 0.6; this.tick = 0;
    }
  }
  private reach(p: Progress, id: string): void { p.got.push(id); for (const [at, who, line] of TUNNEL.way) if (at === id) this.words.push([who, line]); }
  /** Daylight ahead: nobody keeps in line any longer. */
  private dash(): void {
    this.run = 1; this.words = [];
    const [who, line] = TUNNEL.scene[0], { npcs, world } = this.ctx;
    npcs.call(this.who(who), line); this.quiet = 2;
    (['doudou', 'yuer'] as const).forEach((id, i) => {
      const n = this.who(id), s = SEA[id], way: [number, number][] = [[-15.4 + i * 0.5, -362], [-16.2 + i * 0.3, -371], [s.x, s.z]];
      this.follow.ahead(n, way.filter(([, z]) => z < n.pos.z - 1).map(([x, z]) => new THREE.Vector3(x, world.surfaceTerrainAt(x, z) > 4 ? 2.4 : world.surfaceTerrainAt(x, z), z)));
    });
  }
  private end(): void { this.follow.stop(); this.ctx.below(false); this.words = []; }

  private tell(): void {
    const s = TUNNEL.scene, far = { x: SEA.doudou.x, z: SEA.doudou.z - 30 }, me = this.ctx.player.pos, say = (k: number) => ({ who: s[k][0], say: s[k][1] });
    this.rest = 4;
    this.ctx.scene.play(['doudou', 'yuer'], [
      { turn: { doudou: far, yuer: far }, pose: { doudou: 'n_point', yuer: 'n_behind' }, ...say(1), wait: 0.7 },
      { turn: { yuer: 'doudou' }, pose: { doudou: 'n_akimbo', yuer: 'n_talkA' }, ...say(2), wait: 0.5 },
      { turn: { doudou: 'yuer' }, pose: { doudou: 'cheer', yuer: 'n_laugh' }, ...say(3), wait: 0.6 },
      { turn: { doudou: me, yuer: me }, pose: { doudou: 'n_point', yuer: 'idle' }, ...say(4), wait: 0.5 },
      { turn: { yuer: 'doudou' }, pose: { doudou: 'n_akimbo', yuer: 'n_akimbo' }, ...say(5), wait: 0.4 },
      { turn: { doudou: 'yuer' }, pose: { doudou: 'n_think' }, ...say(6), wait: 0.2 },
      { pose: { doudou: 'cheer', yuer: 'n_laugh' }, wait: 1.8 },
    ], this.who('doudou').pos, (whole) => {
      this.rest = 3;
      if (!whole) return;
      this.all.finish(this.id);
      for (const [id, act] of [['doudou', 'dance'], ['yuer', 'gaze']] as const) this.who(id).invite({ spot: { ...SEA[id], y: this.who(id).pos.y }, act });
    }, 18);
  }

  /** They stay by the water until the player has gone. */
  later(dt: number): void {
    if ((this.tick -= dt) > 0) return;
    this.tick = 1;
    this.tidy();
    if (this.at && flat(this.ctx.player.pos, SEA.doudou) > 45) this.go();
  }
}
