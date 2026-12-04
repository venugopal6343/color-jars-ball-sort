// Draws the app icon + Play Store graphics as PNGs (pure Node, no native modules)
// Usage: node tools/icons.js [--preview]
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = path.join(__dirname, '..');

function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); }
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = v => Math.max(0, Math.min(1, v));
const over = (d, s, a) => { if (a <= 0) return; a = Math.min(1, a); d[0] += (s[0] - d[0]) * a; d[1] += (s[1] - d[1]) * a; d[2] += (s[2] - d[2]) * a; d[3] = d[3] + a * (1 - d[3]); };
const sdBox = (x, y, cx, cy, hw, hh, r) => { const qx = Math.abs(x - cx) - hw + r, qy = Math.abs(y - cy) - hh + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const cov = (d, px) => clamp(0.5 - d / px); // antialiased coverage from signed distance

// ---- background: dark indigo like the game screen (u,v in 0..1)
function background(p, u, v) {
  const d = Math.hypot(u - 0.5, v - 0.5);
  let c = mix(hex('#2a1d63'), hex('#0e0b2b'), clamp(d / 0.75));
  c = mix(c, hex('#3b1f7a'), 0.35 * clamp(1 - Math.hypot(u - 0.25, v - 0.1) / 0.6));
  p[0] = c[0]; p[1] = c[1]; p[2] = c[2]; p[3] = 1;
}

// ---- glossy ball; px = size of one pixel in unit space
function ball(p, u, v, cx, cy, r, col, px, face) {
  const d = Math.hypot(u - cx, v - cy);
  // soft shadow
  over(p, [20, 5, 40], 0.25 * clamp(1 - Math.hypot(u - cx - r * 0.12, v - cy - r * 0.18) / (r * 1.15)) * (d > r ? 1 : 0));
  const a = cov(d - r, px); if (a <= 0) return;
  const base = hex(col);
  const lx = (u - cx) / r, ly = (v - cy) / r;
  const light = clamp(0.62 - 0.55 * (lx * 0.6 + ly * 0.8));            // light from upper-left
  let c = mix(mix(base, [10, 0, 30], 0.45), mix(base, [255, 255, 255], 0.25), light);
  const rim = clamp((Math.hypot(lx, ly) - 0.75) / 0.25) * clamp(lx * 0.5 + ly * 0.7); // bottom-right rim light
  c = mix(c, mix(base, [255, 255, 255], 0.5), rim * 0.6);
  over(p, c, a);
  // specular highlight (ellipse upper-left)
  const sx = (u - (cx - r * 0.34)) / (r * 0.34), sy = (v - (cy - r * 0.42)) / (r * 0.22);
  over(p, [255, 255, 255], a * 0.9 * clamp(1 - Math.hypot(sx, sy)) ** 0.6);
  if (face) {
    const ink = [43, 16, 54];
    for (const ex of [-0.33, 0.33]) over(p, ink, a * cov(Math.hypot(u - (cx + ex * r), v - (cy - 0.05 * r)) - 0.11 * r, px));
    const md = Math.hypot(u - cx, v - (cy + 0.02 * r));
    if (v > cy + 0.2 * r) over(p, ink, a * cov(Math.abs(md - 0.42 * r) - 0.055 * r, px));
    for (const ex of [-0.55, 0.55]) over(p, [255, 120, 150], a * 0.45 * clamp(1 - Math.hypot(u - (cx + ex * r), v - (cy + 0.25 * r)) / (0.14 * r)));
  }
}

function sparkle(p, u, v, cx, cy, s, px) {
  const dx = Math.abs(u - cx), dy = Math.abs(v - cy);
  const star = Math.sqrt(dx) + Math.sqrt(dy) - Math.sqrt(s);       // 4-point star
  over(p, [255, 255, 255], cov(star * Math.sqrt(s) * 2, px));
  over(p, [255, 240, 200], 0.35 * clamp(1 - Math.hypot(dx, dy) / (s * 1.2)));
}

// ---- glass jar: outline color/alpha, rim color, glow color, balls bottom->top, faces
function jar(p, u, v, o, px) {
  const { cx, hw, top, bot, r, cols, line, lineA, rim, glow, face } = o;
  const cy = (top + bot) / 2, hh = (bot - top) / 2;
  const dj = sdBox(u, v, cx, cy, hw, hh, hw * 0.95);
  if (glow) over(p, hex(glow), 0.55 * clamp(1 - Math.max(0, dj) / 0.05) * (dj > 0 ? 1 : 0.25));
  if (dj < 0) { const g = (u - (cx - hw)) / (2 * hw); over(p, [255, 255, 255], 0.07 + 0.08 * clamp(1 - Math.abs(g - 0.25) / 0.15)); }
  cols.forEach((c, i) => ball(p, u, v, cx, bot - 0.022 - r - i * r * 2.06, r, c, px, face));
  if (dj < 0) over(p, [255, 255, 255], 0.28 * clamp(1 - Math.abs((u - (cx - hw * 0.6)) / 0.013)) * clamp((v - top - 0.04) / 0.04) * clamp((bot - 0.08 - v) / 0.04));
  over(p, hex(line), lineA * cov(Math.abs(dj) - 0.012, px) * (v > top + 0.005 ? 1 : 0));
  over(p, hex(rim), 0.97 * cov(sdBox(u, v, cx, top, hw + 0.02, 0.022, 0.02), px));
}

// ---- the main emblem (like the game): 3 jars, the middle one solved, a ball hovering over the selected jar
function emblem(p, U, V, ox, oy, k, px0) {
  const u = (U - ox) / k, v = (V - oy) / k, px = px0 / k;
  if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) return;
  const R = '#ff3d5e', B = '#3d6dff', r = 0.07, top = 0.33, bot = 0.92, hw = 0.105;
  jar(p, u, v, { cx: 0.18, hw, top, bot, r, cols: [R, R], line: '#ffffff', lineA: 0.45, rim: '#8e8aa8' }, px);
  jar(p, u, v, { cx: 0.5, hw, top, bot, r, cols: [B, B, B, B], line: '#3ddc84', lineA: 1, rim: '#3ddc84', glow: '#3ddc84', face: true }, px);
  jar(p, u, v, { cx: 0.82, hw, top, bot, r, cols: [R], line: '#ffd23f', lineA: 1, rim: '#8e8aa8', glow: '#ffd23f' }, px);
  ball(p, u, v, 0.82, 0.17, r * 1.05, R, px, false);
  sparkle(p, u, v, 0.33, 0.13, 0.03, px);
  sparkle(p, u, v, 0.62, 0.2, 0.022, px);
}

