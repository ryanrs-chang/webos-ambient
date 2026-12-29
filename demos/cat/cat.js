// Four still scenes with small motions, on a 120x72 grid. Drawing helpers are in shared.js.
// ---- scenes ----
const SCENES = [
  { name: '1 圓窩', draw(s) {
    ell(60, 50, 50, 17, 'R'); flush();
    ell(60, 45, 41, 11, 'D'); flush(false);
    const up = s.breath;
    ell(66, 42, 29, 16 + up, (x, y) => inEll(x, y, 52, 32, 9, 8) ? 'O' : 'W'); flush();
    // Blanket over the back, with a cream hem at its left edge
    shape(44, 20, 98, 60, (x, y) => inEll(x, y, 67, 42, 31, 18 + up) && x > 54 + Math.sin(y / 3) * 1.5,
      (x, y) => x < 58 + Math.sin(y / 3) * 1.5 ? 'C' : check(x, y + up)); flush();
    head(36, 40 + (s.yawn ? -1 : 0), s);
    // Front rim hides the bottom of the cat
    shape(10, 40, 110, 68, (x, y) => inEll(x, y, 60, 50, 50, 17) && y > 44 && !inEll(x, y, 60, 43, 42, 11.5),
      (x, y) => y > 61 ? 'r' : (x * 3 + y * 5) % 23 === 0 ? 'r' : 'R'); flush();
    tail(97, 50, 1.2, -0.1, s.tail, 20); // hangs over the rim
    paw(29, 53 - s.kneadL); paw(43, 55 - s.kneadR, 'O');
    zzz(50, 24, s);
  } },
  { name: '2 小床', draw(s) {
    box(26, 8, 94, 40, 'T', 4); flush();
    box(30, 12, 90, 40, (x) => x % 10 === 0 ? 't' : 'T', 3); flush(false);
    box(24, 34, 96, 66, 't', 1); flush();
    box(36, 21, 84, 39, (x, y) => y > 35 ? 'l' : 'L', 3); flush();
    tail(94, 57, -0.1, -0.1, s.tail, 20);
    head(60, 26 + (s.yawn ? -1 : 0), s);
    const up = s.breath;
    // The quilt domes over the cat
    shape(24, 34, 97, 63, (x, y) => y >= 43 - up - 3 * Math.max(0, 1 - ((x - 60) / 26) ** 2) && Math.min(x - 24, 97 - x) + 63 - y >= 2, (x, y) => quilt(x, y + up)); flush();
    shape(24, 34, 97, 50, (x, y) => { const top = 40 - up - 3 * Math.max(0, 1 - ((x - 60) / 26) ** 2); return y >= top && y < top + 5; }, 'C'); flush();
    paw(48, 40 - up - s.kneadL, 'O'); paw(72, 40 - up - s.kneadR);
    box(27, 66, 31, 70, 'T'); box(89, 66, 93, 70, 'T'); flush();
    // Hind toes stick out at the foot of the bed
    for (const x of [54, 66]) {
      const y = 63 - (x === 66 && s.tail ? 1 : 0);
      ell(x, y, 4, 3.5, 'W'); flush();
      box(x - 1, y, x + 1, y + 1, 'P'); px(x - 2, y - 2, 'P'); px(x, y - 2, 'P'); px(x + 2, y - 2, 'P'); flush(false);
    }
    zzz(76, 16, s);
  } },
  { name: '3 暖桌', draw(s) {
    ell(60, 65, 57, 5, 'D'); flush(false);
    tail(105, 62, -0.1, -0.13, s.tail * 0.6, 20);
    const up = s.breath;
    shape(6, 28, 114, 65, (x, y) => {
      const e = 20 - ((y - 28) / 37) ** 1.4 * 12;
      return x > e && x < 120 - e && y < 64 + Math.sin(x / 5) * 1.3;
    }, (x, y) => y > 60 ? 'C' : plaid(x, y)); flush();
    box(15, 24, 105, 29, (x, y) => y > 27 ? 't' : 'T', 2); flush();
    // Mandarins and a cup of tea
    for (const [x, y] of [[33, 20], [42, 20], [37.5, 14]]) { ell(x, y, 4.3, 3.6, 'M'); px(x, y - 3, 'V'); px(x + 1, y - 3, 'V'); flush(); }
    box(78, 16, 87, 23, (x, y) => y === 18 ? 'C' : 'B', 1); flush();
    for (let i = 0; i < 7; i++) if ((i + Math.floor(s.t / 500)) % 4) px(82 + Math.round(Math.sin(i * 0.9 + s.t / 900) * 1.5), 13 - i, 'S');
    flush(false);
    // Dark opening the cat looks out of
    shape(24, 34, 76, 66, (x, y) => inEll(x, y, 50, 62, 25, 25 + up) && y < 65, 'C'); flush();
    shape(24, 34, 76, 66, (x, y) => inEll(x, y, 50, 63, 22, 22 + up) && y < 66, 'D'); flush(false);
    ell(50, 60, 14, 7, 'W'); flush();
    head(50, 54 - up + (s.yawn ? -1 : 0), s);
    paw(41, 65 - s.kneadL, 'O'); paw(59, 65 - s.kneadR);
    zzz(66, 40, s);
  } },
  { name: '4 我家的窩', acts: ['pom'], draw(s) {
    // Pleated blind and a few far windows below it
    box(4, 0, 115, 9, (x, y) => y % 3 === 2 ? 'y' : 'Y');
    for (const [x, y] of [[8, 14], [13, 14], [8, 19], [13, 24], [106, 14], [111, 19], [106, 19], [111, 25]]) box(x, y, x + 1, y + 1, 'q');
    flush(false);
    const up = s.breath;
    ell(60, 37, 47, 30, 'A'); flush();                                   // hood
    ell(59, 36, 40, 23, (x, y) => (x * 7 + y * 11) % 13 < 2 ? 'f' : 'F'); flush(); // fleece
    ell(61, 37, 33, 18, 'D'); flush(false);                              // hollow
    // Back: dark tabby with an orange patch, white chest
    ell(74, 43, 19, 13 + up, (x, y) => {
      if (inEll(x, y, 62, 48, 9, 9)) return 'W';
      if (inEll(x, y, 73, 36, 7, 8)) return 'O';
      return (x + (y >> 2)) % 5 < 2 ? 'E' : 'N';
    }); flush();
    head(46, 39 + (s.yawn ? -1 : 0), s, TABBY);
    // Front cushion: fleece lip, then suede over the lower half
    const lip = x => 48 + 5 * (1 - ((x - 60) / 50) ** 2);
    const inBed = (x, y) => (Math.abs(x - 60) / 51) ** 3 + (Math.abs(y - 52) / 18) ** 3 <= 1 && y >= lip(x);
    shape(6, 44, 114, 70, inBed, (x, y) => {
      if (y < lip(x) + 2 && Math.abs(x - 60) < 43) return (x * 7 + y * 5) % 11 < 2 ? 'f' : 'F';
      const seam = 62 + Math.sin(x / 9) * 1.2;
      return Math.abs(y - seam) < 0.6 ? 'X' : y > seam || (y > 57 && (x * 5 + y * 3) % 29 === 0) ? 'a' : 'A';
    }); flush();
    // Blanket pulled over the lip
    shape(64, 40, 95, 65, (x, y) => y >= lip(x) - 7 - up - 3 * Math.sin((x - 64) / 31 * Math.PI) && y < 62 + Math.sin(x / 3) && x > 64 + (y - 40) * 0.1,
      (x, y) => y > 59 ? 'C' : check(x, y + up)); flush();
    tail(99, 50, 0.9, -0.09, s.tail, 18, true);
    paw(38, 53 - s.kneadL); if (!s.bat) paw(54, 54 - s.kneadR);
    // Pom-pom on a string
    const a = s.pom * 0.55, len = 17, bx = 68 + Math.sin(a) * len, by = 14 + Math.cos(a) * len;
    for (let i = 0; i < len; i++) px(68 + Math.sin(a) * i, 14 + Math.cos(a) * i, 'f');
    flush(false);
    ell(bx, by, 3, 3, (x, y) => (x + y) % 4 === 0 ? 'f' : 'F'); flush();
    if (s.bat) {
      for (let i = 0; i <= 10; i++) ell(56 + i * 0.6, 51 - i * 1.3, 2.4, 2.4, 'W');
      flush(); paw(63, 37);
    }
    zzz(56, 24, s);
  } },
];

