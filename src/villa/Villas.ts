import * as THREE from 'three';
import { G } from '../render/globals';
import type { World } from '../world/World';
import { MaterialLibrary } from './materials';
import { VILLAS, type VillaSite } from './sites';
import { TV_CHANNELS, Villa, type Door, type Screen, type SeatData, type VillaTextures } from './Villa';

/** Shown while a set is on: the films are CC BY, which asks for the credit where they are shown. */
const TV_CREDITS = ['Big Buck Bunny © Blender Foundation · CC BY 3.0', 'Caminandes: Gran Dillama © Blender Foundation · CC BY 3.0', 'Sintel © Blender Foundation · CC BY 3.0'];

/** What an interaction provider hands back (same shape as Offer in game/Interact.ts). */
export interface VillaOffer { text: string; act: () => void; hint?: string }
interface PlayerLike {
  pos: THREE.Vector3; yaw: number;
  startPose(anim: string, o?: { x?: number; z?: number; y?: number; yaw?: number; duration?: number; align?: number }): void;
  gesture?(anim: string, seconds: number): void;
  state?: string; frozen?: boolean; busy?: boolean;
}
interface InteractLike {
  providers: ((player: never, time: number) => VillaOffer | null | undefined | false)[];
  overlays: ((offer: (text: string, fn: () => void) => void, hint: (text: string) => void) => void)[];
}

/** All villas: loading, lamps by time of day, doors, seats, camera clipping, and the sky reflected in their glass. */
export class Villas {
  readonly group = new THREE.Group();
  readonly villas: Villa[] = [];
  private lib: MaterialLibrary | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envScene: THREE.Scene | null = null;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private envHour = -99;
  private tmp = new THREE.Vector3();
  /** Called with a sound name when something is used (door, switch). */
  onSound: (name: string) => void = () => {};

  constructor(private world: World | null, private tex: VillaTextures, private renderer: THREE.WebGLRenderer | null, private sites: VillaSite[] = VILLAS) {
    void this.init();
  }

  private async init(): Promise<void> {
    try {
      this.lib = await MaterialLibrary.load();
      for (const s of this.sites) {
        const v = new Villa(s, this.lib, this.world, this.tex);
        this.villas.push(v);
        this.group.add(v.group);
        void v.loadBase().catch((e) => console.warn('villa', s.id, e));
      }
    } catch (e) { console.warn('villas', e); }
  }

  /** Offer doors, seats, switches and televisions through the game's interaction prompt. */
  attach(interact: InteractLike, p: PlayerLike): void {
    interact.providers.push(() => this.provider(p));
    // the remote also works from the sofa
    interact.overlays.push((offer, hint) => {
      if (p.state !== 'pose') return;
      const o = this.provider(p);
      if (!o) return;
      offer(o.text, o.act);
      if (o.hint) hint(o.hint);
    });
  }

  update(dt: number, player: THREE.Vector3, hour: number, time = 0): void {
    let near = false;
    for (const v of this.villas) {
      v.update(dt, player, hour, time);
      if (v.ready && Math.hypot(player.x - v.site.x, player.z - v.site.z) < 300) near = true;
    }
    if (near && this.renderer && this.lib && Math.abs(hour - this.envHour) > 0.2) { this.envHour = hour; this.refreshEnv(); }
  }

