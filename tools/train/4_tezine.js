// Tunes and honestly measures the brain: node 4_tezine.js mozak.bin [tune]
// Every second practice game is used for tuning; the others are never tuned on and give the reported score.
const fs = require('fs'), path = require('path');
global.Solvers = require('../../slagalica/solvers.js');
const M = require('../../slagalica/mozak.js'), P = require('../../slagalica/igraj.js');
const b = fs.readFileSync(process.argv[2]); M.load(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const all = { A: [], K: [], Z: [], S: [] };
for (const l of fs.readFileSync(path.join(__dirname, process.env.SKUP || 'vezbe.txt'), 'utf8').split(/\r?\n/)) {
  const m = /^([AKZS]) (.+) > (.+)$/.exec(l); if (!m) continue;
  const [, g, q, a] = m;
  all[g].push(g === 'A' ? { clues: q.split(', '), answer: a } : g === 'K' ? { clues: q.split('; '), answer: a } : g === 'Z' ? { q, options: a.split(' | '), answer: a.split(' | ')[0] } : { q, pairs: a.split('; ').map(p => p.split(' = ')) });
}
const same = (a, b) => M.key(a) === M.key(b), loose = (a, b) => same(a, b) || (M.content(b).length === 1 && /^\p{Lu}\S*( [\p{Lu}\d]\S*)+$/u.test(a) && M.content(a).slice(-1)[0] === M.content(b)[0]) || (M.content(b).length > 1 && M.content(a).length > 0 && M.content(b).slice(-1)[0] === M.content(a).slice(-1)[0]);
const mix = (o, s) => o.map((x, i) => [((i + 1) * 7919 + s * 31) % 1009, x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
function score(g, items, w, show) {
  let top1 = 0, top5 = 0, soft = 0, n = 0;
  for (const it of items) {
    if (g === 'A' || g === 'K') {
      const r = P.guess(g === 'A' ? 'kolona' : 'korak', it.clues, 10, w).map(x => x.text), i = r.findIndex(x => loose(x, it.answer));
      n++; if (i === 0) top1++; if (i >= 0 && i < 5) top5++; if (i >= 0) soft += 1 / (i + 1);
      if (show) console.log(i === 0 ? ' ok ' : i > 0 ? ` #${i + 1} ` : ' -- ', it.clues.join(', ').slice(0, 90), '=>', r.slice(0, 4).join(' | '), i ? `[${it.answer}]` : '');
    } else if (g === 'Z') {
      const o = mix(it.options, it.q.length), r = P.choose(it.q, o, w); n++; const ok = r[0].text === it.answer; if (ok) top1++;
      const me = r.find(x => x.text === it.answer); soft += me.p; if (show) console.log(ok ? ' ok ' : ' -- ', it.q, '=>', r.map(x => x.text + ' ' + x.p.toFixed(2)).join(' | '));
    } else {
      const R = mix(it.pairs.map(p => p[1]), it.q.length), r = P.match(it.q, it.pairs.map(p => p[0]), R, w);
      for (const [l, a] of it.pairs) { n++; if (r.find(x => x.levo === l)?.desno === a) { top1++; soft++; } else if (show) console.log(' -- ', l, '=>', r.find(x => x.levo === l)?.desno, `[${a}]`); }
    }
  }
  return { top1, top5, n, soft: soft / n };
}
const only = process.env.IGRA || 'AKZS'; // IGRA=A runs one game, so the four can run side by side
const half = (a, k) => a.filter((_, i) => i % 2 === k);
if (process.argv[3] === 'tune') {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [g, name] of [['A', 'kolona'], ['K', 'korak'], ['Z', 'kozna'], ['S', 'spojnice']]) {
    if (!only.includes(g)) continue;
    const items = half(all[g], 0), guessing = g === 'A' || g === 'K'; let w = { ...P.weights[name], ...(guessing ? { z: .001 } : g === 'Z' ? { fact: 0 } : {}) }; // the knowledge base was written by the same hand as the practice games, so it is left out of tuning
    // evidence is gathered once; then thousands of weightings are cheap to try
    const seen = guessing && items.map(it => { const c = M.guess(it.clues, { w, trace: true }); c.forEach(x => { x.hit = loose(x.text, it.answer); }); return [c, it.clues.length]; });
    const quiz = g === 'Z' && items.map(it => P.parts(it.q, it.options));
    const value = w => quiz ? quiz.reduce((t, o) => { const s = o.map(f => Object.keys(f).reduce((a, k) => a + (w[k] || 0) * f[k], 0) * w.sharp), m = Math.max(...s), e = s.map(x => Math.exp(x - m)); return t + Math.log(e[0] / e.reduce((a, b) => a + b, 0) + .02); }, 0) / items.length - .004 * Object.values(w).reduce((a, x) => a + Math.log(1 + x), 0) : guessing ? seen.reduce((t, [c, n]) => { const hit = c.find(x => x.hit); if (!hit) return t; const s = Math.max(...c.filter(x => x.hit).map(x => M.rescore(w, x, n))); let r = 1; for (const x of c) if (!x.hit && M.rescore(w, x, n) > s) r++; return t + 1 / r; }, 0) / seen.length : score(g, items, w).soft;
    let best = value(w); const t0 = Date.now(), first = best, keys = Object.keys(w).filter(k => k !== 'z' && k !== 'fact' || w[k] > .01);
    while (Date.now() - t0 < 50000) { // change a few weights a little, keep what helps
      const q = { ...w }, big = rnd() < .3 ? 1.2 : .35; for (const k of keys) if (rnd() < .35) q[k] = Math.max(.001, q[k] * Math.exp((rnd() - .5) * 2 * big));
      if (q.soft > 1.2) continue;
      const s = value(q); if (s > best + 1e-6) { best = s; w = q; }
    }
    w = Object.fromEntries(Object.entries(w).map(([k, v]) => [k, +v.toFixed(3)]));
    const t = score(g, half(all[g], 1), w);
    console.log(name, 'practice', first.toFixed(3), '->', best.toFixed(3), JSON.stringify(w), 'unseen:', t.top1 + '/' + t.n, 'top5', t.top5, t.soft.toFixed(3));
  }
} else for (const g of only) { const t = score(g, process.argv[3] === 'all' ? all[g] : half(all[g], 1), undefined, process.argv[4] === 'show' || process.argv[3] === 'show'); console.log(g, 'unseen first answer', t.top1 + '/' + t.n, 'in top 5', t.top5, 'mean', t.soft.toFixed(3)); }
