import { describe, expect, test } from "bun:test";
import {
  CAT_CANVAS_H,
  CAT_CANVAS_W,
  CAT_HEADROOM,
  CAT_MARGIN_LEFT,
  type CatEvent,
  type CatMetrics,
  type CatSceneId,
  type CatSim,
  catLayout,
  catMetrics,
  catSceneId,
  catScript,
  createCatSim,
  scriptMaxMs,
  startCat,
} from "../src/effects/cat";
import { CAT_CELL, type CatFrame, createPainter, drawCat } from "../src/effects/catSprite";

/** Tiny seeded PRNG so every run is the same. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** "HH:MM" at 300px: 750 px wide, 227 px of ink, placed where the theme is expected to put it. */
function clockMetrics(): CatMetrics {
  const at = (from: number, to: number) => ({ left: CAT_MARGIN_LEFT + from, right: CAT_MARGIN_LEFT + to });
  return {
    digits: [at(0, 168), at(168, 336), at(414, 582), at(582, 750)],
    colon: at(336, 414),
    inkTop: CAT_HEADROOM,
    baseline: CAT_HEADROOM + 227,
  };
}
const LAYOUT = catLayout(clockMetrics());
const SCENES: CatSceneId[] = ["clear-day", "clear-night", "partly", "cloudy", "rain", "storm", "snow", "fog"];
const TICK = 80;

function newSim(scene: CatSceneId, eager = true, seed = 1): CatSim {
  const sim = createCatSim({ rng: mulberry32(seed), eager });
  sim.setLayout(LAYOUT);
  sim.setScene(scene);
  return sim;
}

interface Act {
  frames: CatFrame[];
  ms: number;
}

/** Plays one whole act with an eager sim. `event` is sent the first time `when` holds. */
function play(scene: CatSceneId, event?: CatEvent, when?: (f: CatFrame, ms: number) => boolean): Act {
  const sim = newSim(scene);
  const frames: CatFrame[] = [];
  let sent = false;
  let now = 0;
  sim.step(now);
  expect(sim.act).toBe(scene);
  while (sim.act) {
    const frame = sim.frame();
    frames.push(frame);
    if (event && !sent && when?.(frame, now)) {
      sim.notify(event);
      sent = true;
    }
    now += TICK;
    sim.step(now);
    if (now > 120_000) throw new Error(`${scene} never ends`);
  }
  if (event) expect(sent).toBe(true);
  return { frames, ms: now };
}

const onTop = (f: CatFrame) => f.state.pose !== "bed";
const walkingOnTop = (f: CatFrame) => f.state.pose === "walk" && !f.state.air && f.state.x < LAYOUT.gap.left;
/** The storm cat sitting out on the second digit, the clear-night cat on the third, past their first seconds. */
const waiting = (scene: "storm" | "clear-night") => {
  let since: number | null = null;
  const x = LAYOUT.digits[scene === "storm" ? 1 : 2];
  return (f: CatFrame, ms: number) => {
    if (f.state.pose !== "sit" || f.state.x !== x) return false;
    since ??= ms;
    return ms - since > 5000;
  };
};

describe("catLayout", () => {
  test("maps the clock's px boxes to cat cells", () => {
    const box = (left: number, right: number) => ({ left, right });
    expect(
      catLayout({
        digits: [box(30, 180), box(180, 330), box(420, 570), box(570, 720)],
        colon: box(330, 420),
        inkTop: 201,
        baseline: 429,
      }),
    ).toEqual({
      top: 67,
      floor: 143,
      digits: [35, 85, 165, 215],
      gap: { left: 106, right: 144 },
      left: 10,
      right: 240,
      edge: 228,
      bed: { x: 245, floor: 143 },
      sleep: { x: 291, y: 133 },
    });
  });

  test("the canvas is a whole number of cells and holds the margin, the clock and the bed", () => {
    for (const px of [CAT_CANVAS_W, CAT_CANVAS_H, CAT_HEADROOM, CAT_MARGIN_LEFT]) expect(px % CAT_CELL).toBe(0);
    expect((LAYOUT.bed.x + 84) * CAT_CELL).toBeLessThanOrEqual(CAT_CANVAS_W);
    expect((LAYOUT.floor + 2) * CAT_CELL).toBeLessThanOrEqual(CAT_CANVAS_H);
  });
});

