// Recognises the four word games from the text on a screen: [{t, x, y, w, h}], one box per line of text.
// Works from the layout alone, without internet. Returns null when the layout is not clear.
const Screen = (() => {
  const low = s => Solvers.toLatin(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'dj').trim();
  const TITLE = [[/^ko zna zna$/, 'kozna'], [/^spojnice$/, 'spojnice'], [/^asocijacije?$/, 'asocijacije'], [/^korak po korak$/, 'korak']];
  const JUNK = /^(\W*|[\d\s:.,/+%-]+|(igrac|player|runda|poen|bod|rezultat|vreme|nivo)\w*\W*\d*.*|(dalje|potvrdi|nazad|zatvori|preskoci|otvori|resenje|resi|posalji|predaj|unesi.*|upisi.*|odustani|kraj|menu|meni|ja|ti|protivnik|na potezu.*|slagalica|cestitamo.*|pauza|pomoc|podesavanja|pocni|start|ok)\W*)$/;
  const CLOSED = /^(?:(?:kolona|resenje)\s*)?([abcdvg])\s*-?\s*([1-4])?$|^(konacno( resenje)?|\?+|resenje)$/;
  const mid = b => b.x + b.w / 2, cy = b => b.y + b.h / 2, words = s => s.split(/\s+/).length;

  // A box is {t, x, y, w, h}; lh is the height of one line when a box holds several.
  // Lines of one button or card belong together: same centre or same left edge, little space between them
  function cells(lines) {
    const out = [];
    for (const l of [...lines].map(b => ({ ...b, t: b.t.replace(/\s+/g, ' ').trim() })).filter(b => b.t).sort((a, b) => a.y - b.y)) {
      const up = l.lh ? null : out.find(c => !c.whole && l.y - (c.y + c.h) < l.h * .55 && l.y - c.y > l.h * .5 && Math.abs(c.lh - l.h) < l.h * .45 &&
        (Math.abs(mid(c) - mid(l)) < l.h * .8 || Math.abs(c.x - l.x) < l.h * .4));
      if (up) { const r = Math.max(up.x + up.w, l.x + l.w); up.t += (/-$/.test(up.t) ? '' : ' ') + l.t; up.h = l.y + l.h - up.y; up.x = Math.min(up.x, l.x); up.w = r - up.x; }
      else out.push({ ...l, lh: l.lh || l.h, whole: !!l.lh }); // from a web page a box is already whole
    }
    return out;
  }
  function groups(items, key, gap) { // clusters along one axis
    const out = [];
    for (const b of [...items].sort((a, c) => key(a) - key(c))) {
      const g = out[out.length - 1];
      if (g && key(b) - g.at < gap) { g.items.push(b); g.at = g.items.reduce((s, x) => s + key(x), 0) / g.items.length; } else out.push({ at: key(b), items: [b] });
    }
    return out;
  }

  function kozna(all, sure) {
    const q = all.filter(c => words(c.t) >= 3 && c.t.length > 11).sort((a, b) => /\?$/.test(b.t) - /\?$/.test(a.t) || b.t.length - a.t.length)[0];
    if (!q || (!sure && !/\?$/.test(q.t))) return null;
    const below = all.filter(c => c !== q && c.y > q.y + q.h * .6).map(c => ({ ...c, t: c.t.replace(/^[a-dA-D][.):]\s*/, '') })).sort((a, b) => a.y - b.y);
    const opts = [];
    for (const r of groups(below, cy, q.lh)) { if (opts.length + r.items.length > 4) break; opts.push(...r.items.sort((a, b) => a.x - b.x)); }
    if (!sure && opts.length < 2) return null;
    return { igra: 'kozna', kozna: { pitanje: q.t, ponudjeni: opts.length > 1 ? opts.map(o => o.t) : [] } };
  }
  function spojnice(all, sure) {
    if (all.length < 6) return null;
    const lo = Math.min(...all.map(c => c.x)), hi = Math.max(...all.map(c => c.x + c.w)), half = (lo + hi) / 2;
    const L = all.filter(c => c.x + c.w <= half + 8), R = all.filter(c => c.x >= half - 8), side = [];
    for (const l of L) { const r = R.find(r => Math.abs(cy(r) - cy(l)) < Math.max(l.h, r.h) * .7); if (r) side.push([l, r]); }
    if (side.length < (sure ? 3 : 5) || side.length > 10) return null;
    const top = Math.min(...side.flat().map(c => c.y)), head = all.filter(c => c.y + c.h <= top + 2).sort((a, b) => b.t.length - a.t.length)[0];
    return { igra: 'spojnice', spojnice: { tema: head?.t || '', levo: side.map(p => p[0].t), desno: side.map(p => p[1].t) } };
  }
  function asocijacije(raw, sure) {
    const mark = c => CLOSED.exec(low(c.t)), closed = raw.filter(c => mark(c)), left = raw.filter(c => mark(c) || !JUNK.test(low(c.t)));
    if (!sure && closed.filter(c => mark(c)[2]).length < 3) return null;
    const W = Math.max(...left.map(c => c.x + c.w)) - Math.min(...left.map(c => c.x)), rows = groups(left, cy, Math.max(...left.map(c => c.lh)) * .9);
    const xs = groups(left.filter(c => rows.find(r => r.items.includes(c)).items.length >= 2), mid, W * .14).filter(g => g.items.length >= 3);
    const polja = [], put = (k, c) => { if (!mark(c)) polja.push({ polje: k, tekst: c.t, ...(tone(c) ? { ton: tone(c) } : {}), ...(c.typed ? { typed: 1 } : {}) }); };
    const grid = rows.filter(r => r.items.length >= 2);
    if (xs.length === 4) { // four columns side by side, solutions under or over them
      const five = grid.slice(-5), up = five.findIndex(r => r.items.some(c => { const m = mark(c); return m && m[1] && !m[2]; }));
      const sol = up === 0 ? 0 : five.length === 5 ? 4 : -1;
      let n = 0;
      five.forEach((r, i) => { const num = r.items.map(c => mark(c)?.[2]).find(Boolean), k = i === sol ? 'X' : num || n + 1; if (i !== sol) n++; for (const c of r.items) { const x = xs.findIndex(g => Math.abs(g.at - mid(c)) < W * .14); if (x >= 0) put('ABCD'[x] + k, c); } });
    } else if (xs.length === 2) { // A and B above the final answer, C and D below it in reverse
      const fin = rows.findIndex((r, i) => i > 1 && r.items.length === 1 && Math.abs(mid(r.items[0]) - (xs[0].at + xs[1].at) / 2) < W * .12);
      let up = fin > 0 ? rows.slice(0, fin).filter(r => r.items.length >= 2) : grid.slice(0, 5), down = fin > 0 ? rows.slice(fin + 1).filter(r => r.items.length >= 2) : grid.slice(5, 10);
      if (up.length > 5) up = up.slice(-5);
      const lay = (rs, a, b, turn) => rs.forEach((r, i) => {
        const num = r.items.map(c => mark(c)?.[2]).find(Boolean), named = r.items.some(c => { const m = mark(c); return m && m[1] && !m[2]; });
        const k = num || (named ? 'X' : turn ? ['X', 4, 3, 2, 1][i + 5 - Math.max(rs.length, 5)] : [1, 2, 3, 4, 'X'][i]);
        for (const c of r.items) put((Math.abs(mid(c) - xs[0].at) < Math.abs(mid(c) - xs[1].at) ? a : b) + k, c);
      });
      lay(up, 'A', 'B'); lay(down.slice(0, 5), 'C', 'D', true);
      if (fin > 0) put('KX', rows[fin].items[0]);
    } else return null;
    return polja.length ? { igra: 'asocijacije', asocijacije: { polja } } : null;
  }
  function korak(all, sure) {
    const steps = all.map(c => ({ ...c, t: c.t.replace(/^(korak\s*)?\d[.):]?\s+/i, '') })).filter(c => c.t.length > 2 && !/^korak\s*\d*$/i.test(c.t)).sort((a, b) => a.y - b.y);
    if (!steps.length || steps.length > 7 || (!sure && (steps.length < 3 || steps.some(c => c.t.length > 80)))) return null;
    const axis = steps.every(c => Math.abs(mid(c) - mid(steps[0])) < c.lh * 1.5) || steps.every(c => Math.abs(c.x - steps[0].x) < c.lh);
    return axis || sure ? { igra: 'korak', korak: { koraci: steps.map(c => c.t) } } : null;
  }

  // ---------- How did it end? ----------
  // Compares the screen with how it looked when the game was read: {right}, {wrong}, {columns}, {final} or null.
  // A line may carry c, the colour behind it ("rrggbb"), and k, "ok" or "no" when a web page says so itself.
  function tone(c) {
    if (c.k) return c.k;
    if (!c.c) return '';
    const [r, g, b] = [0, 2, 4].map(i => parseInt(c.c.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo;
    if (hi < .25 || d / hi < .35) return '';
    const h = 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4);
    return h > 80 && h < 170 ? 'ok' : h < 14 || h > 340 ? 'no' : '';
  }
  const TOLD = /^(?:tačan odgovor|tačno rešenje|konačno rešenje|rešenje|traženi pojam|pojam|odgovor)(?:\s+(?:je bio|je bilo|je|glasi)\s*[:–-]?\s+|\s*[:–-]\s*)(?!(?:ne)?tač|pogreš|isprav)(.{2,60}?)[.!]?$/i;
  function outcome(before, lines) { // before: {game: what read() returned, lines: the lines it was read from}
    const { igra, [igra]: d } = before.game, now = cells(lines), then = cells(before.lines), is = (a, b) => low(a) === low(b), was = t => then.find(c => is(c.t, t));
    const strip = t => t.replace(/^[a-dA-D][.):]\s*/, ''), news = now.filter(c => !was(c.t)).map(c => TOLD.exec(Solvers.toLatin(c.t))?.[1]).filter(x => x && !CLOSED.test(low(x)) && !JUNK.test(low(x)));
    if (igra === 'kozna') {
      const o = d.ponudjeni.map(t => [t, now.find(c => is(strip(c.t), t)), then.find(c => is(strip(c.t), t))]).filter(x => x[1]);
      const told = news.map(n => d.ponudjeni.find(t => is(t, n))).find(Boolean) || (!d.ponudjeni.length && news[0]);
      if (told) return { right: told };
      if (o.length < 2) return null;
      const turned = k => o.filter(([, a, b]) => tone(a) === k && tone(b || {}) !== k).map(x => x[0]), ok = turned('ok'), no = turned('no');
      return ok.length === 1 ? { right: ok[0], wrong: no } : !ok.length && no.length === 1 && o.length > 2 ? { wrong: no } : null;
    }
    if (igra === 'korak') return news.length && now.some(c => d.koraci.some(k => is(k, c.t.replace(/^\d[.):]?\s+/, '')))) ? { right: news[0] } : null;
    if (igra === 'asocijacije') {
      const open = d.polja.filter(p => !/X$/.test(p.polje)), b = asocijacije(now.filter(c => !TITLE.some(([re]) => re.test(low(c.t)))), true)?.asocijacije.polja || [];
      if (!open.length || open.filter(p => b.some(x => x.polje === p.polje && is(x.tekst, p.tekst))).length < open.length * .7) return null; // another board
      const columns = {}, at = k => d.polja.find(p => p.polje === k);
      for (const p of b) if (/^[A-D]X$/.test(p.polje) && !p.typed && p.ton !== 'no' && !at(p.polje)) columns[p.polje[0]] = p.tekst;
      const end = b.find(p => p.polje === 'KX' && !p.typed && p.ton !== 'no'), final = news[0] || end?.tekst;
      return Object.keys(columns).length || final ? { columns, final, board: b.filter(p => /^[A-D][1-4]$/.test(p.polje)) } : null;
    }
    return null;
  }

  function read(lines) {
    const raw = cells(lines), title = raw.map(c => TITLE.find(([re]) => re.test(low(c.t)))?.[1]).filter(Boolean), g = title.length === 1 ? title[0] : null;
    const body = raw.filter(c => !TITLE.some(([re]) => re.test(low(c.t)))), all = body.filter(c => !JUNK.test(low(c.t)));
    const go = { kozna: () => kozna(all, g === 'kozna'), asocijacije: () => asocijacije(body, g === 'asocijacije'), spojnice: () => spojnice(all.filter(c => !CLOSED.test(low(c.t))), g === 'spojnice'), korak: () => korak(all, g === 'korak') };
    if (g) return go[g]();
    return go.asocijacije() || go.kozna() || go.spojnice() || go.korak();
  }
  return { read, outcome, cells };
})();
if (typeof module !== 'undefined') module.exports = Screen;
