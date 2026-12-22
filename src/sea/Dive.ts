import type { OfferNow } from '../game/Interact';
import * as THREE from 'three';
import './sea.css';
import { G } from '../render/globals';
import type { World } from '../world/World';
import type { Placed, SeaFlora } from './SeaFlora';
import { SEA_SITES } from './seabed';

/** How long a breath lasts (seconds), and how fast it comes back at the surface. This is a holiday, so: long, and nothing bad happens. */
const BREATH = 120, REFILL = 2.4;
const BUBBLES = 72, SNOW = 520, SNOW_BOX = 15;
const SAVE_KEY = 'island.sea.v1';

interface Diver { pos: THREE.Vector3; state: string; dive: number; yaw: number; surfacing: boolean; vel: THREE.Vector3; towed: object | null }
interface Save { pearls: number; shells: number; found: string[]; deepest: number; /** which of the temple's four rune stones are lit, one bit each */ runes: number }

/**
 * What a diver has around them and on them: the air that is left, the depth, bubbles of breath, specks drifting in the
 * water, and the small things that can be brought up from the bottom (shells, pearls from the giant clams).
 */
export class Dive {
  readonly group = new THREE.Group();
  /** 1 = lungs full, 0 = out of breath (the diver then swims up without being asked) */
  air = 1;
  /** in a column of rising air: the lungs fill where they are */
  fed = false; private wasFed = false;
  readonly save: Save = { pearls: 0, shells: 0, found: [], deepest: 0, runes: 0 };
  onNotice: (text: string) => void = () => {};
  onSound: (name: string, volume: number, rate: number) => void = () => {};

  private el: HTMLElement; private barEl: HTMLElement; private depthEl: HTMLElement; private bagEl: HTMLElement;
  private shown = false; private depthText = ''; private bagText = ''; private barW = -1; private low = false;
  private warned = false;

  private bubbles: THREE.Points; private bPos: Float32Array; private bData: Float32Array;
  private bVel = new Float32Array(BUBBLES * 2);       // rise speed, time lived
  private bNext = 0; private exhale = 2; private trail = 0;
  private snow: THREE.Points;
  private near: Placed[] = [];