// ---- small motions: ms long; fn(p, s) changes the state at progress p (0..1) ----
const ACTS = {
  pom: { zh: '玩毛球', only: true, ms: 5000, fn: (p, s) => {
    s.eyes = p < 0.06 || p > 0.94 ? 'half' : 'open';
    s.bat = p > 0.25 && p < 0.33 || p > 0.55 && p < 0.63;
    s.pom = p < 0.29 ? 0 : Math.sin((p - 0.29) * 40) * (1 - p) * 1.4;
    s.look = s.pom < -0.4 ? 0 : 1;
  } },
  ear: { zh: '抖耳朵', ms: 900, fn: (p, s) => { s.ear = Math.floor(p * 6) % 2 === 0; } },
  tail: { zh: '甩尾巴', ms: 2600, fn: (p, s) => { s.tail = Math.sin(p * Math.PI * 4) * Math.sin(p * Math.PI); } },
  knead: { zh: '踩踏', ms: 4800, fn: (p, s) => { const k = Math.sin(p * Math.PI * 12); s.kneadL = k > 0.3 ? 2 : 0; s.kneadR = k < -0.3 ? 2 : 0; } },
  yawn: { zh: '打哈欠', ms: 2600, fn: (p, s) => { s.eyes = 'closed'; s.yawn = p > 0.1 && p < 0.9 ? Math.min(1, Math.sin(p * Math.PI) * 1.2) : 0; } },
  look: { zh: '醒來張望', ms: 7000, fn: (p, s) => {
    s.eyes = p < 0.08 || p > 0.9 ? 'half' : p > 0.48 && p < 0.51 ? 'closed' : 'open';
    s.look = p > 0.2 && p < 0.42 ? -1 : p > 0.56 && p < 0.8 ? 1 : 0;
  } },
};

