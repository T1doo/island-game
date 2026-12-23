import * as THREE from 'three';
import type { Input } from '../../core/Input';
import { takeLampLight } from '../../render/lamps';
import type { Player } from '../../player/Player';
import { G } from '../../render/globals';
import { Builder, mixRgb, rgb } from '../../sea/geo';
import { seven } from '../../world/SevenDays';
import type { Offer } from '../Interact';
import { smooth } from '../play/kit';
import { Walkup } from '../play/walkup';
import { INFO } from './almanac';
import { SugarPanel, type Stroke } from './SugarPanel';
import { Mount } from '../items/Rig';
import { beside, DaySet, handsFree, type DayHost } from './set';

/** The four stalls: where, and what stands on their boards. They look to the middle of the place. */
const STALLS: { model: string; u: number; w: number; name: string; board: string }[] = [
  { model: 'fairSugar', u: -10.48, w: 2.4, name: '糖画', board: '#8f3a24' },
  { model: 'fairWheels', u: -3.95, w: -5.1, name: '风车', board: '#26606c' },
  { model: 'fairFruit', u: 4.5, w: -4.86, name: '糖葫芦', board: '#3f6a34' },
  { model: 'fairMasks', u: 10.5, w: 1.75, name: '面具', board: '#93651a' },
];
const MASKS = [['兔子', '两只长耳朵'], ['老虎', '眉心有条纹'], ['锦鲤', '红鳞金边'], ['狐狸', '尖尖的耳朵'], ['太阳', '一圈金光']];
const FRUITS = 6, SWEET = 0.27, HUB = 0.5;
type Held = 'none' | 'wheel' | 'fruit' | 'picture';
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), K = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), WAY = new THREE.Quaternion();

/** 赶集日: four stalls. Sugar drawn by the player's own hand, a pinwheel that turns with the wind and with running, candied fruit, and masks. */
export class Fair extends DaySet {
  private yaws: number[] = [];
  /** the pinwheels on the lattice of their stall */
  private wall: { x: number; y: number; z: number; spin: number; phase: number }[] = []; private vanes: THREE.InstancedMesh[]; private wallYaw = 0;
  private wheel: THREE.Group; private turner: THREE.Group; private spin = 0; private turned = 0; private ran = 0;
  private stick: THREE.Group; private fruit: THREE.Group[] = []; private picture: THREE.Group; private title = '';
  private held: Held = 'none'; private left = 0; private bite = -1; private was = 0; private shown = 0; private tuck = 0;
  private masks: THREE.Group[]; private mask = -1; private head: Mount;
  private panel = new SugarPanel(); private walk: Walkup;

