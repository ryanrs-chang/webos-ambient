// The pixel-art cat, its bed and the small things around it, ported from demos/cat (shared.js, actor.js, clock.js).
// Everything is drawn from shapes into a layer of cells; flushing a layer gives it a dark outline. Drawing goes to
// a minimal sink in cell units, so tests need no DOM; the layer buffer belongs to a painter and is reused.

/** One cat cell is this many screen px. */
export const CAT_CELL = 3;

export const PALETTE = {
  W: "#969087", // white fur
  w: "#716b64", // white fur, shade
  O: "#a06430", // orange fur
  X: "#120f10", // outline, closed eyes
  P: "#a0686a", // nose, inner ear, beans
  e: "#7f8e62", // grey-green iris
  N: "#75604a", // tabby brown
  n: "#8b7459", // tabby light brown
  E: "#33291f", // tabby stripes
  D: "#2a1817", // bed inside
  B: "#3f5570", // blanket
  b: "#2f4056", // blanket shade
  C: "#8b8474", // cream
  T: "#6a4a30", // timber
  A: "#74582f", // cave bed suede
  a: "#584222", // suede shade
  F: "#8f8a84", // fleece
  f: "#6f6a66", // fleece shade
  Q: "#8e3f38", // scarf, umbrella and yarn
  U: "#8a7434", // lantern glow
  Z: "#6c7a8c", // zzz
  "5": "#55667c", // rain, cloud
  "6": "#7d8794", // snow, cloud light
  "8": "#2a2418", // lantern halo
} as const;

type Key = keyof typeof PALETTE;
const KEYS = Object.keys(PALETTE) as Key[];
const COLORS = KEYS.map((k) => PALETTE[k]);
/** Cell value per palette key; 0 is an empty cell. */
const CODE = Object.fromEntries(KEYS.map((k, i) => [k, i + 1])) as Record<Key, number>;

export interface CellSink {
  fillStyle: string | CanvasGradient | CanvasPattern;
  globalAlpha: number;
  fillRect(x: number, y: number, w: number, h: number): void;
}

export type Pose = "walk" | "sit" | "lie" | "roll" | "bed";
export type Wear = "glasses" | "scarf" | "cap" | "umbrella" | "lantern" | null;
export type Eyes = "open" | "half" | "closed";
export type Thing =
  | { type: "yarn"; x: number; y: number }
  /** A small cloud; `burst` (0..1) is how far its bits have drifted after being batted. */
  | { type: "puff"; x: number; y: number; burst?: number };

/** Everything about the cat in one frame. Positions are cells on the canvas; `y` is where its feet are. */
export interface CatState {
  /** Animation time, ms. */
  t: number;
  x: number;
  y: number;
  face: 1 | -1;
  /** Walk cycle, radians. */
  phase: number;
  /** In the middle of a jump. */
  air: boolean;
  pose: Pose;
  breath: number;
  tail: number;
  eyes: Eyes;
  /** Pupil offset, -1..1. */
  look: number;
  /** The right ear is twitching. */
  ear: boolean;
  /** How far the mouth is open, 0..1. */
  yawn: number;
  wear: Wear;
  /** In bed: the blanket is pulled right up. */
  cozy?: boolean;
  /** In bed: the whole cat is under the blanket. */
  hide?: boolean;
  /** How far it peeks out from under the blanket, 0..1. */
  peek: number;
  asleep?: boolean;
  alarm?: boolean;
  /** Lying: the tail hangs over the edge. */
  hang?: boolean;
  /** Reach of a batting paw, 0..1. */
  bat: number;
  thing?: Thing;
  /** Snow piled on the head, 0..1. */
  snow: number;
  /** Cells of snow being shaken off. */
  bits: [number, number][];
}

/** Where the bed stands: its left edge and the floor it sits on, in cells. */
export interface Bed {
  x: number;
  floor: number;
}

type Inside = (x: number, y: number) => boolean;
type Paint = Key | ((x: number, y: number) => Key | null);

