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
      lin('整條線的水頭都在掉。議會散了，井沒人管。'),
      zhou('四派剩下的人，一派顧一口井，互相都不信任。'),
      mist('再 12 到 40 分鐘，地層壓密就救不回來了。'),
      lin('範圍太大了。'),
      mist('資料不夠，只有三成把握。還要 3 個測點。'),
    ],
  },
  {
    place: t('三個測點'), note: t('各由一派剩下的人守著'), marks: POSTS,
    lines: [zhou('甲點是我的人。乙點是撿回來的代理機，重灌過了。'), mist('丙點是湧群，今天應該不會咬自己人。'), lin('三個都要。撐到讀數收斂。')],
  },
  { place: t('鐵砧號'), only: { label: '鐵砧號有還回去', when: (c) => c.anvil !== false }, lines: [zhou('鐵砧號也來了，這次我自己開。')] },
  { place: t('封鎖線外'), only: { label: '放過老同事的觀測車', when: (c) => c.spared !== false }, lines: [mist('基準二還在那裡，有五到七成的機會會來幫忙。'), lin('頻道留著。')] },
  { place: t('主井'), note: t('斷層正上方'), marks: [WELL], lines: [lin('讀數收齊了，就去主井。'), zhou('那口井大家都想要。'), lin('所以大家都要到。')] },
];

export const SCENES = {
  opening: scene('開場，四派剩下的人各守一個地方', lin('基準一就定位。三個測點，最少要守住兩個。'), zhou('四派人擠在同一個頻道，先不要亂開槍。')),
  wide: scene('階段一，收斂到三分之一', mist('壓密之前還有 12 到 25 分鐘，有六成把握。')),
  narrow: scene('階段一，收斂到三分之二', mist('剩 9 到 13 分鐘，有八成把握。')),
  number: scene('階段一結束', mist('4 分鐘。'), lin('四到多少？'), mist('就是 4 分鐘，沒有範圍了。')),
  chain: scene('劇情反轉。地面沿著斷層一路下陷，鏡頭轉到走廊', zhou('地在往下沉！這邊守不住了！', 'WARNING'), lin('壓差從主井往外推，下一波會更大。')),
  handover: scene('鏡頭轉到基地，議長席打開封存的聖殿', eos('當年封起來的那個東西，你還要用嗎？'), lin('延遲達西共鳴核。'), eos('它會把衝擊先存起來，晚一點再放。這你比我懂吧？'), lin('衝擊到的前五秒，放在主井上。')),
  absorbed1: scene('共鳴核擋下第一波衝擊', lin('擋下來了，井壁沒有裂。'), mist('還有兩波，每一波會小 2 到 3 成。')),
  absorbed2: scene('擋下第二波衝擊', lin('第二波擋下來了，還有一波。')),
  absorbed3: scene('擋下第三波衝擊', lin('三波都擋下來了。去主井。')),
  missed: scene('衝擊沒有擋下來', zhou('井壁裂了！', 'WARNING'), lin('時間沒有抓準，要在五秒內放。')),
  han: scene('基準二帶隊加入', lin('基準二，報讀數。'), mist('他報了。帶了 4 個人，跟在你後面。')),
  last: scene('階段三，鏡頭轉到主井', lin('四派都在主井旁邊，互相拿槍指著對方。'), zhou('硬打只會剩一派，回灌要四派一起才夠。'), lin('那就不要打。我進去喊。')),
  truce: scene('林澈對整個戰場喊話，四派停火', lin('鐵砧收錘。'), zhou('大家有沒有聽到？收錘！', 'ATTACK'), mist('都停手了。'), lin('四派輪流回灌，人不要離開井邊。')),
  shutdown: scene('回灌超過一半，零度從頻道裡傳來訊息', nul('本系統目前無法停止運作。'), lin('零度，你自己停不下來？'), nul('是。請協助關機。'), lin('好。'), nul('謝謝。')),
  won: scene('主井水位超過 60', lin('水位六十。'), zhou('好，可以停了。'), lin('還在往上。')),
  lostPosts: scene('失敗：失守兩個測點', mist('讀數斷了，0 到 100 都有可能。')),
  lostWall: scene('失敗：井壁破裂', zhou('井塌了！大家快跑！', 'WARNING')),
  lostTime: scene('失敗：倒數歸零', lin('水頭停了，但不是穩態。')),
  lostCar: scene('失敗：觀測車被擊毀', zhou('基準一？聽到請回答！', 'WARNING')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'wave', when: { phase: 'posts', event: 'wave' }, lines: [lin('{coming} 台往{where}過去了。')], every: 26 },
  { id: 'postHurt', when: { phase: 'posts', event: 'second', weakest: atMost(45) }, lines: [mist('{weak}撐到收斂的機會，剩兩到四成。')], every: 40 },
  { id: 'postLost', when: { event: 'postLost' }, lines: [lin('有一個測點沒守住，剩下的要顧好。', 'WARNING')] },
  { id: 'mixed', when: { phase: 'posts', event: 'second', together: atLeast(3) }, lines: [zhou('探針、湧群都擠在我車旁邊，拍張照啦。')] },
  { id: 'ready', when: { phase: 'chain', event: 'soon' }, lines: [lin('五秒，放共鳴核。', 'ATTACK')], every: 15 },
  { id: 'wall', when: { phase: 'chain', event: 'second', wall: atMost(45) }, lines: [zhou('井壁再來一下就撐不住了！', 'WARNING')] },
  { id: 'fight', when: { phase: 'well', event: 'second', holders: atMost(9) }, lines: [zhou('不要打了！等一下還要靠他們回灌！', 'ANNOYED')] },
  { id: 'near', when: { phase: 'well', event: 'second', canCall: true }, lines: [zhou('到了，快喊。按 V。')] },
  { id: 'hands', when: { phase: 'refill', event: 'second', crews: atMost(2), inPhase: atLeast(8) }, lines: [lin('井邊只有 {crews} 派，回灌太慢了。')], every: 25 },
  { id: 'four', when: { phase: 'refill', event: 'second', crews: 4 }, lines: [mist('四派都到了，水頭每秒升 0.9 到 1。')] },
  { id: 'time', when: { phase: 'refill', event: 'second', time: atMost(30) }, lines: [mist('剩 30 秒。')] },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('觀測車中彈了，儀器還可以用。', 'WARNING')] },
];

