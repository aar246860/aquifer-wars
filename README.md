# AQUIFER WARS

**線上試玩（公開測試版）：https://aar246860.github.io/aquifer-wars/**

免費、免安裝、無廣告的瀏覽器即時戰略，作為地下水科普與課堂示範。雙方共用一座含水層：抽水互相干涉，過度抽水引發地層下陷；四個陣營分別代表解析解、數值解、AI / SciML 與序率四種建模方法，理論解析解派的王牌取材自延遲達西定律（Lagging Darcy's law）。需要滑鼠與鍵盤，建議視窗 1280×800 以上；有顯示卡時使用 2.5D 畫面。

操作：左鍵框選，右鍵移動、採集與攻擊，`A` 加左鍵攻擊移動，`B` 建造，`U` 王牌，滾輪縮放。完整按鍵見封面的「操作說明」。

電腦觀戰：在「自由對戰」把模式切到「電腦觀戰」，兩派都由電腦操作，全圖沒有戰爭迷霧，可暫停、切換 1x／2x／4x、點選查看任一單位、建築或井群；手機與平板可用單指平移、雙指縮放。課堂或通訊軟體可直接貼網址，例如 `?mode=spectate&faction=analyticals&opponent=numerics&map=standard`；`faction` 是陣營 A、`opponent` 是陣營 B（`analyticals`、`numerics`、`agents`、`stochastics`），`map` 為 `standard`、`river`、`fault`，另可加 `difficulty=easy` 與 `seed=`。同一個種子與 `scripts/balance.mjs` 是同一場對局。

英文介面：封面右上角的「English」，或在網址加 `?lang=en`；選過的語言會記在瀏覽器裡，預設為中文；六關劇情戰役也有英文版。譯文在 `src/i18n/`：`en.ts` 是介面文字，以中文原句為鍵，漏譯時型別檢查會失敗；`en.story.ts` 是劇情戰役，`en.data.ts` 是單位與建築，`en.lines.ts` 是台詞字幕，由 `tests/i18n.test.ts` 檢查缺漏。

本機執行：`npm ci`，再執行 `npm run dev`。推送到 `main` 時由 `.github/workflows/deploy-pages.yml` 建置並部署；子路徑以環境變數 `VITE_BASE=/aquifer-wars/` 指定，部署前可用 `node scripts/pages.mjs` 檢查；它也會走完四派舞台與八張結算圖，後面加網址則檢查線上版。

In English: a free browser strategy game (open beta) in which four schools of groundwater modeling compete for a single aquifer, made for outreach and teaching. The interface and the six-mission story campaign are available in English: use the button on the cover, or add `?lang=en` to the address.

瀏覽器即時戰略。理論解析解派、數值解派、AI / SciML 派、序率隨機派四選一，對手由電腦操作另外三派之一。

