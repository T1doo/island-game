import type { TradeKind } from '../build/catalog';
import type { ItemId } from '../items/defs';

/** What the merchant trades for old coins. The chests of the island hold 1135 in all; everything together costs 1100. */
export interface Good {
  id: string;
  /** old coins */
  price: number;
  /** something to wear, or a piece of furniture for one's own house (its names are in items/defs.ts and build/catalog.ts) */
  wear?: ItemId; furniture?: TradeKind;
  /** what 罗伯 says about it, on the card */
  blurb: string;
}

export const GOODS: Good[] = [
  { id: 'hatDouli', wear: 'hatDouli', price: 30, blurb: '竹篾编的，刷过三遍桐油。大太阳、毛毛雨，它都顶得住。' },
  { id: 'scarfIndigo', wear: 'scarfIndigo', price: 40, blurb: '蓝靛染的，染一遍晒一遍，晒了九遍。越洗越软。' },
  { id: 'pinCamellia', wear: 'pinCamellia', price: 40, blurb: '绒线一瓣一瓣绕出来的山茶，不谢，也不怕海风。' },
  { id: 'glassesRound', wear: 'glassesRound', price: 50, blurb: '城里的说书先生都戴这个。一戴上，话都慢了半拍。' },
  { id: 'vase', furniture: 'vase', price: 60, blurb: '一窑只出了三只，这只最圆。瓶里那几枝梅花，算我送的。' },
  { id: 'shipLamp', furniture: 'shipLamp', price: 80, blurb: '从一条退了役的老船上拆下来的，风浪里没灭过。' },
  { id: 'globe', furniture: 'globe', price: 90, blurb: '我跑过的地方，都在上头摸得着。转一转，停在哪儿都有故事。' },
  { id: 'teaTable', furniture: 'teaTable', price: 100, blurb: '整块老木头做的，壶、杯子、茶宠都配齐了，坐下就能喝。' },
  { id: 'screen', furniture: 'screen', price: 120, blurb: '四扇连成一幅山水，画的人说，他画的是梦里的海湾。' },
  { id: 'rocker', furniture: 'rocker', price: 130, blurb: '弯木头要用蒸汽慢慢弯，急不得。坐上去，人也不急了。' },
  { id: 'shipModel', furniture: 'shipModel', price: 150, blurb: '一位老船匠做了两个冬天。帆是真布，绳子是真绳，一根都没少。' },
  { id: 'gramophone', furniture: 'gramophone', price: 210, blurb: '摇几下就唱，柜子里还有三张唱片。一响起来，满船的人都不说话了。' },
];
