/* ---------- core ---------- */
const F = D.facts;
const NS = 'http://www.w3.org/2000/svg';
const COL = { human: '#9ccbd8', synth: '#e8a45c', retest: '#6a98aa' };
const RGB = { human: [156, 203, 216], synth: [232, 164, 92], retest: [106, 152, 170], bg: [23, 26, 31] };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const $ = (s, el = document) => el.querySelector(s);
const pct = (v, d = 0) => (v * 100).toFixed(d) + '%';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function S(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function TX(parent, x, y, txt, o = {}) {
  const e = S('text', { x, y, 'font-size': o.size || 11, 'text-anchor': o.anchor || 'start', class: o.cls || '' }, parent);
  e.textContent = txt;
  if (o.rot) e.setAttribute('transform', `rotate(${o.rot} ${x} ${y})`);
  if (o.w) e.setAttribute('font-weight', o.w);
  return e;
}
function H(tag, attrs, kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'html') e.innerHTML = attrs[k]; else e.setAttribute(k, attrs[k]); }
  (kids || []).forEach(c => e.appendChild(c));
  return e;
}
function mixc(a, b, t) { t = clamp(t); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; }
const heat = (key, t) => mixc(RGB.bg, RGB[key], Math.pow(clamp(t), 0.62));
const divc = v => v >= 0 ? mixc(RGB.bg, RGB.human, v) : mixc(RGB.bg, RGB.synth, -v);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const num0 = v => Math.round(v).toLocaleString('en-US');
const who = n => /^Human/.test(n) ? 'humans' : n;
const MINUS = '−';

document.querySelectorAll('[data-f]').forEach(n => { n.textContent = F[n.dataset.f]; });
document.querySelectorAll('.level').forEach(l => {
  const m = /Figure (\d+)/.exec(l.textContent); const k = m ? +m[1] : 0; const i = l.querySelector('i');
  i.setAttribute('role', 'img'); i.setAttribute('aria-label', `Figure ${k} of 10`);
  for (let q = 1; q <= 10; q++) i.appendChild(H('b', q <= k ? { class: 'on' } : {}));
});

/* ---------- tooltip layer: mouse hover, touch tap, keyboard focus ---------- */
const tip = H('div', { class: 'tip', role: 'tooltip' }); tip.hidden = true; document.body.appendChild(tip);
let tipTimer = 0;
function showTip(e, html) {
  tip.innerHTML = html; tip.hidden = false;
  tip.style.left = '0px'; tip.style.top = '0px';           /* measure at a neutral position so the width is not squeezed by the edge */
  const r = tip.getBoundingClientRect(); let x = e.clientX + 14, y = e.clientY + 16;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - 14;
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
}
function hideTip() { clearTimeout(tipTimer); tip.hidden = true; }
function tipAtEl(el, html) { const r = el.getBoundingClientRect(); showTip({ clientX: r.left + r.width / 2, clientY: r.top }, html); }
addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
addEventListener('scroll', hideTip, { passive: true });
/* one binding for every hoverable mark: hk.enter / hk.leave run on hover, tap or focus */
function bindTip(el, html, hk = {}) {
  const get = typeof html === 'function' ? html : () => html;
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'touch') return; if (hk.enter) hk.enter(e); showTip(e, get(e)); });
  el.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; showTip(e, get(e)); });
  el.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; if (hk.leave) hk.leave(e); hideTip(); });
  el.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    if (hk.enter) hk.enter(e); showTip(e, get(e)); clearTimeout(tipTimer);
    tipTimer = setTimeout(() => { hideTip(); if (hk.leave) hk.leave(e); }, 3200);
  });
  if (el.hasAttribute('tabindex')) {
    el.addEventListener('focus', () => { if (hk.enter) hk.enter(); tipAtEl(el, get()); });
    el.addEventListener('blur', () => { if (hk.leave) hk.leave(); hideTip(); });
  }
}
/* wide charts scroll sideways on phones instead of shrinking their text */
function sx(svg, mw) { svg.style.setProperty('--mw', mw + 'px'); const w = H('div', { class: 'sx' }); w.appendChild(svg); return w; }
const swipe = () => H('p', { class: 'swipe', text: 'Swipe sideways to see the whole chart.' });
function diffKey() { return H('span', { class: 'dkey', html: '<span>More synthetic</span><i></i><span>More human</span>' }); }
function dataTable(summary, heads, rows) {
  const d = H('details', { class: 'data' });
  d.appendChild(H('summary', { text: summary }));
  const t = H('table'); t.appendChild(H('thead', null, [H('tr', null, heads.map(h => H('th', { scope: 'col', text: h })))]));
  const tb = H('tbody'); rows.forEach(r => tb.appendChild(H('tr', null, r.map((c, i) => H(i ? 'td' : 'th', i ? { text: c } : { scope: 'row', text: c }))))); t.appendChild(tb);
  d.appendChild(H('div', { class: 'tw' }, [t])); return d;
}

/* controls */
function seg(label, options, value, onchange) {
  const wrap = H('div', { class: 'seg', role: 'group', 'aria-label': label });
  const btns = options.map(([v, t]) => {
    const b = H('button', { type: 'button', 'aria-pressed': 'false', text: t });
    b.addEventListener('click', () => { api.value = v; sync(); onchange(v); });
    wrap.appendChild(b); return [v, b];
  });
  const api = { el: wrap, value };
  const sync = () => btns.forEach(([v, b]) => b.setAttribute('aria-pressed', String(v === api.value)));
  api.set = v => { api.value = v; sync(); };
  sync(); return api;
}
function check(id, text, checked, onchange) {
  const i = H('input', { type: 'checkbox', id }); i.checked = checked;
  i.addEventListener('change', () => onchange(i.checked));
  const l = H('label', { class: 'check', for: id }, [i, H('span', { text })]);
  return { el: l, input: i };
}
function legend(items) {
  const d = H('div', { class: 'legend' });
  items.forEach(([c, t, dash]) => d.appendChild(H('span', { html: `<i style="background:${c}${dash ? ';opacity:.7' : ''}"></i>${esc(t)}` })));
  return d;
}
function card(big, small) { return H('div', { class: 'card' }, [H('b', { text: big }), H('span', { text: small })]); }

/* ---------- shared state for figures 1 and 2 ---------- */
const ST = { ds: 'twin', model: 1, k: null, overlay: false, filter: {}, hover: null, subs: [], styles: [] };
const dsCur = () => D.datasets[ST.ds];
const sideNames = () => { const d = dsCur(); return [d.panels[0].name, ST.ds === 'anes' ? d.panels[ST.model].name : d.panels[1].name]; };
const sideRows = () => { const d = dsCur(); return [d.panels[0].rows, d.panels[ST.ds === 'anes' ? ST.model : 1].rows]; };
const nMax = () => dsCur().panels[0].rows.length;
function keyOf(ai, v) { const a = dsCur().axes[ai]; return a.cont ? (v < 40 ? 0 : (v <= 60 ? 1 : 2)) : v; }
function keyLabel(ai, key) {
  const a = dsCur().axes[ai];
  if (a.cont) return ['cool (0 to 39)', 'mid (40 to 60)', 'warm (61 to 100)'][key];
  return String(a.codes[key]);
}
function matches(row, filt) {
  for (const ai in filt) { const set = filt[ai]; if (set.size && !set.has(keyOf(+ai, row[ai]))) return false; }
  return true;
}
const activeFilter = () => {
  const f = {}; for (const k in ST.filter) f[k] = ST.filter[k];
  if (ST.hover) { const s = new Set(ST.filter[ST.hover.ai] || []); s.add(ST.hover.key); f[ST.hover.ai] = s; }
  return f;
};
const hasFilter = () => Object.values(ST.filter).some(s => s.size);
/* data changes rebuild the figures; pin changes only restyle them, so keyboard focus survives */
function renderAll() { ST.subs.forEach(f => f()); }
function restyleAll() { ST.styles.forEach(f => f()); }
function setDs(ds) { ST.ds = ds; ST.filter = {}; ST.hover = null; ST.model = 1; ST.k = nMax(); renderAll(); }
function dsControls() {
  const names = [['twin', 'Twin-2K-500'], ['anes', 'ANES thermometers'], ['agents', 'AI agents']];
  const dsSeg = seg('Dataset', names, ST.ds, setDs);
  const modelWrap = H('div', { class: 'seg', role: 'group', 'aria-label': 'Model' });
  const mBtns = [];
  [1, 2, 3, 4].forEach(i => {
    const b = H('button', { type: 'button', 'aria-pressed': 'false', text: D.datasets.anes.panels[i].name });
    b.addEventListener('click', () => { ST.model = i; renderAll(); });   /* pins stay, so one path can be compared across models */
    modelWrap.appendChild(b); mBtns.push([i, b]);
  });
  const sync = () => {
    dsSeg.set(ST.ds); modelWrap.style.display = ST.ds === 'anes' ? '' : 'none';
    mBtns.forEach(([i, b]) => b.setAttribute('aria-pressed', String(ST.model === i)));
  };
  ST.subs.unshift(sync); sync();
  return [H('div', { class: 'ctl' }, [H('span', { class: 'lab', text: 'Data' }), dsSeg.el]), H('div', { class: 'ctl' }, [modelWrap])];
}
function sharePct(v, n) { return n ? (v < 0.005 && v > 0 ? '<1%' : pct(v)) : '0%'; }