// +0.4: no one-pixel nubs at the poles
const inEll = (x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean =>
  ((x - cx) / (rx + 0.4)) ** 2 + ((y - cy) / (ry + 0.4)) ** 2 <= 1;

class Painter {
  /** The layer being built, one cell per canvas cell. */
  readonly cells: Uint8Array;
  /** How many cells (or outlines) fell outside the canvas since creation. */
  clipped = 0;
  /** Drawing origin, so the bed's drawing code can be placed anywhere. */
  ox = 0;
  oy = 0;
  sink: CellSink | null = null;
  private minX = Infinity;
  private minY = Infinity;
  private maxX = -1;
  private maxY = -1;

  constructor(
    readonly cols: number,
    readonly rows: number,
  ) {
    this.cells = new Uint8Array(cols * rows);
  }

  px(x: number, y: number, key: Key): void {
    const cx = Math.round(x) + this.ox;
    const cy = Math.round(y) + this.oy;
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) {
      this.clipped++;
      return;
    }
    this.cells[cy * this.cols + cx] = CODE[key];
    if (cx < this.minX) this.minX = cx;
    if (cx > this.maxX) this.maxX = cx;
    if (cy < this.minY) this.minY = cy;
    if (cy > this.maxY) this.maxY = cy;
  }

  shape(x0: number, y0: number, x1: number, y1: number, inside: Inside, paint: Paint): void {
    for (let y = Math.floor(y0); y <= y1; y++) {
      for (let x = Math.floor(x0); x <= x1; x++) {
        if (!inside(x, y)) continue;
        const key = typeof paint === "function" ? paint(x, y) : paint;
        if (key) this.px(x, y, key);
      }
    }
  }

  ell(cx: number, cy: number, rx: number, ry: number, paint: Paint): void {
    this.shape(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => inEll(x, y, cx, cy, rx, ry), paint);
  }

  /** A box with 45-degree cut corners. */
  box(x0: number, y0: number, x1: number, y1: number, paint: Paint, cut = 0): void {
    this.shape(x0, y0, x1, y1, (x, y) => Math.min(x - x0, x1 - x) + Math.min(y - y0, y1 - y) >= cut, paint);
  }

  /** Sends the layer to the sink, one rect per horizontal run of a colour, and empties it. */
  flush(outline = true): void {
    const { sink, cells, cols, rows, minX, minY, maxX, maxY } = this;
    if (maxX < 0 || !sink) return;
    if (outline && (minX === 0 || minY === 0 || maxX === cols - 1 || maxY === rows - 1)) this.clipped++;
    const grow = outline ? 1 : 0;
    const x0 = Math.max(0, minX - grow);
    const x1 = Math.min(cols - 1, maxX + grow);
    const y1 = Math.min(rows - 1, maxY + grow);
    for (let y = Math.max(0, minY - grow); y <= y1; y++) {
      let run = 0;
      let start = x0;
      // One step past the end closes the last run.
      for (let x = x0; x <= x1 + 1; x++) {
        let code = 0;
        if (x <= x1) {
          const i = y * cols + x;
          code = cells[i];
          if (
            !code &&
            outline &&
            ((x > 0 && cells[i - 1]) || (x < cols - 1 && cells[i + 1]) || cells[i - cols] || cells[i + cols])
          ) {
            code = CODE.X;
          }
        }
        if (code === run) continue;
        if (run) {
          sink.fillStyle = COLORS[run - 1];
          sink.fillRect(start, y, x - start, 1);
        }
        run = code;
        start = x;
      }
    }
    for (let y = minY; y <= maxY; y++) cells.fill(0, y * cols + minX, y * cols + maxX + 1);
    this.minX = Infinity;
    this.minY = Infinity;
    this.maxX = -1;
    this.maxY = -1;
  }
}

export type CatPainter = Painter;

export function createPainter(cols: number, rows: number): CatPainter {
  return new Painter(cols, rows);
}

const rand = (n: number): number => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};
const wrap = (v: number, n: number): number => ((v % n) + n) % n;

// ---- cat parts ----

const EAR_TALL = 11;

/** Tabby calico: striped forehead, a white blaze widening into a white muzzle. */
function headFur(dx: number, dy: number): Key {
  const ax = Math.abs(dx);
  if (dy >= -3 && ax < 1.2 + Math.max(0, dy) * 1.1) return dy > 7 ? "w" : "W";
  if (dy > 5) return dy > 7 ? "w" : "W";
  if (dy < -3 && (ax === 0 || ax === 3 || (ax === 6 && dy < -4))) return "E";
  if ((ax > 9 && dy === 1) || (ax > 10 && dy === 4) || (ax === 9 && dy === 0)) return "E";
  if (ax >= 3 && ax <= 9 && dy >= -2 && dy <= 4) return "n";
  return dx > 8 && dy < -3 ? "O" : "N";
}

