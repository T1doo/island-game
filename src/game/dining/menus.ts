/**
 * What the island's restaurant, café and bars serve. The painted menu boards (tools/villa/make_signs.py) list the same
 * dishes: change both together. The id names the dish's model in
 * tools/villa/dishes.py.
 */
export type DishKind = 'food' | 'drink';

export interface Dish {
  id: string;
  /** the model it is served as, when that is another dish's */
  model?: string;
  name: string;
  kind: DishKind;
  /** how many bites or sips it lasts */
  serves: number;
  blurb: string;
  /** said when the last of it is gone */
  done: string;
}

export interface Menu { title: string; sub: string; sections: { name: string; dishes: Dish[] }[] }

const food = (id: string, name: string, blurb: string, done: string, serves = 5): Dish => ({ id, name, kind: 'food', serves, blurb, done });
const drink = (id: string, name: string, blurb: string, done: string, serves = 4): Dish => ({ id, name, kind: 'drink', serves, blurb, done });

const smoothie = drink('smoothie', '芒果冰沙', '现打芒果加碎冰，插一片柠檬', '冰沙见底了，透心凉');

export const MENUS: Record<string, Menu> = {
  rest: {
    title: '望潮餐厅', sub: '今日菜单',
    sections: [
      { name: '主菜', dishes: [
        food('curry', '椰香咖喱虾', '椰奶咖喱煨大虾，配一碗米饭', '咖喱拌饭一粒都没剩'),
        food('fish', '清蒸石斑鱼', '早上刚到的石斑，葱丝热油一浇', '鱼肉又嫩又鲜，只剩一副鱼骨'),
        food('rice', '海鲜炒饭', '虾仁、青豆和鸡蛋，粒粒分明', '炒饭吃得干干净净'),
        food('steak', '炭烤牛排', '炭火烤到五分熟，配薯条和西兰花', '牛排吃完了，满嘴炭香'),
      ] },
      { name: '甜品和饮品', dishes: [
        food('fruit', '热带水果沙拉', '芒果、火龙果、奇异果和西瓜', '水果沙拉吃完了，清清爽爽', 4),
        smoothie,
        drink('coconut', '冰镇椰子汁', '冰过的椰子水，一口下去全是海岛味', '椰子汁喝完了，真解渴'),
        drink('tea', '茉莉花茶', '一壶清香的热茶，慢慢喝', '茶喝完了，满口花香'),
      ] },
    ],
  },
  cafe: {
    title: '山茶咖啡馆', sub: '咖啡和甜点',
    sections: [
      { name: '咖啡', dishes: [
        drink('latte', '拿铁咖啡', '绵密的奶泡上拉了一片叶子', '拿铁喝完了，杯底还有一圈奶泡'),
        drink('americano', '美式咖啡', '深烘豆子，味道干净', '美式喝完了，人也精神了'),
        drink('matcha', '抹茶拿铁', '抹茶配热牛奶，微微的苦', '抹茶拿铁喝完了，回味很长'),
      ] },
      { name: '冷饮', dishes: [
        drink('lemontea', '冰柠檬茶', '红茶加冰，漂着两片柠檬', '柠檬茶喝完了，只剩冰块叮当响'),
        smoothie,
      ] },
      { name: '甜点', dishes: [
        food('cake', '草莓蛋糕', '奶油夹层，顶上一颗草莓', '蛋糕吃完了，草莓留到了最后一口', 3),
        food('tiramisu', '提拉米苏', '咖啡泡过的手指饼干，撒满可可粉', '提拉米苏吃完了，嘴角还有可可粉', 3),
        food('croissant', '牛角面包', '刚出炉，外皮酥得掉渣', '牛角面包吃完了，桌上全是酥皮', 3),
      ] },
    ],
  },
  tea: {
    title: '山中茶席', sub: '茶单',
    sections: [
      { name: '茶', dishes: [
        drink('gaiwan', '盖碗云雾茶', '望海峰半山腰的绿茶，茶叶在碗里慢慢舒开', '茶喝完了，嘴里慢慢回甘'),
        drink('tea', '茉莉花茶', '一壶清香的热茶，慢慢喝', '茶喝完了，满口花香'),
      ] },
      { name: '茶点', dishes: [
        food('osmanthus', '桂花糕', '糯米粉蒸的，上面冻着一层桂花蜜', '桂花糕吃完了，手指上都是桂花香', 4),
        food('tangyuan', '酒酿圆子', '小圆子浮在热甜酒酿里，撒一把桂花', '圆子吃完了，连汤都喝光了', 4),
      ] },
    ],
  },
  bar: {
    title: '吧台', sub: '酒水单',
    sections: [
      { name: '特调', dishes: [
        drink('sunset', '落日特调', '橙汁和石榴糖浆，颜色像傍晚的海', '落日特调喝完了，晚霞还在'),
        drink('lagoon', '蓝色泻湖', '蓝得像翡翠泻湖，杯口一片柠檬', '蓝色泻湖喝完了，冰凉酸甜'),
        drink('colada', '椰林飘香', '椰奶和菠萝打在一起，杯边插一角菠萝', '椰林飘香喝完了，满口椰香'),
        drink('orange', '鲜榨橙汁', '现榨的，不加糖', '橙汁喝完了，很新鲜'),
      ] },
      { name: '小食', dishes: [
        food('platter', '热带果盘', '西瓜、菠萝、橙子和葡萄', '果盘吃得只剩瓜皮', 5),
        food('fries', '炸薯条', '刚出锅，配番茄酱', '薯条吃完了，手指上都是盐', 5),
      ] },
    ],
  },
  surfbar: {
    title: '浪花吧', sub: '光脚也欢迎',
    sections: [
      { name: '冰的', dishes: [
        drink('coconut', '冰镇椰子汁', '冰过的椰子水，一口下去全是海岛味', '椰子汁喝完了，真解渴'),
        smoothie,
        drink('colada', '椰林飘香', '椰奶和菠萝打在一起，杯边插一角菠萝', '椰林飘香喝完了，满口椰香'),
        drink('lagoon', '蓝色泻湖', '蓝得像翡翠泻湖，杯口一片柠檬', '蓝色泻湖喝完了，冰凉酸甜'),
      ] },
      { name: '垫肚子', dishes: [
        food('platter', '热带果盘', '西瓜、菠萝、橙子和葡萄', '果盘吃得只剩瓜皮', 5),
        food('fries', '炸薯条', '冲完浪来一份，配番茄酱', '薯条吃完了，手指上都是盐', 5),
      ] },
    ],
  },
  hotel: {
    title: '长浪滩酒店', sub: '早餐厅',
    sections: [
      { name: '早餐', dishes: [
        food('croissant', '牛角面包', '早上现烤，外皮酥得掉渣', '牛角面包吃完了，桌上全是酥皮', 3),
        food('fruit', '热带水果沙拉', '芒果、火龙果、奇异果和西瓜', '水果沙拉吃完了，清清爽爽', 4),
        food('rice', '海鲜炒饭', '虾仁、青豆和鸡蛋，粒粒分明', '炒饭吃得干干净净'),
        food('cake', '草莓蛋糕', '奶油夹层，顶上一颗草莓', '蛋糕吃完了，草莓留到了最后一口', 3),
      ] },
      { name: '热饮', dishes: [
        drink('latte', '拿铁咖啡', '绵密的奶泡上拉了一片叶子', '拿铁喝完了，杯底还有一圈奶泡'),
        drink('americano', '美式咖啡', '深烘豆子，味道干净', '美式喝完了，人也精神了'),
      ] },
      { name: '冷饮', dishes: [
        drink('orange', '鲜榨橙汁', '现榨的，不加糖', '橙汁喝完了，很新鲜'),
        drink('coconut', '冰镇椰子汁', '冰过的椰子水，一口下去全是海岛味', '椰子汁喝完了，真解渴'),
      ] },
    ],
  },
};
