// The bed and the walking cat, shared by weather.js and clock.js. Both are drawn for a floor at y = 76.
Object.assign(PAL, {
  Q: '#8e3f38', U: '#8a7434',            // scarf and yarn, lantern glow
  1: '#0d131c', 2: '#1a2333', 3: '#2b3648', 4: '#3b4759', // night, dusk, cloud, cloud light
  5: '#55667c', 6: '#7d8794', 7: '#0a0c10', 8: '#2a2418', 9: '#1b1917', // rain, snow, skyline, sun patch, floor
});
const rand = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const wrap = (v, n) => ((v % n) + n) % n;

// ---- bed ----
const lip = x => 59 + 3 * (1 - ((x - 42) / 40) ** 2);
function bedBack() {
  ell(42, 48, 38, 26, 'A'); flush();
  ell(42, 47, 32, 20, (x, y) => (x * 7 + y * 11) % 13 < 2 ? 'f' : 'F'); flush();
  ell(43, 48, 26, 15.5, 'D'); flush(false);
}
function bedFront(s) {
  shape(1, 56, 83, 76, (x, y) => (Math.abs(x - 42) / 41) ** 3 + (Math.abs(y - 62) / 14.4) ** 3 <= 1 && y >= lip(x),
    (x, y) => y < lip(x) + 2 && Math.abs(x - 42) < 34 ? 'F' : y > 70 + Math.sin(x / 9) ? 'a' : 'A'); flush();
  const wide = s.pose === 'bed' && s.cozy, x0 = wide ? 20 : 48, x1 = 72, up = s.pose === 'bed' ? s.breath + 5 : 1;
  if (s.pose === 'bed' && s.hide) return;
  shape(x0, 45, x1, 72, (x, y) => y >= lip(x) - up && y < 70 + Math.sin(x / 3), (x, y) => y > 67 ? 'C' : check(x, y + s.breath)); flush();
  if (s.pose === 'bed') { paw(27, 61 - up * (wide ? 1 : 0) + (wide ? 2 : 0)); paw(41, 62 - up * (wide ? 1 : 0) + (wide ? 2 : 0)); }
}

