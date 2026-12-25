# 音檔來源

這個資料夾只放遊戲用的 MP3 與本檔。檔案可以缺：缺哪個就不會請求哪個，遊戲照常執行。
全部 MP3 合計上限 600 KB，檔名固定如下。放進新檔後，在下方「登記」加一列，並執行 `npm test`。

| 檔名 | 用途 | 建議長度 | 缺檔時 |
| --- | --- | --- | --- |
| `ambience.mp3` | 對戰中的背景環境音，自動無縫循環 | 40 秒，立體聲 80 kbps（約 400 KB） | 沒有背景音 |
| `opening.mp3` | 按下「開始對戰」時播放一次 | 4 秒，立體聲 96 kbps（約 50 KB） | 沒有開場音 |
| `victory.mp3` | 勝利結算 | 4 秒，立體聲 96 kbps（約 50 KB） | 使用原有合成音 |
| `defeat.mp3` | 戰敗結算 | 4 秒，立體聲 96 kbps（約 50 KB） | 使用原有合成音 |

## 提示詞

- `ambience`：40-second seamless field ambience for a desert groundwater research site. Low steady wind over dry sand, a distant pump pulsing slowly, faint water dripping deep inside a well. No music, no melody, no voices, no sudden loud events. Constant level from start to end.
- `opening`：4-second transition. A deep drill locks into rock, a pressure valve releases, then a short low metallic swell that ends cleanly. No voice, no melody.
- `victory`：4-second ending. Water rises quickly through a pipe and settles into one warm, resolved low chord. No voice.
- `defeat`：4-second ending. A pump slows down and stops, pressure drains away, one hollow low note fades out. No voice.

## 轉檔

只調整整體音量，不做其他處理。環境音調到約 -25 LUFS，其餘約 -18 LUFS。不要轉成單聲道：左右聲道會互相抵消，環境音與開場會小聲約 5 dB。

```
ffmpeg -i ambience.wav -af volume=23dB -c:a libmp3lame -b:a 80k ambience.mp3
ffmpeg -i opening.wav -af volume=3.8dB -c:a libmp3lame -b:a 96k opening.mp3
ffmpeg -i victory.wav -af volume=-2.3dB -c:a libmp3lame -b:a 96k victory.mp3
ffmpeg -i defeat.wav -af volume=8.1dB -c:a libmp3lame -b:a 96k defeat.mp3
```

## 登記

由生成工具產生的音檔可能帶有來源浮水印（例如 SynthID），請勿移除。作者於 2026-12-25 確認：本資料夾的音檔皆為作者自製（哼唱加合成），可隨遊戲公開發布，不需另取授權。

| 檔名 | 工具 | 日期 | 備註 |
| --- | --- | --- | --- |
| `ambience.mp3` | OpenAI Sound（Codex 外掛） | 2026-12-24 | 依上方提示詞，原始檔 40 秒 |
| `opening.mp3` | OpenAI Sound（Codex 外掛） | 2026-12-24 | 依上方提示詞，原始檔 4 秒 |
| `victory.mp3` | OpenAI Sound（Codex 外掛） | 2026-12-24 | 依上方提示詞，原始檔 4 秒；以和弦為主，水流聲較不明顯 |
| `defeat.mp3` | OpenAI Sound（Codex 外掛） | 2026-12-24 | 依上方提示詞，原始檔 4 秒 |
