import * as THREE from 'three';
import type { V3 } from './poses';

/** Where the lips meet, measured from the head joint with the model upright (metres in the model's own units: left, up, forward). */
export function mouthOf(model: THREE.Object3D): V3 {
  model.updateMatrixWorld(true);
  const body = model.getObjectByName('Body') as THREE.Mesh, head = model.getObjectByName('Head')!.getWorldPosition(new THREE.Vector3());
  const p = body.geometry.getAttribute('position');
  // the mouth is a real opening in the mesh: its floor and roof lie a couple of centimetres behind the lips on the middle line
  let y = 0, n = 0, z = 0;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.004 && p.getZ(i) > 0.06 && p.getZ(i) < 0.08 && Math.abs(p.getY(i) - head.y - 0.028) < 0.012) { y += p.getY(i); n++; }
  y = n ? y / n : head.y + 0.028;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.004 && Math.abs(p.getY(i) - y) < 0.006) z = Math.max(z, p.getZ(i));
  return [0, y - head.y, z - head.z];
}
