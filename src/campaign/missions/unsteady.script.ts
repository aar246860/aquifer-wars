import type { Line } from '../cast';
import { scene, type Act } from '../director';
import { atLeast, atMost, type Storylet } from '../storylets';
import { eos, lin, mist, nul, zhou, shen } from './voices';
import { t } from '../../i18n';

/** Every word of mission 6; printed in docs/NARRATIVE_BIBLE.md. */
export const POSTS = [{ x: 24, y: 10, label: t('測點甲') }, { x: 20, y: 20, label: t('測點乙') }, { x: 10, y: 27, label: t('測點丙') }] as const;
const WELL = { x: 31, y: 24, label: t('主井') };

export const BRIEFING: readonly Act[] = [
  {
    place: t('146.5　全頻道　05:00'),
    lines: [
      lin('全線水頭往下。議會散了，沒有人管井。'),
      zhou('四派剩下的人，一派守一口。誰也不信誰。'),
      mist('不可逆壓密，還有 12 到 40 分鐘。'),
      lin('區間太寬。'),
      mist('資料不夠，只有三成把握。給我 3 處測點。'),
    ],
  },
  {
    place: t('三處測點'), note: t('各由一派殘部守著'), marks: POSTS,
    lines: [zhou('甲點我的人。乙點是撿回來的代理機，重灌過。'), mist('丙點是湧群，今天應該不會咬自己人。'), lin('三處都要。撐到讀數收斂。')],
  },
  { place: t('鐵砧號'), only: { label: '鐵砧號還了', when: (c) => c.anvil !== false }, lines: [zhou('鐵砧號也來了。這次我自己開。')] },
  { place: t('封鎖線外'), only: { label: '放過了舊同僚的觀測車', when: (c) => c.spared !== false }, lines: [mist('基準二還在原地，五到七成會加入。'), lin('頻道留著。')] },
  { place: t('主井'), note: t('斷層正上方'), marks: [WELL], lines: [lin('讀數到齊，就去主井。'), zhou('那口井誰都想要。'), lin('所以誰都得在場。')] },
];