| 指令 | 用途 |
| --- | --- |
| `npm run dev` | 開發伺服器，http://localhost:5188；同時開兩份工作目錄時，用環境變數 `AW_PORT` 換埠，測試與算圖工具也跟著換 |
| `npm test` | Vitest：引擎、戰鬥、AI、間距與素材規則 |
| `npm run e2e` | Playwright 1280×800，截圖存於 `artifacts/screenshots/` |
| `npm run build` | 型別檢查並輸出 `dist/` |
| `npm run beta` | 封測版：單一 `dist-beta/index.html`，點兩下即可開啟 |
| `node scripts/balance.mjs 101-108,201-208,301-308 balance` | 電腦對電腦的平衡統計，三批種子共 864 場：四派所有對陣、三張地圖、先後手互換；最後加 `pde2d` 則改用真實 PDE 水文模式 |
| `node scripts/cover.mjs` | 產生舊版兩派構圖的 1200×630 圖 `artifacts/cover.png`（網頁分享圖改用 `public/og-cover.jpg`，來源見 `assets/shell/SOURCES.md`）。場景是 `scripts/cover.glsl`，由顯示卡即時繪製，不用外部圖片，也不放進遊戲 |
| `python scripts/fonts.py <源樣明體> <思源黑體> <Oxanium>` | 重做 `assets/fonts/` 的字型子集與 `src/ui/fonts.css`；改了畫面文字而 `tests/fonts.test.ts` 報缺字時執行 |
| `node scripts/cursors.mjs` | 重畫 `assets/cursors/` 的滑鼠指標（32 px 與 64 px）；熱點座標寫在 `src/ui/cursors.css` |
| `node scripts/trailer.mjs` | 產生 43.2 秒宣傳片與封面圖：直式 `artifacts/trailer-reels-9x16.mp4`、橫式 `artifacts/trailer-landscape-16x9.mp4`。在真實遊戲中逐格錄製，分鏡、字幕與語音時刻在 `scripts/trailer.shots.mjs`。只重混聲音加 `--sound`，只看某幾秒加 `--stills 1.2,30`；需要 ffmpeg |
| `node scripts/trailer.mjs --lang=en` | 英文版宣傳片，2.5D 畫面：`artifacts/trailer-en-reels-9x16.mp4`、`trailer-en-landscape-16x9.mp4` 與兩張封面。分鏡在 `scripts/trailer.shots.en.mjs`。`--from 9 --to 14` 只重錄其中幾個鏡頭，`--draft` 用顯示卡試剪。字幕一律整行淡入並由 96% 放大到 100%，錄製時逐格檢查，畫面上不會出現半個單字。先執行一次 `node scripts/stage2/bake.mjs "" "" artifacts/trailer/atlas 3` 可換成 3 倍圖集，畫面較銳利 |
| `python scripts/portraits/prompts.py generate [角色…]` | 依 `docs/portrait_gen_prompts.md` 的 Prompt 呼叫 `codex` 生圖，四視圖設定圖存入 `assets/art-ref/portraits/`（共 20 張，約 32 MB，只留在本機、不進 Git；沒有這些圖仍可遊玩與建置，只有重新烘焙才需要） |
| `python scripts/portraits/bake.py [角色…]` | OpenCV 量測設定圖的剪影，還原立體形狀並貼回筆觸，寫入 `assets/busts/`（共 20 尊）；校正數據在 `scripts/portraits/calibration.json`。需要 numpy、scipy、OpenCV、Pillow |
| `python scripts/portraits/plates.py [派系…]` | 由同一批設定圖製作四派領袖立繪，寫入 `assets/leaders/` 與單檔版的小圖 |
| `python scripts/portraits/stretch.py [角色…]` | 列出各轉角下被拉長的畫面比例；烘焙時據此算出每尊的安全轉角 |
| `node scripts/portraits/frames.mjs <資料夾> [角色…]` | 逐格擷取每種狀態的動作（每秒 30 格），供下一項檢查；需開發伺服器與顯示卡，全部約 1.6 GB |
| `python scripts/portraits/check.py <資料夾>` | OpenCV 檢查拉長、撕裂、漏縫、模糊與跳動，寫入 `scripts/portraits/motion.json` 與單張總表 `artifacts/portraits-motion.jpg` |
| `node scripts/portraits/table.mjs [角色…]` | 產生 20 尊「角色 × 狀態」對照表 `artifacts/portraits-table-<派系>.jpg`，需開發伺服器與顯示卡（埠號用 `AW_PORT`） |
| `node scripts/art/sculpt.mjs <人物>-stage 2300`，再 `python scripts/art/paint.py <人物>-stage --layers` | 重畫選擇畫面的背景（`-back`）與網站用的舊版領袖圖（`eos`、`korr`、`null`、`mist`；`-stage` 為選擇畫面的構圖，`-wide` 為網站橫幅）。前者用顯示卡算出人物每一點的朝向、深度、材質與受光，後者以程式筆觸上色；需要 numpy、OpenCV、numba。人物造型與燈光在 `scripts/art/figures/` |
| `node scripts/stage2/bake.mjs` | 以 three.js 在本機 Chromium 烘焙 2.5D 圖集到 `assets/stage2/`：共用一套、四派各一套，每套有漫反射、法線、自發光、影子四張，同一組座標。全部約 2 分鐘，只烘一派加派系名稱；需要 ffmpeg。模型在 `scripts/stage2/` 的各派檔案 |
| `node scripts/stage2-compare.mjs` | 開發伺服器執行中時，輸出新舊畫面對照、灰階、點光掃描與 FPS 到 `artifacts/stage2/` |
| `python scripts/balance_charts.py balance` | 由上列統計畫圖（需要 matplotlib），圖存在資料夾裡的 `figures/`；目前的結果見 `BALANCE_BASELINE.md` |

