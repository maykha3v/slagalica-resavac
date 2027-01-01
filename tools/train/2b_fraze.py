"""Learns fixed phrases: which noun usually comes right after (or right before) a word. "Pandorina" -> kutija, "Gordijev" -> čvor.
python 2b_fraze.py <data folder>   after 2_veze.py; writes next.npz"""
import tiho, sys
import numpy as np, scipy.sparse as sp
d = sys.argv[1].rstrip('/\\') + '/'
k = np.load(d + 'know.npz'); cand, noun = k['cand'], k['noun']; K = len(cand)
loc = np.full(len(noun), K, np.int64); loc[cand] = np.arange(K); isn = np.append(noun[cand], False)
acc = None; step = 12_000_000
for n_part, (src, s) in enumerate([(x, s) for x in (np.load(d + 'tok.npy', mmap_mode='r'), np.load(d + 'web.npy', mmap_mode='r')) for s in range(0, len(x), step)]):
    a = np.asarray(src[s:s + step + 1]); a = np.where(a < 0, K, loc[a]); x, y = a[:-1], a[1:]; ok = (x < K) & (y < K) & (x != y) & (isn[x] | isn[y])
    key = np.sort(x[ok] * K + y[ok]); cut = np.flatnonzero(np.concatenate([[True], key[1:] != key[:-1]])); n = np.diff(np.append(cut, len(key))); key = key[cut]
    m = sp.csr_matrix((n.astype(np.int32), (key // K, key % K)), (K, K)); acc = m if acc is None else acc + m
acc.data[acc.data < 4] = 0; acc.eliminate_zeros(); print('phrases', acc.nnz, flush=True)
def score(m):                                     # rows: the clue, columns: the noun beside it
    m = m[:, :].tocoo(); ok = isn[m.col]; r, c, n = m.row[ok], m.col[ok], m.data[ok].astype(float)
    all_r = np.bincount(r, n, K); g = np.bincount(c, n, K) ** .75; g /= g.sum(); share = n / all_r[r]
    s = np.log(share / g[c]) * np.minimum(1, np.log1p(n) / 4) + 8 * share; keep = s > 1.5
    return sp.csr_matrix((s[keep].astype(np.float32), (r[keep], c[keep])), (K, K))
both = score(acc.tocsr()).maximum(score(acc.T.tocsr()) * .8).tocsr(); print('kept', both.nnz, flush=True)
sp.save_npz(d + 'next.npz', both)
vocab = __import__('json').load(open(d + 'vocab.json', encoding='utf8')); at = {vocab[i]: j for j, i in enumerate(cand)}
for w in 'pandorin gordijev moždani miholjski zmijski šahovski kineski'.split():
    if w in at: r = both[at[w]]; o = np.argsort(-r.data)[:7]; print(w, [(vocab[cand[r.indices[i]]], round(float(r.data[i]), 1)) for i in o], flush=True)
