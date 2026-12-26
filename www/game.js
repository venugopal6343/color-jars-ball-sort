(() => {
'use strict';
let CAP = 4, STRICT = false, HIDE = false;
const COLORS = ['#ff4d6d','#4d8bff','#ffd23f','#3ddc84','#b26bff','#ff8c42','#2ee6d6','#ff6ad5','#f4f4f6','#8b5a2b','#9aa3ad','#c6ef2a'];
const $ = id => document.getElementById(id);
const LEVELS = window.LEVELS;
const COBRA_FROM = 0; // the sleeping giant is on every level (his timer waits while the tutorial is showing)
const isGiant = () => true;
// 25 levels per section; every section has one fixed timer, longer as levels get harder
const SECTIONS = [
  { name: 'Beginner', secs: 180 }, { name: 'Explorer', secs: 420 }, { name: 'Skilled', secs: 720 }, { name: 'Pro', secs: 1080 },
  { name: 'Advanced', secs: 1500 }, { name: 'Expert', secs: 1980 }, { name: 'Master', secs: 2520 }, { name: 'Legend', secs: 3360 },
  { name: 'Champion', secs: 3900 }, { name: 'Grandmaster', secs: 4500 }, { name: 'Mythic', secs: 5100 }, { name: 'Immortal', secs: 5700 },
  { name: 'Titan', secs: 6300 }, { name: 'Celestial', secs: 6900 }, { name: 'Cosmic', secs: 7500 }, { name: 'Eternal', secs: 8100 },
  { name: 'Divine', secs: 8700 }, { name: 'Infinity', secs: 9300 }, { name: 'Supreme', secs: 9900 }, { name: 'Ultimate', secs: 10500 }
];
const secOf = i => SECTIONS[Math.min(SECTIONS.length - 1, Math.floor(i / 25))];
const rnd = n => Math.floor(Math.random() * n);
const shuffled = a => { for (let k = a.length - 1; k > 0; k--) { const j = rnd(k + 1); [a[k], a[j]] = [a[j], a[k]]; } return a; };
// test hooks (harmless in the app): QA robot can switch the cobra off or wake it now
const hook = window.__cj = { noCobra: false };

// ---------- save ----------
// Progress is kept in two places: WebView storage (instant) and Android's own
// app preferences (survives WebView resets, included in Android backup).
const KEY = 'cj_save';
const FREE_HINTS = 5; // every player gets 5 free hints for life
const VIDEO_HINTS = 1; // free hints a day for watching a video (owner, 2026-12-20: 1, so the packs keep their value)
const Prefs = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Preferences;
const countOf = js => { const m = {}; js.forEach(j => j.forEach(c => { m[c] = (m[c] || 0) + 1; })); return JSON.stringify(Object.keys(m).sort().map(k => k + ':' + m[k])); };
function validPlay(p) {
  if (!p || typeof p !== 'object' || !Number.isInteger(p.l) || !LEVELS[p.l] || !Array.isArray(p.j) || !Array.isArray(p.h)) return false;
  const L = LEVELS[p.l], cap = L.cap || 4;
  if (p.j.length !== L.jars.length || !p.j.every(j => Array.isArray(j) && j.length <= cap && j.every(c => Number.isInteger(c)))) return false;
  if (!p.h.every(m => Array.isArray(m) && m.length === 2 && m.every(x => Number.isInteger(x) && x >= 0 && x < L.jars.length))) return false;
  return countOf(p.j) === countOf(L.jars);
}
const validHid = (v, j) => Array.isArray(v) && v.length === j.length && v.every((x, k) => Array.isArray(x) && x.length === j[k].length);
// Hints work like a counter that can be merged between phones without ever losing or doubling anything:
// hints = 5 free + hints gained (g) on every phone + hints in every purchase (each purchase token counted once) - hints used (u) on every phone.
// ctr = this phone's own g/u, cl = the other phones' g/u (from the cloud save), buys = 'productId:token' for every purchase.
// tok = purchase tokens from v1.3 (their hints are already inside g, so a buy with one of those tokens is never counted again).
const HINT_OF = { hints_5: 5, hints_15: 15, hints_40: 40, noads_hints_40: 40 };
const NOADS_OF = { remove_ads: 1, noads_hints_40: 1 };
const DP = window.CJ_TEST ? 't' : 'd'; // the phone TEST build keeps its own entries in the cloud save, so its free test items never reach the real app
const DEV_RE = new RegExp('^' + DP + '[0-9a-f]{8,40}$'), BUY_RE = /^[a-z0-9_]{1,40}:[\x21-\x7e]{1,600}$/;
const nn = v => Number.isInteger(v) && v > 0 ? Math.min(v, 1e7) : 0;
function calcHints(o) {
  const old = new Set(o.tok), seen = new Set();
  let t = FREE_HINTS + o.ctr.g - o.ctr.u;
  Object.keys(o.cl).forEach(k => { if (k !== o.me) t += o.cl[k].g - o.cl[k].u; });
  o.buys.forEach(b => { const i = b.indexOf(':'), tk = b.slice(i + 1); if (seen.has(tk) || old.has(tk)) return; seen.add(tk); t += HINT_OF[b.slice(0, i)] || 0; });
  if (t < 0) { o.ctr.g += -t; t = 0; } // phones spent the same hints offline: forgive it, so a new purchase always shows in full
  o.hints = Math.min(99999, t);
  if (o.buys.some(b => NOADS_OF[b.slice(0, b.indexOf(':'))])) o.noAds = true;
}
// moves the counter to show n hints (only ever adds to g or u, so phones still merge correctly)
function setHintsTo(o, n) { calcHints(o); const d = n - o.hints; if (d > 0) o.ctr.g += d; else if (d < 0) o.ctr.u += -d; calcHints(o); }
function clean(s) {
  const o = { unlocked: 1, done: {}, sound: true, tutorialDone: false, play: null, seen: {}, giantDay: '', adWins: 0, hints: FREE_HINTS, noAds: false, tok: [], hintAdDay: '', hintAds: 0,
    me: '', ctr: { g: 0, u: 0 }, cl: {}, buys: [], uid: '', asked: false, askedBuy: false };
  if (!s || typeof s !== 'object' || Array.isArray(s)) return o;
  const u = parseInt(s.unlocked, 10);
  o.unlocked = u >= 1 ? Math.min(u, LEVELS.length) : 1;
  if (window.CJ_TEST) o.unlocked = LEVELS.length; // phone TEST build only: all levels open for checking
  const d = (s.done && typeof s.done === 'object') ? s.done : (s.stars && typeof s.stars === 'object') ? s.stars : {};
  Object.keys(d).forEach(k => { const n = Number(k); if (Number.isInteger(n) && n >= 0 && n < LEVELS.length && d[k]) o.done[n] = 1; });
  Object.keys(o.done).forEach(k => { o.unlocked = Math.max(o.unlocked, Math.min(LEVELS.length, Number(k) + 2)); });
  o.sound = s.sound !== false;
  o.tutorialDone = !!s.tutorialDone || !!o.done[0];
  o.play = validPlay(s.play) ? s.play : null;
  if (o.play && o.play.l >= o.unlocked) o.play = null;
  if (s.seen && typeof s.seen === 'object') ['cobra', 'giant', 'match', 'mystery'].forEach(k => { if (s.seen[k]) o.seen[k] = 1; });
  if (typeof s.giantDay === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s.giantDay)) o.giantDay = s.giantDay;
  if (Number.isInteger(s.adWins) && s.adWins > 0) o.adWins = Math.min(s.adWins, 99);
  o.noAds = s.noAds === true;
  if (Array.isArray(s.tok)) o.tok = [...new Set(s.tok.filter(t => typeof t === 'string' && t.length < 400))].slice(-500);
  if (typeof s.hintAdDay === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s.hintAdDay)) { o.hintAdDay = s.hintAdDay; if (Number.isInteger(s.hintAds) && s.hintAds > 0) o.hintAds = Math.min(s.hintAds, 9); }
  if (typeof s.me === 'string' && DEV_RE.test(s.me)) o.me = s.me;
  if (s.ctr && typeof s.ctr === 'object') o.ctr = { g: nn(s.ctr.g), u: nn(s.ctr.u) };
  if (s.cl && typeof s.cl === 'object' && !Array.isArray(s.cl)) Object.keys(s.cl).slice(0, 60).forEach(k => { const e = s.cl[k]; if (DEV_RE.test(k) && k !== o.me && e && typeof e === 'object') o.cl[k] = { g: nn(e.g), u: nn(e.u) }; });
  if (Array.isArray(s.buys)) o.buys = [...new Set(s.buys.filter(b => typeof b === 'string' && BUY_RE.test(b)))].slice(-3000);
  if (typeof s.uid === 'string' && /^[A-Za-z0-9]{1,128}$/.test(s.uid)) o.uid = s.uid;
  o.asked = s.asked === true; o.askedBuy = s.askedBuy === true;
  // the saved hint number wins (a v1.3 save has only that number; it becomes this phone's counter)
  if (Number.isInteger(s.hints) && s.hints >= 0) setHintsTo(o, Math.min(s.hints, 99999)); else calcHints(o);
  return o;
}
// counters only ever grow, so merging two copies = the bigger of each number (safe to repeat)
function mergeCtr(k, c) {
  if (!c) return;
  if (!k || k === save.me) { save.ctr = { g: Math.max(save.ctr.g, c.g), u: Math.max(save.ctr.u, c.u) }; return; }
  const a = save.cl[k] || { g: 0, u: 0 }; save.cl[k] = { g: Math.max(a.g, c.g), u: Math.max(a.u, c.u) };
}
function parse(txt) { try { return JSON.parse(txt); } catch (e) { return null; } }
let localTxt = null;
try { localTxt = localStorage.getItem(KEY); } catch (e) {}
let save = clean(parse(localTxt));
const cloud = { auth: null, busy: false, again: 0, pulled: false, t: 0, sig: '', pushed: '', signing: false, ready: false };
function persist() {
  const txt = JSON.stringify(save);
  if (cloud.auth) { const g = syncSig(); if (g !== cloud.sig) { cloud.sig = g; cloudSoon(20000); } }
  try { localStorage.setItem(KEY, txt); } catch (e) {}
  if (Prefs) { try { Prefs.set({ key: KEY, value: txt }).catch(() => {}); } catch (e) {} }
}
// merge the native copy (keeps whichever has more progress)
if (Prefs) {
  try {
    Prefs.get({ key: KEY }).then(r => {
      const n = clean(parse(r && r.value));
      const before = JSON.stringify(save);
      save.unlocked = Math.max(save.unlocked, n.unlocked);
      Object.keys(n.done).forEach(k => { save.done[k] = 1; });
      Object.keys(n.seen).forEach(k => { save.seen[k] = 1; });
      if (n.giantDay > (save.giantDay || '')) save.giantDay = n.giantDay;
      save.tutorialDone = save.tutorialDone || n.tutorialDone;
      save.noAds = save.noAds || n.noAds;
      n.tok.forEach(t => { if (!save.tok.includes(t)) save.tok.push(t); });
      n.buys.forEach(b => { if (!save.buys.includes(b)) save.buys.push(b); });
      if (localTxt === null) {
        save.sound = n.sound; if (!save.play) save.play = n.play; save.hintAdDay = n.hintAdDay; save.hintAds = n.hintAds;
        if (!save.me && n.me) save.me = n.me;
        save.uid = save.uid || n.uid; save.asked = save.asked || n.asked; save.askedBuy = save.askedBuy || n.askedBuy;
      }
      mergeCtr(n.me || save.me, n.ctr);
      Object.keys(n.cl).forEach(k => mergeCtr(k, n.cl[k]));
      calcHints(save);
      persist();
      if (JSON.stringify(save) !== before) {
        syncSound(); syncHints(); if (save.noAds) adBanner(false); if (shopOpen()) renderShop();
        if ($('home').classList.contains('active')) refreshHome();
        if ($('levels').classList.contains('active')) buildGrid();
      }
    }).catch(() => {});
  } catch (e) {}
}

// ---------- sound (generated, no files) ----------
let ac = null, noiseBuf = null;
function actx() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (ac && ac.state === 'suspended') { try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  return ac;
}
function tone(freq, dur, type = 'sine', vol = 0.2, when = 0, slideTo = 0) {
  if (!save.sound) return;
  const a = actx(); if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.03);
}
// filtered noise: hiss, flames, whoosh
function noise(dur, type, f1, f2, vol, when = 0, attack = 0.05) {
  if (!save.sound) return;
  const a = actx(); if (!a) return;
  try {
    if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1; }
    const t = a.currentTime + when, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = noiseBuf; src.loop = true;
    f.type = type; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(a.destination); src.start(t); src.stop(t + dur + 0.05);
  } catch (e) {}
}
const sfx = {
  click() { tone(700, 0.06, 'sine', 0.1); },
  pick()  { tone(520, 0.12, 'sine', 0.16, 0, 880); },
  drop()  { tone(440, 0.14, 'triangle', 0.22, 0, 230); },
  buzz()  { tone(150, 0.3, 'square', 0.1, 0, 85); tone(100, 0.3, 'sawtooth', 0.08); },
  done()  { [784, 1047, 1319].forEach((f, i) => tone(f, 0.16, 'triangle', 0.16, i * 0.07)); },
  tick()  { tone(1200, 0.04, 'square', 0.05); },
  hiss()  { noise(1.3, 'highpass', 2500, 5000, 0.22, 0, 0.25); },
  flame() { noise(1.6, 'lowpass', 300, 1800, 0.45, 0, 0.12); noise(1.2, 'bandpass', 900, 300, 0.25, 0.2); tone(90, 1.2, 'sawtooth', 0.08, 0, 50); },
  roar()  { tone(140, 1.1, 'sawtooth', 0.12, 0, 60); noise(1.0, 'lowpass', 600, 150, 0.3, 0, 0.1); },
  swoosh() { noise(0.35, 'bandpass', 400, 2400, 0.3, 0, 0.2); },
  boom()  { tone(70, 0.7, 'sine', 0.5, 0, 35); noise(0.6, 'lowpass', 900, 80, 0.55, 0, 0.005); },
  // cartoon hit: heavy thud + a rattling 'durrrr' that drops in pitch + a small wobbly boing
  bonk()  { tone(80, 0.5, 'sine', 0.5, 0, 35); noise(0.25, 'lowpass', 1400, 120, 0.4, 0, 0.004);
            for (let k = 0; k < 16; k++) tone(260 - k * 9, 0.045, 'square', 0.1 * (1 - k / 18), 0.04 + k * 0.034);
            [0, 1, 2, 3].forEach(k => tone(k % 2 ? 330 : 250, 0.1, 'triangle', 0.1 - k * 0.02, 0.62 + k * 0.08)); },
  // angry nostril snorts (two short air bursts)
  snort() { [0.35, 0.8].forEach(w => noise(0.22, 'bandpass', 900, 320, 0.28, w, 0.02)); },
  whoosh() { noise(0.7, 'bandpass', 2400, 500, 0.22, 0, 0.05); },
  alarm() { for (let k = 0; k < 14; k++) tone(k % 2 ? 2350 : 1850, 0.06, 'square', 0.07, k * 0.09); },
  snore() { tone(110, 0.9, 'sine', 0.06, 0, 80); },
  win(k = 0) {
    const tunes = [[523, 659, 784, 1047, 784, 1047], [392, 523, 659, 784, 1047, 1319], [659, 784, 880, 1047, 880, 1175], [523, 784, 659, 1047, 988, 1047]];
    const t = tunes[k % tunes.length];
    t.forEach((f, i) => tone(f, i === 5 ? 0.7 : 0.18, 'triangle', 0.22, i * 0.13));
  },
  // next level: a soft whoosh, a rising sparkle chime and the jars landing
  level() { noise(0.6, 'bandpass', 500, 3400, 0.2, 0, 0.14);
            [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'triangle', 0.12, 0.1 + i * 0.07));
            tone(1568, 0.55, 'sine', 0.06, 0.38); tone(2093, 0.7, 'sine', 0.045, 0.45);
            [0, 1, 2].forEach(k => tone(190 - k * 12, 0.09, 'sine', 0.12, 0.78 + k * 0.07, 120)); },
  pops()  { for (let i = 0; i < 6; i++) tone(300 + Math.random() * 600, 0.08, 'sine', 0.12, 0.3 + i * 0.18 + Math.random() * 0.1, 1400); }
};
function syncSound() { $('soundHome').textContent = $('soundGame').textContent = save.sound ? '🔊' : '🔇'; }
['soundHome', 'soundGame'].forEach(id => $(id).onclick = () => { save.sound = !save.sound; persist(); syncSound(); sfx.click(); });

