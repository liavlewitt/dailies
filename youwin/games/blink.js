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
function BlinkGame(page) {
  const ROWS = [3, 4, 3], COUNT = 10, SHUT = 1700, EVERY = 9000, WIDE = 1000, LAG = 40; // ms: how long each nap lasts, how often all of them are shut at once, and how long they stay wide after a bad tap
  let field = { w: 1000, h: 1000 }, look = null, raf = 0, last = 0; // look: where the mouse is, or the last tap

  function paces() {
    return Array.from({ length: COUNT }, (_, i) => ({ gap: EVERY / (1 + (i * 2 + (i / 3 | 0)) % 3), off: (Ink.hash(i * 7 + 3) - .5) * .36 * SHUT })); // one, two or three naps in every cycle
  }
  const napStart = (e, t) => { const mid = EVERY * .55 + e.off, half = SHUT / 2, k = Math.floor((t - mid + half) / e.gap), a = mid + k * e.gap - half; return t < a + half * 2 ? a : null };
  const napping = (e, t) => { const a = napStart(e, t); return a !== null && a >= e.woke }; // a nap that was broken off isn't picked up again
  const down = (e, t) => e.good || (napping(e, t) && t - napStart(e, t) >= 70) || (e.woke <= t - 70 && napping(e, t - 70) && !napping(e, t)); // the lid takes a moment, both ways
  const asleep = (s, t) => s.eyes.every(e => down(e, t));

  function spots(f) {
    const cw = f.w / Math.max(...ROWS), ch = f.h / ROWS.length, a = Math.min(cw * .41, ch / 2, 210), out = [];
    ROWS.forEach((n, j) => { for (let i = 0; i < n; i++) { const k = out.length, u = Ink.hash(k * 3 + 5) - .5, v = Ink.hash(k * 3 + 6) - .5; out.push({ x: f.w / 2 + (i - (n - 1) / 2) * Math.min(cw, a * 3) + u * a * .22, y: f.h / 2 + (j - (ROWS.length - 1) / 2) * Math.min(ch, a * 3) + a * .27 + v * a * .24, a: a * (.86 + .14 * Ink.hash(k + 40)), tilt: (Ink.hash(k + 90) - .5) * .22 }) } });
    return out;
  }

  function eye(p, seed, x, y, a, tilt, side, e) {
    const o = e.open, low = .34 * a, lid = low + (-.56 * a - low) * o, shut = o < .07, w = e.good ? 2 : 1, dir = 1 - 2 * Math.min(1, o), at = { x, y, a: tilt };
    const arc = h => Array.from({ length: 21 }, (_, i) => { const t = i / 10 - 1; return [t * a, h * (1 - t * t) ** .85] });
    p.n = seed;
    if (shut) p.shape(arc(low), { at, open: 1, amp: .7, w });
    else {
      const edge = p.shape([...arc(lid), ...arc(low).reverse().slice(1, -1)], { at, amp: .7 }), gx = x + e.gx * .36 * a, gy = y - .08 * a + e.gy * .15 * a, small = o > 1 ? 1 - (o - 1) * 1.1 : 1;
      p.clip(edge, () => {
        p.n = seed + 5; p.circle(gx, gy, .38 * a, .38 * a, { see: 1, spot: 1 });
        const dot = (cx, cy, r) => Array.from({ length: 22 }, (_, i) => [cx + r * Math.cos(i * .2856), cy + r * Math.sin(i * .2856)]);
        p.fill(dot(gx, gy, .2 * a * small)); p.erase(dot(gx + .07 * a * small, gy - .08 * a * small, .055 * a * small));
      });
    }
    const c = Math.cos(tilt), s = Math.sin(tilt), h = shut ? low : lid;
    [-.62, -.22, .22, .62].forEach((t, i) => {
      const bx = t * a, by = h * (1 - t * t) ** .85, l = .25 * a, tx = bx + (t * .75 + side * .1) * l, ty = by + dir * l;
      p.n = seed + 10 + i; p.shape([[bx * c - by * s + x, bx * s + by * c + y], [tx * c - ty * s + x, tx * s + ty * c + y]], { open: 1, amp: .4, w: w * .9 });
    });
  }

  const toward = (v, to, step) => Math.abs(to - v) <= step ? to : v + Math.sign(to - v) * step;
  function aim(q) { // where an eye at q looks, each way from -1 to 1
    if (!look) return [0, 0]; const x = look[0] - q.x, y = look[1] - q.y, d = Math.hypot(x, y), k = Math.min(1, d / (q.a * 1.6)) / (d || 1); return [x * k, y * k];
  }
  function move(s, dt, force) { // lids and pupils go to where they should be. Says if anything changed
    const at = spots(field), quick = page.calm || force ? 1e9 : dt; let changed = false;
    s.eyes.forEach((e, i) => {
      const to = e.good || napping(e, s.t) ? 0 : s.t < e.wide ? 1.35 : 1, [x, y] = aim(at[i]), was = e.open + ',' + e.gx + ',' + e.gy;
      e.open = toward(e.open, to, quick / (s.t < e.wide ? 60 : to ? 190 : 130)); if (e.open < .07) { e.gx = x; e.gy = y; return changed ||= was.split(',')[0] !== '' + e.open } // a shut eye opens already looking the right way
      e.gx = toward(e.gx, x, quick / 70); e.gy = toward(e.gy, y, quick / 70);
      if (was !== e.open + ',' + e.gx + ',' + e.gy) changed = true;
    });
    return changed;
  }
  function tick(g) {
    const now = performance.now(), dt = Math.min(100, now - last), s = g.s; last = now;
    if (g.live()) { if (!s.won) s.t += dt; if (move(s, dt)) g.paint(); if (s.done && !s.won && s.eyes.every(e => !e.open)) g.won() }
    raf = requestAnimationFrame(() => tick(g));
  }

  const near = (x, y, ok = () => true) => { let best = -1, least = 1e9; spots(field).forEach((q, i) => { const d = Math.hypot(q.x - x, q.y - y); if (ok(i) && d < least) { least = d; best = i } }); return best };
  let touched = null;
  const level = {
    id: 'blink', name: 'The Eyes Game', count: COUNT, settle: 250,
    field: r => field = r >= 1 ? { w: 1000, h: Math.round(1000 * r) } : { w: Math.round(1000 / r), h: 1000 },
    place(i, f) { const q = spots(f)[i]; return [q.x, q.y, q.a] },
    hit(x, y) { touched = [x, y]; return near(x, y) }, // the whole page can be tapped, not only the eyes
    start(won) { look = null; const s = { t: 0, eyes: paces().map(e => ({ ...e, good: won, woke: 0, wide: 0, open: won ? 0 : 1, gx: 0, gy: 0 })) }; move(s, 0, true); return s },
    enter(g) { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(() => tick(g)) }, leave() { cancelAnimationFrame(raf) },
    tap(s, i, g, at) {
      const now = performance.now(), t = Math.max(0, s.t + (at ? Math.max(-100, Math.min(100, at - last)) - LAG : 0)), q = spots(field)[i], p = at && touched || [q.x, q.y]; touched = null; look = p;
      if (asleep(s, t)) {
        s.eyes[near(...p, j => !s.eyes[j].good)].good = true; s.done = s.eyes.every(e => e.good);
      } else for (const e of s.eyes) { e.good = false; e.woke = e.wide = s.t + WIDE } // the closed ones open again too, and no nodding off until they've calmed down, so tapping nonstop never works
      const all = spots(field); s.eyes.forEach((e, j) => [e.gx, e.gy] = aim(all[j])); // they look at a tap at once
      g.paint();
    },
    draw(p, s, f) {
      spots(f).forEach((q, i) => eye(p, 1000 + i * 60, q.x, q.y, q.a, q.tilt, Ink.hash(i + 70) > .5 ? 1 : -1, s.eyes[i]));
    },
    solve(s) { return asleep(s, s.t) && s.eyes.every(e => e.open < .07) ? [s.eyes.findIndex(e => !e.good), 130] : [-1, 30] }
  };
  const game = TapLevel(page, level), taps = page.box.querySelector('.taps');
  taps.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-label', `Eye ${i + 1}`));
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !page.active()) return; const r = taps.getBoundingClientRect(); look = [(e.clientX - r.left) / r.width * field.w, (e.clientY - r.top) / r.height * field.h] });

  const pad = '\u2002\u2005', face = ROWS.map(n => { const e = Array(n).fill('👁️').join(' '); return n < 4 ? '\u2060' + pad + e + pad : e }).join('\n');
  return { ...game, face: () => face };
}
GAMES.blink=BlinkGame({box:$('#blink'),tools:document.createElement('div'),calm,active:()=>current==='blink',dress:()=>dress(),won:()=>checkWon()});

