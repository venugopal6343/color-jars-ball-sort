// Finds a move list that solves every level in www/levels.js -> tests/solutions.json
// Independent check: also confirms each level is solvable and not already solved.
const fs = require('fs'), path = require('path');
global.window = {};
eval(fs.readFileSync(path.join(__dirname, '..', 'www', 'levels.js'), 'utf8'));
const LEVELS = window.LEVELS;

function solve(jars, cap, strict) {
  const done = s => s.every(j => !j.length || (j.length === cap && j.every(c => c === j[0])));
  const h = s => { let m = 0; for (const j of s) { let k = 1; while (k < j.length && j[k] === j[0]) k++; m += j.length - k; } return m; };
  const key = s => s.map(j => j.join(',')).join('|');
  const heap = [];
  const push = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a].f < heap[m].f) m = a; if (b < heap.length && heap[b].f < heap[m].f) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  const seen = new Set([key(jars)]);
  push({ s: jars, g: 0, f: h(jars), path: [] });
  let n = 0;
  while (heap.length && n++ < 400000) {
    const { s, g, path } = pop();
    if (done(s)) return path;
    for (let a = 0; a < s.length; a++) {
      const A = s[a]; if (!A.length) continue;
      const uni = A.every(c => c === A[0]);
      if (uni && A.length === cap) continue;
      for (let b = 0; b < s.length; b++) {
        if (a === b || s[b].length >= cap) continue;
        if (!s[b].length && uni) continue;
        if (strict && s[b].length && s[b][s[b].length - 1] !== A[A.length - 1]) continue;
        const t = s.map(j => j.slice()); t[b].push(t[a].pop());
        const k = key(t); if (seen.has(k)) continue; seen.add(k);
        push({ s: t, g: g + 1, f: (g + 1) * 0.5 + h(t) * 1.5, path: path.concat([[a, b]]) });
      }
    }
  }
  return null;
}

const out = [], problems = [];
LEVELS.forEach((L, i) => {
  const cap = L.cap || 4;
  const counts = {}; L.jars.forEach(j => j.forEach(c => counts[c] = (counts[c] || 0) + 1));
  if (L.jars.length > 20) problems.push(`L${i + 1}: more than 20 jars`);
  if (L.jars.some(j => j.length > cap)) problems.push(`L${i + 1}: jar over capacity`);
  if (Object.values(counts).some(n => n % cap)) problems.push(`L${i + 1}: a color does not fill whole jars`);
  if (Object.keys(counts).some(c => c < 0 || c > 11)) problems.push(`L${i + 1}: unknown color`);
  const p = solve(L.jars.map(j => j.slice()), cap, !!L.strict);
  if (!p) problems.push(`L${i + 1}: no solution found`);
  else if (!p.length) problems.push(`L${i + 1}: already solved at start`);
  out.push(p || []);
});
fs.writeFileSync(path.join(__dirname, 'solutions.json'), JSON.stringify(out));
const lens = out.map(p => p.length);
console.log(`levels=${LEVELS.length} solved=${lens.filter(Boolean).length} moves min=${Math.min(...lens)} max=${Math.max(...lens)}`);
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'level data OK');
