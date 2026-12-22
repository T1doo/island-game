import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { GuestBook, type Diary } from '../../ui/GuestBook';
import type { Spot } from '../../world/Beaches';
import { Campfire } from '../Campfire';
import { smooth, type PlayCtx } from '../play/kit';
import { local, type BeachToy, type Near } from './kit';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);

/** The carved posts sound like drums when they are slapped, and the next one along the beach has something to say to that. */
export class Totems implements BeachToy {
  private turn = 0;

  constructor(private ctx: PlayCtx, private spots: Spot[]) {}

  near(player: Player): Near | null {
    const p = player.pos;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d > 1.35 || Math.abs(p.y - s.y) > 1) continue;
      const at = { x: s.x + (p.x - s.x) / d * 0.31, y: s.y + 1.18, z: s.z + (p.z - s.z) / d * 0.31 };
      return { d: d * 0.8, text: '拍一拍图腾柱', at, knob: true, act: () => this.slap(s, at) };
    }
    return null;
  }

  private slap(s: Spot, at: { x: number; y: number; z: number }): void {
    const { synth } = this.ctx, tones = [0, 1, 0, 2], n = this.turn++;
    synth.drum(at.x, at.y, at.z, tones[n % 4], 1, 0.3);
    // whichever stands within earshot answers with the same stroke twice, a little later
    const other = this.spots.find((o) => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 60);
    if (other) for (const late of [1.15, 1.45]) synth.drum(other.x, other.y + 1.2, other.z, tones[n % 4], 0.9, late);
    if (n % 4 === 3) for (const o of other ? [s, other] : [s]) synth.later(2, () => synth.hum(o.x, o.y + 2, o.z, o === s ? 1 : 1.19, 0.9));
  }

  update(): void { /* they only stand there */ }
}

/** The washing line: one towel is dry, and whoever comes out of the sea may take it down, rub their back and hang it up again. */
const TOWEL = { x: -1.72, half: 0.36, top: 1.885, tall: 1.05 }, RUB = 4.6;
export class Washing implements BeachToy {
  private towels: { spot: Spot; hung: THREE.Group }[];
  private worn: THREE.Group;
  private cloth: { geo: THREE.BufferGeometry; u: Float32Array; v: Float32Array };
  private on = -1;
  private t = 0;

