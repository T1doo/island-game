import type { Player } from '../../player/Player';
import type { Chip } from '../../ui/TalkPanel';
import type { Offer } from '../Interact';
import { G } from '../../render/globals';
import { flat, type Progress, type Story, type StoryCtx } from './kit';
import type { Stories } from './Stories';
import { GLOW } from './tales';

/** from the shore end of the pier: where he stands to look, right at the front, clear of the rods */
const FRONT = { x: -0.55, z: 52.1 };

/** 陈伯 has waited for the shining sea for fifty years. The player fetches him when it comes; he tells the one story he has kept, and gives his lamp away. */
export class Glow implements Story {
  readonly id = 'glow';
  readonly first = 'wait';
  private at: '' | 'bench' | 'front' = '';
  /** he has got there */
  private lit = false;
  private tick = 0; private rest = 0;
  private front: { x: number; z: number };

  constructor(private ctx: StoryCtx, private all: Stories) { const p = ctx.world.meta.landmarks.pier; this.front = { x: p.x + FRONT.x, z: p.z + FRONT.z }; }

  /** Nobody has to wait long: before the night after next the sea is going to shine. */
  begin(p: Progress): void { p.day = this.ctx.weather.promiseGlow(); }

  private get shining(): boolean { return this.ctx.weather.happening === 'glow'; }

  chips(who: string, p: Progress): Chip[] {
    if (who !== 'chenbo') return [];
    if (p.step === 'wait' && this.shining) return [{ kind: 'do', text: GLOW.call, act: () => { this.all.to(this.id, 'walk'); this.ctx.tell(GLOW.call, GLOW.up); } }];
    if (p.step === 'gift') { const text = this.at === 'front' ? GLOW.see : GLOW.ask; return [{ kind: 'do', text, act: () => this.give(text) }]; }
    return [];
  }
  private give(said: string): void {
    this.ctx.tell(said, GLOW.gift, [{ kind: 'do', text: GLOW.take, act: () => { this.all.finish(this.id); this.ctx.tell(GLOW.take, GLOW.thanks); } }]);
  }

  /** After his story he stands there with the lamp in his hand. */
  offer(player: Player, p: Progress): Offer | null {
    const n = this.ctx.npcs.byId('chenbo');
    if (p.step !== 'gift' || !n || this.at !== 'front' || this.ctx.scene.on || player.state !== 'ground' || flat(player.pos, n.pos) > 2.6 || Math.abs(player.pos.y - n.pos.y) > 1) return null;
    return { text: GLOW.see, at: null, act: () => { this.ctx.talk('chenbo'); this.give(''); } };
  }

  note(p: Progress): { text: string; at?: { name: string; x: number; z: number } } {
    const { pier } = this.ctx.world.meta.landmarks, at = { name: '老栈桥', x: pier.x, z: pier.z };
    if (p.step === 'wait') return { text: this.shining ? '海亮了！陈伯就坐在栈桥头的长椅上，快去叫他。' : '陈伯想再看一次会发光的海。他说这几天夜里也许就有。天黑以后去海边看看，亮了就去栈桥头叫他。', at };
    if (p.step === 'walk') return { text: '夜里海亮起来的时候，陪陈伯走到栈桥的最前头去。', at };
    return { text: '陈伯的故事讲完了。他手里提着一盏旧船灯，好像有话要跟我说。', at };
  }
  past(): string { return '海亮的那一夜，陈伯讲完了他最后一个故事。那盏老船灯，现在归我了。'; }

  /** Where he stands the whole sea lights up, further and further out; it fades once they have gone. */
  private sea(dt: number, on: boolean): void {
    const s = G.uShoal.value;
    if (!on && s.w === 0) return;
    if (s.w === 0) s.set(this.front.x, this.front.z + 6, 5, 0);
    s.w = Math.min(1, Math.max(0, s.w + dt * (on ? 0.25 : -0.12)));
    s.z = Math.min(120, s.z + dt * (3 + s.z * 0.07));
  }