function head(p: Painter, cx: number, cy: number, s: CatState): void {
  for (const side of [-1, 1]) {
    // A twitch folds the right ear: shorter, and leaning out.
    const fold = side === 1 && s.ear;
    const tall = fold ? 6 : EAR_TALL;
    for (let i = 0; i < tall; i++) {
      const y = cy - 5 - i;
      const half = (tall - i) * 0.6;
      const mid = cx + side * (8.5 + i * (fold ? 0.6 : 0.2));
      for (let x = Math.ceil(mid - half); x <= mid + half; x++) {
        const inner = i > 0 && i < tall - 3 && Math.abs(x - mid) < half - 1.3;
        p.px(x, y, inner ? "P" : i > tall - 5 ? "O" : "N");
      }
    }
  }
  p.shape(
    cx - 14,
    cy - 9,
    cx + 14,
    cy + 9,
    (x, y) => (Math.abs(x - cx) / 14) ** 2.5 + (Math.abs(y - cy) / 9.3) ** 2.5 <= 1,
    (x, y) => headFur(x - cx, y - cy),
  );
  p.flush();

  for (const side of [-1, 1]) {
    const ex = cx + side * 6;
    const ey = cy + 1;
    if (s.eyes === "open") {
      p.box(ex - 2, ey - 2, ex + 2, ey + 2, "X", 1);
      p.box(ex - 1, ey - 2, ex + 1, ey + 1, "e");
      p.box(ex + s.look, ey - 2, ex + s.look, ey + 1, "X");
      p.px(ex - 1, ey - 2, "W");
    } else if (s.eyes === "half") {
      p.box(ex - 2, ey, ex + 2, ey, "X");
      p.box(ex - 1, ey + 1, ex + 1, ey + 1, "e");
      p.px(ex + s.look, ey + 1, "X");
    } else {
      p.px(ex - 2, ey, "X");
      p.px(ex + 2, ey, "X");
      p.box(ex - 1, ey + 1, ex + 1, ey + 1, "X");
    }
  }
  p.box(cx - 1, cy + 3, cx + 1, cy + 3, "P");
  p.px(cx, cy + 4, "P");
  if (s.yawn) {
    const h = s.yawn * 4;
    p.box(cx - 2, cy + 5, cx + 2, cy + 4 + h, "X", h > 2 ? 1 : 0);
    if (h > 2) p.box(cx - 1, cy + 3 + h, cx + 1, cy + 3 + h, "P");
  } else {
    p.px(cx, cy + 5, "X");
    for (const dx of [-1, -2, 1, 2]) p.px(cx + dx, cy + 6, "X");
  }
  for (const side of [-1, 1]) {
    for (const dy of [4, 6]) {
      for (let i = 0; i < 4; i++) p.px(cx + side * (12 + i), cy + dy + (dy === 6 ? i >> 1 : 0), "w");
    }
  }
  p.flush(false);
}

function paw(p: Painter, cx: number, cy: number): void {
  p.ell(cx, cy, 4, 2.8, "W");
  p.flush();
  p.px(cx - 1, cy + 2, "X");
  p.px(cx + 1, cy + 2, "X");
  p.px(cx - 1, cy + 1, "X");
  p.px(cx + 1, cy + 1, "X");
  p.flush(false);
}

/** A front leg reaching out from the shoulder, as a chain of dots. */
function arm(p: Painter, x0: number, y0: number, x1: number, y1: number): void {
  for (let i = 0; i <= 10; i++) p.ell(x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10, 2.3, 2.3, "W");
  p.flush();
}

/** The tail is a chain of dots; wag bends it, more towards the tip. */
function tail(p: Painter, x: number, y: number, angle: number, curl: number, wag: number, n: number): void {
  let tx = x;
  let ty = y;
  for (let i = 0; i < n; i++) {
    p.ell(tx, ty, 2.3, 2.3, i > n - 5 || i % 5 < 2 ? "E" : "N");
    const a = angle + curl * i + wag * (i / n) * 1.1;
    tx += Math.cos(a);
    ty += Math.sin(a);
  }
  p.flush();
}

function zzz(p: Painter, x: number, y: number, s: CatState): void {
  if (s.eyes !== "closed" || s.yawn) return;
  for (let n = 0; n < 2; n++) {
    const at = (s.t / 5000 + n / 2) % 1;
    const z = n ? 3 : 4;
    if (at > 0.85) continue;
    const zx = Math.round(x + at * 9 + Math.sin(at * 9));
    const zy = Math.round(y - at * 13);
    for (let i = 0; i < z; i++) {
      p.px(zx + i, zy, "Z");
      p.px(zx + i, zy + z - 1, "Z");
      p.px(zx + z - 1 - i, zy + i, "Z");
    }
  }
  p.flush(false);
}