/* ---------- figure 1: answer paths ---------- */
(function fig1() {
  const root = $('#fig1');
  ST.k = nMax();
  const top = H('div', { class: 'fig-top' });
  const ctl = H('div', { class: 'controls' });
  dsControls().forEach(c => ctl.appendChild(c));
  const slider = H('input', { type: 'range', id: 'k1', min: 20, max: nMax(), step: 10, value: nMax(), 'aria-label': 'Respondents drawn per side' });
  const kval = H('span', { class: 'nums', style: 'min-width:3.2em;color:var(--fg)' });
  slider.addEventListener('input', () => { ST.k = +slider.value; restyleAll(); });
  ctl.appendChild(H('div', { class: 'ctl' }, [H('label', { for: 'k1', text: 'Drawn per side' }), slider, kval]));
  const ov = check('ov1', 'Overlay', false, v => { ST.overlay = v; renderAll(); });
  ov.el.classList.add('ov-wrap'); ctl.appendChild(ov.el);
  const clear = H('button', { type: 'button', class: 'btn', text: 'Clear pins' });
  clear.addEventListener('click', () => { ST.filter = {}; ST.hover = null; restyleAll(); });
  const lg = legend([[COL.human, 'Human'], [COL.synth, 'Synthetic']]);
  top.appendChild(ctl); top.appendChild(lg);
  const panels = H('div', { class: 'panels' });
  const status = H('div', { class: 'status', 'aria-live': 'polite' });
  const cap = H('p', { class: 'cap' });
  root.append(top, panels, status, cap);

  let built = null;
  function build() {
    panels.innerHTML = '';
    const d = dsCur(); const A = d.axes.length; const names = sideNames(); const rows = sideRows();
    const cont = d.axes[0].cont;
    const vertical = d.axes.some(a => Math.max(...a.short.map(s => s.length)) > 9);
    const overlay = ST.overlay;
    const W = overlay ? 1080 : 560, padL = 34, padR = 16, padT = 14, plotH = overlay ? 340 : 300, padB = vertical ? 100 : 62;
    const Hs = padT + plotH + padB;
    const xs = d.axes.map((_, i) => padL + i * (W - padL - padR) / (A - 1));
    const ypos = (ai, v) => { const a = d.axes[ai]; const f = a.cont ? v / 100 : v / (a.codes.length - 1); return padT + (1 - f) * plotH; };
    const rand = rng(ST.ds === 'twin' ? 11 : ST.ds === 'anes' ? 22 : 33);
    const makePanelSvg = () => {
      const svg = S('svg', { viewBox: `0 0 ${W} ${Hs}`, role: 'group', 'aria-label': 'Answer paths. Use the arrow keys to move between answers and Enter to pin one.' });
      d.axes.forEach((a, i) => {
        S('line', { x1: xs[i], y1: padT, x2: xs[i], y2: padT + plotH, class: 'grid' }, svg);
        if (vertical) TX(svg, xs[i] + 3.5, padT + plotH + 12, a.label, { size: 10.5, rot: 90, cls: 'tx1' });
        else {
          a.short.forEach((ln, q) => TX(svg, xs[i], padT + plotH + 17 + 12 * q, ln, { size: 10.5, anchor: 'middle', cls: 'tx1', w: 500 }));
          TX(svg, xs[i], padT + plotH + 17 + 12 * a.short.length, a.cont ? '0 to 100' : a.codes.length + ' options', { size: 9.5, anchor: 'middle', cls: 'tx3' });
        }
      });
      TX(svg, padL - 9, padT + 4, cont ? '100' : 'high', { size: 10, anchor: 'end', cls: 'tx3' });
      TX(svg, padL - 9, padT + plotH + 3, cont ? '0' : 'low', { size: 10, anchor: 'end', cls: 'tx3' });
      return svg;
    };
    const sides = names.map((nm, s) => ({ nm, rows: rows[s], key: s === 0 ? 'human' : 'synth' }));
    const svgs = overlay ? [makePanelSvg()] : sides.map(() => makePanelSvg());
    sides.forEach((sd, s) => {
      const svg = overlay ? svgs[0] : svgs[s];
      const g = S('g', { fill: 'none', 'stroke-linejoin': 'round', style: overlay ? 'mix-blend-mode:screen' : '' }, svg);
      sd.paths = sd.rows.map(r => {
        const pts = r.map((v, i) => `${xs[i].toFixed(1)},${(ypos(i, v) + (cont ? 0 : (rand() - 0.5) * 2.8)).toFixed(1)}`);
        return S('path', { d: 'M' + pts.join('L'), stroke: COL[sd.key], 'stroke-opacity': 0.06, 'stroke-width': 1.1, class: 'ln' }, g);
      });
    });
    /* answer zones: wide hit targets, one roving tab stop per chart, arrow keys inside */
    const dots = [], grid = [];
    svgs.forEach((svg, si) => {
      const g = S('g', null, svg); dots[si] = {}; grid[si] = [];
      d.axes.forEach((a, ai) => {
        dots[si][ai] = {}; grid[si][ai] = [];
        const keys = a.cont ? [0, 1, 2] : a.codes.map((_, k) => k);
        const yOf = k => a.cont ? ypos(ai, [20, 50, 80][k]) : ypos(ai, k);
        keys.forEach(k => {
          const yc = yOf(k);
          const y0 = a.cont ? ypos(ai, [40, 60, 100][k]) : yc - plotH / (a.codes.length - 1) / 2;
          const y1 = a.cont ? ypos(ai, [0, 40, 60][k]) : yc + plotH / (a.codes.length - 1) / 2;
          const band = a.cont ? S('rect', { x: xs[ai] - 9, y: y0, width: 18, height: y1 - y0, rx: 3, fill: 'rgba(235,232,226,0)' }, g) : null;
          const dot = S('circle', { cx: xs[ai], cy: yc, r: a.cont ? 0 : 2.6, fill: 'rgba(235,232,226,.4)' }, g);
          const zy = Math.max(padT - 6, y0), zh = Math.min(padT + plotH + 6, y1) - zy;
          const z = S('rect', { x: xs[ai] - 17, y: zy, width: 34, height: zh, rx: 6, class: 'zone', tabindex: (ai === 0 && k === 0) ? 0 : -1, role: 'button', 'aria-pressed': 'false', 'aria-label': `${a.label}: ${keyLabel(ai, k)}` }, g);
          dots[si][ai][k] = { dot, band, z }; grid[si][ai][k] = z;
          bindTip(z, () => tipHtml(ai, k), { enter: () => { ST.hover = { ai, key: k }; restyle(); }, leave: () => { ST.hover = null; restyle(); } });
          const toggle = () => {
            const set = ST.filter[ai] || (ST.filter[ai] = new Set());
            set.has(k) ? set.delete(k) : set.add(k);
            if (!set.size) delete ST.filter[ai];
            restyleAll();
          };
          z.addEventListener('click', e => { toggle(); if (e.pointerType === 'touch') { ST.hover = null; restyle(); } });
          z.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); return; }
            let ta = ai, tk = k;
            if (e.key === 'ArrowUp') tk = k + 1; else if (e.key === 'ArrowDown') tk = k - 1;
            else if (e.key === 'ArrowRight') ta = ai + 1; else if (e.key === 'ArrowLeft') ta = ai - 1; else return;
            e.preventDefault();
            if (ta < 0 || ta >= A) return;
            const row = grid[si][ta]; tk = clamp(tk, 0, row.length - 1);
            z.setAttribute('tabindex', -1); row[tk].setAttribute('tabindex', 0); row[tk].focus();
          });
        });
      });
    });
    if (overlay) {
      panels.appendChild(H('div', { class: 'panel', style: 'grid-column:1/-1' }, [H('h3', { html: `<span class="dot" style="background:${COL.human}"></span>${esc(names[0])} <small>against</small> <span class="dot" style="background:${COL.synth}"></span>${esc(names[1])}` }), sx(svgs[0], 720), swipe()]));
    } else {
      sides.forEach((sd, s) => panels.appendChild(H('div', { class: 'panel' }, [H('h3', { html: `<span class="dot" style="background:${COL[sd.key]}"></span>${esc(sd.nm)} <small class="nums">n = ${sd.rows.length}</small>` }), sx(svgs[s], 500), s === 1 ? swipe() : H('span')])));
    }
    built = { sides, dots, svgs, d, overlay };
  }
  function tipHtml(ai, key) {
    const { sides, d } = built; const a = d.axes[ai];
    const share = (rows, filt) => { const sub = rows.slice(0, ST.k); return sub.filter(r => matches(r, filt)).length / sub.length; };
    const only = { [ai]: new Set([key]) };
    const f2 = activeFilter(); const n = Math.min(ST.k, sides[0].rows.length);
    let h = `<b>${esc(a.label)}</b>: ${esc(keyLabel(ai, key))}<br><span class="m">${esc(a.q)}</span><br>`;
    h += `Chose this answer: <span class="h">${sharePct(share(sides[0].rows, only), n)}</span> of ${esc(who(sides[0].nm))}, <span class="s">${sharePct(share(sides[1].rows, only), n)}</span> of ${esc(who(sides[1].nm))} <span class="m">(n = ${n} each)</span>`;
    if (hasFilter()) h += `<br>With pins added: <span class="h">${sharePct(share(sides[0].rows, f2), n)}</span> and <span class="s">${sharePct(share(sides[1].rows, f2), n)}</span>`;
    return h;
  }
  function restyle() {
    if (!built) return;
    const { sides, dots, d } = built; const f = activeFilter(); const any = Object.values(f).some(s => s.size);
    const k = ST.k; const base = clamp(26 / k, 0.05, 0.4);
    sides.forEach(sd => sd.paths.forEach((p, r) => {
      if (r >= k) { p.setAttribute('display', 'none'); return; }
      p.removeAttribute('display');
      const hit = any && matches(sd.rows[r], f);
      p.setAttribute('stroke-opacity', !any ? base : hit ? Math.min(0.85, base * 3.4) : base * 0.22);
      p.setAttribute('stroke-width', hit ? 1.5 : 1.1);
    }));
    dots.forEach(dsvg => d.axes.forEach((a, ai) => Object.keys(dsvg[ai]).forEach(kk => {
      const o = dsvg[ai][kk]; const sel = !!(ST.filter[ai] && ST.filter[ai].has(+kk)); const hov = !!(ST.hover && ST.hover.ai === ai && ST.hover.key === +kk);
      o.dot.setAttribute('r', a.cont ? 0 : (sel || hov ? 4.6 : 2.6));
      o.dot.setAttribute('fill', sel ? '#ebe8e2' : hov ? 'rgba(235,232,226,.9)' : 'rgba(235,232,226,.4)');
      if (o.band) o.band.setAttribute('fill', sel ? 'rgba(235,232,226,.2)' : hov ? 'rgba(235,232,226,.12)' : 'rgba(235,232,226,0)');
      o.z.setAttribute('aria-pressed', String(sel));
    })));
    const sets = Object.entries(ST.filter).filter(([, s]) => s.size);
    kval.textContent = k;
    const share = rows => rows.slice(0, k).filter(r => matches(r, ST.filter)).length / k;
    status.innerHTML = '';
    if (!sets.length) {
      status.appendChild(H('span', { text: 'Click, tap or press Enter on an answer to follow everyone who gave it.' }));
    } else {
      const txt = sets.map(([ai, s]) => `<b>${esc(d.axes[ai].label)}</b> = ${[...s].sort((a, b) => a - b).map(x => esc(keyLabel(+ai, x))).join(' or ')}`).join(', ');
      status.appendChild(H('span', { html: `Pinned: ${txt}. <span class="h nums">${sharePct(share(sides[0].rows), k)}</span> of ${esc(who(sides[0].nm))} and <span class="s nums">${sharePct(share(sides[1].rows), k)}</span> of ${esc(who(sides[1].nm))} follow this path (n = ${k} each).` }));
      status.appendChild(clear);
    }
  }
  ST.subs.push(() => {
    slider.max = nMax(); if (ST.k > nMax()) ST.k = nMax(); slider.value = ST.k; ov.input.checked = ST.overlay;
    cap.textContent = dsCur().foot;
    build(); restyle();
  });
  ST.styles.push(restyle);
})();

