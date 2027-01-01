"""Packs what was learned into one file for the phone: python 3_pakuj.py <data folder> <out.bin>"""
import tiho, sys, json, struct
import numpy as np, scipy.sparse as sp
d = sys.argv[1].rstrip('/\\') + '/'; out = sys.argv[2]
TERMS, NEAR, FORMS = (int(x) for x in (sys.argv[3:6] or (65, 80, 400000)))
vocab = json.load(open(d + 'vocab.json', encoding='utf8')); docs = json.load(open(d + 'docs.json', encoding='utf8'))
forms = json.load(open(d + 'forms.json', encoding='utf8')); freq = np.array(json.load(open(d + 'freq.json')))
k = np.load(d + 'know.npz'); cand, noun = k['cand'], k['noun']; k = np.load(d + 'art_meta.npz'); pick, fame, said, idf, lead = (k[x] for x in ('pick', 'fame', 'said', 'idf', 'lead'))
art, near, vec = sp.load_npz(d + 'art.npz'), sp.load_npz(d + 'near.npz'), np.load(d + 'vec.npy')
def top(m, n):
    m = m.tocsr(); row = np.repeat(np.arange(m.shape[0]), np.diff(m.indptr)); o = np.lexsort((-m.data, row)); pos = np.arange(len(o)) - m.indptr[row[o]]
    o = o[pos < n]; return sp.csr_matrix((m.data[o], (row[o], m.indices[o])), m.shape)
art = top(art, TERMS)
K = len(cand); CLUE = 45000; near = near[:CLUE, :CLUE]                 # cand is sorted from most to least common
near = top(near, NEAR); near = near.maximum(near.T).tocsr()             # kept when it matters to either word
# lemma order: candidate words first, then the rest that describe articles
used = np.zeros(len(vocab), bool); used[art.indices] = True; used[cand[:CLUE]] = True; used[lead[lead >= 0]] = True
rest = np.setdiff1d(np.nonzero(used)[0], cand[:CLUE]); order = np.concatenate([cand[:CLUE], rest]); new = np.full(len(vocab), -1); new[order] = np.arange(len(order))
def varint(a):
    a = a.astype(np.uint32); b = np.zeros((len(a), 4), np.uint8); n = np.ones(len(a), int)
    for i in range(4): b[:, i] = (a >> (7 * i)) & 127
    for i in range(1, 4): n[a >= (1 << (7 * i))] = i + 1
    m = np.arange(4)[None] < n[:, None]; b[np.arange(4)[None] < (n - 1)[:, None]] |= 128
    return b[m].tobytes()
def pack(m, hi):                                                        # rows -> counts, gaps, weights
    m = m.tocsr(); m.sort_indices(); row = np.repeat(np.arange(m.shape[0]), np.diff(m.indptr)); gap = np.diff(m.indices, prepend=0); first = m.indptr[:-1][np.diff(m.indptr) > 0]; gap[first] = m.indices[first]
    return [np.diff(m.indptr).astype(np.uint16 if np.diff(m.indptr).max() < 65536 else np.uint32).tobytes(), varint(gap), np.clip(np.round(m.data / hi * 255), 1, 255).astype(np.uint8).tobytes()]
A = art.tocoo(); hiA = float(np.percentile(A.data, 99.9)); hiN = float(near.data.max())
by_word = sp.csr_matrix((A.data, (new[A.col], A.row)), (len(order), art.shape[0]))
titles = [docs[j][1] for j in pick]
# small words that say nothing about the subject, in every form
ASK = 'ko koga kome kim kom koji koja koje koju kojeg kojem kojim kojoj kojih kojima šta što čega čemu čim kako kada kad gde koliko kolika koliki zašto zove zovu zvao zvala naziva nazivaju nalazi nalaze nalazio poznat poznata poznato jedan jedna jedno ime naziv'.split()
stop = sorted({w for w, i in forms.items() if idf[i] == 0 and freq[i] > 300} | set(ASK))
ASK = set(ASK)
f = [(freq[i], w, new[i]) for w, i in forms.items() if new[i] >= 0 and w != vocab[i] and w not in ASK]
f.sort(reverse=True); f = f[:FORMS]
parts = {'stop': ' '.join(stop).encode(), 'lemmas': '\n'.join(vocab[i] for i in order).encode(), 'titles': '\n'.join(titles).encode(), 'forms': ('\n' + '\n'.join(f'{w}\t{np.base_repr(i, 36).lower()}' for _, w, i in f) + '\n').encode(),
    'idf': np.clip(idf[order] * 20, 0, 255).astype(np.uint8).tobytes(), 'fame': np.clip(8 * (np.log1p(fame) + np.log1p(said)), 0, 255).astype(np.uint8).tobytes(), 'freq': np.clip(np.log2(freq[order] + 1) * 10, 0, 255).astype(np.uint8).tobytes(), 'noun': noun[order[:CLUE]].astype(np.uint8).tobytes(),
    'vec': np.clip(np.round(vec[:CLUE] * 300), -127, 127).astype(np.int8).tobytes()}
