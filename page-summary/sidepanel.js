const summarizeBtn = document.querySelector('#summarizeBtn');
const statusLog = document.querySelector('#statusLog');
const summaryCard = document.querySelector('#summaryCard');
const summaryOutput = document.querySelector('#summaryOutput');
const actionsCard = document.querySelector('#actionsCard');
const actionsList = document.querySelector('#actionsList');
const downloadProgress = document.querySelector('#downloadProgress');
const themeToggleBtn = document.querySelector('#themeToggle');
const chatCard = document.querySelector('#chatCard');
const chatLog = document.querySelector('#chatLog');
const chatProgress = document.querySelector('#chatProgress');
const chatInput = document.querySelector('#chatInput');
const sendChatBtn = document.querySelector('#sendChatBtn');
const resetChatBtn = document.querySelector('#resetChatBtn');
const screenshotBtn = document.querySelector('#screenshotBtn');
const screenshotInline = document.querySelector('#screenshotInline');
const screenshotPreview = document.querySelector('#screenshotPreview');
const screenshotText = document.querySelector('#screenshotText');
const captureProgress = document.querySelector('#captureProgress');

let session;
const THEME_STORAGE_KEY = 'ai-assistant-theme';
const themeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
let themePreference = 'system';
let chatSession;
let imageSession;
let chatConversation = [];
let summaryContext = '';
let cachedSummary = '';
let cachedActions = [];
const OUTPUT_LANGUAGE = 'en';

function syncTheme() {
  const activeTheme = themePreference === 'system'
    ? (themeMediaQuery.matches ? 'dark' : 'light')
    : themePreference;
  document.documentElement.setAttribute('data-theme', activeTheme);
  if (themeToggleBtn) {
    const label = themePreference === 'system'
      ? `主題：系統 (${activeTheme === 'dark' ? '深色' : '淺色'})`
      : `主題：${activeTheme === 'dark' ? '深色' : '淺色'}`;
    themeToggleBtn.textContent = label;
  }
}

function applyThemePreference(pref) {
  themePreference = pref;
  if (pref === 'system') {
    localStorage.removeItem(THEME_STORAGE_KEY);
  } else {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  }
  syncTheme();
}

function cycleThemePreference() {
  const order = ['system', 'light', 'dark'];
  const nextPref = order[(order.indexOf(themePreference) + 1) % order.length];
  applyThemePreference(nextPref);
}

function initTheme() {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') {
    themePreference = stored;
  } else {
    themePreference = 'system';
  }
  syncTheme();
}

function showCardLoading(card, targetEl, message) {
  card.hidden = false;
  if (['UL', 'OL'].includes(targetEl.tagName)) {
    targetEl.innerHTML = `<li class="loading-placeholder">${escapeHtml(message)}</li>`;
  } else {
    targetEl.innerHTML = `<div class="loading-placeholder">${escapeHtml(message)}</div>`;
  }
}

function clearCard(card, targetEl) {
  targetEl.innerHTML = '';
  card.hidden = true;
}

function resetScreenshotInline() {
  if (screenshotPreview) screenshotPreview.src = '';
  if (screenshotText) screenshotText.textContent = '';
  if (screenshotInline) screenshotInline.hidden = true;
}

function resetChatSession() {
  if (chatSession) {
    chatSession.destroy?.();
    chatSession = null;
  }
  chatConversation = [];
}

async function setupChat(summary, actions, contentOverride) {
  const pageContent = contentOverride ?? (await getPageContent());
  if (!chatLog || !chatInput || typeof self.LanguageModel !== 'function') {
    if (chatCard) chatCard.hidden = true;
    return;
  }
  resetChatSession();
  chatLog.innerHTML = '';
  chatInput.value = '';

  cachedSummary = summary;
  cachedActions = actions || [];

  const actionsMarkdown = cachedActions
    .map((action, index) => `${index + 1}. ${action}`)
    .join('\n');
  summaryContext = `頁面內容：\n${pageContent}\n\n頁面摘要：\n${summary}\n\n建議行動：\n${actionsMarkdown || '（無建議）'}`;

  appendChatMessage('assistant', '我已記住這個頁面的內容、摘要和建議，有任何問題都可以直接問我。');
  chatCard?.classList.remove('hidden');
  if (chatCard) chatCard.hidden = false;
}

