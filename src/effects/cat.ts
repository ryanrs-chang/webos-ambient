// The cat on the clock: it naps in a bed right of the digits and, every few minutes, gets up and acts out the
// weather on top of them (ported from demos/cat/clock.js). The pure half (where things are, what each act does,
// when it may start, what the cat looks like now) is tested with an injected rng and clock; startCat is the DOM
// half: a canvas of one pixel per cat cell, scaled up, redrawn on a timer. The art is in catSprite.ts.
//
// An act starts only at :33-:35 of a minute and lasts at most ACT_MAX_MS, so the screen never relocates (at :30)
// under a walking cat.

import type { WeatherKind } from "../weather";
import {
  CAT_CELL,
  type CatFrame,
  type CatPainter,
  type CatState,
  createPainter,
  drawCat,
  type Pose,
  type Thing,
  type Wear,
} from "./catSprite";
import { clampDt, type Daypart, type EffectKind, type Rng } from "./particles";

// ---- the canvas ----

/** Room above the clock's ink: a cat with an umbrella, the splashes and the hops. */
export const CAT_HEADROOM = 201;
/** Room left of the first digit: the umbrella and the tail stick out past it. */
export const CAT_MARGIN_LEFT = 60;
/** The margin, a 750 px clock, the bed right of it, and some slack for a wider clock. */
export const CAT_CANVAS_W = 1110;
/** The headroom, the ink of 300 px digits and the bottom of the bed. */
export const CAT_CANVAS_H = 441;

const COLS = CAT_CANVAS_W / CAT_CELL;
const ROWS = CAT_CANVAS_H / CAT_CELL;

interface Span {
  left: number;
  right: number;
}

/** The clock, measured by the page, in px relative to the canvas. */
export interface CatMetrics {
  digits: Span[];
  colon: Span;
  inkTop: number;
  baseline: number;
}

/** Baseline to the flat top of the digits' ink: the bundled font, 300 px, weight 200, measured in Chrome. */
export const CAT_INK_H = 218;

/** A measured element: offsetLeft and offsetWidth relative to the canvas. */
export interface Box {
  left: number;
  width: number;
}

/** The metrics from what the page can read off the clock: the four digits, the colon and the baseline's offsetTop. */
export function catMetrics(digits: readonly Box[], colon: Box, baseline: number): CatMetrics {
  const span = ({ left, width }: Box): Span => ({ left, right: left + width });
  return { digits: digits.map(span), colon: span(colon), inkTop: baseline - CAT_INK_H, baseline };
}

/** The same in cat cells, plus where the bed goes. */
export interface CatLayout {
  /** Top of the digits: where the cat's feet are. */
  top: number;
  floor: number;
  /** Centres of the four digits. */
  digits: number[];
  /** Either side of the colon; the cat jumps this. */
  gap: Span;
  /** Left edge of the first digit and right edge of the last. */
  left: number;
  right: number;
  /** Where the cat gets on and off the digits. */
  edge: number;
  bed: { x: number; floor: number };
  /** Where the sleeping cat is. */
  sleep: { x: number; y: number };
}

export function catLayout(m: CatMetrics): CatLayout {
  const right = m.digits[3].right / CAT_CELL;
  const floor = Math.round(m.baseline / CAT_CELL);
  const bedX = Math.round(right + 5);
  return {
    top: Math.round(m.inkTop / CAT_CELL),
    floor,
    digits: m.digits.map((d) => (d.left + d.right) / 2 / CAT_CELL),
    gap: { left: m.colon.left / CAT_CELL - 4, right: m.colon.right / CAT_CELL + 4 },
    left: m.digits[0].left / CAT_CELL,
    right,
    edge: right - 12,
    bed: { x: bedX, floor },
    sleep: { x: bedX + 46, y: floor - 10 },
  };
}

// ---- scenes and scripts ----

export type CatSceneId = "clear-day" | "clear-night" | "partly" | "cloudy" | "rain" | "storm" | "snow" | "fog" | "none";
/** Something the background engine just did in the sky. */
export type CatEvent = "bolt" | "shoot";

