import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { BeachSpots } from '../../world/Beaches';
import type { Strand } from '../../world/Strand';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from '../play/kit';
import { Coolers, Radios, Showers } from './Comforts';
import { Chop } from './Chop';
import { Craft } from './Craft';
import { Easels } from './Easel';
import { Floats } from './Floats';
import { Gull } from './Gull';
import { Hats } from './Hat';
import type { BeachToy, Near } from './kit';
import { Kites } from './Kites';
import { Parasols, Rests } from './Rests';
import { RingToss } from './RingToss';
import { Castles, Clods, Digs } from './Sand';
import { Shells } from './Shells';
import { Slacklines } from './Slackline';
import { Tower } from './Tower';
import { Trampoline } from './Trampoline';
import { Camp, Oranges, Totems, Washing } from './Uses';

/**
 * Everything to do on the sand, laid out by src/world/Beaches.ts. It is one of the playthings of `Play`: the thing that
 * stands nearest gets the E prompt, whatever its kind.
 */
export class Beach implements Toy {
  readonly coolers: Coolers;
  readonly kites: Kites;
  readonly hats: Hats;
  readonly shells: Shells;
  readonly craft: Craft;
  readonly camp: Camp;
  readonly easels: Easels;
  readonly gull: Gull;
  private toys: BeachToy[];
  private clods: Clods;

  constructor(ctx: PlayCtx, spots: BeachSpots, strand: Strand, host: { touch: boolean; persist: boolean; freeMouse: () => void; takeMouse: () => void }) {
    this.clods = new Clods(ctx);
    this.coolers = new Coolers(ctx, spots.coolers);
    this.kites = new Kites(ctx, spots.kites);
    const digs = new Digs(ctx, spots.digs, this.clods);
    this.hats = new Hats(ctx, digs, this.clods);
    this.shells = new Shells(ctx, strand, spots.tables[0]);
    this.craft = new Craft(ctx, spots.craft);
    this.camp = new Camp(ctx, spots, host);
    this.easels = new Easels(ctx, spots.easels, host.persist, host.touch);
    this.gull = new Gull(ctx);
    this.toys = [
      new Trampoline(ctx, spots.trampolines), new Slacklines(ctx, spots.slacklines), new RingToss(ctx, spots.rings), new Tower(ctx, spots.tower), new Floats(ctx, spots.floats),
      new Castles(ctx, spots.castles, this.clods), digs, this.hats, this.kites, this.coolers, new Showers(ctx, spots.showers), new Radios(ctx, spots.radios),
      new Parasols(ctx, spots.parasols), new Rests(spots.rests), this.shells, this.craft, this.camp, this.easels, this.gull,
      new Chop(ctx, spots.blocks, this.clods), new Totems(ctx, spots.totems), new Washing(ctx, spots.lines), new Oranges(ctx, spots.fruit),
    ];
  }

  /** Name of the ride that has the player, or ''. */
  get ride(): string { for (const t of this.toys) if (t.ride) return t.ride; return ''; }
  /** 0 to 1: the camera comes near for something small in the hands */
  get close(): number { return Math.max(this.shells.close, this.easels.close); }
  /** a book is open and has the keys */
  get reading(): boolean { return this.camp.book.isOpen; }
  get busy(): boolean { return !!this.ride; }

  offer(player: Player, time: number): Offer | null {
    let best: Near | null = null;
    for (const t of this.toys) { const n = t.near?.(player, time); if (n && (!best || n.d < best.d)) best = n; }
    return best;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { for (const t of this.toys) t.overlay?.(offer, hint); }

  update(dt: number, time: number, input: Input | null): void { for (const t of this.toys) t.update(dt, time, input); this.clods.update(dt); }
}
