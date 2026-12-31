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
      eos('觀測官林澈，你第一天進來背的是哪幾條，還記得嗎？'),
      lin('均質、等向、無限延伸。'),
      eos('那你現在是不相信了？'),
      lin('我實際量過了。'),
    ],
  },
  {
    place: t('議會封鎖線'), note: t('三座護盾陣列'), marks: ARRAYS,
    lines: [lin('三座陣列，拿三條公理當名字。護盾每輪回充一次。'), zhou('你們連圍牆都要取名字喔？'), lin('戰術手冊是我寫的，我會怎麼打，他們都知道。')],
  },
  {
    place: t('基準二'), note: t('第二陣列守備'), marks: [ARRAYS[1]],
    lines: [lin('第二陣列有一台觀測車。韓序，呼號基準二。'), zhou('你認識喔？'), lin('同期的。我第一次量水位，就是他帶的。')],
  },
  { place: t('突圍路線'), only: { label: '石橋鎮沒有停水太久', when: (c) => !c.dry }, marks: [TRUCKS], lines: [zhou('卡車停在西南邊。鎮上有八個人來幫忙開。'), lin('有兩口井，夠我撐到那裡。')] },
  { place: t('突圍路線'), only: { label: '石橋鎮停水超過一分鐘', when: (c) => !!c.dry }, marks: [TRUCKS], lines: [zhou('卡車停在西南邊。鎮上沒人要來，我自己開。'), lin('有兩口井，夠我撐到那裡。')] },
];

export const SCENES = {
  opening: scene('開場，東南角的舊校區', lin('只剩兩口井能用。先集合，再往西走。')),
  known: scene('第一次攻擊陣列', eos('從左翼包抄？手冊那一頁是誰寫的？'), lin('我寫的。')),
  refilled: scene('陣列護盾回充，剛才等於白打', lin('護盾又滿了，{cycle} 秒回充一次。'), zhou('打再快也沒用，時間一到它就補滿了。')),
  turn: scene('劇情反轉。鏡頭轉到第一陣列', lin('它是看水頭讀數在回充的。'), mist('讀數晚 3 秒到，它會以為自己還是滿的。'), lin('跟七號井那條曲線一樣，停抽之後還會掉。'), lin('先送脈衝，讓讀數晚到。')),
  car: scene('鏡頭轉到觀測車', zhou('什麼時候按？'), lin('回充前 3 到 5 秒。觀測車要在陣列附近。')),
  hit: scene('第一次脈衝命中，陣列護盾歸零', lin('它讀到的是三秒前的水位。護盾沒了。'), zhou('就是現在！打！', 'ATTACK')),
  first: scene('第一座陣列倒下', lin('拆掉一座了，還有兩座。')),
  second: scene('第二座陣列倒下', lin('第二座了。只剩最後一條公理。')),
  third: scene('第三座陣列倒下，議會追兵出動', lin('三條都拆了。'), eos('你帶著那些紀錄，是要去哪裡？'), zhou('西南邊！車已經發動了！', 'ATTACK')),
  hanLeaves: scene('基準二撤離', lin('基準二離開了，不要追。')),
  hanDead: scene('基準二被擊毀', lin('基準二斷訊了。'), lin('命令是我下的。')),
  escaped: scene('觀測車抵達卡車', zhou('上車。紀錄有帶到嗎？'), lin('都在這裡。')),
  lostCar: scene('失敗：觀測車被擊毀', eos('這樣應該沒有人有意見了吧？')),
  lostBase: scene('失敗：舊校區失守', eos('自己的井都顧不好，還想教別人？')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'early', when: { event: 'early' }, lines: [lin('脈衝太早，它還來得及修正。')], every: 14 },
  { id: 'late', when: { event: 'late' }, lines: [lin('太晚了，它已經回充了。')], every: 14 },
  { id: 'missTwice', when: { event: 'early', misses: atLeast(3) }, lines: [mist('倒數到 4 就按，九成會中。')], every: 30 },
  { id: 'fire', when: { event: 'second', phase: 'pulse', firing: true, collapsed: false, soon: true }, lines: [zhou('先不要打！等它護盾歸零！')], every: 40 },
  { id: 'patrol', when: { event: 'patrol' }, lines: [lin('議會巡邏隊 {coming} 人，隊形是我教的。')], every: 60 },
  { id: 'han', when: { event: 'second', nearHan: true }, lines: [lin('那台觀測車不要打，讓它自己走。')] },
  { id: 'wells', when: { event: 'second', phase: 'siege', inPhase: atLeast(30) }, lines: [zhou('兩口井你也敢打，比我還瘋。')] },
  { id: 'chased', when: { event: 'second', phase: 'escape', inPhase: atLeast(12) }, lines: [mist('{coming} 個人在追，有一半機會會追上。'), zhou('那還不開快一點！')] },
  { id: 'carHurt', when: { event: 'second', car: atMost(50) }, lines: [lin('觀測車中彈了，紀錄還在。', 'WARNING')] },
];

export const EVENING: readonly Act[] = [
  {
    place: t('卡車後座　23:20'), note: t('回灌通報，共三份'),
    lines: [zhou('三份通報，我這邊都有留底。'), lin('這三份是正本，我從議會檔案室帶出來的。'), lin('每一份都有議長的收件章。'), zhou('所以是有收到，三次都有。', 'ANNOYED')],
  },
  { place: t('拆除令'), only: { label: '第 1 關據實回報', when: (c) => c.report !== 'partial' }, lines: [lin('拆除令比報告還早三天就簽了。我那時候就問過了。'), eos('我那時候沒有回答你，對吧？')] },
  { place: t('拆除令'), only: { label: '第 1 關只回報水位', when: (c) => c.report === 'partial' }, lines: [lin('拆除令比報告還早三天就簽了。我那時候沒有問。'), eos('你那時候如果問了，你覺得我會講嗎？')] },
  {
    place: t('議長席　23:50'),
    lines: [
      eos('石橋鎮那年，大家都在等我說一句「確定」。換成是你，你會怎麼講？'),
      lin('我不知道。'),
      eos('那我當年如果簽「不知道」，你會比較放心嗎？'),
      lin('會。'),
    ],
  },
  { place: t('146.5　基準二'), only: { label: '放過老同事的觀測車', when: (c) => c.spared !== false }, lines: [mist('封鎖線外停了一台觀測車，距離 2 到 3 公里，沒有開火。'), lin('是韓序。'), lin('頻道幫他留著。')] },
  { place: t('基準二的位置'), only: { label: '擊毀老同事的觀測車', when: (c) => c.spared === false }, lines: [lin('基準二，韓序。我第一次量水位，就是他帶的。'), zhou('名字給我，我一起記。')] },
];
export const DEBTS = {
  vacant: t('議會的封鎖垮了，各地的井沒人管。'),
  pressure: t('含水層水頭全線下降，還沒有觸底。'),
  names: t('老周的名單，還沒有地方刻。'),
} as const;