const check = (x: number, y: number): Key => (((x >> 2) + (y >> 2)) % 2 ? "B" : "b");

// ---- bed, drawn for a floor at y = 76 ----

const lip = (x: number): number => 59 + 3 * (1 - ((x - 42) / 40) ** 2);

function bedBack(p: Painter): void {
  p.ell(42, 48, 38, 26, "A");
  p.flush();
  p.ell(42, 47, 32, 20, (x, y) => ((x * 7 + y * 11) % 13 < 2 ? "f" : "F"));
  p.flush();
  p.ell(43, 48, 26, 15.5, "D");
  p.flush(false);
}

function bedFront(p: Painter, s: CatState): void {
  p.shape(
    1,
    56,
    83,
    76,
    (x, y) => (Math.abs(x - 42) / 41) ** 3 + (Math.abs(y - 62) / 14.4) ** 3 <= 1 && y >= lip(x),
    (x, y) => (y < lip(x) + 2 && Math.abs(x - 42) < 34 ? "F" : y > 70 + Math.sin(x / 9) ? "a" : "A"),
  );
  p.flush();
  const inBed = s.pose === "bed";
  const wide = inBed && !!s.cozy;
  const up = inBed ? s.breath + 5 : 1;
  if (inBed && s.hide) return;
  p.shape(
    wide ? 20 : 48,
    45,
    72,
    72,
    (x, y) => y >= lip(x) - up && y < 70 + Math.sin(x / 3),
    (x, y) => (y > 67 ? "C" : check(x, y + s.breath)),
  );
  p.flush();
  if (inBed) {
    const lift = wide ? 2 - up : 0;
    paw(p, 27, 61 + lift);
    paw(p, 41, 62 + lift);
  }
}

// ---- the cat ----

/** Body fur around x = `rx`: an orange saddle between tabby stripes. */
const bodyFur =
  (rx: number) =>
  (x: number, y: number): Key => {
    const dx = x - rx;
    return dx > -4 && dx < 5 ? "O" : wrap(dx + (y >> 2), 5) < 2 ? "E" : "N";
  };

export interface Leg {
  /** Centre of the foot, cells. */
  x: number;
  /** How far the foot is off the ground, cells. */
  lift: number;
  /** Near legs are drawn lighter, over the far ones. */
  near: boolean;
}

/**
 * The legs of the walking cat, far ones first. With an umbrella the near front leg is the arm that holds the
 * handle, so only three feet are on the ground.
 */
export function walkLegs(s: Pick<CatState, "x" | "face" | "phase" | "air" | "wear">): Leg[] {
  const f = s.face;
  const x = Math.round(s.x);
  const leg = (offset: number, k: number, near: boolean): Leg => {
    const swing = s.phase + (k * Math.PI) / 2;
    return {
      x: x + offset * f + (s.air ? (k % 2 ? 4 : -4) * f : Math.sin(swing) * 3 * f),
      lift: s.air ? 2 : Math.max(0, Math.cos(swing)) * 2,
      near,
    };
  };
  const legs = [leg(-9, 0, false), leg(9, 2, false), leg(-13, 2, true)];
  if (s.wear !== "umbrella") legs.push(leg(5, 0, true));
  return legs;
}