  constructor(private ctx: PlayCtx, spots: Spot[]) {
    this.towels = spots.map((spot) => { const hung = ctx.models.spawn('lineTowel'); hung.position.set(spot.x, spot.y, spot.z); hung.rotation.y = spot.yaw; ctx.group.add(hung); return { spot, hung }; });
    // the same towel once more, whose threads are laid anew every frame between the two hands
    this.worn = ctx.models.spawn('lineTowel'); this.worn.visible = false; ctx.group.add(this.worn);
    const mesh = this.worn.children.find((c) => (c as THREE.InstancedMesh).geometry?.attributes.position.count > 0) as THREE.InstancedMesh | undefined;
    const geo = (mesh?.geometry ?? new THREE.PlaneGeometry()).clone(), pos = geo.attributes.position, n = pos.count, at = new Float32Array(n * 3), u = new Float32Array(n), v = new Float32Array(n);
    for (let i = 0; i < n; i++) { u[i] = (pos.getX(i) - TOWEL.x) / TOWEL.half; v[i] = THREE.MathUtils.clamp((TOWEL.top - pos.getY(i)) / TOWEL.tall, 0, 1); }
    geo.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (const name of ['uv1', 'wind', 'aWind']) { const w = geo.getAttribute(name); if (w) geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(w.count * w.itemSize), w.itemSize)); }      // no wind in it any more
    this.worn.traverse((o) => { const im = o as THREE.InstancedMesh; if (im.isMesh) { im.geometry = geo; im.frustumCulled = false; } });
    this.cloth = { geo, u, v };
  }

  near(player: Player): Near | null {
    if (this.on >= 0) return null;
    const p = player.pos;
    for (let i = 0; i < this.towels.length; i++) {
      const s = this.towels[i].spot, [x, z] = local(s.x, s.z, s.yaw, TOWEL.x, 0), d = Math.hypot(x - p.x, z - p.z);
      if (d < 1.3 && Math.abs(p.y - s.y) < 1) return { d, text: '取条毛巾擦擦身', at: { x, y: s.y + 1.45, z }, knob: true, act: () => { this.on = i; this.t = -0.45; } };
    }
    return null;
  }

  overlay(_offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void { if (this.on >= 0) hint('太阳晒过的毛巾，又干又暖'); }

  private stop(): void {
    this.towels[this.on].hung.visible = true; this.worn.visible = false; this.on = -1;
    const pl = this.ctx.player;
    if (pl.state === 'pose' && pl.poseLock) pl.endPose();
  }

  update(dt: number): void {
    if (this.on < 0) return;
    const pl = this.ctx.player, { spot, hung } = this.towels[this.on], was = this.t;
    this.t += dt;
    if (this.t < 0) { if (pl.state !== 'ground') this.on = -1; return; }           // the hand is on its way to it
    if (was < 0) {
      pl.startPose('idle', { yaw: pl.yaw, lock: true });
      if (pl.state !== 'pose') { this.on = -1; return; }
      hung.visible = false; this.worn.visible = true;
      this.ctx.audio.playAt('canvas', spot.x, spot.y + 1.4, spot.z, 0.4, 3, 25, 1.5);
      this.ctx.face(pl.yaw, 0.1, 2.5);
    }
    if (pl.state !== 'pose' || !pl.poseLock || this.t > RUB) { this.stop(); return; }
    const ch = pl.character, k = ch.height / 1.7, on = smooth(0, 0.5, this.t) * (1 - smooth(RUB - 0.45, RUB, this.t)), beat = Math.sin(this.t * 6.4), saw = 0.13 * beat * smooth(0.5, 0.9, this.t) * on;
    if (Math.sin((this.t - dt) * 6.4) * beat < 0) this.ctx.audio.playAt('rustle', pl.pos.x, pl.pos.y + 1.4, pl.pos.z, 0.18, 2, 14, 1.5);
    ch.root.updateWorldMatrix(true, false);
    // from one hand over the shoulders behind the neck to the other, in the body's own axes (+x to the left)
    const low = lerp(0.95, 1.2, on), hand = (q: number): THREE.Vector3 => new THREE.Vector3(q * (0.27 + 0.05 * q * beat * on), low + q * saw, 0.24 - 0.04 * on).multiplyScalar(k);
    const L = hand(1), R = hand(-1), nape = 1.445;
    const path = [L.clone().add(A.set(0.01, -0.16, 0.015)), L, new THREE.Vector3(0.17, lerp(low + 0.1, 1.42, on), 0.09).multiplyScalar(k), new THREE.Vector3(0.115, lerp(low + 0.05, nape, on), lerp(0.2, -0.07, on)).multiplyScalar(k), new THREE.Vector3(0, lerp(low, nape + 0.015, on), lerp(0.22, -0.125, on)).multiplyScalar(k),
      new THREE.Vector3(-0.115, lerp(low + 0.05, nape, on), lerp(0.2, -0.07, on)).multiplyScalar(k), new THREE.Vector3(-0.17, lerp(low + 0.1, 1.42, on), 0.09).multiplyScalar(k), R, R.clone().add(A.set(-0.01, -0.16, 0.015))];
    this.lay(path);
    this.worn.position.copy(ch.root.position); this.worn.quaternion.copy(ch.root.quaternion);
    for (const [side, h] of [['L', L], ['R', R]] as const) {
      const q = side === 'L' ? 1 : -1;
      ch.reach(side, ch.root.localToWorld(B.copy(h)), { stick: C.set(q * 0.2, 1, -0.2).transformDirection(ch.root.matrixWorld), knuckles: D.set(-q * 0.6, 0.1, 1).transformDirection(ch.root.matrixWorld), bend: A.set(q, -0.7, -0.4).transformDirection(ch.root.matrixWorld), idle: true });
      ch.fingers(side, 0.95);
    }
  }

  private curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
  private lay(path: THREE.Vector3[]): void {
    const { geo, u, v } = this.cloth, pos = geo.attributes.position as THREE.BufferAttribute, c = this.curve;
    c.points = path; c.updateArcLengths();
    const STEPS = 48, pts = c.getSpacedPoints(STEPS), wide: THREE.Vector3[] = [], out: THREE.Vector3[] = [];
    for (let i = 0; i <= STEPS; i++) {
      const t = A.subVectors(pts[Math.min(STEPS, i + 1)], pts[Math.max(0, i - 1)]).normalize(), mid = 1 - Math.abs(2 * i / STEPS - 1);
      // it lies flat on the back, and hangs in folds from the hands
      const o = new THREE.Vector3(pts[i].x * 2, 0.35, -0.35 - mid).addScaledVector(t, -A.dot(B.set(pts[i].x * 2, 0.35, -0.35 - mid))).normalize();
      out.push(o); wide.push(new THREE.Vector3().crossVectors(t, o).normalize());
    }
    for (let i = 0; i < pos.count; i++) {
      const s = v[i] * STEPS, a = Math.min(STEPS - 1, Math.floor(s)), f = s - a, mid = 1 - Math.abs(2 * v[i] - 1), w = 0.05 + 0.1 * smooth(0.1, 0.8, mid), fold = 0.016 * (1.2 - mid) * Math.sin(u[i] * 8 + 1);
      A.lerpVectors(pts[a], pts[a + 1], f).addScaledVector(B.lerpVectors(wide[a], wide[a + 1], f), -u[i] * w).addScaledVector(B.lerpVectors(out[a], out[a + 1], f), 0.012 + fold);
      pos.setXYZ(i, A.x, A.y, A.z);
    }
    pos.needsUpdate = true; geo.computeVertexNormals();
  }
}
const lerp = THREE.MathUtils.lerp;

