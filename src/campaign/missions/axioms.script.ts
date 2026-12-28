import { scene, type Act } from '../director';
import { atLeast, atMost, type Storylet } from '../storylets';
import { eos, lin, mist, zhou } from './voices';
import { t } from '../../i18n';

/** Every word of mission 5; printed in docs/NARRATIVE_BIBLE.md. */
export const ARRAYS = [{ x: 40, y: 28, label: t('均質') }, { x: 31, y: 22, label: t('等向') }, { x: 20, y: 17, label: t('無限延伸') }] as const;
const TRUCKS = { x: 8, y: 38, label: t('老周的卡車') };

export const BRIEFING: readonly Act[] = [
  {
    place: t('除名公告　08:00'),
    lines: [
      eos('觀測官林澈，你還記得自己第一天背的是哪一條嗎？'),
      lin('均質、等向、無限延伸。'),
      eos('那麼你是忘了，還是不信了？'),
      lin('我量過了。'),
    ],
  },
  {
    place: t('議會封鎖線'), note: t('護盾陣列三座'), marks: ARRAYS,
    lines: [lin('三座陣列，用三條公理命名。護盾每輪回充一次。'), zhou('你們的人連圍牆都要取名字？'), lin('戰術手冊是我寫的，走法會被看穿。')],
  },
  {
    place: t('基準二'), note: t('第二陣列守備'), marks: [ARRAYS[1]],
    lines: [lin('第二陣列有一輛觀測車。韓序，呼號基準二。'), zhou('熟人？'), lin('同一期。帶我讀第一份水位的人。')],
  },
  { place: t('突圍路線'), only: { label: '石橋鎮沒有斷水太久', when: (c) => !c.dry }, marks: [TRUCKS], lines: [zhou('卡車停在西南邊。鎮上來了八個人幫忙開。'), lin('兩口井，夠我撐到那裡。')] },
  { place: t('突圍路線'), only: { label: '石橋鎮停水超過一分鐘', when: (c) => !!c.dry }, marks: [TRUCKS], lines: [zhou('卡車停在西南邊。鎮上沒人肯來，我自己開。'), lin('兩口井，夠我撐到那裡。')] },
];

export const SCENES = {
  opening: scene('開場，東南角的舊校區', lin('只有兩口井能用。先集結，再往西。')),
  known: scene('第一次攻擊陣列', eos('從左翼包抄？那一頁是誰教你寫的？'), lin('我寫的。')),
  refilled: scene('陣列護盾回充，攻勢白費', lin('護盾回滿了。{cycle} 秒一輪。'), zhou('打再快也沒用，它有固定週期。')),
  turn: scene('反轉。鏡頭移到第一陣列', lin('回充看的是水頭讀數。'), mist('讀數晚到 3 秒，它會以為自己還是滿的。'), lin('七號井那條曲線。停抽之後還在掉。'), lin('脈衝先送。讓它晚到。')),
  car: scene('鏡頭移到觀測車', zhou('什麼時候按？'), lin('回充前 3 到 5 秒。觀測車要在陣列附近。')),
  hit: scene('第一次脈衝命中，陣列護盾歸零', lin('它讀到三秒前的水位。護盾是空的。'), zhou('現在！打！', 'ATTACK')),
  first: scene('第一座陣列倒下', lin('拆了一座。還有兩座。')),
  second: scene('第二座陣列倒下', lin('兩座。剩最後一條公理。')),
  third: scene('第三座陣列倒下，議會追兵出動', lin('三條都拆了。'), eos('你要帶著那些紀錄去哪裡？'), zhou('西南！車發好了！', 'ATTACK')),
  hanLeaves: scene('基準二撤離', lin('基準二撤了。別追。')),
  hanDead: scene('基準二被擊毀', lin('基準二斷訊。'), lin('是我下的令。')),
  escaped: scene('觀測車抵達卡車', zhou('上車。紀錄呢？'), lin('都在。')),
  lostCar: scene('失敗：觀測車損毀', eos('現在，沒有人反對了吧？')),
  lostBase: scene('失敗：舊校區失守', eos('連你自己的井都守不住，要怎麼教別人？')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'early', when: { event: 'early' }, lines: [lin('脈衝太早。它還有時間修正。')], every: 14 },
  { id: 'late', when: { event: 'late' }, lines: [lin('太晚。它已經回充了。')], every: 14 },
  { id: 'missTwice', when: { event: 'early', misses: atLeast(3) }, lines: [mist('倒數到 4 就按下，九成會中。')], every: 30 },
  { id: 'fire', when: { event: 'second', phase: 'pulse', firing: true, collapsed: false, soon: true }, lines: [zhou('先停火！等它護盾歸零！')], every: 40 },
  { id: 'patrol', when: { event: 'patrol' }, lines: [lin('議會巡邏隊，{coming} 人。隊形是我教的。')], every: 60 },
  { id: 'han', when: { event: 'second', nearHan: true }, lines: [lin('那輛觀測車不打。等它自己走。')] },
  { id: 'wells', when: { event: 'second', phase: 'siege', inPhase: atLeast(30) }, lines: [zhou('兩口井也敢開戰。比我瘋。')] },
  { id: 'chased', when: { event: 'second', phase: 'escape', inPhase: atLeast(12) }, lines: [mist('追兵 {coming} 人，有一半機會追上。'), zhou('那就再快點！')] },
  { id: 'carHurt', when: { event: 'second', car: atMost(50) }, lines: [lin('車身中彈。紀錄還在。', 'WARNING')] },
];

export const EVENING: readonly Act[] = [
  {
    place: t('卡車後座　23:20'), note: t('回灌通報，共三份'),
    lines: [zhou('三份通報，我都留了底。'), lin('這三份是原件。從議會檔案室帶出來的。'), lin('每一份，都有議長的收件章。'), zhou('收到了。三次。', 'ANNOYED')],
  },
  { place: t('拆除令'), only: { label: '第 1 關如實上報', when: (c) => c.report !== 'partial' }, lines: [lin('拆除令簽在報告前三天。我當時就問過。'), eos('我當時沒有回答你，對嗎？')] },
  { place: t('拆除令'), only: { label: '第 1 關只報水位', when: (c) => c.report === 'partial' }, lines: [lin('拆除令簽在報告前三天。我當時沒有問。'), eos('如果你問了，我會回答嗎？')] },
  {
    place: t('議長席　23:50'),
    lines: [
      eos('石橋鎮那年，每個人都在等我說一句「確定」。換作是你，會怎麼說？'),
      lin('不知道。'),
      eos('如果我當年簽「不知道」，你會更放心嗎？'),
      lin('會。'),
    ],
  },
  { place: t('146.5　基準二'), only: { label: '放過了舊同僚的觀測車', when: (c) => c.spared !== false }, lines: [mist('有一輛觀測車停在封鎖線外。距離 2 到 3 公里，沒有開火。'), lin('韓序。'), lin('留頻道給他。')] },
  { place: t('基準二的位置'), only: { label: '擊毀了舊同僚的觀測車', when: (c) => c.spared === false }, lines: [lin('基準二，韓序。第一份水位，是跟著他讀的。'), zhou('名字給我。記在一起。')] },
];
export const DEBTS = {
  vacant: t('議會的封鎖瓦解，各地的井沒有人管。'),
  pressure: t('含水層水頭全線下降，還沒有觸底。'),
  names: t('老周的名單還沒有地方可以刻。'),
} as const;
