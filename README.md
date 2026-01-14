# PDF/IMG to PPTX - AI 智慧簡報工具 (v3.1)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## 💡 為什麼需要這個工具？

當我們使用 **NotebookLM** 產出簡報 PDF 或 PNG 時，偶爾會遇到文字錯誤、排版跑掉或需要小調整的情況。

本工具專為**「二次加工」**而生：
- **完整底圖**：AI 會智慧移除原始文字，重建乾淨的背景圖。
- **編輯自由**：文字以獨立方塊疊加在上方，保留原始位置但可隨意修改顏色、大小、內容。
- **快速蓋圖**：直接在 PPTX 中修正錯誤，無需重新生成整個 PDF，是整理會議簡報、優化 AI 產出內容的最佳幫手。

---

## 🚀 複製貼上，快速啟動！

不需要架設伺服器，直接在 Google Gemini Canvas 環境中即可運作。

### Step 1：開啟 Canvas 模式
1. 進入 [Google Gemini](https://gemini.google.com/)。
2. 點擊對話框左側的 **「+」** 圖示 (1)，選擇 **「Canvas」** (2)。
3. 輸入指令如 **「jsx hello world」** (3) 並送出 (4)。

![開啟 Canvas](assets/canvas-step-1.png)

### Step 2：貼上程式碼
1. 當右側開啟 Canvas 視窗後，確認進入 **「程式碼」** (5) 編輯模式。
2. 將本專案中的 `App.jsx` 內容**完整複製並貼入**中央區域 (6)。
3. 點擊右上角的 **「預覽」** (7) (Preview)。

![預覽環境](assets/canvas-step-2.png)

### Step 3：開始轉換
直接上傳您的 NotebookLM PDF 或圖片，AI 將自動開始分析並產出可編輯的 PPTX 檔案。

---

## ✨ 核心特色

- **🧠 智慧去字重建**：使用 Gemini 2.5 Flash 自動修復被文字遮擋的背景。
- **📄 支援多種來源**：PDF、JPG、PNG、WebP 皆可混合上傳並批次處理。
- **🛠️ 為了二次加工設計**：輸出結果為「乾淨底圖 + 獨立文字層」，方便在 PowerPoint 中微調。
- **⚡ 極簡操作**：支援拖放上傳、頁面多選，從上傳到下載僅需幾秒鐘。

## 🛠️ 技術規格

| 項目 | 說明 |
|------|------|
| **AI 模型** | Gemini 2.5 Flash (預設自動調用) |
| **PDF 解析** | PDF.js v3.11 |
| **PPTX 生成** | PptxGenJS v3.12 |
| **介面架構** | React 18 + Lucide Icons |

---

## ⚠️ 注意事項

- **API Key**：在 Gemini Canvas 中使用通常不須額外設定 API Key。若在本地執行，請自行在 `App.jsx` 填入 `apiKey`。
- **檔案處理**：若 PDF 分頁過多，建議每次勾選 **5-10 頁**處理以維持最佳穩定性。
- **瀏覽器**：建議使用最新版 Chrome 或 Edge 以確保 PPTX 下載功能正常。

## 📝 免責聲明與授權
本工具僅供學術交流與簡報優化參考使用。
LICENSE: [MIT](LICENSE)