/* ---------- figure 2: branching tree ---------- */
(function fig2() {
  const root = $('#fig2');
  const top = H('div', { class: 'fig-top' }); const ctl = H('div', { class: 'controls' });
  dsControls().forEach(c => ctl.appendChild(c));
  top.appendChild(ctl); top.appendChild(legend([[COL.human, 'Human'], [COL.synth, 'Synthetic']]));
  const panels = H('div', { class: 'panels' });
  const cap = H('p', { class: 'cap' });
  const status = H('div', { class: 'status', 'aria-live': 'polite' });
  root.append(top, panels, status, cap);
  let built = null; let hoverPrefix = null;

  const binOf = (lv, v) => { const t = dsCur().tree[lv]; return t.thresholds ? (v < t.thresholds[0] ? 0 : (v <= t.thresholds[1] ? 1 : 2)) : t.map[v]; };
  const keysOfBin = (lv, b) => { const t = dsCur().tree[lv]; if (t.thresholds) return [b]; const out = []; t.map.forEach((m, i) => { if (m === b) out.push(i); }); return out; };
  const prefixOf = (row, L) => { const p = []; for (let l = 0; l < L; l++) p.push(binOf(l, row[dsCur().tree[l].axis])); return p; };
  function countTree(rows, L, filt) {
    const levels = Array.from({ length: L + 1 }, () => new Map()); const hit = Array.from({ length: L + 1 }, () => new Map());
    levels[0].set('', rows.length);
    rows.forEach(r => {
      const m = filt ? matches(r, filt) : false; const pp = prefixOf(r, L); let p = '';
      if (m) hit[0].set('', (hit[0].get('') || 0) + 1);
      for (let l = 0; l < L; l++) { p = p ? p + ',' + pp[l] : String(pp[l]); levels[l + 1].set(p, (levels[l + 1].get(p) || 0) + 1); if (m) hit[l + 1].set(p, (hit[l + 1].get(p) || 0) + 1); }
    });
    return { levels, hit };
  }
  function describe(prefix) {
    const d = dsCur(); const parts = prefix.split(',').map(Number);
    return parts.map((b, l) => `${esc(d.axes[d.tree[l].axis].label)}: ${esc(d.tree[l].labels[b])}`).join(' &rarr; ');
  }
  const cmpKey = (a, b) => { const A = a ? a.split(',').map(Number) : [], B = b ? b.split(',').map(Number) : []; for (let i = 0; i < Math.min(A.length, B.length); i++) if (A[i] !== B[i]) return B[i] - A[i]; return 0; };
  function build() {
    panels.innerHTML = ''; const d = dsCur(); const names = sideNames(); const rows = sideRows();
    const L = ST.ds === 'anes' ? 3 : Math.min(4, d.tree.length);
    const W = 540, Hs = 440, padL = 10, padR = 62, padT = 46, padB = 10, nodeW = 10;
    const trees = [0, 1].map(s => ({ rows: rows[s], key: s === 0 ? 'human' : 'synth', name: names[s], n: rows[s].length, ...countTree(rows[s], L, null) }));
    const colx = Array.from({ length: L + 1 }, (_, c) => padL + c * (W - padL - padR - nodeW) / L);
    built = { trees, L, nodes: [], links: [], nav: [[], []] };
    trees.forEach((tr, s) => {
      const svg = S('svg', { viewBox: `0 0 ${W} ${Hs}`, role: 'group', 'aria-label': `${tr.name} answer tree. Arrow keys move between branches, Enter pins one.` });
      const maxn = Math.max(...tr.levels.map(m => m.size)); const gap = 2; const plotH = Hs - padT - padB;
      const sc = (plotH - gap * (maxn - 1)) / tr.n;
      const pos = new Map();
      tr.levels.forEach((m, lv) => {
        const keys = [...m.keys()].sort(cmpKey);
        const total = keys.reduce((s2, k) => s2 + m.get(k) * sc, 0) + gap * (keys.length - 1);
        let y = padT + (plotH - total) / 2;
        keys.forEach(k => { const h = m.get(k) * sc; pos.set(lv + '|' + k, { y, h }); y += h + gap; });
      });
      const heads = ['All'].concat(d.tree.slice(0, L).map(t => d.axes[t.axis].short.join(' ')));
      heads.forEach((h, lv) => {
        const words = h.split(' '); const lines = lv === 0 || h.length < 13 ? [h] : [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')];
        lines.forEach((ln, q) => TX(svg, lv === 0 ? colx[0] : colx[lv] + nodeW / 2, 14 + 12 * q, ln, { size: 11, anchor: lv === 0 ? 'start' : 'middle', cls: 'tx1', w: 500 }));
      });
      const gL = S('g', null, svg), gN = S('g', null, svg), gT = S('g', null, svg), gH = S('g', null, svg);
      for (let lv = 1; lv <= L; lv++) {
        const offs = new Map();
        [...tr.levels[lv].keys()].sort(cmpKey).forEach(k => {
          const pk = k.includes(',') ? k.slice(0, k.lastIndexOf(',')) : '';
          const par = pos.get((lv - 1) + '|' + pk), ch = pos.get(lv + '|' + k);
          const y0 = par.y + (offs.get(pk) || 0); offs.set(pk, (offs.get(pk) || 0) + ch.h);
          const xs = colx[lv - 1] + nodeW, xt = colx[lv], xm = (xs + xt) / 2;
          const p = S('path', { d: `M${xs},${y0}C${xm},${y0} ${xm},${ch.y} ${xt},${ch.y}L${xt},${ch.y + ch.h}C${xm},${ch.y + ch.h} ${xm},${y0 + ch.h} ${xs},${y0 + ch.h}Z`, fill: COL[tr.key], 'fill-opacity': 0.26 }, gL);
          built.links.push({ el: p, prefix: k, side: s, lv });
        });
      }
      tr.levels.forEach((m, lv) => m.forEach((cnt, k) => {
        const { y, h } = pos.get(lv + '|' + k);
        const r = S('rect', { x: colx[lv], y, width: nodeW, height: Math.max(h, 0.8), rx: 1, fill: COL[tr.key], 'aria-hidden': 'true' }, gN);
        built.nodes.push({ el: r, prefix: k, lv, side: s });
        if (lv) {
          const hit = S('rect', { x: colx[lv] - 4, y: y - 1, width: nodeW + 8, height: Math.max(h, 0.8) + 2, rx: 3, fill: 'transparent', class: 'pick', tabindex: -1, role: 'button', 'aria-label': describe(k).replace(/&rarr;/g, 'to') }, gH);
          const info = { hit, lv, yc: y + h / 2, prefix: k };
          built.nav[s].push(info);
          bindTip(hit, () => tipFor(k), { enter: () => { hoverPrefix = k; style(); }, leave: () => { hoverPrefix = null; style(); } });
          hit.addEventListener('click', () => pin(k));
          hit.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pin(k); return; }
            const list = built.nav[s]; let target = null;
            const near = lv2 => { const c = list.filter(q => q.lv === lv2); return c.length ? c.reduce((a, b) => Math.abs(b.yc - info.yc) < Math.abs(a.yc - info.yc) ? b : a) : null; };
            if (e.key === 'ArrowRight') target = near(lv + 1); else if (e.key === 'ArrowLeft') target = near(lv - 1);
            else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const c = list.filter(q => q.lv === lv).sort((a, b) => a.yc - b.yc); const i = c.indexOf(info); target = c[i + (e.key === 'ArrowDown' ? 1 : -1)] || null; }
            else return;
            e.preventDefault();
            if (target) { hit.setAttribute('tabindex', -1); target.hit.setAttribute('tabindex', 0); target.hit.focus(); }
          });
          if (h >= 11.5) {
            const lab = d.tree[lv - 1].labels[+k.split(',').pop()];
            TX(gT, colx[lv] + nodeW + 4, y + h / 2 + 3.5, `${lab} ${(cnt / tr.n * 100).toFixed(0)}%`, { size: 10, cls: 'tx1 halo' });
          }
        }
      }));
      const first = built.nav[s].find(q => q.lv === 1); if (first) first.hit.setAttribute('tabindex', 0);
      panels.appendChild(H('div', { class: 'panel' }, [H('h3', { html: `<span class="dot" style="background:${COL[tr.key]}"></span>${esc(tr.name)} <small class="nums">n = ${tr.n}</small>` }), sx(svg, 500), s === 1 ? swipe() : H('span')]));
    });
  }
  function share(side, k) { const tr = built.trees[side]; const lv = k.split(',').length; return (tr.levels[lv].get(k) || 0) / tr.n; }
  function matched(side, k) { const tr = built.trees[side]; const lv = k.split(',').length; return (tr.hit[lv].get(k) || 0) / tr.n; }
  function tipFor(k) {
    const names = sideNames();
    let h = `<b>${describe(k)}</b><br><span class="h">${pct(share(0, k), 1)}</span> of ${esc(who(names[0]))}<br><span class="s">${pct(share(1, k), 1)}</span> of ${esc(who(names[1]))}`;
    if (hasFilter()) h += `<br><span class="m">Of these, matching the pins: ${pct(matched(0, k), 1)} and ${pct(matched(1, k), 1)} of all respondents</span>`;
    return h + `<br><span class="m">Click to pin this branch in figure 1</span>`;
  }
  function pin(k) {
    const d = dsCur(); const parts = k.split(',').map(Number);
    const target = {}; parts.forEach((b, l) => { target[d.tree[l].axis] = new Set(keysOfBin(l, b)); });
    const same = Object.keys(target).length === Object.keys(ST.filter).length && Object.keys(target).every(ai => ST.filter[ai] && ST.filter[ai].size === target[ai].size && [...target[ai]].every(x => ST.filter[ai].has(x)));
    ST.filter = same ? {} : target; restyleAll();
  }
  function style() {
    if (!built) return;
    const anyF = hasFilter(); const hp = hoverPrefix;
    if (anyF) built.trees.forEach((tr, s) => { const c = countTree(tr.rows, built.L, ST.filter); tr.hit = c.hit; });
    const frac = (s, k) => { const tr = built.trees[s]; const lv = k ? k.split(',').length : 0; const c = tr.levels[lv].get(k) || 0; return c ? (tr.hit[lv].get(k) || 0) / c : 0; };
    const related = k => hp ? (hp === k || hp.startsWith(k + ',') || k.startsWith(hp + ',') || k === '') : true;
    built.links.forEach(l => l.el.setAttribute('fill-opacity', hp ? (related(l.prefix) ? 0.62 : 0.07) : anyF ? 0.06 + 0.5 * frac(l.side, l.prefix) : 0.26));
    built.nodes.forEach(n => n.el.setAttribute('fill-opacity', hp ? (related(n.prefix) ? 1 : 0.25) : anyF ? 0.22 + 0.78 * frac(n.side, n.prefix) : 1));
    status.innerHTML = '';
    status.appendChild(H('span', { text: anyF ? 'Pins are active. A branch is brighter the larger the share of its respondents that matches the pins.' : 'Hover or focus a node to trace its branch. Click or press Enter to pin it.' }));
    if (anyF) { const b = H('button', { type: 'button', class: 'btn', text: 'Clear pins' }); b.addEventListener('click', () => { ST.filter = {}; restyleAll(); }); status.appendChild(b); }
  }
  const setCap = () => { cap.textContent = dsCur().foot + ' The tree uses every respondent sampled for this dataset. Answers are grouped into low, mid and high (cool, mid and warm for thermometers).'; };
  ST.subs.push(() => { setCap(); build(); style(); });
  ST.styles.push(style);
})();

/* ---------- figure 3: answer distributions ---------- */
(function fig3() {
  const root = $('#fig3'); const items = D.twelve.map(i => D.items60[i]); const axes = D.datasets.twin.axes;
  let cur = 0, withW = false;
  const top = H('div', { class: 'fig-top' }); const ctl = H('div', { class: 'controls' });
  const sel = H('select', { id: 'q3', 'aria-label': 'Question', style: 'min-width:230px' });
  items.forEach((it, i) => sel.appendChild(H('option', { value: i, text: `${i + 1}. ${it.label}` })));
  sel.addEventListener('change', () => { cur = +sel.value; draw(); });
  const prev = H('button', { type: 'button', class: 'btn', text: 'Previous', 'aria-label': 'Previous question' });
  const next = H('button', { type: 'button', class: 'btn', text: 'Next', 'aria-label': 'Next question' });
  prev.addEventListener('click', () => { cur = (cur + items.length - 1) % items.length; sel.value = cur; draw(); });
  next.addEventListener('click', () => { cur = (cur + 1) % items.length; sel.value = cur; draw(); });
  const w = check('w3', 'Add the same people, earlier wave', false, v => { withW = v; draw(); });
  ctl.append(H('div', { class: 'ctl' }, [H('label', { for: 'q3', text: 'Question' }), sel]), prev, next, w.el);
  const lg = H('div'); top.append(ctl, lg);
  const holder = H('div'); const cards = H('div', { class: 'cards' }); const tbl = H('div');
  const cap = H('p', { class: 'cap', text: `Shares are of all ${F.n_twins} twins with a complete answer on every question in this note. Hover, tap or focus an option group to read every value.` });
  root.append(top, holder, cards, tbl, cap);
  function draw() {
    const it = items[cur]; const ax = axes[cur]; const K = it.K;
    lg.innerHTML = ''; lg.appendChild(legend(withW ? [[COL.human, 'Human'], [COL.synth, 'Synthetic'], [COL.retest, 'Human, earlier wave']] : [[COL.human, 'Human'], [COL.synth, 'Synthetic']]));
    const Wd = 900, Hd = 300, pl = 46, pr = 12, pt = 12, pb = 44;
    const ymax = Math.max(0.2, Math.ceil(Math.max(...it.dH, ...it.dS, ...(withW ? it.dW : [0])) * 5) / 5);
    holder.innerHTML = '';
    holder.appendChild(H('p', { class: 'hint', text: ax.q, style: 'margin:0 0 8px' }));
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': `Answer shares for ${it.label}` }, null); holder.appendChild(sx(svg, 790)); holder.appendChild(swipe());
    const ph = Hd - pt - pb; const Y = v => pt + (1 - v / ymax) * ph;
    for (let g = 0; g <= 4; g++) { const v = ymax * g / 4; S('line', { x1: pl, x2: Wd - pr, y1: Y(v), y2: Y(v), class: 'grid' }, svg); TX(svg, pl - 8, Y(v) + 4, (v * 100).toFixed(0) + '%', { size: 11, anchor: 'end', cls: 'tx3' }); }
    const gw = (Wd - pl - pr) / K; const series = [['dH', 'human', 'Human'], ['dS', 'synth', 'Synthetic']].concat(withW ? [['dW', 'retest', 'Human, earlier wave']] : []);
    const bw = Math.min(gw * 0.78 / series.length, 46);
    for (let k = 0; k < K; k++) {
      const cx = pl + gw * (k + 0.5);
      const bars = series.map(([f, c], si) => {
        const x = cx - bw * series.length / 2 + si * bw; const v = it[f][k];
        const r = S('rect', { x: x + 1, y: Y(v), width: bw - 2, height: Math.max(0, Y(0) - Y(v)), rx: 2, fill: COL[c] }, svg);
        if (v >= ymax * 0.07) TX(svg, x + bw / 2, Y(v) - 5, (v * 100).toFixed(0) + '%', { size: 10.5, anchor: 'middle', cls: 'tx1' });
        return r;
      });
      TX(svg, cx, Hd - 22, String(it.codes[k]), { size: 12, anchor: 'middle', cls: 'tx1' });
      const hit = S('rect', { x: cx - gw / 2, y: pt, width: gw, height: ph, fill: 'transparent', tabindex: 0, role: 'img', 'aria-label': `${it.label}, option ${it.codes[k]}: ${series.map(([f, , nm]) => `${nm} ${pct(it[f][k], 1)}`).join(', ')}` }, svg);
      bindTip(hit, () => `<b>${esc(it.label)}</b>: option ${esc(it.codes[k])}<br>${series.map(([f, c, nm]) => `<span class="${c === 'human' ? 'h' : c === 'synth' ? 's' : ''}">${nm}: <b>${pct(it[f][k], 1)}</b></span>`).join('<br>')}`, { enter: () => bars.forEach(b => b.setAttribute('fill-opacity', .72)), leave: () => bars.forEach(b => b.setAttribute('fill-opacity', 1)) });
    }
    TX(svg, pl + (Wd - pl - pr) / 2, Hd - 4, 'answer option (code as recorded)', { size: 11.5, anchor: 'middle', cls: 'tx1' });
    const mo = a => a.indexOf(Math.max(...a));
    cards.innerHTML = '';
    cards.append(card(it.tS.toFixed(2), 'Gap, synthetic against human (total variation distance)'),
      card(it.tW.toFixed(2), 'Gap, the same people in an earlier wave'),
      card(`${it.eH.toFixed(2)} vs ${it.eS.toFixed(2)}`, 'Entropy, human against synthetic'),
      card(`${it.codes[mo(it.dH)]} vs ${it.codes[mo(it.dS)]}`, 'Most common answer, human against synthetic'));
    tbl.innerHTML = '';
    tbl.appendChild(dataTable('Show these values as a table', ['Option', 'Human', 'Synthetic', 'Earlier wave'], it.codes.map((c, k) => [String(c), pct(it.dH[k], 1), pct(it.dS[k], 1), pct(it.dW[k], 1)])));
  }
  draw();
})();

