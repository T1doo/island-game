import * as THREE from 'three';
import type { Input } from '../../core/Input';
import type { Player } from '../../player/Player';
import type { Contact } from '../../player/Touch';
import { G } from '../../render/globals';
import { PAGE, type SandPage, type SandPages } from '../../world/SandPages';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

/** Cells of a page, and how many there are to a metre. */
const NX = 640, NY = 364, PER = NX / PAGE.w;
/** The groove of the stick and the sand it pushes up beside it: radii in metres. */
const GROOVE = 0.027, BANK = 0.058;
const SHARE = 6;
const V = new THREE.Vector3(), W = new THREE.Vector3(), T = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RAY = new THREE.Raycaster(), P2 = new THREE.Vector2(), CAM = new THREE.PerspectiveCamera(), Q = new THREE.Quaternion();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = THREE.MathUtils.clamp;

/** (a browser may have nothing to tell of the way) */
const path = (e: PointerEvent): PointerEvent[] => { const all = e.getCoalescedEvents?.(); return all?.length ? all : [e]; };

type Line = [number, number][];
const arc = (x: number, y: number, r: number, a: number, b: number, n = 14, ry = r): Line => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [x + Math.cos(t) * r, y + Math.sin(t) * ry]; });
const TAU = Math.PI * 2;
/** What somebody left there earlier. Metres: to the right, and down towards the reader. */
const DOODLES: Line[][] = [
  // a heart with an arrow through it
  [Array.from({ length: 41 }, (_, i) => { const t = i / 40 * TAU; return [0.031 * 16 * Math.sin(t) ** 3, -0.031 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; }), [[-1, 0.34], [-0.5, 0.17]], [[0.44, -0.17], [0.98, -0.36]], [[0.8, -0.42], [0.98, -0.36], [0.88, -0.2]], [[-1.0, 0.34], [-1.16, 0.3]], [[-0.94, 0.32], [-1.04, 0.46]]],
  // the sun, laughing
  [arc(0, 0, 0.4, 0, TAU, 30), arc(-0.14, -0.08, 0.035, 0, TAU, 8), arc(0.14, -0.08, 0.035, 0, TAU, 8), arc(0, 0.04, 0.2, 0.25, Math.PI - 0.25, 10), ...Array.from({ length: 10 }, (_, i): Line => { const a = i / 10 * TAU, l = i % 2 ? 0.62 : 0.72; return [[Math.cos(a) * 0.5, Math.sin(a) * 0.5], [Math.cos(a) * l, Math.sin(a) * l]]; })],
  // a fish and its bubbles
  [arc(0, 0.32, 0.66, -Math.PI * 0.86, -Math.PI * 0.14, 16, 0.6), arc(0, -0.32, 0.66, Math.PI * 0.86, Math.PI * 0.14, 16, 0.6), [[0.6, 0.0], [0.92, -0.26], [0.84, 0.0], [0.92, 0.26], [0.6, 0.02]], arc(-0.34, -0.07, 0.04, 0, TAU, 8), arc(-0.3, 0, 0.22, -0.9, 0.9, 8), arc(-0.8, -0.2, 0.06, 0, TAU, 10), arc(-0.95, -0.42, 0.09, 0, TAU, 12)],
  // a sailing boat on two waves
  [[[-0.6, 0.18], [-0.42, 0.42], [0.42, 0.42], [0.62, 0.18], [-0.6, 0.18]], [[0, 0.18], [0, -0.72]], [[0.06, -0.66], [0.5, 0.08], [0.06, 0.08]], [[-0.06, -0.5], [-0.36, 0.08], [-0.06, 0.08]], Array.from({ length: 33 }, (_, i): [number, number] => [-1 + i / 16, 0.56 + 0.05 * Math.sin(i * 0.8)])],
  // a starfish
  [Array.from({ length: 11 }, (_, i): [number, number] => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.24 : 0.6; return [Math.cos(a) * r, Math.sin(a) * r]; }), arc(0, 0, 0.05, 0, TAU, 8)],
];

