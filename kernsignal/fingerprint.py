"""Response fingerprints: how synthetic survey answers differ from human ones.

Everything here is computed from three public sources and returns plain Python
numbers, so the same functions feed the figures, the post and the tests.

* Twin-2K-500: people, an earlier human wave, and a GPT-4.1-mini twin per person.
* ANES feeling thermometers: people against four language models.
* Zhang et al. 2026: in-person people against browser AI agents.

The earlier human wave is the noise floor: how far the same people drift from
themselves. A synthetic gap only means something next to that number.
"""
from __future__ import annotations

import math
from collections import Counter

import numpy as np
import pandas as pd
from scipy.cluster.hierarchy import leaves_list, linkage
from scipy.spatial.distance import squareform
from sklearn.decomposition import PCA
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.inspection import permutation_importance
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import GroupKFold, GroupShuffleSplit, StratifiedKFold, StratifiedShuffleSplit

POLICY_LABELS = {1: 'Carbon tax', 2: 'Clean-energy quota', 3: 'Carbon-free grid', 4: 'Medicare for All', 5: 'Public option',
                 6: 'Citizenship path', 7: 'Paid family leave', 8: '2% wealth tax', 9: 'More deportations', 10: 'Senior vouchers'}

# Twelve questions spanning the scales, used for answer paths and repeat patterns.
SELECTED = ['False Cons. self _1', 'False Cons. self _5', 'False Cons. self _9', 'nonseparabilty bene _1', 'nonseparabilty bene _3',
            'nonseparability ris _1', 'Omission bias ', 'Denominator neglect ', '1_Q295', '10_Q295', '20_Q295', '30_Q295']
# Twenty-eight questions spanning every group, used for the correlation structure.
CORRELATED = ([f'False Cons. self _{i}' for i in range(1, 11)] + [f'nonseparabilty bene _{i}' for i in range(1, 5)]
              + [f'nonseparability ris _{i}' for i in range(1, 5)] + ['Omission bias ', 'Denominator neglect ']
              + [f'{i}_Q295' for i in (1, 6, 11, 16, 21, 26, 31, 36)])
TRANSITION_PAIRS = [('False Cons. self _1', 'False Cons. self _2'), ('nonseparabilty bene _1', 'nonseparabilty bene _2'),
                    ('nonseparability ris _1', 'nonseparability ris _2')]

ANES_KEYS = ['republican_party', 'democratic_party', 'liberals', 'conservatives', 'muslims', 'gays_lesbians', 'christians',
             'asian_americans', 'black_americans', 'white_americans', 'jews']
ANES_NAMES = ['Republican Party', 'Democratic Party', 'Liberals', 'Conservatives', 'Muslims', 'Gays & lesbians', 'Christians',
              'Asian Americans', 'Black Americans', 'White Americans', 'Jews']
ANES_MODELS = [('haiku', 'Haiku'), ('ministral', 'Ministral'), ('qwen', 'Qwen'), ('gptoss', 'gpt-oss')]
AGENT_ITEMS = ['scale1', 'scale2', 'ratebrand_1', 'pulp_prefer', 'primaryshopper', 'shop_freq', 'buy_freq', 'familiarAI',
               'browserAI', 'usedAI', 'pastAI', 'ethicalAI_1']
AGENT_NAMES = ['Scale 1', 'Scale 2', 'Brand rating', 'Pulp prefer', 'Primary shopper', 'Shop frequency', 'Buy frequency',
               'Familiar with AI', 'Browser AI', 'Used AI', 'Past AI', 'AI ethics']


def _num(s):
    return pd.to_numeric(s, errors='coerce')


def _r(x, d=3):
    if isinstance(x, np.ndarray):
        return np.round(x.astype(float), d).tolist()
    return round(float(x), d)


