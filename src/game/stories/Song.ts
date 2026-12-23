import type * as THREE from 'three';
import type { Chip } from '../../ui/TalkPanel';
import { flat, type Progress, type Story, type StoryCtx } from './kit';
import type { Stories } from './Stories';
import { SONG } from './tales';
import { Tray } from './Tray';
import { Duet, score } from './tune';

/** when the two of them play by the fire */
const FROM = 18.6, TO = 22.7;

/** 阿音 has written a song and cannot say for whom. The player takes the sheet to 小棠 and her drink back to him; the rest they do themselves. */
export class Song implements Story {
  readonly id = 'song';
  readonly first = 'sheet';
  private tray: Tray;
  /** a second one: beside him, later on her counter */
  private glass: THREE.Object3D;
  private at = ''; private tick = 0; private rest = 0;
  private duet: Duet | null = null; private played = 0;
  private sheet = { clip: 'n_polish', hold: ['sheet'] as const };

  constructor(private ctx: StoryCtx, private all: Stories) {
    this.tray = new Tray(ctx, ctx.models.spawn('taleDrink'));
    this.glass = ctx.models.spawn('taleDrink'); this.glass.visible = false; ctx.group.add(this.glass);
  }

  begin(): void { this.ctx.print.show(score(), '', 7); }
  /** both hands are taken */
  get carrying(): boolean { return this.tray.busy; }

  chips(who: string, p: Progress): Chip[] {
    const { tell, npcs } = this.ctx, to = (step: string) => this.all.to(this.id, step);
    if (who === 'tang' && p.step === 'sheet') return [{ kind: 'do', text: SONG.give, act: () => {
      const her = npcs.byId('tang')!;
      her.prop = this.sheet;
      this.ctx.print.show(score(), '', 6);
      tell(SONG.give, SONG.read, [{ kind: 'do', text: SONG.then, act: () => { to('mix'); her.prop = { clip: 'n_shake', hold: ['shaker'] }; this.shaking = 0; tell(SONG.then, SONG.drink); } }]);
    } }];
    if (who === 'ayin' && p.step === 'carry') return [{ kind: 'do', text: SONG.serve, act: () => { to('fire'); this.tray.on = false; this.stand(); this.ctx.audio.play('ice', { volume: 0.4 }); tell(SONG.serve, SONG.sip); } }];
    return [];
  }

  note(p: Progress): { text: string; at?: { name: string; x: number; z: number } } {
    const at = (id: string, name: string) => { const n = this.ctx.npcs.byId(id); return n && !n.hidden ? { name, x: n.pos.x, z: n.pos.z } : undefined; };
    if (p.step === 'sheet') return { text: '阿音写完了那首慢的歌，托我把谱子带给小棠。别说是写给谁的。', at: at('tang', '小棠') };
    if (p.step === 'mix' || p.step === 'carry') return { text: '小棠看懂了谱子，回了他一杯菠萝加薄荷。端稳了，给阿音送过去。', at: at('ayin', '阿音') };
    return { text: '阿音说，剩下的话他自己跟她说。晚上去营地的火边坐坐。', at: { name: '海滩营地', ...this.camp } };
  }
  past(): string { return '那首歌有名字了，叫“三天”。火边弹的人是两个，再也没有人说要走。'; }
  private get camp(): { x: number; z: number } { const { x, z } = this.ctx.world.meta.landmarks.camp; return { x, z }; }

  // ---------------------------------------------------------------- the drink
  private shaking = 0;
  /** Beside him, wherever he sits or stands. */
  private stand(): void {
    const n = this.ctx.npcs.byId('ayin')!, side = n.yaw + 1.15, x = n.pos.x + Math.sin(side) * 0.42, z = n.pos.z + Math.cos(side) * 0.42;
    this.glass.position.set(x, this.ctx.world.groundAt(x, z, n.pos.y + 0.4) + 0.075, z);
    this.glass.visible = true;
  }

  update(dt: number, p: Progress): void {
    const { npcs, player, scene } = this.ctx, her = npcs.byId('tang')!, him = npcs.byId('ayin')!;
    if (her.prop && !her.talking) her.prop = null;
    if (p.step === 'mix') {
      // she shakes it behind her stall, puts it into the player's hands, and off they go
      this.shaking += dt;
      if (!her.talking && !her.cue && this.shaking > 0.2) her.cue = { clip: 'n_shake', hold: ['shaker'] };
      const near = flat(player.pos, her.pos);
      if (her.talking) this.shaking = 0;
      else if (this.shaking > 3.4 || near > 30) { her.cue = null; if (near < 3) player.gesture('interact', 0.7); this.ctx.audio.play('ice', { volume: 0.35 }); this.all.to(this.id, 'carry'); this.ctx.notify('端上了小棠调的新饮料'); }
    }
    this.tray.on = p.step === 'carry' && !p.aside;
    this.tray.update(dt);
    this.rest -= dt;
    if (this.duet) { this.playing(dt); return; }
    if ((this.tick -= dt) > 0 || scene.on) return;
    this.tick = 0.5;
    const h = this.ctx.hour(), c = this.camp, d = Math.hypot(player.pos.x - c.x, player.pos.z - c.z);
    if (p.step !== 'fire' || p.aside || h < FROM || h > TO || d > 90 || this.ctx.weather.pouring) { this.go(); if (this.glass.visible && flat(player.pos, this.glass.position) > 50) this.glass.visible = false; return; }
    this.together(true);
    if (this.rest < 0 && d < 9 && him.doing === 'strumSit' && her.doing === 'jam' && (player.state === 'ground' || player.state === 'pose')) this.open();
  }