function appendChatMessage(role, markdown) {
  if (!chatLog) return null;
  const bubble = document.createElement('div');
  bubble.className = `chat-message ${role}`;
  const roleLabel = document.createElement('div');
  roleLabel.className = 'role';
  roleLabel.textContent = role === 'user' ? '你' : '助理';
  const content = document.createElement('div');
  content.className = 'content markdown';
  renderMarkdownInto(content, markdown);
  bubble.append(roleLabel, content);
  chatLog.appendChild(bubble);
  chatLog.scrollTop = chatLog.scrollHeight;
  return content;
}

async function ensureChatSession(progress) {
  if (chatSession) {
    progress.stop();
    return chatSession;
  }
  if (typeof self.LanguageModel !== 'function') {
    throw new Error('此環境尚未提供 Prompt API。');
  }
  const availability = await self.LanguageModel.availability({ temperature: 0.8, topK: 4, outputLanguage: OUTPUT_LANGUAGE });
  if (availability === 'unavailable') {
    throw new Error('Prompt API 在此裝置無法使用。');
  }
  const needsDownload = availability !== 'available';
  const options = {
    temperature: 0.8,
    topK: 4,
    outputLanguage: OUTPUT_LANGUAGE,
    initialPrompts: [
      {
        role: 'system',
        content:
          'You are a concise productivity assistant who responds in Traditional Chinese while preserving any English phrases in the page summary. '
          + 'Provide practical, polite answers and reference the provided summary if relevant.',
      },
      {
        role: 'user',
        content: summaryContext || '尚未提供摘要內容。',
      },
      {
        role: 'assistant',
        content: '我已了解這份摘要，歡迎提出問題。',
      },
    ],
  };
  if (needsDownload) {
    progress.start('準備聊天模型...');
    options.monitor = createMonitor(progress);
  }
  try {
    chatSession = await self.LanguageModel.create(options);
    chatConversation = [...options.initialPrompts];
    return chatSession;
  } finally {
    progress.stop();
  }
}

async function handleChatSend(event) {
  event.preventDefault();
  if (!chatLog || !chatProgress || !chatInput || !sendChatBtn) return;
  if (!summaryContext) {
    alert('請先產生摘要後再提問。');
    return;
  }
  const message = chatInput?.value.trim();
  if (!message) {
    alert('請輸入提問內容。');
    return;
  }
  if (!navigator.userActivation.isActive) {
    alert('請透過按鈕觸發後再試一次。');
    return;
  }

  const progress = withProgress(chatProgress);

  try {
    if (sendChatBtn) sendChatBtn.disabled = true;
    const session = await ensureChatSession(progress);
    progress.start('助理思考中...');
    const userMessage = { role: 'user', content: message };
    chatConversation.push(userMessage);
    appendChatMessage('user', message);
    if (chatInput) chatInput.value = '';

    const assistantContent = appendChatMessage('assistant', '助理正在思考中...');
    let full = '';
    const stream = session.promptStreaming(chatConversation, { outputLanguage: OUTPUT_LANGUAGE });
    for await (const chunk of stream) {
      full += chunk;
      renderMarkdownInto(assistantContent, full);
      chatLog.scrollTop = chatLog.scrollHeight;
    }
    const trimmed = full.trim();
    renderMarkdownInto(assistantContent, trimmed || '（未取得回覆）');
    chatConversation.push({ role: 'assistant', content: trimmed || '（空白回覆）' });
  } catch (error) {
    console.error(error);
    log(`聊天發生錯誤：${error.message}`);
    alert(error.message || '聊天服務暫時不可用。');
  } finally {
    if (sendChatBtn) sendChatBtn.disabled = false;
    progress.stop();
  }
}