export function catSceneId(kind: EffectKind, daypart: Daypart): CatSceneId {
  if (kind !== "clear") return kind;
  // Spelled out: test/utilities.test.ts reads an interpolation after a hyphen as a class name built from parts.
  return daypart === "day" ? "clear-day" : "clear-night";
}

/** What each scene wears unless a step says otherwise. */
const SCENE_WEAR: Partial<Record<CatSceneId | WeatherKind, Wear>> = {
  "clear-night": "cap",
  snow: "scarf",
  fog: "lantern",
};

export const ACT_MAX_MS = 55_000;
/** How long the cat waits for the sky before giving up. */
const WAIT_MS = 30_000;
const TICK_ACT_MS = 80;
const TICK_NAP_MS = 250;

interface StepProps {
  wear?: Wear;
  thing?: Thing;
  eyes?: CatState["eyes"];
  look?: number;
  asleep?: boolean;
  alarm?: boolean;
  hang?: boolean;
  cozy?: boolean;
  hide?: boolean;
  peek?: number;
  /** A bolt during this step startles the cat (after it lands, if it is jumping). */
  startles?: boolean;
  /** Ends as soon as this happens in the sky; if it never does, `onTimeout` replaces the rest of the script. */
  waitFor?: CatEvent;
  onTimeout?: Step[];
  /** Animates the step; `p` is its progress 0..1. */
  fn?: (p: number, s: CatState) => void;
}

/** walk: to x at cells/s. jump: to (x, y) with an arc `high` cells. hold: keep a pose. */
export type Step = StepProps &
  (
    | { type: "walk"; x: number; speed: number }
    | { type: "jump"; x: number; y: number; ms: number; high: number }
    | { type: "hold"; pose: Pose; ms: number }
  );

const hold = (pose: Pose, ms: number, more: StepProps = {}): Step => ({ type: "hold", pose, ms, ...more });
const yawn = (pose: Pose): Step =>
  hold(pose, 2400, {
    fn: (p, s) => {
      s.eyes = "closed";
      s.yawn = p > 0.1 && p < 0.9 ? Math.min(1, Math.sin(p * Math.PI) * 1.2) : 0;
    },
  });
const patting = (p: number, n: number): number => Math.max(0, Math.sin(p * Math.PI * 2 * n));
const lerp = (a: number, b: number, p: number): number => a + (b - a) * Math.min(1, Math.max(0, p));

/** Collects steps while tracking where the cat is, so walks know when the colon is in the way. */
function script(at: CatLayout, from = at.sleep.x) {
  const steps: Step[] = [];
  let x = from;
  const api = {
    steps,
    add(...list: Step[]) {
      steps.push(...list);
      return api;
    },
    hold(pose: Pose, ms: number, more?: StepProps) {
      return api.add(hold(pose, ms, more));
    },
    /** Out of bed, onto the digits. */
    up(more?: StepProps) {
      x = at.edge;
      return api.add({ type: "jump", x, y: at.top, ms: 850, high: 16, ...more });
    },
    /** Walks along the digits, hopping over the colon when it is in the way. */
    go(to: number, speed = 22, more?: StepProps) {
      const { left, right } = at.gap;
      const hop = x > right && to < left ? [right, left] : x < left && to > right ? [left, right] : null;
      if (hop) {
        api.add(
          { type: "walk", x: hop[0], speed, ...more },
          { type: "jump", x: hop[1], y: at.top, ms: 480, high: 9, ...more },
        );
      }
      x = to;
      return api.add({ type: "walk", x, speed, ...more });
    },
    /** Back to the edge and into bed. */
    down(speed?: number, more?: StepProps) {
      api.go(at.edge, speed, more);
      x = at.sleep.x;
      return api.add({ type: "jump", x, y: at.sleep.y, ms: 800, high: 12, ...more, startles: false });
    },
  };
  return api;
}

