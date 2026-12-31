import type { Frame } from '../director';
import type { Line } from '../cast';
import { atLeast, atMost, type Storylet } from '../storylets';
import { t, type Key } from '../../i18n';

/**
 * Every word of mission 1. docs/NARRATIVE_BIBLE.md prints this file as a screenplay; a test compares the two.
 * In battle a line has at most 24 characters, in the briefing room 40.
 */
const lin = (text: Key, mood?: Line['mood'], voice?: string): Line => ({ who: 'lin', text: t(text), mood, voice });
const eos = (text: Key, mood?: Line['mood'], voice?: string): Line => ({ who: 'eos', text: t(text), mood, voice });
const zhou = (text: Key, mood?: Line['mood']): Line => ({ who: 'zhou', text: t(text), mood });
const mist = (text: Key): Line => ({ who: 'mist', text: t(text) });

export const RED_LINE = 40;

export const BRIEFING: readonly Frame[] = [
  {
    place: t('北緣井區　06:10'), note: t('議長席來訊'),
    marks: [{ x: 16, y: 26, label: t('塔 1') }, { x: 26, y: 16, label: t('塔 2') }, { x: 9, y: 34, label: t('塔 3') }],
    lines: [
      eos('有人在七號井旁邊架了三座鑽塔，沒有申請，也沒有留名字。觀測官，你說這算什麼？', undefined, 'command-ready-2'),
      lin('盜抽地下水。', undefined, 'line-ready-1'),
      eos('你這麼篤定，那我就不用再問別人了吧？'),
    ],
  },
  {
    place: t('水位紀錄　近三季'), note: t('北緣井群平均 78'),
    record: { points: [{ label: t('春'), value: 94 }, { label: t('夏'), value: 89 }, { label: t('秋'), value: 78 }], line: RED_LINE },
    lines: [
      lin('光上一季就掉了十一。再掉下去，北緣就要地層下陷了。'),
      eos('那你自己抽水的時候，抽到多少會停？'),
      lin('四十。低於四十，我自己的抽水機會先關。'),
      eos('這句話我列入紀錄，可以嗎？'),
      lin('可以。'),
    ],
  },
  {
    place: t('攔截到的通訊　146.5'), note: t('未加密'),
    marks: [{ x: 54, y: 38, label: t('鑽井營區') }],
    lines: [
      zhou('北緣的，聽清楚。塔不要動。要吵就來工寮吵，我泡茶。', 'ATTACK'),
      eos('沒有申請還這麼大聲，你聽得下去？'),
      lin('他講話沒有很大聲。'),
    ],
  },
  {
    place: t('拆除令'), note: t('議長席簽發'),
    marks: [{ x: 16, y: 26, label: t('塔 1') }, { x: 26, y: 16, label: t('塔 2') }, { x: 9, y: 34, label: t('塔 3') }],
    lines: [
      eos('命令簽好了，還有什麼需要我處理的嗎？'),
      lin('沒有。三座塔，天黑前拆完。', 'ATTACK'),
    ],
  },
];

export const SCENES = {
  opening: [lin('基準一就定位。井群水位七十八，比公告還低。'), lin('探針分開抽，不要擠在同一口井。')],
  march: [lin('五名尖兵到齊，出發拆塔。', 'ATTACK'), zhou('你們還真的要拆喔。', 'ANNOYED')],
  downward: [lin('看到塔了。管線是往下接的。'), zhou('廢話，通報裡面就有附圖。'), lin('什麼通報？'), zhou('你還在跟我裝傻。', 'ANNOYED')],
  pressure: [zhou('先不要打！那座裡面還有壓力！', 'WARNING'), eos('他叫你停，你就停？')],
  first: [lin('第一座倒了。')],
  turn: [
    lin('水位 {lowest}，還在掉。', 'WARNING'),
    lin('不對。抽水的塔都拆了，水位應該要回升才對。'),
    zhou('誰跟你抽水！我往下灌水，灌三年了！', 'ATTACK'),
    zhou('通報我送了三次，你們到底有沒有人在看？', 'ATTACK'),
    lin('我沒有收到。'),
    eos('水位一直在掉，剩下那兩座你還要留？'),
    lin('對，要留。'),
    eos('所以你現在是在懷疑我？'),
    lin('讀數沒有問題。'),
  ],
  charge: [
    lin('要撐多久？'),
    zhou('備援管再三分鐘就好。先停抽，人上塔，閥門顧好。'),
    zhou('還有，天線就在你剛拆的那座上面，我叫不到車隊。', 'ANNOYED'),
    lin('什麼車隊？'),
    zhou('來救塔的。看到議會的燈，他們會直接開打。'),
    zhou('恭喜啦，現在換你顧塔。'),
  ],
  relayBegin: [lin('觀測車的天線夠長。要喊什麼？'), zhou('146.5，喊鐵砧收錘。他們只認這句。')],
  relayHalf: [lin('鐵砧收錘。重複一次，鐵砧收錘。', 'ATTACK')],
  relayDone: [zhou('有聽到。車隊停了。'), zhou('你這個腔調有夠怪。')],
  rigLost: [zhou('塔倒了。小陳那一班還在裡面。', 'WARNING'), lin('還剩一座。')],
  anvil: [zhou('全部停車！要打先打我這台！', 'ATTACK')],
  handover: [zhou('我的車到了。塔可以還我了。')],
  calm: [lin('全員停火。'), lin('水位 {lowest}，沒有再掉了。')],
  signal: [mist('水頭 {low} 到 {high}，九成把握。'), mist('你們那張圖，少畫了一條斷層。'), zhou('誰在我的頻道講話？', 'ANNOYED')],
  lostCar: [eos('基準一，你還在嗎？', 'WARNING')],
  lostWater: [lin('井壁裂了。關閥，全部關掉。', 'WARNING')],
  lostRigs: [zhou('兩座都沒了。不用守了。')],
} satisfies Record<string, readonly Line[]>;

