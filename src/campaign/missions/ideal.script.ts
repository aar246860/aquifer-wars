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
      eos('三座鑽塔，架在七號井旁邊。沒有申請，沒有署名。觀測官，你會怎麼稱呼這種事？', undefined, 'command-ready-2'),
      lin('盜採。', undefined, 'line-ready-1'),
      eos('這麼快就有答案，我還需要問別人嗎？'),
    ],
  },
  {
    place: t('水位紀錄　近三季'), note: t('北緣井群平均 78'),
    record: { points: [{ label: t('春'), value: 94 }, { label: t('夏'), value: 89 }, { label: t('秋'), value: 78 }], line: RED_LINE },
    lines: [
      lin('上一季掉了十一。再掉，北緣的地會裂。'),
      eos('那麼你自己採水的時候，守的是哪一條線？'),
      lin('四十。低於四十，我先關自己的抽水機。'),
      eos('我可以把這句寫進紀錄嗎？'),
      lin('可以。'),
    ],
  },
  {
    place: t('攔截通訊　146.5'), note: t('未加密'),
    marks: [{ x: 54, y: 38, label: t('鑽井營區') }],
    lines: [
      zhou('北緣的，聽好。塔別碰。要吵架來營區，我泡茶。', 'ATTACK'),
      eos('理虧的人，是不是都特別大聲？'),
      lin('他不大聲。'),
    ],
  },
  {
    place: t('拆除令'), note: t('議長席簽發'),
    marks: [{ x: 16, y: 26, label: t('塔 1') }, { x: 26, y: 16, label: t('塔 2') }, { x: 9, y: 34, label: t('塔 3') }],
    lines: [
      eos('命令簽好了。你還缺什麼嗎？'),
      lin('不缺。三座塔，日落前拆完。', 'ATTACK'),
    ],
  },
];

export const SCENES = {
  opening: [lin('基準一就位。井群七十八，比公告低。'), lin('探針分開採。別擠同一口。')],
  march: [lin('五名尖兵到齊。出發拆塔。', 'ATTACK'), zhou('你們來真的。', 'ANNOYED')],
  downward: [lin('看到塔了。管線朝下。'), zhou('廢話，通報上有圖。'), lin('什麼通報？'), zhou('少裝。', 'ANNOYED')],
  pressure: [zhou('停火！那座有壓！', 'WARNING'), eos('有人喊停，你就停嗎？')],
  first: [lin('第一座。')],
  turn: [
    lin('水位 {lowest}，還在掉。', 'WARNING'),
    lin('不對。抽水的塔拆了，水位該往上走。'),
    zhou('誰在抽？我往下灌了三年！', 'ATTACK'),
    zhou('通報送了三次，你們誰看過？', 'ATTACK'),
    lin('我沒收到。'),
    eos('水位在掉，剩下兩座，你還想留著？'),
    lin('想。'),
    eos('你懷疑的是讀數，還是我？'),
    lin('讀數沒有問題。'),
  ],
  charge: [
    lin('要撐多久？'),
    zhou('備援管三分鐘接好。停抽，人上塔，手別放。'),
    zhou('還有，天線在你拆的那座。我叫不到車隊。', 'ANNOYED'),
    lin('什麼車隊？'),
    zhou('來救塔的。看到議會的燈，他們會先炸。'),
    zhou('恭喜，現在塔歸你守。'),
  ],
  relayBegin: [lin('觀測車的天線夠長。喊什麼？'), zhou('146.5，喊鐵砧收錘。他們只認這句。')],
  relayHalf: [lin('鐵砧收錘。重複，鐵砧收錘。', 'ATTACK')],
  relayDone: [zhou('聽到了。車隊停了。'), zhou('你口音很怪。')],
  rigLost: [zhou('塔沒了。小陳那班在裡面。', 'WARNING'), lin('還有一座。')],
  anvil: [zhou('全部停車！要打，先打我這台！', 'ATTACK')],
  handover: [zhou('我的車到了。塔還我。')],
  calm: [lin('全員停火。'), lin('{lowest}。停住了。')],
  signal: [mist('水頭 {low} 到 {high}，有九成把握。'), mist('你們的圖，少畫了一條斷層。'), zhou('誰在我的頻道上？', 'ANNOYED')],
  lostCar: [eos('基準一？', 'WARNING')],
  lostWater: [lin('井壁裂了。關閥，全部關閥。', 'WARNING')],
  lostRigs: [zhou('兩座都沒了。收工。')],
} satisfies Record<string, readonly Line[]>;

