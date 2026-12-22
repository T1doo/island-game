/** What the game sends to whoever answers for an islander (see brains.ts here and server/npc-chat/worker.ts). */
export interface ChatTurn { from: 'player' | 'npc'; text: string }

export interface ChatRequest {
  /** id of the islander in cast.ts */
  npc: string;
  /** the conversation so far, oldest first; the last turn is the player's */
  turns: ChatTurn[];
  /** hour of the day on the island, 0..24 */
  hour: number;
  /** where the two are standing */
  x: number; z: number;
  /** how many times they have talked before today's conversation */
  met: number;
}

export const LIMITS = { turns: 12, playerChars: 120, npcChars: 400 };

/** Somebody who can answer for an islander. Calls `onText` with each new bit of the answer; throws when there is none. */
export interface Brain { reply(req: ChatRequest, onText: (bit: string) => void, signal: AbortSignal): Promise<void> }
