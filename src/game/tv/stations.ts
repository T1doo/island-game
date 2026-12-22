/**
 * What the televisions can show.
 *
 * - `film`: clips that ship with the game. They work without a network and play on the set while you walk about.
 * - `youtube`, `bilibili`: real stations, live, from the channel or room the station itself runs there, in the
 *   player that the platform offers for other sites. Nothing is re-streamed and no signal is taken out of a player:
 *   most stations forbid that. Before adding one, check that the channel is the station's own (verified badge) and
 *   that it lets other sites embed it: `node tools/tv/check.mjs` tests every entry.
 */
export type StationKind = 'film' | 'youtube' | 'bilibili';

export interface Station {
  id: string;
  name: string;
  blurb: string;
  kind: StationKind;
  /** film: file under public/villa; youtube: id of the round-the-clock broadcast; bilibili: room number */
  ref: string;
  /** youtube: the station's channel. Asked for whatever it has live now when the broadcast above has ended. */
  channel?: string;
  /** Shown while the film is on: the licence asks for it. */
  credit?: string;
}
export interface StationGroup { name: string; note: string; stations: Station[] }

const yt = (id: string, name: string, blurb: string, ref: string, channel: string): Station => ({ id, name, blurb, kind: 'youtube', ref, channel });
const bili = (id: string, name: string, blurb: string, room: number): Station => ({ id, name, blurb, kind: 'bilibili', ref: String(room) });
const film = (id: string, name: string, blurb: string, ref: string, credit: string): Station => ({ id, name, blurb, kind: 'film', ref, credit });

