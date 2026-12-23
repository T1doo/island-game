import { NEW_YEAR } from '../game/festival';

/**
 * The weather, and what is special about the night. One object, `game.weather`, decides; everything else (sky, sea, rain,
 * sound, islanders, animals) only reads it. No drawing here.
 *
 * Every day has a plan that follows from its number alone, so today already knows about tomorrow: the islanders can talk
 * about the shooting stars of the next night. About seven tenths of the time is clear, a shower takes two to three real
 * minutes whatever the length of a day, and the late afternoon clears up, so the sunset is what it always was.
 */
export type WeatherKind = 'clear' | 'cloudy' | 'shower' | 'storm' | 'mist';
export type NightEvent = 'meteors' | 'glow' | null;

export interface Spell { kind: WeatherKind; /** hour it begins */ at: number; /** real minutes it lasts, or... */ minutes?: number; /** ...the hour it ends */ until?: number }
export interface DayPlan { day: number; spells: Spell[]; night: NightEvent }

/** What the air is like. All 0..1 except `wind` and `swell`, where 1 is an ordinary day. */
export interface Air { cloud: number; gloom: number; rain: number; storm: number; mist: number; wind: number; swell: number }
const AIR: Record<WeatherKind, Air> = {
  clear: { cloud: 0, gloom: 0, rain: 0, storm: 0, mist: 0, wind: 1, swell: 1 },
  cloudy: { cloud: 0.62, gloom: 0.38, rain: 0, storm: 0, mist: 0, wind: 1.25, swell: 1.06 },
  shower: { cloud: 0.9, gloom: 0.68, rain: 0.62, storm: 0, mist: 0, wind: 1.5, swell: 1.14 },
  storm: { cloud: 1, gloom: 1, rain: 1, storm: 1, mist: 0, wind: 2.3, swell: 1.42 },
  mist: { cloud: 0.12, gloom: 0.12, rain: 0, storm: 0, mist: 1, wind: 0.45, swell: 0.9 },
};
/** Seconds for each of them to get most of the way to a new weather. */
const TAKES: Air = { cloud: 11, gloom: 9, rain: 6, storm: 7, mist: 14, wind: 9, swell: 22 };
const KEYS = Object.keys(TAKES) as (keyof Air)[];

export const WEATHER_NAMES: Record<WeatherKind, string> = { clear: '晴', cloudy: '多云', shower: '阵雨', storm: '雷雨', mist: '晨雾' };