describe("catMetrics", () => {
  // As measured in Chrome with the bundled font at 300px / line-height 1, relative to the canvas.
  const digits = [
    { left: 60, width: 164 },
    { left: 224, width: 164 },
    { left: 467, width: 164 },
    { left: 631, width: 164 },
  ];
  const colon = { left: 389, width: 78 };

  test("turns offset boxes into left/right spans, with the ink top 218px above the baseline", () => {
    expect(catMetrics(digits, colon, 419)).toEqual({
      digits: [
        { left: 60, right: 224 },
        { left: 224, right: 388 },
        { left: 467, right: 631 },
        { left: 631, right: 795 },
      ],
      colon: { left: 389, right: 467 },
      inkTop: 201,
      baseline: 419,
    });
  });

  test("the measured clock puts the cat's feet one headroom down and the bed inside the canvas", () => {
    const at = catLayout(catMetrics(digits, colon, 419));
    expect(at.top).toBe(CAT_HEADROOM / 3);
    expect(at.bed.x).toBeGreaterThan(at.right);
    // The bed is about 80 cells wide.
    expect(at.bed.x + 80).toBeLessThanOrEqual(CAT_CANVAS_W / 3);
  });
});

describe("catSceneId", () => {
  test("every kind by day and by night", () => {
    const cases = [
      ["clear", "clear-day", "clear-night"],
      ["partly", "partly", "partly"],
      ["cloudy", "cloudy", "cloudy"],
      ["fog", "fog", "fog"],
      ["rain", "rain", "rain"],
      ["snow", "snow", "snow"],
      ["storm", "storm", "storm"],
      ["none", "none", "none"],
    ] as const;
    for (const [kind, day, night] of cases) {
      expect(catSceneId(kind, "day")).toBe(day);
      expect(catSceneId(kind, "night")).toBe(night);
    }
  });
});

describe("scripts", () => {
  const variants = (scene: CatSceneId): Array<[string, () => Act]> => {
    const list: Array<[string, () => Act]> = [["quiet sky", () => play(scene)]];
    if (scene === "storm") {
      list.push(["bolt while waiting", () => play(scene, "bolt", waiting("storm"))]);
      list.push(["bolt at the last moment", () => play(scene, "bolt", (_f, ms) => ms > 38_500)]);
      list.push(["bolt while walking", () => play(scene, "bolt", walkingOnTop)]);
      list.push(["bolt during the jump up", () => play(scene, "bolt", (f) => f.state.air)]);
    }
    if (scene === "clear-night") list.push(["shooting star", () => play(scene, "shoot", waiting("clear-night"))]);
    return list;
  };

  for (const scene of SCENES) {
    test(`${scene}: leaves the bed, stays on the digits, never walks the colon, ends in bed within 55 s`, () => {
      expect(scriptMaxMs(scene, LAYOUT)).toBeLessThanOrEqual(55_000);
      for (const [name, run] of variants(scene)) {
        const { frames, ms } = run();
        expect({ name, fits: ms <= 55_000 }).toEqual({ name, fits: true });
        const first = frames[0].state;
        expect(Math.abs(first.x - LAYOUT.sleep.x)).toBeLessThan(2);
        const last = frames.at(-1)!.state;
        // The last tick before the landing.
        expect(Math.abs(last.x - LAYOUT.sleep.x)).toBeLessThan(12);
        expect(Math.abs(last.y - LAYOUT.sleep.y)).toBeLessThan(12);
        expect(frames.some(onTop)).toBe(true);
        for (const { state: s } of frames) {
          if (s.pose !== "walk" || s.air) continue;
          expect(s.y).toBe(LAYOUT.top);
          expect(s.x).toBeGreaterThanOrEqual(LAYOUT.left);
          expect(s.x).toBeLessThanOrEqual(LAYOUT.right);
          expect(s.x > LAYOUT.gap.left && s.x < LAYOUT.gap.right).toBe(false);
        }
      }
    });

    test(`${scene}: a whole act is drawn without anything cut off`, () => {
      const painter = createPainter(CAT_CANVAS_W / CAT_CELL, CAT_CANVAS_H / CAT_CELL);
      const sink = { fillStyle: "", globalAlpha: 1, fillRect() {} };
      for (const [, run] of variants(scene)) {
        for (const [i, frame] of run().frames.entries()) {
          drawCat(painter, sink, frame);
          // The hop of a minute change, on top of whatever it is doing.
          if (i % 4 === 0 && !frame.state.air && frame.state.pose !== "bed") {
            drawCat(painter, sink, { ...frame, state: { ...frame.state, y: frame.state.y - 6 } });
          }
        }
      }
      expect(painter.clipped).toBe(0);
    });
  }

  test("the catalogue of steps starts from the bed", () => {
    for (const scene of SCENES) {
      const [first] = catScript(scene, LAYOUT);
      expect(first.type === "jump" || (first.type === "hold" && first.pose === "bed")).toBe(true);
    }
  });
});

