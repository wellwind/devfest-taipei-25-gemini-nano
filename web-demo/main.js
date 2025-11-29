const envWarning = document.querySelector('#env-warning');
const detectTranslateBtn = document.querySelector('#detectTranslateBtn');
const summarizeBtn = document.querySelector('#summarizeBtn');
const inputTextArea = document.querySelector('#inputText');
const detectionResultBox = document.querySelector('#detectionResult');
const translationResultBox = document.querySelector('#translationResult');
const translateProgress = document.querySelector('#translateProgress');
const summaryType = document.querySelector('#summaryType');
const summaryLength = document.querySelector('#summaryLength');
const summarySource = document.querySelector('#summarySource');
const summaryResultBox = document.querySelector('#summaryResult');
const summarizeProgress = document.querySelector('#summarizeProgress');

const chatUnsupported = document.querySelector('#chatUnsupported');
const chatArea = document.querySelector('#chatArea');
const chatLog = document.querySelector('#chatLog');
const chatInput = document.querySelector('#chatInput');
const sendChatBtn = document.querySelector('#sendChatBtn');
const resetChatBtn = document.querySelector('#resetChatBtn');
const chatProgress = document.querySelector('#chatProgress');
const themeToggleBtn = document.querySelector('#themeToggle');

const translatorCache = new Map();
let detectorInstance;
let chatSession;
let conversation = [];
const THEME_STORAGE_KEY = 'web-demo-theme';
const themeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
let themePreference = 'system';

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
  const currentIndex = order.indexOf(themePreference);
  const nextPref = order[(currentIndex + 1) % order.length];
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
  const escaped = escapeHtml(input);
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
  return html;
}

function renderMarkdownInto(element, markdown) {
  element.innerHTML = markdownToHtml(markdown);
}

function supportedApis() {
  return {
    languageDetector: typeof self.LanguageDetector === 'function',
    translator: typeof self.Translator === 'function',
    summarizer: typeof self.Summarizer === 'function',
    prompt: typeof self.LanguageModel === 'function',
  };
}

function showWarningIfUnsupported() {
  const support = supportedApis();
  envWarning.hidden = true;
  if (!support.languageDetector || !support.translator || !support.summarizer) {
    envWarning.hidden = false;
  }
  if (!support.prompt) {
    chatUnsupported.hidden = false;
    chatArea.hidden = true;
  }
}

function withProgress(progressContainer) {
  const progressEl = progressContainer.querySelector('progress');
  const label = progressContainer.querySelector('.progress-label');
  let active = false;
  return {
    start(message) {
      if (message) label.textContent = message;
      progressEl.value = 0;
      progressContainer.hidden = false;
      active = true;
    },
    update(fraction) {
      if (!active) return;
      progressEl.value = Math.min(1, Math.max(0, fraction ?? 0));
    },
    stop(message) {
      if (message) label.textContent = message;
      progressContainer.hidden = true;
      progressEl.value = 0;
      active = false;
    },
  };
}

function createMonitor(progress) {
  return (monitor) => {
    monitor.addEventListener('downloadprogress', (event) => {
      progress.update(event.loaded);
    });
  };
}

async function ensureLanguageDetector(progress) {
  if (detectorInstance) {
    progress.stop();
    return detectorInstance;
  }
  const availability = await self.LanguageDetector.availability();
  if (availability === 'unavailable') {
    throw new Error('LanguageDetector API 無法使用。');
  }
  const needsDownload = availability !== 'available';
  const options = {};
  if (needsDownload) {
    progress.start('下載模型中...');
    options.monitor = createMonitor(progress);
  }
  try {
    detectorInstance = await self.LanguageDetector.create(options);
    return detectorInstance;
  } finally {
    progress.stop();
  }
}

