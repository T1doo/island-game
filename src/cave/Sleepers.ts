import * as THREE from 'three';
import { allUniforms } from '../render/globals';
import type { CaveField } from './field';
import type { CavePlan } from './plan';
import * as props from './props';

/** Metres the light runs per second: round the hall, and then away down the passage. */
const IN_HALL = 5.5, AWAY = 11;
/** How long everything stays lit before the light goes out again from the hall onwards, and how fast it goes. */
const STAY = 80, FADE = 7;
const RING = 1.9;               // metres of the light's way between two clusters in the hall

/** A cluster of crystals that is no more than pale quartz until the light comes by. */
interface Sleeper { x: number; y: number; z: number; at: number }

/** What the cave's own shaders need to know: two lamps that belong to the crystals, and the crystal room at the end. */
export const wakeUniforms = () => ({
  uWakePos: { value: [new THREE.Vector4(0, -1e4, 0, 1), new THREE.Vector4(0, -1e4, 0, 1)] },
  uWakeCol: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
  uFlare: { value: new THREE.Vector4(0, -1e4, 0, 0) },
  uWake: { value: new THREE.Vector2(-1, -100) },        // the light has come as far as x; it has gone out again up to y
});
export type WakeUniforms = ReturnType<typeof wakeUniforms>;

export const WAKE_GLSL = /* glsl */ `
uniform vec4 uWakePos[2];      // where, and how far it reaches
uniform vec3 uWakeCol[2];
vec3 wakeLight(vec3 p, vec3 n) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    if (uWakeCol[i].b <= 0.0) continue;
    vec3 L = uWakePos[i].xyz - p; float d2 = dot(L, L), R = uWakePos[i].w, w = clamp(1.0 - d2 / (R * R), 0.0, 1.0);
    sum += uWakeCol[i] * (w * w / (1.0 + d2 / (R * R * 0.12))) * (max(dot(n, L * inversesqrt(d2 + 1e-4)), 0.0) * 0.7 + 0.3);
  }
  return sum;
}
uniform vec2 uWake;
/** Whether the crystals \`at\` metres along the light's way are lit, with the flash as it comes by. */
float wakeOn(float at) {
  float since = uWake.x - at;
  return smoothstep(0.0, 2.5, since) * (1.0 - smoothstep(at, at + 14.0, uWake.y)) * (0.75 + 1.6 * exp(-max(since, 0.0) * 0.16));
}
vec3 wakeHue(float at) {
  float k = clamp((at - 18.0) / 170.0, 0.0, 1.0);
  return k < 0.5 ? mix(vec3(0.05, 0.8, 0.7), vec3(0.08, 0.42, 1.0), k * 2.0) : mix(vec3(0.08, 0.42, 1.0), vec3(0.52, 0.16, 1.0), k * 2.0 - 1.0);
}`;

/**
 * Clusters of quartz high on the walls, from 回声大厅 along the way east to 晶洞. They look like any other stone until
 * something wakes them: then a light runs from one to the next, round the hall and away down the passage.
 */
export class Sleepers {
  readonly group = new THREE.Group();
  /** called as each one lights up: where it is, and its number along the way */
  onLit: (x: number, y: number, z: number, n: number) => void = () => {};
  /** called once when the player comes to the crystal room while it is lit */
  onArrive: (x: number, y: number, z: number) => void = () => {};
  readonly list: Sleeper[] = [];
  private way: THREE.Vector4[] = [];        // the middle of the passage, and metres of the light's way
  private front = -1; private tail = -100; private t = -1; private next = 0; private hall = 0; private end = 0;
  private flare = 0; private arrived = false;
  private readonly room = new THREE.Vector3();
  private readonly tint = new THREE.Color();
  private readonly quiet = new THREE.Vector4();
  private readonly found: { x: number; y: number; z: number; nx: number; ny: number; nz: number; at: number; s: number }[];

