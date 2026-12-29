import { timeHtml } from "../anim";
import { formatDate, formatTime } from "../clock";
import { CAT_CANVAS_H, CAT_CANVAS_W, CAT_HEADROOM, CAT_MARGIN_LEFT } from "../effects/cat";
import { CAT_CELL } from "../effects/catSprite";
import { CAT_THEME_ID } from "../effects/cinematic";
import { indoorLine } from "../indoor";
import { type WeatherLineHooks, weatherLine } from "./cinematic";
import { esc, type Theme } from "./types";

/**
 * Top of the clock's line box to the flat top of its digits' ink, CSS px: the bundled font at 300px / line-height 1,
 * measured in Chrome (the baseline is 281 px down, the ink CAT_INK_H = 218 px above it).
 */
const INK_GAP = 63;
/** Puts the digits' ink top CAT_HEADROOM below the canvas top, where the cat's feet are. */
const PAD_TOP = CAT_HEADROOM - INK_GAP;

const HOOKS: WeatherLineHooks = {
  weather: "t-cat__weather",
  place: "t-cat__place",
  temp: "t-cat__temp",
  label: "t-cat__label",
  range: "t-cat__range",
};

/**
 * 三花貓: a pixel cat that lives on top of the big clock, over the cinematic weather scene. The canvas is drawn on
 * from outside; `.t-cat__base` is a zero-size probe on the clock's baseline so its offsetTop can be measured.
 */
export const cat: Theme = {
  id: CAT_THEME_ID,
  name: "三花貓",
  render(state) {
    const { now, config } = state;
    return (
      `<div class="t-cat flex flex-col items-start gap-8">` +
      `<div class="t-cat__stage relative text-left" style="width:${CAT_CANVAS_W}px;padding:${PAD_TOP}px 0 0 ${CAT_MARGIN_LEFT}px">` +
      `<div class="t-cat__time text-tv-300 font-extralight leading-none tracking-[0.02em] tabular-nums">` +
      timeHtml(formatTime(now, config.timeZone), state.anim?.prevTime ?? null) +
      `<span class="t-cat__base inline-block h-0 w-0 align-baseline" aria-hidden="true"></span>` +
      `</div>` +
      `<canvas class="t-cat__canvas pointer-events-none absolute top-0 left-0 [image-rendering:pixelated]" width="${CAT_CANVAS_W / CAT_CELL}" height="${CAT_CANVAS_H / CAT_CELL}" style="width:${CAT_CANVAS_W}px;height:${CAT_CANVAS_H}px" aria-hidden="true"></canvas>` +
      `</div>` +
      // Centred under the digits, not under the bed: 735px is "HH:MM" in that font (four 164px digits, a 78px
      // colon). A longer line widens the column to the right.
      `<div class="t-cat__info flex w-fit min-w-[735px] flex-col items-center gap-8" style="margin-left:${CAT_MARGIN_LEFT}px">` +
      `<div class="t-cat__date shimmer w-fit text-tv-40 tracking-[0.08em] text-fg-dim">${esc(formatDate(now, config.timeZone))}</div>` +
      weatherLine(state, HOOKS) +
      indoorLine(state.indoor, "text-tv-32 tracking-[0.04em]") +
      `</div>` +
      `</div>`
    );
  },
};
