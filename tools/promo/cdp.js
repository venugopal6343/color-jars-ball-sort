// Minimal Chrome DevTools Protocol driver for headless Edge (no npm packages).
const { spawn } = require('child_process');
const http = require('http');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
function getJSON(url) { return new Promise((res, rej) => http.get(url, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej)); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function launch(w, h, port = 9333, prof = 'edge-promo') {
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
    `--remote-debugging-port=${port}`, `--user-data-dir=D:\\Games-Play Store\\Cache\\${prof}`, `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  let list; for (let i = 0; i < 200; i++) { try { list = await getJSON(`http://127.0.0.1:${port}/json/list`); if (list.find(t => t.type === 'page')) break; } catch (e) {} await sleep(200); }
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const pend = new Map(), handlers = {};
  ws.addEventListener('message', ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method && handlers[m.method]) handlers[m.method].forEach(f => f(m.params)); });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const on = (ev, f) => (handlers[ev] = handlers[ev] || []).push(f);
  const once = ev => new Promise(r => { const f = p => { handlers[ev] = handlers[ev].filter(x => x !== f); r(p); }; on(ev, f); });
  const close = () => { try { ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' })); } catch (e) {} try { ws.close(); } catch (e) {} try { require('child_process').execSync('taskkill /T /F /PID ' + proc.pid, { stdio: 'ignore' }); } catch (e) {} };
  return { send, on, once, close };
}
module.exports = { launch, sleep };