/** A number 0..1 that only depends on the day and on what it is for. */
function dice(day: number, what: number): number {
  let h = Math.imul(day * 73856093 ^ what * 19349663, 0x5bd1e995);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The first days are laid out by hand: rain and a rainbow on the first afternoon, a thunderstorm on the third day. */
export function planOf(day: number): DayPlan {
  const d = (k: number) => dice(day, k), spells: Spell[] = [];
  const shower = (at: number, minutes: number, kind: WeatherKind = 'shower') => spells.push({ kind: 'cloudy', at: at - 0.7, until: at }, { kind, at, minutes });
  const rained = day > 1 && planOf0(day - 1) === 'wet';
  if ((rained && d(1) < 0.6) || d(2) < 0.14) spells.push({ kind: 'mist', at: 4.6, until: 8.4 + d(3) * 1.1 });
  const type = planOf0(day), late = 13 + d(4) * 0.9;
  if (type === 'wet') shower(late, 2 + d(5) * 0.7, day === 3 || (d(6) < 0.36 && day > 3) ? 'storm' : 'shower');
  else if (type === 'grey') { const at = 9.6 + d(7) * 2.5; spells.push({ kind: 'cloudy', at, until: at + 2.6 + d(8) * 2 }); }
  // the night: a moonless sea shines, and halfway between two of those nights stars fall
  const night: NightEvent = day % 8 === 6 || day % 8 === 2 ? 'glow' : day % 8 === 4 ? 'meteors' : null;
  if (!night && type !== 'wet' && d(9) < 0.3) shower(21.2 + d(10) * 0.6, 2.2, 'storm');
  return { day, spells, night };
}
function planOf0(day: number): 'wet' | 'grey' | 'fair' {
  if (day === 1) return 'wet';
  if (day === 2) return 'fair';
  if (day === 3) return 'wet';
  const r = dice(day, 0);
  return r < 0.44 ? 'wet' : r < 0.78 ? 'grey' : 'fair';
}

/** The plan of a day whose night has been promised to somebody (stories/Glow.ts): the sea shines, and no storm comes up. */
const promised = (p: DayPlan): DayPlan => ({ ...p, night: 'glow', spells: p.spells.filter((s) => s.at < 19) });

const STORE = 'island.weather.v1';
const approach = (from: number, to: number, dt: number, takes: number) => { const v = from + (to - from) * (1 - Math.exp(-dt * 2.3 / takes)); return Math.abs(v - to) < 0.0015 ? to : v; };
const ramp = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Weather {
  /** what it is at the moment (what it is turning into, during a change) */
  kind: WeatherKind = 'clear';
  /** the air right now, always on its way to `kind` */
  readonly air: Air = { ...AIR.clear };
  /** 0..1: how wet the ground is. Rises in the rain, dries in two or three minutes of sun. */
  wet = 0;
  /** 0..1 */
  rainbow = 0;
  /** days on the island, counted from 1; a new visit begins a new day */
  day = 1;
  plan: DayPlan;
  /** 'clear': always fine (the setting) */
  mode: 'auto' | 'clear' = 'auto';
  /** called when the weather turns, with what it turns into */
  readonly onTurn: ((kind: WeatherKind) => void)[] = [];
  /** called when a night with something special begins, and again when it is over */
  readonly onNight: ((what: NightEvent) => void)[] = [];
  private hour = -1;
  /** a weather the player asked for, and the real seconds it still lasts */
  private asked: { kind: WeatherKind; left: number } | null = null;
  private stood = 0;
  private event: NightEvent = null;
  /** length of a day in real minutes; 0 when time stands still */
  dayMinutes = 20;

  constructor(private persist: boolean) {
    if (persist) try { const s = JSON.parse(localStorage.getItem(STORE) ?? 'null'); if (s && s.day >= 1) { this.day = Math.floor(s.day) + 1; this.glows = s.glow ?? 0; } } catch { /* starts at day 1 */ }
    this.plan = this.planFor(this.day);
    this.save();
  }
  /** the day whose night the sea is going to shine whatever was planned; 0: none */
  private glows = 0;
  private planFor(day: number): DayPlan { return day === this.glows ? promised(planOf(day)) : planOf(day); }
  /** Before the night after next the sea is going to shine: tonight if it was to do so anyway and there is still time, else tomorrow. Returns the day. */
  promiseGlow(): number {
    const tonight = this.hour < 21 && this.plan.night === 'glow' ? this.day : 0, day = tonight || this.day + 1;
    if (!tonight && this.planFor(day).night !== 'glow') { this.glows = day; this.save(); }
    return day;
  }
  private save(): void { if (this.persist) try { localStorage.setItem(STORE, JSON.stringify({ day: this.day, ...(this.glows ? { glow: this.glows } : {}) })); } catch { /* private window */ } }

  get rain(): number { return this.air.rain; }
  get storm(): number { return this.air.storm; }
  /** raining hard enough to look for a roof */
  get pouring(): boolean { return this.air.rain > 0.22; }
  /** what tonight has in store; before six in the morning that is still last evening's night */
  get tonight(): NightEvent { return (this.hour >= 0 && this.hour < 6 ? this.planFor(this.day - 1) : this.plan).night; }
  get tomorrow(): DayPlan { return this.planFor(this.day + 1); }
  /** it is dark and something special is going on */
  get happening(): NightEvent { return this.event; }
  /** 0..1, 0 = new moon, 0.5 = full. The first night has a moon that is nearly full. */
  get moon(): number { const p = ((this.day - (this.hour >= 0 && this.hour < 12 ? 1 : 0) + 2) % 8 + 8) % 8 / 8; return p; }

  /** Another kind of weather, for a few minutes: the button in the handbook. */
  next(): WeatherKind {
    const order: WeatherKind[] = ['shower', 'storm', 'mist', 'cloudy', 'clear'], k = order[(order.indexOf(this.asked?.kind ?? this.kind) + 1) % order.length];
    this.ask(k);
    return k;
  }
  /** Make it this weather for so many real seconds, whatever the plan says. */
  ask(kind: WeatherKind, seconds = 170): void { this.asked = { kind, left: seconds }; this.turn(kind); }

  /** Skip the change: the sky is what it is going to be (after loading, and in tests). */
  settle(): void { Object.assign(this.air, AIR[this.kind]); this.wet = this.air.rain > 0 ? 1 : this.wet; }

  private planned(hour: number): WeatherKind {
    if (NEW_YEAR.on && (hour > 17 || hour < 2)) return 'clear';       // everybody is on the beach, waiting for the fireworks
    const perHour = this.dayMinutes > 0 ? this.dayMinutes / 24 : 1;
    let kind: WeatherKind = 'clear';
    for (const s of this.plan.spells) {
      // real minutes, but on short days the rain still has to be over before the sun goes down
      const end = s.until ?? s.at + Math.min(s.minutes! / perHour, 3.2);
      if (hour >= s.at && hour < end) kind = s.kind;
    }
    return kind;
  }

  private turn(kind: WeatherKind): void {
    if (kind === this.kind) return;
    this.kind = kind;
    for (const f of this.onTurn) f(kind);
  }

  /** The hour is about to be set to one of the next day. */
  tomorrowNow(): void { this.hour = 23.99; }

  update(dt: number, hour: number, sunHeight: number): void {
    if (this.hour >= 0 && hour < this.hour - 12) { this.day++; this.plan = this.planFor(this.day); this.save(); }
    const first = this.hour < 0, moving = Math.abs(hour - this.hour) > 1e-7;
    this.hour = hour;
    let want = this.planned(hour);
    // when time stands still a shower would never end: it lasts its few minutes, then the sun stays
    this.stood = moving ? 0 : this.stood + dt;
    if (this.stood > 170 && want !== 'mist' && want !== 'cloudy') want = 'clear';
    if (this.mode === 'clear') want = 'clear';
    if (this.asked) { this.asked.left -= dt; want = this.asked.kind; if (this.asked.left <= 0) this.asked = null; }
    this.turn(want);
    if (first) this.settle();

    const to = AIR[this.kind], a = this.air, was = a.rain;
    for (const k of KEYS) a[k] = approach(a[k], to[k], dt, TAKES[k]);
    // rain starts only once it has clouded over
    if (to.rain > 0 && a.cloud < 0.5) a.rain = Math.min(a.rain, was);
    this.wet = a.rain > 0.05 ? Math.min(1, this.wet + dt * a.rain / 14) : Math.max(0, this.wet - dt / 165);
    // a rainbow needs drops in the air behind you and the sun behind the clouds' edge, not too high
    const bow = ramp(0.3, 0.6, this.wet) * (1 - ramp(0.12, 0.42, a.gloom)) * (1 - ramp(0.1, 0.3, a.rain)) * ramp(0.03, 0.12, sunHeight) * (1 - ramp(0.5, 0.62, sunHeight));
    this.rainbow = approach(this.rainbow, bow, dt, 7);

    const dark = hour > 19.2 || hour < 4.6, event = dark ? this.tonight : null;
    if (event !== this.event) { this.event = event; for (const f of this.onNight) f(event); }
  }
}
