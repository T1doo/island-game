import * as THREE from 'three';
import type { ThingId } from './wear';
import type { AudioSystem } from '../../audio';
import type { Player } from '../../player/Player';
import { Bubbles } from '../../ui/Bubbles';
import type { Weather } from '../../world/Weather';
import type { World } from '../../world/World';
import type { Campfire } from '../Campfire';
import type { Offer } from '../Interact';
import type { Models } from '../play/kit';
import { Synth } from '../play/Synth';
import { CHATTER, fits, type Exchange } from './chatter';
import { holds } from './facts';
import { COMMON, ORDERS, SERVED } from './common';
import { CALL, GATHER, HOME, HOORAY, NIGHTLY, TONIGHT, bayDay, nightOf, type Night } from './bayNight';
import { COUNT, FESTIVE, FROM, HAPPY, SOON, TO, WISHES, festiveDay } from './newYear';
import { Boards, spotAt } from './boards';
import type { Stool } from '../parlour/rival';
import { Nav, type Rect } from './Nav';
import { Npc, type NpcFrame } from './Npc';
import { hangPictures } from './paintings';
import { PEOPLE, type ActId } from './people';
import { Recital } from './recital';
import { Sitting, type Likeness } from './sitting';
import { REACTIONS } from './react';
import { fondly } from '../stories/tales';
import { HAVENS, OWN, REACH } from './shelter';
import type { Spot, Spots } from './Spots';
import { Voices } from './Voices';
import { SKY_LINES, type Occasion } from './weatherLines';
import { WEEK_LINES, WEEK_TALK, weekDay, weekParts } from './weekDays';
import type { DayKind } from '../days/almanac';
import { SEVEN } from '../../world/SevenDays';

/** seconds left for the wave after somebody has looked back into the telescope */
const WAVE = 3.2;
export interface IslandersHost {
  world: World; player: Player; models: Models; audio: AudioSystem; camera: THREE.PerspectiveCamera; spots: Spots;
  campfire: Campfire;
  /** one of the New Year's nights: they come to the beach (newYear.ts) */
  newYear: boolean;
  /** which of the seven days it is on 七日滩, on the day with this number */
  week: (day: number) => DayKind;
  /** ring the bell somebody stands at (see Instruments.ringBy) */
  ring: (at: THREE.Vector3, who: Npc['character'], holds: () => boolean) => void;
  /** keep things from visit to visit? */
  persist: boolean;
  likeness: Likeness;
  /** something others may talk about later (see news.ts) */
  happened: (what: string) => void;
  mobile: boolean; weather: Weather; hour: () => number; camYaw: () => number;
  /** lamp light (colour times strength) at a place in a building */
  lampLight: (building: string, at: THREE.Vector3, out: THREE.Color) => THREE.Color;
  /** where people work in a building; null while its data are not there */
  /** the places at the boards of a building; null while its data are not there */
  boards: (building: string) => [Stool, Stool][] | null;
  workplaces: (building: string) => { role: string; at: THREE.Vector3; yaw: number; path?: THREE.Vector3[]; seat?: number }[] | null;
  /** the rows on the tea hill */
  teaRows: () => readonly { x: number; y: number; z: number; yaw: number }[];
}

const LIGHT = new THREE.Color();
interface Speech { text: string; left: number }
/** C, Am, F, G on a ukulele, strings from the thumb side */
const CHORDS = [[392.0, 261.63, 329.63, 523.25], [440.0, 261.63, 329.63, 440.0], [440.0, 261.63, 349.23, 440.0], [392.0, 293.66, 392.0, 493.88]];
/** which of the eighths of a bar are struck, and which way: down, down-up, up-down-up */
const STRUM = [1, 0, 1, -1, 0, -1, 1, -1], EIGHTH = 0.288;
const V = new THREE.Vector3(), H = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4();
const strip = (line: string) => line.replace(/\[[^\]]\]/g, '').split('|')[0];
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

/**
 * The people of the island: who is where, how much of each is drawn, and the small talk that goes on whether or not
 * anybody asked. Conversations with the player are in Talk.ts.
 */
export class Islanders {
  readonly group = new THREE.Group();
  readonly all: Npc[];
  readonly synth: Synth;
  readonly voices: Voices;
  readonly nav: Nav;
  readonly ready: Promise<void>;
  /** set by the game: start a conversation */
  onTalk: (npc: Npc) => void = () => {};
  /** set by the game: no greetings and names while something else has the screen */
  quiet = false;
  private bubbles = new Bubbles();
  private says = new Map<Npc, Speech>();
  private greeted = new Map<Npc, number>();
  private frustum = new THREE.Frustum();
  private ball = new THREE.Sphere();
  private frame: NpcFrame;
  private time = 0;
  private hush = 6;
  private chat: { what: Exchange; people: Npc[]; at: number; left: number; /** how long the next words may still be waited for */ patience: number } | null = null;
  /** when each exchange was last heard: the one that has rested longest comes next */
  private chatted = new Map<Exchange, number>();
  private beats = new Map<Npc, { t: number; n: number }>();
  private order: Npc[];

