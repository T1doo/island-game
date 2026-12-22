import * as THREE from 'three';
import type { Input } from '../core/Input';
import { CUES } from '../player/Character';
import type { Player } from '../player/Player';
import type { Pick, PickCard } from '../ui/PickCard';
import type { World } from '../world/World';
import type { Campfire } from './Campfire';
import * as held from './held';
import { CookedFish } from './held/cooked';
import type { Offer } from './Interact';
import { callIt, type Cook, type Fish, type Pantry } from './Pantry';
import { FIRE_MAX, fishName } from './play/fishes';
import type { Synth } from './play/Synth';
import type { Puffs } from './vehicles/fx';

export interface RoastHost {
  player: Player; world: World; fire: Campfire; pantry: Pantry; card: PickCard; synth: Synth; puffs: () => Puffs;
  sound: (name: string, volume: number, rate: number) => void;
  notify: (text: string) => void;
  /** counts for the journal */
  count: (what: 'roast.done' | 'roast.perfect') => void;
  /** eat it right here; the stick with the fish is handed over */
  eat: (f: Fish) => void;
}

/** the picture of a fish, in the colour it has */
export const fishPicture = (f: { id: string; cook?: Cook }): string => `<span class="cook-${f.cook ?? 'raw'}"><img src="${import.meta.env.BASE_URL}icons/items/fish_${f.id}.webp" alt="" draggable="false"></span>`;

/** How far from the fire one sits, and where on the stick the middle of the fish is. */
const SIT = 1.62, MIDDLE = 0.8;
const GOLD = 0.8, BROWN = 1.35, BLACK = 1.8;
const V = new THREE.Vector3(), W = new THREE.Vector3();
const ease = (t: number) => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** What two flanks make of a fish. */
export const verdict = (a: number, b: number): Cook => {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  return hi > BLACK ? 'burnt' : lo >= GOLD && hi <= BROWN ? 'perfect' : lo >= 0.55 ? 'done' : 'half';
};

/**
 * Roasting at the campfire: one sits down with a fish on a stick, the flank towards the embers browns, E turns it, R takes it
 * off and eats it. Nothing can go wrong for good: burnt fish is eaten too, only with another face. Walking off puts it into the basket as it is.
 */
export class Roast {
  readonly fish = new CookedFish();
  /** the stick in the fist; what turns is `spin`, with the fish on it */
  readonly stick = held.make('roastStick');
  private spin = new THREE.Group();
  private left = this.stick.at('gripL');
  private on: Fish | null = null;
  private t = 0;
  private cook = [0, 0];
  /** which flank is down: 0 the +Z one */
  private down = 0;
  private turning = -1;
  private angle = 0;
  private sizzleAt = 0; private smokeAt = 0; private dripAt = 0;
  private eatIn = 0; private ready: Fish | null = null;

  constructor(private host: RoastHost) {
    this.fish.rotation.z = Math.PI / 2;           // the mouth towards the tip, the back to one side
    this.spin.add(this.fish);
    this.stick.add(this.spin);
  }

  get busy(): boolean { return !!this.on; }
  /** What the second button does. */
  get canTake(): boolean { return !!this.on && this.t > 1 && this.turning < 0; }
  /** for the warm-up and the tests */
  get state(): { cook: readonly number[]; down: number; fish: Fish | null } { return { cook: this.cook, down: this.down, fish: this.on }; }

  /** At the burning fire with something to put over it. Asked before the fire's own offers. */
  offer(player: Player): Offer | null {
    const { fire, pantry, card } = this.host, d = Math.hypot(player.pos.x - fire.at.x, player.pos.z - fire.at.z);
    if (d > 2.0 || Math.abs(player.pos.y - fire.at.y) > 1.5 || !fire.lit || fire.level < 0.4 || card.isOpen || this.eatIn > 0) return null;
    if (!pantry.raw.length) return null;
    return { text: '烤鱼', act: () => this.choose() };
  }

  private choose(): void {
    const { pantry, card, fire, player } = this.host;
    const list: Pick[] = pantry.best(pantry.raw).map((f) => ({ icon: fishPicture(f), name: fishName(f.id), sub: `${f.cm} 厘米`, off: f.cm > FIRE_MAX ? `${f.cm} 厘米，架不下，找阿贵烤` : undefined, act: () => this.start(f) }));
    list.sort((a, b) => +!!a.off - +!!b.off);
    list.push({ icon: '<svg viewBox="0 0 48 48"><path d="M24 5c3 9 12 13 12 24a12 12 0 0 1-24 0c0-5 3-8 5-11 1 3 2 4 4 5 1-7-1-11 3-18z" fill="#f0a13c"/><path d="M24 24c2 4 6 6 6 11a6 6 0 0 1-12 0c0-4 4-6 6-11z" fill="#ffe08a"/><path d="M7 7l34 34" stroke="#17323d" stroke-width="4" stroke-linecap="round"/></svg>', name: '把火熄灭', act: () => { player.startPose('kneel', { yaw: Math.atan2(fire.at.x - player.pos.x, fire.at.z - player.pos.z), duration: 1.2 }); fire.set(false); } });
    card.open('烤哪一条？', '朝下的一面会先变黄，记得翻面', list);
  }

