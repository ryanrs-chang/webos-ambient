// Shared by cat.js and weather.js: a small grid (the canvas size) scaled up with image-rendering: pixelated.
// Everything is drawn from shapes into layers; a layer gets a dark outline when it is flushed.
const PAL = {
  W: '#969087', w: '#716b64',            // white fur, shade
  O: '#a06430', o: '#79481f',            // orange fur, shade
  K: '#353238', k: '#5b5661',            // black fur, rim light (keeps it visible on pure black)
  X: '#120f10',                          // outline, closed eyes
  P: '#a0686a',                          // nose, inner ear, beans
  G: '#9aa04c',                          // iris
  R: '#6e3b34', r: '#4e2925', D: '#2a1817', // bed, bed shade, bed inside
  B: '#3f5570', b: '#2f4056', C: '#8b8474', // blanket, blanket shade, cream
  T: '#6a4a30', t: '#472f1e',            // timber
  L: '#7b7a84', l: '#5c5b66',            // pillow
  N: '#75604a', n: '#8b7459', E: '#33291f', // tabby brown, light brown, stripes
  e: '#7f8e62',                          // grey-green iris
  A: '#74582f', a: '#584222', F: '#8f8a84', f: '#6f6a66', // cave bed suede, its shade, fleece, its shade
  Y: '#26282c', y: '#17181b', q: '#5e5334', // blinds, blind folds, far windows
  M: '#b06a24', V: '#4f6b3a', S: '#4a4a4a', Z: '#6c7a8c',
};
const canvas = document.getElementById('cat');
const g = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
let layer = new Map();
let ox = 0, oy = 0; // drawing origin, so the same drawing code can be placed anywhere

const px = (x, y, c) => {
  x = Math.round(x) + ox; y = Math.round(y) + oy;
  if (x >= 0 && y >= 0 && x < W && y < H) layer.set(y * W + x, c);
};
// c is a palette key, or (x, y) => key | null
function shape(x0, y0, x1, y1, inside, c) {
  for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) {
    if (!inside(x, y)) continue;
    const k = typeof c === 'function' ? c(x, y) : c;
    if (k) px(x, y, k);
  }
}
const inEll = (x, y, cx, cy, rx, ry) => ((x - cx) / (rx + 0.4)) ** 2 + ((y - cy) / (ry + 0.4)) ** 2 <= 1; // +0.4: no one-pixel nubs at the poles
const ell = (cx, cy, rx, ry, c) => shape(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => inEll(x, y, cx, cy, rx, ry), c);
// Rounded box with 45-degree cut corners
const box = (x0, y0, x1, y1, c, cut = 0) => shape(x0, y0, x1, y1, (x, y) =>
  Math.min(x - x0, x1 - x) + Math.min(y - y0, y1 - y) >= cut, c);
function flush(outline = true) {
  const near = i => [i - 1, i + 1, i - W, i + W];
  if (outline) {
    g.fillStyle = PAL.X;
    for (const i of layer.keys()) for (const n of near(i)) if (!layer.has(n)) g.fillRect(n % W, Math.floor(n / W), 1, 1);
  }
  for (const [i, c] of layer) {
    const rim = c === 'K' && outline && (!layer.has(i - W) || !layer.has(i - 1) || !layer.has(i + 1));
    g.fillStyle = PAL[rim ? 'k' : c];
    g.fillRect(i % W, Math.floor(i / W), 1, 1);
  }
  layer = new Map();
}

