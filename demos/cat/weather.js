// Weather theatre: the cat walks, jumps and uses a prop; each weather is a looping list of steps.
// 210x80 grid. Everything outside is a function of time, so nothing is stored per particle.
const FLOOR = 76, SILL = 50, DOOR = 94; // DOOR: where the cat lands beside the bed
const WIN = { x0: 101, y0: 7, x1: 197, y1: 46 };
// ---- outside the window ----
function cloud(x, y, k, c) {
  ell(x, y, 13 * k, 3.5 * k, c); ell(x - 4 * k, y - 3 * k, 6 * k, 4 * k, c); ell(x + 5 * k, y - 2 * k, 5 * k, 3 * k, c);
}
function clouds(t, n, c) {
  for (let i = 0; i < n; i++) cloud(WIN.x0 - 16 + wrap(rand(i) * 130 + t / 1000 * (1 + rand(i + 9)), 130), 14 + rand(i + 4) * 14, 0.8 + rand(i + 2) * 0.5, c);
}
function skyline(lit) {
  for (let i = 0; i < 9; i++) {
    const x = WIN.x0 + i * 11, top = 32 + Math.floor(rand(i + 30) * 9);
    box(x, top, x + 8, WIN.y1, '7');
    if (lit) for (let n = 0; n < 4; n++) if (rand(i * 7 + n) > 0.5) px(x + 2 + (n % 2) * 4, top + 3 + (n >> 1) * 4, 'q');
  }
}
const SKY = {
  sun() { box(WIN.x0, WIN.y0, WIN.x1, WIN.y1, '2'); ell(178, 17, 6, 6, 'U'); skyline(false); },
  stars(t, s) {
    box(WIN.x0, WIN.y0, WIN.x1, WIN.y1, '1');
    for (let i = 0; i < 26; i++) if (Math.sin(t / 900 + i * 2) > -0.6) px(WIN.x0 + rand(i) * 96, WIN.y0 + rand(i + 50) * 26, i % 4 ? '5' : '6');
    ell(182, 17, 5, 5, 'C'); ell(179, 16, 4.6, 4.6, '1');
    if (s.star >= 0) for (let i = 0; i < 9; i++) px(172 - s.star * 60 + i, 10 + s.star * 20 - i * 0.35, i < 3 ? 'W' : '5');
    skyline(true);
  },
  partly(t) { box(WIN.x0, WIN.y0, WIN.x1, WIN.y1, '2'); ell(176, 17, 6, 6, 'U'); clouds(t, 3, '4'); skyline(false); },
  cloudy(t) { box(WIN.x0, WIN.y0, WIN.x1, WIN.y1, '2'); clouds(t, 7, '3'); skyline(true); },
  rain(t) {
    box(WIN.x0, WIN.y0, WIN.x1, WIN.y1, '1'); clouds(t, 4, '2'); skyline(true);
    for (let i = 0; i < 34; i++) {
      const y = WIN.y0 + wrap(rand(i) * 44 + t * (0.05 + rand(i + 3) * 0.02), 44), x = WIN.x0 + rand(i + 70) * 100 - (y - WIN.y0) * 0.15;
      for (let n = 0; n < 3; n++) px(x, y - n, i % 3 ? '4' : '5');
    }
  },
  storm(t, s) {
    SKY.rain(t);
    if (!s.flash) return;
    for (const [i, c] of layer) if (c === '1' || c === '2') layer.set(i, '4');
    let x = 170;
    for (let y = WIN.y0; y < 34; y++) { x += rand(y) > 0.5 ? 1 : -1; px(x, y, 'W'); }
  },
  snow(t) {
    box(WIN.x0, WIN.y0, WIN.x1, WIN.y1, '2'); skyline(true);
    for (let i = 0; i < 38; i++) {
      const y = WIN.y0 + wrap(rand(i) * 42 + t * (0.004 + rand(i + 3) * 0.004), 42);
      px(WIN.x0 + wrap(rand(i + 70) * 97 + Math.sin(t / 1400 + i) * 3, 97), y, '6');
    }
    shape(WIN.x0, 42, WIN.x1, WIN.y1, (x, y) => y > 44 + Math.sin(x / 7), '6');
  },
  fog(t) {
    box(WIN.x0, WIN.y0, WIN.x1, WIN.y1, '2'); skyline(true);
    for (let i = 0; i < 6; i++) ell(WIN.x0 + wrap(rand(i) * 150 + t / 700, 150) - 25, 13 + i * 6, 34, 2.6, i % 2 ? '3' : '4');
  },
};
function room(scene, s) {
  box(97, 3, 201, 50, 'T'); flush();
  SKY[scene.sky](s.t, s);
  // Whatever left the pane is cut off
  for (const i of [...layer.keys()]) {
    const x = i % W, y = Math.floor(i / W);
    if (x < WIN.x0 || x > WIN.x1 || y < WIN.y0 || y > WIN.y1) layer.delete(i);
  }
  flush(false);
  box(148, 7, 150, 46, 'T'); box(98, 3, 200, 8, (x, y) => y % 3 === 2 ? 'y' : 'Y'); flush(false);
  box(94, 50, 204, 53, (x, y) => y > 51 ? 't' : 'T'); flush();
  box(0, 77, 209, 78, '9');
  if (scene.sky === 'sun') shape(108, 70, 184, 78, (x, y) => x > 104 + (78 - y) * 1.6 && x < 172 + (78 - y) * 1.6, '8');
  flush(false);
}

