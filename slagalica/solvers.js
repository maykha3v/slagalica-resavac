// Exact solvers: letters, numbers, Skočko. No dependencies; also loads in Node for the tests.
const Solvers = (() => {
  // ---------- Slova: lj, nj and dž are single tiles, encoded as q, w, x ----------
  const CYR = {а:'a',б:'b',в:'v',г:'g',д:'d',ђ:'đ',е:'e',ж:'ž',з:'z',и:'i',ј:'j',к:'k',л:'l',љ:'q',м:'m',н:'n',њ:'w',о:'o',п:'p',р:'r',с:'s',т:'t',ћ:'ć',у:'u',ф:'f',х:'h',ц:'c',ч:'č',џ:'x',ш:'š'};
  const digraphs = s => s.replace(/lj/g, 'q').replace(/nj/g, 'w').replace(/dž/g, 'x');
  // Words where n+j or d+ž are two separate letters
  const SPLIT = /^(injek|injur|konjug|konjunk|konjekt|anjon|tanjug|vanjezi|nadž(?!ak)|podž|predž|odž(?!a[kč]))/;
  function encode(word) {
    const m = SPLIT.exec(word);
    if (!m) return digraphs(word);
    const cut = word.search(/nj|dž/) + 1;
    return digraphs(word.slice(0, cut)) + digraphs(word.slice(cut));
  }
  const show = t => ({ q: 'lj', w: 'nj', x: 'dž' })[t] || t;
  // "a b lj" or "ablj" or Cyrillic -> tiles. A space between n and j keeps them apart.
  function parseTiles(text) {
    const s = text.toLowerCase().replace(/[qwxy]/g, '').replace(/[а-џ]/g, c => CYR[c] || '');
    return [...digraphs(s)].filter(c => /[a-zčćšžđ]/.test(c));
  }
  function parseWords(csv) {
    return csv.trim().split('\n').slice(1).map(l => {
      const [word, kind, freq] = l.trim().split(',');
      return { word, kind, freq: +freq, code: encode(word) };
    });
  }
  function findWords(words, tiles, limit = 40) {
    const have = {};
    for (const t of tiles) have[t] = (have[t] || 0) + 1;
    const fits = code => {
      if (code.length > tiles.length) return false;
      const used = {};
      for (const c of code) if ((used[c] = (used[c] || 0) + 1) > (have[c] || 0)) return false;
      return true;
    };
    const base = w => w.kind < 'a' ? 1 : 0; // dictionary form first
    return words.filter(w => fits(w.code))
      .sort((a, b) => b.code.length - a.code.length || base(b) - base(a) || b.freq - a.freq)
      .slice(0, limit);
  }

  // ---------- Alphabet ----------
  const LAT = Object.fromEntries(Object.entries(CYR).map(([c, l]) => [l, c]));
  const toCyrillic = text => String(text).replace(/[a-zčćšžđ]+/gi, w => {
    const low = w.toLowerCase();
    if (/[qwxy]/.test(low)) return w; // a foreign word: leave it
    const c = [...encode(low)].map(x => LAT[x]).join('');
    return w === low ? c : w === w.toUpperCase() && (w.length > 1) ? c.toUpperCase() : c[0].toUpperCase() + c.slice(1);
  });
  const toLatin = text => String(text).replace(/[а-џ]/gi, ch => {
    const l = show(CYR[ch.toLowerCase()] || ch);
    return ch === ch.toLowerCase() ? l : l[0].toUpperCase() + l.slice(1);
  });

  // ---------- Recognising a game from text boxes [{t, x, y, w, h}] found on the screen ----------
  // Returns null unless the layout is unmistakable, so a wrong guess never replaces a proper reading.
  const rowsOf = boxes => {
    const rows = [];
    for (const b of [...boxes].sort((a, c) => a.y + a.h / 2 - c.y - c.h / 2)) {
      const mid = b.y + b.h / 2, row = rows.find(r => Math.abs(r.mid - mid) < r.h * .6);
      if (row) row.items.push(b); else rows.push({ mid, h: b.h, items: [b] });
    }
    rows.forEach(r => r.items.sort((a, c) => a.x - c.x));
    return rows;
  };
  function readLetters(boxes) {
    const one = [];
    for (const b of boxes) {
      const raw = b.t.trim().replace(/[.,'`]/g, ''), t = raw === '0' ? 'o' : /^[1|l]$/.test(raw) ? 'i' : raw;
      const tile = parseTiles(t);
      if (tile.length === 1 && t.length <= 2) one.push({ ...b, tile: tile[0], real: t === raw });
    }
    const rows = rowsOf(one).filter(r => r.items.length >= 3);
    for (const per of [12, 6, 4, 3]) {
      const n = 12 / per;
      for (let i = 0; i + n <= rows.length; i++) {
        const block = rows.slice(i, i + n), all = block.flatMap(r => r.items), hs = all.map(b => b.h);
        if (block.every(r => r.items.length === per) && Math.max(...hs) < 2 * Math.min(...hs) && all.filter(b => b.real).length >= 8)
          return { igra: 'slova', slova: all.map(b => show(b.tile)) };
      }
    }
    return null;
  }
  function readNumbers(boxes) {
    const num = boxes.filter(b => /^\d{1,3}$/.test(b.t.trim())).map(b => ({ ...b, v: +b.t }));
    const mids = num.filter(b => [10, 15, 20].includes(b.v)), bigs = num.filter(b => [25, 50, 75, 100].includes(b.v));
    const found = [];
    for (const m of mids) for (const v of bigs) {
      if (Math.abs(m.y + m.h / 2 - v.y - v.h / 2) > m.h * .6 || v.x < m.x) continue;
      const near = num.filter(b => b.v >= 1 && b.v <= 9 && b.h > m.h * .6 && b.h < m.h * 1.6);
      const fours = rowsOf(near).filter(r => r.items.length === 4);
      if (fours.length !== 1) continue;
      const four = fours[0].items, rest = num.filter(b => b !== m && b !== v && !four.includes(b) && b.v > 0).sort((a, b) => b.h - a.h);
      const split = rowsOf(num.filter(b => b.t.trim().length === 1 && !four.includes(b))).filter(r => r.items.length === 3);
      let target = null;
      if (split.length === 1) target = +split[0].items.map(b => b.t.trim()).join('');
      else if (rest.length === 1 || (rest.length > 1 && rest[0].h > rest[1].h * 1.15)) target = rest[0].v;
      if (target) found.push({ igra: 'broj', broj: { trazeni: target, ponudjeni: [...four.map(b => b.v), m.v, v.v] } });
    }
    return found.length === 1 ? found[0] : null;
  }
  const readScreen = boxes => readNumbers(boxes) || readLetters(boxes);

  // ---------- Moj broj: every value reachable from every subset, whole positive numbers only ----------
  function solveNumber(target, nums) {
    const n = nums.length, full = (1 << n) - 1, sets = [];
    let best = null;
    const bits = m => { let c = 0; for (; m; m &= m - 1) c++; return c; };
    const consider = (v, op, l, r, size) => {
      const d = Math.abs(v - target);
      if (!best || d < best.d || (d === best.d && size < best.size)) best = { d, size, node: { v, op, l, r } };
    };
    const order = Array.from({ length: full }, (_, i) => i + 1).sort((a, b) => bits(a) - bits(b));
    for (const mask of order) {
      const size = bits(mask);
      if (best && best.d === 0 && size > best.size) break;
      const keep = mask !== full, out = new Map();
      const add = (v, op, l, r) => {
        if (keep && !out.has(v)) out.set(v, { v, op, l, r });
        consider(v, op, l, r, size);
      };
      if (size === 1) add(nums[Math.log2(mask)]);
      for (let a = (mask - 1) & mask; a; a = (a - 1) & mask) {
        const b = mask ^ a;
        if (a < b) break;
        for (const x of sets[a].values()) for (const y of sets[b].values()) {
          const [p, q] = x.v >= y.v ? [x, y] : [y, x];
          add(p.v + q.v, '+', p, q);
          if (p.v !== q.v) add(p.v - q.v, '-', p, q);
          if (q.v !== 1) {
            add(p.v * q.v, '*', p, q);
            if (p.v % q.v === 0) add(p.v / q.v, '/', p, q);
          }
        }
      }
      sets[mask] = out;
    }
    const steps = [];
    const sign = { '+': '+', '-': '−', '*': '×', '/': '÷' }, prec = { '+': 1, '-': 1, '*': 2, '/': 2 };
    const text = (e, parent, right) => {
      if (!e.op) return String(e.v);
      const s = `${text(e.l, e.op, false)} ${sign[e.op]} ${text(e.r, e.op, true)}`;
      steps.push(`${e.l.v} ${sign[e.op]} ${e.r.v} = ${e.v}`);
      const wrap = parent && (prec[e.op] < prec[parent] || (right && prec[e.op] === prec[parent] && !(parent === '+' || (parent === '*' && e.op === '*'))));
      return wrap ? `(${s})` : s;
    };
    return { value: best.node.v, diff: best.d, text: text(best.node), steps };
  }

  // ---------- Skočko: 6 symbols, 4 places; codes are 0..1295 ----------
  const digits = c => [c % 6, (c / 6 | 0) % 6, (c / 36 | 0) % 6, c / 216 | 0];
  const toCode = d => d[0] + 6 * d[1] + 36 * d[2] + 216 * d[3];
  const D = Array.from({ length: 1296 }, (_, c) => digits(c));
  function feedback(a, b) { // exact * 5 + misplaced
    const x = D[a], y = D[b];
    let exact = 0, common = 0;
    for (let i = 0; i < 4; i++) if (x[i] === y[i]) exact++;
    for (let s = 0; s < 6; s++) {
      let m = 0, n = 0;
      for (let i = 0; i < 4; i++) { if (x[i] === s) m++; if (y[i] === s) n++; }
      common += Math.min(m, n);
    }
    return exact * 5 + common - exact;
  }
  const FIRST = toCode([0, 0, 1, 2]);
  function nextGuess(history) { // [{guess:[4], exact, misplaced}]
    let left = D.map((_, c) => c);
    for (const h of history) {
      const g = toCode(h.guess), f = h.exact * 5 + h.misplaced;
      left = left.filter(c => feedback(g, c) === f);
    }
    if (!left.length) return { left: 0 };
    let pick = left[0];
    if (!history.length) pick = FIRST;
    else if (left.length > 2) {
      const possible = new Set(left), count = new Uint16Array(25);
      let top = -1;
      for (let g = 0; g < 1296; g++) {
        count.fill(0);
        for (const c of left) count[feedback(g, c)]++;
        let bits = 0;
        for (const k of count) if (k) bits -= k / left.length * Math.log2(k / left.length);
        if (possible.has(g)) bits += 1e-3 + 1 / left.length;
        if (bits > top) { top = bits; pick = g; }
      }
    }
    return { left: left.length, guess: D[pick], sure: left.length === 1, options: left.slice(0, 12).map(c => D[c]) };
  }
  return { toCyrillic, toLatin, readScreen, parseTiles, parseWords, findWords, show, encode, solveNumber, nextGuess, feedback, toCode, digits };
})();

if (typeof module !== 'undefined') module.exports = Solvers;