export const STORYLETS: readonly Storylet[] = [
  // Before the first rig falls.
  { id: 'thirst', when: { phase: 'restraint', event: 'second', pumping: atLeast(5), inPhase: atLeast(14) }, lines: [zhou('五支探針。喝得比我整個工班還兇。')] },
  { id: 'thinning', when: { phase: 'restraint', event: 'second', lowest: [RED_LINE + 1, 54] }, lines: [lin('{lowest}。抽水機太密了。')], every: 40 },
  { id: 'crossed', when: { event: 'crossed', phase: 'restraint' }, lines: [eos('那條線，不是你自己畫的嗎？')], every: 30 },
  { id: 'kitchen', when: { event: 'second', nearCamp: true }, lines: [zhou('那排是廚房。你要拆廚房？', 'ANNOYED'), lin('退後。命令只寫了塔。')] },
  { id: 'fault', when: { event: 'second', onFault: true }, lines: [lin('護盾只剩七成。公告圖沒標這裡。'), zhou('斷層都不知道，還敢來？')] },
  { id: 'firstBlood', when: { event: 'crewDown', phase: 'restraint' }, lines: [zhou('小陳，退！退到塔後面！', 'WARNING')] },
  { id: 'sunset', when: { phase: 'restraint', event: 'second', inPhase: atLeast(170), rigs: 3 }, lines: [eos('日落會為了你延後嗎？')], every: 90 },
  { id: 'probe', when: { event: 'probeDown' }, lines: [lin('探針斷訊。記下位置。')], every: 45 },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('車身中彈。儀器還活著。', 'WARNING')] },
  // Afterwards.
  { id: 'stillPumping', when: { phase: 'rescue', event: 'second', pumping: atLeast(1), inPhase: atLeast(9) }, lines: [zhou('探針還在抽！你是救井還是喝水？', 'ATTACK')], every: 22 },
  { id: 'pressed', when: { phase: 'rescue', event: 'second', manned: 2, rigs: 2 }, lines: [zhou('壓力上來了。手別放。')] },
  { id: 'unmanned', when: { phase: 'rescue', event: 'second', manned: 0, pumping: 0, inPhase: atLeast(16) }, lines: [zhou('塔上沒人！閥在倒轉！', 'WARNING')], every: 30 },
  { id: 'column', when: { phase: 'rescue', event: 'wave' }, lines: [lin('車隊到了。{coming} 個人。')], every: 30 },
  { id: 'theirs', when: { phase: 'rescue', event: 'crewDown' }, lines: [zhou('別打死！那是我的人！', 'WARNING'), lin('那就叫他們停。'), zhou('我在叫！', 'ATTACK')] },
  { id: 'wall', when: { phase: 'rescue', event: 'wall' }, lines: [zhou('用牆擋。好，牆不會流血。')] },
  { id: 'order', when: { phase: 'rescue', event: 'second', inPhase: atLeast(55) }, lines: [eos('我的命令，是哪個字看不懂？'), lin('收訊不良。')] },
  { id: 'sinking', when: { phase: 'rescue', event: 'second', lowest: atMost(46) }, lines: [lin('{lowest}。地面在響。', 'WARNING')], every: 35 },
];

export const CAMP: Frame = {
  place: t('鑽井營區　19:40'), note: t('戰後'), marks: [{ x: 54, y: 38, label: t('鑽井營區') }],
  lines: [
    zhou('七號井？你們的拆除令上寫七號？'),
    lin('寫了。'),
    zhou('那口井三十年前就灌漿封死。這一帶沒人提七號。'),
    lin('簽發日也不對。比我的觀測報告早三天。'),
  ],
};
/** The evening depends on how many of the crew are missing. */
export const TOLL = {
  none: [zhou('我的人一個都沒少。這筆人情先記著。')],
  some: [zhou('今天少了 {losses} 個。名字我抄給你，你自己看。'), lin('給我。')],
  many: [zhou('少了 {losses} 個。茶沒了。', 'ANNOYED'), lin('名單給我。'), zhou('你沒資格拿。', 'ATTACK')],
} satisfies Record<string, readonly Line[]>;
export const QUESTION: Frame = { place: t('議長席來訊　20:15'), lines: [eos('觀測官，北緣可以結案了嗎？', undefined, 'command-ready-2')] };
export const ANSWERS = {
  honest: { label: t('如實上報：塔在回灌，通報被壓下'), lines: [lin('不行。那三座塔在回灌，有人壓了通報。'), eos('三次都沒送到你手上，不覺得可惜嗎？'), lin('我沒說是三次。')] },
  partial: { label: t('只報水位，先自己查七號井'), lines: [lin('水位穩了。其他的，我還在查。'), eos('那三份舊通報，值得你花時間嗎？'), lin('不值得。')] },
} satisfies Record<string, { label: string; lines: readonly Line[] }>;
export const DEBTS = {
  well: t('七號井：封閉三十年，卻寫在今天的拆除令上。'),
  date: t('簽發日：比觀測報告早三天。'),
  reports: t('三次通報：你沒提過次數，議長知道。'),
  signal: t('無署名訊號：說公告圖少一條斷層。'),
  names: t('工班名單：{losses} 人。'),
} as const;