  constructor(plan: CavePlan, field: CaveField, private u: WakeUniforms, torches: ArrayLike<number>, lightAt: (x: number, y: number, z: number) => THREE.Color, lit: string, lamp: Record<string, THREE.IUniform>) {
    const hall = plan.places.find((q) => q.id === 'hall')!, room = plan.places.find((q) => q.id === 'crystal')!;
    this.room.set(room.x, room.y + 3, room.z);
    this.u.uFlare.value.set(this.room.x, this.room.y, this.room.z, 0);
    const found: (Sleeper & { nx: number; ny: number; nz: number; s: number })[] = [], n = { x: 0, y: 0, z: 0 };
    const free = (x: number, y: number, z: number): boolean => {
      for (let i = 0; i < torches.length; i += 5) if (Math.hypot(torches[i] - x, torches[i + 1] - y, torches[i + 2] - z) < 1.3) return false;
      return !plan.ladders.some((l) => Math.hypot(l.top[0] - x, l.top[2] - z) < 2.4) && !found.some((f) => Math.hypot(f.x - x, f.y - y, f.z - z) < 1.6);
    };
    /** Where the wall is, looking from (x, y, z) along a compass direction and `up`. Only above head height, so nobody walks into one. */
    const put = (x: number, y: number, z: number, dx: number, up: number, dz: number, reach: number, at: number, s: number): boolean => {
      const l = Math.hypot(dx, up, dz), t = field.ray(x, y, z, dx / l, up / l, dz / l, reach, 0.01);
      if (t >= reach || t < 0.8) return false;
      const X = x + (dx / l) * t, Y = y + (up / l) * t, Z = z + (dz / l) * t, f = field.floorBelow(X - (dx / l) * 0.5, Y - (up / l) * 0.5, Z - (dz / l) * 0.5, 30);
      if (!(Y > f + 2.2) || !free(X, Y, Z)) return false;
      field.normal(X, Y, Z, n);
      const root = (rx: number, ry: number, rz: number, size: number, w: number): void => { found.push({ x: rx - n.x * size * 0.1, y: ry - n.y * size * 0.1, z: rz - n.z * size * 0.1, nx: n.x, ny: n.y, nz: n.z, at: w, s: size }); };
      const N = { ...n }, tx = -N.z, tz = N.x, tl = Math.hypot(tx, tz);
      root(X, Y, Z, s, at);
      // smaller ones grow out of the rock beside it, along a seam that runs aslant
      if (tl > 0.2) for (let k = 1; k <= 4; k++) {
        const h = (found.length * 0.618) % 1, along = (k % 2 ? 1 : -1) * s * (0.55 + 0.42 * k) * (0.8 + 0.4 * h), rise = along * 0.45 + s * 0.35 * (h - 0.5);
        const ox = X + N.x * 0.9 + (tx / tl) * along, oy = Y + N.y * 0.9 + rise, oz = Z + N.z * 0.9 + (tz / tl) * along;
        if (field.sdf(ox, oy, oz) > -0.15) continue;
        const r = field.ray(ox, oy, oz, -N.x, -N.y, -N.z, 2.2, 0.01);
        if (r >= 2.2) continue;
        const qx = ox - N.x * r, qy = oy - N.y * r, qz = oz - N.z * r;
        field.normal(qx, qy, qz, n);
        root(qx, qy, qz, s * (0.72 - 0.11 * k) * (0.8 + 0.4 * h), at + 0.35 * k);
      }
      return true;
    };

    // round the hall, starting on the far side and closing in on the way east
    const east = plan.paths.find((p) => p.id === 'eastGallery')!.pts, on = plan.paths.find((p) => p.id === 'eastPassage')!.pts;
    const gate = Math.atan2(east[1].z - hall.z, east[1].x - hall.x);
    let at = 0;
    for (let k = 9; k >= 0; k--) for (const side of k ? [1, -1] : [1]) {
      const a = gate + side * k * 0.33, up = 0.22 + 0.34 * ((k * 0.618 + (side > 0 ? 0.3 : 0)) % 1);
      for (const more of [0, 0.12, 0.25, -0.1]) if (put(hall.x, hall.y + 2.6, hall.z, Math.cos(a), up + more, Math.sin(a), 32, at, 1.05 + 0.6 * ((k * 0.754) % 1))) { at += RING; break; }
    }
    this.hall = at;
    this.way.push(new THREE.Vector4(hall.x, hall.y + 5, hall.z, at * 0.5));

    // and along the passage, now on one side, now on the other
    let px = NaN, pz = NaN, py = NaN, since = 0, side = 1, no = 0;
    walk: for (const pts of [east, on]) for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
      for (let s = 0; s < len; s += 0.5) {
        const x = a.x + dx * s, y = a.y + (b.y - a.y) * (s / len), z = a.z + dz * s;
        if (Math.hypot(x - hall.x, z - hall.z) < 14) continue;
        if (Math.hypot(x - room.x, z - room.z) < room.r + 1) break walk;
        if (!Number.isNaN(px)) { const step = Math.hypot(x - px, y - py, z - pz); at += step; since += step; }
        px = x; py = y; pz = z;
        const last = this.way[this.way.length - 1];
        if (Math.hypot(last.x - x, last.z - z) > 3) this.way.push(new THREE.Vector4(x, y + 2.6, z, at));
        if (since < 2.6) continue;
        const up = 0.3 + 0.7 * ((no * 0.618) % 1);
        for (const more of [0, 0.3, 0.6, -0.2]) if (put(x, y + 1.5, z, -dz * side + dx * 0.25, up + more, dx * side + dz * 0.25, 13, at, 0.42 + 0.34 * ((no * 0.754) % 1))) { since = 0; side = -side; no++; break; }
      }
    }
    this.end = at; this.found = found;
    for (const f of found) if (!this.list.length || f.at - this.list[this.list.length - 1].at > 1.45) this.list.push({ x: f.x, y: f.y, z: f.z, at: f.at });     // one note for each group