// ---- the cat ----
const coat = rx => (x, y) => {
  const dx = x - rx;
  return dx > -4 && dx < 5 ? 'O' : wrap(dx + (y >> 2), 5) < 2 ? 'E' : 'N';
};
function wear(hx, hy, f, s) {
  if (s.wear === 'glasses') {
    for (const side of [-1, 1]) { box(hx + side * 6 - 4, hy - 1, hx + side * 6 + 4, hy + 3, 'X', 1); px(hx + side * 6 - 2, hy, '6'); px(hx + side * 6 - 1, hy, '5'); }
    box(hx - 13, hy - 1, hx + 13, hy - 1, 'X'); flush(false);
  } else if (s.wear === 'scarf') {
    box(hx - 10, hy + 8, hx + 10, hy + 11, (x) => wrap(x - hx, 6) < 2 ? 'C' : 'Q', 1);
    box(hx - f * 8 - 2, hy + 11, hx - f * 8 + 2, hy + 18, (x, y) => y - hy > 16 ? 'C' : 'Q'); flush();
  } else if (s.wear === 'cap') {
    for (let i = 0; i < 12; i++) box(hx - 7 + i * 1.1, hy - 9 - i * 0.7, hx + 7, hy - 9 - i * 0.7, i % 4 < 2 ? 'B' : 'b');
    ell(hx + 9, hy - 16, 2, 2, 'C'); box(hx - 8, hy - 9, hx + 8, hy - 8, 'C'); flush();
  } else if (s.wear === 'umbrella') {
    const x = hx + f * 9, top = hy - 17;
    box(x, top, x, hy + 13, '6');
    shape(x - 23, top - 11, x + 23, top, (a, b) => inEll(a, b, x, top, 23, 11) && !(b > top - 2 && wrap(a - x + 4, 9) > 1 && wrap(a - x + 4, 9) < 7),
      (a) => Math.floor((a - x + 27) / 9) % 2 ? 'B' : 'Q');
    flush();
    // The arm: from the shoulder to the handle
    const sx = s.pose === 'walk' ? hx - f * 5 : hx + f * 3, sy = hy + 14;
    for (let i = 0; i <= 10; i++) ell(sx + (x - sx) * i / 10, sy + (hy + 13 - sy) * i / 10, 2.3, 2.3, 'W');
    flush(); paw(x, hy + 13);
  } else if (s.wear === 'lantern') {
    const x = hx + f * 20, y = hy + 9 + Math.round(Math.sin(s.t / 400));
    box(x - 7, y + 2, x + 7, y + 5, '8', 0); box(x - 5, y - 3, x + 5, y + 10, '8', 2); flush(false);
    box(hx + f * 11, y - 5, x, y - 5, 'T', 0) ; box(x, y - 5, x, y - 2, 'T');
    box(x - 3, y - 2, x + 3, y + 7, (a, b) => b === y - 2 || b === y + 7 ? 'T' : 'U', 1); flush();
  }
}
function cat(s) {
  const f = s.face, x = Math.round(s.x), y = Math.round(s.y), b = s.breath;
  let hx = x, hy = y - 23;
  if (s.pose === 'bed') {
    if (s.hide) {
      ell(43, 57, 26, 14 + b - s.peek * 2, (a, c) => check(a, c + b)); flush();
      box(24, 53 - s.peek * 3, 46, 60, 'X', 2); flush(false);
      if (s.eyes !== 'closed') for (const ex of [30, 40]) { box(ex - 2, 54 - s.peek, ex + 2, 58 - s.peek, 'e', 1); box(ex + s.look, 54 - s.peek, ex + s.look, 58 - s.peek, 'X'); }
      flush(false); return;
    }
    ell(55, 55, 15, 9 + b, coat(56)); flush();
    hx = 34; hy = 50;
  } else if (s.pose === 'walk') {
    const step = s.air ? 0 : s.phase, bob = s.air ? 0 : Math.abs(Math.sin(step)) > 0.7 ? 1 : 0;
    tail(x - f * 14, y - 13, f > 0 ? -2.3 : -0.84, f * 0.05, s.tail - f * 0.2, 20, true);
    const leg = (lx, k, c) => {
      const dx = s.air ? (k % 2 ? 4 : -4) * f : Math.sin(step + k * Math.PI / 2) * 3 * f, lift = s.air ? 2 : Math.max(0, Math.cos(step + k * Math.PI / 2)) * 2;
      box(lx + dx - 2, y - 8, lx + dx + 2, y - lift, c);
    };
    leg(x - f * 9, 0, 'w'); leg(x + f * 9, 2, 'w'); flush();
    leg(x - f * 13, 2, 'W');
    if (s.wear !== 'umbrella') leg(x + f * 5, 0, 'W'); // that front leg holds the umbrella instead (see wear)
    flush();
    ell(x - f * 3, y - 12 - bob, 16, 7, (a, c) => c > y - 8 - bob ? 'W' : coat(x - f * 4)(a, c)); flush();
    hx = x + f * 12; hy = y - 20 - bob;
  } else if (s.pose === 'sit') {
    tail(x - f * 8, y - 3, f > 0 ? Math.PI : 0, f * 0.07, s.tail, 17, true);
    ell(x, y - 9, 11, 10 + b * 0.5, (a) => Math.abs(a - x) < 6 ? 'W' : coat(x + 9)(a, y)); flush();
    const busy = s.wear === 'umbrella';
    paw(busy ? x - f * 5 : x - 5, y - 2);
    // The front paw on the facing side may be busy: batting, or holding the umbrella
    if (!s.bat && !busy) paw(x + 5, y - 2);
  } else { // lie and roll
    const roll = s.pose === 'roll';
    if (s.hang) tail(x - f * 22, y - 3, Math.PI / 2, f * 0.03, s.tail, 24, true); // over the edge
    else tail(x - f * 24, y - 4, f > 0 ? Math.PI : 0, f * 0.06, s.tail, 18, true);
    ell(x - f * 8, y - 7, 19, 6.6 + b * 0.5, (a, c) => roll && c < y - 5 ? 'W' : coat(x - f * 10)(a, c)); flush();
    if (roll) for (const [k, lx] of [-19, -13, -3, 3].entries()) {
      const wave = Math.round(Math.sin(s.t / 260 + k * 1.7) * 2);
      box(x + f * lx - 1, y - 17, x + f * lx + 2, y - 11, 'W'); paw(x + f * lx + wave, y - 18);
    } else { paw(x + f * 4, y - 2); }
    hx = x + f * 14; hy = y - 11;
  }
  head(hx, hy + (s.yawn ? -1 : 0), s, TABBY);
  if (s.pose === 'lie') { paw(hx + f * 9, y - 1); }
  wear(hx, hy, f, s);
  if (s.snow) { ell(hx, hy - 9, 8, s.snow * 5, (a, c) => c <= hy - 8 ? '6' : null); flush(); }
  if (s.bat) {
    const reach = s.bat, tx = x + f * 17, ty = y - 12 - reach * 13;
    for (let i = 0; i <= 10; i++) ell(x + f * 6 + (tx - x - f * 6) * i / 10, y - 9 + (ty - y + 9) * i / 10, 2.3, 2.3, 'W');
    flush(); paw(tx, ty);
  }
  if (s.alarm) { box(hx + 18, hy - 18, hx + 19, hy - 11, 'Q'); box(hx + 18, hy - 8, hx + 19, hy - 7, 'Q'); flush(); }
  if (s.asleep) zzz(hx + 14, hy - 14, s);
}
// ---- script steps ----
// walk: x (speed in cells/s) · jump: [x, y] · otherwise hold a pose for ms; fn(p, s) animates it.
const walk = (x, speed = 22, more = {}) => ({ walk: x, speed, ...more });
const jump = (x, y, more = {}) => ({ jump: [x, y], ms: 620, ...more });
const hold = (pose, ms, more = {}) => ({ pose, ms, ...more });
const sleep = ms => hold('bed', ms, { eyes: 'closed', asleep: true });
const yawn = pose => hold(pose, 2400, { fn: (p, s) => { s.eyes = 'closed'; s.yawn = p > 0.1 && p < 0.9 ? Math.min(1, Math.sin(p * Math.PI) * 1.2) : 0; } });
const patting = (p, n) => Math.max(0, Math.sin(p * Math.PI * 2 * n));
const strike = p => (p > 0.02 && p < 0.07) || (p > 0.12 && p < 0.16);
const lerp = (a, b, p) => a + (b - a) * Math.min(1, Math.max(0, p));
