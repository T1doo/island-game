import * as THREE from 'three';
import type { Player } from '../../player/Player';
import type { Offer } from '../Interact';
import type { PlayCtx, Toy } from './kit';

interface Ball { mesh: THREE.Group; pos: THREE.Vector3; vel: THREE.Vector3; home: THREE.Vector3; r: number; rest: number; away: number; wet: boolean }

const GRAVITY = 16, BOUNCE = 0.62;
const AXIS = new THREE.Vector3(), Q = new THREE.Quaternion(), N = new THREE.Vector3();

/**
 * Beach balls that can be kicked about: walking into one nudges it, E gives it a proper kick. They bounce, roll down
 * slopes, bump into trunks and float on the water; one that is left far from where it belongs finds its way back.
 */
export class Balls implements Toy {
  private balls: Ball[] = [];

  constructor(private ctx: PlayCtx, spots: { x: number; z: number }[]) {
    for (const s of spots) {
      const mesh = ctx.models.spawn('beachBall');
      const y = Math.max(ctx.world.terrainAt(s.x, s.z), 0);
      const b: Ball = { mesh, pos: new THREE.Vector3(s.x, y, s.z), vel: new THREE.Vector3(), home: new THREE.Vector3(s.x, y, s.z), r: 0.2, rest: 1, away: 0, wet: false };
      // the model stands on its lowest point: turn it about its middle instead
      for (const c of mesh.children) c.position.y = -b.r;
      mesh.rotation.set(s.x, s.z, 0);
      ctx.group.add(mesh);
      this.balls.push(b);
    }
  }

  offer(player: Player): Offer | null {
    const p = player.pos;
    for (const b of this.balls) {
      if (Math.hypot(b.pos.x - p.x, b.pos.z - p.z) > 1.25 || Math.abs(b.pos.y - p.y) > 1.3) continue;
      return { text: '踢球', act: () => this.kick(b, player, 9.5, 5.2) };
    }
    return null;
  }

  private kick(b: Ball, player: Player, speed: number, up: number): void {
    // away from the kicker, mostly the way they face
    let dx = Math.sin(player.yaw) * 0.75 + (b.pos.x - player.pos.x) * 0.5, dz = Math.cos(player.yaw) * 0.75 + (b.pos.z - player.pos.z) * 0.5;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    b.vel.set(dx * speed + player.vel.x * 0.5, up, dz * speed + player.vel.z * 0.5);
    b.rest = 0;
    this.ctx.audio.playAt('pop', b.pos.x, b.pos.y, b.pos.z, 0.9, 5, 50);
  }

