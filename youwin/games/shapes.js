function ShapesRules() {
  const N = 7, DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }, KEYS = Object.keys(DIRS);
  const next = (c, d) => { const x = c % N + DIRS[d][0], y = (c / N | 0) + DIRS[d][1]; return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x };
  const parse = b => b.map.join('');
  const start = b => ({ p: b.shapes.map(g => [...g]), turn: b.shapes.findIndex(g => g.length), over: '' });
  function move(map, s, d) {
    const t = { p: s.p.map(g => [...g]), turn: s.turn, over: '' }, g = s.turn;
    t.p[g] = t.p[g].map(c => { const n = next(c, d); return n < 0 || map[n] === '#' ? c : n });
    const [q] = t.p[0];
    if (q !== undefined) { if (map[q] === 'o' && !t.p[1].includes(q) && !t.p[2].includes(q)) t.over = 'lost'; else if (map[q] === 'z') t.over = 'won' }
    for (let k = 1; k <= 3; k++) if (t.p[(g + 3 - k) % 3].length) { t.turn = (g + 3 - k) % 3; break } // circle, squares, triangles
    return t;
  }
  function solve(b, from, limit = 22000000) {
    if (from.over) return from.over === 'won' ? [] : null;
    if (from.turn < 0) return null;
    const map = parse(b), open = [...map].flatMap((c, i) => c === '#' ? [] : i), O = open.length, id = new Map(open.map((c, i) => [c, i])), hole = open.map(c => map[c] === 'o'), end = open.map(c => map[c] === 'z');
    const go = KEYS.map(k => Int32Array.from(open, c => id.get(next(c, k)) ?? -1)), kind = from.p.flatMap((g, k) => g.map(() => k)), n = kind.length, turns = [0, 1, 2].map(k => { for (let i = 1; i <= 3; i++) if (from.p[(k + 3 - i) % 3].length) return (k + 3 - i) % 3 });
    if (3 * O ** n > 2 ** 31) return;
    const seen = new Uint32Array(Math.ceil(3 * O ** n / 32)), p = new Int32Array(n), q = new Int32Array(n);
    let size = 1 << 20, list = new Int32Array(size), prev = new Int32Array(size), count = 0;
    const add = (a, turn, i, m) => {
      for (let x = 1; x < n; x++) for (let y = x; y && kind[y] === kind[y - 1] && a[y] < a[y - 1]; y--) { const h = a[y]; a[y] = a[y - 1]; a[y - 1] = h }
      let v = turn; for (let x = 0; x < n; x++) v = v * O + a[x]; if (seen[v >>> 5] >>> (v & 31) & 1) return; seen[v >>> 5] |= 1 << (v & 31);
      if (count === size) { size *= 2; const l = new Int32Array(size), r = new Int32Array(size); l.set(list); r.set(prev); list = l; prev = r }
      list[count] = v; prev[count++] = i * 4 + m;
    };
    add(Int32Array.from(from.p.flat(), c => id.get(c)), from.turn, 0, 0);
    for (let i = 0; i < count; i++) {
      let v = list[i]; for (let x = n; x--;) { p[x] = v % O; v = Math.floor(v / O) } const turn = v, main = kind[0] ? -1 : p[0];
      for (let m = 0; m < 4; m++) {
        const to = go[m]; let over = 0;
        for (let x = 0; x < n; x++) q[x] = kind[x] === turn && to[p[x]] >= 0 ? to[p[x]] : p[x];
        if (main >= 0) { if (end[q[0]]) over = 1; else if (hole[q[0]]) { over = -1; for (let x = 1; x < n; x++) if (q[x] === q[0]) over = 0 } }
        if (over < 0) continue;
        if (over) { const path = [KEYS[m]]; for (let k = i; k; k = prev[k] >> 2) path.unshift(KEYS[prev[k] & 3]); return path }
        if (count >= limit) return; add(q, turns[turn], i, m);
      }
    }
    return null;
  }
  return { N, KEYS, next, parse, start, move, solve };
}

