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
  {
    // 山茶咖啡馆: three storeys stepping back on the slope above the pier path; the steps lead down a garden path to it
    id: 'cafe', name: '山茶咖啡馆', x: 62, z: 130, rot: 0, pad: 8.7, floor: 0.4,
    flat: [-17.6, -9.8, 14.6, 9], blend: 7,
    bare: [[-12.4, -8.4, 12.4, 8], [-13.2, 8, 13.2, 17.4], [-16.8, -0.8, -12, 7.2], [-1.6, 17, 1.6, 46]],
    pits: [], clear: [[-14, 8, 14, 18], [-15, 17, 15, 45]], lamp: 0.72,
  },
  {
    // 长浪滩酒店: four storeys and a roof bar on the surf beach, looking east over the breakers; pool terrace in front
    id: 'hotel', name: '长浪滩酒店', x: 492, z: 135, rot: 1, pad: 2.7, floor: 0.5,
    flat: [-20, -9.6, 20, 25], blend: 8,
    bare: [[-18.4, -2.9, 18.4, 8], [-2.4, -8.4, 2.4, -2.8], [-19.2, 8, 19.2, 24.2], [2.8, 24, 9.2, 27.5]],
    pits: [[-13.3, 12.3, 1.3, 19.7, 1.6]], clear: [[-20, 25, 20, 48]], lamp: 0.72,
  },
];