  update(dt: number, time: number): void {
    const w = this.ctx.world, pl = this.ctx.player, pp = pl.pos;
    for (const b of this.balls) {
      const p = b.pos, v = b.vel;
      // a body that walks or swims into the ball pushes it along
      const dx = p.x - pp.x, dz = p.z - pp.z, d = Math.hypot(dx, dz), reach = b.r + 0.32;
      if (d < reach && p.y - pp.y > -0.4 && p.y - pp.y < 1.5 && (pl.state === 'ground' || pl.state === 'swim' || pl.state === 'air')) {
        const nx = d > 1e-3 ? dx / d : Math.sin(pl.yaw), nz = d > 1e-3 ? dz / d : Math.cos(pl.yaw);
        p.x = pp.x + nx * reach; p.z = pp.z + nz * reach;
        const push = Math.max(0, pl.vel.x * nx + pl.vel.z * nz);
        if (push > 0.3) {
          const want = push * 1.25 + 0.6;
          const along = v.x * nx + v.z * nz;
          if (along < want) { v.x += nx * (want - along); v.z += nz * (want - along); }
          if (b.rest > 0.2) { v.y = Math.max(v.y, 1.2 + push * 0.22); this.ctx.audio.playAt('pop', p.x, p.y, p.z, 0.35 + push * 0.05, 4, 30); }
          b.rest = 0;
        }
      }
      if (b.rest > 1.2 && !b.wet) { this.homesick(b, dt, pp); continue; }      // lying still: nothing to work out

      const sp = Math.hypot(v.x, v.z);
      const steps = sp * dt > 0.15 ? 2 : 1, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        v.y -= GRAVITY * h;
        const px = p.x, pz = p.z;
        p.addScaledVector(v, h);
        // trunks and posts
        w.resolveColliders(p, b.r);
        const cx = p.x - (px + v.x * h), cz = p.z - (pz + v.z * h), cl = Math.hypot(cx, cz);
        if (cl > 1e-4) {
          const nx = cx / cl, nz = cz / cl, into = v.x * nx + v.z * nz;
          if (into < 0) { v.x -= nx * into * (1 + BOUNCE); v.z -= nz * into * (1 + BOUNCE); if (into < -2) this.ctx.audio.playAt('pop', p.x, p.y, p.z, 0.4, 4, 30); }
        }
        const ground = w.groundAt(p.x, p.z, p.y + 0.3) + b.r, water = w.waterAt(p.x, p.z, time);
        b.wet = water > ground - b.r + 0.12 && p.y < water + b.r;
        if (b.wet) {
          // floats: pushed up to ride the surface, slowed by the water, nudged shorewards by the waves
          const depth = water + b.r * 0.35 - p.y;
          v.y += (depth * 60 - v.y * 6) * h;
          const drag = Math.exp(-h * 1.6);
          v.x *= drag; v.z *= drag;
          if (v.y < -3) this.splash(b, Math.min(1, -v.y / 8));
          if (p.y < ground) { p.y = ground; v.y = Math.max(0, v.y); }
        } else if (p.y < ground) {
          w.normalAt(p.x, p.z, N);
          if (ground - b.r - w.terrainAt(p.x, p.z) > 0.05) N.set(0, 1, 0);          // decks and platforms are level
          p.y = ground;
          const into = v.dot(N);
          if (into < 0) {
            const bounce = into < -1.6 ? BOUNCE : 0;
            v.addScaledVector(N, -into * (1 + bounce));
            if (into < -2.5) this.ctx.audio.playAt('pop', p.x, p.y, p.z, Math.min(0.7, -into * 0.07), 4, 30);
          }
          // rolling: the slope pulls it along, the sand slows it
          v.x += N.x * GRAVITY * 0.55 * h; v.z += N.z * GRAVITY * 0.55 * h;
          const f = Math.exp(-h * 0.95);
          v.x *= f; v.z *= f;
        }
      }
      // roll: turn about the axis across the way it travels
      const s2 = Math.hypot(v.x, v.z);
      if (s2 > 0.02) {
        AXIS.set(v.z, 0, -v.x).normalize();
        b.mesh.quaternion.premultiply(Q.setFromAxisAngle(AXIS, (s2 / b.r) * dt));
      }
      b.mesh.position.copy(p);
      b.rest = s2 < 0.12 && Math.abs(v.y) < 0.4 ? b.rest + dt : 0;
      if (b.rest > 1.2 && !b.wet) v.set(0, 0, 0);
      const r = Math.hypot(p.x, p.z);
      if (r > 765) { p.x *= 765 / r; p.z *= 765 / r; v.x *= -0.5; v.z *= -0.5; }
      this.homesick(b, dt, pp);
    }
  }

  /** A ball left far from where it lives, with nobody near, is put back (the tide brings it home). */
  private homesick(b: Ball, dt: number, pp: THREE.Vector3): void {
    const far = Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z) > 90 || (b.wet && Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z) > 45);
    b.away = far && Math.hypot(b.pos.x - pp.x, b.pos.z - pp.z) > 70 ? b.away + dt : 0;
    if (b.away > 20) { b.pos.copy(b.home); b.vel.set(0, 0, 0); b.mesh.position.copy(b.pos); b.away = 0; b.rest = 2; b.wet = false; }
  }

  private lastSplash = 0;
  private splash(b: Ball, size: number): void {
    const now = performance.now();
    if (now - this.lastSplash < 400) return;
    this.lastSplash = now;
    this.ctx.audio.playAt('splash_small', b.pos.x, b.pos.y, b.pos.z, 0.5 * size, 5, 40);
  }
}
