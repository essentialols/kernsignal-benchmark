"""Offline tests for the response-fingerprint code, on a simulated panel with the Twin-2K question layout."""
import xml.etree.ElementTree as ET

import numpy as np
import pytest

from kernsignal import fingerprint as fp
from kernsignal.fingerprint_figures import FIGURES
from scripts.fingerprint import make_facts

N = 300


def _layout():
    items = {f'False Cons. self _{i}': 5 for i in range(1, 11)}
    items.update({f'nonseparabilty bene _{i}': 7 for i in range(1, 5)})
    items.update({f'nonseparability ris _{i}': 7 for i in range(1, 5)})
    items.update({'Omission bias ': 4, 'Denominator neglect ': 2})
    items.update({f'{i}_Q295': 2 for i in range(1, 41)})
    return items


def make_panel(seed=0, shrink=0.45):
    """People answer from a latent trait; twins answer from a weaker, narrower version of it."""
    rg = np.random.default_rng(seed)
    items = _layout()
    names = list(items)
    trait = rg.normal(size=N)

    def answers(strength, noise):
        out = []
        for c, K in items.items():
            z = strength * trait + rg.normal(scale=noise, size=N)
            out.append(np.clip(np.floor((z + 2.2) / 4.4 * K), 0, K - 1).astype(int))
        return np.stack(out, axis=1)
    idx = {'H': answers(0.5, 1.0), 'W': answers(0.5, 1.0), 'S': answers(0.9, shrink)}
    codes = {c: list(range(K)) for c, K in items.items()}
    text = {c: f'Question - {c}' for c in names}
    return fp.Panel(np.arange(N).astype(str), names, codes, idx, text)


@pytest.fixture(scope='module')
def panel():
    return make_panel()


def test_entropy_and_gap_basics(panel):
    j = panel.items.index('1_Q295')
    assert 0 <= panel.entropy('H', j) <= 1
    assert panel.tvd('H', 'H', j) == 0
    assert 0 < panel.tvd('H', 'S', j) <= 1
    assert abs(panel.dist('H', j).sum() - 1) < 1e-9


def test_uniform_answers_have_entropy_one():
    p = make_panel()
    j = p.items.index('Omission bias ')
    p.idx['H'][:, j] = np.arange(N) % 4
    assert p.entropy('H', j) > 0.99


def test_item_table_and_groups(panel):
    rows = fp.item_table(panel)
    assert len(rows) == 60
    assert {r['fam'] for r in rows} == {'Policy', 'Benefit', 'Risk', 'Omission', 'Marbles', 'Buy'}
    g = fp.group_means(rows)
    assert g['buy']['n'] == 40 and g['policy']['n'] == 10 and g['benrisk']['n'] == 8
    assert g['policy']['gapS'] > g['policy']['gapW']       # the narrower twin is farther from people than people are from themselves


def test_transitions_mark_sparse_rows_none(panel):
    p = make_panel()
    ja = p.items.index('False Cons. self _1')
    p.idx['S'][:, ja] = 0                                  # twins only ever give the lowest answer
    t = fp.transitions(p)[0]
    assert t['nS'] == [N, 0, 0, 0, 0]
    assert all(row is None for row in t['S'][1:])          # rows no twin ever gave are left out, not drawn as zeros
    assert all(row is None for row in t['H'][1:])          # and are left out of the human side too, so both sides use the same rows
    assert t['S'][0] is not None and t['nH'][0] >= 20


def test_agreement_chance_and_kappa(panel):
    a = fp.agreement(panel)
    assert 0 < a['chanceS'] < 1
    assert a['kappaS'] == pytest.approx((a['meanS'] - a['chanceS']) / (1 - a['chanceS']))
    same = make_panel()
    same.idx['S'] = same.idx['H'].copy()
    assert fp.agreement(same)['kappaS'] == pytest.approx(1.0)


def test_patterns_count_distinct(panel):
    pt = fp.patterns(panel)
    assert pt['H']['distinct'] <= N and pt['H']['top'] >= 1
    assert pt['H']['curve'][-1][1] == pytest.approx(1.0)


