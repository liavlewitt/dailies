// Three original levels that are only ever tapped: The Pattern Game, The Scribbles Game and The Blot Game.
// What they share comes first. Each level gives it a field to draw on, a drawing, and what a tap does.
// page: box (the level), tools (the row under the prototype bar), calm, active(), dress(), won() (tells the page something changed).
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

  // One button per shape, only for keyboards and screen readers. Fingers and mice go to whichever shape is under them.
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
// Is this point on the shape as it's drawn, its line included? edge: the drawn outline. line: how thick it is.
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

// ---- The Pattern Game: a tap changes the pattern of every shape except the one that was tapped. It's won when they all match.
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

// ---- The Scribbles Game: every squiggle changes by itself, all at the same speed but out of step. A tap changes one right away and restarts its clock.
// Squiggles that change at the same moment as another one are drawn thicker, and thicker again for each one that joins. It's won when they all do.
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

// ---- The Blot Game: a tap gives a blot a quarter turn. When they're all the right way up, the paper left between the three rows says YOU, then WIN.
function BlotGame(page) {
  const S = 250, COLS = 4, ROWS = 3, EDGE = 20, R = 33, H = 80; // R: half the width of the letters' lines. H: half their height, line not included
  const FIRST = [1, 3, 2, 1, 2, 1, 3, 2, 3, 2, 1, 3]; // quarter turns away from upright at the start, reading across
  const oval = (x, y, rx, ry) => Array.from({ length: 41 }, (_, i) => { const a = i / 40 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), e = 2 / 2.4; return [x + rx * Math.sign(c) * Math.abs(c) ** e, y + ry * Math.sign(s) * Math.abs(s) ** e] });
  const Y = S, W = S * 2; // each word runs along the line between two rows
  const LETTERS = [
    [[60, Y - H], [165, Y + 10], [270, Y - H]], [[165, Y + 10], [165, Y + H]], // Y
    oval(500, Y, 110, H + 4), // O
    [[735, Y - H], ...oval(830, Y, 95, H + 3).slice(0, 21).reverse(), [925, Y - H]], // U
    [[105, W - H], [181, W + H], [245, W - H * .55], [309, W + H], [385, W - H]], // W
    [[515, W - H], [515, W + H]], // I
    [[645, W + H], [645, W - H], [835, W + H], [835, W - H]], // N
  ];
  const lines = LETTERS.flatMap(l => l.slice(1).map((b, i) => [l[i], b]));
  let cuts;
  // Cuts the blots: each is a rounded, wavy square with the letters taken out.
  function cut() {
    if (cuts) return cuts;
    const seam = 7, wave = 5, soft = 18, out = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      const cx = (i + .5) * S, cy = (j + .5) * S, half = S / 2 - seam, st = 5, n = Math.ceil((S + 40) / st), M = n + 1, o = -n * st / 2, z = (j * COLS + i) * 5;
      const mine = lines.filter(([a, b]) => Math.max(a[0], b[0]) > cx - S && Math.min(a[0], b[0]) < cx + S && Math.max(a[1], b[1]) > cy - S && Math.min(a[1], b[1]) < cy + S);
      const ink = (x, y) => { // below 0 is ink
        const middle = Math.hypot(x + cx - 500, y + cy - Y) < 60, r = middle ? 12 : 54; // the four corners inside the O stay sharp, so its middle isn't lost
        const qx = Math.abs(x) - half + r, qy = Math.abs(y) - half + r, box = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r + Math.abs(wave * (Ink.noise(z + 1, (x + y) / 46 + 50) + Ink.noise(z + 2, (x - y) / 46 + 50)));
        let d = 1e9; for (const [a, b] of mine) { const dx = b[0] - a[0], dy = b[1] - a[1], q = Math.max(0, Math.min(1, ((x + cx - a[0]) * dx + (y + cy - a[1]) * dy) / (dx * dx + dy * dy))); d = Math.min(d, Math.hypot(x + cx - a[0] - q * dx, y + cy - a[1] - q * dy)) }
        const pen = R - d, u = Math.max(soft - Math.abs(box - pen), 0) / soft; return Math.max(box, pen) + u * u * soft / 4 || 1e-6;
      };
      const v = new Float64Array(M * M); for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) v[b * M + a] = ink(o + a * st, o + b * st);
      // follow the edge of the ink from cell to cell
      const next = new Map(), where = new Map();
      const cross = (a, b) => { if (a > b) [a, b] = [b, a]; const flat = b - a === 1, k = a * 2 + (flat ? 0 : 1), q = v[a] / (v[a] - v[b]), x = a % M, y = a / M | 0; where.set(k, flat ? [o + (x + q) * st, o + y * st] : [o + x * st, o + (y + q) * st]); return k };
      for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
        const c0 = b * M + a, c = [c0, c0 + 1, c0 + M + 1, c0 + M], ins = [], outs = [];
        for (let e = 0; e < 4; e++) { const p = c[e], q = c[(e + 1) % 4]; if ((v[p] < 0) !== (v[q] < 0)) (v[p] < 0 ? outs : ins).push([e, cross(p, q)]) }
        for (const [e, k] of outs) next.set(k, ins.reduce((m, q) => (e - q[0] + 4) % 4 < (e - m[0] + 4) % 4 ? q : m)[1]);
      }
      const loops = [], left = new Set(next.keys());
      while (left.size) {
        let [k] = left; const pts = []; while (left.delete(k)) { pts.push(where.get(k)); k = next.get(k) }
        const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2; if (Math.abs(area) > 300) loops.push(pts.filter((_, i) => i % 2 === 0));
      }
      out.push(loops);
    }
    return cuts = out;
  }
  const spot = i => [EDGE + (i % COLS + .5) * S, EDGE + ((i / COLS | 0) + .5) * S];
  let raf = 0, spin = {}; // spin: turns still being drawn, blot -> when it was tapped
  const SPIN = page.calm ? 0 : 170;
  function tick(g) {
    const now = performance.now(), s = g.s; for (const i in spin) if (now - spin[i] >= SPIN) delete spin[i];
    const turning = Object.keys(spin).length;
    g.paint(); if (turning) raf = requestAnimationFrame(() => tick(g)); else { raf = 0; if (s.done) g.won() }
  }
  return TapLevel(page, {
    id: 'blot', name: 'The Blot Game', count: COLS * ROWS, settle: 200, look: { solid: true }, field: () => ({ w: COLS * S + EDGE * 2, h: ROWS * S + EDGE * 2 }),
    place: i => [...spot(i), S / 2 - 8], hit: (x, y) => { const a = Math.floor((x - EDGE) / S), b = Math.floor((y - EDGE) / S); return a < 0 || b < 0 || a >= COLS || b >= ROWS ? -1 : b * COLS + a },
    start(won) { cancelAnimationFrame(raf); raf = 0; spin = {}; return { r: won ? FIRST.map(() => 0) : [...FIRST] } },
    enter(g) { if (g.s.done && !g.s.won) tick(g) }, leave() { cancelAnimationFrame(raf); raf = 0; spin = {} },
    tap(s, i, g) { s.r[i] = (s.r[i] + 1) % 4; spin[i] = performance.now(); if (s.r.every(r => !r)) s.done = true; if (!raf) tick(g) },
    draw(p, s) {
      const now = performance.now(), all = cut(), order = all.map((_, i) => i).sort((a, b) => (a in spin) - (b in spin)); // whatever is turning goes on top
      for (const i of order) {
        const [x, y] = spot(i), t = i in spin ? Math.min(1, (now - spin[i]) / (SPIN || 1)) : 1, a = (s.r[i] - 1 + t * (2 - t)) * Math.PI / 2; p.n = 100 + i * 20;
        for (const pts of all[i]) p.shape(pts, { at: { x, y, a }, amp: .3, solid: 1, spot: 1 });
      }
    },
    solve(s) { return [s.r.findIndex(r => r), 230] }
  });
}
GAMES.squiggle=(id=>SquiggleGame({box:$('#'+id),tools:document.createElement('div'),calm,active:()=>current===id,dress:()=>dress(),won:()=>checkWon()}))('squiggle');
