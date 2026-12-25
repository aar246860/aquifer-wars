import type { FactionId } from '../data';
import type { Rank } from './machine';

/**
 * What the portraits say. `|` turns the page: the bar below the picture holds nine full-width characters.
 * Every page has to fit (tests/comms.test.ts measures them all); the tooltip shows the line in one piece.
 */
export interface Script { ready: readonly string[]; move: readonly string[]; attack: readonly string[]; warning: readonly string[]; annoyed: readonly string[] }

/** Full-width characters that fit into the caption. */
export const PAGE_WIDTH = 9;
export const STANDBY = '總部待機訊號';

/** Width in full-width characters. Latin letters, digits and blanks take a little more than half. */
export const widthOf = (text: string): number => [...text].reduce((w, c) => w + (c.codePointAt(0)! < 0x2000 ? 0.6 : 1), 0);

/** Pages for the bar, without the comma or full stop at their end, and the whole line. */
export function paged(text: string): { pages: string[]; line: string } {
  const parts = text.split('|');
  return { pages: parts.map((p) => p.trim().replace(/[，。；]$/, '')), line: parts.join('') };
}

export const SCRIPTS: Record<FactionId, Record<Rank, Script>> = {
  analyticals: {
    worker: {
      ready: ['測點就緒。', '水頭讀數穩定。', '微元探針上線。'],
      move: ['沿流線前進。', '前往測點。', '座標已代入。'],
      attack: ['以測錘應戰。', '擾動目標水頭。'],
      warning: ['探針受損！', '讀數異常！'],
      annoyed: ['再戳下去，|水頭就不是穩態了。', '我只是一個微元，|積分才有意義。', '每點一次，|我就偏微分一次。'],
    },
    line: {
      ready: ['Theis 尖兵待命。', '井函數已備妥。', '等候初始條件。'],
      move: ['洩降錐推進中。', '按解析路徑移動。', '了解，徑向前進。'],
      attack: ['代入目標座標！', '洩降開始！', '以井函數擊破！'],
      warning: ['護盾邊界鬆動！', '假設不再成立！'],
      annoyed: ['請別派我去斷層帶，|均質假設會裂開。', '你按得這麼勤，|是在做階梯抽水嗎？', '無限延伸含水層，|也沒有無限耐心。'],
    },
    tactical: {
      ready: ['鏡像井已對稱。', '虛像與我同在。', '邊界在我手中。'],
      move: ['虛井同步移動。', '重設對稱軸。', '邊界隨我而行。'],
      attack: ['疊加原理，啟動！', '鏡像反擊！'],
      warning: ['對稱性破壞！', '鏡面出現裂紋！'],
      annoyed: ['別戳了，|對面那個也會痛。', '你點我四下，|鏡像井算八下。', '只要邊界夠多，|我就有無限分身。'],
    },
    command: {
      ready: ['公理堂聽候指示。', '邊界條件已審定。', '推導進行中。'],
      move: ['已列入證明。', '照章辦理。', '條件成立，准行。'],
      attack: ['以定理之名。', '此題必須有解。'],
      warning: ['公理遭受質疑！', '結構受擊！'],
      annoyed: ['只要邊界夠乾淨，|全都能求封閉解。', '催稿沒有用，|證明不能外插。', '此處顯然成立，|留給閣下練習。'],
    },
  },
  numerics: {
    worker: {
      ready: ['鑽機暖好了。', '工具都在車上。', '現地組報到。'],
      move: ['收到，開過去。', '路面顛，坐穩。', '前往工區。'],
      attack: ['拿鑽頭招呼他！', '這也算鑽探！'],
      warning: ['車殼破了！', '誰在打工程車！'],
      annoyed: ['我在等混凝土，|你在等什麼？', '安全帽不是按鈕，|別一直敲。', '再點一次，|就要填工安單了。'],
    },
    line: {
      ready: ['迎風步兵報到。', '差分格式已鎖定。', '時間步長就緒。'],
      move: ['逐格推進。', '順著通量走。', '下一個節點。'],
      attack: ['迎風面，開火！', '一階精度也夠！', '壓過去！'],
      warning: ['格點失守！', '殘差上升！'],
      annoyed: ['我有數值擴散，|不是沒瞄準。', '一格一格走，|急什麼。', '別問為什麼卡住，|賈可比矩陣重組中。'],
    },
    tactical: {
      ready: ['攻城車就位。', '網格已加密。', '砲管溫度正常。'],
      move: ['履帶轉動。', '重裝移動中。', '慢，但是會到。'],
      attack: ['裝填，目標鎖定！', '細網格轟擊！', '整片區域求解！'],
      warning: ['CFL 超標！', '車體過熱！'],
      annoyed: ['再催射速，|CFL 條件|就要發散了！', '網格再密下去，|明年才算得完。', '別拍砲管，|它現在九十度。'],
    },
    command: {
      ready: ['指揮總站收到。', '伺服器全數上線。', '排程等你一句話。'],
      move: ['排入佇列。', '照進度表走。', '工單已開。'],
      attack: ['全線迭代！', '算力全開！'],
      warning: ['總站受擊！', '機房失火了！'],
      annoyed: ['再點也不會|比較快收斂。', '你要精度，|還是要今天交？', '報告長官，|這題記憶體不夠。'],
    },
  },
  agents: {
    worker: {
      ready: ['爬蟲已載入。', '資料管線暢通。', '等待提示詞。'],
      move: ['抓取路徑中。', '轉往目標。', '正在走訪節點。'],
      attack: ['抽取對方特徵。', '強制擷取！'],
      warning: ['連線不穩！', '封包遺失！'],
      annoyed: ['請求過於頻繁，|請稍後再試。', '我已讀過網站條款，|大概。', '你的點擊，|已納入訓練集。'],
    },
    line: {
      ready: ['黑盒上線。', '權重載入完成。', '信心值九成九。'],
      move: ['推論路徑中。', '梯度下降前進。', '已泛化至該處。'],
      attack: ['開始蒸餾！', '輸出最大化！', '目標已分類！'],
      warning: ['分布偏移！', '輸入超出範圍！'],
      annoyed: ['這不是幻覺，|這是高創意度|樣本外內插。', '正在從敵方殘骸|蒸餾新權重……', '別問我為什麼，|我也解釋不了。'],
    },
    tactical: {
      ready: ['守恆約束已啟用。', '殘差歸零。', '物理損失正常。'],
      move: ['攜帶約束移動。', '質量守恆前進。', '校正圈跟上。'],
      attack: ['施加物理懲罰！', '違反守恆者，罰！'],
      warning: ['守恆式不平衡！', '約束遭破壞！'],
      annoyed: ['點擊沒有守恆，|你的耐心也沒有。', '我負責讓他們|別亂說話。', '損失函數裡，|有一項是你。'],
    },
    command: {
      ready: ['中樞已連線。', '各代理回報正常。', '請輸入任務。'],
      move: ['任務已分派。', '編排完成。', '排入推論佇列。'],
      attack: ['全體代理，執行！', '平行推論啟動！'],
      warning: ['中樞遭受攻擊！', '節點離線！'],
      annoyed: ['我可以再答一次，|但答案會不同。', '您的額度，|即將用完。', '身為模型，|我不該不耐煩。'],
    },
  },
  stochastics: {
    worker: {
      ready: ['種子已撒下。', '亂數已初始化。', '等候突變。'],
      move: ['隨機漫步中。', '朝期望值前進。', '往高機率區走。'],
      attack: ['擲骰子吧！', '小樣本也咬人！'],
      warning: ['樣本流失！', '外殼裂開！'],
      annoyed: ['換一個種子，|結果就不一樣。', '別急著採樣，|我還沒收斂。', '我會變成什麼？|看機率。'],
    },
    line: {
      ready: ['湧群聚集。', '樣本數充足。', '第一萬次實現。'],
      move: ['機率雲移動。', '群體擴散。', '馬可夫鏈推進中。'],
      attack: ['大數法則，衝！', '全部抽樣！', '淹沒期望值！'],
      warning: ['變異過大！', '樣本折損！'],
      annoyed: ['別看我單隻很弱，|我們是蒙地卡羅大軍。', '這次攻擊命中率在| 95% 信賴區間內|——大概吧。', '你點的是我，|還是我的複本？'],
    },
    tactical: {
      ready: ['潛伏者聆聽中。', '變異圖已擬合。', '我知道他們在哪。'],
      move: ['沿相關方向移動。', '相關距離之內。', '無聲前進。'],
      attack: ['尖刺，內插！', '最佳線性，不偏！'],
      warning: ['位置暴露！', '估計誤差擴大！'],
      annoyed: ['噓，|我正在內插你。', '塊金效應，|就是別靠太近。', '離我越遠，|越不相關。'],
    },
    command: {
      ready: ['先驗已建立。', '母巢等待觀測。', '機率場穩定。'],
      move: ['更新後驗。', '權重已調整。', '依機率執行。'],
      attack: ['全體同化！', '系集收斂！'],
      warning: ['母巢受擊！', '先驗動搖！'],
      annoyed: ['你的觀測，|誤差有點大。', '我早就預料到了，|有五成把握。', '再多資料，|也救不了壞先驗。'],
    },
  },
};

/** Name of a line, for its recording: `line-ready-1`, counted from one; `launch` for the ultimate. */
export const lineId = (rank: Rank, part: keyof Script, index: number): string => `${rank}-${part}-${index + 1}`;
export const LAUNCH_ID = 'launch';

/** The order in which lines take turns: recorded ones first, otherwise as written. */
export function inTurn(faction: FactionId, rank: Rank, part: keyof Script, recorded: (id: string) => boolean): { id: string; text: string }[] {
  const all = SCRIPTS[faction][rank][part].map((text, i) => ({ id: lineId(rank, part, i), text }));
  return [...all.filter((l) => recorded(l.id)), ...all.filter((l) => !recorded(l.id))];
}

/** Said when the ultimate goes off. */
export const LAUNCH: Record<FactionId, string> = {
  analyticals: '延遲達西，|共鳴釋放！',
  numerics: '全隱式鎖定，|開始壓密！',
  agents: '零樣本編排，|展開！',
  stochastics: '全域同化，|收斂！',
};