## 網址參數

| 參數 | 說明 |
| --- | --- |
| `intro=1\|0` | `1`：播放 3D 開場，不管以前看過沒有；`0`：不播放。帶有對戰、教學或戰役參數的網址一律不播放，也不下載影片 |
| `faction=analyticals\|numerics\|agents\|stochastics` | 我方陣營；有效時略過選單直接開打 |
| `opponent=` 同上 | 電腦陣營，不能與我方相同 |
| `map=standard\|river\|fault` | 標準對稱場、河川補注走廊、高異質斷層帶 |
| `seed=N` | 固定亂數種子 |
| `difficulty=easy\|standard` | 電腦難度，預設標準 |
| `physics=legacy\|pde2d` | 地下水模式，預設 `legacy`；只影響自由對戰與電腦觀戰，教學與戰役一律 `legacy` |
| `tau=2` | 只用於 `pde2d`：通量鬆弛時間（小時，0 至 12），預設 0 即達西定律 |
| `stage2=off\|force` | `off` 強制使用舊的 2D 畫面；`force` 在沒有顯示卡時也用 2.5D（測試與錄影用，很慢） |
| `debug&scenario=portraits-preview` | 20 尊 3D 頭像預覽，可切換四派主力或單一派系：七種狀態、警告原因、播錄音、新舊切換、量測耗時；加 `battle=agents` 等場景名稱可疊在實際戰場上 |
| `scenario=stage2-slice` | 解析派對攻城車的光影試驗場，按 `U` 可放王牌 |
| `scenario=skirmish\|agents\|stochastics\|ultimates` | 直接看交火場面；`ultimates` 可加 `faction=`，按 `U` 再點左鍵即可施放（序率隨機派按 `U` 立即施放） |
| `corridor` | 直接進入主廊亂鬥的選角畫面 |
| `campaign` | 直接開啟戰役選單；`campaign=<關卡>` 直接進簡報：`ideal`、`shield`、`unmapped`、`confidence`、`axiom`、`unsteady` |
| `portraits=drawn` | 不用 3D 頭像，改用原頭像 |
| `tutorial` | 直接開啟互動教學；`tutorial=2` 到 `tutorial=4` 從該章開始 |
| `debug` | 開放 `window.__AW__` 供測試使用 |

無效的值一律退回預設，並在畫面上說明。

## 3D 開場

第一次進站時，封面畫好之後會播放 36 秒的開場動畫（先靜音，可開啟音效），隨時可按「略過」、`Esc` 或空白鍵；之後只能由封面的「觀看 3D 開場」重播。系統設定減少動態效果時不會自動播放。

- 影片在 `public/video/`：同一支片的 MP4 與 WebM，各不超過 10 MB，瀏覽器只會下載其中一種。只有 `src/ui/shell/film.ts` 可以引用；播放器是 `Intro.tsx`。不播放時不會發出影片請求。
- 載入失敗、斷線或連續 4 秒沒有畫面時，自動回到封面。封測單檔版不含影片。

## 2.5D 畫面

所有對戰、場面與教學預設使用 2.5D 畫面：地面、單位與建築由 WebGL2 打光，血條、選取框、文字與戰爭迷霧仍畫在上層的 2D 畫布。只讀取對戰狀態，不影響模擬。

- 圖集依對局載入：共用一套加上場派系，兩派對局約 4.7–6.5 MB；選角時先取回圖檔，開場載入畫面在打光、著色器與首幀都備妥後才淡出；最長等 5 秒，逾時先用 2D 畫面開打，備妥後再換上。
- 沒有 WebGL2、只有軟體繪圖、圖檔載入失敗或繪圖環境中斷時，自動改用 2D 畫面。封測單檔版一律使用 2D 畫面，也不含圖集。
- 執行期在 `src/render/stage2/`：`atlas.ts` 載入圖集、`stage.ts` 決定畫什麼、`action.ts` 處理火光與煙塵、`compositor.ts` 與 `shaders.ts` 負責打光、`terrainMaps.ts` 由地形高度推出法線與陰影。
- 指令列圖示、選單肖像與單位圖鑑仍是 2D 圖。

## 對局中的指引