/** The open crates among the stacked ones hold oranges for whoever passes. */
const BITES = [1.75, 2.85, 3.9], EATEN = 4.5, GRIP = 0.45, HELD = 1.2;      // taken hold of, and up before the chest
export class Oranges implements BeachToy {
  private whole: THREE.Group; private half: THREE.Group;
  private t = -1;                      // seconds since one was taken, -1: none in the hand
  private crate = new THREE.Vector3();
  /** the middle of the fruit, and the way from the palm into it */
  private at = new THREE.Vector3(); private into = new THREE.Vector3();
  private eyes = new THREE.Vector3();

  constructor(private ctx: PlayCtx, private spots: Spot[]) {
    this.whole = ctx.models.spawn('orange'); this.half = ctx.models.spawn('orangeHalf');
    this.whole.visible = this.half.visible = false;
    ctx.group.add(this.whole, this.half);
  }

  near(player: Player): Near | null {
    if (this.t >= 0) return null;
    const p = player.pos;
    for (const s of this.spots) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < 1.35 && Math.abs(p.y - s.y) < 1.2) return { d, text: '拿个橙子吃', at: null, act: () => this.take(player, s) };
    }
    return null;
  }

  private take(player: Player, s: Spot): void {
    const p = player.pos, d = Math.hypot(p.x - s.x, p.z - s.z) || 1;
    this.t = 0;
    this.crate.set(s.x + (p.x - s.x) / d * 0.1, s.y + 0.05, s.z + (p.z - s.z) / d * 0.1);      // one from the near side
    this.path(0); this.eyes.copy(this.crate);
    player.touch.start({
      seconds: EATEN - 0.3, bow: 0.95, eyes: this.eyes,
      R: (_t, c) => {
        if (this.t < 0) return false;
        c.at.copy(this.at).addScaledVector(this.into, -0.034); c.into.copy(this.into);
        c.fingers.set(0.55, 0.25, 0.8).transformDirection(player.character.root.matrixWorld);
        c.curl = 0.25 + 0.4 * smooth(GRIP - 0.15, GRIP + 0.05, this.t);
      },
    });
  }

  /** Where the fruit is `t` seconds after the hand went out: in the crate, before the chest, and three times at the mouth. Returns how near the mouth it is. */
  private path(t: number): number {
    const ch = this.ctx.player.character, root = ch.root;
    root.updateWorldMatrix(true, false);
    const lips = ch.mouth(B).addScaledVector(C.set(-0.1, -0.12, 1).transformDirection(root.matrixWorld), 0.045);
    const near = Math.max(...BITES.map((b) => smooth(b - 0.42, b - 0.06, t) * (1 - smooth(b + 0.1, b + 0.45, t)))), up = smooth(GRIP, HELD, t);
    root.localToWorld(A.set(-0.15, 1.14, 0.34).multiplyScalar(ch.height / 1.7));
    this.eyes.lerpVectors(this.crate, D.copy(A).addScaledVector(UP, 0.06), up);
    A.lerp(lips, near);
    this.at.lerpVectors(this.crate, A, up);
    // from above into the crate; then the hand turns under it, and at the mouth it is behind it
    this.into.set(-0.5 * Math.sin(Math.PI * up), -Math.cos(Math.PI * up * 0.9), 0.35 * Math.sin(Math.PI * up)).transformDirection(root.matrixWorld);
    return near;
  }

  update(dt: number): void {
    if (this.t < 0) return;
    const pl = this.ctx.player, was = this.t, t = this.t += dt;
    if (t > EATEN || (pl.state !== 'ground' && pl.state !== 'pose')) { this.t = -1; this.whole.visible = this.half.visible = false; return; }
    this.path(t);
    const eaten = BITES.filter((b) => t > b).length, at = this.at, one = eaten === 0 ? this.whole : this.half;
    this.whole.visible = eaten === 0 && t > GRIP - 0.12; this.half.visible = eaten === 1 || eaten === 2;
    // the cut side looks at whoever eats it
    const up = B.copy(this.into).lerp(C.set(0, 0.5, -0.85).transformDirection(pl.character.root.matrixWorld), 0.55).normalize();
    one.position.copy(at); one.quaternion.setFromUnitVectors(UP, up); one.scale.set(1, eaten === 2 ? 0.8 : 1, eaten === 2 ? 0.62 : 1);
    BITES.forEach((b, i) => { if (was <= b && t > b) { this.ctx.audio.playAt('munch', at.x, at.y, at.z, 0.7, 2, 20, 1.05); this.ctx.synth.later(0.35, () => this.ctx.audio.playAt('munch', at.x, at.y, at.z, 0.35, 2, 20, 1.15)); if (i === 2) this.ctx.store.add('oranges'); } });
  }

  /** an orange is on its way to the mouth */
  get eating(): boolean { return this.t > HELD; }
}

