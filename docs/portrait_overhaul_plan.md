# 頭像重造：工作紀錄

分支 `feat/portraits-autogen-cv`（獨立 worktree，從 `origin/main` b194a09 分出）。未經確認不合併、不推送 `main`。

## 0. 動工前的基準

| 檔案（b194a09） | SHA-256 |
| --- | --- |
| `balance/matches.jsonl` | `92049dc62510ac4f61af0678bb664c19aba30de63965a92d387aa2b003c9400c` |
| `balance/summary.json` | `b615731d29cb8919f67dea2128ef1de7c40e8a037c107ef7b7eb140c7bbfeceb` |

Git tree：`src/engine` = `9c89ebe8242d2e4bbca2ca65579d662cd6e59a12`，`src/data` = `bd4c4b86603ee92cd31e2fbaf79b23052b872a99`。

本機的 `main`（bc61cef）落後 `origin/main` 17 個 commit，該處兩檔的雜湊是 `24c3811743ea0b6af706af6a64a3837585684b08677038e74609f13d0fc36165` 與 `b95bf2bd0381fbdc3e0da648cc5c7ed1e0973c8884fb531aedd3d7b4e663d611`。這裡以分支起點為準。

## 1. 盤點

動工前共有 16 顆局內 3D 頭模，另有 4 張選角立繪。16 種作戰單位當中，4 種第二期單位沒有自己的頭模，借用同派「戰術」階級的那一顆。

| 派系 | 工兵 | 主力 | 戰術 | 借用戰術頭模的單位 | 總部（所有建築共用） |
| --- | --- | --- | --- | --- | --- |
| 理論解析解派 | `probe` | `theis` | `mirror` | `tide` | `axiom`（Eos 艾歐斯） |
| 數值解派 | `rover` | `upwind` | `mesh` | `karst` | `command`（Korr 老周） |
| AI／SciML 派 | `crawler` | `blackbox` | `pinn` | `graph` | `datalake`（Null 零度） |
| 序率隨機派 | `seed` | `swarm` | `lurker` | `braid` | `prior` |

選角代表：Eos、Korr、Null，以及當時只出現在選角畫面的 Mist（灰霧，`mist`）。戰役的林澈使用 `theis`，艾歐斯、老周、零度使用各派總部頭像。

除了借用之外，同派各顆頭模也由同一套頭骨函式（`scripts/busts/face.mjs`）長出來，所以看起來像同一個人換裝。

原本的管線：

- 選角畫面：`scripts/art/sculpt.mjs`（GLSL SDF）→ `scripts/art/paint.py` → `assets/leaders/*.webp` → `LeaderStage`（WebGL2 視差）。
- 局內：`scripts/busts/bake.mjs`（SDF 黏土）→ `assets/busts/*.bust` → `src/comms/bust/`（three.js 即時繪製）。沒有硬體加速或單頁測試版時，退回像素頭像 `src/comms/portraitRenderer.ts`。

## 2. 環境實測

| 項目 | 結果 |
| --- | --- |
| Python 3.11、`opencv-python` 4.13、`numpy` 2.4 | 已安裝，可用 |
| Playwright Chromium 硬體繪圖 | 可用（ANGLE D3D11，GTX 1050 Ti；旗標 `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`） |
| 命令列生圖 | 可用：`codex exec` 內建生圖工具，輸出 1672×941 PNG |

生圖通道可用，因此沒有觸發「停止回報」的條件。20 張四視圖都在 `assets/art-ref/portraits/`（只留在本機，不進 Git），逐字 Prompt 在 `docs/portrait_gen_prompts.md`。

任務原文在第三節的 Prompt 模板之後中斷（程式碼區塊沒有收尾，也沒有第四節）。後續的建模、驗證與回報方式由我自行決定。

## 3. 做法

1. **量測**（`scripts/portraits/sheet.py`）：OpenCV 從四視圖切出正面、四分之三、側面的剪影，對齊共同的列座標，並求出四分之三視角的實際角度。
2. **成形**（`scripts/portraits/bake.py`）：三個剪影取交集得到視覺外殼，再沿四分之三視角量成連續的深度浮雕，因此轉頭時不會露出沒有畫過的背面。
3. **上色**：四分之三視角的原畫就是貼圖，輪廓由畫作裁切。待機姿勢的鏡頭方向與它相同，所以畫面就是原畫。
4. **演出**（`src/comms/bust/`）：頭、身、下顎三個部位各自轉動，加上硬邊分階打光、派系輪廓光與會隨語音明滅的光學件。
5. **選角立繪**：`scripts/portraits/plates.py` 由同一批設定圖製作，沿用現有的背景與 `LeaderStage`。

校正數據寫在 `scripts/portraits/calibration.json`。

## 4. 第一次審圖後的修補

1. **灰霧**：序率派總部（`prior`）改用選角畫面的紫色護目鏡連帽造型，選角與局內取自同一張設定圖。原本的雕面造型留在本機的 `prior-unused-mask.png`。戰役第一段的「加密訊號」照劇情仍不露臉；沒有顯示卡時的像素備用頭像沒有改。
2. **橘色圓環**：來源是「暴露」警告的圓環，原本在合成的最後一步疊在整張畫面上。現在畫在背景層，被角色輪廓遮住，並改成派系色調的兩道淡圓環。
3. **選角留白**：艾歐斯與老周的立繪裁切放寬，`LOOK` 多一個 `crown`（頭頂位置），展開卡依它保留頭頂空間。寬面板裡背景照舊鋪滿，人物縮小站在前面（`stand`），從頭頂到嘴巴都在文字欄之上。
4. **狀態動態**：姿勢傾斜改在畫面平面內進行，不會拉長貼圖；左右轉與低頭另有每尊各自的安全上限（`reach`，烘焙時量出）。攻擊由下方打光、光學件脈衝；不耐煩持續搖晃；移動有步伐起伏。`scripts/portraits/check.py` 逐格比對畫面上每一點取自原畫何處，檢查拉長、撕裂、漏縫、模糊與跳動，結果在 `scripts/portraits/motion.json`。帽簷與水晶、煙囪與肩甲的交界原本會拉絲，已改遮罩並降低該尊的轉動量（`ease`）。
5. **設定圖**：`assets/art-ref/` 加入 `.gitignore`，分支歷史不含這些圖。
