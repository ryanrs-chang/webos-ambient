import { describe, expect, test } from "bun:test";
import { type CatState, createPainter, drawCat, PALETTE, walkLegs } from "../src/effects/catSprite";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

function fakeSink() {
  const rects: Rect[] = [];
  return {
    rects,
    fillStyle: "" as string | CanvasGradient | CanvasPattern,
    globalAlpha: 1,
    fillRect(x: number, y: number, w: number, h: number) {
      rects.push({ x, y, w, h, color: String(this.fillStyle) });
    },
  };
}

const BED = { x: 200, floor: 143 };
const base: CatState = {
  t: 0,
  x: 100,
  y: 67,
  face: 1,
  phase: 0,
  air: false,
  pose: "sit",
  breath: 0,
  tail: 0,
  eyes: "open",
  look: 0,
  ear: false,
  yawn: 0,
  wear: null,
  snow: 0,
  bat: 0,
  peek: 0,
  bits: [],
};
const asleep: CatState = { ...base, x: 246, y: 133, face: -1, pose: "bed", eyes: "closed", asleep: true };

function paint(state: CatState): Rect[] {
  const sink = fakeSink();
  drawCat(createPainter(360, 147), sink, { state, bed: BED, alpha: 1 });
  return sink.rects;
}

describe("walkLegs", () => {
  const walking = (face: 1 | -1, phase: number) => ({ x: 100, face, phase, air: false, wear: null }) as const;

  test("four feet on the ground, three when a front leg holds the umbrella", () => {
    expect(walkLegs(walking(1, 0))).toHaveLength(4);
    expect(walkLegs({ ...walking(-1, 2), wear: "umbrella" })).toHaveLength(3);
  });

  test("a lifted foot moves toward the way the cat faces, both ways", () => {
    for (const face of [1, -1] as const) {
      let lifted = 0;
      for (let phase = 0; phase < 6.3; phase += 0.3) {
        const now = walkLegs(walking(face, phase));
        const next = walkLegs(walking(face, phase + 0.05));
        now.forEach((leg, i) => {
          if (leg.lift <= 0.3) return;
          lifted++;
          expect((next[i].x - leg.x) * face).toBeGreaterThan(0);
        });
      }
      expect(lifted).toBeGreaterThan(10);
    }
  });
});

describe("drawCat", () => {
  test("an asleep frame and an awake frame both draw something, and differ", () => {
    const sleeping = paint(asleep);
    const awake = paint(base);
    expect(sleeping.length).toBeGreaterThan(50);
    expect(awake.length).toBeGreaterThan(50);
    expect(awake).not.toEqual(sleeping);
  });

  test("no colour is brighter than #bdbdbd in any channel", () => {
    for (const color of Object.values(PALETTE)) {
      for (const i of [1, 3, 5]) expect(Number.parseInt(color.slice(i, i + 2), 16)).toBeLessThanOrEqual(0xbd);
    }
    for (const r of paint(base)) expect(Object.values(PALETTE) as string[]).toContain(r.color);
  });

  test("horizontal runs of one colour are a single rect", () => {
    const rects = paint(base);
    expect(rects.some((r) => r.w > 4)).toBe(true);
    const ends = new Set(rects.map((r) => `${r.x + r.w},${r.y},${r.color}`));
    expect(rects.every((r) => r.h === 1)).toBe(true);
    // Two rects of one layer never touch end to start in the same colour (layers may, so allow a few).
    expect(rects.filter((r) => ends.has(`${r.x},${r.y},${r.color}`)).length).toBeLessThan(rects.length / 10);
  });

  test("the layer buffer is allocated once and left empty after a frame", () => {
    const painter = createPainter(360, 147);
    const cells = painter.cells;
    for (let i = 0; i < 3; i++) drawCat(painter, fakeSink(), { state: base, bed: BED, alpha: 1 });
    expect(painter.cells).toBe(cells);
    expect(cells.every((c) => c === 0)).toBe(true);
    expect(painter.clipped).toBe(0);
  });

  test("counts what falls outside the canvas", () => {
    const painter = createPainter(360, 147);
    drawCat(painter, fakeSink(), { state: { ...base, y: 10 }, bed: BED, alpha: 1 });
    expect(painter.clipped).toBeGreaterThan(0);
  });
});
