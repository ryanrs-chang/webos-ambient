// The cat lives on the clock: it walks on top of the digits, its bed stands to the right, and the weather fills the
// whole screen (demos/weather/v1-cinematic.html?embed in an iframe). Units are cat pixels (CELL screen pixels).
const BASELINE = 443; // px, same as the svg text's y
const sky = document.getElementById('sky'), group = document.getElementById('group');
const query = new URLSearchParams(location.search);
const pinnedAt = query.has('t') ? Number(query.get('t')) : null; // ?t=6000 holds the frame 6 s in
const TICK = 80;
let at; // measured from the font: digit centres and edges, clock top, bed position

function measure() {
  const text = document.getElementById('clock'), m = document.createElement('canvas').getContext('2d');
  m.font = '200 300px "Ambient Sans"';
  const slot = i => { const r = text.getExtentOfChar(i); return [r.x / CELL, (r.x + r.width) / CELL]; };
  const mid = i => (slot(i)[0] + slot(i)[1]) / 2;
  const right = slot(4)[1];
  at = {
    top: Math.round((BASELINE - m.measureText('5').actualBoundingBoxAscent) / CELL),
    d: [mid(0), mid(1), mid(3), mid(4)],
    gap: [slot(2)[0] - 4, slot(2)[1] + 4], // either side of the colon
    edge: right - 12,
    bedX: Math.round(right + 5), floor: Math.round(BASELINE / CELL),
  };
  at.bed = [at.bedX + 46, at.floor - 10];
  document.getElementById('date').style.width = `${right * CELL}px`;
}

// ---- small things around the cat ----
function thing(o) {
  if (o.type === 'yarn') {
    ell(o.x, o.y - 5, 5, 5, (a, b) => wrap(a + b + Math.floor(o.x), 4) === 0 ? 'C' : 'Q'); flush();
  } else if (o.type === 'puff') {
    // A small cloud; once batted it breaks into bits that drift apart
    if (!o.burst) { ell(o.x, o.y, 11, 4, '5'); ell(o.x - 3, o.y - 3, 5, 4, '5'); ell(o.x + 4, o.y - 2, 4, 3, '6'); flush(false); return; }
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7, r = 5 + o.burst * 16, size = 3 * (1 - o.burst);
      if (size > 0.6) ell(o.x + Math.cos(a) * r, o.y - 2 + Math.sin(a) * r * 0.6, size, size * 0.7, '5');
    }
    flush(false);
  }
}
function splashes(s) { // rain bouncing off the umbrella
  const x = s.x + s.face * (s.pose === 'walk' ? 21 : 9), top = s.y - (s.pose === 'walk' ? 37 : 40);
  for (let i = 0; i < 6; i++) {
    const n = Math.floor(s.t / 320 + i * 0.37), p = (s.t / 320 + i * 0.37) % 1, u = rand(n * 7 + i) * 2 - 1;
    const px0 = x + u * 21, y0 = top - 11 * Math.sqrt(1 - u * u) - 1;
    px(px0 - p * 3, y0 - Math.sin(p * 3) * 3, '6'); px(px0 + p * 3, y0 - Math.sin(p * 3) * 3, '5');
  }
  for (const side of [-1, 1]) px(x + side * 23, top + ((s.t / 45) % 26), '5');
  flush(false);
}

