// Runs inside the page after a click on the icon. Hands over its text, then again whenever it changes, until the panel is closed.
(() => {
  // boxes: every very short piece (letters, numbers). lines: every button, card or paragraph as a whole.
  function pageText() {
    const boxes = [], lines = [], had = new Set();
    const on = r => r.width && r.height && r.bottom > -innerHeight && r.right > 0 && r.top < 2 * innerHeight && r.left < innerWidth; // a board may reach a little past the edge of a small window
    const add = (to, t, r, more) => { if (t && on(r) && to.length < 3000) to.push({ t, x: r.left, y: r.top, w: r.width, h: r.height, ...more }); };
    const visible = el => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const around = node => { const r = document.createRange(); r.selectNodeContents(node); return r.getBoundingClientRect(); };
    const size = el => parseFloat(getComputedStyle(el).fontSize) * 1.25;
    // The colour behind a piece of text, and whether the page itself calls it right or wrong: that is how a finished round is noticed
    const look = el => {
      const out = { lh: size(el) };
      for (let e = el, i = 0; e && e !== document.body && i < 4; e = e.parentElement, i++) {
        const name = typeof e.className === 'string' ? e.className : '', m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec(getComputedStyle(e).backgroundColor);
        if (!out.k && i < 3) out.k = /(^|[-_ ])(incorrect|wrong|netacan|netacno|netacna|pogresno|pogresan)([-_ ]|$)/i.test(name) ? 'no' : /(^|[-_ ])(correct|tacan|tacno|tacna)([-_ ]|$)/i.test(name) ? 'ok' : undefined;
        if (!out.c && m && +(m[4] ?? 1) > .5) out.c = m.slice(1, 4).map(x => (+x).toString(16).padStart(2, '0')).join('');
      }
      return out;
    };
    const scan = root => {
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      for (let n = walk.currentNode; n; n = walk.nextNode()) {
        if (n.nodeType === 1) {
          if (n.shadowRoot) scan(n.shadowRoot);
          if (n.matches('input:not([type=password]):not([type=hidden]),textarea') && visible(n)) {
            const t = n.value.trim(), r = n.getBoundingClientRect();
            if (t.length < 4) add(boxes, t, r);
            if (t.length < 250) add(lines, t || n.placeholder, r, { ...look(n), ...(t ? { typed: 1 } : {}) });
          }
          continue;
        }
        const t = n.data.trim(), p = n.parentElement;
        if (!t || !p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|OPTION)$/.test(p.tagName) || !visible(p)) continue;
        if (t.length < 4) add(boxes, t, around(n));
        let el = p; while (el.parentElement && getComputedStyle(el).display === 'inline') el = el.parentElement;
        if (had.has(el)) continue;
        had.add(el);
        const whole = el.innerText?.replace(/\s+/g, ' ').trim() || t;
        if (whole.length < 250) add(lines, whole, around(el), look(el));
      }
    };
    scan(document.body);
    return { boxes, lines };
  }
  globalThis.slagalicaStop?.();
  const id = Date.now(), watch = new MutationObserver(() => { left = 3; });
  let left = 0, silent = 0;
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'disabled'] });
  const timer = setInterval(async () => {
    if (left-- <= 0 || document.hidden) return;
    const open = await chrome.runtime.sendMessage({ id, ...pageText() }).catch(() => null);
    if (open) silent = 0; else if (++silent > 3) stop(); // nobody is listening any more
  }, 800);
  const stop = globalThis.slagalicaStop = () => { clearInterval(timer); watch.disconnect(); };
  return { id, ...pageText() };
})();