  constructor(private world: World, private flora: SeaFlora) {
    try { Object.assign(this.save, JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}')); } catch { /* a fresh start */ }

    this.el = document.createElement('div');
    this.el.className = 'dive-hud';
    this.el.innerHTML = `<span class="dive-lung" aria-hidden="true"></span><span class="dive-bar"><i></i></span><span class="dive-depth"></span><span class="dive-bag"></span>`;
    this.barEl = this.el.querySelector('.dive-bar i')!;
    this.depthEl = this.el.querySelector('.dive-depth')!;
    this.bagEl = this.el.querySelector('.dive-bag')!;

    // ---- bubbles: a small pool of points, moved on the CPU
    {
      const g = new THREE.BufferGeometry();
      this.bPos = new Float32Array(BUBBLES * 3).fill(-999);
      this.bData = new Float32Array(BUBBLES * 2);       // size (m), wobble phase
      g.setAttribute('position', new THREE.BufferAttribute(this.bPos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aData', new THREE.BufferAttribute(this.bData, 2).setUsage(THREE.DynamicDrawUsage));
      const mat = new THREE.ShaderMaterial({
        name: 'sea-bubbles', transparent: true, depthWrite: false,
        uniforms: { uTime: G.uTime, uScale: { value: 600 }, uFogColor: G.uFogColor },
        vertexShader: /* glsl */ `
          attribute vec2 aData; uniform float uTime; uniform float uScale; varying float vFade;
          void main() {
            vec3 p = position;
            p.x += sin(uTime * 5.0 + aData.y) * 0.035; p.z += cos(uTime * 4.3 + aData.y * 1.7) * 0.035;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float d = max(-mv.z, 0.05);
            gl_PointSize = clamp(aData.x * uScale / d, 1.5, 90.0);
            vFade = exp(-d * 0.045) * step(0.0001, aData.x);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uFogColor; varying float vFade;
          void main() {
            vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
            if (r > 1.0 || vFade < 0.01) discard;
            // a bubble is mostly its bright rim, and one glint of the sky near the top
            float rim = smoothstep(0.45, 1.0, r);
            float glint = smoothstep(0.16, 0.0, length(q - vec2(-0.32, -0.38)));
            vec3 c = mix(uFogColor * 1.5 + 0.12, vec3(0.86, 0.98, 1.0), rim * 0.8) + glint * 0.6;
            gl_FragColor = vec4(c, (0.1 + 0.62 * rim + glint * 0.7) * vFade);
          }`,
      });
      this.bubbles = new THREE.Points(g, mat);
      this.bubbles.frustumCulled = false; this.bubbles.renderOrder = 12;      // after the surface of the sea, which is drawn at 10 without asking what is in front of it
      this.bubbles.name = 'sea-bubbles';
    }

    // ---- specks drifting in the water: a box of points that wraps around the camera, all in the vertex shader
    {
      const g = new THREE.BufferGeometry(), p = new Float32Array(SNOW * 3), s = new Float32Array(SNOW * 2);
      let seed = 12345;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < SNOW; i++) { p[i * 3] = rnd() * SNOW_BOX; p[i * 3 + 1] = rnd() * SNOW_BOX; p[i * 3 + 2] = rnd() * SNOW_BOX; s[i * 2] = 0.5 + rnd(); s[i * 2 + 1] = rnd() * 6.28; }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('aData', new THREE.BufferAttribute(s, 2));
      const mat = new THREE.ShaderMaterial({
        name: 'sea-specks', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: G.uTime, uCamPos: G.uCamPos, uScale: { value: 600 }, uDay: G.uDay },
        vertexShader: /* glsl */ `
          attribute vec2 aData; uniform float uTime; uniform vec3 uCamPos; uniform float uScale; uniform float uDay; varying float vA;
          const float BOX = ${SNOW_BOX.toFixed(1)};
          void main() {
            // each speck has its own slow way to go, and sinks a little
            vec3 drift = vec3(0.05 * sin(aData.y * 3.0), -0.03 * aData.x, 0.05 * cos(aData.y * 1.3)) * uTime
              + vec3(sin(uTime * 0.7 + aData.y), cos(uTime * 0.5 + aData.y * 2.0), sin(uTime * 0.6 + aData.y * 3.0)) * 0.06;
            vec3 p = mod(position + drift - uCamPos, BOX) - BOX * 0.5 + uCamPos;
            vec4 mv = viewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv;
            float d = max(-mv.z, 0.05);
            gl_PointSize = clamp(0.011 * aData.x * uScale / d, 1.0, 7.0);
            // gone close to the lens, at the edge of the box, and above the surface
            vA = smoothstep(0.35, 1.3, d) * (1.0 - smoothstep(BOX * 0.3, BOX * 0.5, d)) * step(p.y, -0.35) * (0.25 + 0.75 * uDay);
          }`,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main() {
            vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
            if (r > 1.0 || vA < 0.01) discard;
            gl_FragColor = vec4(vec3(0.75, 0.95, 1.0), (1.0 - r) * 0.34 * vA);
          }`,
      });
      this.snow = new THREE.Points(g, mat);
      this.snow.frustumCulled = false; this.snow.renderOrder = 11; this.snow.name = 'sea-specks';
    }
    this.group.add(this.snow, this.bubbles);
    this.snow.visible = false; this.bubbles.visible = false;
  }

  /** The size of points follows the height of the picture. */
  setViewport(heightPx: number, fovDeg: number): number {
    const s = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2));
    (this.bubbles.material as THREE.ShaderMaterial).uniforms.uScale.value = s;
    (this.snow.material as THREE.ShaderMaterial).uniforms.uScale.value = s;
    return s;
  }

  /** A shell that somebody has brought the player. */
  gift(): void { this.save.shells++; this.persist(); this.onNotice(`扇贝壳 +1 · 一共 ${this.save.shells} 个贝壳`); }
  persist(): void { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch { /* private browsing */ } }

  private bubble(x: number, y: number, z: number, size: number): void {
    const i = this.bNext; this.bNext = (i + 1) % BUBBLES;
    this.bPos[i * 3] = x; this.bPos[i * 3 + 1] = y; this.bPos[i * 3 + 2] = z;
    this.bData[i * 2] = size; this.bData[i * 2 + 1] = Math.random() * 6.28;
    this.bVel[i * 2] = 0.55 + size * 22 + Math.random() * 0.3; this.bVel[i * 2 + 1] = 0;
  }

  /** A handful of bubbles somewhere. */
  puff(x: number, y: number, z: number, n: number): void {
    for (let k = 0; k < n; k++) this.bubble(x + (Math.random() - 0.5) * 0.7, y + (Math.random() - 0.5) * 0.5, z + (Math.random() - 0.5) * 0.7, 0.012 + Math.random() * 0.035);
  }

  /** Things on the bottom within reach of a diver's hand: called every frame by the E-prompt system. */
  offer(player: Diver, time: number, offer: OfferNow): void {
    if ((player.state !== 'swim' && player.state !== 'ground') || player.towed) return;
    const p = player.pos;
    if (this.world.terrainAt(p.x, p.z) > -0.25) return;
    let best: Placed | null = null, bd = 1e9, clam = false;
    for (const what of ['clams', 'shells'] as const) {
      const reach = what === 'clams' ? 2.3 : 1.7;
      for (const q of this.flora.near(p.x, p.z, what, reach, this.near)) {
        if (Math.abs(q.y - p.y) > 2.4) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z) - (what === 'clams' ? 0.5 : 0);
        if (d < bd) { bd = d; best = q; clam = what === 'clams'; }
      }
    }
    if (!best) return;
    const it = best;
    if (clam) offer('从砗磲里取出珍珠', () => {
      this.flora.take(it, time + 900); this.save.pearls++; this.persist();
      this.onNotice(`得到一颗珍珠 · 一共 ${this.save.pearls} 颗`); this.onSound('chime', 0.6, 1.25);
      for (let k = 0; k < 6; k++) this.bubble(it.x + (Math.random() - 0.5) * 0.4, it.y + 0.3, it.z + (Math.random() - 0.5) * 0.4, 0.012 + Math.random() * 0.02);
    }, { x: it.x, y: it.y + 0.25, z: it.z });
    else offer(it.kind === 'scallop' ? '捡起扇贝壳' : '捡起海螺', () => {
      this.flora.take(it, time + 1200); this.save.shells++; this.persist();
      this.onNotice(`${it.kind === 'scallop' ? '扇贝壳' : '海螺'} +1 · 一共 ${this.save.shells} 个贝壳`); this.onSound('pop', 0.6, 1.1);
    }, { x: it.x, y: it.y + 0.05, z: it.z });
  }

  update(dt: number, time: number, cam: THREE.Vector3, player: Diver, underwater: boolean): void {
    const p = player.pos, swimming = player.state === 'swim', headUnder = swimming && player.dive > 0.55;

    // ---- breath
    if (headUnder && this.fed) {
      if (!this.wasFed && this.air < 0.93) { this.onNotice('气泡泉 · 深深吸一口气'); this.onSound('bubbles', 0.5, 0.8); }
      this.air = Math.min(1, this.air + dt / 1.8);
    } else if (headUnder) this.air = Math.max(0, this.air - dt / (player.towed ? BREATH * 1.8 : BREATH));      // being pulled along costs less breath
    else this.air = Math.min(1, this.air + dt / REFILL);
    this.wasFed = this.fed && headUnder;
    if (headUnder && this.air <= 0 && !player.surfacing) { player.surfacing = true; this.onNotice('憋不住了，浮上去换口气'); }
    if (player.surfacing && (!swimming || player.dive < 0.3)) player.surfacing = false;
    if (headUnder && this.air < 0.22 && !this.warned) { this.warned = true; this.onNotice('气快用完了，该上浮了'); }
    if (this.air > 0.5) this.warned = false;

    // ---- depth, records, places
    const depth = headUnder ? Math.max(0, -p.y - 0.4) : 0;
    if (headUnder) {
      if (depth > this.save.deepest + 0.5) {
        const was = this.save.deepest; this.save.deepest = depth;
        for (const mark of [10, 20, 30, 50, 70]) if (was < mark && depth >= mark) { this.onNotice(`潜到了 ${mark} 米深`); this.persist(); }
      }
      const h = SEA_SITES.blueHole;
      if (!this.save.found.includes('blueHole') && depth > 9 && Math.hypot(p.x - h.x, p.z - h.z) < h.r) this.find('blueHole', '发现了蓝洞 · 一口直通海底深处的竖井');
      const u = SEA_SITES.ruins, q = SEA_SITES.arch;
      if (!this.save.found.includes('temple') && depth > 2 && Math.hypot(p.x - u.x, p.z - u.z) < u.r + 3) this.find('temple', '发现了海神殿 · 四块石碑上的符文在微微发亮');
      if (!this.save.found.includes('arch') && depth > 12 && Math.hypot(p.x - q.x, p.z - q.z) < 12) this.find('arch', '穿过了海底石拱门 · 珊瑚爬满了整座石桥');
      if (!this.save.found.includes('trench') && depth > 62) this.find('trench', '来到了海沟 · 这里是小岛周围最深的地方');
      if (!this.save.found.includes('wall') && depth > 22 && depth < 40 && this.world.terrainAt(p.x, p.z) < -30) this.find('wall', '游过了礁盘边缘的断崖 · 下面是深海');
    }

    // ---- the read-out (the HUD fills its own root when it is built, so this joins it afterwards)
    if (!this.el.isConnected) (document.getElementById('hud') ?? document.body).append(this.el);
    const show = headUnder || (swimming && this.air < 0.995);
    if (show !== this.shown) { this.shown = show; this.el.classList.toggle('show', show); }
    if (show) {
      const w = Math.round(this.air * 100);
      if (w !== this.barW) { this.barW = w; this.barEl.style.width = `${w}%`; }
      const low = this.air < 0.22;
      if (low !== this.low) { this.low = low; this.el.classList.toggle('low', low); }
      const dt2 = headUnder ? `${depth.toFixed(1)} 米` : '换气中';
      if (dt2 !== this.depthText) { this.depthText = dt2; this.depthEl.textContent = dt2; }
      const bag = (this.save.pearls ? `珍珠 ${this.save.pearls}` : '') + (this.save.pearls && this.save.shells ? ' · ' : '') + (this.save.shells ? `贝壳 ${this.save.shells}` : '');
      if (bag !== this.bagText) { this.bagText = bag; this.bagEl.textContent = bag; this.bagEl.style.display = bag ? '' : 'none'; }
    }

    // ---- bubbles of breath, and a trail when swimming hard
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    if (headUnder) {
      this.exhale -= dt;
      if (this.exhale <= 0) {
        this.exhale = 2.6 + Math.random() * 2.2;
        const n = 5 + Math.floor(Math.random() * 5);
        for (let k = 0; k < n; k++) this.bubble(p.x + fx * 0.5 + (Math.random() - 0.5) * 0.16, p.y + 1.05 + Math.random() * 0.25, p.z + fz * 0.5 + (Math.random() - 0.5) * 0.16, 0.012 + Math.random() * Math.random() * 0.04);
        if (underwater) this.onSound('bubbles', 0.16, 1.15 + Math.random() * 0.3);
      }
      const speed = Math.hypot(player.vel.x, player.vel.z);
      this.trail -= dt * Math.max(0, speed - 2.2);
      if (this.trail <= 0) { this.trail = 0.35; this.bubble(p.x - fx * 0.7 + (Math.random() - 0.5) * 0.3, p.y + 0.5 + Math.random() * 0.4, p.z - fz * 0.7 + (Math.random() - 0.5) * 0.3, 0.008 + Math.random() * 0.012); }
    } else this.exhale = 0.6;

    let alive = false;
    for (let i = 0; i < BUBBLES; i++) {
      if (this.bData[i * 2] === 0) continue;
      const y = this.bPos[i * 3 + 1] + this.bVel[i * 2] * dt;
      this.bVel[i * 2 + 1] += dt;
      if (y > this.world.waterAt(this.bPos[i * 3], this.bPos[i * 3 + 2], time, y, false) - 0.06 || this.bVel[i * 2 + 1] > 9) { this.bData[i * 2] = 0; this.bPos[i * 3 + 1] = -999; continue; }
      this.bPos[i * 3 + 1] = y; this.bData[i * 2] *= 1 + dt * 0.05;      // they swell a little as the pressure drops
      alive = true;
    }
    this.bubbles.visible = alive;
    if (alive) { this.bubbles.geometry.attributes.position.needsUpdate = true; this.bubbles.geometry.attributes.aData.needsUpdate = true; }
    this.snow.visible = underwater;
    void cam;
  }

  private find(id: string, text: string): void {
    this.save.found.push(id); this.persist();
    this.onNotice(text); this.onSound('chime', 0.7, 1);
  }
}