// ---- scripts, built from the measured positions ----
// go() walks along the digits and hops over the colon when it is in the way.
function script(build) {
  const steps = []; let x = null;
  const api = {
    hold: (pose, ms, more) => { steps.push(hold(pose, ms, more)); return api; },
    add: (...list) => { steps.push(...list); return api; },
    up: more => { x = at.edge; steps.push(jump(x, at.top, { ms: 850, high: 16, ...more })); return api; },
    go: (to, speed, more) => {
      const [l, r] = at.gap;
      if (x > r && to < l) steps.push(walk(r, speed, more), jump(l, at.top, { ms: 480, high: 9, ...more }));
      else if (x < l && to > r) steps.push(walk(l, speed, more), jump(r, at.top, { ms: 480, high: 9, ...more }));
      steps.push(walk(to, speed, more)); x = to; return api;
    },
    down: (speed, more) => api.go(at.edge, speed, more).add(jump(...at.bed, { ms: 800, high: 12, ...more })),
  };
  build(api);
  return steps;
}
const SCENES = [
  { id: 'clear-day', zh: '晴', temp: 27, build: c => c
    .add(yawn('bed')).up().go(at.d[1] + 6)
    .hold('lie', 7000, { wear: 'glasses', hang: true })
    .hold('roll', 4500, { wear: 'glasses', hang: true })
    .hold('lie', 4000, { eyes: 'closed', asleep: true, hang: true }).down() },
  { id: 'clear-night', zh: '晴夜', temp: 20, wear: 'cap', build: c => c
    .up().go(at.d[2])
    .hold('sit', 2500, { look: 1 }).hold('sit', 3500, { sky: 'shoot', fn: (p, s) => { s.look = p < 0.25 ? 1 : p < 0.6 ? -1 : 0; s.ear = p > 0.3 && p < 0.4; } })
    .hold('sit', 3000, { look: -1 }).add(yawn('sit')).down() },
  { id: 'partly', sky: 'partly', zh: '多雲', temp: 24, build: c => c
    .up().go(at.d[1])
    .hold('sit', 4200, { fn: (p, s) => { s.look = -1; s.face = -1; s.thing = { type: 'puff', x: at.d[1] - lerp(90, 20, p), y: at.top - 30 + Math.sin(p * 9) * 2 }; s.bat = p > 0.7 ? patting((p - 0.7) / 0.3, 1.5) : 0; } })
    .hold('sit', 1600, { fn: (p, s) => { s.look = -1; s.face = -1; s.bat = p < 0.25 ? 1 - p * 4 : 0; s.thing = { type: 'puff', x: at.d[1] - 20, y: at.top - 30, burst: Math.max(0.01, p) }; } })
    .hold('sit', 2500).hold('lie', 4500, { hang: true, eyes: 'half' }).down() },
  { id: 'cloudy', sky: 'overcast', zh: '陰', temp: 21, build: c => {
    const from = at.d[2] - 4, off = at.edge + 14, yarn = x => ({ type: 'yarn', x, y: at.top });
    c.up({ thing: yarn(at.d[1]) }).go(at.d[0] + 6, 24, { thing: yarn(at.d[1]) })
      .hold('sit', 900, { fn: (p, s) => { s.face = 1; s.look = 1; s.thing = yarn(at.d[1]); } })
      .go(at.d[1] - 18, 24, { thing: yarn(at.d[1]) })
      // Bat it over the colon, then run after it and off the end into the bed
      .hold('sit', 1800, { fn: (p, s) => { s.look = 1; s.bat = p < 0.6 ? 0.01 + patting(p, 3) * 0.3 : 0; const q = lerp(0, 1, (p - 0.45) * 1.8); s.thing = { type: 'yarn', x: lerp(at.d[1], from, q), y: at.top - Math.sin(q * Math.PI) * 10 }; } })
      .go(from - 18, 50, { thing: yarn(from) })
      .hold('sit', 2600, { fn: (p, s) => {
        s.look = 1; s.bat = p < 0.4 ? 0.01 + patting(p, 5) * 0.3 : 0;
        const roll = lerp(0, 1, (p - 0.35) * 2.6), fall = lerp(0, 1, (p - 0.73) * 4);
        s.thing = { type: 'yarn', x: lerp(from, off, roll) + fall * (at.bedX + 24 - off), y: at.top + fall * fall * (at.floor - 16 - at.top) };
      } })
      .hold('sit', 1100, { alarm: true, look: 1, thing: { type: 'yarn', x: at.bedX + 24, y: at.floor - 16 } })
      .down(52, { thing: { type: 'yarn', x: at.bedX + 24, y: at.floor - 16 } })
      .hold('bed', 5000, { eyes: 'closed', asleep: true, thing: { type: 'yarn', x: at.bedX + 66, y: at.floor - 18 } });
  } },
  { id: 'rain', zh: '雨', temp: 19, build: c => c
    .hold('bed', 1500, { look: -1 }).up({ wear: 'umbrella' }).go(at.d[0], 17, { wear: 'umbrella' })
    .hold('sit', 4500, { wear: 'umbrella', fn: (p, s) => { s.face = 1; } })
    .down(17, { wear: 'umbrella' }).hold('bed', 2500, { cozy: true, eyes: 'half' }) },
  { id: 'storm', zh: '雷雨', temp: 18, build: c => c
    .up().go(at.d[1]).hold('sit', 1800, { look: -1 })
    .hold('sit', 1300, { sky: 'bolt', alarm: true, fn: (p, s) => { s.y -= p < 0.25 ? Math.sin(p * 4 * Math.PI) * 10 : 0; s.x += Math.sin(p * 90) > 0 ? 1 : 0; s.tail = Math.sin(p * 60) * 0.5; } })
    .down(80)
    .hold('bed', 2500, { hide: true, fn: (p, s) => { s.look = Math.sin(p * 12) > 0 ? 1 : -1; } })
    .hold('bed', 2500, { hide: true, sky: 'bolt', fn: (p, s) => { s.eyes = p < 0.4 ? 'closed' : 'open'; } })
    .hold('bed', 3500, { hide: true, peek: 1, look: -1 }).hold('bed', 2500, { cozy: true }) },
  { id: 'snow', zh: '雪', temp: 3, wear: 'scarf', build: c => c
    .hold('bed', 2000, { cozy: true, look: -1 }).up().go(at.d[1])
    .hold('sit', 8000, { fn: (p, s) => { s.snow = p; s.look = Math.sin(p * 14) > 0 ? -1 : 0; } })
    .hold('sit', 1500, { eyes: 'closed', fn: (p, s) => {
      s.x += Math.sin(p * 70) > 0 ? 1 : -1; s.snow = Math.max(0, 1 - p * 2.5);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI, r = 14 + p * 22; if (p < 0.85) s.bits.push([s.x + Math.cos(a) * r, s.y - 30 - Math.sin(a) * r * 0.6 + p * p * 22]); }
    } })
    .hold('sit', 1500).down(40).hold('bed', 5000, { cozy: true, eyes: 'closed', asleep: true }) },
  { id: 'fog', zh: '霧', temp: 16, wear: 'lantern', build: c => c
    .up().go(at.d[0] + 4, 13).hold('sit', 4000, { fn: (p, s) => { s.look = Math.sin(p * 9) > 0 ? 1 : -1; s.face = 1; } }).down(13) },
];

