import type { Chip } from '../../ui/TalkPanel';
import type { Shell } from '../play/Fireworks';
import { SUMMIT_DECK } from '../../world/summitGround';
import { WIND_LOOKOUT } from '../../world/WindLookout';
import { flat, type Progress, type Story, type StoryCtx } from './kit';
import type { Stories } from './Stories';
import { RING, VIEWS, type ViewId } from './tales';

/** a rocket: from where, how high, which shell and colours, how big */
type Launch = (x: number, y: number, z: number, height: number, shell: Shell, pal: number, size?: number, lean?: [number, number], quiet?: boolean) => void;

/** Where the two of them stand, he first, and where the sky opens behind them: always to the west, with the sun going down in between. */
interface View { him: [number, number]; her: [number, number]; y: number; sky: [number, number, number]; map: { x: number; z: number } }
const L = WIND_LOOKOUT, S = SUMMIT_DECK;
const SPOTS: Record<ViewId, View> = {
  cliffs: { him: [L.x - 3.35, L.z + 0.95], her: [L.x - 3.35, L.z + 1.95], y: L.y, sky: [L.x - 150, 12, L.z + 8], map: L },
  summit: { him: [S.x - 3.55, S.z + 0.35], her: [S.x - 3.55, S.z + 1.35], y: S.y, sky: [S.x - 150, 160, S.z + 10], map: S },
  lagoon: { him: [-340.2, 230.2], her: [-340.2, 231.2], y: NaN, sky: [-500, 0, 250], map: { x: -334, z: 232 } },
};
const IDS = Object.keys(SPOTS) as ViewId[];
/** when they are there, and from when on the light is right for it */
const FROM = 16.4, LOW = 17.45, TO = 19.7;
/** she looks out to sea */
const WEST = -Math.PI / 2;

/** 小林 looks at three places with the player, has one chosen for him, and asks 小雅 there at sunset. */
export class Ring implements Story {
  readonly id = 'ring';
  readonly first = 'look';
  private at: ViewId | null = null;
  private tick = 0;
  private rest = 0;
  private waiting = false;

  constructor(private ctx: StoryCtx, private all: Stories, private launch: Launch) {
    for (const v of Object.values(SPOTS)) if (Number.isNaN(v.y)) v.y = ctx.world.groundAt(v.him[0], v.him[1], 5);
  }

  private near(): ViewId | null { const n = this.ctx.npcs.byId('xiaolin'); return (n && this.at && Math.hypot(n.pos.x - SPOTS[this.at].him[0], n.pos.z - SPOTS[this.at].him[1]) < 6 && this.at) || null; }

  chips(who: string, p: Progress): Chip[] {
    const { tell } = this.ctx, to = (step: string) => this.all.to(this.id, step);
    if (who === 'xiaolin' && p.step === 'look') {
      const v = this.near();
      if (v && !p.got.includes(v)) return [{ kind: 'do', text: RING.here, act: () => { p.got.push(v); this.all.keep(); tell(RING.here, VIEWS[v].line + (p.got.length < IDS.length ? `|${RING.more}` : '')); } }];
      if (p.got.length >= IDS.length) return [{ kind: 'do', text: RING.pick, act: () => tell(RING.pick, RING.which, IDS.map((id) => ({
        kind: 'do', text: `${VIEWS[id].name}`, act: () => { p.pick = id; to('ask'); tell(`就${VIEWS[id].name}吧。`, RING.chosen); },
      }))) }];
    }
    if (who === 'xiaoya' && p.step === 'ask') return [{ kind: 'do', text: RING.invite, act: () => { to('dusk'); tell(RING.invite, RING.coming); } }];
    return [];
  }

