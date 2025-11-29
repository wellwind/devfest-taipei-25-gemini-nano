chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel
    .setOptions({ path: 'sidepanel.html', enabled: true })
    .catch(console.error);
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
});

chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } catch (error) {
    console.error('無法開啟側邊欄', error);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'GET_SELECTION') {
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (!tab?.id) throw new Error('找不到作用中分頁');
        const [{ result }] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            const selection = window.getSelection()?.toString().trim();
            if (selection) return selection;
            const activeElement = document.activeElement;
            if (activeElement &&
              (activeElement.tagName === 'TEXTAREA' ||
                (activeElement.tagName === 'INPUT' && /text|search|textarea|url|email/.test(activeElement.type)))) {
              const { selectionStart, selectionEnd, value } = activeElement;
              if (typeof selectionStart === 'number' && typeof selectionEnd === 'number' && selectionStart !== selectionEnd) {
                return value.substring(selectionStart, selectionEnd).trim();
              }
              return value?.trim() || '';
            }
            return '';
          },
        });
        sendResponse({ ok: true, content: result || '' });
      } catch (error) {
        console.error(error);
        sendResponse({ ok: false, message: error.message });
      }
    })();
    return true;
  }
  return false;
});