/* ---------- figure 4: diversity and noise floor ---------- */
(function fig4() {
  const root = $('#fig4'); const items = D.items60.map((x, i) => ({ ...x, i }));
  const fams = [...new Set(items.map(x => x.fam))];
  const buy = items.filter(x => x.fam === 'Buy');
  const mean = (arr, f) => arr.reduce((s, x) => s + x[f], 0) / arr.length;
  const agg = { label: `Buy decisions (average of ${buy.length})`, fam: 'Buy', K: 2, agg: true, n: buy.length, i: buy[0].i, eH: mean(buy, 'eH'), eS: mean(buy, 'eS'), eW: mean(buy, 'eW'), tS: mean(buy, 'tS'), tW: mean(buy, 'tW'), flip: buy.reduce((s, x) => s + x.flip, 0) };
  const st = { mode: 'entropy', sort: 'main', on: new Set(fams), w: true, expand: false };
  const top = H('div', { class: 'fig-top' }); const ctl = H('div', { class: 'controls' });
  const modeSeg = seg('Measure', [['entropy', 'Entropy'], ['gap', 'Gap against noise floor']], st.mode, v => { st.mode = v; draw(); });
  const sortSel = H('select', { id: 's4', 'aria-label': 'Sort rows' });
  [['main', 'Sort: largest first'], ['diff', 'Sort: largest difference'], ['survey', 'Sort: survey order']].forEach(([v, t]) => sortSel.appendChild(H('option', { value: v, text: t })));
  sortSel.addEventListener('change', () => { st.sort = sortSel.value; draw(); });
  const wChk = check('w4', 'Show earlier wave', true, v => { st.w = v; draw(); });
  const xChk = check('x4', `Show all ${buy.length} purchase questions`, false, v => { st.expand = v; draw(); });
  ctl.append(H('div', { class: 'ctl' }, [H('span', { class: 'lab', text: 'View' }), modeSeg.el]), sortSel, wChk.el, xChk.el);
  const lg = H('div'); top.append(ctl, lg);
  const chips = H('div', { class: 'controls', style: 'margin-bottom:12px' });
  chips.appendChild(H('span', { class: 'lab', style: 'font:11px var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--fg3)', text: 'Question groups' }));
  fams.forEach(f => {
    const b = H('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', text: `${f} (${items.filter(x => x.fam === f).length})` });
    b.addEventListener('click', () => { st.on.has(f) ? st.on.delete(f) : st.on.add(f); if (!st.on.size) st.on.add(f); chips.querySelectorAll('.chip').forEach((c, i) => c.setAttribute('aria-pressed', String(st.on.has(fams[i])))); draw(); });
    chips.appendChild(b);
  });
  const holder = H('div'); const cards = H('div', { class: 'cards' }); const cap = H('p', { class: 'cap' });
  root.append(top, chips, holder, cards, dataTable('Show all 60 questions as a table', ['Question', 'Group', 'Options', 'Entropy, human', 'Entropy, synthetic', 'Entropy, earlier wave', 'Gap, synthetic', 'Gap, earlier wave'],
    items.map(x => [x.label, x.fam, String(x.K), x.eH.toFixed(2), x.eS.toFixed(2), x.eW.toFixed(2), x.tS.toFixed(3), x.tW.toFixed(3)])), cap);
  function draw() {
    const gap = st.mode === 'gap';
    xChk.el.style.display = st.on.has('Buy') ? '' : 'none';
    lg.innerHTML = ''; lg.appendChild(legend(gap ? [[COL.synth, 'Gap, synthetic against human'], [COL.retest, st.w ? 'Gap, earlier wave against human' : 'Earlier wave hidden']] : [[COL.human, 'Human'], [COL.synth, 'Synthetic']].concat(st.w ? [[COL.retest, 'Human, earlier wave']] : [])));
    const sel = items.filter(x => st.on.has(x.fam));
    const rows = (st.expand ? sel : sel.filter(x => x.fam !== 'Buy').concat(st.on.has('Buy') ? [agg] : [])).slice();
    const key = x => gap ? x.tS : x.eH;
    const dif = x => gap ? x.tS - x.tW : Math.abs(x.eS - x.eH);
    rows.sort((a, b) => st.sort === 'survey' ? a.i - b.i : st.sort === 'diff' ? dif(b) - dif(a) : key(b) - key(a));
    const rh = 22, Wd = 1000, lab = 240, x0 = 260, pw = 700, pt = 46;
    const Hd = pt + rows.length * rh + 12;
    let lo = 0, mx = 1;
    if (!gap) { const mn = Math.min(...rows.flatMap(x => [x.eH, x.eS].concat(st.w ? [x.eW] : []))); lo = mn < 0.3 ? 0 : Math.floor(mn * 10) / 10; }
    else mx = Math.max(0.1, Math.ceil(Math.max(...rows.map(x => Math.max(x.tS, x.tW))) * 10 + 0.5) / 10);
    holder.innerHTML = '';
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': gap ? 'Gap per question against the human noise floor' : 'Entropy per question' });
    holder.appendChild(sx(svg, 870)); holder.appendChild(swipe());
    const X = v => x0 + (v - lo) / (mx - lo) * pw;
    const step = gap ? 0.1 : ((mx - lo) <= 0.61 ? 0.1 : 0.25);
    const ticks = []; for (let v = lo; v <= mx + 1e-9; v += step) ticks.push(+v.toFixed(2));
    ticks.forEach(v => { S('line', { x1: X(v), x2: X(v), y1: pt - 4, y2: Hd - 8, class: 'grid' }, svg); TX(svg, X(v), pt - 10, v === 0 || v === 1 ? String(v) : v.toFixed(gap || step < 0.25 ? 1 : 2), { size: 11, anchor: 'middle', cls: 'tx3' }); });
    TX(svg, x0 + pw, 14, gap ? 'total variation distance' : `normalised entropy${lo > 0 ? ` (axis starts at ${lo.toFixed(1)})` : ''}`, { size: 11.5, anchor: 'end', cls: 'tx1' });
    rows.forEach((x, r) => {
      const y = pt + r * rh + rh / 2;
      const bgR = S('rect', { x: 0, y: y - rh / 2, width: Wd, height: rh, fill: 'transparent' }, svg);
      TX(svg, lab, y + 4, x.label, { size: 12, anchor: 'end', cls: 'tx1' });
      if (!gap) {
        S('line', { x1: X(x.eH), x2: X(x.eS), y1: y, y2: y, stroke: 'rgba(235,232,226,.5)', 'stroke-width': 1.6 }, svg);
        if (st.w) S('circle', { cx: X(x.eW), cy: y, r: 4.8, fill: 'none', stroke: COL.retest, 'stroke-width': 1.8 }, svg);
        S('circle', { cx: X(x.eH), cy: y, r: 4.4, fill: COL.human }, svg); S('circle', { cx: X(x.eS), cy: y, r: 4.4, fill: COL.synth }, svg);
      } else {
        S('rect', { x: X(0), y: y - 4.5, width: Math.max(1, X(x.tS) - X(0)), height: 9, rx: 1.5, fill: COL.synth }, svg);
        if (st.w) S('path', { d: `M${X(x.tW)},${y - 6.5}l4.5,6.5l-4.5,6.5l-4.5,-6.5Z`, fill: COL.retest }, svg);
        if (x.flip && !x.agg) S('circle', { cx: X(x.tS) + 10, cy: y, r: 3, fill: '#ebe8e2' }, svg);
      }
      const flipTxt = x.agg ? `The most common answer differs on ${x.flip} of ${x.n}` : (x.flip ? 'The most common answer differs' : 'The most common answer is the same');
      const tipH = () => gap
        ? `<b>${esc(x.label)}</b> <span class="m">${esc(x.fam)}${x.agg ? '' : `, ${x.K} options`}</span><br>Gap, synthetic: <b class="s">${x.tS.toFixed(3)}</b><br>Gap, earlier wave: <b>${x.tW.toFixed(3)}</b><br>${flipTxt}`
        : `<b>${esc(x.label)}</b> <span class="m">${esc(x.fam)}${x.agg ? '' : `, ${x.K} options`}</span><br>Human <b class="h">${x.eH.toFixed(2)}</b> &middot; synthetic <b class="s">${x.eS.toFixed(2)}</b> &middot; earlier wave <b>${x.eW.toFixed(2)}</b>`;
      bgR.setAttribute('tabindex', 0); bgR.setAttribute('role', 'img'); bgR.setAttribute('aria-label', tipH().replace(/<[^>]+>/g, '').replace(/&middot;/g, ','));
      bindTip(bgR, tipH, { enter: () => bgR.setAttribute('fill', 'rgba(235,232,226,.06)'), leave: () => bgR.setAttribute('fill', 'transparent') });
    });
    const mn = f => mean(sel, f);
    cards.innerHTML = '';
    if (!gap) cards.append(card(`${mn('eH').toFixed(2)} vs ${mn('eS').toFixed(2)}`, `Mean entropy, human against synthetic, over ${sel.length} questions`),
      card(`${sel.filter(x => x.eS < x.eH).length} of ${sel.length}`, 'Questions where synthetic answers are more concentrated'),
      card(mn('eW').toFixed(2), 'Mean entropy, the same people in an earlier wave'));
    else cards.append(card(`${mn('tS').toFixed(2)} vs ${mn('tW').toFixed(2)}`, `Mean gap against human over ${sel.length} questions: synthetic, then earlier wave`),
      card(`${sel.filter(x => x.tS > x.tW).length} of ${sel.length}`, 'Questions where the synthetic gap is larger than the noise floor'),
      card(`${sel.filter(x => x.flip).length} of ${sel.length}`, 'Questions where the most common answer differs (white dot on single rows)'));
    cap.textContent = `Entropy and gaps use all ${F.n_twins} twins with a complete answer on every question. Cards average over the ${sel.length} selected questions, not over the displayed rows.`;
  }
  draw();
})();

