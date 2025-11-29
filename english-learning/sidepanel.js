const analyzeBtn = document.querySelector('#analyzeBtn');
const loadingIndicator = document.querySelector('#loadingIndicator');
const selectionCard = document.querySelector('#selectionCard');
const selectedTextEl = document.querySelector('#selectedText');
const translationCard = document.querySelector('#translationCard');
const translationTextEl = document.querySelector('#translationText');
const consentCard = document.querySelector('#consentCard');
const acceptConsentBtn = document.querySelector('#acceptConsentBtn');
const privacyPolicyLink = document.querySelector('#privacyPolicyLink');
const consentStatus = document.querySelector('#consentStatus');
const learningCard = document.querySelector('#learningCard');
const vocabularyList = document.querySelector('#vocabularyList');
const grammarList = document.querySelector('#grammarList');
const learningTabButtons = Array.from(document.querySelectorAll('[data-learning-tab]'));
const learningPanelMap = new Map(Array.from(document.querySelectorAll('[data-learning-panel]')).map((panel) => [panel.dataset.learningPanel, panel]));
let activeLearningTab = learningTabButtons[0]?.dataset.learningTab ?? 'vocabulary';
const teachingCard = document.querySelector('#teachingCard');
const teachingContentEl = document.querySelector('#teachingContent');
const chatCard = document.querySelector('#chatCard');
const themeToggleBtn = document.querySelector('#themeToggle');
const chatLog = document.querySelector('#chatLog');
const chatProgress = document.querySelector('#chatProgress');
const chatInput = document.querySelector('#chatInput');
const sendChatBtn = document.querySelector('#sendChatBtn');
const resetChatBtn = document.querySelector('#resetChatBtn');
const statusLog = document.querySelector('#statusLog');

let detectorInstance;
let translatorInstance;
let chatSession;
let conversation = [];
let chatContext = '';
let currentSelection = '';
let currentTranslation = '';
let currentPlan = null;
const THEME_STORAGE_KEY = 'ai-tutor-theme';
const CONSENT_STORAGE_KEY = 'ai-tutor-consent-v1';
const themeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
let themePreference = 'system';
const PRIVACY_POLICY_URL = 'https://github.com/wellwind/chrome-extension-policy/blob/main/nano-tutor/PRIVACY_POLICY.md';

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
  themePreference = stored === 'light' || stored === 'dark' ? stored : 'system';
  syncTheme();
}

function hasUserConsented() {
  return localStorage.getItem(CONSENT_STORAGE_KEY) === 'granted';
}

function updateConsentUI({ logEvent = false } = {}) {
  const consentGiven = hasUserConsented();
  if (consentCard) {
    consentCard.hidden = false;
    consentCard.classList.toggle('is-confirmed', consentGiven);
  }
  if (analyzeBtn) {
    analyzeBtn.disabled = !consentGiven;
  }
  if (acceptConsentBtn) {
    acceptConsentBtn.hidden = consentGiven;
  }
  if (consentStatus) {
    consentStatus.hidden = !consentGiven;
  }
  if (logEvent && statusLog) {
    log(consentGiven ? '已紀錄使用者同意資料使用說明。' : '使用者尚未同意資料使用說明。');
  }
}

function handleConsentAcceptance() {
  localStorage.setItem(CONSENT_STORAGE_KEY, 'granted');
  updateConsentUI({ logEvent: true });
}

function initConsent() {
  updateConsentUI();
  if (acceptConsentBtn) {
    acceptConsentBtn.addEventListener('click', handleConsentAcceptance);
  }
  if (privacyPolicyLink) {
    privacyPolicyLink.addEventListener('click', (event) => {
      event.preventDefault();
      const url = PRIVACY_POLICY_URL;
      if (url && url !== '#') {
        chrome.tabs?.create({ url });
      }
    });
  }
  if (!hasUserConsented()) {
    log('首次使用：請先審閱資料使用說明並同意後再開始。');
  }
}

