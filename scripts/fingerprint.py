"""Compute the response-fingerprint results and figures from public data.

    python -m scripts.fingerprint                 # all three sources, about 30 MB of downloads
    python -m scripts.fingerprint --twin-only     # Twin-2K only, about 12 MB

Writes artifacts/fingerprint/data.json (every number the post quotes), explorer.json
(the data behind the interactive figures) and artifacts/fingerprint/figures/*.svg. Downloads are pinned to immutable
revisions and cached under data/ (git-ignored). Nothing here needs a credential.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np

from kernsignal import fingerprint as fp
from kernsignal.fingerprint_explorer import explorer_data
from kernsignal.fingerprint_figures import write_figures
from scripts.inspect_twin2k import obtain

TWIN_REVISION = 'f883165a3026fde855dfd448e0cd16443ab257b6'   # LLM-Digital-Twin/Twin-2K-500, CC BY 4.0
ANES_REPO, ANES_SHA = 'fredrabelo/prompt-synthetic-fidelity', '1d96317e74a9b39d0a2f83e0cc16437fd37a9ca2'   # MIT
ZHANG_REPO, ZHANG_SHA = 'grvcezhang/ZhangEtAl2026_EstimatingAIAgentSurveyThreat', '46f8d1e366903badfccec2aa3102e30c71da8445'   # CC BY 4.0
ZHANG_DIR = 'Data + Analysis Code - Anonymized'
ZHANG_HUMAN = [('Human In-Person Data', f'ZhangEtAl_AIDetection_HumanInPerson_Mindworks_Ver{v}_Public.csv') for v in (1, 2)]
# General-prompt and enhanced-prompt autonomous runs; the human-assisted runs are left out on purpose.
ZHANG_AGENTS = ([('General Prompt Data', f'ZhangEtAl_AIDetection_AIAgent_{a}_GeneralPrompt_Public.csv') for a in ('Atlas', 'Comet', 'Manus')]
                + [('Enhanced Prompt Data', f'ZhangEtAl_AIDetection_AIAgent_{a}_Enhanced_Autonomous_Public.csv') for a in ('Atlas', 'Comet', 'Manus')])


def fetch(url: str, dest: Path) -> Path:
    if not dest.exists():
        dest.parent.mkdir(parents=True, exist_ok=True)
        print(f'downloading {dest.name}', file=sys.stderr)
        urllib.request.urlretrieve(url, dest)
    return dest


def raw(repo, sha, path):
    return f'https://raw.githubusercontent.com/{repo}/{sha}/' + urllib.parse.quote(path)


def pct(v, d=0):
    return f'{v * 100:.{d}f}'


def make_facts(r: dict) -> dict:
    rows, g, cor, mp, pt, ag = r['items'], r['groups'], r['corr'], r['map'], r['patterns'], r['agree']
    tS = np.array([x['tS'] for x in rows])
    tW = np.array([x['tW'] for x in rows])
    eH = np.array([x['eH'] for x in rows])
    eS = np.array([x['eS'] for x in rows])
    sel = [x for x in rows if x['item'] in fp.SELECTED]
    st = r['style']
    f = dict(n_twins=f"{r['n']:,}", m=str(len(rows)), ent_h=f'{eH.mean():.2f}', ent_s=f'{eS.mean():.2f}',
             ent_narrower=str(int((eS < eH).sum())), tvd_s=f'{tS.mean():.2f}', tvd_w=f'{tW.mean():.2f}',
             n_policy=str(g['policy']['n']), n_benrisk=str(g['benrisk']['n']), tvd_above=str(int((tS > tW).sum())), tvd12=f"{np.mean([x['tS'] for x in sel]):.2f}",
             gap_policy=f"{g['policy']['gapS']:.2f}", gap_benrisk=f"{g['benrisk']['gapS']:.2f}", gap_buy=f"{g['buy']['gapS']:.2f}",
             gapw_buy=f"{g['buy']['gapW']:.3f}", ratio_buy=f"{g['buy']['gapS'] / g['buy']['gapW']:.0f}", n_buy=str(g['buy']['n']),
             ext_h=pct(st['meanH'][0]), ext_s=pct(st['meanS'][0]), mid_h=pct(st['meanH'][1]), mid_s=pct(st['meanS'][1]),
             trans_mean=f"{np.mean([t['madS'] for t in r['trans']]) * 100:.1f}", trans_w=f"{np.mean([t['madW'] for t in r['trans']]) * 100:.1f}",
             mabs_h=f"{cor['mabs']['H']:.2f}", mabs_s=f"{cor['mabs']['S']:.2f}", mabs_w=f"{cor['mabs']['W']:.2f}",
             pc1_h=pct(cor['pc1']['H']), pc1_s=pct(cor['pc1']['S']), cd_s=f"{cor['dist']['S']:.2f}", cd_w=f"{cor['dist']['W']:.2f}",
             overlap=pct(mp['overlapS']), overlap_w=pct(mp['overlapW']), sp1=f"{mp['spread'][0]:.2f}", sp2=f"{mp['spread'][1]:.2f}",
             dist_h=f"{pt['H']['distinct']:,}", dist_s=f"{pt['S']['distinct']:,}", ovl=pct(pt['ovlS'], 1), ovl_w=pct(pt['ovlW'], 1),
             ag_s=pct(ag['meanS']), ag_w=pct(ag['meanW']), ch_s=pct(ag['chanceS']), ch_w=pct(ag['chanceW']),
             kap_s=f"{ag['kappaS']:.2f}", kap_w=f"{ag['kappaW']:.2f}", ag_better=pct(ag['better']))
    d = r.get('detect')
    if d:
        res = d['res']
        syn = [x for x in res if x['group'] != 'control']
        f.update(auc_min=f"{min(x['auc'] for x in syn):.3f}", auc_max=f"{max(x['auc'] for x in syn):.3f}", auc_ctrl=f"{res[1]['auc']:.3f}",
                 marg_min=f"{min(x['aucMarg'] for x in syn):.3f}", marg_max=f"{max(x['aucMarg'] for x in syn):.3f}", marg_ctrl=f"{res[1]['aucMarg']:.3f}",
                 n_sources=str(len(syn)))
        top = d['imp']['twin'][:3]
        f['top_q'] = f'{top[0][0]}, {top[1][0]} and {top[2][0]}'
        anes = [x for x in res if x['group'] == 'anes']
        if anes:
            f.update(anes_n=f"{anes[0]['nH']:,}", anes_bin_min=f"{min(x['aucBinned'] for x in anes):.3f}")
        ags = [x for x in res if x['group'] == 'agents']
        if ags:
            f.update(ag_nh=f"{ags[0]['nH']:,}", ag_na=f"{ags[0]['nS']:,}")
    return f


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default='artifacts/fingerprint')
    ap.add_argument('--data', default='data/fingerprint', help='cache for ANES and agent downloads')
    ap.add_argument('--twin-dir', default='data/twin2k', help='cache for Twin-2K (shared with scripts.twin2k_benchmark)')
    ap.add_argument('--twin-only', action='store_true', help='skip the ANES and browser-agent comparisons')
    a = ap.parse_args(argv)
    out, data = Path(a.out), Path(a.data)
    out.mkdir(parents=True, exist_ok=True)

    p = fp.load_twin2k(obtain(Path(a.twin_dir), TWIN_REVISION))
    print(f'Twin-2K: {p.n} people with a complete answer on {len(p.items)} closed-form questions', file=sys.stderr)
    r = dict(n=p.n, items=fp.item_table(p), style=fp.response_style(p), trans=fp.transitions(p), corr=fp.correlations(p),
             map=fp.respondent_map(p), patterns=fp.patterns(p), agree=fp.agreement(p), paths=fp.sample_paths(p))
    r['groups'] = fp.group_means(r['items'])

    res, imp = fp.detect_twin2k(p)
    anes = agents = None
    importance = {'twin': imp}
    if not a.twin_only:
        anes_dir = data / 'anes'
        calls = fetch(raw(ANES_REPO, ANES_SHA, 'data/calls.csv'), anes_dir / 'calls.csv')
        human = fetch(raw(ANES_REPO, ANES_SHA, 'data/human_benchmark.csv'), anes_dir / 'human_benchmark.csv')
        anes = fp.load_anes(calls, human)
        r_a, imp_a = fp.detect_anes(*anes)
        zd = data / 'zhang'
        get = lambda pairs: [fetch(raw(ZHANG_REPO, ZHANG_SHA, f'{ZHANG_DIR}/{d}/{n}'), zd / n) for d, n in pairs]
        agents = fp.load_agents(get(ZHANG_HUMAN), get(ZHANG_AGENTS))
        r_z, imp_z = fp.detect_agents(*agents)
        res += r_a + r_z
        importance.update(anes=imp_a, agents=imp_z)
    r['detect'] = dict(res=res, imp=importance)
    r['facts'] = make_facts(r)
    r['sources'] = dict(twin2k=f'LLM-Digital-Twin/Twin-2K-500@{TWIN_REVISION}', anes=f'{ANES_REPO}@{ANES_SHA}', zhang=f'{ZHANG_REPO}@{ZHANG_SHA}')

    (out / 'data.json').write_text(json.dumps(r, separators=(',', ':'), allow_nan=False))
    (out / 'explorer.json').write_text(json.dumps(explorer_data(r, p, anes, agents), separators=(',', ':'), allow_nan=False).replace('</', '<\\/'))
    write_figures(r, out / 'figures')
    print(json.dumps(r['facts'], indent=1))
    print(f'wrote {out}/data.json and figures', file=sys.stderr)


if __name__ == '__main__':
    main()
