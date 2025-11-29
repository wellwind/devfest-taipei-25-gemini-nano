# NanoTutor 英語教練（Chrome 內建 AI 擴充功能）

這個範例展示如何利用 Chrome 內建 AI API，協助使用者針對網頁上選取的英文段落進行翻譯、詞彙與文法分析，並提供持續對話式教學。

## 功能流程

1. 使用者在頁面上反白一段英文後，點擊工具列圖示開啟 Side Panel。
2. 於側邊欄中點選「擷取選取內容」：
   - 可立即切換主題（系統 / 淺色 / 深色）。
   - 透過背景腳本與 `chrome.scripting.executeScript` 取得使用者選取的文字。
   - 使用 `LanguageDetector` 確認文字為英文。
   - 使用 `Translator` 將內容翻譯成繁體中文。
   - 呼叫 `LanguageModel` (Prompt API) 生成結構化的學習計畫（包含詞彙亮點、文法重點與教學建議）。
3. 結果以卡片式版面呈現：原文、翻譯、重點單字、文法觀察與教學建議皆支援 Markdown。
4. 重點單字與文法卡片可一鍵產生更多例句（含 `<mark>` 字彙標記、繁體中文翻譯與難度標籤：初階 / 中階 / 進階）。
5. 使用者可在同一個 Side Panel 裡，以聊天模式進一步提問（例如要求更多例句、針對文法深入解析等）。對話透過 `LanguageModel.promptStreaming()` 即時串流回應。

## 安裝與測試

1. 開啟 `chrome://extensions/`，啟用「開發人員模式」。
2. 點擊「載入未封裝項目」，選擇 `code/chrome-extension-learning` 目錄。
3. 造訪任一英文內容頁面，反白一段文字後點擊擴充功能圖示。
4. 在側邊欄按下「擷取選取內容」，首次使用可能需要等待模型下載（進度條會顯示狀態）。
5. 完成分析後，可直接在聊天區提問或要求更多練習素材。

## 檔案結構

- `manifest.json`：宣告 Side Panel、權限及基本資訊。
- `service_worker.js`：管理 Side Panel 行為，並代為擷取使用者在頁面上的選取內容。
- `sidepanel.html`：側邊欄結構與主要區塊。
- `sidepanel.css`：卡片化樣式、進度提示、聊天視覺呈現。
- `sidepanel.js`：
  - 串接 LanguageDetector / Translator / LanguageModel。
- 產生學習計畫與 Markdown 呈現。
- 支援在「重點單字」與「文法觀察」卡片中，一鍵產生更多例句（英文句子含 `<mark>` 標註、附繁體中文翻譯）。
  - 維護對話上下文、使用串流回應支援互動問答。

## 注意事項

- 需要桌面版 Chrome 138+（或 Chromebook Plus Platform 16389+）及符合硬體需求，才能使用內建 AI API。
- 所有模型下載與推論皆在裝置端進行，請確保首次使用時網路狀況良好。
- Prompt API 目前僅提供桌面平台，若顯示不支援將停用對話功能。
- 建議將此範例與前一個 `code/chrome-extension` 結合，了解不同教學情境下的整合方式。
