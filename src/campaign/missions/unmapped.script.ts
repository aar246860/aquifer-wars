import { scene, type Act } from '../director';
import { atLeast, atMost, type Storylet } from '../storylets';
import { lin, mist, zhou } from './voices';
import { t } from '../../i18n';

/** Every word of mission 3; printed in docs/NARRATIVE_BIBLE.md. */
/** Four old wells, in the order in which the survivors of the drawing name them. */
export const OLD_WELLS = [
  { tx: 27, ty: 30, label: t('老井 甲') }, { tx: 35, ty: 17, label: t('老井 乙') }, { tx: 24, ty: 18, label: t('老井 丙') }, { tx: 38, ty: 29, label: t('老井 丁') },
] as const;
const marks = (n: number) => OLD_WELLS.slice(0, n).map((w) => ({ x: w.tx + 1, y: w.ty, label: w.label }));

export const BRIEFING: readonly Act[] = [
  {
    place: t('老周的營地　04:40'),
    lines: [
      lin('井號從六號跳到八號。七號在哪裡？'),
      zhou('東岸。封井那年我還在當學徒，只記得要過北橋。'),
      lin('這趟我沒有報備。沒有基地，也沒有補給。'),
      zhou('看得出來，你連制服都沒穿。'),
    ],
  },
  { place: t('四號站的讀數'), only: { label: '第 2 關四號站成功撤離', when: (c) => c.station !== 'lost' }, marks: marks(4), lines: [lin('四號站的紀錄標了四口老井，水頭全都比公告圖低。'), zhou('井口有埋我們以前的燈，現在還會亮。')] },
  { place: t('一半的備份'), only: { label: '第 2 關四號站失聯', when: (c) => c.station === 'lost' }, marks: marks(2), lines: [zhou('備份只有一半，就這兩口老井。另外兩口你自己找。'), lin('那時候如果有派人去救，圖就完整了。'), zhou('這個你自己知道就好，不用跟我講。')] },
  { place: t('鐵砧號'), only: { label: '工班沒有傷亡', when: (c) => !c.losses }, lines: [zhou('鐵砧號借你。'), lin('借多久？'), zhou('反正是借你的，要還。')] },
  { place: t('鐵砧號'), only: { label: '工班有傷亡', when: (c) => !!c.losses }, lines: [zhou('鐵砧號借你。以前都是小陳在開。'), lin('我會開慢一點。'), zhou('反正是借你的，要還。')] },
  { place: t('146.5　無署名'), note: t('背景雜訊'), lines: [mist('過橋之後照座標走，八成不會錯。'), zhou('你誰啊？'), lin('上次先講會下陷的那個人。這次我會跟大家講。')] },
];