# ----------------------------------------------------------------------------- Twin-2K panel
class Panel:
    """Complete-case Twin-2K answers as integer option indices, for people (H), twins (S) and an earlier wave (W)."""

    def __init__(self, ids, items, codes, idx, question_text):
        self.ids, self.items, self.codes, self.idx = ids, items, codes, idx
        self.n = len(ids)
        self.K = {c: len(codes[c]) for c in items}
        self.label, self.fam = {}, {}
        for c in items:
            tail = str(question_text[c]).replace('\n', ' ').split(' - ')[-1].strip(' ?')
            if c.startswith('False Cons. self'):
                self.fam[c], self.label[c] = 'Policy', POLICY_LABELS[int(c.split('_')[-1])]
            elif 'bene' in c:
                self.fam[c], self.label[c] = 'Benefit', tail.capitalize() + ': benefit'
            elif 'ris' in c and 'nonsep' in c:
                self.fam[c], self.label[c] = 'Risk', tail.capitalize() + ': risk'
            elif c.startswith('Omission'):
                self.fam[c], self.label[c] = 'Omission', 'Vaccine choice'
            elif c.startswith('Denominator'):
                self.fam[c], self.label[c] = 'Marbles', 'Marble trays'
            elif 'Q295' in c:
                self.fam[c], self.label[c] = 'Buy', 'Buy decision #' + c.split('_')[0]
            else:
                self.fam[c], self.label[c] = 'Other', c[:24]
        self.question = {c: str(question_text[c]).replace('\n', ' ') for c in items}

    def pos(self, k):
        """Answers as positions on the scale, 0 (lowest option) to 1 (highest)."""
        K = np.array([self.K[c] for c in self.items])
        return self.idx[k] / (K - 1)

    def dist(self, k, j):
        return np.bincount(self.idx[k][:, j], minlength=self.K[self.items[j]]) / self.n

    def entropy(self, k, j):
        p = self.dist(k, j)
        p = p[p > 0]
        return float(-(p * np.log(p)).sum() / math.log(self.K[self.items[j]]))

    def tvd(self, a, b, j):
        return float(0.5 * np.abs(self.dist(a, j) - self.dist(b, j)).sum())


def load_twin2k(files) -> Panel:
    """files: dict with 'human_wave4', 'synthetic', 'human_wave1_3' CSV paths (see scripts/inspect_twin2k.py)."""
    raw = {k: pd.read_csv(files[n], low_memory=False) for k, n in (('H', 'human_wave4'), ('S', 'synthetic'), ('W', 'human_wave1_3'))}
    q = raw['H'].iloc[0]                                     # first row holds the question text
    d = {k: v.iloc[1:].set_index('TWIN_ID') for k, v in raw.items()}
    ids = d['H'].index.intersection(d['S'].index).intersection(d['W'].index)
    items = []
    for c in d['H'].columns:
        cols = [_num(d[k].loc[ids, c]) for k in 'HSW']
        if any(x.notna().mean() < 0.98 for x in cols):
            continue
        if 2 <= cols[0].nunique() <= 11:                       # closed-form questions only
            items.append(c)
    M = {k: pd.DataFrame({c: _num(d[k].loc[ids, c]) for c in items}) for k in 'HSW'}
    ok = (M['H'].notna().all(axis=1) & M['S'].notna().all(axis=1) & M['W'].notna().all(axis=1)).values
    codes = {c: sorted(set().union(*[set(M[k].loc[ok, c].unique()) for k in 'HSW'])) for c in items}
    idx = {k: np.stack([M[k].loc[ok, c].map({v: i for i, v in enumerate(codes[c])}).values.astype(int) for c in items], axis=1) for k in 'HSW'}
    return Panel(np.array(ids)[ok], items, codes, idx, q)


