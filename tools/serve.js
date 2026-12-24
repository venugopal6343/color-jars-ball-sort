// Tiny LAN server for phone testing: node tools/serve.js  -> http://<laptop-ip>:8080
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'www');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.wav': 'audio/wav' };
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const base = p.startsWith('/tests/') ? path.join(__dirname, '..') : root; // test robot files (dev only)
  const f = path.join(base, path.normalize(p));
  if (!f.startsWith(base)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    // ?native=1 -> add a fake Android bridge, the way Capacitor injects its JS into the page head (tests only)
    if (p === '/index.html' && /[?&]native=1/.test(req.url)) d = Buffer.from(String(d).replace('<head>', '<head><script src="/tests/native-mock.js"></script>'));
    // ?shot=<name> -> set up a game screen for a Play Store screenshot (tests only)
    // ?promo=<scene> -> drive the game for the Play Store promo video (tests only)
    if (p === '/index.html' && /[?&]promo=/.test(req.url)) d = Buffer.from(String(d).replace('<head>', '<head><script src="/tests/promo-game.js"></script>'));
    if (p === '/index.html' && /[?&]shot=/.test(req.url)) d = Buffer.from(String(d).replace('<head>', '<head><script src="/tests/shot.js"></script>'));
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(d);
  });
}).listen(+process.env.PORT || 8080, '0.0.0.0', () => console.log('Color Jars test server on port ' + (+process.env.PORT || 8080)));