/* ---------- figure 5: response style ---------- */
(function fig5() {
  const root = $('#fig5'); const s = D.style; const B = s.B;
  const grids = { human: s.H, synth: s.S, diff: s.H.map((r, i) => r.map((v, j) => v - s.S[i][j])) };
  const mx = Math.max(...s.H.flat(), ...s.S.flat()); const dmx = Math.max(...grids.diff.flat().map(Math.abs));
  let mode = 'human', cross = true;
  const top = H('div', { class: 'fig-top' }); const ctl = H('div', { class: 'controls' });
  const sg = seg('Show', [['human', 'Human'], ['synth', 'Synthetic'], ['diff', 'Difference']], mode, v => { mode = v; draw(); });
  const cc = check('c5', 'Show averages', true, v => { cross = v; draw(); });
  ctl.append(H('div', { class: 'ctl' }, [H('span', { class: 'lab', text: 'Show' }), sg.el]), cc.el);
  const lg = H('div'); top.append(ctl, lg);
  const split = H('div', { class: 'split fixed' }); const holder = H('div'); const side = H('div');
  split.append(holder, side); root.append(top, split, H('p', { class: 'cap', text: 'Ends of the scale are the lowest and highest options; the middle is the exact middle option on scales with an odd number of options. Colour is the share of respondents in each cell. Dashed lines are the averages.' }));
  function draw() {
    lg.innerHTML = ''; lg.appendChild(mode === 'diff' ? diffKey() : legend([[COL[mode], mode === 'human' ? 'Human respondents' : 'Synthetic twins']]));
    const cs = 30, pl = 52, pt = 10, Wd = pl + B * cs + 10, Hd = pt + B * cs + 52;
    holder.innerHTML = '';
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': 'Respondents by extreme-answer rate and midpoint-answer rate' }); holder.appendChild(sx(svg, 440)); holder.appendChild(swipe());
    const G = grids[mode];
    for (let i = 0; i < B; i++) for (let j = 0; j < B; j++) {
      const v = G[i][j]; const x = pl + i * cs, y = pt + (B - 1 - j) * cs;
      const r = S('rect', { x, y, width: cs - 1.5, height: cs - 1.5, rx: 2, fill: mode === 'diff' ? divc(v / dmx) : heat(mode, v / mx) }, svg);
      const tt = () => `<b>${(i * s.xmax / B * 100).toFixed(0)} to ${((i + 1) * s.xmax / B * 100).toFixed(0)}%</b> of answers at an end of the scale<br><b>${(j * s.ymax / B * 100).toFixed(0)} to ${((j + 1) * s.ymax / B * 100).toFixed(0)}%</b> at the middle<br>${mode === 'diff' ? `Human minus synthetic: <b>${(v * 100).toFixed(1)}</b> points of respondents` : `<b>${pct(v, 1)}</b> of ${mode === 'human' ? 'people' : 'twins'}`}<br><span class="m">Human ${pct(s.H[i][j], 1)} &middot; synthetic ${pct(s.S[i][j], 1)}</span>`;
      bindTip(r, tt, { enter: () => r.setAttribute('stroke', '#ebe8e2'), leave: () => r.removeAttribute('stroke') });
    }
    const ex = v => pl + v / s.xmax * B * cs, ey = v => pt + B * cs - v / s.ymax * B * cs;
    if (cross) [['human', s.meanH], ['synth', s.meanS]].forEach(([k, m]) => {
      if (mode !== 'diff' && mode !== k) return;
      S('line', { x1: ex(m[0]), x2: ex(m[0]), y1: pt, y2: pt + B * cs, stroke: COL[k], 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }, svg);
      S('line', { x1: pl, x2: pl + B * cs, y1: ey(m[1]), y2: ey(m[1]), stroke: COL[k], 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }, svg);
    });
    [0, .5, 1].forEach(f => { TX(svg, pl + f * B * cs, pt + B * cs + 16, (f * s.xmax * 100).toFixed(0) + '%', { size: 11, anchor: 'middle', cls: 'tx3' }); TX(svg, pl - 8, pt + B * cs - f * B * cs + 4, (f * s.ymax * 100).toFixed(0) + '%', { size: 11, anchor: 'end', cls: 'tx3' }); });
    TX(svg, pl + B * cs / 2, Hd - 6, 'share of answers at an end of the scale', { size: 11.5, anchor: 'middle', cls: 'tx1' });
    TX(svg, 12, pt + B * cs / 2, 'share of answers at the middle', { size: 11.5, anchor: 'middle', cls: 'tx1', rot: -90 });
    side.innerHTML = '';
    const c = H('div', { class: 'cards', style: 'grid-template-columns:1fr;margin-top:0' });
    c.append(card(`${(s.meanH[0] * 100).toFixed(0)}% vs ${(s.meanS[0] * 100).toFixed(0)}%`, 'Answers at an end of the scale, human against synthetic'),
      card(`${(s.meanH[1] * 100).toFixed(0)}% vs ${(s.meanS[1] * 100).toFixed(0)}%`, 'Answers at the middle option, human against synthetic'));
    side.appendChild(c);
  }
  draw();
})();

