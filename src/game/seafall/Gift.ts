import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { smooth, type PlayCtx } from '../play/kit';
import type { Offer } from '../Interact';
import { Walkup } from '../play/walkup';

const KINDS = ['shellCowrie', 'coralBit', 'shellMoon', 'shellFan', 'shellTurban', 'shellCone', 'shellWhelk'];
/** seconds: the hand is down, the thing is held up and looked at, all done */
const DOWN = 0.95, LOOK = 1.8, DONE = 3.3;
const H = new THREE.Vector3();

/** Whoever has danced with the boobies is one of them: on another day the dancer brings a present, as they do. At most one a day. */
export class Gift {
  /** what lies on the ledge, or is being brought */
  thing: THREE.Group | null = null;
  lying = false;
  private kind = 0; private t = -1;
  private walk: Walkup; private hand = new THREE.Vector3();

  constructor(private ctx: PlayCtx, private day: () => number) { this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y)); }

  get due(): boolean { const s = this.ctx.store; return !this.thing && s.get('seafall.dance') > 0 && s.get('seafall.day', -1) !== this.day(); }
  get busy(): boolean { return this.t >= 0 || this.walk.busy; }
  /** They danced today, or the present was handed over. */
  done(): void { this.ctx.store.set('seafall.day', this.day()); }

  take(): void {
    this.kind = this.ctx.store.get('seafall.gifts') % KINDS.length; this.lying = false;
    this.thing = this.ctx.models.spawn(KINDS[this.kind]);
    this.ctx.group.add(this.thing);
  }
  /** In the beak: a world position. */
  carry(at: THREE.Vector3, yaw: number): void { this.thing?.position.set(at.x, at.y - 0.03, at.z); this.thing?.rotation.set(0, yaw, 0.5); }
  lay(x: number, z: number, y: number): void {
    if (!this.thing) return;
    this.thing.position.set(x, this.ctx.world.groundAt(x, z, y + 0.4), z); this.thing.rotation.set(0, this.thing.rotation.y, 0); this.lying = true; this.done();
    this.ctx.synth.clack(x, y, z, 1.6, 0.12);
  }
  drop(): void { this.thing?.removeFromParent(); this.thing = null; this.lying = false; this.t = -1; }

  offer(player: Player): Offer | null {
    const g = this.thing, p = player.pos;
    if (!g || !this.lying || this.busy || player.state !== 'ground' || Math.hypot(g.position.x - p.x, g.position.z - p.z) > 1.7 || Math.abs(g.position.y - p.y) > 0.8) return null;
    return { text: '收下它的礼物', at: null, act: () => this.pick(g) };
  }

  private pick(g: THREE.Group): void {
    const pl = this.ctx.player, dx = g.position.x - pl.pos.x, dz = g.position.z - pl.pos.z, d = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), far = pl.character.headless ? 0.85 : 0.5;
    this.walk.start({ x: g.position.x - dx / d * far, z: g.position.z - dz / d * far, yaw, y: pl.pos.y }, () => {
      const own = pl.character.headless, home = g.position.clone(), fx = Math.sin(yaw), fz = Math.cos(yaw);
      pl.startPose('kneel', { yaw, lock: true });
      this.ctx.face(yaw, own ? 0.95 : 0.3, 0.8);
      this.t = 0;
      const at = (t: number, out: THREE.Vector3): THREE.Vector3 => {
        const down = smooth(0.3, DOWN, t) * (1 - smooth(DOWN + 0.2, LOOK, t));
        return out.set(pl.pos.x + fx * 0.36 + fz * -0.06, pl.pos.y + 0.98, pl.pos.z + fz * 0.36 - fx * -0.06).lerp(H.copy(home).setY(home.y + 0.07), down);
      };
      pl.touch.start({
        seconds: DONE, bow: own ? 0.7 : 1.2, back: own ? -0.4 : 0, eyes: home.clone(),
        R: (t, c) => { at(t, c.at); const up = smooth(DOWN + 0.2, LOOK, t); c.into.set(fx * 0.4, -1 + 1.9 * up, fz * 0.4).normalize(); c.fingers.set(fx, -0.4 + 0.5 * up, fz).normalize(); c.curl = 0.35 + 0.25 * smooth(DOWN - 0.1, DOWN + 0.1, t); c.weight = smooth(0.05, 0.35, t); return this.t >= 0; },
        held: () => { if (this.t > DOWN && this.thing) { pl.character.hand('R', this.hand); this.thing.position.copy(this.hand); this.thing.position.y += 0.03 * smooth(DOWN, LOOK, this.t); } },
      });
    });
  }

  update(dt: number): void {
    this.walk.update(dt);
    if (this.t < 0) return;
    const pl = this.ctx.player, was = this.t; this.t += dt;
    if (pl.state !== 'pose') { this.have(); return; }
    if (was < DOWN && this.t >= DOWN) this.ctx.audio.playAt('rustle', pl.pos.x, pl.pos.y + 0.3, pl.pos.z, 0.15, 2, 10);
    if (this.t >= DONE) { pl.endPose(pl.pos.x, pl.pos.z); this.have(); }
  }

  private have(): void {
    this.drop();
    const n = this.ctx.store.add('seafall.gifts');
    this.ctx.notify(n === 1 ? '它送了你一件小礼物。蓝脚鲣鸟只送给自己喜欢的舞伴' : `你的舞伴又送来一件小礼物 · 第 ${n} 件`);
  }
}