L = new[lead]; L[lead < 0] = -1; ok = L >= 0; parts['leadN'] = ok.sum(1).astype(np.uint8).tobytes(); parts['leadI'] = varint(L[ok])
# names of the articles as base-form numbers, so the phone doesn't have to work them out
import re, unicodedata
bare = lambda w: ''.join(c for c in unicodedata.normalize('NFD', w.replace('đ', 'dj')) if not unicodedata.combining(c))
lem_at = {vocab[i]: n for n, i in enumerate(order)}; form_at = {w: int(i) for _, w, i in f}; bl, bf = {}, {}
for w, i in lem_at.items(): bl.setdefault(bare(w), i)
for _, w, i in f: bf.setdefault(bare(w), int(i))
stopped = set(stop)
def lemma(w):
    if w in stopped or (len(w) < 2 and not w.isdigit()): return -1
    for m, k in ((lem_at, w), (form_at, w), (bl, bare(w)), (bf, bare(w))):
        if k in m: return m[k]
    return -1
keys = [[lemma(w) + 1 for w in re.findall(r'[^\W\d_]+|\d+', re.sub(r' \([^)]*\)$', '', t).lower())] for t in titles]
parts['keyN'] = np.array([min(len(x), 255) for x in keys], np.uint8).tobytes(); parts['keyI'] = varint(np.array([i for x in keys for i in x[:255]]))
import glob, os
here = os.path.dirname(__file__); read = lambda pat: [l.strip() for p in sorted(glob.glob(os.path.join(here, pat))) for l in open(p, encoding='utf8') if ': ' in l and l[0] != '#']
known, facts = read('znanje*.txt'), read('cinjenice*.txt')
# answers that have no article and aren't a single word get a place of their own
as_key = lambda t: ' '.join(str(lemma(w)) if lemma(w) >= 0 else w for w in re.findall(r'[^\W\d_]+|\d+', t.lower())); had = {as_key(re.sub(r' \([^)]*\)$', '', t)) for t in titles}; more = []
for l in known:
    a = l.split(': ')[0]; k2 = as_key(a)
    if k2 and k2 not in had and not (k2.isdigit() and int(k2) < CLUE): had.add(k2); more.append(a)
titles += more; keys += [[lemma(w) + 1 for w in re.findall(r'[^\W\d_]+|\d+', t.lower())] for t in more]
parts['titles'] = '\n'.join(titles).encode(); parts['fame'] += bytes(len(more)); parts['leadN'] += bytes(len(more)); print('answers without an article', len(more))
parts['keyN'] = np.array([min(len(x), 255) for x in keys], np.uint8).tobytes(); parts['keyI'] = varint(np.array([i for x in keys for i in x[:255]]))
by_word = sp.csr_matrix((A.data, (new[A.col], A.row)), (len(order), len(titles)))
# every word of the knowledge base and the facts with its base form, so loading stays quick
parts['reci'] = '\n'.join(f"{w}\t{np.base_repr(lemma(w), 36).lower() if lemma(w) >= 0 else '-'}" for w in sorted({w for l in known + facts for w in re.findall(r'[^\W\d_]+|\d+', l.lower())})).encode()
parts['znanje'] = '\n'.join(known).encode()
follow = top(sp.load_npz(d + 'next.npz').tocsr()[:CLUE, :CLUE], 45); hiF = float(np.percentile(follow.data, 99.9))   # fixed phrases, from 2b_fraze.py
parts['nextN'], parts['nextI'], parts['nextW'] = pack(follow, hiF)
parts['fakti'] = '\n'.join(facts).encode()
parts['artN'], parts['artI'], parts['artW'] = pack(by_word, hiA); parts['nearN'], parts['nearI'], parts['nearW'] = pack(near, hiN)
head = json.dumps({'v': 1, 'words': CLUE, 'dim': vec.shape[1], 'hiA': hiA, 'hiN': hiN, 'hiF': hiF, 'wide': {n: len(parts[n]) // c for n, c in (('artN', len(order)), ('nearN', CLUE), ('nextN', CLUE))}, 'parts': [[n, len(b)] for n, b in parts.items()]}).encode()
with open(out, 'wb') as o:
    o.write(b'MOZAK1\0\0' + struct.pack('<I', len(head)) + head)
    for b in parts.values(): o.write(b)
print('lemmas', len(order), 'titles', len(titles), 'forms', len(f), 'links', by_word.nnz, near.nnz, {n: round(len(b) / 1e6, 1) for n, b in parts.items()}, flush=True)
