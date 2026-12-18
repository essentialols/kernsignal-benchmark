"""Data for the interactive figures in the post: the dict D that docs/fingerprint/explorer.js reads.

Pure functions of the results from kernsignal.fingerprint plus the answer matrices of the other two sources.
Only anonymised answer codes leave this module: no respondent ids, no free text.
"""
from __future__ import annotations

import numpy as np

from kernsignal import fingerprint as fp

TWIN_SHORT = {
    'False Cons. self _1': ['Carbon', 'tax'], 'False Cons. self _5': ['Public', 'option'], 'False Cons. self _9': ['Deport', 'more'],
    'nonseparabilty bene _1': ['Bicycles', 'benefit'], 'nonseparabilty bene _3': ['Chem.', 'benefit'],
    'nonseparability ris _1': ['Bicycles', 'risk'], 'Omission bias ': ['Vaccine', 'choice'], 'Denominator neglect ': ['Marble', 'trays'],
    '1_Q295': ['Buy', '#1'], '10_Q295': ['Buy', '#10'], '20_Q295': ['Buy', '#20'], '30_Q295': ['Buy', '#30']}
ANES_SHORT = [['Republican', 'Party'], ['Democratic', 'Party'], ['Liberals'], ['Conservatives'], ['Muslims'], ['Gays &', 'lesbians'],
              ['Christians'], ['Asian', 'Americans'], ['Black', 'Americans'], ['White', 'Americans'], ['Jews']]
AGENT_SHORT = [['Scale 1'], ['Scale 2'], ['Brand', 'rating'], ['Pulp', 'prefer'], ['Primary', 'shopper'], ['Shop', 'freq.'], ['Buy', 'freq.'],
               ['Familiar', 'with AI'], ['Browser', 'AI'], ['Used', 'AI'], ['Past', 'AI'], ['AI', 'ethics']]
AGENT_Q = ['Scale 1 item (-3 to 3)', 'Scale 2 item (-3 to 3)', 'Brand rating (1 to 7)', 'Which pulp option the respondent prefers',
           'Whether the respondent is the primary shopper', 'How often the respondent shops', 'How often the respondent buys', 'Familiar with AI',
           'Has used a browser AI', 'How much the respondent has used AI', 'Used AI in the past', 'AI ethics rating (0 to 6)']
ANES_WHO = ['the Republican Party', 'the Democratic Party', 'liberals', 'conservatives', 'Muslims', 'gays and lesbians', 'Christians',
            'Asian Americans', 'Black Americans', 'White Americans', 'Jews']
BIN_TABLE = {2: [0, 1], 3: [0, 1, 2], 4: [0, 0, 1, 1], 5: [0, 0, 1, 2, 2], 6: [0, 0, 1, 1, 2, 2], 7: [0, 0, 1, 1, 1, 2, 2]}


def bin_scheme(k: int) -> tuple[list[str], list[int]]:
    """Low / mid / high grouping of the k options of a closed-form scale, for the branching tree."""
    m = BIN_TABLE.get(k, [min(2, int(3 * i / k)) for i in range(k)])
    nb = max(m) + 1
    labels = ['opt 1', 'opt 2'] if k == 2 else (['low', 'high'] if nb == 2 else ['low', 'mid', 'high'])
    return labels, m


def _tree_closed(axes_k: list[int], picks: list[int]) -> list[dict]:
    out = []
    for a in picks:
        labels, m = bin_scheme(axes_k[a])
        out.append(dict(axis=a, labels=labels, map=m))
    return out


def _question_text(p: fp.Panel, c: str) -> str:
    tail = p.question[c].split(' - ')[-1].strip(' ?')
    if c.startswith('False Cons'):
        return f'Support or oppose: {tail}. Five-point scale.'
    if 'bene' in c:
        return f'Rate {tail} from not at all beneficial to extremely beneficial. Seven-point scale.'
    if 'ris' in c and 'nonsep' in c:
        return f'Rate {tail} from not at all risky to extremely risky. Seven-point scale.'
    if c.startswith('Omission'):
        return 'Take a vaccine that carries its own small risk, or not, against a 10% chance of dying from the flu.'
    if c.startswith('Denominator'):
        return 'Draw from a large tray or a small tray of marbles to win a prize.'
    return f'Would you buy the product at the price shown? Question {c.split("_")[0]} of 40. Yes or no.'


def twin_dataset(p: fp.Panel, paths: dict) -> dict:
    axes = [dict(label=' '.join(TWIN_SHORT[c]), short=TWIN_SHORT[c], cont=False, q=_question_text(p, c), codes=[int(x) for x in p.codes[c]])
            for c in fp.SELECTED]
    n = len(paths['H'])
    return dict(title='Human vs synthetic response fingerprints',
                intro='The same survey, answered by real people and by a language model playing their digital twin. Each line follows one respondent from question to question.',
                foot=f"Twin-2K-500: human wave-4 answers against GPT-4.1-mini simulated answers built from the same participants. {n} of {paths['n_all']:,} twins with a complete answer on every question shown here are sampled at random; only closed-form items are drawn.",
                axes=axes, panels=[dict(name='Human', sub=f'n = {n}', rows=paths['H']),
                                   dict(name='GPT-4.1-mini synthetic twins', sub=f'n = {n}, built from the same participants', rows=paths['S'])],
                tree=_tree_closed([len(a['codes']) for a in axes], [0, 3, 6, 7]), side=['Human', 'GPT-4.1-mini'])


