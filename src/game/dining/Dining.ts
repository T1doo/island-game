import * as THREE from 'three';
import '../../ui/dining.css';
import type { Input } from '../../core/Input';
import { CUES } from '../../player/Character';
import { TABLE } from '../../player/character/poses';
import type { Player } from '../../player/Player';
import type { Villas } from '../../villa/Villas';
import { Foam } from './Foam';
import { loadDishes, type FoodModel } from './food';
import { MENUS, type Dish } from './menus';

/** Where the player sits at a table: what is served there, and where the plate and the glass go (world). */
interface Spot { key: string; menu: string; plate: THREE.Vector3; glass: THREE.Vector3; yaw: number }
interface Served { dish: Dish; model: FoodModel; left: number; home: THREE.Vector3; age: number }
interface InteractLike {
  overlays: ((offer: (text: string, fn: () => void) => void, hint: (text: string) => void) => void)[];
}

const SEATED = new Set(['chair', 'chairTable', 'chairEat', 'chairSip']);
const INSET = 0.19;          // the plate lies this far in from the table's edge (as the places laid in tools/villa/dining.py)
const ease = (t: number) => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/**
 * Ordering and eating at the tables of the restaurant, the café and the bars. Sit down at a table, press E for the
 * menu, pick a dish and a drink; they are brought to the table and E then takes a bite or a sip, played on the seated
 * clips `chairEat` and `chairSip`. Tables come from the building's data (`tables`: rectangle, height, menu).
 * Just for the pleasure of it: nothing is counted and nothing costs anything.
 */
export class Dining {
  /** Someone ordered: at which table (world position of the plate) in which building. The staff may answer with how many seconds they need to bring it. */
  onOrder: (at: THREE.Vector3, building: string, dishes: Dish[]) => number = () => 0;
  onSay: (text: string) => void = () => {};
  onSound: (name: string, volume: number, rate: number) => void = () => {};
  /** True while something else owns the screen (the pause menu, the map): the menu card closes. */
  blocked: () => boolean = () => false;

  /** a story has something to say about what stands on the table: the hint, instead of how to eat */
  remark = '';
  readonly foam = new Foam();
  private root = new THREE.Group();
  private models = new Map<string, FoodModel>();
  private bite: THREE.Object3D | null = null;
  private tool: THREE.Object3D | null = null;
  private loading = false;
  /** Prepares a freshly loaded model for drawing without a stall (Game.warm). */
  warmer: ((obj: THREE.Object3D) => Promise<void>) | null = null;
  private look = 0;
  private palm = new THREE.Object3D();
  private spot: Spot | null = null;
  private seatAt = new THREE.Vector3(1e9, 0, 0);
  private food: Served | null = null;
  private drink: Served | null = null;
  private mealKey = '';
  private pending: { dish: Dish; t: number }[] = [];
  private act: { kind: 'eat' | 'sip'; t: number; s: Served; fired: Set<string> } | null = null;
  private turns = 0;
  private away = 0;
  /** seconds since the last bite of the meal; 0 while there is still something to eat or nothing was served */
  private finished = 0;
  private hadMeal = false;
  private orders = 0;
  private justOpened = false;

  private card: HTMLElement;
  private rows: { dish: Dish; row: HTMLElement }[] = [];
  private pickFood: Dish | null = null;
  private pickDrink: Dish | null = null;
  private isOpen = false;
  private turn = new THREE.Euler();
  private tmp = new THREE.Vector3();
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();

  constructor(private player: Player, private villas: Villas, scene: THREE.Object3D) {
    scene.add(this.root);
    this.card = el('div', 'dining');
    this.card.addEventListener('pointerdown', (e) => e.stopPropagation());
    (document.getElementById('hud') ?? document.body).append(this.card);
  }

