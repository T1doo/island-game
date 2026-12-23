import * as THREE from 'three';
import type { Contact } from '../../player/Touch';
import type { Player } from '../../player/Player';
import { ORCHIDS, TREES } from '../../world/canopy/plan';
import { Upright } from '../garden/upright';
import type { Offer } from '../Interact';
import { smooth, type PlayCtx, type Toy } from '../play/kit';

const KINDS = [{ model: 'orchidA', name: '蝴蝶兰', smell: '淡淡的，像雨后的风' }, { model: 'orchidB', name: '万代兰', smell: '有一点甜，像熟透的李子' }, { model: 'orchidC', name: '石斛兰', smell: '蜂蜜一样的香' }] as const;
const UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector3();
/** Plants the keepers of the walk have put there: those bloom from the start. */
const THEIRS = new Set([1, 6, 10]);
/** Seconds: a seedling is taken, held to the bark, pressed in, let go. Hours: buds open, in full bloom. */
const TAKE = 0.95, SET = 1.85, LET = 4.3, BUDS = 18, FULL = 34;

interface Plot { at: THREE.Vector3; out: THREE.Vector3; basket: THREE.Vector3; stand: { x: number; z: number; yaw: number; y: number }; kind: number; /** which copy of its kind */ n: number }

/** Orchids on the trunks of the canopy walk: one takes a seedling out of the basket and presses it into the moss; within two days it blooms, and stays. */
export class Orchids implements Toy {
  readonly plots: Plot[] = []; private up: Upright; private leaves: THREE.InstancedMesh[][]; private blooms: THREE.InstancedMesh[][];
  private held: { i: number; t: number } | null = null; private tick = 0;

  constructor(private ctx: PlayCtx, private today: () => number) {
    this.up = new Upright(ctx);
    for (const { tree, a } of ORCHIDS) for (const s of [-1, 1]) {
      const t = TREES[tree], b = a + s * 0.52 * 0.55 / t.r, out = new THREE.Vector3(Math.cos(b), 0, Math.sin(b)), i = this.plots.length, m = a + (b - a) * 0.45, r = t.r + 0.52;
      this.plots.push({ at: new THREE.Vector3(t.x, t.y + (s > 0 ? 1.44 : 1.32), t.z).addScaledVector(out, t.r * 0.99), out, basket: new THREE.Vector3(t.x + Math.cos(a) * (t.r + 0.17), t.y + 1.08, t.z + Math.sin(a) * (t.r + 0.17)),
        stand: { x: t.x + Math.cos(m) * r, z: t.z + Math.sin(m) * r, yaw: Math.atan2(-Math.cos(m), -Math.sin(m)), y: t.y }, kind: i % 3, n: Math.floor(i / 3) });
    }
    const many = (name: string) => { const l = ctx.models.spawnMany(name, Math.ceil(this.plots.length / 3)); for (const m of l) { m.userData.name = name; ctx.group.add(m); } return l; };
    this.leaves = KINDS.map((k) => many(k.model)); this.blooms = KINDS.map((k) => many(`${k.model}Bloom`));
    this.show();
    const mid = new THREE.Vector3(TREES[1].x, TREES[1].y + 1.4, TREES[1].z);
    for (const m of [...this.leaves, ...this.blooms].flat()) { m.boundingSphere = new THREE.Sphere(mid.clone(), 19); m.frustumCulled = true; }
  }

  get busy(): boolean { return this.up.busy; }
  private now(): number { return 1000 + this.today() * 24 + (this.ctx.hour() + 18) % 24; }
  /** Hours since a plant was put there, -1 where nothing grows. */
  private age(i: number): number { const s = this.ctx.store.get(`canopy.orchid${i}`); return s ? Math.max(0, this.now() - s) : THEIRS.has(i) ? 999 : -1; }

  private set(i: number, at: THREE.Vector3, size: number, bloom: number): void {
    const p = this.plots[i];
    X.crossVectors(UP, p.out);
    for (const [list, k] of [[this.leaves[p.kind], size], [this.blooms[p.kind], bloom]] as const) {
      M.makeBasis(X, UP, p.out).scale(S.setScalar(Math.max(k, 1e-4))).setPosition(at);
      for (const m of list) { m.setMatrixAt(p.n, M); m.instanceMatrix.needsUpdate = true; }
    }
  }
  private show(): void { this.plots.forEach((p, i) => { if (this.held?.i === i) return; const h = this.age(i); this.set(i, p.at, h < 0 ? 0 : 0.8 + 0.2 * smooth(0, FULL, h), smooth(BUDS, FULL, h)); }); }

