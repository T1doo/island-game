import type { Player } from './Player';

/** What the body has to go by. */
export interface Surroundings {
  /** Hour of the day, 0 to 24. */
  hour: number;
  /** Depth of water the feet stand in, metres. */
  water: number;
  /** Close to a burning fire. */
  fire: boolean;
  /** At a place with a view worth a deep breath. */
  view: boolean;
  /** Under a roof or in the cave: no wind, no sun. */
  inside: boolean;
}

/**
 * What the body does of its own accord: shaking the water off after a swim, catching its breath after a long run, rubbing its
 * hands by the fire, shivering on the summit. Each only waits for the player to stand still for a moment and ends as soon as they move
 * (Animator plays them like the small idle movements).
 */
export class Moods {
  private swum = 0; private ran = 0; private since: Record<string, number> = {};
  private time = 0;

  constructor(private player: Player) {}

  /** `free`: nothing else wants the hands or the view (no menu, third person). */
  update(dt: number, s: Surroundings, free: boolean): void {
    const p = this.player;
    this.time += dt;
    if (p.state === 'swim') this.swum = Math.min(12, this.swum + dt); else if (s.water > 0.05) this.swum = Math.max(this.swum, 0); else if (p.state === 'ground') this.swum = Math.max(0, this.swum - dt * 0.6);
    this.ran = p.state === 'ground' && p.speed > 6.5 ? Math.min(20, this.ran + dt) : Math.max(0, this.ran - dt * (p.speed > 1 ? 0.6 : 1.6));
    if (!free || p.state !== 'ground' || p.speed > 0.35 || p.crouching || p.busy) return;
    const high = p.pos.y, night = s.hour > 19.5 || s.hour < 5.5;
    if (this.swum > 1 && s.water < 0.05) { this.swum = 0; this.ask('e_dry', 8); }
    else if (this.ran > 7) { this.ran = 0; this.ask('e_pant', 15); }
    else if (s.water > 0.05 || s.inside) return;
    else if (s.fire) this.ask('e_warm', 24);
    else if (high > 150 || (night && high > 70)) this.ask('e_shiver', 38);
    else if (s.view && !night) this.ask('e_breathe', 75);
    else if (s.hour > 22.5 || s.hour < 5) this.ask('n_yawn', 60);
    else if (s.hour > 11 && s.hour < 15 && high < 25) this.ask('n_wipe', 90);
  }

  /** At most once in so many seconds. */
  private ask(clip: string, every: number): void {
    if (this.time - (this.since[clip] ?? -1e9) < every) return;
    this.since[clip] = this.time;
    this.player.character.urge(clip);
  }
}
