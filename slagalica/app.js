{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const IDS = ['slova', 'broj', 'skocko', 'spojnice', 'kozna', 'korak', 'asocijacije'], WORDY = IDS.slice(3);
const KEYS = 'a b v g d đ e ž z i j k l lj m n nj o p r s t ć u f h c č dž š'.split(' ');
const COLS = ['A', 'B', 'C', 'D'], NUMS = ['cilj', 'n0', 'n1', 'n2', 'n3', 'n4', 'n5'];
const KEY = 'slagalica-resavac-2', MEM = 'slagalica-memorija-1';
const app = $('app'), dlg = $('dlg'), native = window.Native, panel = new URLSearchParams(location.search).has('panel');

// f: everything typed, by field id. hist: Skočko turns. Answers are never stored: they are worked out again from the fields.
let S = { lang: /^(sr|hr|bs|sh|me)/i.test(navigator.language) || native ? 'sr' : 'en', script: 'lat', f: {}, hist: [], guess: null, marks: [0, 0, 0, 0], rows: 8, ok: 0, no: 0 };
let words = null, brain = false, broken = false, sample = null, lit = null, cell = 'cilj', pen = -1, warn = '', sel = '', fixing = false, last = null, seen = null, note = '';
const t = () => TEXT[S.lang];
const val = id => (S.f[id] || '').trim();
const list = (p, n) => Array.from({ length: n }, (_, i) => val(p + i)).filter(Boolean);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const game = () => IDS.includes(location.hash.slice(1)) ? location.hash.slice(1) : null;
const out = s => S.script === 'cyr' ? Solvers.toCyrillic(s) : s;
const cap = s => s && s[0].toUpperCase() + s.slice(1);

// ---------- Pieces ----------
const hint = (text, btn = '') => `<section class="card" role="status"><p>${esc(text)}</p>${btn && `<div class="chips">${btn}</div>`}</section>`;
const hit = (label, big, more = '', long) => `<section class="card hit" role="status"><small>${esc(label)}</small><strong${long ? ' class="long"' : ''}>${esc(big)}</strong>${more}</section>`;
const exampleBtn = () => `<button data-do="example">${t().example}</button>`;
const foot = (...b) => `<div class="foot">${b.map(([d, l, main]) => `<button data-do="${d}"${main ? ' class="main"' : ''}>${esc(l)}</button>`).join('')}</div>`;
const field = (id, ph, cls = '') => `<input class="cell ${cls}" id="${id}" value="${esc(S.f[id])}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next">`;
const sym = i => `<svg viewBox="0 0 40 40"><use href="#s${i}"/></svg>`;

// ---------- Learning: answers the person confirmed or corrected ----------
const memory = () => { try { return JSON.parse(localStorage.getItem(MEM)) || []; } catch { return []; } };
const remember = m => { try { localStorage.setItem(MEM, JSON.stringify(m)); } catch {} };
const column = c => [1, 2, 3, 4].map(i => val(c + i)).filter(Boolean);
const unique = a => { const had = new Set(); return a.filter(x => x && !had.has(Memory.norm(x)) && had.add(Memory.norm(x))); };
// An exact match is the answer; a similar remembered game only adds its answer to the suggestions
const recall = (kind, clues) => Memory.recall(memory(), kind, clues);
const related = (kind, clues) => Memory.similar(memory(), kind, clues, 2).map(m => m.a);

// ---------- Solving the word games. Returns {kind, clues, answer, label, others} or null while there is nothing to solve. ----------
const SOLVE = {
  kozna() {
    const q = val('pitanje'), bad = rejected('kozna', [q]), o = list('o', 4).filter(x => !bad.has(Memory.norm(x)));
    if (q.length < 6) return null;
    const known = recall('kozna', [q]), base = { kind: 'kozna', clues: [q] };
    if (known && (!o.length || o.some(x => Memory.norm(x) === Memory.norm(known)))) return { ...base, answer: o.find(x => Memory.norm(x) === Memory.norm(known)) || known, label: t().knew, others: [] };
    if (o.length === 1 && bad.size) return { ...base, answer: o[0], label: t().answer, others: [], pick: true };
    if (o.length > 1) { const r = Igraj.choose(q, o); return { ...base, answer: r[0].text, label: r[0].p < .45 ? t().maybe : t().answer, others: r.slice(1, 2).map(x => x.text), pick: true }; }
    const r = Igraj.answer(q, 8).map(x => x.text).filter(x => !bad.has(Memory.norm(x))).slice(0, 4);
    return { ...base, answer: r[0], label: t().maybe, others: r.slice(1) };
  },
  korak() {
    const k = list('k', 7);
    if (!k.length) return null;
    const known = recall('korak', k), bad = rejected('korak', k), r = Igraj.guess('korak', k, 12).filter(x => !bad.has(Memory.norm(x.text))).slice(0, 5), all = unique([...r.slice(0, 1).map(x => x.text), ...related('korak', k), ...r.slice(1).map(x => x.text)]);
    return { kind: 'korak', clues: k, answer: known || all[0], label: known ? t().knew : sure(r) ? t().answer : t().maybe, others: known ? [] : all.slice(1, 4) };
  },
  asocijacije() {
    const cols = Object.fromEntries(COLS.map(c => [c, column(c)])), fixed = {};
    for (const c of COLS) { const a = val(c + 'X') || (cols[c].length > 1 && recall('kolona', cols[c])); if (a) fixed[c] = a; }
    if (!COLS.some(c => cols[c].length || fixed[c])) return null;
    const m = memory(), not = { F: Memory.wrong(m, 'konacno', COLS.map(c => fixed[c]).filter(Boolean)) };
    for (const c of COLS) not[c] = Memory.wrong(m, 'kolona', cols[c]);
    const r = Igraj.board(cols, fixed, 5, not), ends = COLS.map(c => fixed[c] || r.columns[c]?.[0] || ''), known = ends.filter(Boolean).length > 1 && recall('konacno', ends.filter(Boolean));
    for (const c of COLS) if (fixed[c]) r.columns[c] = [fixed[c]];
    return { kind: 'konacno', clues: ends, columns: r.columns, answer: known || r.final[0], label: known ? t().knew : t().fin, others: known ? [] : r.final.slice(1, 4) };
  },
  spojnice() {
    const L = list('L', 10), R = list('R', 10), m = memory();
    if (L.length < 2 || R.length < 2) return null;
    const fixed = L.map(l => { const a = Memory.recall(m, 'spojnice', [S.f.tema || '-', l]); return a && R.find(r => Memory.norm(r) === Memory.norm(a)); });
    const restL = L.filter((_, i) => !fixed[i]), restR = R.filter(r => !fixed.includes(r)), got = restL.length && restR.length ? Igraj.match(S.f.tema || '', restL, restR) : [];
    return { kind: 'spojnice', pairs: L.map((l, i) => [l, fixed[i] || got.find(g => g.levo === l)?.desno || '']) };
  },
};
const rejected = (kind, clues) => new Set(Memory.wrong(memory(), kind, clues).map(Memory.norm));
const sure = r => r.length < 2 || r[0].score > 1.12 * r[1].score;

function result() {
  const g = game();
  if (warn) return hint(warn);
  if (broken) return hint(t().loadErr);
  const empty = { kozna: t().kz0, korak: t().ko0, asocijacije: t().as0, spojnice: t().sp0 }[g];
  const typed = FIELDS[g].some(val);
  if (!brain) return hint(typed ? t().loading : empty);
  const r = last = SOLVE[g]();
  if (!r) return hint(empty, typed ? '' : exampleBtn());
  if (r.pairs) return `<section class="card hit" role="status"><dl>${r.pairs.map(([a, b]) => `<dt>${esc(out(a))}</dt><dd>${esc(out(b) || '–')}</dd>`).join('')}</dl><div class="chips">${r.done ? '' : `<button data-do="yes">✓ ${t().yes}</button>`}</div></section>`;
  if (r.columns) for (const c of COLS) { // suggestions appear right inside the board
    const el = $(c + 'X'), a = r.columns[c]?.[0];
    if (el) { el.placeholder = a ? cap(out(a)) : `${t().col} ${c}`; el.classList.toggle('got', !!a && !el.value); }
  }
  if (g === 'kozna') for (let i = 0; i < 4; i++) $('o' + i)?.classList.toggle('win', !!r.pick && val('o' + i) === r.answer);
  const col = g === 'asocijacije' && sel && !val(sel + 'X') && r.columns[sel], answer = col ? col[0] : r.answer, others = col ? col.slice(1, 5) : r.others;
  if (!answer) return hint(g === 'asocijacije' ? t().as0 : t().none);
  const row = fixing ? `<div class="fix"><input id="fix" placeholder="${t().fixP}" aria-label="${t().fixP}" autocomplete="off"><button data-do="teach">${t().teach}</button></div>`
    : `<div class="chips">${others.map(x => `<button data-pick="${esc(x)}">${esc(cap(out(x)))}</button>`).join('')}</div><div class="chips"><button data-do="yes">✓ ${t().yes}</button><button data-do="no">✗ ${t().no}</button><button data-do="fix">${t().fix}</button></div>`;
  return hit(note || (col ? `${t().col} ${sel}` : r.label), cap(out(answer)), row);
}
const refresh = () => { const r = $('res'); if (r) { r.innerHTML = result(); warn = ''; } };
const showing = () => last && (last.columns && sel && !val(sel + 'X') ? last.columns[sel]?.[0] : last.answer);
let later = 0;
const soon = () => { clearTimeout(later); later = setTimeout(refresh, 220); };

// The confirmed answer is remembered, and on a board it is also written in
function confirm(answer, count = true) {
  const r = last, a = Solvers.toLatin(answer); let m = memory();
  if (count) S[Memory.norm(a) === Memory.norm(showing() || a) ? 'ok' : 'no']++;
  fixing = false; note = '';
  if (r.pairs) { for (const [l, d] of r.pairs) if (d) m = Memory.learn(m, 'spojnice', [S.f.tema || '-', l], Solvers.toLatin(d)); }
  else if (r.columns && sel && !val(sel + 'X')) { m = Memory.learn(m, 'kolona', column(sel), a); S.f[sel + 'X'] = a; $(sel + 'X').value = out(a); sel = ''; }
  else m = Memory.learn(m, r.kind, r.clues.filter(Boolean), a);
  remember(m); save(); refresh();
  if (r.pairs) app.querySelector('.card .chips').textContent = t().learned;
}

// The answer on show was wrong: never offer it again for these clues, and move on to the next one
function deny(answer, count = true) {
  const r = last, c = r.columns && sel && !val(sel + 'X');
  if (count) S.no++;
  remember(Memory.reject(memory(), c ? 'kolona' : r.kind, c ? column(sel) : r.clues.filter(Boolean), Solvers.toLatin(answer)));
  note = ''; save(); refresh();
}
// ---------- Seeing how the game ended ----------
let echo = '', fresh = '';
// The phone or the web page sends the screen again while a round is being played. Anything must look the same twice before it counts.
window.onWatch = (boxes, lines) => {
  if (!seen) return;
  const end = brain && WORDY.includes(seen.game.igra) && Screen.outcome(seen, lines), e = end ? JSON.stringify([end.right, end.wrong, end.columns, end.final]) : '';
  if (e && e === echo && e !== seen.done) { seen.done = e; settle(end); }
  echo = e;
  const r = Solvers.readScreen(boxes) || Screen.read(lines), f = r ? what(r) : '';
  // any three lines can look like Korak po korak, so that one is followed only from itself
  if (f && f === fresh && f !== what(seen.game) && (r.igra !== 'korak' || seen.game.igra === 'korak')) { const done = seen.done; onScreen(boxes, lines); if (e) seen.done = done; }
  fresh = f;
};
const what = r => JSON.stringify(r, (k, v) => k === 'ton' ? undefined : v);
function settle(end) {
  const g = seen.game.igra, d = seen.game[g], same = (a, b) => Memory.norm(a) === Memory.norm(b), ours = game() === g && last ? last.answer : null; let m = memory(), told = '';
  const count = (mine, right) => { if (mine && right) S[same(mine, right) ? 'ok' : 'no']++; };
  if (g === 'asocijacije') {
    const col = c => end.board.filter(p => p.polje[0] === c).map(p => p.tekst), all = {};
    for (const c of COLS) { const a = end.columns[c]; if (a) { count(val(c + 'X') || last?.columns?.[c]?.[0], a); m = Memory.learn(m, 'kolona', col(c), a); S.f[c + 'X'] = told = a; } all[c] = a || val(c + 'X'); }
    if (end.final) { count(ours, end.final); m = Memory.learn(m, 'konacno', COLS.map(c => all[c]).filter(Boolean), end.final); told = end.final; }
  } else {
    const clues = g === 'kozna' ? [d.pitanje] : d.koraci;
    for (const w of end.wrong || []) m = Memory.reject(m, g, clues, w);
    if (end.right) { count(ours, end.right); m = Memory.learn(m, g, clues, Solvers.toLatin(end.right)); told = end.right; }
    else if (end.wrong.some(w => same(w, ours))) S.no++;
  }
  remember(m); note = told ? `✓ ${t().learned}` : ''; save();
  if (game() === g) draw();
  if (told) native?.note?.(`${t().learned}: ${cap(out(told))}`);
}

// ---------- Home ----------
const ICON = {
  slova: '<path d="M4 19 9.5 5h1L16 19M6 14h8M19 19v-6"/>', broj: '<path d="M4 8h7M7.5 4.5v7M14 8h6M5 15l5 5M10 15l-5 5M14 16h6M14 20h6"/>', skocko: '<path d="M12 20C6 15.500 4 12.500 4 9.500A4 4 0 0 1 12 8a4 4 0 0 1 8 1.500c0 3-2 6-8 10.500z"/>',
  spojnice: '<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6c6 0 4 12 10 12M7 18c6 0 4-12 10-12"/>', kozna: '<path d="M8 9a4 4 0 1 1 5.500 3.700C12.300 13.300 12 14 12 15.500M12 19.500v.1"/>',
  korak: '<path d="M4 20v-4h5v-4h5V8h5V4"/>', asocijacije: '<path d="M4 5h6M14 5h6M4 19h6M14 19h6M6 12h12M7 8v1M17 8v1M7 15v1M17 15v1"/>',
};
function home() {
  const on = native?.bubbleOn?.();
  const main = native?.readPage ? ['page', t().pageBtn, t().pageP] : native ? ['bubble', on ? t().bubOff : t().bubOn, t().bubP] : sample ? ['photo', t().picBtn, t().picP] : null;
  app.innerHTML = (warn ? hint(warn) : '') + (main ? `<section class="start"><p class="soft">${main[2]}</p><button class="main" data-do="${main[0]}">${main[1]}</button>${native && !native.readPage ? `<button data-do="photo">${t().picAlt}</button>` : ''}</section>` : '') +
    `<nav class="games">${IDS.map(g => `<a href="#${g}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[g]}</svg><span><b>${t().names[g]}</b><small>${t().does[g]}</small></span></a>`).join('')}</nav>`;
  warn = '';
}

// ---------- Boards ----------
const tiles = () => Solvers.parseTiles(S.f.slova || '').slice(0, 12);
const DRAW = {
  slova() {
    const T = tiles(), left = 12 - T.length, r = words && T.length > 1 ? Solvers.findWords(words, T, 30) : [], use = lit && r.includes(lit) ? lit : r[0], on = new Set();
    if (use && !left) for (const c of use.code) on.add(T.findIndex((x, i) => x === c && !on.has(i)));
    const show = c => out(Solvers.show(c));
    return (use ? hit(left ? t().slovaLeft(left) : `${t().len(use.code.length)}, ${t().kinds[use.kind]}`, out(use.word)) : hint(broken ? t().loadErr : !words && T.length ? t().loading : left ? t().slovaLeft(left) : t().noWord, T.length ? '' : exampleBtn())) +
      `<div class="letters">${Array.from({ length: 12 }, (_, i) => T[i] ? `<div class="tile${on.has(i) ? ' lit' : ''}">${show(T[i])}</div>` : `<div class="tile none${i === T.length ? ' next' : ''}"></div>`).join('')}</div>` +
      (left ? `<div class="keys">${KEYS.map(k => `<button data-k="${k}">${out(k)}</button>`).join('')}</div>` : '') + foot(['back1', '⌫'], ['clear', t().clear]) +
      (!left && r.length > 1 ? `<div class="list">${r.slice(0, 15).map((w, i) => `<button data-w="${i}"><i>${w.code.length}</i>${out(w.word)}<span>${t().kinds[w.kind]}</span></button>`).join('')}</div>` : '');
  },
  broj() {
    const miss = NUMS.find(k => !val(k)), ask = { cilj: t().brojT, n4: t().brojM, n5: t().brojV }[cell] || t().brojN;
    let top = hint(ask, NUMS.every(k => !val(k)) ? exampleBtn() : ''), steps = '';
    if (!miss) {
      const r = Solvers.solveNumber(+val('cilj'), NUMS.slice(1).map(k => +val(k)));
      top = hit(r.diff ? t().brojNear(r.diff) : t().brojOk, `${r.text} = ${r.value}`, '', true);
      if (r.steps.length > 1) steps = `<div class="list">${r.steps.map((s, i) => `<div><i>${i + 1}</i>${s}</div>`).join('')}</div>`;
    }
    const pad = cell === 'n4' ? [10, 15, 20] : cell === 'n5' ? [25, 50, 75, 100] : cell === 'cilj' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] : [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const box = (k, cls = '') => `<button class="${cls}${cell === k ? ' sel' : ''}" data-n="${k}" aria-label="${k === 'cilj' ? t().target : t().num + ' ' + (+k[1] + 1)}: ${val(k) || '?'}">${val(k)}</button>`;
    return top + `<div class="nums">${box('cilj', 't')}${NUMS.slice(1, 5).map(k => box(k)).join('')}${box('n4', 'm')}${box('n5', 'm')}</div>` +
      (miss || cell !== 'x' ? `<div class="keys num">${pad.map(d => `<button data-d="${d}">${d}</button>`).join('')}</div>` : '') +
      foot(['back1', '⌫'], ['clear', t().clear], ...(cell === 'cilj' && val('cilj') ? [['numNext', t().next, 1]] : [])) + steps;
  },
  skocko() {
    const n = Solvers.nextGuess(S.hist), won = S.hist.some(h => h.exact === 4), play = !won && n.left;
    if (play && !S.guess) S.guess = [...n.guess];
    const row = (g, dots, now) => `<div class="try${now ? ' now' : ''}">${[0, 1, 2, 3].map(i => `<${now ? `button data-i="${i}" aria-label="${t().slot} ${i + 1}: ${t().syms[g[i]]}"` : 'span'} class="sl${now && pen === i ? ' sel' : ''}">${sym(g[i])}</${now ? 'button' : 'span'}>`).join('')}<span></span>${[0, 1, 2, 3].map(i => { const c = ['', ' y', ' r'][dots[i]]; return now ? `<button class="dot${c}" data-m="${i}" aria-label="${t().mark} ${i + 1}: ${['–', t().yellow, t().red][dots[i]]}"></button>` : `<span class="dot${c}"></span>`; }).join('')}</div>`;
    const dotsOf = h => [...Array(h.exact).fill(2), ...Array(h.misplaced).fill(1), 0, 0, 0, 0].slice(0, 4);
    return (won ? hit(t().answer, t().skWon(S.hist.length), '', true) : !n.left ? hint(t().skBad) : hit(t().skPlay(S.hist.length + 1), n.sure ? t().skSure : t().skDo, '', true)) +
      S.hist.map(h => row(h.guess, dotsOf(h))).join('') + (play ? row(S.guess, S.marks, true) : '') + (play && pen >= 0 ? `<div class="pal">${[0, 1, 2, 3, 4, 5].map(i => `<button data-s="${i}" aria-label="${t().syms[i]}">${sym(i)}</button>`).join('')}</div>` : '') +
      `<div class="key"><span><span class="dot r"></span>${t().red}</span><span><span class="dot y"></span>${t().yellow}</span>${play ? `<span>${t().skLeft(n.left)}</span>` : ''}</div>` +
      foot(...(S.hist.length ? [['undo', t().undo], ['clear', t().fresh]] : []), ...(play ? [['skGo', t().next, 1]] : []));
  },
  spojnice: () => `<div class="stack">${field('tema', t().tema)}</div><div class="two gap">${Array.from({ length: S.rows }, (_, i) => field('L' + i, `${t().left} ${i + 1}`) + field('R' + i, `${t().right} ${i + 1}`)).join('')}</div>` + foot(['clear', t().clear], ...(S.rows < 10 ? [['more', t().more]] : [])),
  kozna: () => `<textarea class="cell" id="pitanje" placeholder="${t().q}" aria-label="${t().q}" rows="3">${esc(S.f.pitanje)}</textarea><div class="two gap">${[0, 1, 2, 3].map(i => field('o' + i, `${t().opt} ${i + 1}`)).join('')}</div>` + foot(['clear', t().clear]),
  korak: () => `<div class="stack">${[0, 1, 2, 3, 4, 5, 6].map(i => field('k' + i, `${t().step} ${i + 1}`)).join('')}</div>` + foot(['clear', t().clear]),
  asocijacije() {
    const half = (a, b, rows) => rows.map(i => [a, b].map(c => i === 'X' ? field(c + 'X', `${t().col} ${c}`, 'sol') : field(c + i, c + i)).join('')).join('');
    return `<div class="two">${half('A', 'B', [1, 2, 3, 4, 'X'])}</div><div class="two gap">${half('C', 'D', [1, 2, 3, 4, 'X'])}</div>` + foot(['clear', t().clear]);
  },
};
const FIELDS = {
  slova: ['slova'], broj: NUMS, skocko: [],
  spojnice: ['tema', ...Array.from({ length: 10 }, (_, i) => ['L' + i, 'R' + i]).flat()],
  kozna: ['pitanje', 'o0', 'o1', 'o2', 'o3'], korak: [0, 1, 2, 3, 4, 5, 6].map(i => 'k' + i),
  asocijacije: COLS.flatMap(c => [1, 2, 3, 4, 'X'].map(i => c + i)),
};
const EXAMPLE = {
  slova: { slova: 'm e š a nj e v o d a i k' },
  broj: { cilj: '742', n0: '3', n1: '7', n2: '8', n3: '2', n4: '15', n5: '50' },
  spojnice: { tema: 'Pisci i njihova dela', L0: 'Ivo Andrić', L1: 'Meša Selimović', L2: 'Miloš Crnjanski', L3: 'Bora Stanković', R0: 'Seobe', R1: 'Nečista krv', R2: 'Na Drini ćuprija', R3: 'Derviš i smrt' },
  kozna: { pitanje: 'Ko je napisao roman Seobe?', o0: 'Ivo Andrić', o1: 'Miloš Crnjanski', o2: 'Danilo Kiš', o3: 'Meša Selimović' },
  korak: { k0: 'Voleo je golubove', k1: 'Rođen je u Smiljanu', k2: 'Radio je kod Edisona' },
  asocijacije: { A1: 'so', A2: 'talas', A3: 'sidro', A4: 'obala', B1: 'krila', B2: 'pilot', B3: 'pista', B4: 'karta', C1: 'šator', C2: 'vatra', C3: 'priroda', C4: 'vreća', D1: 'pečat', D2: 'granica', D3: 'fotografija', D4: 'viza' },
};

function draw() {
  const g = game();
  document.documentElement.lang = S.lang === 'en' ? 'en' : 'sr-Latn';
  $('title').textContent = g ? t().names[g] : t().app;
  $('back').hidden = $('help').hidden = !g;
  $('shot').hidden = !g || panel || !(native || sample);
  for (const [id, k] of [['back', 'back'], ['help', 'help'], ['gear', 'settings'], ['shot', 'picAlt']]) { $(id).title = t()[k]; $(id).setAttribute('aria-label', t()[k]); }
  if (!g) home();
  else if (WORDY.includes(g)) { wake(); app.innerHTML = `<div id="res"></div>` + DRAW[g](); refresh(); }
  else { app.innerHTML = (warn ? hint(warn) : '') + DRAW[g](); warn = ''; }
  save();
}
const open = g => { if (game() === g) draw(); else location.hash = g || 'home'; };
const fail = m => { warn = m; draw(); scrollTo(0, 0); };

// ---------- Reading a game off the screen ----------
// boxes: single words or letters, lines: whole lines of text, each with its place. Both come from the phone or the web page.
window.onScreen = (boxes, lines) => {
  let r = Solvers.readScreen(boxes) || Screen.read(lines || []);
  if (!r || !fill(r)) return fail(t().unknown);
  seen = { game: r, lines: lines || [] }; note = ''; open(r.igra); scrollTo(0, 0);
};
window.pageError = () => fail(t().pageErr);
window.refresh = () => { if (!game()) draw(); };
function fill(r) {
  const g = r.igra, d = r[g], put = (p, a, n) => (a || []).slice(0, n).forEach((v, i) => { S.f[p + i] = String(v); });
  if (!IDS.includes(g) || !d) return false;
  const old = { f: S.f, hist: S.hist }; let ok = true;
  S.f = { ...S.f };
  for (const k of FIELDS[g]) delete S.f[k];
  sel = ''; fixing = false;
  if (g === 'slova') { S.f.slova = d.map(x => Solvers.toLatin(String(x))).join(' '); lit = null; ok = tiles().length > 3; }
  else if (g === 'broj') { S.f.cilj = String(d.trazeni); put('n', d.ponudjeni, 6); cell = 'x'; ok = d.ponudjeni?.length === 6 && d.ponudjeni.every(n => n > 0) && d.trazeni > 0; if (!ok) cell = 'cilj'; }
  else if (g === 'skocko') { S.hist = d.map(x => ({ guess: (x.simboli || []).map(s => SYM.indexOf(s)), exact: x.na_mestu, misplaced: x.nije_na_mestu })).filter(h => h.guess.length === 4 && h.guess.every(i => i >= 0) && h.exact >= 0 && h.misplaced >= 0 && h.exact + h.misplaced <= 4); resetTurn(); }
  else {
    if (g === 'spojnice') { S.f.tema = d.tema || ''; put('L', d.levo, 10); put('R', d.desno, 10); S.rows = Math.min(10, Math.max(8, d.levo?.length || 0)); }
    if (g === 'kozna') { S.f.pitanje = d.pitanje || ''; put('o', d.ponudjeni, 4); }
    if (g === 'korak') put('k', d.koraci, 7);
    if (g === 'asocijacije') for (const p of d.polja || []) if (FIELDS[g].includes(p.polje) && !p.typed) S.f[p.polje] = String(p.tekst);
    ok = FIELDS[g].some(val);
  }
  if (!ok) Object.assign(S, old);
  return ok;
}
// On claude.ai a browser page can't read pictures by itself, so there Claude copies the text out of one. Solving stays here.
const SYM = ['skocko', 'tref', 'pik', 'herc', 'karo', 'zvezda'];
const PICTURE = `Na slici je ekran sa jednom igrom iz kviza Slagalica. Odredi koja je igra i prepiši šta se vidi. Ne rešavaj i ne izmišljaj. Odgovori samo JSON-om, sa poljem "igra" i objektom te igre:
{"igra":"slova","slova":["m","e","nj"]} svih 12 slova redom, Lj, Nj i Dž su jedno slovo
{"igra":"broj","broj":{"trazeni":742,"ponudjeni":[3,7,8,2,15,50]}}
{"igra":"skocko","skocko":[{"simboli":["skocko","tref","pik","herc"],"na_mestu":1,"nije_na_mestu":2}]} samo odigrani redovi; simboli su skocko, tref, pik, herc, karo, zvezda; crveno je na mestu, žuto nije
{"igra":"spojnice","spojnice":{"tema":"","levo":[""],"desno":[""]}}
{"igra":"kozna","kozna":{"pitanje":"","ponudjeni":[""]}}
{"igra":"korak","korak":{"koraci":[""]}}
{"igra":"asocijacije","asocijacije":{"polja":[{"polje":"A1","tekst":""}]}} samo otvorena polja; kolone A, B, V, G piši kao A, B, C, D; pogođeno rešenje kolone je polje AX, BX, CX ili DX
{"igra":"nepoznato"}`;
async function readPicture(file) {
  if (native) { const b = await toJpeg(file).catch(() => null); return b ? native.readImage(b) : fail(t().picErr); }
  if (!sample) return;
  fail(t().reading);
  try { const r = await sample.json(PICTURE, { images: [file], modelTier: 'default' }); if (!fill(r)) return fail(t().unknown); open(r.igra); } catch { fail(t().picErr); }
}
async function toJpeg(file) {
  const b = await createImageBitmap(file), k = Math.min(1, 2400 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = b.width * k; c.height = b.height * k;
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .92).split(',')[1];
}

// ---------- Dialogs ----------
function helpBox() {
  const g = game();
  dlg.innerHTML = `<h2>${t().names[g]}</h2><ol>${t().how[g].map(x => `<li>${x}</li>`).join('')}</ol><button class="main" data-close>${t().close}</button>`;
  dlg.showModal();
}
function settings() {
  // Buttons, not a <select>: the phone's floating panel can't open the system's drop-down list
  const pick = (name, label, cur, all) => `<fieldset class="pick"><legend>${label}</legend>${all.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}"${v === cur ? ' checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>`;
  const a = (u, l) => `<a href="${u}">${l}</a>`, n = memory().length;
  dlg.innerHTML = `<h2>${t().settings}</h2>${pick('lang', t().lang, S.lang, [['sr', 'Srpski'], ['en', 'English']])}${pick('script', t().script, S.script, [['lat', t().lat], ['cyr', t().cyr]])}<p class="soft">${t().about}</p>
    <p class="soft">${t().src} ${a('https://sr.wikipedia.org', 'Vikipedija')}, ${a('http://hdl.handle.net/11356/1233', 'srLex 1.3')} (Nikola Ljubešić, CLARIN.SI), ${a('https://fasttext.cc/docs/en/crawl-vectors.html', 'fastText')}, ${a('https://data.statmt.org/cc-100/', 'CC-100')}. ${a('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA')}.</p>
    ${S.ok + S.no ? `<p>${t().score(S.ok, S.no)}</p>` : ''}${n ? `<button data-forget style="width:100%;margin-bottom:8px">${t().forget(n)}</button>` : ''}<button class="main" data-save>${t().save}</button>`;
  dlg.showModal();
}
dlg.onclick = e => {
  if (e.target === dlg || e.target.closest('[data-close]')) return dlg.close();
  if (e.target.closest('[data-forget]')) { remember([]); S.ok = S.no = 0; dlg.close(); return draw(); }
  if (!e.target.closest('[data-save]')) return;
  S.lang = dlg.querySelector('[name=lang]:checked').value; S.script = dlg.querySelector('[name=script]:checked').value;
  dlg.close(); draw();
};

// ---------- Actions ----------
const resetTurn = () => { S.guess = null; S.marks = [0, 0, 0, 0]; pen = -1; };
const put = (k, v) => { S.f[k] = v; draw(); };
const nextEmpty = () => NUMS.find(k => !val(k)) || 'x';
const DO = {
  example() { Object.assign(S.f, EXAMPLE[game()]); cell = 'x'; draw(); },
  clear() {
    const g = game();
    for (const k of FIELDS[g]) delete S.f[k];
    lit = null; sel = ''; fixing = false; note = ''; seen = null; cell = 'cilj';
    if (g === 'skocko') { S.hist = []; resetTurn(); }
    if (g === 'spojnice') S.rows = 8;
    draw(); scrollTo(0, 0);
  },
  back1() {
    if (game() === 'slova') { lit = null; return put('slova', tiles().slice(0, -1).map(Solvers.show).join(' ')); }
    if (cell === 'x') cell = 'n5';
    else if (!val(cell) && cell !== 'cilj') cell = cell === 'n0' ? 'cilj' : 'n' + (cell[1] - 1);
    put(cell, cell === 'cilj' ? val(cell).slice(0, -1) : '');
  },
  numNext() { cell = nextEmpty(); draw(); },
  skGo() { const c = v => S.marks.filter(m => m === v).length; S.hist.push({ guess: S.guess, exact: c(2), misplaced: c(1) }); resetTurn(); draw(); },
  undo() { const h = S.hist.pop(); resetTurn(); if (h) { S.guess = h.guess; S.marks = [...Array(h.exact).fill(2), ...Array(h.misplaced).fill(1), 0, 0, 0, 0].slice(0, 4); } draw(); },
  more() { S.rows++; draw(); },
  yes() { confirm(last.pairs ? '' : showing()); },
  no() { deny(showing()); },
  fix() { fixing = true; refresh(); $('fix').focus(); },
  teach() { const v = $('fix').value.trim(); if (v) confirm(v); else { fixing = false; refresh(); } },
  page() { native.readPage(); },
  photo() { $('file').click(); },
  bubble() { if (native.bubbleOn()) native.stopBubble(); else native.startBubble(); },
};
app.onclick = e => {
  const b = e.target.closest('button'), d = b?.dataset;
  if (!b) return;
  if (d.do) return DO[d.do]();
  if (d.pick) return confirm(d.pick);
  if (d.k) { lit = null; return put('slova', [...tiles().map(Solvers.show), d.k].join(' ')); }
  if (d.w) { lit = Solvers.findWords(words, tiles(), 30)[d.w]; draw(); return scrollTo({ top: 0, behavior: 'smooth' }); }
  if (d.n) { cell = d.n; return draw(); }
  if (d.d) {
    if (cell === 'x') return;
    if (cell === 'cilj') {
      const v = val('cilj').length >= 3 ? d.d : val('cilj') + d.d;
      if (+v < 1) return;
      S.f.cilj = v;
      if (v.length === 3) cell = nextEmpty();
      return draw();
    }
    S.f[cell] = d.d; cell = nextEmpty(); return draw();
  }
  if (d.i) { pen = pen === +d.i ? -1 : +d.i; return draw(); }
  if (d.s) { S.guess[pen] = +d.s; pen = pen < 3 ? pen + 1 : -1; return draw(); }
  if (d.m) { S.marks[d.m] = [2, 0, 1][S.marks[d.m]]; return draw(); }
};
app.oninput = e => {
  const id = e.target.id;
  if (!id || id === 'fix') return;
  S.f[id] = e.target.value; fixing = false; note = ''; save(); soon();
};
app.addEventListener('focusin', e => { // a column's answer field shows that column's suggestions on top
  if (game() !== 'asocijacije' || !e.target.matches('.cell')) return;
  const c = /^[A-D]X$/.test(e.target.id) ? e.target.id[0] : '';
  if (c !== sel) { sel = c; fixing = false; refresh(); }
});
app.onkeydown = e => {
  if (e.key !== 'Enter' || e.target.tagName === 'BUTTON') return;
  e.preventDefault();
  if (e.target.id === 'fix') return DO.teach();
  const all = [...app.querySelectorAll('input.cell,textarea.cell')], n = all[all.indexOf(e.target) + 1];
  if (n) n.focus(); else e.target.blur();
};
app.addEventListener('paste', e => { // a pasted list fills the fields below it
  const rows = e.clipboardData?.getData('text').split(/\r?\n/).map(s => s.trim()).filter(Boolean) || [], m = /^([LRko])(\d)$/.exec(e.target.id);
  if (!m || rows.length < 2) return;
  e.preventDefault();
  rows.slice(0, 10).forEach((v, i) => { if (FIELDS[game()].includes(m[1] + (+m[2] + i))) S.f[m[1] + (+m[2] + i)] = v; });
  if (game() === 'spojnice') S.rows = Math.min(10, Math.max(S.rows, +m[2] + rows.length));
  draw();
});
addEventListener('paste', e => {
  const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
  if (f && (native || sample)) { e.preventDefault(); readPicture(f); }
});
addEventListener('keydown', e => { // real keyboard in the two tap-only games
  if (dlg.open || e.ctrlKey || e.metaKey || e.altKey || !['slova', 'broj'].includes(game())) return;
  if (e.key === 'Backspace') { e.preventDefault(); return DO.back1(); }
  if (game() === 'slova' && e.key.length === 1) { const c = Solvers.parseTiles(e.key); if (c.length && tiles().length < 12) { lit = null; put('slova', [...tiles().map(Solvers.show), ...c.map(Solvers.show)].join(' ')); } }
  if (game() === 'broj' && /\d/.test(e.key)) [...app.querySelectorAll('[data-d]')].find(b => b.dataset.d === e.key)?.click();
});
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) readPicture(f); };
$('back').onclick = () => { location.hash = 'home'; };
$('help').onclick = helpBox; $('gear').onclick = settings; $('shot').onclick = () => native?.readPage ? native.readPage() : DO.photo();
document.addEventListener('click', e => { const a = e.target.closest('a[href^="http"]'); if (a && native) { e.preventDefault(); native.openLink(a.href); } });
addEventListener('hashchange', () => { lit = null; pen = -1; sel = ''; fixing = false; cell = nextEmpty(); if (seen?.game.igra !== game()) note = ''; draw(); scrollTo(0, 0); });

