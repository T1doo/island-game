import * as THREE from 'three';
import { GLSL_COMMON, allUniforms } from '../../render/globals';
import { blowhole, columns } from '../../world/basalt';
import { mulberry, smooth, type PlayCtx, type Toy } from './kit';

/** Seconds of one round: breathing, the warning, the jet, the drizzle afterwards. */
const ROUND = 15, WARN = 3, JET = 3.6;
/** Water thrown up falls a little slower than a person: it is held up by what follows. `RISE` carries it to about ten metres. */
const FALL = 13, RISE = 16;
/** Within this of the middle the jet lifts, and what its rider weighs (the pull the player's own step adds every frame). */
const REACH = 1.05, PULL = 22;
const SEEN = 260;

/** How fast the water leaves the hole, `e` seconds after it began: at once with full force, then dying down slowly. */
const force = (e: number): number => RISE * (0.55 + 0.45 * smooth(0, 0.35, e)) * (1 - 0.8 * smooth(1.5, JET, e)) * (1 + 0.05 * Math.sin(e * 7));
/** How high the jet stands above the hole `t` seconds after it began. */
function crest(t: number): number {
  let top = 0;
  for (let i = 0; i <= 36; i++) { const e = JET * i / 36, a = t - e; if (a > 0) top = Math.max(top, force(e) * a - FALL * a * a / 2); }
  return top;
}

/**
 * The hole in the pavement where the swell is caught below the columns: it breathes, growls, and then throws the sea ten
 * metres into the air. Whoever stands on it goes up on top of the water, can lean over to the stack beside it, and is set
 * down softly when the jet sinks. The same water, in the same draw call, bursts over the outermost columns with the surf.
 */
export class Blowhole implements Toy {
  private mesh: THREE.Mesh; private mat: THREE.ShaderMaterial;
  private t = 4; private riding = false; private high = 0;

