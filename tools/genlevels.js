// Generates 200 solvable levels -> www/levels.js
// Free levels (1-20): any ball can go into any jar that has space.
// Match levels (21+, "strict"): a ball can only go on the same color or into an empty jar.
// Mystery levels ("hide"): balls under the top one are hidden until they reach the top.
// Win: every jar empty or full of one color.
const fs = require('fs'), path = require('path');

function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Best-first search; returns {par, nodes} of a found solution, or null if none within budget
function solve(jars, cap, strict, budget = 200000) {
  const done = s => s.every(j => !j.length || (j.length === cap && j.every(c => c === j[0])));
  const h = s => { let m = 0; for (const j of s) { let k = 1; while (k < j.length && j[k] === j[0]) k++; m += j.length - k; } return m; };
  const key = s => s.map(j => j.join(',')).sort().join('|');
  const heap = [];
  const push = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a].f < heap[m].f) m = a; if (b < heap.length && heap[b].f < heap[m].f) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  const seen = new Map();
  push({ s: jars, g: 0, f: h(jars) }); seen.set(key(jars), 0);
  let n = 0;
  while (heap.length && n++ < budget) {
    const { s, g } = pop();
    if (done(s)) return { par: g, nodes: n };
    for (let a = 0; a < s.length; a++) {
      const A = s[a]; if (!A.length) continue;
      const uni = A.every(c => c === A[0]);
      if (uni && A.length === cap) continue;
      const top = A[A.length - 1];
      for (let b = 0; b < s.length; b++) {
        const B = s[b];
        if (a === b || B.length >= cap) continue;
        if (!B.length && uni) continue;
        if (strict && B.length && B[B.length - 1] !== top) continue;
        const t = s.map(j => j.slice()); t[b].push(t[a].pop());
        const k = key(t), g2 = g + 1;
        if (seen.has(k) && seen.get(k) <= g2) continue;
        seen.set(k, g2); push({ s: t, g: g2, f: g2 * 0.5 + h(t) * 1.5 });
      }
    }
  }
  return null;
}

// [first level, last level, cap, groups, jars, strict]  (groups = full jars of balls; 12 colors, so past 12 a color fills two jars)
const tiers = [
  [2, 5, 4, 3, 5, 0], [6, 10, 4, 4, 6, 0], [11, 20, 4, 5, 7, 0],
  [21, 30, 4, 4, 6, 1], [31, 45, 4, 5, 7, 1], [46, 60, 4, 6, 8, 1],
  [61, 75, 4, 7, 9, 1], [76, 90, 5, 6, 8, 1], [91, 100, 4, 8, 10, 1],
  [101, 115, 3, 10, 12, 1], [116, 130, 3, 11, 13, 1], [131, 145, 3, 12, 14, 1],
  [146, 160, 4, 11, 13, 1], [161, 175, 3, 12, 14, 1], [176, 188, 3, 12, 14, 1],
  [189, 200, 4, 12, 14, 1]
];
const levels = [{ cap: 4, jars: [[0, 0, 1, 1], [1, 1, 0, 0], []] }];
levels[0].par = solve(levels[0].jars, 4, 0).par;
const only = process.argv[2] ? Number(process.argv[2]) : 0; // node genlevels.js 13 -> time one tier only
let seed = 11;
for (const [ti, [from, to, cap, colors, njars, strict]] of tiers.entries()) {
  if (only && ti !== only - 1) { for (let i = from; i <= to; i++) levels.push(null); continue; }
  const count = to - from + 1, cands = [], t0 = Date.now();
  let tries = 0;
  while (cands.length < count * 6 && tries < count * 120) {
    tries++;
    const r = rng(seed++);
    const balls = [];
    for (let c = 0; c < colors; c++) for (let k = 0; k < cap; k++) balls.push(c % 12);
    for (let k = balls.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [balls[k], balls[j]] = [balls[j], balls[k]]; }
    const jars = [];
    for (let c = 0; c < colors; c++) jars.push(balls.slice(c * cap, c * cap + cap));
    while (jars.length < njars) jars.push([]);
    if (jars.some(j => j.length === cap && j.every(x => x === j[0]))) continue;
    // no ball sitting on its own color more than twice in a row: keeps the start well mixed
    if (jars.some(j => { for (let k = 2; k < j.length; k++) if (j[k] === j[k - 1] && j[k] === j[k - 2]) return true; return false; })) continue;
    const res = solve(jars, cap, strict);
    if (res) cands.push({ cap, jars, par: res.par, nodes: res.nodes });
  }
  if (cands.length < count) throw new Error(`tier ${from}-${to}: only ${cands.length} solvable candidates`);
  // hardest half of the candidates (by moves, then by search effort), easiest first inside the tier
  cands.sort((a, b) => a.par - b.par || a.nodes - b.nodes);
  const pool = from < 11 ? cands : cands.slice(Math.floor(cands.length * 0.5));
  for (let i = 0; i < count; i++) {
    const c = pool[Math.floor(i * pool.length / count)], L = { cap: c.cap, jars: c.jars, par: c.par };
    const n = from + i;
    if (strict) L.strict = 1;
    if (n >= 36 && n % 4 === 0) L.hide = 1;
    levels.push(L);
  }
  console.log(`levels ${from}-${to}: cap ${cap}, colors ${colors}, jars ${njars}, ${strict ? 'match' : 'free'}, moves ${levels[from - 1].par}..${levels[to - 1].par}, ${cands.length}/${tries} solvable, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
if (only) process.exit(0);
fs.writeFileSync(path.join(__dirname, '..', 'www', 'levels.js'), 'window.LEVELS = ' + JSON.stringify(levels) + ';\n');
console.log('wrote', levels.length, 'levels');
