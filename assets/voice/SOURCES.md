# 角色語音來源

這個資料夾只放角色語音的 MP3、`manifest.json` 與本檔。每派一個子資料夾，檔名就是台詞編號（`角色-類型-第幾句`，王牌為 `launch`）。
檔案可以缺：沒有錄音的台詞只播合成通訊音。全部 MP3 合計上限 3 MB，封測單檔版不含任何語音。

- 字幕在 `src/comms/lines.ts`，唸詞與語氣在 `src/comms/speech.ts`，兩者分開維護。
- `manifest.json` 記錄每個檔案的唸詞雜湊、原始錄音與取用的片段。改了唸詞卻沒有重錄，`npm test` 會失敗。
- 新增錄音：原始 WAV 放進 `artifacts/voice-raw/`，在 `scripts/voices.mjs` 的 `TAKES` 加一列，再執行 `node scripts/voices.mjs`。

## 聲線

全部是 OpenAI Sound（Codex 外掛）VoiceCaster 的現成英文聲線，角色皆為原創。

| 派系 | voice_id |
| --- | --- |
| 解析解派 | `voice_vc_e73ffe29789c_cf0b237b81f44943a0b76db3d36c5a17` |
| 數值解派 | `voice_vc_e73ffe29789c_ba3607e9b3f7476db4601981c8a1e3a1` |
| AI 派 | `voice_vc_e73ffe29789c_8093f31a0e82493a95f36691e6f4d6ef` |
| 序率隨機派 | `voice_vc_e73ffe29789c_d8cf220b41934c72828567ffa6e15d4e` |

由生成工具產生的音檔可能帶有來源浮水印（例如 SynthID），請勿移除。

作者於 2026-12-25 確認：本資料夾的音檔皆為作者自製（哼唱加合成），可隨遊戲公開發布，不需另取授權。