/** One piece of wet sand: how deep it is drawn into, cell by cell, and the skin over the ground that shows it. */
class Sheet {
  readonly mesh: THREE.Mesh;
  /** two bytes a cell: the groove, the sand thrown up */
  private data = new Uint8Array(NX * NY * 2);
  private tex: THREE.DataTexture;
  private rough = new Float32Array(1024);
  private dirty = false; private turn = 0;
  /** anything drawn on it? */
  any = false;

  constructor(readonly page: SandPage, private ground: (x: number, z: number) => number, private shoreAt: (x: number) => number) {
    for (let i = 0; i < 1024; i++) this.rough[i] = Math.random();
    this.tex = new THREE.DataTexture(this.data, NX, NY, THREE.RGFormat, THREE.UnsignedByteType);
    this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.magFilter = THREE.LinearFilter; this.tex.generateMipmaps = true; this.tex.anisotropy = 8; this.tex.needsUpdate = true;
    const cols = 60, rows = 34, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const a = i / cols, b = j / rows; this.at((a - 0.5) * PAGE.w, (b - 0.5) * PAGE.d, V);
      pos.push(V.x, V.y + 0.008, V.z); uv.push(a, b);
      T.set(ground(V.x - 0.4, V.z) - ground(V.x + 0.4, V.z), 0.8, ground(V.x, V.z - 0.4) - ground(V.x, V.z + 0.4)).normalize(); nor.push(T.x, T.y, T.z);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1; idx.push(a, c, b, b, c, c + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const mat = new THREE.MeshStandardMaterial({ name: 'sand-page', color: 0xffffff, roughness: 0.86, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    const [rx, rz] = page.right, [sx, sz] = page.sea, u = { uPage: { value: this.tex }, uAcross: { value: new THREE.Vector3(rx, 0, rz) }, uDown: { value: new THREE.Vector3(-sx, 0, -sz) }, uNoiseTex: G.uNoiseTex };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPage;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPage = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */ `#include <common>
          varying vec2 vPage; uniform sampler2D uPage; uniform sampler2D uNoiseTex; uniform vec3 uAcross; uniform vec3 uDown;
          float sandAt(vec2 p) { vec2 t = texture2D(uPage, p).rg; return t.g * 0.017 - t.r * 0.034; }`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
          vec2 mark = texture2D(uPage, vPage).rg;
          float grain = texture2D(uNoiseTex, vPage * vec2(${PAGE.w.toFixed(1)}, ${PAGE.d.toFixed(1)}) * 1.9).g;
          // cut into, the sand is damp and dark; what was thrown up dries first
          diffuseColor.rgb = mix(vec3(0.60, 0.46, 0.30), vec3(0.25, 0.175, 0.105), smoothstep(0.05, 0.75, mark.r)) * (0.82 + 0.36 * grain);
          diffuseColor.a = clamp(max(smoothstep(0.02, 0.42, mark.r) * 0.93, smoothstep(0.03, 0.6, mark.g) * 0.7), 0.0, 1.0);
          if (diffuseColor.a < 0.004) discard;`)
        .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
          { const vec2 e = vec2(${(1 / NX).toFixed(6)}, ${(1 / NY).toFixed(6)});
            float gx = (sandAt(vPage + vec2(e.x, 0.0)) - sandAt(vPage - vec2(e.x, 0.0))) * ${(PER / 2).toFixed(1)}, gy = (sandAt(vPage + vec2(0.0, e.y)) - sandAt(vPage - vec2(0.0, e.y))) * ${(PER / 2).toFixed(1)};
            vec3 lean = uAcross * gx + uDown * gy;
            normal = normalize(normal - (viewMatrix * vec4(lean * 1.25, 0.0)).xyz); }`);
    };
    mat.customProgramCacheKey = () => 'sand-page';
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.name = 'sand-page';
  }

  /** The point of the ground at `a` metres to the right and `b` down the page from its middle. */
  at(a: number, b: number, out: THREE.Vector3): THREE.Vector3 {
    const { x, z, right, sea } = this.page, px = x + right[0] * a - sea[0] * b, pz = z + right[1] * a - sea[1] * b;
    return out.set(px, this.ground(px, pz), pz);
  }
  /** and back again */
  on(x: number, z: number, out: THREE.Vector2): THREE.Vector2 { const p = this.page, dx = x - p.x, dz = z - p.z; return out.set(dx * p.right[0] + dz * p.right[1], -(dx * p.sea[0] + dz * p.sea[1])); }

  /** Draw the stick from one point to the next (metres from the middle). */
  stroke(ax: number, ay: number, bx: number, by: number, hard = 1): void {
    const x0 = (ax + PAGE.w / 2) * PER, y0 = (ay + PAGE.d / 2) * PER, x1 = (bx + PAGE.w / 2) * PER, y1 = (by + PAGE.d / 2) * PER, R = BANK * PER * 1.15, dx = x1 - x0, dy = y1 - y0, ll = dx * dx + dy * dy || 1e-6, d = this.data;
    const i0 = Math.max(1, Math.floor(Math.min(x0, x1) - R)), i1 = Math.min(NX - 2, Math.ceil(Math.max(x0, x1) + R)), j0 = Math.max(1, Math.floor(Math.min(y0, y1) - R)), j1 = Math.min(NY - 2, Math.ceil(Math.max(y0, y1) + R));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = clamp(((i - x0) * dx + (j - y0) * dy) / ll, 0, 1), crumb = this.rough[(i * 7 + j * 131) & 1023], lump = this.rough[((i >> 2) * 17 + (j >> 2) * 59) & 1023];
      const m = Math.hypot(i - x0 - dx * t, j - y0 - dy * t) / PER * (0.9 + 0.13 * crumb + 0.14 * lump);
      if (m > BANK) continue;
      const k = (j * NX + i) * 2;
      if (m < GROOVE) { const g = Math.min(1, (1 - (m / GROOVE) ** 2) * 1.35) * hard * 255; if (g > d[k]) d[k] = g; d[k + 1] *= 0.25; }
      else { const b = Math.sin((m - GROOVE) / (BANK - GROOVE) * Math.PI) * hard; const up = b * (0.55 + 0.45 * lump) * 255 * (1 - d[k] / 255); if (up > d[k + 1]) d[k + 1] = up; }
    }
    this.any = this.dirty = true;
  }