function thing(o, s) {
  if (!o) return;
  if (o.type === 'yarn') {
    for (let x = Math.min(o.from, o.x); x < Math.max(o.from, o.x); x++) px(x, 75 + (Math.sin(x / 3) > 0.6 ? -1 : 0), 'Q');
    flush(false);
    ell(o.x, 71, 5, 5, (a, b) => wrap(a + b + Math.floor(o.x), 4) === 0 ? 'C' : 'Q'); flush();
  } else if (o.type === 'butterfly') {
    const open = Math.sin(s.t / 70) > 0 ? 4 : 1;
    box(o.x - open, o.y - 3, o.x - 1, o.y, 'M'); box(o.x + 1, o.y - 3, o.x + open, o.y, 'M');
    box(o.x - open + 1, o.y + 1, o.x + open - 1, o.y + 2, 'o'); box(o.x, o.y - 2, o.x, o.y + 2, 'E'); flush();
  } else if (o.type === 'drop') {
    ell(o.x, o.y, 1.4, 1.8, '6'); for (let i = 3; i < 12; i++) if (o.y - i > WIN.y0 + 2) px(o.x, o.y - i, '5'); flush(false);
  }
}

// ---- scripts ----
const out = more => jump(DOOR, FLOOR, more);
const home = (speed, more) => [walk(DOOR, speed, more), jump(46, 66, more)];