// ---- playback ----
let scene, steps, index, elapsed, now = 0, pos, hop = -1e4, zone = 4;
const tell = message => sky.contentWindow?.postMessage(message, '*');
const skyOf = c => c.sky ?? c.id;
function select(i) {
  scene = SCENES[i];
  // Each loop starts with a nap: a few seconds here, minutes on the TV
  steps = [{ ...sleep(4000), wear: scene.id === 'clear-night' ? 'cap' : null, nap: true }, ...script(scene.build)];
  index = 0; elapsed = 0;
  pos = { x: at.bed[0], y: at.bed[1], face: -1, fromX: at.bed[0], fromY: at.bed[1] };
  tabs.forEach((b, n) => b.classList.toggle('on', n === i));
  note = `　${scene.zh} ${scene.temp}°`; clock(); // sample temperature
  tell(skyOf(scene));
}
function advance(dt) {
  now += dt; elapsed += dt;
  const step = steps[index];
  let done = elapsed >= step.ms;
  if ('walk' in step) {
    const d = step.walk - pos.x, move = (step.speed ?? 22) * dt / 1000;
    if (d) pos.face = Math.sign(d);
    done = Math.abs(d) <= move;
    pos.x = done ? step.walk : pos.x + pos.face * move;
  } else if (step.jump) {
    const p = Math.min(1, elapsed / step.ms), [x, y] = step.jump;
    if (x !== pos.fromX) pos.face = Math.sign(x - pos.fromX);
    pos.x = lerp(pos.fromX, x, p);
    pos.y = lerp(pos.fromY, y, p) - Math.sin(p * Math.PI) * step.high;
    if (done) [pos.x, pos.y] = [x, y];
  }
  if (!done) return;
  index = (index + 1) % steps.length; elapsed = 0;
  pos.fromX = pos.x; pos.fromY = pos.y;
  if (steps[index].sky) tell(steps[index].sky);
}
function draw() {
  const step = steps[index], p = step.ms ? Math.min(1, elapsed / step.ms) : 0;
  const s = {
    t: now, x: pos.x, y: pos.y, face: pos.face, phase: pos.x * pos.face / 3.2, air: !!step.jump, pose: step.pose ?? 'walk',
    breath: Math.sin(now / 4200 * Math.PI * 2) > 0 ? 1 : 0, tail: Math.sin(now / 700) * 0.35,
    eyes: step.eyes ?? (now % 4300 < 160 ? 'closed' : 'open'), look: step.look ?? (step.pose ? 0 : pos.face), ear: now % 9100 < 200, yawn: 0,
    wear: step.wear !== undefined ? step.wear : scene.wear, cozy: step.cozy, hide: step.hide, peek: step.peek ?? 0,
    asleep: step.asleep, alarm: step.alarm, hang: step.hang, bat: 0, thing: step.thing, snow: 0, bits: [],
  };
  step.fn?.(p, s);
  const inBed = s.pose === 'bed';
  // The minute rolled over under its feet
  if (!inBed && !s.air && now - hop < 500) { s.y -= Math.sin((now - hop) / 500 * Math.PI) * 6; s.eyes = 'open'; s.look = 0; }
  g.clearRect(0, 0, W, H);
  const atBed = fn => { ox = at.bedX; oy = at.floor - 76; fn(); ox = 0; oy = 0; };
  atBed(() => { bedBack(); if (inBed) cat(s); bedFront(s); });
  if (s.thing) thing(s.thing);
  if (!inBed) {
    // In fog the cat fades with distance from the bed
    if (scene.id === 'fog') g.globalAlpha = lerp(0.3, 1, (s.x - at.d[0]) / (at.d[2] - at.d[0]));
    cat(s);
    g.globalAlpha = 1;
    if (s.wear === 'umbrella') splashes(s);
    for (const [x, y] of s.bits) px(x, y, '6');
    flush(false);
  }
}

