// The Shapes Game: every move controls the next kind of shape (square, dots, triangles, square...).
// The square has to reach the finish across a hole. Dots and triangles can sit in the hole and the square can cross over them,
// but they never stay put by themselves: they still move on their turn, and the square falls if nothing is under it.
// This half is only the rules. It also runs inside the solver's worker, so it can't use anything from outside itself.
// Board: 7 rows of 7 letters. # wall, . floor, z finish, o hole.
// Shapes: [[cells], [cells], [cells]] for square, dots and triangles. A cell is row * 7 + column.
function ShapesRules() {
  const N = 7, DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }, KEYS = Object.keys(DIRS);
  const next = (c, d) => { const x = c % N + DIRS[d][0], y = (c / N | 0) + DIRS[d][1]; return x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x };
  const parse = b => b.map.join('');
  const start = b => ({ p: b.shapes.map(g => [...g]), turn: b.shapes.findIndex(g => g.length), over: '' });
  // One input. Everything of the kind whose turn it is moves one step, unless a wall or another shape is in the way. Blocked or not, the turn is used up.
  function move(map, s, d) {
    const t = { p: s.p.map(g => [...g]), turn: s.turn, over: '' }, g = s.turn, me = t.p[g], [dx, dy] = DIRS[d], front = c => (c % N) * dx + (c / N | 0) * dy;
    for (const i of me.map((c, i) => i).sort((a, b) => front(me[b]) - front(me[a]))) {
      const n = next(me[i], d); if (n < 0 || map[n] === '#') continue;
      const under = t.p[1].includes(n) || t.p[2].includes(n), hole = map[n] === 'o';
      if (g ? under || (!hole && t.p[0].includes(n)) : under && !hole) continue; // in the hole, the square goes on top of other shapes
      me[i] = n;
    }
    const [q] = t.p[0];
    if (q !== undefined) { if (map[q] === 'o' && !t.p[1].includes(q) && !t.p[2].includes(q)) t.over = 'lost'; else if (map[q] === 'z') t.over = 'won' }
    for (let k = 1; k <= 3; k++) if (t.p[(g + k) % 3].length) { t.turn = (g + k) % 3; break }
    return t;
  }
  // Shortest way to win from here. Returns a list of moves, null if there is none, or undefined if there are too many positions to check.
  function solve(b, from, limit = 4000000) {
    if (from.over) return from.over === 'won' ? [] : null;
    if (from.turn < 0) return null;
    const map = parse(b), sizes = from.p.map(g => g.length), SIZE = 1 << 23, keys = new Float64Array(SIZE).fill(-1), list = new Float64Array(limit + 1), prev = new Int32Array(limit + 1), via = new Uint8Array(limit + 1);
    const pack = s => { let v = s.turn; for (const g of s.p) for (const c of g.length > 1 ? [...g].sort((x, y) => x - y) : g) v = v * 49 + c; return v };
    const unpack = v => { const f = []; for (let i = sizes[0] + sizes[1] + sizes[2]; i--;) { f.unshift(v % 49); v = Math.floor(v / 49) } return { p: [f.splice(0, sizes[0]), f.splice(0, sizes[1]), f], turn: v, over: '' } };
    let count = 0;
    const add = (v, from, m) => { let h = (Math.floor(v * .6180339887 % 1 * SIZE) ^ (v % 1048573)) & SIZE - 1; while (keys[h] !== -1) { if (keys[h] === v) return; h = h + 1 & SIZE - 1 } keys[h] = v; list[count] = v; prev[count] = from; via[count++] = m };
    add(pack(from), -1, 0);
    for (let i = 0; i < count; i++) {
      const s = unpack(list[i]);
      for (let m = 0; m < 4; m++) {
        const r = move(map, s, KEYS[m]); if (r.over === 'lost') continue;
        if (r.over === 'won') { const path = [KEYS[m]]; for (let k = i; prev[k] >= 0; k = prev[k]) path.unshift(KEYS[via[k]]); return path }
        if (count >= limit) return; add(pack(r), i, m);
      }
    }
    return null;
  }
  return { N, KEYS, next, parse, start, move, solve };
}