describe("storm", () => {
  test("on the bolt it startles, dashes home, hides, peeks and comes out cozy", () => {
    const { frames, ms } = play("storm", "bolt", waiting("storm"));
    const startled = frames.findIndex((f) => f.state.alarm);
    const hidden = frames.findIndex((f) => f.state.hide);
    expect(startled).toBeGreaterThan(0);
    expect(hidden).toBeGreaterThan(startled);
    expect(frames.some((f) => f.state.hide && f.state.peek === 1)).toBe(true);
    expect(frames.at(-1)!.state.cozy).toBe(true);
    expect(ms).toBeLessThan(play("storm").ms);
  });

  test("with no bolt it walks home and gets under the blanket", () => {
    const { frames, ms } = play("storm");
    expect(frames.some((f) => f.state.alarm || f.state.hide)).toBe(false);
    expect(frames.at(-1)!.state.cozy).toBe(true);
    expect(ms).toBeGreaterThan(30_000);
  });

  test("a bolt while it walks out on top startles it there and sends it home", () => {
    const { frames } = play("storm", "bolt", walkingOnTop);
    const startled = frames.find((f) => f.state.alarm)!;
    expect(startled.state.x).toBeLessThan(LAYOUT.gap.left);
    expect(frames.some((f) => f.state.hide)).toBe(true);
    expect(frames.some((f) => f.state.x < LAYOUT.digits[1] - 1 && !f.state.air)).toBe(false);
  });

  test("a bolt during a jump waits for the landing", () => {
    const { frames } = play("storm", "bolt", (f) => f.state.air);
    const startled = frames.find((f) => f.state.alarm)!;
    expect(Math.abs(startled.state.y - LAYOUT.top)).toBeLessThan(11);
    expect(frames.some((f) => f.state.hide)).toBe(true);
  });

  test("a bolt while it is hidden makes it shut its eyes for a moment", () => {
    const sim = newSim("storm");
    let now = 0;
    const run = (until: () => boolean) => {
      while (!until()) {
        if (now > 120_000) throw new Error("never happens");
        now += TICK;
        sim.step(now);
      }
    };
    run(() => sim.frame().state.x === LAYOUT.digits[1]);
    sim.notify("bolt");
    run(() => !!sim.frame().state.hide && sim.frame().state.eyes === "open");
    sim.notify("bolt");
    expect(sim.frame().state.eyes).toBe("closed");
    const until = now + 1500;
    run(() => now >= until);
    expect(sim.frame().state.eyes).toBe("open");
  });
});

describe("clear night", () => {
  const twitched = (frames: CatFrame[]) => frames.filter((f) => f.state.pose === "sit" && f.state.look === -1);

  test("the shooting star makes it look and twitch an ear", () => {
    const event = play("clear-night", "shoot", waiting("clear-night"));
    const quiet = play("clear-night");
    expect(event.ms).toBeLessThan(quiet.ms);
    expect(twitched(event.frames).some((f) => f.state.ear)).toBe(true);
  });

  test("with no shooting star it carries on: yawns and goes home", () => {
    const { frames, ms } = play("clear-night");
    expect(ms).toBeGreaterThan(30_000);
    expect(frames.some((f) => f.state.yawn > 0)).toBe(true);
    expect(frames.every((f) => f.state.wear === "cap")).toBe(true);
  });
});