const SCENES = [
  { id: 'clear-day', zh: '晴', temp: 27, sky: 'sun', steps: [
    sleep(2500), yawn('bed'), out(), walk(140),
    hold('lie', 5500, { wear: 'glasses' }),
    hold('roll', 4500, { wear: 'glasses' }),
    hold('lie', 4000, { eyes: 'closed', asleep: true }),
    ...home()] },
  { id: 'clear-night', zh: '晴夜', temp: 20, sky: 'stars', wear: 'cap', steps: [
    hold('bed', 2000), out(), walk(126), jump(126, SILL),
    hold('sit', 6500, { fn: (p, s) => { s.look = 1; if (p > 0.4 && p < 0.62) s.star = (p - 0.4) / 0.22; s.ear = p > 0.62 && p < 0.65; } }),
    yawn('sit'), jump(118, FLOOR), ...home(), sleep(6000)] },
  { id: 'partly', zh: '多雲', temp: 24, sky: 'partly', steps: [
    hold('bed', 1500, { look: 1 }), out(), walk(118),
    hold('sit', 3800, { fn: (p, s) => { s.look = 1; s.thing = { type: 'butterfly', x: lerp(205, 146, p * 1.2) + Math.sin(p * 20) * 3, y: 52 + Math.sin(p * 14) * 5 }; } }),
    jump(146, FLOOR, { high: 22, fn: (p, s) => { s.thing = { type: 'butterfly', x: 146 + p * 12, y: 50 - p * 18 }; } }),
    hold('sit', 3200, { fn: (p, s) => { s.look = 1; s.bat = p < 0.4 ? patting(p, 5) : 0; s.thing = { type: 'butterfly', x: 158 + p * 40 + Math.sin(p * 25) * 3, y: 32 - p * 20 }; } }),
    hold('lie', 3000, { eyes: 'half' }), ...home()] },
  { id: 'cloudy', zh: '陰', temp: 21, sky: 'cloudy', steps: [
    yawn('bed'), out({ thing: { type: 'yarn', x: 132, from: 122 } }), walk(112, 22, { thing: { type: 'yarn', x: 132, from: 122 } }),
    hold('sit', 2600, { fn: (p, s) => { s.look = 1; s.bat = p < 0.6 ? 0.01 + patting(p, 3) * 0.3 : 0; s.thing = { type: 'yarn', x: lerp(132, 182, (p - 0.5) * 2), from: 122 }; } }),
    walk(162, 52, { thing: { type: 'yarn', x: 182, from: 122 } }),
    hold('sit', 2200, { fn: (p, s) => { s.look = 1; s.bat = 0.01 + patting(p, 3) * 0.4; s.thing = { type: 'yarn', x: 182 + Math.sin(p * 19) * 2, from: 122 }; } }),
    hold('lie', 5000, { eyes: 'closed', asleep: true, thing: { type: 'yarn', x: 192, from: 122 } }), ...home()] },
  { id: 'rain', zh: '雨', temp: 19, sky: 'rain', steps: [
    hold('bed', 1800, { look: 1 }), out(), walk(124, 20, { wear: 'umbrella' }),
    hold('sit', 3600, { wear: 'umbrella' }), jump(124, SILL),
    hold('sit', 8000, { fn: (p, s) => {
      const q = (p * 3) % 1; s.look = 1; s.bat = q > 0.45 && q < 0.75 ? patting(q, 5) * 0.8 + 0.01 : 0;
      s.thing = { type: 'drop', x: 143, y: lerp(10, 43, q) };
    } }),
    jump(116, FLOOR), ...home(), hold('bed', 2500, { cozy: true, eyes: 'half' })] },
  { id: 'storm', zh: '雷雨', temp: 18, sky: 'storm', steps: [
    hold('bed', 1200, { look: 1 }), out(), walk(134),
    hold('sit', 2000, { look: 1 }),
    hold('sit', 1300, { alarm: true, fn: (p, s) => { s.flash = strike(p); s.y -= Math.max(0, Math.sin(p * 4 * Math.PI)) * (p < 0.25 ? 9 : 0); s.tail = Math.sin(p * 60) * 0.5; } }),
    ...home(75),
    hold('bed', 5000, { hide: true, fn: (p, s) => { s.flash = strike(p - 0.4); s.eyes = p > 0.4 && p < 0.55 ? 'closed' : 'open'; s.look = Math.sin(p * 12) > 0 ? 1 : -1; } }),
    hold('bed', 3500, { hide: true, peek: 1, look: 1 }),
    hold('bed', 2500, { cozy: true })] },
  { id: 'snow', zh: '雪', temp: 3, sky: 'snow', wear: 'scarf', steps: [
    hold('bed', 2500, { cozy: true, look: 1 }), out(), walk(124), jump(124, SILL),
    hold('sit', 6500, { fn: (p, s) => { s.look = Math.sin(p * 14) > -0.3 ? 1 : 0; s.bat = p > 0.35 && p < 0.7 ? patting(p, 6) + 0.01 : 0; } }),
    jump(116, FLOOR),
    hold('sit', 1800, { eyes: 'closed', fn: (p, s) => { s.x += Math.sin(p * 90) > 0 ? 1 : 0; } }),
    ...home(48), hold('bed', 7000, { cozy: true, eyes: 'closed', asleep: true })] },
  { id: 'fog', zh: '霧', temp: 16, sky: 'fog', wear: 'lantern', steps: [
    hold('bed', 1500, { eyes: 'half', wear: null }), out(), walk(150, 14),
    hold('sit', 4500, { fn: (p, s) => { s.eyes = p < 0.3 ? 'half' : 'open'; s.look = Math.sin(p * 9) > 0 ? 1 : -1; } }),
    walk(172, 14), hold('sit', 2500, { eyes: 'half' }), ...home(20), { ...sleep(3500), wear: null }] },
];