    const shape = props.crystals();
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...allUniforms(), ...lamp },
      vertexShader: /* glsl */ `
        attribute float aH; attribute float aE; attribute vec4 aSleep;
        varying vec3 vN; varying vec3 vW; varying float vH; varying float vE; varying vec3 vP; varying vec4 vS;
        void main() {
          vec4 w = instanceMatrix * vec4(position, 1.0);
          vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vH = aH; vE = aE; vS = aSleep;
          vP = position * length(instanceMatrix[0].xyz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${lit}
        varying vec3 vN; varying vec3 vW; varying float vH; varying float vE; varying vec3 vP; varying vec4 vS;
        void main() {
          vec3 n = normalize(vN), v = normalize(uCamPos - vW);
          float rim = pow(1.0 - abs(dot(n, v)), 3.0);
          vec3 a = vP * 0.8 + refract(-v, n, 0.65) * 0.3;
          float veil = texture2D(uNoiseTex, vec2(a.x * 0.42 + a.z * 0.31, a.y * 0.07)).r;
          float facet = 0.5 + 0.5 * dot(n, normalize(vec3(0.35, 0.75, -0.5)));
          // asleep: clouded quartz in whatever light falls on it, brown where it leaves the rock
          vec3 stone = mix(vec3(0.13, 0.085, 0.055), vec3(0.24, 0.22, 0.215), smoothstep(0.0, 0.7, vH)) * (0.5 + 0.8 * veil);
          vec3 col = stone * (vS.rgb * uTune.x * (0.35 + 0.9 * facet) + lampLight(vW, n, 1.0) + wakeLight(vW, n));
          vec3 L = normalize(uLampPos - vW);
          col += uLampColor * pow(max(dot(reflect(-L, n), v), 0.0), 40.0) * 0.3 * clamp(1.0 - distance(uLampPos, vW) / 11.0, 0.0, 1.0);
          // awake: the light climbs from the root to the tip, flashes once and stays
          float since = uWake.x - vS.w - vH * 2.0, on = smoothstep(0.0, 2.5, since) * (1.0 - smoothstep(vS.w, vS.w + 14.0, uWake.y));
          float flash = on * exp(-max(since, 0.0) * 0.16), breath = 0.85 + 0.15 * sin(uTime * 1.1 + vS.w * 0.7);
          float glow = 0.1 + 0.6 * vH * smoothstep(0.35, 0.7, veil) + 0.5 * pow(vH, 3.0);
          vec3 hue = wakeHue(vS.w), pale = mix(hue, vec3(1.0), 0.18);
          col += (hue * glow * mix(0.3, 1.6, facet * facet) * breath + pale * (rim * 0.5 + smoothstep(0.92, 1.0, abs(vE)) * 0.3 * vH)) * on * (3.0 + 2.4 * flash);
          gl_FragColor = vec4(caveFog(col, vW, 0.0), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    // in stretches, so that only those in view are drawn
    const stretch = (f: Sleeper) => (f.at < this.hall ? (f.x < hall.x ? 0 : 1) : 2 + Math.floor((f.at - this.hall) / 30));
    for (let part = 0; part <= stretch({ x: 0, y: 0, z: 0, at: this.end + 2 }); part++) {
      const own = found.filter((f) => stretch(f) === part);
      if (!own.length) continue;
      const geo = new THREE.BufferGeometry(), lights = new Float32Array(own.length * 4), mesh = new THREE.InstancedMesh(geo, mat, own.length);
      for (const [name, a] of Object.entries(shape.attributes)) geo.setAttribute(name, a);
      own.forEach((f, i) => {
        q.setFromUnitVectors(up, d.set(f.nx, f.ny + 0.15, f.nz).normalize()).multiply(turn.setFromAxisAngle(up, (f.at + i) * 1.9));
        mesh.setMatrixAt(i, m.compose(v.set(f.x, f.y, f.z), q, sc.setScalar(f.s)));
        const c = lightAt(f.x + f.nx * 0.4, f.y + f.ny * 0.4, f.z + f.nz * 0.4);
        lights[i * 4] = c.r; lights[i * 4 + 1] = c.g; lights[i * 4 + 2] = c.b; lights[i * 4 + 3] = f.at;
      });
      geo.setAttribute('aSleep', new THREE.InstancedBufferAttribute(lights, 4));
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      this.parts.push(mesh);
    }
  }
  private readonly parts: THREE.InstancedMesh[] = [];
  /** Nothing is drawn that is lost in the dark, or while the player is outside. */
  show(active: boolean, cam: THREE.Vector3, reach: number): void {
    this.group.visible = active;
    if (active) for (const p of this.parts) p.visible = p.boundingSphere!.center.distanceTo(cam) < reach + p.boundingSphere!.radius;
  }

  /** From sea green in the hall to violet at the crystal room. */
  private hue(at: number): THREE.Color { return this.tint.setHSL(0.47 + 0.27 * THREE.MathUtils.clamp((at - this.hall * 0.5) / Math.max(1, this.end || 190), 0, 1), 0.85, 0.52); }

  /**
   * How much of the crystals' light reaches each corner of a piece of the rock, and where on the light's way those crystals are
   * (as fractions of 255), or null where none are near. The rock shader does the rest, so every group lights its own bit of wall.
   */
  shine(origin: ArrayLike<number>, unit: number, pos: ArrayLike<number>, nrm: ArrayLike<number>): Uint8Array | null {
    const R = 6.5, near = this.found.filter((f) => f.x > origin[0] - R && f.x < origin[0] + 16 + R && f.y > origin[1] - R && f.y < origin[1] + 16 + R && f.z > origin[2] - R && f.z < origin[2] + 16 + R);
    if (!near.length) return null;
    const n = pos.length / 4, out = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = origin[0] + pos[i * 4] * unit, y = origin[1] + pos[i * 4 + 1] * unit, z = origin[2] + pos[i * 4 + 2] * unit;
      const a = nrm[i * 4] / 127, b = nrm[i * 4 + 1] / 127, c = nrm[i * 4 + 2] / 127;
      let sum = 0, at = 0;
      for (const f of near) {
        // the light hangs a little way out in front of the crystal
        const o = f.s * 0.7, dx = f.x + f.nx * o - x, dy = f.y + f.ny * o - y, dz = f.z + f.nz * o - z, d2 = dx * dx + dy * dy + dz * dz, r = R * Math.min(1, 0.45 + f.s * 0.6);
        if (d2 > r * r) continue;
        const w = 1 - d2 / (r * r), l = w * w * f.s / (1 + d2 / 0.9) * (0.3 + 0.7 * Math.max(0, (dx * a + dy * b + dz * c) / Math.sqrt(d2 + 1e-4)));
        sum += l; at += l * f.at;
      }
      if (sum > 0.002) { out[i * 4] = Math.min(255, 255 * sum); out[i * 4 + 1] = Math.min(255, at / sum); }
    }
    return out;
  }

  get awake(): boolean { return this.t >= 0; }

  wake(): void { this.t = 0; this.front = -0.5; this.tail = -100; this.next = 0; this.arrived = false; }

  /** Light the crystals throw on whoever stands at p, added to `out`. */
  lightOn(p: THREE.Vector3, out: THREE.Color): void {
    for (let i = 0; i < 2; i++) {
      const w = this.u.uWakePos.value[i], d2 = (w.x - p.x) ** 2 + (w.y - p.y - 1) ** 2 + (w.z - p.z) ** 2, k = Math.max(0, 1 - d2 / (w.w * w.w));
      const c = this.u.uWakeCol.value[i], s = (k * k) / (1 + d2 / (w.w * w.w * 0.12));
      out.r += c.r * s; out.g += c.g * s; out.b += c.b * s;
    }
  }

  update(dt: number, p: THREE.Vector3): void {
    const u = this.u, near = Math.hypot(p.x - this.room.x, p.z - this.room.z) < 15 && Math.abs(p.y - this.room.y) < 8;
    if (this.t >= 0) {
      this.t += dt;
      if (this.front < this.end + 30) this.front += dt * (this.front < this.hall ? IN_HALL * (0.45 + 0.55 * Math.min(1, this.t / 2)) : AWAY);
      if (this.t > STAY) this.tail = Math.max(this.tail, -14) + dt * FADE;
      while (this.next < this.list.length && this.list[this.next].at <= this.front) { const s = this.list[this.next]; this.onLit(s.x, s.y, s.z, this.next++); }
      if (!this.arrived && near && this.front > this.end) { this.arrived = true; this.onArrive(this.room.x, this.room.y, this.room.z); }
      if (this.tail > this.end + 14) this.t = -1;
    }
    u.uWake.value.set(this.t < 0 ? -1 : this.front, this.t < 0 ? -100 : this.tail);
    const lit = this.t >= 0 && this.front > this.end && this.tail < this.end;
    this.flare += ((lit ? (this.arrived ? 1 : 0.35) : 0) - this.flare) * (1 - Math.exp(-dt * (this.arrived && lit ? 0.9 : 0.5)));
    u.uFlare.value.w = this.flare < 0.002 ? 0 : this.flare;

    // one lamp runs with the light, the other keeps the player company where the crystals round them are lit
    const c = u.uWakeCol.value, w = u.uWakePos.value;
    if (this.t >= 0 && this.front < this.end) {
      this.at(this.front, w[0]); w[0].w = this.front < this.hall ? 24 : 15;
      c[0].copy(this.hue(this.front)).multiplyScalar(this.front < this.hall ? 0.5 * Math.min(1, this.t) : 0.9);
    } else if (this.flare > 0.02 && near) {
      // at the end it fills the crystal room, in slow breaths
      if (c[0].b < 0.01) w[0].set(this.room.x, this.room.y + 1, this.room.z, 24);
      const s = this.flare * (0.8 + 0.25 * Math.sin(this.t * 1.4)), e = 1 - Math.exp(-dt * 2.5), v = this.tint.setHSL(0.72, 0.75, 0.6);
      w[0].x += (this.room.x - w[0].x) * e; w[0].y += (this.room.y + 1 - w[0].y) * e; w[0].z += (this.room.z - w[0].z) * e; w[0].w += (24 - w[0].w) * e;
      c[0].r += (v.r * s - c[0].r) * e; c[0].g += (v.g * s - c[0].g) * e; c[0].b += (v.b * s - c[0].b) * e;
    } else c[0].multiplyScalar(Math.exp(-dt * 3));
    let best = 1e9, b = this.way[0];
    for (const q of this.way) { const d = Math.hypot(q.x - p.x, (q.y - p.y) * 1.5, q.z - p.z); if (d < best) { best = d; b = q; } }
    const on = this.t < 0 || best > 30 ? 0 : THREE.MathUtils.smoothstep(this.front - b.w, 0, 6) * (1 - THREE.MathUtils.smoothstep(this.tail - b.w, 0, 10));
    const k = 1 - Math.exp(-dt * 3), hall = b === this.way[0];
    this.quiet.copy(b); this.quiet.w = hall ? 26 : 15;
    if (c[1].b < 0.004) w[1].copy(this.quiet); else w[1].lerp(this.quiet, k);
    const to = this.hue(b.w), s = on * (hall ? 0.3 : 0.26);
    c[1].r += (to.r * s - c[1].r) * k; c[1].g += (to.g * s - c[1].g) * k; c[1].b += (to.b * s - c[1].b) * k;
    for (const q of c) if (q.b < 0.002) q.setRGB(0, 0, 0);
  }

  /** The point `m` metres along the light's way. */
  private at(m: number, out: THREE.Vector4): void {
    const W = this.way;
    if (m < this.hall) {
      // round the hall it is where the crystal is that has just lit up
      const s = this.list[Math.min(this.list.length - 1, Math.max(0, this.next - 1))], h = W[0];
      out.set(h.x + (s.x - h.x) * 0.7, h.y + (s.y - h.y) * 0.7, h.z + (s.z - h.z) * 0.7, 1);
      return;
    }
    let i = 1; while (i < W.length - 1 && W[i].w < m) i++;
    const a = W[Math.max(1, i - 1)], b = W[i], t = THREE.MathUtils.clamp((m - a.w) / Math.max(0.01, b.w - a.w), 0, 1);
    out.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, 1);
  }
}
