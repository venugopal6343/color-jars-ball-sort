// Runs inside each game frame of the promo video stage (tests/promo-stage.html), before the game script.
(function () {
  const P = window.parent !== window ? window.parent : null;
  // same random numbers on every recording
  let seed = 12345 + (location.search.length * 7);
  Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // the hint search runs on the page itself (a worker's time is not frozen by the recorder)
  window.Worker = undefined;
  // all game sounds go into the stage's one offline audio track
  if (P && P.__PromoAC) { window.AudioContext = P.__PromoAC; window.webkitAudioContext = P.__PromoAC; }
  // this frame's save, planted before the game reads it
  const scene = new URLSearchParams(location.search).get('promo');
  const s = P && P.__promoSave ? P.__promoSave(scene) : null;
  // no 'new giant' card: mark today (this frame's own clock) as already seen
  if (s) { const d = new Date(); s.giantDay = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  if (s) Storage.prototype.setItem.call(localStorage, 'cj_save', JSON.stringify(s));
  // other frames must not overwrite this frame's save on the shared storage
  window.addEventListener('load', () => { Storage.prototype.setItem = function () {}; });
})();
