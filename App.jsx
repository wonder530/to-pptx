import React, { useState, useEffect, useRef } from 'react';
import { Upload, Download, Layers, Sparkles, CheckSquare, Square, RefreshCw, Clock, Cpu, AlertTriangle, Zap, X, Info, FileDown, AlertCircle, Image as ImageIcon, FileText, Loader2, Move } from 'lucide-react';

// CDN 設定
const PDFJS_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const PPTX_CDN = "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js";

const APP_VERSION = "v3.1 (Fix Imports)";

const MODELS = {
    FLASH_2_5: { id: "gemini-2.5-flash-preview-09-2025", name: "Gemini 2.5 Flash" },
};

const App = () => {
    const [step, setStep] = useState(0);

    // 核心資料結構：存放所有頁面/圖片的來源資訊
    // 格式: { id, type: 'pdf'|'image', src: pdfDoc|file, pageNum?, imgData: previewUrl }
    const [pageAssets, setPageAssets] = useState([]);

    const [selectedIds, setSelectedIds] = useState(new Set());

    const [progress, setProgress] = useState(0);
    const [statusText, setStatusText] = useState("");
    const [slides, setSlides] = useState([]);
    const [isLibraryLoaded, setIsLibraryLoaded] = useState(false);
    const [useAdvancedAI, setUseAdvancedAI] = useState(true);

    const [selectedModel, setSelectedModel] = useState(MODELS.FLASH_2_5.id);
    const [elapsedTime, setElapsedTime] = useState(0);

    const [isExporting, setIsExporting] = useState(false);
    const [downloadUrl, setDownloadUrl] = useState(null);
    const [downloadFileName, setDownloadFileName] = useState("");

    const [modalConfig, setModalConfig] = useState({
        isOpen: false, title: "", message: "", type: "info", onConfirm: null, confirmText: "確認", cancelText: "取消"
    });
    const [showDownloadModal, setShowDownloadModal] = useState(false);

    const timerRef = useRef(null);
    const startTimeRef = useRef(0);

    useEffect(() => {
        const loadLibraries = async () => {
            try {
                if (!window.pdfjsLib) await loadScript(PDFJS_CDN);
                if (!window.PptxGenJS) await loadScript(PPTX_CDN);
                if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
                setIsLibraryLoaded(true);
            } catch (error) {
                console.error("Libraries load failed", error);
                setStatusText("系統核心載入失敗，請檢查網路。");
            }
        };
        loadLibraries();
        return () => stopTimer();
    }, []);

    const loadScript = (src) => {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    };

    const startTimer = () => {
        stopTimer();
        setElapsedTime(0);
        startTimeRef.current = Date.now();
        timerRef.current = setInterval(() => {
            const now = Date.now();
            setElapsedTime(Math.floor((now - startTimeRef.current) / 1000));
        }, 1000);
    };

    const stopTimer = () => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    };

    const formatTime = (seconds) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const closeModal = () => setModalConfig(prev => ({ ...prev, isOpen: false }));
    const openModal = ({ title, message, onConfirm, type = "info", confirmText = "確認", cancelText = "取消" }) => {
        setModalConfig({ isOpen: true, title, message, onConfirm, type, confirmText, cancelText });
    };

    // --- File Processing Logic ---

    const processPDF = async (file) => {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument(arrayBuffer).promise;
        const pages = [];

        // 限制預覽頁數以防瀏覽器崩潰 (例如最多前 50 頁)
        const limit = Math.min(pdf.numPages, 50);

        for (let i = 1; i <= limit; i++) {
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 0.3 }); // 低解析度縮圖
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            await page.render({ canvasContext: context, viewport }).promise;

            pages.push({
                id: `pdf-${file.name}-${i}-${Date.now()}`,
                type: 'pdf',
                name: `Page ${i}`,
                source: pdf, // 這裡儲存 PDF Document 物件
                pageNum: i,
                imgData: canvas.toDataURL('image/jpeg', 0.6)
            });
        }
        return pages;
    };

    const processImage = (file) => {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                resolve({
                    id: `img-${file.name}-${Date.now()}`,
                    type: 'image',
                    name: file.name,
                    source: file, // 這裡儲存 File 物件
                    imgData: e.target.result // 預覽用 Base64
                });
            };
            reader.readAsDataURL(file);
        });
    };

    const handleFilesUpload = async (e) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;

        setStatusText("正在讀取檔案...");
        const newAssets = [];

        try {
            for (const file of files) {
                if (file.type === "application/pdf") {
                    const pdfPages = await processPDF(file);
                    newAssets.push(...pdfPages);
                } else if (file.type.startsWith("image/")) {
                    const imgAsset = await processImage(file);
                    newAssets.push(imgAsset);
                }
            }

            if (newAssets.length > 0) {
                setPageAssets(newAssets);
                // 預設全選 (如果是大量檔案，可能考慮只選前幾個)
                const initialIds = new Set(newAssets.map(a => a.id));
                setSelectedIds(initialIds);
                setStep(1);
            } else {
                alert("未偵測到有效的 PDF 或圖片檔案。");
            }
        } catch (error) {
            console.error("File Load Error", error);
            alert("檔案讀取失敗，請確認檔案格式是否正確。");
        }
    };

    const executeReset = () => {
        stopTimer();
        setPageAssets([]);
        setSelectedIds(new Set());
        setSlides([]);
        setProgress(0);
        setStatusText("");
        setElapsedTime(0);
        setIsExporting(false);
        setDownloadUrl(null);
        setDownloadFileName("");
        setShowDownloadModal(false);

        const fileInput = document.getElementById('file-upload');
        if (fileInput) fileInput.value = '';

        setStep(0);
        closeModal();
    };

    const requestReset = () => {
        if (step >= 2) {
            openModal({
                title: "重新開始",
                message: "確定要重新開始嗎？\n目前尚未下載的轉換結果將會遺失。",
                onConfirm: executeReset,
                type: "warning",
                confirmText: "捨棄並重置"
            });
        } else {
            executeReset();
        }
    };

    const toggleSelection = (id) => {
        const newSelection = new Set(selectedIds);
        if (newSelection.has(id)) newSelection.delete(id);
        else newSelection.add(id);
        setSelectedIds(newSelection);
    };

    const toggleSelectAll = () => {
        if (selectedIds.size === pageAssets.length) setSelectedIds(new Set());
        else setSelectedIds(new Set(pageAssets.map(p => p.id)));
    };

    // --- AI Functions ---
    const parseJSONResponse = (text) => {
        try {
            return JSON.parse(text);
        } catch (e) {
            const match = text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/```\s*([\s\S]*?)\s*```/);
            if (match) {
                try { return JSON.parse(match[1]); } catch (e2) { return null; }
            }
            return null;
        }
    };

    const performGeminiOCR = async (base64Image, pageInfo) => {
        const apiKey = "";
        try {
            const cleanBase64 = base64Image.split(',')[1];
            const promptText = `Extract text blocks. Rules: 1.Semantic only. 2.Detect Bold/Title. 3.Detect Rotation. 4.Multi-line needs '\\n'. JSON Output: text_blocks[{text, box_2d[ymin,xmin,ymax,xmax], is_bold, is_title}].`;

            const response = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${apiKey}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: promptText }, { inlineData: { mimeType: "image/jpeg", data: cleanBase64 } }] }],
                        generationConfig: { responseMimeType: "application/json", temperature: 0.1 }
                    })
                }
            );
            if (!response.ok) throw new Error(`API Error`);
            const data = await response.json();
            const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!rawText) return [];
            const parsedData = parseJSONResponse(rawText);
            return parsedData?.text_blocks || [];
        } catch (e) {
            console.error(`Page ${pageInfo} OCR failed:`, e);
            return null;
        }
    };

    const rgbToHex = (r, g, b) => "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1).toUpperCase();

    const refineTextBounds = (context, x, y, w, h, canvasW, canvasH) => {
        const pad = 2;
        const startX = Math.floor(Math.max(0, x - pad));
        const startY = Math.floor(Math.max(0, y - pad));
        const endX = Math.floor(Math.min(canvasW, x + w + pad));
        const endY = Math.floor(Math.min(canvasH, y + h + pad));
        return { x: startX, y: startY, width: endX - startX, height: endY - startY };
    };

    const getPreciseStyles = (context, bounds) => {
        const { x, y, width, height } = bounds;
        const cx = Math.min(Math.max(0, x + width / 2), context.canvas.width - 1);
        const cy = Math.min(Math.max(0, y + height / 2), context.canvas.height - 1);
        const bx = Math.max(0, x - 5);
        const by = Math.max(0, y - 5);

        const bgP = context.getImageData(bx, by, 1, 1).data;
        const txtP = context.getImageData(cx, cy, 1, 1).data;
        const bgBright = (bgP[0] * 299 + bgP[1] * 587 + bgP[2] * 114) / 1000;
        const txtHex = (Math.abs(txtP[0] - bgP[0]) < 30) ? (bgBright < 128 ? "#FFFFFF" : "#000000") : rgbToHex(txtP[0], txtP[1], txtP[2]);
        return { backgroundColor: rgbToHex(bgP[0], bgP[1], bgP[2]), color: txtHex };
    };

    // --- Helper to get High-Res Image for Processing ---
    const getHighResImage = async (asset) => {
        const scale = 2; // High Res
        if (asset.type === 'pdf') {
            const page = await asset.source.getPage(asset.pageNum);
            const viewport = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            await page.render({ canvasContext: context, viewport }).promise;
            return {
                dataUrl: canvas.toDataURL('image/jpeg', 0.8),
                width: viewport.width,
                height: viewport.height,
                scale: scale
            };
        } else {
            // Image Type: Load to canvas to normalize format and get dimensions
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    // 限制最大解析度以免記憶體爆掉
                    const maxDim = 2000;
                    let w = img.width;
                    let h = img.height;
                    if (w > maxDim || h > maxDim) {
                        const ratio = Math.min(maxDim / w, maxDim / h);
                        w *= ratio;
                        h *= ratio;
                    }
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    resolve({
                        dataUrl: canvas.toDataURL('image/jpeg', 0.8),
                        width: w,
                        height: h,
                        scale: 1 // 圖片視為原始比例 1
                    });
                };
                img.src = asset.imgData; // Load from preview data
            });
        }
    };

    const executeProcessing = async () => {
        closeModal();
        setStep(2);
        startTimer();
        setStatusText("初始化 AI 引擎...");

        try {
            const processedSlides = [];
            // 根據在 pageAssets 中的順序來處理
            const assetsToProcess = pageAssets.filter(asset => selectedIds.has(asset.id));
            const totalCount = assetsToProcess.length;

            for (let i = 0; i < totalCount; i++) {
                const pageStartTime = Date.now();
                const asset = assetsToProcess[i];

                const progressPercentage = Math.round(((i) / totalCount) * 100);
                setProgress(progressPercentage);
                setStatusText(`分析 ${asset.name} (${i + 1}/${totalCount})...`);

                // 取得高解析度圖片與 Canvas Context 用於分析
                const { dataUrl, width, height, scale } = await getHighResImage(asset);

                // 建立一個臨時 Canvas 來做像素分析 (getPreciseStyles 需要)
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const context = canvas.getContext('2d');
                const img = new Image();
                await new Promise(r => { img.onload = r; img.src = dataUrl; });
                context.drawImage(img, 0, 0);

                let finalTextItems = [];

                if (useAdvancedAI) {
                    const ocrResult = await performGeminiOCR(dataUrl, asset.name);

                    if (ocrResult && ocrResult.length > 0) {
                        finalTextItems = ocrResult.map(block => {
                            const [ymin, xmin, ymax, xmax] = block.box_2d;
                            // 還原到 Canvas 座標
                            let roughX = (xmin / 1000) * width;
                            let roughY = (ymin / 1000) * height;
                            let roughW = ((xmax - xmin) / 1000) * width;
                            let roughH = ((ymax - ymin) / 1000) * height;

                            const refined = refineTextBounds(context, roughX, roughY, roughW, roughH, width, height);
                            const isVertical = (refined.height > refined.width * 2) && (block.text.length > 1);
                            const styles = getPreciseStyles(context, refined);

                            let finalX = refined.x;
                            let finalY = refined.y;
                            let finalW = refined.width;
                            let finalH = refined.height;
                            let fontSize = 0;
                            let rotation = 0;

                            const charCount = block.text.length || 1;

                            if (isVertical) {
                                const intendedLength = refined.height;
                                const cx = finalX + finalW / 2;
                                const cy = finalY + finalH / 2;
                                finalW = intendedLength;
                                finalH = refined.width;
                                finalX = cx - finalW / 2;
                                finalY = cy - finalH / 2;
                                rotation = 270;
                                fontSize = Math.max(refined.width * 0.8, 10);
                                if (fontSize > refined.width) fontSize = refined.width;
                            } else {
                                const approxSingleLineHeight = refined.height;
                                const estimatedSingleLineWidth = approxSingleLineHeight * charCount * 0.5;
                                const isWrapped = estimatedSingleLineWidth > refined.width * 1.5;
                                if (isWrapped || block.text.includes('\n')) {
                                    const area = refined.width * refined.height;
                                    const avgAreaPerChar = area / charCount;
                                    fontSize = Math.sqrt(avgAreaPerChar) * 0.8;
                                    fontSize = Math.max(fontSize, 10);
                                } else {
                                    fontSize = refined.height * 0.8;
                                }
                                if (block.is_title && fontSize < 16) fontSize = 16;
                                if (fontSize > refined.height) fontSize = refined.height;
                            }

                            return {
                                text: block.text,
                                x: finalX, y: finalY, width: finalW, height: finalH, fontSize: fontSize,
                                color: styles.color, backgroundColor: styles.backgroundColor,
                                isAI: true, bold: block.is_bold || block.is_title, rotation: rotation
                            };
                        });
                    }
                }
                // 移除 PDF.js getTextContent 的 fallback，因為混合模式下只有 AI 才能統一處理 PDF 與 Image

                const pageEndTime = Date.now();
                processedSlides.push({
                    id: asset.id,
                    pageNumber: i + 1, // 重新編號
                    bgImage: dataUrl,
                    textObjects: finalTextItems,
                    viewportWidth: width,
                    viewportHeight: height,
                    scale: scale,
                    processTime: ((pageEndTime - pageStartTime) / 1000).toFixed(1)
                });

                if (useAdvancedAI) await new Promise(r => setTimeout(r, 200));
            }
            setSlides(processedSlides);
            setProgress(100);
            setStep(3);
            stopTimer();
            setStatusText("完成");
        } catch (error) {
            console.error("Processing error", error);
            setStatusText("錯誤：" + error.message);
            stopTimer();
        }
    };

    const triggerProcessing = () => {
        if (selectedIds.size === 0) { alert("請至少選擇一頁"); return; }

        const estimatedTime = selectedIds.size * 4;
        const message = (
            <div className="text-sm text-gray-600 space-y-3 text-left">
                <p>AI 深度分析每頁約需 <strong>3-5 秒</strong>。</p>
                <p>您選擇了 <strong>{selectedIds.size} 頁</strong>，預計需時約 <strong>{estimatedTime} 秒</strong>。</p>

                <div className="bg-amber-50 p-3 rounded border border-amber-100">
                    <p className="text-amber-800 text-xs font-bold flex items-center gap-1 mb-1">
                        <Zap className="w-3 h-3" /> 使用量與配額提醒
                    </p>
                    <p className="text-amber-700 text-xs leading-relaxed">
                        本工具使用您的個人 Gemini API 配額。免費版有請求速率限制，若大量轉換失敗，可能是因為已達使用上限，建議分批處理。
                    </p>
                </div>

                <div className="bg-blue-50 p-3 rounded border border-blue-100">
                    <p className="text-blue-800 text-xs font-bold flex items-center gap-1 mb-1">
                        <Info className="w-3 h-3" /> 建議
                    </p>
                    <p className="text-blue-700 text-xs leading-relaxed">
                        若為測試，建議先勾選 1-2 頁。轉換期間請勿關閉視窗。
                    </p>
                </div>
            </div>
        );

        openModal({
            title: "開始轉換確認",
            message,
            onConfirm: executeProcessing,
            type: "warning",
            confirmText: "開始轉換"
        });
    };

    const generatePPTX = async () => {
        if (!window.PptxGenJS || isExporting) return;
        setIsExporting(true);

        if (downloadUrl) {
            setShowDownloadModal(true);
            setIsExporting(false);
            return;
        }

        try {
            const pptx = new window.PptxGenJS();
            if (slides.length > 0) {
                const { viewportWidth, viewportHeight, scale } = slides[0];
                // 統一轉為 inches
                const pptW = (viewportWidth / scale) / 72;
                const pptH = (viewportHeight / scale) / 72;

                // 使用 Layout 'LAYOUT_16x9' or Custom based on first slide
                // 混合圖片可能尺寸不一，這裡以第一張為準，其他縮放
                pptx.defineLayout({ name: 'CUSTOM', width: pptW, height: pptH });
                pptx.layout = 'CUSTOM';

                slides.forEach((slide) => {
                    const p = pptx.addSlide();
                    p.background = { data: slide.bgImage };

                    // 計算該頁面相對於 PPT 母片的縮放比 (如果圖片尺寸不同)
                    // 這裡簡化處理：假設 PPTXGenJS 會自動適應背景圖，但文字座標需要基於該頁面的 Viewport

                    slide.textObjects.forEach(txt => {
                        const slideFactor = (1 / slide.scale) / 72; // px to inch

                        const fontSizePoints = txt.fontSize / slide.scale;
                        p.addText(txt.text, {
                            x: txt.x * slideFactor,
                            y: txt.y * slideFactor,
                            w: Math.max(txt.width * slideFactor, 0.2),
                            h: Math.max(txt.height * slideFactor, 0.2),
                            fontSize: fontSizePoints,
                            color: txt.color.replace('#', ''),
                            fill: { color: txt.backgroundColor.replace('#', '') },
                            line: { color: 'FF0000', width: 1 },
                            align: 'left',
                            fontFace: 'Arial',
                            bold: txt.bold || false,
                            rotate: txt.rotation || 0
                        });
                    });
                });

                const now = new Date();
                const timestamp = `${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, '0')}${now.getDate().toString().padStart(2, '0')}_${now.getHours().toString().padStart(2, '0')}${now.getMinutes().toString().padStart(2, '0')}`;
                const cleanFileName = "Combined_Presentation";
                const finalFileName = `${cleanFileName}_${timestamp}.pptx`;
                setDownloadFileName(finalFileName);

                const arrayBuffer = await pptx.write("arraybuffer");
                const blob = new Blob([arrayBuffer], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
                const url = URL.createObjectURL(blob);

                setDownloadUrl(url);
                setShowDownloadModal(true);
            }
        } catch (error) {
            alert("匯出失敗，請重試");
        } finally {
            setIsExporting(false);
        }
    };

    const performDownload = () => {
        if (downloadUrl) {
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = downloadFileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setShowDownloadModal(false);
        }
    };

    // --- UI Components ---

    const Header = () => (
        <div className="w-full h-14 border-b border-gray-100 flex items-center justify-between px-4 bg-white/90 backdrop-blur-sm sticky top-0 z-40">
            <div className="flex items-center gap-2">
                <div className="bg-indigo-600 text-white p-1.5 rounded-lg shadow-sm"><Layers className="w-4 h-4" /></div>
                <h1 className="text-base font-bold text-gray-800 tracking-tight flex items-center">
                    PDF/IMG to PPTX
                    <span className="ml-2 px-1.5 py-0.5 bg-gray-100 text-gray-500 text-[10px] rounded">{APP_VERSION}</span>
                </h1>
            </div>
            <button onClick={requestReset} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-50 rounded-full transition-colors">
                <RefreshCw className="w-4 h-4" />
            </button>
        </div>
    );

    const StepUpload = () => (
        <div className="flex flex-col items-center justify-center min-h-[60vh] px-6 animate-fade-in">
            <div className="w-full max-w-md bg-amber-50/80 border border-amber-100 rounded-lg p-3 mb-8 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <div className="text-xs text-amber-800 leading-relaxed">
                    若在 <strong>App 內建瀏覽器</strong> 使用，<strong>無法下載檔案</strong>。請點擊右上角選單「在瀏覽器開啟」。
                </div>
            </div>

            <div className="w-full max-w-md bg-white border-2 border-dashed border-gray-200 rounded-2xl p-8 flex flex-col items-center transition-all active:border-indigo-300 group relative shadow-sm">
                {/* multiple 屬性允許選擇多個檔案 */}
                <input id="file-upload" type="file" accept=".pdf, .jpg, .jpeg, .png" multiple onChange={handleFilesUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-50" disabled={!isLibraryLoaded} />
                <div className="w-16 h-16 bg-indigo-50 rounded-full flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                    <Upload className="w-8 h-8 text-indigo-600" />
                </div>
                <h3 className="text-lg font-bold text-gray-800">上傳 PDF 或 圖片</h3>
                <p className="text-xs text-gray-400 mt-2">支援多選 PDF, JPG, PNG</p>

                <div className="mt-6 w-full h-10 bg-indigo-600 text-white rounded-lg flex items-center justify-center text-sm font-medium shadow-md shadow-indigo-200">
                    {isLibraryLoaded ? "點擊選擇檔案 (可多選)" : "系統載入中..."}
                </div>
            </div>

            <div className="mt-8 flex items-center gap-2 text-[10px] text-gray-300">
                <Cpu className="w-3 h-3" />
                <span>Core: {MODELS.FLASH_2_5.name}</span>
            </div>
        </div>
    );

    const StepSelection = () => (
        <div className="w-full max-w-3xl mx-auto px-4 pb-24 pt-4">
            <div className="flex justify-between items-end mb-4">
                <div>
                    <h2 className="text-lg font-bold text-gray-800">選擇頁面/圖片</h2>
                    <p className="text-xs text-gray-500 mt-1">已選 {selectedIds.size} / {pageAssets.length} 項</p>
                </div>
                <button onClick={toggleSelectAll} className="px-3 py-1.5 text-xs bg-gray-100 text-gray-600 rounded-md font-medium">全選 / 取消</button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[65vh] overflow-y-auto pr-1 pb-4">
                {pageAssets.map((asset) => {
                    const isSelected = selectedIds.has(asset.id);
                    return (
                        <div key={asset.id} onClick={() => toggleSelection(asset.id)}
                            className={`relative aspect-[3/4] cursor-pointer rounded-lg overflow-hidden border-2 transition-all ${isSelected ? 'border-indigo-500 shadow-md ring-2 ring-indigo-100' : 'border-transparent opacity-60 grayscale'}`}>
                            <img src={asset.imgData} className="w-full h-full object-cover" />
                            <div className="absolute bottom-0 w-full bg-black/60 text-white text-[10px] text-center py-0.5 truncate px-1">
                                {asset.type === 'pdf' ? `P.${asset.pageNum}` : asset.name}
                            </div>
                            {asset.type === 'image' && <div className="absolute top-1 left-1"><ImageIcon className="w-3 h-3 text-white drop-shadow-md" /></div>}
                            {asset.type === 'pdf' && <div className="absolute top-1 left-1"><FileText className="w-3 h-3 text-white drop-shadow-md" /></div>}
                            {isSelected && <div className="absolute top-1 right-1 w-4 h-4 bg-indigo-500 rounded-full flex items-center justify-center shadow-sm"><CheckSquare className="w-3 h-3 text-white" /></div>}
                        </div>
                    );
                })}
            </div>

            <div className="fixed bottom-0 left-0 w-full px-6 py-4 bg-white/90 backdrop-blur border-t border-gray-100 flex justify-center z-30">
                <button onClick={triggerProcessing} disabled={selectedIds.size === 0}
                    className="w-full max-w-md h-11 bg-indigo-600 text-white rounded-xl shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 font-bold text-sm disabled:bg-gray-300 disabled:shadow-none active:scale-95 transition-all">
                    <Sparkles className="w-4 h-4" /> 開始轉換 ({selectedIds.size})
                </button>
            </div>
        </div>
    );

    const StepProcessing = () => (
        <div className="flex flex-col items-center justify-center min-h-[60vh] px-6">
            <div className="relative mb-6">
                <div className="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin"></div>
                <div className="absolute inset-0 flex items-center justify-center font-bold text-xs text-gray-600">{progress}%</div>
            </div>
            <h3 className="text-base font-bold text-gray-800 mb-2">AI 深度分析中</h3>
            <div className="flex items-center gap-2 text-gray-400 text-xs bg-gray-50 px-3 py-1 rounded-full mb-6">
                <Clock className="w-3 h-3" />
                <span>{formatTime(elapsedTime)}</span>
            </div>
            <p className="text-xs text-gray-400 animate-pulse text-center max-w-xs">{statusText}</p>
        </div>
    );

    const StepPreview = () => (
        <div className="w-full max-w-4xl mx-auto px-4 pb-28 pt-4">
            <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-gray-800">預覽結果</h2>
                <div className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">耗時 {formatTime(elapsedTime)}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {slides.map((slide, idx) => (
                    <div key={slide.id} className="bg-white border border-gray-100 rounded-xl shadow-sm overflow-hidden">
                        <div className="px-3 py-2 border-b border-gray-50 flex justify-between items-center bg-gray-50/50">
                            <span className="text-xs font-bold text-gray-600">Slide {slide.pageNumber}</span>
                            <span className="text-[10px] text-gray-400">{slide.processTime}s • {slide.textObjects.length} 區塊</span>
                        </div>
                        <div className="relative aspect-[4/3] bg-gray-100">
                            <img src={slide.bgImage} className="w-full h-full object-contain" alt={`Slide ${idx + 1}`} />
                            <div className="absolute inset-0">
                                {slide.textObjects.map((txt, tIdx) => (
                                    <div key={tIdx} className="absolute border border-red-500/30"
                                        style={{
                                            left: `${(txt.x / slide.viewportWidth) * 100}%`,
                                            top: `${(txt.y / slide.viewportHeight) * 100}%`,
                                            width: `${(txt.width / slide.viewportWidth) * 100}%`,
                                            height: txt.rotation ? `${(txt.width / slide.viewportHeight) * 100}%` : 'auto',
                                            transform: txt.rotation ? `rotate(${txt.rotation}deg)` : 'none',
                                            transformOrigin: 'center'
                                        }}
                                    ></div>
                                ))}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            <div className="fixed bottom-0 left-0 w-full px-6 py-4 bg-white/90 backdrop-blur border-t border-gray-100 flex justify-center z-30">
                <button
                    onClick={generatePPTX}
                    disabled={isExporting}
                    className={`w-full max-w-md h-12 rounded-xl shadow-xl flex items-center justify-center gap-2 font-bold text-sm text-white transition-all active:scale-95 ${isExporting ? 'bg-gray-400' :
                            downloadUrl ? 'bg-emerald-600 shadow-emerald-200' : 'bg-indigo-600 shadow-indigo-200'
                        }`}
                >
                    {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> :
                        downloadUrl ? <FileDown className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                    {isExporting ? '打包中...' : downloadUrl ? '下載檔案' : '轉換為 PPTX'}
                </button>
            </div>
        </div>
    );

    // 通用 Modal (完全取代 window.confirm)
    const Modal = () => {
        if (!modalConfig.isOpen) return null;
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/40 backdrop-blur-sm animate-fade-in">
                <div className="bg-white w-full max-w-xs rounded-2xl shadow-2xl p-6 transform transition-all scale-100">
                    <div className="flex items-center gap-3 mb-4">
                        {modalConfig.type === 'warning' ? <AlertTriangle className="w-6 h-6 text-amber-500" /> : <Info className="w-6 h-6 text-indigo-500" />}
                        <h3 className="text-lg font-bold text-gray-800">{modalConfig.title}</h3>
                    </div>
                    <div className="text-sm text-gray-600 mb-6 leading-relaxed">
                        {modalConfig.message}
                    </div>
                    <div className="flex gap-3">
                        <button onClick={closeModal} className="flex-1 h-10 rounded-lg bg-gray-100 text-gray-600 font-medium text-sm hover:bg-gray-200 transition-colors">
                            {modalConfig.cancelText}
                        </button>
                        <button onClick={modalConfig.onConfirm} className="flex-1 h-10 rounded-lg bg-indigo-600 text-white font-bold text-sm hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition-all">
                            {modalConfig.confirmText}
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // 下載專用 Modal
    const DownloadModal = () => {
        if (!showDownloadModal) return null;
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-black/60 backdrop-blur-md animate-fade-in">
                <div className="bg-white w-full max-w-xs rounded-2xl shadow-2xl p-6 text-center">
                    <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <FileDown className="w-6 h-6 text-emerald-600" />
                    </div>
                    <h3 className="text-lg font-bold text-gray-800 mb-2">檔案已準備就緒</h3>
                    <div className="text-sm text-gray-500 mb-6 text-left leading-relaxed">
                        請點擊下方按鈕儲存檔案。<br />
                        <div className="text-amber-700 text-xs mt-3 bg-amber-50 p-2 rounded border border-amber-100">
                            <AlertCircle className="w-4 h-4 inline-block mr-1 -mt-0.5" />
                            <strong>重要提示：</strong><br />
                            當您點擊下載後，若畫面變為<strong>全白</strong>屬於正常現象（這是瀏覽器限制）。<br />
                            <span className="block mt-1">若需再次使用本工具，請務必點擊瀏覽器的<strong>「重新整理」</strong>按鈕即可恢復。</span>
                        </div>
                    </div>
                    <button
                        onClick={performDownload}
                        className="w-full h-12 rounded-xl bg-emerald-600 text-white font-bold text-sm hover:bg-emerald-700 shadow-lg shadow-emerald-200 transition-all active:scale-95"
                    >
                        儲存檔案
                    </button>
                    <button
                        onClick={() => setShowDownloadModal(false)}
                        className="mt-4 text-xs text-gray-400 hover:text-gray-600 w-full py-2"
                    >
                        關閉視窗
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white md:bg-gray-50 text-gray-900 font-sans pb-10">
            <Header />
            <main className="w-full mx-auto">
                {step === 0 && <StepUpload />}
                {step === 1 && <StepSelection />}
                {step === 2 && <StepProcessing />}
                {step === 3 && <StepPreview />}
            </main>
            <Modal />
            <DownloadModal />
        </div>
    );
};

export default App;