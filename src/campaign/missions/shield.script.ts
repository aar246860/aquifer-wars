import type { Act } from '../director';
import { scene } from '../director';
import { atLeast, atMost, type Storylet } from '../storylets';
import { eos, lin, mist, zhou } from './voices';
import { t } from '../../i18n';

/** Every word of mission 2; printed in docs/NARRATIVE_BIBLE.md. */
export const CACHES = [{ x: 24, y: 19, label: t('校正站 1') }, { x: 33, y: 26, label: t('校正站 2') }, { x: 44, y: 33, label: t('校正站 3') }] as const;
const STATION = { x: 9, y: 37, label: t('四號站') };

export const BRIEFING: readonly Act[] = [
  {
    place: t('議長席　07:20'), only: { label: '第 1 關據實回報', when: (c) => c.report !== 'partial' },
    lines: [
      eos('您的報告我看了兩遍，寫得很實在。有一條走廊想麻煩您跑一趟，方便嗎？', undefined, 'command-ready-2'),
      lin('哪一條？'),
      eos('斷層走廊。這次會少派一隊給您，沒問題吧？'),
    ],
  },
  {
    place: t('議長席　07:20'), only: { label: '第 1 關只回報水位', when: (c) => c.report === 'partial' },
    lines: [
      eos('北緣的數字很漂亮，你沒有漏寫什麼吧？', undefined, 'command-ready-2'),
      lin('沒有。'),
      eos('那人力我幫你補齊，督戰官也跟你一起去，這樣可以嗎？'),
    ],
  },
  {
    place: t('斷層走廊'), note: t('公告圖：均質'), marks: CACHES,
    lines: [
      lin('走廊上有三座校正站擋路，守軍是代理機。誰派的？'),
      eos('那些機器又沒人管，你怎麼會來問我？'),
      lin('走中線，比較近。'),
      zhou('又是一張均質的圖。我九年前也是照這種圖施工。'),
      lin('在哪裡？'),
      zhou('石橋鎮。你自己去查。', 'ANNOYED'),
    ],
  },
  {
    place: t('四號觀測站'), note: t('西緣，三名觀測員'), marks: [STATION],
    lines: [
      lin('四號站還在傳資料，三年沒斷過。'),
      eos('那個站的資料都沒有人在看了，還要放三個人在那裡？'),
      lin('我有在看。'),
    ],
  },
  { place: t('146.5　老周來訊'), only: { label: '工班沒有傷亡', when: (c) => !c.losses }, lines: [zhou('我的人都沒事，所以多跟你講一句。走廊中段不要抽水。')] },
  {
    place: t('146.5　老周來訊'), only: { label: '工班有傷亡', when: (c) => !!c.losses },
    lines: [zhou('名單你看了沒？'), lin('看了，{losses} 個。'), zhou('那我再跟你講一件事。走廊中段不要抽水。')],
  },
];