- 自由對戰開場時，戰場右上方有「開局三步」：建造採集建築取得算力、蓋兵營、生產 3 個單位並推進。完成的步驟會打勾，三步做完自動收起；按「關閉指引」後不再出現，可在暫停選單重新開啟。
- 算力不足而無法生產或建造時，提示會說明下一步，並標出超算節點與要按的按鈕。規則在 `src/ui/guide.ts`，只讀取對戰狀態。
- 未選取的單位與建築也看得出敵我：我方是青色圓環與綠色血條，敵方是紅色菱形、紅色輪廓與紅色血條。
- `Ctrl` + `1`–`9` 設定編隊，數字鍵呼叫，連按兩下移到該隊。

## 互動教學

封面的「互動教學」共四章：「採集與水位」「建造、生產與算力」「斷層與網格」「王牌施放」。以解析解派對數值解派進行，每章是獨立場面，可重來、跳過或離開。

- 為了縮短等待，左側井群的初始水位預設為 60（正式對局為 100）；第 2 章的邊界條件塔已建好、數據增為 400；第 3 章的敵方攻城車已停火；第 4 章的聖殿與算力已備妥。這些簡化都寫在教學面板上。
- 場面、步驟與過關條件在 `src/ui/tutorial.ts`，面板在 `TutorialPanel.tsx`。教學只讀取對戰狀態，操作一律走正常命令。

## 戰役

封面按「劇情戰役」進入，或用網址 `?campaign`（選單）、`?campaign=ideal`（直接進某一關簡報）。共六關，過關後解鎖下一關；選擇會影響後面的關卡。

- 簡報與戰後對話：空白鍵、Enter 或點擊，先補完整句，再到下一句；也可以跳過。
- 劇情鏡頭期間戰鬥暫停；空白鍵下一句，Esc 跳過。
- 第 1 關井群水位低於 40 累計 15 秒即失敗。反轉之後可以「從反轉處重來」。
- 進度與選擇存在瀏覽器的 `localStorage`（鍵 `aquifer-wars/campaign/1`）。
- 第 4 關的抽水機、第 5 關的延遲脈衝、第 6 關的喊話，按任務面板上的按鈕或 `V`。
- 第 5 關雙方同派：我方腳下是青色圓環，敵方是橘色角框加頂上箭頭。
- 劇本在 `src/campaign/missions/*.script.ts`。改完後執行 `AW_WRITE=1 npx vitest run tests/campaign.test.ts tests/missions.test.ts`，讓 `docs/NARRATIVE_BIBLE.md` 第 7–12 章同步。
- 設計與技術邊界：`docs/NARRATIVE_BIBLE.md`、`docs/CAMPAIGN_FEASIBILITY.md`。

## 主廊亂鬥

封面按「主廊亂鬥」進入，或用網址 `?corridor`。單線 3 對 3，玩家操作一名英雄，其餘五名由電腦操作，一局約 5 到 8 分鐘。桌機用鍵盤滑鼠，手機與平板橫放後用觸控。

- 與標準對戰完全分開：程式在 `src/modes/corridor/`，不建立標準對戰的 `Game`，也不讀寫 `src/engine/` 的狀態；只借用地圖尺寸常數、地面繪製與打光的著色器、頭像和音樂。
- `sim/` 是模擬（每秒固定 60 步，自有亂數，同一個種子得到同一場），`gl/` 是畫面，`ui/` 是選角、介面與結算，文字在 `words.ts` 與 `en.ts`。
- 英雄共十名：六個劇情身分，加上四個由既有單位升格的菁英原型。沈知微在通過戰役第 6 關後才開放；測試時用 `?corridor&debug&unlock`。
- `?corridor&debug&picks=eos,zhou,lin,null,pinn,mist&seed=3` 直接開打，前三名是我方，第一名由玩家操作。
- `sh scripts/corridor/arenas.sh 100 1 2 3 4 5 6`：六批各 100 場電腦對戰，列出局時與各英雄勝率。環境變數 `WITS=0.75,0.75` 是兩隊電腦的能力。
- `node scripts/corridor/speed.mjs 1440x900 4`：六名英雄連續施放時量 600 幀，第二個數字是處理器放慢的倍數，需要顯示卡。
- `node scripts/corridor/forge.mjs [英雄,英雄]`：重做十名英雄的立體模型與四張貼圖 `assets/figures/`；`faces.mjs` 重做選角用的小頭像。
- `node scripts/corridor/look.mjs <伺服器> <英雄> <資料夾>`：轉盤近照；`near.mjs` 在真正的對戰畫面裡近看站立、走動與出招。
- 封測單檔版不含這個模式。設計與盤點見 `docs/corridor_mode_plan.md`。