function ShapesGame(page) {
  const R = ShapesRules(), { N } = R, C = 100, PAD = 34, SIDE = N * C + PAD * 2; // drawing units
  const FIRST = { map: ['....###', '....###', '....##z', '....ooz', '....##z', '....###', '....###'], shapes: [[24], [35, 23], [22, 7]] };
  const YELLOW = '#f0ff00', COLORS = [YELLOW, '#0000ff', '#ff2e00'], BRUSH = { C: 'Circle', T: 'Triangle', S: 'Square', '#': 'Wall', z: 'Finish', o: 'Hole', '.': 'Erase' };
  const MOST = 8, STEP = page.calm ? 0 : 130, KEY = 'you-win-crossing-2';
  const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e };
  const cv = page.box.querySelector('canvas'), design = Design.level('The Shapes Game', { solid: true }, () => { page.dress(); paint() }, 'shapes');

  let mine = null, win = null; // a board changed in the editor, and where everything stood when it was won
  const cells = g => Array.isArray(g) && g.every(c => Number.isInteger(c) && c >= 0 && c < N * N), three = g => Array.isArray(g) && g.length === 3 && g.every(cells);
  const good = b => b && Array.isArray(b.map) && b.map.length === N && b.map.every(r => /^[#.zo]{7}$/.test(r)) && three(b.shapes);
  try { const v = JSON.parse(store.getItem(KEY)) || {}; if (good(v.mine)) mine = v.mine; if (three(v.win?.p) && v.win.over === 'won') win = v.win } catch { }
  const keep = () => { try { store.setItem(KEY, JSON.stringify({ mine, win })) } catch { } };

  let board, map, s, anim, raf = 0, editing = false, brush = '#', plan = 0;
  const xy = c => [PAD + (c % N + .5) * C, PAD + ((c / N | 0) + .5) * C];

  const form = (k, r) => k === 2 ? [[-r, -r], [r, -r], [r, r], [-r, r]] : k === 1 ? [[0, -r * 1.2], [r * 1.18, r * .95], [-r * 1.18, r * .95]] : Array.from({ length: 12 }, (_, i) => [r * 1.08 * Math.cos(i * Math.PI / 6), r * 1.08 * Math.sin(i * Math.PI / 6)]);
  function shape(p, k, i, x, y, size, o) {
    p.n = 1000 + k * 100 + i * 10; // a fixed seed, so its outline never flickers
    p.shape(form(k, 29 * size), { at: { x, y, a: 0 }, curve: k === 0, amp: .8, solid: 1, spot: 1, tint: { hex: COLORS[k] }, ...o });
  }
  function edges() {
    const open = c => c >= 0 && map[c] !== '#', at = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x, from = new Map();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!open(at(x, y))) continue;
      for (const [dx, dy, a, b, c, d] of [[0, -1, 0, 0, 1, 0], [1, 0, 1, 0, 1, 1], [0, 1, 1, 1, 0, 1], [-1, 0, 0, 1, 0, 0]]) if (!open(at(x + dx, y + dy))) { const k = [x + a, y + b] + ''; from.set(k, [...(from.get(k) || []), [x + c, y + d]]) }
    }
    const paths = [];
    const walk = k => { // turn right where two walls meet at a corner, so each keeps its own outline
      const pts = [k.split(',').map(Number)];
      for (let was; from.get(k)?.length; k = pts[pts.length - 1] + '') {
        const list = from.get(k), [x, y] = pts[pts.length - 1]; let i = 0;
        if (was && list.length > 1) i = Math.max(0, list.findIndex(q => (q[0] - x) * -was[1] + (q[1] - y) * was[0] > 0));
        const q = list.splice(i, 1)[0]; if (was && q[0] - x === was[0] && q[1] - y === was[1]) pts.pop(); was = [q[0] - x, q[1] - y]; pts.push(q);
        if (q + '' === pts[0] + '') break;
      }
      return pts;
    };
    for (const k of from.keys()) while (from.get(k).length) { const p = walk(k); p.pop(); paths.push(p) }
    return paths.map(p => p.map(q => [PAD + q[0] * C, PAD + q[1] * C]));
  }
  function draw(p, t) {
    const cell = c => [PAD + c % N * C, PAD + (c / N | 0) * C];
    const outside = new Set(), spread = c => { if (c < 0 || map[c] !== '#' || outside.has(c)) return; outside.add(c); for (const d of R.KEYS) spread(R.next(c, d)) };
    for (let i = 0; i < N; i++) [i, i + N * (N - 1), i * N, i * N + N - 1].forEach(spread); // walls that reach the edge of the board are just the outside
    for (let c = 0; c < N * N; c++) if (map[c] === 'z') { // yellow behind the finish, stretched a little under the next cell so there's no seam
      const [x, y] = cell(c), w = C + (map[R.next(c, 'right')] === 'z') * 4, h = C + (map[R.next(c, 'down')] === 'z') * 4; p.n = 40;
      p.shape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { only: 1, solid: 1, amp: 0, tint: { hex: YELLOW } });
    }
    for (let c = 0; c < N * N; c++) {
      const [x, y] = cell(c); p.n = 100 + c * 8;
      if (map[c] === '#' && !outside.has(c)) for (const d of [30, 65, 100, 135, 170]) p.line(x + Math.max(0, d - C), y + Math.min(C, d), x + Math.min(C, d), y + Math.max(0, d - C), { w: .42, amp: .4 });
      if (map[c] === 'z') for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) p.fill([[x + i * 25, y + j * 25], [x + i * 25 + 25, y + j * 25], [x + i * 25 + 25, y + j * 25 + 25], [x + i * 25, y + j * 25 + 25]]);
      if (map[c] === 'o') p.fill([[x, y], [x + C, y], [x + C, y + C], [x, y + C]]);
    }
    p.n = 60; for (const pts of edges()) p.shape(pts, { see: 1, amp: .45 });
    const e = t * (2 - t), mix = (a, b) => a + (b - a) * e, list = (anim || still()).map(q => { const b = q.bump ? Math.sin(t * Math.PI) * 9 : 0; return [q, mix(q.a[0], q.b[0]) + (q.bump ? q.bump[0] * b : 0), mix(q.a[1], q.b[1]) + (q.bump ? q.bump[1] * b : 0)] });
    const atop = (q, x, y) => q.k && list.some(([r, u, v]) => r !== q && Math.abs(u - x) < 80 && Math.abs(v - y) < 80); // so does a shape over another one, but around the circle it would leave only specks of the one below
    for (const [q, x, y] of list.reverse()) if (!q.falls || t < 1) shape(p, q.k, q.i, x, y, q.falls ? Math.max(.1, 1 - t) : 1, q.clear || atop(q, x, y) ? { gap: .9 } : {}); // the circle comes last, on top
  }
  const clear = c => 'zo'.includes(map[c]); // clear: needs blank paper around it to stand out
  const still = () => s.p.flatMap((g, k) => g.map((c, i) => ({ k, i, a: xy(c), b: xy(c), clear: clear(c), falls: !k && s.over === 'lost' })));
  function paint(t = 1) { if (cv.clientWidth) Ink.render(cv, { w: SIDE, h: SIDE, ref: Math.min(cv.clientWidth * 1.5, 900), draw: p => draw(p, t) }, design.style) }
  function finish() { cancelAnimationFrame(raf); anim = null }
  function run() {
    const t0 = performance.now(), ms = STEP;
    const tick = now => { const t = ms ? Math.min(1, Math.max(0, now - t0) / ms) : 1; if (t < 1) { paint(t); raf = requestAnimationFrame(tick) } else { finish(); paint() } };
    tick(t0);
  }

  function go(d, own = true) {
    if (editing || s.over) return; if (own) stop();
    finish(); say('');
    const was = s, now = R.move(map, s, d), [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[d];
    anim = was.p.flatMap((g, k) => g.map((c, i) => { const to = now.p[k][i]; return { k, i, a: xy(c), b: xy(to), clear: clear(c) || clear(to), falls: !k && now.over === 'lost', bump: k === was.turn && to === c ? [dx, dy] : null } }));
    s = now; run();
    if (s.over === 'won') { win = s; keep(); page.won() }
    if (s.over === 'lost') setTimeout(() => { if (s === now) page.lost() }, 450);
  }
  function deal() { board = mine || FIRST; map = R.parse(board); s = !editing && win || R.start(board) }
  function reopen() { stop(); finish(); deal(); say(''); paint(); page.lost(); page.won() }
  function restart() { win = null; keep(); reopen() } // forgets a win

  addEventListener('keydown', e => {
    if (!page.active() || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,select,textarea,#share')) return;
    const d = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (d) { e.preventDefault(); go(d) }
  });
  let grip = null; // a swipe moves once, as soon as it's clear which way it goes
  page.box.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button) return; if (editing) { grip = { edit: 1 }; put(e); return } grip = { x: e.clientX, y: e.clientY } });
  addEventListener('pointermove', e => {
    if (!grip || !e.isPrimary) return; if (grip.edit) return put(e);
    const x = e.clientX - grip.x, y = e.clientY - grip.y; if (Math.max(Math.abs(x), Math.abs(y)) < 22) return;
    grip = null; go(Math.abs(x) > Math.abs(y) ? x > 0 ? 'right' : 'left' : y > 0 ? 'down' : 'up');
  });
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => grip = null);

  const solve = el('button', { type: 'button', textContent: 'Solve' }), edit = el('button', { type: 'button', textContent: 'Edit board' }), note = el('span', { role: 'status' }), kit = el('div', { className: 'kit', hidden: true });
  edit.setAttribute('aria-pressed', false);
  page.tools.append(solve, edit, note, kit);
  const say = t => note.textContent = t;

  let worker, asked = 0;
  function ask(from, then) {
    const id = ++asked; worker?.terminate(); worker = null;
    try {
      const url = URL.createObjectURL(new Blob([`const R=(${ShapesRules})();onmessage=e=>postMessage([R.solve(...e.data)])`], { type: 'text/javascript' }));
      worker = new Worker(url); URL.revokeObjectURL(url); worker.onmessage = e => { if (id === asked) then(e.data[0]) }; worker.onerror = () => { if (id === asked) say('The solver can’t run here') };
      worker.postMessage([board, from]);
    } catch { say('The solver can’t run here') }
  }
  function stop() { plan++; asked++; worker?.terminate(); worker = null }
  const UNSURE = 'Too many positions to check';
  solve.onclick = e => {
    if (e.detail) solve.blur(); if (editing) toggle(false); if (s.over) restart(); stop(); const mineNow = plan; say('Solving');
    ask(s, path => {
      if (!path) return say(path === null ? 'No win from here' : UNSURE);
      let i = 0; const next = () => { if (plan !== mineNow || !page.active() || i >= path.length) return; go(path[i++], false); say(`${i} of ${path.length}`); setTimeout(next, 420) }; next();
    });
  };
  function toggle(on) { editing = on; edit.setAttribute('aria-pressed', on); edit.textContent = on ? 'Done' : 'Edit board'; kit.hidden = !on; page.box.classList.toggle('editing', on); reopen(); if (on) palette(), check() }
  edit.onclick = e => { if (e.detail) edit.blur(); toggle(!editing) };
  function palette() {
    const copy = el('button', { type: 'button', textContent: 'Copy board' }), undo = el('button', { type: 'button', textContent: 'Original board', disabled: !mine });
    copy.onclick = async () => { const t = 'The Shapes Game: ' + JSON.stringify({ map: board.map, shapes: board.shapes }); try { await navigator.clipboard.writeText(t); copy.textContent = 'Copied' } catch { copy.textContent = 'Couldn’t copy' } setTimeout(() => copy.textContent = 'Copy board', 2000) };
    undo.onclick = () => { mine = null; restart(); palette(); check() };
    kit.replaceChildren(...['C', 'T', 'S', '#', 'o', 'z', '.'].map(k => { const b = el('button', { type: 'button', textContent: BRUSH[k] }); b.setAttribute('aria-pressed', k === brush); b.onclick = () => { brush = k; for (const o of kit.children) if (o.hasAttribute('aria-pressed')) o.setAttribute('aria-pressed', o === b) }; return b }), copy, undo);
  }
  function check() {
    if (!board.shapes.flat().length) return stop(), say('');
    stop(); say('Checking'); ask(R.start(board), path => say(path ? `Shortest win: ${path.length} move${path.length === 1 ? '' : 's'}` : path === null ? 'Can’t be won' : UNSURE));
  }
  function put(e) {
    const r = cv.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width * SIDE - PAD) / C), y = Math.floor(((e.clientY - r.top) / r.height * SIDE - PAD) / C); if (x < 0 || y < 0 || x >= N || y >= N) return;
    const c = y * N + x; if (grip.last === c) return; grip.last = c;
    const b = { map: [...board.map], shapes: board.shapes.map(g => g.filter(q => q !== c)) }, had = board.shapes.flat().includes(c), k = 'CTS'.indexOf(brush), set = v => b.map[y] = b.map[y].slice(0, x) + v + b.map[y].slice(x + 1);
    if (k >= 0) { if (k === 0) b.shapes[0] = []; if (b.shapes.flat().length >= MOST) return say(`${MOST} shapes at most`); if (b.map[y][x] === '#' || (k === 0 && b.map[y][x] === 'o')) set('.'); b.shapes[k].push(c) }
    else if (brush === '.' && had); // erasing takes the shape first, then what's under it
    else { if (brush === 'o') b.shapes = board.shapes.map((g, i) => i ? [...g] : g.filter(q => q !== c)); else if (brush !== '#') b.shapes = board.shapes.map(g => [...g]); set(brush) }
    if (JSON.stringify([b.map, b.shapes]) === JSON.stringify([board.map, board.shapes])) return;
    const first = !mine; mine = b; restart(); if (first) palette(); check();
  }

  new ResizeObserver(() => { const w = Math.floor(Math.min(page.box.clientWidth - 16, page.box.clientHeight - 16, 640)); if (w > 0) { cv.style.width = cv.style.height = w + 'px'; paint() } }).observe(page.box);
  deal();
  return {
    design, won: () => s.over === 'won', lost: () => s.over === 'lost', settle: () => 150,
    reset: restart, refresh: reopen, show() { page.tools.hidden = false; paint() }, hide() { stop(); page.tools.hidden = true }
  };
}
GAMES.shapes=ShapesGame({box:$('#shapes'),tools:document.createElement('div'),calm,active:()=>current==='shapes',dress:()=>dress(),won:()=>checkWon(),lost:()=>checkLost()});

