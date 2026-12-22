import * as THREE from 'three';
import type { Player } from '../../player/Player';
import { SIGNAL_LAMP } from '../../world/Summit';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';
import { LIGHTHOUSE, type LighthouseSpot } from './Lighthouse';

/** Seconds from one pull of the horn to the next that still belong together; how long the last call takes to die away. */
const TOGETHER = 17, FADING = 8.2;
/** The answer, in seconds after the last call: the small light goes out, then three long flashes [from, to], then it is back. */
const OUT = 1.4, FLASHES = [[4.2, 5.8], [7.2, 8.8], [10.2, 12.9]] as const, BACK = 15.2, ROUND = 21, ROUNDS = 3;

const NOTE = '「三长，听见了。灯守得比我好。杯子先放这儿，改天回来拿。」';

/**
 * The keeper's lamp on the summit, as seen from the lighthouse seven hundred metres away: a low star over the mountain at
 * night. Three long calls of the fog horn, and it answers with three long flashes. The first time for certain (again and
 * again until somebody has really been looking), on later nights only now and then. Nothing on the screen says so.
 */
export class FarLamp implements Toy {
  private star: THREE.Points;
  private look = { uStar: { value: 0 }, uFlash: { value: 0 }, uHeight: { value: 720 } };
  private mug: THREE.Group;
  private clock = 0;
  private calls: number[] = [];
  /** seconds into the answer, counted from the end of the last call; null: no answer under way */
  private since: number | null = null;
  private round = 0;
  /** seconds of the flashes that were in the player's view */
  private watched = 0;
  private turned = false;
  /** what tonight brings: not decided yet, an answer, or none any more */
  private tonight: 'open' | 'yes' | 'no' = 'open';
  private v = new THREE.Vector3();

