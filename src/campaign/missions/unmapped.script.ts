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
      lin('井號從六跳到八。七號在哪裡？'),
      zhou('東岸。封井那年我還是學徒，只記得過了北橋。'),
      lin('這趟沒有報備。沒有基地，也沒有補給。'),
      zhou('看得出來。你沒穿制服。'),
    ],
  },
  { place: t('四號站的讀數'), only: { label: '第 2 關四號站撤出', when: (c) => c.station !== 'lost' }, marks: marks(4), lines: [lin('四號站的紀錄標出四口老井。水頭全都比公告圖低。'), zhou('井口還埋著我們的燈。點得亮。')] },
  { place: t('半份備份'), only: { label: '第 2 關四號站失聯', when: (c) => c.station === 'lost' }, marks: marks(2), lines: [zhou('半份備份，兩口老井。另外兩口，自己找。'), lin('當時如果分兵，圖就是完整的。'), zhou('說給自己聽就好。')] },
  { place: t('鐵砧號'), only: { label: '工班沒有人傷亡', when: (c) => !c.losses }, lines: [zhou('鐵砧號借你。'), lin('多久？'), zhou('借的。要還。')] },
  { place: t('鐵砧號'), only: { label: '工班有人傷亡', when: (c) => !!c.losses }, lines: [zhou('鐵砧號借你。以前是小陳開的。'), lin('我開慢一點。'), zhou('借的。要還。')] },
  { place: t('146.5　無署名'), note: t('背景雜訊'), lines: [mist('過橋以後照座標走，八成不會錯。'), zhou('誰？'), lin('報對下陷時間的那個。這次我會轉達。')] },
];

export const SCENES = {
  opening: scene('開場，西岸營地', lin('基準一，離線作業。往北橋。'), zhou('井邊有燈。車停過去，燈就亮。')),
  lit1: scene('點亮第一口老井', lin('水頭 {read}，公告圖寫 {map}。'), zhou('燈亮了，附近我們的人會趕來。')),
  lit2: scene('點亮第二口老井', lin('{read}，圖上 {map}。差得更多。')),
  lit3: scene('點亮第三口老井', lin('{read}，圖上 {map}。往同一條線上偏。')),
  lit4: scene('點亮第四口老井', lin('四口都偏向東北。圖上那裡什麼都沒有。')),
  arrive: scene('觀測車抵達七號井', zhou('就是這裡。灌漿比我記得的還厚。'), lin('開井。守住四周。')),
  pump: scene('七號井開井，開始試抽', lin('有水。八十六。開始試抽。')),
  stop: scene('停抽', lin('停抽。')),
  lag: scene('停抽之後，水位繼續下降', lin('停抽了。還在掉。'), zhou('你到底關了沒？'), lin('關了。{head}。')),
  back: scene('水位回頭', lin('止跌回升了，晚了 {lag} 秒。'), lin('儀器沒壞，是含水層反應晚了一拍。'), lin('記下來：延遲理論。')),
  wake: scene('反轉。壓差沿斷層傳開，鏡頭移到母巢', mist('壓差傳到母巢了，牠們快醒了。'), mist('活下來的機會剩三成。別想了，快跑。')),
  run: scene('鏡頭移到西岸營地', zhou('車隊在西岸發動。快回來！', 'ATTACK'), lin('全員回西岸。觀測車走中間。')),
  board: scene('觀測車回到營地，車隊發動', zhou('上車還要一點時間，先擋住他們！', 'ATTACK')),
  anvilHome: scene('撤離成功，鐵砧號在營地', zhou('刮了一道。算了。')),
  anvilLost: scene('撤離成功，鐵砧號沒有回來', zhou('鐵砧號呢？'), lin('在東岸。')),
  lostCar: scene('失敗：觀測車損毀', zhou('基準一？講話！', 'WARNING')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'next', when: { phase: 'march', event: 'lit', unlit: atLeast(1) }, lines: [mist('{way} {near} 到 {far} 格。')], every: 1 },
  { id: 'seven', when: { phase: 'march', event: 'lit', unlit: 0 }, lines: [mist('{way} {near} 到 {far}。七號。')] },
  { id: 'crossing', when: { phase: 'march', event: 'second', eastBank: true }, lines: [mist('{packs} 到 {more} 隻。別驚動。')] },
  { id: 'firstPack', when: { event: 'swarmDown' }, lines: [zhou('這東西怕被堵在橋上。')] },
  { id: 'south', when: { phase: 'march', event: 'second', nearHive: true }, lines: [mist('再往前，就很難回頭了。'), lin('退。不是這裡。')] },
  { id: 'anvilHurt', when: { event: 'second', anvil: atMost(45) }, lines: [zhou('我的車在冒煙！', 'WARNING'), lin('還在走。')] },
  { id: 'anvilGone', when: { event: 'anvilDown' }, lines: [zhou('那是借的。', 'ANNOYED')] },
  { id: 'behind', when: { phase: 'run', event: 'wave' }, lines: [mist('後方，{coming} 到 {swell} 隻。')], every: 14 },
  { id: 'bridge', when: { phase: 'run', event: 'second', onBridge: true }, lines: [lin('過橋。最後一輛留在橋頭。')] },
  { id: 'holding', when: { phase: 'board', event: 'second', inPhase: atLeast(20) }, lines: [zhou('再撐一下！引擎還沒熱！', 'ATTACK')] },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('車身中彈。儀器還活著。', 'WARNING')] },
];

export const EVENING: readonly Act[] = [
  {
    place: t('行進中的車隊　02:15'), note: t('七號井封井文件'),
    lines: [zhou('井口壓著封井文件。簽名兩個。'), lin('艾歐斯。'), zhou('另一個被塗掉了。'), mist('塗掉的墨水比簽名晚 2 到 3 年。')],
  },
  {
    place: t('林澈的筆記　02:40'), note: t('延遲理論，Lagging Theory'),
    lines: [lin('抽水時，水頭晚一步才降；停抽了，它晚一步才止跌。'), lin('公告圖的公式沒有這一步。'), zhou('所以我們九年前量到的穩定，只是還沒到？'), lin('對。')],
  },
  { place: t('146.5　無署名'), only: { label: '工班有人傷亡', when: (c) => !!c.losses }, lines: [mist('七號井封死那年，也少了 4 個人。沒有名單。'), zhou('我的有。')] },
  { place: t('東岸　03:10'), lines: [lin('全線水頭都在晃。'), mist('接下來的水位，0 到 100。沒有更窄的了。')] },
];
export const DEBTS = {
  eraser: t('封井文件有兩個簽名，其中一個被塗掉。'),
  town: t('石橋鎮的「穩定」，可能只是還沒反應完。'),
  surge: t('七號井打開之後，整片含水層開始震盪。'),
} as const;