async function ensureTranslator(sourceLanguage, progress) {
  const cacheKey = `${sourceLanguage}->zh-Hant`;
  if (translatorCache.has(cacheKey)) {
    progress.stop();
    return translatorCache.get(cacheKey);
  }

  const availability = await self.Translator.availability({
    sourceLanguage,
    targetLanguage: 'zh-Hant',
  });

  if (availability === 'unavailable') {
    throw new Error('Translator API 無法處理此語言組合。');
  }

  const needsDownload = availability !== 'available';
  const options = {
    sourceLanguage,
    targetLanguage: 'zh-Hant',
  };
  if (needsDownload) {
    progress.start('下載模型中...');
    options.monitor = createMonitor(progress);
  }

  try {
    const translator = await self.Translator.create(options);
    translatorCache.set(cacheKey, translator);
    return translator;
  } finally {
    progress.stop();
  }
}

async function createSummarizer(options, progress) {
  const availability = await self.Summarizer.availability();
  if (availability === 'unavailable') {
    throw new Error('Summarizer API 無法使用。');
  }

  const needsDownload = availability !== 'available';
  const createOptions = { ...options };
  if (needsDownload) {
    progress.start('下載模型中...');
    createOptions.monitor = createMonitor(progress);
  }

  try {
    return await self.Summarizer.create(createOptions);
  } finally {
    progress.stop();
  }
}

async function ensureChatSession(progress) {
  if (chatSession) {
    progress.stop();
    return chatSession;
  }

  const availability = await self.LanguageModel.availability({
    temperature: 0.8,
    topK: 4,
  });
  if (availability === 'unavailable') {
    throw new Error('Prompt API 尚未在此裝置開放。');
  }

  const needsDownload = availability !== 'available';
  const options = {
    temperature: 0.8,
    topK: 4,
    initialPrompts: [
      {
        role: 'system',
        content: 'You are Gemini Nano, responding in Traditional Chinese with concise, friendly answers.',
      },
    ],
  };
  if (needsDownload) {
    progress.start('下載模型中...');
    options.monitor = createMonitor(progress);
  }

  try {
    chatSession = await self.LanguageModel.create(options);
    return chatSession;
  } finally {
    progress.stop();
  }
}

function renderLanguageResults(results) {
  const markdownLines = results
    .slice(0, 3)
    .map((item, index) => `${index + 1}. ${item.detectedLanguage} — ${(item.confidence * 100).toFixed(2)}%`);
  const markdown = ['### 語言偵測 (前 3 名)', ...markdownLines].join('\n');
  detectionResultBox.classList.add('markdown');
  renderMarkdownInto(detectionResultBox, markdown);
  detectionResultBox.hidden = false;
}

function renderTranslationResult(text, sourceLanguage) {
  translationResultBox.classList.add('markdown');
  renderMarkdownInto(
    translationResultBox,
    `**來源語言**：${sourceLanguage}\n\n**翻譯結果**\n\n${text}`,
  );
  translationResultBox.hidden = false;
}

function renderSummaryResult(summary, metadata) {
  summaryResultBox.classList.add('markdown');
  const header = `**摘要類型**：${metadata.type} | **長度**：${metadata.length}`;
  renderMarkdownInto(summaryResultBox, `${header}\n\n${summary}`);
  summaryResultBox.hidden = false;
}

function appendChatMessage(role, content) {
  const bubble = document.createElement('div');
  bubble.className = `chat-message ${role}`;
  const roleLabel = document.createElement('div');
  roleLabel.className = 'role';
  roleLabel.textContent = role === 'user' ? '你' : 'Gemini Nano';
  const text = document.createElement('div');
  text.className = 'content markdown';
  renderMarkdownInto(text, content);
  bubble.append(roleLabel, text);
  chatLog.appendChild(bubble);
  chatLog.scrollTop = chatLog.scrollHeight;
  return text;
}

function resetChat() {
  conversation = [];
  chatLog.innerHTML = '';
  if (chatSession) {
    chatSession.destroy?.();
    chatSession = null;
  }
}

