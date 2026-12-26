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
      },
      remove(o) { const d = read(); delete d[o.key]; write(d); return Promise.resolve(); }
    },
    // Fake Google sign-in (Credential Manager). URL flag gsi=1 turns it on; gsi=nocred|cancel|fail makes signIn fail that way.
    // M.gsi.account = the Google account on the "phone"; the device id lives in localStorage __mock_dev (set it to act as another phone).
    GoogleSignIn: !q.get('gsi') ? undefined : (() => {
      const G = M.gsi = { calls: [], mode: q.get('gsi'), account: { sub: 'u1', email: 'player@example.com', name: 'Test Player' } };
      return {
        signIn(o) {
          G.calls.push('signIn:' + o.mode);
          return new Promise((res, rej) => setTimeout(() => {
            const m = G.mode;
            if (m === 'nocred' || (o.mode === 'auto' && m !== 'auto')) return rej(Object.assign(new Error('none'), { code: 'NO_CREDENTIAL' }));
            if (m === 'cancel') return rej(Object.assign(new Error('cancel'), { code: 'CANCELLED' }));
            if (m === 'fail') return rej(Object.assign(new Error('fail'), { code: 'FAILED' }));
            res({ idToken: 'gid.' + G.account.sub, email: G.account.email, name: G.account.name });
          }, 40));
        },
        signOut() { G.calls.push('signOut'); return Promise.resolve(); },
        deviceId() {
          let id = realGet.call(localStorage, '__mock_dev');
          if (!id) { id = 'd' + Math.random().toString(16).slice(2, 10).padEnd(8, '0') + '00000000'; realSet.call(localStorage, '__mock_dev', id); }
          return Promise.resolve({ id });
        }
      };
    })(),
    // Fake Google Play In-App Updates. URL flag upd=1 (update out), upd=progress (already started), upd=cancel|fail (start ends that way), upd=no (none)
    AppUpdate: !q.get('upd') ? undefined : (() => {
      const U = M.upd = { checks: 0, starts: 0, mode: q.get('upd') };
      return {
        check() { U.checks++; const m = U.mode; return Promise.resolve({ available: m !== 'no' && m !== 'progress', inProgress: m === 'progress', immediate: m !== 'no', flexible: true, versionCode: 99, staleDays: 2, priority: 0 }); },
        start() { U.starts++; const m = U.mode; return new Promise((res, rej) => setTimeout(() => m === 'fail' ? rej(Object.assign(new Error('fail'), { code: 'FAILED' })) : res({ result: m === 'cancel' ? 'cancelled' : 'ok' }), 30)); }
      };
    })(),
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
    })(),
    // Fake Google Play Billing. URL flags: nopay=1 (no plugin), noproducts=1 (products not created yet), payresult=cancel|pending|fail|owned
    // Owned purchases (not consumed / still on the account) live in localStorage __mock_pay so restore can be tested across reloads.
    NativePurchases: q.get('nopay') ? undefined : (() => {
      const L = {}, rd = () => { try { return JSON.parse(localStorage.getItem('__mock_pay') || '[]'); } catch (e) { return []; } };
      const wr = v => Storage.prototype.setItem.call(localStorage, '__mock_pay', JSON.stringify(v));
      const P = M.pay = { calls: [], result: q.get('payresult') || 'ok', products: !q.get('noproducts'), owned: rd, setOwned: wr, emit: (ev, d) => (L[ev] || []).forEach(cb => cb(d)) };
      const rec = n => P.calls.push(n);
      const PRICES = { hints_5: '₹19.00', hints_15: '₹49.00', hints_40: '₹99.00', remove_ads: '₹149.00', noads_hints_40: '₹199.00' };
      let n = 0;
      return {
        addListener(ev, cb) { (L[ev] = L[ev] || []).push(cb); return Promise.resolve({ remove() {} }); },
        getProducts(o) { rec('getProducts:' + o.productType); return Promise.resolve({ products: P.products ? o.productIdentifiers.filter(id => PRICES[id]).map(id => ({ identifier: id, priceString: PRICES[id], title: id })) : [] }); },
        purchaseProduct(o) {
          rec('buy:' + o.productIdentifier + ':' + o.productType + ':' + o.isConsumable + ':' + o.autoAcknowledgePurchases);
          return new Promise((res, rej) => setTimeout(() => {
            if (P.result === 'cancel') return rej(Object.assign(new Error('User cancelled'), { code: 'USER_CANCELLED' }));
            if (P.result === 'fail') return rej(new Error('Billing unavailable'));
            if (P.result === 'owned' || rd().some(t => t.productIdentifier === o.productIdentifier)) return rej(Object.assign(new Error('Item already owned'), { code: 'ITEM_ALREADY_OWNED' }));
            const t = { productIdentifier: o.productIdentifier, purchaseToken: 'tok' + Date.now() + '-' + (++n), transactionId: 'GPA.' + n, purchaseState: P.result === 'pending' ? '2' : '1', isAcknowledged: false };
            wr(rd().concat([t])); res(t);
          }, 60));
        },
        getPurchases(o) { rec('getPurchases:' + (o && o.productType)); return Promise.resolve({ purchases: rd() }); },
        consumePurchase(o) { rec('consume:' + o.purchaseToken); wr(rd().filter(t => t.purchaseToken !== o.purchaseToken)); return Promise.resolve(); },
        acknowledgePurchase(o) { rec('ack:' + o.purchaseToken); wr(rd().map(t => t.purchaseToken === o.purchaseToken ? Object.assign({}, t, { isAcknowledged: true }) : t)); return Promise.resolve(); }
      };
    })()
  } };
  // Fake Firebase Auth + Firestore (only with gsi): documents live in localStorage __mock_fs, so "two phones" can share them.
  if (q.get('gsi')) {
    const FK = '__mock_fs', rfs = () => { try { return JSON.parse(realGet.call(localStorage, FK)) || {}; } catch (e) { return {}; } };
    const wfs = o => realSet.call(localStorage, FK, JSON.stringify(o));
    const F = M.fb = { calls: [], offline: false, deny: false, docs: rfs, setDocs: wfs };
    const realFetch = window.fetch.bind(window);
    const reply = (st, body) => Promise.resolve(new Response(body === undefined ? '' : JSON.stringify(body), { status: st, headers: { 'Content-Type': 'application/json' } }));
    const uidOf = h => { const m = /^Bearer fbid\.(\w+)\.\d+$/.exec(h || ''); return m ? m[1] : ''; };
    let n = 0;
    window.fetch = (url, o) => {
      url = String(url); o = o || {};
      if (!/googleapis\.com/.test(url)) return realFetch(url, o);
      F.calls.push((o.method || 'GET') + ' ' + url.replace(/\?.*/, '').replace(/^https:\/\/[^/]+/, ''));
      if (F.offline) return Promise.reject(new TypeError('Failed to fetch'));
      const hd = o.headers || {};
      if (url.includes('accounts:signInWithIdp')) {
        const b = JSON.parse(o.body), m = /id_token=gid\.(\w+)/.exec(decodeURIComponent(b.postBody));
        if (!m) return reply(400, { error: { message: 'INVALID_IDP_RESPONSE' } });
        return reply(200, { localId: 'fb' + m[1], idToken: 'fbid.fb' + m[1] + '.' + (++n), refreshToken: 'rt.fb' + m[1] + '.long', expiresIn: '3600', email: M.gsi.account.email, displayName: M.gsi.account.name });
      }
      if (url.includes('securetoken')) {
        if (F.deny) return reply(400, { error: { message: 'TOKEN_EXPIRED' } });
        const m = /refresh_token=rt\.(\w+)\./.exec(o.body);
        return m ? reply(200, { id_token: 'fbid.' + m[1] + '.' + (++n), refresh_token: 'rt.' + m[1] + '.long', expires_in: '3600' }) : reply(400, {});
      }
      if (url.includes('accounts:delete')) { const b = JSON.parse(o.body); return uidOf('Bearer ' + b.idToken) ? reply(200, {}) : reply(400, {}); }
      const dm = /documents\/players\/(\w+)/.exec(url);
      if (dm) {
        const uid = dm[1], who = uidOf(hd.Authorization);
        if (!who || who !== uid) return reply(403, { error: { status: 'PERMISSION_DENIED' } });
        const all = rfs(), method = o.method || 'GET';
        if (method === 'GET') return all[uid] ? reply(200, { name: 'players/' + uid, fields: all[uid] }) : reply(404, { error: { status: 'NOT_FOUND' } });
        if (method === 'DELETE') { delete all[uid]; wfs(all); return reply(200, {}); }
        if (method === 'PATCH') {
          const masks = new URLSearchParams(url.split('?')[1] || '').getAll('updateMask.fieldPaths');
          const body = JSON.parse(o.body).fields, doc = all[uid] || {};
          const getP = (fields, path) => { let f = fields; for (let i = 0; i < path.length - 1; i++) { const v = f && f[path[i]]; f = v && v.mapValue ? v.mapValue.fields || {} : null; } return f ? f[path[path.length - 1]] : undefined; };
          const setP = (fields, path, val) => { let f = fields; for (let i = 0; i < path.length - 1; i++) { const k = path[i]; if (!f[k] || !f[k].mapValue) f[k] = { mapValue: { fields: {} } }; f = f[k].mapValue.fields = f[k].mapValue.fields || {}; } if (val === undefined) delete f[path[path.length - 1]]; else f[path[path.length - 1]] = val; };
          // the real rules only allow keys dev, v, at at the top
          const tops = new Set(masks.map(p => p.split('.')[0])); for (const t of tops) if (!['dev', 'v', 'at'].includes(t)) return reply(403, {});
          masks.forEach(p => { const ps = p.split('.'), v = getP(body, ps); setP(doc, ps, v === undefined ? undefined : JSON.parse(JSON.stringify(v))); });
          all[uid] = doc; wfs(all); F.patches = (F.patches || 0) + 1;
          return reply(200, { name: 'players/' + uid, fields: doc });
        }
      }
      return reply(404, {});
    };
  }
  M.fire = ev => (M.listeners[ev] || []).forEach(cb => cb({ canGoBack: false }));
  M.native = () => { const v = read()['cj_save']; return v ? JSON.parse(v) : null; };
  M.setNative = obj => { const d = read(); if (obj === null) delete d.cj_save; else d.cj_save = typeof obj === 'string' ? obj : JSON.stringify(obj); write(d); };
})();