/* ---------- figure 6: transitions ---------- */
(function fig6() {
  const root = $('#fig6'); const tr = D.trans; let cur = 0;
  const top = H('div', { class: 'fig-top' }); const ctl = H('div', { class: 'controls' });
  const sg = seg('Question pair', tr.map((t, i) => [i, `${t.a} then ${t.b}`]), 0, v => { cur = v; draw(); });
  ctl.append(H('div', { class: 'ctl' }, [H('span', { class: 'lab', text: 'Pair' }), sg.el]));
  top.append(ctl, H('div', { class: 'legend' }, [diffKey()]));
  const panels = H('div', { class: 'panels', style: 'grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr))' }); const cards = H('div', { class: 'cards' });
  root.append(top, panels, cards, H('p', { class: 'cap', text: 'Rows are the answer to the first question, columns the answer to the second. Each cell is the share of that row. Hover, tap or focus a cell to compare all three panels. Hatched rows have fewer than 20 respondents on one side and are excluded from every average.' }));
  let rowEls = [];
  function draw() {
    const t = tr[cur]; panels.innerHTML = ''; rowEls = [];
    const Ka = t.Ka, Kb = t.Kb; const cs = Ka <= 5 ? 44 : 34, pl = 44, pt = 6;
    const Wd = pl + Kb * cs + 6, Hd = pt + Ka * cs + 56;
    const ok = t.H.map((r, i) => r !== null && t.S[i] !== null);
    [['Human', 'human', t.H], ['Synthetic', 'synth', t.S], ['Difference', 'diff', null]].forEach(([nm, key, M], pi) => {
      const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': `${nm}: second answer given the first`, style: `max-width:${Math.round(Wd * 1.3)}px` });
      const defs = S('defs', null, svg); const pat = S('pattern', { id: `hatch6-${pi}`, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs); S('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'rgba(235,232,226,.28)', 'stroke-width': 2 }, pat);
      rowEls[pi] = [];
      for (let i = 0; i < Ka; i++) {
        const y = pt + (Ka - 1 - i) * cs;
        rowEls[pi][i] = S('rect', { x: pl - 36, y: y - 1, width: Kb * cs + 36, height: cs, fill: 'none', stroke: '#ebe8e2', 'stroke-width': 1.4, rx: 3, opacity: 0 }, svg);
        TX(svg, pl - 10, y + cs / 2 + 4, String(t.codesA[i]), { size: 12, anchor: 'end', cls: 'tx1' });
        if (!ok[i]) {
          const rect = S('rect', { x: pl, y, width: Kb * cs - 1.5, height: cs - 1.5, rx: 3, fill: `url(#hatch6-${pi})`, stroke: 'rgba(235,232,226,.18)' }, svg);
          TX(svg, pl + Kb * cs / 2, y + cs / 2 + 4, 'fewer than 20', { size: 10.5, anchor: 'middle', cls: 'tx3 halo' });
          const why = (t.nS[i] === 0 ? 'No twin gave this answer' : t.nS[i] < 20 ? `Only ${t.nS[i]} twins gave this answer` : `Only ${t.nH[i]} people gave this answer`);
          bindTip(rect, () => `<b>${esc(t.a)}</b> answered <b>${t.codesA[i]}</b><br>${why}, so the row is left out<br><span class="m">People ${t.nH[i]} &middot; twins ${t.nS[i]}</span>`, { enter: () => rowEls.forEach(r => r[i].setAttribute('opacity', 0.9)), leave: () => rowEls.forEach(r => r[i].setAttribute('opacity', 0)) });
          continue;
        }
        for (let j = 0; j < Kb; j++) {
          const v = key === 'diff' ? t.H[i][j] - t.S[i][j] : M[i][j]; const x = pl + j * cs;
          const rect = S('rect', { x, y, width: cs - 1.5, height: cs - 1.5, rx: 3, fill: key === 'diff' ? divc(v / 0.5) : heat(key, v) }, svg);
          const bright = key === 'diff' ? Math.abs(v) / 0.5 : v;
          if (cs >= 34) { const tx = TX(svg, x + cs / 2 - 0.75, y + cs / 2 + 3.5, (key === 'diff' && v >= 0 ? '+' : key === 'diff' ? MINUS : '') + Math.abs(v * 100).toFixed(0), { size: 10.5, anchor: 'middle', cls: bright > 0.55 ? '' : 'tx1', w: 500 }); if (bright > 0.6) tx.style.fill = '#0d0e10'; }
          const tt = () => `<b>${esc(t.a)}</b> answered <b>${t.codesA[i]}</b>, then <b>${esc(t.b)}</b> answered <b>${t.codesB[j]}</b><br><span class="h">Human ${pct(t.H[i][j], 1)}</span> (of ${t.nH[i]}) &middot; <span class="s">synthetic ${pct(t.S[i][j], 1)}</span> (of ${t.nS[i]})<br>Earlier wave ${pct(t.W[i] ? t.W[i][j] : 0, 1)}<br>Difference <b>${((t.H[i][j] - t.S[i][j]) * 100).toFixed(1)}</b> points`;
          rect.setAttribute('tabindex', -1);
          bindTip(rect, tt, { enter: () => rowEls.forEach(r => r[i].setAttribute('opacity', 0.9)), leave: () => rowEls.forEach(r => r[i].setAttribute('opacity', 0)) });
        }
      }
      for (let j = 0; j < Kb; j++) TX(svg, pl + j * cs + cs / 2, pt + Ka * cs + 16, String(t.codesB[j]), { size: 12, anchor: 'middle', cls: 'tx1' });
      TX(svg, pl + Kb * cs / 2, Hd - 10, `second answer: ${t.b}`, { size: 11.5, anchor: 'middle', cls: 'tx1' });
      TX(svg, 8, pt + Ka * cs / 2, `first: ${t.a}`, { size: 11.5, anchor: 'middle', cls: 'tx1', rot: -90 });
      const h3 = key === 'diff' ? `${nm} <small>human minus synthetic, in points</small>` : `<span class="dot" style="background:${COL[key]}"></span>${nm}`;
      panels.appendChild(H('div', { class: 'panel' }, [H('h3', { html: h3 }), svg]));
    });
    cards.innerHTML = ''; cards.append(card((t.madS * 100).toFixed(1), 'Mean absolute difference per cell, human against synthetic, in percentage points'),
      card((t.madW * 100).toFixed(1), 'The same, human against the same people in an earlier wave'),
      card(`${ok.filter(Boolean).length} of ${Ka}`, 'Rows with at least 20 respondents on both sides'));
  }
  draw();
})();

/* ---------- figure 7: correlation structure ---------- */
(function fig7() {
  const root = $('#fig7'); const c = D.corr; const m = c.labels.length;
  let order = 'cluster';
  const top = H('div', { class: 'fig-top' }); const ctl = H('div', { class: 'controls' });
  const sg = seg('Order', [['cluster', 'Grouped by human clusters'], ['survey', 'Survey order']], order, v => { order = v; draw(); });
  ctl.append(H('div', { class: 'ctl' }, [H('span', { class: 'lab', text: 'Order' }), sg.el]));
  const lgBox = H('div', { class: 'legend', style: 'gap:8px 20px' }); lgBox.append(legend([[COL.human, 'Human'], [COL.synth, 'Synthetic'], [COL.retest, 'Human, earlier wave']]), diffKey());
  top.append(ctl, lgBox);
  const panels = H('div', { class: 'panels', style: 'grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))' });
  const lower = H('div', { class: 'split', style: 'margin-top:20px' });
  root.append(top, panels, lower, H('p', { class: 'cap', text: 'Matrices show the strength of the rank correlation (darker is stronger); the difference matrix is signed. Hover, tap or focus any cell to read the pair in all three. Right: the share of total variation carried by each principal component. Questions are 10 policy, 8 benefit and risk, 2 choice and 8 purchase items.' }));
  let cells = [];
  const diffM = c.H.map((r, i) => r.map((v, j) => v - c.S[i][j]));
  const mark = (i, j, on) => cells.forEach(cm => [i + '|' + j, j + '|' + i].forEach(k => { const el = cm[k]; if (!el) return; if (on) { el.setAttribute('stroke', '#ebe8e2'); el.setAttribute('stroke-width', 1.4); } else { el.removeAttribute('stroke'); el.removeAttribute('stroke-width'); } }));
  function draw() {
    panels.innerHTML = ''; lower.innerHTML = ''; cells = [];
    const ord = order === 'cluster' ? c.order : [...Array(m).keys()];
    const cs = 10.5, pl = 8, Wd = pl + m * cs + 8;
    [['Human', 'human', c.H], ['Synthetic', 'synth', c.S], ['Difference', 'diff', diffM]].forEach(([nm, key, M], pi) => {
      const svg = S('svg', { viewBox: `0 0 ${Wd} ${m * cs + 14}`, role: 'img', 'aria-label': `${nm} correlation matrix of 28 questions` });
      cells[pi] = {};
      ord.forEach((i, a) => ord.forEach((j, b) => {
        const v = M[i][j];
        const r = S('rect', { x: pl + b * cs, y: 4 + a * cs, width: cs - 0.7, height: cs - 0.7, fill: key === 'diff' ? divc(v / 0.6) : heat(key, Math.min(1, Math.abs(v) / 0.8)) }, svg);
        cells[pi][i + '|' + j] = r;
        if (i !== j) bindTip(r, () => `<b>${esc(c.labels[i])}</b> and <b>${esc(c.labels[j])}</b><br><span class="h">Human ${c.H[i][j].toFixed(2)}</span> &middot; <span class="s">synthetic ${c.S[i][j].toFixed(2)}</span> &middot; earlier wave ${c.W[i][j].toFixed(2)}`, { enter: () => mark(i, j, true), leave: () => mark(i, j, false) });
      }));
      panels.appendChild(H('div', { class: 'panel' }, [H('h3', { html: key === 'diff' ? `${nm} <small>human minus synthetic</small>` : `<span class="dot" style="background:${COL[key]}"></span>${nm}` }), svg]));
    });
    const Wd2 = 560, Hd2 = 280, pl2 = 50, pt = 10, pb = 40; const nc = c.eig.H.length;
    const ymx = Math.max(...c.eig.H, ...c.eig.S, ...c.eig.W) * 1.1;
    const svg = S('svg', { viewBox: `0 0 ${Wd2} ${Hd2}`, role: 'img', 'aria-label': 'Variance explained by each principal component' });
    const X = i => pl2 + i / (nc - 1) * (Wd2 - pl2 - 16), Y = v => pt + (1 - v / ymx) * (Hd2 - pt - pb);
    for (let v = 0; v <= ymx; v += 0.05) { S('line', { x1: pl2, x2: Wd2 - 8, y1: Y(v), y2: Y(v), class: 'grid' }, svg); TX(svg, pl2 - 8, Y(v) + 4, (v * 100).toFixed(0) + '%', { size: 11, anchor: 'end', cls: 'tx3' }); }
    for (let i = 0; i < nc; i++) TX(svg, X(i), Hd2 - 20, String(i + 1), { size: 11, anchor: 'middle', cls: 'tx3' });
    TX(svg, pl2 + (Wd2 - pl2) / 2, Hd2 - 4, 'principal component', { size: 11.5, anchor: 'middle', cls: 'tx1' });
    [['W', 'retest', '5 4'], ['H', 'human', ''], ['S', 'synth', '']].forEach(([k, ck, dash]) => {
      S('path', { d: 'M' + c.eig[k].map((v, i) => `${X(i)},${Y(v)}`).join('L'), fill: 'none', stroke: COL[ck], 'stroke-width': 2.2, 'stroke-dasharray': dash }, svg);
      c.eig[k].forEach((v, i) => S('circle', { cx: X(i), cy: Y(v), r: 2.8, fill: COL[ck] }, svg));
    });
    const cur = S('line', { y1: pt, y2: Hd2 - pb, stroke: 'rgba(235,232,226,.5)', 'stroke-width': 1, opacity: 0 }, svg);
    const hit = S('rect', { x: pl2, y: pt, width: Wd2 - pl2, height: Hd2 - pt - pb, fill: 'transparent' }, svg);
    const at = e => { const r = svg.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * Wd2; return clamp(Math.round((x - pl2) / (Wd2 - pl2 - 16) * (nc - 1)), 0, nc - 1); };
    const html = i => `<b>Component ${i + 1}</b><br><span class="h">Human ${pct(c.eig.H[i], 1)}</span><br><span class="s">Synthetic ${pct(c.eig.S[i], 1)}</span><br>Earlier wave ${pct(c.eig.W[i], 1)}`;
    const upd = e => { const i = at(e); cur.setAttribute('x1', X(i)); cur.setAttribute('x2', X(i)); cur.setAttribute('opacity', 1); showTip(e, html(i)); };
    hit.addEventListener('pointermove', upd); hit.addEventListener('pointerdown', e => { upd(e); clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 3200); });
    hit.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; cur.setAttribute('opacity', 0); hideTip(); });
    lower.appendChild(H('div', { class: 'panel' }, [H('h3', { html: 'Variance carried by each component' }), sx(svg, 490), swipe()]));
    const cd = H('div', { class: 'cards', style: 'grid-template-columns:1fr;margin-top:0' });
    cd.append(card(`${F.mabs_h} vs ${F.mabs_s}`, 'Mean absolute correlation, human against synthetic'), card(`${F.pc1_h}% vs ${F.pc1_s}%`, 'Variation on the first component, human against synthetic'), card(F.mabs_w, 'Mean absolute correlation, the same people in an earlier wave'),
      card(`${F.cd_s} vs ${F.cd_w}`, 'Mean absolute difference between correlation matrices: synthetic against human, earlier wave against human'));
    lower.appendChild(cd);
  }
  draw();
})();

