"""Learns what belongs together: (1) which words describe which article, (2) which words appear side by side, (3) word vectors.
python 2_veze.py <data folder>   writes know.npz, answers.json"""
import tiho, sys, re, gzip, json, collections, time
import numpy as np, scipy.sparse as sp
d = sys.argv[1].rstrip('/\\') + '/'
def lines(path):
    try:
        with gzip.open(path, 'rt', encoding='utf8', errors='replace') as f: yield from f
    except EOFError: print('  (read only the first part of', path + ')')
t0 = time.time(); log = lambda *a: print(f'{time.time()-t0:5.0f}s', *a, flush=True)
TITLES, TERMS, WIN = 110000, 110, 5

vocab = json.load(open(d + 'vocab.json', encoding='utf8')); freq = np.array(json.load(open(d + 'freq.json')), float)
at = {w: i for i, w in enumerate(vocab)}; V = len(vocab)
forms = json.load(open(d + 'forms.json', encoding='utf8'))
tok = np.load(d + 'tok.npy', mmap_mode='r'); docs = json.load(open(d + 'docs.json', encoding='utf8'))
lens = np.array([x[2] for x in docs]); start = np.concatenate([[0], np.cumsum(lens)])
log('articles', len(docs), 'words', len(tok), 'vocab', V)

# How known a subject is: in how many other languages it has an article
links = collections.Counter()
if True:
    for line in lines(d + 'll2.sql.gz'):
        links.update(re.findall(r"\((\d+),'[a-z]", line))
fame = np.array([links.get(str(x[0]), 0) for x in docs], float)
log('language links', sum(links.values()))

# Word kinds from the lexicon
kind = collections.defaultdict(lambda: [0, 0, 0, 0])
with gzip.open(d + 'srLex.gz', 'rt', encoding='utf8') as f:
    for line in f:
        p = line.split('\t')
        if len(p) < 7: continue
        i = at.get(p[1].lower())
        if i is None: continue
        k = 0 if p[2][:2] == 'Nc' else 1 if p[2][:2] == 'Np' else 2 if p[2][0] in 'AV' and p[2][:2] != 'Va' else 3
        kind[i][k] += int(p[6]) + .01
func = np.zeros(V, bool); noun = np.zeros(V, bool)
for i, k in kind.items():
    func[i] = k[3] > k[0] + k[1] + k[2]; noun[i] = k[0] + k[1] > k[2] + k[3]
func[0] = True; func[:30] = True
for w in 'biti hteti moći imati svoj sav koji taj ovaj jedan dva tri godina godine'.split():
    if w in at: func[at[w]] = True

# Articles to keep: known subjects, no lists
ok = np.array([x[4] and x[2] > 25 for x in docs])
size = np.minimum(lens, 4000)
# How often Serbian text itself mentions the subject: counted by its first two words (one, when that is the whole name)
import importlib; T1 = importlib.import_module('1_tekst')
names = []
for x in docs:
    w = [forms.get(a.lower(), 0) for a in T1.WORD.findall(re.sub(r' \([^)]*\)$', '', x[1]))][:2]
    names.append(-1 if not w or 0 in w else w[0] if len(w) == 1 else (w[0] + 1) * V + w[1])
names = np.array(names, np.int64); keys = np.unique(names[names >= V]); hitc = np.zeros(len(keys), np.int64)
for a0 in range(0, len(tok), 10_000_000):
    a = np.asarray(tok[a0:a0 + 10_000_001]).astype(np.int64); b = (a[:-1] + 1) * V + a[1:]; i = np.searchsorted(keys, b); i[i == len(keys)] = 0; np.add.at(hitc, i[keys[i] == b], 1)
said = np.zeros(len(docs)); two = names >= V; said[two] = hitc[np.searchsorted(keys, names[two])]; one = (names >= 0) & ~two; said[one] = freq[names[one]] * .3
said[np.array([bool(re.search(r'\(', x[1])) for x in docs])] *= .2
log('mentions counted')
rank = np.where(ok, 1.3 * np.log1p(fame) + 1.0 * np.log1p(said) + .6 * np.log1p(size), -1)
pickd = np.sort(np.argsort(-rank)[:TITLES]); log('titles kept; least known has', fame[pickd].min(), 'languages')

# (1) article x word, BM25-like, opening paragraph counted four times
df = np.zeros(V)
R, C, X = [], [], []
for r, j in enumerate(pickd):
    a = np.asarray(tok[start[j]:start[j] + min(lens[j], 6000)]); first = min(docs[j][3], 120)
    n = np.bincount(a, minlength=0).astype(np.float32); n[:0] = 0
    u = np.nonzero(n)[0]; v = n[u]; df[u] += 1
    head = np.bincount(a[:first], minlength=len(n))[u]; v = v + 4 * head
    L = len(a); v = v * 2.2 / (v + 1.2 * (.35 + .65 * L / 600))
    R.append(np.full(len(u), r, np.int32)); C.append(u.astype(np.int32)); X.append(v)