  draw(lines: Line[], a: number, b: number, size: number, turn: number): void {
    const c = Math.cos(turn) * size, s = Math.sin(turn) * size, hand = () => (Math.random() - 0.5) * 0.02;
    for (const l of lines) { let was: [number, number] | null = null; for (const [x, y] of l) { const p: [number, number] = [a + x * c - y * s + hand(), b + x * s + y * c + hand()]; if (was) this.stroke(was[0], was[1], p[0], p[1], 0.85); was = p; } }
  }

  /** Smooth it with a sweep of the foot: `left` of the depth stays. */
  fade(left: number): void { const d = this.data; let some = 0; for (let i = 0; i < d.length; i++) if (d[i]) some |= d[i] = d[i] * left; this.any = some > 0; this.dirty = true; }

  /** The sea: wherever the water stands it carries sand into the grooves. A sixth of the columns every frame; `force` = the share lost in a second under water. */
  wash(dt: number, front: (x: number) => number, force: number): boolean {
    if (!this.any) return false;
    this.turn = (this.turn + 1) % SHARE;
    const d = this.data, { x, z, right, sea } = this.page;
    let wet = false;
    for (let i = this.turn; i < NX; i += SHARE) {
      const a = (i + 0.5) / PER - PAGE.w / 2;
      // up the beach from the waterline at the lower edge of the page, and how much of that is lost with every row towards the sea
      const px = x + right[0] * a, pz = z + right[1] * a, up = this.shoreAt(px) - pz, f = front(px), j1 = Math.min(NY, Math.ceil((PAGE.d / 2 + (f - up) / sea[1]) * PER));
      if (j1 <= 0) continue;
      wet = true;
      for (let j = 0; j < j1; j++) {
        const k = (j * NX + i) * 2;
        if (!d[k] && !d[k + 1]) continue;
        const left = 1 - Math.min(0.9, dt * SHARE * force * (0.5 + 0.7 * this.rough[((i >> 3) * 13 + (j >> 3) * 71) & 1023]) * Math.min(1, (j1 - j) / 40 + 0.3));
        d[k] *= left; d[k + 1] *= left * 0.96;
      }
    }
    if (wet) this.dirty = true;
    return wet;
  }