describe("scheduler", () => {
  /** Ticks a real (not eager) sim and reports every act as [start, end, scene]. */
  function run(sim: CatSim, from: number, to: number, at?: (now: number) => void) {
    const acts: Array<{ start: number; end: number; scene: CatSceneId }> = [];
    let current: CatSceneId | null = null;
    for (let now = from; now <= to; now += sim.act ? TICK : 250) {
      at?.(now);
      sim.step(now);
      if (sim.act && !current) acts.push({ start: now, end: 0, scene: sim.act });
      if (!sim.act && current) acts.at(-1)!.end = now;
      current = sim.act;
    }
    return acts;
  }

  test("the first act begins about 6 s later when it can finish before the next :30", () => {
    const [first] = run(newSim("rain", false), 40_000, 60_000);
    expect(first.start).toBeGreaterThanOrEqual(46_000);
    expect(first.start).toBeLessThanOrEqual(46_500);
  });

  test("otherwise it waits for the next :33", () => {
    const [first] = run(newSim("rain", false), 0, 60_000);
    expect(first.start).toBeGreaterThanOrEqual(33_000);
    expect(first.start).toBeLessThanOrEqual(35_000);
  });

  test("acts start at :33-:35 after a nap of 3 to 5 minutes and are over by :30", () => {
    const acts = run(newSim("rain", false), 0, 3_600_000);
    expect(acts.length).toBeGreaterThan(8);
    for (const [i, act] of acts.entries()) {
      expect(act.start % 60_000).toBeGreaterThanOrEqual(33_000);
      expect(act.start % 60_000).toBeLessThanOrEqual(35_000);
      if (act.end) expect(act.end).toBeLessThanOrEqual(Math.floor(act.start / 60_000) * 60_000 + 90_000);
      if (i === 0) continue;
      const nap = act.start - acts[i - 1].end;
      expect(nap).toBeGreaterThanOrEqual(180_000);
      expect(nap).toBeLessThanOrEqual(360_000);
    }
  });

  test("no weather means napping only; the first weather brings the first act", () => {
    const sim = newSim("none", false);
    expect(run(sim, 0, 1_200_000)).toEqual([]);
    expect(sim.frame().state.asleep).toBe(true);
    sim.setScene("snow");
    const [first] = run(sim, 1_240_000, 1_300_000);
    expect(first.start).toBeGreaterThanOrEqual(1_246_000);
    expect(first.start).toBeLessThanOrEqual(1_246_500);
  });

  test("a weather change does not interrupt the act; the next one uses the new weather", () => {
    const sim = newSim("rain", false);
    const acts = run(sim, 0, 600_000, (now) => {
      if (now > 40_000 && now < 41_000) sim.setScene("snow");
    });
    expect(acts[0].scene).toBe("rain");
    expect(acts[0].end - acts[0].start).toBeGreaterThan(25_000);
    expect(acts[1].scene).toBe("snow");
  });

  test("only a clear night naps with the cap on", () => {
    expect(newSim("clear-night", false).frame().state.wear).toBe("cap");
    expect(newSim("snow", false).frame().state.wear).toBeNull();
  });

  test("eager: acts start at once, naps last 4 s", () => {
    const acts = run(newSim("partly"), 0, 120_000);
    expect(acts[0].start).toBe(0);
    expect(acts[1].start - acts[0].end).toBeGreaterThanOrEqual(4000);
    expect(acts[1].start - acts[0].end).toBeLessThanOrEqual(4500);
  });

  test("a long stall drops the act instead of running it past its window", () => {
    const sim = newSim("rain");
    sim.step(0);
    sim.step(60_000);
    expect(sim.act).toBeNull();
    expect(sim.frame().state.pose).toBe("bed");
  });

  test("a new layout does not rebuild the running script", () => {
    const sim = newSim("rain");
    let now = 0;
    for (; now < 8000; now += TICK) sim.step(now);
    const before = sim.frame().state.x;
    sim.setLayout(catLayout(clockMetrics()));
    expect(sim.act).toBe("rain");
    expect(sim.frame().state.x).toBe(before);
  });
});

describe("minuteChanged", () => {
  const until = (sim: CatSim, done: (f: CatFrame) => boolean) => {
    let now = 0;
    for (; !done(sim.frame()); now += TICK) {
      if (now > 120_000) throw new Error("never happens");
      sim.step(now);
    }
    return now;
  };

  test("hops with open eyes when the cat stands on the digits", () => {
    const sim = newSim("clear-day");
    const now = until(sim, (f) => f.state.pose === "lie");
    sim.minuteChanged();
    for (let t = now; t <= now + 240; t += TICK) sim.step(t);
    expect(sim.frame().state.y).toBeLessThan(LAYOUT.top - 4);
    expect(sim.frame().state.eyes).toBe("open");
    for (let t = now + 320; t < now + 1000; t += TICK) sim.step(t);
    expect(sim.frame().state.y).toBe(LAYOUT.top);
  });

  test("does nothing in bed", () => {
    const sim = newSim("none");
    sim.step(0);
    sim.minuteChanged();
    sim.step(240);
    expect(sim.frame().state.y).toBe(LAYOUT.sleep.y);
    expect(sim.frame().state.eyes).toBe("closed");
  });
});

