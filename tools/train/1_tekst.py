"""Reads Serbian Wikipedia, turns every word into its base form, writes token ids.
python 1_tekst.py <data folder>   expects sr*.parquet (Wikipedia), cc100.sr.xz (everyday web text, may be cut short), srLex.gz
writes tok.npy, web.npy, docs.json, vocab.json, forms.json"""
import tiho, sys, re, gzip, lzma, os, json, glob, collections, multiprocessing as mp
import numpy as np
import pyarrow.parquet as pq

CYR = dict(zip('абвгдђежзијклљмнњопрстћуфхцчџшѓѕќѐѝ', ['a','b','v','g','d','đ','e','ž','z','i','j','k','l','lj','m','n','nj','o','p','r','s','t','ć','u','f','h','c','č','dž','š','đ','dz','ć','e','i']))
TAB = {ord(k): v for k, v in CYR.items()} | {ord(k.upper()): v.capitalize() for k, v in CYR.items()}
WORD = re.compile(r"[a-zčćžšđáéíóúäöüßñçěřýůőűàèìòùâêîôûëïåøæ]+|\d+", re.I)
STOP_TITLE = re.compile(r'^(Spisak|Lista|Dodatak|Kategorija|Šablon|Vikipedija)|\((višeznačna odrednica|razvrstavanje)\)|^\d+\.? ?(pne|p\. n\. e)?\.?$|^\d+\. [a-z]+$', re.I)

def lat(s): return s.translate(TAB)

def lexicon(path):
    best = {}
    with gzip.open(path, 'rt', encoding='utf8') as f:
        for line in f:
            p = line.rstrip('\n').split('\t')
            if len(p) < 7: continue
            w, lem, n = p[0].lower(), p[1].lower(), int(p[6])
            if p[2][:3] in ('Ags', 'Rgs') and w.startswith('naj'): lem = 'naj' + lem   # "najveći" is not just "veliki"
            # an unseen form still maps, but a seen one wins; nouns win ties
            k = (n, p[2].startswith('Nc'), p[2].startswith('Np'))
            a = best.setdefault(w, {})
            a[lem] = tuple(map(max, a.get(lem, (0, False, False)), k)) if lem in a else k
    return {w: max(a.items(), key=lambda x: (x[1], x[0] == w))[0] for w, a in best.items()}

def rows(job):
    path, group = job
    t = pq.ParquetFile(path).read_row_group(group, columns=['id', 'title', 'text'])
    for i, ti, tx in zip(t['id'].to_pylist(), t['title'].to_pylist(), t['text'].to_pylist()):
        yield int(i), lat(ti), lat(tx)

def web_parts(d, limit=2_600_000_000, size=40_000_000):
    """Unpacks the web text into pieces the workers can share."""
    out, n, total, dec = [], 0, 0, lzma.LZMADecompressor()
    os.makedirs(d + 'web', exist_ok=True)
    have = sorted(glob.glob(d + 'web/*.txt'))
    if have: return have
    with open(d + 'cc100.sr.xz', 'rb') as f:
        rest = b''
        while total < limit and (raw := f.read(4_000_000)):
            try: rest += dec.decompress(raw)
            except (EOFError, lzma.LZMAError): break
            if len(rest) >= size:
                cut = rest.rfind(b'\n') + 1; p = f'{d}web/{n:04}.txt'; open(p, 'wb').write(rest[:cut]); rest = rest[cut:]; out.append(p); n += 1; total += cut
    return out

def web_lines(path):
    had = set()
    for line in open(path, encoding='utf8', errors='ignore'):
        line = lat(line.strip())
        if len(line) < 25 or (h := hash(line)) in had: continue   # menus and repeated boilerplate
        had.add(h); yield line

def count_web(path):
    c = collections.Counter()
    for l in web_lines(path): c.update(w.lower() for w in WORD.findall(l))
    return c

def encode_web(path):
    out = []
    for l in web_lines(path): out += [IDS.get(w.lower(), 0) for w in WORD.findall(l)] + [-1] * 5   # -1 keeps paragraphs apart
    return np.array(out, dtype=np.int32)

def count(job):
    c = collections.Counter()
    for _, _, tx in rows(job): c.update(w.lower() for w in WORD.findall(tx))
    return c

IDS = None
def init(p):
    global IDS
    IDS = json.load(open(p, encoding='utf8'))

def encode(job):
    docs, out = [], []
    for i, ti, tx in rows(job):
        ids = [IDS.get(w.lower(), 0) for w in WORD.findall(tx)]
        first = len(WORD.findall(tx.split('\n\n')[0]))
        docs.append((i, ti, len(ids), first, not STOP_TITLE.search(ti), tx[:300].replace('\n', ' ')))
        out.append(np.array(ids, dtype=np.int32))
    return docs, np.concatenate(out) if out else np.zeros(0, np.int32)

if __name__ == '__main__':
    d = sys.argv[1].rstrip('/\\') + '/'
    jobs = [(p, g) for p in sorted(glob.glob(d + 'sr?.parquet')) for g in range(pq.ParquetFile(p).num_row_groups)]
    lex = lexicon(d + 'srLex.gz')
    print('lexicon', len(lex), 'parts', len(jobs), flush=True)
    with mp.Pool(tiho.RADNIKA) as pool:
        total = collections.Counter()
        for c in pool.imap_unordered(count, jobs, 4): total.update(c)
        web = web_parts(d); print('web pieces', len(web), flush=True)
        for c in pool.imap_unordered(count_web, web): total.update(c)
    lem = collections.Counter()
    for w, n in total.items(): lem[lex.get(w, w)] += n
    vocab = ['?'] + [w for w, n in lem.most_common() if n >= 20]
    at = {w: i for i, w in enumerate(vocab)}
    forms = {w: at[l] for w in total if (l := lex.get(w, w)) in at}
    json.dump(vocab, open(d + 'vocab.json', 'w', encoding='utf8'), ensure_ascii=False)
    json.dump(forms, open(d + 'forms.json', 'w', encoding='utf8'), ensure_ascii=False)
    json.dump([lem[w] for w in vocab], open(d + 'freq.json', 'w'))
    # the complete form table, so clues in any case find their base form
    json.dump({w: l for w, l in lex.items() if l in at}, open(d + 'lex.json', 'w', encoding='utf8'), ensure_ascii=False)
    print('words', sum(total.values()), 'base forms kept', len(vocab), flush=True)
    docs, parts = [], []
    with mp.Pool(tiho.RADNIKA, init, (d + 'forms.json',)) as pool:
        for a, b in pool.imap(encode, jobs, 4): docs += a; parts.append(b)
    np.save(d + 'tok.npy', np.concatenate(parts))
    json.dump(docs, open(d + 'docs.json', 'w', encoding='utf8'), ensure_ascii=False)
    print('articles', len(docs), flush=True)
    with mp.Pool(tiho.RADNIKA, init, (d + 'forms.json',)) as pool: web = list(pool.imap(encode_web, web))
    web = np.concatenate(web); np.save(d + 'web.npy', web); print('web words', len(web))
