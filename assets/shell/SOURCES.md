# 外殼圖片來源與規格

全部由本專案的程式算圖，沒有外部素材。`src/ui/shell/art.ts` 是唯一點名這些檔案的程式；`tests/shell.test.ts` 檢查檔名、尺寸與大小。

| 檔名 | 尺寸 | 上限 | 產生方式 |
|---|---|---|---|
| `cover.webp` | 1920×1080 | 320 KB | `node scripts/shell.mjs cover`（場景 `scripts/cover.glsl`） |
| `cover-far.webp` | 480×270 | 16 KB | 同上；越白越近，供視差使用 |
| `beta/cover.webp` | 1024×576 | 60 KB | 同上；單檔版的靜態封面 |
| `stage-<派系>.webp` | 504×504，透明底 | 40 KB | `node scripts/shell.mjs stage`；沒有顯示卡時代替立體模型 |
| `result-<派系>-<won\|lost>.webp` | 1920×1080 | 320 KB | `node scripts/shell.mjs numerics-won numerics-lost`（場景 `scripts/shell/<派系>.glsl`、姿勢與燈光 `scripts/shell/stills.mjs`） |

派系代號：`analyticals`、`numerics`、`agents`、`stochastics`。

## 換成外部原畫

以同檔名、同尺寸的 WebP 覆蓋即可，不必改程式；新增尚未存在的結算圖也一樣，缺圖的派系先顯示該派色的底圖。結算圖右側 40% 會被統計面板蓋住，主角請放在左半邊。視窗比 16:9 窄時裁掉右側。換封面時 `cover-far.webp` 也要一起換，否則視差會錯位；沒有深度圖就刪掉它，封面改為靜止。請在本檔記下來源與授權。