  /** A small blurred picture of the current sky, for reflections. */
  private refreshEnv(): void {
    if (!this.pmrem) {
      this.pmrem = new THREE.PMREMGenerator(this.renderer!);
      this.envScene = new THREE.Scene();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { uSkyZenith: G.uSkyZenith, uSkyHorizon: G.uSkyHorizon, uSunDir: G.uSunDir, uSunColor: G.uSunColor, uAmbient: G.uAmbient },
        vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbient; varying vec3 vD;
          void main() {
            vec3 d = normalize(vD);
            vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(clamp(d.y, 0.0, 1.0), 0.6));
            vec3 ground = vec3(0.16, 0.2, 0.1) * (uAmbient * 0.5 + uSunColor * 0.25 * max(uSunDir.y, 0.0));
            vec3 c = mix(ground, sky, smoothstep(-0.06, 0.04, d.y));
            c += uSunColor * pow(max(dot(d, uSunDir), 0.0), 60.0) * 0.6;
            gl_FragColor = vec4(c, 1.0);
          }`,
      }));
      this.envScene.add(dome);
    }
    const old = this.envTarget;
    this.envTarget = this.pmrem.fromScene(this.envScene!, 0.02, 1, 100);
    this.lib!.setEnvironment(this.envTarget.texture);
    old?.dispose();
  }

  /** Shortest free length of the camera boom among all villas near it. */
  clipCamera(origin: THREE.Vector3, dir: THREE.Vector3, max: number): number {
    let best = max;
    for (const v of this.villas) {
      if (Math.abs(origin.x - v.site.x) > 70 || Math.abs(origin.z - v.site.z) > 70) continue;
      best = v.clipRay(origin, dir, best);
    }
    return best;
  }

  /** Villa the point is in (on its floors or terrace), if any. */
  at(pos: THREE.Vector3): Villa | null {
    for (const v of this.villas) {
      if (Math.abs(pos.x - v.site.x) > 60 || Math.abs(pos.z - v.site.z) > 60) continue;
      const l = v.local(pos, this.tmp);
      for (const r of v.site.bare) if (l.x > r[0] && l.x < r[2] && l.z > r[1] && l.z < r[3] && l.y > -1) return v;
    }
    return null;
  }

  zoneName(pos: THREE.Vector3): string | null { return this.at(pos)?.site.name ?? null; }

  /** Interaction provider: doors, seats and beds, light switches. */
  readonly provider = (player: PlayerLike): VillaOffer | null => {
    for (const v of this.villas) {
      if (!v.ready || !v.data) continue;
      if (Math.abs(player.pos.x - v.site.x) > 45 || Math.abs(player.pos.z - v.site.z) > 45) continue;
      const l = v.local(player.pos, this.tmp), rot = v.site.rot * Math.PI / 2, fy = v.group.position.y;
      let best: VillaOffer | null = null, bestD = 1e9;
      const consider = (d: number, o: VillaOffer) => { if (d < bestD) { bestD = d; best = o; } };
      const seated = player.state === 'pose';
      for (const d of seated ? [] : v.doors) {
        const dy = l.y - d.data.y;
        if (dy < -0.6 || dy > 1.6) continue;
        const dist = Math.hypot(l.x - d.data.at[0], l.z - d.data.at[1]);
        if (dist < Math.max(1.4, d.data.w * 0.5 + 0.7)) consider(dist, this.doorOffer(v, d));
      }
      for (const s of seated ? [] : v.data.seats) {
        const dy = l.y - s.p[1];
        if (dy < -1.0 || dy > 0.8) continue;
        const dist = Math.hypot(l.x - s.p[0], l.z - s.p[2]);
        // a bed is reached from its edge, more than a metre from the pillow
        if (dist < (s.k === 'lie' ? 1.9 : s.k === 'lounge' ? 1.5 : 1.25)) consider(dist - 0.2, this.seatOffer(player, v, s, rot, fy));
      }
      for (const s of seated ? [] : v.data.switches ?? []) {
        if (Math.abs(l.y - s.p[1] + 1.2) > 1.2) continue;
        const dist = Math.hypot(l.x - s.p[0], l.z - s.p[2]);
        if (dist < 1.1) {
          const on = v.light.uniforms.uLampOn.value > 0.3;
          consider(dist - 0.3, { text: on ? '关灯' : '开灯', act: () => { v.lampsWanted = !on; this.onSound('switch'); } });
        }
      }
      for (const sc of v.screens) {          // the remote works from anywhere in the room, sitting or standing
        if (Math.abs(l.y + 1.3 - sc.at.y) > 1.6) continue;
        const dist = Math.hypot(l.x - sc.at.x, l.z - sc.at.z);
        if (dist < 7.5) consider(dist + 3, this.tvOffer(v, sc));
      }
      if (best) return best;
    }
    return null;
  };

  private tvOffer(v: Villa, sc: Screen): VillaOffer {
    const last = v.tvChannel >= TV_CHANNELS.length;
    const text = !sc.on ? '打开电视' : last ? '关掉电视' : `换台（${v.tvChannel}/${TV_CHANNELS.length}）`;
    return { text, act: () => { v.pressTv(sc); this.onSound('tv'); }, hint: sc.on ? `正在播放：${TV_CREDITS[v.tvChannel - 1]}` : undefined };
  }

  private doorOffer(v: Villa, d: Door): VillaOffer {
    const slide = d.data.type === 'slide';
    const text = d.open ? (slide ? `拉上${d.data.label}` : `关上${d.data.label}`) : (slide ? `推开${d.data.label}` : `打开${d.data.label}`);
    return { text, act: () => { v.toggleDoor(d); this.onSound(slide ? 'slide' : 'door'); } };
  }

  private seatOffer(player: PlayerLike, v: Villa, s: SeatData, rot: number, fy: number): VillaOffer {
    const c = Math.cos(rot), n = Math.sin(rot);
    const x = v.site.x + s.p[0] * c + s.p[2] * n, z = v.site.z - s.p[0] * n + s.p[2] * c, y = fy + s.p[1];
    const yaw = s.r + rot + (s.k === 'lie' ? Math.PI : 0);          // lying down, the head goes where a sitter's back would be
    const anim = s.k === 'lie' ? 'lie' : s.k === 'lounge' ? 'lounge' : 'chair';
    const text = s.label ?? (s.k === 'lie' ? '躺到床上' : s.k === 'lounge' ? '躺到躺椅上' : '坐下');
    return { text, act: () => player.startPose(anim, { x, z, y, yaw }) };
  }
}