// ---- playback ----
let scene, index, elapsed, now = 0, pos;
function select(i) {
  scene = SCENES[i]; index = 0; elapsed = 0;
  pos = { x: 46, y: 66, face: 1, fromX: 46, fromY: 66 };
  tabs.forEach((b, n) => b.classList.toggle('on', n === i));
  note = `　${scene.zh} ${scene.temp}°`; clock(); // sample temperature
}
function advance(dt) {
  now += dt; elapsed += dt;
  const step = scene.steps[index];
  let done = elapsed >= step.ms;
  if ('walk' in step) {
    const d = step.walk - pos.x, move = step.speed * dt / 1000;
    if (d) pos.face = Math.sign(d);
    done = Math.abs(d) <= move;
    pos.x = done ? step.walk : pos.x + pos.face * move;
  } else if (step.jump) {
    const p = Math.min(1, elapsed / step.ms), [x, y] = step.jump;
    if (x !== pos.fromX) pos.face = Math.sign(x - pos.fromX);
    pos.x = lerp(pos.fromX, x, p);
    pos.y = lerp(pos.fromY, y, p) - Math.sin(p * Math.PI) * (step.high ?? 14);
    if (done) [pos.x, pos.y] = [x, y];
  }
  if (!done) return;
  index = (index + 1) % scene.steps.length; elapsed = 0;
  pos.fromX = pos.x; pos.fromY = pos.y;
  // In the bed the cat faces the room; on the floor or sill, a hold keeps its direction.
  if (scene.steps[index].pose === 'bed') pos.face = 1;
}
function draw() {
  const step = scene.steps[index], p = step.ms ? elapsed / step.ms : 0;
  const s = {
    t: now, x: pos.x, y: pos.y, face: pos.face, phase: pos.x * pos.face / 3.2, air: !!step.jump, pose: step.pose ?? 'walk',
    breath: Math.sin(now / 4200 * Math.PI * 2) > 0 ? 1 : 0, tail: Math.sin(now / 700) * 0.35,
    eyes: step.eyes ?? (now % 4300 < 160 ? 'closed' : 'open'), look: step.look ?? (step.pose ? 0 : pos.face), ear: now % 9100 < 200, yawn: 0,
    wear: step.wear !== undefined ? step.wear : scene.wear, cozy: step.cozy, hide: step.hide, peek: step.peek ?? 0,
    asleep: step.asleep, alarm: step.alarm, bat: 0, thing: step.thing, flash: false, star: -1,
  };
  step.fn?.(p, s);
  g.clearRect(0, 0, W, H);
  room(scene, s);
  bedBack();
  const inBed = s.pose === 'bed';
  if (inBed) cat(s);
  bedFront(s);
  if (s.thing?.type === 'drop') thing(s.thing, s);
  if (!inBed) cat(s);
  if (s.thing?.type !== 'drop') thing(s.thing, s);
}

const tabs = SCENES.map((c, i) => button('scenes', `${i + 1} ${c.zh}`, () => select(i)));
const query = new URLSearchParams(location.search);
select(Math.max(0, SCENES.findIndex(c => c.id === query.get('k'))));
if (query.has('clean')) document.body.classList.add('clean');
addEventListener('keydown', e => {
  const i = SCENES.indexOf(scene), n = SCENES.length;
  if (e.key >= '1' && e.key <= String(n)) select(Number(e.key) - 1);
  if (e.key === 'ArrowRight') select((i + 1) % n);
  if (e.key === 'ArrowLeft') select((i + n - 1) % n);
  if (e.key.toLowerCase() === 'h') document.body.classList.toggle('clean');
});
const TICK = 80; // about 12 fps
const pinnedAt = query.has('t') ? Number(query.get('t')) : null; // ?t=6000 holds the frame 6 s in
if (pinnedAt !== null) for (let t = 0; t < pinnedAt; t += TICK) advance(TICK);
draw();
if (pinnedAt === null) setInterval(() => { if (!document.hidden) { advance(TICK); draw(); } }, TICK);