  constructor(h: DayHost) {
    super(h, INFO.get('fair')!);
    const { ctx } = this;
    STALLS.forEach((s, i) => {
      const yaw = Math.atan2(-s.u, -s.w); this.yaws.push(yaw);
      this.put(s.model, s.u, s.w, yaw); this.solid(s.u, s.w, yaw, 0, 0, 1.15, 0.42, 0.88);
      for (const e of [-1.13, 1.13]) this.solid(s.u, s.w, yaw, e, 0, 0.07, 0.62, 2.4);
      this.spot(`stall${i}`, s.u - Math.sin(yaw) * 0.86, s.w - Math.cos(yaw) * 0.86, yaw);
      this.spot(`buyer${i}`, s.u + Math.sin(yaw) * 1.05 + Math.cos(yaw) * 0.75, s.w + Math.cos(yaw) * 1.05 - Math.sin(yaw) * 0.75, yaw + Math.PI);
    });
    this.spot('middle', 3.2, 3.4, -2.2); this.spot('music', -3.2, 5.2, 0.5 + Math.PI);
    this.group.add(...this.boards());
    // the lattice full of pinwheels
    const w = STALLS[1]; this.wallYaw = this.yaws[1];
    for (const [row, y] of [1.28, 1.66, 2.04].entries()) for (let k = 0; k < 4 + (row & 1); k++) this.wall.push({ x: (k - (3 + (row & 1)) / 2) * 0.44, y, z: -0.3, spin: 0, phase: k * 1.7 + row });
    this.vanes = ctx.models.spawnMany('pinVanes', this.wall.length); const sticks = ctx.models.spawnMany('pinStick', this.wall.length);
    WAY.setFromAxisAngle(P.set(0, 1, 0), this.wallYaw);
    const [x0, z0] = seven(w.u, w.w), y0 = this.ground(w.u, w.w), c = Math.cos(this.wallYaw), s = Math.sin(this.wallYaw);
    for (const o of this.wall) { const x = x0 + o.x * c + o.z * s, z = z0 - o.x * s + o.z * c; o.x = x; o.z = z; o.y += y0; }
    this.wall.forEach((o, i) => { M.compose(P.set(o.x - s * 0.03, o.y - HUB, o.z - c * 0.03), WAY, S); for (const m of sticks) m.setMatrixAt(i, M); });
    for (const m of sticks) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.frustumCulled = true; }
    this.group.add(...this.vanes, ...sticks);
    // what goes along in the hand
    this.wheel = ctx.models.spawn('pinStick'); this.turner = ctx.models.spawn('pinVanes'); this.turner.position.set(0, HUB, 0.03); this.wheel.add(this.turner);
    this.stick = ctx.models.spawn('candyStick');
    for (let k = 0; k < FRUITS; k++) { const f = ctx.models.spawn('candyFruit'); f.position.y = 0.05 + 0.047 * k; f.scale.setScalar(1 - 0.045 * k); this.fruit.push(f); this.stick.add(f); }
    ctx.models.add('sugarPicture', () => figure([[[-0.2, 0, 0.012], [0, 0.2, 0.012], [0.2, 0, 0.012]]]));
    this.picture = ctx.models.spawn('sugarPicture');
    for (const g of [this.wheel, this.stick, this.picture]) { g.visible = false; ctx.group.add(g); }
    this.masks = MASKS.map((_, i) => { const m = ctx.models.spawn(`dayMask${i}`); m.position.set(0.098, 0.115, 0.03); m.rotation.set(-0.18, 1.02, -0.16); m.scale.setScalar(0.92); m.visible = false; return m; });
    this.head = new Mount(ctx.player.character, 'head'); this.head.slot.add(...this.masks);
    this.walk = new Walkup(ctx.player, (x, z, y) => ctx.world.groundAt(x, z, y));
    this.panel.onOpen = h.freeMouse; this.panel.onClose = h.takeMouse;
    this.panel.onRun = () => { const p = ctx.player.pos; ctx.synth.sizzle(p.x, p.y + 1, p.z, 0.25); };
    this.panel.onDone = (lines, name) => this.drawn(lines, name);
  }

  /** The names over the stalls: one picture, four boards. */
  private boards(): THREE.Mesh[] {
    const cv = document.createElement('canvas'); cv.width = 768; cv.height = 656;
    const tex = new THREE.CanvasTexture(cv), mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }); takeLampLight(mat); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const draw = () => {
      const c = cv.getContext('2d')!; c.textAlign = 'center'; c.textBaseline = 'middle';
      STALLS.forEach((s, i) => {
        const y = i * 164; c.fillStyle = s.board; c.fillRect(0, y, 768, 164); c.strokeStyle = '#f0d9a0'; c.lineWidth = 5; c.strokeRect(12, y + 12, 744, 140);
        c.fillStyle = '#fbeecb'; c.font = '700 118px AtlasKai, "Kaiti SC", STKaiti, KaiTi, serif'; [...s.name].forEach((ch, k) => c.fillText(ch, 384 + (k - (s.name.length - 1) / 2) * 190, y + 86));
        for (const e of [70, 698]) { c.beginPath(); c.arc(e, y + 82, 17, 0, 6.284); c.fill(); }
      });
      tex.needsUpdate = true;
    };
    draw(); void document.fonts?.load('40px AtlasKai', STALLS.map((s) => s.name).join('')).then(draw, () => {});
    return STALLS.map((s, i) => {
      const g = new THREE.PlaneGeometry(1.5, 0.32), uv = g.getAttribute('uv') as THREE.BufferAttribute; for (let k = 0; k < 4; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / 4);
      const m = new THREE.Mesh(g, mat), [x, z] = seven(s.u, s.w), yaw = this.yaws[i];
      m.position.set(x + Math.sin(yaw) * 0.86, this.ground(s.u, s.w) + 2.42, z + Math.cos(yaw) * 0.86); m.rotation.y = yaw; m.receiveShadow = true;
      return m;
    });
  }

  protected override get lampName(): string { return 'fair'; }
  override get busy(): boolean { return this.walk.busy || this.panel.isOpen; }
  override get open(): boolean { return this.panel.isOpen; }
  override get lingers(): boolean { return this.held !== 'none' || this.mask >= 0; }
  override get carrying(): boolean { return this.held !== 'none'; }
  protected override leave(): void { this.panel.close(); if (this.held !== 'wheel') this.take('none'); }

  private take(what: Held): void {
    this.held = what; this.bite = -1; this.shown = 0;
    const g = { none: null, wheel: this.wheel, fruit: this.stick, picture: this.picture }[what];
    for (const o of [this.wheel, this.stick, this.picture]) o.visible = o === g;
    if (g) this.ctx.player.character.grip(g, 'handR');
  }
  private wear(i: number): void {
    this.mask = i; this.masks.forEach((m, k) => { m.visible = k === i; });
  }

  /** On the side of the head; whoever wears a hat has it stand on the brim before the crown. */
  private settle(): void {
    const hat = this.ctx.player.character.look.hat !== 'none', m = this.masks[this.mask];
    if (hat) { m.position.set(0.045, 0.265, 0.135); m.rotation.set(-0.3, 0.32, -0.1); m.scale.setScalar(0.66); }
    else { m.position.set(0.098, 0.115, 0.03); m.rotation.set(-0.18, 1.02, -0.16); m.scale.setScalar(0.92); }
  }

  // ---------------------------------------------------------------- at the stalls
  override offer(player: Player): Offer | null {
    if (this.busy || this.bite >= 0) return null;
    const p = player.pos;
    for (let i = 0; i < 4; i++) {
      const s = STALLS[i], yaw = this.yaws[i], [x, z] = seven(s.u + Math.sin(yaw) * 1.1, s.w + Math.cos(yaw) * 1.1);
      if (Math.hypot(p.x - x, p.z - z) > 1.35 || Math.abs(p.y - this.ground(s.u, s.w)) > 1) continue;
      const to = (side: number) => ({ x: x + Math.cos(yaw) * side - Math.sin(yaw) * 0.28, z: z - Math.sin(yaw) * side - Math.cos(yaw) * 0.28, yaw: yaw + Math.PI });
      if (i === 0) return { text: '自己动手画一支糖画', act: () => this.walk.start(to(0.15), () => { player.poseSwap('brush'); this.panel.open(); }) };
      if (i === 1) return this.held === 'wheel' ? { text: '把风车插回去', act: () => this.take('none') } : { text: '挑一只风车', act: () => { player.gesture('take', 0.8); this.take('wheel'); this.spin = 6; this.ctx.audio.playAt('rustle', p.x, p.y + 1, p.z, 0.35, 3, 16, 1.5); this.ctx.store.add('pinwheels'); this.ctx.notify('跑起来，风车转得更快'); } };
      if (i === 2) return { text: '拿一串糖葫芦', act: () => { player.gesture('take', 0.8); this.left = FRUITS; this.fruit.forEach((f) => { f.visible = true; }); this.take('fruit'); this.ctx.store.add('candied'); this.ctx.audio.playAt('rustle', p.x, p.y + 1, p.z, 0.25, 3, 16, 1.7); } };
      return { text: this.mask >= 0 ? '换一个面具' : '挑一个面具', act: () => this.h.card.open('挑一个面具', '戴在头侧，逛集市的老样子', [...MASKS.map(([name, sub], k) => ({ icon: `<svg viewBox="0 0 40 40"><circle cx="20" cy="22" r="13" fill="${['#f7f1e6', '#e9962c', '#d8462f', '#f3ede0', '#e6b52e'][k]}"/><circle cx="15" cy="21" r="2.4" fill="#221"/><circle cx="25" cy="21" r="2.4" fill="#221"/></svg>`, name, sub, off: k === this.mask ? '正戴着' : undefined, act: () => { this.wear(k); this.ctx.store.add('dayMasks'); this.ctx.notify(`戴上了${name}面具`); } })), ...(this.mask >= 0 ? [{ name: '摘下来', sub: '挂回架子上', act: () => this.wear(-1) }] : [])]) };
    }
    return null;
  }
  override anywhere(player: Player): Offer | null {
    if (this.bite >= 0 || !handsFree(player) || this.shown < 1.2) return null;
    if (this.held === 'fruit' || this.held === 'picture') return { text: this.held === 'fruit' ? `吃一颗糖葫芦 · 还有 ${this.left} 颗` : `咬一口${this.title}糖画`, act: () => { this.bite = 0; this.was = 0; } };
    if (this.held === 'wheel' && this.off > 25) return { text: '收起风车', act: () => this.take('none') };
    return null;
  }

  /** Back from the marble slab with the lines the player drew. */
  private drawn(lines: Stroke[] | null, name: string): void {
    const pl = this.ctx.player;
    if (pl.state === 'pose') pl.endPose();
    if (!lines) return;
    const mesh = this.picture.children[0] as THREE.InstancedMesh, old = mesh.geometry;
    mesh.geometry = figure(lines); if (this.made) old.dispose(); this.made = true;
    this.picture.scale.setScalar(1); this.left = 3; this.title = name === '随便画' ? '' : name;
    this.take('picture'); pl.gesture('cheer', 1.6);
    this.ctx.store.add('sugarPictures'); this.ctx.notify(name === '随便画' ? '你的糖画做好了，独一无二' : `${name}糖画做好了，亮晶晶的`);
    let k = 0; for (const n of this.h.guests()) if (k < 2 && !n.talking && Math.hypot(n.pos.x - pl.pos.x, n.pos.z - pl.pos.z) < 6) { n.gesticulate(k++ ? '耶' : '心'); }
  }
  private made = false;

  // ---------------------------------------------------------------- every frame
  update(dt: number, time: number, _input: Input | null): void {
    this.walk.update(dt);
    const wind = Math.hypot(G.uWind.value.x, G.uWind.value.z) * (0.6 + 0.4 * Math.sin(time * 0.5) * Math.sin(time * 0.23));
    if (this.up) {
      this.lamps(this.late > 17.6 || this.late < 6);
      if (this.off < 70) {
        this.wall.forEach((o, i) => {
          const gust = 0.5 + 0.5 * Math.sin(time * 0.9 - o.x * 0.8 + o.phase * 0.4);
          o.spin += (2 + 9 * wind * gust) * dt;
          M.compose(P.set(o.x, o.y, o.z), Q.setFromAxisAngle(Z, -o.spin - o.phase).premultiply(WAY), S);
          for (const m of this.vanes) m.setMatrixAt(i, M);
        });
        for (const m of this.vanes) m.instanceMatrix.needsUpdate = true;
      }
    }
    if (this.mask >= 0) this.settle();
    this.head.update();
    this.hold(dt, time, wind);
  }

  /** What is in the hand: held up in front while walking, brought to the lips when it is to be eaten. */
  private hold(dt: number, time: number, wind: number): void {
    if (this.held === 'none') return;
    const pl = this.ctx.player, ch = pl.character, free = handsFree(pl) || pl.gestured === 'take' || pl.gestured === 'cheer', g = this.held === 'wheel' ? this.wheel : this.held === 'fruit' ? this.stick : this.picture;
    this.tuck = free ? 0 : this.tuck + dt; g.visible = this.tuck < 0.25;       // put away while the hands are at something else
    this.shown += dt;
    if (!g.visible) { this.bite = -1; return; }
    const h = ch.height, speed = Math.hypot(pl.vel.x, pl.vel.z), fp = ch.headless, f = A.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)), sway = 0.02 * Math.sin(time * 2.1);
    if (this.held === 'wheel') {
      this.spin += (1.2 + 5 * wind + speed * 4.2 - this.spin) * (1 - Math.exp(-dt * 1.8)); this.turned += this.spin * dt; this.turner.rotation.z = -this.turned;
      if (speed > 4 && (this.ran += dt) > 0.16) { this.ran = 0; this.ctx.audio.playAt('rustle', pl.pos.x, pl.pos.y + 1.2, pl.pos.z, 0.07 + 0.01 * speed, 2, 14, 2); }
      beside(B, pl.pos, pl.yaw, fp ? -0.2 : -0.24, h * (fp ? 0.66 : 0.62) + sway, fp ? 0.46 : 0.32);
      D.set(f.x * 0.22, 1, f.z * 0.22).normalize(); K.copy(f).addScaledVector(D, -f.dot(D)).normalize();
      if (!pl.busy) ch.reach('R', B, { stick: D, knuckles: K, weight: smooth(0.2, 0.7, this.shown), idle: true });
      return;
    }
    beside(B, pl.pos, pl.yaw, fp ? -0.16 : -0.2, h * (fp ? 0.68 : 0.64) + sway, fp ? 0.42 : 0.3);
    D.set(f.x * 0.3 - f.z * 0.12, 1, f.z * 0.3 + f.x * 0.12).normalize();
    if (this.bite >= 0) {
      this.was = this.bite; this.bite += dt;
      const t = this.bite, u = smooth(0, 0.5, t) * (1 - smooth(1.15, 1.6, t)), tip = this.held === 'fruit' ? 0.05 + 0.047 * (this.left - (t > 0.72 ? 0 : 1)) : 0.17 + SWEET * (0.32 + 0.2 * this.left);
      ch.mouth(K); P.set(-f.x * 0.5 + f.z * 0.62, 0.6, -f.z * 0.5 - f.x * 0.62).normalize();       // the stick comes in from the right, below
      D.lerp(P, u).normalize(); K.addScaledVector(f, 0.012).addScaledVector(P, -tip); B.lerp(K, u);
      if (this.was < 0.72 && t >= 0.72) this.bitten();
      if (t > 1.7) { this.bite = -1; if (this.left <= 0) { this.take('none'); this.ctx.notify('吃完啦，甜甜的'); return; } }
    }
    K.copy(f).addScaledVector(D, -f.dot(D)).normalize();
    if (!pl.busy || this.bite >= 0) ch.reach('R', B, { stick: D, knuckles: K, weight: smooth(0.2, 0.7, this.shown) });
  }

  private bitten(): void {
    const p = this.ctx.player.pos;
    this.left--;
    this.ctx.audio.playAt(this.held === 'picture' ? 'crack' : 'munch', p.x, p.y + 1.4, p.z, 0.5, 2, 12, this.held === 'picture' ? 1.7 : 1);
    this.ctx.synth.later(0.45, () => this.ctx.audio.playAt('munch', p.x, p.y + 1.4, p.z, 0.35, 2, 12, 1.1));
    if (this.held === 'fruit') this.fruit[this.left].visible = false;
    else {
      // the top breaks off: whatever lies above the bite goes
      const mesh = this.picture.children[0] as THREE.InstancedMesh, g = mesh.geometry, index = g.index!, y = g.getAttribute('position'), cut = 0.17 + SWEET * (0.18 + 0.27 * this.left), keep: number[] = [];
      for (let i = 0; i < index.count; i += 3) if (this.left > 0 ? y.getY(index.getX(i)) < cut + 0.012 * Math.sin(y.getX(index.getX(i)) * 90) : y.getX(index.getX(i)) ** 2 < 0.00004) keep.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
      const next = g.clone(); next.setIndex(keep); mesh.geometry = next; g.dispose();
    }
  }
}