  start(f: Fish): void {
    const { player: p, fire, world } = this.host, c = p.character;
    // down on this side of the fire, or a little way round it if something stands there
    const from = Math.atan2(p.pos.x - fire.at.x, p.pos.z - fire.at.z);
    let yaw = from;
    for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6]) {
      const x = fire.at.x + Math.sin(from + turn) * SIT, z = fire.at.z + Math.cos(from + turn) * SIT;
      if (!world.blocked(x, z, 0.25, p.pos.y + 0.1) && Math.abs(world.terrainAt(x, z) - fire.at.y) < 0.4) { yaw = from + turn; break; }
    }
    p.startPose('roast', { x: fire.at.x + Math.sin(yaw) * SIT, z: fire.at.z + Math.cos(yaw) * SIT, yaw: yaw + Math.PI, align: 0.4 });
    this.on = f; this.t = 0; this.cook = [0, 0]; this.down = 0; this.turning = -1; this.angle = 0; this.sizzleAt = 0.8; this.dripAt = 5;
    this.fish.setFish(f.id, f.cm);
    this.fish.position.y = Math.min(MIDDLE + this.fish.length / 2, 1.0);       // the point just looks out of the mouth
    this.spin.rotation.y = 0;
    this.stick.scale.setScalar(1);
    c.grip(this.stick, 'handR');
    this.host.sound('rustle', 0.3, 1.4);
  }

  private turn(): void {
    if (this.turning >= 0 || this.t < 0.9) return;
    this.turning = 0;
    this.host.player.poseSwap('roastTurn');
  }

  private finish(eat: boolean): void {
    const f = this.on!, { player, pantry, notify } = this.host, cook = verdict(this.cook[0], this.cook[1]);
    this.on = null;
    player.character.detach(this.stick);
    if (this.cook[0] + this.cook[1] < 0.12) { notify('还没热就拿下来了，鱼放回了鱼篓'); if (player.state === 'pose') player.endPose(); return; }
    const done: Fish = { ...f, cook };
    pantry.take(f);
    this.host.count('roast.done'); if (cook === 'perfect') this.host.count('roast.perfect');
    if (!eat) { pantry.put(done); notify(`${callIt(done)}收进了鱼篓`); return; }
    player.endPose();
    this.ready = done; this.eatIn = 0.75;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.on) return;
    if (this.t < 0.9) { hint(`把${fishName(this.on.id)}串好，凑近炭火`); return; }
    offer('翻面', () => this.turn());
    const now = this.cook[this.down], other = this.cook[1 - this.down], both = now >= GOLD && other >= GOLD;
    const how = now > BLACK ? '冒黑烟了，这一面烤焦啦' : now > BROWN ? '有点焦味了，快翻面' : both ? '两面都金黄，可以吃了' : now >= GOLD ? '这一面金黄了，翻个面吧' : now > 0.45 ? '滋滋冒油，香味出来了' : '鱼皮慢慢收紧，再等等';
    hint(`${how} · 按 R 取下来吃 · 按移动键收进鱼篓`);
  }

  update(dt: number, time: number, input: Input | null): void {
    if (this.eatIn > 0 && (this.eatIn -= dt) <= 0) { const f = this.ready!; this.ready = null; if (this.host.player.state === 'ground') this.host.eat(f); else { this.host.pantry.put(f); this.host.notify(`${callIt(f)}收进了鱼篓`); } }
    if (!this.on) return;
    const { player: p, fire, synth } = this.host, c = p.character;
    if (p.state !== 'pose' || !p.posing?.startsWith('roast')) { this.finish(false); return; }
    this.t += dt;
    if (this.canTake && input?.hit('KeyR')) { this.finish(true); return; }
    if (this.turning >= 0) {
      const was = this.turning, at = CUES.roastTurn.at.turn;
      this.turning += dt;
      this.spin.rotation.y = this.angle + Math.PI * ease((this.turning - at) / 0.34);
      if (was < at && this.turning >= at) { this.down = 1 - this.down; this.sizzleAt = 0; this.host.sound('whoosh', 0.16, 1.7); }
      if (this.turning > CUES.roastTurn.length) { this.turning = -1; this.angle = (this.angle + Math.PI) % (2 * Math.PI); this.spin.rotation.y = this.angle; p.poseSwap('roast'); }
    }
    // the left hand on the stick, wherever the right one has it
    const k = ease((this.t - 0.55) / 0.4);
    this.left.updateWorldMatrix(true, false);
    c.reach('L', this.left.getWorldPosition(V), { weight: k });
    // heat: from below, as strong as the fire is; a bigger fish takes longer. The upper flank only gets warm.
    const rate = (k * fire.level * dt) / (9 + this.on.cm * 0.11), cook = this.cook;
    cook[this.down] = Math.min(2, cook[this.down] + rate); cook[1 - this.down] = Math.min(2, cook[1 - this.down] + rate * 0.1);
    this.fish.setCook(cook[0], cook[1]);
    // what one hears and smells of it
    const now = cook[this.down], hot = Math.min(1, 0.25 + now), at = this.fish.localToWorld(W.set(-this.fish.length * 0.5, 0, 0));
    if (this.t > 1 && (this.sizzleAt -= dt) <= 0) { this.sizzleAt = 0.3 + Math.random() * 0.12; synth.sizzle(at.x, at.y, at.z, hot); }
    if (this.t > 1 && (this.smokeAt -= dt) <= 0) {
      const burnt = THREE.MathUtils.smoothstep(now, 1.3, 1.9), g = 0.78 - 0.66 * burnt;
      this.smokeAt = 0.24 - 0.12 * burnt;
      this.host.puffs().emit(at.x + (Math.random() - 0.5) * 0.14, at.y + 0.05, at.z + (Math.random() - 0.5) * 0.14, 0.05, 0.45 + 0.2 * Math.random(), 0.03, 0.07, 0.16, 1.6 + burnt, g, g, g, 0.05 + 0.12 * Math.min(1, now) + 0.25 * burnt, 0.5);
    }
    // a drop of fat now and then: the flames leap at it
    if (now > 0.4 && (this.dripAt -= dt) <= 0) { this.dripAt = 2.2 + Math.random() * 3; fire.flare = 1; synth.sizzle(at.x, at.y - 0.3, at.z, 1.5); }
    void time;
  }
}
