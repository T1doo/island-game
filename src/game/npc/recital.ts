import type { Synth } from '../play/Synth';
import { Keepsake } from './keepsake';
import type { Npc } from './Npc';
import { hertz, tidy, type Struck, type Tune } from './tune';

interface Kept { tune: Tune; /** not given back yet */ fresh: boolean; /** whether it is this evening's turn */ turn: boolean; times: number }
export interface RecitalHost {
  synth: Synth;
  persist: boolean;
  /** say something aloud; returns how long that takes, 0 if it is only written */
  call: (n: Npc, line: string) => number;
  /** it was given back to the end */
  done: () => void;
}
export const HEARD = '昨天听见有人弹这个。', AGAIN = '这一段，我还记得。', AFTER = '……大概，是这样。';
const AHEAD = 0.09, REST = { clip: 'n_sitRest' }, PLAY = { clip: 'n_strumSit' };

/**
 * What the player made up at a piano comes back the next evening: 阿音 breaks off by the campfire, says a word, picks the
 * tune out string by string, then plays it again with chords under it.
 */
export class Recital {
  private kept: Keepsake<Kept>;
  private who: Npc | null = null;
  private t = 0;
  private script: { at: number; act: () => void }[] = [];
  private next = 0;

  constructor(private host: RecitalHost) { this.kept = new Keepsake('island.tune.v1', host.persist); }

  /** The player got up from a piano. */
  heard(notes: readonly Struck[]): void {
    const tune = tidy(notes), was = this.kept.value;
    if (!tune) return;
    // the first one always comes back, later ones now and then
    this.kept.keep({ tune, fresh: true, turn: !was?.times || Math.random() < 0.4, times: was?.times ?? 0 });
  }

  get busy(): boolean { return this.who !== null; }

  /** `n`: whoever plays by the fire, `near`: how far the player is from them, `free`: nobody is saying anything else. */
  update(dt: number, hour: number, n: Npc | undefined, near: number, free: boolean): void {
    const k = this.kept;
    if (k.update(hour) && k.value) { k.value.turn = k.value.fresh ? k.value.turn || Math.random() < 0.4 : Math.random() < 0.12; k.save(); }
    if (this.who) { this.go(dt, near); return; }
    if (!n || !free || !k.value?.turn || !k.ripe || near > 11 || hour < 18 || hour > 23.2 || n.doing !== 'strumSit' || !n.playing) return;
    this.begin(n, k.value);
  }

  private begin(n: Npc, kept: Kept): void {
    const { tune } = kept, { synth, call } = this.host, e = tune.eighth, H = n.headAt(n.pos.clone()), x = H.x, y = H.y - 0.4, z = H.z;
    this.who = n; this.t = 0; this.next = 0; n.cue = REST;
    const s: Recital['script'] = this.script = [];
    s.push({ at: 1.6, act: () => { const long = call(n, kept.fresh ? HEARD : AGAIN); this.t -= Math.max(0, long - 2.2); } });
    let at = 5.2;
    s.push({ at: at - 0.5, act: () => { n.cue = PLAY; } });
    // once by itself, a little slower, as one looks for something on the strings
    const slow = e * 1.18, first = at;
    for (const m of tune.notes) s.push({ at: first + m.at * slow, act: () => synth.pluck(x, y, z, hertz(m.key), 0.85, this.late()) });
    at = first + tune.length * slow + e * 2;
    const again = at;
    for (const c of tune.chords) s.push({ at: again + c.at * e, act: () => synth.strum(x, y, z, c.strings.map(hertz), 0.42, false, this.late()) });
    for (const m of tune.notes) s.push({ at: again + m.at * e, act: () => synth.pluck(x, y, z, hertz(m.key), 1.15, this.late()) });
    at = again + tune.length * e;
    const last = tune.chords[tune.chords.length - 1];
    s.push({ at: at + e, act: () => { synth.strum(x, y, z, last.strings.map(hertz), 0.6, false, this.late(), 5); } });
    s.push({ at: at + e + 1.4, act: () => { n.cue = REST; } });
    s.push({ at: at + e + 3.2, act: () => { kept.fresh = false; kept.turn = false; kept.times++; this.kept.save(); this.host.done(); call(n, AFTER); } });
    s.push({ at: at + e + 7, act: () => this.end() });
    s.sort((a, b) => a.at - b.at);
  }
  /** Sounds are ordered a moment early, so that they come on the dot however uneven the frames are. */
  private late(): number { return Math.max(0, this.script[this.next].at - this.t); }

  private go(dt: number, near: number): void {
    const n = this.who!;
    if (n.talking || n.hidden || near > 34) { this.end(); return; }          // some other evening, from the start
    this.t += dt;
    for (let c = this.script[this.next]; c && c.at <= this.t + AHEAD; c = this.script[this.next]) { c.act(); this.next++; if (!this.who) return; }
  }
  private end(): void { if (this.who) this.who.cue = null; this.who = null; this.script = []; }
}