  /** Nothing left of it? (looked at now and then) */
  check(): void { let most = 0; for (let i = 0; i < this.data.length; i += 5) if (this.data[i] > most) most = this.data[i]; if (most < 6) { this.data.fill(0); this.any = false; this.dirty = true; } }

  send(): void { if (this.dirty) { this.dirty = false; this.tex.needsUpdate = true; } this.mesh.visible = this.any; }
}

/**
 * Writing in the wet sand of Crescent Bay: E at a crock of driftwood sticks takes one, the view goes up over the page, and the stick
 * follows the mouse or the finger. The waves that run up the beach take the writing away again, the lowest lines first.
 */
export class SandWriting implements Toy {
  private sheets: Sheet[];
  private stick: THREE.Group;
  private at: Sheet | null = null;
  private pen = new THREE.Vector2(); private last = new THREE.Vector2(); private tip = new THREE.Vector3();
  private drawing = false; private finger = -1; private free = false;
  private length = 0; private rest = 0; private near = 0; private wiping = 0; private frame = 0; private lift = 1; private step = 0;
  private seen = new THREE.Vector3(); private seenQ = new THREE.Quaternion();
  private sound: { gain: GainNode; tone: BiquadFilterNode; src: AudioBufferSourceNode } | null = null;
  private rasp = 0;

