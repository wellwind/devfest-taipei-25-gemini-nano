# Chrome 內建 AI 範例（Web 版）

重新設計的示範頁面，同時展示 Chrome 138+ 內建 AI API：

- `LanguageDetector`
- `Translator`
- `Summarizer`
- `LanguageModel`（Prompt API）

## 需求條件

1. 桌機版 Chrome 138 以上（或 Chromebook Plus Platform 16389+）。
2. 裝置符合官方硬體需求：VRAM ≥ 4GB、磁碟可用空間 ≥ 22GB。
3. 首次使用請保持網路連線，以便下載所需模型。
4. 以本機 HTTP 伺服器載入（例如 `npx serve`），API 不支援 `file://` 協定。

## 體驗重點

### 語言偵測 + 翻譯

- 輸入多語內容，按下按鈕後依序呼叫 `LanguageDetector` 與 `Translator`。
- UI 會顯示前 3 名語言及信賴度，並透過 `downloadprogress` 事件呈現模型下載進度。

### 內容摘要

- 可切換摘要類型與長度，使用 `Summarizer.create({ type, length, format })`。
- 提供 `sharedContext` 與 `context`，獲得更符合簡報用途的結果。
- UI 以 Markdown 呈現輸出，支援條列、程式碼區塊與連結。

### 主題切換與 Gemini Nano 小聊（Prompt API）

- 右上角提供主題切換器，可在「系統 / 淺色 / 深色」間循環；預設依照系統偏好。
- 以 `LanguageModel` 建立工作階段，初始 system prompt 要求以繁體中文回覆。
- 使用 `promptStreaming()` 串流輸出，即時更新助理訊息內容。
- 使用者訊息會累積在對話陣列中，讓每次請求都保留上下文。
- 首次使用同樣監聽下載進度，若環境不支援 API 則顯示警示。
- 聊天回覆同樣以 Markdown 呈現，便於顯示重點與程式碼。

## 檔案結構

- `index.html`：改版後的資訊架構與區塊排版。
- `style.css`：新的配色、閱讀性優化、聊天視覺樣式。
- `main.js`：內建 AI API 呼叫邏輯、進度管理、Prompt API 聊天行為。

## 注意事項

- 所有操作都需要使用者互動 (`navigator.userActivation.isActive`) 才能啟動模型下載。
- Prompt API 目前僅支援桌機版 Chrome，若不支援 UI 會顯示提醒並停用聊天區。
- 真實專案仍應補上雲端備援、錯誤報表與更完整的使用者體驗。