// ---- cat parts ----
const CALICO = {
  ears: ['O', 'K'], earRim: null, earTall: 9, iris: 'G', closed: ['X', 'W'],
  fur(dx, dy) {
    if (dx < -2 - Math.max(0, dy + 4) * 0.25 && dy < 4 + (dx + 8) * 0.2) return 'O';
    if (dx > 2 + Math.max(0, dy + 5) * 0.15 && dy < 5) return 'K';
    return dy > 7 ? 'w' : 'W';
  },
};
// Tabby calico: striped forehead, a white blaze widening into a white muzzle
const TABBY = {
  ears: ['N', 'N'], earRim: 'O', earTall: 11, iris: 'e', closed: ['X', 'X'],
  fur(dx, dy) {
    const ax = Math.abs(dx);
    if (dy >= -3 && ax < 1.2 + Math.max(0, dy) * 1.1) return dy > 7 ? 'w' : 'W';
    if (dy > 5) return dy > 7 ? 'w' : 'W';
    if (dy < -3 && (ax === 0 || ax === 3 || (ax === 6 && dy < -4))) return 'E';
    if ((ax > 9 && dy === 1) || (ax > 10 && dy === 4) || (ax === 9 && dy === 0)) return 'E';
    if (ax >= 3 && ax <= 9 && dy >= -2 && dy <= 4) return 'n';
    return dx > 8 && dy < -3 ? 'O' : 'N';
  },
};
function head(cx, cy, s, coat = CALICO) {
  for (const side of [-1, 1]) {
    // A twitch folds the right ear: shorter, and leaning out.
    const fold = side === 1 && s.ear ? 1 : 0;
    const tall = fold ? 6 : coat.earTall;
    for (let i = 0; i < tall; i++) {
      const y = cy - 5 - i, half = (tall - i) * 0.6, mid = cx + side * (8.5 + i * (fold ? 0.6 : 0.2));
      for (let x = Math.ceil(mid - half); x <= mid + half; x++) {
        const inner = i > 0 && i < tall - 3 && Math.abs(x - mid) < half - 1.3;
        px(x, y, inner ? 'P' : coat.earRim && i > tall - 5 ? coat.earRim : coat.ears[side < 0 ? 0 : 1]);
      }
    }
  }
  shape(cx - 14, cy - 9, cx + 14, cy + 9, (x, y) => (Math.abs(x - cx) / 14) ** 2.5 + (Math.abs(y - cy) / 9.3) ** 2.5 <= 1, (x, y) => coat.fur(x - cx, y - cy));
  flush();

  for (const side of [-1, 1]) {
    const ex = cx + side * 6, ey = cy + 1;
    // Closed eyes need a light line on the black patch.
    const line = coat.closed[side < 0 ? 0 : 1];
    if (s.eyes === 'open') {
      box(ex - 2, ey - 2, ex + 2, ey + 2, 'X', 1);
      box(ex - 1, ey - 2, ex + 1, ey + 1, coat.iris);
      box(ex + s.look, ey - 2, ex + s.look, ey + 1, 'X');
      px(ex - 1, ey - 2, 'W');
    } else if (s.eyes === 'half') {
      box(ex - 2, ey, ex + 2, ey, line);
      box(ex - 1, ey + 1, ex + 1, ey + 1, coat.iris);
      px(ex + s.look, ey + 1, 'X');
    } else {
      px(ex - 2, ey, line); px(ex + 2, ey, line);
      box(ex - 1, ey + 1, ex + 1, ey + 1, line);
    }
  }
  box(cx - 1, cy + 3, cx + 1, cy + 3, 'P'); px(cx, cy + 4, 'P');
  if (s.yawn) {
    const h = s.yawn * 4;
    box(cx - 2, cy + 5, cx + 2, cy + 4 + h, 'X', h > 2 ? 1 : 0);
    if (h > 2) box(cx - 1, cy + 3 + h, cx + 1, cy + 3 + h, 'P');
  } else {
    px(cx, cy + 5, 'X'); px(cx - 1, cy + 6, 'X'); px(cx - 2, cy + 6, 'X'); px(cx + 1, cy + 6, 'X'); px(cx + 2, cy + 6, 'X');
  }
  for (const side of [-1, 1]) for (const dy of [4, 6]) for (let i = 0; i < 4; i++) px(cx + side * (12 + i), cy + dy + (dy === 6 ? i >> 1 : 0), 'w');
  flush(false);
}
function paw(cx, cy, c = 'W') {
  ell(cx, cy, 4, 2.8, c); flush();
  px(cx - 1, cy + 2, 'X'); px(cx + 1, cy + 2, 'X'); px(cx - 1, cy + 1, 'X'); px(cx + 1, cy + 1, 'X'); flush(false);
}
// The tail is a chain of dots; wag bends it, more towards the tip.
function tail(x, y, angle, curl, wag, n = 20, tabby = false) {
  for (let i = 0; i < n; i++) {
    const c = tabby ? (i > n - 5 || i % 5 < 2 ? 'E' : 'N') : i > n - 5 ? 'K' : i % 10 < 5 ? 'O' : 'W';
    ell(x, y, 2.3, 2.3, c);
    const a = angle + curl * i + wag * (i / n) * 1.1;
    x += Math.cos(a); y += Math.sin(a);
  }
  flush();
}
function zzz(x, y, s) {
  if (s.eyes !== 'closed' || s.yawn) return;
  for (let n = 0; n < 2; n++) {
    const p = (s.t / 5000 + n / 2) % 1, z = n ? 3 : 4;
    if (p > 0.85) continue;
    const zx = Math.round(x + p * 9 + Math.sin(p * 9)), zy = Math.round(y - p * 13);
    for (let i = 0; i < z; i++) { px(zx + i, zy, 'Z'); px(zx + i, zy + z - 1, 'Z'); px(zx + z - 1 - i, zy + i, 'Z'); }
  }
  flush(false);
}
// Blanket patterns
const check = (x, y) => ((x >> 2) + (y >> 2)) % 2 ? 'B' : 'b';
const plaid = (x, y) => x % 12 === 0 || y % 10 === 0 ? 'C' : x % 12 > 7 || y % 10 > 6 ? 'r' : 'R';
const QUILT = ['B', 'R', 'V', 'o', 'b', 'r'];
const quilt = (x, y) => {
  const u = x % 10, v = y % 8, c = QUILT[(Math.floor(x / 10) * 2 + Math.floor(y / 8) * 3) % 6];
  return u === 0 || v === 0 ? 'X' : (u === 5 && v === 4) ? 'C' : c;
};

// ---- page shell ----
const button = (host, label, fn) => {
  const b = document.createElement('button');
  b.textContent = label; b.onclick = fn;
  document.getElementById(host).append(b);
  return b;
};
function fit() {
  const k = Math.min(innerWidth / 1920, innerHeight / 1080);
  document.getElementById('stage').style.transform = `translate(${(innerWidth - 1920 * k) / 2}px,${(innerHeight - 1080 * k) / 2}px) scale(${k})`;
}
addEventListener('resize', fit); fit();
let note = ''; // extra text after the date
function clock() {
  const d = new Date(), two = n => String(n).padStart(2, '0');
  document.getElementById('clock').textContent = `${two(d.getHours())}:${two(d.getMinutes())}`;
  document.getElementById('date').textContent = `${d.getMonth() + 1}月${d.getDate()}日 週${'日一二三四五六'[d.getDay()]}${note}`;
}
clock(); setInterval(clock, 1000);
