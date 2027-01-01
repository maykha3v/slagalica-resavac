// Clicking the icon (or Alt+S) opens the side panel and reads the page in front.
// Access comes only from that click (activeTab): the extension can't see any page before it.

async function read(tab) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['page.js'] });
    await chrome.storage.session.set({ shot: { at: Date.now(), ...result } });
  } catch {
    await chrome.storage.session.set({ shot: { at: Date.now(), error: true } });
  }
}

chrome.action.onClicked.addListener(tab => {
  chrome.sidePanel.open({ windowId: tab.windowId }); // must come first, while the click still counts
  read(tab);
});
chrome.runtime.onMessage.addListener(m => {
  if (m === 'read') chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => tab && read(tab));
});