  note(p: Progress): { text: string; at?: { name: string; x: number; z: number } } {
    const go = (id: ViewId) => ({ name: VIEWS[id].name, x: SPOTS[id].map.x, z: SPOTS[id].map.z }), left = IDS.filter((v) => !p.got.includes(v)), pick = p.pick as ViewId;
    if (p.step === 'look') return left.length
      ? { text: `小林想找一个地方，跟小雅说一句很重要的话。白天他会在${left.map((v) => VIEWS[v].name).join('、')}等我去看看。`, at: go(left[0]) }
      : { text: '三个地方都陪小林看过了。他拿不定主意，在等我替他选一个。' };
    if (p.step === 'ask') return { text: `小林选好了${VIEWS[pick].name}。他一开口就会露馅，得由我去请小雅。` };
    return { text: `小雅答应了，傍晚去${VIEWS[pick].name}看日落。天晴的话，太阳快下山的时候，他们会在那儿。`, at: go(pick) };
  }
  past(p: Progress): string { return `在${VIEWS[p.pick as ViewId]?.name ?? '海边'}，小雅说，我愿意。那天的晚霞里还放了烟花。`; }

  /** Dusk: the two of them come to the place that was chosen, unless it rains. */
  update(dt: number, p: Progress): void {
    this.rest -= dt;
    if ((this.tick -= dt) > 0 || this.ctx.scene.on) return;
    this.tick = 0.5;
    const { player, npcs, weather } = this.ctx, h = this.ctx.hour(), far = (v: ViewId) => flat(player.pos, SPOTS[v].map);
    if (p.step === 'look' && !p.aside && h > 5.5 && h < 21.5 && !weather.pouring) {
      // where the player is going he is already; and he stays there as long as they do
      const v = IDS.filter((id) => far(id) < 150 && (!p.got.includes(id) || id === this.at)).sort((a, b) => far(a) - far(b))[0];
      if (v && v !== this.at) { this.at = v; this.stand('xiaolin', SPOTS[v].him, SPOTS[v].y, WEST, 'gaze'); }
      if (v) return;
    }
    const v = p.pick as ViewId | undefined;
    if (p.step === 'dusk' && !p.aside && v && far(v) < 160 && h > FROM && h < TO && !weather.pouring) {
      const s = SPOTS[v];
      if (!this.waiting) {
        // she looks at the sea; behind her back he goes through his lines once more
        this.waiting = true; this.at = v;
        this.stand('xiaolin', s.him, s.y, Math.PI, 'propose'); this.stand('xiaoya', s.her, s.y, WEST, 'behind');
      }
      const him = npcs.byId('xiaolin')!, her = npcs.byId('xiaoya')!, close = Math.hypot(player.pos.x - s.him[0], player.pos.z - s.him[1]);
      if (h > LOW && close < 11 && Math.abs(player.pos.y - s.y) < 2.5 && this.rest < 0 && him.doing === 'propose' && her.doing === 'behind' && (player.state === 'ground' || player.state === 'pose')) this.ask(v);
      return;
    }
    this.go();
  }
  private stand(id: string, [x, z]: [number, number], y: number, yaw: number, act: 'gaze' | 'propose' | 'behind'): void { this.ctx.npcs.bring(id, { x, z, y, yaw }, act); }
  private go(): void {
    if (!this.at) return;
    this.at = null; this.waiting = false;
    this.ctx.npcs.dismiss('xiaolin'); this.ctx.npcs.dismiss('xiaoya');
  }