const NOTCHED = 47, MOST = 40;         // days already cut into the post, and how many more there is room for
const DIARY: Diary = {
  title: '水手日记', under: '封皮上写着：捡到的人可以看，看完放回桌上', pages: [
    { when: '第一天', text: '雾散了才看清，船身卡在两块礁石中间，动不了了。人都没事，老船长数了三遍，十一个。', art: 'boat' },
    { when: '第四天', text: '大家往东边找村子去了。船长留我看营地，说我跑得慢，嗓门大，正合适。' },
    { when: '第九天', text: '帆布搭的棚子不漏雨，就是漏风。今天学会了开椰子，也学会了坐下之前先看看头顶。' },
    { when: '第十六天', text: '柴堆搭好了，在滩头最高的地方。船长捎话来：看见帆就点，别心疼柴。', art: 'sun' },
    { when: '第二十三天', text: '一只寄居蟹背着我的顶针走了。我追了半个沙滩，没好意思要回来，它戴着比我合适。', art: 'shell' },
    { when: '第三十一天', text: '夜里潮声很大。我去摸柱子上的刻痕，数了一遍又一遍，数着数着就睡着了。', art: 'wave' },
    { when: '第四十七天', text: '海平线上有一点白。点火的手抖得厉害，试了三次才着。', art: 'bird' },
    { when: '最后一页', text: '船停在湾外了。棚子、桌子、柴堆都留着，给下一个需要的人。柴烧完了，记得帮我补上。', art: 'star' },
  ],
};

/** What the sailor left in the cove of the wreck: the diary, the post with the days, and the beacon. */
export class Camp implements BeachToy {
  readonly book: GuestBook;
  readonly fire: Campfire;
  private cuts: THREE.InstancedMesh;
  private carving = -1;
  private left = 0;
  private horn = 0;

