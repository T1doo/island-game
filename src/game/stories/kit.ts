import type * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Chip } from '../../ui/TalkPanel';
import type { Weather } from '../../world/Weather';
import type { World } from '../../world/World';
import type { Offer, OfferNow } from '../Interact';
import type { Islanders } from '../npc/Islanders';
import type { PlayCtx } from '../play/kit';
import type { Print } from './Print';
import type { Scene } from './Scene';
import type { TaleId } from './tales';

/** Where one of the stories stands. Everything the player has done so far is in here, so that leaving costs nothing. */
export interface Progress {
  step: string;
  /** the day (Weather.day) something was begun that takes a night */
  day: number;
  /** laid aside by the player: it goes on when they say so */
  aside?: boolean;
  /** what has been seen, said, tasted: in the order it happened */
  got: string[];
  /** photos she has not been shown yet: light and id (Lagoon.ts) */
  shots?: string[];
  /** what was chosen: a place, a name */
  pick?: string;
  /** a second thing to remember: a photo, a pattern */
  mark?: string;
}

/** What the stories are given to work with. */
export interface StoryCtx extends PlayCtx {
  world: World; player: Player; weather: Weather; npcs: Islanders;
  scene: Scene; print: Print;
  /** the player says something in the conversation that is going on, and this is the answer (Talk.tell) */
  tell: (said: string, line: string, only?: Chip[], typed?: (text: string) => void) => void;
  /** begin a conversation with somebody who is at hand */
  talk: (who: string) => void;
  /** over with the conversation, without a goodbye */
  leave: () => void;
  touch: boolean;
  /** people are to be seen in the cave as well: only while some of them are in there with the player */
  below: (on: boolean) => void;
  /** the picture is seen through the player's own eyes */
  inside: () => boolean;
}

/** One of the stories: what can be said to whom, what the journal has about it, and what goes on out on the island. */
export interface Story {
  readonly id: TaleId;
  /** the first step, once the player has said yes */
  readonly first: string;
  begin?(p: Progress): void;
  /** what can be said to `who` because of it */
  chips(who: string, p: Progress): Chip[];
  /** the sentence in the journal, as long as it is not over, and where on the map it leads */
  note(p: Progress): { text: string; at?: { name: string; x: number; z: number } };
  /** the sentence that stays there */
  past(p: Progress): string;
  /** every frame while it is going on (also when laid aside: `p.aside`) */
  update?(dt: number, p: Progress): void;
  offer?(player: Player, p: Progress): Offer | null;
  overlay?(offer: OfferNow, hint: (text: string) => void, p: Progress): void;
  /** it has come true, now or on an earlier visit: what is different from here on */
  after?(p: Progress): void;
  /** every frame from then on */
  later?(dt: number, p: Progress): void;
}

export const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
export type { THREE };