  /** Both at the fire: he on his stool, she beside him with the shaker. */
  private together(drink: boolean): void {
    if (this.at) return;
    this.at = 'fire';
    const { npcs, world } = this.ctx, stool = npcs.place('fire:stool')!, side = stool.yaw - 1.25, x = stool.x + Math.sin(side) * 1.05, z = stool.z + Math.cos(side) * 1.05;
    npcs.bring('ayin', stool, 'strumSit');
    npcs.bring('tang', { x, z, y: world.groundAt(x, z, stool.seat ?? 2), yaw: stool.yaw + 0.35 }, 'jam');
    if (!drink) return;
    const a = stool.yaw + 1.2, gx = stool.x + Math.sin(a) * 0.46, gz = stool.z + Math.cos(a) * 0.46;
    this.glass.position.set(gx, world.groundAt(gx, gz, stool.seat ?? 2) + 0.075, gz); this.glass.visible = true;
  }
  private go(): void { if (!this.at) return; this.at = ''; this.ctx.npcs.dismiss('ayin'); this.ctx.npcs.dismiss('tang'); }

  private open(): void {
    const [a, b, c] = SONG.open, n = this.ctx.npcs.byId('ayin')!, rest = 'n_sitRest';
    const ok = this.ctx.scene.play(['ayin', 'tang'], [
      { pose: { ayin: rest, tang: 'n_listen' }, wait: 0.8 },
      { pose: { ayin: 'n_sitTalk' }, who: a[0], say: a[1], wait: 0.4 },
      { turn: { tang: 'ayin' }, pose: { ayin: rest, tang: 'n_talkB' }, who: b[0], say: b[1], wait: 0.4 },
      { pose: { ayin: 'n_sitTalk', tang: 'n_listen' }, who: c[0], say: c[1], wait: 0.8 },
      { pose: { ayin: rest, tang: 'n_groove' }, wait: 0.3 },
    ], n.pos, (whole) => { if (!whole) { this.rest = 4; return; } this.music(); }, 14);
    if (!ok) this.rest = 2;
  }
  private music(): void {
    const { npcs, synth } = this.ctx, him = npcs.byId('ayin')!, her = npcs.byId('tang')!, H = him.headAt(him.pos.clone()), T = her.headAt(her.pos.clone());
    this.duet = new Duet(synth, { x: H.x, y: H.y - 0.4, z: H.z }, T); this.played = 0;
    him.staged = her.staged = true;
    him.cue = { clip: 'n_strumSit' }; her.cue = { clip: 'n_groove' };
    this.ctx.audio.duck(0.12, this.duet.length + 4);
  }
  private playing(dt: number): void {
    const { npcs, player } = this.ctx, him = npcs.byId('ayin')!, her = npcs.byId('tang')!, d = this.duet!;
    npcs.watch(1);
    const was = this.played; this.played += dt;
    if (was < d.joins - 0.3 && this.played >= d.joins - 0.3) her.cue = { clip: 'n_shake', hold: ['shaker'] };
    const over = d.update(dt), gone = flat(player.pos, him.pos) > 26 || him.talking || her.talking;
    if (!over && !gone) return;
    this.duet = null; him.staged = her.staged = false; him.cue = her.cue = null;
    if (gone) { this.rest = 5; return; }                 // another time, from the start
    this.close();
  }
  private close(): void {
    const [a, b, c, d] = SONG.close, n = this.ctx.npcs.byId('ayin')!, rest = 'n_sitRest';
    this.ctx.scene.play(['ayin', 'tang'], [
      { pose: { ayin: rest, tang: 'n_behind' }, wait: 1 },
      { turn: { tang: 'ayin' }, who: a[0], say: a[1], wait: 0.7 },
      { pose: { ayin: 'n_sitTalk' }, who: b[0], say: b[1], wait: 0.6 },
      { pose: { ayin: rest, tang: 'n_laugh' }, who: c[0], say: c[1], wait: 0.8 },
      { pose: { ayin: 'n_sitTalk', tang: 'n_listen' }, who: d[0], say: d[1], wait: 0.6 },
      { pose: { ayin: rest, tang: 'n_heart' }, wait: 2.6 },
    ], n.pos, (whole) => { if (whole) this.all.finish(this.id); else this.rest = 5; }, 14);
  }

  /** Her drink has its place on the counter now, and some evenings she sits in. */
  later(dt: number): void {
    this.tray.on = false; this.tray.update(dt);
    if ((this.tick -= dt) > 0) return;
    this.tick = 1;
    const h = this.ctx.hour(), c = this.camp, d = Math.hypot(this.ctx.player.pos.x - c.x, this.ctx.player.pos.z - c.z);
    if (h > FROM && h < 20.6 && !this.ctx.weather.pouring && (this.at || this.ctx.weather.day % 2 === 0) && d < 110) { this.together(false); return; }
    this.go();
    const s = this.ctx.npcs.place('stall:drinks');
    if (s && !this.sold && flat(this.ctx.player.pos, s) > 12) {
      this.sold = true;
      const x = s.x + Math.sin(s.yaw) * 1.22 + Math.cos(s.yaw) * 0.86, z = s.z + Math.cos(s.yaw) * 1.22 - Math.sin(s.yaw) * 0.86;
      this.glass.position.set(x, this.ctx.world.groundAt(x, z, this.ctx.world.terrainAt(x, z) + 1.6) + 0.075, z); this.glass.rotation.y = s.yaw; this.glass.visible = true;
    }
  }
  private sold = false;
}