  constructor(private ctx: PlayCtx, phone: boolean) {
    const rnd = mulberry(90), n = phone ? 0.55 : 1, data: number[] = [], more: number[] = [], base: number[] = [];
    // kind 0: the body of the jet, 1: single drops, 2: mist of the jet, 3: breath of the hole, 4: surf at the outer columns
    const add = (count: number, kind: number, x: number, y: number, z: number, own = 0) => {
      for (let i = 0; i < Math.ceil(count * n); i++) { data.push(rnd(), rnd(), rnd(), rnd()); more.push(kind, own); base.push(x, y, z); }
    };
    const H = blowhole, y = H.y - 0.5;
    add(26, 3, H.x, H.y - 0.3, H.z);
    add(60, 2, H.x, y, H.z); add(420, 0, H.x, y, H.z); add(420, 1, H.x, y, H.z);
    // the columns that meet the sea first
    const edge = columns.filter((c) => c.stack || (c.pool < 0 && c.y > 0.15 && c.y < 1.6 && c.x < H.x && c.beside.some((k) => k < 0 || columns[k].y < -0.7))).sort((a, b) => a.x - b.x), spots: { x: number; z: number }[] = [];
    for (const c of edge) {
      if (spots.length >= 9) break;
      if (c.stack && !c.beside.some((k) => k < 0 || columns[k].y < 0)) continue;
      if (spots.every((s) => Math.hypot(s.x - c.x, s.z - c.z) > 7)) { spots.push(c); add(44, 4, c.x - 0.5, 0.1, c.z, spots.length * 0.37); }
    }
    this.surf = spots;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(new Float32Array(data), 4));
    geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(more), 2));
    geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(new Float32Array(base), 3));
    geo.instanceCount = data.length / 4;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(H.x, 5, H.z), 48);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), uJet: { value: -9 }, uBreath: { value: 0 } },
      transparent: true, depthWrite: false, fog: false,
      vertexShader: /* glsl */ `
        ${GLSL_COMMON}
        attribute vec4 aRnd; attribute vec2 aKind; attribute vec3 aBase;
        uniform float uJet, uBreath;
        varying vec2 vQ; varying float vA, vSoft, vSeed; varying vec3 vP;
        const float D = ${JET.toFixed(2)}, G = ${FALL.toFixed(1)}, V = ${RISE.toFixed(1)};
        float force(float e) { return V * (0.55 + 0.45 * smoothstep(0.0, 0.35, e)) * (1.0 - 0.8 * smoothstep(1.5, D, e)) * (1.0 + 0.05 * sin(e * 7.0)); }
        void main() {
          float k = aKind.x, a, life, size, along = 1.0, alpha; vec3 p = aBase, v; float turn = aRnd.w * 6.2832; vec2 out2 = vec2(cos(turn), sin(turn));
          vSoft = 1.0; vSeed = aRnd.x * 7.0 + aRnd.w;
          if (k < 1.5) {                       // thrown from the hole
            float e = aRnd.x * D, f = force(e) * (k < 0.5 ? 1.0 - 0.1 * aRnd.y * aRnd.y : 0.72 + 0.34 * aRnd.y);
            a = uJet - e; life = 2.0 * f / G + 0.12;
            float side = k < 0.5 ? 0.14 + 0.5 * aRnd.z : 0.5 + 1.9 * aRnd.z * aRnd.z;
            v = vec3(out2.x * side, f - G * a, out2.y * side);
            p += vec3(out2.x * (side * a + 0.22 * aRnd.y), f * a - 0.5 * G * a * a, out2.y * (side * a + 0.22 * aRnd.y));
            p.xz += uWind.xz * uWind.y * 0.18 * a * a;
            float up = a / life;
            if (k < 0.5) { size = mix(0.13, 0.5, smoothstep(0.0, 0.75, up)) * (0.75 + 0.5 * aRnd.y); along = 1.0 + 0.2 * abs(v.y) * (1.0 - 0.6 * smoothstep(0.0, 0.5, up)); alpha = 0.52 * smoothstep(0.0, 0.03, up) * (1.0 - smoothstep(0.72, 1.0, up)) * mix(1.0, 0.32, smoothstep(0.35, 0.8, up)); }
            else { size = 0.014 + 0.024 * aRnd.w; along = 1.6 + 0.16 * abs(v.y); alpha = 0.7 * (1.0 - smoothstep(0.92, 1.0, up)); vSoft = 0.0; }
          } else if (k < 2.5) {                // the mist it leaves in the air, carried off by the wind
            float e = aRnd.x * D; a = uJet - e - 0.35; life = 2.6 + 2.2 * aRnd.y;
            float f = force(e), h = f * f / (2.0 * G) * (0.3 + 0.75 * aRnd.z);
            v = vec3(0.0, 1.0, 0.0);
            p += vec3(out2.x * (0.35 + 0.4 * a), h - 0.42 * a * a * 0.6, out2.y * (0.35 + 0.4 * a)) + vec3(uWind.x, 0.0, uWind.z) * (0.4 + uWind.y) * a * 0.9;
            size = 0.7 + 0.75 * a; alpha = 0.15 * smoothstep(0.0, 0.18, a / life) * (1.0 - smoothstep(0.35, 1.0, a / life));
          } else if (k < 3.5) {                // its breath
            life = 1.5 + aRnd.y; a = fract(uTime / life + aRnd.x) * life; v = vec3(0.0, 1.0, 0.0);
            p += vec3(out2.x * (0.12 + 0.25 * a), a * (0.45 + 1.1 * uBreath), out2.y * (0.12 + 0.25 * a)) + vec3(uWind.x, 0.0, uWind.z) * uWind.y * a * 0.35;
            size = 0.2 + 0.42 * a; alpha = 0.32 * uBreath * smoothstep(0.0, 0.15, a / life) * (1.0 - smoothstep(0.4, 1.0, a / life));
          } else {                             // surf against the outer columns
            float P = 5.3 + 2.6 * fract(aKind.y * 1.7), c = uTime / P + aKind.y, big = 0.45 + 0.55 * fract(sin(floor(c) * 12.7 + aKind.y * 41.0) * 437.5);
            a = fract(c) * P - 0.3 * aRnd.x; life = 0.75 + 0.75 * aRnd.y * big;
            float f = G * life * 0.5, spread = 2.6 * (aRnd.z - 0.5);
            v = vec3(-0.6 + 1.7 * aRnd.w, f - G * a, spread);
            p += vec3(v.x * a, f * a - 0.5 * G * a * a, spread * (0.45 + a));
            float up = a / life, drop = step(0.62, aRnd.w); vSoft = 1.0 - drop;
            size = mix(mix(0.12, 0.46, up) * (0.6 + 0.6 * big), 0.03, drop); along = 1.0 + 0.12 * abs(v.y); alpha = mix(0.42, 0.85, drop) * big * smoothstep(0.0, 0.08, up) * (1.0 - smoothstep(0.55, 1.0, up));
          }
          vA = a > 0.0 && a < life ? alpha : 0.0;
          vQ = position.xy; vP = p;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          if (vA < 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          // drawn out along the way it flies, as it is seen
          vec2 d = (viewMatrix * vec4(v, 0.0)).xy; float l = length(d); d = l > 0.01 ? d / l : vec2(0.0, 1.0);
          // never less than a pixel or so, only fainter
          float px = -mv.z * 0.0011; if (size < px) { vA *= size / px; size = px; }
          mv.xy += vec2(d.y, -d.x) * position.x * size + d * position.y * size * along;
          // close to the eye it would only be a white sheet
          vA *= smoothstep(0.25, 1.3, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        ${GLSL_COMMON}
        varying vec2 vQ; varying float vA, vSoft, vSeed; varying vec3 vP;
        void main() {
          float r = length(vQ); if (r > 1.0) discard;
          // torn into strands along its flight
          float n = texture2D(uNoiseTex, vQ * vec2(0.3, 0.09) + vSeed).r, n2 = texture2D(uNoiseTex, vQ * vec2(0.8, 0.22) - vSeed * 1.7).r;
          float body = mix(smoothstep(1.0, 0.5, r), smoothstep(1.0, 0.1, r) * smoothstep(0.34, 0.86, n * 0.62 + n2 * 0.5 + (1.0 - r) * 0.16), vSoft);
          vec3 view = vP - uCamPos; float dist = length(view); vec3 d = view / dist;
          float sunny = smoothstep(-0.02, 0.1, uSunDir.y) , through = pow(max(dot(d, uSunDir), 0.0), 8.0);
          vec3 col = (uAmbient * 0.62 + uSunColor * (0.17 + 0.4 * through) * sunny) * mix(vec3(0.72, 0.9, 0.96), vec3(1.0), smoothstep(0.3, 0.75, n2 * 0.7 + n * 0.4 + 0.12 * vQ.x));
          // where drops hang in the air with the sun behind whoever looks, there is a bow
          float bow = degrees(acos(clamp(dot(d, -uSunDir), -1.0, 1.0))), b = (bow - 40.2) / 2.4;
          vec3 hue = clamp(vec3(1.5 - abs(b - 1.05) * 2.2, 1.5 - abs(b - 0.55) * 3.2, 1.5 - abs(b - 0.12) * 3.4), 0.0, 1.0);
          col += hue * uSunColor * 0.2 * sunny * step(-0.4, b) * step(b, 1.8) * vSoft;
          gl_FragColor = vec4(applyMist(applyFog(col, dist), vP), clamp(vA * body, 0.0, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.renderOrder = 12; this.mesh.matrixAutoUpdate = false;
    ctx.group.add(this.mesh);
  }
  /** where the surf breaks, for its sound */
  private surf: { x: number; z: number }[];
  private beat: number[] = [];

  /** For the tests: seconds into the round. */
  set phase(t: number) { this.t = t; }
  get phase(): number { return this.t; }

  update(dt: number, time: number): void {
    const { camera, player, audio, synth, notify, store } = this.ctx, cam = camera.position, H = blowhole, p = player.pos;
    if (H.column < 0) return;
    const near = Math.hypot(cam.x - H.x, cam.z - H.z) < SEEN;
    this.mesh.visible = near;
    if (!near) return;
    const off = Math.hypot(p.x - H.x, p.z - H.z), on = off < REACH && p.y < H.y + 0.6, was = this.t, start = ROUND - JET - WARN;
    // somebody waiting on it does not wait long
    this.t += dt * (on && was > 1.5 && was < start - 0.5 ? 2.6 : 1);
    const past = (at: number): boolean => was < at && this.t >= at, jet = this.t - start - WARN;
    if (past(2.4) || past(5.4)) { if (off < 40) synth.puff(H.x, H.y, H.z, 0.22); }
    if (past(start)) {
      audio.playAt('rumble', H.x, H.y, H.z, 0.5, 9, 90, 1.25);
      if (on && !store.get('blowhole')) notify('脚下的石头在低声轰鸣，站稳了');
    }
    if (past(start + 1.5)) audio.playAt('bubbles', H.x, H.y, H.z, 0.5, 5, 45, 0.8);
    if (past(start + WARN)) {
      audio.playAt('splash_big', H.x, H.y, H.z, 0.95, 12, 170, 0.85); audio.playAt('whoosh', H.x, H.y + 3, H.z, 0.8, 9, 110, 0.7);
      synth.blow(H.x, H.y, H.z);
    }
    if (past(start + WARN + 1.2)) audio.playAt('splash_mid', H.x, H.y, H.z, 0.5, 9, 110, 0.9);
    if (past(start + WARN + 2.5)) audio.playAt('splash_big', H.x + 1, H.y, H.z, 0.5, 9, 120, 1.1);
    if (this.t >= ROUND + 1.6) this.t = 0;          // the last drops have come down
    const breath = 0.32 * Math.max(0, Math.sin((this.t - 2) * 2.09)) * (this.t > 2 && this.t < start ? 1 : 0) + smooth(start, start + WARN, this.t) * (jet < 0 ? 1 : Math.max(0, 1 - jet * 2));
    const u = this.mat.uniforms; u.uJet.value = jet; u.uBreath.value = breath;
    this.lift(dt, jet, off);
    this.surf.forEach((s, i) => {
      const own = (i + 1) * 0.37, P = 5.3 + 2.6 * ((own * 1.7) % 1), n = Math.floor(time / P + own);
      if (this.beat[i] !== undefined && n !== this.beat[i]) audio.playAt(i % 2 ? 'splash_small' : 'splash_mid', s.x, 0.4, s.z, 0.2, 7, 60, 0.75 + 0.2 * ((i * 0.37) % 1));
      this.beat[i] = n;
    });
  }

  /** Carry whoever is over the hole on top of the water. */
  private lift(dt: number, jet: number, off: number): void {
    const pl = this.ctx.player, p = pl.pos, H = blowhole;
    const free = pl.state === 'ground' || pl.state === 'air', reach = this.riding ? REACH + 0.25 : REACH;
    // the feet a little under the crest, where the water is still thick
    const top = jet > 0 ? H.y + Math.max(0, crest(jet) * 0.94 - 0.5) : -Infinity;
    if (!free || jet <= 0 || jet > JET + 1.6 || off > reach || p.y > top + 0.6 && !this.riding || dt <= 0 || top < H.y + 0.25 && !this.riding) {
      if (this.riding) this.landed();
      return;
    }
    if (this.riding && pl.state === 'ground' && jet > 1) { this.landed(); return; }
    const bob = 0.14 * Math.sin(jet * 5.2), want = THREE.MathUtils.clamp((top + bob - p.y) * 7, -Math.min(7.5, 2 + (p.y - H.y) * 1.3), 14.5);
    if (pl.state === 'ground') { if (want < 1) return; pl.launch(pl.vel.x * 0.3, want, pl.vel.z * 0.3); }
    if (!this.riding) { this.riding = true; this.high = 0; }
    this.high = Math.max(this.high, p.y - H.y);
    pl.vel.y = want + PULL * dt;
    // the water holds them in its middle unless they lean out of it on purpose
    if (Math.hypot(pl.vel.x, pl.vel.z) < 1.2) { const k = 1 - Math.exp(-dt * 2.2); p.x += (H.x - p.x) * k; p.z += (H.z - p.z) * k; }
  }

  private landed(): void {
    this.riding = false;
    if (this.high < 4) return;
    const { store, notify, audio, player } = this.ctx, n = store.add('blowhole');
    audio.playAt('splash_small', player.pos.x, player.pos.y, player.pos.z, 0.4, 4, 30);
    if (n === 1) notify('被海水托到了半空！从水柱顶上还能跳到旁边的石柱上去');
  }
}