function render(W, H, draw) {
  const out = Buffer.alloc(W * H * 4), SS = 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const p = [0, 0, 0, 0]; draw(p, x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
      r += p[0] * p[3]; g += p[1] * p[3]; b += p[2] * p[3]; a += p[3];
    }
    const i = (y * W + x) * 4;
    out[i] = a ? r / a : 0; out[i + 1] = a ? g / a : 0; out[i + 2] = a ? b / a : 0; out[i + 3] = Math.round(a / (SS * SS) * 255);
  }
  return png(W, H, out);
}
// full icon (square with rounded corners, or round)
const full = (S, shape) => render(S, S, (p, x, y) => {
  const u = x / S, v = y / S, px = 1 / S;
  if (shape === 'round' && Math.hypot(u - 0.5, v - 0.5) > 0.5) return;
  if (shape === 'rounded' && sdBox(u, v, 0.5, 0.5, 0.5, 0.5, 0.2) > 0) return;
  background(p, u, v); emblem(p, u, v, 0.06, 0.04, 0.88, px);
});
// adaptive icon layers (108dp canvas, emblem kept inside the 66dp safe zone)
const fgLayer = S => render(S, S, (p, x, y) => emblem(p, x / S, y / S, 0.19, 0.17, 0.62, 1 / S));
const bgLayer = S => render(S, S, (p, x, y) => background(p, x / S, y / S));

if (process.argv.includes('--preview')) {
  fs.writeFileSync(path.join(ROOT, 'store', 'icon-preview.png'), full(512, 'rounded'));
  console.log('preview written'); process.exit(0);
}

const res = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, m] of Object.entries(dens)) {
  const dir = path.join(res, 'mipmap-' + d);
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), full(48 * m, 'rounded'));
  fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), full(48 * m, 'round'));
  fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), fgLayer(108 * m));
  fs.writeFileSync(path.join(dir, 'ic_launcher_background.png'), bgLayer(108 * m));
}
const adaptive = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@mipmap/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n    <monochrome android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n';
for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', f), adaptive);

const store = path.join(ROOT, 'store');
fs.writeFileSync(path.join(store, 'icon-512.png'), render(512, 512, (p, x, y) => { background(p, x / 512, y / 512); emblem(p, x / 512, y / 512, 0.06, 0.04, 0.88, 1 / 512); }));
// feature graphic: 1024x500, 24-bit PNG without alpha (Play requirement)
{
  const W = 1024, H = 500, out = Buffer.alloc(W * H * 3), SS = 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const X = x + (sx + 0.5) / SS, Y = y + (sy + 0.5) / SS, q = [0, 0, 0, 0];
      background(q, X / W, Y / H); emblem(q, X / H, Y / H, (W / H - 0.9) / 2, 0.05, 0.9, 1 / H);
      r += q[0]; g += q[1]; b += q[2];
    }
    const i = (y * W + x) * 3; out[i] = r / 9; out[i + 1] = g / 9; out[i + 2] = b / 9;
  }
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) out.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(path.join(store, 'feature-1024x500.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}
console.log('icons done');
