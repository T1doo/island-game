import * as THREE from 'three';

/** A place at a board: the middle of the top of the stool, the way one sits, and where one stands before sitting down. */
export interface Stool { at: THREE.Vector3; yaw: number; from: THREE.Vector3 }

/** how far the stools stand from the middle of a table, and how high they are */
export const STOOL = 0.76, SEAT = 0.45;
/** The two places at a table whose foot stands at `at`: at its front and at its back. */
export function stools(at: THREE.Vector3, yaw: number): [Stool, Stool] {
  const s = Math.sin(yaw), c = Math.cos(yaw), one = (k: number): Stool => {
    const p = (d: number, y: number) => new THREE.Vector3(at.x + s * k * d, at.y + y, at.z + c * k * d);
    return { at: p(STOOL, SEAT), yaw: yaw + (k > 0 ? Math.PI : 0), from: p(STOOL + 0.55, 0) };
  };
  return [one(1), one(-1)];
}

/** What a player at a board says something about. */
export type Moment = 'hello' | 'take' | 'lost' | 'check' | 'checked' | 'win' | 'lose' | 'draw' | 'undo' | 'slow';

/** Somebody of the island at a board: they move their own pieces and have a word to say about the game. */
export interface Rival {
  readonly name: string;
  /** sits there with their hands free (otherwise still on the way, or being talked to) */
  readonly there: boolean;
  /** brings the right hand to a place on the table; `weight` 0 lets go of it */
  hand(at: THREE.Vector3, stick: THREE.Vector3, knuckles: THREE.Vector3, bend: THREE.Vector3, weight: number): void;
  /** thinking about a move, or waiting for the other */
  think(on: boolean, board: THREE.Vector3): void;
  /** Says something fitting; null when there is nothing (new) to say. `seconds`: how long it takes to hear or read. */
  say(what: Moment): { text: string; seconds: number } | null;
  head(out: THREE.Vector3): THREE.Vector3;
  /** the game is over: back to their own business */
  leave(): void;
}

/** Whoever knows the people of the island (npc/boards.ts). */
export interface RivalHost {
  /** is somebody sitting there, or about to? */
  taken(s: Stool): boolean;
  /** somebody to play against the player: whoever sits there already, or somebody who comes over */
  rival(building: string, s: Stool): Rival | null;
  /** the two who are sitting at a board at the moment, if there are two */
  pair(a: Stool, b: Stool): [Rival, Rival] | null;
}
