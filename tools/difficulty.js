// Difficulty measures for a ball-sort level (shared by genlevels.js and the report below).
// trap  = share of "casual player" playouts that reach a dead end (no legal move left) before solving.
//         The playout picks random legal moves but avoids pointless ones (undoing the last move,
//         moving a finished color, moving a lone-color stack into an empty jar), like a person who is not planning ahead.
// steps = average moves a casual playout survives before it is stuck (lower = the level punishes mistakes sooner).
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

function legal(s, cap, strict, last) {
  const out = [];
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
      if (last && last[0] === b && last[1] === a) continue;
      out.push([a, b]);
    }
  }
  return out;
}
const solved = (s, cap) => s.every(j => !j.length || (j.length === cap && j.every(c => c === j[0])));

function measure(jars, cap, strict, runs = 120, seed = 7) {
  const r = rng(seed);
  let stuck = 0, total = 0;
  for (let k = 0; k < runs; k++) {
    const s = jars.map(j => j.slice());
    let last = null, n = 0, ok = false;
    const seen = new Set();
    while (n < 400) {
      if (solved(s, cap)) { ok = true; break; }
      const key = s.map(j => j.join(',')).join('|');
      const ms = legal(s, cap, strict, last).filter(([a, b]) => { const t = s.map(j => j.slice()); t[b].push(t[a].pop()); return !seen.has(t.map(j => j.join(',')).join('|')); });
      seen.add(key);
      if (!ms.length) break;
      // casual players like putting a ball on its own color more than into an empty jar
      const same = ms.filter(([a, b]) => s[b].length);
      const pool = same.length && r() < 0.7 ? same : ms;
      const m = pool[Math.floor(r() * pool.length)];
      s[m[1]].push(s[m[0]].pop()); last = m; n++;
    }
    if (!ok) stuck++;
    total += n;
  }
  return { trap: stuck / runs, steps: total / runs };
}
module.exports = { measure, rng };

if (require.main === module) {
  const fs = require('fs'), path = require('path');
  const t = fs.readFileSync(path.join(__dirname, '..', 'www', 'levels.js'), 'utf8');
  const L = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1));
  const step = Number(process.argv[2] || 25);
  for (let i = 0; i < L.length; i += step) {
    const g = L.slice(i, i + step).map(l => ({ ...measure(l.jars, l.cap || 4, !!l.strict, 60), par: l.par, j: l.jars.length, cap: l.cap || 4 }));
    const avg = k => (g.reduce((s, x) => s + x[k], 0) / g.length).toFixed(2);
    console.log(`${i + 1}-${i + g.length}: jars ${g[0].j}-${g[g.length - 1].j} cap ${g[0].cap}-${g[g.length - 1].cap} par ${avg('par')} trap ${avg('trap')} steps ${avg('steps')}`);
  }
}
