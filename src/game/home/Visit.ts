import * as THREE from 'three';
import type { AudioSystem } from '../../audio';
import type { Player } from '../../player/Player';
import type { Chip } from '../../ui/TalkPanel';
import type { World } from '../../world/World';
import type { Build } from '../build/Build';
import { cellOf, isWall, type Item } from '../build/Plan';
import type { Islanders } from '../npc/Islanders';
import type { Npc } from '../npc/Npc';
import type { ActId } from '../npc/people';
import type { Spot } from '../npc/Spots';
import { away, floorUnder, inside, type Entry, type House } from './house';
import { holds } from '../npc/facts';
import { ANY, VISIT } from './visitLines';

export interface VisitHost {
  world: World; player: Player; build: Build; npcs: Islanders; audio: AudioSystem;
  hour(): number; day(): number;
  /** the player's home as it stands at the moment */
  house(): House | null;
  /** is this resident in a picture that hangs here? */
  pictured(t: Item, id: string): boolean;
  /** they are in: count them, and take what they have brought */
  came(id: string): void;
  /** have they been here before? */
  known(id: string): boolean;
  /** nobody was at home */
  missed(id: string): void;
  /** the conversation that is going on: end it, or answer something the player says in it */
  talk: { end(quietly?: boolean): void; reply(said: string, line: string): void };
  /** after so many seconds (of the game, not of the clock) */
  later(seconds: number, what: () => void): void;
}

/** Somewhere to be in the house, and what to do there. */
interface Place { spot: Spot; act: ActId; kind: 'seat' | 'photo' | 'music' | 'look' | 'stand'; item: Item | null }

const plain = (line: string) => line.replace(/\[[^\]]\]/g, ''), markOf = (line: string) => /^\[([^\]])\]/.exec(line)?.[1];
const SEATS: Partial<Record<Item['k'], [number, number]>> = { chair: [0, 0.46], armchair: [0.02, 0.455] };
const LOOKS: ReadonlySet<Item['k']> = new Set(['shelf', 'plant', 'globe', 'vase', 'shipModel', 'clock', 'wreath']);
const shuffle = <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** One islander on a visit: up to the door, a knock, in, about the rooms, and home again. */
export class Visit {
  over = false;
  private stage: 'way' | 'door' | 'below' | 'in' | 'exit' | 'out' | 'off' = 'way';
  private t = 0;
  private stay = 210 + Math.random() * 90;
  private entry: Entry | null = null;
  private tried = 0;
  private place: Place | null = null;
  private seen = new Set<Item | string>();
  private bad = new Set<Item>();
  /** seconds at this place, and how much has been said there */
  private said = 0; private told = 0; private dwell = 0; private alone = 0;
  private wide = false;
  private greeted = false; private knocks = 0; private leaving = false;
  private satOn = 0; private juiced = false; private saw = false;

  constructor(readonly npc: Npc, private host: VisitHost) {
    const h = host.house()!, n = npc;
    n.welcome = true; n.refuge = null;
    if (n.hidden || !n.about || away(h, n.pos) > 60) { const at = this.outlying(h, true); if (at) n.appear(at, Math.atan2((h.minX + h.maxX) / 2 - at.x, (h.minZ + h.maxZ) / 2 - at.z)); }
    this.approach(h);
  }

  private get id(): string { return this.npc.def.id; }
  private say(line: string): void { this.host.npcs.call(this.npc, plain(line)); const m = markOf(line); if (m) this.npc.gesticulate(m); }
  private go(stage: Visit['stage']): void { this.stage = stage; this.t = 0; }