def anes_dataset(h: np.ndarray, syn: dict, ids, n: int = 300, seed: int = 20261115) -> dict:
    pick = np.random.default_rng(seed).choice(len(h), size=min(n, len(h)), replace=False)
    axes = [dict(label=' '.join(s), short=s, cont=True, q=f'Feeling toward {nm}, from 0 (cold) to 100 (warm).')
            for s, nm in zip(ANES_SHORT, ANES_WHO)]
    panels = [dict(name='Human', sub=f'n = {len(pick)}', rows=[[int(v) for v in r] for r in h[pick]])]
    for nm, M in syn.items():
        panels.append(dict(name=nm, sub='synthetic', rows=[[int(v) for v in r] for r in M[pick]]))
    return dict(title='Feeling-thermometer fingerprints, people vs four models',
                intro='Eleven 0 to 100 warmth ratings from real survey respondents, and from four language models given each respondent’s profile as a persona. The same respondents appear on every panel.',
                foot=f'American National Election Studies feeling thermometers (0 = cold, 100 = warm). {len(pick)} respondents sampled at random from the {len(h):,} used in the classifier test, all with a complete set of eleven ratings and a valid answer from every model; models see a narrative persona built from the respondent’s profile.',
                axes=axes, panels=panels,
                tree=[dict(axis=a, labels=['cool', 'mid', 'warm'], thresholds=[40, 60]) for a in (0, 1, 2)])


def agents_dataset(H: np.ndarray, A: np.ndarray, n_max: int = 400, seed: int = 20261115) -> dict:
    rg = np.random.default_rng(seed)
    n = min(n_max, len(H), len(A))
    ph, pa = rg.choice(len(H), size=n, replace=False), rg.choice(len(A), size=n, replace=False)
    codes = [sorted(set(H[:, j]) | set(A[:, j])) for j in range(H.shape[1])]
    idx = lambda M, pick: [[codes[j].index(v) for j, v in enumerate(row)] for row in M[pick]]
    axes = [dict(label=' '.join(s), short=s, cont=False, q=q, codes=[int(c) if float(c).is_integer() else float(c) for c in cd])
            for s, q, cd in zip(AGENT_SHORT, AGENT_Q, codes)]
    return dict(title='Human vs AI-agent response fingerprints',
                intro='One survey, completed in person by people and by browser AI agents. Each line follows one respondent from question to question.',
                foot=f'In-person human respondents against responses recorded from three browser AI agents (Atlas, Comet, Manus) running without human assistance, pooled. Respondents with a complete answer on every question shown are sampled at random, {n} per side; only closed-form items are drawn.',
                axes=axes, panels=[dict(name='Human, in person', sub=f'n = {n} of {len(H)}', rows=idx(H, ph)),
                                   dict(name='AI agents', sub=f'n = {n} of {len(A)}', rows=idx(A, pa))],
                tree=_tree_closed([len(a['codes']) for a in axes], [0, 2, 3, 4]))


def explorer_data(r: dict, p: fp.Panel, anes=None, agents=None) -> dict:
    """r is the results dict from scripts/fingerprint.py; anes = (h, syn, ids) and agents = (H, A), both optional."""
    sel = [p.items.index(c) for c in fp.SELECTED]
    f = dict(r['facts'])
    rows = r['items']
    gw = {k: r['groups'][k]['gapW'] for k in r['groups']}
    f.update(auc_twin=f"{r['detect']['res'][0]['auc']:.3f}", n_syn=f.get('n_sources', ''))
    f.update(ent_wider=str(int(sum(x['eS'] >= x['eH'] for x in rows))), flips=str(sum(x['flip'] for x in rows)),
             n_binary=str(sum(x['K'] == 2 for x in rows)), gapw_policy=f"{gw['policy']:.2f}", gapw_benrisk=f"{gw['benrisk']:.2f}")
    datasets = dict(twin=twin_dataset(p, r['paths']))
    if anes is not None:
        datasets['anes'] = anes_dataset(*anes)
    if agents is not None:
        datasets['agents'] = agents_dataset(*agents)
    m = dict(r['map'], overlap=r['map']['overlapS'])
    pt = dict(r['patterns'], ovl=r['patterns']['ovlS'])
    return dict(facts=f, datasets=datasets, items60=rows, twelve=sel, style=r['style'], trans=r['trans'], corr=r['corr'], pca=m,
                patterns=pt, agree=r['agree'], detect=r['detect'])
