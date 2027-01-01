# 第三方素材與授權

本檔列出遊戲實際收入的外部素材，以及只作參考、沒有取用內容的專案。網頁版建置時會把本檔一併輸出；隨程式打包的 npm 套件另列於建置輸出的 `licenses.md`。

## 收入遊戲的素材

### 字型

三套字型都只保留遊戲用到的字元，並依 SIL Open Font License 1.1 的要求改用自訂名稱，不沿用原字型名稱。子集由 `scripts/fonts.py` 產生，授權全文放在 `assets/fonts/` 內對應的 `.LICENSE.txt`。

| 遊戲內名稱與檔案 | 原始字型 | 作者 | 授權 | 修改內容 |
|---|---|---|---|---|
| Aquifer Serif<br>`aquifer-serif.woff2`<br>`aquifer-serif-arc.woff2` | 源樣明體 GenYoMin2 TW B，v2.100<br>https://github.com/ButTaiwan/genyo-font | But Ko；底稿為 Adobe 思源宋體 | SIL OFL 1.1<br>Copyright 2014-2019 Adobe, with Reserved Font Name 'Source' | 子集化並分成兩檔、改名、轉為 WOFF2 |
| Aquifer Sans<br>`aquifer-sans.woff2`<br>`aquifer-sans-story.woff2`<br>`aquifer-sans-arc.woff2` | 思源黑體 Noto Sans TC（可變字重）<br>https://github.com/google/fonts/tree/main/ofl/notosanstc | Adobe、Google | SIL OFL 1.1<br>Copyright 2014-2021 Adobe, with Reserved Font Name 'Source' | 子集化並分成三檔、字重限 400–700、改名、轉為 WOFF2 |
| Aquifer Digits<br>`aquifer-digits.woff2` | Oxanium 2.000（可變字重）<br>https://github.com/sevmeyer/oxanium | Severin Meyer 與 The Oxanium Project Authors | SIL OFL 1.1<br>Copyright 2019 The Oxanium Project Authors | 只留英數與符號、字重限 400–800、改名、轉為 WOFF2 |

### 命令圖示

`src/ui/glyphs.ts` 的 25 個圖示取自 Game-icons.net（https://github.com/game-icons/icons），授權為創用 CC 姓名標示 3.0（CC BY 3.0，https://creativecommons.org/licenses/by/3.0/）。修改內容：去除黑色底板，只留圖形路徑，顏色與大小由頁面決定。

| 作者 | 圖示 |
|---|---|
| Lorc（http://lorcblog.blogspot.com） | crossed-swords、checked-shield、cycle、claw-hammer、auto-repair、energy-shield、cannon、return-arrow、cubes、snowflake-1、padlock |
| Delapouite（https://delapouite.com） | move、well、flag-objective、save-arrow、upgrade、speaker、speaker-off、sound-on、sound-off、walkie-talkie |
| Skoll | halt |
| Sbed（http://opengameart.org/content/95-game-icons） | cancel |
| Carl Olsen（https://twitter.com/unstoppableCarl） | flame |
| Guard13007（https://guard13007.com） | pause-button |

遊戲封面的「關於」視窗也列出以上作者與授權。

### 敘事與狀態機執行期

進階戰役《流域議會的暗流》把下列兩個套件打包進遊戲，不從外部載入。

| 套件 | 授權 | 用途 |
|---|---|---|
| inkjs（https://github.com/y-lohse/inkjs） | MIT，Copyright (c) 2017 inkle Ltd.、inkjs contributors | 執行以 ink 語言（https://github.com/inkle/ink，MIT）寫成的劇本 |
| xstate（https://github.com/statelyai/xstate） | MIT，Copyright (c) 2015 David Khourshid | 四章任務的狀態圖 |

## 只作參考的專案

下列專案只參考做法，沒有收入任何程式碼、樣式或圖檔。

| 專案 | 授權 | 參考內容 |
|---|---|---|
| augmented-ui（https://github.com/propjockey/augmented-ui） | BSD-2-Clause | 純 CSS 切角與雙層內嵌邊框的概念；本專案以 `clip-path` 與 `border-image` 自行撰寫 |
| cosmic-ui（https://github.com/rizznme/cosmic-ui） | MIT | 角框與發光線條的版面概念 |
| Kenney Cursor Pack（https://kenney.nl/assets/cursor-pack） | CC0 1.0 | 游標種類與幾何語彙；七款游標由 `scripts/cursors.mjs` 自行繪製 |
