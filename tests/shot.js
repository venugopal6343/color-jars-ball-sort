// Sets up one game screen for a Play Store screenshot: /?shot=home|tutorial|play|win|levels (tests only)
(function () {
  const shot = new URLSearchParams(location.search).get('shot');
  const get = u => { const x = new XMLHttpRequest(); x.open('GET', u, false); x.send(); return x.responseText; };
  const done = {}; for (let i = 0; i < 23; i++) done[i] = 1;
  const base = { unlocked: 24, done, sound: true, tutorialDone: true, play: null };
  const sol = JSON.parse(get('/tests/solutions.json'));
  const boardAfter = (L, moves) => { const j = L.jars.map(x => x.slice()); moves.forEach(([a, b]) => j[b].push(j[a].pop())); return j; };
  const setSave = s => localStorage.setItem('cj_save', JSON.stringify(s));
  let after = () => {};
  if (shot === 'tutorial') { localStorage.removeItem('cj_save'); after = () => document.getElementById('playBtn').click(); }
  else if (shot === 'levels') { setSave(base); after = () => { document.getElementById('levelsBtn').click(); }; }
  else if (shot === 'play' || shot === 'win') {
    // the game reads the save as soon as its script runs, so plant it now (levels.js only sets window.LEVELS)
    (0, eval)(get('/levels.js'));
    const lv = shot === 'play' ? 23 : 17, L = window.LEVELS[lv], m = sol[lv];
    const k = shot === 'play' ? Math.round(m.length * 0.6) : m.length - 1;
    const s = Object.assign({}, base, { play: { l: lv, j: boardAfter(L, m.slice(0, k)), h: m.slice(0, k), m: k } });
    if (shot === 'win') { s.unlocked = lv + 1; s.done = {}; for (let i = 0; i < lv; i++) s.done[i] = 1; } // Play opens the newest unlocked level
    setSave(s);
    after = () => {
      document.getElementById('playBtn').click();
      const lv = shot === 'play' ? 23 : 17, m = sol[lv], k = shot === 'play' ? Math.round(m.length * 0.6) : m.length - 1;
      const tap = i => document.querySelectorAll('#board .jar')[i].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      if (shot === 'play') { const j = [...document.querySelectorAll('#board .jar')].findIndex(e => e.querySelector('.ball') && !e.classList.contains('done')); setTimeout(() => tap(m[k][0]), 300); }
      else setTimeout(() => { tap(m[k][0]); tap(m[k][1]); }, 300);
    };
  } else setSave(base);
  // screenshots must not catch a screen or popup half-way through its fade/zoom-in
  document.head.insertAdjacentHTML('beforeend', '<style>.screen.active,.overlay,.win-card{animation:none!important}</style>');
  // the game script runs at the end of <body>; act once it has set up the screens
  window.addEventListener('load', () => setTimeout(after, 50));
})();
