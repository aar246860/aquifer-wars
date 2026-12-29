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
    place: t('議長席　07:20'), only: { label: '第 1 關如實上報', when: (c) => c.report !== 'partial' },
    lines: [
      eos('您的報告，我讀了兩遍。您願意用同樣的誠實，替我看一條走廊嗎？', undefined, 'command-ready-2'),
      lin('哪一條？'),
      eos('斷層走廊。編制少一隊，您不會介意吧？'),
    ],
  },
  {
    place: t('議長席　07:20'), only: { label: '第 1 關只報水位', when: (c) => c.report === 'partial' },
    lines: [
      eos('北緣的數字很漂亮。你有沒有漏寫什麼？', undefined, 'command-ready-2'),
      lin('沒有。'),
      eos('那麼人給足，督戰官也跟著你，好嗎？'),
    ],
  },
  {
    place: t('斷層走廊'), note: t('公告圖：均質'), marks: CACHES,
    lines: [
      lin('三座校正站堵在走廊上。守軍是代理機。誰派的？'),
      eos('沒有主人的機器，也需要一個名字嗎？'),
      lin('走中線。最短。'),
      zhou('又是一張均質的圖。我九年前也照一張施工。'),
      lin('哪裡？'),
      zhou('石橋鎮。自己去查。', 'ANNOYED'),
    ],
  },
  {
    place: t('四號觀測站'), note: t('西緣，觀測員三名'), marks: [STATION],
    lines: [
      lin('四號站還在傳讀數。三年沒斷過。'),
      eos('三個人守一座沒人看的站，值得嗎？'),
      lin('我看。'),
    ],
  },
  { place: t('146.5　老周來訊'), only: { label: '工班沒有人傷亡', when: (c) => !c.losses }, lines: [zhou('我的人沒少，所以多講一句。走廊中段，別抽水。')] },
  {
    place: t('146.5　老周來訊'), only: { label: '工班有人傷亡', when: (c) => !!c.losses },
    lines: [zhou('名單看了沒？'), lin('看了。{losses} 個。'), zhou('那我多講一句。走廊中段，別抽水。')],
  },
];

export const SCENES = {
  opening: scene('開場，議會基地', lin('基準一就位。走中線，拆三座校正站。')),
  capped: scene('第一名尖兵踏上斷層', lin('護盾在流失。到七成才停。'), eos('圖上是均質的，連護盾也要懷疑圖嗎？')),
  first: scene('第一座校正站倒下，補給車從基地開出', lin('第一座。補給車，走中線跟上。')),
  signal: scene('頻道混入無署名訊號', mist('中段會沉。{from} 到 {to} 秒後。'), zhou('你聽到了吧？'), lin('雜訊。繼續推進。')),
  sunk: scene('反轉。走廊中段下陷，鏡頭移到陷住的補給車', lin('補給車陷住了。', 'WARNING'), zhou('有人報過時間，你沒轉告。', 'ATTACK'), lin('我沒轉告。')),
  order: scene('鏡頭移到四號觀測站', eos('四號站可以放棄了。趁敵軍還沒回防，你在等什麼？'), lin('站裡三個人。三年的斷層讀數。'), eos('讀數可以重測，機會可以嗎？'), lin('這道命令，幾點簽的？'), eos('你現在關心的是時間？')),
  choice: scene('鏡頭移到最後一座校正站', lin('最後一座，守軍剩一半。現在強攻最快。'), lin('先救四號站，守軍會補滿。')),
  loading: scene('資料車開始裝載', lin('開始裝載。{load} 秒。')),
  loaded: scene('裝載完成', lin('裝完了。沿西緣回基地，別進斷層。')),
  home: scene('資料車回到基地', lin('讀數到家。觀測員 {people} 個。')),
  stationLost: scene('四號站失守', lin('四號站斷訊。', 'WARNING'), eos('這樣不是省事多了嗎？')),
  won: scene('最後一座校正站倒下', lin('走廊通了。')),
  lostCar: scene('失敗：觀測車損毀', eos('基準一？', 'WARNING')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'pumping', when: { phase: 'corridor', event: 'second', pumping: atLeast(3) }, lines: [zhou('探針還在抽。中段在你腳下，知不知道？', 'ANNOYED')] },
  { id: 'falling', when: { phase: 'corridor', event: 'second', corridor: atMost(52) }, lines: [lin('中段水位 {corridor}。比我算的快。')] },
  { id: 'loose', when: { event: 'runaway' }, lines: [lin('代理機在打空氣。離開校正站就亂。'), zhou('會講話的機器也會喝醉。')] },
  { id: 'west', when: { phase: 'choice', event: 'second', helping: true, report: 'partial' }, lines: [eos('督戰官說你往西走，是他看錯了嗎？'), lin('沒有。')] },
  { id: 'westPolite', when: { phase: 'choice', event: 'second', helping: true, report: 'honest' }, lines: [eos('您往西走，是迷路了嗎？'), lin('沒有。')] },
  { id: 'returning', when: { phase: 'choice', event: 'back', guards: atLeast(5) }, lines: [lin('守軍回來了。{guards} 台。')], every: 45 },
  { id: 'raid', when: { phase: 'choice', event: 'raid', stationUp: true }, lines: [lin('代理機往四號站去了。{coming} 台。')], every: 40 },
  { id: 'observer', when: { event: 'observerDown' }, lines: [lin('觀測員中彈。記下名字。', 'WARNING')], every: 20 },
  { id: 'onSunk', when: { phase: 'choice', event: 'second', onSunk: true }, lines: [zhou('那塊地還在沉。繞過去！', 'ATTACK')] },
  { id: 'probe', when: { event: 'probeDown' }, lines: [lin('探針斷訊。記下位置。')], every: 45 },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('車身中彈。儀器還活著。', 'WARNING')] },
];

const saved = { label: '四號站撤出', when: (c: { station?: string }): boolean => c.station === 'saved' }, lost = { label: '四號站失聯', when: (c: { station?: string }): boolean => c.station !== 'saved' };
export const EVENING: readonly Act[] = [
  {
    place: t('四號站的讀數　22:10'), only: saved, marks: [STATION],
    lines: [lin('三年的讀數，和公告圖沒有一處對得上。'), lin('還有，井號從六跳到八。'), zhou('我說過。這一帶沒人提七號。')],
  },
  {
    place: t('議長席來訊　22:30'), only: saved,
    lines: [eos('撤站是抗命。你希望紀錄怎麼寫？'), lin('照實寫。那道命令早於敵軍出現。'), eos('時鐘不準，也要怪我嗎？')],
  },
  {
    place: t('授勳　22:10'), only: lost,
    lines: [eos('走廊提早打通。這枚勳章，你不喜歡嗎？'), lin('四號站的清單呢？'), eos('一頁還不夠嗎？'), lin('井號從六跳到八。少一個。')],
  },
  { place: t('146.5　老周來訊'), only: lost, lines: [zhou('戴著勳章睡得著？四號站的備份，我有半份。'), lin('多少？'), zhou('先欠著，以後有你還的。')] },
];
export const DEBTS = {
  clock: t('放棄四號站的命令，簽在敵軍出現之前。'),
  seven: t('井號清單從六跳到八。'),
  town: t('石橋鎮：老周九年前照一張均質的圖施工。'),
  signal: t('無署名訊號報對了下陷時間，你沒有轉達。'),
} as const;