// The other half: drawing, input and the sandbox tools. Everything it needs from the page comes in as `page`:
// box (the level), tools (its row under the prototype bar), active() (is this level showing), dress(), won() and lost() (tell the page something changed).
function ShapesGame(page) {
  const R = ShapesRules(), { N } = R, C = 100, PAD = 34, SIDE = N * C + PAD * 2; // drawing units
  const FIRST = { map: ['....###', '....###', '....##z', '....ooz', '....##z', '....###', '....###'], shapes: [[24], [35, 23], [22]] };
  const COLORS = ['#ff2e00', '#f0ff00', '#0000ff'], BRUSH = { S: 'Square', D: 'Dot', T: 'Triangle', '#': 'Wall', z: 'Finish', o: 'Hole', '.': 'Erase' };
  const MOST = 8, STEP = page.calm ? 0 : 130, KEY = 'you-win-crossing';
  const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e };
  const cv = page.box.querySelector('canvas'), design = Design.level('The Shapes Game', { solid: true }, () => { page.dress(); paint() }, 'shapes');

  let mine = null, win = null; // a board changed in the editor, and where everything stood when it was won
  const cells = g => Array.isArray(g) && g.every(c => Number.isInteger(c) && c >= 0 && c < N * N), three = g => Array.isArray(g) && g.length === 3 && g.every(cells);
  const good = b => b && Array.isArray(b.map) && b.map.length === N && b.map.every(r => /^[#.zo]{7}$/.test(r)) && three(b.shapes);
  try { const v = JSON.parse(store.getItem(KEY)) || {}; if (good(v.mine)) mine = v.mine; if (three(v.win?.p) && v.win.over === 'won') win = v.win } catch { }
  const keep = () => { try { store.setItem(KEY, JSON.stringify({ mine, win })) } catch { } };

  let board, map, s, anim, raf = 0, editing = false, brush = '#', plan = 0;
  const xy = c => [PAD + (c % N + .5) * C, PAD + ((c / N | 0) + .5) * C];

  // ---- drawing
  // Shapes are drawn around 0,0 and then moved, so each keeps the same hand-drawn outline wherever it goes
  const form = (k, r) => k === 0 ? [[-r, -r], [r, -r], [r, r], [-r, r]] : k === 2 ? [[0, -r * 1.2], [r * 1.18, r * .95], [-r * 1.18, r * .95]] : Array.from({ length: 12 }, (_, i) => [r * 1.08 * Math.cos(i * Math.PI / 6), r * 1.08 * Math.sin(i * Math.PI / 6)]);
  function shape(p, k, i, x, y, size, o) {
    p.n = 1000 + k * 100 + i * 10; // a fixed seed, so its outline never flickers
    p.shape(form(k, 29 * size), { at: { x, y, a: 0 }, curve: k === 1, amp: .8, solid: 1, spot: 1, tint: { hex: COLORS[k] }, ...o });
  }
  // The edge of the floor as long pen strokes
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
    for (let c = 0; c < N * N; c++) {
      const [x, y] = cell(c); p.n = 100 + c * 8;
      if (map[c] === '#' && !outside.has(c)) for (const d of [30, 65, 100, 135, 170]) p.line(x + Math.max(0, d - C), y + Math.min(C, d), x + Math.min(C, d), y + Math.max(0, d - C), { w: .42, amp: .4 });
      if (map[c] === 'z') for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) p.fill([[x + i * 25, y + j * 25], [x + i * 25 + 25, y + j * 25], [x + i * 25 + 25, y + j * 25 + 25], [x + i * 25, y + j * 25 + 25]]);
      if (map[c] === 'o') p.fill([[x, y], [x + C, y], [x + C, y + C], [x, y + C]]);
    }
    p.n = 60; for (const pts of edges()) p.shape(pts, { see: 1, amp: .45 });
    const e = t * (2 - t), mix = (a, b) => a + (b - a) * e, list = (anim || still()).map(q => { const b = q.bump ? Math.sin(t * Math.PI) * 9 : 0; return [q, mix(q.a[0], q.b[0]) + (q.bump ? q.bump[0] * b : 0), mix(q.a[1], q.b[1]) + (q.bump ? q.bump[1] * b : 0)] });
    for (const [q, x, y] of list.reverse()) if (!q.falls || t < 1) shape(p, q.k, q.i, x, y, q.falls ? Math.max(.1, 1 - t) : 1, q.clear ? { gap: .9 } : {}); // the square comes last, on top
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

  // ---- playing
  function go(d, own = true) {
    if (editing || s.over) return; if (own) stop();
    finish(); say('');
    const was = s, now = R.move(map, s, d), [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[d];
    anim = was.p.flatMap((g, k) => g.map((c, i) => { const to = now.p[k][i]; return { k, i, a: xy(c), b: xy(to), clear: clear(c) || clear(to), falls: !k && now.over === 'lost', bump: k === was.turn && to === c ? [dx, dy] : null } }));
    s = now; run();
    if (s.over === 'won') { win = s; keep(); page.won() }
    if (s.over === 'lost') setTimeout(() => { if (s === now) page.lost() }, 450);
  }
  // What a refresh does: an unfinished or lost board starts over, and a won one stays won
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

  // ---- sandbox tools
  const solve = el('button', { type: 'button', textContent: 'Solve' }), edit = el('button', { type: 'button', textContent: 'Edit board' }), note = el('span', { role: 'status' }), kit = el('div', { className: 'kit', hidden: true });
  edit.setAttribute('aria-pressed', false);
  page.tools.append(solve, edit, note, kit);
  const say = t => note.textContent = t;

  // The solver looks at every position it can reach, so it runs in a worker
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
    kit.replaceChildren(...['S', 'D', 'T', '#', 'o', 'z', '.'].map(k => { const b = el('button', { type: 'button', textContent: BRUSH[k] }); b.setAttribute('aria-pressed', k === brush); b.onclick = () => { brush = k; for (const o of kit.children) if (o.hasAttribute('aria-pressed')) o.setAttribute('aria-pressed', o === b) }; return b }), copy, undo);
  }
  function check() {
    if (!board.shapes.flat().length) return stop(), say('');
    stop(); say('Checking'); ask(R.start(board), path => say(path ? `Shortest win: ${path.length} move${path.length === 1 ? '' : 's'}` : path === null ? 'Can’t be won' : UNSURE));
  }
  function put(e) {
    const r = cv.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width * SIDE - PAD) / C), y = Math.floor(((e.clientY - r.top) / r.height * SIDE - PAD) / C); if (x < 0 || y < 0 || x >= N || y >= N) return;
    const c = y * N + x; if (grip.last === c) return; grip.last = c;
    const b = { map: [...board.map], shapes: board.shapes.map(g => g.filter(q => q !== c)) }, had = board.shapes.flat().includes(c), k = 'SDT'.indexOf(brush), set = v => b.map[y] = b.map[y].slice(0, x) + v + b.map[y].slice(x + 1);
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
// ---------- The Shapes Game ----------
// Every move controls the next kind of shape. The rules, boards and sandbox tools are in shapes.js.
GAMES.shapes=ShapesGame({box:$('#shapes'),tools:document.createElement('div'),calm,active:()=>current==='shapes',dress:()=>dress(),won:()=>checkWon(),lost:()=>checkLost()});