  /** A place in the open some way off, out of the player's sight if it can be. */
  private outlying(h: House, hidden: boolean): THREE.Vector3 | null {
    const { world, npcs } = this.host, e = h.entries[0], cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2, wide = Math.hypot(h.maxX - h.minX, h.maxZ - h.minZ) / 2;
    let best: THREE.Vector3 | null = null, most = -1e9;
    for (let k = 0; k < 48; k++) {
      const a = Math.random() * Math.PI * 2, r = wide + 16 + Math.random() * 14, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r, y = world.terrainAt(x, z);
      if (y < 0.9 || npcs.nav.built(x, z, 0.5) || npcs.nav.stand(x, z, y) === null) continue;
      const at = new THREE.Vector3(x, y, z), score = (hidden && npcs.sees(at, 1.4) ? -20 + r * 0.3 : 0) + (e ? (e.nx * Math.sin(a) + e.nz * Math.cos(a)) * 4 : 0) - Math.abs(y - (e?.y ?? y)) * 0.8 + Math.random() * 3;
      if (score > most) { most = score; best = at; }
    }
    return best;
  }

  /** In front of the door, or just behind it. */
  private step(e: Entry, side: 1 | -1): Spot {
    const { world, npcs } = this.host, yaw = Math.atan2(-e.nx * side, -e.nz * side);
    for (const d of [1.05, 1.3, 0.85, 1.6]) {
      const x = e.x + e.nx * d * side, z = e.z + e.nz * d * side, y = world.groundAt(x, z, e.y + 0.3);
      if (npcs.nav.stand(x, z, y) !== null) return { x, y, z, yaw };
    }
    return { x: e.x + e.nx * 1.1 * side, y: e.y, z: e.z + e.nz * 1.1 * side, yaw };
  }

  private approach(h: House): void {
    this.entry = h.entries[this.tried] ?? null;
    if (this.entry) { this.npc.invite({ spot: this.step(this.entry, 1), act: 'host' }); this.go('way'); }
    else if (!h.entries.length) { this.go('in'); this.next(h); }
    else this.stuck(h);
  }
  /** No way up to any of the doors: they come as near as they can and say so from below. */
  private stuck(h: House): void {
    const { world, npcs } = this.host, e = h.entries[0];
    for (const d of [3, 4.2, 5.5, 7]) for (const side of [0, 1.6, -1.6, 3.2, -3.2]) {
      const x = e.x + e.nx * d + e.nz * side, z = e.z + e.nz * d - e.nx * side, y = world.terrainAt(x, z);
      if (away(h, { x, z }) < 0.7 || npcs.nav.stand(x, z, y) === null) continue;
      this.npc.invite({ spot: { x, y, z, yaw: Math.atan2(e.x - x, e.z - z) }, act: 'host' }); this.go('below');
      return;
    }
    this.off(h);
  }
  private off(h: House): void { const at = this.outlying(h, false); this.npc.invite(at && { spot: { x: at.x, y: at.y, z: at.z, yaw: Math.random() * 6 }, act: 'stand' }); this.go('off'); }

  /** Back to their own day. `now`: at once, because nobody is looking. */
  end(now = false): void {
    const n = this.npc;
    if (this.over) return;
    this.over = true; n.welcome = false; n.cue = null; n.lookAt = null;
    n.invite(null);
    if (now) n.warp(this.host.hour());
  }

  private door(open: boolean): void { const p = this.entry?.p; if (p && !!p.open !== open) this.host.build.swing(p); }

  /** What can be done in the conversation while they are here. */
  chips(): Chip[] {
    if (this.stage !== 'in') return [];
    const h = this.host.house(), out: Chip[] = [];
    if (h && !this.juiced && h.items.some((t) => t.k === 'kitchen')) out.push({ kind: 'do', text: '给你倒杯果汁', act: () => { this.juiced = true; this.host.audio.play('pour', { volume: 0.6 }); this.host.talk.reply('（递过一杯果汁）来，喝点东西。', ANY.juice); } });
    if (h && !this.saw && h.items.some((t) => t.f?.some(Boolean))) out.push({ kind: 'do', text: '来看看我挂的照片', act: () => { this.host.talk.end(true); const now = this.host.house(); if (now) this.next(now, 'photo'); } });
    out.push({ kind: 'do', text: '今天先到这儿，路上慢点', act: () => { this.host.talk.end(true); this.leave(); } });
    return out;
  }

