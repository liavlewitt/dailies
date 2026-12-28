function TapLevel(page, level) {
  const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e };
  const cv = page.box.querySelector('canvas'), hold = el('div', { className: 'taps' }), KEY = 'you-win-' + level.id;
  cv.replaceWith(hold); hold.append(cv);
  const design = Design.level(level.name, level.look || {}, () => { page.dress(); paint() }, level.id);
  let field = { w: 1000, h: 1000 }, s, plan = 0, saved = false;
  try { saved = !!JSON.parse(store.getItem(KEY)) } catch { }
  const keep = v => { saved = v; try { v ? store.setItem(KEY, 'true') : store.removeItem(KEY) } catch { } };

  function paint() { if (cv.clientWidth) Ink.render(cv, { w: field.w, h: field.h, ref: Math.min(cv.clientWidth * 1.5, 900), draw: p => level.draw(p, s, field) }, design.style) }
  function won() { if (s.won) return; s.won = true; keep(true); page.won() }
  const api = { get s() { return s }, paint, won, calm: page.calm, live: () => page.active() && !Design.open && !Archive.shown && !document.hidden };
  function tap(i, own = true, at, when) { if (s.won || s.done) return; if (own) stop(); level.tap(s, i, api, at, when) } // at: when a finger or mouse went down. when: for Solve, an exact moment in the level's own time
  function stop() { plan++ }
  function reopen() { stop(); level.leave?.(); s = level.start(saved); s.won = saved; level.enter?.(api); paint(); page.won() }

  const keys = Array.from({ length: level.count }, (_, i) => { const b = el('button', { type: 'button' }); b.setAttribute('aria-label', `Shape ${i + 1}`); b.onclick = () => tap(i); hold.append(b); return b });
  hold.addEventListener('pointerdown', e => {
    if (e.button) return; const r = cv.getBoundingClientRect(), i = level.hit((e.clientX - r.left) / r.width * field.w, (e.clientY - r.top) / r.height * field.h, field);
    if (i >= 0) tap(i, true, e.timeStamp);
  });
  if (level.exact) hold.addEventListener('pointermove', e => { // the hand shows only where a click counts
    const r = cv.getBoundingClientRect(); hold.style.cursor = level.hit((e.clientX - r.left) / r.width * field.w, (e.clientY - r.top) / r.height * field.h, field) < 0 ? 'default' : '';
  });
  new ResizeObserver(() => {
    const W = page.box.clientWidth - 16, H = page.box.clientHeight - 16; if (W <= 0 || H <= 0) return;
    field = level.field(H / W); const z = Math.min(W / field.w, H / field.h, 640 / Math.min(field.w, field.h, 1000));
    for (const e of [cv, hold]) { e.style.width = Math.floor(field.w * z) + 'px'; e.style.height = Math.floor(field.h * z) + 'px' }
    keys.forEach((b, i) => { const [x, y, d] = level.place(i, field); b.style.cssText = `left:${(x - d) / field.w * 100}%;top:${(y - d) / field.h * 100}%;width:${d * 2 / field.w * 100}%;height:${d * 2 / field.h * 100}%` });
    paint();
  }).observe(page.box);

  const solve = el('button', { type: 'button', textContent: 'Solve' });
  solve.onclick = e => {
    if (e.detail) solve.blur(); if (s.won) { keep(false); reopen() } stop(); const mine = plan;
    const step = () => { if (plan !== mine || !page.active() || s.won || s.done) return; const [i, wait, when] = level.solve(s, api); if (i >= 0) tap(i, false, 0, when); setTimeout(step, wait) }; step();
  };
  s = level.start(saved); s.won = saved;
  return {
    design, won: () => s.won, settle: () => level.settle, refresh: reopen,
    reset() { keep(false); reopen() },
    show() { page.tools.replaceChildren(solve); page.tools.hidden = false; level.enter?.(api); paint() },
    hide() { stop(); level.leave?.(); page.tools.hidden = true }
  };
}
const on = (edge, line, x, y) => {
  let inside = false;
  for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
    const [a, b] = edge[i], [c, d] = edge[j], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1)));
    if (Math.hypot(a + t * u - x, b + t * v - y) <= line / 2) return true;
    if (b > y !== d > y && x < a + u * (y - b) / v) inside = !inside;
  }
  return inside;
};
const portrait = (r, lo, hi) => ({ w: 1000, h: Math.round(1000 * Math.min(hi, Math.max(lo, r))) });