/* ---------- figure 8: respondent map ---------- */
(function fig8() {
  const root = $('#fig8'); const p = D.pca; const B = p.B;
  const diff = p.H.map((r, i) => r.map((v, j) => v - p.S[i][j]));
  const mx = Math.max(...p.H.flat(), ...p.S.flat()); const dmx = Math.max(...diff.flat().map(Math.abs));
  let mode = 'human', arrows = false;
  const top = H('div', { class: 'fig-top' }); const ctl = H('div', { class: 'controls' });
  const sg = seg('Show', [['human', 'Human'], ['synth', 'Synthetic'], ['diff', 'Difference']], mode, v => { mode = v; draw(); });
  const ar = check('a8', 'Show where each twin lands', false, v => { arrows = v; draw(); });
  ctl.append(H('div', { class: 'ctl' }, [H('span', { class: 'lab', text: 'Show' }), sg.el]), ar.el);
  const lg = H('div'); top.append(ctl, lg);
  const split = H('div', { class: 'split fixed' }); const holder = H('div'); const side = H('div');
  split.append(holder, side);
  root.append(top, split, H('p', { class: 'cap', text: `Principal components fitted on people and twins together; the first two carry ${(p.evr[0] * 100).toFixed(0)}% and ${(p.evr[1] * 100).toFixed(0)}% of the variation. Overlap is the shared share of the two densities on a 30 by 30 grid, so it is biased downward at any sample size; the earlier-wave value uses the same grid and is the fair reference. Arrows start where people in a region sit and point to where their own twins land, averaged over regions with at least 12 people.` }));
  function draw() {
    lg.innerHTML = ''; lg.appendChild(mode === 'diff' ? diffKey() : legend([[COL[mode], mode === 'human' ? 'Human respondents' : 'Synthetic twins']].concat(arrows ? [['#ebe8e2', 'Twin displacement']] : [])));
    const cs = 15, pl = 30, pt = 8, N = B * cs, Wd = pl + N + 8, Hd = pt + N + 40;
    holder.innerHTML = '';
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': 'Respondents on the first two principal components' }); holder.appendChild(sx(svg, 440)); holder.appendChild(swipe());
    const G = mode === 'diff' ? diff : mode === 'human' ? p.H : p.S;
    for (let i = 0; i < B; i++) for (let j = 0; j < B; j++) {
      const v = G[i][j]; const x = pl + i * cs, y = pt + (B - 1 - j) * cs;
      const r = S('rect', { x, y, width: cs - 0.6, height: cs - 0.6, fill: mode === 'diff' ? divc(v / dmx) : heat(mode, v / mx) }, svg);
      bindTip(r, () => `<b>${mode === 'diff' ? 'Human minus synthetic' : mode === 'human' ? 'People' : 'Twins'}</b> in this region<br><span class="h">Human ${(p.H[i][j] * 100).toFixed(2)}%</span> of respondents<br><span class="s">Synthetic ${(p.S[i][j] * 100).toFixed(2)}%</span> of twins`, { enter: () => r.setAttribute('stroke', '#ebe8e2'), leave: () => r.removeAttribute('stroke') });
    }
    if (arrows) {
      const defs = S('defs', null, svg); const mk = S('marker', { id: 'ah8', viewBox: '0 0 8 8', refX: 6, refY: 4, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, defs); S('path', { d: 'M0,0L8,4L0,8Z', fill: '#ebe8e2' }, mk);
      p.arrows.forEach(a => {
        const cx = pl + a.cx * N, cy = pt + N - a.cy * N, ex = cx + a.dx * N, ey = cy - a.dy * N;
        S('circle', { cx, cy, r: 2.4, fill: '#0d0e10', stroke: '#ebe8e2', 'stroke-width': 1.2 }, svg);
        S('line', { x1: cx, y1: cy, x2: ex, y2: ey, stroke: '#ebe8e2', 'stroke-width': 1.8, 'marker-end': 'url(#ah8)' }, svg);
        const hit = S('circle', { cx, cy, r: 13, fill: 'transparent', class: 'hit' }, svg);
        bindTip(hit, () => `<b>${a.n} people</b> start here<br>Their twins land on average ${(Math.hypot(a.dx, a.dy) * 100).toFixed(0)}% of the map width away`);
      });
    }
    TX(svg, pl + N / 2, Hd - 8, `component 1 (${(p.evr[0] * 100).toFixed(0)}% of variance)`, { size: 11.5, anchor: 'middle', cls: 'tx1' });
    TX(svg, 12, pt + N / 2, `component 2 (${(p.evr[1] * 100).toFixed(0)}%)`, { size: 11.5, anchor: 'middle', cls: 'tx1', rot: -90 });
    side.innerHTML = '';
    const cd = H('div', { class: 'cards', style: 'grid-template-columns:1fr;margin-top:0' });
    cd.append(card(`${F.overlap}% vs ${F.overlap_w}%`, 'Overlap with people: twins, then the same people in an earlier wave (100% would be identical)'), card(`${F.sp1} / ${F.sp2}`, 'Synthetic spread relative to human on component 1 / component 2'));
    side.appendChild(cd);
  }
  draw();
})();

/* ---------- figure 9: repeats and self-agreement ---------- */
(function fig9() {
  const root = $('#fig9'); const pt = D.patterns; const ag = D.agree;
  const hdr = (t, sub) => H('h3', { style: 'font:600 15px/1.3 var(--sans);margin:0 0 8px', html: `${t} ${sub ? `<small style="font-weight:400;color:var(--fg3)">${sub}</small>` : ''}` });
  const top = H('div', { class: 'fig-top' }); top.append(H('div'), legend([[COL.human, 'Human'], [COL.synth, 'Synthetic'], [COL.retest, 'Human, earlier wave']]));
  const a = H('div'); const b = H('div', { style: 'margin-top:28px' });
  root.append(top, a, b, H('p', { class: 'cap', text: 'Patterns are the full sequence of twelve answers (figure 1 questions). Agreement counts the share of a person’s 60 answers that equal their wave-4 answer. Chance agreement is what the answer shares alone would produce.' }));
  (function () {
    a.appendChild(hdr('Share of respondents covered by the most common patterns', 'hover, tap or drag for a reading'));
    const Wd = 1000, Hd = 320, pl = 54, pr = 14, ptp = 10, pb = 46; const nmax = pt.n;
    const X = k => pl + Math.log10(k) / Math.log10(nmax) * (Wd - pl - pr), Y = v => ptp + (1 - v) * (Hd - ptp - pb);
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': 'Cumulative coverage of the most common answer patterns' }); a.appendChild(sx(svg, 870)); a.appendChild(swipe());
    [0, .25, .5, .75, 1].forEach(v => { S('line', { x1: pl, x2: Wd - pr, y1: Y(v), y2: Y(v), class: 'grid' }, svg); TX(svg, pl - 8, Y(v) + 4, (v * 100) + '%', { size: 11, anchor: 'end', cls: 'tx3' }); });
    [1, 10, 100, 1000].filter(k => k <= nmax).forEach(k => { S('line', { x1: X(k), x2: X(k), y1: ptp, y2: Hd - pb, class: 'grid' }, svg); TX(svg, X(k), Hd - pb + 17, k.toLocaleString('en-US'), { size: 11, anchor: 'middle', cls: 'tx3' }); });
    TX(svg, pl + (Wd - pl) / 2, Hd - 6, 'number of distinct patterns, most common first (log scale)', { size: 11.5, anchor: 'middle', cls: 'tx1' });
    [['W', 'retest', '5 4'], ['H', 'human', ''], ['S', 'synth', '']].forEach(([k, ck, dash]) => S('path', { d: 'M' + pt[k].curve.map(([q, v]) => `${X(q).toFixed(1)},${Y(v).toFixed(1)}`).join('L'), fill: 'none', stroke: COL[ck], 'stroke-width': 2.4, 'stroke-dasharray': dash }, svg));
    const cur = S('line', { y1: ptp, y2: Hd - pb, stroke: 'rgba(235,232,226,.5)', opacity: 0 }, svg);
    const at = (k, kk) => { const c = pt[k].curve; let best = c[0]; for (const pnt of c) if (pnt[0] <= kk) best = pnt; return best[1]; };
    const hit = S('rect', { x: pl, y: ptp, width: Wd - pl - pr, height: Hd - ptp - pb, fill: 'transparent' }, svg);
    const upd = e => {
      const r = svg.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * Wd; const kk = Math.max(1, Math.round(Math.pow(10, (x - pl) / (Wd - pl - pr) * Math.log10(nmax))));
      cur.setAttribute('x1', X(kk)); cur.setAttribute('x2', X(kk)); cur.setAttribute('opacity', 1);
      showTip(e, `<b>The ${kk.toLocaleString('en-US')} most common patterns cover</b><br><span class="h">${pct(at('H', kk), 1)}</span> of people<br><span class="s">${pct(at('S', kk), 1)}</span> of twins<br>${pct(at('W', kk), 1)} of people in an earlier wave`);
    };
    hit.addEventListener('pointermove', upd); hit.addEventListener('pointerdown', e => { upd(e); clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 3200); });
    hit.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; cur.setAttribute('opacity', 0); hideTip(); });
    const cd = H('div', { class: 'cards' });
    cd.append(card(`${pt.H.distinct.toLocaleString('en-US')} vs ${pt.S.distinct.toLocaleString('en-US')}`, 'Distinct patterns, human against synthetic'), card(`${num0(pt.H.eff)} vs ${num0(pt.S.eff)}`, 'Effective number of patterns (exponential of entropy)'), card(`${pt.S.top} vs ${pt.H.top}`, 'Respondents sharing the most common pattern, synthetic against human'));
    a.appendChild(cd);
  })();
  (function () {
    let mode = 'synth';
    b.appendChild(hdr('Agreement with the same person’s wave-4 answers', 'hover, tap or drag for a reading'));
    const Wd = 1000, Hd = 250, pl = 54, pr = 14, ptp = 10, pb = 44; const B = ag.histS.length;
    const mxh = Math.max(...ag.histS, ...ag.histW) * 1.1;
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': 'Distribution of per-person agreement with wave-4 answers' }); b.appendChild(sx(svg, 870)); b.appendChild(swipe());
    const X = v => pl + v * (Wd - pl - pr), Y = v => ptp + (1 - v / mxh) * (Hd - ptp - pb);
    for (let v = 0; v <= mxh; v += 0.05) { S('line', { x1: pl, x2: Wd - pr, y1: Y(v), y2: Y(v), class: 'grid' }, svg); TX(svg, pl - 8, Y(v) + 4, (v * 100).toFixed(0) + '%', { size: 11, anchor: 'end', cls: 'tx3' }); }
    [0, .25, .5, .75, 1].forEach(v => TX(svg, X(v), Hd - pb + 17, (v * 100) + '%', { size: 11, anchor: 'middle', cls: 'tx3' }));
    TX(svg, pl + (Wd - pl) / 2, Hd - 6, 'share of a person’s 60 answers identical to their wave-4 answer', { size: 11.5, anchor: 'middle', cls: 'tx1' });
    TX(svg, 12, ptp + (Hd - ptp - pb) / 2, 'share of people', { size: 11.5, anchor: 'middle', cls: 'tx1', rot: -90 });
    [['histW', 'retest'], ['histS', 'synth']].forEach(([f, ck]) => {
      const pts = [[X(0), Y(0)]]; ag[f].forEach((v, i) => { pts.push([X(i / B), Y(v)], [X((i + 1) / B), Y(v)]); }); pts.push([X(1), Y(0)]);
      S('path', { d: 'M' + pts.map(q => q.join(',')).join('L') + 'Z', fill: COL[ck], 'fill-opacity': 0.32, stroke: COL[ck], 'stroke-width': 1.6 }, svg);
    });
    [['meanW', 'retest'], ['meanS', 'synth']].forEach(([f, ck]) => { S('line', { x1: X(ag[f]), x2: X(ag[f]), y1: ptp, y2: Hd - pb, stroke: COL[ck], 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }, svg); });
    const cur = S('line', { y1: ptp, y2: Hd - pb, stroke: 'rgba(235,232,226,.5)', opacity: 0 }, svg);
    const hit = S('rect', { x: pl, y: ptp, width: Wd - pl - pr, height: Hd - ptp - pb, fill: 'transparent' }, svg);
    const upd = e => {
      const r = svg.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * Wd; const i = clamp(Math.floor((x - pl) / (Wd - pl - pr) * B), 0, B - 1);
      cur.setAttribute('x1', X((i + .5) / B)); cur.setAttribute('x2', X((i + .5) / B)); cur.setAttribute('opacity', 1);
      showTip(e, `<b>${(i / B * 100).toFixed(0)} to ${((i + 1) / B * 100).toFixed(0)}% identical</b><br><span class="s">${pct(ag.histS[i], 1)}</span> of twins match the participant they were built from this closely<br>${pct(ag.histW[i], 1)} of people match their earlier wave this closely`);
    };
    hit.addEventListener('pointermove', upd); hit.addEventListener('pointerdown', e => { upd(e); clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 3200); });
    hit.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; cur.setAttribute('opacity', 0); hideTip(); });
    const cd = H('div', { class: 'cards' });
    cd.append(card(`${F.ag_s}% vs ${F.ag_w}%`, 'Answers identical to wave 4: synthetic twin against the person’s own earlier wave'),
      card(`${F.ch_s}% vs ${F.ch_w}%`, 'Agreement expected by chance from the answer shares alone, for the same two comparisons'),
      card(`${F.kap_s} vs ${F.kap_w}`, 'Chance-corrected agreement (kappa), synthetic twin against earlier wave'),
      card(`${F.ag_better}%`, 'People whose twin agrees with them more than they agree with their earlier self'));
    b.appendChild(cd);
    const cal = H('div', { style: 'margin-top:28px' }); b.appendChild(cal);
    const ctl = H('div', { class: 'controls', style: 'margin-bottom:10px' });
    const sg = seg('Compare', [['synth', 'Synthetic twin'], ['retest', 'Earlier wave'], ['diff', 'Difference']], mode, v => { mode = v; drawCal(); });
    ctl.append(H('div', { class: 'ctl' }, [H('span', { class: 'lab', text: 'Where a second answer lands' }), sg.el]), H('div', { class: 'legend' }, [diffKey()]));
    cal.append(hdr('Where the second answer lands', 'rows: the person’s wave-4 position on the scale; columns: the second answer’s position'), ctl);
    const calHold = H('div', { style: 'max-width:520px' }); cal.appendChild(calHold);
    const dm = ag.calW.map((r, i) => r.map((v, j) => v - ag.calS[i][j]));
    function drawCal() {
      calHold.innerHTML = '';
      const cs = 36, pl2 = 54, pt2 = 6, Wd2 = pl2 + 11 * cs + 6, Hd2 = pt2 + 11 * cs + 52;
      const svg = S('svg', { viewBox: `0 0 ${Wd2} ${Hd2}`, role: 'img', 'aria-label': 'Where the second answer lands given the wave-4 answer' }); calHold.appendChild(sx(svg, 420));
      const M = mode === 'synth' ? ag.calS : mode === 'retest' ? ag.calW : dm;
      for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) {
        const v = M[i][j]; const x = pl2 + j * cs, y = pt2 + (10 - i) * cs;
        const r = S('rect', { x, y, width: cs - 1.5, height: cs - 1.5, rx: 3, fill: mode === 'diff' ? divc(v / 0.5) : heat(mode, v) }, svg);
        bindTip(r, () => `Person at <b>${i * 10}%</b> of the scale<br><span class="s">Twin at ${j * 10}%: ${pct(ag.calS[i][j], 1)}</span><br>Earlier wave at ${j * 10}%: ${pct(ag.calW[i][j], 1)}`, { enter: () => r.setAttribute('stroke', '#ebe8e2'), leave: () => r.removeAttribute('stroke') });
      }
      S('line', { x1: pl2, y1: pt2 + 11 * cs, x2: pl2 + 11 * cs, y2: pt2, stroke: 'rgba(235,232,226,.5)', 'stroke-dasharray': '3 4' }, svg);
      [0, 5, 10].forEach(v => { TX(svg, pl2 + v * cs + cs / 2, pt2 + 11 * cs + 16, (v * 10) + '%', { size: 11, anchor: 'middle', cls: 'tx3' }); TX(svg, pl2 - 8, pt2 + (10 - v) * cs + cs / 2 + 4, (v * 10) + '%', { size: 11, anchor: 'end', cls: 'tx3' }); });
      TX(svg, pl2 + 11 * cs / 2, Hd2 - 8, 'second answer, position on the scale', { size: 11.5, anchor: 'middle', cls: 'tx1' });
    }
    drawCal();
  })();
})();

