// In-page QA robot for Color Jars. Loaded by the dev server at /tests/e2e.js (never shipped in the app).
// Drives the real game only through taps/clicks on screen elements and checks what the player sees.
(() => {
  const COLORS = ['#ff4d6d','#4d8bff','#ffd23f','#3ddc84','#b26bff','#ff8c42','#2ee6d6','#ff6ad5','#f4f4f6','#8b5a2b','#9aa3ad','#c6ef2a'];
  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const errors = [];
  window.addEventListener('error', e => errors.push(String(e.message)));
  window.addEventListener('unhandledrejection', e => errors.push('promise: ' + e.reason));
  let fast = false;
  const realAnimate = Element.prototype.animate;
  Element.prototype.animate = function (k, o) { if (fast && o && typeof o === 'object') o = Object.assign({}, o, { duration: 1 }); return realAnimate.call(this, k, o); };

  async function waitFor(fn, ms = 3000, what = 'condition') {
    const t = Date.now();
    // A hidden (background) pane draws no animation frames and the browser may hold timers for up to a minute
    // (even while document.hidden says false), so the game's 0.9 s safety-net timer finishes moves late.
    // Allow extra time only when the robot's own 10 ms sleeps are clearly being held back.
    let limit = ms;
    while (Date.now() - t < limit) {
      if (fn()) return true;
      const s = Date.now(); await sleep(10);
      if (Date.now() - s > 300) limit = Math.max(ms, 75000);
    }
    if (fn()) return true; // a throttled (background) page can sleep past the limit: look once more
    throw new Error('timeout waiting for ' + what);
  }
  const visible = el => el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
  const jarsEl = () => [...document.querySelectorAll('#board .jar')];
  const readBoard = () => jarsEl().map(j => [...j.querySelectorAll('.ball')].map(b => COLORS.indexOf(b.style.getPropertyValue('--c').trim())));
  const save = () => JSON.parse(localStorage.getItem('cj_save') || '{}');
  const tap = i => jarsEl()[i].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
  const idle = () => waitFor(() => !$('fly').children.length, 3000, 'ball animation');
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // small best-first solver (match rule aware) to prove a shuffled board can still be finished
  function solveB(jars, cap, strict, budget = 150000) {
    const done = s => s.every(j => !j.length || (j.length === cap && j.every(c => c === j[0])));
    const h = s => { let m = 0; for (const j of s) { let k = 1; while (k < j.length && j[k] === j[0]) k++; m += j.length - k; } return m; };
    const key = s => s.map(j => j.join(',')).sort().join('|');
    const open = [], seen = new Set([key(jars)]);
    const push = x => { open.push(x); let i = open.length - 1; while (i) { const p = (i - 1) >> 1; if (open[p].f <= open[i].f) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
    const pop = () => { const t = open[0], l = open.pop(); if (open.length) { open[0] = l; let i = 0; for (;;) { const x = 2 * i + 1, y = x + 1; let m = i; if (x < open.length && open[x].f < open[m].f) m = x; if (y < open.length && open[y].f < open[m].f) m = y; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return t; };
    push({ s: jars, f: h(jars) });
    let n = 0;
    while (open.length && n++ < budget) {
      const { s } = pop();
      if (done(s)) return true;
      for (let a = 0; a < s.length; a++) {
        const A = s[a]; if (!A.length) continue; const top = A[A.length - 1];
        for (let b = 0; b < s.length; b++) {
          const B = s[b]; if (a === b || B.length >= cap) continue;
          if (strict && B.length && B[B.length - 1] !== top) continue;
          const t = s.map(j => j.slice()); t[b].push(t[a].pop()); const k = key(t);
          if (seen.has(k)) continue; seen.add(k); push({ s: t, f: h(t) });
        }
      }
    }
    return false;
  }

  async function goLevel(i) {
    if (!$('home').classList.contains('active')) { if (visible($('win'))) $('winHome').click(); else $('backBtn').click(); }
    await sleep(20);
    $('levelsBtn').click(); await sleep(20);
    document.querySelectorAll('#levelGrid .lvl')[i].click(); await sleep(30);
    for (let k = 0; k < 4 && visible($('intro')); k++) { $('introOk').click(); await sleep(20); }
    if ($('levelTitle').textContent !== 'Level ' + (i + 1)) throw new Error('wrong level opened');
  }

  // Plays level i with the given move list, checking the board after every move.
  async function playLevel(i, moves, cap) {
    let sim = window.LEVELS[i].jars.map(j => j.slice());
    if (!eq(readBoard(), sim)) throw new Error('start board differs from level data');
    if (!$('undoBtn').disabled) throw new Error('undo enabled at start');
    for (let m = 0; m < moves.length; m++) {
      const [a, b] = moves[m];
      tap(a); await sleep(5);
      if (!jarsEl()[a].classList.contains('selected')) throw new Error(`move ${m + 1}: jar ${a} not selected`);
      tap(b); await idle(); await sleep(5);
      sim[b].push(sim[a].pop());
      const board = readBoard();
      if (!eq(board, sim)) throw new Error(`move ${m + 1}: board mismatch`);
      jarsEl().forEach((el, k) => {
        const d = sim[k].length === cap && sim[k].every(c => c === sim[k][0]);
        if (el.classList.contains('done') !== d) throw new Error(`move ${m + 1}: jar ${k} green state wrong`);
      });
      if ($('movesLbl').textContent !== 'Moves ' + (m + 1)) throw new Error('move counter wrong');
      if (m < moves.length - 1 && visible($('win'))) throw new Error('win shown too early');
    }
    await waitFor(() => visible($('win')), 5000, 'win popup');
    if ($('winLevel').textContent !== String(i + 1)) throw new Error('win popup level number wrong');
    if ($('winInfo').textContent !== `Solved in ${moves.length} moves`) throw new Error('win move count wrong');
    const s = save();
    if (!s.done || !s.done[i]) throw new Error('level not saved as done');
    if (s.unlocked < Math.min(window.LEVELS.length, i + 2)) throw new Error('next level not unlocked');
    if (s.play) throw new Error('finished board still saved');
  }

  // Every jar on screen, not overlapping, below the top bar, big enough to tap; lifted ball visible.
  function checkLayout(tag) {
    const issues = [];
    const top = document.querySelector('#game .topbar').getBoundingClientRect();
    const W = innerWidth, H = innerHeight;
    const rs = jarsEl().map(j => j.getBoundingClientRect());
    rs.forEach((r, k) => {
      if (r.left < 0 || r.right > W || r.bottom > H) issues.push(`${tag} jar${k} off screen`);
      { const cs = getComputedStyle(document.documentElement), adH = parseFloat(cs.getPropertyValue('--ad-h')) || 0, sb = parseFloat(cs.getPropertyValue('--safe-area-inset-bottom')) || 0;
        if (adH && r.bottom > H - sb - adH + 0.5) issues.push(`${tag} jar${k} under the banner ad`); }
      if (r.top - r.width * 0.75 < top.bottom) issues.push(`${tag} jar${k} too close to top bar`);
      const hitW = r.width + (parseFloat(getComputedStyle($('game')).getPropertyValue('--gapx')) || 0);
      if (hitW < 40) issues.push(`${tag} jar${k} too small to tap (${Math.round(hitW)}px)`);
      if (r.width < 16) issues.push(`${tag} jar${k} too small to see (${Math.round(r.width)}px)`);
      rs.forEach((q, n) => { if (n > k && !(r.right <= q.left || q.right <= r.left || r.bottom <= q.top || q.bottom <= r.top)) issues.push(`${tag} jar${k} overlaps jar${n}`); });
      [...jarsEl()[k].querySelectorAll('.ball')].forEach((b, bi) => {
        const br = b.getBoundingClientRect();
        if (br.left < r.left - 1 || br.right > r.right + 1 || br.bottom > r.bottom + 1 || br.top < r.top - 1) issues.push(`${tag} jar${k} ball${bi} sticks out`);
      });
    });
    if (document.documentElement.scrollWidth > W + 1) issues.push(`${tag} page scrolls sideways`);
    { const hb = document.getElementById('hintBtn').getBoundingClientRect(), cs = getComputedStyle(document.documentElement), adH = parseFloat(cs.getPropertyValue('--ad-h')) || 0, sb = parseFloat(cs.getPropertyValue('--safe-area-inset-bottom')) || 0;
      if (hb.bottom > H - sb - adH + 0.5 || hb.top < 0 || hb.height < 40) issues.push(`${tag} hint button off screen or under the banner`);
      rs.forEach((r, k) => { if (!(r.right <= hb.left || hb.right <= r.left || r.bottom <= hb.top || hb.bottom <= r.top)) issues.push(`${tag} hint button overlaps jar${k}`); }); }
    [...document.querySelectorAll('#game .topbar > *')].forEach(e => { const r = e.getBoundingClientRect(); if (r.right > W + 1 || r.left < -1) issues.push(`${tag} top bar button cut off`); });
    return issues;
  }

  if (window.__cj) window.__cj.noCobra = true;
  window.QA = {
    errors,
    setFast(v) { fast = v; },
    async solveAll(from = 0, to = window.LEVELS.length - 1) {
      fast = true; window.__cj.noCobra = true; window.__cj.quick = true;
      const sol = await (await fetch('/tests/solutions.json')).json();
      const fails = [];
      for (let i = from; i <= to; i++) {
        try {
          await goLevel(i);
          if (visible($('tutorial'))) $('skipTut').click();
          await playLevel(i, sol[i], window.LEVELS[i].cap || 4);
          if (i < window.LEVELS.length - 1) {
            $('nextBtn').click(); await sleep(30);
            if ($('levelTitle').textContent !== 'Level ' + (i + 2)) throw new Error('Next Level button went to wrong level');
          } else {
            if (!/All levels cleared/.test($('nextBtn').textContent)) throw new Error('last level button text wrong');
          }
        } catch (e) { fails.push(`L${i + 1}: ${e.message}`); }
      }
      fast = false; window.__cj.quick = false;
      return { tested: to - from + 1, fails, jsErrors: errors.slice() };
    },
    // hints: counter on home + game, grey "Hints: 0", hint shows a legal move, costs 1, never charged when no move is shown; shop (web: fake pay)
    async hints() {
      // the arrow (at the top of its bounce) must never cover another jar
      const arrowClear = (own) => { const a = document.querySelector(".hint-arrow"); if (!a) return "no arrow"; a.style.animation = "none"; const r = a.getBoundingClientRect(); a.style.animation = ""; const hb = parseFloat(getComputedStyle(a).getPropertyValue("--hb")) || 10; const hit = jarsEl().findIndex((j, k) => { if (k === own) return false; const q = j.getBoundingClientRect(); return r.left < q.right && r.right > q.left && r.top - hb * 1.4 < q.bottom && r.bottom > q.top; }); return hit < 0 ? "" : "covers jar " + (hit + 1); };
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const H = window.__cj, txt = () => $('hintTxt').textContent, chip = () => $('homeHints').textContent.replace(/\s+/g, ' ').trim();
      if (!$('home').classList.contains('active')) { if (visible($('win'))) $('winHome').click(); else $('backBtn').click(); await sleep(30); }
      if (visible($('shop'))) $('shopClose').click();
      H.setHints(5); await sleep(10);
      ok(/Hints: 5/.test(chip()) && !$('homeHints').classList.contains('zero'), 'home chip shows Hints: 5 in color (' + chip() + ')');
      fast = true; H.noCobra = true;
      // play a few levels to the end with hints only (proves every hint is a real, legal move toward a win)
      H.setHints(999);
      for (const i of [3, 30, 47, 140, 210, 260, 299, 340, 420, 499]) {
        await goLevel(i); if (visible($('tutorial'))) $('skipTut').click();
        const L = window.LEVELS[i], cap = L.cap || 4; let used = 0, slow = 0;
        for (let step = 0; step < 400 && !visible($('win')) && !H.saved().done[i]; step++) {
          const before = H.hints(), t0 = Date.now();
          $('hintBtn').click();
          await waitFor(() => H.hintState().on || (!H.hintState().busy && H.hints() === before && Date.now() - t0 > 200), 20000, `L${i + 1}: hint`);
          slow = Math.max(slow, Date.now() - t0);
          const st = H.hintState(); if (!st.on) { out.push(`FAIL L${i + 1}: no hint shown at step ${step}`); break; }
          ok(H.hints() === before - 1, `L${i + 1}: hint costs exactly 1`);
          const b = readBoard(), A = b[st.a], B = b[st.b];
          ok(A.length && B.length < cap && (!L.strict || !B.length || B[B.length - 1] === A[A.length - 1]), `L${i + 1}: hint move is legal`);
          ok(jarsEl()[st.a].classList.contains('hint-from') && jarsEl()[st.b].classList.contains('hint-to'), `L${i + 1}: hint outlines the right jars`);
          ok(document.querySelectorAll('.hint-arrow').length === 1 && jarsEl()[st.a].querySelector('.hint-arrow.take') && jarsEl()[st.a].classList.contains('hint-now'), `L${i + 1}: arrow first on the jar to take from`);
          { const c = arrowClear(st.a); ok(!c, `L${i + 1}: TAKE arrow clear of other jars (${c})`); }
          { const ar = document.querySelector('.hint-arrow').getBoundingClientRect(); ok(ar.width >= 30 && ar.top >= 0, `L${i + 1}: arrow big and on screen (${Math.round(ar.width)}px, top ${Math.round(ar.top)})`); }
          $('hintBtn').click(); await sleep(15); ok(H.hints() === before - 1, `L${i + 1}: tapping Hint again while shown is free`);
          tap(st.a); await sleep(5);
          ok(document.querySelectorAll('.hint-arrow').length === 1 && jarsEl()[st.b].querySelector('.hint-arrow.drop') && jarsEl()[st.b].classList.contains('hint-now'), `L${i + 1}: after pick-up the arrow moves to the jar to drop in`);
          { const c = arrowClear(st.b); ok(!c, `L${i + 1}: DROP arrow clear of other jars (${c})`); }
          tap(st.b); await idle(); await sleep(5);
          ok(!H.hintState().on && !document.querySelector('.hint-from'), `L${i + 1}: hint gone after the move`);
          used++;
        }
        await waitFor(() => visible($('win')), 5000, `L${i + 1}: win with hints`);
        ok(!document.querySelector('.hint-arrow'), `L${i + 1}: no arrow left`);
        out.push(`info L${i + 1}: ${used} hints, slowest ${slow} ms`);
        $('winHome').click(); await sleep(30);
      }
      // dead end: no hint charged
      ok(eq(H.hintSolve([[0, 1], [1, 0]], 2, true), { none: 1 }), 'solver reports a dead end');
      // zero hints: grey button, tapping opens the shop; timer waits while the shop is open
      H.setHints(1); await goLevel(60);
      ok(txt() === 'Hints: 1' && !$('hintBtn').classList.contains('zero'), 'game button shows Hints: 1');
      $('hintBtn').click(); await waitFor(() => H.hintState().on, 20000, 'last hint');
      ok(txt() === 'Hints: 0' && $('hintBtn').classList.contains('zero'), 'button turns grey "Hints: 0"');
      ok([...$('hintBtn').children].some(c => !c.classList.contains('hb-plus') && getComputedStyle(c).filter.includes('grayscale')) || getComputedStyle($('hintBtn')).filter.includes('grayscale'), 'grey look');
      const hb = readBoard(); const st0 = H.hintState(); tap(st0.a); await sleep(5); tap(st0.b); await idle();
      H.noCobra = false; await sleep(50);
      $('hintBtn').click(); await sleep(30);
      ok(visible($('shop')) && /Out of hints/.test($('shopTitle').textContent), 'out of hints opens the shop');
      ok(eq(readBoard().length, hb.length), 'board unchanged');
      const t1 = H.cobraState().left; await sleep(1200); ok(Math.abs(H.cobraState().left - t1) < 300, 'timer paused while the shop is open');
      tap(0); await sleep(30); ok(!document.querySelector('.jar.selected'), 'board ignores taps behind the shop');
      const ids = H.shopState().items; ok(eq(ids, ['video', 'hints_5', 'hints_15', 'hints_40', 'remove_ads', 'noads_hints_40']), 'shop lists video, 3 packs, no ads, bundle: ' + ids);
      ok(/Lifetime/.test($('shopAds').textContent), 'Remove Ads and the bundle say Lifetime');
      ok(/₹49/.test($('shopHints').textContent) && /POPULAR/.test($('shopHints').textContent) && /BEST VALUE/.test($('shopHints').textContent) && /BEST DEAL/.test($('shopAds').textContent), 'prices and deal tags shown');
      document.querySelector('[data-id="hints_15"]').click(); await sleep(20); ok(H.hints() === 0, 'no Play app = nothing given');
      H.fakePay = true;
      document.querySelector('[data-id="hints_15"]').click(); await sleep(20);
      ok(H.hints() === 15 && /You have.*15/.test($('shopHave').textContent) && txt() === 'Hints: 15' && !$('hintBtn').classList.contains('zero'), 'bought 15: counter updated everywhere');
      document.querySelector('[data-id="noads_hints_40"]').click(); await sleep(20);
      ok(H.hints() === 55 && H.saved().noAds && /Ads removed/.test($('shopAds').textContent) && !document.querySelector('[data-id="remove_ads"]'), 'bundle: no ads + 40 hints, ad items replaced by thank-you');
      $('shopClose').click(); await sleep(20); ok(!visible($('shop')), 'shop closes');
      $('backBtn').click(); await sleep(30);
      ok(/Hints: 55/.test(chip()), 'home chip shows the new count');
      $('shopBtn').click(); await sleep(20); ok(visible($('shop')) && /Shop/.test($('shopTitle').textContent), 'Shop button opens the shop'); $('shopClose').click();
      H.setHints(0); await sleep(10); ok(/Hints: 0/.test(chip()) && $('homeHints').classList.contains('zero'), 'home chip grey at 0');
      H.fakePay = false; fast = false; H.noCobra = false;
      return { out, jsErrors: errors.slice() };
    },
    // Play Billing through the fake plugin (page loaded as /?native=1): consume packs, acknowledge no-ads, restore, pending, cancel, no ads after buying
    async shop() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const H = window.__cj, P = window.__mock && window.__mock.pay, A = window.__mock && window.__mock.ad;
      if (!P) return { out: ['FAIL load the page as /?native=1'], jsErrors: errors.slice() };
      const C = () => P.calls.join(' ');
      if (!$('home').classList.contains('active')) { $('backBtn').click(); await sleep(30); }
      P.setOwned([]); { const s0 = H.saved(); s0.noAds = false; s0.tok = []; s0.buys = []; s0.hints = 2; H.forceSave(s0); }
      await waitFor(() => /getPurchases:inapp/.test(C()) && /getProducts:inapp/.test(C()), 4000, 'restore + prices at start');
      $('homeHints').click(); await waitFor(() => /₹49\.00/.test($('shopHints').textContent), 3000, 'Play prices');
      document.querySelector('[data-id="hints_15"]').click();
      await waitFor(() => H.hints() === 17, 3000, '+15');
      ok(/buy:hints_15:inapp:false:false/.test(C()), 'bought as in-app, granted before consume');
      await waitFor(() => !P.owned().length, 2000, 'consumed'); ok(/consume:tok/.test(C()), 'pack consumed so it can be bought again');
      document.querySelector('[data-id="hints_15"]').click(); await waitFor(() => H.hints() === 32, 3000, 'second pack');
      P.result = 'cancel'; document.querySelector('[data-id="hints_5"]').click(); await sleep(150); ok(H.hints() === 32, 'cancel gives nothing');
      P.result = 'pending'; document.querySelector('[data-id="hints_5"]').click(); await sleep(150);
      ok(H.hints() === 32 && /pending/i.test($('toast').textContent), 'pending payment: nothing yet, player told');
      const pend = P.owned()[0]; P.setOwned([Object.assign({}, pend, { purchaseState: '1' })]);
      P.emit('transactionUpdated', Object.assign({}, pend, { purchaseState: '1' })); await sleep(30);
      ok(H.hints() === 37, 'pending completes: +5'); await sleep(30); ok(!P.owned().length, 'then consumed');
      P.emit('transactionUpdated', Object.assign({}, pend, { purchaseState: '1' })); await sleep(30); ok(H.hints() === 37, 'same purchase never counted twice');
      P.result = 'ok'; document.querySelector('[data-id="remove_ads"]').click();
      await waitFor(() => H.saved().noAds, 3000, 'no ads');
      await sleep(30); ok(P.owned().length === 1 && P.owned()[0].isAcknowledged, 'no-ads purchase acknowledged, still owned');
      ok(/Ads removed/.test($('shopAds').textContent), 'shop shows ads removed');
      $('shopClose').click(); await sleep(20);
      // restore: a save without the purchase gets it back from Google Play
      const sv = H.saved(); sv.noAds = false; sv.tok = []; sv.buys = []; Storage.prototype.setItem.call(localStorage, 'cj_save', JSON.stringify(sv));
      H.forceSave && H.forceSave(sv);
      $('shopBtn').click(); await sleep(20); $('shopRestore').click(); await sleep(80);
      ok(H.saved().noAds, 'restore purchases brings No Ads back'); $('shopClose').click();
      // no banner / no full-screen ad with No Ads; rewarded video still works
      if (A) {
        const n0 = A.calls.filter(c => c.startsWith('showBanner') || c === 'resumeBanner').length;
        fast = true; H.noCobra = true; await goLevel(2); if (visible($('tutorial'))) $('skipTut').click(); await sleep(200);
        ok(A.calls.filter(c => c.startsWith('showBanner') || c === 'resumeBanner').length === n0 && H.ads().cssH <= 0, 'no banner while playing');
        H.setAdWins(9); H.adGap(0); const nI = A.calls.filter(c => c === 'showInter').length;
        $('backBtn').click(); await sleep(20); $('playBtn').click(); await sleep(30);
        ok(A.calls.filter(c => c === 'showInter').length === nI, 'no full-screen ad');
        $('backBtn').click(); await sleep(20);
        H.setHints(0); $('shopBtn').click(); await sleep(20); $('shopVideo').click();
        await waitFor(() => H.hints() === 1, 5000, 'video hint'); ok(/showReward/.test(A.calls.join(' ')), 'free hint by video (optional) still works');
        await waitFor(() => !H.ads().showing, 3000, 'video closed');
        // only 1 free video hint a day
        ok($('shopVideo').disabled && $('shopVideo').classList.contains('used'), 'used video button is grey and off');
        ok(/tomorrow/i.test($('shopVideoSub').textContent), 'after 1 video hint the shop says come back tomorrow (' + $('shopVideoSub').textContent + ')');
        const nR = A.calls.filter(c => c === 'showReward').length; $('shopVideo').click(); await sleep(150);
        ok(H.hints() === 1 && A.calls.filter(c => c === 'showReward').length === nR, 'second video hint the same day refused, no video shown');
        $('shopClose').click();
        fast = false; H.noCobra = false;
      }
      // Android back closes the shop
      $('shopBtn').click(); await sleep(20); window.__mock.fire('backButton'); await sleep(20); ok(!visible($('shop')) && $('home').classList.contains('active'), 'Back closes the shop only');
      return { out, jsErrors: errors.slice() };
    },
    async layoutAll() {
      fast = true;
      const issues = [];
      window.__cj.noCobra = true;
      const NL = window.LEVELS.length;
      for (let i = 0; i < NL; i++) {
        await goLevel(i);
        if (visible($('tutorial'))) $('skipTut').click();
        issues.push(...checkLayout('L' + (i + 1)));
        // lift the top ball of the tallest jar and check it stays visible
        const full = jarsEl().findIndex(j => j.querySelectorAll('.ball').length);
        tap(full); await sleep(260);
        const ball = [...jarsEl()[full].querySelectorAll('.ball')].pop().getBoundingClientRect();
        if (ball.top < document.querySelector('#game .topbar').getBoundingClientRect().bottom - 2) issues.push(`L${i + 1} lifted ball hidden under top bar`);
        tap(full); await sleep(20);
      }
      $('backBtn').click();
      // level grid: 100 buttons, no sideways scroll
      $('levelsBtn').click(); await sleep(30);
      const btns = document.querySelectorAll('#levelGrid .lvl');
      if (btns.length !== NL) issues.push('grid has ' + btns.length + ' buttons');
      if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('levels page scrolls sideways');
      btns[NL - 1].scrollIntoView(); await sleep(50);
      const r = btns[NL - 1].getBoundingClientRect(); if (r.bottom > innerHeight || r.top < 0) issues.push('last level not reachable by scrolling');
      document.querySelector('#levels [data-go]').click();
      fast = false;
      return { size: innerWidth + 'x' + innerHeight, issues: [...new Set(issues)], jsErrors: errors.slice() };
    },
    // Cobra wakes, burns, shuffles: same balls, green jars untouched, still solvable, undo cleared, saved.
    // giant popup: once per calendar day, the first time a level starts
    async dailyPopup() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const open = async i => { if (!$('home').classList.contains('active')) $('backBtn').click(); await sleep(20); $('levelsBtn').click(); await sleep(20); document.querySelectorAll('#levelGrid .lvl')[i].click(); await sleep(60); };
      window.__cj.forgetGiantDay();
      await open(3); ok(visible($('intro')) && $('intro').dataset.k === 'giant', 'giant popup on the first game of the day');
      $('introOk').click(); await sleep(30);
      ok(window.__cj.saved().giantDay === window.__cj.today(), 'today remembered');
      await open(7); ok(!visible($('intro')), 'no giant popup again the same day');
      await open(3); ok(!visible($('intro')), 'still none on replay');
      $('backBtn').click();
      return { out, jsErrors: errors.slice() };
    },
    async cobra() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const sol = await (await fetch('/tests/solutions.json')).json();
      for (const i of [11, 29, 24, 120, 199, 249, 299]) {
        fast = true; window.__cj.noCobra = true;
        await goLevel(i);
        ok(visible($('cobraBar')) && visible($('giant')) && !visible($('cobra')), `L${i + 1}: sleeping giant shown`);
        const L = window.LEVELS[i], cap = L.cap || 4;
        // play until one jar is green (but not the whole level)
        let m = 0;
        for (; m < sol[i].length - 1; m++) {
          const [a, b] = sol[i][m]; tap(a); tap(b); await idle();
          if (readBoard().some(j => j.length === cap && j.every(c => c === j[0]))) { m++; break; }
        }
        const before = readBoard();
        const doneIdx = before.map((j, k) => j.length === cap && j.every(c => c === j[0]) ? k : -1).filter(k => k >= 0);
        fast = false; window.__cj.noCobra = false;
        window.__cj.wake();
        const el = $('giant');
        ok($('cobraTimer').classList.contains('ring'), `L${i + 1}: alarm clock rings`);
        await sleep(600); ok(el.classList.contains('rage') && !el.classList.contains('awake'), `L${i + 1}: giant turns red and shivers before waking`);
        await waitFor(() => el.classList.contains('awake'), 3000, 'giant wakes');
        ok(el.classList.contains('angry'), `L${i + 1}: angry giant`);
        await waitFor(() => document.querySelector('.bighammer .hhead'), 3000, 'hammer');
        await waitFor(() => $('burn').querySelector('.crack'), 3000, 'hammer impact');
        { const r = document.querySelector('.bighammer .hhead').getBoundingClientRect();
          const jb = window.__cj.jarsBox();
          ok(r.height > r.width && r.height > innerWidth * 0.25 && Math.abs(r.bottom - jb.y) < innerHeight * 0.05 && Math.abs((r.left + r.right) / 2 - jb.x) < innerWidth * 0.08, `L${i + 1}: big upright hammer head lands in the middle of the jars`); }
        await waitFor(() => $('burn').querySelector('.ball'), 3000, 'balls in the air');
        tap(0); await sleep(20); ok(!jarsEl()[0].classList.contains('selected'), `L${i + 1}: taps ignored during the attack`);
        await waitFor(() => !el.classList.contains('awake') && !$('burn').children.length, 9000, 'back to sleep');
        ok(!document.querySelector('#board .ghost'), `L${i + 1}: every ball landed and visible`);
        window.__cj.noCobra = true; fast = true;
        const after = readBoard();
        const bag = b => JSON.stringify(b.flat().sort());
        ok(bag(after) === bag(before), `L${i + 1}: same balls after shuffle`);
        ok(doneIdx.every(k => eq(after[k], before[k])), `L${i + 1}: green jars untouched`);
        ok(after.every(j => j.length <= cap), `L${i + 1}: no jar over capacity`);
        ok(!eq(after, before), `L${i + 1}: board actually shuffled`);
        ok($('undoBtn').disabled, `L${i + 1}: undo cleared after shuffle`);
        const s = window.__cj.saved ? window.__cj.saved() : save(); ok(s.play && eq(s.play.j, after), `L${i + 1}: shuffled board saved`);
        ok(solveB(after, cap, !!L.strict), `L${i + 1}: shuffled board still solvable`);
        ok(!visible($('win')), `L${i + 1}: no win popup`);
        ok(/^\d+:\d\d$/.test($('cobraTime').textContent) && $('cobraTime').textContent !== '0:00', `L${i + 1}: timer restarted`);
      }
      // the giant sleeps on every level; every 25-level section has its own name and fixed timer
      const SEC = [['Beginner', '3:00'], ['Explorer', '7:00'], ['Skilled', '12:00'], ['Pro', '18:00'], ['Advanced', '25:00'], ['Expert', '33:00'], ['Master', '42:00'], ['Legend', '56:00'], ['Champion', '65:00'], ['Grandmaster', '75:00'], ['Mythic', '85:00'], ['Immortal', '95:00'], ['Titan', '105:00'], ['Celestial', '115:00'], ['Cosmic', '125:00'], ['Eternal', '135:00'], ['Divine', '145:00'], ['Infinity', '155:00'], ['Supreme', '165:00'], ['Ultimate', '175:00']];
      ok(window.LEVELS.length === 500, '500 levels');
      for (const i of [0, 24, 25, 99, 174, 175, 199, 200, 224, 225, 274, 275, 299, 300, 324, 325, 399, 400, 474, 475, 499]) { await goLevel(i); const [nm, tt] = SEC[Math.floor(i / 25)];
        ok(visible($('giant')) && $('cobraTime').textContent === tt, `L${i + 1}: giant asleep, ${nm} ${tt} (got ${$('cobraTime').textContent})`); }
      ok(!$('secLbl'), 'no section name on the game screen');
      // after the giant's hit the clock restarts with 50% of the section time: 3:00 → 1:30
      await goLevel(2); fast = false;
      window.__cj.noCobra = false; window.__cj.wake();
      await waitFor(() => $('giant').classList.contains('awake'), 4000, 'giant wakes');
      await waitFor(() => !$('giant').classList.contains('awake') && !$('burn').children.length, 9000, 'back to sleep');
      window.__cj.noCobra = true;
      ok($('cobraTime').textContent === '1:30' && window.__cj.cobraState().hits === 1, `timer after the hit is 1:30 (got ${$('cobraTime').textContent})`);
      $('restartBtn').click(); await sleep(80);
      ok($('cobraTime').textContent === '3:00' && window.__cj.cobraState().hits === 0, `restart gives the full 3:00 again (got ${$('cobraTime').textContent})`);
      fast = true;
      $('backBtn').click(); await sleep(30); $('levelsBtn').click(); await sleep(60);
      ok(document.querySelectorAll('#levelGrid .sec-h').length === 20, 'level list has 20 section headings: ' + [...document.querySelectorAll('#levelGrid .sec-h b')].map(b => b.textContent).join(','));
      $('backBtn2') && $('backBtn2').click();
      $('backBtn').click();
      return { out, jsErrors: errors.slice() };
    },
    // Match rule (level 21+): only same color or empty jar. Mystery balls hidden until on top.
    async strictMystery() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      fast = true;
      await goLevel(20);
      ok(!/Match/.test($('modeLbl').textContent), 'no Match label');
      let b = readBoard(), cap = window.LEVELS[20].cap || 4, pair = null;
      { const e = b.findIndex(j => !j.length), s = b.findIndex(j => j.length);
        tap(s); tap(e); await idle(); ok(readBoard()[e].length === 1, 'any ball can go into an empty jar'); b = readBoard(); }
      for (let a = 0; a < b.length && !pair; a++) for (let c = 0; c < b.length && !pair; c++)
        if (a !== c && b[a].length && b[c].length && b[c].length < cap && b[c][b[c].length - 1] !== b[a][b[a].length - 1]) pair = [a, c];
      if (pair) {
        tap(pair[0]); tap(pair[1]); await sleep(30);
        ok(/same color/i.test($('toast').textContent) && eq(readBoard(), b), 'mismatched color refused with a buzz');
        tap(pair[0]); await sleep(10);
      } else out.push('FAIL no mismatched pair found on level 21');
      // mystery level 36
      await goLevel(35);
      ok(window.LEVELS[35].hide === 1, 'level 36 is a mystery level');
      const jars = jarsEl();
      let hiddenOk = true;
      jars.forEach(j => { const bs = [...j.querySelectorAll('.ball')]; bs.forEach((x, k) => { if (x.classList.contains('mystery') !== (k < bs.length - 1)) hiddenOk = false; }); });
      ok(hiddenOk, 'only top balls visible at start');
      b = readBoard();
      const src = b.findIndex(j => j.length >= 2), dst = b.findIndex(j => !j.length);
      tap(src); tap(dst); await idle();
      const topNow = [...jarsEl()[src].querySelectorAll('.ball')].pop();
      ok(topNow && !topNow.classList.contains('mystery'), 'new top ball revealed after a move');
      $('undoBtn').click(); await sleep(20);
      const back = [...jarsEl()[src].querySelectorAll('.ball')];
      ok(!back.pop().classList.contains('mystery'), 'undo keeps the top ball visible');
      $('backBtn').click();
      return { out, jsErrors: errors.slice() };
    },
    // Every celebration kind plays, turns the background green, then the win card; cleared after.
    async celebrations() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const sol = await (await fetch('/tests/solutions.json')).json();
      for (const k of window.__cj.kinds) {
        window.__cj.kind = k; fast = true;
        await goLevel(1);
        for (const [a, b] of sol[1]) { tap(a); tap(b); await idle(); }
        await sleep(600);
        ok(document.body.classList.contains('winbg'), `${k}: green background`);
        ok($('celebrate').querySelector('div') || ((k === 'ribbons' || k === 'fireworks') && $('confetti').width > 0), `${k}: celebration shown`);
        ok(!visible($('win')), `${k}: card waits for the celebration`);
        await waitFor(() => visible($('win')), 5000, 'win popup after ' + k);
        $('winHome').click(); await sleep(50);
        ok(!document.body.classList.contains('winbg') && !$('celebrate').querySelector('div') && !document.querySelector('.jar.dance'), `${k}: cleared after leaving`);
      }
      window.__cj.kind = null;
      return { out, jsErrors: errors.slice() };
    },
    async rules() {
      // assumes level 2 is unlocked
      const out = [];
      const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      fast = true;
      await goLevel(1);
      const empty = readBoard().findIndex(j => !j.length), full = readBoard().findIndex(j => j.length === 4);
      tap(empty); await sleep(20);
      ok(/empty/i.test($('toast').textContent) && !jarsEl()[empty].classList.contains('selected'), 'tapping an empty jar should buzz and not select');
      { const t0 = Date.now(), gone = () => getComputedStyle($('toast')).visibility === 'hidden' && !$('toast').classList.contains('show');
        ok(!gone(), 'message shows'); await waitFor(gone, 5000, 'message hides');
        ok(Date.now() - t0 < 1700, 'message fully disappears after about 1 second (' + (Date.now() - t0) + ' ms)'); }
      tap(full); await sleep(10); ok(jarsEl()[full].classList.contains('selected'), 'tap selects jar');
      tap(full); await sleep(10); ok(!jarsEl()[full].classList.contains('selected'), 'tapping the same jar again cancels');
      const other = readBoard().findIndex((j, k) => k !== full && j.length === 4);
      tap(full); tap(other); await sleep(20);
      ok(/full/i.test($('toast').textContent), 'dropping on a full jar should buzz');
      ok(jarsEl()[full].classList.contains('selected'), 'ball stays lifted after a refused drop');
      tap(empty); await idle();
      ok(readBoard()[empty].length === 1 && $('movesLbl').textContent === 'Moves 1', 'move into empty jar');
      // any color onto any color
      const b0 = readBoard(); const src = b0.findIndex((j, k) => k !== empty && j.length);
      tap(src); tap(empty); await idle();
      ok(readBoard()[empty].length === 2, 'any color can go on any color');
      $('undoBtn').click(); await sleep(20);
      ok(eq(readBoard()[src], b0[src]) && $('movesLbl').textContent === 'Moves 1', 'undo restores the last move');
      $('undoBtn').click(); await sleep(20);
      ok(eq(readBoard(), window.LEVELS[1].jars) && $('undoBtn').disabled, 'undo back to start, undo then disabled');
      tap(full); tap(empty); await idle(); $('restartBtn').click(); await sleep(20);
      ok(eq(readBoard(), window.LEVELS[1].jars) && $('movesLbl').textContent === 'Moves 0', 'restart resets board and moves');
      // taps during the ball flight are ignored (real speed)
      fast = false;
      tap(full); tap(empty); tap(empty); tap(full); tap(empty);
      await idle(); await sleep(50);
      ok($('movesLbl').textContent === 'Moves 1', 'taps during the animation are ignored');
      // leaving mid-animation must not crash or show anything later
      tap(full); tap(empty); $('backBtn').click(); await sleep(1100);
      ok($('home').classList.contains('active') && !visible($('win')), 'back during animation is safe');
      fast = true;
      return { out, jsErrors: errors.slice() };
    },
    async raceWin() {
      // finish level 1 and press Restart / Back inside the 0.45 s before the popup
      const sol = await (await fetch('/tests/solutions.json')).json();
      const out = [];
      fast = true;
      for (const action of ['restart', 'back']) {
        await goLevel(0); if (visible($('tutorial'))) $('skipTut').click();
        for (const [a, b] of sol[0]) { tap(a); tap(b); await idle(); }
        if (action === 'restart') $('restartBtn').click(); else $('backBtn').click();
        await sleep(4000);
        if (visible($('win')) && action === 'back') out.push('FAIL win popup appeared on the home screen');
        if (action === 'restart' && !visible($('win')) && !eq(readBoard(), window.LEVELS[0].jars)) out.push('FAIL restart after win left a broken board');
      }
      if (visible($('win'))) $('winHome').click(); else if (!$('home').classList.contains('active')) $('backBtn').click();
      fast = false;
      return { out, jsErrors: errors.slice() };
    },
    async tutorial() {
      const out = []; fast = true;
      const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      $('playBtn').click(); await sleep(50);
      ok(visible($('tutorial')), 'tutorial shows on first play');
      const steps = [0, 2, 0, 2, 1, 0, 1, 0];
      tap(1); await sleep(10); ok(!jarsEl()[1].classList.contains('selected'), 'wrong jar ignored during tutorial');
      for (const j of steps) { tap(j); await idle(); await sleep(10); }
      ok(/blue/i.test($('tutText').textContent), 'tutorial final hint shown');
      tap(2); tap(1); await idle(); tap(2); tap(1); await idle();
      await waitFor(() => visible($('win')), 5000, 'win after tutorial');
      ok(save().tutorialDone === true, 'tutorial remembered as done');
      $('winHome').click(); fast = false;
      return { out, jsErrors: errors.slice() };
    },
    // Plants saves (WebView copy and fake-Android copy) and reloads with the fake bridge.
    // local/native: object, string, or null (= missing). query: extra URL flags, e.g. 'getfail=1'.
    plant(local, native, query = '') {
      const rs = Storage.prototype.setItem;
      Storage.prototype.setItem = function () {};
      if (window.Capacitor && window.Capacitor.Plugins.Preferences) window.Capacitor.Plugins.Preferences.set = () => Promise.resolve();
      const str = v => typeof v === 'string' ? v : JSON.stringify(v);
      if (local === null) localStorage.removeItem('cj_save'); else rs.call(localStorage, 'cj_save', str(local));
      const nat = {}; if (native !== null) nat.cj_save = str(native);
      rs.call(localStorage, '__mock_native', JSON.stringify(nat));
      location.href = '/?native=1' + (query ? '&' + query : '') + '&t=' + Date.now();
    },
    // Needs the fake bridge (?native=1). Checks Back button branches, pause, and native copy on every move.
    async androidBridge() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const M = window.__mock; if (!M) return { out: ['FAIL fake bridge not loaded'] };
      fast = true;
      const back = async () => { M.fire('backButton'); await sleep(30); };
      ok((M.listeners.backButton || []).length === 1 && (M.listeners.pause || []).length === 1, 'game listens for Back and pause once');
      // native copy updated on every move and undo
      await goLevel(1);
      const s0 = M.sets, b = readBoard(), src = b.findIndex(j => j.length), dst = b.findIndex(j => !j.length);
      tap(src); tap(dst); await idle();
      ok(M.sets > s0, 'a move writes the Android copy');
      const nat = M.native();
      ok(nat && nat.play && nat.play.l === 1 && eq(nat.play.j, readBoard()), 'Android copy holds the half-played board');
      const s1 = M.sets; $('undoBtn').click(); await sleep(20);
      ok(M.sets > s1 && eq(M.native().play.j, window.LEVELS[1].jars), 'undo writes the Android copy');
      // pause (app sent to background) saves
      const s2 = M.sets; M.fire('pause'); await sleep(10); ok(M.sets > s2, 'pause saves to Android storage');
      // Back: game -> home
      await back(); ok($('home').classList.contains('active'), 'Back on game screen goes home');
      // Back: levels -> home
      $('levelsBtn').click(); await sleep(20); await back(); ok($('home').classList.contains('active'), 'Back on levels screen goes home');
      // Back: how-to open -> closes, stays home
      $('howBtn').click(); await sleep(10); await back(); ok(!visible($('how')) && $('home').classList.contains('active'), 'Back closes How to play');
      // Back: privacy open -> closes
      $('privBtn').click(); await sleep(10); await back(); ok(!visible($('priv')) && $('home').classList.contains('active'), 'Back closes Privacy');
      // Back: during tutorial -> home, tutorial hidden
      const sv = JSON.parse(localStorage.getItem('cj_save'));
      if (!sv.tutorialDone) { $('playBtn').click(); await sleep(30); await back(); ok(!visible($('tutorial')) && $('home').classList.contains('active'), 'Back during tutorial goes home'); }
      // Back: win popup -> home
      const sol = await (await fetch('/tests/solutions.json')).json();
      await goLevel(1); for (const [a, c] of sol[1]) { tap(a); tap(c); await idle(); }
      await waitFor(() => visible($('win')), 5000, 'win popup');
      await back(); ok(!visible($('win')) && $('home').classList.contains('active'), 'Back on win popup goes home');
      // Back mid-flight: no late win popup, no errors
      await goLevel(1); tap(sol[1][0][0]); fast = false; tap(sol[1][0][1]); await back(); await sleep(1000); fast = true;
      ok($('home').classList.contains('active') && !visible($('win')) && !$('fly').children.length, 'Back during ball flight is safe');
      // Back on home -> exit app (and nothing else)
      const e0 = M.exited; await back(); ok(M.exited === e0 + 1, 'Back on home exits the app');
      fast = false;
      return { out, jsErrors: errors.slice() };
    },
    // Level 1 left half-way through the tutorial: Play must restart it cleanly, and the tutorial must still work.
    async tutorialResume() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      fast = true;
      $('playBtn').click(); await sleep(40);
      ok(visible($('tutorial')), 'tutorial shows');
      tap(0); await sleep(10); tap(2); await idle(); tap(0); await sleep(10);
      $('backBtn').click(); await sleep(20);
      $('playBtn').click(); await sleep(40);
      ok(eq(readBoard(), window.LEVELS[0].jars), 'Play restarts level 1 fresh while the tutorial is unfinished');
      ok(visible($('tutorial')) && /pick up its top ball/i.test($('tutText').textContent), 'tutorial back at step 1');
      for (const j of [0, 2, 0, 2, 1, 0, 1, 0]) { tap(j); await idle(); await sleep(10); }
      ok(/blue/i.test($('tutText').textContent), 'tutorial can be finished after resuming');
      $('backBtn').click(); await sleep(20);
      fast = false;
      return { out, jsErrors: errors.slice() };
    },
    // A screen resize (rotation, split screen) during a ball flight is applied when the flight ends.
    async resizeMidFlight() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      await goLevel(1); fast = false;
      const g = $('game'), before = g.style.getPropertyValue('--ball');
      const b = readBoard(), src = b.findIndex(j => j.length), dst = b.findIndex(j => !j.length);
      tap(src); tap(dst);
      g.style.right = Math.round(innerWidth * 0.45) + 'px'; window.dispatchEvent(new Event('resize'));
      await idle(); await sleep(30);
      const after = g.style.getPropertyValue('--ball');
      window.dispatchEvent(new Event('resize')); await sleep(10);
      const settled = g.style.getPropertyValue('--ball');
      ok(after !== before && after === settled, `layout redone after the flight (before ${before}, after ${after}, settled ${settled})`);
      ok(readBoard()[dst].length === 1, 'move still applied');
      ok(!jarsEl().some(j => j.querySelector('.ball[style*="visibility: hidden"]')), 'no invisible ball left behind');
      g.style.right = ''; window.dispatchEvent(new Event('resize')); await sleep(10);
      $('backBtn').click();
      return { out, jsErrors: errors.slice() };
    },
    // Random stress: random taps and buttons, resizes, app hide/show, Back. Checks game rules after every step.
    async monkey(steps = 3000, seed = 1) {
      let s = seed; const rnd = n => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; };
      const out = []; const M = window.__mock;
      const unlockedStart = JSON.parse(localStorage.getItem('cj_save') || '{}').unlocked || 1;
      let maxUnlocked = unlockedStart, lastLevel = -1, startCounts = null;
      const counts = bd => JSON.stringify(bd.flat().sort());
      fast = rnd(2) === 0;
      for (let k = 0; k < steps && out.length < 10; k++) {
        const r = rnd(100);
        try {
          if (visible($('shop'))) {
            const items = [...document.querySelectorAll('#shop .shop-item, #shopVideo, #shopRestore')];
            if (rnd(3) === 0) $('shopClose').click(); else if (rnd(6) === 0 && M) M.fire('backButton'); else if (items.length) items[rnd(items.length)].click();
            await sleep(rnd(3) ? 30 : 400);
          } else if (visible($('over'))) {
            if (rnd(4)) $('watchBtn').click(); else if (rnd(2)) $('overHome').click(); else if (M) M.fire('backButton');
            await sleep(rnd(3) ? 30 : 400);
          } else if ($('game').classList.contains('active') && !visible($('win')) && !visible($('how')) && !visible($('intro'))) {
            const n = jarsEl().length;
            if (r < 78) tap(rnd(n));
            else if (r < 84) $('undoBtn').click();
            else if (r < 87) $('restartBtn').click();
            else if (r < 88) $('helpBtn').click();
            else if (r < 89) $('soundGame').click();
            else if (r < 91) { $('game').style.right = rnd(3) ? '' : rnd(120) + 'px'; window.dispatchEvent(new Event('resize')); }
            else if (r < 93) { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide')); if (M) M.fire('pause'); }
            else if (r < 95) { if (M) M.fire('backButton'); else $('backBtn').click(); }
            else if (r < 96 && visible($('tutorial'))) $('skipTut').click();
            else if (r < 97 && rnd(3) === 0) window.__cj.wake();
            else if (r < 99) { if (rnd(4) === 0) window.__cj.setHints(rnd(3)); $('hintBtn').click(); }
            else fast = !fast;
          } else if (visible($('win'))) {
            [$('nextBtn'), $('againBtn'), $('winHome')][rnd(3)].click();
          } else if (visible($('intro'))) {
            $('introOk').click();
          } else if (visible($('how')) || visible($('priv'))) {
            (visible($('how')) ? $('howClose') : $('privClose')).click();
          } else if ($('home').classList.contains('active')) {
            [$('playBtn'), $('playBtn'), $('levelsBtn'), $('howBtn'), $('privBtn'), $('soundHome'), $('homeHints'), $('shopBtn')][rnd(8)].click();
          } else if ($('levels').classList.contains('active')) {
            const btns = document.querySelectorAll('#levelGrid .lvl');
            if (rnd(5) === 0) document.querySelector('#levels [data-go]').click(); else btns[rnd(Math.min(btns.length, maxUnlocked + 2))].click();
          }
          await sleep(rnd(4) === 0 ? 120 : 8);
          // invariants
          if ($('game').classList.contains('active')) {
            const lv = +$('levelTitle').textContent.replace(/\D/g, '') - 1;
            if (lv !== lastLevel) { lastLevel = lv; startCounts = counts(window.LEVELS[lv].jars); }
            const bd = readBoard(), cap = window.LEVELS[lv].cap || 4;
            if (!$('fly').children.length) {
              if (counts(bd) !== startCounts) out.push(`step ${k}: ball colors changed on level ${lv + 1}`);
              if (bd.some(j => j.length > cap)) out.push(`step ${k}: jar over capacity`);
            }
          }
          const sv = JSON.parse(localStorage.getItem('cj_save') || '{}');
          if (!window.__cj.hintState().busy && $('hintTxt').textContent !== 'Hints: ' + window.__cj.hints()) out.push(`step ${k}: hint counter shows ${$('hintTxt').textContent} but has ${window.__cj.hints()}`);
          if (!/Hints: (\d+)/.test($('homeHints').textContent) || +RegExp.$1 !== window.__cj.hints()) out.push(`step ${k}: home chip wrong`);
          if ((sv.unlocked || 1) < maxUnlocked) out.push(`step ${k}: progress went down ${maxUnlocked} -> ${sv.unlocked}`);
          maxUnlocked = Math.max(maxUnlocked, sv.unlocked || 1);
          if (errors.length) { out.push(`step ${k}: JS error ${errors[errors.length - 1]}`); break; }
        } catch (e) { out.push(`step ${k}: robot error ${e.message}`); }
      }
      // never stuck: after waiting, the game must accept input again
      await sleep(1000);
      if (visible($('over'))) { $('watchBtn').click(); await waitFor(() => !visible($('over')), 12000, 'continue after monkey'); }
      if (visible($('how'))) $('howClose').click();
      if (visible($('intro'))) $('introOk').click();
      if ($('game').classList.contains('active') && !visible($('win'))) {
        const held = jarsEl().findIndex(j => j.classList.contains('selected'));
        if (held >= 0) { tap(held); await sleep(30); }
        const bd = readBoard(), a = bd.findIndex(j => j.length);
        if (a >= 0) { tap(a); await sleep(30); if (!jarsEl()[a].classList.contains('selected') && !visible($('tutorial'))) out.push('game stuck: tap ignored after stress'); else tap(a); }
      }
      $('game').style.right = ''; window.dispatchEvent(new Event('resize'));
      fast = false;
      return { steps, out, maxUnlocked, jsErrors: errors.slice() };
    },
    // Safety net: if Android stops an animation half-way (app switched, battery saver), the move still finishes and the game accepts taps.
    async safetyNet() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      await goLevel(1); fast = false;
      const before = readBoard(), src = before.findIndex(j => j.length), dst = before.findIndex(j => !j.length);
      const real = Element.prototype.animate;
      Element.prototype.animate = function (k, o) { const a = real.call(this, k, o); a.pause(); return a; }; // never finishes
      try {
        tap(src); tap(dst);
        await sleep(1300);
        ok(!$('fly').children.length, 'flying ball removed by the safety timer');
        const b = readBoard();
        ok(b[dst].length === 1 && b[src].length === before[src].length - 1, 'move applied');
        ok(!jarsEl().some(j => [...j.querySelectorAll('.ball')].some(x => x.style.visibility === 'hidden')), 'no invisible ball left');
      } finally { Element.prototype.animate = real; }
      tap(src); await sleep(30);
      ok(jarsEl()[src].classList.contains('selected'), 'game accepts taps again');
      tap(src); await sleep(20);
      $('backBtn').click(); await sleep(20);
      return { out, jsErrors: errors.slice() };
    },
    // Edge layouts: every button on every screen and popup reachable (scrolling if needed), not covered, at least 48 px.
    async edge() {
      const issues = [];
      const shown = el => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
      const check = (where, els, minSize = 48) => {
        for (const el of els) {
          if (!shown(el)) continue;
          el.scrollIntoView({ block: 'center', inline: 'nearest' });
          const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const name = el.id || el.textContent.trim().slice(0, 14) || el.className;
          if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) issues.push(`${where}: ${name} not fully on screen even after scrolling`);
          const hit = document.elementFromPoint(cx, cy);
          if (!hit || !(hit === el || el.contains(hit))) issues.push(`${where}: ${name} covered by ${hit ? (hit.id || hit.className || hit.tagName) : 'nothing'}`);
          if (el.offsetWidth < minSize || el.offsetHeight < minSize) issues.push(`${where}: ${name} small ${el.offsetWidth}x${el.offsetHeight}`);
        }
      };
      const hscroll = where => { if (document.documentElement.scrollWidth > innerWidth + 1) issues.push(`${where}: page scrolls sideways`); };
      const safe = where => {
        const cs = getComputedStyle(document.documentElement), px = v => parseFloat(cs.getPropertyValue(v)) || 0;
        const t = px('--safe-area-inset-top'), b = px('--safe-area-inset-bottom'), l = px('--safe-area-inset-left'), rr = px('--safe-area-inset-right');
        if (!(t || b || l || rr)) return;
        for (const el of document.querySelectorAll('button, h1, h2, .title, .moves')) {
          if (!shown(el)) continue;
          // visible part only: clip by every scrolling/clipping parent
          const b0 = el.getBoundingClientRect(), r = { top: b0.top, bottom: b0.bottom, left: b0.left, right: b0.right };
          for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
            if (getComputedStyle(p).overflowY === 'visible' && getComputedStyle(p).overflowX === 'visible') continue;
            const c = p.getBoundingClientRect();
            r.top = Math.max(r.top, c.top); r.bottom = Math.min(r.bottom, c.bottom); r.left = Math.max(r.left, c.left); r.right = Math.min(r.right, c.right);
          }
          if (r.bottom - r.top < 1 || r.right - r.left < 1) continue;
          if (r.bottom <= 0 || r.top >= innerHeight) continue;
          { let sp = el.parentElement; while (sp && sp !== document.body && !(sp.scrollHeight > sp.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(sp).overflowY))) sp = sp.parentElement;
            if (sp && sp !== document.body && r.bottom > innerHeight - b && sp.scrollTop + sp.clientHeight < sp.scrollHeight - 1) continue; } // can still scroll up into view: check() covers reachability
          if (r.top < t - 0.5 || r.bottom > innerHeight - b + 0.5 || r.left < l - 0.5 || r.right > innerWidth - rr + 0.5) issues.push(`${where}: ${el.id || el.textContent.trim().slice(0, 14)} under a system bar / cutout`);
        }
      };
      const lastLine = ov => { const els = [...$(ov).querySelectorAll('p,li,h2,h3')], l = els[els.length - 1]; if (!l) return; l.scrollIntoView({ block: 'nearest' }); const r = l.getBoundingClientRect(); if (r.bottom > innerHeight + 0.5 || r.top < -0.5) issues.push(`${ov}: last text line not reachable`); };
      const go = async (id) => { document.querySelectorAll('.screen').forEach(s => s.classList.remove('active')); $(id).classList.add('active'); await sleep(80); };
      await go('home'); $('home').scrollTop = 0; safe('home');
      check('home', [...$('home').querySelectorAll('button')]); hscroll('home');
      for (const [btn, ov, close] of [['howBtn', 'how', 'howClose'], ['privBtn', 'priv', 'privClose']]) {
        $(btn).click(); await sleep(700);
        lastLine(ov); check(ov, [...$(ov).querySelectorAll('button')]); hscroll(ov);
        $(close).click(); await sleep(120);
      }
      $('levelsBtn').click(); await sleep(150); safe('levels');
      check('levels', [...$('levels').querySelectorAll('button')].filter((b, i, a) => !b.classList.contains('lvl') || i % 7 === 0 || i === a.length - 1)); hscroll('levels');
      document.querySelector('#levels [data-go]').click(); await sleep(120);
      $('playBtn').click(); await sleep(350);
      if (visible($('tutorial'))) { check('tutorial', [$('skipTut')]); safe('tutorial'); $('skipTut').click(); await sleep(120); }
      // the giant's daily popup (or a rule popup) must fit too, then close it before checking the game buttons
      if (visible($('intro'))) { check('popup', [$('introOk')]); hscroll('popup'); $('introOk').click(); await sleep(150); }
      safe('game');
      check('game', [...$('game').querySelectorAll('button.icon-btn, button.pill-btn')]); hscroll('game');
      { const h = $('levelTitle'), hr = h.parentElement.getBoundingClientRect(), ur = $('undoBtn').getBoundingClientRect(), br = $('backBtn').getBoundingClientRect(); if ((innerWidth >= 360 && h.scrollWidth > h.clientWidth + 1) || hr.right > ur.left || hr.left < br.right) issues.push('game: level title overlaps the buttons'); }
      $('win').classList.remove('hidden'); await sleep(700);
      check('win', [...$('win').querySelectorAll('button')]); hscroll('win');
      $('win').classList.add('hidden');
      window.__cj.timeUpNow(); await sleep(700);
      lastLine('over'); check('over', [...$('over').querySelectorAll('button')]); hscroll('over'); safe('over');
      $('overHome').click(); await sleep(120);
      if (!$('home').classList.contains('active')) { $('backBtn').click(); await sleep(120); }
      return { size: innerWidth + 'x' + innerHeight, issues, jsErrors: errors.slice() };
    },
    // 100% → giant hit → 50% → time up: no second smash, popup, continue, popup again, Home restarts the level.
    // Runs on the level the Play button opens. Without the ad plugin (plain browser) the video is skipped and the time is given free.
    async timeUp() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const sol = await (await fetch('/tests/solutions.json')).json();
      const SEC = [180, 420, 720, 1080, 1500, 1980, 2520, 3360, 3900, 4500, 5100, 5700, 6300, 6900, 7500, 8100, 8700, 9300, 9900, 10500], f = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      const play = async () => { $('playBtn').click(); await sleep(80); for (let k = 0; k < 4 && visible($('intro')); k++) { $('introOk').click(); await sleep(20); } if (visible($('tutorial'))) $('skipTut').click(); await sleep(20); };
      if (!$('home').classList.contains('active')) { $('backBtn').click(); await sleep(30); }
      fast = true; window.__cj.noCobra = true;
      await play();
      const i = +$('levelTitle').textContent.replace(/\D/g, '') - 1, full = SEC[Math.floor(i / 25)], half = full / 2;
      if ($('cobraTime').textContent !== f(full)) { $('restartBtn').click(); await sleep(80); }
      ok($('cobraTime').textContent === f(full), `L${i + 1}: starts with the full time ${f(full)} (got ${$('cobraTime').textContent})`);
      { const [a, b] = sol[i][0]; tap(a); tap(b); await idle(); }
      fast = false; window.__cj.noCobra = false; window.__cj.wake();
      await waitFor(() => $('giant').classList.contains('awake'), 4000, 'giant wakes');
      await waitFor(() => !$('giant').classList.contains('awake') && !$('burn').children.length, 9000, 'back to sleep');
      ok($('cobraTime').textContent === f(half) && window.__cj.cobraState().hits === 1, `50% after the hit: ${f(half)} (got ${$('cobraTime').textContent})`);
      ok((window.__cj.saved().play || {}).x === 1, 'half-time state saved');
      await sleep(1300); const t1 = window.__cj.cobraState().left;
      ok(t1 < half * 1000 && t1 > half * 1000 - 5000, 'timer counts down');
      $('helpBtn').click(); await sleep(20);
      ok(visible($('how')), '? button opens the rules');
      const tx = $('how').textContent;
      ok(/50%/.test(tx) && /watch/i.test(tx) && /\bad\b/i.test(tx) && /21/.test(tx) && /36/.test(tx) && /time/i.test(tx), 'rules explain sorting, match, mystery, giant, 50% and the ad continue');
      await sleep(1200); ok(Math.abs(window.__cj.cobraState().left - t1) < 400, 'timer paused while the rules are open');
      tap(0); await sleep(20); ok(!jarsEl()[0].classList.contains('selected'), 'jars ignore taps while the rules are open');
      ok(!$('soundHow'), 'no sound switch in the rules popup');
      $('howClose').click(); await sleep(20);
      const before = readBoard();
      window.__cj.wake(); await sleep(400);
      ok(!$('giant').classList.contains('awake') && !document.querySelector('.bighammer') && !$('burn').children.length, 'no second smash');
      ok($('cobraTimer').classList.contains('ring') && $('giant').classList.contains('rage'), 'alarm rings, giant angry at time up');
      await waitFor(() => visible($('over')), 3000, "time's up popup");
      ok(/continue the game by watching an ad/i.test($('over').textContent), 'popup asks to continue by watching an ad');
      { const sec = half, w = sec < 60 ? sec + ' sec' : (sec % 60 ? f(half) + ' mins' : (sec / 60) + (sec === 60 ? ' min' : ' mins'));
        ok($('watchBtn').textContent.replace(/ /g, ' ') === '▶ Watch AD to get more +' + w, 'watch button says how much time: ' + $('watchBtn').textContent);
        ok($('watchBtn').classList.contains('shine') && getComputedStyle($('watchBtn')).animationName.includes('wpulse'), 'watch button pulses and shines');
        ok(/^\s*\S*\s*Go Home\s*$/.test($('overHome').textContent) && $('overHome').querySelector('.home-ic'), 'Go Home button with home icon');
        ok(!/keep this board|starts this level again/i.test($('over').textContent), 'no extra lines under the buttons'); }
      ok(eq(readBoard(), before), 'board kept at time up');
      tap(0); await sleep(20); ok(!jarsEl()[0].classList.contains('selected'), 'taps ignored while time is up');
      $('undoBtn').click(); $('restartBtn').click(); await sleep(30); ok(eq(readBoard(), before) && visible($('over')), 'undo/restart do nothing behind the popup');
      { const sv = window.__cj.saved().play; ok(sv && sv.o === 1 && sv.x === 1, 'time-up state saved'); }
      $('backBtn').click(); await sleep(40);
      ok($('home').classList.contains('active') && !visible($('over')), 'leaving closes the popup');
      await play();
      ok(visible($('over')) && eq(readBoard(), before), 'Play brings back the same board with the popup (leaving gives no free time)');
      $('watchBtn').click(); await waitFor(() => !visible($('over')), 12000, 'continue');
      ok($('cobraTime').textContent === f(half) && eq(readBoard(), before), `continue: same board, ${f(half)}`);
      await sleep(1300); ok(window.__cj.cobraState().left < half * 1000, 'timer runs after continue');
      window.__cj.wake(); await waitFor(() => visible($('over')), 3000, 'popup again after the next time out');
      ok(!document.querySelector('.bighammer'), 'still no smash');
      $('overHome').click(); await sleep(60);
      ok($('home').classList.contains('active') && !window.__cj.saved().play, 'Home goes to the home screen and forgets the board');
      window.__cj.noCobra = true;
      await play();
      ok(eq(readBoard(), window.LEVELS[i].jars) && $('cobraTime').textContent === f(full) && /\b0\b/.test($('movesLbl').textContent), 'the level starts again from the beginning with the full time');
      $('backBtn').click(); await sleep(20); fast = false;
      return { out, jsErrors: errors.slice() };
    },
    // Ads with the fake AdMob (page loaded as /?native=1). Banner only while playing with space kept free; interstitial after every 5th
    // finished level when leaving the win popup, 90 s apart, timer paused; rewarded video only from the time's-up popup.
    async ads() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const M = window.__mock, A = M && M.ad;
      if (!A) return { out: ['FAIL load the page as /?native=1'], jsErrors: errors.slice() };
      const C = () => A.calls.join(' '), cnt = n => A.calls.filter(c => c === n).length, st = () => window.__cj.ads();
      const sol = await (await fetch('/tests/solutions.json')).json();
      const half = 90000;
      const intro = async () => { for (let k = 0; k < 4 && visible($('intro')); k++) { $('introOk').click(); await sleep(20); } if (visible($('tutorial'))) $('skipTut').click(); };
      await waitFor(() => st().ready, 3000, 'ads ready');
      ok(A.calls.indexOf('consent') === 0 && A.calls.indexOf('consent') < A.calls.findIndex(c => c.startsWith('init')), 'consent checked before ads start');
      ok(C().includes('init:ParentalGuidance'), 'ad content limited to PG');
      await sleep(100);
      ok(C().includes('prepInter:ca-app-pub-2016727853087707/5777729727') && C().includes('prepReward:ca-app-pub-2016727853087707/3264528283'), 'real interstitial and rewarded units preloaded');
      if (!$('home').classList.contains('active')) { $('backBtn').click(); await sleep(30); }
      ok(!C().includes('showBanner') && !cnt('showInter'), 'no ad on the home screen or at app start');
      fast = true; window.__cj.noCobra = true;
      await goLevel(1); await intro();
      await waitFor(() => st().cssH === A.bannerH + 8, 2000, 'banner space');
      ok(C().includes('showBanner:ca-app-pub-2016727853087707/2600902043:BOTTOM_CENTER'), 'real banner unit at the bottom');
      { const issues = checkLayout('banner'); ok(!issues.length, 'jars clear of the banner: ' + issues.join('; ')); }
      ok(parseFloat(getComputedStyle($('win')).paddingBottom) >= A.bannerH + 8 + 10, 'popups keep clear of the banner');
      $('backBtn').click(); await sleep(60);
      ok(C().includes('hideBanner') && st().cssH === 0 && st().banner === 2, 'banner hidden off the game screen');
      $('levelsBtn').click(); await sleep(30); ok(st().banner === 2, 'no banner on the level list'); document.querySelector('#levels [data-go]').click(); await sleep(20);
      await goLevel(1); await intro(); await sleep(80); ok(st().banner === 1 && st().cssH === A.bannerH + 8 && C().includes('resumeBanner'), 'banner back when playing again');
      // interstitial
      const winLevel = async (i, leave) => { await goLevel(i); await intro(); for (const [a, b] of sol[i]) { tap(a); tap(b); await idle(); } await waitFor(() => visible($('win')), 8000, 'win'); $(leave).click(); await sleep(80); await intro(); };
      window.__cj.quick = true;
      await waitFor(() => st().inter === 2, 3000, 'interstitial loaded');
      window.__cj.adGap(0); window.__cj.setAdWins(3);
      const n0 = cnt('showInter');
      await winLevel(1, 'nextBtn'); ok(cnt('showInter') === n0, 'no interstitial after the 4th finished level');
      A.adMs = 1500; window.__cj.noCobra = false;
      await goLevel(2); await intro(); for (const [a, b] of sol[2]) { tap(a); tap(b); await idle(); } await waitFor(() => visible($('win')), 8000, 'win');
      ok(cnt('showInter') === n0, 'no interstitial during play or on the win popup');
      $('againBtn').click(); await sleep(60); await intro();
      ok(cnt('showInter') === n0 + 1, 'interstitial when leaving the win popup of the 5th finished level');
      ok(st().showing && st().wins === 0 && window.__cj.saved().adWins === 0, 'counter back to 0');
      { const l = window.__cj.cobraState().left; await sleep(900); ok(window.__cj.cobraState().left === l, 'level timer waits while the ad shows'); }
      await waitFor(() => !st().showing, 4000, 'ad closed');
      await sleep(1300); ok(window.__cj.cobraState().left < window.__cj.cobraState().total, 'timer runs after the ad');
      window.__cj.noCobra = true; A.adMs = 300;
      await waitFor(() => st().inter === 2, 4000, 'next interstitial loaded');
      window.__cj.setAdWins(4); await winLevel(3, 'winHome');
      ok(cnt('showInter') === n0 + 1, 'no second interstitial within 90 s');
      await waitFor(() => !st().showing, 2000, 'idle');
      window.__cj.adGap(0); await winLevel(4, 'nextBtn');
      ok(cnt('showInter') === n0 + 2, 'interstitial again after the gap (Next button)');
      await waitFor(() => !st().showing, 3000, 'ad closed');
      // rewarded video from the time's-up popup (level 7, Beginner: 50% = 1:30)
      await goLevel(6); await intro();
      await waitFor(() => st().reward === 2, 3000, 'video loaded');
      window.__cj.noCobra = false; window.__cj.timeUpNow(); await waitFor(() => visible($('over')), 2000, 'popup');
      ok(!cnt('showReward'), 'no video without the player asking');
      const bd = readBoard(); A.reward = 'ok'; A.adMs = 800;
      $('watchBtn').click(); $('watchBtn').click(); await sleep(30);
      ok($('watchBtn').disabled, 'watch button locked while the video runs');
      await waitFor(() => A.open === 'reward', 3000, 'video showing');
      await waitFor(() => !visible($('over')), 3000, 'continued after the reward');
      ok(cnt('showReward') === 1, 'one video per continue (double tap ignored)');
      ok(eq(readBoard(), bd) && window.__cj.cobraState().total === half && !window.__cj.cobraState().over, 'reward: same board, 50% time');
      ok(st().showing, 'video still on screen right after the reward');
      { const l = window.__cj.cobraState().left; await sleep(60); ok(window.__cj.cobraState().left === l, 'timer waits until the video closes'); }
      await waitFor(() => !st().showing, 2000, 'video closed'); await sleep(1300);
      ok(window.__cj.cobraState().left < half, 'timer runs after the video closes');
      await waitFor(() => st().reward === 2, 4000, 'next video loaded');
      window.__cj.timeUpNow(); await waitFor(() => visible($('over')), 2000, 'popup');
      A.reward = 'cancel'; $('watchBtn').click();
      await waitFor(() => !st().showing && !$('watchBtn').disabled, 4000, 'back on the popup');
      ok(visible($('over')) && window.__cj.cobraState().over && /Watch/.test($('watchBtn').textContent), 'closing the video early gives no time, popup stays');
      await waitFor(() => st().reward === 2, 4000, 'next video loaded');
      A.reward = 'fail'; $('watchBtn').click(); await waitFor(() => !visible($('over')), 4000, 'continue');
      ok(window.__cj.cobraState().total === half && !window.__cj.cobraState().over, 'video failed to show: time given free');
      // Android Back on the popup
      await waitFor(() => !st().showing, 2000, 'idle');
      window.__cj.timeUpNow(); await waitFor(() => visible($('over')), 2000, 'popup');
      M.fire('backButton'); await sleep(60);
      ok($('home').classList.contains('active') && !visible($('over')) && (window.__cj.saved().play || {}).o === 1, 'Back: home, the popup waits for the next Play');
      ok(st().banner === 2 && st().cssH === 0, 'banner hidden at home');
      window.__cj.noCobra = true; window.__cj.quick = false; A.reward = 'ok'; A.adMs = 300; fast = false;
      return { out, jsErrors: errors.slice() };
    },
    // /?native=1&adnofill=1 : no ad ever loads: no space kept for a banner, time's up still continues (free) within ~8 s
    async adsNoFill() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const st = () => window.__cj.ads();
      await waitFor(() => st().ready, 3000, 'ads ready');
      if (!$('home').classList.contains('active')) { $('backBtn').click(); await sleep(30); }
      fast = true; window.__cj.noCobra = true;
      await goLevel(3); for (let k = 0; k < 4 && visible($('intro')); k++) { $('introOk').click(); await sleep(20); } await sleep(300);
      ok(st().cssH === 0 && getComputedStyle(document.documentElement).getPropertyValue('--ad-h').trim() === '0px', 'no empty banner space when no ad loads');
      window.__cj.noCobra = false; window.__cj.timeUpNow(); await waitFor(() => visible($('over')), 2000, 'popup');
      const t0 = Date.now(); $('watchBtn').click(); await sleep(50);
      ok(/Loading/.test($('watchBtn').textContent), 'shows Loading while it tries');
      await waitFor(() => !visible($('over')), 12000, 'continue');
      ok(Date.now() - t0 < 10000 && /free/i.test($('toast').textContent), 'no video: continues free with a message');
      window.__cj.noCobra = true; $('backBtn').click(); fast = false;
      return { out, jsErrors: errors.slice() };
    },
    // /?native=1&adconsent=1&adprivacy=1 : consent form before any ad; "Ad privacy choices" button in the privacy popup
    async adsConsent() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const A = window.__mock.ad, st = () => window.__cj.ads();
      await waitFor(() => st().ready, 3000, 'ads ready');
      const ci = A.calls.indexOf('consentForm'), ii = A.calls.findIndex(c => c.startsWith('init'));
      ok(ci >= 0 && ci < ii, 'consent form shown before ads start');
      if (!$('home').classList.contains('active')) { $('backBtn').click(); await sleep(30); }
      $('privBtn').click(); await sleep(20);
      ok(visible($('adPrivacy')), 'Ad privacy choices button shown when required');
      ok(/AdMob/.test($('priv').textContent) && /advertising ID/i.test($('priv').textContent) && !/no ads/i.test($('priv').textContent), 'privacy text explains the ads');
      $('adPrivacy').click(); await sleep(50);
      ok(A.calls.includes('privacyForm'), 'button opens the privacy choices form');
      $('privClose').click();
      return { out, jsErrors: errors.slice() };
    },
    // v1.4 screens (page /?native=1): help without sound button, zero-hint pulse, used video, restore line, level transition, no-ads time-up
    async v14() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const H = window.__cj, A = window.__mock && window.__mock.ad;
      if (!A) return { out: ['FAIL load the page as /?native=1'], jsErrors: errors.slice() };
      if (!$('home').classList.contains('active')) { $('backBtn').click(); await sleep(30); }
      ok(/^v1\.4\b/.test(document.querySelector('.foot').textContent.trim()), 'footer says v1.4');
      $('howBtn').click(); await sleep(20);
      ok(!$('soundHow') && $('how').querySelectorAll('button').length === 1 && /Got it/.test($('howClose').textContent), 'How to play has only Got it');
      $('howClose').click(); await sleep(20);
      // zero hints: grey, gently zooming, with a +
      H.setHints(0); await sleep(20);
      ok(getComputedStyle($('homeHints')).animationName === 'zpulse', 'home hint chip pulses at 0');
      fast = true; H.noCobra = true; await goLevel(1); if (visible($('tutorial'))) $('skipTut').click(); await sleep(50);
      const hb = $('hintBtn'), plus = hb.querySelector('.hb-plus');
      ok(hb.classList.contains('zero') && getComputedStyle(hb).animationName === 'zpulse', 'game hint button pulses at 0');
      ok(plus && getComputedStyle(plus).display !== 'none', 'game hint button shows + at 0');
      H.setHints(3); await sleep(20);
      ok(!hb.classList.contains('zero') && getComputedStyle(hb).animationName !== 'zpulse' && getComputedStyle(plus).display === 'none', 'no pulse and no + with hints');
      // level transition after a win
      const sol = await (await fetch('/tests/solutions.json')).json();
      H.quick = false;
      await playLevel(1, sol[1], window.LEVELS[1].cap || 4);
      $('nextBtn').click(); await sleep(60);
      ok($('levelTitle').textContent === 'Level 3', 'Next goes to level 3');
      ok(visible($('lvTrans')) && /LEVEL 3/.test($('lvTrans').textContent) && $('board').classList.contains('enter'), 'level band and jar drop-in shown');
      tap(0); await sleep(20); ok(!jarsEl()[0].classList.contains('selected'), 'taps ignored during the transition');
      await waitFor(() => !visible($('lvTrans')), 3000, 'transition end');
      tap(0); await sleep(20); ok(jarsEl()[0].classList.contains('selected'), 'taps work after the transition'); tap(0); await sleep(20);
      // used daily video hint: grey, not tappable, says come back tomorrow
      { const s = H.saved(); s.hintAdDay = H.today(); s.hintAds = 1; H.forceSave(s); }
      $('hintBtn').click(); await sleep(20); // opens shop only at 0; open it directly
      if (!visible($('shop'))) { $('backBtn').click(); await sleep(30); $('shopBtn').click(); await sleep(30); }
      const v = $('shopVideo');
      ok(v.disabled && v.classList.contains('used') && getComputedStyle(v).pointerEvents === 'none', 'used video button disabled and grey');
      ok($('shopVideoSub').textContent === 'Come back tomorrow for another free hint' && /Used/.test(v.querySelector('.si-price').textContent), 'used video button text');
      ok(/Bought before but not showing\?/.test($('shop').textContent) && /Restore/.test($('shopRestore').textContent), 'restore line');
      ok(/Sign in with Google/.test($('shop').textContent), 'shop note mentions sign in');
      $('shopClose').click(); await sleep(20);
      // Remove Ads: time-up continue without any ad
      { const s = H.saved(); s.noAds = true; H.forceSave(s); }
      if (!$('game').classList.contains('active')) { await goLevel(2); if (visible($('tutorial'))) $('skipTut').click(); }
      H.noCobra = false; await sleep(50);
      const nR = A.calls.filter(c => c === 'showReward').length;
      H.timeUpNow(); await waitFor(() => visible($('over')), 3000, 'time up popup');
      ok($('overText').textContent === 'Do you want to continue the game?', 'no-ads popup text: ' + $('overText').textContent);
      ok(/^▶ Continue\s\+/.test($('watchBtn').textContent) && !/AD/.test($('watchBtn').textContent), 'no-ads continue button: ' + $('watchBtn').textContent);
      $('watchBtn').click(); await sleep(100);
      ok(!visible($('over')) && !H.cobraState().over && A.calls.filter(c => c === 'showReward').length === nR, 'continue is free, no video');
      { const s = H.saved(); s.noAds = false; H.forceSave(s); }
      H.noCobra = true; fast = false; H.quick = false;
      $('backBtn').click(); await sleep(30);
      return { out, jsErrors: errors.slice() };
    },
    // Google sign-in + cloud save (page /?native=1&gsi=1 on a clean save): welcome card, sign in, merge with another phone,
    // never counting a purchase twice, offline, expired sign-in, sign out, delete, other account, purchase prompt, Back
    async cloud() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const H = window.__cj, M = window.__mock, G = M && M.gsi, F = M && M.fb, P = M && M.pay;
      if (!G || !F) return { out: ['FAIL load the page as /?native=1&gsi=1 with a clean save'], jsErrors: errors.slice() };
      const S = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : Array.isArray(v) ? { arrayValue: { values: v.map(S) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, S(x)])) } };
      const U = v => v.stringValue !== undefined ? v.stringValue : v.integerValue !== undefined ? +v.integerValue : v.booleanValue !== undefined ? v.booleanValue : v.arrayValue ? (v.arrayValue.values || []).map(U) : v.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, U(x)])) : null;
      const doc = uid => { const d = F.docs()[uid]; return d ? U({ mapValue: { fields: d } }) : null; };
      const bits = arr => { const b = new Uint8Array(Math.ceil(window.LEVELS.length / 8)); arr.forEach(i => { b[i >> 3] |= 1 << (i & 7); }); return btoa(String.fromCharCode(...b)); };
      // 1. first start: silent sign-in finds no account, then the welcome card
      await waitFor(() => visible($('signin')), 8000, 'welcome card');
      ok(G.calls[0] === 'signIn:auto', 'silent sign-in tried first: ' + G.calls.join(','));
      ok(/Save your progress/.test($('signinTitle').textContent) && /Continue with Google/.test($('signinGo').textContent) && $('signinGo').querySelector('svg'), 'welcome card with Google button');
      ok(visible($('acctBtn')) && !$('acctBtn').classList.contains('on'), 'account button shown, signed out');
      $('signinLater').click(); await sleep(30); ok(!visible($('signin')) && H.saved().asked, 'Not now closes it and remembers');
      // 2. progress, then sign in from the account screen
      H.setHints(12); await sleep(20);
      $('acctBtn').click(); await sleep(20); ok(visible($('acct')) && visible($('acctOut')), 'account screen (signed out)');
      $('acctGo').click();
      await waitFor(() => H.cloud().auth && H.cloud().pulled && !H.cloud().busy, 4000, 'signed in + synced');
      await sleep(50);
      const me = H.cloud().me, uid = H.cloud().uid;
      ok(/^d[0-9a-f]{16}$/.test(me) && uid === 'fbu1', 'device id and account id: ' + me + ' ' + uid);
      ok(G.calls.includes('signIn:sheet'), 'account sheet used');
      ok(!visible($('acct')) || visible($('acctIn')), 'account screen shows signed in');
      $('acctClose').click(); await sleep(20);
      ok($('acctBtn').classList.contains('on'), 'green dot when signed in');
      ok(H.hints() === 12, 'hints unchanged by sign-in');
      let d = doc(uid); ok(d && d.dev && d.dev[me] && 5 + d.dev[me].g - d.dev[me].u === 12, 'cloud has this phone: ' + JSON.stringify(d && d.dev));
      // 3. another phone with more progress, purchases and Remove Ads
      const B = 'dbbbbbbbbbbbbbbbb';
      { const all = F.docs(); all[uid].dev.mapValue.fields[B] = S({ g: 20, u: 3, unl: 30, done: bits([...Array(29).keys()]), seen: ['cobra', 'giant'], tut: true, na: true, tk: ['hints_15:tokB', 'remove_ads:tokNA'], ot: ['oldtokB'], vd: '2026-12-20', vn: 1, t: 1 }); F.setDocs(all); }
      ok(await H.sync(true), 'sync ok');
      ok(H.hints() === 12 + 17 + 15, 'hints = this phone + other phone + its purchase: ' + H.hints());
      ok(H.saved().noAds && H.saved().unlocked >= 30 && Object.keys(H.saved().done).length >= 29, 'Remove Ads and levels from the other phone');
      ok(await H.sync(true), 'sync again'); ok(H.hints() === 44, 'syncing twice never adds twice: ' + H.hints());
      d = doc(uid); ok(d.dev[B].unl === 30 && d.dev[B].g === 20 && d.dev[me].tk.includes('hints_15:tokB'), 'other phone entry kept, purchases shared');
      // 4. an old (v1.3) pack token from the other phone shows up in Play here: not counted again
      P.setOwned([{ productIdentifier: 'hints_40', purchaseToken: 'oldtokB', transactionId: 'GPA.old', purchaseState: '1', isAcknowledged: false }]);
      $('shopBtn').click(); await sleep(20); $('shopRestore').click(); await sleep(300); $('shopClose').click();
      ok(H.hints() === 44, 'old token already counted on the other phone is not added again: ' + H.hints());
      P.setOwned([]);
      // 5. spending a hint on the other phone and here
      { const all = F.docs(); all[uid].dev.mapValue.fields[B].mapValue.fields.u = S(5); F.setDocs(all); }
      H.setHints(40); ok(await H.sync(true), 'sync after spending'); ok(H.hints() === 38, 'hints spent on both phones count: ' + H.hints());
      // 6. offline: nothing lost, saves later
      F.offline = true; H.setHints(30); ok(!(await H.sync(true)), 'offline sync fails quietly'); ok(H.hints() === 30, 'local hints kept offline');
      $('acctBtn').click(); await sleep(20); ok(/Offline/.test($('acctSync').textContent), 'account says offline'); $('acctClose').click();
      F.offline = false; ok(await H.sync(true), 'back online'); d = doc(uid); ok(5 + d.dev[me].g - d.dev[me].u + (d.dev[B].g - d.dev[B].u) + 15 === 30, 'cloud caught up');
      // 7. expired sign-in: signed out locally, told to sign in again, progress kept
      H.expireAuth(); F.deny = true; ok(!(await H.sync(true)), 'expired sync fails');
      ok(!H.cloud().auth && /sign in again/i.test($('toast').textContent) && H.hints() === 30, 'expired: signed out, told, hints kept');
      F.deny = false;
      $('acctBtn').click(); await sleep(20); $('acctGo').click(); await waitFor(() => H.cloud().auth && H.cloud().pulled && !H.cloud().busy, 4000, 'signed in again');
      ok(H.hints() === 30, 'sign in again: same hints: ' + H.hints()); $('acctClose').click(); await sleep(20);
      // 8. sign out keeps everything on this phone
      $('acctBtn').click(); await sleep(20); $('acctOutBtn').click(); await waitFor(() => !H.cloud().auth, 5000, 'signed out');
      ok(H.hints() === 30 && H.saved().noAds && !localStorage.getItem('cj_auth') && G.calls.includes('signOut'), 'sign out keeps progress, forgets sign-in');
      ok(!$('acctBtn').classList.contains('on') && visible($('acctOut')), 'account screen back to sign in');
      $('acctClose').click(); await sleep(20);
      // 9. sign in, then delete account + cloud save
      $('acctBtn').click(); await sleep(20); $('acctGo').click(); await waitFor(() => H.cloud().auth && H.cloud().pulled && !H.cloud().busy, 4000, 'signed in for delete');
      ok(H.hints() === 30, 'still 30 after signing in again');
      $('acctBtn').click(); await sleep(20); $('acctDel').click(); await sleep(20); ok(visible($('acctDelBox')), 'delete asks first');
      window.__mock.fire('backButton'); await sleep(20); ok(!visible($('acctDelBox')) && visible($('acct')), 'Back closes the delete question only');
      $('acctDel').click(); await sleep(20); $('acctDelYes').click();
      await waitFor(() => !H.cloud().auth, 4000, 'deleted');
      ok(!doc(uid) && /deleted/i.test($('toast').textContent) && H.hints() === 30 && F.calls.some(c => /accounts:delete/.test(c)), 'cloud save and account deleted, progress here kept');
      window.__mock.fire('backButton'); await sleep(20); ok(!visible($('acct')), 'Back closes the account screen');
      // 10. cancel and no-account errors
      G.mode = 'cancel'; $('acctBtn').click(); await sleep(20); $('toast').textContent = ''; $('acctGo').click(); await sleep(200);
      ok(!H.cloud().auth && !/Could not/.test($('toast').textContent), 'cancel: quiet, still signed out');
      G.mode = 'nocred'; $('acctGo').click(); await sleep(250); ok(/Google account/.test($('toast').textContent), 'no Google account on the phone: told');
      G.mode = 'fail'; $('acctGo').click(); await sleep(250); ok(/Could not sign in/.test($('toast').textContent), 'failure: told'); G.mode = '1';
      $('acctClose').click(); await sleep(20);
      // 11. buying while signed out: "Sign in before you buy" first (once per start); Back cancels; "Buy without signing in" goes on
      if (P) { P.result = 'ok'; const h1 = H.hints();
        H.buy('hints_5'); await waitFor(() => visible($('signin')), 3000, 'pre-purchase sign-in card');
        ok(/before you buy/.test($('signinTitle').textContent) && /Buy without signing in/.test($('signinLater').textContent), 'pre-purchase card: ' + $('signinTitle').textContent + ' / ' + $('signinLater').textContent);
        window.__mock.fire('backButton'); await sleep(300); ok(!visible($('signin')) && H.hints() === h1, 'Back closes the card, nothing bought');
        ok(/Not now/.test($('signinLater').textContent), 'second button back to Not now');
        H.resetAsk(); H.buy('hints_5'); await waitFor(() => visible($('signin')), 3000, 'pre-purchase card again');
        $('signinLater').click(); await waitFor(() => H.hints() === h1 + 5, 5000, 'bought without signing in');
        await sleep(2500); ok(!visible($('signin')), 'no second card right after buying');
        H.buy('hints_5'); await waitFor(() => H.hints() === h1 + 10, 5000, 'second purchase, no card'); ok(!visible($('signin')), 'asked only once per start'); }
      // 12. a different Google account: separate save, nothing lost here
      const h0 = H.hints(); G.account = { sub: 'u2', email: 'second@example.com', name: 'Two' };
      $('acctBtn').click(); await sleep(20); $('acctGo').click(); await waitFor(() => H.cloud().auth && H.cloud().pulled && !H.cloud().busy, 4000, 'second account');
      ok(H.cloud().uid === 'fbu2' && doc('fbu2') && H.hints() === h0, 'second account gets its own save, hints kept');
      ok(/second@example\.com/.test($('acctEmail').textContent), 'account shows the email'); $('acctClose').click();
      // 13. signed out, tap buy, sign in from the card: the purchase goes on by itself
      if (P) { $('acctBtn').click(); await sleep(20); $('acctOutBtn').click(); await waitFor(() => !H.cloud().auth, 5000, 'signed out for buy');
        $('acctClose').click(); await sleep(20);
        H.resetAsk(); const h2 = H.hints(); H.buy('hints_15'); await waitFor(() => visible($('signin')), 3000, 'pre-purchase card (sign-in path)');
        $('signinGo').click(); await waitFor(() => H.cloud().auth && H.hints() >= h2 + 15, 8000, 'signed in, then bought');
        ok(!visible($('signin')) && H.cloud().auth, 'card closed, signed in, purchase done: ' + h2 + ' -> ' + H.hints()); }
      return { out, jsErrors: errors.slice() };
    },
    // "Update available" (page /?native=1&upd=1 on a clean save): card on the home screen, Later remembered for the day,
    // Update starts Google Play's screen, cancel and failure handled, waits behind other screens, Back = Later, a started update carries on
    async update() {
      const out = []; const ok = (c, m) => { if (!c) out.push('FAIL ' + m); };
      const H = window.__cj, M = window.__mock, U = M && M.upd;
      if (!U) return { out: ['FAIL load the page as /?native=1&upd=1 with a clean save'], jsErrors: errors.slice() };
      await waitFor(() => visible($('upd')), 8000, 'update card');
      ok(U.checks === 1 && /Update available/.test($('upd').textContent) && visible($('updGo')) && visible($('updLater')), 'update card with two buttons');
      $('updLater').click(); await sleep(30);
      ok(!visible($('upd')) && localStorage.getItem('cj_upd_day'), 'Later closes it and remembers today');
      await H.checkUpdate(); await sleep(30); ok(!visible($('upd')), 'not asked again the same day');
      localStorage.removeItem('cj_upd_day'); await H.checkUpdate(); await sleep(30); ok(visible($('upd')), 'asked again on another day');
      $('updGo').click(); await sleep(150); ok(U.starts === 1 && !visible($('upd')), 'Update starts Google Play update');
      U.mode = 'cancel'; localStorage.removeItem('cj_upd_day'); await H.checkUpdate(); await sleep(30);
      $('updGo').click(); await sleep(150); ok(U.starts === 2 && !visible($('upd')) && localStorage.getItem('cj_upd_day'), 'cancelled on Google screen: closed, ask tomorrow');
      U.mode = 'fail'; localStorage.removeItem('cj_upd_day'); await H.checkUpdate(); await sleep(30);
      $('updGo').click(); await sleep(150); ok(!visible($('upd')) && /Could not start the update/.test($('toast').textContent), 'failure: told');
      U.mode = '1'; localStorage.removeItem('cj_upd_day'); await H.checkUpdate(); await sleep(30);
      window.__mock.fire('backButton'); await sleep(30); ok(!visible($('upd')) && localStorage.getItem('cj_upd_day') && !M.exited, 'Back = Later, app stays open');
      localStorage.removeItem('cj_upd_day'); $('howBtn').click(); await sleep(20); await H.checkUpdate(); await sleep(30);
      ok(!visible($('upd')) && H.update().want, 'waits while How to play is open');
      $('howClose').click(); $('levelsBtn').click(); await sleep(50); document.querySelector('#levels [data-go="home"]').click(); await sleep(600);
      ok(visible($('upd')), 'shown when back on the home screen');
      $('updLater').click(); await sleep(20);
      U.mode = 'progress'; const s0 = U.starts; await H.checkUpdate(); await sleep(150); ok(U.starts === s0 + 1 && !visible($('upd')), 'an update already started carries on by itself');
      U.mode = 'no'; localStorage.removeItem('cj_upd_day'); await H.checkUpdate(); await sleep(30); ok(!visible($('upd')), 'no update: nothing shown');
      localStorage.removeItem('cj_upd_day');
      return { out, jsErrors: errors.slice() };
    },
    readBoard, save, checkLayout
  };
})();