// ---------- ads (Google AdMob) ----------
// Banner: only on the game screen, with its own space reserved below the jars (never over them).
// Interstitial: after every 5 finished levels, only when leaving the win popup (a natural break), at least 90 s apart.
// Rewarded video: only when the player chooses "Watch ad" after time runs out; the reward is given only when Google says it was earned.
const AdMob = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AdMob;
const AD_IDS = window.CJ_TEST
  ? { banner: 'ca-app-pub-3940256099942544/9214589741', inter: 'ca-app-pub-3940256099942544/1033173712', reward: 'ca-app-pub-3940256099942544/5224354917' } // Google's test ads (phone test build)
  : { banner: 'ca-app-pub-2016727853087707/2600902043', inter: 'ca-app-pub-2016727853087707/5777729727', reward: 'ca-app-pub-2016727853087707/3264528283' };
const ads = { ready: false, initing: false, banner: 0, want: false, h: 0, cssH: -1, inter: 0, interAt: 0, reward: 0, rewardAt: 0, showing: false, lastFull: 0, asking: false, privacy: false };
const wait = ms => new Promise(r => setTimeout(r, ms));
const adCall = (fn, o) => { try { return Promise.resolve(o === undefined ? AdMob[fn]() : AdMob[fn](o)); } catch (e) { return Promise.reject(e); } };
function setAdH(h) {
  const v = h > 0 ? Math.ceil(h) + 8 : 0; // 8 px gap between the jars and the ad
  if (ads.cssH === v) return; ads.cssH = v;
  document.documentElement.style.setProperty('--ad-h', v + 'px');
  relayoutNow();
}
function adBanner(on) {
  ads.want = on = on && !save.noAds;
  if (!AdMob || !ads.ready) return;
  if (on && !cloud.ready) return; // start-up: purchases and the cloud save are checked first
  if (on) {
    if (!ads.banner) { ads.banner = 1; adCall('showBanner', { adId: AD_IDS.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0 }).catch(() => { ads.banner = 0; }); }
    else if (ads.banner === 2) { ads.banner = 1; adCall('resumeBanner').catch(() => {}); setAdH(ads.h); }
  } else if (ads.banner === 1) { ads.banner = 2; adCall('hideBanner').catch(() => {}); setAdH(0); }
}
function adPrepInter() {
  if (!ads.ready || ads.inter || save.noAds) return;
  ads.inter = 1; adCall('prepareInterstitial', { adId: AD_IDS.inter }).then(() => { ads.inter = 2; ads.interAt = Date.now(); }, () => { ads.inter = 0; });
}
function adPrepReward() {
  if (!ads.ready || ads.reward) return;
  ads.reward = 1; adCall('prepareRewardVideoAd', { adId: AD_IDS.reward }).then(() => { ads.reward = 2; ads.rewardAt = Date.now(); }, () => { ads.reward = 0; });
}
let adFullT = 0;
function adFull(on) {
  clearTimeout(adFullT);
  if (on) { ads.showing = true; ads.lastFull = Date.now(); adFullT = setTimeout(() => adFull(false), 120000); return; }
  if (!ads.showing) return;
  ads.showing = false; ads.lastFull = Date.now(); cobra.last = Date.now();
  setTimeout(() => { adPrepInter(); adPrepReward(); }, 1000);
}
// called when the player leaves the win popup
function adMaybeInter() {
  if (!AdMob || !ads.ready || !cloud.ready || save.noAds || save.adWins < 5 || ads.showing || Date.now() - ads.lastFull < 90000) return;
  if (ads.inter !== 2 || Date.now() - ads.interAt > 55 * 60000) { if (ads.inter === 2) ads.inter = 0; adPrepInter(); return; }
  ads.inter = 0; save.adWins = 0; persist();
  adFull(true); adCall('showInterstitial').catch(() => adFull(false));
}
// 'ok' = reward earned, 'cancel' = closed early, 'none' = no video available
async function adReward() {
  if (!AdMob || !ads.ready) return 'none';
  if (ads.reward === 2 && Date.now() - ads.rewardAt > 55 * 60000) ads.reward = 0;
  if (ads.reward !== 2) {
    adPrepReward();
    const t0 = Date.now(); while (ads.reward === 1 && Date.now() - t0 < 8000) await wait(200);
    if (ads.reward !== 2) return 'none';
  }
  ads.reward = 0; adFull(true);
  try { const r = await adCall('showRewardVideoAd'); return r ? 'ok' : 'none'; } // the ad may still be on screen: the timer waits for adFull(false)
  catch (e) { adFull(false); return e && e.code === 'REWARDED_AD_CANCELLED' ? 'cancel' : 'none'; }
}
function syncAdPrivacy() { $('adPrivacy').classList.toggle('hidden', !ads.privacy); }
async function adsInit() {
  if (!AdMob || ads.ready || ads.initing) return;
  ads.initing = true;
  let can = false;
  try {
    let ci = await adCall('requestConsentInfo');
    if (ci && ci.status === 'REQUIRED' && ci.isConsentFormAvailable) { await adCall('showConsentForm'); ci = await adCall('requestConsentInfo'); }
    can = !!(ci && ci.canRequestAds);
    ads.privacy = !!(ci && ci.privacyOptionsRequirementStatus === 'REQUIRED');
  } catch (e) {}
  syncAdPrivacy();
  if (can) {
    try { await adCall('initialize', { maxAdContentRating: 'ParentalGuidance' }); ads.ready = true; } catch (e) {}
  }
  ads.initing = false;
  if (!ads.ready) return;
  adPrepInter(); adPrepReward();
  if (ads.want) adBanner(true);
}
if (AdMob) {
  const on = (ev, fn) => { try { const p = AdMob.addListener(ev, fn); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
  on('bannerAdSizeChanged', s => { if (ads.banner === 1) { ads.h = s && s.height > 0 ? s.height : 0; setAdH(ads.h); } });
  on('bannerAdFailedToLoad', () => { if (ads.banner === 1) { ads.h = 0; setAdH(0); } });
  on('interstitialAdDismissed', () => adFull(false));
  on('interstitialAdFailedToShow', () => adFull(false));
  on('onRewardedVideoAdDismissed', () => adFull(false));
  on('onRewardedVideoAdFailedToShow', () => adFull(false));
}
$('adPrivacy').onclick = () => {
  sfx.click(); if (!AdMob) return;
  adCall('showPrivacyOptionsForm').then(() => adCall('requestConsentInfo')).then(ci => { ads.privacy = !!(ci && ci.privacyOptionsRequirementStatus === 'REQUIRED'); syncAdPrivacy(); }).catch(() => {});
};
hook.ads = () => ({ ready: ads.ready, banner: ads.banner, h: ads.h, cssH: ads.cssH, inter: ads.inter, reward: ads.reward, showing: ads.showing, wins: save.adWins, privacy: ads.privacy });
hook.adGap = ms => { ads.lastFull = Date.now() - 90000 + (ms || 0); };

// ---------- hints ----------
// Best-first search from the current board (same rules as the game). Runs in a Web Worker so the
// game never freezes. Returns {move:[from,to]}, {none:1} (no way to finish from here) or {gaveUp:1}.
function hintSolve(jars, cap, strict, budget) {
  const done = s => s.every(j => !j.length || (j.length === cap && j.every(c => c === j[0])));
  const h = s => { let m = 0; for (const j of s) { let k = 1; while (k < j.length && j[k] === j[0]) k++; m += j.length - k; } return m; };
  const key = s => s.map(j => j.join(',')).sort().join('|');
  const heap = [];
  const push = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= heap[i].f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a].f < heap[m].f) m = a; if (b < heap.length && heap[b].f < heap[m].f) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  if (done(jars)) return { none: 1 };
  const seen = new Map();
  push({ s: jars, g: 0, f: h(jars), first: null }); seen.set(key(jars), 0);
  let n = 0;
  while (heap.length) {
    if (n++ >= budget) return { gaveUp: 1 };
    const { s, g, first } = pop();
    if (done(s)) return { move: first };
    for (let a = 0; a < s.length; a++) {
      const A = s[a]; if (!A.length) continue;
      const uni = A.every(c => c === A[0]);
      if (uni && A.length === cap) continue;
      const tp = A[A.length - 1];
      for (let b = 0; b < s.length; b++) {
        const B = s[b];
        if (a === b || B.length >= cap) continue;
        if (!B.length && uni) continue;
        if (strict && B.length && B[B.length - 1] !== tp) continue;
        const t = s.map(j => j.slice()); t[b].push(t[a].pop());
        const k = key(t), g2 = g + 1;
        if (seen.has(k) && seen.get(k) <= g2) continue;
        seen.set(k, g2); push({ s: t, g: g2, f: g2 * 0.5 + h(t) * 1.5, first: first || [a, b] });
      }
    }
  }
  return { none: 1 };
}
const HINT_BUDGET = 150000;
let hintWorker = null, hintWorkerOk = true;
function solveHint(js, cap, strict) {
  const args = [js.map(j => j.slice()), cap, strict, HINT_BUDGET];
  if (hintWorkerOk && typeof Worker === 'function' && window.Blob && window.URL && URL.createObjectURL) {
    try {
      if (!hintWorker) hintWorker = new Worker(URL.createObjectURL(new Blob(['const hintSolve=' + hintSolve.toString() + ';onmessage=e=>postMessage(hintSolve.apply(null,e.data));'], { type: 'text/javascript' })));
      const w = hintWorker;
      return new Promise(res => {
        const end = r => { clearTimeout(t); w.onmessage = w.onerror = null; res(r); };
        const t = setTimeout(() => { try { w.terminate(); } catch (e) {} hintWorker = null; end({ gaveUp: 1 }); }, 15000);
        w.onmessage = e => end(e.data || { gaveUp: 1 });
        w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); hintWorkerOk = false; hintWorker = null; end(hintSolve.apply(null, args)); };
        w.postMessage(args);
      });
    } catch (e) { hintWorkerOk = false; hintWorker = null; }
  }
  return new Promise(res => setTimeout(() => res(hintSolve.apply(null, args)), 30));
}
const hint = { sig: '', a: -1, b: -1, busy: false };
const boardSig = () => lvl + ':' + JSON.stringify(jars);
const hintOn = () => hint.a >= 0 && hint.sig === boardSig();
// Two steps, one arrow: first the arrow sits on the jar to take the ball FROM; once that ball is picked up,
// the arrow jumps to the jar to drop it IN. The other hint jar keeps a soft outline so the player sees both.
const ARROW_SVG = '<svg viewBox="0 0 40 50" aria-hidden="true"><path d="M12 3h16v21h10L20 47 2 24h10z" fill="currentColor" stroke="#05262b" stroke-width="3" stroke-linejoin="round"/></svg>';
function paintHint(picked = sel === hint.a) {
  document.querySelectorAll('#board .hint-arrow').forEach(e => e.remove());
  jarEls.forEach(el => el.classList.remove('hint-from', 'hint-to', 'hint-now'));
  if (!hintOn() || !jarEls[hint.a] || !jarEls[hint.b]) return;
  const now = picked ? hint.b : hint.a;
  jarEls[hint.a].classList.add('hint-from'); jarEls[hint.b].classList.add('hint-to'); jarEls[now].classList.add('hint-now');
  const ar = document.createElement('i'); ar.className = 'hint-arrow ' + (picked ? 'drop' : 'take');
  ar.innerHTML = ARROW_SVG + '<b>' + (picked ? 'DROP' : 'TAKE') + '</b>';
  jarEls[now].insertBefore(ar, jarEls[now].firstChild); // balls stay the last children (moves use lastElementChild)
  fitHintArrow(ar, jarEls[now]);
}
// The arrow sits above its jar. In a lower row the gap to the jar above is small: then the label goes beside the
// arrow and the arrow shrinks so that, even at the top of its bounce, it never covers the jar (and balls) above.
function fitHintArrow(ar, jarEl) {
  const jr = jarEl.getBoundingClientRect(), cx = jr.left + jr.width / 2, reach = Math.max(jr.width, ballPx * 3);
  let above = -Infinity;
  jarEls.forEach(el => {
    if (el === jarEl) return;
    const r = el.getBoundingClientRect();
    if (r.bottom <= jr.top + 1 && r.right > cx - reach && r.left < cx + reach) above = Math.max(above, r.bottom);
  });
  if (above === -Infinity) return; // top row: full size, room above the board
  const space = jr.top - above, font = Math.max(9, ballPx * .26), label = font * 1.3 + 4, big = Math.max(32, ballPx * 1.05);
  if (label + big * 1.25 + 4 + 10 <= space - 2) return;
  const hb = 4, w = Math.max(14, Math.min(big, (space - 4 - hb - 3) / 1.25));
  ar.classList.add('side'); ar.style.width = 'auto'; ar.style.setProperty('--aw', w + 'px'); ar.style.setProperty('--hb', hb + 'px');
}
function syncHints() {
  const n = save.hints, z = n <= 0;
  $('hintTxt').textContent = hint.busy ? 'Thinking…' : 'Hints: ' + Math.max(0, n);
  const b = $('hintBtn'); b.classList.toggle('zero', z && !hint.busy); b.classList.toggle('wait', hint.busy);
  const c = $('homeHints'); c.querySelector('.hc-txt').textContent = 'Hints: ' + Math.max(0, n); c.classList.toggle('zero', z);
  const hv = $('shopHave'); hv.innerHTML = 'You have <b>💡 ' + Math.max(0, n) + '</b> ' + (n === 1 ? 'hint' : 'hints'); hv.classList.toggle('zero', z);
}
function nudge(el) { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }
async function useHint() {
  if (busy || won || cobra.attack || cobra.over || hint.busy || introOpen() || howOpen() || shopOpen() || cardOpen() || (tut.active && tut.step < TUT.length)) return;
  actx(); sfx.click();
  if (save.hints <= 0) { openShop(true); return; }
  if (hintOn()) { nudge($('hintBtn')); toast(sel === hint.a ? 'Now drop it in the jar with the arrow' : 'Take the top ball from the jar with the arrow', 1600); return; }
  if (sel >= 0) { markSel(sel, false); sel = -1; }
  hint.busy = true; syncHints();
  const g0 = gen, s0 = boardSig();
  const r = await solveHint(jars, CAP, STRICT);
  hint.busy = false; syncHints();
  if (g0 !== gen || s0 !== boardSig() || won || !$('game').classList.contains('active')) return; // board changed meanwhile: no hint used
  if (r && r.move) {
    save.ctr.u++; calcHints(save); persist();
    hint.sig = s0; hint.a = r.move[0]; hint.b = r.move[1];
    if (sel >= 0) { markSel(sel, false); sel = -1; }
    render(); syncHints(); sfx.pick();
    toast(save.hints ? `💡 Hint used · ${save.hints} left` : '💡 That was your last hint', 1400);
  } else if (r && r.none) { sfx.buzz(); toast('No way to finish from here — tap ↩ Undo a few times. No hint used.', 2600); }
  else toast('Could not find a hint right now. No hint used.', 1800);
}
$('hintBtn').onclick = useHint;
hook.hints = () => save.hints;
hook.setHints = n => { setHintsTo(save, n); persist(); syncHints(); };
hook.hintState = () => ({ a: hint.a, b: hint.b, on: hintOn(), busy: hint.busy });
hook.hintSolve = (j, c, st, bud) => hintSolve(j, c, st, bud || HINT_BUDGET);

