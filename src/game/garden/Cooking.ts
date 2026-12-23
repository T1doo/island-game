import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import { at, STOVE, TOP } from '../../world/garden/plan';
import type { Offer } from '../Interact';
import { flameMaterial } from '../items/models';
import { smooth, type PlayCtx } from '../play/kit';
import { AHEAD, LEFT, type Knees } from '../turtles/kneel';
import type { Puffs } from '../vehicles/fx';
import type { Beds } from './Beds';
import { CROPS, FRUITS, RAW, type Crop, type CropId, type Produce } from './crops';
import type { Upright } from './upright';

const UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), WATER = new THREE.Color(0xb4bba8);
/** Seconds the soup takes, how long a stir shortens it, and how many bowls it gives. */
const STEW = 16, STIR = 3, BOWLS = 3;
/** Slots of `Beds.item`: what goes into the pot, and what lies in the basket on the counter. */
const DROP = 5, STOCK = 8, SHOWN = 12;

/** From the axes of the stove (tools/blender/wood_garden.py) to the world. */
const there = (x: number, y: number, z: number): THREE.Vector3 => { const s = Math.sin(STOVE.yaw), c = Math.cos(STOVE.yaw), [wx, wz] = at(STOVE.x + x * c + z * s, STOVE.z - x * s + z * c); return new THREE.Vector3(wx, TOP + y, wz); };
const POT = there(-0.55, 0.9, 0), DOOR = there(-0.55, 0.26, 0.45), BASKET = there(0.42, 0.86, 0.1), LOOK = STOVE.yaw + Math.PI;
/** Where the cook stands, and which way things lie from there. */
const COOK = there(-0.5, 0, 0.7), HALFWAY = there(-0.28, 0, 0.7), FWD = new THREE.Vector3(Math.sin(LOOK), 0, Math.cos(LOOK)), LF = new THREE.Vector3(Math.cos(LOOK), 0, -Math.sin(LOOK));

/** The clay stove of 半亩园: blow up the fire, put in what one has picked, stir, and eat the soup. */
export class Cooking {
  private stage: 'cold' | 'hot' | 'stew' | 'ready' = 'cold';
  private left = 0; private bowls = 0; private burn = 0; private things: Crop[] = []; private stirred = 0;
  private soup: THREE.Group; private bowl: THREE.Group; private broth: THREE.Group; private ladle: THREE.Group; private basket: THREE.Group;
  private tone = new THREE.Color().copy(WATER); private goal = new THREE.Color().copy(WATER); private flame: THREE.Mesh; private mat = flameMaterial(1.9);
  private power = 0; private puff = 0; private crackle; private stand = { x: COOK.x, z: COOK.z, yaw: LOOK, y: TOP + 0.02 };

  constructor(private ctx: PlayCtx, private beds: Beds, private knees: Knees, private up: Upright, private puffs: () => Puffs, group: THREE.Group, private raw: (what: Produce) => void) {
    const m = ctx.models;
    this.soup = m.spawn('farmSoup'); this.soup.position.copy(POT).y = TOP + 0.9; this.soup.scale.set(0.252, 0.5, 0.252);
    this.bowl = m.spawn('farmBowl'); this.broth = m.spawn('farmSoup'); this.broth.position.y = 0.052; this.broth.scale.set(0.068, 0.2, 0.068); this.bowl.add(this.broth);
    this.ladle = m.spawn('farmLadle'); const lid = m.spawn('farmLid'); this.basket = m.spawn('farmBasket'); this.basket.position.copy(BASKET); this.basket.rotation.y = 0.5;
    // tongues of fire in the door of the stove, the hot end at the bottom
    const tongues = [[-0.055, 0.17, 0.05], [0.0, 0.24, 0.062], [0.06, 0.15, 0.046], [0.025, 0.12, 0.05]].map(([x, h, r]) => { const g = new THREE.ConeGeometry(r, h, 9, 5, true).translate(0, h / 2, 0), uv = g.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setY(i, 0.68 * (1 - uv.getY(i))); return g.translate(x, 0, -0.02 * Math.abs(x) * 10); });
    const pos: number[] = [], uvs: number[] = []; for (const g of tongues.map((t) => t.toNonIndexed())) { pos.push(...g.getAttribute('position').array); uvs.push(...g.getAttribute('uv').array); }
    const fire = new THREE.BufferGeometry(); fire.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fire.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    this.flame = new THREE.Mesh(fire, this.mat); this.flame.position.copy(there(-0.55, 0.12, 0.47)); this.flame.rotation.y = STOVE.yaw;
    this.crackle = ctx.audio.addEmitter('fire', DOOR.x, DOOR.y, DOOR.z, { ref: 1.6, max: 20 }); this.crackle.active = false;
    for (const o of [this.bowl, this.ladle, this.flame]) o.visible = false;
    lid.position.copy(there(-1.235, 0.3, 0.08)); lid.rotation.set(0, STOVE.yaw, 1.4, 'YXZ');           // leaning against the side of the stove
    group.add(this.soup, this.bowl, this.ladle, lid, this.basket, this.flame);
    this.dye(this.tone); this.stocked();
  }