# ----------------------------------------------------------------------------- spread
def item_table(p: Panel) -> list[dict]:
    rows = []
    for j, c in enumerate(p.items):
        rows.append(dict(item=c, label=p.label[c], fam=p.fam[c], K=p.K[c], codes=[int(x) for x in p.codes[c]],
                         eH=_r(p.entropy('H', j)), eS=_r(p.entropy('S', j)), eW=_r(p.entropy('W', j)),
                         tS=_r(p.tvd('H', 'S', j), 4), tW=_r(p.tvd('H', 'W', j), 4),
                         dH=_r(p.dist('H', j), 4), dS=_r(p.dist('S', j), 4), dW=_r(p.dist('W', j), 4),
                         flip=int(np.argmax(p.dist('H', j)) != np.argmax(p.dist('S', j)))))
    return rows


def group_means(rows: list[dict]) -> dict:
    out = {}
    for name, fams in (('policy', ['Policy']), ('benrisk', ['Benefit', 'Risk']), ('buy', ['Buy'])):
        sel = [r for r in rows if r['fam'] in fams]
        out[name] = dict(n=len(sel), gapS=float(np.mean([r['tS'] for r in sel])), gapW=float(np.mean([r['tW'] for r in sel])))
    return out


def response_style(p: Panel, bins: int = 14) -> dict:
    """Share of answers at an end of the scale and at the exact middle, per respondent."""
    K = np.array([p.K[c] for c in p.items])

    def styles(k):
        X = p.idx[k]
        big, odd = K >= 3, (K >= 3) & (K % 2 == 1)
        return ((X == 0) | (X == K - 1))[:, big].mean(axis=1), (X == (K - 1) // 2)[:, odd].mean(axis=1)
    SH, SS = styles('H'), styles('S')
    xmax = float(np.ceil(max(SH[0].max(), SS[0].max()) * 20) / 20)
    ymax = float(np.ceil(max(SH[1].max(), SS[1].max()) * 20) / 20)
    hist = lambda S: np.histogram2d(S[0], S[1], bins=bins, range=[[0, xmax], [0, ymax]])[0] / p.n
    return dict(B=bins, xmax=xmax, ymax=ymax, H=_r(hist(SH), 4), S=_r(hist(SS), 4),
                meanH=[_r(SH[0].mean(), 4), _r(SH[1].mean(), 4)], meanS=[_r(SS[0].mean(), 4), _r(SS[1].mean(), 4)])


# ----------------------------------------------------------------------------- structure
def transitions(p: Panel, min_n: int = 20) -> list[dict]:
    """Where the second answer lands given the first. Rows with fewer than min_n people on either side are None."""
    out = []
    for a, b in TRANSITION_PAIRS:
        ja, jb, Ka, Kb = p.items.index(a), p.items.index(b), p.K[a], p.K[b]
        M, cnt = {}, {}
        for k in 'HSW':
            J = np.zeros((Ka, Kb))
            np.add.at(J, (p.idx[k][:, ja], p.idx[k][:, jb]), 1)
            cnt[k] = J
            rs = J.sum(axis=1, keepdims=True)
            M[k] = np.divide(J, rs, out=np.zeros_like(J), where=rs > 0)
        ok = [(cnt['H'].sum(1)[i] >= min_n and cnt['S'].sum(1)[i] >= min_n) for i in range(Ka)]
        rows = lambda m: [[round(float(v), 3) for v in m[i]] if ok[i] else None for i in range(Ka)]
        out.append(dict(a=p.label[a], b=p.label[b], Ka=Ka, Kb=Kb, codesA=[int(x) for x in p.codes[a]], codesB=[int(x) for x in p.codes[b]],
                        H=rows(M['H']), S=rows(M['S']), W=rows(M['W']), nH=[int(x) for x in cnt['H'].sum(1)], nS=[int(x) for x in cnt['S'].sum(1)],
                        madS=float(np.abs(M['H'] - M['S'])[ok].mean()), madW=float(np.abs(M['H'] - M['W'])[ok].mean())))
    return out


def correlations(p: Panel) -> dict:
    sel = [p.items.index(c) for c in CORRELATED]
    m = len(sel)
    C = {}
    for k in 'HSW':
        c = pd.DataFrame(p.pos(k)[:, sel]).rank().corr().fillna(0).values.copy()
        np.fill_diagonal(c, 1.0)
        C[k] = c
    d = 1 - np.abs(C['H'])
    np.fill_diagonal(d, 0)
    order = [int(i) for i in leaves_list(linkage(squareform((d + d.T) / 2, checks=False), 'average'))]
    off = ~np.eye(m, dtype=bool)
    eig = {k: np.sort(np.linalg.eigvalsh(C[k]))[::-1] / m for k in 'HSW'}
    return dict(labels=[p.label[p.items[j]] for j in sel], order=order, H=_r(C['H'], 2), S=_r(C['S'], 2), W=_r(C['W'], 2),
                eig={k: _r(eig[k][:12], 4) for k in 'HSW'},
                mabs={k: float(np.abs(C[k][off]).mean()) for k in 'HSW'}, pc1={k: float(eig[k][0]) for k in 'HSW'},
                dist={'S': float(np.abs(C['H'] - C['S'])[off].mean()), 'W': float(np.abs(C['H'] - C['W'])[off].mean())})


def respondent_map(p: Panel, bins: int = 30) -> dict:
    """People and twins on one principal-component map; the earlier wave is projected on the same map as a reference."""
    XH, XS, XW = p.pos('H'), p.pos('S'), p.pos('W')
    pooled = np.vstack([XH, XS])
    mu, sd = pooled.mean(0), pooled.std(0) + 1e-9
    pca = PCA(2).fit((pooled - mu) / sd)
    P = pca.transform((pooled - mu) / sd)
    PH, PS, PW = P[:p.n], P[p.n:], pca.transform((XW - mu) / sd)
    lo, hi = np.percentile(P, 0.5, axis=0), np.percentile(P, 99.5, axis=0)
    h2 = lambda Q: np.histogram2d(Q[:, 0], Q[:, 1], bins=bins, range=[[lo[0], hi[0]], [lo[1], hi[1]]])[0] / p.n
    hh, hs, hw = h2(PH), h2(PS), h2(PW)
    overlap = lambda a, b: float(np.minimum(a / a.sum(), b / b.sum()).sum())
    G = 7
    ix = np.clip(((PH[:, 0] - lo[0]) / (hi[0] - lo[0]) * G).astype(int), 0, G - 1)
    iy = np.clip(((PH[:, 1] - lo[1]) / (hi[1] - lo[1]) * G).astype(int), 0, G - 1)
    arrows = []
    for i in range(G):
        for j in range(G):
            mk = (ix == i) & (iy == j)
            if mk.sum() >= 12:
                arrows.append(dict(cx=(i + .5) / G, cy=(j + .5) / G, n=int(mk.sum()),
                                   dx=_r((PS[mk, 0] - PH[mk, 0]).mean() / (hi[0] - lo[0]), 4), dy=_r((PS[mk, 1] - PH[mk, 1]).mean() / (hi[1] - lo[1]), 4)))
    return dict(B=bins, H=_r(hh, 5), S=_r(hs, 5), evr=_r(pca.explained_variance_ratio_, 3), arrows=arrows, G=G,
                overlapS=overlap(hh, hs), overlapW=overlap(hh, hw), spread=[float(PS[:, i].std() / PH[:, i].std()) for i in (0, 1)])


# ----------------------------------------------------------------------------- consistency
def patterns(p: Panel) -> dict:
    sel = [p.items.index(c) for c in SELECTED]
    out, seen = {}, {}
    for k in 'HSW':
        cnt = Counter(tuple(r) for r in p.idx[k][:, sel])
        vals = np.array(sorted(cnt.values(), reverse=True))
        pr = vals / vals.sum()
        cum = np.cumsum(pr)
        ks = sorted(set(np.unique(np.round(np.logspace(0, math.log10(len(cum)), 120))).astype(int)))
        out[k] = dict(curve=[[int(q), _r(cum[q - 1], 4)] for q in ks], distinct=int(len(vals)), eff=_r(math.exp(-(pr * np.log(pr)).sum()), 1), top=int(vals[0]))
        seen[k] = set(cnt)
    out['ovlS'] = float(np.mean([tuple(r) in seen['H'] for r in p.idx['S'][:, sel]]))
    out['ovlW'] = float(np.mean([tuple(r) in seen['H'] for r in p.idx['W'][:, sel]]))
    out['n'] = p.n
    return out


def agreement(p: Panel) -> dict:
    """Share of a person's answers that match their wave-4 answers, for the twin and for their own earlier wave."""
    agS, agW = (p.idx['S'] == p.idx['H']).mean(axis=1), (p.idx['W'] == p.idx['H']).mean(axis=1)
    m = len(p.items)
    chS = float(np.mean([np.sum(p.dist('H', j) * p.dist('S', j)) for j in range(m)]))
    chW = float(np.mean([np.sum(p.dist('H', j) * p.dist('W', j)) for j in range(m)]))
    pos = {k: p.pos(k) for k in 'HSW'}

    def calib(k):
        a, b = np.round(pos['H'] * 10).astype(int).ravel(), np.round(pos[k] * 10).astype(int).ravel()
        J = np.zeros((11, 11))
        np.add.at(J, (a, b), 1)
        rs = J.sum(axis=1, keepdims=True)
        return np.divide(J, rs, out=np.zeros_like(J), where=rs > 0)
    return dict(histS=_r(np.histogram(agS, bins=30, range=(0, 1))[0] / p.n, 4), histW=_r(np.histogram(agW, bins=30, range=(0, 1))[0] / p.n, 4),
                calS=_r(calib('S'), 3), calW=_r(calib('W'), 3), meanS=float(agS.mean()), meanW=float(agW.mean()),
                chanceS=chS, chanceW=chW, kappaS=float((agS.mean() - chS) / (1 - chS)), kappaW=float((agW.mean() - chW) / (1 - chW)),
                better=float((agS > agW).mean()))


# ----------------------------------------------------------------------------- detectability
def _clf():
    return HistGradientBoostingClassifier(max_iter=150, learning_rate=0.08, max_depth=4, random_state=0)


def oof_auc(X, y, groups=None):
    """Out-of-fold AUC and ROC curve (101-point grid). Groups keep a person and their twin in the same fold."""
    pr = np.zeros(len(y))
    cv = GroupKFold(5) if groups is not None else StratifiedKFold(5, shuffle=True, random_state=0)
    for tr, te in cv.split(X, y, groups):
        pr[te] = _clf().fit(X[tr], y[tr]).predict_proba(X[te])[:, 1]
    fpr, tpr, _ = roc_curve(y, pr)
    return float(roc_auc_score(y, pr)), np.interp(np.linspace(0, 1, 101), fpr, tpr)


def shuffled_auc(X, y, seed=3):
    """AUC after shuffling every question independently within each class: keeps each question's distribution, removes how answers go together."""
    rg = np.random.default_rng(seed)
    Xs = X.copy()
    for cls in (0, 1):
        idx = np.where(y == cls)[0]
        for j in range(X.shape[1]):
            Xs[idx, j] = X[rg.permutation(idx), j]
    return oof_auc(Xs, y, None)[0]


def question_importance(X, y, names, groups=None, top=8):
    """Increase in held-out log loss when one question is shuffled."""
    sp = (GroupShuffleSplit(1, test_size=0.25, random_state=0).split(X, y, groups) if groups is not None
          else StratifiedShuffleSplit(1, test_size=0.25, random_state=0).split(X, y))
    tr, te = next(iter(sp))
    r = permutation_importance(_clf().fit(X[tr], y[tr]), X[te], y[te], scoring='neg_log_loss', n_repeats=5, random_state=0)
    o = np.argsort(-r.importances_mean)[:top]
    return [[names[i], _r(r.importances_mean[i], 4)] for i in o]


def _entry(name, group, X, y, groups, **extra):
    auc, roc = oof_auc(X, y, groups)
    return dict(name=name, group=group, auc=_r(auc, 4), roc=_r(roc, 3), aucMarg=_r(shuffled_auc(X, y), 4),
                nH=int((y == 0).sum()), nS=int((y == 1).sum()), **extra)


def detect_twin2k(p: Panel):
    n = p.n
    y = np.r_[np.zeros(n), np.ones(n)]
    g = np.r_[p.ids, p.ids]
    Xs = np.vstack([p.idx['H'], p.idx['S']]).astype(float)
    Xw = np.vstack([p.idx['H'], p.idx['W']]).astype(float)
    res = [_entry('Twin-2K: GPT-4.1-mini', 'twin', Xs, y, g), _entry('Control: same people, earlier wave', 'control', Xw, y, g)]
    return res, question_importance(Xs, y, [p.label[c] for c in p.items], g)


def load_anes(calls_csv, human_csv, n=2500, seed=7):
    """Condition B (narrative persona), draw 0, valid calls only; respondents with a valid answer from every model."""
    cols = ['thermometer_' + k for k in ANES_KEYS]
    hb = pd.read_csv(human_csv)
    hp = hb.pivot(index='external_key', columns='thermometer', values='human_value')[cols].dropna()
    calls = pd.read_csv(calls_csv)
    f = calls[(calls.condition == 'B') & (calls.block == 'full') & (calls.valid)]
    syn = {m: f[f.model == m].drop_duplicates('external_key').set_index('external_key')[cols].dropna() for m, _ in ANES_MODELS}
    ids = set(hp.index)
    for m in syn:
        ids &= set(syn[m].index)
    ids = np.array(sorted(ids))
    ids = ids[np.random.default_rng(seed).choice(len(ids), size=min(n, len(ids)), replace=False)]
    return hp.loc[ids].values.astype(float), {nm: syn[m].loc[ids].values.astype(float) for m, nm in ANES_MODELS}, ids


def detect_anes(human, syn, ids):
    res, imp = [], None
    r5 = lambda X: float((np.round(X) % 5 == 0).mean())
    for nm, Xs in syn.items():
        X = np.vstack([human, Xs])
        y = np.r_[np.zeros(len(human)), np.ones(len(Xs))]
        g = np.r_[ids, ids]
        binned = oof_auc(np.round(X / 10) * 10, y, g)[0]
        res.append(_entry(f'ANES: {nm}', 'anes', X, y, g, aucBinned=_r(binned, 4), r5H=_r(r5(human), 3), r5S=_r(r5(Xs), 3)))
        if nm == 'Haiku':
            imp = question_importance(X, y, ANES_NAMES, g)
    return res, imp


def load_agents(human_csvs, agent_csvs):
    """People (in person) against autonomous agent runs. Human-assisted runs are excluded."""
    H = pd.concat([pd.read_csv(f, low_memory=False) for f in human_csvs], ignore_index=True)
    A = pd.concat([pd.read_csv(f, low_memory=False) for f in agent_csvs], ignore_index=True)
    return (pd.DataFrame({c: _num(H[c]) for c in AGENT_ITEMS}).dropna().values.astype(float),
            pd.DataFrame({c: _num(A[c]) for c in AGENT_ITEMS}).dropna().values.astype(float))


def detect_agents(H, A):
    X = np.vstack([H, A])
    y = np.r_[np.zeros(len(H)), np.ones(len(A))]
    return [_entry('Browser AI agents', 'agents', X, y, None)], question_importance(X, y, AGENT_NAMES, None)


def sample_paths(p: Panel, n=400, seed=20261115):
    """Random sample of respondents' selected answers as option indices (no identifiers)."""
    pick = np.random.default_rng(seed).choice(p.n, size=min(n, p.n), replace=False)
    sel = [p.items.index(c) for c in SELECTED]
    return dict(items=[dict(label=p.label[c], K=p.K[c]) for c in SELECTED],
                H=p.idx['H'][pick][:, sel].tolist(), S=p.idx['S'][pick][:, sel].tolist(), n_all=p.n)