  update(dt: number): void {
    const { host, npc: n } = this, h = host.house(), p = host.player.pos;
    if (this.over || n.talking) return;
    if (!h) { this.end(); return; }
    this.t += dt;
    const home = inside(host.build.plan, h, p);
    this.alone = home || away(h, p) < 12 ? 0 : this.alone + dt;
    switch (this.stage) {
      case 'way':
        if (n.lost || this.t > 90) { this.tried++; this.approach(h); }
        else if (n.settled) { this.go('door'); this.knocks = 0; }
        else if (this.alone > 40) this.nobody(h);
        break;
      case 'door': this.atDoor(h, home); break;
      case 'below':
        if (n.lost || this.t > 60) this.off(h);
        else if (!n.settled) break;
        else if (!this.wide) { this.wide = true; this.t = 0; if (away(h, p) < 14) this.say(ANY.stuck); }
        else if (this.t > 5) this.off(h);
        break;
      case 'in': this.indoors(dt, h); break;
      case 'exit':
        if (n.settled || n.lost || this.t > 25) { this.door(true); if (this.t > 0.5) { n.invite({ spot: this.step(this.entry!, 1), act: 'host' }); this.go('out'); } }
        break;
      case 'out':
        if (n.settled) { if (this.entry && Math.hypot(p.x - this.entry.x, p.z - this.entry.z) > 1.3) this.door(false); this.off(h); }
        else if (n.lost || this.t > 40) { if (this.entry && !this.entry.p.open) { this.door(true); n.invite({ spot: { ...this.step(this.entry, 1), yaw: 0 }, act: 'stand' }); this.go('out'); this.t = 20; } else this.off(h); }
        break;
      case 'off':
        if (n.settled || this.t > 50 || n.lost) this.end(!host.npcs.sees(n.pos, 1.5));
    }
  }

  private nobody(h: House): void { this.host.missed(this.id); this.off(h); }

  private atDoor(h: House, home: boolean): void {
    const n = this.npc, open = !this.entry || !!this.entry.p.open, e = this.entry;
    if (open) {
      n.cue = null;
      if (!this.knocks) { this.knocks = 9; this.say(VISIT[this.id].knock); }
      if (!this.wide) { this.wide = true; this.t = 0; }                    // the leaf has to be out of the way first
      if (this.t > (this.knocks === 9 ? 2.2 : 0.9)) { this.go('in'); this.next(h); }
      return;
    }
    this.wide = false;
    // three knocks, who it is, and once more after a while
    const due = this.knocks === 0 ? 0.3 : this.knocks === 1 ? 8 : 1e9;
    if (this.t > due) {
      this.knocks++;
      n.cue = { clip: 'n_knock' };
      for (let k = 0; k < 3; k++) this.host.later(0.42 + k * 0.3, () => { if (e && !this.over) this.host.audio.playAt('knock', e.x, e.y + 1.4, e.z, 0.8, 5, 45); });
      this.host.later(2.1, () => { if (this.over || this.stage !== 'door') return; n.cue = null; if (this.knocks === 1) this.say(VISIT[this.id].knock); });
    }
    if (this.t < 15) return;
    if (home) { n.cue = null; this.door(true); this.say(ANY.open); }
    else if (this.t > 26) this.nobody(h);
  }