  /** (The knees and the feet are those of the garden, which knows when they are busy.) */
  get busy(): boolean { return false; }
  /** How far one may lean over the pot (less with one's own eyes, or one looks into it from above). */
  private get bow(): number { return this.ctx.player.character.headless ? 0.45 : 0.85; }
  private count(p: Produce): number { return this.ctx.store.get(`garden.have.${p}`); }
  private sound(name: string, p: THREE.Vector3, v = 0.5, rate = 1): void { this.ctx.audio.playAt(name as never, p.x, p.y, p.z, v, 2.5, 18, rate * (0.96 + Math.random() * 0.08)); }
  private dye(c: THREE.Color): void { this.ctx.models.tint(this.soup, c, true); this.ctx.models.tint(this.broth, c, true); }

  /** Lays what has been picked into the basket on the counter. */
  stocked(): void {
    const list: Produce[] = [];
    for (let round = 0; round < 4; round++) for (const p of [...CROPS.map((c) => c.id), ...Object.values(FRUITS).map((f) => f.id)] as Produce[]) if (this.count(p) > round && list.length < SHOWN) list.push(p);
    for (let i = 0; i < SHOWN; i++) {
      const p = list[i], a = i * 2.4, r = i < 7 ? 0.105 * Math.sqrt((i + 0.4) / 7) : 0.07 * Math.sqrt((i - 6.6) / 5), big = p === 'Pumpkin' || p === 'Cabbage';
      if (!p) { this.beds.item(STOCK + i, null); continue; }
      A.copy(BASKET).add(B.set(Math.cos(a) * r, (i < 7 ? 0.12 : 0.175) + (big ? 0.02 : 0), Math.sin(a) * r));
      this.beds.item(STOCK + i, p, A, Q.setFromEuler(new THREE.Euler(p === 'Corn' || p === 'Carrot' || p === 'Eggplant' ? 1.1 : 0.4, a, 0.3, 'YXZ')), big ? 0.55 : p === 'Corn' || p === 'Carrot' || p === 'Eggplant' ? 0.85 : 1);
    }
  }

  // ----------------------------------------------------------------
  /** Up to three things for the pot, as many different ones as there are. */
  private choice(): Crop[] {
    const have = CROPS.map((c) => ({ c, n: this.count(c.id) })).filter((q) => q.n > 0).sort((a, b) => b.n - a.n), out: Crop[] = [];
    for (let round = 0; round < 3; round++) for (const q of have) if (q.n > round && out.length < 3) out.push(q.c);
    return out;
  }