function handleChatReset() {
  if (!summaryContext) {
    if (chatLog) chatLog.innerHTML = '';
    if (chatInput) chatInput.value = '';
    resetChatSession();
    chatCard.hidden = true;
    return;
  }
  setupChat(cachedSummary, cachedActions);
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function applyInlineFormatting(str) {
  return str
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}

function markdownToHtml(input = '') {
  if (!input) return '';
  const preserved = input
    .replace(/<mark>/gi, '__MARK_OPEN__')
    .replace(/<\/mark>/gi, '__MARK_CLOSE__');
  const escaped = escapeHtml(preserved);
  const codeBlocks = [];
  const placeholderText = escaped.replace(/```(?:[^\n]*)?\n([\s\S]*?)```/g, (_, code) => {
    const index = codeBlocks.length;
    codeBlocks.push(code.replace(/\n$/, ''));
    return `%%CODE_BLOCK_${index}%%`;
  });

  const lines = placeholderText.split(/\n/);
  let html = '';
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      html += '</ul>';
      inUl = false;
    }
    if (inOl) {
      html += '</ol>';
      inOl = false;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }

    const codeMatch = trimmed.match(/^%%CODE_BLOCK_(\d+)%%$/);
    if (codeMatch) {
      closeLists();
      const code = codeBlocks[Number(codeMatch[1])] ?? '';
      html += `<pre><code>${code}</code></pre>`;
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      if (!inUl) {
        closeLists();
        html += '<ul>';
        inUl = true;
      }
      html += `<li>${applyInlineFormatting(trimmed.replace(/^[-*]\s+/, ''))}</li>`;
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      if (!inOl) {
        closeLists();
        html += '<ol>';
        inOl = true;
      }
      html += `<li>${applyInlineFormatting(trimmed.replace(/^\d+\.\s+/, ''))}</li>`;
      continue;
    }

    closeLists();

    if (/^###\s+/.test(trimmed)) {
      html += `<h3>${applyInlineFormatting(trimmed.replace(/^###\s+/, ''))}</h3>`;
    } else if (/^##\s+/.test(trimmed)) {
      html += `<h2>${applyInlineFormatting(trimmed.replace(/^##\s+/, ''))}</h2>`;
    } else if (/^#\s+/.test(trimmed)) {
      html += `<h2>${applyInlineFormatting(trimmed.replace(/^#\s+/, ''))}</h2>`;
    } else {
      html += `<p>${applyInlineFormatting(trimmed)}</p>`;
    }
  }

  closeLists();
  return html
    .replace(/__MARK_OPEN__/g, '<span class="highlight">')
    .replace(/__MARK_CLOSE__/g, '</span>');
}

function renderMarkdownInto(element, markdown) {
  element.innerHTML = markdownToHtml(markdown);
}

function log(message) {
  const timestamp = new Date().toLocaleTimeString();
  statusLog.textContent += `[${timestamp}] ${message}\n`;
  statusLog.scrollTop = statusLog.scrollHeight;
}

async function captureVisibleScreenshot() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.windowId) throw new Error('找不到作用中分頁');
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
  if (!dataUrl) throw new Error('截圖失敗，未取得圖像資料。');
  return dataUrl;
}

