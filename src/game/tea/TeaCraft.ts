import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Villa } from '../../villa/Villa';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from '../play/kit';
import { Brewing } from './Brewing';
import type { TeaCtx, TeaHost } from './common';
import { Picking } from './Picking';
import { Roasting } from './Roasting';
import { Zither } from './Zither';

/**
 * Tea from the bush to the cup, all by hand: picked on the terraces of the tea hill, roasted in the iron wok of the tea
 * house 云岫茶舍, brewed and drunk at its tables. What stands in the house is found by its furniture (`tea_stove`,
 * `tea_brew_table`, `zither_table`) when the house loads.
 */
export class TeaCraft implements Toy {
  readonly picking: Picking;
  readonly woks: Roasting[] = []; readonly tables: Brewing[] = []; readonly zithers: Zither[] = [];
  private c: TeaCtx;

  constructor(play: PlayCtx, host: TeaHost) {
    this.c = { play, ...host };
    this.picking = new Picking(this.c);
  }

  /** Puts the wok, the tea things and the strings into a house as it is built. */
  furnish(v: Villa): void {
    for (const it of v.data?.items ?? []) {
      if (it.n === 'tea_stove') this.woks.push(new Roasting(this.c, v, it));
      else if (it.n === 'tea_brew_table') this.tables.push(new Brewing(this.c, v, it));
      else if (it.n === 'zither_table') this.zithers.push(new Zither(this.c, v, it));
    }
  }

  get busy(): boolean { return this.picking.busy || this.woks.some((w) => w.busy) || this.tables.some((t) => t.busy); }
  /** The tea in the wok may be taken out (the second button on a phone). */
  get canTake(): boolean { return this.woks.some((w) => w.canTake); }

  offer(player: Player): Offer | null {
    const o = this.picking.offer(player);
    if (o) return o;
    for (const w of this.woks) { const p = w.offer(player); if (p) return p; }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    for (const t of [...this.woks, ...this.tables, ...this.zithers]) t.overlay(offer, hint);
  }

  /** 0..1: how far the camera of the view from outside has come near, to see what the hands do. */
  close = 0;

  update(dt: number, time: number, input: Input | null): void {
    this.picking.update(dt, time);
    for (const w of this.woks) w.update(dt, input);
    for (const t of this.tables) t.update(dt);
    for (const z of this.zithers) z.update(dt);
    const near = this.picking.busy || this.woks.some((w) => w.busy || w.admired) || this.tables.some((t) => t.here) || this.zithers.some((z) => z.here) ? 1 : 0;
    this.close = Math.abs(near - this.close) < 0.004 ? near : this.close + (near - this.close) * (1 - Math.exp(-dt * 3.5));
  }
}
