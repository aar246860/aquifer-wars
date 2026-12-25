# 配樂來源

這個資料夾只放遊戲用的 MP3 與本檔，檔名固定，合計上限 5 MB。缺檔時該段沒有配樂，遊戲照常執行。封測單檔版不含配樂。

| 檔名 | 曲名 | 使用時機 |
| --- | --- | --- |
| `theme.mp3` | Aquifer Wars | 主選單，播放一次 |
| `analyticals.mp3` | The Hidden Flow | 玩家使用解析解派時的對戰配樂 |
| `numerics.mp3` | Hydraulic Dominion | 玩家使用數值解派時的對戰配樂 |
| `agents.mp3` | Latent Convergence | 玩家使用 AI 派時的對戰配樂 |
| `stochastics.mp3` | Cone of Depression | 玩家使用序率隨機派時的對戰配樂 |

- 母帶：`artifacts/music/WAV/`，曲目說明見 `artifacts/music/Tracklist.txt`。
- 轉檔：`node scripts/music.mjs`，只調整整體音量並轉成 96 kbps，不動循環接點。
- 製作：2026-12-24，以專案提供的 `AQUOFER_WAR_Opening.mp3` 為底，混合 OpenAI Sound（Codex 外掛）生成的素材。
- 作者於 2026-12-25 確認：本資料夾的配樂（含 `AQUOFER_WAR_Opening.mp3`）皆為作者自製（哼唱加合成），可隨遊戲公開發布，不需另取授權。
- 生成素材可能帶有來源浮水印（例如 SynthID），請勿移除。
