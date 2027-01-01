// Gives the shared page the same few functions the Android app gives it.
window.Native = {
  readPage: () => chrome.runtime.sendMessage('read'),
  openLink: url => chrome.tabs.create({ url }),
};
addEventListener('load', () => {
  let last = 0, watching = 0;
  const show = shot => {
    if (!shot || shot.at <= last || Date.now() - shot.at > 15000) return;
    last = shot.at;
    chrome.storage.session.remove('shot'); // used once and not kept
    if (shot.error) window.pageError(); else { watching = shot.id; window.onScreen(shot.boxes, shot.lines); }
  };
  chrome.runtime.onMessage.addListener((m, from, answer) => { // the page that was read has changed
    if (!m?.lines || m.id !== watching) return;
    answer(true); window.onWatch(m.boxes, m.lines);
  });
  chrome.storage.session.onChanged.addListener(c => show(c.shot?.newValue));
  chrome.storage.session.get('shot').then(s => show(s.shot));
});