## 聲音

音效以 Web Audio 即時合成。單位死亡與建築崩塌的聲音依派系與大小區分，配方與同時發聲上限在 `src/audio/wreck.ts`。`assets/audio/` 可另放環境音、開場、勝利、戰敗四個 MP3，檔名、提示詞與登記方式見該資料夾的 `SOURCES.md`。

- 只有 `src/audio/clips.ts`（基礎音檔，合計上限 600 KB）、`src/audio/voices.ts`（角色語音，合計上限 3 MB）、`src/audio/music.ts`（配樂，合計上限 5 MB）可以引用音檔，且限本地 MP3；圖片與遠端網址仍然禁止（`tests/rules.test.ts`、`tests/audio.test.ts`、`tests/voices.test.ts`、`tests/music.test.ts` 會檢查）。
- 角色語音放在 `assets/voice/<派系>/`，字幕（`src/comms/lines.ts`）與唸詞（`src/comms/speech.ts`）分開；沒有錄音的台詞只播合成通訊音。新增與轉檔方式見該資料夾的 `SOURCES.md`。
- 語音只載入玩家自己的派系，右上角可單獨關閉；封測單檔版不含語音，也不顯示這個按鈕。
- 配樂放在 `assets/music/`：主選單播放一次主題曲；對戰循環玩家派系的曲目，每播兩遍休息 40 秒。角色說話時降 6 dB，基地警報時降 10 dB，可單獨關閉。封測單檔版不含配樂。
- 建置時才列出現有檔案：缺檔不會發出請求。讀取或解碼失敗時，結算改用合成音，環境音與開場則不播放。
- 封測版把音檔內嵌在單一 HTML 內，因為從磁碟開啟的頁面不能讀取旁邊的檔案。

## 數值解派操作

`R` 修復機械單位與建築（每 4 點結構 1 數據）、`E` 網格步兵隱式穩定模式、`D` 攻城車架設／機動、`V` 停火散熱。
混合選取時 `D`、`E` 只作用於該兵種。選取中沒有攻城車時，`D` 捲動畫面。

鏡頭：滾輪以游標為中心縮放，按住滑鼠中鍵拖曳平移，游標靠近視窗邊緣、WASD 與方向鍵捲動。命令與 WASD 同鍵時命令優先；暫停選單的「WASD 專用捲動」開啟後，攻擊移動改用 `Q`、停止 `X`、架設 `Z`（互動教學中不適用）。程式在 `src/ui/camera.ts`。

## 序率隨機派操作

- 建築由隨機種子體突變而成：工兵本身會被消耗，施工中取消則歸還工兵與 75% 費用。
- 主堡與變異圖節點展開空間相關場；節點、孵化池與同化核心必須建在場內（採樣井不受限），孵化池另需先有節點。單位在場內移速 +15%，有 15% 機率完全閃避遠程單體攻擊；近戰與濺射無法閃避。
- 蒙地卡羅湧群一次孵化 2 隻。戰鬥單位每次攻擊的傷害乘上 0.65–1.35 的隨機係數。湧群命中會附帶雜訊霧：目標攻速 -15%，2 秒，不疊加。
- 湧群受到的濺射傷害 ×0.5，EnKF 期間再乘 1.3；對解析派護盾的傷害 ×0.55，打到結構則為全額。
- `B` 讓潛伏者潛地／鑽出。與種子體混選時 `B` 是潛地，單獨選取種子體時才是建造。潛地後不能移動，地刺直線貫穿、會被地形擋住。
- 潛地單位對敵方不可見、不可點選，開火也不會現形。三派的 T2 單位（召喚師、攻城車、守恆守衛）與主堡可偵測 6 格，其餘完工建築 4 格。
- `U` 立即施放 EnKF，不需指定落點。條件不足時只說明原因，不扣資源。

## 通訊頭像

主控台左側的頭像顯示發言者的狀態，優先權由高到低：王牌施放、警告、不耐煩、攻擊／移動、選取、待機。