  constructor(private ctx: PlayCtx, private pages: SandPages, private host: { freeMouse: () => void; takeMouse: () => void; first: () => boolean }) {
    const w = ctx.world, ground = (x: number, z: number) => w.surfaceTerrainAt(x, z);
    this.sheets = pages.pages.map((p) => new Sheet(p, ground, (x) => pages.shore.at(x)));
    for (const s of this.sheets) ctx.group.add(s.mesh);
    this.stick = ctx.models.spawn('writingStick'); this.stick.scale.y = 1.15; this.stick.visible = false; ctx.group.add(this.stick);
    window.addEventListener('pointerdown', (e) => {
      if (!this.at || ctx.input.locked || !(e.target instanceof HTMLCanvasElement)) return;
      e.stopPropagation();
      if (this.finger >= 0) return;
      this.finger = e.pointerId; this.free = true;
      if (this.under(e, this.pen)) { this.last.copy(this.pen); this.drawing = true; }
    }, true);
    window.addEventListener('pointermove', (e) => {
      if (!this.at || ctx.input.locked || !(e.pointerId === this.finger || e.pointerType === 'mouse')) return;
      this.free = true;
      // (every point the finger went through, not only the last of the frame)
      for (const c of this.drawing ? path(e) : [e]) if (this.under(c, this.pen)) this.trace();
      if (e.pointerId === this.finger) e.stopPropagation();
    }, true);
    for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (e) => { if (e.pointerId === this.finger) { this.finger = -1; this.drawing = false; } }, true);
  }

  get busy(): boolean { return !!this.at; }
  get ride(): string { return this.at ? 'write' : ''; }

  /** for the map */
  sites(): { id: string; name: string; kind: 'write'; x: number; z: number; blurb: string }[] {
    return this.sheets.map(({ page: { stand: s } }, i) => ({ id: `sand-${i + 1}`, name: '写在沙滩上', kind: 'write', x: s.x, z: s.z, blurb: '拿根树枝，在湿沙滩上写字画画，海浪会慢慢把它带走' }));
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const s of this.sheets) { const t = s.page.stand; if (Math.hypot(t.x - p.x, t.z - p.z) < 1.9 && Math.abs(t.y - p.y) < 1) return { text: '拿根树枝，在沙滩上写字', act: () => this.start(player, s) }; }
    return null;
  }

  overlay(offer: (text: string, fn: () => void) => void, hint: (text: string) => void): void {
    if (!this.at) return;
    offer('写好了', () => this.stop());
    hint('按住左键写字画画 · R 抹平重写 · 按 E 写好了');
  }

  private start(player: Player, s: Sheet): void {
    player.startPose('idle', { lock: true });
    if (player.state !== 'pose') return;
    this.ctx.input.loose = true; this.host.freeMouse();
    document.documentElement.classList.add('at-sand');
    this.at = s; this.drawing = false; this.finger = -1; this.free = false; this.length = 0; this.rest = 1; this.lift = 1; this.step = 0;
    this.pen.set(-PAGE.w * 0.4, -PAGE.d * 0.28); this.last.copy(this.pen);
    s.at(this.pen.x, this.pen.y, this.tip); this.tip.y += 0.3;
    player.touch.start({ seconds: 1e9, R: this.grip, eyes: null, bow: 0.7, held: this.place });
  }

  private stop(): void {
    const s = this.at;
    if (!s) return;
    this.leave();
    const p = this.ctx.player;
    p.endPose(p.pos.x, p.pos.z);
    // back to one's own eyes: they rest on the page; seen from behind, the writing lies the right way up in front of the sea
    if (this.host.first()) this.ctx.face(Math.atan2(s.page.x - p.pos.x, s.page.z - p.pos.z), 0.6, 0); else this.ctx.face(Math.atan2(s.page.sea[0], s.page.sea[1]), 0.55, 0);
    if (this.length > 1.5) { this.ctx.store.add('sand.written'); this.ctx.notify('写好了 · 按 O 可以拍下来，海浪会慢慢把它带走'); }
  }

  private leave(): void {
    document.documentElement.classList.remove('at-sand');
    this.at = null; this.ctx.player.touch.stop(); this.drawing = false; this.finger = -1; this.stick.visible = false; this.hush(); this.ctx.input.loose = false; this.host.takeMouse();
  }

  /** The point of the page under a pointer; false beside it. */
  private under(e: { clientX: number; clientY: number }, out: THREE.Vector2): boolean {
    const s = this.at!, cam = this.ctx.camera;
    RAY.setFromCamera(P2.set(e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2), cam);
    const { origin: o, direction: d } = RAY.ray;
    let y = s.at(0, 0, V).y;
    for (let i = 0; i < 4; i++) { const k = (y - o.y) / d.y; if (!(k > 0)) return false; W.copy(o).addScaledVector(d, k); y = this.ctx.world.surfaceTerrainAt(W.x, W.z); }
    s.on(W.x, W.z, out);
    out.x = clamp(out.x, -PAGE.w / 2 + 0.08, PAGE.w / 2 - 0.08); out.y = clamp(out.y, -PAGE.d / 2 + 0.08, PAGE.d / 2 - 0.08);
    return true;
  }

  /** From the last point to where the stick is now. */
  private trace(): void {
    const s = this.at!, d = this.pen.distanceTo(this.last);
    if (!this.drawing) { this.last.copy(this.pen); return; }
    if (d < 0.004 && this.length > 0) return;
    s.stroke(this.last.x, this.last.y, this.pen.x, this.pen.y);
    this.length += d; this.rasp += d; this.last.copy(this.pen); this.rest = 0;
  }

  update(dt: number, time: number, input: Input | null): void {
    const now = G.uTime.value, front = (x: number) => this.pages.shore.front(x, now), p = this.ctx.player;
    this.frame++;
    this.near += ((this.at ? 1 : 0) - this.near) * (1 - Math.exp(-dt * 4)); if (!this.at && this.near < 0.003) this.near = 0;
    this.sheets.forEach((s, i) => {
      const d = Math.hypot(p.pos.x - s.page.x, p.pos.z - s.page.z);
      if (s.any && d < 150) { s.wash(dt, front, s === this.at ? 0.05 : 0.26); if (this.frame % 97 === i * 31) s.check(); }
      // while nobody looks somebody comes by and draws something
      if (!s.any && s !== this.at && (d > 70 || time < 3) && this.frame % 240 === i * 60 + 1) s.draw(DOODLES[Math.floor(Math.random() * DOODLES.length)], (Math.random() - 0.5) * 1.4, 0.42, 0.95, (Math.random() - 0.5) * 0.3);
      if (this.frame % 2 === 0 || s === this.at) s.send();
    });
    const s = this.at;
    if (!s) return;
    if (p.state !== 'pose') { this.leave(); return; }
    if (input) {
      if (input.locked) {      // the mouse is caught: it moves the stick itself
        if (this.free) { this.free = false; this.finger = -1; }
        const held = input.down('Mouse0');
        if (held && !this.drawing) this.last.copy(this.pen);
        this.drawing = held;
        const k = 0.0032;
        this.pen.set(clamp(this.pen.x + input.lookX * k, -PAGE.w / 2 + 0.08, PAGE.w / 2 - 0.08), clamp(this.pen.y + input.lookY * k, -PAGE.d / 2 + 0.08, PAGE.d / 2 - 0.08));
        this.trace();
      }
      if (input.hit('KeyR') && s.any) { this.wiping = 0.5; this.rest = 1; }
      if (input.hit('Space') || input.hit('Escape')) { this.stop(); return; }
    }
    if (this.wiping > 0) { this.wiping -= dt; s.fade(this.wiping > 0 ? Math.exp(-dt * 9) : 0); }
    this.scratch(dt);
    this.act(dt, s);
  }

  /** The writer: beside the point of the stick, on the side that is still blank, bent over it; out of the way while nothing is drawn. */
  private act(dt: number, s: Sheet): void {
    const p = this.ctx.player, c = p.character;
    this.rest += dt;
    const away = clamp((this.rest - 0.9) / 0.8, 0, 1), side = 0.62 + 0.24 * away;
    s.at(this.pen.x + side, this.pen.y - 0.12 + 0.3 * away, V);
    const dx = V.x - p.pos.x, dz = V.z - p.pos.z, d = Math.hypot(dx, dz), go = d < 0.04 ? 0 : Math.min(d, Math.min(5.5, 0.6 + d * 5) * dt);
    if (go > 0) { p.pos.x += dx / d * go; p.pos.z += dz / d * go; }
    p.pos.y = this.ctx.world.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.4);
    const pace = go / Math.max(dt, 1e-4);
    this.step = pace > 0.5 ? 0.25 : Math.max(0, this.step - dt);
    p.poseSwap(this.step > 0 ? 'walk' : 'idle'); p.poseSpeed = Math.min(pace, 2.6);
    // ---- the stick
    this.lift += ((this.drawing ? 0 : 1) - this.lift) * (1 - Math.exp(-dt * 14));
    s.at(this.pen.x, this.pen.y, W);
    const wx = W.x - p.pos.x, wz = W.z - p.pos.z, wd = Math.hypot(wx, wz);
    if (wd > 0.66 && !this.drawing) s.on(p.pos.x + wx / wd * 0.66, p.pos.z + wz / wd * 0.66, P2), s.at(P2.x, P2.y, W);      // no further than the arm lets it
    W.y += -0.02 + 0.13 * this.lift;
    this.tip.lerp(W, 1 - Math.exp(-dt * (this.drawing ? 40 : 18)));
    const want = Math.atan2(this.tip.x - p.pos.x, this.tip.z - p.pos.z) + 0.5;
    p.yaw += wrap(want - p.yaw) * (1 - Math.exp(-dt * 8));
    c.turnHead(clamp(wrap(want - 0.5 - p.yaw), -0.5, 0.5), -0.25);
  }

  /** The right fist: well up the stick, which leans towards the writer. */
  private grip = (_t: number, h: Contact): boolean => {
    if (!this.at) return false;
    const p = this.ctx.player;
    W.set(p.pos.x - this.tip.x, 0, p.pos.z - this.tip.z).normalize().multiplyScalar(0.5); W.y = 1; W.normalize();
    h.at.copy(this.tip).addScaledVector(W, 0.84);
    h.into.copy(W); h.fingers.set(Math.sin(p.yaw), -0.3, Math.cos(p.yaw)); h.fist = true; h.curl = 1;
    return true;
  };
  /** The stick runs from its point through the fist, wherever the arm has really got to. */
  private place = (): void => {
    if (!this.at) return;
    this.ctx.player.character.hand('R', W); T.subVectors(W, this.tip).normalize();
    this.stick.visible = true; this.stick.position.copy(this.tip); this.stick.quaternion.setFromUnitVectors(UP, T);
  };

  /** The view from above, with the sea at the top of the picture. After the camera has been placed as usual. */
  view(camera: THREE.PerspectiveCamera): void {
    if (this.near <= 0) return;
    const s = this.at ?? this.shown;
    if (!s) return;
    if (this.at) {
      this.shown = s;
      const t = Math.tan(camera.fov * Math.PI / 360), tilt = 1.02, far = Math.max((PAGE.w / 2 + 0.3) / (t * camera.aspect), (PAGE.d / 2 * Math.sin(tilt) + 0.42) / t) + PAGE.d / 2 * Math.cos(tilt);
      const { sea } = s.page;
      s.at(0, -0.06, V);
      this.seen.set(V.x - sea[0] * Math.cos(tilt) * far, V.y + Math.sin(tilt) * far, V.z - sea[1] * Math.cos(tilt) * far);
      CAM.position.copy(this.seen); CAM.lookAt(V); this.seenQ.copy(CAM.quaternion);
    }
    const k = this.near * this.near * (3 - 2 * this.near);
    camera.position.lerp(this.seen, k); camera.quaternion.copy(Q.copy(camera.quaternion).slerp(this.seenQ, k));
  }
  private shown: Sheet | null = null;

  /** Wood through wet sand, as loud as the stick is quick. */
  private scratch(dt: number): void {
    const e = this.ctx.audio.engine, ctx = e.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (!this.sound) {
      const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
      let low = 0;
      for (let i = 0; i < d.length; i++) { low += (Math.random() - low) * 0.02; d[i] = (Math.random() * 2 - 1) * (0.4 + 1.6 * low * Math.random()); }
      const src = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = b; src.loop = true; tone.type = 'bandpass'; tone.Q.value = 0.8; gain.gain.value = 0;
      src.connect(tone); tone.connect(gain); gain.connect(e.bus('sfx')); src.start();
      this.sound = { src, tone, gain };
    }
    const v = this.rasp / Math.max(dt, 1e-3); this.rasp = 0;
    this.sound.gain.gain.setTargetAtTime(Math.min(0.32, v * 0.13), ctx.currentTime, v > 0 ? 0.02 : 0.07);
    this.sound.tone.frequency.setTargetAtTime(1100 + Math.min(1900, v * 700), ctx.currentTime, 0.04);
  }
  private hush(): void { const o = this.sound, ctx = this.ctx.audio.engine.ctx; this.sound = null; if (o && ctx) { o.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); o.src.stop(ctx.currentTime + 0.4); setTimeout(() => o.gain.disconnect(), 600); } }
}
