import type { VillaSite } from './sites';

/**
 * Public buildings (restaurant, café, hotel). They are made with the villa toolkit and loaded by the same code,
 * so each one is simply another site. Kept apart from the villas so the two lists can grow independently.
 */
export const PUBLIC_SITES: VillaSite[] = [
  {
    // 望潮餐厅: three storeys and a roof terrace at the east end of Crescent Bay; the timber deck stands over the beach
    id: 'rest', name: '望潮餐厅', x: 150, z: 246, rot: 0, pad: 1.6, floor: 0.5,
    flat: [-17.2, -14.4, 17.2, 8.6], blend: 7,
    bare: [[-16.4, -10.4, 16.4, 8.2], [-18.2, 8, 18.2, 22.2], [-5.6, -14.4, 2.6, -10]],
    pits: [], lamp: 0.72,
  },
];
