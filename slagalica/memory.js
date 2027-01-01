// What the solver has learned: answers that turned out right, seen in the game or marked by the person.
// An entry is {g: game, k: [clues], a: answer}, or {g, k, no: [answers]} for answers that turned out wrong. Same clues again: instant answer. Similar clues: offered as a suggestion.
const Memory = (() => {
  const norm = s => Solvers.toLatin(String(s || '')).toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const stems = s => new Set(norm(s).split(' ').filter(w => w.length > 2).map(w => w.slice(0, 5)));
  const overlap = (a, b) => { const x = stems(a.join(' ')), y = stems(b.join(' ')); let n = 0; for (const w of x) if (y.has(w)) n++; return n / Math.max(1, Math.min(x.size, y.size)); };
  const shared = (a, b) => { const s = new Set(b.map(norm)); return a.map(norm).filter(x => x && s.has(x)).length; };

  function learn(mem, g, clues, answer) {
    const k = clues.map(s => String(s).trim()).filter(Boolean), a = String(answer || '').trim();
    if (!k.length || !a) return mem;
    const rest = mem.filter(m => !(m.g === g && m.a && shared(m.k, k) === Math.max(m.k.length, k.length)));
    return [...rest, { g, k, a }].slice(-3000);
  }
  // The remembered answer, only when the clues can't mean anything else
  function recall(mem, g, clues) {
    const k = clues.filter(c => norm(c));
    if (!k.length) return null;
    const need = g === 'korak' ? 2 : g === 'kolona' ? 2 : k.length;
    const hits = mem.filter(m => m.g === g && m.a && shared(k, m.k) >= Math.min(need, m.k.length) && shared(k, m.k) === k.length);
    return new Set(hits.map(m => norm(m.a))).size === 1 ? hits[hits.length - 1].a : null;
  }
  const similar = (mem, g, clues, n = 8) => mem.filter(m => m.g === g && m.a).map(m => [overlap(clues, m.k), m]).filter(x => x[0] > .3).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
  // An answer the game rejected is never offered again for the same clues, or for more clues of the same puzzle
  const about = (m, g, k) => m.g === g && m.no && shared(m.k, k) === m.k.length;
  function reject(mem, g, clues, answer) {
    const k = clues.map(s => String(s).trim()).filter(Boolean), a = String(answer || '').trim();
    if (!k.length || !a) return mem;
    const old = mem.find(m => about(m, g, k) && m.k.length === k.length), no = [...new Set([...(old?.no || []), a])];
    return [...mem.filter(m => m !== old && !(m.g === g && m.a && norm(m.a) === norm(a) && shared(m.k, k) === m.k.length)), { g, k, no }].slice(-3000);
  }
  const wrong = (mem, g, clues) => mem.filter(m => about(m, g, clues)).flatMap(m => m.no);
  return { reject, wrong, learn, recall, similar, norm };
})();
if (typeof module !== 'undefined') module.exports = Memory;
