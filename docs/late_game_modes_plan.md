# 後期對戰模式：盤點與改造方案

分支 `feat/late-game-skirmish-modes`，起點 `origin/main` = `789d60e`。本檔先寫盤點，再寫方案；數據與驗收結果另見 `docs/late_game_modes_report.md`。

## 一、動工前的基準

| 檔案（`balance/`） | SHA-256 |
| --- | --- |
| `matches.jsonl`（864 場，解析水位） | `3dc0d7d76088eb9d3714c1dc827ec433ddec233b788713fb05dad0eeadfb40f8` |
| `summary.json` | `8eb4944be414e643edaf7b2ddd6aa86a21cc2c19584e320b9be8e452bd39f892` |
| `pde2d/matches.jsonl`（864 場，二維地下水方程） | `17f9b748028797d059615e3df376d33c9383e799b27a6b36ee0fe22245700fa9` |
| `pde2d/summary.json` | `e4332dfae2eda04240873b60e082492e2aef3620922d1a5ed477a59f1dadd5e0` |

重跑一律寫進暫存資料夾再比對，不覆寫 `balance/`。

## 二、引擎是否寫死兩人

是。`PlayerId = 0 | 1`，而且「另一方」在多處直接寫成 `p === 0 ? 1 : 0`。

| 位置 | 兩人假設 | 處理 |
| --- | --- | --- |
| `engine/types.ts` | `PlayerId = 0 \| 1` | 擴為 `0 \| 1 \| 2 \| 3` |
| `engine/sim.ts` 建構式 | 兩個出生點、兩張迷霧、面向 ±1 | 由 `layout.starts` 決定人數；兩人時順序、編號不變 |
| `engine/sim.ts` `updateFog`、`checkVictory` | 迴圈 `[0, 1]`；全部建築歸零才算輸 | 依隊伍走訪；多人時改為主堡全失即淘汰 |
| `engine/combat.ts`、`behavior.ts`、`commands.ts`、`economy.ts` | `a.owner !== b.owner` 就是敵人 | `sim.foes(a, b)`：比較 `teamId` |
| `engine/skills.ts`、`ultimates.ts`、`agents.ts`、`stochastics.ts` | 同上；Darcy 場把延後傷害記在「另一方」 | 同上；記帳用 `sim.rival(p)` |
| `engine/traits/*` | `BOTH = [0, 1]`、區域位元 1／2、`other(p)` | 位元改 `1 << p`（兩人時仍是 1、2），查詢改用敵方遮罩 |
| `engine/ground.ts` | 河道、閘口各屬兩座主堡 | 只用於兩人地圖；盆地圖沒有閘口與洪水 |
| `map/*`、`engine/aquifer.ts`、`engine/movement.ts`、`engine/physics/*` | 地圖固定 64×48 | 尺寸改放在 `layout.w/h`，尋路與迷霧各自帶寬高 |
| `ai/ai.ts`、`branches.ts`、`agents.ts`、`stochastics.ts` | 敵人＝另一方、往地圖中心集結 | 新增「目前對手」，兩人時恆為另一方 |
| `render/sideMarks.ts`、`worldRenderer.ts`、`stage2/stage.ts` | 兩色、兩種底圈、敵方紅邊 | 顏色與底圈改用四格表；兩人時取前兩格 |
| `ui/game.ts` 小地圖、選取、右鍵 | 兩色；`owner !== ME` 就是敵人 | 同上；友軍另有標記，不可攻擊 |
| `ui/branch.ts`、`App.tsx` 廣播 | 只報一個對手 | 多人時收進頂部多方狀態列 |
| `ui/shell/ResultScreen.tsx`、`ui/report.ts` | `winner` 是 0 或 1、表格兩欄 | 以隊伍判定勝負、表格欄數依人數 |

尺寸也寫死在算繪層：`fogLayer`、`headLayer`、`waterTable`、`compositor`、`land`、`painter`、`shaders`、`stochasticFx`、`terrain`，以及 `camera` 與小地圖。這些全部改由地圖取得尺寸。河川與洪水只在兩人地圖出現，保留常數。

## 三、對標準 1v1 零影響的做法

1. 新規則是一個宣告式物件 `MatchRuleset`，掛在 `SimOptions.rules`。沒有這個物件時，`sim.rules` 為 `null`，所有新分支都不執行。
2. 敵我判定改成 `sim.foes(a, b)`。兩人對戰的隊伍是 `[0, 1]`，結果與 `a !== b` 逐次相同。
3. 走訪順序、物件編號、亂數呼叫次數都不變。新功能不使用模擬的亂數；AI 分幀只在超過兩人時生效。
4. 狀態指紋 `fingerprint()` 只在有規則物件時多寫欄位，舊對局的指紋字串不變。
5. 每完成一層就重跑抽樣指紋，完工後重跑完整 864 場（兩種水位模式），與上表比對。

## 四、三個模式

**地質停火協議。** 兩人圖以縱向中線分界，盆地圖以象限分界，隊友之間不設界。分界兩側各一格在停火期間設為不可通行，位置另有硬性夾限。敵對雙方在停火期間不能互相選為目標，傷害入口再擋一次。越界命令改到界線前並提示；越界攻擊、技能、進攻型王牌一律拒絕。電腦在停火期改用經濟節奏：不偵察、不出征、不編騷擾隊，先滿科技再補高階兵，最後 45 秒到屏障前散開集結，歸零即出發。越過屏障的移動命令會記住，屏障解除時自動執行。八分鐘停火的兩人對戰，頻寬上限改為 76，讓後段仍有兵可造。

**全科技・超頻決戰。** 倍率全部寫在規則物件：初始資源、初始頻寬、施工、訓練、冷卻、分支研究。建築與單位的前置條件免除，同一座建築自己的造價與時間仍在。人口上限不提高。

**四人大型盆地。** 新地圖 80×60，面積是標準圖的 1.56 倍，左右、上下鏡射對稱。人口上限調低，並以無頭模擬的最大單位數校準（每方 44）。失去最後一座主堡後，還有工兵的一方有 90 秒重建，超頻時依施工倍率縮短；未完工的地基不算主堡。2v2 可以點「呼叫友軍」指定地點，友軍會派兵前往。電腦思考依玩家編號錯開，同一步最多一位電腦思考。

## 五、效能守則

- 電腦每 12 步思考一次；四人時第 `p` 位在 `tick % 12 === p * 3` 思考，任兩位不會落在同一步。
- 淘汰時殘餘建築分批瓦解，不在同一步全部引爆。
- 屏障只畫畫面內的部分，路徑建立一次後重用，不在每幀配置新物件。
- 小地圖、迷霧、水位貼圖依地圖尺寸配置一次。