// ---------- shop (Google Play Billing) ----------
// Product ids must match the in-app products created in Play Console.
// The phone TEST build (sideloaded, own app id) has no Play products: its shop gives items free so the screens can be tried.
const Pay = window.CJ_TEST ? null : window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativePurchases;
const SKU = {
  hints_5: { hints: 5, ic: '💡', title: '5 Hints', sub: 'A little help', price: '₹19' },
  hints_15: { hints: 15, ic: '💡', title: '15 Hints', sub: 'Most popular pack', price: '₹49', tag: 'POPULAR', cls: 'hot' },
  hints_40: { hints: 40, ic: '🧠', title: '40 Hints', sub: 'Lowest price per hint', price: '₹99', tag: 'BEST VALUE', cls: 'hot' },
  remove_ads: { noAds: true, ic: '🚫', title: 'Remove Ads', sub: 'Lifetime · no banner, no full-screen ads', price: '₹149' },
  noads_hints_40: { noAds: true, hints: 40, ic: '👑', title: 'No Ads + 40 Hints', sub: 'Lifetime no ads + 40 hints', price: '₹199', tag: 'BEST DEAL', cls: 'gold' }
};
const isPack = id => id.indexOf('hints_') === 0;
const shop = { prices: {}, loaded: false, loading: false, buying: '', fromHint: false, pend: '', askedNow: false };
const shopOpen = () => !$('shop').classList.contains('hidden');
function shopItem(id) {
  const k = SKU[id], b = document.createElement('button');
  const price = Pay ? shop.prices[id] : k.price; // real local prices come from Google Play
  b.className = 'shop-item ' + (k.cls || '') + (price ? '' : ' na'); b.dataset.id = id;
  b.innerHTML = (k.tag ? `<span class="si-tag">${k.tag}</span>` : '') + `<span class="si-ic">${k.ic}</span><span class="si-txt"><b>${k.title}</b><small>${k.sub}</small></span><span class="si-price">${shop.buying === id ? '…' : price || (shop.loading ? '…' : 'Soon')}</span>`;
  b.disabled = !!shop.buying;
  b.onclick = () => buy(id);
  return b;
}
function renderShop() {
  syncHints();
  $('shopTitle').textContent = shop.fromHint && save.hints <= 0 ? 'Out of hints! 💡' : 'Shop';
  const h = $('shopHints'); h.innerHTML = ''; ['hints_5', 'hints_15', 'hints_40'].forEach(id => h.appendChild(shopItem(id)));
  const a = $('shopAds'); a.innerHTML = '';
  if (save.noAds) a.innerHTML = '<div class="shop-owned">✓ Ads removed — thank you! ❤️</div>';
  else ['remove_ads', 'noads_hints_40'].forEach(id => a.appendChild(shopItem(id)));
  const d = today(), used = save.hintAdDay === d ? save.hintAds : 0;
  const v = $('shopVideo'), out = used >= VIDEO_HINTS;
  v.disabled = out || ads.asking || !!shop.buying; v.classList.toggle('used', out);
  v.querySelector('.si-price').textContent = out ? '✓ Used' : '+1 FREE';
  $('shopVideoSub').textContent = ads.asking ? 'Loading video…' : out ? 'Come back tomorrow for another free hint' : VIDEO_HINTS === 1 ? 'Free · 1 a day' : `Free · ${VIDEO_HINTS - used} left today`;
}
function openShop(fromHint) {
  shop.fromHint = !!fromHint;
  if (sel >= 0 && !busy) { markSel(sel, false); sel = -1; }
  loadPrices(); renderShop();
  $('shop').classList.remove('hidden'); $('shop').scrollTop = 0;
}
function closeShop() { $('shop').classList.add('hidden'); }
$('shopClose').onclick = () => { sfx.click(); closeShop(); };
$('homeHints').onclick = () => { actx(); sfx.click(); openShop(false); };
$('shopBtn').onclick = () => { actx(); sfx.click(); openShop(false); };
function loadPrices() {
  if (!Pay || shop.loaded || shop.loading) return;
  shop.loading = true;
  Promise.resolve().then(() => Pay.getProducts({ productIdentifiers: Object.keys(SKU), productType: 'inapp' })).then(r => {
    ((r && r.products) || []).forEach(p => { if (p && SKU[p.identifier] && p.priceString) shop.prices[p.identifier] = p.priceString; });
    shop.loaded = Object.keys(shop.prices).length > 0;
  }).catch(() => {}).then(() => { shop.loading = false; if (shopOpen()) renderShop(); });
}
// gives what was bought; a purchase token is only ever used once
// (kept as 'productId:token' in save.buys, shared with the player's other phones through the cloud save)
function grant(id, token) {
  const k = SKU[id]; if (!k) return false;
  token = token ? String(token) : '';
  if (token && save.tok.includes(token)) return false; // given by v1.3 already (its hints are in the counter)
  const key = id + ':' + token;
  if (token && BUY_RE.test(key)) { if (save.buys.includes(key)) return false; save.buys.push(key); }
  else { if (token) save.tok.push(token); if (k.hints) save.ctr.g += k.hints; } // odd token: counted here once
  if (k.noAds) save.noAds = true;
  calcHints(save);
  if (save.noAds) { adBanner(false); ads.inter = 0; }
  persist(); syncHints(); if (shopOpen()) renderShop();
  cloudSoon(1500);
  return true;
}
function finishTx(t) {
  const tok = t.purchaseToken || t.transactionId; if (!Pay || !tok) return;
  const p = isPack(t.productIdentifier) ? Pay.consumePurchase({ purchaseToken: tok }) : (t.isAcknowledged ? null : Pay.acknowledgePurchase({ purchaseToken: tok }));
  if (p && p.catch) p.catch(() => {});
}
function handleTx(t) {
  if (!t || !SKU[t.productIdentifier]) return;
  if (t.purchaseState !== undefined && String(t.purchaseState) !== '1') { toast('Payment pending — you get it as soon as Google Play confirms', 2400); return; }
  const k = SKU[t.productIdentifier];
  if (grant(t.productIdentifier, t.purchaseToken || t.transactionId)) {
    sfx.done();
    toast(k.noAds && k.hints ? `👑 Ads removed + ${k.hints} hints!` : k.noAds ? '🚫 Ads removed — enjoy!' : `💡 +${k.hints} hints!`, 2000);
    if (GSI && !cloud.auth && !save.askedBuy && !shop.askedNow) { cloud.ask = 'buy'; setTimeout(maybeAsk, 1800); }
  }
  finishTx(t);
}
async function buy(id) {
  if (shop.buying || ads.asking || cloud.signing) return;
  sfx.click();
  // not signed in: once per app start, ask them to sign in first so the purchase is kept with their Google account
  if (GSI && !cloud.auth && !shop.askedNow && (Pay || hook.fakePay)) { shop.askedNow = true; shop.pend = id; openWelcome('pre'); return; }
  if (!Pay) { if (hook.fakePay) { handleTx({ productIdentifier: id, purchaseToken: 'test-' + Date.now() + '-' + Math.random(), purchaseState: '1' }); } else toast('Purchases work in the Google Play app', 1600); return; }
  if (!shop.prices[id]) { loadPrices(); toast('Not available right now — please try again later', 1800); return; }
  shop.buying = id; renderShop();
  try {
    const t = await Pay.purchaseProduct({ productIdentifier: id, productType: 'inapp', quantity: 1, isConsumable: false, autoAcknowledgePurchases: false });
    handleTx(t);
  } catch (e) {
    const m = String((e && (e.code || e.message)) || '');
    if (/own/i.test(m)) restorePurchases(true); else if (!/cancel/i.test(m)) toast('Purchase not completed', 1500);
  }
  shop.buying = ''; if (shopOpen()) renderShop();
}
// picks up purchases made earlier, on another device, or that were pending
function restorePurchases(say) {
  if (!Pay) { if (say) toast('Purchases work in the Google Play app', 1600); return Promise.resolve(); }
  return Promise.resolve().then(() => Pay.getPurchases({ productType: 'inapp' })).then(r => {
    const list = (r && r.purchases) || [];
    const had = JSON.stringify([save.hints, save.noAds]);
    list.forEach(handleTx);
    if (say && JSON.stringify([save.hints, save.noAds]) === had) toast(save.noAds ? 'All purchases are restored ✓' : 'No purchases to restore', 1600);
  }).catch(() => { if (say) toast('Could not reach Google Play', 1600); });
}
$('shopRestore').onclick = () => { sfx.click(); restorePurchases(true); };
$('shopVideo').onclick = async () => {
  if (ads.asking || shop.buying) return;
  sfx.click();
  const d = today(); if (save.hintAdDay !== d) { save.hintAdDay = d; save.hintAds = 0; }
  if (save.hintAds >= VIDEO_HINTS) { toast('Free video hints used for today — come back tomorrow', 1800); return; }
  ads.asking = true; renderShop();
  const r = await adReward();
  ads.asking = false;
  if (r === 'ok') { save.hintAds++; save.ctr.g++; calcHints(save); persist(); sfx.done(); toast('💡 +1 hint!', 1400); }
  else if (r === 'cancel') toast('Watch the whole video to get the hint', 1500);
  else toast('No video right now — please try again later', 1600);
  renderShop();
};
if (Pay) {
  try { const p = Pay.addListener('transactionUpdated', t => handleTx(t)); if (p && p.catch) p.catch(() => {}); } catch (e) {}
}
hook.fakePay = !!window.CJ_TEST;
if (window.CJ_TEST) document.querySelector('.foot').insertAdjacentHTML('afterbegin', '<b style="color:#ffd23f">TEST build · </b>');
hook.buy = id => buy(id);
hook.resetAsk = () => { shop.askedNow = false; };
hook.shopState = () => ({ open: shopOpen(), noAds: save.noAds, hints: save.hints, items: [...document.querySelectorAll('#shop .shop-item')].map(b => b.dataset.id || 'video') });