  constructor(private host: IslandersHost) {
    const { world, models } = host;
    this.nav = new Nav(world);
    this.synth = new Synth(host.audio);
    this.voices = new Voices(host.audio, host.mobile ? 20 : 48);
    // two places between the rows of tea, on the uphill side with the sea before her: the row nearest to a point on the hill
    for (const [name, x, z, side] of [['tea:morning', 405.2, 119.1, 1], ['tea:afternoon', 377.1, 142.5, 1]] as const) {
      const rows = host.teaRows(); if (!rows.length) break;
      const b = rows.reduce((a, o) => (Math.hypot(o.x - x, o.z - z) < Math.hypot(a.x - x, a.z - z) ? o : a)), yaw = b.yaw + (side > 0 ? Math.PI : 0);
      host.spots.named.set(name, { x: b.x - Math.sin(yaw) * 0.72, y: b.y, z: b.z - Math.cos(yaw) * 0.72, yaw });
    }
    this.all = PEOPLE.map((p) => new Npc(p, world, this.nav, host.spots.named, models, host.mobile ? 256 : 512));
    if (host.newYear) for (const n of this.all) n.plan(festiveDay(n.def.id, n.def.day) ?? n.def.day);
    this.order = [...this.all];
    for (const n of this.all) {
      this.group.add(n.character.root);
      n.seatTaken = (x, z) => host.player.state === 'pose' && Math.hypot(host.player.pos.x - x, host.player.pos.z - z) < 0.75;
      this.bubbles.add(n.def.id, n.persona.name, n.persona.role);
      n.onStep = (clip) => { if (clip === 'bellPullR') host.ring(n.pos, n.character, () => n.at('bellPullR')); };
    }
    this.boards = new Boards({ all: this.all, met: (n) => this.met(n), playerHead: () => this.frame.playerHead, call: (n, line, quiet) => (quiet ? this.speak(n, line) : this.call(n, line)) });
    this.recital = new Recital({ synth: this.synth, persist: host.persist, call: (n, line) => this.call(n, line), done: () => host.happened('tune.back') });
    this.sitting = new Sitting({ easel: host.spots.easel, persist: host.persist, mobile: host.mobile, likeness: host.likeness, call: (n, line) => this.call(n, line), tell: (what) => host.happened(`portrait.${what}`) });
    hangPictures(this.group, host.spots.easel, (x, z) => world.terrainAt(x, z), this.sitting.easel);
    host.weather.onTurn.push((kind) => { if (kind === 'shower' || kind === 'storm') this.wasRaining = true; });
    this.frame = { haven: (n) => this.haven(n), hour: 0, time: 0, eye: new THREE.Vector3(), player: host.player.pos, playerHead: new THREE.Vector3(), lens: null, sees: (p, r) => { this.ball.center.set(p.x, p.y + 0.9, p.z); this.ball.radius = r; return this.frustum.intersectsSphere(this.ball); } };
    this.ready = Promise.all(this.all.map((n) => n.ready)).then(() => { this.isReady = true; });
  }
  readonly recital: Recital;
  readonly boards: Boards;
  readonly sitting: Sitting;
  private isReady = false;
  private asked = 0;

  /** A picture is being composed from here (null: no longer): those close by look over and smile. */
  set lens(at: THREE.Vector3 | null) { this.frame.lens = at; }

  byId(id: string): Npc | undefined { return this.all.find((n) => n.def.id === id); }

  /** Is there anything of a person at `p` in the picture? */
  sees(p: { x: number; y: number; z: number }, r = 2): boolean { return this.frame.sees(P.set(p.x, p.y, p.z), r); }
  /** Would the player notice somebody appear or vanish at `p`? */
  private catches(p: { x: number; y: number; z: number }): boolean { const c = this.host.player.pos; return Math.hypot(p.x - c.x, p.z - c.z) < (this.host.camera.fov < 20 ? 400 : 75) && this.sees(p); }
  /** Those who are wanted somewhere and are not there yet. */
  private wanted = new Map<Npc, Spot>();
  /** Somebody is wanted at a place (stories/): as soon as nobody sees them go or come they are there, else they walk. */
  bring(id: string, spot: Spot, act: ActId): Npc | undefined {
    const n = this.byId(id);
    if (!n || n.away) return undefined;
    n.invite({ spot, act });
    this.wanted.set(n, spot);
    this.fetch();
    return n;
  }
  private fetch(): void {
    for (const [n, spot] of this.wanted) {
      if (Math.hypot(n.pos.x - spot.x, n.pos.z - spot.z) < 3) { this.wanted.delete(n); continue; }
      const y = spot.y ?? this.host.world.terrainAt(spot.x, spot.z);
      if (n.talking || n.cue || !n.hidden && (n.distance < 40 || this.catches(n.pos)) || this.catches({ x: spot.x, y, z: spot.z })) continue;
      n.warp(this.host.hour());
      this.wanted.delete(n);
    }
  }
  /** A place by its name. */
  place(name: string): Spot | undefined { return this.host.spots.named.get(name); }
  /** Back to the day's business; at once when nobody is looking. */
  dismiss(id: string): void {
    const n = this.byId(id);
    if (!n) return;
    this.wanted.delete(n);
    n.invite(null);
    if (!n.talking && !n.cue && n.distance > 40 && !this.catches(n.pos)) n.warp(this.host.hour());
  }

  // ---------------------------------------------------------------- people with a post in a building
  /** Put those who work in a building where its data say, as soon as those are there. */
  private employ(): void {
    const named = this.host.spots.named;
    if (!named.has('grove:boardA')) { const all = this.host.boards('grove'), last = all?.[all.length - 1]; if (last) { named.set('grove:boardA', spotAt(last[0])); named.set('grove:boardB', spotAt(last[1])); } }
    // 云婆婆 has more than one place in the tea house, and a visit to 青禾, so she is nobody's staff: they are simply places by name
    for (const [house, last] of [['teahill', 'rest'], ['grove', 'guest']]) if (!named.has(`${house}:${last}`)) for (const w of this.host.workplaces(house) ?? []) named.set(`${house}:${w.role}`, { x: w.at.x, y: w.at.y, z: w.at.z, yaw: w.yaw, seat: w.seat });
    for (const n of this.all) {
      const post = n.def.post;
      if (!post || n.employed) continue;
      const w = this.host.workplaces(post.building)?.filter((s) => s.role === post.role)[post.n ?? 0];
      if (!w) continue;
      const { up = 0, side = 0 } = post, sin = Math.sin(w.yaw), cos = Math.cos(w.yaw);
      this.host.spots.named.set(`${post.building}:${post.role}${post.n ?? ''}`, { x: w.at.x + sin * up + cos * side, y: w.at.y, z: w.at.z + cos * up - sin * side, yaw: w.yaw });
      if (w.path && w.path.length > 1) n.round = w.path;
      n.employed = true;
    }
  }
  private colleague(building: string, role: string): Npc | undefined {
    const all = this.all.filter((n) => n.employed && n.def.post?.building === building && n.def.post.role === role);
    return all[Math.floor(Math.random() * all.length)];
  }