async function requestRegionSelection() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) throw new Error('找不到作用中分頁');
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      return new Promise((resolve, reject) => {
        if (window.__nanoBriefSelectorActive) {
          reject(new Error('已存在選取流程，請先完成或按 Esc 取消。'));
          return;
        }
        window.__nanoBriefSelectorActive = true;
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.inset = '0';
        overlay.style.background = 'rgba(0,0,0,0.05)';
        overlay.style.cursor = 'crosshair';
        overlay.style.zIndex = '2147483647';
        overlay.style.backdropFilter = 'blur(1px)';
        overlay.style.border = '1px solid transparent';
        overlay.style.userSelect = 'none';
        const box = document.createElement('div');
        box.style.position = 'absolute';
        box.style.border = '2px solid #10b981';
        box.style.background = 'rgba(16,185,129,0.15)';
        box.style.pointerEvents = 'none';
        box.style.borderRadius = '8px';
        overlay.appendChild(box);
        let startX = 0;
        let startY = 0;
        let isDragging = false;

        const cleanup = () => {
          overlay.remove();
          window.__nanoBriefSelectorActive = false;
          window.removeEventListener('keydown', onKeyDown, true);
        };

        const onMouseDown = (e) => {
          isDragging = true;
          startX = e.clientX;
          startY = e.clientY;
          box.style.display = 'block';
          box.style.left = `${startX}px`;
          box.style.top = `${startY}px`;
          box.style.width = '0px';
          box.style.height = '0px';
        };

        const onMouseMove = (e) => {
          if (!isDragging) return;
          const currentX = e.clientX;
          const currentY = e.clientY;
          const x = Math.min(startX, currentX);
          const y = Math.min(startY, currentY);
          const w = Math.abs(currentX - startX);
          const h = Math.abs(currentY - startY);
          box.style.left = `${x}px`;
          box.style.top = `${y}px`;
          box.style.width = `${w}px`;
          box.style.height = `${h}px`;
        };

        const onMouseUp = (e) => {
          if (!isDragging) return;
          isDragging = false;
          const endX = e.clientX;
          const endY = e.clientY;
          const x = Math.min(startX, endX);
          const y = Math.min(startY, endY);
          const width = Math.abs(endX - startX);
          const height = Math.abs(endY - startY);
          cleanup();
          if (width < 5 || height < 5) {
            reject(new Error('選取範圍太小，請重新嘗試。'));
            return;
          }
          resolve({
            x,
            y,
            width,
            height,
            devicePixelRatio: window.devicePixelRatio || 1,
          });
        };

        const onKeyDown = (e) => {
          if (e.key === 'Escape') {
            cleanup();
            reject(new Error('已取消截圖選取。'));
          }
        };

        overlay.addEventListener('mousedown', onMouseDown, { passive: true });
        overlay.addEventListener('mousemove', onMouseMove, { passive: true });
        overlay.addEventListener('mouseup', onMouseUp, { passive: true });
        window.addEventListener('keydown', onKeyDown, true);
        document.body.appendChild(overlay);
      });
    },
  });
  return result;
}