/** From `x` on the digits: startled by the bolt, dashes home, hides, peeks and comes out cozy. */
function startled(at: CatLayout, x: number): Step[] {
  return script(at, x)
    .hold("sit", 1300, {
      alarm: true,
      fn: (p, s) => {
        s.y -= p < 0.25 ? Math.sin(p * 4 * Math.PI) * 10 : 0;
        s.x += Math.sin(p * 90) > 0 ? 1 : 0;
        s.tail = Math.sin(p * 60) * 0.5;
      },
    })
    .down(80)
    .hold("bed", 2500, {
      hide: true,
      fn: (p, s) => {
        s.look = Math.sin(p * 12) > 0 ? 1 : -1;
      },
    })
    .hold("bed", 2000, { hide: true })
    .hold("bed", 3000, { hide: true, peek: 1, look: -1 })
    .hold("bed", 2500, { cozy: true }).steps;
}

const SCRIPTS: Record<Exclude<CatSceneId, "none">, (at: CatLayout) => Step[]> = {
  "clear-day": (at) =>
    script(at)
      .add(yawn("bed"))
      .up()
      .go(at.digits[1] + 6)
      .hold("lie", 7000, { wear: "glasses", hang: true })
      .hold("roll", 4500, { wear: "glasses", hang: true })
      .hold("lie", 4000, { eyes: "closed", asleep: true, hang: true })
      .down().steps,

  "clear-night": (at) => {
    const x = at.digits[2];
    const rest = () => script(at, x).hold("sit", 3000, { look: -1 }).add(yawn("sit")).down().steps;
    return script(at)
      .up()
      .go(x)
      .hold("sit", 2500, { look: 1 })
      .hold("sit", WAIT_MS, { look: 1, waitFor: "shoot", onTimeout: rest() })
      .hold("sit", 3500, {
        fn: (p, s) => {
          s.look = p < 0.25 ? 1 : p < 0.6 ? -1 : 0;
          s.ear = p > 0.3 && p < 0.4;
        },
      })
      .add(...rest()).steps;
  },

  partly: (at) => {
    const x = at.digits[1];
    const y = at.top - 30;
    return script(at)
      .up()
      .go(x)
      .hold("sit", 4200, {
        fn: (p, s) => {
          s.look = -1;
          s.face = -1;
          s.thing = { type: "puff", x: x - lerp(90, 20, p), y: y + Math.sin(p * 9) * 2 };
          s.bat = p > 0.7 ? patting((p - 0.7) / 0.3, 1.5) : 0;
        },
      })
      .hold("sit", 1600, {
        fn: (p, s) => {
          s.look = -1;
          s.face = -1;
          s.bat = p < 0.25 ? 1 - p * 4 : 0;
          s.thing = { type: "puff", x: x - 20, y, burst: Math.max(0.01, p) };
        },
      })
      .hold("sit", 2500)
      .hold("lie", 4500, { hang: true, eyes: "half" })
      .down().steps;
  },

  cloudy: (at) => {
    const from = at.digits[2] - 4;
    const off = at.edge + 14;
    const yarn = (x: number, y = at.top): Thing => ({ type: "yarn", x, y });
    const start = yarn(at.digits[1]);
    const landed = yarn(at.bed.x + 24, at.floor - 16);
    return (
      script(at)
        .up({ thing: start })
        .go(at.digits[0] + 6, 24, { thing: start })
        .hold("sit", 900, {
          thing: start,
          fn: (_p, s) => {
            s.face = 1;
            s.look = 1;
          },
        })
        .go(at.digits[1] - 18, 24, { thing: start })
        // Bat it over the colon, then run after it and off the end into the bed
        .hold("sit", 1800, {
          fn: (p, s) => {
            s.look = 1;
            s.bat = p < 0.6 ? 0.01 + patting(p, 3) * 0.3 : 0;
            const q = lerp(0, 1, (p - 0.45) * 1.8);
            s.thing = yarn(lerp(at.digits[1], from, q), at.top - Math.sin(q * Math.PI) * 10);
          },
        })
        .go(from - 18, 50, { thing: yarn(from) })
        .hold("sit", 2600, {
          fn: (p, s) => {
            s.look = 1;
            s.bat = p < 0.4 ? 0.01 + patting(p, 5) * 0.3 : 0;
            const roll = lerp(0, 1, (p - 0.35) * 2.6);
            const fall = lerp(0, 1, (p - 0.73) * 4);
            s.thing = yarn(
              lerp(from, off, roll) + fall * (at.bed.x + 24 - off),
              at.top + fall * fall * (at.floor - 16 - at.top),
            );
          },
        })
        .hold("sit", 1100, { alarm: true, look: 1, thing: landed })
        .down(52, { thing: landed })
        .hold("bed", 5000, { eyes: "closed", asleep: true, thing: yarn(at.bed.x + 66, at.floor - 18) }).steps
    );
  },

  rain: (at) =>
    script(at)
      .hold("bed", 1500, { look: -1 })
      .up({ wear: "umbrella" })
      .go(at.digits[0], 17, { wear: "umbrella" })
      .hold("sit", 4500, {
        wear: "umbrella",
        fn: (_p, s) => {
          s.face = 1;
        },
      })
      .down(17, { wear: "umbrella" })
      .hold("bed", 2500, { cozy: true, eyes: "half" }).steps,

  storm: (at) => {
    const x = at.digits[1];
    const startles = true;
    return script(at)
      .up({ startles })
      .go(x, 22, { startles })
      .hold("sit", 1800, { look: -1, startles })
      .hold("sit", WAIT_MS, {
        waitFor: "bolt",
        fn: (_p, s) => {
          s.look = Math.sin(s.t / 900) > 0 ? 1 : -1;
        },
        onTimeout: script(at, x).down().hold("bed", 2500, { cozy: true }).steps,
      })
      .add(...startled(at, x)).steps;
  },

  snow: (at) =>
    script(at)
      .hold("bed", 2000, { cozy: true, look: -1 })
      .up()
      .go(at.digits[1])
      .hold("sit", 8000, {
        fn: (p, s) => {
          s.snow = p;
          s.look = Math.sin(p * 14) > 0 ? -1 : 0;
        },
      })
      .hold("sit", 1500, {
        eyes: "closed",
        fn: (p, s) => {
          s.x += Math.sin(p * 70) > 0 ? 1 : -1;
          s.snow = Math.max(0, 1 - p * 2.5);
          if (p >= 0.85) return;
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI;
            const r = 14 + p * 22;
            s.bits.push([s.x + Math.cos(a) * r, s.y - 30 - Math.sin(a) * r * 0.6 + p * p * 22]);
          }
        },
      })
      .hold("sit", 1500)
      .down(40)
      .hold("bed", 5000, { cozy: true, eyes: "closed", asleep: true }).steps,

  fog: (at) =>
    script(at)
      .up()
      .go(at.digits[0] + 4, 13)
      .hold("sit", 4000, {
        fn: (p, s) => {
          s.look = Math.sin(p * 9) > 0 ? 1 : -1;
          s.face = 1;
        },
      })
      .down(13).steps,
};