export const GROUPS: StationGroup[] = [
  {
    name: '央视 · B 站直播间', note: 'CCTV-13 全天，其他有节目时开播', stations: [
      bili('bcctv13', 'CCTV-13 新闻频道', '新闻 · 全天', 8178490),
      bili('bcctv', '央视新闻', '大事件、慢直播', 21686237),
      bili('byangshipin', '央视频', '赛事、陪看', 21623527),
      bili('bcctv4', 'CCTV-4', '纪录片、活动', 8439930),
      bili('bcctv2', '央视财经', '财经、发布会', 4268448),
      bili('bcctv7', '央视军事', '航展、军营', 27241419),
      bili('bcctv9', '央视纪录', '纪录片', 2874230),
      bili('bcctv17', '央视农业', '田间地头', 23872572),
      bili('bsport', '央视网体育', '比赛', 21681618),
      bili('bcctv6', '电影频道', '电影节、首映', 21685249),
      bili('bpanda', '熊猫频道', '看大熊猫', 5269),
      bili('bcetv', '中国教育电视台', '公开课、节目', 11401398),
    ],
  },
  {
    name: '各地卫视 · B 站直播间', note: '官方直播间，有节目时才开播', stations: [
      bili('bhunan', '湖南卫视', '综艺、音乐', 24153994),
      bili('bzhejiang', '浙江卫视', '综艺、歌会', 24903351),
      bili('bdragon', '东方卫视', '综艺、音乐剧', 544865),
      bili('bjiangsu', '江苏卫视', '综艺、音乐', 903864),
      bili('bbeijing', '北京卫视', '晚会、跨年', 31661532),
      bili('bhenan', '河南卫视', '节日奇妙游', 22861369),
      bili('bshandong', '山东卫视', '戏曲、文化', 6900942),
      bili('bguangdong', '广东卫视', '体育、活动', 3146703),
      bili('bshenzhen', '深圳卫视', '典礼、活动', 710753),
      bili('bjiangxi', '江西卫视', '活动直播', 22463689),
      bili('bdongnan', '东南卫视', '专题节目', 22599899),
      bili('bliaoning', '辽宁卫视', '球赛、活动', 1785940420),
      bili('bshanxi', '山西卫视', '晚会、民歌', 31801996),
      bili('byunnan', '云南广播电视台', '赛事、活动', 26917399),
      bili('bkankan', '看看新闻', '上海 · 新闻', 5090),
      bili('bfivestar', '五星体育', '上海 · 比赛', 22174801),
      bili('bphoenix', '凤凰卫视活动', '典礼、论坛', 26901731),
    ],
  },
  {
    name: '风光 · B 站直播间', note: '中国国家地理的官方慢直播', stations: [
      bili('bsnow', '雪山慢直播', '南迦巴瓦等实景', 22194248),
      bili('bscenic', '景区联播', '各地风景区实景', 27407498),
    ],
  },
  {
    name: '海岛台', note: '不用网络，边走边看', stations: [
      film('bunny', '大雄兔', '森林里的胖兔子', 'tv/ch1.mp4', 'Big Buck Bunny © Blender Foundation · CC BY 3.0'),
      film('llama', '小羊驼', '巴塔哥尼亚的倒霉一天', 'tv/ch2.mp4', 'Caminandes: Gran Dillama © Blender Foundation · CC BY 3.0'),
      film('sintel', '辛特尔', '女孩和小龙，预告片', 'tv/ch3.mp4', 'Sintel © Blender Foundation · CC BY 3.0'),
    ],
  },
  {
    name: '中文电视台', note: 'YouTube 官方直播 · 全天', stations: [
      yt('phoenix', '凤凰卫视', '24 小时直播间', 'Ry--eMIjYLQ', 'UC4vnLYInDvXtLKGOZieMeMw'),
      yt('ctv', '中视新闻', '新闻', 'TCnaIE_SAtM', 'UCmH4q-YjeazayYCVHHkGAMA'),
      yt('pts', '公视新闻', '公共电视', 'hg4nYb3jE9A', 'UCexpzYDEnfmAvPSfG4xbcjA'),
      yt('cts', '华视新闻', '新闻', 'wM0g8EoUZ_E', 'UCDCJyLpbfgeVE9iZiEam-Kg'),
      yt('tvbs', 'TVBS 新闻台', '新闻', '2mCSYvcfhtc', 'UC5nwNW4KdC0SzrhF9BXEYOQ'),
      yt('ebc', '东森新闻', '新闻', 'V1p33hqPrUk', 'UCR3asjvr_WAaxwJYEDV_Bfw'),
      yt('ebcshow', '东森综合台', '综艺', 'cimbpAZUjzw', 'UCet3uxeYnTk3n1acNCNlJgA'),
      yt('set', '三立新闻', '新闻', 'yeYC0mbSIOo', 'UC2TuODJhC03pLgd6MpWP0iw'),
      yt('ftv', '民视新闻', '新闻', 'ylYJSBUgaMA', 'UC2VmWn8dAqkzlQqvy02E1PA'),
      yt('global', '寰宇新闻', '新闻', '6IquAgfvYmc', 'UCp2f7tGJGN6R9Muxipem8Nw'),
      yt('cti', '中天新闻', '新闻', 'vr3XyVCR4T0', 'UC5l1Yto5oOIgRXlI4p4VKbw'),
    ],
  },
  {
    name: '国际电视台', note: 'YouTube 官方直播 · 全天', stations: [
      yt('cgtn', 'CGTN', '英语 · 中国', '0i7n3r01L2U', 'UCgrNz-aDmcr2uuto8_DL2jg'),
      yt('cna', '亚洲新闻台 CNA', '英语 · 新加坡', '-PWMxjBgr0k', 'UC83jt4dlz1Gjl58fzQrrKZg'),
      yt('nhk', 'NHK World', '英语 · 日本', 'IimtbuqYIE8', 'UCSPEjw8F2nQDtmUKPFNF7_A'),
      yt('arirang', '阿里郎电视台', '英语 · 韩国', 'hvVlyZ5GiE8', 'UC-PHIZjV-oX8H7zD1cCN2NQ'),
      yt('dw', '德国之声 DW', '英语 · 德国', 'LuKwFajn37U', 'UCknLrEdhRCp1aegoMqRaCZg'),
      yt('f24', 'France 24', '英语 · 法国', 'HvZt-nh9sGg', 'UCQfwfsi5VrQ8yKZ-UWmAEFg'),
      yt('aje', '半岛电视台', '英语 · 卡塔尔', 'gCNeDWCI0vo', 'UCNye-wNBqNL5ZzHSJj3l8Bg'),
      yt('abcau', 'ABC 澳大利亚', '英语 · 澳大利亚', 'vOTiJkg1voo', 'UCVgO39Bk5sMo66-6o6Spn6Q'),
    ],
  },
  {
    name: '风景', note: 'YouTube 官方直播 · 全天', stations: [
      yt('iss', 'NASA 空间站', '从太空看地球', '1NnJYU17ulc', 'UCLA_DiR1FfKNvjuUpBHmylQ'),
      yt('travel', 'CGTN 中国旅行', '各地风光', 'LJgXwC-AKu8', 'UCgrNz-aDmcr2uuto8_DL2jg'),
    ],
  },
];

export const STATIONS: Station[] = GROUPS.flatMap((g) => g.stations);
export const FILMS: Station[] = STATIONS.filter((s) => s.kind === 'film');
export const stationById = (id: string): Station | undefined => STATIONS.find((s) => s.id === id);
export const PLATFORM = { youtube: 'YouTube', bilibili: 'B 站', film: '' } as const;