async function cropImageToRegion(dataUrl, region) {
  const { x, y, width, height, devicePixelRatio: dpr = 1 } = region || {};
  if (!width || !height) return dataUrl;
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(
    image,
    x * dpr,
    y * dpr,
    width * dpr,
    height * dpr,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return canvas.toDataURL('image/png');
}

function withProgress(container) {
  const bar = container.querySelector('progress');
  const label = container.querySelector('.progress-label');
  let active = false;
  return {
    start(text) {
      if (text) label.textContent = text;
      bar.value = 0;
      container.hidden = false;
      active = true;
    },
    update(value) {
      if (!active) return;
      bar.value = Math.min(1, Math.max(0, value ?? 0));
    },
    stop(text) {
      if (text) label.textContent = text;
      container.hidden = true;
      bar.value = 0;
      active = false;
    },
  };
}

function assertSupport() {
  if (typeof self.LanguageModel !== 'function') {
    log('此環境尚未提供 Prompt API (LanguageModel)。');
    summarizeBtn.disabled = true;
    return false;
  }
  return true;
}

async function getPageContent() {
  const response = await chrome.runtime.sendMessage({ type: 'EXTRACT_PAGE_CONTENT' });
  if (!response?.ok) {
    throw new Error(response?.message || '無法讀取頁面內容');
  }
  return response.content;
}

function createMonitor(progress) {
  return (monitor) => {
    monitor.addEventListener('downloadprogress', (event) => {
      if (typeof event.loaded === 'number') {
        progress.update(event.loaded);
      }
    });
  };
}

async function ensureSession(progress) {
  if (session) return session;
  const availability = await self.LanguageModel.availability({
    topK: 3,
    temperature: 0.8,
    outputLanguage: OUTPUT_LANGUAGE,
  });
  log(`Prompt API availability: ${availability}`);
  if (availability === 'unavailable') {
    throw new Error('Prompt API 在此裝置無法使用。');
  }
  const needsDownload = availability !== 'available';
  const options = {
    temperature: 0.8,
    topK: 3,
    outputLanguage: OUTPUT_LANGUAGE,
    initialPrompts: [
      {
        role: 'system',
        content: 'You are an analyst who creates concise takeaways and actionable next steps in Traditional Chinese.',
      },
    ],
  };
  if (needsDownload) {
    progress.start('模型下載中...');
    options.monitor = createMonitor(progress);
  }
  try {
    session = await self.LanguageModel.create(options);
  } finally {
    progress.stop(needsDownload ? '模型就緒' : undefined);
  }
  log('已建立 LanguageModel 工作階段。');
  return session;
}

async function ensureImageSession(progress) {
  if (imageSession) return imageSession;
  const options = {
    temperature: 0.6,
    topK: 2,
    outputLanguage: OUTPUT_LANGUAGE,
    expectedInputs: [
      { type: 'text', languages: [OUTPUT_LANGUAGE] },
      { type: 'image', languages: [OUTPUT_LANGUAGE] },
    ],
    expectedOutputs: [{ type: 'text', languages: [OUTPUT_LANGUAGE] }],
  };
  const availability = await self.LanguageModel.availability(options);
  log(`Multimodal availability: ${availability}`);
  if (availability === 'unavailable') {
    throw new Error('此裝置尚未支援多模態 (圖片) 提示。');
  }
  const needsDownload = availability !== 'available';
  if (needsDownload) {
    progress.start('下載多模態模型...');
    options.monitor = createMonitor(progress);
  }
  try {
    imageSession = await self.LanguageModel.create(options);
  } finally {
    progress.stop(needsDownload ? '模型就緒' : undefined);
  }
  return imageSession;
}

function renderActions(actions) {
  actionsList.innerHTML = '';
  actions.forEach((item) => {
    const li = document.createElement('li');
    renderMarkdownInto(li, item);
    actionsList.appendChild(li);
  });
  actionsCard.hidden = actions.length === 0;
}

async function summarizeActivePage() {
  if (!navigator.userActivation.isActive) {
    alert('請透過點擊按鈕的互動觸發後再試一次。');
    return;
  }

  resetScreenshotInline();
  if (chatCard) chatCard.hidden = true;
  if (chatLog) chatLog.innerHTML = '';
  if (chatInput) chatInput.value = '';
  resetChatSession();

  try {
    summarizeBtn.disabled = true;
    showCardLoading(summaryCard, summaryOutput, '摘要生成中，請稍候...');
    showCardLoading(actionsCard, actionsList, '建議撰寫中...');
    log('準備摘要目前頁面內容...');

    const progress = withProgress(downloadProgress);
    const lmSession = await ensureSession(progress);

    const pageContent = await getPageContent();
    if (!pageContent) {
      throw new Error('頁面內容為空');
    }
    log(`取得頁面內容，長度 ${pageContent.length} 字元。`);

    const schema = {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        actions: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 5,
        },
      },
      required: ['summary', 'actions'],
    };

    const promptMessages = [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            value: '請閱讀以下網頁內容並輸出摘要與 3 項建議行動（繁體中文）：',
          },
          { type: 'text', value: pageContent },
        ],
      },
    ];

    const response = await lmSession.prompt(promptMessages, {
      responseConstraint: schema,
      omitResponseConstraintInput: true,
      outputLanguage: OUTPUT_LANGUAGE,
    });

    const parsed = JSON.parse(response);
    const summaryText = (parsed.summary || '').trim();
    renderMarkdownInto(summaryOutput, summaryText);
    renderActions(parsed.actions || []);
    if (typeof self.LanguageModel === 'function') {
      setupChat(summaryText, parsed.actions || [], pageContent);
    }
    log('完成摘要。');
  } catch (error) {
    console.error(error);
    log(`發生錯誤：${error.message}`);
    alert(error.message || '執行 Prompt API 時發生錯誤');
    clearCard(summaryCard, summaryOutput);
    clearCard(actionsCard, actionsList);
    if (chatCard) {
      chatCard.hidden = true;
    }
  } finally {
    summarizeBtn.disabled = false;
    downloadProgress.hidden = true;
  }
}