export function catScript(id: CatSceneId, at: CatLayout): Step[] {
  return id === "none" ? [] : SCRIPTS[id](at);
}

/** The longest the act can take on 80 ms ticks: every wait runs out, or ends at its last moment. */
export function scriptMaxMs(id: CatSceneId, at: CatLayout): number {
  const longest = (steps: Step[], from: number): number => {
    let x = from;
    let total = 0;
    for (const [i, step] of steps.entries()) {
      const ms = step.type === "walk" ? (Math.abs(step.x - x) / step.speed) * 1000 : step.ms;
      if (step.type !== "hold") x = step.x;
      total += Math.max(1, Math.ceil(ms / TICK_ACT_MS)) * TICK_ACT_MS;
      if (step.onTimeout) {
        return total + Math.max(longest(steps.slice(i + 1), x), longest(step.onTimeout, x));
      }
    }
    return total;
  };
  return longest(catScript(id, at), at.sleep.x);
}

// ---- the running cat ----

export const NAP_MIN_MS = 3 * 60_000;
export const NAP_MAX_MS = 5 * 60_000;
const EAGER_NAP_MS = 4000;
const FIRST_ACT_MS = 6000;
/** Acts start in this part of a minute, and must be over by the next relocation. */
const WINDOW_FROM_MS = 33_000;
const WINDOW_TO_MS = 35_000;
const RELOCATE_AT_MS = 30_000;
/** A longer gap than this during an act means the page was stalled; the act is dropped. */
const STALL_MS = 2000;
const HOP_MS = 500;
const HOP_CELLS = 6;
const BLINK_MS = 1000;