export const SCENES = {
  opening: scene('開場，議會基地', lin('基準一就定位。走中線，拆三座校正站。')),
  capped: scene('第一名尖兵走到斷層上', lin('護盾一直掉，掉到七成才停。'), eos('圖上就寫均質，護盾會掉也要怪圖？')),
  first: scene('第一座校正站倒下，補給車從基地出發', lin('第一座拆掉了。補給車走中線跟上。')),
  signal: scene('頻道出現無署名訊號', mist('{from} 到 {to} 秒後，中段會下陷。'), zhou('剛剛那個，你有聽到吧？'), lin('雜訊。繼續往前。')),
  sunk: scene('劇情反轉。走廊中段下陷，鏡頭轉到陷進地裡的補給車', lin('補給車陷下去了。', 'WARNING'), zhou('人家時間都報給你了，你怎麼沒講？', 'ATTACK'), lin('是我沒講。')),
  order: scene('鏡頭轉到四號觀測站', eos('四號站可以放棄了。敵軍還沒回防，你還在等什麼？'), lin('站裡有三個人，還有三年的斷層資料。'), eos('資料以後再測就有了，你要為了這個停下來？'), lin('這道命令是幾點簽的？'), eos('都什麼時候了，你還在問這個？')),
  choice: scene('鏡頭轉到最後一座校正站', lin('最後一座，守軍只剩一半。現在打最快。'), lin('如果先去救四號站，守軍會補滿。')),
  loading: scene('資料開始裝上資料車', lin('資料開始裝車，要 {load} 秒。')),
  loaded: scene('資料裝好了', lin('裝好了。沿著西緣回基地，不要進斷層。')),
  home: scene('資料車回到基地', lin('資料到了。觀測員有 {people} 個人回來。')),
  stationLost: scene('四號站失守', lin('四號站斷訊了。', 'WARNING'), eos('這樣你就不用再分心了吧？')),
  won: scene('最後一座校正站倒下', lin('走廊通了。')),
  lostCar: scene('失敗：觀測車被擊毀', eos('基準一，你還在嗎？', 'WARNING')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'pumping', when: { phase: 'corridor', event: 'second', pumping: atLeast(3) }, lines: [zhou('探針還在抽！你現在就在中段上面，知不知道？', 'ANNOYED')] },
  { id: 'falling', when: { phase: 'corridor', event: 'second', corridor: atMost(52) }, lines: [lin('中段剩 {corridor}，掉得比我算的還快。')] },
  { id: 'loose', when: { event: 'runaway' }, lines: [lin('代理機在亂打。一離開校正站就會這樣。'), zhou('這些機器是喝醉了喔？')] },
  { id: 'west', when: { phase: 'choice', event: 'second', helping: true, report: 'partial' }, lines: [eos('督戰官說你往西邊去了，是他看錯嗎？'), lin('他沒有看錯。')] },
  { id: 'westPolite', when: { phase: 'choice', event: 'second', helping: true, report: 'honest' }, lines: [eos('您怎麼往西邊走，是走錯路了嗎？'), lin('沒有走錯。')] },
  { id: 'returning', when: { phase: 'choice', event: 'back', guards: atLeast(5) }, lines: [lin('守軍回來了，有 {guards} 台。')], every: 45 },
  { id: 'raid', when: { phase: 'choice', event: 'raid', stationUp: true }, lines: [lin('代理機往四號站過去了，有 {coming} 台。')], every: 40 },
  { id: 'observer', when: { event: 'observerDown' }, lines: [lin('觀測員中彈了。把名字記下來。', 'WARNING')], every: 20 },
  { id: 'onSunk', when: { phase: 'choice', event: 'second', onSunk: true }, lines: [zhou('那邊還在往下沉！繞過去！', 'ATTACK')] },
  { id: 'probe', when: { event: 'probeDown' }, lines: [lin('探針斷訊了。把位置記下來。')], every: 45 },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('觀測車中彈了，儀器還可以用。', 'WARNING')] },
];

const saved = { label: '四號站成功撤離', when: (c: { station?: string }): boolean => c.station === 'saved' }, lost = { label: '四號站失聯', when: (c: { station?: string }): boolean => c.station !== 'saved' };
export const EVENING: readonly Act[] = [
  {
    place: t('四號站的讀數　22:10'), only: saved, marks: [STATION],
    lines: [lin('三年的資料，跟公告圖完全對不起來。'), lin('還有，井號從六號直接跳到八號。'), zhou('早就跟你講了，這邊沒有人在講七號。')],
  },
  {
    place: t('議長席來訊　22:30'), only: saved,
    lines: [eos('撤站算抗命，這件事你要我怎麼寫？'), lin('照實寫。那道命令，在敵軍出現之前就簽了。'), eos('說不定是時鐘不準，這也要算到我頭上？')],
  },
  {
    place: t('授勳　22:10'), only: lost,
    lines: [eos('走廊提早通了，這枚勳章你不要嗎？'), lin('四號站的清單呢？'), eos('不是給你一頁了嗎？'), lin('井號從六號跳到八號，少一個。')],
  },
  { place: t('146.5　老周來訊'), only: lost, lines: [zhou('戴著勳章你睡得著喔？四號站的備份，我有一半。'), lin('要多少？'), zhou('先欠著，以後再跟你算。')] },
];
export const DEBTS = {
  clock: t('放棄四號站的命令，敵軍出現之前就簽好了。'),
  seven: t('井號清單從六號跳到八號。'),
  town: t('石橋鎮：老周九年前照一張均質的圖施工。'),
  signal: t('無署名訊號事先講了下陷時間，你沒有往下傳。'),
} as const;