function PatternGame(page) {
  const KINDS = 5, FIRST = [0, 3, 1, 4, 2, 0, 3], R = 128; // FIRST: each shape's pattern at the start. 12 taps at best
  const AT = [[.31, .175], [.7, .18], [.165, .5], [.505, .49], [.835, .515], [.3, .825], [.69, .835]], spots = f => AT.map(([x, y]) => [x * f.w, y * f.h]);
  const ring = (n, r, a = -Math.PI / 2) => Array.from({ length: n }, (_, i) => { const q = typeof r === 'function' ? r(i) : r; return [R * q * Math.cos(a + i * 2 * Math.PI / n), R * q * Math.sin(a + i * 2 * Math.PI / n)] });
  const FORMS = [[ring(12, .98), 1], [ring(10, i => i % 2 ? .62 : 1.2).map(([x, y]) => [x, y + 8])], [ring(9, i => [1.1, .86, 1.06, .9, 1.08, .84, 1.1, .9, .96][i]), 1], [[[0, -R * 1.02], [R * 1.12, R * .86], [-R * 1.12, R * .86]]],
    [[[-.38, -1.05], [.38, -1.05], [.38, -.38], [1.05, -.38], [1.05, .38], [.38, .38], [.38, 1.05], [-.38, 1.05], [-.38, .38], [-1.05, .38], [-1.05, -.38], [-.38, -.38]].map(([x, y]) => [x * R, y * R])], [[[-.9, -.9], [.9, -.9], [.9, .9], [-.9, .9]].map(([x, y]) => [x * R, y * R])], [ring(6, 1.06, 0)]];
  const edges = []; let line = 0; // where each shape was last drawn, for telling what a tap is on
  function fill(p, k) {
    const E = R * 1.25, o = { amp: .35, w: .85 };
    if (k === 0) for (let d = -E * 2; d <= E * 2; d += 40) p.line(d - E, E, d + E, -E, o); // stripes
    if (k === 1) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const x = i * 46 + (j % 2 ? 23 : 0), y = j * 40; p.fill(Array.from({ length: 10 }, (_, q) => [x + (10.5 + 2 * Ink.noise(i * 9 + j, q)) * Math.cos(q * .628), y + 10.5 * Math.sin(q * .628)])) } // dots
    if (k === 2) for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) if ((i + j) % 2) p.fill([[i * 44, j * 44], [i * 44 + 44, j * 44], [i * 44 + 44, j * 44 + 44], [i * 44, j * 44 + 44]]); // checks
    if (k === 3) for (let y = -E; y <= E; y += 38) p.curve(Array.from({ length: 15 }, (_, i) => [(i - 7) * 24, y + (i % 2 ? 11 : -11)]), o); // waves
    if (k === 4) for (let d = -E; d <= E; d += 42) { p.line(-E, d, E, d, o); p.line(d, -E, d, E, o) } // grid
  }
  return TapLevel(page, {
    id: 'pattern', name: 'The Pattern Game', count: 7, settle: 300, field: r => portrait(r, .93, 1.3),
    place: (i, f) => [...spots(f)[i], R * 1.1], exact: true, hit: (x, y) => edges.findIndex(e => on(e, line, x, y)),
    start: won => ({ k: won ? FIRST.map(() => 0) : [...FIRST] }),
    tap(s, i, g) { s.k = s.k.map((k, j) => j === i ? k : (k + 1) % KINDS); g.paint(); if (s.k.every(k => k === s.k[0])) g.won() },
    draw(p, s, f) {
      spots(f).forEach(([x, y], i) => {
        const [pts, curve] = FORMS[i]; p.n = 500 + i * 300; const at = { x, y, a: 0 };
        const edge = edges[i] = p.shape(pts, { at, curve, spot: 1, amp: .6 }); line = p.w;
        p.clip(edge, () => { for (const c of [p.m, p.s]) c.translate(x, y); p.n = 600 + i * 300; fill(p, s.k[i]) });
      });
    },
    solve(s) { // each shape has to be tapped as many times as it's ahead of the others, up to a constant
      const sum = k => s.k.reduce((n, x) => n + (x + k) % KINDS, 0), k = [0, 1, 2, 3, 4].reduce((a, b) => sum(b) < sum(a) ? b : a);
      return [s.k.findIndex(x => (x + k) % KINDS), 350];
    }
  });
}

GAMES.pattern=(id=>PatternGame({box:$('#'+id),tools:document.createElement('div'),calm,active:()=>current===id,dress:()=>dress(),won:()=>checkWon()}))('pattern');
