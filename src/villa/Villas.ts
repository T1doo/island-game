import type { Hold } from '../player/Touch';
import * as THREE from 'three';
import { G } from '../render/globals';
import type { World } from '../world/World';
import { MaterialLibrary } from './materials';
import { VILLAS, type VillaSite, toWorld } from './sites';
import { stationById } from '../game/tv/stations';
import { LOADED, Villa, type Door, type Screen, type SeatData, type VillaTextures } from './Villa';

/** What an interaction provider hands back (same shape as Offer in game/Interact.ts). */
export interface VillaOffer { text: string; act: () => void; hint?: string; at?: Hold | null; knob?: boolean }
interface PlayerLike {
  pos: THREE.Vector3; yaw: number;
  startPose(anim: string, o?: { x?: number; z?: number; y?: number; yaw?: number; duration?: number; align?: number }): void;
  gesture?(anim: string, seconds: number): void;
  state?: string; frozen?: boolean; busy?: boolean;
  vel?: THREE.Vector3; dive?: number;
  character?: { height: number };
}
interface InteractLike {
  providers: ((player: never, time: number) => VillaOffer | null | undefined | false)[];
  overlays: ((offer: (text: string, fn: () => void) => void, hint: (text: string) => void) => void)[];
}

const RESTS: Record<string, string> = { 泡花瓣浴: '泡着花瓣浴 · 按移动键起身', 泡热水池: '泡在热水里看海 · 按移动键起身', 坐下蒸桑拿: '蒸桑拿中 · 按移动键起身', 躺下看星星: '躺着看天 · 按移动键起身' };

/** How far from the picture the television's remote works, metres: a console stands under most sets, so people stop 0.8 to 1.2 m away. */
const TV_REACH = 1.5;

/** All villas: loading, lamps by time of day, doors, seats, camera clipping, and the sky reflected in their glass. */
/** In the lounge pose the hips are 0.42 m above the origin and the underside of the body about 0.13 below them. */
const LOUNGE_DROP = 0.29;

export class Villas {
  readonly group = new THREE.Group();
  readonly villas: Villa[] = [];
  private lib: MaterialLibrary | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envScene: THREE.Scene | null = null;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private envHour = -99;
  private envSky = [0, 0, 0, 0, 0, 0];
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private tint = new THREE.Color();
  /**
   * The villas' lamps are baked into their walls and furniture, which leaves the player, pets and anything carried in
   * the dark at night. This one light stands in for the lamps around the player: it hangs between the player and the
   * camera and is as bright and as warm as the baked lamp light where the player is. It never leaves the scene (a
   * light that comes and goes makes every shader recompile); away from lit rooms its intensity is 0.
   */
  readonly fill = new THREE.PointLight(0xffd9a8, 0, 6.5, 1.6);
  /** Game.warm: gets a model loaded during play ready to be shown without a stall. */
  warmer: ((obj: THREE.Object3D, more?: THREE.Texture[]) => Promise<void>) | null = null;
  /** By site id: called once when that building is loaded, to put the game's own moving parts into it. */
  readonly dress = new Map<string, (v: Villa) => Promise<void>>();
  /** The same for things that any building may have (the games of game/parlour). */
  readonly dressers: ((v: Villa) => Promise<void>)[] = [];
  /** Seats, by what they say, that another part of the game looks after (the bathtubs: src/game/bath). */
  readonly elsewhere = new Set<string>();
  /** Things of the game that stand in a room (an instrument beside a couch): what there is within reach, and how far away. The nearest thing wins. */
  beside: ((player: PlayerLike) => { d: number; offer: VillaOffer } | null) | null = null;
  /** Called with a sound name when something is used (door, switch). */
  onSound: (name: string) => void = () => {};
  /** Called when the player picks up a set's remote: the game opens the list of stations (src/game/tv). */
  onTv: (v: Villa, sc: Screen) => void = () => {};
  /** the player lies down in a bed */
  onBed: () => void = () => {};
  /** Lamp light on the player in rooms that are no villa's (the ship below deck): its strength, its colour into `out`. */
  outsideLamp: (at: THREE.Vector3, out: THREE.Color) => number = () => 0;

  /** While the loading screen is up only the houses in sight are loaded (see `warm`); the others wait until the opening flight is over. */
  hold = false;
  private started: Promise<void>;

