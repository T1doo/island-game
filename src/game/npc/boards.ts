import * as THREE from 'three';
import type { Moment, Rival, RivalHost, Stool } from '../parlour/rival';
import { BOARD_LINES } from './boardTalk';
import type { Npc } from './Npc';
import type { Spot } from './Spots';

export interface BoardsHost {
  all: readonly Npc[];
  /** say something aloud; returns how long that takes, 0 if it is only written. `quiet`: without a bubble */
  call: (n: Npc, line: string, quiet: boolean) => number;
  playerHead: () => THREE.Vector3;
  /** they have seen the player: no need to greet again */
  met: (n: Npc) => void;
}

/** A place in somebody's day at a board. */
export const spotAt = (s: Stool): Spot => ({ x: s.at.x, z: s.at.z, yaw: s.yaw, seat: s.at.y, from: [s.from.x, s.from.z, s.from.y] });
/** seconds between two remarks about the game that are not called for */
const PAUSE = 22;
const ALWAYS: readonly Moment[] = ['hello', 'win', 'lose', 'draw', 'undo'];

/** Somebody at a board. Against the player they stay for as long as the game lasts, whatever the hour asks for. */
class Seated implements Rival {
  private rest = 0; private speaks = 0; private last = '';
  private thinks = false;
  private board = new THREE.Vector3();
  constructor(readonly who: Npc, private host: BoardsHost, private guest: boolean) {}

  get name(): string { return this.who.persona.name; }
  get there(): boolean { return this.who.doing === 'board' && !this.who.talking; }

  hand(at: THREE.Vector3, stick: THREE.Vector3, knuckles: THREE.Vector3, bend: THREE.Vector3, weight: number): void {
    const n = this.who;
    if (weight <= 0) { n.grasp = null; return; }
    const g = (n.grasp ??= { at: new THREE.Vector3(), stick: new THREE.Vector3(), knuckles: new THREE.Vector3(), bend: new THREE.Vector3(), weight: 0 });
    g.at.copy(at); g.stick.copy(stick); g.knuckles.copy(knuckles); g.bend.copy(bend); g.weight = weight;
  }

  think(on: boolean, board: THREE.Vector3): void { this.thinks = on; this.board.copy(board); }

  say(what: Moment): { text: string; seconds: number } | null {
    const lines = BOARD_LINES[this.who.def.id]?.[what];
    if (!lines || (!ALWAYS.includes(what) && this.rest > 0) || this.speaks > 0 && what !== 'win' && what !== 'lose' && what !== 'draw') return null;
    const fresh = lines.length > 1 ? lines.filter((l) => l !== this.last) : lines, text = this.last = fresh[Math.floor(Math.random() * fresh.length)];
    const long = this.host.call(this.who, text, this.guest), seconds = long ? long + 0.6 : 1.6 + text.length * 0.17;
    this.rest = PAUSE; this.speaks = seconds;
    return { text, seconds };
  }

  head(out: THREE.Vector3): THREE.Vector3 { return this.who.headAt(out); }

  /** Eyes on the board while they think, on the other player when they speak. */
  update(dt: number): void {
    const n = this.who;
    this.rest -= dt; this.speaks = Math.max(0, this.speaks - dt);
    if (!this.guest || n.doing !== 'board') return;
    const speaks = this.speaks > 0;
    n.speaking = speaks;
    n.cue = { clip: speaks ? 'n_sitTalk' : this.thinks ? 'n_ponder' : 'chairTable' };
    n.lookAt = speaks || !this.thinks ? this.host.playerHead() : this.board;
  }

  leave(): void {
    const n = this.who;
    n.grasp = null;
    if (!this.guest) return;
    n.cue = null; n.lookAt = null; n.speaking = false;
    n.invite(null);
  }
}

/** Who sits at the boards in people's houses: with the player (parlour/BoardGame.ts asks), or two of them by themselves. */
export class Boards implements RivalHost {
  private active: Seated | null = null;
  private pairs = new Map<Npc, Seated>();

  constructor(private host: BoardsHost) {}

  private on(s: Stool): Npc | undefined { return this.host.all.find((n) => n.holds(s.at.x, s.at.z) && Math.abs(n.pos.y - s.at.y) < 1.5); }
  taken(s: Stool): boolean { return !!this.on(s); }

  rival(building: string, s: Stool): Rival | null {
    this.active?.leave(); this.active = null;
    // whoever has a place in that building and is not serving anybody, when nobody sits there yet
    const n = this.on(s) ?? this.host.all.find((o) => o.employed && o.def.post?.building === building && BOARD_LINES[o.def.id] && !o.talking && !o.hidden);
    if (!n || !BOARD_LINES[n.def.id]) return null;
    this.pairs.delete(n); this.host.met(n);
    n.invite({ spot: spotAt(s), act: 'board' });
    const who = new Seated(n, this.host, true), leave = who.leave.bind(who);
    who.leave = () => { leave(); if (this.active === who) this.active = null; };
    return (this.active = who);
  }

  pair(a: Stool, b: Stool): [Rival, Rival] | null {
    const two = [this.on(a), this.on(b)];
    if (!two.every((n) => n && n.doing === 'board' && !n.cue)) return null;
    return two.map((n) => { let s = this.pairs.get(n!); if (!s) this.pairs.set(n!, s = new Seated(n!, this.host, false)); return s; }) as [Seated, Seated];
  }

  update(dt: number): void { this.active?.update(dt); for (const s of this.pairs.values()) s.update(dt); }
}