export const STORYLETS: readonly Storylet[] = [
  // Before the first rig falls.
  { id: 'thirst', when: { phase: 'restraint', event: 'second', pumping: atLeast(5), inPhase: atLeast(14) }, lines: [zhou('五支探針一起抽，你是要把井抽乾喔？')] },
  { id: 'thinning', when: { phase: 'restraint', event: 'second', lowest: [RED_LINE + 1, 54] }, lines: [lin('水位 {lowest}。抽水機開太多台了。')], every: 40 },
  { id: 'crossed', when: { event: 'crossed', phase: 'restraint' }, lines: [eos('你不是說過，低於四十就會停嗎？')], every: 30 },
  { id: 'kitchen', when: { event: 'second', nearCamp: true }, lines: [zhou('那排是廚房，你連廚房也要拆？', 'ANNOYED'), lin('退後。命令上只有寫塔。')] },
  { id: 'fault', when: { event: 'second', onFault: true }, lines: [lin('護盾只剩七成。公告圖上沒有標這裡。'), zhou('這裡有斷層你都不知道，還敢帶人來？')] },
  { id: 'firstBlood', when: { event: 'crewDown', phase: 'restraint' }, lines: [zhou('小陳，退後！躲到塔後面！', 'WARNING')] },
  { id: 'sunset', when: { phase: 'restraint', event: 'second', inPhase: atLeast(170), rigs: 3 }, lines: [eos('天都快黑了，你還沒拆完？')], every: 90 },
  { id: 'probe', when: { event: 'probeDown' }, lines: [lin('探針斷訊了。把位置記下來。')], every: 45 },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('觀測車中彈了，儀器還可以用。', 'WARNING')] },
  // Afterwards.
  { id: 'stillPumping', when: { phase: 'rescue', event: 'second', pumping: atLeast(1), inPhase: atLeast(9) }, lines: [zhou('探針怎麼還在抽！先關掉啦！', 'ATTACK')], every: 22 },
  { id: 'pressed', when: { phase: 'rescue', event: 'second', manned: 2, rigs: 2 }, lines: [zhou('壓力上來了。手不要放開。')] },
  { id: 'unmanned', when: { phase: 'rescue', event: 'second', manned: 0, pumping: 0, inPhase: atLeast(16) }, lines: [zhou('塔上怎麼沒人！閥門自己轉回去了！', 'WARNING')], every: 30 },
  { id: 'column', when: { phase: 'rescue', event: 'wave' }, lines: [lin('車隊到了，{coming} 個人。')], every: 30 },
  { id: 'theirs', when: { phase: 'rescue', event: 'crewDown' }, lines: [zhou('下手輕一點！那些是我的人！', 'WARNING'), lin('那你叫他們停。'), zhou('我有在叫！', 'ATTACK')] },
  { id: 'wall', when: { phase: 'rescue', event: 'wall' }, lines: [zhou('用牆擋就對了，不要傷到人。')] },
  { id: 'order', when: { phase: 'rescue', event: 'second', inPhase: atLeast(55) }, lines: [eos('命令寫得很清楚，你是哪裡看不懂？'), lin('收訊不好，聽不清楚。')] },
  { id: 'sinking', when: { phase: 'rescue', event: 'second', lowest: atMost(46) }, lines: [lin('水位 {lowest}，地面有聲音。', 'WARNING')], every: 35 },
];

export const CAMP: Frame = {
  place: t('鑽井營區　19:40'), note: t('戰後'), marks: [{ x: 54, y: 38, label: t('鑽井營區') }],
  lines: [
    zhou('七號井？你們拆除令上面寫七號井？'),
    lin('對，寫七號。'),
    zhou('那口井三十年前就灌漿封掉了，這邊根本沒人在講七號。'),
    lin('簽發日期也不對，比我的觀測報告還早三天。'),
  ],
};
/** The evening depends on how many of the crew are missing. */
export const TOLL = {
  none: [zhou('我的人都有回來，一個都沒少。這次算我欠你的。')],
  some: [zhou('今天有 {losses} 個沒回來。名字我抄給你，你自己看。'), lin('好，給我。')],
  many: [zhou('{losses} 個沒回來。今天不泡茶了。', 'ANNOYED'), lin('名單給我。'), zhou('你憑什麼拿？', 'ATTACK')],
} satisfies Record<string, readonly Line[]>;
export const QUESTION: Frame = { place: t('議長席來訊　20:15'), lines: [eos('觀測官，北緣這件可以結案了嗎？', undefined, 'command-ready-2')] };
export const ANSWERS = {
  honest: { label: t('據實回報：塔在回灌，通報被壓下來了'), lines: [lin('還不行。那三座塔是在回灌，通報被人壓下來了。'), eos('三次都沒送到你手上，也太剛好了吧？'), lin('我沒有講過是三次。')] },
  partial: { label: t('只回報水位，先自己查七號井'), lines: [lin('水位已經穩住了。其他的我還在查。'), eos('那三份舊通報，有需要花時間查嗎？'), lin('不用。')] },
} satisfies Record<string, { label: string; lines: readonly Line[] }>;
export const DEBTS = {
  well: t('七號井：封了三十年，今天的拆除令上卻寫著它。'),
  date: t('簽發日：比觀測報告早三天。'),
  reports: t('三次通報：你沒講過次數，議長卻知道。'),
  signal: t('無署名訊號：說公告圖少畫一條斷層。'),
  names: t('工班名單：{losses} 人。'),
} as const;