  /** Something was ordered at a table: the kitchen or the bar calls it out, and the waiter comes over with the tray. Returns how many seconds that takes. */
  ordered(at: THREE.Vector3, building: string, dishes: { name: string; kind: 'food' | 'drink' }[]): number {
    for (const [role, { kind, lines }] of Object.entries(ORDERS)) {
      const n = this.colleague(building, role), d = dishes.find((x) => x.kind === kind);
      if (n && d && !n.talking) this.call(n, pick(lines).replace('%', d.name), 3);
    }
    const w = this.colleague(building, 'waiter');
    if (!w || w.talking || Math.abs(w.pos.y - at.y) > 2) return 0;
    return w.bring(at, () => { this.call(w, pick(SERVED[building] ?? SERVED.other), 3); this.met(w); });
  }

  /** The player's houses changed. */
  rebuilt(houses: Rect[]): void { this.nav.rebuilt(houses); for (const n of this.all) n.rebuilt(); }

  /** Is somebody sitting here (or about to)? */
  readonly seated = (x: number, z: number): boolean => this.all.some((n) => n.holds(x, z));

  /** Everything of everybody at once, for the warm-up pass behind the splash; returns how to undo it. */
  warm(): () => void {
    const was = this.all.map((n) => n.detail);
    for (const n of this.all) n.showAll(true);
    return () => this.all.forEach((n, i) => { n.showAll(false); n.setDetail(was[i]); });
  }

  /** The light models stand in for people while the shadow map is drawn. */
  shadow(on: boolean): void { for (const n of this.all) if (n.detail === 2) n.shadow(on); }