  constructor(private ctx: PlayCtx, private spots: { logbook: Spot; post: Spot; beacon: Spot }, host: { touch: boolean; freeMouse: () => void; takeMouse: () => void }) {
    this.book = new GuestBook(false, host.touch, DIARY);
    this.book.onOpen = host.freeMouse; this.book.onClose = host.takeMouse;
    this.book.onPage = () => ctx.audio.play('click', { rate: 0.7, volume: 0.5 });
    const b = spots.beacon;
    this.fire = new Campfire({ x: b.x, y: b.y + 0.05, z: b.z }, 0, false, 3.4);
    this.fire.group.scale.setScalar(2.1);
    ctx.group.add(this.fire.group);
    this.cuts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0062, 0.068, 0.009), new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 1 }), MOST);
    this.cuts.castShadow = false; this.cuts.receiveShadow = true;
    const p = spots.post;
    for (let k = 0; k < MOST; k++) {        // bundles of five round the sides of the post, the fifth across the four
      const r = Math.floor(k / 5), i = k % 5, y = 1.16 - (r >> 1) * 0.13, a = Math.PI / 2 + (r % 2 ? -1.3 : 1.3), rr = 0.0865 + (1.2 - y) * 0.009;
      const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), t = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), at = d.clone().multiplyScalar(rr).addScaledVector(t, i < 4 ? -0.03 + 0.017 * i : -0.005).addScaledVector(UP, y);
      M.makeBasis(t, UP, d);
      if (i === 4) M.multiply(new THREE.Matrix4().makeRotationZ(-1.02)).scale(A.set(1, 1.3, 1));
      M.setPosition(at).premultiply(new THREE.Matrix4().compose(B.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.yaw), ONE));
      this.cuts.setMatrixAt(k, M);
    }
    this.cuts.computeBoundingSphere();
    this.cuts.count = Math.min(MOST, ctx.store.get('camp.days'));
    ctx.group.add(this.cuts);
  }

  near(player: Player): Near | null {
    if (this.book.isOpen) return null;
    const p = player.pos, { logbook: l, post, beacon } = this.spots, far = (s: Spot) => Math.hypot(s.x - p.x, s.z - p.z);
    if (far(beacon) > 40 || Math.abs(p.y - beacon.y) > 3) return null;
    const dl = far(l), dp = far(post), db = far(beacon);
    if (dl < 1.35) return { d: dl * 0.7, text: '翻开水手日记', at: { x: l.x, y: l.y + 0.05, z: l.z }, act: () => { player.touch.looking = false; this.ctx.synth.later(0.45, () => this.book.open()); } };
    if (dp < 1.25 && this.carving < 0) return this.cuts.count < MOST ? { d: dp * 0.8, text: '在柱子上刻一道', at: null, act: () => this.carve(player) } : null;
    if (db < 2.3 && !this.fire.lit && this.fire.level < 0.05) return { d: db * 0.6, text: '点燃求救火堆', at: null, act: () => this.light(player) };
    return null;
  }

  private carve(player: Player): void {
    const s = this.spots.post, k = this.cuts.count, at = new THREE.Vector3();
    this.cuts.getMatrixAt(k, M); at.setFromMatrixPosition(M);
    player.yaw = Math.atan2(s.x - player.pos.x, s.z - player.pos.z);
    this.carving = 0;
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    player.touch.start({ seconds: 1.9, bow: 0.4, eyes: at.clone(), R: (t, c) => { c.at.copy(at).addScaledVector(UP, 0.03 * Math.cos(t * 13)); c.at.x -= fx * 0.05; c.at.z -= fz * 0.05; c.into.set(fx, 0.5, fz).normalize(); c.fingers.set(fx, -0.4, fz).normalize(); c.fist = true; c.curl = 1; } });
  }

  private light(player: Player): void {
    const b = this.spots.beacon;
    player.startPose('kneel', { yaw: Math.atan2(b.x - player.pos.x, b.z - player.pos.z), duration: 2.4 });
    if (player.state !== 'pose') return;
    const { audio, synth } = this.ctx;
    synth.later(1.1, () => { audio.playAt('match', b.x, b.y + 0.3, b.z, 0.7, 4, 35); });
    synth.later(1.7, () => { audio.playAt('whoosh', b.x, b.y + 0.6, b.z, 0.7, 6, 60, 0.7); this.fire.set(true); this.left = 150; this.horn = 13; this.ctx.store.add('beacon'); });
  }

  update(dt: number, time: number): void {
    const cam = this.ctx.camera.position, b = this.spots.beacon, hour = this.ctx.hour();
    this.cuts.visible = Math.hypot(cam.x - b.x, cam.z - b.z) < 60;
    if (this.carving >= 0) {
      const was = this.carving, s = this.spots.post; this.carving += dt;
      if (Math.floor(was / 0.24) !== Math.floor(this.carving / 0.24) && this.carving > 0.4 && this.carving < 1.5) this.ctx.audio.playAt('climb_bark', s.x, s.y + 1, s.z, 0.35, 3, 20, 1.6);
      if (this.carving > 1.4 && was <= 1.4) { this.cuts.count++; this.ctx.store.set('camp.days', this.cuts.count); this.ctx.notify(`刻下第 ${NOTCHED + this.cuts.count} 道`); }
      if (this.carving > 1.9) this.carving = -1;
    }
    if (this.fire.lit) {
      this.left -= dt;
      if (this.left <= 0) this.fire.set(false);
      if (this.horn > 0) { this.horn -= dt; if (this.horn <= 0) { this.ctx.synth.horn(b.x - 90, 4, b.z - 260); this.ctx.synth.later(2.5, () => { if (Math.hypot(this.ctx.player.pos.x - b.x, this.ctx.player.pos.z - b.z) < 80) this.ctx.notify('远处有条船看见了烟，拉响汽笛回应你'); }); } }
    }
    this.fire.update(dt, time, THREE.MathUtils.smoothstep(hour, 5.5, 7) * (1 - THREE.MathUtils.smoothstep(hour, 17.5, 19)));
  }
}