- 剛點選的單位負責發言；框選與編隊則依戰術兵種、主力、工兵的順序。沒有選取時由指揮端待機。
- 兩秒內接連點同一單位，第 4 下會惹惱牠。換單位、停頓或下令都會重新計算。
- 受創警告每次 1.2 秒，至少隔 3 秒才再觸發。CFL 或幻覺超過 60、解析派在斷層上失去護盾、潛伏者被偵測時，警告會持續到狀況解除。警告中下令仍有字幕與確認音。
- 台詞分頁顯示，滑鼠停在頭像上可看全句。台詞在 `src/comms/lines.ts`，每頁上限 9 個全形字。
- 頭像只讀取對戰狀態，不影響模擬。系統設定「減少動態效果」時，取消震動與閃爍。
- 敵方目標潛地或進入迷霧後會自動取消選取。
- 狀態機在 `src/comms/machine.ts`，造型在 `heads.ts`，`/gallery.html?portraits` 可看全部頭像。

### 3D 頭像

四派各五尊（工兵、主力、兩種戰術單位、總部），每個單位都有自己的頭像，不共用；建築由總部代答。`scripts/portraits/` 把設定圖量成立體浮雕，待機姿勢看到的就是原畫，轉頭、呼吸與打光由 three.js 即時繪製。主控台、戰役簡報室與局內電台都使用；`CAST` 與 `SQUAD` 在 `src/comms/bust/cast.ts`。

- 狀態完全來自 `src/comms/machine.ts`；`performer.ts` 只負責把狀態轉成動作。下顎由語音的低頻音量驅動，戴頭盔的角色改由光學件隨音量明滅；沒有錄音時依字幕節奏。
- three.js 與頭像檔都在需要時才下載：對戰開始時載入自己的五尊（每派約 0.4 MB），點到敵方才載入那一尊。單檔封測版不含這兩者。
- 顯示卡上平時最多留 5 尊，最久沒顯示的先釋放；正在畫面上的不釋放，總數以 7 尊為限（`shelf.ts`）。不再使用的畫面尺寸也會釋放。
- 無法使用 WebGL2、檔案載入失敗或繪圖環境中斷時，自動改用原頭像。頭像與戰場使用各自的繪圖環境，互不影響。
- 參考圖中數值派總部的正確名稱是 `RIG COMMANDER`。

## 含水層

自由對戰與電腦觀戰另有「真實 PDE 水文模式」，逐格求解二維瞬變地下水流；方程式、參數、驗證與限制見 `docs/aquifer-pde2d.md`。以下是預設的標準模式：

- 每口數據井有水位 0–100，每 tick 補注並扣除 6 格內所有「正在抽水」工兵的疊加洩降，敵我都算。單趟載量在水位 50 以上為全額，往下線性減到一半。儲量與水位分開計算；算力節點不受影響。
- `river` 近河 4 格內的井補注 2.5 倍。河道不可通行、不可建造，視線與射擊可越過；兩座橋可通行但不可建造。
- 緊鄰黏土的井水位跌破 30，地面先裂開 3 秒（黃圈是範圍，裡面的淺色圈是剩下的時間），接著塌成一個坑：正在圈內的地面單位受 26 傷害、跌進坑裡 1.4 秒不能動，最後半秒爬上最近的坑緣。坑的範圍半徑 3 格、維持 8 秒，地面單位移速 ×0.6。水位回到 35 以上才會再次觸發。
- 主基地有三口井跌破 30，基地門口的黏土就會變空（地面出現龜裂紋）。之後任何一方有 4 個以上單位擠在上面行進或交火，腳下就會裂開、塌陷；同一個基地每 14 秒最多一次。待命的單位會自己離開裂圈，倒灌預警時也會自己離開河邊；有命令的不會。
- `river` 每 70 秒倒灌一次（第一次在 1 分 40 秒），方向隨機，提前 5 秒預警。浪頭把橋面和兩岸 0.9 格內的單位捲到較近的岸上並往下游帶，每次受 20 傷害；近河的井同時補水 45。
- 戰役任務與「真實 PDE 水文模式」不會有門口塌陷與倒灌；後者的地面下陷由求解器計算，不會回復。
- 視野外的井只顯示最後看到的水位。
- 數值集中在 `src/data/aquifer.ts`，計算在 `src/engine/aquifer.ts`，三張地圖在 `src/map/layouts/`。

## 終極建築與必殺