export interface CatSim {
  /** The scene of the running act, or null while napping. */
  readonly act: CatSceneId | null;
  /** Kept for the next act if one is running. */
  setLayout(layout: CatLayout): void;
  setScene(id: CatSceneId): void;
  /** Advances to the wall clock time `nowMs`. */
  step(nowMs: number): void;
  notify(event: CatEvent): void;
  /** The clock under the cat's feet just changed. */
  minuteChanged(): void;
  /** Back to the nap, as if the page had just started. */
  reset(): void;
  frame(): CatFrame;
  /** The frame for reduced motion and screenshots: asleep, nothing moving. */
  still(): CatFrame;
}

interface Running {
  scene: CatSceneId;
  at: CatLayout;
  steps: Step[];
  index: number;
  elapsed: number;
  x: number;
  y: number;
  face: 1 | -1;
  fromX: number;
  fromY: number;
  /** A bolt arrived mid-jump. */
  pending: boolean;
}

export function createCatSim({ rng, eager = false }: { rng: Rng; eager?: boolean }): CatSim {
  let layout: CatLayout | null = null;
  let scene: CatSceneId = "none";
  let running: Running | null = null;
  let now: number | null = null;
  /** Animation time. */
  let t = 0;
  let firstAt: number | null = null;
  let first = true;
  let napUntil = 0;
  let hopAt = -Infinity;
  let blinkUntil = -Infinity;

  const nap = (from: number): void => {
    running = null;
    hopAt = -Infinity;
    napUntil = from + (eager ? EAGER_NAP_MS : NAP_MIN_MS + rng() * (NAP_MAX_MS - NAP_MIN_MS));
  };

  const start = (at: CatLayout): void => {
    running = {
      scene,
      at,
      steps: catScript(scene, at),
      index: 0,
      elapsed: 0,
      x: at.sleep.x,
      y: at.sleep.y,
      face: -1,
      fromX: at.sleep.x,
      fromY: at.sleep.y,
      pending: false,
    };
    first = false;
    firstAt = null;
  };

  const due = (at: number): boolean => {
    if (scene === "none" || !layout) return false;
    if (eager) return first || at >= napUntil;
    const ofMinute = at % 60_000;
    if (first) {
      firstAt ??= at + FIRST_ACT_MS;
      if (at < firstAt) return false;
      const left = (RELOCATE_AT_MS - ofMinute + 60_000) % 60_000;
      if (left >= scriptMaxMs(scene, layout)) return true;
      // Not enough time before the screen moves: take the next window instead.
      first = false;
      napUntil = at;
    }
    return at >= napUntil && ofMinute >= WINDOW_FROM_MS && ofMinute <= WINDOW_TO_MS;
  };

  /** Starts the current step, or the one that replaces the rest of the script. */
  const enter = (r: Running, index: number, steps = r.steps): void => {
    r.steps = steps;
    r.index = index;
    r.elapsed = 0;
    r.fromX = r.x;
    r.fromY = r.y;
  };

  const startle = (r: Running): void => {
    r.pending = false;
    enter(r, 0, startled(r.at, r.x));
  };

  const advance = (r: Running, dt: number): void => {
    const step = r.steps[r.index];
    r.elapsed += dt;
    let done: boolean;
    if (step.type === "walk") {
      const d = step.x - r.x;
      const move = (step.speed * dt) / 1000;
      if (d) r.face = d > 0 ? 1 : -1;
      done = Math.abs(d) <= move;
      r.x = done ? step.x : r.x + r.face * move;
    } else if (step.type === "jump") {
      const p = Math.min(1, r.elapsed / step.ms);
      done = p === 1;
      if (step.x !== r.fromX) r.face = step.x > r.fromX ? 1 : -1;
      r.x = lerp(r.fromX, step.x, p);
      r.y = lerp(r.fromY, step.y, p) - Math.sin(p * Math.PI) * step.high;
      if (done) {
        r.x = step.x;
        r.y = step.y;
      }
    } else done = r.elapsed >= step.ms;
    if (!done) return;
    if (r.pending && step.startles) startle(r);
    else if (step.onTimeout) enter(r, 0, step.onTimeout);
    else enter(r, r.index + 1);
  };

  const state = (
    pose: Pose,
    x: number,
    y: number,
    face: 1 | -1,
    wear: Wear,
    step: StepProps | undefined,
    air: boolean,
  ): CatState => ({
    t,
    x,
    y,
    face,
    phase: (x * face) / 3.2,
    air,
    pose,
    breath: Math.sin((t / 4200) * Math.PI * 2) > 0 ? 1 : 0,
    tail: Math.sin(t / 700) * 0.35,
    eyes: step?.eyes ?? (t % 4300 < 160 ? "closed" : "open"),
    look: step?.look ?? (pose === "walk" ? face : 0),
    ear: t % 9100 < 200,
    yawn: 0,
    wear: step?.wear !== undefined ? step.wear : wear,
    cozy: step?.cozy,
    hide: step?.hide,
    peek: step?.peek ?? 0,
    asleep: step?.asleep,
    alarm: step?.alarm,
    hang: step?.hang,
    bat: 0,
    thing: step?.thing,
    snow: 0,
    bits: [],
  });

  const current = (): CatLayout => {
    const at = running?.at ?? layout;
    if (!at) throw new Error("the cat has no layout yet");
    return at;
  };

  const sleeping = (at: CatLayout): CatState =>
    state("bed", at.sleep.x, at.sleep.y, -1, scene === "clear-night" ? "cap" : null, NAP, false);

  return {
    get act() {
      return running?.scene ?? null;
    },
    setLayout(next) {
      layout = next;
    },
    setScene(id) {
      scene = id;
    },
    step(at) {
      const dt = now === null ? 0 : Math.max(0, at - now);
      now = at;
      if (running) {
        if (dt > STALL_MS) {
          t += dt;
          nap(at);
          return;
        }
        const step = clampDt(dt);
        t += step;
        advance(running, step);
        if (running.index >= running.steps.length) nap(at);
        return;
      }
      t += dt;
      if (layout && due(at)) start(layout);
    },
    notify(event) {
      const r = running;
      if (!r) return;
      const step = r.steps[r.index];
      if (event === "bolt" && step.hide) blinkUntil = t + BLINK_MS;
      else if (event === "bolt" && step.startles) {
        if (step.type === "jump") r.pending = true;
        else startle(r);
      } else if (step.waitFor === event) enter(r, r.index + 1);
    },
    minuteChanged() {
      hopAt = t;
    },
    reset() {
      running = null;
      now = null;
      t = 0;
      first = true;
      firstAt = null;
      napUntil = 0;
      hopAt = -Infinity;
      blinkUntil = -Infinity;
    },
    frame() {
      const at = current();
      const r = running;
      if (!r) return { state: sleeping(at), bed: at.bed, alpha: 1 };
      const step = r.steps[r.index];
      const pose = step.type === "hold" ? step.pose : "walk";
      const s = state(pose, r.x, r.y, r.face, SCENE_WEAR[r.scene] ?? null, step, step.type === "jump");
      if (step.type === "hold") step.fn?.(Math.min(1, r.elapsed / step.ms), s);
      if (t < blinkUntil) s.eyes = "closed";
      // The minute rolled over under its feet
      if (pose !== "bed" && !s.air && t - hopAt < HOP_MS) {
        s.y -= Math.sin(((t - hopAt) / HOP_MS) * Math.PI) * HOP_CELLS;
        s.eyes = "open";
        s.look = 0;
      }
      // In fog the cat fades with distance from the bed
      const alpha = r.scene === "fog" ? lerp(0.3, 1, (s.x - at.digits[0]) / (at.digits[2] - at.digits[0])) : 1;
      return { state: s, bed: at.bed, alpha };
    },
    still() {
      const at = current();
      const s = sleeping(at);
      return { state: { ...s, t: 0, breath: 0, tail: 0, ear: false, asleep: false }, bed: at.bed, alpha: 1 };
    },
  };
}

