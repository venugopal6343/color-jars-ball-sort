// Runs robot tests (tests/e2e.js) in headless Edge, so they don't depend on a visible browser pane.
// node tests/run-headless.js <width> <height> <port> "<js expression returning a promise>" [query]
// e.g. node tests/run-headless.js 375 812 9401 "QA.solveAll(0,249)"
// UNLOCK=500 env: start with all levels open (needed for solveAll from the middle and layoutAll).
// Needs the QA server on port 8090 (preview "colorjars-qa"). Prints the JSON result; exit 1 if anything failed.
const { launch, sleep } = require('../tools/promo/cdp');
(async () => {
  const [w, h, port, expr, query] = process.argv.slice(2);
  const b = await launch(+w, +h, +port, 'edge-qa-' + port);
  try {
    await b.send('Page.enable'); await b.send('Runtime.enable');
    await b.send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 768 });
    const ev = async (e, wait = true) => (await b.send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: wait })).result.value;
    // Wipe storage on a page without the game (so nothing can save back on unload), plant the unlock, then open the game.
    await b.send('Page.navigate', { url: 'http://localhost:8090/tests/solutions.json' });
    for (let i = 0; i < 100 && !(await ev('document.readyState === "complete"')); i++) await sleep(200);
    const unlock = process.env.UNLOCK ? `localStorage.setItem('cj_save',JSON.stringify({unlocked:${+process.env.UNLOCK},tutorialDone:true,done:{},giantDay:'2099-01-01'}));` : '';
    await ev(`localStorage.clear(); sessionStorage.clear(); ${unlock} 1`);
    await b.send('Page.navigate', { url: 'http://localhost:8090/' + (query ? '?' + query : '') });
    await sleep(500);
    for (let i = 0; i < 100 && !(await ev('!!(window.LEVELS && document.readyState === "complete")')); i++) await sleep(200);
    await ev(`new Promise((r,j)=>{const s=document.createElement('script');s.src='/tests/e2e.js?'+Date.now();s.onload=r;s.onerror=j;document.head.appendChild(s);})`);
    await ev(`window.__R = null; Promise.resolve().then(() => ${expr}).then(x => window.__R = x, e => window.__R = { err: String(e && e.stack || e) }); 1`, false);
    const t0 = Date.now();
    let r; while (!(r = await ev('window.__R'))) { await sleep(1000); if (Date.now() - t0 > 3 * 3600e3) { r = { err: 'timeout' }; break; } }
    const bad = r.err || ['out', 'fails', 'issues', 'jsErrors'].some(k => Array.isArray(r[k]) && r[k].some(x => !String(x).startsWith('info')));
    console.log(JSON.stringify({ size: w + 'x' + h, expr, secs: Math.round((Date.now() - t0) / 1000), ok: !bad, result: r }));
    process.exitCode = bad ? 1 : 0;
  } finally { try { await Promise.race([b.send('Browser.close'), sleep(3000)]); } catch (e) {} b.close(); }
})();
