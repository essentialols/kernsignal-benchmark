"""Static SVG figures for the response-fingerprint post. Pure functions of the results dict from scripts/fingerprint.py."""
from __future__ import annotations

import html
import math
from pathlib import Path

import numpy as np

BG, FG, FG2, FG3, GRID = '#131518', '#ebe8e2', '#bcb9b3', '#8e8c87', '#2b2d31'
HUMAN, SYNTH, RETEST = '#9ccbd8', '#e8a45c', '#6a98aa'
RAMP_BG = (19, 21, 24)
RGB = {'H': (156, 203, 216), 'S': (232, 164, 92), 'W': (106, 152, 170)}


def esc(t):
    return html.escape(str(t), quote=True)


def mix(key, t):
    t = min(1.0, max(0.0, t)) ** 0.62
    return 'rgb(%d,%d,%d)' % tuple(round(a + (b - a) * t) for a, b in zip(RAMP_BG, RGB[key]))


class Svg:
    def __init__(self, w, h, label):
        self.w, self.h, self.label, self.p = w, h, label, []

    def add(self, s):
        self.p.append(s)

    def rect(self, x, y, w, h, fill, rx=0, op=None):
        o = f' fill-opacity="{op}"' if op is not None else ''
        self.add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{max(w, 0):.1f}" height="{max(h, 0):.1f}" rx="{rx}" fill="{fill}"{o}/>')

    def line(self, x1, y1, x2, y2, stroke=GRID, sw=1, dash=None):
        d = f' stroke-dasharray="{dash}"' if dash else ''
        self.add(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{sw}"{d}/>')

    def circle(self, x, y, r, fill='none', stroke=None):
        s = f' stroke="{stroke}" stroke-width="1.8"' if stroke else ''
        self.add(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{fill}"{s}/>')

    def path(self, d, stroke=None, fill='none', sw=1.5, op=None, dash=None):
        s = f' stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round"' if stroke else ''
        o = f' stroke-opacity="{op}"' if op is not None else ''
        dd = f' stroke-dasharray="{dash}"' if dash else ''
        self.add(f'<path d="{d}" fill="{fill}"{s}{o}{dd}/>')

    def text(self, x, y, t, size=12, fill=FG2, anchor='start', weight=400, rot=None):
        r = f' transform="rotate({rot} {x:.1f} {y:.1f})"' if rot else ''
        self.add(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" text-anchor="{anchor}" font-weight="{weight}"{r}>{esc(t)}</text>')

    def render(self):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" role="img" aria-label="{esc(self.label)}" '
                f'font-family="\'Hanken Grotesk\',system-ui,sans-serif"><rect width="{self.w}" height="{self.h}" rx="10" fill="{BG}"/>' + ''.join(self.p) + '</svg>')


def legend(s, x, y, items):
    for c, t in items:
        s.rect(x, y - 9, 10, 10, c, 2)
        s.text(x + 16, y, t, 12, FG2)
        x += 22 + 7 * len(t)


# ---------------------------------------------------------------------------------------------- 1. answer paths
def fig_paths(r):
    P = r['paths']
    A, W, Hh = len(P['items']), 760, 410
    pw, gap, padL, padT, plot = 350, 30, 20, 44, 230
    rng = np.random.default_rng(11)
    s = Svg(W, Hh, 'One line per respondent through twelve questions, people and twins side by side')
    legend(s, 20, 20, [(HUMAN, 'People'), (SYNTH, 'GPT-4.1-mini twins')])
    for side, (key, col) in enumerate((('H', HUMAN), ('S', SYNTH))):
        x0 = padL + side * (pw + gap)
        xs = [x0 + 12 + i * (pw - 36) / (A - 1) for i in range(A)]
        for i, it in enumerate(P['items']):
            s.line(xs[i], padT, xs[i], padT + plot, GRID)
            s.text(xs[i] + 4, padT + plot + 12, it['label'].replace('Chemical plants', 'Chemicals'), 10.5, FG2, rot=90)
        rows = P[key]
        op = max(0.05, min(0.4, 26 / len(rows)))
        for row in rows:
            pts = [f'{xs[i]:.1f},{padT + (1 - v / (P["items"][i]["K"] - 1)) * plot + rng.uniform(-1.4, 1.4):.1f}' for i, v in enumerate(row)]
            s.path('M' + 'L'.join(pts), col, sw=1.1, op=round(op, 3))
        s.text(x0 + pw - 14, padT - 10, f'n = {len(rows)}', 11, FG3, 'end')
    s.text(4, padT + 4, 'high', 10, FG3)
    s.text(4, padT + plot, 'low', 10, FG3)
    return s.render()


# ---------------------------------------------------------------------------------------------- 2. spread
def fig_spread(r):
    rows = [x for x in r['items'] if x['fam'] != 'Buy']
    buy = [x for x in r['items'] if x['fam'] == 'Buy']
    m = lambda k: float(np.mean([x[k] for x in buy]))
    rows.append(dict(label=f'Buy decisions (average of {len(buy)})', eH=m('eH'), eS=m('eS'), eW=m('eW')))
    rows.sort(key=lambda x: -x['eH'])
    rh, W, lab, x0, pw, pt = 22, 760, 232, 252, 470, 52
    lo = 0.0
    s = Svg(W, pt + len(rows) * rh + 14, 'Normalised answer entropy per question, people against twins')
    legend(s, 20, 20, [(HUMAN, 'People'), (SYNTH, 'Twins')])
    s.circle(250, 15, 4.5, stroke=RETEST)
    s.text(260, 20, 'People, earlier wave', 12, FG2)
    X = lambda v: x0 + v * pw
    for v in (0, .25, .5, .75, 1):
        s.line(X(v), pt - 6, X(v), pt + len(rows) * rh, GRID)
        s.text(X(v), pt - 12, f'{v:g}', 11, FG3, 'middle')
    for i, x in enumerate(rows):
        y = pt + i * rh + rh / 2
        s.text(lab, y + 4, x['label'], 12, FG, 'end')
        s.line(X(x['eH']), y, X(x['eS']), y, '#6f6d68', 1.6)
        s.circle(X(x['eW']), y, 5, stroke=RETEST)
        s.circle(X(x['eH']), y, 4.4, HUMAN)
        s.circle(X(x['eS']), y, 4.4, SYNTH)
    return s.render()


def fig_gap(r):
    g = r['groups']
    names = [('policy', 'Policy (10)'), ('benrisk', 'Benefit and risk (8)'), ('buy', f"Purchase ({g['buy']['n']})")]
    W, H, pl, pt, pb = 760, 270, 60, 48, 52
    s = Svg(W, H, 'Gap between synthetic and human answer distributions by question group, with the earlier-wave gap')
    legend(s, 20, 20, [(SYNTH, 'Twins against people'), (RETEST, 'People, earlier wave against wave 4')])
    mx = 0.6
    Y = lambda v: pt + (1 - v / mx) * (H - pt - pb)
    for v in (0, .2, .4, .6):
        s.line(pl, Y(v), W - 20, Y(v), GRID)
        s.text(pl - 8, Y(v) + 4, f'{v:.1f}', 11, FG3, 'end')
    gw = (W - pl - 20) / len(names)
    for i, (k, nm) in enumerate(names):
        cx = pl + gw * (i + .5)
        for off, key, col in ((-34, 'gapS', SYNTH), (6, 'gapW', RETEST)):
            v = g[k][key]
            s.rect(cx + off, Y(v), 28, Y(0) - Y(v), col, 2)
            s.text(cx + off + 14, Y(v) - 6, f'{v:.2f}' if v >= .1 else f'{v:.3f}', 12, FG, 'middle', 600)
        s.text(cx, H - 22, nm, 12.5, FG, 'middle')
    s.text(14, pt + (H - pt - pb) / 2, 'total variation distance', 11, FG3, 'middle', rot=-90)
    return s.render()


# ---------------------------------------------------------------------------------------------- 3. structure
def fig_structure(r):
    c = r['corr']
    m = len(c['labels'])
    W, cs = 760, 10.5
    s = Svg(W, 560, 'Correlation between 28 questions for people and for twins, and variance carried by each principal component')
    legend(s, 20, 20, [(HUMAN, 'People'), (SYNTH, 'Twins'), (RETEST, 'People, earlier wave')])
    for side, (key, nm) in enumerate((('H', 'People'), ('S', 'Twins'))):
        x0 = 20 + side * 360
        s.text(x0, 46, f"{nm}: mean absolute correlation {c['mabs'][key]:.2f}", 12.5, FG, weight=600)
        for a, i in enumerate(c['order']):
            for b, j in enumerate(c['order']):
                s.rect(x0 + b * cs, 56 + a * cs, cs - .6, cs - .6, mix(key, min(1, abs(c[key][i][j]) / .8)))
    top = 56 + m * cs + 34
    pl, pw, ph = 70, 640, 120
    mx = max(max(c['eig'][k]) for k in 'HSW') * 1.1
    X = lambda i: pl + i / (len(c['eig']['H']) - 1) * pw
    Y = lambda v: top + (1 - v / mx) * ph
    s.text(20, top - 10, 'Share of variation carried by each principal component of the 28 questions', 12.5, FG, weight=600)
    for v in (0, .1, .2, .3):
        if v <= mx:
            s.line(pl, Y(v), pl + pw, Y(v), GRID)
            s.text(pl - 8, Y(v) + 4, f'{v * 100:.0f}%', 11, FG3, 'end')
    for k, col, dash in (('W', RETEST, '5 4'), ('H', HUMAN, None), ('S', SYNTH, None)):
        s.path('M' + 'L'.join(f'{X(i):.1f},{Y(v):.1f}' for i, v in enumerate(c['eig'][k])), col, sw=2.2, dash=dash)
        for i, v in enumerate(c['eig'][k]):
            s.circle(X(i), Y(v), 2.8, col)
    for i in range(len(c['eig']['H'])):
        s.text(X(i), top + ph + 18, str(i + 1), 11, FG3, 'middle')
    s.text(pl + pw / 2, top + ph + 36, 'principal component', 11.5, FG2, 'middle')
    return s.render()


# ---------------------------------------------------------------------------------------------- 4. consistency
def fig_consistency(r):
    pt, ag = r['patterns'], r['agree']
    W, H = 760, 336
    s = Svg(W, H, 'Coverage by the most common answer patterns, and agreement with the same person')
    legend(s, 20, 20, [(HUMAN, 'People'), (SYNTH, 'Twins'), (RETEST, 'People, earlier wave')])
    pw, ptp, ph = 300, 66, 200
    n = pt['n']
    X = lambda k: 52 + math.log10(k) / math.log10(n) * pw
    Y = lambda v: ptp + (1 - v) * ph
    s.text(20, 52, 'Share of respondents covered by the most common patterns', 12, FG, weight=600)
    for v in (0, .25, .5, .75, 1):
        s.line(52, Y(v), 52 + pw, Y(v), GRID)
        s.text(44, Y(v) + 4, f'{v * 100:.0f}%', 10.5, FG3, 'end')
    for k in (1, 10, 100, 1000):
        if k <= n:
            s.line(X(k), ptp, X(k), ptp + ph, GRID)
            s.text(X(k), ptp + ph + 16, f'{k:,}', 10.5, FG3, 'middle')
    s.text(52 + pw / 2, ptp + ph + 36, 'distinct patterns, most common first (log scale)', 11, FG2, 'middle')
    for k, col, dash in (('W', RETEST, '5 4'), ('H', HUMAN, None), ('S', SYNTH, None)):
        s.path('M' + 'L'.join(f'{X(q):.1f},{Y(v):.1f}' for q, v in pt[k]['curve']), col, sw=2.4, dash=dash)
    x0, w2 = 410, 330
    B = len(ag['histS'])
    mxh = max(max(ag['histS']), max(ag['histW'])) * 1.1
    XA = lambda v: x0 + v * w2
    YA = lambda v: ptp + (1 - v / mxh) * ph
    s.text(x0 - 10, 52, "Share of a person's 60 answers identical to wave 4", 12, FG, weight=600)
    for v in np.arange(0, mxh, 0.05):
        s.line(x0, YA(v), x0 + w2, YA(v), GRID)
        s.text(x0 - 6, YA(v) + 4, f'{v * 100:.0f}%', 10.5, FG3, 'end')
    for v in (0, .25, .5, .75, 1):
        s.text(XA(v), ptp + ph + 16, f'{v * 100:.0f}%', 10.5, FG3, 'middle')
    for key, col in (('histW', RETEST), ('histS', SYNTH)):
        pts = [(XA(0), YA(0))]
        for i, v in enumerate(ag[key]):
            pts += [(XA(i / B), YA(v)), (XA((i + 1) / B), YA(v))]
        pts.append((XA(1), YA(0)))
        d = 'M' + 'L'.join(f'{a:.1f},{b:.1f}' for a, b in pts) + 'Z'
        s.add(f'<path d="{d}" fill="{col}" fill-opacity="0.3" stroke="{col}" stroke-width="1.6" stroke-linejoin="round"/>')
    for key, col in (('meanW', RETEST), ('meanS', SYNTH)):
        s.line(XA(ag[key]), ptp, XA(ag[key]), ptp + ph, col, 1.4, '4 3')
    s.text(x0 + w2 / 2, ptp + ph + 36, 'share of answers identical to wave 4', 11, FG2, 'middle')
    return s.render()


# ---------------------------------------------------------------------------------------------- 5. detectability
def fig_detect(r):
    res = sorted(r['detect']['res'], key=lambda x: -x['auc'])
    rh, W, lab, x0, pw, pt = 36, 760, 250, 270, 380, 48
    s = Svg(W, pt + len(res) * rh + 18, 'Area under the curve of a classifier that separates synthetic answers from people')
    s.add(f'<path d="M24,15l5,5l-5,5l-5,-5Z" fill="{BG}" stroke="{FG}" stroke-width="1.4"/>')
    s.text(36, 24, 'AUC after shuffling every question independently', 12, FG2)
    X = lambda v: x0 + (v - 0.5) / 0.5 * pw
    for v in (0.5, 0.75, 1.0):
        s.line(X(v), pt - 8, X(v), pt + len(res) * rh, GRID)
        s.text(X(v), pt - 14, f'{v:g}', 11, FG3, 'middle')
    for i, x in enumerate(res):
        y = pt + i * rh + rh / 2
        col = HUMAN if x['group'] == 'control' else SYNTH
        s.text(lab, y + 4, x['name'], 12.5, FG, 'end')
        s.rect(x0, y - 9, max(2, X(x['auc']) - x0), 18, col, 2)
        s.add(f'<path d="M{X(x["aucMarg"]):.1f},{y - 12:.1f}l5,5l-5,5l-5,-5Z" fill="{BG}" stroke="{FG}" stroke-width="1.4"/>')
        s.text(x0 + pw + 12, y + 4, f"{x['auc']:.3f}", 12.5, FG, weight=600)
    return s.render()


FIGURES = dict(paths=fig_paths, spread=fig_spread, gap=fig_gap, structure=fig_structure, consistency=fig_consistency, detect=fig_detect)


def write_figures(r, out: Path):
    out.mkdir(parents=True, exist_ok=True)
    for name, fn in FIGURES.items():
        (out / f'{name}.svg').write_text(fn(r))