  offer(player: Player): Offer | null {
    if (this.busy) return null;
    const q = player.pos;
    let best = -1, d = 0.95;
    this.plots.forEach((p, i) => {
      if (Math.abs(q.y - p.stand.y) > 0.7) return;
      const e = Math.hypot(q.x - p.stand.x, q.z - p.stand.z) - (this.age(i) < 0 ? 0.12 : 0);
      if (e < d) { d = e; best = i; }
    });
    if (best < 0) return null;
    const p = this.plots[best], h = this.age(best), k = KINDS[p.kind];
    if (h < 0) return { text: `种一株${k.name}`, act: () => this.plant(best) };
    return h > BUDS + 6 ? { text: `闻一闻${k.name}`, act: () => this.smell(best) } : null;
  }

  private plant(i: number): void {
    const p = this.plots[i], own = this.ctx.player.character.headless, from = p.basket.clone().addScaledVector(UP, 0.06), way = new THREE.Vector3(), pressed = (t: number) => 0.012 * Math.max(0, Math.sin((t - SET) * 7.5));
    // the eyes begin at the basket and follow the plant to the bark
    const there = p.at.clone().addScaledVector(p.out, own ? 0.02 : 0), eyes = from.clone();
    /** where the plant is, from the basket to the bark */
    const plant = (t: number) => { const k = smooth(TAKE, SET, t); way.copy(from).lerp(p.at, k).addScaledVector(p.out, 0.16 * Math.sin(k * Math.PI)); way.y += 0.07 * Math.sin(k * Math.PI); return way; };
    const palm = (c: Contact, side: number) => { c.fist = false; c.into.copy(p.out).negate(); c.fingers.set(0, 1, 0).addScaledVector(X.crossVectors(UP, p.out), side * -0.5); };
    this.up.start({
      stand: p.stand, seconds: LET + 0.45, hint: '把根按进苔藓里…', bow: own ? 0.2 : 0.35, eyes,
      hands: {
        R: (t, c) => { if (t > LET) return false; plant(t); palm(c, 1); X.crossVectors(UP, p.out); c.at.copy(way).addScaledVector(p.out, 0.055 - pressed(t)).addScaledVector(X, 0.05); c.at.y -= 0.075; c.curl = 0.5; },
        L: (t, c) => { if (t < SET - 0.1 || t > LET) return false; palm(c, -1); X.crossVectors(UP, p.out); c.at.copy(p.at).addScaledVector(p.out, 0.05 - pressed(t + 0.42)).addScaledVector(X, -0.075); c.at.y -= 0.05 + 0.03 * Math.sin((t - SET) * 1.9); c.curl = 0.3; },
      },
      run: (t, was) => {
        this.held = { i, t };
        eyes.lerpVectors(from, there, smooth(TAKE - 0.1, SET - 0.1, t));
        this.set(i, plant(t), t < TAKE - 0.25 ? 0 : 0.8, 0);
        for (let k = 0; k < 3; k++) { const at = SET + 0.35 + k * 0.84; if (was < at && t >= at) this.ctx.synth.patter(p.at.x, p.at.y, p.at.z); }
      },
      done: (ok) => {
        this.held = null;
        if (ok) { this.ctx.store.set(`canopy.orchid${i}`, this.now()); this.ctx.store.add('canopy.planted'); this.ctx.notify(`种好了一株${KINDS[p.kind].name}，过两天来看花`); }
        this.show();
      },
    });
  }

  private smell(i: number): void {
    const p = this.plots[i], k = KINDS[p.kind], own = this.ctx.player.character.headless, bloom = p.at.clone().addScaledVector(p.out, 0.24).setY(p.at.y + (p.kind === 2 ? 0.02 : 0.2));
    this.up.start({
      stand: { ...p.stand, x: p.stand.x + p.out.x * 0.12, z: p.stand.z + p.out.z * 0.12 }, seconds: 3.2, hint: k.smell, bow: own ? 0.12 : 0.4, eyes: bloom,
      hands: { R: (t, c) => { if (t > 2.8) return false; c.fist = false; c.at.copy(bloom); c.at.y -= 0.075; c.into.copy(UP); c.fingers.copy(p.out).negate(); c.curl = 0.35; } },
      done: (ok) => { if (ok) this.ctx.store.add('canopy.smelled'); },
    });
  }

  update(dt: number): void {
    this.up.update(dt);
    if ((this.tick += dt) > 2.5) { this.tick = 0; P.copy(this.ctx.player.pos); if (Math.hypot(P.x - TREES[1].x, P.z - TREES[1].z) < 90) this.show(); }
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { if (this.up.hint) hint(this.up.hint); }
}