// ---------- cloud save (optional Sign in with Google) ----------
// The player's levels, hints and purchases are kept in their own record in Firebase (Firestore players/{their id}).
// Only they can read or write it (Firestore rules). Each phone writes only its own entry; every phone adds all entries up.
const GSI = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.GoogleSignIn;
const FB = { key: 'AIzaSyAJeJF-ZH2LYFg_oJ8wmfRS2pyYrLOif3E', project: 'color-jars', client: '568301215035-s2ssnmvc0gla7g59orhue639c2h7ugc1.apps.googleusercontent.com' };
const FS_DOC = uid => 'https://firestore.googleapis.com/v1/projects/' + FB.project + '/databases/(default)/documents/players/' + encodeURIComponent(uid);
const AUTH_KEY = 'cj_auth';
const net = (u, o) => (hook.fetch || fetch)(u, o);
const SEEN_K = ['cobra', 'giant', 'match', 'mystery'];
function toFS(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFS) } };
  const f = {}; Object.keys(v).forEach(k => { f[k] = toFS(v[k]); }); return { mapValue: { fields: f } };
}
function fromFS(x) {
  if (!x || typeof x !== 'object') return null;
  if ('integerValue' in x) return parseInt(x.integerValue, 10);
  if ('doubleValue' in x) return Number(x.doubleValue);
  if ('stringValue' in x) return String(x.stringValue);
  if ('booleanValue' in x) return x.booleanValue === true;
  if ('arrayValue' in x) return ((x.arrayValue && x.arrayValue.values) || []).map(fromFS);
  if ('mapValue' in x) { const o = {}, f = (x.mapValue && x.mapValue.fields) || {}; Object.keys(f).forEach(k => { o[k] = fromFS(f[k]); }); return o; }
  return null;
}
// finished levels as a small bit map (500 levels = 84 characters)
function bitsIn(done) {
  const b = new Uint8Array(Math.ceil(LEVELS.length / 8));
  Object.keys(done).forEach(k => { const i = Number(k); if (i >= 0 && i < LEVELS.length) b[i >> 3] |= 1 << (i & 7); });
  let s = ''; b.forEach(x => { s += String.fromCharCode(x); }); return btoa(s);
}
function bitsOut(s) {
  const r = [];
  try { const t = atob(s); for (let i = 0; i < Math.min(LEVELS.length, t.length * 8); i++) if (t.charCodeAt(i >> 3) & (1 << (i & 7))) r.push(i); } catch (e) {}
  return r;
}
function syncSig() { return [save.me, save.ctr.g, save.ctr.u, save.unlocked, Object.keys(save.done).length, save.buys.length, save.tok.length, save.noAds, save.tutorialDone, Object.keys(save.seen).length, save.hintAdDay, save.hintAds].join(','); }
function myEntry() {
  return { g: save.ctr.g, u: save.ctr.u, unl: save.unlocked, done: bitsIn(save.done), seen: Object.keys(save.seen), tut: !!save.tutorialDone, na: !!save.noAds,
    tk: save.buys.slice(), ot: save.tok.slice(), vd: save.hintAdDay, vn: save.hintAds, t: Date.now() };
}
// takes in what the player's other phones saved (everything only ever grows, so nothing is lost or counted twice)
function mergeCloud(dev) {
  Object.keys(dev).slice(0, 80).forEach(k => {
    const e = dev[k];
    if (!DEV_RE.test(k) || !e || typeof e !== 'object' || Array.isArray(e)) return;
    mergeCtr(k, { g: nn(e.g), u: nn(e.u) });
    const un = parseInt(e.unl, 10); if (un >= 1) save.unlocked = Math.max(save.unlocked, Math.min(un, LEVELS.length));
    if (typeof e.done === 'string') bitsOut(e.done).forEach(i => { save.done[i] = 1; });
    if (Array.isArray(e.seen)) e.seen.forEach(x => { if (SEEN_K.includes(x)) save.seen[x] = 1; });
    if (e.tut === true) save.tutorialDone = true;
    if (e.na === true) save.noAds = true;
    if (Array.isArray(e.tk)) e.tk.forEach(b => { if (typeof b === 'string' && BUY_RE.test(b) && !save.buys.includes(b)) save.buys.push(b); });
    if (Array.isArray(e.ot)) e.ot.forEach(t => { if (typeof t === 'string' && t && t.length < 400 && !save.tok.includes(t)) save.tok.push(t); });
    if (typeof e.vd === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(e.vd)) {
      const vn = Math.min(9, nn(e.vn));
      if (e.vd > save.hintAdDay) { save.hintAdDay = e.vd; save.hintAds = vn; } else if (e.vd === save.hintAdDay) save.hintAds = Math.max(save.hintAds, vn);
    }
  });
  Object.keys(save.done).forEach(k => { save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, Number(k) + 2)); });
  if (save.done[0]) save.tutorialDone = true;
  calcHints(save);
  // phones known here that are missing or behind in the cloud get written back too
  return Object.keys(save.cl).filter(k => { const e = dev[k]; return !e || nn(e.g) < save.cl[k].g || nn(e.u) < save.cl[k].u; });
}
function afterMerge() {
  persist(); syncHints(); if (save.noAds) { adBanner(false); ads.inter = 0; }
  if (shopOpen()) renderShop();
  if ($('home').classList.contains('active')) refreshHome();
  if ($('levels').classList.contains('active')) buildGrid();
}
function saveAuth() {
  const txt = cloud.auth ? JSON.stringify(cloud.auth) : '';
  try { if (txt) localStorage.setItem(AUTH_KEY, txt); else localStorage.removeItem(AUTH_KEY); } catch (e) {}
  if (Prefs) { try { (txt ? Prefs.set({ key: AUTH_KEY, value: txt }) : Prefs.remove({ key: AUTH_KEY })).catch(() => {}); } catch (e) {} }
}
const validAuth = a => a && typeof a === 'object' && typeof a.uid === 'string' && /^[A-Za-z0-9]{1,128}$/.test(a.uid) && typeof a.rt === 'string' && a.rt.length > 10;
async function loadAuth() {
  let a = null;
  try { a = parse(localStorage.getItem(AUTH_KEY)); } catch (e) {}
  if (!validAuth(a) && Prefs) { try { const r = await Prefs.get({ key: AUTH_KEY }); a = parse(r && r.value); } catch (e) {} }
  if (validAuth(a) && GSI) { cloud.auth = { uid: a.uid, rt: a.rt, it: String(a.it || ''), exp: Number(a.exp) || 0, email: String(a.email || ''), name: String(a.name || '') }; saveAuth(); }
  syncAcct();
}
async function fbSignIn(idToken) {
  const r = await net('https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=' + FB.key, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ postBody: 'id_token=' + encodeURIComponent(idToken) + '&providerId=google.com', requestUri: 'http://localhost', returnSecureToken: true }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.localId || !j.refreshToken) throw Object.assign(new Error('auth'), { code: 'FAILED' });
  return { uid: j.localId, rt: j.refreshToken, it: j.idToken, exp: Date.now() + (parseInt(j.expiresIn, 10) || 3600) * 1000 - 120000, email: j.email || '', name: j.displayName || '' };
}
// a fresh Firebase pass (1 hour) from the saved sign-in
async function idTok() {
  const a = cloud.auth; if (!a) throw new Error('out');
  if (a.it && Date.now() < a.exp) return a.it;
  const r = await net('https://securetoken.googleapis.com/v1/token?key=' + FB.key, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(a.rt) });
  const j = await r.json().catch(() => ({}));
  if (cloud.auth !== a) throw new Error('out');
  if (!r.ok || !j.id_token) {
    if (r.status === 400 || r.status === 401 || r.status === 403) { cloud.auth = null; saveAuth(); syncAcct(); toast('Please sign in again to keep saving your progress', 2600); }
    throw new Error('refresh');
  }
  a.it = j.id_token; a.rt = j.refresh_token || a.rt; a.exp = Date.now() + (parseInt(j.expires_in, 10) || 3600) * 1000 - 120000; saveAuth();
  return a.it;
}
async function cloudGet(a) {
  const it = await idTok();
  const r = await net(FS_DOC(a.uid), { headers: { Authorization: 'Bearer ' + it } });
  if (r.status === 404) return {};
  if (!r.ok) throw new Error('get ' + r.status);
  const j = await r.json();
  const d = fromFS({ mapValue: { fields: (j && j.fields) || {} } }) || {};
  return d.dev && typeof d.dev === 'object' && !Array.isArray(d.dev) ? d.dev : {};
}
async function cloudPush(a, extra, keep) {
  const it = await idTok();
  const dev = {}; dev[save.me] = myEntry();
  let q = 'updateMask.fieldPaths=v&updateMask.fieldPaths=at&updateMask.fieldPaths=dev.' + save.me;
  extra.forEach(k => { dev[k] = { g: save.cl[k].g, u: save.cl[k].u }; q += '&updateMask.fieldPaths=dev.' + k + '.g&updateMask.fieldPaths=dev.' + k + '.u'; });
  const r = await net(FS_DOC(a.uid) + '?' + q, { method: 'PATCH', keepalive: !!keep, headers: { Authorization: 'Bearer ' + it, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFS({ v: 1, at: Date.now(), dev }).mapValue.fields }) });
  if (!r.ok) throw new Error('push ' + r.status);
}
// pull = read the other phones first; then write this phone's entry
async function cloudSync(pull, keep) {
  const a = cloud.auth;
  if (!a || !save.me) return false;
  if (cloud.busy) { cloud.again = Math.max(cloud.again, pull ? 2 : 1); return cloud.busy; }
  clearTimeout(cloud.t);
  cloud.busy = (async () => {
    let ok = false;
    try {
      let extra = [];
      if (pull) {
        const dev = await cloudGet(a);
        if (cloud.auth !== a) return false;
        extra = mergeCloud(dev); cloud.pulled = true; afterMerge();
      }
      const g = syncSig();
      await cloudPush(a, extra, keep);
      cloud.pushed = g; cloud.err = 0; ok = true;
      if (syncSig() === g) { cloud.sig = g; clearTimeout(cloud.t); }
    } catch (e) { cloud.err = (cloud.err || 0) + 1; }
    return ok;
  })();
  const ok = await cloud.busy;
  cloud.busy = false; syncAcct();
  const again = cloud.again; cloud.again = 0;
  if (cloud.auth && again) cloudSync(again === 2);
  else if (cloud.auth && !ok) cloudSoon(60000); // offline: try again in a minute
  return ok;
}
function cloudSoon(ms) { if (!cloud.auth) return; clearTimeout(cloud.t); cloud.t = setTimeout(() => cloudSync(!cloud.pulled), ms); }
hook.cloud = () => ({ auth: !!cloud.auth, uid: cloud.auth ? cloud.auth.uid : '', me: save.me, pulled: cloud.pulled, busy: !!cloud.busy, err: cloud.err || 0, ready: cloud.ready, ctr: save.ctr, cl: save.cl, buys: save.buys.slice() });
hook.sync = pull => cloudSync(pull !== false);
hook.expireAuth = () => { if (cloud.auth) { cloud.auth.exp = 0; cloud.auth.it = ''; } };

// this install's own id (a random number made on this phone, never backed up, so a restored backup on a new phone gets a new one)
async function deviceId() {
  let id = '';
  if (GSI && GSI.deviceId) { try { const r = await GSI.deviceId(); if (r && /^d[0-9a-f]{16}$/.test(r.id)) id = DP + r.id.slice(1); } catch (e) {} }
  if (!id) {
    try { id = localStorage.getItem('cj_dev') || ''; } catch (e) {}
    if (!DEV_RE.test(id)) {
      const b = new Uint8Array(8); try { crypto.getRandomValues(b); } catch (e) { b.forEach((x, i) => { b[i] = Math.random() * 256; }); }
      id = DP + [...b].map(x => x.toString(16).padStart(2, '0')).join('');
      try { localStorage.setItem('cj_dev', id); } catch (e) {}
    }
  }
  return id;
}
// a save that came from another install (backup restore, reinstall): its numbers move to that install's entry
function adoptMe(id) {
  if (!DEV_RE.test(id) || save.me === id) return;
  if (save.me) { const o = save.me, a = save.cl[o] || { g: 0, u: 0 }; save.cl[o] = { g: Math.max(a.g, save.ctr.g), u: Math.max(a.u, save.ctr.u) }; save.ctr = save.cl[id] || { g: 0, u: 0 }; }
  delete save.cl[id];
  save.me = id; calcHints(save); persist(); syncHints();
}

// ---------- sign in / account screens ----------
const G_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
document.querySelectorAll('.gbtn .g').forEach(e => { e.innerHTML = G_SVG; });
const isOpen = id => !$(id).classList.contains('hidden');
const cardOpen = () => isOpen('signin') || isOpen('acct') || isOpen('upd');
// asks Google for the player's account (mode: auto = silent, sheet = account list, button = full sign-in)
async function googleToken(mode) {
  try { return await GSI.signIn({ clientId: FB.client, mode }); }
  catch (e) { if (mode === 'sheet' && e && e.code === 'NO_CREDENTIAL') return GSI.signIn({ clientId: FB.client, mode: 'button' }); throw e; }
}
async function signIn(mode) {
  if (!GSI || cloud.signing) return false;
  cloud.signing = true; syncAcct();
  const quiet = mode === 'auto';
  try {
    const r = await googleToken(mode);
    if (!r || !r.idToken) throw Object.assign(new Error('no token'), { code: 'FAILED' });
    const a = await fbSignIn(r.idToken);
    if (!a.email && r.email) a.email = r.email;
    if (!a.name && r.name) a.name = r.name;
    cloud.auth = a; cloud.pulled = false; saveAuth();
    save.uid = a.uid; save.asked = true; persist();
    const pend = shop.pend;
    closeCards();
    const ok = await cloudSync(true);
    toast(ok ? '✓ Signed in — your progress is saved' : '✓ Signed in — it will save when you are online', 2000);
    await Promise.race([restorePurchases(false), wait(3000)]);
    if (pend && cloud.auth) setTimeout(() => { if (!shop.buying) buy(pend); }, 600);
    return true;
  } catch (e) {
    const c = e && e.code;
    if (!quiet && c !== 'CANCELLED') toast(c === 'NO_CREDENTIAL' ? 'Add a Google account to this phone first (Settings › Accounts)' : 'Could not sign in — check the internet and try again' + (e && e.message && e.message !== 'auth' && e.message !== 'no token' ? ' (' + String(e.message).slice(0, 60) + ')' : ''), 3200);
    return false;
  } finally { cloud.signing = false; syncAcct(); }
}
async function signOut() {
  if (!cloud.auth) return;
  await Promise.race([cloudSync(false), wait(3000)]);
  cloud.auth = null; cloud.pulled = false; saveAuth(); save.uid = ''; persist();
  try { const p = GSI && GSI.signOut(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  syncAcct(); toast('Signed out. Your progress stays on this phone.', 2200);
}
// deletes the cloud save and the sign-in; a fresh Google sign-in first proves it is the owner
async function deleteAccount() {
  const old = cloud.auth; if (!old || cloud.signing) return;
  cloud.signing = true; syncAcct();
  try {
    let r;
    try { r = await googleToken('sheet'); } catch (e) { if (e && e.code === 'CANCELLED') return; throw e; }
    const a = await fbSignIn(r.idToken);
    if (a.uid !== old.uid) { toast('Please choose the same Google account you signed in with', 2400); return; }
    const d = await net(FS_DOC(a.uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + a.it } });
    if (!d.ok && d.status !== 404) throw new Error('delete ' + d.status);
    const x = await net('https://identitytoolkit.googleapis.com/v1/accounts:delete?key=' + FB.key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: a.it }) });
    if (!x.ok) throw new Error('account ' + x.status);
    cloud.auth = null; cloud.pulled = false; saveAuth(); save.uid = ''; persist();
    try { const p = GSI.signOut(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
    $('acctDelBox').classList.add('hidden');
    toast('Your account and cloud save are deleted. Progress on this phone stays.', 3000);
  } catch (e) { toast('Could not delete right now — check the internet and try again', 2400); }
  finally { cloud.signing = false; syncAcct(); }
}
function syncAcct() {
  const on = !!cloud.auth, b = $('acctBtn');
  b.classList.toggle('hidden', !GSI); b.classList.toggle('on', on);
  b.setAttribute('aria-label', on ? 'Account: signed in' : 'Account: sign in');
  $('acctOut').classList.toggle('hidden', on); $('acctIn').classList.toggle('hidden', !on);
  if (on) {
    $('acctEmail').textContent = cloud.auth.email || cloud.auth.name || 'your Google account';
    $('acctSync').textContent = cloud.busy ? 'Saving…' : cloud.err ? 'Offline — saves when you are online' : cloud.pulled ? '✓ Progress saved to the cloud' : 'Connecting…';
  } else $('acctDelBox').classList.add('hidden');
  document.querySelectorAll('#signinGo,#acctGo,#acctOutBtn,#acctDel,#acctDelYes').forEach(x => { x.disabled = cloud.signing; });
  document.querySelectorAll('.gbtn .gt').forEach(x => { x.textContent = cloud.signing ? 'Signing in…' : 'Continue with Google'; });
}
function closeCards() { $('signin').classList.add('hidden'); shop.pend = ''; syncLater(); if (upd && upd.want) setTimeout(maybeUpdate, 300); }
// the welcome card: first start (once), and once after a purchase when not signed in
function openWelcome(kind) {
  if (!GSI || cloud.auth) return;
  const buy = kind === 'buy', pre = kind === 'pre';
  $('signinTitle').textContent = pre ? 'Sign in before you buy 🔒' : buy ? 'Keep your purchase safe 🔒' : 'Save your progress';
  $('signinText').textContent = pre ? 'Sign in with Google so your hints and Remove Ads are kept safe with your account — even on a new phone or after reinstalling.'
    : buy ? 'Sign in with Google so your hints and Remove Ads stay with you — on this phone and on any new phone.' : 'Sign in with Google to keep your levels and hints safe — on this phone and on any new phone.';
  $('signin').classList.remove('hidden'); $('signin').scrollTop = 0;
  syncLater();
  save.asked = true; if (buy || pre) save.askedBuy = true;
  persist();
}
// the second button: "Buy without signing in" while a purchase waits, else "Not now"
function syncLater() { $('signinLater').textContent = shop.pend ? 'Buy without signing in' : 'Not now'; }
function maybeAsk() {
  if (typeof maybeUpdate === 'function') { maybeUpdate(); if (isOpen('upd')) return; }
  if (!GSI || cloud.auth || cloud.signing || !cloud.ask) return;
  if (cloud.ask === 'first' && save.asked) { cloud.ask = ''; return; }
  const otherOpen = isOpen('how') || isOpen('priv') || isOpen('acct') || isOpen('signin') || isOpen('upd') || isOpen('win') || isOpen('over') || introOpen();
  if (otherOpen || (cloud.ask === 'first' && !$('home').classList.contains('active'))) return;
  const k = cloud.ask; cloud.ask = ''; openWelcome(k);
}
$('signinGo').onclick = () => { sfx.click(); signIn('sheet'); };
$('signinLater').onclick = () => {
  if (cloud.signing) return;
  const pend = shop.pend;
  closeCards();
  if (pend) { buy(pend); return; }
  sfx.click(); toast('You can sign in any time with the account button at the top', 2000);
};
$('acctBtn').onclick = () => { actx(); sfx.click(); syncAcct(); $('acct').classList.remove('hidden'); $('acct').scrollTop = 0; if (cloud.auth) cloudSync(true); };
$('acctGo').onclick = () => { sfx.click(); signIn('sheet'); };
$('acctOutBtn').onclick = () => { sfx.click(); signOut(); };
$('acctDel').onclick = () => { sfx.click(); $('acctDelBox').classList.remove('hidden'); };
$('acctDelNo').onclick = () => { sfx.click(); $('acctDelBox').classList.add('hidden'); };
$('acctDelYes').onclick = () => { sfx.click(); deleteAccount(); };
$('acctClose').onclick = () => { sfx.click(); if (!cloud.signing) $('acct').classList.add('hidden'); };

