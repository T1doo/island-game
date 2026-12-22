import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildDecals } from './decals';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { joinShadows, shadowOnly } from '../../render/joinShadows';
import { dressVehicle, farMesh, type VehicleMaterials } from './materials';
import { SPECS } from './specs.gen';

export type VehicleKind = 'car' | 'heli' | 'boat';

/** A vehicle put together from its nodes, with the moving parts picked out. */
export interface VehicleModel {
  kind: VehicleKind;
  root: THREE.Group;
  /** the full model, and one light mesh that takes its place far away (see `setFar`) */
  near: THREE.Group;
  far: THREE.Mesh;
  /** the light mesh as a shadow only, and what throws the full one (see `setShadow`) */
  shade: THREE.Mesh; casters: THREE.Object3D[];
  mats: VehicleMaterials;
  /** car: front left, front right, rear left, rear right; each `spin` turns about X inside its `mount` (steering, suspension) */
  wheels: { mount: THREE.Group; spin: THREE.Object3D; rest: THREE.Vector3 }[];
  steer: THREE.Object3D | null;
  rotor: THREE.Object3D | null;
  tailRotor: THREE.Object3D | null;
  /** blurred disc shown instead of the blades at speed */
  disc: THREE.Mesh | null;
  motors: THREE.Object3D[];
  props: THREE.Object3D[];
}

let pack: Promise<THREE.Group> | null = null;
/** The vehicle models (public/models/vehicles.glb), loaded once on first use. */
export function loadVehiclePack(): Promise<THREE.Group> {
  return pack ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${import.meta.env.BASE_URL}models/vehicles.glb`).then((g) => g.scene);
}

const STEER_AXIS = new THREE.Vector3();

export function buildVehicle(kind: VehicleKind, pack: THREE.Group, paint?: THREE.ColorRepresentation, paint2?: THREE.ColorRepresentation, variant = 0): VehicleModel {
  const root = new THREE.Group(), near = new THREE.Group();
  root.name = kind;
  root.add(near);
  const take = (name: string): THREE.Object3D => {
    const src = pack.getObjectByName(name);
    if (!src) throw new Error(`vehicles.glb has no node ${name}`);
    return src.clone(true);
  };
  const m: VehicleModel = { kind, root, near, far: null as unknown as THREE.Mesh, shade: null as unknown as THREE.Mesh, casters: [], mats: { all: new Map(), lamps: [] }, wheels: [], steer: null, rotor: null, tailRotor: null, disc: null, motors: [], props: [] };
  near.add(take(`${kind}_body`));
  if (kind === 'car') {
    const spec = SPECS.car;
    spec.wheels.forEach(([x, y, z]) => {
      const mount = new THREE.Group(), spin = take('car_wheel');
      mount.position.set(x, y, z);
      spin.position.set(0, 0, 0);
      const side = new THREE.Group();          // the model's outer face is +X: turn it round for the right-hand side
      if (x < 0) side.rotation.y = Math.PI;
      side.add(spin); mount.add(side); near.add(mount);
      m.wheels.push({ mount, spin, rest: mount.position.clone() });
    });
    m.steer = take('car_steer');
    near.add(m.steer);
  } else if (kind === 'heli') {
    m.rotor = take('heli_rotor'); m.tailRotor = take('heli_tail');
    root.add(m.rotor, m.tailRotor);
  } else {
    for (const s of ['l', 'r']) {
      const motor = take(`boat_motor_${s}`), prop = take(`boat_prop_${s}`);
      // the propeller hangs on its motor so it turns with it
      prop.position.sub(motor.position);
      motor.add(prop); near.add(motor);
      m.motors.push(motor); m.props.push(prop);
    }
    m.steer = take('boat_steer');
    near.add(m.steer);
  }
  m.mats = dressVehicle(root, kind === 'car', paint, paint2);
  const signs = buildDecals(kind, variant);
  for (const { on, mesh } of signs.meshes) (on ? root.getObjectByName(on)! : near).add(mesh);
  m.mats.lamps.push(...signs.lamps);
  joinShadows(root);
  m.far = farMesh(take(`${kind}_far`), m.mats);
  m.far.visible = false;
  near.traverse((o) => { if (o.castShadow) m.casters.push(o); });
  m.shade = shadowOnly(m.far.geometry);
  m.shade.visible = false;
  root.add(m.far, m.shade);
  return m;
}

/** Show the light mesh instead of the full model. */
export function setFar(m: VehicleModel, far: boolean): void { m.near.visible = !far; m.far.visible = far; }

/** The full model a few steps away: `light` lets the light mesh throw its shadow, which is a tenth of the triangles and looks the same. */
export function setShadow(m: VehicleModel, light: boolean): void {
  if (m.shade.visible === light) return;
  m.shade.visible = light;
  for (const o of m.casters) o.castShadow = !light;
}

/** Turn the steering wheel to `angle` radians about its column. */
export function turnSteering(m: VehicleModel, angle: number): void {
  if (!m.steer) return;
  const a = m.kind === 'car' ? SPECS.car.steerAxis : SPECS.boat.steerAxis;
  m.steer.quaternion.setFromAxisAngle(STEER_AXIS.set(a[0], a[1], a[2]), angle);
}