// ---- burn-in: the whole group moves to another part of the screen, only while the cat naps ----
function place() {
  const u = [0.04, 0.5, 0.96][zone % 3], v = [0.05, 0.5, 0.9][Math.floor(zone / 3)];
  group.style.transform = `translate(${Math.round(60 + u * (1920 - (at.bedX + 84) * CELL - 120))}px,${Math.round(-20 + v * (1080 - 560))}px)`;
}
function relocate() {
  group.classList.add('away');
  setTimeout(() => { zone = (zone + 1 + Math.floor(Math.random() * 8)) % 9; place(); group.classList.remove('away'); }, 850);
}
let movedAt = 0, minute = new Date().getMinutes();

let tabs = [];
document.fonts.load('200 300px "Ambient Sans"', '0123456789:').then(() => {
  measure();
  tabs = SCENES.map((c, i) => button('scenes', `${i + 1} ${c.zh}`, () => select(i)));
  button('acts', '跳過睡覺', () => { if (steps[index].nap) elapsed = steps[index].ms; });
  button('acts', '換位置', relocate);
  button('acts', CELL === 3 ? '貓放大一點' : '貓縮小一點', () => {
    location.search = `?k=${scene.id}&size=${CELL === 3 ? 4 : 3}`;
  });
  const first = Math.max(0, SCENES.findIndex(c => c.id === (query.get('k') ?? 'rain')));
  sky.src = `../weather/v1-cinematic.html?embed&clean&k=${skyOf(SCENES[first])}`;
  place(); select(first);
  if (query.has('clean')) document.body.classList.add('clean');
  addEventListener('keydown', e => {
    const i = SCENES.indexOf(scene), n = SCENES.length;
    if (e.key >= '1' && e.key <= String(n)) select(Number(e.key) - 1);
    if (e.key === 'ArrowRight') select((i + 1) % n);
    if (e.key === 'ArrowLeft') select((i + n - 1) % n);
    if (e.key.toLowerCase() === 'h') document.body.classList.toggle('clean');
  });
  if (pinnedAt !== null) for (let t = 0; t < pinnedAt; t += TICK) advance(TICK);
  draw();
  if (pinnedAt !== null) return;
  setInterval(() => {
    if (document.hidden) return;
    advance(TICK); draw();
    const m = new Date().getMinutes();
    if (m !== minute) { minute = m; hop = now; }
    if (steps[index].nap && now - movedAt > 60000) { movedAt = now; relocate(); }
  }, TICK);
});
