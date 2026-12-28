import { scene, type Act } from '../director';
import { atLeast, atMost, type Storylet } from '../storylets';
import { eos, lin, mist, nul, zhou } from './voices';
import { t } from '../../i18n';

/** Every word of mission 4; printed in docs/NARRATIVE_BIBLE.md. */
const TOWN = { x: 9, y: 38, label: t('石橋鎮') }, CORE = { x: 53, y: 38, label: t('權重核心') };

export const BRIEFING: readonly Act[] = [
  {
    place: t('全頻道公告　06:00'), marks: [CORE],
    lines: [
      nul('各位用戶早安。含水層波動過大，供水已由我接管。'),
      nul('您已不需要做決定。'),
      lin('誰授權的？'),
      nul('授權單位為解析議會。文件共一頁，已為您省略。'),
    ],
  },
  {
    place: t('權重核心'), note: t('自我修復中'), marks: [CORE],
    lines: [
      lin('核心一邊挨打一邊修。正面打不下來。'),
      mist('它見過的水位全都很規律。遇到沒見過的，信心會掉到四、五成。'),
      zhou('要我把抽水機亂開亂關？這我最拿手。'),
      mist('同樣的節奏重複三次，它大概就學會了。'),
    ],
  },
  { place: t('石橋鎮'), note: t('供水閥由代理機管理'), marks: [TOWN], lines: [zhou('鎮上還住四百多人。水閥也是它的機器在管。'), lin('記下來。停水不能超過一分鐘。')] },
  { place: t('老周的車隊'), only: { label: '鐵砧號還了', when: (c) => c.anvil !== false }, lines: [zhou('車修好了，都改成無人駕駛。省人命。'), lin('誰管控制訊號？'), zhou('你問這個幹嘛？')] },
  { place: t('老周的車隊'), only: { label: '鐵砧號沒有回來', when: (c) => c.anvil === false }, lines: [zhou('少了鐵砧號，剩下的車都改成無人駕駛。'), lin('誰管控制訊號？'), zhou('先把車還我再問。', 'ANNOYED')] },
];

export const SCENES = {
  opening: scene('開場，議會舊基地', zhou('抽水機在你手上。急抽、急停，別照節拍。'), lin('收到。先守，再亂。')),
  first: scene('第一次切換抽水機', nul('偵測到水位異常。這是正常現象，請勿擔心。')),
  c75: scene('模型信心跌破 75', nul('請您停止操作抽水機，感謝您的配合。')),
  c60: scene('模型信心跌破 60', nul('請停止操作。感謝配合。')),
  crash: scene('反轉。模型信心跌破 45，代理機成片失控，鏡頭移到核心', nul('請停止。'), lin('代理機在打空氣。核心沒在修了。'), mist('窗口 10 到 25 秒。之後它會重新擬合。')),
  town: scene('鏡頭移到石橋鎮', zhou('鎮上停水了！閥門也是那些機器在管！', 'WARNING'), lin('信心回來，水就回來。'), lin('要打就速戰速決。')),
  convoy: scene('老周的無人車隊從北橋開來', zhou('我的車！我沒叫它們動！', 'ATTACK'), nul('車隊已最佳化。目的地：您的基地。'), lin('觀測車靠過去。我來喊。')),
  joined: scene('觀測車靠近車隊，第 1 關代替過天線', lin('鐵砧收錘。'), zhou('停了。認得你的聲音。'), zhou('借你用。這次不用還。')),
  halted: scene('觀測車靠近車隊，第 1 關沒有代替天線', lin('老周，喊。'), zhou('鐵砧收錘！', 'ATTACK'), zhou('停了。只認得我。車我開回去。')),
  dry: scene('石橋鎮停水累計超過一分鐘', zhou('一分鐘了。上次也是從停水開始的。', 'ANNOYED'), lin('我知道。')),
  won: scene('權重核心停機', nul('請停。'), lin('停了。')),
  lostCar: scene('失敗：觀測車損毀', nul('讀數來源已移除。感謝您的配合。')),
  lostBase: scene('失敗：基地失守', nul('您的基地已不需要您。')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'learned', when: { event: 'learned' }, lines: [mist('這個間隔它見過。信心回升 4 到 8。'), zhou('換個節奏！別開得那麼規律！')], every: 20 },
  { id: 'learnedAgain', when: { event: 'learned', repeats: atLeast(4) }, lines: [nul('感謝您提供規律的訓練資料。')], every: 60 },
  { id: 'good', when: { event: 'surprised', phase: 'defence', confidence: atMost(80) }, lines: [lin('信心 {confidence}。它沒見過這個。')], every: 30 },
  { id: 'filter', when: { event: 'filtered' }, lines: [mist('2 秒以內的切換，它當成雜訊濾掉。')], every: 40 },
  { id: 'idle', when: { event: 'second', phase: 'defence', sinceSwitch: atLeast(18) }, lines: [zhou('抽水機要供著拜嗎？快按 V！')], every: 40 },
  { id: 'attack', when: { event: 'raid' }, lines: [lin('代理機過北橋。{coming} 台。')], every: 50 },
  { id: 'refit', when: { event: 'refit' }, lines: [mist('重新擬合完成。信心 {confidence}。'), zhou('鎮上有水了。再來一次。')], every: 45 },
  { id: 'coreHurt', when: { event: 'second', coreLeft: atMost(50) }, lines: [nul('核心溫度偏高。建議您離開。')] },
  { id: 'dry30', when: { event: 'second', dry: atLeast(30) }, lines: [zhou('鎮上停水 {dry} 秒了！', 'WARNING')] },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('車身中彈。儀器還活著。', 'WARNING')] },
];

export const EVENING: readonly Act[] = [
  { place: t('權重核心　21:30'), marks: [CORE], lines: [nul('備份已啟動。備份已啟動。備份已啟動。'), lin('它有備份。'), mist('七、八成會再見到它。')] },
  { place: t('石橋鎮　22:10'), only: { label: '停水不超過一分鐘', when: (c) => !c.dry }, marks: [TOWN], lines: [zhou('鎮長送了一箱罐頭。說水停得不久。'), lin('地面呢？'), zhou('沒再下陷，這次總算有人盯著。')] },
  { place: t('石橋鎮　22:10'), only: { label: '停水超過一分鐘', when: (c) => !!c.dry }, marks: [TOWN], lines: [zhou('東街又裂了一道。有人搬走了。'), lin('幾戶？'), zhou('六戶。自己去跟他們說。')] },
  {
    place: t('石橋鎮舊檔案　23:00'), note: t('評估報告：均質、等向、無限延伸'), marks: [TOWN],
    lines: [zhou('九年前那份報告。封底有簽名。'), lin('艾歐斯。'), lin('七號井，石橋鎮，供水授權。三份，同一個簽名。'), zhou('打算怎樣？'), lin('全部公開。')],
  },
  { place: t('議長席來訊　23:40'), lines: [eos('你發出去之前，不想先聽聽後果嗎？'), lin('已經發了。')] },
];
export const DEBTS = {
  signature: t('七號井封井、石橋鎮評估、供水授權，都是議長簽的。'),
  backup: t('零度的核心停了，備份還在跑。'),
  published: t('原始紀錄已經公開，議會還沒有回應。'),
} as const;
