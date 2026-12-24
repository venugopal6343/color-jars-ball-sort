const { launch, sleep } = require('./cdp');
(async () => {
  const b = await launch(1920, 1080, 9336, 'edge-promo-dbg');
  await b.send('Page.enable'); await b.send('Runtime.enable');
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await b.send('Page.navigate', { url: 'http://localhost:8091/tests/promo-stage.html' });
  const ev = async e => (await b.send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result.value;
  for (let i = 0; i < 450 && !(await ev('!!window.__ready')); i++) await sleep(200);
  await b.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
  await ev('__promo.start()');
  const st = `(()=>{const f=[...document.querySelectorAll('iframe')][2];const w=f.contentWindow,d=f.contentDocument;return JSON.stringify({src:f.src,intro:!d.getElementById('intro').classList.contains('hidden'),introK:d.getElementById('intro').dataset.k,cs:w.__cj.cobraState(),nc:w.__cj.noCobra,game:d.getElementById('game').classList.contains('active'),hidden:d.hidden,date:new w.Date().toISOString()})})()`;
  for (let f = 0; f < 170; f++) {
    await ev(`__promo.step(${f / 10})`);
    const p = b.once('Emulation.virtualTimeBudgetExpired');
    await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 100 });
    await p;
    if (f % 10 === 0 && f >= 110) console.log(f / 10, await ev(st));
  }
  b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
