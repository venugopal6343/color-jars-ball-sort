const http = require('http');
http.get('http://127.0.0.1:9334/json/list', r => { let d = ''; r.on('data', c => d += c); r.on('end', async () => {
  const p = JSON.parse(d).find(t => t.type === 'page' && t.url.includes('promo-stage'));
  const ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
  ws.addEventListener('message', e => console.log(String(e.data).slice(0, 200)));
  ws.send(JSON.stringify({ id: 1, method: 'Emulation.setVirtualTimePolicy', params: { policy: 'advance', budget: 120000 } }));
  setTimeout(() => process.exit(0), 8000);
}); });