  // ------------------------------------------------------------------ in the house
  private indoors(dt: number, h: House): void {
    const n = this.npc, { host } = this, near = Math.hypot(host.player.pos.x - n.pos.x, host.player.pos.z - n.pos.z) < 11 && Math.abs(host.player.pos.y - n.pos.y) < 2;
    if (!this.greeted) {
      const f = floorUnder(host.build.plan, n.pos.x, n.pos.y, n.pos.z);
      if (f && h.floors.has(f) && (!h.porch.has(f) || !h.entries.length)) { this.greeted = true; const first = !host.known(this.id); this.say(VISIT[this.id][first ? 'first' : 'again']); host.came(this.id); this.said = -4; }
    }
    this.stay -= dt;
    const late = host.hour() > 21.6 || host.hour() < 5;
    if (this.greeted && (this.stay < 0 || this.alone > 30 || late)) { this.leave(); return; }
    const at = this.place;
    if (n.lost) {
      if (at?.item) this.bad.add(at.item);
      // shut out again before they were in
      if (!this.greeted && this.entry && !this.entry.p.open) { this.knocks = 0; n.invite({ spot: this.step(this.entry, 1), act: 'host' }); this.go('way'); return; }
      this.next(h); return;
    }
    if (at?.item && !h.items.includes(at.item)) { this.next(h); return; }
    if (!n.settled) return;
    this.said += dt;
    if (at && at.kind === 'photo' && this.said < 4.5) { n.lookAt ??= new THREE.Vector3(at.item!.x, at.item!.y, at.item!.z); } else if (n.lookAt) n.lookAt = null;
    // something about the chair, and later one thing more; something about the picture
    if (at && near && ((this.told === 0 && this.said > 5) || (this.told === 1 && this.said > 30 && at.kind === 'seat'))) {
      this.told++;
      const v = VISIT[this.id];
      if (at.kind === 'photo') { if (!this.saw) this.say(at.item && host.pictured(at.item, this.id) ? v.me : v.photos); this.saw = true; } else if (at.kind === 'seat' && this.satOn < 2) { this.say(!this.satOn && v.since && holds(v.since.fact) ? v.since.sit : v.sit[this.satOn]); this.satOn++; }
    }
    if ((this.dwell -= dt) < 0) this.next(h);
  }

  /** Take leave: a word, out of the door, and off. */
  leave(): void {
    const h = this.host.house();
    if (this.leaving || !h) return;
    this.leaving = true; this.npc.lookAt = null; this.npc.cue = null;
    if (Math.hypot(this.host.player.pos.x - this.npc.pos.x, this.host.player.pos.z - this.npc.pos.z) < 14) this.say(VISIT[this.id].bye);
    if (!this.entry) { this.off(h); return; }
    if (this.entry.p.open) { this.npc.invite({ spot: this.step(this.entry, 1), act: 'host' }); this.go('out'); }
    else { this.npc.invite({ spot: { ...this.step(this.entry, -1), yaw: Math.atan2(this.entry.nx, this.entry.nz) }, act: 'host' }); this.go('exit'); }
  }

  /** The next thing to do here: sit down first, then the pictures, then this and that. */
  private next(h: House, want?: Place['kind']): void {
    const n = this.npc, all = shuffle(this.places(h)), was = this.place?.kind, tune = this.host.build.tune;
    // (first of all inside: the chairs on the porch are for later)
    const outside = (q: Place) => { const f = floorUnder(this.host.build.plan, q.spot.x, (q.item?.y ?? q.spot.y ?? 0) + 0.1, q.spot.z); return !!f && h.porch.has(f); };
    const worth = (q: Place) => (q.kind === want ? 100 : 0) + (!this.greeted && h.entries.length && outside(q) ? -50 : 0) + (q.kind === 'music' && q.item === tune ? 6 : 0) + (this.seen.has(q.item ?? q.kind) ? -5 : 0)
      + (q.kind === was ? -4 : 0) + (q.kind === 'seat' ? (this.satOn ? 2 : 5) : q.kind === 'photo' ? (this.saw ? 1 : this.host.pictured(q.item!, this.id) ? 4.9 : 4) : q.kind === 'look' ? 1.5 : 0);
    const to = all.sort((a, b) => worth(b) - worth(a))[0];
    n.lookAt = null; this.said = this.told = 0;
    if (!to) { this.dwell = 12; return; }
    this.place = to; this.seen.add(to.item ?? to.kind);
    this.dwell = to.kind === 'seat' ? 40 + Math.random() * 25 : to.kind === 'photo' ? 16 + Math.random() * 6 : to.kind === 'music' ? 30 : 12 + Math.random() * 8;
    n.invite({ spot: to.spot, act: to.act });
  }

