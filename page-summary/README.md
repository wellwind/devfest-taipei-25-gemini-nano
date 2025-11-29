# NanoBrief 網頁摘要官（Chrome 內建 AI 擴充功能）

此範例示範如何在側邊欄 (Side Panel) 中使用 Prompt API (Gemini Nano) 摘要目前作用中分頁的內容，並產生結構化建議。

## 功能概觀

- 點擊工具列圖示或直接開啟 Side Panel。
- 右上角提供主題切換（系統 / 淺色 / 深色）。
- 右上角提供主題切換（系統 / 淺色 / 深色）。
- 全新側邊欄以分卡設計呈現摘要、行動建議、聊天與狀態日誌，並支援 Markdown 顯示。
- 按下「摘要目前頁面」後，擴充功能會：
  1. 向背景服務要求注入腳本，擷取目前頁面的文字內容。
  2. 透過 `LanguageModel.availability()` 確認 Prompt API 狀態。
  3. 建立帶有初始 system prompt 的工作階段。
  4. 使用 `responseConstraint` 取得 JSON 格式的摘要與建議行動。
  5. 顯示 Markdown 格式的摘要與行動建議，並記錄狀態日誌以利除錯。
  6. 啟用 Gemini Nano 聊天區，針對摘要內容進一步提問或追問行動細節。

## 安裝與測試

1. 開啟 `chrome://extensions/`，啟用「開發人員模式」。
2. 選擇「載入未封裝項目」，指向本目錄。
3. 確保您使用 Chrome 138+ 桌面版，並符合硬體需求（VRAM ≥ 4GB 等）。
4. 造訪任一內容豐富的頁面，點擊擴充功能圖示以開啟側邊欄。
5. 按下「摘要目前頁面」，首次使用時可能需等待模型下載。

## 重要提醒

- Prompt API 需要使用者互動 (`navigator.userActivation.isActive`) 才能啟動工作階段，按鈕點擊即為合法互動。
- 如果裝置未支援內建 AI，按鈕會停用並在狀態欄顯示提示。
- 若內容過長，範例會截斷至 8,000 字元，以避免超出內容視窗。
- 建議在實際產品中加入雲端備援與更完整的錯誤處理。

## 檔案結構

- `manifest.json`：宣告權限與 side panel 設定
- `service_worker.js`：負責開啟 side panel 與注入內容腳本
- `sidepanel.html / sidepanel.css / sidepanel.js`：側邊欄 UI 與 Prompt API 邏輯