  /** Fetch the dishes once someone is near a table, and get them ready while nobody has ordered yet. */
  private async prepare(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      const models = await loadDishes(), shelf = new THREE.Group();
      models.get('latte')?.floats?.(this.foam.mesh);
      for (const m of models.values()) { shelf.add(m.group); if (m.bite) shelf.add(m.bite); if (m.tool) shelf.add(m.tool); }
      if (this.warmer) await this.warmer(shelf).catch(() => {});
      for (const m of models.values()) { m.group.visible = false; if (m.bite) m.bite.visible = false; if (m.tool) m.tool.visible = false; }
      this.root.add(...shelf.children);
      this.models = models;
    } catch { this.loading = false; this.look = -10; }          // no network just now: try again in a while
  }

  get menuOpen(): boolean { return this.isOpen; }
  /** Names the meal standing in front of the seated player, null while there is none (TableCamera). */
  get meal(): string | null { return this.spot && this.mealKey === this.spot.key && (this.food || this.drink) ? `${this.mealKey}#${this.orders}` : null; }
  /** True from the moment a bite or a sip starts until the hand is back on the table. */
  get busy(): boolean { return !!this.act; }

  attach(interact: InteractLike): void {
    // ahead of the other seated offers (the television remote)
    interact.overlays.unshift((offer, hint) => {
      const s = this.spot;
      if (!s) return;
      if (this.isOpen) { offer(this.pickFood || this.pickDrink ? '下单' : '合上菜单', () => {}); hint('按数字键选菜 · 按 E 下单'); return; }
      if (this.act) { hint(this.act.kind === 'eat' ? `正在吃${this.act.s.dish.name}` : `正在喝${this.act.s.dish.name}`); return; }
      const next = this.mealKey === s.key ? this.next() : null;
      if (next) {
        offer(next.dish.kind === 'food' ? `吃一口${next.dish.name}` : `喝一口${next.dish.name}`, () => this.begin(next));
        hint(this.remark || '按 E 慢慢吃 · 按移动键起身');
      } else if (this.pending.length) {
        hint(`「${this.pending.map((p) => p.dish.name).join('」「')}」马上就来`);
      } else {
        offer(this.hadMeal ? '再点一些' : '看菜单点餐', () => this.openMenu());
        hint('按 E 看菜单 · 按移动键起身');
      }
    });
  }

  /** What E does next: mostly the food, a sip now and then, and whatever is left at the end. */
  private next(): Served | null {
    const f = this.food && this.food.left > 0 && this.food.age > 0.3 ? this.food : null;
    const d = this.drink && this.drink.left > 0 && this.drink.age > 0.3 ? this.drink : null;
    if (f && d) return this.turns % 3 === 2 ? d : f;
    return f ?? d;
  }

  // ---------------------------------------------------------------- the seat
  /** Find the table in front of the seated player. */
  private findSpot(): Spot | null {
    const p = this.player, l = this.tmp;
    for (const v of this.villas.villas) {
      const tables = v.data?.tables;
      if (!v.ready || !tables || Math.abs(p.pos.x - v.site.x) > 60 || Math.abs(p.pos.z - v.site.z) > 60) continue;
      v.local(p.pos, l);
      const rot = v.site.rot * Math.PI / 2, yaw = p.yaw - rot, fx = Math.sin(yaw), fz = Math.cos(yaw);
      for (const t of tables) {
        const [x0, z0, x1, z1, top, menu, round] = t as [number, number, number, number, number, string, number?];
        const dy = top - l.y;
        if (dy < 0.5 || dy > 1.0) continue;
        let enter = Infinity;
        if (round) {
          // where the line of sight crosses the rim
          const cx = (x0 + x1) / 2 - l.x, cz = (z0 + z1) / 2 - l.z, r = (x1 - x0) / 2;
          const along = cx * fx + cz * fz, off2 = cx * cx + cz * cz - along * along;
          if (off2 < r * r) enter = along - Math.sqrt(r * r - off2);
        } else {
          let a = -Infinity, b = Infinity;
          for (const [o, d, lo, hi] of [[l.x, fx, x0, x1], [l.z, fz, z0, z1]] as const) {
            if (Math.abs(d) < 1e-4) { if (o < lo || o > hi) { a = Infinity; } continue; }
            const t0 = (lo - o) / d, t1 = (hi - o) / d;
            a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
          }
          if (a < b) enter = a;
        }
        if (enter > 0.42 || enter < -0.25) continue;
        const d = THREE.MathUtils.clamp(Math.max(enter, 0) + INSET, 0.19, 0.3);
        const world = (ahead: number, right: number, out: THREE.Vector3) =>
          v.group.localToWorld(out.set(l.x + fx * ahead - fz * right, top, l.z + fz * ahead + fx * right));
        const plate = world(d, 0, new THREE.Vector3());
        const glass = world(d + TABLE.glass[1] - TABLE.plate, -TABLE.glass[0], new THREE.Vector3());
        return { key: `${v.site.id}:${plate.x.toFixed(1)}:${plate.y.toFixed(1)}:${plate.z.toFixed(1)}`, menu: MENUS[menu] ? menu : 'rest', plate, glass, yaw: p.yaw };
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- the menu card
  private openMenu(): void {
    const s = this.spot;
    if (!s || this.isOpen) return;
    const menu = MENUS[s.menu];
    this.pickFood = this.pickDrink = null;
    this.rows = [];
    this.card.replaceChildren();
    const head = el('div', 'dining-head');
    head.append(el('div', 'dining-title', menu.title), el('div', 'dining-sub', menu.sub));
    const close = el('button', 'dining-close', '×');
    close.setAttribute('aria-label', '合上菜单');
    close.addEventListener('click', () => this.closeMenu());
    head.append(close);
    const body = el('div', 'dining-body');
    let n = 0;
    for (const sec of menu.sections) {
      const col = el('div', 'dining-section');
      col.append(el('div', 'dining-section-name', sec.name));
      for (const dish of sec.dishes) {
        const row = el('button', 'dining-row');
        row.append(el('span', 'dining-key', String(++n)), el('span', 'dining-name', dish.name), el('span', 'dining-blurb', dish.blurb));
        row.addEventListener('click', () => this.pick(dish));
        this.rows.push({ dish, row });
        col.append(row);
      }
      body.append(col);
    }
    const foot = el('div', 'dining-foot');
    foot.append(el('span', 'dining-note', '可以点一份吃的，再加一杯喝的'));
    const go = el('button', 'dining-go', '下单');
    go.addEventListener('click', () => this.confirm());
    foot.append(go);
    this.card.append(head, body, foot);
    this.card.classList.add('show');
    this.isOpen = true;
    this.justOpened = true;
    this.player.frozen = true;
    this.onSound('page', 0.5, 1);
    this.sync();
  }

  private pick(dish: Dish): void {
    if (dish.kind === 'food') this.pickFood = this.pickFood === dish ? null : dish;
    else this.pickDrink = this.pickDrink === dish ? null : dish;
    this.onSound('click', 0.4, 1.2);
    this.sync();
  }

  private sync(): void {
    for (const r of this.rows) r.row.classList.toggle('on', r.dish === this.pickFood || r.dish === this.pickDrink);
    const go = this.card.querySelector('.dining-go') as HTMLButtonElement | null;
    if (go) { const any = !!(this.pickFood || this.pickDrink); go.textContent = any ? '下单' : '先不点了'; go.classList.toggle('ready', any); }
  }

  private closeMenu(own = true): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.card.classList.remove('show');
    if (own) this.player.frozen = false;
  }

  private confirm(): void {
    const s = this.spot, picks = [this.pickFood, this.pickDrink].filter((d): d is Dish => !!d);
    this.closeMenu();
    if (!s || !picks.length) return;
    if (this.mealKey !== s.key || this.finished > 0) this.clear();
    this.orders++;
    this.mealKey = s.key;
    this.finished = 0;
    this.hadMeal = true;
    let t = Math.max(2.2, Math.min(12, this.onOrder(s.plate, s.key.split(':')[0], picks)));
    for (const dish of picks) { this.pending.push({ dish, t }); t += 0.9; }
    this.onSay(`点好了：${picks.map((d) => d.name).join('、')}，稍等一下`);
    this.onSound('pop', 0.5, 1);
  }

  /** On the house: something is brought to whoever still sits there. */
  treat(id: string, seconds: number): void {
    const s = this.spot, dish = s && MENUS[s.menu].sections.flatMap((x) => x.dishes).find((d) => d.id === id);
    if (!s || !dish) return;
    this.mealKey = s.key; this.finished = 0; this.hadMeal = true; this.orders++;
    this.pending.push({ dish, t: seconds });
  }
  /** Does this stand in front of the seated player? */
  drinking(id: string): boolean { return !!this.spot && this.drink?.dish.id === id; }

  // ---------------------------------------------------------------- the table
  private serve(dish: Dish): void {
    const s = this.spot;
    const model = this.models.get(dish.model ?? dish.id);
    if (!s || !model || s.key !== this.mealKey) return;
    const old = dish.kind === 'food' ? this.food : this.drink;
    if (old) old.model.group.visible = false;
    for (const p of model.portions) p.visible = true;
    model.level?.(1);
    if ((dish.model ?? dish.id) === 'latte') this.foam.serve(s.key.split(':')[0], dish);
    const home = (dish.kind === 'food' ? s.plate : s.glass).clone();
    model.group.position.copy(home);
    model.group.rotation.set(0, s.yaw + Math.PI, 0);
    model.group.scale.setScalar(0.01);
    model.group.visible = true;
    const served: Served = { dish, model, left: dish.serves, home, age: 0 };
    if (dish.kind === 'food') this.food = served; else this.drink = served;
    this.onSound('plate', 0.65, 1);
    this.onSay(`${dish.name}上桌了`);
  }

  private clear(): void {
    for (const s of [this.food, this.drink]) if (s) s.model.group.visible = false;
    this.food = this.drink = null;
    this.pending = [];
    this.dropBite();
    this.act = null;
    this.turns = 0;
    this.finished = 0;
  }

  // ---------------------------------------------------------------- eating
  private begin(s: Served): void {
    if (this.act || s.left <= 0) return;
    const kind = s.dish.kind === 'food' ? 'eat' : 'sip';
    this.act = { kind, t: 0, s, fired: new Set() };
    this.turns++;
    this.player.poseSwap(kind === 'eat' ? 'chairEat' : 'chairSip');
    // a marker in the right palm: the bite and the glass follow it
    const c = this.player.character;
    c.attach(this.palm, 'handR');
    const sc = this.v1.set(1, 1, 1);
    this.palm.parent?.getWorldScale(sc);
    const k = 1 / (sc.x || 1);
    this.palm.position.set(-0.04 * k, 0.095 * k, 0);
  }

  private dropBite(): void { for (const o of [this.bite, this.tool]) if (o) o.visible = false; this.bite = this.tool = null; }
  private putDown(s: Served): void { s.model.held?.position.set(0, 0, 0); s.model.held?.rotation.set(0, 0, 0); }

  private cue(name: string, at: number, fn: () => void): void {
    const a = this.act!;
    if (a.t >= at && !a.fired.has(name)) { a.fired.add(name); fn(); }
  }

  private stepAct(dt: number): void {
    const a = this.act!, s = a.s, m = s.model;
    a.t += dt;
    const hand = this.palm.getWorldPosition(this.v1);
    if (a.kind === 'eat') {
      const c = CUES.chairEat.at;
      this.cue('take', c.take, () => {
        const gone = Math.ceil(m.portions.length * (s.dish.serves - s.left + 1) / s.dish.serves);
        m.portions.forEach((p, i) => { p.visible = i >= gone; });
        this.bite = m.bite; this.tool = m.tool;
        if (this.bite) this.bite.visible = true;
        if (this.tool) this.tool.visible = true;
      });
      this.cue('bite', c.bite, () => { if (this.bite) this.bite.visible = false; this.onSound('munch', 0.55, 1); });
      this.cue('chew1', c.chew1, () => this.onSound('munch', 0.3, 1.15));
      this.cue('chew2', c.chew2, () => this.onSound('munch', 0.25, 1.25));
      if (this.bite) {          // the empty fork goes back down with the hand
        // picked up with the points down, then levelled at the mouth on the way
        const yaw = this.player.yaw, k = ease((a.t - c.take - 0.08) / (c.bite - c.take - 0.2)) * (1 - ease((a.t - c.back + 0.25) / 0.5));
        this.bite.position.copy(hand);
        this.bite.quaternion.setFromEuler(this.turn.set(1.05 - 1.3 * k, yaw + Math.PI * k + (k > 0 ? 0.5 * Math.sin(Math.PI * k) : 0), 0, 'YXZ'));
        if (this.tool) { this.tool.position.copy(hand); this.tool.quaternion.copy(this.bite.quaternion); }
      }
    } else {
      const c = CUES.chairSip.at, g = m.held ?? m.group;
      // the glass leaves the table with the hand, tips at the lips, and is set down where it stood
      const held = ease((a.t - c.grab) / 0.12) * (1 - ease((a.t - c.down) / 0.14));
      if (held > 0) {
        const fx = Math.sin(this.player.yaw), fz = Math.cos(this.player.yaw);
        const tip = ease((a.t - c.lips + 0.1) / (c.tipped - c.lips + 0.1)) * (1 - ease((a.t - c.lowered + 0.3) / 0.3));
        // the palm holds the glass by its side: the glass stands a little to the body's left of the marker
        const grip = this.v2.set(hand.x + fz * 0.035, hand.y + tip * 0.02 - 0.01, hand.z - fx * 0.035);
        m.group.worldToLocal(grip);
        g.rotation.set(tip * 0.95 * held, 0, 0);            // the far side is the model's front: tipping lowers the rim towards the mouth
        // tipping turns the glass about its foot: keep the gripped point under the hand
        const lift = this.tmp.set(0, m.grip, 0).applyQuaternion(g.quaternion);
        g.position.copy(grip.sub(lift)).multiplyScalar(held);
      } else { g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); }
      this.cue('tipped', c.tipped, () => { m.level?.((s.left - 1) / s.dish.serves); this.onSound('gulp', 0.5, 1); });
    }
    const length = a.kind === 'eat' ? CUES.chairEat.length : CUES.chairSip.length;
    if (a.t >= length) {
      s.left--;
      this.act = null;
      this.dropBite();
      this.putDown(s);
      this.player.poseSwap('chairTable');
      if (s.left <= 0) {
        this.onSay(s.dish.done);
        if (!this.next() && !this.pending.length) this.finished = 1e-3;
      }
    }
  }

  update(dt: number, input: Input | null): void {
    const p = this.player, posing = p.posing;
    this.look += dt;
    if (!this.loading && this.look > 0.5) {
      this.look = 0;
      if (this.villas.villas.some((v) => v.ready && v.data?.tables?.length && Math.abs(p.pos.x - v.site.x) < 45 && Math.abs(p.pos.z - v.site.z) < 45)) void this.prepare();
    }
    const seated = posing !== null && SEATED.has(posing);
    if (!seated) {
      if (this.spot) {                      // stood up
        this.spot = null;
        this.seatAt.set(1e9, 0, 0);
        this.closeMenu();
        if (this.act) {
          this.putDown(this.act.s);
          this.act = null; this.dropBite();
        }
        this.pending = [];
        this.hadMeal = false;
      }
      // what is left on the table is taken away a while after the guest has gone
      if (this.food || this.drink) { this.away += dt; if (this.away > 40) this.clear(); }
    } else {
      this.away = 0;
      if (p.pos.distanceToSquared(this.seatAt) > 1e-4) {
        this.seatAt.copy(p.pos);
        this.spot = this.findSpot();
        if (this.spot && this.mealKey !== this.spot.key && (this.food || this.drink)) this.clear();
      }
      if (this.spot && posing === 'chair') p.poseSwap('chairTable');
    }

    if (this.isOpen) {
      if (this.blocked()) this.closeMenu(false);
      else if (this.justOpened) this.justOpened = false;      // the E that opened the card must not also confirm it
      else if (input) {
        for (let i = 0; i < this.rows.length; i++) if (input.hit(`Digit${i + 1}`) || input.hit(`Numpad${i + 1}`)) this.pick(this.rows[i].dish);
        if (input.hit('KeyE') || input.hit('Enter') || input.hit('NumpadEnter')) this.confirm();
      }
    }

    for (let i = this.pending.length - 1; i >= 0; i--) {
      const q = this.pending[i];
      q.t -= dt;
      if (q.t <= 0 && this.models.size && !this.act) { this.pending.splice(i, 1); this.serve(q.dish); }
    }
    for (const s of [this.food, this.drink]) {
      if (!s) continue;
      s.age += dt;
      if (s.age < 0.5) { const k = ease(s.age / 0.3); s.model.group.scale.setScalar(k * (1 + 0.12 * Math.sin(Math.PI * Math.min(1, s.age / 0.5)))); }
      else s.model.group.scale.setScalar(1);
    }
    this.foam.update(dt);
    if (this.act) this.stepAct(dt);
    // empty plates are taken away a few seconds after the last bite
    if (this.finished > 0 && !this.act) {
      this.finished += dt;
      const k = 1 - ease((this.finished - 7) / 0.4);
      if (k < 1) for (const s of [this.food, this.drink]) if (s) s.model.group.scale.setScalar(Math.max(k, 0.01));
      if (k <= 0) { this.clear(); this.finished = 0; this.mealKey = ''; }
    }
  }
}
