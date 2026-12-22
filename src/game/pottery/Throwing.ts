import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Contact } from '../../player/Touch';
import type { Villa } from '../../villa/Villa';
import { ParlourGame, type ParlourCtx } from '../parlour/common';
import { lay } from '../tea/common';
import type { PotteryCraft } from './PotteryCraft';
import { CLAY, KNOTS, NARROWEST, THIN, WIDEST, PotMesh, form, fresh, mean, radius, wall } from './works';

/** The head of `pot_wheel` and its stool (tools/villa/pottery_items.py). */
const HEAD = 0.561, STOOL = 0.52;
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const LOWEST = 0.022, HIGHEST = 0.34, REACH = 0.15;
/** Seconds until the lump runs true, and until it is a pot one can shape. */
const CENTRED = 1.7, OPEN = 3.3;

/**
 * The potter's wheel: a lump of clay between two wet hands. The hands go up and down along the wall and press it narrower
 * or let it out; held, they draw it up as far as the clay goes. There is no way to spoil it.
 */
export class Throwing extends ParlourGame {
  readonly ride = 'wheel';
  readonly leave = '割线取下';
  private pot: PotMesh;
  private r: number[] = []; private h = 0.075;
  private t = 0; private at = 0.6; private spin = 0; private speed = 0; private pull = 0; private press = 0; private wet = 0; private said = '';
  private cam = new THREE.Vector3(); private worked = 0; private looks = 0; private frame = 0; private skin = fresh();

  constructor(c: ParlourCtx, villa: Villa, item: { p: number[]; r: number }, private craft: PotteryCraft) {
    super(c, villa, item);
    this.pot = new PotMesh(villa, 48);
    this.pot.mesh.position.set(0, HEAD, 0);
    this.pot.mesh.visible = false;
    this.group.add(this.pot.mesh);
  }

  get button(): string { return this.t < OPEN ? '稍等' : '提拉'; }

  offer(at: THREE.Vector3): string | null {
    const p = this.local(at, new THREE.Vector3());
    if (Math.abs(p.y) > 0.6 || Math.abs(p.x) > 1.05 || p.z < 0.2 || p.z > 1.7) return null;
    const s = this.craft.saved.stage;
    return s === 'none' || s === 'clay' || s === 'kiln' || s === 'walled' || s === 'cool' ? '坐到拉坯机前' : null;
  }

  begin(): void {
    const s = this.craft.saved.stage, pl = this.c.player;
    if (s !== 'clay') {
      this.c.notify(s === 'none' ? '转盘上还没有泥：先到旁边的揉泥台揉一块陶泥' : '窑里还有一件在等着，先把它取出来，再做下一件');
      this.stop();
      return;
    }
    this.world(0, 0, STOOL, this.cam);
    pl.startPose('chairTable', { x: this.cam.x, z: this.cam.z, y: this.cam.y, yaw: this.yaw + Math.PI, lock: true });
    this.craft.lay();
    this.restart();
    this.c.player.touch.start({ seconds: 1e6, bow: 0.55, eyes: null, L: (_t, k) => this.hand(-1, k), R: (_t, k) => this.hand(1, k) });
  }

  private restart(): void {
    const w = this.skin = fresh();
    this.r = w.r.map((v) => v / 1000); this.h = w.h / 1000; this.t = 0; this.at = 0.6; this.pull = this.press = 0; this.worked = 0; this.speed = 0;
    this.pot.mesh.visible = true;
    this.draw(true);
  }

  tidy(): void { this.pot.mesh.visible = false; }

  override stop(): void {
    const had = this.active && this.pot.mesh.visible && this.t > 0.2;
    this.c.player.touch.stop();
    super.stop();
    if (had && this.t > OPEN) { this.craft.thrown({ r: this.r.map((v) => Math.round(v * 1000)), h: Math.round(this.h * 1000), g: [-1, -1], heat: 1, seed: Math.floor(Math.random() * 1e6) }); }
    else if (had) this.craft.lift();
    this.pot.mesh.visible = false;
  }