async function analyzeScreenshot() {
  if (!navigator.userActivation.isActive) {
    alert('請透過點擊按鈕的互動觸發後再試一次。');
    return;
  }

  resetScreenshotInline();
  if (chatCard) chatCard.hidden = true;
  if (chatLog) chatLog.innerHTML = '';
  if (chatInput) chatInput.value = '';
  resetChatSession();
  clearCard(summaryCard, summaryOutput);
  clearCard(actionsCard, actionsList);
  const capture = withProgress(captureProgress);

  try {
    if (screenshotBtn) screenshotBtn.disabled = true;
    log('請在頁面拖曳選取要截圖的區塊，按 Esc 可取消。');
    capture.start('選取截圖區域...');
    let region;
    try {
      region = await requestRegionSelection();
    } catch (error) {
      throw error;
    }

    capture.start('擷取目前畫面...');
    const fullDataUrl = await captureVisibleScreenshot();
    const dataUrl = region ? await cropImageToRegion(fullDataUrl, region) : fullDataUrl;
    if (screenshotPreview) screenshotPreview.src = dataUrl;
    if (screenshotInline) screenshotInline.hidden = false;
    summaryCard.hidden = false;
    showCardLoading(summaryCard, summaryOutput, '截圖分析中，請稍候...');
    showCardLoading(actionsCard, actionsList, '建議撰寫中...');

    if (screenshotText) {
      screenshotText.textContent = '模型將直接從截圖讀取文字...';
    }

    capture.start('AI 解析截圖內容...');
    const progress = withProgress(downloadProgress);
    const lmSession = await ensureImageSession(progress);

    const schema = {
      type: 'object',
      properties: {
        text: { type: 'string' },
        summary: { type: 'string' },
        insights: {
          type: 'array',
          items: { type: 'string' },
          minItems: 2,
          maxItems: 5,
        },
      },
      required: ['summary', 'insights'],
    };

    const imageBlob = await (await fetch(dataUrl)).blob();
    const promptMessages = [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            value:
              '這是使用者選取的截圖。請直接閱讀圖片，並用繁體中文輸出 JSON：text=完整可讀文字（保留段落/表格結構，必要時重排以利閱讀）；summary=重點摘要；insights=2-4 個具體觀察/建議。',
          },
          {
            type: 'image',
            value: imageBlob,
          },
        ],
      },
    ];

    const response = await lmSession.prompt(promptMessages, {
      responseConstraint: schema,
      omitResponseConstraintInput: true,
      outputLanguage: OUTPUT_LANGUAGE,
    });

    const parsed = JSON.parse(response);
    const screenshotSummary = (parsed.summary || '').trim();
    const screenshotInsights = parsed.insights || [];
    const screenshotTextResult = (parsed.text || '').trim();
    if (screenshotText) {
      screenshotText.textContent = screenshotTextResult || '（模型未輸出文字內容）';
    }
    renderMarkdownInto(summaryOutput, screenshotSummary);
    renderActions(screenshotInsights);
    summaryCard.hidden = false;
    actionsCard.hidden = false;
    if (typeof self.LanguageModel === 'function') {
      const chatContent = `截圖文字：\n${screenshotTextResult || '(模型未輸出文字)'}\n\n摘要：\n${screenshotSummary}\n\n觀察/建議：\n${screenshotInsights.map((i, idx) => `${idx + 1}. ${i}`).join('\n')}`;
      setupChat(screenshotSummary, screenshotInsights, chatContent);
    }
    log('截圖解析完成。');
  } catch (error) {
    console.error(error);
    log(`截圖分析失敗：${error.message}`);
    alert(error.message || '截圖解析時發生錯誤');
    resetScreenshotInline();
    clearCard(summaryCard, summaryOutput);
    clearCard(actionsCard, actionsList);
  } finally {
    capture.stop();
    if (screenshotBtn) screenshotBtn.disabled = false;
  }
}

function main() {
  initTheme();
  const onSystemThemeChange = () => {
    if (themePreference === 'system') syncTheme();
  };
  if (themeMediaQuery.addEventListener) {
    themeMediaQuery.addEventListener('change', onSystemThemeChange);
  } else if (themeMediaQuery.addListener) {
    themeMediaQuery.addListener(onSystemThemeChange);
  }
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', cycleThemePreference);
  }

  if (!assertSupport()) return;
  summarizeBtn.addEventListener('click', summarizeActivePage);
  if (screenshotBtn) screenshotBtn.addEventListener('click', analyzeScreenshot);
  if (sendChatBtn) sendChatBtn.addEventListener('click', handleChatSend);
  if (resetChatBtn) resetChatBtn.addEventListener('click', handleChatReset);
}

main();