  /** Somebody to talk to in front of the player. */
  offer(player: Player): Offer | null {
    if (!this.isReady || player.state !== 'ground') return null;
    let best: Npc | null = null, near = 9;
    for (const n of this.all) {
      if (!n.about || n.staged || n.led || Math.abs(n.pos.y - player.pos.y) > 1.3) continue;
      const dx = n.pos.x - player.pos.x, dz = n.pos.z - player.pos.z, d = Math.hypot(dx, dz);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - player.yaw), Math.cos(Math.atan2(dx, dz) - player.yaw)));
      // of two people side by side, the one the player looks at
      if (d < 2.5 && (off < 1.15 || d < 0.9) && d + off < near) { near = d + off; best = n; }
    }
    if (!best) return null;
    const n = best;
    if (n.asleep) return { text: `${n.persona.name}睡着了`, at: null, act: () => this.say(n, 'Zzz……', 3) };
    return { text: `和${n.persona.name}聊聊`, at: null, act: () => this.onTalk(n) };
  }

  say(n: Npc, text: string, seconds = 1.6 + text.length * 0.16): void { this.says.set(n, { text, left: seconds }); }
  /** Say it aloud, too; the bubble stays for as long as that takes. */
  call(n: Npc, text: string, seconds?: number, volume = 0.9): number {
    const long = this.voices.say(n.def.id, text, this.mouth(n), volume);
    this.say(n, text, long ? Math.max(long + 0.5, seconds ?? 0) : seconds);
    return long;
  }
  /** Somebody at work says something to the player across the room, if they are there and near enough. */
  callOver(id: string, line: string, within: number): void {
    const n = this.all.find((q) => q.def.id === id);
    if (n?.about && !n.talking && !n.asleep && this.toPlayer(n) < within) this.call(n, strip(line), 3);
  }
  /** A page of the conversation with the player. Returns how long it takes, 0 if it is only written. */
  speak(n: Npc, line: string): number { return this.voices.say(n.def.id, line, this.mouth(n), 1, 0.45); }
  private mouth(n: Npc): () => THREE.Vector3 { return () => n.headAt(V); }
  hushAll(): void { this.says.clear(); this.endChat(); this.voices.hush(); }

  update(dt: number): void {
    if (!this.isReady) return;
    this.time += dt;
    const { camera, player } = this.host, f = this.frame, mobile = this.host.mobile;
    f.hour = this.host.hour(); f.time = this.time;
    camera.updateMatrixWorld();
    f.eye.copy(camera.position);
    f.playerHead.set(player.pos.x, player.pos.y + player.character.height * 0.92, player.pos.z);
    this.frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.synth.listen(player.pos.x, player.pos.y + 1.4, player.pos.z, this.host.camYaw());
    this.voices.listen(player.pos.x, player.pos.y + 1.4, player.pos.z, this.host.camYaw());
    this.voices.update(dt);
    this.nav.update(mobile ? 60 : 120);
    if (this.time > this.asked) { this.asked = this.time + 1; this.employ(); if (this.wanted.size) this.fetch(); }
    f.pouring = this.host.weather.pouring;
    this.evening(f.hour);
    for (const n of this.all) if (n.away) { n.hidden = true; n.distance = 1e9; } else { if (n.distance === 1e9) n.hidden = false; n.think(dt, f); }
    this.bump(player);
    this.react(player);

    // the nearest few in full, others simplified, nobody that is out of the picture
    this.order.sort((a, b) => a.distance - b.distance);
    let full = mobile ? 4 : 7;
    const under = !!this.host.world.under?.active;          // in the cave: only those who came along
    const reach = mobile ? 15 : 24, far = mobile ? 110 : 170, lens = camera.fov < 20 ? 40 / camera.fov : 1;       // a telescope brings them nearer
    this.spied(dt, lens > 1);
    for (const n of this.order) {
      let d = 0;
      if (!n.hidden && (n.led || !under) && n.distance / lens < (n.def.post ? 55 : far) && (n.talking || f.sees(n.pos, n.distance < 40 ? 3.2 : 1.6))) {
        d = 1;
        // a little further out before somebody who is drawn in full loses it again
        if (full > 0 && n.distance / lens < (n.detail === 2 ? reach * 1.15 : reach)) { d = 2; full--; }
      }
      if (n === this.glass.who && !n.hidden) d = 2;
      n.setDetail(d);
      if (d > 0) n.animate(dt, f);
      if (n === this.five?.who) this.slap(n, player);
      if (d > 0 && n.def.post) n.glow(this.host.lampLight(n.def.post.building, n.pos, LIGHT), 1 - THREE.MathUtils.smoothstep(n.pos.distanceTo(player.pos), 2, 6), 1 - Math.exp(-dt * 6));
    }
    this.tendFire();
    const free = !this.quiet && !this.chat, bard = this.byId('ayin'), painter = this.byId('miduo');
    this.boards.update(dt);
    this.recital.update(dt, f.hour, bard, bard ? this.toPlayer(bard) : 1e9, free);
    this.sitting.update(dt, f.hour, painter, player, free);
    if (this.recital.busy) this.hush = Math.max(this.hush, 1);           // nobody talks over it
    this.smallTalk(dt);
    this.music(dt);
  }

  /** Whoever gets to the camp first in the evening lights the fire, once; the last to leave puts it out. */
  private tendFire(): void {
    const fire = this.host.campfire, h = this.host.hour(), evening = h > 18 || h < 4;
    if (!evening) { if (this.fire === 'ours') fire.set(false); this.fire = ''; return; }
    const there = this.all.some((n) => n.mode === 'stay' && !n.hidden && Math.hypot(n.pos.x - fire.at.x, n.pos.z - fire.at.z) < 4.5);
    if (there && !this.fire) { this.fire = fire.lit ? 'theirs' : 'ours'; fire.set(true); }
    else if (!there && this.fire === 'ours' && h < 18.2) { fire.set(false); this.fire = 'out'; }
  }
  private fire: '' | 'ours' | 'theirs' | 'out' = '';

  /** People are not walked through. */
  private bump(player: Player): void {
    if (player.state !== 'ground' && player.state !== 'air') return;
    for (const n of this.all) {
      if (n.hidden || n.distance > 30) continue;
      const dx = player.pos.x - n.pos.x, dz = player.pos.z - n.pos.z, d = Math.hypot(dx, dz), r = 0.5 * Math.min(1, (n.def.size ?? 1) + 0.12);
      if (d >= r || d < 1e-4 || Math.abs(player.pos.y - n.pos.y) > 1.3) continue;
      V.set(n.pos.x + (dx / d) * r, player.pos.y, n.pos.z + (dz / d) * r);
      if (!this.host.world.blocked(V.x, V.z, 0.25, player.pos.y)) { player.pos.x = V.x; player.pos.z = V.z; }
    }
  }

  // ---------------------------------------------------------------- answering what the player does
  private seen = 0;
  /** what the player keeps doing and somebody joined in with */
  private joined = '';
  private five: { who: Npc; since: number; clapped: boolean } | null = null;

  /** Somebody with binoculars of their own notices the telescope that rests on them: they look back, straight into it, and wave. */
  private spied(dt: number, scope: boolean): void {
    const g = this.glass;
    if (!scope) { g.stare = 0; g.luck = -1; g.who = null; this.sharp = null; return; }
    if (g.who) {
      const was = g.left; g.left -= dt;
      if (was > WAVE && g.left <= WAVE) g.who.respond('wave', 0, 0.1);
      if (g.left < 0) { g.who = null; this.sharp = null; }
      return;
    }
    if (g.luck < 0) g.luck = Math.random();
    if (g.met && g.luck > 0.35) return;                         // the first time for certain, now and then after that
    const c = this.host.camera, to = c.getWorldDirection(P);
    const n = this.all.find((o) => o.owns('binoculars') && o.free && o.distance > 30 && V.copy(o.pos).setY(o.pos.y + 1.4).sub(c.position).normalize().dot(to) > 0.9994);
    g.stare = n ? g.stare + dt : 0;
    if (!n || g.stare < 0.7) return;
    n.respond('n_glass', 5.2, 0.8, null, ['binoculars']);
    g.who = n; g.left = WAVE + 6; g.met = true; g.luck = 1;
    this.sharp = n.pos;
    this.host.happened('glass.back');
  }
  /** whom the telescope is brought to bear on, for as long as they look back */
  sharp: THREE.Vector3 | null = null;
  private glass: { stare: number; luck: number; left: number; met: boolean; who: Npc | null } = { stare: 0, luck: -1, left: 0, met: false, who: null };

  /** Whoever is near and has seen it answers a wave, claps for a somersault, dances along. */
  private react(player: Player): void {
    const going = player.posing ?? '', e = player.emote;
    if (this.joined && going !== this.joined) { this.joined = ''; for (const n of this.all) n.enough(); }
    if (this.five && this.time - this.five.since > 4) this.five = null;
    let name = '';
    if (e && e.at !== this.seen) { this.seen = e.at; name = e.name; }
    else if (going === 'dance' && this.joined !== 'dance') name = 'dance';      // with its own key rather than from the wheel
    if (this.joined === 'dance' && player.character.danceClip !== this.step) this.follow(player);
    if (!name || this.quiet) return;
    if (name === 'e_highfive') { this.highFive(player); return; }
    const what = REACTIONS[name];
    if (!what) return;
    if (what.along && this.joined !== name) { this.joined = name; this.partners.length = 0; }
    const near = this.order.filter((n) => n.free && this.toPlayer(n) < what.near && this.notices(n, player)).sort((a, b) => this.toPlayer(a) - this.toPlayer(b)).slice(0, what.many);
    if (near.some((n) => this.chat?.people.includes(n))) this.endChat();
    near.forEach((n, i) => {
      const clip = what.clips[i % what.clips.length], c = n.character;
      if (clip === 'dance') { this.partners.push(n); this.follow(player); }
      n.respond(clip, what.along ? 90 : what.hold ?? 0, 0.35 + i * 0.3 + Math.random() * 0.35);
      this.met(n);
    });
    // one of them has something to say, seated or not
    const line = what.says ?? (name === 'dance' && player.character.danceOnFloor ? 'bravo' : undefined);
    const says = line && (near[0] ?? this.order.find((n) => n.about && !n.talking && !n.asleep && this.toPlayer(n) < what.near));
    if (says && !this.chat) { this.call(says, strip(pick(COMMON[line!]))); this.hush = 4; }
  }
  /** Whoever dances along takes up the player's dance, and goes on with their own when it is one for acrobats. */
  private follow(player: Player): void {
    this.step = player.character.danceClip;
    if (!player.character.danceOnFloor) for (const n of this.partners) n.character.setDance(this.step);
  }
  private partners: Npc[] = []; private step = '';

  /** In front of them, or too near to be missed. */
  private notices(n: Npc, player: Player): boolean {
    return this.toPlayer(n) < 3 || Math.cos(Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z) - n.yaw) > -0.2;
  }

  /** The nearest comes over and holds a hand up; whoever stands at a counter waves. */
  private highFive(player: Player): void {
    const n = this.order.filter((n) => n.free && this.toPlayer(n) < 3.4).sort((a, b) => this.toPlayer(a) - this.toPlayer(b))[0];
    if (!n) return;
    // face to face with the player, a little to the right hand's side: right palm meets right palm
    const yaw = Math.atan2(n.pos.x - player.pos.x, n.pos.z - player.pos.z), far = 0.42 * (player.character.height + n.height) / 1.75, side = 0.24;
    const at = new THREE.Vector3(player.pos.x + Math.sin(yaw) * far - Math.cos(yaw) * side, n.pos.y, player.pos.z + Math.cos(yaw) * far + Math.sin(yaw) * side);
    this.met(n); if (this.chat?.people.includes(n)) this.endChat();
    if (Math.abs(n.pos.y - player.pos.y) > 0.4 || !n.canMeet(at)) { n.respond('wave', 0, 0.3); return; }
    n.respond('e_highfive', 1.35, 0.05, at);
    this.five = { who: n, since: this.time, clapped: false };
  }
  /** Their palm follows the player's until the two have met. */
  private slap(n: Npc, player: Player): void {
    const t = n.offering, f = this.five!;
    if (t === null || n.detail !== 2 || player.posing !== 'e_highfive') return;
    const on = this.time - f.since, k = THREE.MathUtils.smoothstep(t, 0.15, 0.45) * (1 - THREE.MathUtils.smoothstep(on, 1.78, 2.0));
    const me = player.character; me.hand('R', V, true); n.character.hand('R', H, true);
    // the taller one comes down to the smaller; open palms wait a hand's breadth apart until the player's comes forward
    const low = Math.min(V.y, H.y + 0.14), wait = 0.012 + 0.12 * (1 - THREE.MathUtils.smoothstep(on, 1.5, 1.66));
    V.set((V.x + H.x) / 2, low, (V.z + H.z) / 2);
    H.set(n.pos.x - player.pos.x, 0, n.pos.z - player.pos.z).normalize();
    const gap = V.distanceTo(n.headAt(P));
    me.reach('R', P.copy(V).addScaledVector(H, -wait / 2), { palm: true, weight: k });
    n.character.reach('R', P.copy(V).addScaledVector(H, wait / 2), { palm: true, weight: k });
    if (!f.clapped && on > 1.64 && gap < 1) { f.clapped = true; this.synth.clack(V.x, V.y, V.z, 0.7); this.call(n, strip(pick(COMMON.bravo))); }
  }

  // ---------------------------------------------------------------- the weather
  /** A dry place for somebody who stands in the rain: their own counter or tent, else the nearest roof with room. */
  private haven(n: Npc): { spot: Spot; act: ActId } | null {
    const own = OWN[n.def.id], home = own && this.host.spots.named.get(own.at), p = n.pos;
    if (home && Math.hypot(home.x - p.x, home.z - p.z) < own.within) return { spot: { ...home }, act: own.do };
    let best: { spot: Spot; act: ActId } | null = null, near = REACH;
    for (const { mid, places } of HAVENS) for (const [x, z] of places) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d >= near || this.all.some((o) => o.refuge && Math.hypot(o.refuge.x - x, o.refuge.z - z) < 0.4)) continue;
      near = d; best = { spot: { x, z, yaw: Math.atan2(x - mid[0], z - mid[1]) }, act: 'shelter' };
    }
    return best;
  }

  private wasRaining = false;
  /** what has been said today, so that nobody repeats it: person, occasion, day */
  private told = new Set<string>();
  private skyRest = 0;
  /** Somebody near the player says something about the sky, when there is something to say. */
  private sky(): boolean {
    const w = this.host.weather, h = this.host.hour();
    if (this.time < this.skyRest) return false;
    let what: Occasion | null = null, often = 1, loud = 0.8;
    if (this.time > this.boom) { this.boom = 1e9; what = 'thunder'; }
    else if (w.rain > 0.1) what = w.pouring && Math.random() < 0.55 ? 'shelter' : 'rain';
    else if (w.rainbow > 0.35) what = 'rainbow';
    else if (this.wasRaining && w.wet > 0.4) what = 'after';
    else if (w.happening) what = w.happening;
    else if (w.air.mist > 0.6) { what = 'mist'; often = 0.4; }
    else if (h > 6 && h < 19 && w.tonight === 'meteors') { what = 'meteorsTonight'; often = 0.5; }
    else if (h > 6 && w.tomorrow.night === 'meteors') { what = 'meteorsTomorrow'; often = 0.5; }
    else if (h > 12 && h < 19 && w.tonight === 'glow') { what = 'glowTonight'; often = 0.4; }
    if (w.wet < 0.1 && w.rain === 0) this.wasRaining = false;
    if (what === 'shelter') loud = 0.7;
    if (!what || Math.random() > often) return false;
    const line = SKY_LINES[what].filter(({ who }) => {
      const n = this.byId(who);
      if (!n || !n.about || n.talking || n.asleep || n.cue || this.says.has(n) || this.told.has(`${who} ${what} ${w.day}`) || this.toPlayer(n) > 14) return false;
      return what === 'rain' ? n.soaked || n.mode === 'walk' : what === 'shelter' ? n.mode === 'stay' && !n.soaked : true;
    });
    if (!line.length) { this.skyRest = this.time + 1; return false; }
    const { who, text } = pick(line), n = this.byId(who)!, mark = /^\[([^\]])\]/.exec(text)?.[1];
    this.told.add(`${who} ${what} ${w.day}`);
    this.call(n, strip(text), undefined, loud);
    if (mark && n.mode === 'stay') n.gesticulate(mark);
    this.hush = what === 'rain' ? 1.2 : 4; this.skyRest = this.time + (what === 'rain' ? 1.5 : what === 'mist' || /To(morrow|night)$/.test(what) ? 25 : 12);
    return true;
  }
  /** Lightning struck close by: somebody says something once the thunder is there. */
  thunder(delay: number): void { this.boom = this.time + delay + 0.5; }
  private boom = 1e9;

  // ---------------------------------------------------------------- greetings, mutterings, chatter
  private smallTalk(dt: number): void {
    const { player } = this.host;
    this.hush -= dt; this.watching -= dt;
    if (this.marks) this.judging(dt);
    for (const [n, s] of this.says) { if (!this.voices.waits(n.def.id)) s.left -= dt; if (s.left <= 0 || n.hidden) this.says.delete(n); }
    if (this.chat) this.goOn(dt);
    else if (!this.quiet && this.hush <= 0) {
      this.hush = 0.5;
      this.sky() || this.greet(player) || this.gossip() || this.mutter();
    }
  }

  /** How far off somebody is to talk to; a floor above or below is out of earshot. */
  private toPlayer(n: Npc): number { const p = this.host.player.pos, dy = Math.abs(n.pos.y - p.y); return Math.hypot(n.pos.x - p.x, dy, n.pos.z - p.z) + (dy > 2.3 ? 20 : 0); }

  private greet(player: Player): boolean {
    if (player.state !== 'ground' && player.state !== 'pose') return false;
    for (const n of this.order) {
      if (n.distance > 16) break;
      const d = this.toPlayer(n);
      if (!n.about || n.talking || n.asleep || n.cue || n.welcome || d > 5.5 || d < 1 || (this.greeted.get(n) ?? -1e9) > this.time - 170) continue;
      const to = Math.atan2(player.pos.x - n.pos.x, player.pos.z - n.pos.z);
      if (Math.cos(to - n.yaw) < 0.1) continue;                 // has not seen them
      this.greeted.set(n, this.time);
      this.call(n, this.greeting(n));
      n.gesticulate('挥');
      this.hush = 5;
      return true;
    }
    return false;
  }
  /** Do not greet again somebody who has just been talked to. */
  met(n: Npc): void { this.greeted.set(n, this.time); }

  /** A greeting that fits the hour. */
  greeting(n: Npc): string {
    const h = this.host.hour(), wish = this.host.newYear ? WISHES[n.def.id] : undefined, night = this.tonight?.who.has(n.def.id) && Math.random() < 0.7 ? TONIGHT[n.def.id] : undefined;
    if (wish && (h < TO || h >= FROM)) return strip(h < TO ? wish.after : wish.before);
    if (night && h > GATHER + 0.3 && h < HOME + 0.3 && !this.host.weather.pouring) return strip(h < 21 ? night.before : h > 21.7 ? night.after : HOORAY);
    const here = this.atSeven(n) && Math.random() < 0.75 ? WEEK_LINES[this.today][n.def.id] : undefined;
    if (here && !this.host.weather.pouring) return strip(here);
    const dear = fondly(n.def.id, 0.5);
    if (dear) return strip(dear);
    const g = n.persona.greet, now = h < 5 ? g.night : h < 10.5 ? g.morning : h < 14.5 ? g.noon : h < 17 ? undefined : h < 21 ? g.evening : g.night;
    return strip(pick(now && !this.host.weather.pouring && Math.random() < 0.7 ? now : g.any));
  }

  /** Two or three who stand together have a word with each other, for whoever comes by to overhear. */
  private gossip(): boolean {
    if (Math.random() > 0.45) return false;
    const h = this.host.hour(), free = (n: Npc | undefined): n is Npc => !!n && n.about && !n.talking && !n.asleep && !n.cue && !n.welcome && n.mode === 'stay' && this.toPlayer(n) < 16;
    let best: { what: Exchange; people: Npc[] } | null = null, rest = 240;
    const seven = WEEK_TALK[this.today].filter((x) => x.who.every((id) => { const n = this.byId(id); return !!n && this.atSeven(n); }));
    for (const what of seven.length && Math.random() < 0.7 ? seven : this.host.newYear && (h >= FROM || h < TO) ? [...FESTIVE, ...CHATTER.filter((c) => !c.who.some((id) => WISHES[id]))] : this.tonight?.on && h > 20 && h < HOME + 0.1 ? [...NIGHTLY.filter((x) => x.who.every((id) => this.tonight!.who.has(id))), ...CHATTER] : CHATTER) {
      if (!fits(what, h) || !holds(what.when)) continue;
      const people = what.who.map((id) => this.byId(id));
      if (!people.every(free)) continue;
      const all = people as Npc[];
      if (all.some((n) => n.pos.distanceTo(all[0].pos) > 13.5) || all.every((n) => this.toPlayer(n) > 12)) continue;
      // never heard counts as rested for ever; chance decides among those
      const since = this.time - (this.chatted.get(what) ?? -1e5) + Math.random() * 60;
      if (since > rest) { rest = since; best = { what, people: all }; }
    }
    if (!best) return false;
    this.chatted.set(best.what, this.time);
    this.chat = { ...best, at: -1, left: 0, patience: 2 };
    for (const l of best.what.lines) this.voices.prepare(best.what.who[l.by], l.text);
    return true;
  }

  private goOn(dt: number): void {
    const c = this.chat!;
    if (this.quiet || c.people.some((n) => n.talking || !n.about || n.mode !== 'stay') || c.people.every((n) => this.toPlayer(n) > 24)) { this.endChat(); return; }
    if (c.at >= 0 && this.voices.waits(c.what.who[c.what.lines[c.at].by])) return;
    c.left -= dt;
    if (c.left > 0) return;
    const to = c.what.lines[c.at + 1];
    if (to && (c.patience -= dt) > 0 && !this.voices.atHand(c.what.who[to.by], to.text)) return;
    if (++c.at >= c.what.lines.length) { this.endChat(); return; }
    const { by, text: raw } = c.what.lines[c.at], n = c.people[by], text = strip(raw), mark = /^\[([^\]])\]/.exec(raw)?.[1];
    // who is meant: the one who spoke before, or whoever answers
    const other = c.people[c.what.lines[c.at - 1]?.by ?? c.what.lines[c.at + 1]?.by ?? (by ? 0 : 1)];
    // as long as it takes to say, with a breath before the answer; if it is only written, long enough to be read twice
    const long = this.call(n, text, 1.6 + text.length * 0.19, 0.8);
    c.left = long ? long + 0.35 : 1.5 + text.length * 0.19;
    c.patience = 1;
    if (mark) n.gesticulate(mark);
    for (const o of c.people) { o.speaking = o === n; o.lookAt = (o === n ? (other === n ? c.people.find((x) => x !== n)! : other) : n).headAt(new THREE.Vector3()); }
  }

  // ---------------------------------------------------------------- evenings on the beach (play/NightShow.ts keeps the time)
  /** who comes to see the fireworks tonight; null on New Year's nights, when newYear.ts says it */
  tonight: Night | null = null;
  get day(): number { return this.host.weather.day; }
  get raining(): boolean { return this.host.weather.rain > 0.1; }
  private planned = ''; private was = -1;
  /** what is on at 七日滩 today, and who does what there */
  private today: DayKind = 'fair'; private parts: ReturnType<typeof weekParts> = new Map();
  /** Are they there, at their part in it? */
  private atSeven(n: Npc): boolean { return this.parts.has(n.def.id) && n.mode === 'stay' && Math.hypot(n.pos.x - SEVEN.x, n.pos.z - SEVEN.z) < 28; }
  /** Settles for every new day who goes to the beach in the evening. */
  private evening(hour: number): void {
    const w = this.host.weather, kind = this.host.week(w.day), key = `${w.day} ${w.mode} ${kind}`;
    if (key !== this.planned && this.host.newYear) {
      // the days between go on as usual; what would begin at dusk gives way to the New Year's nights
      this.planned = key; this.today = kind;
      this.parts = new Map([...weekParts(kind, { on: false, lead: '', who: new Set() })].filter(([, p]) => p.from! < 18).map(([id, p]) => [id, { ...p, to: Math.min(p.to!, FROM - 0.6) }]));
      const rank = [...this.parts.keys()];
      for (const n of this.all) { const day = weekDay(n.def.day, this.parts.get(n.def.id), rank.indexOf(n.def.id)); n.plan(festiveDay(n.def.id, day) ?? day); }
    } else if (key !== this.planned) {
      this.planned = key;
      const night = this.tonight = nightOf(w.day, w.mode === 'auto' && w.plan.spells.some((s) => (s.kind === 'storm' || s.kind === 'shower') && s.at > GATHER && s.at < HOME));
      this.today = kind; this.parts = weekParts(kind, night);
      const rank = [...this.parts.keys()];
      for (const n of this.all) n.plan(weekDay(bayDay(n.def.id, n.def.day, night), this.parts.get(n.def.id), rank.indexOf(n.def.id)));
    }
    // the hour was set by hand: everybody is where they would be by then
    const jump = Math.abs(hour - this.was);
    if (this.was >= 0 && jump > 0.3 && jump < 23.7) for (const n of this.all) if (!n.def.post && !n.talking && !n.cue && !n.away) n.warp(hour);
    this.was = hour;
  }
  /** Those who have come to the beach and stand there. */
  private crowd(): Npc[] { return this.all.filter((n) => (this.tonight ? this.tonight.who.has(n.def.id) : WISHES[n.def.id]) && Math.hypot(n.pos.x - 13, n.pos.z - 218) < 18 && n.mode === 'stay' && !n.hidden && !n.talking); }
  /** `left`: 10 to 1, the seconds until the fireworks; 0: now; more than that: it will not be long. */
  count(left: number): void {
    const night = this.tonight;
    // counting is on the second, so the files must be there beforehand
    if (left > 10) for (const text of COUNT.lines) this.voices.prepare(night?.lead ?? COUNT.who, text);
    if (left > 10) { for (const [id, line] of Object.entries(night ? { [night.lead]: CALL } : SOON)) { const n = this.byId(id); if (n && this.crowd().includes(n)) { this.call(n, strip(line)); n.gesticulate(line[1]); } } this.hush = 12; return; }
    this.endChat(); this.hush = left ? 3 : 14; this.watching = 2;       // no names in front of the numbers in the sky
    const all = this.crowd(), near = all.filter((n) => this.toPlayer(n) < 30);
    if (left) {
      const text = COUNT.lines[10 - left], who = this.byId(night?.lead ?? COUNT.who);
      if (who && near.includes(who)) this.call(who, text, 0.85);
      // the last three numbers several call out together, the others one or two: the sky stays free
      near.filter((n) => n !== who).forEach((n, i) => { if (left <= 3 ? i < 3 : i === left % 3) this.say(n, text, 0.8); });
    } else {
      const text = night ? HOORAY : HAPPY;
      near.forEach((n, i) => { if (i < 3) this.call(n, text, 1.6); });
      this.cheer();
    }
  }
  /** The sky is what counts now: nobody talks and no names hang in front of it for so many seconds. */
  watch(seconds: number): void { this.watching = seconds; this.hush = Math.max(this.hush, seconds); }
  private watching = 0;
  /** Everybody on the beach claps and cheers. */
  cheer(): void { this.crowd().forEach((n, i) => { if (n.free) n.respond(['cheer', 'e_clap', 'n_heart', 'cheer', 'n_laugh'][i % 5], 3 + (i % 3), Math.random() * 0.6); }); }

  /** Those at the rail of the bathing deck have seen somebody go into the plunge pool: they shout, and hold up what it was worth once one looks their way. */
  judge(how: 'tuck' | 'dive' | 'swing' | 'flop'): void {
    const on = this.jury();
    if (!on.length || this.quiet || this.marks || (this.judged && Math.random() > 0.7)) return;
    this.judged = true; this.marks = { how, t: 0, called: false };
  }
  private judged = false;
  private marks: { how: 'tuck' | 'dive' | 'swing' | 'flop'; t: number; called: boolean } | null = null;
  private jury(): Npc[] { return this.all.filter((n) => n.owns('score10') && n.free && n.mode === 'stay' && n.pos.distanceTo(this.host.player.pos) < 24); }
  private judging(dt: number): void {
    const m = this.marks!, on = this.jury();
    m.t += dt;
    if (!on.length || m.t > 14) { this.marks = null; return; }
    if (this.chat && on.some((n) => this.chat!.people.includes(n))) this.endChat();
    if (!m.called && m.t > 1.2) { m.called = true; this.call(on.find((n) => n.def.id === 'doudou') ?? on[0], strip(pick(COMMON.bravo))); this.hush = 12; }
    const c = this.host.camera, seen = V.copy(on[0].pos).setY(on[0].pos.y + 1.2).sub(c.position).normalize().dot(c.getWorldDirection(P)) > 0.6;
    if (m.t < 1.5 || c.position.y < this.host.world.waterAt(c.position.x, c.position.z, 0) || (!seen && m.t < 9)) return;
    const worth = { tuck: [10, 10, 10], dive: [9, 10, 9], swing: [9, 8, 9], flop: [2, 2, 2] }[m.how];
    on.forEach((n, i) => n.respond('n_score', 6.6, 0.1 + i * 0.35 + Math.random() * 0.2, null, [`score${n.def.id === 'doudou' ? 10 : worth[i % 3]}` as ThingId]));
    this.marks = null;
    this.host.happened('pool.marks');
  }

  private endChat(): void {
    if (!this.chat) return;
    for (const n of this.chat.people) { n.lookAt = null; if (!n.talking) n.speaking = false; }
    this.chat = null; this.hush = 3.5 + Math.random() * 4;
  }

  private mutter(): boolean {
    if (Math.random() > 0.05 || this.host.weather.pouring) return false;
    const near = this.order.filter((n) => n.about && !n.talking && !n.welcome && !n.cue && n.mode === 'stay' && !this.says.has(n) && this.toPlayer(n) < 11);
    if (!near.length) return false;
    const n = pick(near);
    if (n.asleep) this.say(n, 'Zzz……'); else this.call(n, strip(pick(n.persona.mutter)), undefined, 0.42);
    this.hush = 7;
    return true;
  }

  private music(dt: number): void {
    for (const n of this.all) {
      if (!n.playing || n.distance > 45) { this.beats.delete(n); continue; }
      let b = this.beats.get(n);
      if (!b) this.beats.set(n, b = { t: 0, n: 0 });
      b.t -= dt;
      while (b.t <= 0) {
        const s = STRUM[b.n % 8];
        if (s) { n.headAt(H); this.synth.strum(H.x, H.y - 0.4, H.z, CHORDS[Math.floor(b.n / 8) % 4], b.n % 8 === 0 ? 0.9 : 0.62, s < 0); }
        b.n++; b.t += EIGHTH;
      }
    }
  }

  /** Names and bubbles, once the camera stands where it will be drawn from. */
  overlay(show: boolean): void {
    this.bubbles.visible = show;
    if (!show || !this.isReady) return;
    this.bubbles.begin();
    const cam = this.host.camera, w = window.innerWidth, h = window.innerHeight;
    // those who speak first, then the nearest: whoever comes later gives way
    for (const n of [...this.order].sort((a, b) => +this.says.has(b) - +this.says.has(a))) {
      const said = this.says.get(n)?.text ?? null, d = this.toPlayer(n);
      if (n.hidden || n.detail === 0 || n.talking || ((d > 7 || this.quiet || this.watching > 0) && !said) || d > (this.chat?.people.includes(n) ? 24 : 18)) { this.bubbles.hide(n.def.id); continue; }
      n.headAt(H); H.y += 0.3 * (n.def.size ?? 1) + (n.def.wear?.length ? 0.08 : 0);
      this.bubbles.place(n.def.id, H, cam, w, h, (d < 7 && !this.quiet && this.watching <= 0) || !!said, said, d);
    }
  }
}