  update(dt: number, p: Progress): void {
    this.sea(dt, this.at === 'front' && this.shining && (this.lit ||= this.ctx.npcs.byId('chenbo')?.doing === 'gaze'));
    this.rest -= dt;
    if ((this.tick -= dt) > 0 || this.ctx.scene.on) return;
    this.tick = 0.5;
    const { npcs, player, weather } = this.ctx, n = npcs.byId('chenbo');
    if (!n || p.aside) { this.go(); return; }
    // a night that nobody came is no loss: there is another one soon
    if (p.step !== 'gift' && !this.shining && weather.day > p.day) { p.day = weather.promiseGlow(); this.all.keep(); }
    if (p.step === 'gift') {
      if (this.at !== 'front') return;                                 // on a later day he has it with him wherever he is
      if (flat(player.pos, n.pos) > 45) this.go();
      return;
    }
    if (!this.shining) { this.go(); return; }
    if (p.step === 'wait') { this.stand('bench'); return; }
    this.stand('front');
    if (this.rest < 0 && n.doing === 'gaze' && flat(player.pos, n.pos) < 6.5 && Math.abs(player.pos.y - n.pos.y) < 1.5 && (player.state === 'ground' || player.state === 'pose')) this.tell();
  }
  private stand(where: 'bench' | 'front', act: 'gaze' | 'lamp' = 'gaze'): void {
    if (this.at === where && act === 'gaze') return;
    this.at = where;
    const { npcs, world } = this.ctx, bench = npcs.place('pier:bench');
    if (where === 'bench') { if (bench) npcs.bring('chenbo', bench, 'sit'); } else npcs.byId('chenbo')?.invite({ spot: { ...this.front, y: world.groundAt(this.front.x, this.front.z, 2), yaw: 0 }, act });
  }
  private go(): void {
    if (!this.at) return;
    this.at = ''; this.lit = false;
    this.ctx.npcs.dismiss('chenbo');
  }

  private tell(): void {
    const s = GLOW.scene, n = this.ctx.npcs.byId('chenbo')!, far = { x: this.front.x, z: this.front.z + 30 }, me = this.ctx.player.pos;
    const say = (k: number) => ({ who: s[k][0], say: s[k][1] });
    this.ctx.scene.play(['chenbo'], [
      { turn: { chenbo: far }, pose: { chenbo: 'n_behind' }, wait: 2.2 },
      { ...say(0), wait: 1.2 },
      { turn: { chenbo: me }, pose: { chenbo: 'n_talkA' }, ...say(1), wait: 0.5 },
      { turn: { chenbo: far }, pose: { chenbo: 'n_point' }, ...say(2), wait: 0.8 },
      { pose: { chenbo: 'n_behind' }, ...say(3), wait: 0.4 },
      { pose: { chenbo: 'n_think' }, ...say(4), wait: 0.6 },
      { pose: { chenbo: 'n_behind' }, ...say(5), wait: 2.2 },
      { pose: { chenbo: 'wave' }, wait: 1.2 },
      { ...say(6), pose: { chenbo: 'n_bow' }, wait: 2.4 },
      { turn: { chenbo: me }, pose: { chenbo: 'n_listen' }, ...say(7), wait: 0.6 },
    ], n.pos, (whole) => { this.rest = 3; this.tick = 0; if (whole) { this.all.to(this.id, 'gift'); this.stand('front', 'lamp'); } }, 16);
  }

  after(): void { this.ctx.npcs.byId('chenbo')?.dressed(); }

  /** Until the player has gone he stays and looks. */
  later(dt: number): void {
    this.sea(dt, this.at === 'front' && this.shining);
    if (!this.at || (this.tick -= dt) > 0) return;
    this.tick = 1;
    const n = this.ctx.npcs.byId('chenbo');
    if (!n || flat(this.ctx.player.pos, n.pos) > 45 || !this.shining) this.go();
  }
}