export const SCENES = {
  opening: scene('開場，四派殘部各守一處', lin('基準一就位。三處測點，至少保住兩處。'), zhou('四種口音，一個頻道。別亂開槍。')),
  wide: scene('階段一，收斂到三分之一', mist('壓密前，12 到 25 分鐘。把握六成。')),
  narrow: scene('階段一，收斂到三分之二', mist('9 到 13 分鐘。把握八成。')),
  number: scene('階段一結束', mist('4。'), lin('四到多少？'), mist('只有 4。沒有區間了。')),
  chain: scene('反轉。地面沿斷層一處接一處下陷，鏡頭移到走廊', zhou('地面在陷！防線守不住了！', 'WARNING'), lin('壓差從主井往外推。下一波更大。')),
  handover: scene('鏡頭移到基地，議長席開啟封存的聖殿', eos('當年封起來的東西，你現在還想要嗎？'), lin('延遲達西共鳴核。'), eos('它能把衝擊存起來，晚一點再還。你比我清楚，對嗎？'), lin('在衝擊到之前五秒，放在主井上。')),
  absorbed1: scene('共鳴核吸住第一波衝擊', lin('吸住了。井壁沒裂。'), mist('再兩波。每一波小 2 到 3 成。')),
  absorbed2: scene('吸住第二波衝擊', lin('第二波。還有一波。')),
  absorbed3: scene('吸住第三波衝擊', lin('三波都接住了。上主井。')),
  missed: scene('衝擊沒有被吸收', zhou('井壁裂了！', 'WARNING'), lin('放早了，或放晚了。')),
  han: scene('基準二帶隊加入', lin('基準二，報讀數。'), mist('他報了。4 個人，跟在你後面。')),
  last: scene('階段三，鏡頭移到主井', lin('主井旁四派都在，槍口互相指著。'), zhou('硬打只會剩一派。回灌得靠四派一起。'), lin('那就別打。我進去喊。')),
  truce: scene('林澈對全戰場喊話，四派停火', lin('鐵砧收錘。'), zhou('全體，聽到沒有？收錘！', 'ATTACK'), mist('都停手了。'), lin('四派輪流回灌。人留在井邊。')),
  shutdown: scene('回灌過半，失控代理機的頻道', nul('請停。請停。請停。'), lin('零度，你停不下來？'), nul('是。請您替我關機。'), lin('好。'), nul('感謝您。')),
  won: scene('主井水位越過 60', lin('六十。'), zhou('停抽。'), lin('還在升。')),
  lostPosts: scene('失敗：兩處測點失守', mist('讀數斷了。區間，0 到 100。')),
  lostWall: scene('失敗：井壁破裂', zhou('井塌了！全部離開！', 'WARNING')),
  lostTime: scene('失敗：倒數歸零', lin('水頭停了。不是穩態。')),
  lostCar: scene('失敗：觀測車損毀', zhou('基準一？講話！', 'WARNING')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'wave', when: { phase: 'posts', event: 'wave' }, lines: [lin('{coming} 台往{where}去。')], every: 26 },
  { id: 'postHurt', when: { phase: 'posts', event: 'second', weakest: atMost(45) }, lines: [mist('{weak}撐到收斂的機會，兩到四成。')], every: 40 },
  { id: 'postLost', when: { event: 'postLost' }, lines: [lin('掉了一處。剩下的不能再掉。', 'WARNING')] },
  { id: 'mixed', when: { phase: 'posts', event: 'second', together: atLeast(3) }, lines: [zhou('探針、湧群跟我車擠一起，該拍張照留念。')] },
  { id: 'ready', when: { phase: 'chain', event: 'soon' }, lines: [lin('五秒。放共鳴核。', 'ATTACK')], every: 15 },
  { id: 'wall', when: { phase: 'chain', event: 'second', wall: atMost(45) }, lines: [zhou('井壁再挨一下就沒了！', 'WARNING')] },
  { id: 'fight', when: { phase: 'well', event: 'second', holders: atMost(9) }, lines: [zhou('別打了！那是等下要一起回灌的人！', 'ANNOYED')] },
  { id: 'near', when: { phase: 'well', event: 'second', canCall: true }, lines: [zhou('到了。喊啊。按 V。')] },
  { id: 'hands', when: { phase: 'refill', event: 'second', crews: atMost(2), inPhase: atLeast(8) }, lines: [lin('井邊只有 {crews} 派。回灌太慢。')], every: 25 },
  { id: 'four', when: { phase: 'refill', event: 'second', crews: 4 }, lines: [mist('四派都在。水頭每秒往上 0.9 到 1。')] },
  { id: 'time', when: { phase: 'refill', event: 'second', time: atMost(30) }, lines: [mist('30。')] },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('車身中彈。儀器還活著。', 'WARNING')] },
];

export const EVENING: readonly Act[] = [
  { place: t('主井　18:40'), marks: [WELL], lines: [lin('水位六十四。還在動。'), zhou('會停嗎？'), lin('不會。它一直都不會。')] },
  { place: t('主井碑文'), only: { label: '工班沒有人傷亡', when: (c) => !c.losses }, lines: [zhou('石頭準備好了，沒有名字要刻。'), lin('刻石橋鎮。'), zhou('好。')] },
  { place: t('主井碑文'), only: { label: '工班有人傷亡', when: (c) => !!c.losses }, lines: [zhou('{losses} 個名字。小陳在第一行。'), lin('我來刻。'), zhou('手別抖。')] },
  { place: t('議長席　19:20'), lines: [eos('石橋鎮的原始報告，都在這裡。你要我說什麼？'), lin('不用說。放著。'), eos('我可以站在這裡等嗎？'), zhou('站遠一點。', 'ANNOYED')] },
  {
    place: t('146.5　19:50'),
    lines: [
      mist('七號井封死那年，名冊上少了 4 個人。我是第 5 個。'),
      lin('你說「我」。'),
      shen('沈知微。封井文件上，被塗掉的那個名字。'),
      zhou('當年喊我們撤的，就是你。'),
      shen('這一次，我確定。'),
    ],
  },
  {
    place: t('公告圖，第 1 版修訂　20:10'), note: t('新增：斷層一條，井一口'), marks: [{ x: 40, y: 8, label: t('七號井') }, WELL],
    lines: [lin('斷層畫上去了。假設欄寫：未達穩態。'), zhou('施工欄，我簽。周定山。'), shen('觀測欄，沈知微。'), lin('剩審定欄。')],
  },
];
export const SIGN: { label: string; lines: readonly Line[] } = {
  label: t('簽名：林澈'),
  lines: [lin('林澈。'), lin('假設由我負責。')],
};
