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
const near = (list, x, y, reach) => { let best = -1, least = reach; list.forEach(([a, b], i) => { const d = Math.hypot(a - x, b - y); if (d < least) { least = d; best = i } }); return best };
const portrait = (r, lo, hi) => ({ w: 1000, h: Math.round(1000 * Math.min(hi, Math.max(lo, r))) });

function SquiggleGame(page) {
  const THICK = [1, 2, 2.25, 2.5, 2.75, 3]; // line thickness by how many squiggles are in step: 1, 2, 3... The first match has to be obvious
  const BEAT = 2000, CLOSE = 170, LAG = 40, N = 6, SIZE = 142; // ms between changes, and how far off a tap may be and still count as the same moment. LAG: how late a well-timed tap arrives, because of the screen. A slow device's drawing time is added to it
  const TALL = [[.25, .18], [.72, .16], [.27, .51], [.75, .49], [.24, .83], [.73, .83]], WIDE = [[.17, .28], [.5, .24], [.83, .29], [.18, .75], [.5, .73], [.82, .76]], spots = f => (f.h < 900 ? WIDE : TALL).map(([x, y]) => [x * f.w, y * f.h]);
  const TURN = [.3, -.5, 2.6, .1, -1.2, 1.3], ORDER = [[0, 1, 2, 3, 4], [2, 4, 1, 0, 3], [3, 0, 4, 2, 1], [1, 3, 0, 4, 2], [4, 2, 3, 1, 0], [0, 3, 1, 2, 4]], LATE = [0, 730, 1390, 310, 1710, 1050];
  const run = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1))), S = SIZE;
  const FORMS = [
    run(34, t => { const a = t * 15, r = S * (.08 + .92 * t); return [r * Math.cos(a), r * Math.sin(a)] }), // spiral
    run(8, t => [(t * 2 - 1) * S, Math.round(t * 7) % 2 ? S * .62 : -S * .62]), // zigzag
    run(46, t => { const a = t * 6.283 * 3.5; return [(t * 2 - 1) * S * .78 + S * .38 * Math.sin(a), -S * .5 * Math.cos(a)] }), // loops
    run(26, t => [(t * 2 - 1) * S, S * .5 * Math.sin(t * 12.57)]), // wave
    run(40, t => { const a = t * 6.1 + .4; return [S * .84 * Math.sin(2 * a), S * .84 * Math.sin(3 * a + .6)] }), // knot
  ];
  let raf = 0, last = 0, slow = 0;
  const beat = (s, t) => { let changed = false; s.due.forEach((d, i) => { while (s.due[i] <= t) { s.due[i] += BEAT; s.k[i]++; changed = true } }); return changed };
  const same = (a, b) => { const o = (((a - b) % BEAT) + BEAT) % BEAT; return o < .01 || o > BEAT - .01 }; // moments, not turns: one may still be a few ms from changing
  function tick(g) {
    const now = performance.now(), s = g.s; if (g.live()) s.t += Math.min(100, now - last); last = now;
    if (beat(s, s.t)) { g.paint(); slow = Math.min(200, performance.now() - now); if (s.done && !s.won) g.won() }
    raf = requestAnimationFrame(() => tick(g));
  }
  return TapLevel(page, {
    id: 'squiggle', name: 'The Scribbles Game', count: N, settle: 1400, look: { weight: 7 }, field: r => r < .95 ? { w: 1200, h: 760 } : portrait(r, .95, 1.3),
    place: (i, f) => [...spots(f)[i], SIZE * 1.15], hit: (x, y, f) => near(spots(f), x, y, SIZE * 1.5),
    start: won => ({ t: 0, k: ORDER.map(() => 0), due: LATE.map(d => won ? BEAT : d + 300) }),
    enter(g) { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(() => tick(g)) }, leave() { cancelAnimationFrame(raf) },
    tap(s, i, g, at, when) {
      const t = when ?? s.t + (at ? Math.min(100, at - last) - LAG - slow : Math.min(100, performance.now() - last)); let due = t + BEAT, off = CLOSE;
      s.due.forEach((d, j) => { if (j === i) return; const a = d - t, o = a < BEAT / 2 ? a : a - BEAT; if (Math.abs(o) <= off) { off = Math.abs(o); due = o > 0 ? d + BEAT : d } }); // close enough falls in with the nearest one
      s.k[i]++; s.due[i] = due;
      if (s.due.every(d => same(d, due))) s.done = true;
      g.paint();
    },
    draw(p, s, f) { spots(f).forEach(([x, y], i) => { const k = ORDER[i][s.k[i] % 5]; p.n = 400 + i * 50 + k * 7; p.shape(FORMS[k], { at: { x, y, a: TURN[i] }, open: 1, see: 1, curve: k !== 1, amp: .7, w: THICK[s.due.filter(d => same(d, s.due[i])).length - 1] }) }) },
    solve(s) { // tap the next one just as the first changes
      const i = s.due.findIndex(d => !same(d, s.due[0])), left = s.due[0] - s.t;
      return left > BEAT - 400 ? [i, 500, s.due[0] - BEAT] : [-1, Math.max(10, left + 5)];
    }
  });
}

GAMES.squiggle=(id=>SquiggleGame({box:$('#'+id),tools:document.createElement('div'),calm,active:()=>current===id,dress:()=>dress(),won:()=>checkWon()}))('squiggle');