R, C, X = map(np.concatenate, (R, C, X))
idf = np.log(1 + (TITLES - df + .5) / (df + .5)); idf[func] = 0
X = X * idf[C]; keep = X > .5; R, C, X = R[keep], C[keep], X[keep]
o = np.lexsort((-X, R)); R, C, X = R[o], C[o], X[o]
pos = np.arange(len(R)) - np.searchsorted(R, R); keep = pos < TERMS
art = sp.csr_matrix((X[keep].astype(np.float32), (R[keep], C[keep])), (TITLES, V)); log('article links', art.nnz)
del R, C, X
# the opening sentences, word by word: "Rabat je glavni grad Maroka"
LEAD = 46; lead = np.full((TITLES, LEAD), -1, np.int32)
for r, j in enumerate(pickd):
    a = np.asarray(tok[start[j]:start[j] + min(lens[j], 120)]); a = a[~func[a]]; a = a[np.sort(np.unique(a, return_index=True)[1])][:LEAD]; lead[r, :len(a)] = a
sp.save_npz(d + 'art.npz', art); np.savez(d + 'art_meta.npz', pick=pickd, fame=fame[pickd], said=said[pickd], idf=idf.astype(np.float32), lead=lead)
if 'titles' in sys.argv: log('titles only'); sys.exit()

# (2) words side by side, counted over the whole encyclopedia
K = 60000
cand = np.nonzero(~func)[0]; cand = cand[np.argsort(-freq[cand])][:K]
cand = np.array([i for i in cand if not vocab[i].isdigit()]); K = len(cand)
loc = np.full(V, -1, np.int32); loc[cand] = np.arange(K)
acc = None; step = 12_000_000
web = np.load(d + 'web.npy', mmap_mode='r'); log('web words', len(web))
for n_part, (src, s) in enumerate([(x, s) for x in (tok, web) for s in range(0, len(x), step)]):
    a = np.asarray(src[s:s + step]); a = np.where(a < 0, K, loc[a]); a = a[a >= 0]          # function words dropped, neighbours move closer
    keys = [x.astype(np.int64) * K + y for k in range(1, WIN + 1) for x, y in [(a[:-k], a[k:])] for ok in [(x < K) & (y < K)] for x, y in [(x[ok], y[ok])]]
    k = np.concatenate(keys); k = k[(k // K) != (k % K)]
    k.sort(); cut = np.flatnonzero(np.concatenate([[True], k[1:] != k[:-1]])); n = np.diff(np.append(cut, len(k))); k = k[cut]
    m = sp.csr_matrix((n.astype(np.int32), (k // K, k % K)), (K, K)); m = (m + m.T).tocsr()
    acc = m if acc is None else acc + m
    if n_part % 6 == 5: acc.data[acc.data < 2 + n_part // 12] = 0; acc.eliminate_zeros(); log('  part', n_part, 'pairs', acc.nnz)
log('pairs', acc.nnz)
acc.data[acc.data < 8] = 0; acc.eliminate_zeros()
tot = np.asarray(acc.sum(1)).ravel().astype(float); g = tot ** .75; g /= g.sum(); m = acc.tocoo()
pmi = np.log(m.data / (tot[m.row] * g[m.col])) * np.minimum(1, np.log1p(m.data) / 4)
keep = pmi > 1.2; near = sp.csr_matrix((pmi[keep].astype(np.float32), (m.row[keep], m.col[keep])), (K, K)); log('strong pairs', near.nnz)
sp.save_npz(d + 'near.npz', near); np.savez(d + 'know.npz', cand=cand, noun=noun)

# (3) general word vectors, squeezed to 96 numbers per word
want = {vocab[i]: r for r, i in enumerate(cand)}; vec = np.zeros((K, 300), np.float32); cnt = np.zeros(K, np.float32)
sys.path.insert(0, 'tools/train')
from importlib import import_module
lat = import_module('1_tekst').lat
if True:
    for n, line in enumerate(lines(d + 'cc.sr.vec.gz')):
        if n > 700000: break
        w, _, rest = line.partition(' '); w = lat(w).lower(); i = forms.get(w)
        if i is None or loc[i] < 0: continue
        r = loc[i]; x = np.fromstring(rest, np.float32, sep=' ')
        if len(x) != 300: continue
        k = (4. if w == vocab[i] else 1.) / (1 + n / 50000); vec[r] += k * x / (np.linalg.norm(x) + 1e-6); cnt[r] += k
has = cnt > 0; vec[has] /= np.linalg.norm(vec[has], axis=1, keepdims=True); mean = vec[has].mean(0); vec[has] -= mean
_, S, Vt = np.linalg.svd(np.cov(vec[has].T)); low = vec @ Vt[:96].T; n = np.linalg.norm(low, axis=1, keepdims=True); low = low / np.maximum(n, 1e-6)
np.save(d + 'vec.npy', low.astype(np.float32)); log('vectors', int(has.sum()), 'kept share', float(S[:96].sum() / S.sum()))
