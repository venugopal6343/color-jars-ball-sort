// Store screenshots 1080x1920 from tests/promo-shots.html: node tools/promo/shots.js [scene ...]
const { launch, sleep } = require('./cdp');
const fs = require('fs');
const OUT = 'D:/Games-Play Store/Projects/ColorJars/store/screenshots-v8';
(async () => {
  const list = process.argv.slice(2).length ? process.argv.slice(2) : ['play', 'giant', 'hint', 'levels', 'win'];
  fs.mkdirSync(OUT, { recursive: true });
  const b = await launch(540, 960, 9335, 'edge-shots2');
  await b.send('Page.enable'); await b.send('Runtime.enable');
  b.on('Runtime.exceptionThrown', p => console.log('page error:', JSON.stringify(p.exceptionDetails).slice(0, 300)));
  await b.send('Emulation.setDeviceMetricsOverride', { width: 540, height: 960, deviceScaleFactor: 2, mobile: false });
  const ev = async e => (await b.send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result.value;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 0 }).catch(() => {});
    await b.send('Page.navigate', { url: 'http://localhost:8091/tests/promo-shots.html?s=' + s });
    await sleep(800);
    for (let k = 0; k < 100 && !(await ev('!!window.__ready')); k++) await sleep(200);
    const wait = await ev('__shot.wait');
    await b.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
    await ev('__shot.go()');
    const p = b.once('Emulation.virtualTimeBudgetExpired');
    await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: wait });
    await p;
    await ev('__shot.after()');
    const p2 = b.once('Emulation.virtualTimeBudgetExpired');
    await b.send('Emulation.setVirtualTimePolicy', { policy: 'advance', budget: 50 });
    await p2;
    const shot = await b.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(`${OUT}/${i + 1}-${s}.png`, Buffer.from(shot.data, 'base64'));
    console.log('saved', s);
  }
  b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
