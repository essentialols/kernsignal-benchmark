/* ---------- background: answer paths wrap into fingerprints as the page scrolls; people left, synthetic twins right ---------- */
(function () {
  const tw = D.datasets.twin, axes = tw.axes, A = axes.length;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const N = 46, M = 72;                                   /* respondents per print, samples along each line */
  const SIDES = [
    { rows: tw.panels[0].rows, rgb: [156, 203, 216] },    /* people */
    { rows: tw.panels[1].rows, rgb: [232, 164, 92] },     /* synthetic twins */
  ];
  const MARK = '255,77,79';                               /* forensic red */
  const ease = t => t * t * (3 - 2 * t);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const jit = (k, i) => { const s = Math.sin(k * 127.1 + i * 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; };

  /* each respondent: the answer position (0 to 1) on every question, ordered so neighbouring ridges look alike */
  SIDES.forEach(side => {
    const step = Math.max(1, Math.floor(side.rows.length / N));
    const pos = [];
    for (let k = 0; k < N; k++) pos.push(side.rows[k * step].map((v, i) => { const K = axes[i].codes.length; return K > 1 ? v / (K - 1) : 0.5; }));
    pos.sort((a, b) => a.reduce((s, x) => s + x, 0) - b.reduce((s, x) => s + x, 0));
    side.pos = pos;
    /* how far each respondent sits from their group's typical answer on every question: this is what shapes their ridge */
    const mean = axes.map((_, i) => side.rows.reduce((t, r) => t + (axes[i].codes.length > 1 ? r[i] / (axes[i].codes.length - 1) : 0.5), 0) / side.rows.length);
    side.dev = pos.map(r => r.map((v, i) => v - mean[i]));
    side.mad = side.dev.map(d => d.reduce((t, x) => t + Math.abs(x), 0) / A);
  });
  /* one bar for both groups: a ridge is marked when its respondent is more unusual than the median person */
  const thr = SIDES[0].mad.slice().sort((a, b) => a - b)[Math.floor(N / 2)];

  const cv = document.createElement('canvas');
  cv.id = 'bg'; cv.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(cv, document.body.firstChild);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;

  const pathPt = (k, i, p) => [14 + (W - 28) * i / (A - 1), 40 + (H - 80) * (1 - p) + jit(k, i) * 6];

  /* a whorl: closed ridges that start as a small twisted core and grow into the rounded outline of a finger pad. Each ridge is a blend of the two
     shapes, so the outline is the outermost ridge itself. s runs once around the ridge from a ragged start */
  const core = (th, u) => 0.06 * (1 + 0.75 * Math.cos(2 * (th - 0.9 - 1.5 * u)));
  const pad = th => Math.pow(Math.pow(Math.abs(Math.cos(th)), 2.5) + Math.pow(Math.abs(Math.sin(th)), 2.5), -1 / 2.5);
  const gapOf = (k, f) => 0.05 + 0.9 * f * f * (0.5 + Math.abs(jit(k, 7)));
  function ridgeBase(k, f, s, dev) {
    const Rx = W * 0.43, Ry = Math.min(H * 0.46, Rx / 0.78);
    const th = (jit(k, 3) + 0.5) * 2 * Math.PI + s * (2 * Math.PI - gapOf(k, f));
    let ruffle = 0;                                                                       /* the ridge ripples with the respondent's answers */
    for (let i = 0; i < A; i++) ruffle += dev[i] * Math.cos((2 + (i % 6)) * th + i * 1.7);
    const rho = core(th, f) * (1 - f) + pad(th) * f + Math.tanh(7.8 * ruffle / Math.sqrt(A)) * 0.5 / (N - 1);
    let x = Rx * rho * Math.cos(th), y = Ry * rho * Math.sin(th);
    x *= 1 - 0.09 * clamp(-y / Ry);                                                       /* a pad is a little narrower at the tip */
    const rot = -0.08, c = Math.cos(rot), sn = Math.sin(rot);
    return [W / 2 + x * c - y * sn, H / 2 + x * sn + y * c];
  }

  /* straight data path and ridge, both as M samples per respondent */
  function geometry() {
    SIDES.forEach(side => {
      side.P = []; side.R = []; side.brk = [];
      for (let k = 0; k < N; k++) {
        const f = k / (N - 1), p = side.pos[k], dv = side.dev[k];
        const P = new Float32Array(M * 2), R = new Float32Array(M * 2);
        for (let j = 0; j < M; j++) {
          const s = j / (M - 1), u = s * (A - 1), i0 = Math.min(A - 2, Math.floor(u)), t = u - i0;
          const a = pathPt(k, i0, p[i0]), b = pathPt(k, i0 + 1, p[i0 + 1]);
          P[2 * j] = a[0] + (b[0] - a[0]) * t; P[2 * j + 1] = a[1] + (b[1] - a[1]) * t;
          const q = ridgeBase(k, f, s, dv);
          R[2 * j] = q[0]; R[2 * j + 1] = q[1];
        }
        side.P.push(P); side.R.push(R);
        /* a break in the ridge, longer for respondents whose answers are unusual */
        const b0 = 0.1 + 0.8 * Math.abs(jit(k, 5)), bl = f > 0.3 ? (0.01 + 0.09 * f * f) * (0.3 + 4.5 * side.mad[k]) : 0;
        side.brk.push({ b0, bl, j0: Math.round(b0 * (M - 1)), mark: bl > 0 && side.mad[k] > thr });
      }
    });
  }

  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const vw = window.innerWidth, vh = window.innerHeight;
    W = vw / 2; H = vh;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    geometry();
  }

  /* The whole page is the timeline (p = how far down the page the reader is):
       p 0 to 0.62   answer paths wrap into ridges, innermost first, so the print grows outward
       p 0.66 to 0.95  the red squares are placed one after another
       p 0.6 to 1    the finished prints turn slightly and fade back so text stays readable
     mx: 0 = answer paths, 1 = fingerprints. mk: 0 to 1 progress of the marking. rest: 0 to 1 progress of the turn */
  function frame(mx, mk, rest) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 2 * W, H);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const dim = 1 - 0.35 * rest;
    SIDES.forEach((side, si) => {
      const c = side.rgb;
      ctx.save();
      ctx.translate(si * W, 0);
      if (mx < 1) {                                            /* question axes fade out as the lines leave them */
        ctx.save(); ctx.globalAlpha = (1 - mx) * 0.7; ctx.strokeStyle = 'rgba(235,232,226,.09)'; ctx.lineWidth = 1;
        for (let i = 0; i < A; i++) { const x = pathPt(0, i, 0)[0]; ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x, H - 30); ctx.stroke(); }
        ctx.restore();
      }
      ctx.translate(W / 2, H / 2); ctx.rotate(rest * 0.3 * (si ? -1 : 1)); ctx.translate(-W / 2, -H / 2);
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${(0.13 + 0.34 * mx) * dim})`;
      ctx.lineWidth = 0.9 + 0.9 * mx;
      const marks = [];
      for (let k = 0; k < N; k++) {
        const P = side.P[k], R = side.R[k], br = side.brk[k];
        const d = ease(clamp(mx * 1.5 - (1 - k / (N - 1)) * 0.5));   /* inner ridges settle first, so the print grows outward */
        ctx.beginPath();
        let pen = false;
        for (let j = 0; j < M; j++) {
          const sj = j / (M - 1), x = P[2 * j] + (R[2 * j] - P[2 * j]) * d, y = P[2 * j + 1] + (R[2 * j + 1] - P[2 * j + 1]) * d;
          if (d > 0.7 && sj > br.b0 && sj < br.b0 + br.bl) { pen = false; continue; }
          if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; }
        }
        ctx.stroke();
        if (br.mark && d > 0.95) { const j = br.j0; marks.push([P[2 * j] + (R[2 * j] - P[2 * j]) * d, P[2 * j + 1] + (R[2 * j + 1] - P[2 * j + 1]) * d]); }
      }
      /* forensic marking: red squares on the ridge endings that come from unusual respondents */
      if (mk > 0) {
        ctx.lineWidth = 1.5; ctx.lineJoin = 'miter';
        const z = Math.max(10, Math.min(18, H * 0.018)), n = marks.length;
        marks.forEach(([x, y], i) => {
          const a = clamp(mk * (n + 2) - i) * dim;                 /* one square after the other */
          if (a <= 0) return;
          const zz = z * (1.6 - 0.6 * clamp(mk * (n + 2) - i));    /* each closes in on its ridge ending */
          ctx.strokeStyle = `rgba(${MARK},${0.85 * a})`;
          ctx.strokeRect(x - zz / 2, y - zz / 2, zz, zz);
        });
      }
      ctx.restore();
    });
  }

  let raf = 0;
  function onScroll() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const y = window.scrollY, vh = window.innerHeight, doc = document.documentElement.scrollHeight - vh;
      const p = clamp(y / Math.max(1, doc));
      frame(clamp(p / 0.62), clamp((p - 0.66) / 0.29), clamp((p - 0.6) / 0.4));
    });
  }
  size();
  if (reduce) frame(1, 1, 0);
  else {
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { size(); reduce ? frame(1, 1, 0) : onScroll(); }, 120); });
})();
