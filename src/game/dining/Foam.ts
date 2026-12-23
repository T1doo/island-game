import * as THREE from 'three';
import type { Dish } from './menus';
import type { Store } from '../play/kit';
import { paintFoam, type Sitter } from './foamArt';

const SKILL = [0, 0.3, 0.55, 0.78, 1];
/** the surface of the coffee in the cup (tools/villa/dishes.py, cup_drink) */
const TOP = 0.0555, RADIUS = 0.0382;

export interface FoamHost {
  store: Store;
  /** whom the picture is of: the one of the player's two animals that is nearest */
  sitter: () => Sitter;
  /** the picture has come out right */
  proud: () => void;
}

/**
 * The picture in the foam of a latte at the café. Every cup is a try at the player's own dog or cat, and every one is
 * better than the last; after the fifth it is the leaf again, and only now and then the animals. It floats on the coffee and
 * goes down with it (food.ts).
 */
export class Foam {
  readonly mesh: THREE.Mesh;
  host: FoamHost | null = null;
  /** somebody has a picture of their own for this cup (stories/Latte.ts): draws it and returns true */
  own: ((g: CanvasRenderingContext2D, dish: Dish) => boolean) | null = null;
  private canvas = document.createElement('canvas');
  private map: THREE.CanvasTexture;
  private wait = 0;

  constructor() {
    this.canvas.width = this.canvas.height = 512;
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.map.anisotropy = 4;
    const g = new THREE.CircleGeometry(RADIUS, 48).rotateX(-Math.PI / 2).translate(0, TOP + 0.0004, 0);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.map, color: 0xdcdcdc, roughness: 0.38 }));
    this.mesh.name = 'foam';
    paintFoam(this.canvas.getContext('2d')!, 'dog', 0, 1);          // so that the first cup finds everything on the graphics card
  }

  /** A latte is put on a table of `building`. */
  serve(building: string, dish: Dish): void {
    const h = this.host;
    this.mesh.visible = false; this.wait = 0;
    if (!h || building !== 'cafe') return;
    if (this.own?.(this.canvas.getContext('2d')!, dish)) { this.map.needsUpdate = true; this.mesh.visible = true; return; }
    const cup = h.store.add('foam.cups'), after = cup - SKILL.length;
    if (cup === 1) h.store.set('foam.who', h.sitter() === 'cat' ? 1 : 0);
    if (after > 0 && after % 4 !== 3) return;
    const first = h.store.get('foam.who') === 1, cat = after > 0 && after % 8 === 3 ? !first : first;
    paintFoam(this.canvas.getContext('2d')!, cat ? 'cat' : 'dog', SKILL[Math.min(cup, SKILL.length) - 1], cup * 7 + 4);
    this.map.needsUpdate = true;
    this.mesh.visible = true;
    if (after === 0) this.wait = 1.6;
  }

  update(dt: number): void {
    if (this.wait > 0 && (this.wait -= dt) <= 0) { this.host?.store.add('foam.perfect'); this.host?.proud(); }
  }
}