/** The drawn lines as threads of amber sugar on a bamboo stick: held at the origin, the middle of the figure at 0.3. */
function figure(lines: readonly (readonly [number, number, number][])[]): THREE.BufferGeometry {
  const b = new Builder(), dark = rgb(0xb5661a), light = rgb(0xffb648), wood = rgb(0xd8b878), mid = 0.17 + SWEET / 2 + 0.01;
  b.tube([[0, -0.13, 0], [0, 0.1, 0], [0, mid + 0.06, 0]], () => 0.0036, 6, () => wood);
  for (const l of lines) {
    // thinned out: a point every few millimetres is enough for a thread
    const pts = l.filter((_, i) => i % 2 === 0 || i === l.length - 1);
    if (pts.length < 2) { if (pts.length) b.blob([pts[0][0] * SWEET, mid + pts[0][1] * SWEET, 0.004], [0.005, 0.005, 0.004], 6, () => light); continue; }
    b.tube(pts.map(([x, y], i) => [x * SWEET, mid + y * SWEET, 0.004 + 0.0004 * Math.sin(i * 2.7)]), (t) => { const w = Math.max(0.0024, pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))][2] * SWEET); return [w, w]; }, 6, (t, a) => mixRgb(dark, light, 0.35 + 0.5 * Math.abs(Math.sin(a * 6.283 + t * 9))));
  }
  const g = b.build(); g.deleteAttribute('aSway'); return g;
}