  constructor(private ctx: PlayCtx, private at: LighthouseSpot) {
    const L = SIGNAL_LAMP, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    this.star = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...this.look, uDir: { value: new THREE.Vector3(Math.sin(L.yaw), 0, Math.cos(L.yaw)) } },
      vertexShader: /* glsl */ `
        uniform float uStar, uFlash, uHeight; uniform vec3 uDir; varying float vStar, vFlash, vCore;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vec3 to = cameraPosition - w.xyz; float d = length(to); to /= max(d, 0.01);
          // a lamp with a lens: seen from where it points, not from the side; and close by there is the lamp itself to look at
          float aim = smoothstep(0.82, 0.95, dot(normalize(vec3(to.x, 0.0, to.z)), uDir)) * smoothstep(120.0, 340.0, d);
          vStar = uStar * aim; vFlash = uFlash * aim;
          w.xyz += to * min(9.0, d * 0.3);
          gl_Position = projectionMatrix * viewMatrix * w;
          float small = max(4.5, uHeight * 0.0078), big = max(30.0, uHeight * 0.085);
          gl_PointSize = mix(small, big, uFlash);
          vCore = small / gl_PointSize;
          if (vStar + vFlash < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vStar, vFlash, vCore;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0, d = clamp(1.0 - r, 0.0, 1.0);
          float s = clamp(1.0 - r / vCore, 0.0, 1.0);
          vec3 c = vec3(1.0, 0.78, 0.46) * s * vStar * 1.15;
          c += vFlash * (vec3(1.0, 0.8, 0.5) * (d * d * d * 0.55 + pow(d, 8.0) * 0.7) + vec3(1.0, 0.96, 0.88) * pow(d, 22.0) * 2.0);
          gl_FragColor = vec4(c, 1.0);
        }`,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    }));
    this.star.position.set(L.x, L.y, L.z);
    this.star.renderOrder = 6; this.star.frustumCulled = false;
    this.mug = ctx.models.spawn('signalMug');
    this.mug.position.set(L.stool.x, L.stool.y, L.stool.z);
    this.mug.rotation.y = L.stool.yaw;
    ctx.group.add(this.star, this.mug);
  }

  private get dark(): number { const h = this.ctx.hour(); return THREE.MathUtils.clamp(Math.max((h - 18.5) / 0.9, (5.7 - h) / 0.8), 0, 1); }

  /** The fog horn has been pulled. */
  heard(): void {
    if (this.since !== null) return;
    this.calls = [...this.calls.filter((t) => this.clock - t < TOGETHER * 2), this.clock].slice(-3);
    const [a, b, c] = this.calls;
    if (this.calls.length < 3 || b - a > TOGETHER || c - b > TOGETHER || this.dark < 0.9) return;
    if (this.tonight === 'open') this.tonight = !this.ctx.store.get('lamp.answered') || Math.random() < 0.5 ? 'yes' : 'no';
    if (this.tonight !== 'yes') return;
    this.calls = [];
    this.since = -FADING; this.round = 0; this.watched = 0; this.turned = false;
  }

  /** Somebody is up on the gallery. */
  private get out(): boolean {
    const p = this.ctx.player.pos;
    return Math.abs(p.y - this.at.y - LIGHTHOUSE.gallery) < 2.5 && Math.hypot(p.x - this.at.x, p.z - this.at.z) < 5;
  }

  /** Is the far lamp in the picture, with neither the edge of it nor the lantern room of the tower in the way? */
  private get inView(): boolean {
    const L = SIGNAL_LAMP, cam = this.ctx.camera, e = cam.position, v = this.v.set(L.x, L.y, L.z).project(cam);
    if (v.z > 1 || Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) return false;
    const dx = L.x - e.x, dz = L.z - e.z, d = Math.hypot(dx, dz), cx = this.at.x - e.x, cz = this.at.z - e.z;
    return (cx * dx + cz * dz) / d < 0 || Math.abs(cx * dz - cz * dx) / d > 1.9;
  }

  offer(player: Player): Offer | null {
    const p = player.pos, L = SIGNAL_LAMP;
    if (Math.abs(p.y - L.floor) > 0.5) return null;
    const s = L.stool, near = (x: number, z: number) => Math.hypot(p.x - x, p.z - z), yaw = (x: number, z: number) => Math.atan2(x - p.x, z - p.z);
    if (this.mug.visible && near(s.x, s.z) < 1.05) return {
      text: '看看杯子底下的纸条', at: { x: s.x, y: s.y + 0.12, z: s.z }, act: () => { player.startPose('interact', { yaw: yaw(s.x, s.z), duration: 1.1 }); this.ctx.store.set('lamp.note', 1); this.ctx.notify(NOTE); },
    };
    if (near(L.x, L.z) < 1.3) return {
      text: '看看这盏铜灯', at: { x: L.x, y: L.y, z: L.z }, act: () => {
        player.startPose('interact', { yaw: yaw(L.x, L.z), duration: 1.1 });
        this.ctx.synth.clack(L.x, L.y, L.z, 1.7, 0.35);
        this.ctx.notify('黄铜擦得很亮，百叶轻轻一拨就开。灯口正对着西南边的灯塔');
      },
    };
    return null;
  }

  update(dt: number): void {
    this.clock += dt;
    const dark = this.dark, answered = this.ctx.store.get('lamp.answered') > 0;
    if (dark <= 0) { this.tonight = 'open'; this.since = null; }
    // the mug and the note are put there while nobody is about
    if (!answered || !this.mug.visible) { const p = this.ctx.player.pos; this.mug.visible = answered && Math.hypot(p.x - SIGNAL_LAMP.x, p.z - SIGNAL_LAMP.z) > 25 || this.mug.visible && answered; }
    let star = 1, flash = 0;
    if (this.since !== null) {
      const t = this.since += dt;
      star = 1 - THREE.MathUtils.smoothstep(t, OUT, OUT + 0.5) + THREE.MathUtils.smoothstep(t, BACK, BACK + 1.6);
      for (const [a, b] of FLASHES) flash = Math.max(flash, THREE.MathUtils.smoothstep(t, a, a + 0.22) * (1 - THREE.MathUtils.smoothstep(t, b - 0.3, b)));
      const first = FLASHES[0][0];
      if (!answered && !this.turned && t > first - 1.5 && this.out) {
        this.turned = true;
        // their eyes are led there once, a little past the shoulder, and let go as soon as they look for themselves
        if (!this.inView) this.ctx.face(Math.atan2(SIGNAL_LAMP.x - this.at.x, SIGNAL_LAMP.z - this.at.z), -0.12, 0.27);
      }
      if (flash > 0.5 && this.out && this.inView) this.watched += dt;
      if (t > BACK && this.watched > 2) { this.ctx.store.add('lamp.answered'); this.tonight = 'no'; this.since = null; }
      else if (t > ROUND) {
        this.round++; this.turned = false; this.watched = 0;
        this.since = this.round < ROUNDS && this.out ? 0 : null;
      }
    }
    this.look.uStar.value = this.since === null ? Math.min(dark, this.look.uStar.value + dt * 0.7) : dark * star;
    this.look.uFlash.value = dark * flash;
    this.look.uHeight.value = this.ctx.viewHeight();
    this.star.visible = dark > 0;
  }
}
