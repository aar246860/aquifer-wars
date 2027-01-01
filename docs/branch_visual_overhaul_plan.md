# 主堡升階視覺重造：工作紀錄

分支 `feat/branch-visual-overhaul`，自 `feat/age-branch-upgrades` 的 `1cf616d` 分出。只動美術、介面與繪圖；`src/engine/` 與 8 條分支的數值不動。

## 一、動工前的基準

| 檔案 | SHA-256 |
| --- | --- |
| `balance/matches.jsonl` | `3dc0d7d76088eb9d3714c1dc827ec433ddec233b788713fb05dad0eeadfb40f8` |
| `balance/summary.json` | `8eb4944be414e643edaf7b2ddd6aa86a21cc2c19584e320b9be8e452bd39f892` |
| `balance/pde2d/matches.jsonl` | `17f9b748028797d059615e3df376d33c9383e799b27a6b36ee0fe22245700fa9` |
| `balance/pde2d/summary.json` | `e4332dfae2eda04240873b60e082492e2aef3620922d1a5ed477a59f1dadd5e0` |

重跑：`node scripts/balance.mjs 101-108,201-208,301-308 artifacts/after`，再比對雜湊。

## 二、分支、單位與主堡

| 分支 ID | 名稱 | 派系 | 質變單位（ID） | 原本的單位 | 主堡 ID |
| --- | --- | --- | --- | --- | --- |
| `lagging` | 延遲理論／Lagging Theory | 理論解析解派 | 蓄能延遲砲（`tide`） | 水頭延遲機 | `axiom` |
| `metamaterial` | 水力超材料／Hydraulic Metamaterials | 理論解析解派 | 導流稜鏡（`mirror`） | 鏡像井召喚師 | `axiom` |
| `fdm` | 有限差分／Finite Differences | 數值解派 | 網格推進裝甲（`karst`） | 湧水鑽機 | `command` |
| `meshless` | 無網格法／Meshless Methods | 數值解派 | 無網格散兵（`upwind`） | 迎風差分步兵 | `command` |
| `attention` | 注意力機制／Attention | AI / SciML 派 | 多頭狙擊機（`graph`） | 圖神經節點 | `datalake` |
| `pinn` | 物理資訊神經網路／Physics-Informed Network | AI / SciML 派 | 守恆重盾衛隊（`pinn`） | 物理守恆守衛 | `datalake` |
| `kriging` | 地質統計／Geostatistics | 序率隨機派 | 條件模擬伏擊者（`lurker`） | 克利金潛伏者 | `prior` |
| `ensemble` | 序率分析／Stochastic Analysis | 序率隨機派 | 系綜湧群（`swarm`） | 蒙地卡羅湧群 | `prior` |

單位與主堡的模型在 `scripts/stage2/*.js`，由 `scripts/stage2/bake.mjs` 烘焙成圖集，戰場以一次 instanced draw 全部畫完。改裝另成四個圖集 `kit-<派系>`，只有進階分支對戰才載入。

## 三、風格錨點

- 領袖：艾歐斯 `axiom`、老周 `command`、零度 `datalake`、灰霧 `prior`。遊戲內為 `assets/leaders/<派系>.webp`；設定圖存在本機 `assets/art-ref/portraits/`，不進 Git。
- 每張立繪都餵入三張參考：同派領袖成品、領袖設定圖、質變單位原本的設定圖。

## 四、生圖通道

本機 `codex exec` 內建的圖像工具可用，輸出 1672×941。阻斷條件未觸發。Prompt 全文在 `docs/branch_art_prompts.md`；重畫用 `python scripts/branches/prompts.py generate <ID>`，局部修改用 `mend <ID>`。

## 五、流程

1. `scripts/branches/prompts.py`：生成原圖到 `assets/art-ref/branches/`（不進 Git）。
2. `scripts/branches/banners.py`：檢查頭頂留白、明暗、色相、白邊與文字，補足留白後輸出 1120×630 WebP。
3. `scripts/stage2/kit-*.js`：改裝模型；`scripts/branches/studio.mjs` 與 `sheet.py` 拍成對照總表。
4. `scripts/branches/badges.py`：同一批模型 45° 棚拍，輸出卡片上的單位徽章。
5. `src/ui/BranchPicker.tsx`、`src/ui/branch.css`：二選一介面；精簡字句在 `src/ui/branchWords.ts`，完整說明仍取自 `src/data/branches.ts`。
6. `src/render/stage2/kits.ts`：戰場上把改裝疊到單位與主堡。

## 六、人工檢查留下的修正

- `lagging`：舉起的手接在左臂上，卻畫成右手。已用 `mend` 只重畫這隻手；其他七張的手逐一核對過，左右正確。
- 立繪上緣補出的空間不再複製邊緣像素，改為原圖的暗部，亮線在到達上緣前淡出；檢查加一項「補出部分不得有拖影」。
- 改裝圖集的畫框曾切到尖端。`bake.mjs` 現在會指出被切到的名稱方向與像素數，輸出必須沒有這種訊息。
- 有限差分的盾板跟車體轉，因為正面減傷以車體方向計算；其餘改裝跟砲塔轉。