  constructor(private world: World | null, private tex: VillaTextures, private renderer: THREE.WebGLRenderer | null, private sites: VillaSite[] = VILLAS) {
    this.group.add(this.fill);
    this.started = this.init();
  }

  /** Lamp light at a place in one of the buildings (world space), for people who are lit through their materials: colour times strength into `out`. */
  lampLight(id: string, at: THREE.Vector3, out: THREE.Color): THREE.Color {
    const v = this.villas.find((x) => x.site.id === id);
    if (!v?.ready) return out.setRGB(0, 0, 0);
    const l = v.local(at, this.tmp);
    l.y += 1.1;
    return out.multiplyScalar(v.lampAt(l, out) * v.light.uniforms.uLampOn.value * (v.site.fill ?? 1));
  }

  /** Where furniture of this name stands in a building (world space), or null until its data are there. */
  items(id: string, name: string): { at: THREE.Vector3; yaw: number }[] | null {
    const v = this.villas.find((x) => x.site.id === id);
    if (!v?.data || !v.group.parent) return null;
    return v.data.items.filter((i) => i.n === name).map((i) => { const [x, z] = toWorld(v.site, i.p[0], i.p[2]); return { at: new THREE.Vector3(x, v.group.position.y + i.p[1], z), yaw: i.r + v.site.rot * Math.PI / 2 }; });
  }

  /** Who works in a building and where they stand (world space, yaw as for people), or null until its data are there. */
  staff(id: string): { role: string; at: THREE.Vector3; yaw: number; path?: THREE.Vector3[]; seat?: number }[] | null {
    const v = this.villas.find((x) => x.site.id === id);
    if (!v?.data || !v.group.parent) return null;
    const base = v.group.position.y, at = (x: number, y: number, z: number) => { const [wx, wz] = toWorld(v.site, x, z); return new THREE.Vector3(wx, base + y, wz); };
    return (v.data.staff ?? []).map((s) => ({ role: s.role, at: at(s.at[0], s.at[1], s.at[2]), yaw: s.r + v.site.rot * Math.PI / 2, path: s.path?.map(([x, z]) => at(x, s.at[1], z)), seat: s.seat === undefined ? undefined : base + s.seat }));
  }

  /**
   * Loads every house near enough to `pos` to be loaded at once in play, and in any case the nearest, so that the game's
   * warm-up pass behind the loading screen puts them on the graphics card and none of them stops the first seconds of play.
   * The others load when the player comes near. Gives up after `ms`.
   */
  async warm(pos: THREE.Vector3, ms = 25000): Promise<void> {
    const load = (async () => {
      await this.started;
      const far = (v: Villa) => Math.hypot(pos.x - v.site.x, pos.z - v.site.z), near = [...this.villas].sort((a, b) => far(a) - far(b));
      await Promise.all(near.filter((v, i) => !i || far(v) < LOADED).map((v) => v.loadFull().catch((e) => console.warn('villa', v.site.id, e))));
    })().catch((e) => console.warn('villa warm-up', e));
    await Promise.race([load, new Promise((r) => setTimeout(r, ms))]);
  }

  private async init(): Promise<void> {
    try {
      this.lib = await MaterialLibrary.load();
      for (const s of this.sites) {
        const v = new Villa(s, this.lib, this.world, this.tex);
        this.villas.push(v);
        this.group.add(v.group);
        v.warmer = (o, more) => this.warmer ? this.warmer(o, more) : Promise.resolve();
        v.dress = async (self) => { await this.dress.get(s.id)?.(self); for (const add of this.dressers) await add(self).catch((e) => console.warn('villa', s.id, e)); };
        v.baseJob = v.loadBase().catch((e) => console.warn('villa', s.id, e));
      }
    } catch (e) { console.warn('villas', e); }
  }

  /** Offer doors, seats, switches and televisions through the game's interaction prompt. */
  attach(interact: InteractLike, p: PlayerLike): void {
    interact.providers.push(() => this.provider(p));
    // the remote also works from the sofa
    interact.overlays.push((offer, hint) => {
      if (p.state === 'swim') {          // in a pool: the way out, from anywhere along the edge
        const out = this.poolExit(p);
        if (out) offer(out.text, out.act);
        return;
      }
      if (p.state !== 'pose') return;
      const o = this.provider(p);
      if (!o) return;
      offer(o.text, o.act);
      if (o.hint) hint(o.hint);
    });
  }