const query = new URLSearchParams(location.search);
let scene = Math.min(SCENES.length, Math.max(1, Number(query.get('v')) || SCENES.length)) - 1;
let act = null, actStart = 0, nextAt = 2500;
const pinned = query.has('at') ? Number(query.get('at')) : null; // ?act=yawn&at=0.5 holds one pose
const allowed = id => !ACTS[id].only || SCENES[scene].acts?.includes(id);
function play(id) { act = id; actStart = performance.now(); }

function frame(t) {
  const s = { t, breath: Math.sin(t / 4200 * Math.PI * 2) > 0 ? 1 : 0, eyes: 'closed', look: 0, ear: false, tail: 0, yawn: 0, kneadL: 0, kneadR: 0, pom: 0, bat: false };
  if (act) {
    const p = pinned ?? (t - actStart) / ACTS[act].ms;
    if (p < 1) ACTS[act].fn(p, s);
    else { act = null; nextAt = t + 2500 + Math.random() * 3500; } // demo pace; the TV would wait 20-60 s
  } else if (t > nextAt) {
    const ids = Object.keys(ACTS).filter(allowed);
    play(ids[Math.floor(Math.random() * ids.length)]);
  }
  g.clearRect(0, 0, W, H);
  SCENES[scene].draw(s);
}

const tabs = SCENES.map((c, i) => button('scenes', c.name, () => select(i)));
const actButtons = Object.keys(ACTS).map(id => [id, button('acts', ACTS[id].zh, () => play(id))]);
function select(i) {
  scene = i;
  if (act && !allowed(act)) act = null;
  for (const [id, b] of actButtons) b.hidden = !allowed(id);
  tabs.forEach((b, n) => b.classList.toggle('on', n === i));
}
select(scene);
if (query.has('clean')) document.body.classList.add('clean');
if (ACTS[query.get('act')] && allowed(query.get('act'))) play(query.get('act'));
addEventListener('keydown', e => {
  if (e.key >= '1' && e.key <= String(SCENES.length)) select(Number(e.key) - 1);
  if (e.key === 'ArrowRight') select((scene + 1) % SCENES.length);
  if (e.key === 'ArrowLeft') select((scene + SCENES.length - 1) % SCENES.length);
  if (e.key.toLowerCase() === 'h') document.body.classList.toggle('clean');
});
// About 12 fps: enough for pixel art, and cheap.
frame(performance.now());
setInterval(() => { if (!document.hidden) frame(performance.now()); }, 80);