// start: device id, saved sign-in and the cloud save first, then purchases; ads wait for both (max ~6 s),
// so a player who removed ads never sees one, even on a new phone
function openGate() { if (cloud.ready) return; cloud.ready = true; adBanner(ads.want); }
async function boot() {
  setTimeout(openGate, 6000);
  try { adoptMe(await deviceId()); } catch (e) {}
  await loadAuth();
  if (cloud.auth) await Promise.race([cloudSync(true), wait(4000)]);
  await Promise.race([restorePurchases(false), wait(3500)]);
  openGate(); loadPrices();
  checkUpdate();
  if (GSI && !cloud.auth && !save.asked) {
    if (!(await signIn('auto')) && !cloud.auth && !save.asked) { cloud.ask = 'first'; maybeAsk(); }
  }
}

// ---------- "Update available" (Google Play In-App Updates) ----------
// When Google Play has a newer version, the game asks once a day; Update opens Google Play's own update screen.
var Upd = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AppUpdate;
var upd = { want: false, info: null, starting: false };
var UPD_KEY = 'cj_upd_day';
async function checkUpdate() {
  if (!Upd) return;
  let r = null;
  try { r = await Upd.check(); } catch (e) { return; }
  if (!r || !r.immediate) return;
  upd.info = r;
  if (r.inProgress) { startUpdate(); return; } // an update they already started: carry on
  if (!r.available) return;
  let day = ''; try { day = localStorage.getItem(UPD_KEY) || ''; } catch (e) {}
  if (day === today()) return;
  upd.want = true; maybeUpdate();
}
function maybeUpdate() {
  if (!upd || !upd.want || isOpen('upd')) return;
  const busyNow = isOpen('how') || isOpen('priv') || isOpen('acct') || isOpen('signin') || isOpen('win') || isOpen('over') || shopOpen() || introOpen() || ads.showing || (tut.active && tut.step < TUT.length);
  if (busyNow || !$('home').classList.contains('active')) return;
  upd.want = false;
  $('upd').classList.remove('hidden'); $('upd').scrollTop = 0;
}
function updLater() {
  $('upd').classList.add('hidden');
  try { localStorage.setItem(UPD_KEY, today()); } catch (e) {}
  maybeAsk();
}
async function startUpdate() {
  if (!Upd || upd.starting) return;
  upd.starting = true; $('updGo').disabled = true;
  let r = null;
  try { r = await Upd.start(); } catch (e) { r = null; }
  upd.starting = false; $('updGo').disabled = false;
  if (r && r.result === 'ok') { $('upd').classList.add('hidden'); return; } // Google Play takes over and restarts the game
  if (r && r.result === 'cancelled') { updLater(); return; }
  updLater(); toast('Could not start the update — you can update from Google Play', 2400);
}
$('updGo').onclick = () => { sfx.click(); startUpdate(); };
$('updLater').onclick = () => { sfx.click(); updLater(); };
hook.checkUpdate = () => checkUpdate();
hook.update = () => ({ open: isOpen('upd'), want: upd.want, info: upd.info, starting: upd.starting });

// ---------- screens ----------
let gen = 0, winT = 0;
function show(id) {
  if (id !== 'game') { gen++; clearTimeout(winT); busy = false; $('fly').innerHTML = ''; cobraReset(); endCelebration(); }
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  document.body.classList.toggle('playing', id === 'game');
  adBanner(id === 'game');
  if (id === 'home') { refreshHome(); setTimeout(maybeAsk, 400); }
  if (id === 'levels') buildGrid();
}
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { sfx.click(); show(b.dataset.go); });
const LOCK = '<svg class="lock" viewBox="0 0 24 24"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><rect x="4" y="10" width="16" height="12" rx="3" fill="currentColor"/><circle cx="12" cy="16" r="1.8" fill="#2a1a5e"/></svg>';
function refreshHome() { $('playLevel').textContent = 'Level ' + Math.min(save.unlocked, LEVELS.length); syncHints(); }
$('playBtn').onclick = () => { actx(); sfx.click(); startLevel(Math.min(save.unlocked, LEVELS.length) - 1, true); };
$('levelsBtn').onclick = () => { sfx.click(); show('levels'); };
$('howBtn').onclick = () => { sfx.click(); $('how').classList.remove('hidden'); };
$('howClose').onclick = () => { sfx.click(); $('how').classList.add('hidden'); };
$('helpBtn').onclick = () => { sfx.click(); if (sel >= 0 && !busy) { markSel(sel, false); sel = -1; } $('how').classList.remove('hidden'); };
const howOpen = () => !$('how').classList.contains('hidden');
$('backBtn').onclick = () => { sfx.click(); hideTut(); $('intro').classList.add('hidden'); show('home'); };

function buildGrid() {
  const g = $('levelGrid'); g.innerHTML = '';
  LEVELS.forEach((L, i) => {
    if (i % 25 === 0) { const hd = document.createElement('div'); hd.className = 'sec-h'; hd.dataset.s = Math.min(SECTIONS.length - 1, i / 25); hd.innerHTML = `<b>${secOf(i).name}</b><span>Levels ${i + 1}–${Math.min(LEVELS.length, i + 25)} · ⏰ ${fmt(secOf(i).secs * 1000)}</span>`; g.appendChild(hd); }
    const b = document.createElement('button');
    const open = i < save.unlocked, ok = !!save.done[i];
    const cur = open && !ok && i === Math.min(save.unlocked, LEVELS.length) - 1;
    b.className = 'lvl ' + (open ? 'open' : 'locked') + (ok ? ' ok' : '') + (cur ? ' cur' : '');
    b.innerHTML = `${i + 1}<small>${ok ? '✓' : open ? '' : LOCK}</small>`;
    b.onclick = () => {
      if (!open) { sfx.buzz(); toast('Finish level ' + Math.min(save.unlocked, LEVELS.length) + ' first'); return; }
      sfx.click(); startLevel(i, false);
    };
    g.appendChild(b);
  });
  const cur = g.querySelector('.cur'); if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'center' });
}

let toastT;
function toast(m, ms = 1000) {
  const t = $('toast'); t.textContent = m; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- game ----------
let lvl = 0, jars = [], hid = [], hist = [], moves = 0, sel = -1, busy = false, won = false;
let jarEls = [], ballPx = 40, jhPx = 190, relayout = false;
const isDone = j => j.length === CAP && j.every(c => c === j[0]);
const top = j => j[j.length - 1];

function startLevel(i, resume) {
  gen++; clearTimeout(winT);
  cobraReset(); endCelebration(); $('intro').classList.add('hidden');
  lvl = i; const L = LEVELS[i];
  CAP = L.cap || 4; STRICT = !!L.strict; HIDE = !!L.hide;
  const p = save.play;
  const tutPending = i === 0 && !save.tutorialDone;
  const resumed = !!(resume && !tutPending && p && p.l === i && validPlay(p));
  if (resumed) {
    jars = p.j.map(j => j.slice()); hist = p.h.map(m => m.slice()); moves = Math.max(0, parseInt(p.m, 10) || 0);
    hid = validHid(p.v, jars) ? p.v.map(x => x.map(Boolean)) : jars.map(j => j.map(() => false));
  } else {
    jars = L.jars.map(j => j.slice()); hist = []; moves = 0;
    hid = jars.map(j => j.map((c, k) => HIDE && k < j.length - 1));
    if (p) { save.play = null; persist(); }
  }
  sel = -1; busy = false; won = false; relayout = false;
  $('win').classList.add('hidden');
  $('fly').innerHTML = '';
  $('levelTitle').innerHTML = '<span class="lv">Level </span>' + (i + 1);
  $('modeLbl').textContent = HIDE ? ' · ❓' : '';
  document.body.classList.remove('winbg');
  cobra.on = i >= COBRA_FROM; cobra.kind = isGiant(i) ? 'giant' : 'cobra';
  $('cobraBar').classList.toggle('hidden', !cobra.on);
  $('cobra').classList.toggle('hidden', cobra.kind !== 'cobra'); $('giant').classList.toggle('hidden', cobra.kind !== 'giant');
  cobraTimerReset();
  let overAgain = false;
  if (resumed) {
    const t = typeof p.t === 'number' && isFinite(p.t) ? p.t : -1;
    if (p.x === 1) { cobra.hits = 1; cobraTimerReset(); }
    if (p.x === 1 && p.o === 1) overAgain = true;
    else if (t > 0) { cobra.left = Math.max(1000, Math.min(cobra.total, t)); $('cobraTime').textContent = fmt(cobra.left); }
  }
  show('game'); render(); updateHud(); setupTutorial();
  if (overAgain) gameOver(true); else maybeIntro();
}

// Picks how many rows (1 to 5) give the biggest jars that still fit on this screen.
let PR = 3;
function fit(pr) {
  const b = $('board'), rows = Math.ceil(jars.length / pr), cs = getComputedStyle(b);
  const W = b.clientWidth, H = b.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0) - 10;
  const gapx = Math.max(8, Math.min(22, W * (pr > 4 ? 0.03 : 0.04)));
  const byW = (W - gapx * (pr - 1)) / pr / 1.45;
  const byH = (H / rows - 14) / (CAP * 1.06 + 0.55 + 1.3);
  return { gapx, ball: Math.max(12, Math.min(byW, byH, 56)) };
}
function perRow() { return PR; }

function layout() {
  const n = jars.length;
  // phones: up to 5 jars in a row; up to 7 only if that makes the jars clearly bigger (short screens)
  const best = maxPr => {
    let f = null, pr0 = 0;
    for (let rows = Math.min(n, Math.ceil(n / maxPr)); rows <= Math.min(5, n); rows++) {
      const pr = Math.ceil(n / rows); if (pr === pr0) continue; pr0 = pr;
      const t = fit(pr); t.pr = pr;
      if (!f || t.ball > f.ball + 0.5) f = t;
    }
    return f;
  };
  const f = best(5); // at most 5 jars per row on every screen
  PR = f.pr;
  const gapx = f.gapx, jf = CAP * 1.06 + 0.55;
  ballPx = f.ball;
  jhPx = ballPx * jf;
  const g = $('game').style;
  g.setProperty('--ball', ballPx + 'px');
  // when height is the limit, use the spare width for wider jars (easier to tap)
  const slot = ($('board').clientWidth - gapx * (PR - 1)) / PR;
  g.setProperty('--jw', Math.max(ballPx * 1.45, Math.min(slot - 1, Math.max(ballPx * 1.8, 41 - gapx))) + 'px'); // tap area (jar + gap) stays at least 40px
  g.setProperty('--jh', jhPx + 'px');
  g.setProperty('--gapx', gapx + 'px');
}

function render() {
  layout();
  const b = $('board'); b.innerHTML = ''; jarEls = [];
  const pr = perRow(); let row;
  jars.forEach((jar, ji) => {
    if (ji % pr === 0) { row = document.createElement('div'); row.className = 'row'; b.appendChild(row); }
    const el = document.createElement('div');
    el.className = 'jar' + (isDone(jar) ? ' done' : '');
    if (isDone(jar)) { const g = document.createElement('i'); g.className = 'glow'; el.appendChild(g); }
    jar.forEach((c, bi) => {
      const d = document.createElement('div');
      d.className = 'ball' + (hid[ji] && hid[ji][bi] ? ' mystery' : '');
      d.style.setProperty('--c', COLORS[c]);
      const y = ballPx * 0.22 + bi * ballPx * 1.06;
      d.style.bottom = y + 'px';
      d.style.setProperty('--lift', (jhPx + ballPx * 0.25 - y) + 'px');
      el.appendChild(d);
    });
    el.addEventListener('pointerdown', e => { e.preventDefault(); tap(ji); });
    row.appendChild(el); jarEls.push(el);
  });
  if (sel >= 0) markSel(sel, true);
  paintHint();
}

function markSel(i, on) {
  const el = jarEls[i]; if (!el) return;
  el.classList.toggle('selected', on);
  const t = el.lastElementChild; if (t && t.classList.contains('ball')) t.classList.toggle('lift', on);
  if (hintOn()) paintHint(on && i === hint.a); // the hint arrow follows the picked-up ball
}

function keepBoard() { save.play = { l: lvl, j: jars.map(j => j.slice()), h: hist.map(m => m.slice()), m: moves, v: hid.map(x => x.map(b => b ? 1 : 0)) }; keepTimer(); persist(); }
// x = the giant already hit (timer is 50%), t = time left in ms, o = time's-up popup waiting
function keepTimer() {
  const p = save.play;
  if (!p || p.l !== lvl || won || !$('game').classList.contains('active')) return;
  p.x = (cobra.attack || cobra.hits) ? 1 : 0;
  p.t = cobra.attack ? halfMs() : Math.max(0, Math.round(cobra.left));
  p.o = cobra.over ? 1 : 0;
}
function updateHud() {
  $('movesLbl').textContent = 'Moves ' + moves;
  $('undoBtn').disabled = !hist.length;
}

function bad(i, msg) {
  sfx.buzz(); toast(msg);
  const el = jarEls[i]; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
}

function tap(i) {
  if (busy || won || cobra.attack || cobra.over || introOpen() || howOpen() || shopOpen() || hint.busy) return;
  actx();
  if (tut.active && tut.step < TUT.length && i !== TUT[tut.step].jar) return;
  if (sel === -1) {
    if (!jars[i].length) { bad(i, 'This jar is empty'); return; }
    sel = i; markSel(i, true); sfx.pick(); tutAdvance(); return;
  }
  if (i === sel) { markSel(i, false); sel = -1; sfx.click(); return; }
  if (jars[i].length >= CAP) { bad(i, 'That jar is full'); return; }
  if (STRICT && jars[i].length && top(jars[i]) !== top(jars[sel])) { bad(i, 'Only on the same color 🎯'); return; }
  doMove(sel, i);
}

function reveal(j) { const h = hid[j]; if (h && h.length) h[h.length - 1] = false; if (isDone(jars[j])) hid[j] = hid[j].map(() => false); }