// ---------- Start ----------
const get = (f, how) => fetch(f).then(r => { if (!r.ok) throw Error(f); return r[how](); });
// The brain is large, so it is loaded the first time a word game needs it
let waking = false;
function wake() {
  if (waking) return;
  waking = true;
  // On claude.ai one file can't be that large, so there it comes in two pieces
  get('mozak.bin', 'arrayBuffer').catch(() => Promise.all(['mozak-1.bin', 'mozak-2.bin'].map(f => get(f, 'blob'))).then(p => new Blob(p).arrayBuffer())).then(b => { brain = Mozak.load(b); refresh(); }).catch(e => { console.error(e); broken = true; draw(); });
}
function start(d) {
  let old = null;
  try { old = JSON.parse(localStorage.getItem(KEY)); } catch {}
  const from = d?.f ? d : old?.f ? old : null;
  if (from) for (const k in S) if (from[k] !== undefined) S[k] = from[k];
  cell = nextEmpty(); draw();
}
window.claude?.hot?.snapshot(() => S);
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
get('words.csv', 'text').then(x => { words = Solvers.parseWords(x); if (game() === 'slova') draw(); }).catch(() => { broken = true; draw(); });
if (panel) wake();
(async () => { try { sample = await window.claude?.use('sample') ?? null; } catch {} if (sample && !native) { if (game()) $('shot').hidden = panel; else draw(); } })();
}