export const SCENES = {
  opening: scene('開場，西岸營地', lin('基準一，離線作業。往北橋走。'), zhou('井旁邊有燈。車停過去，燈就會亮。')),
  lit1: scene('點亮第一口老井', lin('水頭 {read}，公告圖寫 {map}。'), zhou('燈亮了，我們附近的人看到就會過來。')),
  lit2: scene('點亮第二口老井', lin('這口 {read}，圖上 {map}。差更多。')),
  lit3: scene('點亮第三口老井', lin('{read}，圖上 {map}。都偏同一邊。')),
  lit4: scene('點亮第四口老井', lin('四口都往東北偏。圖上那邊什麼都沒有。')),
  arrive: scene('觀測車抵達七號井', zhou('就是這裡。灌漿比我印象中還厚。'), lin('開井。四周顧好。')),
  pump: scene('七號井打開了，開始試抽', lin('有水，八十六。開始試抽。')),
  stop: scene('停抽', lin('停抽。')),
  lag: scene('停抽之後，水位還在往下掉', lin('已經停了，水位還在掉。'), zhou('你到底有沒有關？'), lin('關了。現在 {head}。')),
  back: scene('水位開始回升', lin('水位回升了，晚了 {lag} 秒。'), lin('儀器沒壞，是含水層慢半拍。'), lin('記下來，就叫延遲理論。')),
  wake: scene('劇情反轉。壓差沿著斷層傳出去，鏡頭轉到母巢', mist('壓差傳到母巢了，牠們快醒了。'), mist('回得去的機會剩三成。快跑。')),
  run: scene('鏡頭轉到西岸營地', zhou('車隊在西岸發動了，趕快回來！', 'ATTACK'), lin('全部回西岸。觀測車走中間。')),
  board: scene('觀測車回到營地，車隊發動', zhou('上車還要一點時間，先擋住牠們！', 'ATTACK')),
  anvilHome: scene('撤離成功，鐵砧號有開回營地', zhou('刮到一條。算了啦。')),
  anvilLost: scene('撤離成功，鐵砧號沒有開回來', zhou('鐵砧號咧？'), lin('留在東岸了。')),
  lostCar: scene('失敗：觀測車被擊毀', zhou('基準一？聽到請回答！', 'WARNING')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'next', when: { phase: 'march', event: 'lit', unlit: atLeast(1) }, lines: [mist('{way}，{near} 到 {far} 格。')], every: 1 },
  { id: 'seven', when: { phase: 'march', event: 'lit', unlit: 0 }, lines: [mist('{way} {near} 到 {far}，七號。')] },
  { id: 'crossing', when: { phase: 'march', event: 'second', eastBank: true }, lines: [mist('{packs} 到 {more} 隻，不要吵醒。')] },
  { id: 'firstPack', when: { event: 'swarmDown' }, lines: [zhou('這些東西在橋上會塞住，把橋擋住就對了。')] },
  { id: 'south', when: { phase: 'march', event: 'second', nearHive: true }, lines: [mist('再往前走，就很難回頭了。'), lin('退回來，不是這裡。')] },
  { id: 'anvilHurt', when: { event: 'second', anvil: atMost(45) }, lines: [zhou('我的車冒煙了！', 'WARNING'), lin('還可以開。')] },
  { id: 'anvilGone', when: { event: 'anvilDown' }, lines: [zhou('那台是借你的耶。', 'ANNOYED')] },
  { id: 'behind', when: { phase: 'run', event: 'wave' }, lines: [mist('{coming} 到 {swell} 隻在後面。')], every: 14 },
  { id: 'bridge', when: { phase: 'run', event: 'second', onBridge: true }, lines: [lin('過橋。最後一台留在橋頭擋。')] },
  { id: 'holding', when: { phase: 'board', event: 'second', inPhase: atLeast(20) }, lines: [zhou('再撐一下！還在熱車！', 'ATTACK')] },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('觀測車中彈了，儀器還可以用。', 'WARNING')] },
];

export const EVENING: readonly Act[] = [
  {
    place: t('移動中的車隊　02:15'), note: t('七號井封井文件'),
    lines: [zhou('井口壓著一份封井文件，有兩個人的簽名。'), lin('一個是艾歐斯。'), zhou('另一個被塗掉了。'), mist('塗掉的墨水，比簽名晚了 2 到 3 年。')],
  },
  {
    place: t('林澈的筆記　02:40'), note: t('延遲理論，Lagging Theory'),
    lines: [lin('開始抽水，水頭要隔一陣子才會降。停抽之後，也要隔一陣子才不會再掉。'), lin('公告圖的公式沒有算到這一段。'), zhou('所以我們九年前量起來很穩，其實是它還沒開始掉？'), lin('對。')],
  },
  { place: t('146.5　無署名'), only: { label: '工班有傷亡', when: (c) => !!c.losses }, lines: [mist('七號井封掉那一年也少了 4 個人，沒有留名單。'), zhou('我的人，名字我都有記。')] },
  { place: t('東岸　03:10'), lines: [lin('整條線的水頭都在晃。'), mist('接下來的水位，0 到 100 都有可能。範圍沒辦法再縮小。')] },
];
export const DEBTS = {
  eraser: t('封井文件有兩個簽名，其中一個被塗掉。'),
  town: t('石橋鎮當年的「穩定」，可能只是地下水還沒反應完。'),
  surge: t('七號井打開之後，整片含水層開始震盪。'),
} as const;