  offer(x: number, z: number): Offer | null {
    const pot = Math.hypot(x - COOK.x, z - COOK.z), counter = Math.hypot(x - BASKET.x + 0.75, z - BASKET.z);
    if (Math.min(pot, counter) > 1.3) return null;
    if (pot <= counter + 0.15) {
      if (this.stage === 'cold') return this.choice().length > 1 ? { text: '吹旺灶火煮汤', at: null, act: () => this.blow() } : { text: '煮汤至少要两样菜', at: null, act: () => this.ctx.notify('先去地里摘两样菜，摘下来的会放进灶台上的篮子') };
      if (this.stage === 'hot') { const c = this.choice(); return c.length ? { text: `把${[...new Set(c.map((q) => q.name))].join('、')}放进锅里`, at: null, act: () => this.fill(c) } : null; }
      if (this.stage === 'stew') return { text: '搅一搅', at: null, act: () => this.stir() };
      return { text: `盛一碗${this.name}`, at: null, act: () => this.serve() };
    }
    const r = (Object.keys(RAW) as Produce[]).filter((p) => this.count(p) > 0).sort((a, b) => this.count(b) - this.count(a))[0];
    const n = r && (CROPS.find((c) => c.id === r) ?? Object.values(FRUITS).find((f) => f.id === r))!;
    return n ? { text: `拿一${n.one}${n.name}吃`, at: BASKET, act: () => this.raw(r) } : null;
  }
  private get name(): string { return [...new Set(this.things.map((c) => c.name))].join('') + '汤'; }