describe("still frame", () => {
  test("asleep in bed, at breath 0, without zzz", () => {
    const { state } = newSim("clear-night").still();
    expect(state).toMatchObject({ pose: "bed", eyes: "closed", breath: 0, wear: "cap", ...LAYOUT.sleep });
    expect(state.asleep).toBeFalsy();
  });
});

describe("startCat", () => {
  function fakeHost() {
    const timers = new Map<number, { fn: () => void; at: number; ms: number }>();
    const listeners = new Set<() => void>();
    let id = 0;
    const host = {
      time: 40_000,
      now: () => host.time,
      setTimeout: (fn: () => void, ms: number) => {
        timers.set(++id, { fn, at: host.time + ms, ms });
        return id;
      },
      clearTimeout: (n: unknown) => void timers.delete(n as number),
      document: {
        hidden: false,
        addEventListener: (_: string, fn: () => void) => void listeners.add(fn),
        removeEventListener: (_: string, fn: () => void) => void listeners.delete(fn),
      },
    };
    return {
      host,
      timers,
      listeners,
      advance(ms: number) {
        const end = host.time + ms;
        for (;;) {
          const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
          if (!next || next[1].at > end) break;
          timers.delete(next[0]);
          host.time = next[1].at;
          next[1].fn();
        }
        host.time = end;
      },
    };
  }

  function fakeCanvas() {
    const rects: string[] = [];
    const ctx = {
      fillStyle: "",
      globalAlpha: 1,
      clearRect: () => {
        rects.length = 0;
      },
      fillRect: (x: number, y: number, w: number) => void rects.push(`${x},${y},${w},${ctx.fillStyle}`),
    };
    const canvas = { width: 0, height: 0, style: {} as Record<string, string>, getContext: () => ctx };
    return { canvas: canvas as unknown as HTMLCanvasElement, rects };
  }

  test("draws synchronously on a new canvas and keeps the cat where it was", () => {
    const { host, timers, advance } = fakeHost();
    const cat = startCat({ host, rng: mulberry32(2) });
    cat.setWeather("rain", "day");
    const first = fakeCanvas();
    cat.attach(first.canvas, clockMetrics());
    expect(first.canvas.width).toBe(CAT_CANVAS_W / CAT_CELL);
    expect(first.canvas.style.width).toBe(`${CAT_CANVAS_W}px`);
    expect(first.rects.length).toBeGreaterThan(50);
    expect([...timers.values()].map((t) => t.ms)).toEqual([250]);
    advance(20_000);
    expect([...timers.values()].map((t) => t.ms)).toEqual([80]);
    const second = fakeCanvas();
    cat.attach(second.canvas, clockMetrics());
    expect(second.rects).toEqual(first.rects);
    expect(timers.size).toBe(1);
  });

  test("detaching stops the timers and starts again from the nap", () => {
    const { host, timers, listeners, advance } = fakeHost();
    const cat = startCat({ host, rng: mulberry32(2) });
    cat.setWeather("rain", "day");
    cat.attach(fakeCanvas().canvas, clockMetrics());
    advance(20_000);
    cat.attach(null, null);
    expect(timers.size).toBe(0);
    cat.attach(fakeCanvas().canvas, clockMetrics());
    expect([...timers.values()].map((t) => t.ms)).toEqual([250]);
    cat.stop();
    expect(timers.size).toBe(0);
    expect(listeners.size).toBe(0);
  });

  test("still and hidden have no timers", () => {
    const { host, timers, listeners } = fakeHost();
    const cat = startCat({ host });
    cat.attach(fakeCanvas().canvas, clockMetrics());
    host.document.hidden = true;
    for (const fn of listeners) fn();
    expect(timers.size).toBe(0);
    host.document.hidden = false;
    for (const fn of listeners) fn();
    expect(timers.size).toBe(1);
    cat.setStill(true);
    expect(timers.size).toBe(0);
    const still = fakeCanvas();
    cat.attach(still.canvas, clockMetrics());
    expect(still.rects.length).toBeGreaterThan(50);
    expect(timers.size).toBe(0);
    cat.setStill(false);
    expect(timers.size).toBe(1);
  });
});
