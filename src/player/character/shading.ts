import * as THREE from 'three';

export interface SoftLight {
  /** how far light wraps round past the shadow line (0 = plain Lambert) */
  wrap: number;
  /** colour of the light in that wrapped band: warm for skin (light that has passed through it), near white for cloth */
  scatter: THREE.ColorRepresentation;
  /** strength of the glow along the silhouette, in units of ambient light */
  rim: number;
  rimPower: number;
}

const DIRECT = /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/;
const OUT = 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;';

/**
 * Gives a standard material softer, more organic lighting: the sun wraps a little way round the form with a tinted
 * band at the shadow line (cheap subsurface scattering for skin, softness for cloth), and edges facing away
 * from the camera pick up some sky light. Falls back to the plain material if three.js changes its shader source.
 */
export function softLight<T extends THREE.MeshStandardMaterial>(material: T, o: SoftLight): T {
  const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
  if (!DIRECT.test(chunk)) return material;
  // the wrapped light goes to the diffuse term only: the specular term divides by N·L and N·V and would blow up on the dark edge
  const lights = chunk.replace(DIRECT, `
	float rawNL = dot( geometryNormal, directLight.direction );
	float dotNL = saturate( rawNL );
	float wrapNL = saturate( ( rawNL + uSoftWrap ) / ( 1.0 + uSoftWrap ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += uSoftScatter * ( wrapNL - dotNL ) * pow2( 1.0 - dotNL ) * directLight.color * BRDF_Lambert( material.DIFFUSE );`
    .replace('DIFFUSE', chunk.includes('material.diffuseContribution') ? 'diffuseContribution' : 'diffuseColor'));
  const uniforms = { uSoftWrap: { value: o.wrap }, uSoftScatter: { value: new THREE.Color(o.scatter) }, uSoftRim: { value: new THREE.Vector2(o.rim, o.rimPower) }, uSoftGlow: { value: new THREE.Color(0, 0, 0) }, uSoftInside: { value: 0 } };
  material.userData.inside = uniforms.uSoftInside;         // the lining of a garment is left out this near to the camera, its outside (the hem of a collar) at half that (first person)
  material.userData.lamp = uniforms.uSoftGlow.value;      // light from lamps that are baked into a room (see the goalkeeper in game/football)
  material.onBeforeCompile = (shader) => {
    if (!shader.fragmentShader.includes(OUT)) return;
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', 'uniform float uSoftWrap;\nuniform vec3 uSoftScatter;\nuniform vec2 uSoftRim;\nuniform vec3 uSoftGlow;\nuniform float uSoftInside;\n' + lights)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n#ifdef DOUBLE_SIDED\n\tif ( length( vViewPosition ) < ( gl_FrontFacing ? uSoftInside * 0.55 : uSoftInside ) ) discard;\n#endif')
      .replace(OUT, OUT + `
	float softRim = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), uSoftRim.y );
	outgoingLight += reflectedLight.indirectDiffuse * softRim * uSoftRim.x;
	outgoingLight += diffuseColor.rgb * uSoftGlow * ( 0.72 + 0.28 * normal.y );`);
  };
  material.customProgramCacheKey = () => 'soft-light-5';
  return material;
}