  /** The great question. */
  private ask(v: ViewId): void {
    const s = SPOTS[v], [a, b, c, d, e, f, g, h] = RING.scene, box = { clip: 'n_plea', hold: ['ringBox'] as const }, [fx, fy, fz] = s.sky, up = this.launch;
    const mid = { x: (s.him[0] + s.her[0]) / 2, z: (s.him[1] + s.her[1]) / 2 }, near = 0.175, sea = { x: mid.x - 20, z: mid.z };
    const shot = (u: number, height: number, shell: Shell, pal: number, size: number, quiet = false) => () => up(fx, fy, fz + u, height, shell, pal, size * 1.3, [0, u * 0.25], quiet);
    const ok = this.ctx.scene.play(['xiaolin', 'xiaoya'], [
      { pose: { xiaolin: 'n_think', xiaoya: 'n_behind' }, wait: 0.8 },
      { pose: { xiaoya: 'n_lookUp' }, who: a[0], say: a[1], wait: 0.4 },
      { turn: { xiaolin: 'xiaoya' }, pose: { xiaolin: 'n_talkA' }, who: b[0], say: b[1], wait: 0.3 },
      { turn: { xiaoya: 'xiaolin' }, pose: { xiaoya: 'n_listen', xiaolin: 'n_listen' }, who: c[0], say: c[1], wait: 0.4 },
      { pose: { xiaolin: 'n_talkB' }, who: d[0], say: d[1], wait: 0.2 },
      { pose: { xiaolin: box }, wait: 1.1 },
      { pose: { xiaoya: 'n_moved' }, wait: 0.7 },
      { who: e[0], say: e[1], wait: 1.5 },
      { pose: { xiaoya: 'n_given' }, who: f[0], say: f[1], wait: 0.6 },
      { pose: { xiaolin: 'n_heart', xiaoya: 'n_heart' }, wait: 0.7 },
      { go: { xiaolin: { x: mid.x, z: mid.z - near }, xiaoya: { x: mid.x, z: mid.z + near } }, pose: { xiaolin: 'n_embrace', xiaoya: 'n_embraceL' }, wait: 1.6 },
      { act: shot(-6, 62, 'peony', 0, 0.9), wait: 1.4 }, { act: shot(14, 74, 'willow', 2, 1), wait: 1.2 }, { act: shot(-22, 70, 'chrysanthemum', 7, 0.95, true), wait: 1.6 },
      { act: shot(4, 80, 'heart', 8, 1.15), wait: 3.4 },
      { go: { xiaolin: { x: mid.x, z: mid.z - 0.36 }, xiaoya: { x: mid.x, z: mid.z + 0.36 } }, pose: { xiaolin: 'n_listen', xiaoya: 'n_listen' }, wait: 0.5 },
      { pose: { xiaoya: 'n_talkA' }, who: g[0], say: g[1], wait: 0.4 },
      { pose: { xiaolin: 'e_surprise' }, who: h[0], say: h[1], wait: 0.2 },
      { act: shot(18, 72, 'ring', 5, 0.9), pose: { xiaolin: 'n_laugh', xiaoya: 'n_laugh' }, wait: 2 },
      { act: shot(-10, 78, 'heart', 8, 1), turn: { xiaolin: sea, xiaoya: sea }, pose: { xiaolin: 'n_akimbo', xiaoya: 'cheer' }, wait: 2 },
      { act: shot(8, 70, 'glitter', 5, 1.05), pose: { xiaoya: 'n_lookUp' }, wait: 3 },
    ], { ...mid, y: s.y }, (whole) => { if (whole) { this.all.finish(this.id); this.tick = 0; } this.rest = 4; });
    if (!ok) this.rest = 2;
  }

  /** He need not rehearse any more. */
  after(): void {
    const him = this.ctx.npcs.byId('xiaolin');
    for (const s of him?.def.day ?? []) if (s.do === 'propose') s.do = 'photo';
    for (const id of ['xiaolin', 'xiaoya']) this.ctx.npcs.byId(id)?.dressed();
  }
  /** They stay and look at the sea until the player has gone, or until it is dark. */
  later(dt: number, p: Progress): void {
    if (!this.at || (this.tick -= dt) > 0) return;
    this.tick = 1;
    const h = this.ctx.hour(), s = SPOTS[p.pick as ViewId];
    if (this.waiting) { this.waiting = false; const m = (s.him[1] + s.her[1]) / 2; this.stand('xiaolin', [s.him[0], m - 0.36], s.y, WEST, 'gaze'); this.stand('xiaoya', [s.him[0], m + 0.36], s.y, WEST, 'behind'); }
    if (flat(this.ctx.player.pos, s.map) > 90 || h > 20.4 || h < FROM) this.go();
  }
}