function wear(p: Painter, hx: number, hy: number, f: number, s: CatState): void {
  if (s.wear === "glasses") {
    for (const side of [-1, 1]) {
      p.box(hx + side * 6 - 4, hy - 1, hx + side * 6 + 4, hy + 3, "X", 1);
      p.px(hx + side * 6 - 2, hy, "6");
      p.px(hx + side * 6 - 1, hy, "5");
    }
    p.box(hx - 13, hy - 1, hx + 13, hy - 1, "X");
    p.flush(false);
  } else if (s.wear === "scarf") {
    p.box(hx - 10, hy + 8, hx + 10, hy + 11, (x) => (wrap(x - hx, 6) < 2 ? "C" : "Q"), 1);
    p.box(hx - f * 8 - 2, hy + 11, hx - f * 8 + 2, hy + 18, (_x, y) => (y - hy > 16 ? "C" : "Q"));
    p.flush();
  } else if (s.wear === "cap") {
    for (let i = 0; i < 12; i++) {
      p.box(hx - 7 + i * 1.1, hy - 9 - i * 0.7, hx + 7, hy - 9 - i * 0.7, i % 4 < 2 ? "B" : "b");
    }
    p.ell(hx + 9, hy - 16, 2, 2, "C");
    p.box(hx - 8, hy - 9, hx + 8, hy - 8, "C");
    p.flush();
  } else if (s.wear === "umbrella") {
    const x = hx + f * 9;
    const top = hy - 17;
    p.box(x, top, x, hy + 13, "6");
    p.shape(
      x - 23,
      top - 11,
      x + 23,
      top,
      (a, b) => inEll(a, b, x, top, 23, 11) && !(b > top - 2 && wrap(a - x + 4, 9) > 1 && wrap(a - x + 4, 9) < 7),
      (a) => (Math.floor((a - x + 27) / 9) % 2 ? "B" : "Q"),
    );
    p.flush();
    // The arm: from the shoulder to the handle
    arm(p, s.pose === "walk" ? hx - f * 5 : hx + f * 3, hy + 14, x, hy + 13);
    paw(p, x, hy + 13);
  } else if (s.wear === "lantern") {
    const x = hx + f * 20;
    const y = hy + 9 + Math.round(Math.sin(s.t / 400));
    p.box(x - 7, y + 2, x + 7, y + 5, "8");
    p.box(x - 5, y - 3, x + 5, y + 10, "8", 2);
    p.flush(false);
    p.box(hx + f * 11, y - 5, x, y - 5, "T");
    p.box(x, y - 5, x, y - 2, "T");
    p.box(x - 3, y - 2, x + 3, y + 7, (_a, b) => (b === y - 2 || b === y + 7 ? "T" : "U"), 1);
    p.flush();
  }
}

function cat(p: Painter, s: CatState): void {
  const f = s.face;
  const x = Math.round(s.x);
  const y = Math.round(s.y);
  const b = s.breath;
  let hx = x;
  let hy = y - 23;
  if (s.pose === "bed") {
    if (s.hide) {
      p.ell(43, 57, 26, 14 + b - s.peek * 2, (a, c) => check(a, c + b));
      p.flush();
      p.box(24, 53 - s.peek * 3, 46, 60, "X", 2);
      p.flush(false);
      if (s.eyes !== "closed") {
        for (const ex of [30, 40]) {
          p.box(ex - 2, 54 - s.peek, ex + 2, 58 - s.peek, "e", 1);
          p.box(ex + s.look, 54 - s.peek, ex + s.look, 58 - s.peek, "X");
        }
      }
      p.flush(false);
      return;
    }
    p.ell(55, 55, 15, 9 + b, bodyFur(56));
    p.flush();
    hx = 34;
    hy = 50;
  } else if (s.pose === "walk") {
    const bob = s.air ? 0 : Math.abs(Math.sin(s.phase)) > 0.7 ? 1 : 0;
    tail(p, x - f * 14, y - 13, f > 0 ? -2.3 : -0.84, f * 0.05, s.tail - f * 0.2, 20);
    const legs = walkLegs(s);
    for (const near of [false, true]) {
      for (const leg of legs) {
        if (leg.near === near) p.box(leg.x - 2, y - 8, leg.x + 2, y - leg.lift, near ? "W" : "w");
      }
      p.flush();
    }
    const fur = bodyFur(x - f * 4);
    p.ell(x - f * 3, y - 12 - bob, 16, 7, (a, c) => (c > y - 8 - bob ? "W" : fur(a, c)));
    p.flush();
    hx = x + f * 12;
    hy = y - 20 - bob;
  } else if (s.pose === "sit") {
    tail(p, x - f * 8, y - 3, f > 0 ? Math.PI : 0, f * 0.07, s.tail, 17);
    const fur = bodyFur(x + 9);
    p.ell(x, y - 9, 11, 10 + b * 0.5, (a) => (Math.abs(a - x) < 6 ? "W" : fur(a, y)));
    p.flush();
    const busy = s.wear === "umbrella";
    paw(p, busy ? x - f * 5 : x - 5, y - 2);
    // The front paw on the facing side may be busy: batting, or holding the umbrella
    if (!s.bat && !busy) paw(p, x + 5, y - 2);
  } else {
    // lie and roll
    const roll = s.pose === "roll";
    // A hanging tail goes over the edge.
    if (s.hang) tail(p, x - f * 22, y - 3, Math.PI / 2, f * 0.03, s.tail, 24);
    else tail(p, x - f * 24, y - 4, f > 0 ? Math.PI : 0, f * 0.06, s.tail, 18);
    const fur = bodyFur(x - f * 10);
    p.ell(x - f * 8, y - 7, 19, 6.6 + b * 0.5, (a, c) => (roll && c < y - 5 ? "W" : fur(a, c)));
    p.flush();
    if (roll) {
      for (const [k, lx] of [-19, -13, -3, 3].entries()) {
        const wave = Math.round(Math.sin(s.t / 260 + k * 1.7) * 2);
        p.box(x + f * lx - 1, y - 17, x + f * lx + 2, y - 11, "W");
        paw(p, x + f * lx + wave, y - 18);
      }
    } else paw(p, x + f * 4, y - 2);
    hx = x + f * 14;
    hy = y - 11;
  }
  head(p, hx, hy + (s.yawn ? -1 : 0), s);
  if (s.pose === "lie") paw(p, hx + f * 9, y - 1);
  wear(p, hx, hy, f, s);
  if (s.snow) {
    p.ell(hx, hy - 9, 8, s.snow * 5, (_a, c) => (c <= hy - 8 ? "6" : null));
    p.flush();
  }
  if (s.bat) {
    const tx = x + f * 17;
    const ty = y - 12 - s.bat * 13;
    arm(p, x + f * 6, y - 9, tx, ty);
    paw(p, tx, ty);
  }
  if (s.alarm) {
    p.box(hx + 18, hy - 18, hx + 19, hy - 11, "Q");
    p.box(hx + 18, hy - 8, hx + 19, hy - 7, "Q");
    p.flush();
  }
  if (s.asleep) zzz(p, hx + 14, hy - 14, s);
}