  /** Down on the knees before the door; the embers of the morning come up again. */
  private blow(): void {
    const BLOWS = [0.9, 2.0, 3.1], END = 4.1, ch = this.ctx.player.character;
    this.knees.start({
      at: { x: DOOR.x, y: DOOR.y, z: DOOR.z }, yaw: LOOK, far: 0.62, seconds: END, hint: '灶膛里还有火星，慢慢吹…',
      hands: Object.fromEntries((['R', 'L'] as const).map((s) => [s, (_t: number, c: Contact) => { const k = s === 'L' ? 1 : -1; c.fist = false; c.at.copy(DOOR).addScaledVector(LEFT, 0.235 * k).addScaledVector(AHEAD, -0.03).setY(TOP + 0.36); c.into.copy(AHEAD); c.fingers.copy(UP).addScaledVector(LEFT, -0.35 * k); c.curl = 0.15; return true; }])),
      run: (t, was) => {
        const on = BLOWS.some((b) => t > b && t < b + 0.6);
        ch.face({ pucker: on ? 1 : 0.2, brow: 0.3 });
        for (const b of BLOWS) if (was < b && t >= b) {
          ch.mouth(A); this.ctx.synth.puff(A.x, A.y, A.z, 0.2);
          this.burn = Math.max(this.burn, 5); this.power = Math.max(this.power, 0.25 + 0.3 * BLOWS.indexOf(b));
          for (let i = 0; i < 8; i++) this.puffs().emit(DOOR.x + (Math.random() - 0.5) * 0.05, DOOR.y - 0.08 + Math.random() * 0.1, DOOR.z + (Math.random() - 0.5) * 0.2, -FWD.x * 0.3 + (Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 0.4, 0.012, 0, 0.8, 5, 2.2, 0.5, 0.9, 0.5, -0.3);
        }
        if (was < BLOWS[2] && t >= BLOWS[2]) this.sound('whoosh', DOOR, 0.3, 1.2);
      },
      done: (ok) => { ch.face({}); if (!ok) return; this.stage = 'hot'; this.burn = 240; this.ctx.notify('火旺了，水也热了，把菜放进锅里吧'); },
    });
  }

  /** From the basket over into the pot, one after the other. */
  private fill(list: Crop[]): void {
    const T0 = 1.0, STEP = 1.1, END = T0 + list.length * STEP + 0.5, h = new THREE.Vector3(), from = new THREE.Vector3().copy(BASKET).add(new THREE.Vector3(0, 0.27, 0)), over = new THREE.Vector3();
    from.addScaledVector(FWD, -0.05);
    const way = (t: number) => { const n = THREE.MathUtils.clamp(Math.floor((t - T0) / STEP), 0, list.length - 1), f = (t - T0) / STEP - n; over.copy(POT).addScaledVector(FWD, -0.05).addScaledVector(LF, -0.09); over.y = TOP + 1.13; h.copy(from).lerp(over, smooth(0.3, 0.68, f) * (1 - smooth(0.88, 1, n < list.length - 1 ? f : 0))); h.y += 0.1 * Math.sin(Math.PI * smooth(0.3, 0.68, f)); return { n, f }; };
    this.up.start({
      stand: { ...this.stand, x: HALFWAY.x, z: HALFWAY.z }, seconds: END, hint: '一样一样放进去…', eyes: new THREE.Vector3().copy(POT).lerp(BASKET, 0.35), bow: this.bow,       // between basket and pot, both within an arm
      hands: {
        R: (t, c) => { const { f } = way(t); c.fist = false; c.at.copy(h).addScaledVector(UP, 0.03); c.into.copy(UP).multiplyScalar(-1); c.fingers.copy(FWD).addScaledVector(UP, -0.3); c.curl = t > T0 && f > 0.15 && f < 0.74 ? 0.7 : 0.3; return true; },
      },
      run: (t, was) => {
        const { n, f } = way(t), id = list[n].id as CropId, air = smooth(0.74, 0.92, f), show = t > T0 && f > 0.12 && f < 0.92, big = id === 'Pumpkin' || id === 'Cabbage';
        A.copy(h).addScaledVector(UP, -0.06); if (air > 0) A.y = THREE.MathUtils.lerp(TOP + 1.07, TOP + 0.88, air * air);
        this.beds.item(DROP, show ? id : null, A, Q.setFromAxisAngle(FWD, 1.2 + air * 1.5), big ? 0.55 : id === 'Corn' ? 0.8 : 1);
        list.forEach((c, i) => {
          const take = T0 + (i + 0.12) * STEP, plop = T0 + (i + 0.9) * STEP;
          if (was < take && t >= take) { this.ctx.store.set(`garden.have.${c.id}`, Math.max(0, this.count(c.id) - 1)); this.stocked(); this.sound('rustle', BASKET, 0.25, 1.3); }
          if (was < plop && t >= plop) { this.sound('splash_small', POT, 0.35, 1.7); this.drops(6); this.things = list.slice(0, i + 1); this.blend(); }
        });
      },
      done: (ok) => {
        this.beds.item(DROP, null);
        if (!ok && !this.things.length) return;
        this.stage = 'stew'; this.left = STEW; this.stirred = 0; this.burn = Math.max(this.burn, 180);
        this.ctx.notify('慢慢煮着，搅一搅会更香');
      },
    });
  }
  private blend(): void {
    this.goal.setRGB(0, 0, 0);
    for (const c of this.things) { const q = new THREE.Color(c.soup); this.goal.r += q.r / this.things.length; this.goal.g += q.g / this.things.length; this.goal.b += q.b / this.things.length; }
  }
  private drops(n: number): void { for (let i = 0; i < n; i++) this.puffs().emit(POT.x + (Math.random() - 0.5) * 0.2, TOP + 0.92, POT.z + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.4, 0.7 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4, 0.016, 0, 0.3, 0.85, 0.92, 1, 0.8, 0.2, 7); }

  /** The ladle in the right fist, its bowl going round in the soup. */
  private dip(cx: number, cz: number, y: number, tilt: THREE.Vector3): void { this.ladle.position.set(cx, y, cz); this.ladle.quaternion.setFromUnitVectors(UP, tilt); }
  private stir(): void {
    const END = 3.6, axis = new THREE.Vector3(), g = new THREE.Vector3();
    const pose = (t: number) => {
      const a = t * 4.2, r = 0.13 * smooth(0.3, 0.8, t), down = smooth(0.15, 0.55, t) * (1 - smooth(END - 0.6, END - 0.25, t));
      B.copy(POT).setY(TOP + 0.885).addScaledVector(FWD, Math.cos(a) * r).addScaledVector(LF, Math.sin(a) * r);          // where its bowl is
      axis.copy(FWD).multiplyScalar(-0.42).addScaledVector(LF, -0.16).addScaledVector(UP, 1).normalize();
      g.copy(B).addScaledVector(axis, 0.37); g.y += 0.2 * (1 - down); this.dip(g.x, g.z, g.y, axis);
    };
    this.up.start({
      stand: this.stand, seconds: END, hint: '一圈一圈慢慢搅…', eyes: new THREE.Vector3().copy(POT), bow: this.bow,
      hands: { R: (t, c) => { pose(t); c.fist = true; c.at.copy(g); c.into.copy(axis); c.fingers.copy(LF).multiplyScalar(0.7).addScaledVector(FWD, 0.7); c.curl = 1; return true; } },
      run: (t, was) => { pose(t); this.ladle.visible = t > 0.1 && t < END - 0.15; for (const s of [0.7, 1.9]) if (was < s && t >= s) this.sound('paddle', POT, 0.16, 1.7); },
      done: () => { this.ladle.visible = false; this.left -= STIR; if (++this.stirred === 1 && this.left > 1) this.ctx.notify('香味飘出来了'); },
    });
  }

  /** A bowl filled with the ladle, then both hands round it and three long sips. */
  private serve(): void {
    const pl = this.ctx.player, ch = pl.character, SIPS = [3.6, 4.9, 6.1], END = 7.1, bowl = new THREE.Vector3(), g = new THREE.Vector3(), axis = new THREE.Vector3(), rest = new THREE.Vector3();
    const pose = (t: number) => {
      const near = smooth(1.9, 2.6, t), up = Math.max(...SIPS.map((s) => smooth(s - 0.45, s - 0.05, t) * (1 - smooth(s + 0.35, s + 0.75, t))));
      A.copy(POT).setY(TOP + 1.0).addScaledVector(FWD, -0.2).addScaledVector(LF, 0.3);                                  // held beside the pot
      ch.root.localToWorld(rest.set(0, (ch.headless ? 1.24 : 1.1) * ch.height / 1.7, (ch.headless ? 0.4 : 0.3) * ch.height / 1.7));
      bowl.copy(A).lerp(rest, near); ch.mouth(B).addScaledVector(FWD, 0.068).addScaledVector(UP, -0.062); bowl.lerp(B, up);
      this.bowl.position.copy(bowl); this.bowl.quaternion.setFromAxisAngle(LF, -0.62 * up);
      // the ladle: down into the pot, up, over the bowl, tipped, and away
      const d = smooth(0.2, 0.6, t) * (1 - smooth(0.75, 1.1, t)), over = smooth(1.0, 1.4, t), tip = smooth(1.4, 1.6, t) * (1 - smooth(1.75, 1.9, t));
      axis.copy(FWD).multiplyScalar(-0.4).addScaledVector(LF, -0.25 + 0.9 * -tip).addScaledVector(UP, 1).normalize();
      B.copy(POT).setY(TOP + 1.12 - 0.24 * d).lerp(A.addScaledVector(UP, 0.14).addScaledVector(LF, -0.05), over); g.copy(B).addScaledVector(axis, 0.37); this.dip(g.x, g.z, g.y, axis);
      return up;
    };
    const hold = (k: 1 | -1) => (t: number, c: Contact) => {
      const up = pose(t), both = smooth(2.0, 2.5, t);
      if (k < 0 && t < 2.0) { c.fist = true; c.at.copy(g); c.into.copy(axis); c.fingers.copy(LF).multiplyScalar(0.7).addScaledVector(FWD, 0.7); c.curl = 1; return true; }
      c.fist = false; c.at.copy(bowl).addScaledVector(LF, k * 0.072).addScaledVector(UP, 0.022 - 0.02 * up); c.into.copy(LF).multiplyScalar(-k).addScaledVector(UP, 0.55).normalize(); c.fingers.copy(FWD).addScaledVector(LF, -k * 0.35); c.curl = 0.42; c.weight = k > 0 ? 1 : both;
      return true;
    };
    this.up.start({
      stand: this.stand, seconds: END, hint: '吹一吹，小心烫…', eyes: new THREE.Vector3().copy(POT).addScaledVector(FWD, -0.1), bow: this.bow, hands: { R: hold(-1), L: hold(1) },
      run: (t, was) => {
        const up = pose(t), drunk = SIPS.filter((s) => t > s + 0.2).length;
        this.bowl.visible = t > 0.1 && t < END - 0.12; this.ladle.visible = t > 0.1 && t < 1.95;
        this.broth.visible = t > 1.5 && drunk < 3; this.broth.position.y = 0.054 - 0.011 * drunk; this.broth.scale.setScalar(0.068 - 0.008 * drunk); this.broth.scale.y = 0.2;
        if (was < 0.6 && t >= 0.6) this.sound('paddle', POT, 0.15, 1.8);
        if (was < 1.5 && t >= 1.5) this.sound('pour', bowl, 0.4, 1.5);
        if (was < 2.7 && t >= 2.7) { ch.mouth(A); this.ctx.synth.puff(A.x, A.y, A.z, 0.12); }
        for (const s of SIPS) if (was < s && t >= s) this.sound('gulp', bowl, 0.5, 1);
        if (t > 1.6 && drunk < 3 && up < 0.5 && Math.random() < 0.25) this.puffs().emit(bowl.x, bowl.y + 0.07, bowl.z, 0, 0.18, 0, 0.05, 0.1, 1, 0.9, 0.92, 0.95, 0.12, 0.6);
        ch.face({ pucker: (t > 2.6 && t < 3.1 ? 1 : 0) + up * 0.5, jaw: up * 0.25, smile: smooth(5, 5.6, t), blink: smooth(6.2, 6.4, t) * (1 - smooth(6.8, 7, t)) });
      },
      done: (ok) => {
        ch.face({}); this.bowl.visible = this.ladle.visible = false;
        if (!ok) return;
        const kinds = [...new Set(this.things)];
        this.bowls--; this.ctx.store.add('garden.cooked');
        this.ctx.notify(`${this.name}：${kinds.slice(0, 2).map((c) => c.taste).join('，')}${this.bowls ? `。锅里还有 ${this.bowls} 碗` : ''}`);
        if (!this.bowls) this.over();
      },
    });
  }
  private over(): void { this.stage = 'cold'; this.things = []; this.burn = Math.min(this.burn, 12); this.goal.copy(WATER); }

  update(dt: number): void {
    if (this.burn > 0) this.burn -= dt;
    if (this.stage === 'hot' && this.burn <= 0) this.over();
    if (this.stage === 'ready' && this.burn < 5) this.burn = 5;                                      // kept warm for whoever is hungry
    this.power += ((this.burn > 0 ? Math.min(1, 0.35 + this.burn / 20) : 0) - this.power) * (1 - Math.exp(-dt * 1.4));
    this.flame.visible = this.power > 0.03; this.crackle.active = this.power > 0.2;
    if (this.flame.visible) { this.mat.uniforms.uPower.value = this.power; this.mat.uniforms.uTime.value += dt * 0.35; this.flame.scale.set(1, 0.75 + 0.35 * this.power, 1); }
    if (this.stage === 'stew' && (this.left -= dt) <= 0) { this.stage = 'ready'; this.bowls = BOWLS; this.ctx.notify(`${this.name}煮好了，盛一碗尝尝`); this.sound('ting', POT, 0.3, 0.9); }
    const c = this.tone, far = Math.abs(c.r - this.goal.r) + Math.abs(c.g - this.goal.g) + Math.abs(c.b - this.goal.b);
    if (far > 0.004) { c.lerp(this.goal, 1 - Math.exp(-dt * 0.45)); this.dye(c); }
    if (this.stage === 'cold' || (this.puff -= dt) > 0) return;
    const boil = this.stage === 'stew' ? 1 : 0.4;
    this.puff = 0.14 / boil;
    this.puffs().emit(POT.x + (Math.random() - 0.5) * 0.3, TOP + 0.95, POT.z + (Math.random() - 0.5) * 0.3, 0.04, 0.42 + 0.2 * Math.random(), 0.03, 0.12, 0.28, 2.2, 0.9, 0.92, 0.95, 0.16 * (0.6 + boil * 0.6), 0.5);
    if (this.stage === 'stew' && Math.random() < 0.3) this.drops(1);
    if (this.power > 0.3 && Math.random() < 0.08) this.puffs().emit(DOOR.x, DOOR.y, DOOR.z + (Math.random() - 0.5) * 0.15, -FWD.x * 0.3, 0.7, 0, 0.01, 0, 0.7, 5, 2.2, 0.5, 0.9, 0.4, -0.3);
  }

  /** For tests. */
  get status(): Record<string, unknown> { return { stage: this.stage, left: this.left, bowls: this.bowls, things: this.things.map((c) => c.id), power: this.power }; }
}
