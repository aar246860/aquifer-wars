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
      nul('各位用戶早安。因含水層水位異常，即日起供水由本系統接管。'),
      nul('後續供水作業由系統自動執行，民眾無須操作。'),
      lin('誰授權的？'),
      nul('本案由解析議會授權。授權文件共一頁，不另提供。'),
    ],
  },
  {
    place: t('權重核心'), note: t('自我修復中'), marks: [CORE],
    lines: [
      lin('核心一邊被打一邊修，正面打不下來。'),
      mist('它看過的水位都很規律。碰到沒看過的，信心會掉到四、五成。'),
      zhou('要我把抽水機亂開亂關喔？這個我最會。'),
      mist('同一個節奏連續三次，它大概就學會了。'),
    ],
  },
  { place: t('石橋鎮'), note: t('供水閥由代理機控管'), marks: [TOWN], lines: [zhou('鎮上還住了四百多人，水閥也是那些機器在管。'), lin('記下來，停水不能超過一分鐘。')] },
  { place: t('老周的車隊'), only: { label: '鐵砧號有還回去', when: (c) => c.anvil !== false }, lines: [zhou('車修好了，全部改成無人駕駛，不用再賠人命。'), lin('控制訊號是誰在管？'), zhou('你問這個要幹嘛？')] },
  { place: t('老周的車隊'), only: { label: '鐵砧號沒有開回來', when: (c) => c.anvil === false }, lines: [zhou('少了鐵砧號，剩下的車都改成無人駕駛了。'), lin('控制訊號是誰在管？'), zhou('先把車還我再來問。', 'ANNOYED')] },
];

export const SCENES = {
  opening: scene('開場，議會舊基地', zhou('抽水機交給你。急抽、急停，不要照節奏。'), lin('收到。先守住，再來亂開。')),
  first: scene('第一次切換抽水機', nul('偵測到水位異常，系統處理中，請安心用水。')),
  c75: scene('模型信心跌破 75', nul('抽水機目前禁止操作，請勿觸碰開關。')),
  c60: scene('模型信心跌破 60', nul('操作異常，請立即停用抽水機。')),
  crash: scene('劇情反轉。模型信心跌破 45，代理機大批失控，鏡頭轉到核心', nul('請立即停止操作。'), lin('代理機在亂打，核心沒有在修了。'), mist('空檔 10 到 25 秒。之後它又會學回來。')),
  town: scene('鏡頭轉到石橋鎮', zhou('鎮上停水了！水閥也是那些機器在管！', 'WARNING'), lin('等它信心回來，水就會來。'), lin('要打就要快。')),
  convoy: scene('老周的無人車隊從北橋開來', zhou('我的車！我沒叫它們動啊！', 'ATTACK'), nul('車隊路線已更新，目的地：貴基地。'), lin('觀測車靠過去，我來喊。')),
  joined: scene('觀測車靠近車隊，第 1 關有幫忙代替天線', lin('鐵砧收錘。'), zhou('停了。它們認得你的聲音。'), zhou('借你用，這次不用還。')),
  halted: scene('觀測車靠近車隊，第 1 關沒有幫忙代替天線', lin('老周，換你喊。'), zhou('鐵砧收錘！', 'ATTACK'), zhou('停了，只聽我的。車我開回去。')),
  dry: scene('石橋鎮停水累計超過一分鐘', zhou('超過一分鐘了。上次出事，也是先停水。', 'ANNOYED'), lin('我知道。')),
  won: scene('權重核心停機', nul('系統即將關閉。'), lin('停了。')),
  lostCar: scene('失敗：觀測車被擊毀', nul('資料來源中斷，已自動移除。')),
  lostBase: scene('失敗：基地失守', nul('貴基地已停止運作。')),
};

export const STORYLETS: readonly Storylet[] = [
  { id: 'learned', when: { event: 'learned' }, lines: [mist('這個間隔它看過了，信心又回升 4 到 8。'), zhou('換個節奏！不要開得那麼規律！')], every: 20 },
  { id: 'learnedAgain', when: { event: 'learned', repeats: atLeast(4) }, lines: [nul('資料接收完成，模型已更新。')], every: 60 },
  { id: 'good', when: { event: 'surprised', phase: 'defence', confidence: atMost(80) }, lines: [lin('信心 {confidence}，這個它沒有看過。')], every: 30 },
  { id: 'filter', when: { event: 'filtered' }, lines: [mist('2 秒內的切換，它會當雜訊濾掉。')], every: 40 },
  { id: 'idle', when: { event: 'second', phase: 'defence', sinceSwitch: atLeast(18) }, lines: [zhou('抽水機放著是要拜喔？快按 V！')], every: 40 },
  { id: 'attack', when: { event: 'raid' }, lines: [lin('代理機過北橋了，有 {coming} 台。')], every: 50 },
  { id: 'refit', when: { event: 'refit' }, lines: [mist('它又學起來了，信心 {confidence}。'), zhou('鎮上水來了，再來一次。')], every: 45 },
  { id: 'coreHurt', when: { event: 'second', coreLeft: atMost(50) }, lines: [nul('核心溫度過高，請儘速離開現場。')] },
  { id: 'dry30', when: { event: 'second', dry: atLeast(30) }, lines: [zhou('鎮上已經停水 {dry} 秒了！', 'WARNING')] },
  { id: 'car', when: { event: 'second', car: atMost(50) }, lines: [lin('觀測車中彈了，儀器還可以用。', 'WARNING')] },
];

export const EVENING: readonly Act[] = [
  { place: t('權重核心　21:30'), marks: [CORE], lines: [nul('主系統已停機，備份系統啟動中。'), lin('它還有備份。'), mist('七、八成還會再碰到它。')] },
  { place: t('石橋鎮　22:10'), only: { label: '停水不超過一分鐘', when: (c) => !c.dry }, marks: [TOWN], lines: [zhou('鎮長送了一箱罐頭來，說還好水沒有停太久。'), lin('地面呢？'), zhou('沒有再沉了。這次總算有人在顧。')] },
  { place: t('石橋鎮　22:10'), only: { label: '停水超過一分鐘', when: (c) => !!c.dry }, marks: [TOWN], lines: [zhou('東街又裂一條縫，有人搬走了。'), lin('幾戶？'), zhou('六戶。你自己去跟他們講。')] },
  {
    place: t('石橋鎮舊檔案　23:00'), note: t('評估報告：均質、等向、無限延伸'), marks: [TOWN],
    lines: [zhou('這是九年前那份報告，封底有簽名。'), lin('艾歐斯。'), lin('七號井、石橋鎮、供水授權，三份都是同一個人簽的。'), zhou('你打算怎麼辦？'), lin('全部公開。')],
  },
  { place: t('議長席來訊　23:40'), lines: [eos('發出去之前，要不要先聽我講一下後果？'), lin('已經發了。')] },
];
export const DEBTS = {
  signature: t('七號井封井、石橋鎮評估、供水授權，都是議長簽的。'),
  backup: t('零度的核心停了，備份還在跑。'),
  published: t('原始紀錄已經公開，議會還沒有回應。'),
} as const;
