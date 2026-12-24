// Records tests/promo-stage.html frame by frame (frozen browser clock), plus its game sounds and music.
// node tools/promo/record.js [fromSec] [toSec]   (test server on port 8091 must be running)
const { launch, sleep } = require('./cdp');
const fs = require('fs'), path = require('path');
const OUT = 'D:/Games-Play Store/Cache/promo';
const FPS = 30;
(async () => {
  const from = +(process.argv[2] || 0), to = process.argv[3] ? +process.argv[3] : null;
  fs.mkdirSync(OUT + '/frames', { recursive: true });
  const b = await launch(1920, 1080, 9334);
  await b.send('Page.enable'); await b.send('Runtime.enable');
  b.on('Runtime.consoleAPICalled', p => console.log('page:', p.args.map(a => a.value).join(' ')));
  b.on('Runtime.exceptionThrown', p => console.log('page error:', JSON.stringify(p.exceptionDetails).slice(0, 400)));
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await b.send('Page.navigate', { url: 'http://localhost:8091/tests/promo-stage.html' });
  const ev = async e => (await b.send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result.value;
  for (let i = 0; i < 450 && !(await ev('!!window.__ready')); i++) await sleep(200);
  if (!(await ev('!!window.__ready'))) { b.close(); throw new Error('stage did not get ready'); }
  console.log('stage ready');
  const TOTAL = await ev('__promo.TOTAL'), N = Math.round((to || TOTAL) * FPS);
  await b.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
  await ev('__promo.start()');
  const t0 = Date.now();
  // fast-forward to fromSec in 0.1 s steps (actions fire by time, so nothing is skipped)
  const F0 = Math.round(from * FPS);
  for (let t = 0; t < from - 1e-6; t += 0.1) {
    await ev('__promo.step(' + t + ')');
    const p = b.once('Emulation.virtualTimeBudgetExpired');
    await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: Math.min(100, (from - t) * 1000) });
    await p;
  }
  console.log('at', from, 's after', Math.round((Date.now() - t0) / 1000), 's');
  for (let f = F0; f < N; f++) {
    await ev(`__promo.step(${f / FPS})`);
    const p = b.once('Emulation.virtualTimeBudgetExpired');
    await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 1000 / FPS });
    await p;
    if (f / FPS >= from) {
      const s = await b.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(`${OUT}/frames/f${String(f).padStart(5, '0')}.png`, Buffer.from(s.data, 'base64'));
    }
    if (f % 60 === 0) console.log('frame', f, '/', N, Math.round((Date.now() - t0) / 1000) + 's');
  }
  if (to) fs.writeFileSync(OUT + '/sfx-part.wav', Buffer.from(await ev('__promo.audio()'), 'base64'));
  if (!to) {
    fs.writeFileSync(OUT + '/sfx.wav', Buffer.from(await ev('__promo.audio()'), 'base64'));
    fs.writeFileSync(OUT + '/music.wav', Buffer.from(await ev('__promo.music()'), 'base64'));
  }
  console.log('done in', Math.round((Date.now() - t0) / 1000), 's');
  b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
