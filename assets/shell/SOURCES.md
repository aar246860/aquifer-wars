# 外殼圖片來源與規格

全部由本專案的程式算圖，沒有外部素材。`src/ui/shell/art.ts` 是唯一點名這些檔案的程式；`tests/shell.test.ts` 檢查檔名、尺寸與大小。

| 檔名 | 尺寸 | 上限 | 產生方式 |
|---|---|---|---|
| `cover.webp` | 1920×1080 | 320 KB | `node scripts/shell.mjs cover`（場景 `scripts/cover.glsl`） |
| `cover-far.webp` | 480×270 | 16 KB | 同上；越白越近，供視差使用 |
| `beta/cover.webp` | 1024×576 | 60 KB | 同上；單檔版的靜態封面 |
| `stage-<派系>.webp` | 504×504，透明底 | 40 KB | `node scripts/shell.mjs stage`；沒有顯示卡時代替立體模型 |
| `result-<派系>-<won\|lost>.webp` | 1920×1080 | 320 KB | `node scripts/shell.mjs <派系>-won <派系>-lost`（場景 `scripts/shell/<派系>.glsl`、姿勢與燈光 `scripts/shell/stills.mjs`） |
| `film-font.woff` | 開場動畫介面用到的字 | 24 KB | Noto Sans TC（思源黑體）粗體的子集，SIL OFL 1.1，授權全文見 `film-font.LICENSE.txt`；全形括號由同一字型的半形括號移位而成；改動這些按鈕的文字時要重做子集 |

派系代號：`analyticals`、`numerics`、`agents`、`stochastics`。

| 派系 | 勝利 | 敗北 |
|---|---|---|
| `analyticals` | 水面如鏡，井函數之環全亮，流網鋪在水上 | 環斷裂，斷層切開水面，水流入裂縫 |
| `numerics` | 加密網格亮起，水渠通向遠方的井架 | 網格發散，井架傾倒，鑽機陷入塌陷坑 |
| `agents` | 機櫃同步閃動，光在地面的神經網路中流動 | 面板滿是雜訊，機櫃傾倒，外漏的冷卻液結冰 |
| `stochastics` | 晶體長滿含水層，克利金等值線發光，巢穴張開 | 晶體灰死斷裂，巢穴隨地面陷落 |

## 換成外部原畫

以同檔名、同尺寸的 WebP 覆蓋即可，不必改程式。四派的結算圖都已備齊；若檔案缺少或載入失敗，畫面改用該派色的底圖。結算圖右側 40% 會被統計面板蓋住，主角請放在左半邊。視窗比 16:9 窄時裁掉右側。換封面時 `cover-far.webp` 也要一起換，否則視差會錯位；沒有深度圖就刪掉它，封面改為靜止。請在本檔記下來源與授權。