/* ---------- figure 10: detectability ---------- */
(function fig10() {
  const root = $('#fig10'); const dt = D.detect; const res = dt.res;
  const sty = {
    'Twin-2K: GPT-4.1-mini': ['#e8a45c', ''], 'Control: same people, earlier wave': ['#9ccbd8', '6 4'],
    'ANES: Haiku': ['#f4c48a', '9 3'], 'ANES: Ministral': ['#d9762a', '2 3'], 'ANES: Qwen': ['#f7dcbc', '10 3 2 3'], 'ANES: gpt-oss': ['#c46a22', '1 4'], 'Browser AI agents': ['#e69a9a', '14 4']
  };
  const on = new Set(res.map(r => r.name)); let focus = null; let impKey = 'twin'; let zoom = false;
  const top = H('div', { class: 'fig-top' }); const ctl = H('div', { class: 'controls' });
  const zc = check('z10', 'Zoom into the top-left corner', false, v => { zoom = v; drawRoc(); }); ctl.append(zc.el);
  top.append(ctl, H('div', { class: 'legend' }, [H('span', { html: '<i style="background:transparent;border:1.5px solid #ebe8e2;transform:rotate(45deg);width:8px;height:8px"></i>Diamond: each question shuffled independently' })]));
  const split = H('div', { class: 'split roc' });
  const left = H('div'), right = H('div'); split.append(left, right);
  const lower = H('div', { style: 'margin-top:26px' });
  const rocHold = H('div'); const leg = H('div', { class: 'legend', style: 'margin-top:12px;gap:8px 10px' });
  left.append(rocHold, leg);
  const tbl = dataTable('Show these results as a table', ['Comparison', 'People', 'Synthetic', 'AUC', 'AUC, questions shuffled independently', 'AUC, ANES ratings rounded to tens'], res.map(r => [r.name, String(r.nH), String(r.nS), r.auc.toFixed(3), r.aucMarg.toFixed(3), r.aucBinned ? r.aucBinned.toFixed(3) : 'n/a']));
  root.append(top, split, lower, tbl, H('p', { class: 'cap', text: `Out-of-fold predictions only, five folds, a participant and the twin built from them always in the same fold. Twin-2K uses ${F.n_twins} pairs, ANES ${F.anes_n} pairs, and the agent comparison ${F.ag_nh} people against ${F.ag_na} agent runs, so it also differs in mode and survey version. Importance is the increase in the classifier's log loss when one question is shuffled on held-out respondents; near-perfect separation means many questions carry the same signal, so the bars rank questions and do not show that the rest are harmless.` }));
  const legBtns = new Map();
  function setFocus(name) { focus = focus === name ? null : name; if (focus) { on.clear(); res.forEach(q => on.add(q.name)); } if (name && focus) { const r = res.find(q => q.name === name); impKey = r.group === 'twin' ? 'twin' : r.name === 'ANES: Haiku' ? 'anes' : r.group === 'agents' ? 'agents' : impKey; } syncAll(); }
  function drawRoc() {
    rocHold.innerHTML = '';
    const S0 = 420, pl = 48, pt = 8, Wd = pl + S0 + 14, Hd = pt + S0 + 50;
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': 'ROC curves' }); rocHold.appendChild(sx(svg, 430));
    const x1 = zoom ? 0.1 : 1, y0 = zoom ? 0.8 : 0;
    const X = v => pl + v / x1 * S0, Y = v => pt + (1 - (v - y0) / (1 - y0)) * S0;
    const xt = zoom ? [0, .025, .05, .075, .1] : [0, .25, .5, .75, 1], yt = zoom ? [.8, .85, .9, .95, 1] : [0, .25, .5, .75, 1];
    xt.forEach(v => { S('line', { x1: X(v), x2: X(v), y1: Y(y0), y2: Y(1), class: 'grid' }, svg); TX(svg, X(v), Y(y0) + 16, String(v), { size: 11, anchor: 'middle', cls: 'tx3' }); });
    yt.forEach(v => { S('line', { x1: X(0), x2: X(x1), y1: Y(v), y2: Y(v), class: 'grid' }, svg); TX(svg, pl - 8, Y(v) + 4, String(v), { size: 11, anchor: 'end', cls: 'tx3' }); });
    if (!zoom) { S('line', { x1: X(0), y1: Y(0), x2: X(1), y2: Y(1), stroke: 'rgba(235,232,226,.5)', 'stroke-dasharray': '4 4' }, svg); TX(svg, X(0.5) + 6, Y(0.5) + 18, 'chance', { size: 11, cls: 'tx3', rot: -45 }); }
    const grid = Array.from({ length: 101 }, (_, i) => i / 100);
    const clip = S('clipPath', { id: 'clip10' }, S('defs', null, svg)); S('rect', { x: pl, y: pt, width: S0, height: S0 }, clip);
    const g = S('g', { 'clip-path': 'url(#clip10)' }, svg);
    res.forEach(r => {
      if (!on.has(r.name)) return;
      const dim = focus && focus !== r.name; const [col, dash] = sty[r.name];
      const d = 'M' + r.roc.map((t, i) => `${X(grid[i]).toFixed(1)},${Y(t).toFixed(1)}`).join('L');
      S('path', { d, fill: 'none', stroke: col, 'stroke-width': focus === r.name ? 3.6 : 2.4, 'stroke-dasharray': dash, opacity: dim ? 0.18 : 1 }, g);
      const hp = S('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': 16, class: 'hit stroke' }, g);
      bindTip(hp, () => `<b>${esc(r.name)}</b><br>AUC ${r.auc.toFixed(3)}`);
    });
    TX(svg, pl + S0 / 2, Hd - 8, 'false positive rate (a person flagged as synthetic)', { size: 11.5, anchor: 'middle', cls: 'tx1' });
    TX(svg, 12, pt + S0 / 2, 'true positive rate', { size: 11.5, anchor: 'middle', cls: 'tx1', rot: -90 });
  }
  function drawBars() {
    right.innerHTML = '';
    const rows = [...res].sort((a, b) => b.auc - a.auc); const rh = 42, lab = 214, x0 = 226, pw = 250, Wd = 520, Hd = 34 + rows.length * rh;
    right.appendChild(H('h3', { style: 'font:600 15px/1.3 var(--sans);margin:0 0 8px', text: 'Area under the curve' }));
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'group', 'aria-label': 'AUC by comparison. Press a bar to isolate its curve.' }); right.appendChild(sx(svg, 480));
    const AX = v => x0 + (v - 0.5) / 0.5 * pw;
    [0.5, 0.75, 1].forEach(v => { S('line', { x1: AX(v), x2: AX(v), y1: 22, y2: Hd - 4, class: 'grid' }, svg); TX(svg, AX(v), 14, String(v), { size: 11, anchor: 'middle', cls: 'tx3' }); });
    rows.forEach((r, i) => {
      const y = 34 + i * rh + rh / 2; const w = AX(r.auc) - x0; const isOn = on.has(r.name); const [col] = sty[r.name];
      TX(svg, lab, y + 4, r.name, { size: 12, anchor: 'end', cls: isOn ? 'tx1' : 'tx3' });
      S('rect', { x: x0, y: y - 9, width: Math.max(2, w), height: 18, rx: 2, fill: col, opacity: isOn ? 1 : 0.3 }, svg);
      S('path', { d: `M${AX(r.aucMarg)},${y - 12}l5,5l-5,5l-5,-5Z`, fill: '#0d0e10', stroke: '#ebe8e2', 'stroke-width': 1.3 }, svg);
      TX(svg, x0 + pw + 8, y + 4, r.auc.toFixed(3), { size: 12, cls: 'tx1', w: 600 });
      const bg = S('rect', { x: 0, y: y - rh / 2 + 2, width: Wd, height: rh - 4, rx: 6, fill: focus === r.name ? 'rgba(235,232,226,.07)' : 'transparent', class: 'pick', tabindex: 0, role: 'button', 'aria-pressed': String(focus === r.name), 'aria-label': `Isolate ${r.name}, AUC ${r.auc.toFixed(3)}`, 'data-name': r.name }, svg);
      const extra = r.group === 'anes' ? `<br>Ratings rounded to tens: ${r.aucBinned.toFixed(3)}<br>Multiples of 5: <span class="h">${pct(r.r5H)}</span> of human ratings, <span class="s">${pct(r.r5S)}</span> of ${esc(r.name.split(': ')[1])}'s` : '';
      bindTip(bg, () => `<b>${esc(r.name)}</b><br>AUC <b>${r.auc.toFixed(3)}</b> (${r.nH.toLocaleString('en-US')} people, ${r.nS.toLocaleString('en-US')} synthetic)<br>Questions shuffled independently: ${r.aucMarg.toFixed(3)}${extra}<br><span class="m">Click to isolate this curve</span>`);
      const go = () => { setFocus(r.name); const el = right.querySelector(`[data-name="${r.name.replace(/"/g, '')}"]`); if (el) el.focus(); };
      bg.addEventListener('click', go); bg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
  }
  function buildLegend() {
    res.forEach(r => {
      const [col, dash] = sty[r.name];
      const sw = `<span style="display:inline-block;width:22px;height:0;border-top:3px ${dash ? 'dashed' : 'solid'} ${col};vertical-align:middle;margin-right:8px"></span>`;
      const b = H('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', html: sw + esc(r.name) });
      b.addEventListener('click', () => { on.has(r.name) ? on.delete(r.name) : on.add(r.name); focus = null; if (!on.size) res.forEach(q => on.add(q.name)); syncAll(); });
      legBtns.set(r.name, b); leg.appendChild(b);
    });
  }
  function drawImp() {
    lower.innerHTML = '';
    const names = { twin: 'Twin-2K: GPT-4.1-mini', anes: 'ANES: Haiku', agents: 'Browser AI agents' };
    const ctl2 = H('div', { class: 'controls', style: 'margin-bottom:10px' });
    const sg = seg('Comparison', Object.entries(names), impKey, v => { impKey = v; drawImp(); });
    ctl2.append(H('div', { class: 'ctl' }, [H('span', { class: 'lab', text: 'Most revealing questions' }), sg.el]));
    lower.appendChild(ctl2);
    const rows = dt.imp[impKey]; const rh = 30, lab = 190, x0 = 204, pw = 480, Wd = 900, Hd = 10 + rows.length * rh; const mx = Math.max(...rows.map(r => r[1])) * 1.12;
    const svg = S('svg', { viewBox: `0 0 ${Wd} ${Hd}`, role: 'img', 'aria-label': `Questions that give away ${names[impKey]}` }); lower.appendChild(sx(svg, 790)); lower.appendChild(swipe());
    rows.forEach(([nm, v], i) => {
      const y = 8 + i * rh + rh / 2;
      TX(svg, lab, y + 4, nm, { size: 12.5, anchor: 'end', cls: 'tx1' });
      S('rect', { x: x0, y: y - 9, width: Math.max(2, v / mx * pw), height: 18, rx: 2, fill: sty[names[impKey]][0] }, svg);
      TX(svg, x0 + Math.max(2, v / mx * pw) + 8, y + 4, `+${v.toFixed(3)} log loss`, { size: 12, cls: 'tx3' });
      const hit = S('rect', { x: 0, y: y - rh / 2, width: Wd, height: rh, fill: 'transparent', tabindex: 0, role: 'img', 'aria-label': `Shuffling ${nm} raises log loss by ${v.toFixed(3)}` }, svg);
      bindTip(hit, () => `Shuffling <b>${esc(nm)}</b> raises the classifier’s log loss by <b>${v.toFixed(3)}</b>`);
    });
  }
  function syncAll() {
    drawRoc(); drawBars(); drawImp();
    legBtns.forEach((b, n) => b.setAttribute('aria-pressed', String(on.has(n))));
  }
  buildLegend(); syncAll();
})();

/* first render of the linked figures */
ST.k = nMax(); renderAll();