  hint(): string {
    if (this.t < CENTRED) return '扶住泥团，让它转稳';
    if (this.t < OPEN) return '拇指按进中间，开出口来';
    return 'W S 移动双手 · A D 收拢或撑开 · 按住 空格 提拉 · R 重来 · 按 E 割下来';
  }

  update(dt: number, input: Input | null): void {
    this.t += dt;
    this.speed += (1 - this.speed) * (1 - Math.exp(-dt * 1.6));
    this.spin = (this.spin + dt * 11 * this.speed) % (2 * Math.PI);
    this.pot.mesh.rotation.y = this.spin;
    const ready = this.t > OPEN;
    let press = 0, pull = false;
    if (input && ready) {
      if (input.hit('KeyR')) { this.restart(); this.c.sound.thud(this.centre.x, this.centre.y + HEAD, this.centre.z); return; }
      const ky = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + input.stickY, kx = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + input.stickX;
      this.at = clamp(this.at + (ky * dt * 0.13 - input.lookY * 0.00032) / this.h, 0, 1);
      press = clamp(kx, -1, 1) * dt * 0.05 + clamp(input.lookX * 0.00016, -0.006, 0.006);
      pull = input.down('Space') || (input.locked && input.down('Mouse0'));
    }
    if (press) this.squeeze(press);
    this.press += ((press > 1e-5 ? 1 : press < -1e-5 ? -1 : 0) - this.press) * (1 - Math.exp(-dt * 9));
    this.pull += ((pull ? 1 : 0) - this.pull) * (1 - Math.exp(-dt * 7));
    if (pull) this.raise(dt);
    if (press || pull) {
      this.worked += dt;
      if ((this.wet -= dt) < 0) { this.wet = 0.9 + Math.random() * 0.7; this.craft.slosh(this.centre.x, this.centre.y + HEAD, this.centre.z); }
    }
    this.settle(dt);
    const moving = press !== 0 || pull || this.t < OPEN + 0.1;
    if (moving) this.looks = 0.5; else this.looks -= dt;                       // (a moment longer: the clay still settles)
    if (this.looks > 0) this.draw(!moving);
    if (ready) this.tell();
    this.film();
  }

  /** Lets the wall out (or presses it in) where the hands are. */
  private squeeze(d: number): void {
    const u = this.at, wide = clamp(0.035 / this.h, 0.1, 0.3);
    for (let i = 0; i < KNOTS; i++) {
      const v = i / (KNOTS - 1), k = Math.exp(-(((v - u) / wide) ** 2)) * (i === 0 ? 0.55 : 1);
      this.r[i] = clamp(this.r[i] + d * k, i < 2 ? 0.028 : NARROWEST, i === 0 ? 0.11 : WIDEST);
    }
  }
  private raise(dt: number): void {
    const most = Math.min(HIGHEST, CLAY / (2 * Math.PI * mean2(this.r) * THIN));
    const was = this.h;
    this.h = Math.min(Math.max(most, this.h), this.h + dt * 0.055 * smooth(most - this.h, 0, 0.02));
    // drawn up, the wall comes in a little by itself: clay goes where it came from
    const k = this.h / was - 1;
    for (let i = 1; i < KNOTS; i++) this.r[i] = Math.max(NARROWEST, this.r[i] * (1 - 0.22 * k * smooth(i, 0, KNOTS - 1)));
    this.at = Math.min(1, this.at + dt * 0.12);
  }

  /** What clay does by itself: no steeper than it can hang, no thinner than it stands. */
  private settle(dt: number): void {
    const dy = this.h / (KNOTS - 1), most = dy * 2.6, s = 1 - Math.exp(-dt * 14);
    for (let i = 1; i < KNOTS; i++) {
      const d = this.r[i] - this.r[i - 1], over = Math.abs(d) - most;
      if (over > 0) { const m = Math.sign(d) * over * 0.5 * s; this.r[i] -= m; this.r[i - 1] += m; }
    }
    for (let i = 1; i < KNOTS - 1; i++) { const bend = (this.r[i - 1] + this.r[i + 1]) / 2 - this.r[i]; if (Math.abs(bend) > 0.006) this.r[i] += (bend - Math.sign(bend) * 0.006) * s; }
    const stands = CLAY / (2 * Math.PI * mean2(this.r) * THIN);
    if (this.h > stands) this.h += (stands - this.h) * (1 - Math.exp(-dt * 6));
    this.h = Math.max(LOWEST, this.h);
  }