// ---- small things around the cat ----

function thing(p: Painter, o: Thing): void {
  if (o.type === "yarn") {
    p.ell(o.x, o.y - 5, 5, 5, (a, b) => (wrap(a + b + Math.floor(o.x), 4) === 0 ? "C" : "Q"));
    p.flush();
    return;
  }
  // A small cloud; once batted it breaks into bits that drift apart
  if (!o.burst) {
    p.ell(o.x, o.y, 11, 4, "5");
    p.ell(o.x - 3, o.y - 3, 5, 4, "5");
    p.ell(o.x + 4, o.y - 2, 4, 3, "6");
  } else {
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7;
      const r = 5 + o.burst * 16;
      const size = 3 * (1 - o.burst);
      if (size > 0.6) p.ell(o.x + Math.cos(a) * r, o.y - 2 + Math.sin(a) * r * 0.6, size, size * 0.7, "5");
    }
  }
  p.flush(false);
}

/** Rain bouncing off the umbrella. */
function splashes(p: Painter, s: CatState): void {
  const walking = s.pose === "walk";
  const x = s.x + s.face * (walking ? 21 : 9);
  const top = s.y - (walking ? 37 : 40);
  for (let i = 0; i < 6; i++) {
    const n = Math.floor(s.t / 320 + i * 0.37);
    const at = (s.t / 320 + i * 0.37) % 1;
    const u = rand(n * 7 + i) * 2 - 1;
    const x0 = x + u * 21;
    const y0 = top - 11 * Math.sqrt(1 - u * u) - 1;
    p.px(x0 - at * 3, y0 - Math.sin(at * 3) * 3, "6");
    p.px(x0 + at * 3, y0 - Math.sin(at * 3) * 3, "5");
  }
  for (const side of [-1, 1]) p.px(x + side * 23, top + ((s.t / 45) % 26), "5");
  p.flush(false);
}

export interface CatFrame {
  state: CatState;
  bed: Bed;
  /** Opacity of the cat while it is out of bed (it fades into the fog). */
  alpha: number;
}

/** Draws one frame: the bed, the thing it plays with, the cat and what falls around it. Does not clear. */
export function drawCat(p: CatPainter, sink: CellSink, { state: s, bed, alpha }: CatFrame): void {
  p.sink = sink;
  const inBed = s.pose === "bed";
  p.ox = bed.x;
  p.oy = bed.floor - 76;
  bedBack(p);
  if (inBed) cat(p, s);
  bedFront(p, s);
  p.ox = 0;
  p.oy = 0;
  if (s.thing) thing(p, s.thing);
  if (inBed) return;
  sink.globalAlpha = alpha;
  cat(p, s);
  sink.globalAlpha = 1;
  if (s.wear === "umbrella") splashes(p, s);
  for (const [x, y] of s.bits) p.px(x, y, "6");
  p.flush(false);
}
