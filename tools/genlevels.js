// Generates the Color Jars levels -> www/levels.js
//   node tools/genlevels.js            all regenerated tiers in parallel, then writes www/levels.js
//   node tools/genlevels.js tier 7     one tier only (worker), result in Cache/colorjars-levels/tier-7.json
// Levels 1-49 are kept exactly as shipped. 50-500 are picked for toughness (v1.3, 2026-12-20).
// Rules: free levels (1-20) any ball on any ball; "strict" (21+) only on the same color or into an empty jar;
// "hide" levels show only the top ball of each jar. Win: every jar empty or one full color.
//
// How "tough" is measured (tools/difficulty.js idea, checked against the shipped levels):
//   ruin = from the start, make 8 random legal moves (like a player who does not plan), then ask the solver
//          if the level can still be finished. ruin is the share of those tries that end in a lost board.
//          Easy levels forgive careless moves (ruin near 0); tough ones punish them (ruin near 1).
//   par  = moves the solver needed (length of the level).
// Every tier makes many random solvable boards and keeps the toughest quarter, easiest first inside the tier.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const OUT = path.join(__dirname, '..', '..', '..', 'Cache', 'colorjars-levels');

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

// share of 8-random-move starts after which the level can no longer be finished
function ruin(jars, cap, strict, samples = 40, depth = 8, seed = 5) {
  const r = rng(seed); let bad = 0;
  for (let k = 0; k < samples; k++) {
    const s = jars.map(j => j.slice()); let last = null;
    for (let n = 0; n < depth; n++) {
      const ms = [];
      for (let a = 0; a < s.length; a++) {
        const A = s[a]; if (!A.length) continue;
        const uni = A.every(c => c === A[0]); if (uni && A.length === cap) continue;
        for (let b = 0; b < s.length; b++) {
          const B = s[b];
          if (a === b || B.length >= cap || (!B.length && uni)) continue;
          if (strict && B.length && B[B.length - 1] !== A[A.length - 1]) continue;
          if (last && last[0] === b && last[1] === a) continue;
          ms.push([a, b]);
        }
      }
      if (!ms.length) break;
      const m = ms[Math.floor(r() * ms.length)]; s[m[1]].push(s[m[0]].pop()); last = m;
    }
    if (!solve(s, cap, strict, 20000)) bad++;
  }
  return bad / samples;
}

// [first level, last level, cap, groups, jars, strict]
// groups = full jars of balls; 12 colors, so a 13th group repeats a color. Always 2 empty jars:
// 1 empty jar makes strict boards unsolvable, and more than 15 jars or 5-ball jars would not fit small phones.
const KEEP = 49; // levels 1-49 stay exactly as shipped
const tiers = [
  [50, 60, 4, 6, 8, 1], [61, 75, 4, 7, 9, 1], [76, 90, 5, 6, 8, 1], [91, 100, 4, 8, 10, 1],
  [101, 115, 3, 10, 12, 1], [116, 130, 3, 11, 13, 1], [131, 145, 3, 12, 14, 1],
  [146, 160, 4, 11, 13, 1], [161, 175, 3, 12, 14, 1], [176, 188, 3, 12, 14, 1], [189, 200, 4, 12, 14, 1],
  [201, 225, 5, 10, 12, 1], [226, 250, 5, 11, 13, 1], [251, 275, 5, 12, 14, 1], [276, 300, 4, 12, 14, 1],
  // 301-500 (v1.3)
  [301, 325, 5, 12, 14, 1], [326, 350, 4, 12, 14, 1], [351, 375, 5, 12, 14, 1], [376, 400, 5, 12, 14, 1],
  [401, 425, 4, 12, 14, 1], [426, 450, 5, 12, 14, 1], [451, 475, 4, 12, 14, 1], [476, 500, 5, 12, 14, 1]
];
// how much of the candidate pool to keep (toughest share): later tiers keep a smaller, tougher share
const keepShare = from => from <= 100 ? 0.35 : from <= 200 ? 0.3 : from <= 300 ? 0.25 : from <= 400 ? 0.2 : from <= 475 ? 0.15 : 0.1;

function runTier(ti) {
  const [from, to, cap, colors, njars, strict] = tiers[ti];
  const count = to - from + 1, need = Math.ceil(count / keepShare(from)), cands = [], t0 = Date.now();
  let seed = from * 100003 + 77, tries = 0;
  while (cands.length < need && tries < need * 40) {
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
    if (!res || res.nodes > 40000) continue; // the in-game hint must find a move fast on a cheap phone
    cands.push({ cap, jars, par: res.par, nodes: res.nodes, ruin: ruin(jars, cap, strict) });
  }
  if (cands.length < count) throw new Error(`tier ${from}-${to}: only ${cands.length} candidates`);
  const pmax = Math.max(...cands.map(c => c.par));
  cands.forEach(c => { c.score = c.ruin + 0.25 * c.par / pmax; });
  cands.sort((a, b) => b.score - a.score);
  const pool = cands.slice(0, count).sort((a, b) => a.score - b.score); // toughest `count`, easiest first
  const levels = pool.map((c, i) => {
    const n = from + i, L = { cap: c.cap, jars: c.jars, par: c.par };
    if (strict) L.strict = 1;
    if (n >= 36 && n % (n > 200 ? 3 : 4) === 0) L.hide = 1;
    return L;
  });
  const avg = k => (pool.reduce((s, c) => s + c[k], 0) / pool.length);
  const info = { from, to, cap, colors, njars, made: cands.length, tries, ruin: +avg('ruin').toFixed(2), par: +avg('par').toFixed(1), secs: Math.round((Date.now() - t0) / 1000) };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `tier-${ti}.json`), JSON.stringify({ info, levels }));
  console.log(JSON.stringify(info));
}

if (process.argv[2] === 'tier') { runTier(Number(process.argv[3])); process.exit(0); }

// main: keep 1-49, run all tiers (6 at a time), write www/levels.js
const file = path.join(__dirname, '..', 'www', 'levels.js');
const t = fs.readFileSync(file, 'utf8'), old = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1));
const todo = tiers.map((_, i) => i).filter(i => process.argv[2] !== 'merge');
let running = 0, next = 0;
const finish = () => {
  const levels = old.slice(0, KEEP);
  tiers.forEach((tr, i) => {
    const d = JSON.parse(fs.readFileSync(path.join(OUT, `tier-${i}.json`), 'utf8'));
    if (d.levels.length !== tr[1] - tr[0] + 1 || levels.length !== tr[0] - 1) throw new Error('tier ' + i + ' does not line up');
    levels.push(...d.levels);
    console.log(`${tr[0]}-${tr[1]}: ruin ${d.info.ruin}, par ${d.info.par}, cap ${tr[2]}, jars ${tr[4]}`);
  });
  fs.writeFileSync(file, 'window.LEVELS = ' + JSON.stringify(levels) + ';\n');
  console.log('wrote', levels.length, 'levels');
};
const launch = () => {
  if (next >= todo.length) { if (!running) finish(); return; }
  const i = todo[next++]; running++;
  const p = cp.spawn(process.execPath, [__filename, 'tier', String(i)], { stdio: 'inherit' });
  p.on('exit', code => { running--; if (code) { console.error('tier', i, 'failed'); process.exit(1); } launch(); });
};
if (!todo.length) finish(); else for (let k = 0; k < 6; k++) launch();