  private draw(all = false): void {
    const mm = this.r.map((v) => v * 1000), start = smooth(this.t, 0.3, CENTRED), open = smooth(this.t, CENTRED + 0.2, OPEN);
    // from the lump that was put down to a low cylinder
    const dome = (i: number) => { const u = i / (KNOTS - 1); return 66 * Math.sqrt(Math.max(0.02, 1 - (u * 0.97) ** 2.6)); };
    const w = { r: mm.map((v, i) => lerp(dome(i), v, Math.max(open, start * 0.4))), h: lerp(this.h * 1000 + 22 - 16 * start, this.h * 1000, open) };
    this.pot.shape(w, open, 0.05 * (1 - start));
    if (all || ++this.frame % 3 === 0) { this.skin.h = w.h; this.pot.paint(this.skin, 'wet'); }        // the shade inside goes with the height
  }

  private tell(): void {
    const w = { r: this.r.map((v) => v * 1000), h: this.h * 1000 }, t = wall(w) * 1000, text = `${form(w)}|${(this.h * 100).toFixed(0)}|${t.toFixed(0)}`;
    if (text === this.said) return;
    this.said = text;
    this.c.hud.score(`像一只<b>${form(w)}</b>`, `高 ${(this.h * 100).toFixed(0)} 厘米 · 口径 ${(this.r[KNOTS - 1] * 200).toFixed(0)} 厘米`, t < 5.4 ? '泥壁已经很薄了' : `泥壁 ${t.toFixed(0)} 毫米`);
  }

  /** The hands on both sides of the wall, where the player's eyes see them. `side`: 1 the right hand, on the item's +x. */
  private hand(side: number, k: Contact): boolean {
    if (!this.active) return false;
    const early = smooth(this.t, CENTRED + 0.1, CENTRED + 0.7) * (1 - smooth(this.t, OPEN - 0.4, OPEN));
    const u = this.t < OPEN ? 0.55 : this.at, mm = this.r.map((v) => v * 1000), y = Math.max(0.018, this.h * u), r = radius(mm, u);
    const lean = 0.012 * Math.sin(this.t * 2.1 + side), give = this.press < 0 ? 0.002 : 0.006 * this.press, z = 0.03 + 0.02 * early;
    const out = Math.max(0.027, Math.sqrt(Math.max(1e-4, r * r - z * z)) + 0.004) + give, shut = 1 - smooth(r, 0.03, 0.075);
    // while the lump is opened the hands lie over it and the thumbs go in
    lay(k, this.group, [side * lerp(out, 0.045, early), HEAD + lerp(y, this.h + 0.012, early) + lean * 0.2, z], [-side * lerp(1, 0.45, early), lerp(0, -0.9, early), -0.12], [side * (0.05 - 0.5 * shut * (1 - early)), lerp(0.12 + 0.2 * this.pull, -0.2, early), -1], lerp(0.34, 0.2, early));
    return true;
  }

  /** Over the player's own hands, close enough to see the grooves. */
  private film(): void {
    const s = this.shot, tall = clamp(this.h, 0.06, REACH * 2.4);
    this.world(0.03, HEAD + 0.5 + tall * 0.55, 0.44, this.cam); s.at.copy(this.cam);
    this.world(0, HEAD + tall * 0.42, -0.02, this.cam); s.to.copy(this.cam);
    s.fov = 52; s.near = 0.05;
  }

  rest(): void { /* nothing goes on without a potter */ }
}
const mean2 = (r: readonly number[]): number => r.reduce((s, q) => s + q, 0) / r.length;
