// Fake Capacitor Android bridge for browser tests (never shipped).
// Mimics what Capacitor injects: window.Capacitor.Plugins.Preferences / .App with promise methods.
// URL flags: getfail=1 (get rejects), getthrow=1, setfail=1 (set rejects), setthrow=1, delay=<ms> (get latency)
(function () {
  const q = new URLSearchParams(location.search);
  const NK = '__mock_native';
  const realSet = Storage.prototype.setItem, realGet = Storage.prototype.getItem;
  const read = () => { try { return JSON.parse(realGet.call(localStorage, NK)) || {}; } catch (e) { return {}; } };
  const write = o => realSet.call(localStorage, NK, JSON.stringify(o));
  const M = window.__mock = { gets: 0, sets: 0, exited: 0, listeners: {}, read };
  const delay = +q.get('delay') || 5;
  window.Capacitor = { Plugins: {
    Preferences: {
      get(o) {
        M.gets++;
        if (q.get('getthrow')) throw new Error('mock get throw');
        if (q.get('getfail')) return Promise.reject(new Error('mock get fail'));
        const v = read()[o.key];
        return new Promise(r => setTimeout(() => r({ value: v === undefined ? null : v }), delay));
      },
      set(o) {
        M.sets++;
        if (q.get('setthrow')) throw new Error('mock set throw');
        if (q.get('setfail')) return Promise.reject(new Error('mock set fail'));
        const d = read(); d[o.key] = o.value; write(d);
        return Promise.resolve();
      }
    },
    App: {
      addListener(ev, cb) { (M.listeners[ev] = M.listeners[ev] || []).push(cb); return Promise.resolve({ remove() {} }); },
      exitApp() { M.exited++; }
    },
    // Fake Google AdMob (same method and event names as @capacitor-community/admob 8).
    // URL flags: adnofill=1 (no ads load), adreward=cancel|fail, adconsent=1 (consent form needed), adprivacy=1 (privacy options required), noads=1 (no plugin)
    AdMob: q.get('noads') ? undefined : (() => {
      const L = {}, emit = (ev, d) => (L[ev] || []).forEach(cb => cb(d || {}));
      const A = M.ad = { calls: [], reward: q.get('adreward') || 'ok', fill: !q.get('adnofill'), bannerH: 50, adMs: 300, open: null, consented: !q.get('adconsent'), emit, L };
      const rec = n => A.calls.push(n);
      const info = () => ({ status: A.consented ? 'OBTAINED' : 'REQUIRED', isConsentFormAvailable: true, canRequestAds: A.consented, privacyOptionsRequirementStatus: q.get('adprivacy') ? 'REQUIRED' : 'NOT_REQUIRED' });
      const load = o => A.fill ? new Promise(r => setTimeout(() => r({ adUnitId: o.adId }), 20)) : new Promise((r, j) => setTimeout(() => j(new Error('No fill')), 20));
      return {
        addListener(ev, cb) { (L[ev] = L[ev] || []).push(cb); return Promise.resolve({ remove() {} }); },
        requestConsentInfo() { rec('consent'); return Promise.resolve(info()); },
        showConsentForm() { rec('consentForm'); A.consented = true; return Promise.resolve(info()); },
        showPrivacyOptionsForm() { rec('privacyForm'); return Promise.resolve(); },
        initialize(o) { rec('init:' + (o && o.maxAdContentRating)); return Promise.resolve(); },
        showBanner(o) { rec('showBanner:' + o.adId + ':' + o.position); setTimeout(() => A.fill ? emit('bannerAdSizeChanged', { width: 360, height: A.bannerH }) : emit('bannerAdFailedToLoad', { code: 3 }), 30); return Promise.resolve(); },
        hideBanner() { rec('hideBanner'); setTimeout(() => emit('bannerAdSizeChanged', { width: 0, height: 0 }), 10); return Promise.resolve(); },
        resumeBanner() { rec('resumeBanner'); setTimeout(() => emit('bannerAdSizeChanged', { width: 360, height: A.fill ? A.bannerH : 0 }), 10); return Promise.resolve(); },
        prepareInterstitial(o) { rec('prepInter:' + o.adId); return load(o); },
        showInterstitial() { rec('showInter'); A.open = 'inter'; setTimeout(() => { A.open = null; emit('interstitialAdDismissed'); }, A.adMs); return Promise.resolve(); },
        prepareRewardVideoAd(o) { rec('prepReward:' + o.adId); return load(o); },
        showRewardVideoAd() {
          rec('showReward'); A.open = 'reward';
          return new Promise((res, rej) => setTimeout(() => {
            if (A.reward === 'ok') { res({ type: 'reward', amount: 1 }); setTimeout(() => { A.open = null; emit('onRewardedVideoAdDismissed'); }, 150); }
            else if (A.reward === 'cancel') { A.open = null; rej(Object.assign(new Error('Rewarded ad dismissed before earning a reward.'), { code: 'REWARDED_AD_CANCELLED' })); emit('onRewardedVideoAdDismissed'); }
            else { A.open = null; rej(Object.assign(new Error('show failed'), { code: 'REWARDED_AD_SHOW_FAILED' })); emit('onRewardedVideoAdFailedToShow'); }
          }, A.adMs));
        }
      };
    })()
  } };
  M.fire = ev => (M.listeners[ev] || []).forEach(cb => cb({ canGoBack: false }));
  M.native = () => { const v = read()['cj_save']; return v ? JSON.parse(v) : null; };
  M.setNative = obj => { const d = read(); if (obj === null) delete d.cj_save; else d.cj_save = typeof obj === 'string' ? obj : JSON.stringify(obj); write(d); };
})();