async function handleDetectAndTranslate(event) {
  event.preventDefault();
  const text = inputTextArea.value.trim();
  if (!text) {
    alert('請先輸入要偵測與翻譯的文字。');
    return;
  }

  if (!navigator.userActivation.isActive) {
    alert('請透過使用者互動啟動後再試一次。');
    return;
  }

  const progress = withProgress(translateProgress);
  detectionResultBox.hidden = true;
  translationResultBox.hidden = true;

  try {
    detectTranslateBtn.disabled = true;
    const detector = await ensureLanguageDetector(progress);
    const results = await detector.detect(text);
    if (!Array.isArray(results) || results.length === 0) {
      throw new Error('無法解析語言。');
    }

    renderLanguageResults(results);
    const best = results[0];
    if (best.confidence < 0.5) {
      translationResultBox.classList.add('markdown');
      renderMarkdownInto(translationResultBox, '⚠️ **信賴度不足** — 請輸入更多文字後再試。');
      translationResultBox.hidden = false;
      return;
    }

    const translator = await ensureTranslator(best.detectedLanguage, progress);
    const translated = await translator.translate(text);
    renderTranslationResult(translated, best.detectedLanguage);
  } catch (error) {
    console.error(error);
    alert(error.message || '執行翻譯時發生錯誤。');
  } finally {
    detectTranslateBtn.disabled = false;
    translateProgress.hidden = true;
  }
}

async function handleSummarize(event) {
  event.preventDefault();
  const text = summarySource.value.trim();
  if (!text) {
    alert('請貼上要摘要的內容。');
    return;
  }

  if (!navigator.userActivation.isActive) {
    alert('請透過使用者互動啟動後再試一次。');
    return;
  }

  const progress = withProgress(summarizeProgress);
  summaryResultBox.hidden = true;

  try {
    summarizeBtn.disabled = true;
    const options = {
      type: summaryType.value,
      length: summaryLength.value,
      format: summaryType.value === 'key-points' ? 'markdown' : 'plain-text',
      sharedContext: '使用者為具有開發背景的聽眾。',
    };
    const summarizer = await createSummarizer(options, progress);
    const summary = await summarizer.summarize(text, {
      context: '請以簡報用途提供摘要。',
    });
    renderSummaryResult(summary, options);
    summarizer.destroy?.();
  } catch (error) {
    console.error(error);
    alert(error.message || '產生摘要時發生錯誤。');
  } finally {
    summarizeBtn.disabled = false;
    summarizeProgress.hidden = true;
  }
}

async function handleChatSend(event) {
  event.preventDefault();
  const message = chatInput.value.trim();
  if (!message) {
    alert('請輸入聊天內容。');
    return;
  }

  if (!navigator.userActivation.isActive) {
    alert('請透過使用者互動啟動後再試一次。');
    return;
  }

  const progress = withProgress(chatProgress);

  try {
    sendChatBtn.disabled = true;
    const session = await ensureChatSession(progress);
    conversation.push({ role: 'user', content: message });
    appendChatMessage('user', message);
    chatInput.value = '';

    const assistantContentEl = appendChatMessage('assistant', '');
    let fullResponse = '';
    const stream = session.promptStreaming(conversation);
    for await (const chunk of stream) {
      fullResponse += chunk;
      renderMarkdownInto(assistantContentEl, fullResponse);
      chatLog.scrollTop = chatLog.scrollHeight;
    }
    const trimmed = fullResponse.trim();
    renderMarkdownInto(assistantContentEl, trimmed);
    conversation.push({ role: 'assistant', content: trimmed });
  } catch (error) {
    console.error(error);
    alert(error.message || '聊天失敗，請稍後再試。');
  } finally {
    sendChatBtn.disabled = false;
    chatProgress.hidden = true;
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

  showWarningIfUnsupported();
  detectTranslateBtn.addEventListener('click', handleDetectAndTranslate);
  summarizeBtn.addEventListener('click', handleSummarize);
  if (!chatUnsupported.hidden) return;
  sendChatBtn.addEventListener('click', handleChatSend);
  resetChatBtn.addEventListener('click', () => {
    resetChat();
    chatInput.focus();
  });
}

main();