  /** `loose`: the player is on their feet, and a door may nudge them aside. */
  update(dt: number, player: THREE.Vector3, hour: number, time = 0, camera?: THREE.Vector3, loose = true): void {
    let near = false, lamp = 0;
    for (const v of this.villas) {
      v.hold = this.hold || this.villas.some((o) => o !== v && o.loading);      // one after the other
      v.update(dt, player, hour, time, loose, camera);
      const d = Math.hypot(player.x - v.site.x, player.z - v.site.z);
      if (v.ready && d < v.shown) near = true;
      if (v.ready && d < 60 && lamp === 0) {
        const l = v.local(player, this.tmp);
        l.y += 1.1;
        lamp = Math.min(2.2, v.lampAt(l, this.tint)) * v.light.uniforms.uLampOn.value * (v.site.fill ?? 1);
      }
    }
    if (lamp === 0) lamp = this.outsideLamp(player, this.tint);
    // lamp light on the player: see `fill`. By day the sun and sky already light the player through the roof.
    const night = hour < 6.2 || hour > 17.9, f = this.fill;
    // it levels off: right under the lamps a white shirt would burn out
    const want = night ? 4 * lamp / (lamp + 0.5) : lamp * 1.6;
    f.intensity += (want - f.intensity) * (1 - Math.exp(-dt * 6));
    if (f.intensity < 0.01) f.intensity = 0;
    if (lamp > 0) f.color.lerp(this.tint, 1 - Math.exp(-dt * 6));
    const side = this.tmp2.set(camera ? camera.x - player.x : 0, 0, camera ? camera.z - player.z : 0);
    const sl = side.length();
    if (sl > 0.01) side.multiplyScalar(Math.min(1.2, sl * 0.6) / sl);
    f.position.set(player.x + side.x, player.y + 1.95, player.z + side.z);
    // the reflected sky is drawn again only when its colours have moved noticeably (it costs a frame's worth of work)
    if (near && this.renderer && this.lib) {
      const z = G.uSkyZenith.value as THREE.Color, hz = G.uSkyHorizon.value as THREE.Color, s = this.envSky;
      const moved = Math.abs(z.r - s[0]) + Math.abs(z.g - s[1]) + Math.abs(z.b - s[2]) + Math.abs(hz.r - s[3]) + Math.abs(hz.g - s[4]) + Math.abs(hz.b - s[5]);
      if (this.envHour < -90 || moved > 0.12 || Math.abs(hour - this.envHour) > 2.5) {
        this.envHour = hour; s[0] = z.r; s[1] = z.g; s[2] = z.b; s[3] = hz.r; s[4] = hz.g; s[5] = hz.b;
        this.refreshEnv();
      }
    }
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
      for (const r of v.site.air ?? []) if (l.x > r[0] && l.x < r[2] && l.z > r[1] && l.z < r[3] && l.y > r[4] - 1) return v;
    }
    return null;
  }

  zoneName(pos: THREE.Vector3): string | null { return this.at(pos)?.site.name ?? null; }

  /** Like `zoneName`, but also out of doors in a village: its square and gardens are part of it. */
  placeName(pos: THREE.Vector3): string | null {
    const v = this.villas.find(({ site: s }) => { if (!s.ground) return false; const [x0, z0, x1, z1] = s.flat; return pos.x - s.x > x0 && pos.x - s.x < x1 && pos.z - s.z > z0 && pos.z - s.z < z1; });
    return v?.site.name ?? this.zoneName(pos);
  }

  /** Interaction provider: doors, seats and beds, light switches. */
  readonly provider = (player: PlayerLike): VillaOffer | null => {
    for (const v of this.villas) {
      if (!v.ready || !v.data) continue;
      if (Math.abs(player.pos.x - v.site.x) > 45 || Math.abs(player.pos.z - v.site.z) > 45) continue;
      const l = v.local(player.pos, this.tmp), rot = v.site.rot * Math.PI / 2, fy = v.group.position.y;
      let best: VillaOffer | null = null, bestD = 1e9;
      const consider = (d: number, o: VillaOffer) => { if (d < bestD) { bestD = d; best = o; } };
      const seated = player.state === 'pose';
      const fx = Math.sin(player.yaw - rot), fz = Math.cos(player.yaw - rot);          // the way the player faces
      const inside = v.indoors(l), eye = this.tmp2.set(l.x, l.y + 1.45, l.z);
      for (const d of seated ? [] : v.doors) {
        const dy = l.y - d.data.y;
        if (dy < -0.6 || dy > 1.6) continue;
        const dist = Math.hypot(l.x - d.data.at[0], l.z - d.data.at[1]);
        if (dist >= Math.max(1.4, d.data.w * 0.5 + 0.7)) continue;
        // walking up to a door means the door, even when a chair stands closer
        const ahead = (d.data.at[0] - l.x) * fx + (d.data.at[1] - l.z) * fz > dist * 0.6;
        consider(ahead ? dist - 0.9 : dist, this.doorOffer(v, d, player));
      }
      for (const s of seated ? [] : v.data.seats) {
        if (s.label && this.elsewhere.has(s.label)) continue;
        const dy = l.y - s.p[1];
        if (dy < -1.0 || dy > 0.8) continue;
        const dist = Math.hypot(l.x - s.p[0], l.z - s.p[2]);
        // a bed is reached from its edge, more than a metre from the pillow
        if (dist < (s.k === 'lie' ? 1.9 : s.k === 'lounge' ? 1.5 : 1.25)) consider(dist - 0.2, this.seatOffer(player, v, s, rot, fy));
      }
      for (const s of seated ? [] : v.data.switches ?? []) {          // a door right beside the switch goes first
        if (Math.abs(l.y - s.p[1] + 1.2) > 1.2) continue;
        const dist = Math.hypot(l.x - s.p[0], l.z - s.p[2]);
        if (dist < 1.1) {
          const on = v.light.uniforms.uLampOn.value > 0.3;
          consider(dist + 0.15, { text: on ? '关灯' : '开灯', at: v.group.localToWorld(new THREE.Vector3(s.p[0], s.p[1], s.p[2])), act: () => { v.lampsWanted = !on; this.onSound('switch'); } });
        }
      }
      const near = seated ? null : this.beside?.(player);
      if (near) consider(near.d, near.offer);
      for (const sc of inside && !seated ? v.screens : []) {          // only right up at the set and facing it
        const dy = sc.at.y - l.y;          // a set hangs 1.2 to 2.35 m above the floor of its room
        if (dy < 0.7 || dy > 2.4) continue;
        const dx = l.x - sc.at.x, dz = l.z - sc.at.z, out = dx * sc.n.x + dz * sc.n.z, along = Math.abs(dx * sc.n.z - dz * sc.n.x);
        if (out < 0.1 || out > TV_REACH || along > sc.w / 2 + 0.2 || fx * sc.n.x + fz * sc.n.z > -0.4) continue;
        // Everything else in reach goes first: a seat, a door, a switch. Only nose to nose with the set, looking straight
        // at it, does it beat a seat: a few stand beside a chair or a bed, which would otherwise always win.
        const nose = out < 1.05 && along < sc.w / 2 && fx * sc.n.x + fz * sc.n.z < -0.8;
        if (v.sees(eye, sc.at)) consider(nose ? -0.3 : 100 + out, this.tvOffer(v, sc));
      }
      if (best) return best;
    }
    return null;
  };

  /** Out of the pool: offered to a swimmer within arm's reach of an edge that has a deck beside it. */
  private poolExit(player: PlayerLike): VillaOffer | null {
    for (const v of this.villas) {
      if (!v.ready || Math.abs(player.pos.x - v.site.x) > 45 || Math.abs(player.pos.z - v.site.z) > 45) continue;
      const l = v.local(player.pos, this.tmp), e = this.tmp2;
      if (!v.poolExit(l, 1.25, e)) continue;
      const rot = v.site.rot * Math.PI / 2, c = Math.cos(rot), n = Math.sin(rot);
      const x = v.site.x + e.x * c + e.z * n, z = v.site.z - e.x * n + e.z * c, y = v.group.position.y + e.y;
      return {
        text: '上岸', act: () => {
          player.yaw = Math.atan2(x - player.pos.x, z - player.pos.z);
          player.pos.set(x, y, z);
          player.vel?.set(0, 0, 0);
          player.state = 'ground'; player.dive = 0;
          this.onSound('splash');
        },
      };
    }
    return null;
  }

  /** The station that is playing on this set right now, not just named on its card. */
  tvLive: (sc: Screen) => boolean = () => false;

  private tvOffer(v: Villa, sc: Screen): VillaOffer {
    const st = stationById(sc.station);
    const text = !sc.on ? '打开电视' : sc.film ? '换台或关电视' : this.tvLive(sc) ? '坐近看或换台' : '继续看或换台';
    // the films are CC BY, which asks for the credit where they are shown
    const hint = !sc.on || !st ? undefined : sc.film ? `正在播放：${st.credit}` : this.tvLive(sc) ? `正在直播：${st.name}` : `${st.name} · 直播，按 E 坐近了接着看`;
    return { text, at: null, act: () => { this.onSound('tv'); this.onTv(v, sc); }, hint };
  }

  /** What one can do at a shut door before opening it: to knock (game/village). */
  knock: (v: Villa, d: Door, player: PlayerLike) => VillaOffer | null = () => null;
  private doorOffer(v: Villa, d: Door, player: PlayerLike): VillaOffer {
    const first = d.open ? null : this.knock(v, d, player);
    if (first) return first;
    const slide = d.data.type === 'slide';
    // the two leaves of a double door go together
    const twins = slide ? [] : v.doors.filter((o) => o !== d && o.data.type === 'swing' && o.data.label === d.data.label && o.data.y === d.data.y && Math.hypot(o.data.at[0] - d.data.at[0], o.data.at[1] - d.data.at[1]) < 1.8);
    const text = d.open ? (slide ? `拉上${d.data.label}` : `关上${d.data.label}`) : (slide ? `推开${d.data.label}` : `打开${d.data.label}`);
    return { text, at: d.leaf && d.leaf.handle(player.pos, v.group.position.y + d.data.y + 1.03, slide), knob: true, act: () => { v.toggleDoor(d, player.pos); for (const o of twins) if (o.open !== d.open) v.toggleDoor(o, player.pos); this.onSound(slide ? 'slide' : d.open ? 'door' : 'shut'); } };
  }

  private seatOffer(player: PlayerLike, v: Villa, s: SeatData, rot: number, fy: number): VillaOffer {
    const c = Math.cos(rot), n = Math.sin(rot);
    // the poses are made for a body 1.7 m tall and grow with it
    const h = player.character?.height ?? 1.7, k = h / 1.7;
    let lx = s.p[0], ly = s.p[1], lz = s.p[2];
    if (s.k === 'chair') {
      // `p` is the front edge of the seat. The pose's origin is at the feet, with the knees above it and the hips a
      // third of a metre behind: feet just in front of the edge, so the shins hang down outside the cushion however
      // deep the seat is; thighs on the seat, but the feet never below the floor
      lx += Math.sin(s.r) * 0.075 * k; lz += Math.cos(s.r) * 0.075 * k;
      ly = Math.max(s.p[1] - 0.285 * h, (s.f ?? -1e9) - 0.025);
    } else if (s.k === 'lounge') ly = s.p[1] - LOUNGE_DROP * k;          // `p` is where the hips rest on the surface
    const x = v.site.x + lx * c + lz * n, z = v.site.z - lx * n + lz * c, y = fy + ly;
    const yaw = s.r + rot + (s.k === 'lie' ? Math.PI : 0);          // lying down, the head goes where a sitter's back would be
    const anim = s.k === 'lie' ? 'lie' : s.k === 'lounge' ? 'lounge' : s.k === 'cushion' ? 'e_meditate' : 'chair';
    const text = s.label ?? (s.k === 'lie' ? '躺到床上' : s.k === 'lounge' ? '躺到躺椅上' : '坐下');
    return { text, act: () => { player.startPose(anim, { x, z, y, yaw }); if (text === '躺到床上') this.onBed(); this.rest = { x, z, hint: RESTS[text] ?? null }; } };
  }

  private rest: { x: number; z: number; hint: string | null } | null = null;
  /** What the hint line says in a seat that is more than a seat (the bathtub, the sauna). */
  hint(p: { x: number; z: number }): string | null {
    const r = this.rest;
    return r && Math.hypot(p.x - r.x, p.z - r.z) < 0.6 ? r.hint : null;
  }
}
