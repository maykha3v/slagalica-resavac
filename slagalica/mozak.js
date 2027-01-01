// The solver's own "brain". It learned from Serbian Wikipedia which words belong together and which describe a subject,
// and answers on the device: no internet, no account, no key. Data is in mozak.bin, made by tools/train.
const Mozak = (() => {
  const norm = s => Solvers.toLatin(String(s || '')).toLowerCase();
  const bare = s => norm(s).replace(/đ/g, 'dj').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const split = s => norm(s).match(/[\p{L}]+|\d+/gu) || [];
  const clean = s => s.replace(/ \([^)]*\)$/, '');
  let B = null;
  const RARE = typeof process !== 'undefined' && process.env?.RARE ? +process.env.RARE : .25;

  function load(buffer) {
    const text = (a, n) => new TextDecoder().decode(new Uint8Array(buffer, a, n)), n = new DataView(buffer).getUint32(8, true);
    if (text(0, 6) !== 'MOZAK1') throw Error('mozak.bin');
    const h = JSON.parse(text(12, n)), at = {}; let p = 12 + n;
    for (const [k, len] of h.parts) { at[k] = [p, len]; p += len; }
    const bytes = k => new Uint8Array(buffer, ...at[k]), str = k => text(...at[k]);
    // rows of (index gaps, weights) -> flat arrays
    const unpack = name => {
      const c = bytes(name + 'N'), wide = h.wide[name + 'N'], rows = c.length / wide, start = new Uint32Array(rows + 1), gaps = bytes(name + 'I'), w = bytes(name + 'W'), id = new Uint32Array(w.length);
      for (let i = 0; i < rows; i++) { let n = 0; for (let b = 0; b < wide; b++) n += c[i * wide + b] * 256 ** b; start[i + 1] = start[i] + n; }
      for (let r = 0, q = 0, k = 0; r < rows; r++) for (let last = 0; k < start[r + 1]; k++) { let v = 0, s = 0, x; do { x = gaps[q++]; v |= (x & 127) << s; s += 7; } while (x & 128); id[k] = last += v; }
      return { start, id, w };
    };
    const lemmas = str('lemmas').split('\n'), titles = str('titles').split('\n');
    B = { ...h, lemmas, titles, forms: str('forms'), idf: bytes('idf'), fame: bytes('fame'), freq: bytes('freq'), noun: bytes('noun').slice(), vec: new Int8Array(buffer, ...at.vec), art: unpack('art'), near: unpack('near'), next: unpack('next') };
    B.stop = new Set(str('stop').split(' '));
    B.lemma = new Map(lemmas.map((w, i) => [w, i]));
    // the other way round: which words describe each article
    const t = titles.length, s = new Uint32Array(t + 1), { start, id, w } = B.art;
    for (const a of id) s[a + 1]++;
    for (let i = 0; i < t; i++) s[i + 1] += s[i];
    const pos = s.slice(), id2 = new Uint32Array(id.length), w2 = new Uint8Array(id.length);
    for (let r = 0; r < lemmas.length; r++) for (let k = start[r]; k < start[r + 1]; k++) { const q = pos[id[k]]++; id2[q] = r; w2[q] = w[k]; }
    B.about = { start: s, id: id2, w: w2 };
    // opening sentences, as word ids
    const ln = bytes('leadN'), li = bytes('leadI'), ls = new Uint32Array(t + 1); for (let i = 0; i < t; i++) ls[i + 1] = ls[i] + ln[i];
    const lid = new Uint32Array(ls[t]); for (let k = 0, q = 0; k < lid.length; k++) { let v = 0, sh = 0, x; do { x = li[q++]; v |= (x & 127) << sh; sh += 7; } while (x & 128); lid[k] = v; }
    B.lead = { start: ls, id: lid };
    B.title = new Map(); B.named = new Int32Array(B.words).fill(-1);
    const kn = bytes('keyN'), ki = bytes('keyI'), one = () => { let v = 0, sh = 0, x; do { x = ki[kp++]; v |= (x & 127) << sh; sh += 7; } while (x & 128); return v; }; let kp = 0;
    titles.forEach((x, i) => { const num = Array.from({ length: kn[i] }, one), k = num.every(v => v) ? num.map(v => v - 1).join(' ') : split(clean(x)).map((w, n) => num[n] ? num[n] - 1 : w).join(' '), o = B.title.get(k); if (o === undefined || B.fame[i] + (clean(x) === x ? 40 : 0) > B.fame[o] + (clean(titles[o]) === titles[o] ? 40 : 0)) B.title.set(k, i); });
    for (let i = 0; i < B.words; i++) B.named[i] = B.title.get(String(i)) ?? -1;
    seen.clear(); for (const l of str('reci').split('\n')) { const [w, i] = l.split('\t'); seen.set(w, i === '-' ? -1 : parseInt(i, 36)); }
    // The knowledge base: everyday answers with their usual clues
    B.known = new Map(); const listed = new Map();
    for (const l of str('znanje').split('\n')) {
      const [a, c] = l.split(': '), k = key(a), one = /^\d+$/.test(k) && +k < B.words ? +k : -1, t = B.title.get(k), j = one >= 0 ? one : t === undefined ? -1 : B.words + t;
      if (j < 0) continue;
      if (one >= 0) B.noun[one] = 1;
      for (const clue of c.split(',').map(x => x.trim()).filter(Boolean)) for (const q of new Set([key(clue), ...content(clue).map(String)])) { const s = q === key(clue) ? 1 : .5, m = B.known.get(q) || B.known.set(q, new Map()).get(q); m.set(j, Math.max(m.get(j) || 0, s)); }
      const own = B.known.get('=' + k) || B.known.set('=' + k, new Map()).get('=' + k);
      const all = listed.get(j) || listed.set(j, new Set()).get(j);
      for (const clue of c.split(',')) { const q = key(clue), i = /^\d+$/.test(q) ? +q : -1; if (i >= 0 && i < B.words) { own.set(i, .5); all.add(i); } }
    }
    B.listed = [...listed].map(([j, s]) => [j, Uint32Array.from(s)]);
    // a clue that fits hundreds of answers says little about any of them
    for (const [q, m] of B.known) if (q[0] !== '=' && m.size > 1) { const f = 1 / (1 + RARE * Math.log(m.size)); for (const [j, s] of m) m.set(j, s * f); }
    // Plain facts for the quiz, "what: answer" or "what:: thing=answer; thing=answer"
    B.facts = [];
    for (const l of str('fakti').split('\n')) {
      const many = l.indexOf(':: '), cut = l.indexOf(': ');
      if (many > 0) { const head = l.slice(0, many); for (const x of l.slice(many + 3).split('; ')) { const i = x.indexOf('='); if (i > 0) B.facts.push(fact(head, x.slice(0, i), x.slice(i + 1))); } } else B.facts.push(fact('', l.slice(0, cut), l.slice(cut + 2)));
    }
    B.factAt = new Map(); // answer or thing -> its facts
    for (const f of B.facts) for (const k of new Set([f.key, f.thing, surname(f.raw), ...names(f.raw)])) { if (k) (B.factAt.get(k) || B.factAt.set(k, []).get(k)).push(f); }
    B.nouns = Uint32Array.from({ length: B.words }, (_, i) => i).filter(i => B.noun[i]);
    return true;
  }
  // ---------- Facts ----------
  const plain = s => key(norm(s).replace(/^(u|na|od|iz|kod|za|do|o|sa?)\s+(?=\S{2})/, '').replace(/[.?!]+$/, ''));
  const fact = (head, thing, answer) => ({ head: content(head), on: content(thing), key: plain(answer), thing: head ? plain(thing) : '', says: content(answer), raw: answer });
  // First names get spelled in many ways (Ferdinand, Fernando), so people are also found by surname
  const surname = s => /^\p{Lu}\p{Ll}+( \p{Lu}\p{Ll}+)+$/u.test(s.trim()) ? '~' + key(s.trim().split(' ').pop()) + s.trim()[0].toLowerCase() : '';
  // and by either name alone: "Aleksandar" for Aleksandar Obrenović
  const names = s => /^\p{Lu}\p{Ll}+( \p{Lu}\p{Ll}+)+$/u.test(s.trim()) ? s.trim().split(' ').map(w => '^' + key(w)) : [];
  // How surely the facts give this option as the answer, 0 to 1. Works both ways: "glavni grad Kanade" and "Otava je glavni grad ... države".
  function knows(terms, option, text = '') {
    let best = 0; const k = plain(option), s = surname(Solvers.toLatin(option)), part1 = /^\p{Lu}\p{Ll}+$/u.test(Solvers.toLatin(option).trim()) ? '^' + k : '', list = [...(part1 && B.factAt.get(part1) || []).filter(f => f.key !== k), ...(B.factAt.get(k) || []), ...(s && B.factAt.get(s) || []).filter(f => f.key !== k)], q = new Set(terms), sum = a => a.reduce((s, i) => s + weight(i), 0), mine = content(option), all = sum(terms.filter(i => !mine.includes(i))) || 1;
    for (const f of list) {
      const named = f.key === k || (part1 && names(f.raw).includes(part1)) || (s && surname(f.raw) === s);
      const spelled = !named && !f.says.length && f.head.some(i => q.has(i)) && ` ${text.replace(/[?.,!"„“”]/g, ' ')} `.includes(` ${f.raw} `); if (spelled) { best = Math.max(best, .9); continue; } // a chemical symbol such as Na
      const on = named ? f.on : f.says; if (!on.length && !f.head.length) continue;
      const got = on.filter(i => q.has(i)), part = sum(on) ? sum(got) / sum(on) : 0; if (part < .5) continue;
      const head = f.head.filter(i => q.has(i)), h = f.head.length ? Math.max(...f.head.map(weight)) : 0, kind = f.head.length ? Math.min(1, sum(head) / h) : 1;
      if (f.head.length && !head.length && (part < .99 || on.length < 2)) continue;
      best = Math.max(best, part * part * (.4 + .6 * kind) * Math.min(1, (sum(got) + sum(head)) / all / .6));
    }
    return best;
  }
  // ---------- From text to base forms ----------
  const seen = new Map();
  function lemma(word) {
    if (seen.has(word)) return seen.get(word);
    const find = (list, w) => { const i = list.indexOf('\n' + w + '\t'); return i < 0 ? -1 : parseInt(list.slice(i + w.length + 2, list.indexOf('\n', i + 1)), 36); };
    if (B.stop.has(word) || (word.length < 2 && !/\d/.test(word))) { seen.set(word, -1); return -1; }
    let r = B.lemma.get(word) ?? -1;
    if (r < 0) r = find(B.forms, word);
    if (r < 0) { // typed or read without č ć š ž đ
      if (!B.bareForms) { B.bareForms = bare(B.forms); B.bareLemma = new Map(); B.lemmas.forEach((w, i) => { const k = bare(w); if (!B.bareLemma.has(k)) B.bareLemma.set(k, i); }); }
      r = B.bareLemma.get(bare(word)) ?? -1;
      if (r < 0) r = find(B.bareForms, bare(word));
    }
    seen.set(word, r);
    return r;
  }
  const ids = s => split(s).map(lemma);
  const key = s => split(s).map(w => { const i = lemma(w); return i < 0 ? w : i; }).join(' ');
  const weight = i => B.idf[i] / 20;
  const content = s => { const all = ids(s).filter(i => i >= 0), good = all.filter(i => B.idf[i] > 0); return [...new Set(good)]; };
  const row = (m, i, hi, f) => { for (let k = m.start[i]; k < m.start[i + 1]; k++) f(m.id[k], m.w[k] / 255 * hi); };
  const get = (m, i, j, hi) => { let a = m.start[i], b = m.start[i + 1]; while (a < b) { const c = (a + b) >> 1; if (m.id[c] < j) a = c + 1; else b = c; } return a < m.start[i + 1] && m.id[a] === j ? m.w[a] / 255 * hi : 0; };
  const cos = (i, j) => { if (i >= B.words || j >= B.words) return 0; const d = B.dim; let s = 0; for (let k = 0; k < d; k++) s += B.vec[i * d + k] * B.vec[j * d + k]; return s / 90000; };

  // What share of these words the article's opening sentences contain, rare words counting more
  function covers(t, terms) {
    let have = 0, all = 0; const a = B.lead.start[t], b = B.lead.start[t + 1];
    for (const i of terms) { const x = weight(i); all += x; for (let k = a; k < b; k++) if (B.lead.id[k] === i) { have += x; break; } }
    return all ? have / all : 0;
  }
  // ---------- Which subject do these clues point to? ----------
  // Every clue gives each candidate some points; "soft" below 1 rewards candidates that fit many clues over one strong match.
  const points = (w, a, r, p, v, z = 0, b = 0, c = 0) => w.a * a + w.r * r + w.p * p + w.v * v + w.z * z + w.b * b + w.c * c;
  // prior: known subjects and everyday words are likelier answers
  const prior = (w, known, usual, isWord) => w.fame * known + (isWord ? w.usual * usual : -w.phrase);
  // "slepo", "debelo", "mrtvo": taken for adverbs, but as a clue they describe a noun (slepo crevo). Their feminine form gives the adjective.
  const clueWords = clue => { const c = content(clue), w = split(clue); if (w.length !== 1 || !/[oe]$/.test(w[0])) return c; const i = lemma(w[0].slice(0, -1) + 'a'); return i >= 0 && B.idf[i] > 0 && !c.includes(i) && (!c.length || !B.noun[c[0]]) ? [...c, i] : c; };
  function guess(clues, { n = 5, w, not = [], trace } = {}) {
    const T = B.titles.length, N = B.words, D = B.dim, V = B.vec, total = new Float32Array(N + T), hits = new Uint8Array(N + T), steps = [];
    const taken = new Set([...clues, ...not].map(key)), inClue = new Set(clues.flatMap(content));
    for (const clue of clues) {
      const terms = clueWords(clue); if (!terms.length && !B.known.has(key(clue))) continue;
      const fa = new Float32Array(N + T), fr = new Float32Array(N), fp = new Float32Array(N), fv = new Float32Array(N), mean = new Float32Array(D), fz = new Float32Array(N + T), fb = new Float32Array(N), fc = new Float32Array(N + T), sum = terms.reduce((s, i) => s + weight(i), 0) || 1; let near = false;
      for (const i of terms) {
        const share = weight(i) / sum * Math.sqrt(terms.length);
        row(B.art, i, B.hiA, (t, x) => { fa[N + t] += share * x; });
        if (i >= N) continue;
        row(B.near, i, B.hiN, (j, x) => { fp[j] += share * x; });
        for (let k = 0; k < D; k++) mean[k] += share * V[i * D + k];
        near = true;
      }
      if (near) { // words with a similar meaning
        let len = 0; for (const x of mean) len += x * x; len = Math.sqrt(len) * 300 || 1;
        const like = new Float32Array(N);
        for (let j = 0, q = 0; j < N; j++) { let s = 0; for (let k = 0; k < D; k++) s += mean[k] * V[q++]; like[j] = s / len; }
        for (const j of B.nouns) if (like[j] > .15) fv[j] = like[j] - .15;
        // an answer whose usual clues include something close to this one
        for (const [j, list] of B.listed) { let one = 0, two = 0; for (const i of list) { const s = like[i]; if (s > one) { two = one; one = s; } else if (s > two) two = s; } const s = (one + two) / 2 - .35; if (s > 0) fc[j] = s; }
      }
      const end = terms[terms.length - 1]; if (end < N) row(B.next, end, B.hiF, (j, x) => { fb[j] = x; }); // the clue and the answer make a phrase
      const own = B.title.get(key(clue)); // the clue is itself a subject: what is its article about?
      if (own !== undefined) row(B.about, own, B.hiA, (j, x) => { if (j < N) fr[j] = x; });
      const q = key(clue), learned = (k, f) => { for (const [j, s] of B.known.get(k) || []) fz[j] = Math.max(fz[j], s * f); };
      learned(q, 1); learned('=' + q, 1); if (terms.length === 1 && String(terms[0]) !== q) learned(String(terms[0]), 1); if (terms.length > 1) for (const i of terms) learned(String(i), 1 / terms.length);
      for (let j = 0; j < N; j++) { const t = B.named[j]; if (t >= 0) { fa[j] = fa[N + t]; fa[N + t] = 0; } }
      for (const j of B.nouns) { const x = points(w, fa[j], fr[j], fp[j], fv[j], fz[j], fb[j], fc[j]); if (x > 0) { total[j] += x ** w.soft; hits[j]++; } }
      for (let j = N; j < N + T; j++) if (fa[j] || fz[j] || fc[j]) { total[j] += (w.a * fa[j] + w.z * fz[j] + w.c * fc[j]) ** w.soft; hits[j]++; }
      if (trace) steps.push([fa, fr, fp, fv, fz, fb, fc]);
    }
    const title = j => j < N ? B.named[j] : j - N, best = [], size = trace ? 1500 : 60, base = (j, s) => s * (1 + w.many * (hits[j] - 1) / clues.length) + prior(w, title(j) >= 0 ? B.fame[title(j)] / 32 : 0, B.freq[j] / 10, j < N);
    let low = -Infinity;
    for (let j = 0; j < N + T; j++) {
      if (!total[j]) continue;
      const s = base(j, total[j]);
      if (s > low) { best.push([s, j]); if (best.length > 2 * size) { best.sort((a, b) => b[0] - a[0]); best.length = size; low = best[size - 1][0]; } }
    }
    best.sort((a, b) => b[0] - a[0]); best.length = Math.min(best.length, size);
    const lead = t => t < 0 ? 0 : clues.reduce((s, c) => s + covers(t, content(c)), 0);
    if (!trace) { for (const b of best) b[0] += w.lead * lead(title(b[1])); best.sort((a, b) => b[0] - a[0]); }
    const out = [], had = new Set();
    for (const [s, j] of best) {
      const t = title(j), name = t >= 0 && clean(B.titles[t]), text = name && (j >= N || norm(name) === B.lemmas[j]) ? name : B.lemmas[j], k = key(text);
      if (taken.has(k) || had.has(k) || (j < N && inClue.has(j))) continue;
      const c = content(text); if (c.length && c.every(i => inClue.has(i))) continue;
      had.add(k); out.push({ text, score: s });
      if (trace) Object.assign(out[out.length - 1], { f: steps.map(x => x.map(a => a[j] || 0)), known: t >= 0 ? B.fame[t] / 32 : 0, usual: B.freq[j] / 10 || 0, isWord: j < N, lead: lead(t) });
      if (out.length >= (trace ? size : n)) break;
    }
    return out;
  }
  // The same sum as in guess, from recorded evidence; used only for tuning
  const rescore = (w, c, clues) => { let s = 0, h = 0; for (const f of c.f) { const x = points(w, ...f); if (x > 0) { s += x ** w.soft; h++; } } return s * (1 + w.many * (h - 1) / clues) + prior(w, c.known, c.usual, c.isWord) + w.lead * c.lead; };

  // ---------- How well do two phrases fit? ----------
  function fit(a, b) {
    const both = new Set(content(a)), x = content(a), y = content(b).filter(i => !both.has(i) || x.length === 1), ta = B.title.get(key(a)), tb = B.title.get(key(b)), f = { ab: 0, ba: 0, p: 0, v: 0 };
    const over = (t, list) => { let s = 0; for (const i of list) s += Math.min(8, get(B.about, t, i, B.hiA)); return s / Math.sqrt(list.length || 1); };
    if (ta !== undefined) f.ab = over(ta, y);
    if (tb !== undefined) f.ba = over(tb, x);
    f.b = y.length && x.length && x[x.length - 1] < B.words ? get(B.next, x[x.length - 1], y[0], B.hiF) : 0; f.z = Math.max(knows(x, b), knows(y, a));
    for (const i of x) for (const j of y) { if (i < B.words && j < B.words) f.p += get(B.near, i, j, B.hiN); f.v = Math.max(f.v, i === j ? 1 : cos(i, j)); }
    f.p /= Math.sqrt(x.length * y.length || 1);
    return f;
  }
  return { load, knows, guess, fit, covers, content, key, lemma, get, row, ready: () => !!B, data: () => B, rescore };
})();
if (typeof module !== 'undefined') module.exports = Mozak;
