// How the brain plays each word game: clues in, one concrete answer (and runners-up) out.
const Igraj = (() => {
  const M = typeof Mozak !== 'undefined' ? Mozak : require('./mozak.js');
  // Tuned by tools/train/4_tezine.js
  const weights = {
    kolona: { z: 16, b: .7, c: 4, a: .461, r: .194, p: .742, v: 1.296, soft: .481, fame: .384, usual: .064, phrase: .015, many: .232, lead: .1 },
    korak: { z: 11.528, b: .037, c: .114, a: .703, r: .139, p: .767, v: .033, soft: .745, fame: .027, usual: .004, phrase: .153, many: .178, lead: 2.317 },
    kozna: { fact: 2, ab: .041, ba: .001, p: .044, v: .001, art: .382, own: .554, other: .001, tight: .852, sharp: 3.5 },
    spojnice: { z: 6, b: .3, ab: 1, ba: .5, p: .8, v: 2, sharp: 1 },
  };
  const guess = (kind, clues, n = 5, w = weights[kind], not = []) => M.guess(clues, { n, w, not });
  const softmax = (s, k) => { const m = Math.max(...s), e = s.map(x => Math.exp((x - m) * k)), t = e.reduce((a, b) => a + b, 0); return e.map(x => x / t); };

  // Articles that fit the question, and how much each one talks about an option
  function evidence(q, options, top = 40) {
    const B = M.data(), s = new Map(), terms = M.content(q);
    for (const i of terms) M.row(B.art, i, B.hiA, (t, x) => s.set(t, (s.get(t) || 0) + x));
    const best = [...s].sort((a, b) => b[1] - a[1]).slice(0, top), max = best[0]?.[1] || 1;
    return options.map(o => { const ids = M.content(o).filter(i => !terms.includes(i)); let e = 0; for (const [t, x] of best) { let h = 0; for (const i of ids) h += Math.min(8, M.get(B.about, t, i, B.hiA)); e += (x / max) ** 4 * h / Math.sqrt(ids.length || 1); } return e; });
  }
  // Opening sentences that answer the question: the option's own article, or any article that names the option
  let where = null;
  function told(q, options) {
    const B = M.data(), L = B.lead, terms = M.content(q);
    if (!where) { // word -> articles whose opening names it
      const s = new Uint32Array(B.lemmas.length + 1); for (const i of L.id) s[i + 1]++; for (let i = 1; i < s.length; i++) s[i] += s[i - 1];
      const at = s.slice(), id = new Uint32Array(L.id.length); for (let t = 0; t + 1 < L.start.length; t++) for (let k = L.start[t]; k < L.start[t + 1]; k++) id[at[L.id[k]]++] = t;
      where = { s, id };
    }
    return options.map(o => {
      const t = B.title.get(M.key(o)), ids = M.content(o), own = t === undefined ? 0 : M.covers(t, terms.filter(i => !ids.includes(i)));
      let other = 0, tight = 0;
      if (t !== undefined) { // the matching words stand close together: "najveći kontinent", not each in its own sentence
        const at = []; for (let k = L.start[t]; k < L.start[t + 1]; k++) if (terms.includes(L.id[k]) && !ids.includes(L.id[k])) at.push(k);
        if (at.length) tight = own * at.length / (at[at.length - 1] - at[0] + 1);
      }
      if (ids.length) { const r = ids.reduce((a, b) => where.s[a + 1] - where.s[a] < where.s[b + 1] - where.s[b] ? a : b); for (let k = where.s[r]; k < where.s[r + 1]; k++) { const a = where.id[k]; if (a !== t && M.covers(a, ids) > .99) other = Math.max(other, M.covers(a, terms.filter(i => !ids.includes(i)))); } }
      return { own, other, tight };
    });
  }
  const isNot = q => /(?<!\p{L})(nije|nisu|ne (?!zna|zove)\p{L}+|nema)(?!\p{L})/iu.test(Solvers.toLatin(q));
  function parts(q, options) {
    q = Solvers.toLatin(q).replace(/(^|\s)mora(?=\s*[?.!]*$)/i, '$1more'); // the sea, not "must"
    const e = evidence(q, options), L = told(q, options);
    const terms = M.content(q); return options.map((o, i) => ({ ...M.fit(o, q), z: 0, b: 0, fact: M.knows(terms, o, q), art: Math.log1p(e[i]), own: L[i].own ** 2, other: L[i].other ** 2, tight: L[i].tight }));
  }
  const sum = (w, f) => { let s = 0; for (const k in f) s += (w[k] || 0) * f[k]; return s; };
  function choose(q, options, w = weights.kozna) {
    const s = parts(q, options).map(f => sum(w, f)), p = softmax(isNot(q) ? s.map(x => -x) : s, w.sharp);
    return options.map((text, i) => ({ text, p: p[i] })).sort((a, b) => b.p - a.p);
  }
  // Open question: the subject whose article fits best
  const answer = (q, n = 5) => guess('korak', [q], n);

  // Best one-to-one pairing (Hungarian method), after removing what is common to a whole row or column
  function match(theme, left, right, w = weights.spojnice) {
    const n = Math.max(left.length, right.length), s = left.map(l => right.map(r => { const f = M.fit(l, r); return w.ab * f.ab + w.ba * f.ba + w.p * f.p + w.v * f.v + w.b * f.b + w.z * f.z; }));
    const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), rm = s.map(avg), cm = right.map((_, j) => avg(s.map(r => r[j])));
    const c = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => i < left.length && j < right.length ? -(s[i][j] - .5 * rm[i] - .5 * cm[j]) : 0));
    const u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), p = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const min = Array(n + 1).fill(Infinity), used = Array(n + 1).fill(false);
      do { used[j0] = true; const i0 = p[j0]; let d = Infinity, j1 = 0; for (let j = 1; j <= n; j++) if (!used[j]) { const x = c[i0 - 1][j - 1] - u[i0] - v[j]; if (x < min[j]) { min[j] = x; way[j] = j0; } if (min[j] < d) { d = min[j]; j1 = j; } } for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else min[j] -= d; j0 = j1; } while (p[j0]);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const to = {}; for (let j = 1; j <= n; j++) to[p[j] - 1] = j - 1;
    return left.map((l, i) => ({ levo: l, desno: right[to[i]], sure: right[to[i]] !== undefined && s[i][to[i]] > 1.15 * Math.max(.5, ...s[i].filter((_, j) => j !== to[i])) })).filter(x => x.desno !== undefined);
  }

  // Asocijacije: columns first, then the final answer, then the columns again with the final answer in mind
  function board(columns, solved = {}, n = 5, not = {}) { // columns: {A: [clues]...}, solved: {A: 'known answer'}
    const pick = {}, list = {};
    for (const c of 'ABCD') { if (solved[c]) { pick[c] = solved[c]; continue; } if (columns[c]?.length) { list[c] = guess('kolona', columns[c], 12, undefined, not[c]); pick[c] = list[c][0]?.text; } }
    const keys = Object.keys(pick).filter(c => pick[c]); let final = [];
    if (keys.length > 1 || (keys.length && solved[keys[0]])) {
      final = guess('kolona', keys.map(c => pick[c]), 8, weights.kolona, [...Object.values(columns).flat(), ...(not.F || [])]);
      // try the best column candidates against each possible final answer
      let best = null;
      for (const f of final) {
        let sum = 0; const use = {};
        for (const c of keys) { if (solved[c]) { const x = M.fit(solved[c], f.text); sum += Math.sqrt(x.p + 4 * x.v); continue; } let top = null; for (const x of list[c]) { const y = M.fit(x.text, f.text), s = x.score / list[c][0].score * 3 + .5 * Math.sqrt(y.p + 4 * Math.max(0, y.v)); if (!top || s > top[0]) top = [s, x.text]; } if (top) { sum += top[0]; use[c] = top[1]; } }
        sum += f.score / final[0].score * 2; if (!best || sum > best.sum) best = { sum, use, f };
      }
      if (best) { final = [best.f, ...final.filter(x => x !== best.f)]; for (const c in best.use) pick[c] = best.use[c]; }
    }
    return { columns: Object.fromEntries(Object.keys(list).map(c => [c, [pick[c], ...list[c].map(x => x.text).filter(t => t !== pick[c])].filter(Boolean).slice(0, n)])), final: final.map(x => x.text).slice(0, n) };
  }
  return { guess, choose, parts, answer, match, board, weights };
})();
if (typeof module !== 'undefined') module.exports = Igraj;