function showCardLoading(card, targetEl, message) {
  card.hidden = false;
  if (targetEl && ['UL', 'OL'].includes(targetEl.tagName)) {
    targetEl.innerHTML = `<li class="loading-placeholder">${escapeHtml(message)}</li>`;
  } else if (targetEl) {
    targetEl.innerHTML = `<div class="loading-placeholder">${escapeHtml(message)}</div>`;
  }
}

function clearCard(card, targetEl) {
  if (targetEl) targetEl.innerHTML = '';
  card.hidden = true;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeVocabularyWord(word = '') {
  const trimmed = word.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  const isProper = /^[A-Z][a-z]+$/.test(trimmed) || /^[A-Z]{2,}$/.test(trimmed);
  return isProper ? trimmed : lower;
}

function normalizeGrammarTopic(topic = '') {
  const trimmed = topic.trim();
  if (!trimmed) return '';
  if (/^[A-Z]{2,}$/.test(trimmed)) {
    return trimmed;
  }
  return trimmed.toLowerCase();
}

function activateLearningTab(tabId, { focus = false } = {}) {
  if (!learningPanelMap.has(tabId)) return;
  activeLearningTab = tabId;
  learningTabButtons.forEach((button) => {
    const isActive = button.dataset.learningTab === tabId;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-selected', String(isActive));
    button.setAttribute('tabindex', isActive ? '0' : '-1');
    if (isActive && focus) {
      button.focus();
    }
  });
  learningPanelMap.forEach((panel, key) => {
    panel.hidden = key !== tabId;
  });
}

function initLearningTabs() {
  if (!learningTabButtons.length) return;
  learningTabButtons.forEach((button, index) => {
    button.addEventListener('click', () => activateLearningTab(button.dataset.learningTab || ''));
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const offset = event.key === 'ArrowRight' ? 1 : -1;
      const nextIndex = (index + offset + learningTabButtons.length) % learningTabButtons.length;
      const nextTab = learningTabButtons[nextIndex];
      activateLearningTab(nextTab.dataset.learningTab || '', { focus: true });
    });
  });
  if (!learningPanelMap.has(activeLearningTab) && learningTabButtons.length) {
    activeLearningTab = learningTabButtons[0].dataset.learningTab || activeLearningTab;
  }
  activateLearningTab(activeLearningTab);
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
  const placeholder = escaped.replace(/```(?:[^\n]*)?\n([\s\S]*?)```/g, (_, code) => {
    const index = codeBlocks.length;
    codeBlocks.push(code.replace(/\n$/, ''));
    return `%%CODE_BLOCK_${index}%%`;
  });

  const lines = placeholder.split(/\n/);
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

