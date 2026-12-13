import * as THREE from 'three';
import { AudioSystem } from '../audio';
import type { GameAssets } from '../core/Assets';
import { Input } from '../core/Input';
import { CameraRig } from '../player/CameraRig';
import { Player } from '../player/Player';
import { G } from '../render/globals';
import { Post } from '../render/Post';
import { Hud } from '../ui/Hud';
import { Grass } from '../world/Grass';
import { Ocean } from '../world/Ocean';
import { Props } from '../world/Props';
import { Sky } from '../world/Sky';
import { Terrain } from '../world/Terrain';
import { Vegetation } from '../world/Vegetation';
import { Waterworks } from '../world/Waterworks';
import { World } from '../world/World';

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly world: World;
  readonly sky: Sky;
  readonly terrain: Terrain;
  readonly ocean: Ocean;
  readonly vegetation: Vegetation;
  readonly grass: Grass;
  private detail = 1;
  readonly water: Waterworks;
  readonly props: Props;
  readonly player: Player;
  readonly rig: CameraRig;
  readonly input: Input;
  readonly hud: Hud;
  readonly post: Post;
  readonly audio: AudioSystem;
  running = false;
  /** free camera override for screenshots: [x, y, z, targetX, targetY, targetZ] */
  debugCam: number[] | null = null;
  time = 0;
  frame = 0;
  private last = 0;
  private pixelRatio = 1;
  private perfAcc = 0; private perfFrames = 0;
  private maxPixelRatio: number;

  constructor(readonly canvas: HTMLCanvasElement, assets: GameAssets, private params: URLSearchParams) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.maxPixelRatio = Math.min(window.devicePixelRatio || 1, Number(params.get('dpr')) || 1.5);
    this.pixelRatio = this.maxPixelRatio;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.2, 9000);
    this.world = new World(assets);
    G.uHeightTex.value = this.world.heightTex;
    G.uSplatTex.value = this.world.splatTex;
    G.uAuxTex.value = this.world.auxTex;
    G.uNoiseTex.value = assets.tex.noise;
    G.uWorldSize.value = this.world.size;
    G.uHeightN.value = this.world.n;

    this.sky = new Sky(this.scene, assets.tex.noise);
    this.terrain = new Terrain(this.world, assets);
    this.ocean = new Ocean(assets);
    this.vegetation = new Vegetation(this.world, assets);
    this.grass = new Grass();
    this.water = new Waterworks(this.world, assets);
    this.props = new Props(this.world, assets);
    this.scene.add(this.terrain.group, this.ocean.mesh, this.vegetation.group, this.grass.mesh, this.water.group, this.props.group);

    this.player = new Player(this.world);
    const sp = this.world.meta.landmarks.spawn;
    this.player.teleport(sp.x, sp.z);
    this.scene.add(this.player.character.root);

    this.rig = new CameraRig(this.camera, this.world);
    this.input = new Input(canvas);
    this.hud = new Hud(assets);
    this.post = new Post(this.renderer, this.scene, this.camera);
    this.audio = new AudioSystem(this.world, assets);

    // optional URL overrides (used for screenshots and debugging)
    if (params.has('t')) this.sky.time = Number(params.get('t'));
    if (params.has('pos')) { const [x, z] = params.get('pos')!.split(',').map(Number); this.player.teleport(x, z); }
    if (params.has('yaw')) this.rig.yaw = Number(params.get('yaw'));
    if (params.has('pitch')) this.rig.pitch = Number(params.get('pitch'));
    if (params.has('dist')) this.rig.dist = Number(params.get('dist'));
    if (params.has('freeze')) this.sky.timeScale = 0;
    if (params.has('nohud')) this.hud.setVisible(false);
    if (params.has('face')) this.player.yaw = Number(params.get('face'));
    if (params.has('cam')) this.debugCam = params.get('cam')!.split(',').map(Number);

    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    this.post.setSize(w, h, this.pixelRatio);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.step(dt, true);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** Advance and render one frame. Exposed so tests can step deterministically. */
  step(dt: number, adaptive = false): void {
    this.time += dt;
    this.frame++;
    const input = this.input;
    if (input.hit('KeyH')) this.hud.toggleHelp();
    if (input.hit('KeyM')) this.hud.toggleMap();
    if (input.hit('F3')) this.hud.showFps = !this.hud.showFps;
    if (input.hit('KeyT')) this.sky.timeScale = this.sky.timeScale === 1 ? 60 : 1;

    this.player.update(dt, input, this.rig.yaw, this.time);
    const diving = this.player.state === 'swim' && this.player.dive > 0.5;
    const eye = this.player.state === 'swim' ? 1.05 : 1.3;
    this.rig.update(dt, input, this.player.pos, eye, diving, this.time);
    if (this.debugCam) { const d = this.debugCam; this.camera.position.set(d[0], d[1], d[2]); this.camera.lookAt(d[3], d[4], d[5]); }
    const cam = this.camera.position;

    G.uTime.value = this.time;
    G.uCamPos.value.copy(cam);
    G.uUnderwater.value = cam.y < this.world.waterAt(cam.x, cam.z, this.time) - 0.02 ? 1 : 0;
    G.uWind.value.y = 0.3 + 0.1 * Math.sin(this.time * 0.07);

    this.sky.update(dt, this.player.pos);
    this.terrain.update(cam);
    this.ocean.update(cam);
    this.vegetation.update(cam);
    this.water.update(dt, this.renderer.domElement.height);
    this.props.update(this.time);

    const p = this.player.pos;
    this.hud.update(dt, {
      clock: this.sky.clock, hour: this.sky.time, zone: this.world.meta.zoneNames[this.world.zoneAt(p.x, p.z)], x: p.x, z: p.z,
      yaw: this.player.yaw, camYaw: this.rig.yaw, swimming: this.player.state === 'swim', diving, fast: this.sky.timeScale > 1,
    });
    this.audio.update(dt, {
      pos: p, vel: this.player.vel, state: this.player.state, speed: this.player.speed, dive: this.player.dive,
      stridePhase: (this.player.character as unknown as { phase?: number }).phase,
      camera: this.camera, hour: this.sky.time, time: this.time, underwater: G.uUnderwater.value,
    });
    input.endFrame();
    this.post.render(dt);

    if (adaptive) this.adapt(dt);
  }

  /** Keep the frame rate up by trading resolution. */
  private adapt(dt: number): void {
    this.perfAcc += dt; this.perfFrames++;
    if (this.perfAcc < 2.5) return;
    const fps = this.perfFrames / this.perfAcc;
    this.perfAcc = 0; this.perfFrames = 0;
    // slow machines: first drop resolution, then thin the grass and pull in the plants; recover in reverse
    let pr = this.pixelRatio, detail = this.detail;
    if (fps < 38) {
      if (pr > 0.7) pr = Math.max(0.7, pr - 0.15);
      else if (detail > 0.4) detail = Math.max(0.4, detail - 0.2);
    } else if (fps > 57) {
      if (detail < 1) detail = Math.min(1, detail + 0.2);
      else if (pr < this.maxPixelRatio) pr = Math.min(this.maxPixelRatio, pr + 0.1);
    }
    if (detail !== this.detail) {
      this.detail = detail;
      this.grass.setDensity(detail);
      this.vegetation.drawDistanceScale = 0.55 + 0.45 * detail;
    }
    if (pr !== this.pixelRatio) { this.pixelRatio = pr; this.resize(); }
  }
}