def test_correlations_and_map(panel):
    c = fp.correlations(panel)
    assert c['mabs']['S'] > c['mabs']['H']                 # the simulated twin is more tightly structured
    m = fp.respondent_map(panel)
    assert 0 <= m['overlapS'] <= 1 and 0 <= m['overlapW'] <= 1


def test_detection_separates_and_shuffle_removes_structure():
    rg = np.random.default_rng(1)
    X0 = rg.integers(0, 5, size=(400, 12)).astype(float)
    X1 = np.clip(X0 + rg.normal(scale=0.3, size=X0.shape).round() + 1, 0, 6)        # shifted copy: easy to separate
    X = np.vstack([X0, X1])
    y = np.r_[np.zeros(400), np.ones(400)]
    g = np.r_[np.arange(400), np.arange(400)]
    auc, roc = fp.oof_auc(X, y, g)
    assert auc > 0.95 and roc[-1] == 1 and roc[0] > 0.5 and (np.diff(roc) >= 0).all()   # roc[i] is TPR at FPR i/100
    same = np.vstack([X0, rg.integers(0, 5, size=(400, 12)).astype(float)])         # same distribution, no pairing
    assert fp.shuffled_auc(same, y) < 0.6


def test_figures_facts_and_json_safe(panel):
    r = dict(n=panel.n, items=fp.item_table(panel), style=fp.response_style(panel), trans=fp.transitions(panel), corr=fp.correlations(panel),
             map=fp.respondent_map(panel), patterns=fp.patterns(panel), agree=fp.agreement(panel), paths=fp.sample_paths(panel, n=50))
    r['groups'] = fp.group_means(r['items'])
    res, imp = fp.detect_twin2k(panel)
    r['detect'] = dict(res=res, imp={'twin': imp})
    facts = make_facts(r)
    assert facts['m'] == '60' and facts['n_buy'] == '40' and 0.3 <= float(facts['auc_ctrl']) <= 0.7 < float(facts['auc_max'])
    import json
    json.dumps(r, allow_nan=False)
    for name, fn in FIGURES.items():
        ET.fromstring(fn(r))                              # well-formed SVG


def test_explorer_data_and_post_builder(panel, tmp_path):
    import json
    from kernsignal.fingerprint_explorer import explorer_data
    from scripts.build_fingerprint_post import build
    r = dict(n=panel.n, items=fp.item_table(panel), style=fp.response_style(panel), trans=fp.transitions(panel), corr=fp.correlations(panel),
             map=fp.respondent_map(panel), patterns=fp.patterns(panel), agree=fp.agreement(panel), paths=fp.sample_paths(panel, n=50))
    r['groups'] = fp.group_means(r['items'])
    res, imp = fp.detect_twin2k(panel)
    r['detect'] = dict(res=res, imp={'twin': imp})
    r['facts'] = make_facts(r)
    d = explorer_data(r, panel)
    json.dumps(d, allow_nan=False)
    tw = d['datasets']['twin']
    assert len(tw['axes']) == 12 and len(d['twelve']) == 12 and len(tw['panels'][0]['rows']) == 50
    assert all(max(row[i] for row in tw['panels'][0]['rows']) < len(tw['axes'][i]['codes']) for i in range(12))   # rows are option indices
    assert {'ent_wider', 'flips', 'n_binary', 'gapw_policy', 'auc_twin'} <= set(d['facts'])
    (tmp_path / 'a.css').write_text('b{}')
    page = build('<p>{{f:m}}</p><span class="nums" data-f="n_buy"></span><style>{{asset:a.css}}</style><script>const D = {{explorer_data}};</script>',
                 r['facts'], json.dumps(d), tmp_path)
    assert '<p>60</p>' in page and '>40</span>' in page and 'b{}' in page and '{{' not in page
    with pytest.raises(KeyError):
        build('{{f:nope}}', r['facts'], '{}', tmp_path)
