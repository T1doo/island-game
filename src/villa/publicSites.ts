import { BARE, HOUSES, ofHouse, VILLAGE, YARDS } from '../world/village/plan';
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
  {
    // 冲浪小屋 with 浪花吧: a thatched surf house of three floors where the trail reaches the surf beach, looking east over the breakers
    id: 'surf', name: '冲浪小屋', x: 510, z: 48, rot: 1, pad: 2.5, floor: 0.55,
    flat: [-17, -7.4, 12, 10.6], blend: 5,
    bare: [[-16, -7, 11.4, 12], [-17.2, -2, -15.8, 3], [-22, -2, -16.8, 3], [-24.2, -1.6, -21.4, 26.8]],
    pits: [], clear: [[-14, 11, 11, 32], [-22, -2, -15, 9]], lamp: 0.8,
  },
  {
    // 篝火木屋: an A-frame of three levels behind the camp, its glass gable looking over the fire to the bay; open cookhouse beside it
    id: 'camp', name: '篝火木屋', x: -66, z: 158, rot: 0, pad: 3.45, floor: 0.6,
    flat: [-8.8, -7.6, 14, 4], blend: 4, rounds: [[4, 17, 5.2, 2.62, 3.5, 3.95]],
    bare: [[-8, -7.2, 8, 8.7], [7.8, -1.2, 14, 8.7], [-2.6, 8.4, 2.6, 13], [-5, -9, -2.4, -6], [0, 13, 8, 21], [-1, 14.6, 9, 19.4]],
    pits: [], clear: [[-8, 8, 14, 12], [-2, 12, 10, 22]], lamp: 0.8,
  },
  {
    // 栖云小筑: three storeys hung on the south cliff beside the summit trail, just before the rope bridge. All of it stands in
    // the air on beams and posts, so the ground stays as it is; the porch lies level with the boards of the trail
    id: 'perch', name: '栖云小筑', x: 96.9, z: -144.85, rot: 0, pad: 149.6, floor: 0.3,
    flat: [0, 0, 0, 0], blend: 0, bare: [], pits: [], clear: [[-6, -5, 6, 6]], daylight: 0.22,
    air: [[-5, -4.4, 3.95, 3.95, 0], [-3.95, -2.85, 3.95, 4.1, -3]],
  },
  {
    // 林风阁: an open pavilion of two floors in the forest clearing, looking east over the lawn; a pergola leads to the trail
    id: 'grove', name: '林风阁', x: -95, z: 106, rot: 1, pad: 11.2, floor: 0.45,
    flat: [-6.9, -7, 6.9, 19.2], blend: 3.5,
    bare: [[-6.4, -6.4, 6.4, 6.4], [-2, 6.4, 2, 7.4], [-7.4, -1.6, -6.4, 1.6], [-1.55, 7.3, 1.55, 20.8]],
    pits: [], clear: [[-8, -8, 8, 20]], lamp: 0.8,
  },
  {
    // 听松书屋: a study of two storeys with a walled court and a lotus pond, half way up the mountain opposite 半山亭;
    // its stone steps come down to the summit trail. The knoll before the pond is taken down for
    // the view; three hollows in a row take the steps through the slope below the gate,
    // and a pit under the first flight keeps the pad's earth off the upper steps
    id: 'study', name: '听松书屋', x: -69, z: -123.5, rot: 3, pad: 79.18, floor: 0.59,
    flat: [-6.6, -9.6, 11.9, 8.6], blend: 2.6, rounds: [[7.6, 13.2, 4.2, 77.6, 3, 0], [0, 11.6, 1.7, 77.5, 2.2, 0], [0, 15.2, 1.7, 76.1, 2.2, 0], [0, 19, 1.7, 74.5, 2, 0]],
    bare: [[-6.4, -9.6, 11.7, 8.5], [-1.5, 8, 1.5, 22.4]],
    pits: [[3.4, 0, 11.6, 8.2, 1.5], [-1.7, 7.7, 1.7, 12, 1.1]], clear: [[-4, 8, 4, 23], [3, 8, 12, 16]], daylight: 0.24,
  },
  {
    // 云岫茶舍: the tea house on top of the tea hill, looking over its terraces to the sea; roasting room in the west wing, a small pavilion among the rows
    id: 'teahill', name: '云岫茶舍', x: 384, z: 118, rot: 0, pad: 19.9, floor: 0.5,
    flat: [-13.4, -7.4, 9.6, 13], blend: 4,
    bare: [[-12.6, -6.4, 8.2, 6.2], [-7.2, 6, 7.2, 13], [-13.4, 3.6, -8, 6.6], [29.6, -2, 35.2, 4]],
    pits: [], clear: [[-14, -10, 10, -7], [-14, 2, -6, 12]], lamp: 0.75, daylight: 0.23,
  },
  {
    // 溪山窑: a pottery of three brick vaults and three storeys in the hollow east of the river, its glass front to the west; the
    // walled court lies before it, the dragon kiln climbs the hill to the north (its slope: src/world/pottery/ground.ts)
    id: 'pottery', name: '溪山窑', x: 232, z: 104, rot: 3, pad: 10.8, floor: 0.3,
    flat: [-19.5, -15.4, 13.6, 18], blend: 6,
    bare: [[-12, -15, 13, 8], [-15.6, 6.6, 13.4, 18], [-46, 9, -15, 14.2]],
    pits: [], clear: [[-19, -20, 14, -15], [-16, 17, 14, 26]], lamp: 0.8, daylight: 0.23,
  },
  {
    // 云汤山居: a hot spring above the north cliff. House of two storeys, an open pool between boulders under the rock and a
    // covered bath on posts over the slope; one comes in from the summit trail through a gate in a bamboo fence
    id: 'spring', name: '云汤山居', x: -42.3, z: -312.3, rot: 2, pad: 84.34, floor: 0.61,
    flat: [-11, -8.9, 10, 6.7], blend: 1.8, rounds: [[3.4, -10, 1.6, 84.3, 1.6, 0]],
    bare: [[-11.1, -9, 10, 7], [1.8, -10.6, 5, -8.4], [-9.2, 6.4, -2.8, 9.8]],
    pits: [[1.6, -2.7, 9.0, 5.7, 1.9]], clear: [[-12, -10, 11, 8], [0, -14, 6, -8], [-10, 6, -2, 13]], daylight: 0.24,
  },
  {
    // 观星台: the observatory on the north-east shoulder: a hall with a domed room and an open deck on top, an armillary sphere in
    // the court; steps lead down to the summit trail in the west
    id: 'star', name: '观星台', x: 142.5, z: -281, rot: 2, pad: 100.69, floor: 0.61,
    flat: [-9.5, -5.8, 8.9, 6.5], blend: 2.2, rounds: [[10.4, -2, 1.5, 99.7, 1.6, 0], [12.3, -2, 1.5, 98.7, 1.6, 0], [14.2, -2, 1.5, 97.7, 1.4, 0]],
    bare: [[-9.4, -5.8, 8.8, 6.4], [8.8, -3.6, 15.2, -0.4]],
    pits: [], clear: [[-11, -7, 11, 22], [8, -5, 16, 1], [10, 0, 19, 16]], daylight: 0.24,
  },
  {
    // 半山村: the eight cottages of the islanders round a square with a well and a big tree, between the café and the river. One
    // building of the toolkit; its yards and lanes: src/world/village
    id: 'village', name: '半山村', x: VILLAGE.x, z: VILLAGE.z, rot: 0, pad: VILLAGE.y, floor: 0, ground: true,
    flat: [-24.4, -23.4, 24.4, 25.4], blend: 0, bare: BARE, pits: [], clear: YARDS, lamp: 0.8, shown: 125, welded: true,
    zones: HOUSES.map((h) => { const [ax, az] = ofHouse(h, -h.w - 0.35, -h.d - 0.35), [bx, bz] = ofHouse(h, h.w + 0.35, h.d + 0.35); return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)]; }),
  },
];