兵營完成後，工兵可用 `B`、`C` 建造終極建築（250 數據、200 算力，施工 45 秒，每位玩家同時限一座）。指令卡左側的王牌欄顯示目前缺什麼、施工進度、冷卻或充能；可施放時按 `U`，再以左鍵（序率隨機派除外）點戰場或小地圖上任何已探索的位置，`Esc` 或右鍵取消。冷卻屬於玩家，重建不會重置。

| 陣營 | 建築 | 必殺 | 冷卻 | 代價 |
| --- | --- | --- | --- | --- |
| 解析解派 | 記憶核聖殿 | 延遲達西共鳴核：半徑 5.5 格、5 秒，我方單位只先承受 30% 傷害（斷層上 60%），其餘延後；結束時結算 35%，並以延後總量的 50% 放出波前（每個敵方單位上限 120，不傷建築） | 75 秒 | 75 算力 |
| 數值解派 | 耦合多物理重工 | 全隱式耦合壓密：半徑 5 格、8 秒，全體攻城車 CFL 歸零且免疫；範圍內敵方建築每秒 22、敵方單位移速 ×0.55；結束後開過火的攻城車重組 4 秒不能開火 | 80 秒 | 100 算力 |
| AI / SciML 派 | 多代理編排中樞 | 神經算子零樣本編排：1.2 秒前兆後空投 3 台蒸餾體與 1 台核心，存在 12 秒；核心被毀則其餘立即失控 | 65 秒 | 充能 100（每次蒸餾命中 +4） |
| 序率隨機派 | 貝氏同化核心 | EnKF 全域資料同化：全圖、9 秒，傷害鎖定 1.5 倍、移速 +20%，照亮已探明且仍有水的井群周圍 7 格；期間受濺射傷害 +30%，結束後湧群移速 ×0.75、2.5 秒 | 75 秒 | 85 算力 |

- 結算不致死；聖殿在力場期間被毀則緩衝立即全額結算、可以致死，且沒有波前。
- 壓密傷害先扣護盾。分隊的蒸餾回饋加倍但不充能，解散不計損失與擊殺。
- 敵方施放時雙方都聽得到並看到名稱，落點只有在視野內才會顯示。
- 數值在 `src/data/ultimates.ts`，規則在 `src/engine/ultimates.ts`，特效在 `src/render/ultimateFx.ts`。

## 規格沒有寫明、由實作決定的部分

- 移動速度沒有單位，採 1 點 = 1.5 格/秒（`SPEED_TILES_PER_POINT`），這樣才能在 500 ticks 內走完對角。
- 抽水強度每秒 1.4：單一工兵不會讓水位下降，井群密集開採才會。
- `fault` 的雙高地只是外觀，沒有高低差戰鬥規則。
- 依平衡統計調整、與規格書不同的數值：斷層上解析派護盾逐漸流失到 70%（規格為減半）、黑盒代理機結構 60（規格 55）、湧群的濺射與護盾係數。空投的蒸餾體是黑盒代理機的 65%，因此由 36 變為 39。
- 開局 150 數據、5 名工兵；建造與生產時間、採集時間、能量值、力場牆血量 240 均為自訂。
- CFL 熱度：停止射擊 3 秒後每秒降 16，下達停火（`V`）則立即開始降；癱瘓結束後留 40；未架設時每發 +6；超過 60 熱度條閃爍。
- AI / SciML 派的四條補充規則寫在 `src/data/agents.ts` 開頭。
- 主堡與邊界條件塔不受力場限制，否則無法開局；擷取塔與兵營需要力場。
- 濺射不傷友軍；中央高出水量井群每趟 12 數據。
- 序率隨機派的五條補充規則寫在 `src/data/stochastics.ts` 開頭。偵測距離由邊緣量到邊緣。
- 閒置與攻擊移動中的戰鬥單位至少會注意 6 格內的敵人（`NOTICE`），近戰單位才不會站著挨打；原三派的射程都夠長，不受影響。
- 四派電腦共用 `src/ai/ai.ts`，各派差異在 `numerics.ts`、`analyticals.ts`、`agents.ts`、`stochastics.ts`；強度調整見 `STANDARD_AI`。
- 電腦不會無限對峙：固定地點都搜過後，改去最久沒看到的地方；出兵時間過了 150 秒仍湊不滿人數也會出發。

## 第三方素材

字型與圖示的來源、作者與授權見 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