const NAP: StepProps = { eyes: "closed", asleep: true };

// ---- DOM renderer ----

export interface CatHost {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
  document: {
    readonly hidden: boolean;
    addEventListener(type: "visibilitychange", listener: () => void): void;
    removeEventListener(type: "visibilitychange", listener: () => void): void;
  };
}

export interface Cat {
  /** Draws on a new canvas at once, keeping the cat where it is; (null, null) means the theme is not shown. */
  attach(canvas: HTMLCanvasElement | null, metrics: CatMetrics | null): void;
  setWeather(kind: EffectKind, daypart: Daypart): void;
  /** One still frame and no timers (reduced motion, frozen screenshots). */
  setStill(still: boolean): void;
  notify(event: CatEvent): void;
  minuteChanged(): void;
  stop(): void;
}

const browserHost = (): CatHost => ({
  now: () => Date.now(),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id as number),
  document,
});

/** `eager` is for development: 4 s naps and no waiting for the right second. */
export function startCat(options: { eager?: boolean; rng?: Rng; host?: CatHost } = {}): Cat {
  const host = options.host ?? browserHost();
  const sim = createCatSim({ rng: options.rng ?? Math.random, eager: options.eager });
  const painter: CatPainter = createPainter(COLS, ROWS);
  let ctx: CanvasRenderingContext2D | null = null;
  let timer: unknown = null;
  let still = false;

  const draw = (): void => {
    if (!ctx) return;
    ctx.clearRect(0, 0, COLS, ROWS);
    drawCat(painter, ctx, still ? sim.still() : sim.frame());
  };

  const halt = (): void => {
    if (timer !== null) host.clearTimeout(timer);
    timer = null;
  };

  const schedule = (): void => {
    timer = host.setTimeout(
      () => {
        sim.step(host.now());
        draw();
        schedule();
      },
      sim.act ? TICK_ACT_MS : TICK_NAP_MS,
    );
  };

  /** Starts the timer if the cat is on screen and allowed to move, then draws. */
  const run = (): void => {
    if (timer === null && ctx && !still && !host.document.hidden) {
      sim.step(host.now());
      schedule();
    }
    draw();
  };

  const onVisibility = (): void => {
    if (host.document.hidden) halt();
    else run();
  };
  host.document.addEventListener("visibilitychange", onVisibility);

  return {
    attach(canvas, metrics) {
      if (!canvas || !metrics) {
        halt();
        sim.reset();
        ctx = null;
        return;
      }
      // One canvas pixel per cat cell, scaled up by CSS: a ninth of the pixels to fill.
      canvas.width = COLS;
      canvas.height = ROWS;
      canvas.style.width = `${CAT_CANVAS_W}px`;
      canvas.style.height = `${CAT_CANVAS_H}px`;
      canvas.style.imageRendering = "pixelated";
      ctx = canvas.getContext("2d");
      sim.setLayout(catLayout(metrics));
      run();
    },
    setWeather(kind, daypart) {
      sim.setScene(catSceneId(kind, daypart));
      draw();
    },
    setStill(next) {
      if (next === still) return;
      still = next;
      halt();
      if (!still) sim.reset();
      run();
    },
    notify(event) {
      sim.notify(event);
    },
    minuteChanged() {
      sim.minuteChanged();
    },
    stop() {
      host.document.removeEventListener("visibilitychange", onVisibility);
      halt();
      ctx = null;
    },
  };
}