function doMove(a, b) {
  busy = true;
  const srcBall = jarEls[a].lastElementChild;
  const r1 = srcBall.getBoundingClientRect();
  const srcTop = jarEls[a].getBoundingClientRect().top;
  const color = top(jars[a]);
  jars[b].push(jars[a].pop()); hid[b].push(false); hid[a].pop(); reveal(a); reveal(b);
  hist.push([a, b]); moves++; sel = -1;
  render(); updateHud(); keepBoard();
  const g0 = gen;
  const dst = jarEls[b].lastElementChild;
  const r2 = dst.getBoundingClientRect();
  const dstTop = jarEls[b].getBoundingClientRect().top;
  dst.style.visibility = 'hidden';
  const f = document.createElement('div');
  f.className = 'ball'; f.style.setProperty('--c', COLORS[color]);
  f.style.left = r1.left + 'px'; f.style.top = r1.top + 'px';
  $('fly').appendChild(f);
  const hy = Math.min(Math.min(srcTop, dstTop) - ballPx * 1.25 - r1.top, 0);
  const dx = r2.left - r1.left, dy = r2.top - r1.top;
  let ended = false;
  const finish = () => {
    if (ended) return; ended = true;
    f.remove();
    if (g0 !== gen) return;
    if (relayout) { relayout = false; render(); placeTut(); }
    else { dst.style.visibility = ''; dst.classList.add('land'); }
    sfx.drop();
    if (isDone(jars[b])) { jarEls[b].classList.add('pop'); sfx.done(); }
    busy = false; tutAdvance(); checkWin();
  };
  if (f.animate) {
    // one smooth arc (cubic Bezier: up, over, down) sampled into many frames; overall ease-in-out
    const cy = Math.min((8 * hy - dy) / 6, hy), N = 28, kf = [];
    for (let k = 0; k <= N; k++) {
      const t = k / N, u = 1 - t;
      const x = 3 * u * t * t * dx + t * t * t * dx;
      const y = 3 * u * u * t * cy + 3 * u * t * t * cy + t * t * t * dy;
      kf.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)` });
    }
    const dist = Math.hypot(dx, dy) + 2 * Math.abs(hy);
    const dur = Math.round(Math.max(380, Math.min(620, 250 + dist * 0.45)));
    const anim = f.animate(kf, { duration: dur, easing: 'cubic-bezier(.45,.05,.4,1)' });
    anim.onfinish = finish;
    setTimeout(finish, dur + 450); // safety net if the animation is interrupted
  } else finish();
}

$('undoBtn').onclick = () => {
  if (busy || won || cobra.attack || cobra.over || !hist.length || (tut.active && tut.step < TUT.length)) return;
  const [a, b] = hist.pop();
  jars[a].push(jars[b].pop()); hid[a].push(false); hid[b].pop();
  moves = Math.max(0, moves - 1); sel = -1;
  render(); updateHud(); keepBoard(); sfx.click();
};
$('restartBtn').onclick = () => { if (busy || won || cobra.attack || cobra.over) return; sfx.click(); startLevel(lvl, false); };

function checkWin() {
  if (!jars.every(j => !j.length || isDone(j))) return;
  won = true; hideTut(); cobraTimerStop();
  if (lvl === 0) save.tutorialDone = true;
  save.done[lvl] = 1;
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, lvl + 2));
  save.play = null;
  save.adWins = (save.adWins || 0) + 1;
  persist();
  const g0 = gen;
  winT = setTimeout(() => {
    if (g0 !== gen) return;
    document.body.classList.add('winbg');
    const kind = celebrate();
    winT = setTimeout(() => { if (g0 !== gen) return; showWin(); }, hook.quick ? 60 : kind.cardAt);
  }, 350);
}

function showWin() {
  $('winLevel').textContent = lvl + 1;
  const t = $('tick'); t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
  $('winInfo').textContent = `Solved in ${moves} moves`;
  const last = lvl === LEVELS.length - 1;
  $('nextBtn').textContent = last ? '🏆 All levels cleared!' : 'Next Level ›';
  $('win').classList.remove('hidden');
}
// next level: a bright band sweeps over the screen with the level number, and the new jars drop in
let lvT = 0;
function levelTransition(i) {
  startLevel(i, false);
  if (hook.quick) return;
  const t = $('lvTrans'), b = $('board'), g0 = gen;
  $('lvTransN').textContent = 'LEVEL ' + (i + 1); $('lvTransS').textContent = secOf(i).name;
  clearTimeout(lvT);
  t.classList.remove('hidden', 'go'); b.classList.remove('enter'); void t.offsetWidth; t.classList.add('go'); b.classList.add('enter');
  sfx.level(); busy = true;
  lvT = setTimeout(() => {
    t.classList.add('hidden'); t.classList.remove('go'); b.classList.remove('enter');
    if (g0 === gen) { busy = false; if (relayout) { relayout = false; render(); placeTut(); } }
  }, 1350);
}
$('nextBtn').onclick = () => {
  sfx.click(); $('win').classList.add('hidden');
  if (lvl === LEVELS.length - 1) { toast('More levels coming soon 😊'); show('levels'); } else levelTransition(lvl + 1);
  adMaybeInter();
};
$('againBtn').onclick = () => { sfx.click(); startLevel(lvl, false); adMaybeInter(); };
$('winHome').onclick = () => { sfx.click(); $('win').classList.add('hidden'); show('home'); adMaybeInter(); };

// ---------- new-thing intro cards ----------
const INTROS = {
  cobra: { title: 'Watch out — the Cobra! 🐍', text: 'A cobra sleeps above your jars. When its ⏰ timer runs out it wakes up hungry and breathes fire: every unfinished jar gets shuffled! Finished (green) jars are safe — so finish jars fast.' },
  giant: { title: 'The Sleeping Giant! 🔨', text: 'A huge giant snores above your jars. When the ⏰ alarm clock rings he wakes up angry and slams his hammer down: balls fly into the air and land in random jars! Green jars are safe. After his hit you get half the time — if that runs out too, time is up. Tap ? any time to see all the rules.' },
  match: { title: 'New rule: Match colors 🎯', text: 'From now on a ball can only go on top of the same color, or into an empty jar. Think before you move!' },
  mystery: { title: 'Mystery balls ❓', text: 'Balls marked ? are hidden. A ball shows its color when it reaches the top of its jar.' }
};
// the giant popup shows once a day: the first time a level starts on each calendar day
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const introOpen = () => !$('intro').classList.contains('hidden');
function maybeIntro() {
  if (tut.active) return;
  const k = (cobra.on && cobra.kind === 'cobra' && !save.seen.cobra) ? 'cobra' : (cobra.on && cobra.kind === 'giant' && save.giantDay !== today()) ? 'giant' : (STRICT && !save.seen.match) ? 'match' : (HIDE && !save.seen.mystery) ? 'mystery' : null;
  if (!k) return;
  $('introTitle').textContent = INTROS[k].title; $('introText').textContent = INTROS[k].text;
  const art = $('introArt'); art.innerHTML = '';
  if (k === 'cobra') { const c = $('cobra').cloneNode(true); c.removeAttribute('id'); c.className = 'cobra awake angry'; art.appendChild(c); }
  else if (k === 'giant') { const c = $('giant').cloneNode(true); c.removeAttribute('id'); c.className = 'giant awake angry raise'; art.appendChild(c); }
  else art.textContent = k === 'match' ? '🔴➜🔴' : '❓';
  $('intro').dataset.k = k;
  $('intro').classList.remove('hidden');
}
function closeIntro() {
  if (!introOpen()) return;
  const k = $('intro').dataset.k; if (k) { save.seen[k] = 1; if (k === 'giant') save.giantDay = today(); persist(); }
  $('intro').classList.add('hidden');
  if ($('game').classList.contains('active') && !won) maybeIntro(); // next new thing, if any
}
$('introOk').onclick = () => { sfx.click(); closeIntro(); };

// ---------- the cobra ----------
const cobra = { on: false, attack: false, over: false, left: 0, total: 0, last: 0, iv: 0, warned: -1, hits: 0 };
// full section time; after the giant's hit, 50% of it; when that runs out too, time is up (watch a video for another 50%, or go Home)
const halfMs = () => Math.round(secOf(lvl).secs * 0.5) * 1000;
function cobraSeconds() { return cobra.hits ? Math.round(secOf(lvl).secs * 0.5) : secOf(lvl).secs; }
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function cobraTimerReset() {
  clearInterval(cobra.iv);
  cobra.total = cobra.left = cobraSeconds() * 1000; cobra.warned = -1;
  $('cobraTime').textContent = fmt(cobra.left);
  $('cobraTimer').classList.remove('warn');
  $('cobra').classList.remove('stir'); $('giant').classList.remove('stir');
  if (!cobra.on) return;
  cobra.last = Date.now();
  cobra.iv = setInterval(cobraTick, 250);
}
function cobraTimerStop() { clearInterval(cobra.iv); }
function cobraTick() {
  const now = Date.now(), dt = Math.min(1000, now - cobra.last); cobra.last = now;
  const paused = !$('game').classList.contains('active') || won || cobra.attack || cobra.over || introOpen() || howOpen() || ads.showing || shopOpen() || cardOpen() || document.hidden || tut.active || hook.noCobra;
  if (paused) return;
  cobra.left -= dt;
  $('cobraTime').textContent = fmt(cobra.left);
  const s = Math.ceil(cobra.left / 1000);
  if (s <= 5 && s > 0) {
    $('cobraTimer').classList.add('warn'); cobraEl().classList.add('stir');
    if (s !== cobra.warned) { cobra.warned = s; sfx.tick(); }
  }
  if (cobra.left <= 0 && !busy) timeUp();
}
function timeUp() { if (cobra.hits) gameOver(false); else cobraAttack(); }
hook.cobraState = () => ({ hits: cobra.hits, left: cobra.left, total: cobra.total, over: cobra.over });
hook.wake = () => { if (cobra.on && !cobra.attack && !cobra.over && !won) { cobra.left = 0; timeUp(); } };
hook.timeUpNow = () => { if (cobra.on && !cobra.attack && !cobra.over && !won) { cobra.hits = 1; gameOver(true); } };
hook.setAdWins = n => { save.adWins = n; };

// ---------- time's up ----------
function gameOver(quiet) {
  cobra.over = true; clearInterval(cobra.iv); cobra.left = 0;
  $('cobraTime').textContent = fmt(0);
  if (sel >= 0) { markSel(sel, false); sel = -1; }
  $('cobraTimer').classList.remove('warn'); cobraEl().classList.remove('stir');
  keepBoard();
  const g0 = gen;
  if (!quiet) { $('cobraTimer').classList.add('ring'); sfx.alarm(); cobraEl().classList.add('rage'); }
  setTimeout(() => { if (g0 !== gen || !cobra.over) return; $('cobraTimer').classList.remove('ring'); showOver(); }, quiet ? 0 : 1300);
}
// "+1:30 mins", "+2 mins", "+45 sec" for the watch-ad button
function timeWords(ms) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return s + ' sec';
  const m = Math.floor(s / 60), r = s % 60;
  if (!r) return m + (m === 1 ? ' min' : ' mins');
  return m + ':' + String(r).padStart(2, '0') + ' mins';
}
function showOver() {
  const b = $('watchBtn'); b.disabled = false; b.classList.add('shine');
  b.textContent = (save.noAds ? '▶ Continue +' : '▶ Watch AD to get more +') + timeWords(halfMs());
  $('overText').textContent = save.noAds ? 'Do you want to continue the game?' : 'Do you want to continue the game by watching an ad?';
  const art = $('overArt'); art.innerHTML = '';
  const c = $('giant').cloneNode(true); c.removeAttribute('id'); c.className = 'giant awake angry raise'; art.appendChild(c);
  $('over').classList.remove('hidden');
}
function continueGame(free) {
  $('over').classList.add('hidden'); cobra.over = false;
  cobraEl().classList.remove('rage');
  cobra.hits = 1; cobraTimerReset(); keepBoard();
  toast((free === 'na' ? 'Keep going! ' : free ? 'No video right now — here is your time free! ' : 'Keep going! ') + '⏰ ' + fmt(cobra.left), free ? 1600 : 1000);
}
$('watchBtn').onclick = async () => {
  if (ads.asking || !cobra.over) return;
  sfx.click();
  if (save.noAds) { continueGame('na'); return; } // Remove Ads = no ad of any kind
  ads.asking = true;
  const b = $('watchBtn'), g0 = gen; b.disabled = true; b.classList.remove('shine'); b.textContent = 'Loading video…';
  const r = await adReward();
  ads.asking = false;
  if (g0 !== gen || !cobra.over) return;
  if (r === 'cancel') { showOver(); toast('Watch the whole video to get more time', 1500); return; }
  continueGame(r === 'none');
};
$('overHome').onclick = () => { if (ads.asking) return; sfx.click(); save.play = null; persist(); show('home'); };

const cobraEl = () => $(cobra.kind === 'giant' ? 'giant' : 'cobra');
function cobraReset() {
  cobra.attack = false; cobra.over = false; cobra.hits = 0; clearInterval(cobra.iv);
  $('over').classList.add('hidden');
  ['cobra', 'giant'].forEach(id => $(id).classList.remove('awake', 'angry', 'fire', 'stir', 'raise', 'swing', 'rage'));
  $('cobraTimer').classList.remove('ring'); $('board').classList.remove('wob');
  { const sv = $('giant').querySelector('svg'); sv.getAnimations && sv.getAnimations().forEach(x => x.cancel()); }
  $('game').classList.remove('quake');
  $('burn').innerHTML = '';
  document.querySelectorAll('.bighammer').forEach(h => h.remove());
}
function cobraAttack() {
  cobra.attack = true;
  if (sel >= 0) { markSel(sel, false); sel = -1; }
  const g0 = gen, c = cobraEl(), at = (ms, fn) => setTimeout(() => { if (g0 === gen && cobra.attack) fn(); }, ms);
  $('cobraTimer').classList.remove('warn'); c.classList.remove('stir');
  // back to sleep once every ball has landed
  const sleepAgain = () => {
    at(250, () => { c.classList.remove('angry', 'raise', 'swing', 'rage'); const d = $('burn').querySelector('.gdim'); if (d) d.classList.add('out'); });
    at(750, () => {
      c.classList.remove('awake'); sfx.snore();
      $('burn').innerHTML = ''; $('game').classList.remove('quake');
      document.querySelectorAll('.bighammer').forEach(h => h.remove());
      cobra.attack = false;
      cobra.hits = 1;
      cobraTimerReset();
      if (relayout) { relayout = false; render(); placeTut(); }
      keepBoard();
      toast('Shuffled! Half time now: ⏰ ' + fmt(cobra.left), 1000);
      checkWin();
    });
  };
  if (cobra.kind === 'giant') {
    const burn = $('burn'), W = innerWidth, H = innerHeight, tm = $('cobraTimer');
    // 1. the alarm clock rings and dances
    tm.classList.add('ring'); sfx.alarm();
    // 2. still lying, he gets angry: turns red, cheeks puff and shiver
    at(250, () => c.classList.add('rage'));
    // 3. he jumps up, huge
    at(1450, () => {
      tm.classList.remove('ring');
      const dim = document.createElement('i'); dim.className = 'gdim'; burn.appendChild(dim);
      const base = c.getBoundingClientRect();
      c.style.setProperty('--gs', Math.max(2, Math.min(3.4, (W * 1.15) / Math.max(1, base.width), (H * 0.34) / Math.max(1, base.height))).toFixed(2));
      c.classList.remove('rage'); c.classList.add('awake', 'angry'); sfx.roar(); sfx.snort();
    });
    // 4. one smooth swing: lifts the hammer over his head and slams it straight down on the middle of the screen
    at(2050, () => {
      c.classList.add('swing');
      const gr = c.getBoundingClientRect();
      const px = gr.left + gr.width * 130 / 200, py = gr.top + gr.height * 50 / 110; // his right shoulder
      const jb = jarsBox(), tx = jb.x, ty = jb.y;                                   // the head lands in the middle of all the jars
      const hl = Math.min(W * 0.36, H * 0.21), ht = hl * 0.55;
      const vx = tx - px, vy = ty - hl / 2 - py, L = Math.hypot(vx, vy);
      const th = Math.atan2(vy, vx) * 180 / Math.PI;                                 // arm + handle angle at impact
      const A = th - 360, hr = ((((-th) % 180) + 270) % 180) - 90;                   // head kept upright at impact
      const hm = document.createElement('div'); hm.className = 'bighammer';
      hm.style.left = px + 'px'; hm.style.top = py + 'px';
      [['--L', L], ['--al', L * 0.3], ['--at', Math.max(22, W * 0.07)], ['--hl', hl], ['--ht', ht]].forEach(([k, v]) => hm.style.setProperty(k, v + 'px'));
      hm.style.setProperty('--hr', hr + 'deg');
      hm.innerHTML = '<i class="arm"></i><i class="handle"></i><i class="hhead"><b></b></i><i class="fist"></i>';
      $('cobraBar').appendChild(hm);
      const rot = d => `rotate(${d.toFixed(1)}deg)`;
      sfx.swoosh();
      const body = c.querySelector('svg');
      if (body.animate) body.animate([
        { transform: 'none' },
        { transform: 'translateY(-4%) rotate(-8deg) scale(1.03,.97)', offset: 0.56, easing: 'cubic-bezier(.75,0,1,.55)' },
        { transform: 'translateY(5%) rotate(10deg) scale(1.06,.92)' }
      ], { duration: 780, fill: 'forwards' });
      const ghosts = [1, 2, 3].map(k => {
        const gh = hm.cloneNode(true); gh.classList.add('ghost'); $('cobraBar').insertBefore(gh, hm);
        if (gh.animate) gh.animate([
          { transform: rot(A + 105), opacity: 0 },
          { transform: rot(A + 105), opacity: 0, offset: 0.56, easing: 'cubic-bezier(.75,0,1,.55)' },
          { transform: rot(A), opacity: 0.45 - k * 0.12 }
        ], { duration: 780, delay: k * 28, fill: 'both' });
        return gh;
      });
      const sw = hm.animate ? hm.animate([
        { transform: rot(A + 25), opacity: 0, easing: 'cubic-bezier(.2,.75,.35,1)' },
        { transform: rot(A + 105), opacity: 1, offset: 0.56, easing: 'cubic-bezier(.75,0,1,.55)' },
        { transform: rot(A), opacity: 1 }
      ], { duration: 780, fill: 'forwards' }) : null;
      at(470, () => sfx.whoosh());
      let hit = false;
      const impact = () => {
        if (hit || g0 !== gen || !cobra.attack) return; hit = true;
        sfx.bonk();
        ghosts.forEach(x => x.remove());
        if (body.animate) at(120, () => { const back = body.animate([{ transform: 'translateY(5%) rotate(10deg) scale(1.06,.92)' }, { transform: 'translateY(-2%) rotate(-3deg)', offset: 0.45 }, { transform: 'none' }], { duration: 650, easing: 'ease-out' }); back.onfinish = () => body.getAnimations().forEach(x => x.cancel()); });
        const bm = document.createElement('div'); bm.className = 'boom'; bm.textContent = 'BOOM!';
        bm.style.left = Math.min(W - 80, Math.max(80, tx)) + 'px'; bm.style.top = (ty + hl * 0.45) + 'px'; burn.appendChild(bm);
        for (let k = 0; k < 12; k++) {
          const sp = document.createElement('i'); sp.className = 'spark'; sp.style.left = tx + 'px'; sp.style.top = ty + 'px';
          sp.style.setProperty('--a', (k * 30 + Math.random() * 14 - 7 - 180) * (k % 2 ? 1 : 1) + 'deg'); sp.style.setProperty('--d', (60 + Math.random() * 70) + 'px');
          burn.appendChild(sp);
        }
        const bd = $('board'); bd.classList.remove('wob'); void bd.offsetWidth; bd.classList.add('wob'); at(700, () => bd.classList.remove('wob'));
        const gm = $('game'); gm.classList.remove('quake'); void gm.offsetWidth; gm.classList.add('quake');
        const fl = document.createElement('i'); fl.className = 'gflash'; burn.appendChild(fl);
        const cr = document.createElement('div'); cr.className = 'crack'; cr.style.left = tx + 'px'; cr.style.top = ty + 'px';
        cr.innerHTML = '<svg viewBox="-100 -60 200 120"><path d="M0 0 L-22 -8 L-40 -4 L-62 -18 L-90 -14 M0 0 L18 -12 L34 -8 L52 -26 L80 -30 M0 0 L-14 14 L-30 20 L-44 40 L-70 46 M0 0 L20 10 L40 24 L58 22 L88 40 M0 0 L4 22 L-2 40 L6 56 M-40 -4 L-46 10 M34 -8 L38 6"/></svg>';
        burn.appendChild(cr);
        const sh = document.createElement('i'); sh.className = 'shock'; sh.style.left = tx + 'px'; sh.style.top = ty + 'px'; burn.appendChild(sh);
        for (let k = 0; k < 16; k++) {
          const d = document.createElement('i'); d.className = 'dust'; const side = k % 2 ? 1 : -1;
          d.style.left = (tx + side * Math.random() * ht * 0.6) + 'px'; d.style.top = ty + 'px';
          d.style.setProperty('--dx', side * (30 + Math.random() * 90) + 'px'); d.style.setProperty('--dy', (-15 - Math.random() * 55) + 'px');
          burn.appendChild(d);
        }
        if (hm.animate) {
          hm.animate([{ transform: rot(A) }, { transform: rot(A + 7), offset: 0.4 }, { transform: rot(A) }], { duration: 240, easing: 'ease-out', fill: 'forwards' });
          at(360, () => hm.animate([{ transform: rot(A), opacity: 1 }, { transform: rot(A + 70), opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' }));
        }
        at(800, () => hm.remove());
        blast(tx, ty, sleepAgain);
      };
      if (sw) sw.onfinish = impact;
      at(1200, () => ghosts.forEach(x => x.remove()));
      setTimeout(impact, 950);
    });
    return;
  }
  c.classList.add('awake'); sfx.hiss();
  at(350, () => c.classList.add('angry'));
  at(1300, () => { c.classList.add('fire'); sfx.flame(); breatheFire(); });
  at(1900, () => {
    const cr = c.getBoundingClientRect();
    blast(cr.left + cr.width / 2, cr.top + cr.height * 0.42, sleepAgain);
  });
  at(2700, () => { c.classList.remove('fire'); smoke(); });
}
// centre of the jars on screen
function boardBox() {
  const rs = jarEls.map(el => el.getBoundingClientRect());
  if (!rs.length) return { x: innerWidth / 2, y: innerHeight / 2 };
  const l = Math.min(...rs.map(r => r.left)), r = Math.max(...rs.map(r => r.right));
  const t = Math.min(...rs.map(r => r.top)), b = Math.max(...rs.map(r => r.bottom));
  return { x: (l + r) / 2, y: (t + b) / 2 };
}
// Real shuffle on screen: every ball of an unfinished jar is thrown into the air and falls into its new jar.
// (ox, oy) is where the blast comes from: balls nearest to it fly first.
// centre of all jars on screen (between the rows, across the middle)
function jarsBox() {
  const r = [...document.querySelectorAll('#board .jar')].map(j => j.getBoundingClientRect());
  if (!r.length) return { x: innerWidth / 2, y: innerHeight / 2 };
  const l = Math.min(...r.map(a => a.left)), rt = Math.max(...r.map(a => a.right)), t = Math.min(...r.map(a => a.top)), b = Math.max(...r.map(a => a.bottom));
  return { x: (l + rt) / 2, y: (t + b) / 2 };
}
hook.jarsBox = jarsBox;
function blast(ox, oy, done) {
  const g0 = gen, burn = $('burn');
  const before = jarEls.map((el, k) => [...el.querySelectorAll('.ball')].map((b, bi) => ({ c: jars[k][bi], r: b.getBoundingClientRect() })));
  const idx = flameShuffle();
  if (!idx) { done(); return; }
  render(); updateHud(); keepBoard();
  const slots = {};
  idx.forEach(k => [...jarEls[k].querySelectorAll('.ball')].forEach((b, bi) => {
    b.classList.add('ghost'); (slots[jars[k][bi]] = slots[jars[k][bi]] || []).push(b);
  }));
  Object.values(slots).forEach(shuffled);
  const flights = [];
  idx.forEach(k => before[k].forEach(o => { const t = slots[o.c] && slots[o.c].pop(); if (t) flights.push({ o, t }); }));
  const far = Math.max(1, ...flights.map(f => Math.hypot(f.o.r.left - ox, f.o.r.top - oy)));
  let left = flights.length, ended = false, lastDrop = 0, maxEnd = 0;
  const end = () => {
    if (ended) return; ended = true;
    burn.querySelectorAll('.ball').forEach(b => b.remove());
    if (g0 !== gen) return;
    jarEls.forEach(el => el.querySelectorAll('.ghost').forEach(b => b.classList.remove('ghost')));
    done();
  };
  if (!left) { end(); return; }
  sfx.whoosh();
  flights.forEach(({ o, t }) => {
    const r2 = t.getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'ball'; f.style.setProperty('--c', COLORS[o.c]);
    f.style.left = o.r.left + 'px'; f.style.top = o.r.top + 'px';
    burn.appendChild(f);
    const dx = r2.left - o.r.left, dy = r2.top - o.r.top;
    const ax = dx * 0.45 + (Math.random() - 0.5) * innerWidth * 0.35;
    const ay = innerHeight * (0.1 + Math.random() * 0.22) - o.r.top;
    const delay = Math.round(Math.hypot(o.r.left - ox, o.r.top - oy) / far * 320 + rnd(140));
    const dur = 1150 + rnd(400);
    maxEnd = Math.max(maxEnd, delay + dur);
    const land = () => {
      if (!f.isConnected) return; f.remove();
      if (g0 !== gen) return;
      t.classList.remove('ghost'); t.classList.add('land');
      const now = Date.now(); if (now - lastDrop > 70) { lastDrop = now; sfx.drop(); }
      if (--left === 0) end();
    };
    if (!f.animate) { land(); return; }
    const an = f.animate([
      { transform: 'translate(0,0) scale(1)', easing: 'cubic-bezier(.15,.8,.35,1)' },
      { transform: `translate(${ax.toFixed(1)}px,${ay.toFixed(1)}px) scale(1.18)`, offset: 0.42, easing: 'cubic-bezier(.55,0,.9,.5)' },
      { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(1)`, offset: 0.88, easing: 'ease-out' },
      { transform: `translate(${dx.toFixed(1)}px,${(dy - ballPx * 0.22).toFixed(1)}px)`, offset: 0.94, easing: 'ease-in' },
      { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)` }
    ], { duration: dur, delay, fill: 'both' });
    an.onfinish = land;
  });
  setTimeout(end, maxEnd + 700); // safety net if the browser pauses animations
}
// flame jet from the cobra's mouth sweeping over the jars, jars catch fire top row first
function breatheFire() {
  const burn = $('burn'); burn.innerHTML = '';
  const cr = cobraEl().getBoundingClientRect();
  const mx = cr.left + cr.width / 2, my = cr.top + cr.height * 0.42;
  const rects = jarEls.map(el => el.getBoundingClientRect());
  if (!rects.length) return;
  const bottom = Math.max(...rects.map(r => r.bottom));
  const jet = document.createElement('div'); jet.className = 'jet';
  jet.style.left = mx + 'px'; jet.style.top = my + 'px'; jet.style.height = (bottom - my) + 'px';
  burn.appendChild(jet);
  const minTop = Math.min(...rects.map(r => r.top)), span = Math.max(1, bottom - minTop);
  rects.forEach((r, k) => {
    const fl = document.createElement('div'); fl.className = 'fl';
    fl.style.left = (r.left - r.width * 0.2) + 'px'; fl.style.top = (r.top - r.height * 0.25) + 'px';
    fl.style.width = r.width * 1.4 + 'px'; fl.style.height = r.height * 1.3 + 'px';
    const rowDelay = (r.top - minTop) / span * 420, colDelay = Math.abs(r.left + r.width / 2 - mx) / innerWidth * 300;
    fl.style.animationDelay = Math.round(rowDelay + colDelay) + 'ms, 0ms';
    if (isDone(jars[k])) fl.classList.add('safe');
    burn.appendChild(fl);
  });
}
function smoke() {
  const burn = $('burn');
  burn.querySelectorAll('.jet,.fl').forEach(e => e.classList.add('out'));
  jarEls.forEach(el => {
    const r = el.getBoundingClientRect();
    for (let k = 0; k < 3; k++) {
      const s = document.createElement('i'); s.className = 'smoke';
      s.style.left = (r.left + r.width * (0.2 + 0.3 * k)) + 'px'; s.style.top = (r.top + r.height * 0.3) + 'px';
      s.style.animationDelay = (k * 90) + 'ms';
      burn.appendChild(s);
    }
  });
}
// Shuffle every unfinished jar. Built by walking backwards from a solved board using only
// moves that can be undone by a legal forward move, so the result is always solvable.
function flameShuffle() {
  const idx = jars.map((j, k) => k).filter(k => !isDone(jars[k]));
  // one entry per full jar's worth of balls (a color can fill more than one jar)
  const cnt = {}; idx.forEach(k => jars[k].forEach(c => { cnt[c] = (cnt[c] || 0) + 1; }));
  const colors = shuffled(Object.keys(cnt).flatMap(c => Array(Math.round(cnt[c] / CAP)).fill(+c)));
  if (!colors.length) return false;
  const h = s => { let m = 0; for (const j of s) { let k = 1; while (k < j.length && j[k] === j[0]) k++; m += j.length - k; } return m; };
  let best = null, bh = -1;
  for (let attempt = 0; attempt < 6; attempt++) {
    const s = idx.map((x, k) => k < colors.length ? Array(CAP).fill(colors[k]) : []);
    shuffled(s);
    const n = s.length, steps = 80 * colors.length * CAP;
    for (let t = 0; t < steps; t++) {
      const x = rnd(n), y = rnd(n);
      if (x === y || !s[x].length || s[y].length >= CAP) continue;
      const rest = s[x].length - 1;
      if (STRICT && rest && s[x][rest - 1] !== s[x][rest]) continue;
      s[y].push(s[x].pop());
    }
    if (s.every(j => !j.length || isDone(j))) continue;
    const hh = h(s); if (hh > bh) { bh = hh; best = s; }
  }
  if (!best) return false;
  idx.forEach((jk, k) => { jars[jk] = best[k]; hid[jk] = best[k].map(() => false); });
  hist = [];
  return idx;
}

// ---------- celebrations (a different one each level) ----------
const KINDS = ['ribbons', 'congrats', 'fireworks', 'balloons', 'trophy', 'dance', 'sweets'];
let lastKind = -1, celebGen = 0;
function endCelebration() {
  celebGen++;
  const c = $('celebrate'); [...c.children].forEach(e => { if (e.id !== 'confetti') e.remove(); });
  const cv = $('confetti'); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  document.body.classList.remove('winbg');
  document.querySelectorAll('.jar.dance').forEach(j => j.classList.remove('dance'));
}
function celebrate() {
  endCelebration(); document.body.classList.add('winbg');
  let k; do { k = rnd(KINDS.length); } while (k === lastKind);
  if (hook.kind) k = KINDS.indexOf(hook.kind);
  lastKind = k;
  const kind = KINDS[k], n = lvl + 1, layer = $('celebrate');
  const add = (html, cls) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; layer.appendChild(d); return d; };
  sfx.win(k);
  let cardAt = 1500;
  if (kind === 'ribbons') { canvasFx('ribbons'); add(`<b>Level ${n}</b> done!`, 'cel-tag'); }
  if (kind === 'fireworks') { canvasFx('fireworks'); sfx.pops(); cardAt = 1900; }
  if (kind === 'congrats') {
    const word = 'Congratulations!'.split('').map((ch, i) => `<i style="animation-delay:${i * 45}ms">${ch}</i>`).join('');
    add(`<div class="cg-word">${word}</div><div class="cg-sub">You finished <b>Level ${n}</b></div>`, 'cel-congrats');
    canvasFx('sparkle'); cardAt = 1900;
  }
  if (kind === 'cake') {
    add(`<div class="baker">${BAKER}<b class="ho">Ho ho ho!</b></div><div class="cake-tag">Happy Level ${n}! 🎂</div>`, 'cel-cake');
    cardAt = 2500;
  }
  if (kind === 'balloons') {
    let h = '';
    for (let i = 0; i < 12; i++) h += `<i style="--c:${COLORS[i % COLORS.length]};left:${4 + i * 8 + rnd(4)}%;animation-delay:${rnd(500)}ms;animation-duration:${2400 + rnd(900)}ms">${i === 5 ? n : ''}</i>`;
    add(h, 'cel-balloons'); sfx.pops(); cardAt = 1800;
  }
  if (kind === 'trophy') { add(`<div class="rays"></div>${TROPHY}<div class="tr-tag">Level ${n} Champion!</div>`, 'cel-trophy'); cardAt = 1800; }
  if (kind === 'dance') {
    add(`<i class="spot s1"></i><i class="spot s2"></i><div class="party-tag">Party time! 🎉</div>`, 'cel-dance');
    jarEls.forEach((el, i) => { el.style.setProperty('--d', (i * 80) + 'ms'); el.classList.add('dance'); });
    cardAt = 1900;
  }
  if (kind === 'sweets') {
    const em = ['🍬', '⭐', '🍭', '🎉', '💖', '🍩', '✨'];
    let h = ''; for (let i = 0; i < 26; i++) h += `<i style="left:${rnd(96)}%;animation-delay:${rnd(900)}ms;animation-duration:${1300 + rnd(900)}ms;font-size:${22 + rnd(18)}px">${em[rnd(em.length)]}</i>`;
    add(h + `<div class="cel-tag"><b>Sweet!</b> Level ${n}</div>`, 'cel-sweets');
  }
  return { kind, cardAt };
}
hook.kinds = KINDS;
hook.today = today;
hook.forgetGiantDay = () => { save.giantDay = '2000-01-01'; };
hook.saved = () => JSON.parse(JSON.stringify(save));
hook.forceSave = o => { save = clean(o); persist(); syncHints(); };

const BAKER = '<svg viewBox="0 0 150 170" class="baker-svg"><g class="bk-leg l"><rect x="52" y="128" width="16" height="34" rx="6" fill="#b3141f"/><ellipse cx="58" cy="164" rx="12" ry="6" fill="#222"/></g><g class="bk-leg r"><rect x="80" y="128" width="16" height="34" rx="6" fill="#b3141f"/><ellipse cx="90" cy="164" rx="12" ry="6" fill="#222"/></g><ellipse cx="74" cy="104" rx="40" ry="38" fill="#d81e2a"/><rect x="36" y="112" width="76" height="10" fill="#2a1a10"/><rect x="68" y="110" width="12" height="14" rx="2" fill="#ffd23f"/><path d="M40 82 Q74 70 108 82 L106 92 Q74 82 42 92 Z" fill="#fff"/><circle cx="74" cy="52" r="24" fill="#ffd7b5"/><path d="M48 54 Q50 92 74 96 Q98 92 100 54 Q92 70 74 70 Q56 70 48 54 Z" fill="#fff"/><path d="M62 66 Q74 60 86 66 Q80 72 74 70 Q68 72 62 66 Z" fill="#f2f2f2"/><circle cx="66" cy="48" r="2.6" fill="#222"/><circle cx="82" cy="48" r="2.6" fill="#222"/><circle cx="74" cy="56" r="4" fill="#f29a8a"/><path d="M50 40 Q56 10 92 14 Q110 18 118 34 L104 38 Q96 28 74 30 Q58 30 52 42 Z" fill="#d81e2a"/><rect x="46" y="34" width="56" height="10" rx="5" fill="#fff"/><circle cx="120" cy="36" r="7" fill="#fff"/><g class="bk-cake"><rect x="38" y="70" width="72" height="12" rx="3" fill="#c9c9d6"/><rect x="44" y="40" width="60" height="30" rx="6" fill="#ff9ec2"/><path d="M44 50 Q52 58 60 50 Q68 58 76 50 Q84 58 92 50 Q100 58 104 50 V46 H44 Z" fill="#fff"/><rect x="58" y="24" width="4" height="16" fill="#4d8bff"/><rect x="72" y="22" width="4" height="18" fill="#ffd23f"/><rect x="86" y="24" width="4" height="16" fill="#3ddc84"/><g class="flames"><ellipse cx="60" cy="20" rx="3" ry="5" fill="#ffb627"/><ellipse cx="74" cy="18" rx="3" ry="5" fill="#ffb627"/><ellipse cx="88" cy="20" rx="3" ry="5" fill="#ffb627"/></g><circle cx="52" cy="60" r="3" fill="#ff4d6d"/><circle cx="96" cy="60" r="3" fill="#ff4d6d"/><circle cx="74" cy="62" r="3" fill="#b26bff"/></g><g class="bk-arm"><circle cx="40" cy="78" r="9" fill="#fff"/><circle cx="108" cy="78" r="9" fill="#fff"/></g></svg>';
const TROPHY = '<svg viewBox="0 0 120 140" class="trophy-svg"><path d="M30 14 H90 V44 Q90 80 60 86 Q30 80 30 44 Z" fill="#ffc83d"/><path d="M30 22 H14 Q12 50 34 58 M90 22 H106 Q108 50 86 58" fill="none" stroke="#ffc83d" stroke-width="7"/><path d="M40 20 V44 Q40 66 52 74" fill="none" stroke="#fff3b0" stroke-width="5" stroke-linecap="round" opacity=".8"/><rect x="52" y="84" width="16" height="22" fill="#e0a522"/><rect x="34" y="104" width="52" height="12" rx="3" fill="#ffc83d"/><rect x="28" y="116" width="64" height="16" rx="4" fill="#7a4a1a"/><path d="M60 30 L64 40 L75 40 L66 47 L70 58 L60 51 L50 58 L54 47 L45 40 L56 40 Z" fill="#fff"/></svg>';

let confRAF = 0;
function canvasFx(type) {
  const cv = $('confetti'), c = cv.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = innerWidth, H = innerHeight, g0 = celebGen;
  cv.width = W * dpr; cv.height = H * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const R = (a, b) => a + Math.random() * (b - a), col = k => COLORS[k % COLORS.length];
  const P = [], RB = [], RK = [];
  if (type === 'ribbons') {
    for (let k = 0; k < 160; k++) { const left = k % 2 === 0; P.push({ x: left ? -10 : W + 10, y: H * 0.8, vx: (left ? 1 : -1) * R(3, 11), vy: -R(10, 19), w: R(6, 11), h: R(9, 16), r: R(0, 6), vr: R(-0.3, 0.3), col: col(k) }); }
    for (let k = 0; k < 80; k++) P.push({ x: R(0, W), y: R(-H * 0.7, -20), vx: R(-1, 1), vy: R(2, 4), w: R(6, 10), h: R(9, 14), r: R(0, 6), vr: R(-0.3, 0.3), col: col(k + 3) });
    for (let k = 0; k < 16; k++) RB.push({ x: R(0, W), y: R(-400, -40), vy: R(3, 5), amp: R(8, 18), ph: R(0, 6), len: R(60, 120), col: col(k) });
  }
  if (type === 'sparkle') for (let k = 0; k < 90; k++) P.push({ x: W / 2, y: H * 0.38, vx: R(-7, 7), vy: R(-9, 4), w: R(4, 8), h: R(4, 8), r: 0, vr: 0.2, col: col(k), star: 1 });
  if (type === 'fireworks') for (let k = 0; k < 7; k++) RK.push({ x: R(W * 0.15, W * 0.85), y: H + 10, ty: R(H * 0.15, H * 0.45), vy: -R(9, 13), t: k * 260, col: col(k), boom: false });
  const t0 = performance.now();
  cancelAnimationFrame(confRAF);
  (function frame(now) {
    const el = now - t0;
    c.clearRect(0, 0, W, H);
    if (el > 4200 || g0 !== celebGen) return;
    c.globalAlpha = el > 3200 ? Math.max(0, 1 - (el - 3200) / 1000) : 1;
    for (const r of RB) {
      r.y += r.vy; c.beginPath();
      for (let s = 0; s <= r.len; s += 4) { const yy = r.y - s, xx = r.x + Math.sin(yy / 16 + r.ph + el / 300) * r.amp; s ? c.lineTo(xx, yy) : c.moveTo(xx, yy); }
      c.strokeStyle = r.col; c.lineWidth = 5; c.lineCap = 'round'; c.stroke();
    }
    for (const k of RK) {
      if (el < k.t) continue;
      if (!k.boom) {
        k.y += k.vy; c.fillStyle = '#fff'; c.beginPath(); c.arc(k.x, k.y, 3, 0, 7); c.fill();
        if (k.y <= k.ty) { k.boom = true; for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, s = R(2.5, 5.5); P.push({ x: k.x, y: k.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, w: 4, h: 4, r: 0, vr: 0, col: k.col, spark: 1, life: 1 }); } }
      }
    }
    for (const p of P) {
      if (p.spark) { p.vy += 0.07; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.life -= 0.012; if (p.life <= 0) continue; c.globalAlpha = Math.max(0, p.life); c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, 2.4, 0, 7); c.fill(); c.globalAlpha = 1; continue; }
      p.vy = Math.min(p.vy + 0.32, 4.2); p.vx *= 0.985;
      p.x += p.vx + Math.sin(el / 200 + p.r) * 0.6; p.y += p.vy; p.r += p.vr;
      c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col;
      if (p.star) { c.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? p.w * 0.45 : p.w, a = i * Math.PI / 5; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.fill(); }
      else c.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 1);
      c.restore();
    }
    confRAF = requestAnimationFrame(frame);
  })(t0);
}

// ---------- tutorial (level 1) ----------
const TUT = [
  { jar: 0, text: 'Tap this jar to pick up its top ball' },
  { jar: 2, text: 'Now tap the empty jar to drop it in' },
  { jar: 0, text: 'Nice! Pick up the next blue ball' },
  { jar: 2, text: 'Drop it here too — balls can go in any jar with space' },
  { jar: 1, text: 'Now pick up a red ball here' },
  { jar: 0, text: 'Red goes on red — tap here' },
  { jar: 1, text: 'One more red ball' },
  { jar: 0, text: 'Drop it on red to fill the jar' }
];
const tut = { active: false, step: 0 };
function setupTutorial() {
  tut.active = lvl === 0 && !save.tutorialDone; tut.step = 0;
  $('tutorial').classList.toggle('hidden', !tut.active);
  if (tut.active) { placeTut(); requestAnimationFrame(placeTut); }
}
function placeTut() {
  if (!tut.active) return;
  const ring = $('tutRing');
  if (tut.step < TUT.length) {
    const r = jarEls[TUT[tut.step].jar].getBoundingClientRect();
    ring.style.display = '';
    ring.style.left = (r.left + r.width / 2) + 'px';
    ring.style.top = (r.top + r.height * 0.55) + 'px';
    $('tutText').textContent = TUT[tut.step].text;
  } else {
    ring.style.display = 'none';
    $('tutText').textContent = 'Great! Now put all the blue balls together yourself 💪';
  }
}
function tutAdvance() { if (!tut.active) return; tut.step++; placeTut(); }
function hideTut() { tut.active = false; $('tutorial').classList.add('hidden'); }
$('skipTut').onclick = () => { sfx.click(); hideTut(); save.tutorialDone = true; persist(); };

// ---------- privacy (in-app page, no navigation) ----------
$('privBtn').onclick = () => { sfx.click(); $('priv').classList.remove('hidden'); };
document.querySelectorAll('[data-priv]').forEach(e => { e.onclick = () => { sfx.click(); $('priv').classList.remove('hidden'); $('priv').scrollTop = 0; }; });
$('privClose').onclick = () => { sfx.click(); $('priv').classList.add('hidden'); };

// ---------- app in background: save, and release the audio device ----------
function onHide() { keepTimer(); persist(); if (cloud.auth && save.me && syncSig() !== cloud.pushed) cloudSync(false, true); if (ac && ac.state === 'running') { try { const p = ac.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {} } }
document.addEventListener('visibilitychange', () => { if (document.hidden) onHide(); });
window.addEventListener('pagehide', onHide);

// ---------- misc ----------
function relayoutNow() {
  if (!$('game').classList.contains('active')) return;
  if (busy || cobra.attack) { relayout = true; return; }
  render(); placeTut();
}
window.addEventListener('resize', relayoutNow);
document.addEventListener('contextmenu', e => e.preventDefault());

// Android back button (Capacitor App plugin)
const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
if (App) App.addListener('pause', onHide);
if (App) App.addListener('resume', () => { if (ads.showing) setTimeout(() => adFull(false), 600); if (AdMob && !ads.ready) adsInit(); if (cloud.auth) cloudSync(true).then(() => { if (!shop.buying) restorePurchases(false); }); else if (!shop.buying) restorePurchases(false); });
if (App) App.addListener('backButton', () => {
  if (isOpen('upd')) { if (!upd || !upd.starting) updLater(); return; }
  if (isOpen('priv') && isOpen('signin')) { $('priv').classList.add('hidden'); return; }
  if (isOpen('signin')) { if (!cloud.signing) closeCards(); return; }
  if (isOpen('acct')) { if (!cloud.signing) { if (isOpen('acctDelBox')) $('acctDelBox').classList.add('hidden'); else $('acct').classList.add('hidden'); } return; }
  if (shopOpen()) { if (!shop.buying && !ads.asking) closeShop(); return; }
  if (!$('priv').classList.contains('hidden')) { $('priv').classList.add('hidden'); return; }
  if (!$('how').classList.contains('hidden')) { $('how').classList.add('hidden'); return; }
  if (introOpen()) { closeIntro(); return; }
  if (!$('over').classList.contains('hidden')) { if (!ads.asking) show('home'); return; } // the popup comes back when they press Play
  if (!$('win').classList.contains('hidden')) { $('win').classList.add('hidden'); show('home'); return; }
  if (!$('home').classList.contains('active')) { hideTut(); show('home'); return; }
  App.exitApp();
});

syncSound(); refreshHome(); syncAcct(); adsInit(); boot();
})();