function withProgress(container) {
  const progressEl = container.querySelector('progress');
  const label = container.querySelector('.progress-label');
  let active = false;
  return {
    start(message) {
      if (message) label.textContent = message;
      progressEl.value = 0;
      container.hidden = false;
      active = true;
    },
    update(value) {
      if (!active) return;
      progressEl.value = Math.min(1, Math.max(0, value ?? 0));
    },
    stop(message) {
      if (message) label.textContent = message;
      container.hidden = true;
      progressEl.value = 0;
      active = false;
    },
  };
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

async function ensureLanguageDetector(progress) {
  if (detectorInstance) {
    progress.stop();
    return detectorInstance;
  }
  const availability = await self.LanguageDetector.availability();
  if (availability === 'unavailable') {
    throw new Error('LanguageDetector API 在此裝置無法使用');
  }
  const needsDownload = availability !== 'available';
  const options = {};
  if (needsDownload) {
    progress.start('下載語言偵測模型...');
    options.monitor = createMonitor(progress);
  }
  try {
    detectorInstance = await self.LanguageDetector.create(options);
    return detectorInstance;
  } finally {
    progress.stop();
  }
}

async function ensureTranslator(progress) {
  if (translatorInstance) {
    progress.stop();
    return translatorInstance;
  }
  const availability = await self.Translator.availability({
    sourceLanguage: 'en',
    targetLanguage: 'zh-Hant',
  });
  if (availability === 'unavailable') {
    throw new Error('Translator API 暫不支援英翻中');
  }
  const needsDownload = availability !== 'available';
  const options = {
    sourceLanguage: 'en',
    targetLanguage: 'zh-Hant',
  };
  if (needsDownload) {
    progress.start('下載翻譯模型...');
    options.monitor = createMonitor(progress);
  }
  try {
    translatorInstance = await self.Translator.create(options);
    return translatorInstance;
  } finally {
    progress.stop();
  }
}

async function fetchSelection() {
  const response = await chrome.runtime.sendMessage({ type: 'GET_SELECTION' });
  if (!response?.ok) {
    throw new Error(response?.message || '無法取得選取內容');
  }
  return response.content || '';
}

function resetUI() {
  clearCard(selectionCard, selectedTextEl);
  clearCard(translationCard, translationTextEl);
  vocabularyList.innerHTML = '';
  grammarList.innerHTML = '';
  teachingContentEl.innerHTML = '';
  chatLog.innerHTML = '';
  chatInput.value = '';
  learningCard.hidden = true;
  teachingCard.hidden = true;
  chatCard.hidden = true;
  if (learningTabButtons.length) {
    const defaultTab = learningTabButtons[0].dataset.learningTab || 'vocabulary';
    activateLearningTab(defaultTab);
  }
  currentSelection = '';
  currentTranslation = '';
  currentPlan = null;
  chatContext = '';
  resetChatSession();
}

function resetChatSession() {
  conversation = [];
  if (chatSession) {
    chatSession.destroy?.();
    chatSession = null;
  }
}

function renderSelection(text) {
  selectedTextEl.classList.add('markdown');
  renderMarkdownInto(selectedTextEl, text);
  selectionCard.hidden = false;
}

function renderTranslation(text) {
  translationTextEl.classList.add('markdown');
  renderMarkdownInto(translationTextEl, text);
  translationCard.hidden = false;
}

function renderVocabulary(items = []) {
  vocabularyList.innerHTML = '';
  items.forEach((entry) => {
    const li = document.createElement('li');
    const wrapper = document.createElement('div');
    wrapper.className = 'insight-card';
    const word = document.createElement('h4');
    const displayWord = normalizeVocabularyWord(entry.word || '');
    word.textContent = displayWord + (entry.partOfSpeech ? ` (${entry.partOfSpeech})` : '');
    const meaning = document.createElement('p');
    meaning.innerHTML = `<strong>中文：</strong>${escapeHtml(entry.meaningZh || '')}`;
    wrapper.append(word, meaning);
    if (entry.explanation) {
      const note = document.createElement('p');
      note.textContent = entry.explanation;
      wrapper.appendChild(note);
    }
    if (entry.example) {
      const example = document.createElement('p');
      example.innerHTML = `<strong>例句：</strong>${escapeHtml(entry.example)}`;
      wrapper.appendChild(example);
    }
    if (entry.exampleTranslation) {
      const exampleZh = document.createElement('p');
      exampleZh.innerHTML = `<strong>翻譯：</strong>${escapeHtml(entry.exampleTranslation)}`;
      wrapper.appendChild(exampleZh);
    }
    if (Array.isArray(entry.related) && entry.related.length) {
      const related = document.createElement('p');
      related.innerHTML = `<strong>相關詞：</strong>${escapeHtml(entry.related.join('，'))}`;
      wrapper.appendChild(related);
    }
    const actions = document.createElement('div');
    const generateBtn = document.createElement('button');
    generateBtn.type = 'button';
    generateBtn.className = 'inline-button';
    generateBtn.textContent = '產生更多例句';
    const exampleArea = document.createElement('div');
    exampleArea.className = 'example-area markdown';
    exampleArea.hidden = true;
    generateBtn.addEventListener('click', () => {
      handleVocabularyExamples(entry, exampleArea, generateBtn).catch((error) => {
        console.error(error);
        alert(error.message || '生成例句時發生錯誤');
      });
    });
    actions.appendChild(generateBtn);
    wrapper.append(actions, exampleArea);
    li.appendChild(wrapper);
    vocabularyList.appendChild(li);
  });
  learningCard.hidden = false;
}

function renderGrammar(items = []) {
  grammarList.innerHTML = '';
  items.forEach((entry) => {
    const li = document.createElement('li');
    const wrapper = document.createElement('div');
    wrapper.className = 'insight-card';
    const title = document.createElement('h4');
    title.textContent = normalizeGrammarTopic(entry.topic || '文法重點') || '文法重點';
    const explanation = document.createElement('p');
    explanation.textContent = entry.explanation || '';
    wrapper.append(title, explanation);
    if (Array.isArray(entry.examples)) {
      entry.examples.forEach((example) => {
        const ex = document.createElement('p');
        ex.innerHTML = `<strong>例句：</strong>${escapeHtml(example.sentence || '')}`;
        wrapper.appendChild(ex);
        if (example.translation) {
          const exZh = document.createElement('p');
          exZh.innerHTML = `<strong>翻譯：</strong>${escapeHtml(example.translation)}`;
          wrapper.appendChild(exZh);
        }
      });
    }
    const actions = document.createElement('div');
    const generateBtn = document.createElement('button');
    generateBtn.type = 'button';
    generateBtn.className = 'inline-button';
    generateBtn.textContent = '更多文法例句';
    const exampleArea = document.createElement('div');
    exampleArea.className = 'example-area markdown';
    exampleArea.hidden = true;
    generateBtn.addEventListener('click', () => {
      handleGrammarExamples(entry, exampleArea, generateBtn).catch((error) => {
        console.error(error);
        alert(error.message || '生成文法例句時發生錯誤');
      });
    });
    actions.appendChild(generateBtn);
    wrapper.append(actions, exampleArea);
    li.appendChild(wrapper);
    grammarList.appendChild(li);
  });
  learningCard.hidden = false;
}

function renderTeaching(teaching = {}) {
  const sections = [];
  if (Array.isArray(teaching.tips) && teaching.tips.length) {
    sections.push('### 學習重點', ...teaching.tips.map((tip) => `- ${tip}`));
  }
  if (Array.isArray(teaching.practiceIdeas) && teaching.practiceIdeas.length) {
    sections.push('### 練習建議', ...teaching.practiceIdeas.map((tip) => `- ${tip}`));
  }
  if (Array.isArray(teaching.relatedPhrases) && teaching.relatedPhrases.length) {
    sections.push('### 延伸片語', ...teaching.relatedPhrases.map((tip) => `- ${tip}`));
  }
  if (!sections.length) {
    sections.push('本段落已無額外建議，可以嘗試提出問題獲得更多練習。');
  }
  renderMarkdownInto(teachingContentEl, sections.join('\n'));
  teachingCard.hidden = false;
}

async function generateLearningPlan(text, translation, progress) {
  const availability = await self.LanguageModel.availability({ temperature: 0.7, topK: 4 });
  if (availability === 'unavailable') {
    throw new Error('Prompt API 在此裝置無法使用');
  }
  const needsDownload = availability !== 'available';
  const options = {
    temperature: 0.7,
    topK: 4,
  };
  if (needsDownload) {
    progress.start('準備教學模型...');
    options.monitor = createMonitor(progress);
  }
  const schema = {
    type: 'object',
    properties: {
      vocabulary: {
        type: 'array',
        minItems: 1,
        maxItems: 6,
        items: {
          type: 'object',
          properties: {
            word: { type: 'string' },
            phonetics: { type: 'string' },
            partOfSpeech: { type: 'string' },
            meaningZh: { type: 'string' },
            explanation: { type: 'string' },
            example: { type: 'string' },
            exampleTranslation: { type: 'string' },
            related: {
              type: 'array',
              maxItems: 5,
              items: { type: 'string' },
            },
          },
          required: ['word', 'meaningZh'],
        },
      },
      grammar: {
        type: 'array',
        maxItems: 4,
        items: {
          type: 'object',
          properties: {
            topic: { type: 'string' },
            explanation: { type: 'string' },
            examples: {
              type: 'array',
              maxItems: 3,
              items: {
                type: 'object',
                properties: {
                  sentence: { type: 'string' },
                  translation: { type: 'string' },
                },
                required: ['sentence'],
              },
            },
          },
          required: ['topic', 'explanation'],
        },
      },
      teaching: {
        type: 'object',
        properties: {
          tips: {
            type: 'array',
            maxItems: 5,
            items: { type: 'string' },
          },
          practiceIdeas: {
            type: 'array',
            maxItems: 5,
            items: { type: 'string' },
          },
          relatedPhrases: {
            type: 'array',
            maxItems: 5,
            items: { type: 'string' },
          },
        },
        required: ['tips'],
      },
    },
    required: ['vocabulary', 'grammar', 'teaching'],
  };

  let session;
  try {
    session = await self.LanguageModel.create(options);
    progress.start('產生教學內容...');
    const response = await session.prompt(
      [
        {
          role: 'system',
          content:
            'You are an experienced ESL tutor for Traditional Chinese speaking learners. ' +
            'Analyze the provided English passage, produce concise Traditional Chinese explanations, ' +
            'and respond using clear, student-friendly language. When you include English words or sentences, keep them in English. ' +
            'Unless the vocabulary item is a proper noun or acronym, present it in lowercase. Grammar topic labels should also remain lowercase unless they are titles.',
        },
        {
          role: 'user',
          content: `英文字段如下：\n"""${text}"""\n\n此段的中文翻譯：\n${translation}\n\n請依照 responseConstraint 中的欄位，輸出 JSON 結果。所有描述性文字請使用繁體中文，例句中的英文保留原文，並提供對應中文翻譯。` ,
        },
      ],
      {
        responseConstraint: schema,
        omitResponseConstraintInput: true,
      },
    );
    return JSON.parse(response);
  } finally {
    progress.stop();
    session?.destroy?.();
  }
}

function setupChat(plan) {
  chatLog.innerHTML = '';
  chatInput.value = '';
  conversation = [];
  resetChatSession();

  const vocabSummary = plan.vocabulary
    .map((v) => `${v.word}${v.partOfSpeech ? ` (${v.partOfSpeech})` : ''}：${v.meaningZh}`)
    .join('\n');
  const grammarSummary = plan.grammar
    .map((g) => `${g.topic}：${g.explanation}`)
    .join('\n');

  chatContext = `原文段落：\n${currentSelection}\n\n中文翻譯：\n${currentTranslation}\n\n重點單字：\n${vocabSummary}\n\n文法重點：\n${grammarSummary}`;

  appendChatMessage('assistant',
    '您好！我已經為您整理了翻譯、重點單字與文法。想進一步練習或提問，都可以直接告訴我喔。');
  chatCard.hidden = false;
}

function appendChatMessage(role, markdown) {
  const bubble = document.createElement('div');
  bubble.className = `chat-message ${role}`;
  const roleLabel = document.createElement('div');
  roleLabel.className = 'role';
  roleLabel.textContent = role === 'user' ? '你' : '助教';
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
  const availability = await self.LanguageModel.availability({ temperature: 0.8, topK: 4 });
  if (availability === 'unavailable') {
    throw new Error('Prompt API 在此裝置無法使用');
  }
  const needsDownload = availability !== 'available';
  const options = {
    temperature: 0.8,
    topK: 4,
    initialPrompts: [
      {
        role: 'system',
        content:
          'You are a patient English tutor who explains vocabulary and grammar in Traditional Chinese while preserving English examples. ' +
          'Always relate answers to the provided passage and encourage active practice.',
      },
      {
        role: 'user',
        content: `以下是學生的學習上下文：\n${chatContext}\n\n請根據學生後續的提問提供教學建議。`,
      },
      {
        role: 'assistant',
        content: '了解，我已準備好協助學生。',
      },
    ],
  };
  if (needsDownload) {
    progress.start('準備對話模型...');
    options.monitor = createMonitor(progress);
  }
  try {
    chatSession = await self.LanguageModel.create(options);
    conversation = [...options.initialPrompts];
    return chatSession;
  } finally {
    progress.stop();
  }
}

async function handleAnalyze(event) {
  event.preventDefault();
  if (!hasUserConsented()) {
    alert('請先閱讀並同意資料使用說明，再進行分析。');
    return;
  }
  if (!navigator.userActivation.isActive) {
    alert('請透過按鈕觸發後再試一次。');
    return;
  }

  resetUI();
  const progress = withProgress(loadingIndicator);
  showCardLoading(selectionCard, selectedTextEl, '正在擷取選取文字...');
  showCardLoading(translationCard, translationTextEl, '翻譯生成中...');
  showCardLoading(learningCard, vocabularyList, '詞彙分析中...');
  grammarList.innerHTML = '<li class="loading-placeholder">文法分析中...</li>';
  learningCard.hidden = false;
  activateLearningTab(activeLearningTab);
  showCardLoading(teachingCard, teachingContentEl, '彙整教學建議中...');

  try {
    analyzeBtn.disabled = true;
    log('嘗試擷取選取內容...');
    const selection = (await fetchSelection()).trim();
    if (!selection) {
      throw new Error('找不到選取的英文內容，請先在頁面上反白一段文字後再試。');
    }
    currentSelection = selection;
    renderSelection(selection);
    log('已取得選取內容。');

    progress.start('檢查語言...');
    const detector = await ensureLanguageDetector(progress);
    const detections = await detector.detect(selection);
    const topDetection = detections?.[0];
    if (!topDetection || topDetection.detectedLanguage !== 'en') {
      throw new Error('偵測到選取內容並非英文，請選擇英文段落後再試。');
    }
    log(`語言偵測：${topDetection.detectedLanguage} (${(topDetection.confidence * 100).toFixed(1)}%)`);

    progress.start('翻譯成中文...');
    const translator = await ensureTranslator(progress);
    currentTranslation = await translator.translate(selection);
    renderTranslation(currentTranslation);
    log('完成翻譯。');

    progress.start('產生教學重點...');
    const plan = await generateLearningPlan(selection, currentTranslation, progress);
    currentPlan = plan;
    renderVocabulary(plan.vocabulary || []);
    renderGrammar(plan.grammar || []);
    renderTeaching(plan.teaching || {});
    log('完成詞彙與文法分析。');

    setupChat(plan);
    log('對話功能已就緒。');
  } catch (error) {
    console.error(error);
    log(`發生錯誤：${error.message}`);
    alert(error.message || '處理過程發生問題，請稍後再試。');
    clearCard(selectionCard, selectedTextEl);
    clearCard(translationCard, translationTextEl);
    learningCard.hidden = true;
    teachingCard.hidden = true;
    chatCard.hidden = true;
  } finally {
    analyzeBtn.disabled = false;
    loadingIndicator.hidden = true;
  }
}

async function handleChatSend(event) {
  event.preventDefault();
  if (!currentPlan) {
    alert('請先擷取並分析一段文字。');
    return;
  }
  const message = chatInput.value.trim();
  if (!message) {
    alert('請輸入想提問的內容。');
    return;
  }
  if (!navigator.userActivation.isActive) {
    alert('請在輸入後再次點擊按鈕。');
    return;
  }

  const progress = withProgress(chatProgress);

  try {
    sendChatBtn.disabled = true;
    progress.start('準備對話中...');
    const session = await ensureChatSession(progress);
    progress.start('助教思考中...');
    const userMessage = { role: 'user', content: message };
    conversation.push(userMessage);
    appendChatMessage('user', message);
    chatInput.value = '';

    const assistantContent = appendChatMessage('assistant', '助教正在思考中...');
    let full = '';
    const stream = session.promptStreaming(conversation);
    for await (const chunk of stream) {
      full += chunk;
      renderMarkdownInto(assistantContent, full);
      chatLog.scrollTop = chatLog.scrollHeight;
    }
    const trimmed = full.trim();
    renderMarkdownInto(assistantContent, trimmed);
    conversation.push({ role: 'assistant', content: trimmed });
  } catch (error) {
    console.error(error);
    log(`對話錯誤：${error.message}`);
    alert(error.message || '對話服務暫時不可用。');
  } finally {
    sendChatBtn.disabled = false;
    progress.stop();
  }
}

function handleChatReset() {
  if (!currentPlan) {
    chatLog.innerHTML = '';
    chatInput.value = '';
    resetChatSession();
    chatCard.hidden = true;
    return;
  }
  resetChatSession();
  setupChat(currentPlan);
}

async function createExampleSession(progress, label) {
  const availability = await self.LanguageModel.availability({ temperature: 0.7, topK: 5 });
  if (availability === 'unavailable') {
    throw new Error('Prompt API 在此裝置無法使用');
  }
  const needsDownload = availability !== 'available';
  const options = {
    temperature: 0.7,
    topK: 5,
  };
  if (needsDownload) {
    progress.start('下載模型...');
    options.monitor = createMonitor(progress);
  }
  try {
    const session = await self.LanguageModel.create(options);
    progress.start(label);
    return { session, stop: () => progress.stop() };
  } catch (error) {
    progress.stop();
    throw error;
  }
}

async function handleVocabularyExamples(entry, outputEl, button) {
  if (!currentSelection) {
    alert('請先擷取要學習的英文段落。');
    return;
  }
  const originalText = button.textContent;
  const progress = withProgress(loadingIndicator);
  button.disabled = true;
  button.textContent = '產生中...';
  outputEl.hidden = false;
  outputEl.innerHTML = '<div class="loading-placeholder">例句生成中...</div>';

  const schema = {
    type: 'object',
    properties: {
      examples: {
        type: 'array',
        minItems: 2,
        maxItems: 3,
        items: {
          type: 'object',
          properties: {
            english: { type: 'string' },
            chinese: { type: 'string' },
            difficulty: { type: 'string' }
          },
          required: ['english', 'chinese', 'difficulty'],
        },
      },
    },
    required: ['examples'],
  };

  try {
    const { session, stop } = await createExampleSession(progress, '產生例句中...');
    try {
      const response = await session.prompt(
        [
          {
            role: 'system',
            content:
              'You are an ESL tutor helping Traditional Chinese speaking students practice vocabulary. ' +
              'Create clear English example sentences and provide Traditional Chinese translations. ' +
              'Wrap the target vocabulary word in the English sentence with <mark></mark>. ' +
              'Provide a difficulty label using 初階、進階 or 中階。',
          },
          {
            role: 'user',
            content:
              `原文段落：${currentSelection}\n\n中文翻譯：${currentTranslation}\n\n目標單字：${entry.word}` +
              (entry.partOfSpeech ? ` (${entry.partOfSpeech})` : '') +
              `\n中文解釋：${entry.meaningZh}\n\n請產生 2-3 個例句。每個例句需包含：\n` +
              `1. 英文句子（CEFR B1-B2，必須包含單字並以 <mark>標記</mark>）\n` +
              `2. 對應的繁體中文翻譯\n3. 難度標記（初階 / 中階 / 進階）。盡量提供不同難度的例句，例如至少一個初階與一個進階。請依照 responseConstraint 回傳 JSON。`,
          },
        ],
        {
          responseConstraint: schema,
          omitResponseConstraintInput: true,
        },
      );
      const data = JSON.parse(response);
      if (!data.examples?.length) {
        throw new Error('模型未產出例句');
      }
      const markdown = data.examples
        .map((ex) => {
          const difficulty = (ex.difficulty || '未標記').trim();
          return `- ${ex.english}\n  **難度：${difficulty}**｜${ex.chinese}`;
        })
        .join('\n');
      renderMarkdownInto(outputEl, markdown);
      outputEl.hidden = false;
    } finally {
      stop();
      session.destroy?.();
    }
  } catch (error) {
    outputEl.innerHTML = '<div class="loading-placeholder">例句生成失敗，請稍後再試。</div>';
    throw error;
  } finally {
    button.disabled = false;
    button.textContent = originalText;
    loadingIndicator.hidden = true;
  }
}

async function handleGrammarExamples(entry, outputEl, button) {
  if (!currentSelection) {
    alert('請先擷取要學習的英文段落。');
    return;
  }
  const originalText = button.textContent;
  const progress = withProgress(loadingIndicator);
  button.disabled = true;
  button.textContent = '產生中...';
  outputEl.hidden = false;
  outputEl.innerHTML = '<div class="loading-placeholder">文法例句生成中...</div>';

  const schema = {
    type: 'object',
    properties: {
      examples: {
        type: 'array',
        minItems: 2,
        maxItems: 3,
        items: {
          type: 'object',
          properties: {
            english: { type: 'string' },
            chinese: { type: 'string' },
            notes: { type: 'string' },
            difficulty: { type: 'string' },
          },
          required: ['english', 'chinese', 'difficulty'],
        },
      },
    },
    required: ['examples'],
  };

  try {
    const { session, stop } = await createExampleSession(progress, '產生文法例句中...');
    try {
      const response = await session.prompt(
        [
          {
            role: 'system',
            content:
              'You are an ESL tutor explaining grammar to Traditional Chinese speaking learners. ' +
              'Create English sentences that highlight the grammar pattern using <mark></mark>, provide Traditional Chinese explanations, and assign a difficulty label (初階/中階/進階).',
          },
          {
            role: 'user',
            content:
              `原文段落：${currentSelection}\n\n中文翻譯：${currentTranslation}\n\n文法主題：${entry.topic || ''}\n` +
              `文法說明：${entry.explanation || ''}\n\n請產生 2-3 個例句。每個例句需包含：\n` +
              `1. 英文句子（以 <mark>標記</mark>文法核心片語）\n` +
              `2. 對應的繁體中文翻譯\n` +
              `3. 若有需要可補充簡短說明（放在 notes）\n` +
              `4. 難度標記（使用 初階 / 中階 / 進階）。\n` +
              `請確保產生的例句涵蓋不同難度，例如包含至少一個初階與一個進階例句。`,
          },
        ],
        {
          responseConstraint: schema,
          omitResponseConstraintInput: true,
        },
      );
      const data = JSON.parse(response);
      if (!data.examples?.length) {
        throw new Error('模型未產出文法例句');
      }
      const markdown = data.examples
        .map((ex) => {
          const difficulty = (ex.difficulty || '未標記').trim();
          const lines = [`- ${ex.english}`, `  **難度：${difficulty}**｜${ex.chinese}`];
          if (ex.notes) lines.push(`  備註：${ex.notes}`);
          return lines.join('\n');
        })
        .join('\n');
      renderMarkdownInto(outputEl, markdown);
      outputEl.hidden = false;
    } finally {
      stop();
      session.destroy?.();
    }
  } catch (error) {
    outputEl.innerHTML = '<div class="loading-placeholder">文法例句生成失敗，請稍後再試。</div>';
    throw error;
  } finally {
    button.disabled = false;
    button.textContent = originalText;
    loadingIndicator.hidden = true;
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

  initConsent();
  initLearningTabs();

  analyzeBtn.addEventListener('click', handleAnalyze);
  sendChatBtn.addEventListener('click', handleChatSend);
  resetChatBtn.addEventListener('click', handleChatReset);
}

main();