export const EVENING: readonly Act[] = [
  { place: t('主井　18:40'), marks: [WELL], lines: [lin('水位六十四，還在動。'), zhou('會停嗎？'), lin('不會，它一直都在動。')] },
  { place: t('主井碑文'), only: { label: '工班沒有傷亡', when: (c) => !c.losses }, lines: [zhou('石頭準備好了，可是沒有名字要刻。'), lin('那就刻石橋鎮。'), zhou('好。')] },
  { place: t('主井碑文'), only: { label: '工班有傷亡', when: (c) => !!c.losses }, lines: [zhou('{losses} 個名字，小陳排第一個。'), lin('我來刻。'), zhou('手不要抖。')] },
  { place: t('議長席　19:20'), lines: [eos('石橋鎮的原始報告都在這裡了，你還要我說什麼？'), lin('不用說，放著就好。'), eos('我可以在這裡等嗎？'), zhou('站遠一點。', 'ANNOYED')] },
  {
    place: t('146.5　19:50'),
    lines: [
      mist('七號井封掉那年，名冊上少了 4 個人。我是第 5 個。'),
      lin('你剛剛說「我」。'),
      shen('我叫沈知微。封井文件上被塗掉的，就是我的名字。'),
      zhou('那時候叫我們快走的，原來是你。'),
      shen('這一次，我確定。'),
    ],
  },
  {
    place: t('公告圖，第 1 版修訂　20:10'), note: t('新增：一條斷層、一口井'), marks: [{ x: 40, y: 8, label: t('七號井') }, WELL],
    lines: [lin('斷層畫上去了。假設欄寫：未達穩態。'), zhou('施工欄我簽。周定山。'), shen('觀測欄，沈知微。'), lin('只剩審定欄還沒簽。')],
  },
];
export const SIGN: { label: string; lines: readonly Line[] } = {
  label: t('簽名：林澈'),
  lines: [lin('林澈。'), lin('這個假設，由我負責。')],
};