  /** All the places in the house that are free just now. */
  private places(h: House): Place[] {
    const { npcs, player, build, world } = this.host, plan = build.plan, out: Place[] = [], me = this.npc;
    const wallIn = (ax: number, az: number, bx: number, bz: number, y: number) => {
      for (let k = 1; k <= 8; k++) if (world.hullAt(ax + (bx - ax) * k / 8, y, az + (bz - az) * k / 8, (s) => { const o = build.view.owner.get(s); return !!o && !('a' in o) && isWall(o.k); })) return true;
      return false;
    };
    const stand = (x: number, y: number, z: number) => { const f = plan.floor(cellOf(x), cellOf(z), y); return f && h.floors.has(f) && npcs.nav.stand(x, z, y) !== null && !plan.stair(cellOf(x), cellOf(z), y); };
    const taken = (x: number, z: number) => (npcs.seated(x, z) && !me.holds(x, z)) || Math.hypot(player.pos.x - x, player.pos.z - z) < 0.8;
    for (const t of h.items) {
      if (this.bad.has(t)) continue;
      const sin = Math.sin(t.a), cos = Math.cos(t.a), seat = SEATS[t.k];
      if (seat) {
        const x = t.x + sin * seat[0], z = t.z + cos * seat[0];
        if (taken(x, z)) continue;
        search: for (const r of [0.75, 0.95, 1.15]) for (const a of [0, 1.2, -1.2, 1.9, -1.9, 0.6, -0.6]) {
          const px = t.x + Math.sin(t.a + a) * r, pz = t.z + Math.cos(t.a + a) * r;
          if (!stand(px, t.y, pz) || wallIn(t.x, t.z, px, pz, t.y + 1.2)) continue;
          out.push({ spot: { x, z, y: t.y, yaw: t.a, seat: t.y + seat[1], from: [px, pz, t.y] }, act: 'chatSit', kind: 'seat', item: t });
          break search;
        }
        continue;
      }
      const photo = !!t.f?.some(Boolean), music = t.k === 'gramophone' && build.tune === t;
      if (!photo && !music && !LOOKS.has(t.k)) continue;
      const floor = [...h.floors].find((f) => f.i === cellOf(t.x + sin * 0.6) && f.j === cellOf(t.z + cos * 0.6) && t.y > f.y - 0.05 && t.y < f.y + 2.7);
      if (!floor) continue;
      for (const [r, side] of [[1.1, 0], [1.35, 0], [1.2, 0.45], [1.2, -0.45], [0.85, 0]]) {
        const px = t.x + sin * r + cos * side, pz = t.z + cos * r - sin * side;
        if (!stand(px, floor.y, pz) || taken(px, pz) || wallIn(t.x + sin * 0.2, t.z + cos * 0.2, px, pz, floor.y + 1.2)) continue;
        out.push({ spot: { x: px, z: pz, y: floor.y, yaw: music ? Math.random() * 6 : Math.atan2(t.x - px, t.z - pz) }, act: music ? 'dance' : 'behind', kind: photo ? 'photo' : music ? 'music' : 'look', item: t });
        break;
      }
    }
    for (const f of h.floors) if (Math.abs(f.y - me.pos.y) < 0.6 && (!h.porch.has(f) || !h.entries.length)) {
      const x = (f.i + 0.3 + Math.random() * 0.4) * 3, z = (f.j + 0.3 + Math.random() * 0.4) * 3;
      if (stand(x, f.y, z) && !taken(x, z)) out.push({ spot: { x, z, y: f.y, yaw: Math.atan2(player.pos.x - x, player.pos.z - z) }, act: 'host', kind: 'stand', item: null });
    }
    return out;
  }
}
