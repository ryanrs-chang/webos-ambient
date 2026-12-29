# webos-ambient

A packaged webOS web app for an LG OLED TV (built for a C6, 1920x1080): a clock and the local weather, on screen all day. Black background, no seconds, and the whole layout sits still on whole pixels (so the text stays sharp) and, every minute, fades out and reappears in another region of the screen, to protect the panel from burn-in.

The forecast comes from [Open-Meteo](https://open-meteo.com/) (no API key). Place, coordinates and time zone come from your own `config.local.json` (see Configuration below); the refresh interval is in `src/config.ts`. All of it is bundled at build time, and so are the burn-in settings: `floatMarginPx` (default 40, the border the content keeps from the screen edge) and the zone relocation. The screen's free area is a 3x3 grid dealt like a shuffled deck, so every region is visited once per nine relocations and never the same one twice in a row. `relocateMinutes` (default 1) is the interval, `relocateOffsetSec` (default 30) the second past the minute it happens at (so it never lands on the :00 digit roll) and `relocateFadeMs` (default 1200) the length of the fade out and of the fade back in. Between relocations the block does not move at all: a continuous drift left the text blurry on the TV. With the system "reduce motion" setting it still relocates, but without the fade.

## Screenshots

Captured headless at 1920x1080 and downscaled to 1280x720, from the bundled forecast fixture with the example place (see Freeze below). Nothing is brightened.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/minimal.png" alt="Minimal theme"><br>Minimal</td>
    <td align="center"><img src="docs/screenshots/forecast.png" alt="Today's forecast theme"><br>Today's forecast</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/analog.png" alt="Analog theme"><br>Analog</td>
    <td align="center"><img src="docs/screenshots/ambient.png" alt="Ambient theme"><br>Ambient</td>
  </tr>
</table>

Effects (not frozen, so the particles and meteors move; the layout jumps to a different spot on the screen every minute, as it does all day):

![Rain effect in the Ambient theme](docs/screenshots/rain.png)

Rain streaks behind the clock in the Ambient theme (`?fx=rain`).

![Clear night with a meteor](docs/screenshots/night.png)

A clear night: faint stars and a shooting star crossing the clock (`?fx=clear-night`).

![The dev panel](docs/screenshots/devpanel.png)

The dev panel on localhost: theme buttons, a weather override, force motion, the four fancy-effect toggles and brightness.

## Configuration

Where the TV is (place name, coordinates, time zone) is personal, so it is never in the source. It lives in `config.local.json`, which is gitignored.

1. `bun run setup` asks for each value (Enter keeps the one in brackets) and writes `config.local.json`. Or script it: `bun run setup --place Greenwich --lat 51.48 --lon 0.01 --tz Europe/London` (flags: `--place`, `--lat`, `--lon`, `--tz`, `--ha-base-url`, `--ha-token`, `--ha-entities a.b,c.d`; keys you leave out keep their current value). You can also `cp config.example.json config.local.json` and edit it.
2. `bun run build` inlines it into `app/main.js` (`scripts/build-js.ts` defines `__USER_CONFIG__`; `src/config.ts` reads it). The packaged app never reads a file at runtime. Without `config.local.json` the build warns and uses `config.example.json`; a config that fails validation (latitude outside -90..90, longitude outside -180..180, empty place, unknown IANA time zone) fails the build and names the bad keys.

| Key          | Meaning                                                                                |
| ------------ | -------------------------------------------------------------------------------------- |
| `place`      | Name shown beside the weather                                                          |
| `latitude`   | -90 to 90                                                                              |
| `longitude`  | -180 to 180                                                                            |
| `timeZone`   | IANA zone, e.g. `Europe/London`                                                        |
| `haBaseUrl`  | Optional Home Assistant URL, e.g. `http://ha.example:8123`                             |
| `haToken`    | Optional Home Assistant long-lived access token (a secret; inlined into `app/main.js`) |
| `haEntities` | Optional list of entity ids to subscribe to, e.g. `["sensor.indoor_co2"]`              |

Home Assistant: with all three `ha*` keys set, `src/ha.ts` connects to HA's WebSocket API, authenticates, subscribes to `haEntities` (`subscribe_entities`) and reconnects with backoff (5 s doubling to 5 min; a rejected token stops it). Every theme draws the readings under the weather (temperature, humidity, CO₂, PM2.5, each entity classified by its `device_class` or unit), with a band word such as 有點悶 or 偏濕 from the thresholds in `src/indoor.ts`.

Gitignored and so never published: `config.local.json`, and the build output `app/main.js` (which contains your values) and `app/style.css`. Committed: `config.example.json` (neutral placeholder values) and everything else, including tuning such as `refreshMinutes` and the burn-in settings, which stay in `src/config.ts`.

Leak guard: `bun run check:secrets` (also part of `bun test`) fails if your latitude, longitude, place, Home Assistant URL or token appears in any file that is, or would be, committed (`git ls-files --cached --others --exclude-standard`). It prints the file, line and key, never the value. It skips itself when there is no `config.local.json`, and ignores whole-number coordinates (too common to match) and values equal to the example's. Run it before the first push. It does not cover the other identity values (the app id and vendor in `app/appinfo.json`, `dev.ryanrs.ambient` in `package.json` and this README).

## Font

The app bundles its font, so the TV and a desktop browser look the same: `app/fonts/ambient-sans.woff2`, a subset of [Noto Sans TC](https://github.com/google/fonts/tree/main/ofl/notosanstc) (SIL OFL, licence in `app/fonts/OFL.txt`) with the full weight axis, about 1.6 MB. It keeps ASCII, Big5's symbols and its 5401 common hanzi (so free text such as the Home Assistant briefing is covered) and every character `src/` uses. `bun run font` rebuilds it (needs [uv](https://docs.astral.sh/uv/)); the result is committed. A character outside the subset falls back to the TV's own font.

## Themes and remote keys

| Theme    | id          | Shows                                                                  |
| -------- | ----------- | ---------------------------------------------------------------------- |
| 極簡     | `minimal`   | Large clock, date, one weather line                                    |
| 今日預報 | `forecast`  | Clock, current conditions, 12-hour strip with rain chance              |
| 指針     | `analog`    | Analog face, time, date, weather line                                  |
| 氛圍     | `ambient`   | Clock on a very dark tint that follows weather and day/night           |
| 電影感   | `cinematic` | Big thin clock, date, one weather line, over a layered film-like scene |
| 三花貓   | `cat`       | A pixel calico cat living on the clock, over the 電影感 scene          |

| Key          | Action                              |
| ------------ | ----------------------------------- |
| Left / Right | Previous / next theme (wraps round) |
| Up / Down    | Brightness +/- 10% (30%-100%)       |
| OK           | Show the current theme name         |

Every theme but 電影感 and 三花貓 (which share the scene below) animates the weather on a canvas behind the clock (`src/effects/particles.ts`): rain and storm streaks (a storm adds a rare, very soft flash), snow, twinkling stars on clear nights, faint light rays on clear days, layered, flat-bottomed clouds drifting slowly for cloudy and fog (fog as wider, lower bands), and partly cloudy as its own thing (a few clouds with light rays by day, or about 40 stars with clouds by night). The effect follows the forecast's current weather and day/night; without a forecast nothing animates. It is deliberately dim and OLED-safe: peak alpha per kind is capped (0.12 to 0.7, thin particles and soft clouds only), nothing stays put (stars respawn elsewhere every 1 to 3 minutes), and it is capped at about 30 fps. 氛圍 shows it at full strength (and is the only theme with the tinted backdrop); the pure-black themes (極簡, 今日預報, 指針) show it at the same strength (an earlier 60% was invisible on a real TV).

### 電影感 (cinematic)

The fifth theme, for when the others get boring: the same clock and weather, but the scene behind it is a richer canvas one, ported from the `v1-cinematic` demo (see Demos below), in `src/effects/cinematic.ts`. Rain in three depth layers with ground splashes, layered drifting clouds, swaying fog bands, three-layer snow with wind gusts, twinkling stars with a dim moon and a shooting star, a soft sun with two counter-rotating ray layers and dust motes, and a double-pulse lightning flash with a thin bolt. All timings are realistic, not the demo's: lightning every 20 to 60 s (storm only), a shooting star every 15 to 45 s (clear or partly cloudy night only). It follows the forecast like the other themes (and the dev panel's weather selector / `?fx=`).

- **One engine at a time.** While this theme (or 三花貓) is active its scene draws on the `#effects` canvas _instead of_ the regular particles scene, and the meteors layer is off (it has its own shooting star); switching to any other theme restores both.
- **Dim.** Alpha caps (times the usual intensity): rain 0.40, clouds 0.18, fog 0.20, snow 0.55, stars 0.70, lightning flash 0.10, shooting star 0.45.
- **Reduced motion and `?freeze=1`:** the scene is off (an empty canvas, not a frozen frame: a still sun glow would sit on the panel all day). The clock and weather line are unaffected. The dev panel's 強制動畫 turns it back on.
- The text is a normal content-sized block, so the one-minute zone relocation moves it like every other theme.

### 三花貓 (cat)

The sixth theme: a pixel-art calico naps in a bed to the right of a big clock, and every 3 to 5 minutes gets up, walks on top of the digits, acts out the weather and goes back to bed. The background is the 電影感 scene, and the cat reacts to its lightning and shooting stars.

| Weather       | What the cat does                                                        |
| ------------- | ------------------------------------------------------------------------ |
| Clear day     | Yawns, lies on the digits in sunglasses, rolls over                      |
| Clear night   | Wears a nightcap, sits and waits for a shooting star                     |
| Partly cloudy | Bats a small cloud until it bursts, then lies down                       |
| Cloudy        | Plays with a ball of yarn and knocks it off the end                      |
| Rain          | Walks out with an umbrella, then comes back and pulls up the blanket     |
| Storm         | Waits for the lightning, is startled, dashes to bed and hides            |
| Snow          | Sits while snow piles on its head, then shakes it off and hurries to bed |
| Fog           | Creeps out with a lantern, fading into the fog                           |

- An act lasts at most 55 s and starts at :33 to :35 of a minute, just after the relocation at :30, so the screen never jumps under a walking cat. The first one, about 6 s after the theme appears, does not wait for :33 if there is time for it.
- Reduced motion and `?freeze=1`: one still frame of the cat asleep in bed, no scene behind.
- Dev only: `?cat=eager` (localhost or `?dev=1`) runs the acts back to back with 4 s naps.

### Fancy effects

Four more effects, inspired by [Magic UI](https://magicui.design) (meteors, shimmer, orbiting circles, blur-fade) but plain CSS keyframes on `transform` and `opacity` (blur only on the small `#content` entrance): no React, no Motion. All are dim, moving, and off under reduced motion and `?freeze=1`. The TV runs all four.

- **Meteors** (`src/effects/meteors.ts`, `#meteors` layer between `#effects` and `#stage`): on a clear or partly cloudy night (the shown forecast, or the dev weather preview) in every theme but 電影感 and 三花貓, one shooting star every 8 to 25 s: a 1 to 2 px line with a gradient tail, starting along the top or right edge, travelling 600 to 900 px down and to the left in 1.2 to 1.8 s, then removed. Head alpha is at most 0.35, times the theme's intensity (the same as the weather canvas, 1 on every theme now).
- **Shimmer** (`src/effects/shimmer.ts`): every 20 to 60 s a soft glow (peak alpha 0.25, 1.6 s) sweeps once across the date line and the big temperature (`.shimmer` elements, `.shimmer::after`). It is scheduled on its own timer and applied to whatever `.shimmer` elements exist at that moment, so the once-a-minute `innerHTML` rebuild does not matter.
- **Orbiting dots** (`orbit` in `src/icons.ts`): three 3.5 px dots (alpha 0.4) circle the main weather icon of 極簡, 指針 and 今日預報, one rotation every 18, 24 (the other way) and 30 s. They loop forever, so `syncLoops` (`src/anim.ts`) puts them back on the page clock after each rebuild and they never jump. 氛圍 and the hourly strip have none.
- **Blur-fade**: the theme-switch entrance is opacity 0 to 1, blur 8 px to 0 and 8 px up over 500 ms (the leaving animation is unchanged), and the block also blur-fades back in after a relocation jump.

The dev panel has a 特效 row of four checkboxes (流星, 掃光, 環繞點, 模糊淡入), saved in `localStorage` (`ambient.devpanel.fancy`), to compare with and without; off means `html.no-orbit` / `html.no-blur-fade` for the CSS ones and a flag the schedulers check for the others.

Theme and brightness are saved in `localStorage` (`ambient.prefs`).

## Development

```bash
bun install
bun test                  # unit tests
bun run lint              # biome
bunx tsc --noEmit -p .    # types
bun run build             # Tailwind (src/tailwind.css -> app/style.css) then the bundle (src/main.ts -> app/main.js)
bun run dev               # build, then serve app/ on http://localhost:5173 and rebuild app/style.css on every change
```

`bun run dev` builds `app/main.js` once; after editing a `.ts` file run `bun run build:js` (or `build`) and reload. CSS needs nothing: the Tailwind watcher rebuilds it. Both `app/style.css` and `app/main.js` are generated and gitignored.

Offline URL using the bundled fixture:

    http://localhost:5173/?weather=/fixture.json&theme=forecast

Query parameters: `theme` (a theme id), `weather` (forecast URL) and, dev only, `freeze` / `now` (see Freeze below) and `fx` to force the effect, in any theme: `rain`, `storm`, `snow`, `cloudy`, `partly`, `fog`, `clear-day` or `clear-night` (append `-day` or `-night` to pick the daypart, e.g. `partly-night`). `cat=eager` (dev only) is for the cat theme, see 三花貓 above.

### Styling

Styles are [Tailwind CSS v4](https://tailwindcss.com/) (`tailwindcss` and `@tailwindcss/cli`; `tw-animate-css` is imported for later), built to `app/style.css` by `bun run build:css`. No React, no PostCSS.

- `src/tailwind.css` is the entry. It declares the cascade layers `theme < base < components < utilities`, imports Tailwind's theme and utilities (not its preflight, which would change line heights and svg display), then the files in `src/styles/`.
- `src/styles/theme.css`: the design tokens (`@theme`): greys `fg`, `fg-dim`, `fg-faint`, `line`, the blue `accent`, the font stack, the TV type sizes `text-tv-30` ... `text-tv-300`, and `--spacing: 4px` (so `gap-6` is 24px whatever the root font size). `base.css`: the reset, `html`/`body`, the `--dim` brightness.
- Static layout, type and colour of the themes (`src/themes/*.ts`), the hint (`app/index.html`) and the dev panel (`src/devpanel.ts`) are utility classes in the markup. Each element keeps its BEM class (`t-forecast__hour`, `devpanel__btn`) as a hook for tests, hand-written CSS and JS state.
- Hand-written CSS in `src/styles/`, loaded in the `components` layer, which any utility overrides: `stage.css` (`#backdrop`, `#effects`, `#meteors`, `#stage`, `#fade`, `#content`, the theme-switch blur-fade), `motion.css` (digit roll, colon, icon animations, meteor, shimmer and orbit keyframes, forecast entrance, analog sweep, the reduced-motion block), `components.css` (weather states, the forecast grid areas, the rain bar) and `dev.css` (`?freeze=1`). These stay as CSS because JS drives them (float, brightness, relocation fade, state classes), because they are keyframes or pseudo-elements, or because `test/style.test.ts` must be able to check that every reduced-motion rule is scoped `html:not(.force-motion)`.
- Tailwind finds a utility by scanning `src/**/*.ts` and `app/index.html` for its full name, so write class names out in full or pick from a lookup table of full names (see `LINE_SIZES` in `src/themes/minimal.ts`). Never build one with `text-${x}`: it gets no CSS. `test/utilities.test.ts` builds the stylesheet and fails when a rendered utility is missing from it.

### Freeze

`?freeze=1` (http/https only, never from `file://`) makes the page deterministic for screenshots and visual comparison: the content sits at the zone-0 anchor with no relocation, the clock is pinned to 2026-11-24 18:00 Asia/Taipei (the fixture's current hour), all CSS animation and transitions are off and the weather canvas is hidden. `?now=2026-01-02T03:04:00Z` pins the clock on its own (and overrides the freeze clock). For example, with `PORT=5199 bun scripts/serve.ts` running:

    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --window-size=1920,1080 \
      --force-device-scale-factor=1 --virtual-time-budget=4000 --screenshot=/tmp/minimal.png \
      "http://localhost:5199/?weather=/fixture.json&theme=minimal&dev=0&freeze=1"

### Dev panel

On a desktop browser (http/https on `localhost`, `127.0.0.1` or `::1`) a small panel sits at the top right: one button per theme (the active one highlighted, it follows the arrow keys too), a weather selector (自動 = the real forecast, or force rain, storm, snow, clear day/night, partly, cloudy, fog, the same override as `?fx=` but changeable at runtime; it previews the whole scene, so the icon, the label (雨, 雷雨, 雪, 晴, ...), the day/night flag, the backdrop tint and the effect all follow it, while temperatures and the hourly strip stay real) a 強制動畫 (force motion) checkbox, the four 特效 checkboxes (see Fancy effects), and brightness -/+. 強制動畫 makes the app behave as if `prefers-reduced-motion` were off, so every CSS animation, transition and the relocation fade run even when the OS asks for reduced motion (macOS "Reduce motion" is why nothing moves on a Mac); it sets `html.force-motion`, applies at once and is remembered in `localStorage`. Click the gear to collapse it; the choice is remembered in `localStorage`. The mouse cursor is shown while it is on. It sits outside `#stage`, so the float and relocation logic ignores it, and it is never mounted from `file://`, i.e. on the TV.

Add `?dev=1` to get it on another host (e.g. a phone on the LAN) and `?dev=0` to hide it on localhost. `PORT=5174 bun scripts/serve.ts` runs a second dev server on another port.

## Demos

`demos/weather/` holds four standalone weather-scene demos that were built before the app themes (open `demos/weather/index.html`; no build). They are reference material, kept for later: excluded from lint and from the build, and not part of the packaged app. 電影感 is the first one ported into a theme. See [`demos/weather/README.md`](demos/weather/README.md) for what each is, their status and how to port another.

`demos/cat/` holds the pixel-art calico studies (beds, a weather theatre and the cat on a clock) that 三花貓 was ported from; see [`demos/cat/README.md`](demos/cat/README.md).

## Install on the TV

1. On the TV, install the **Developer Mode** app from the LG Content Store and sign in with an LG developer account. Turn Dev Mode Status on and the Key Server on.
2. Add the TV as a device named `tv`: `bunx ares-setup-device`.
3. Build and install:

```bash
bun run package      # build + ares-package into dist/
bun run install:tv   # ares-install -d tv dist/*.ipk
bun run launch:tv    # ares-launch -d tv dev.ryanrs.ambient
```

`bun run inspect:tv` opens the remote DevTools.

Developer Mode sessions expire. When the session lapses the TV removes sideloaded apps, so renew it in the Developer Mode app (and reinstall if the app is gone).

## Keeping the TV on the app (screen saver / Always Ready)

After a few idle minutes a webOS OLED starts its screen saver, and on recent models (webOS 24+) that hands over to Always Ready, so a clock that nobody touches would be replaced. webOS has no public per-app switch and no `requiredPermissions` entry for this; `src/keepAwake.ts` uses the undocumented tvpower screen-saver vote that Kodi, RetroArch and several webOS media apps use:

1. subscribe to `luna://com.webos.service.tvpower/power/registerScreenSaverRequest` (`{subscribe: true, clientName}`);
2. each time the TV is about to start the saver it publishes a message with a `timestamp`;
3. answer it with `luna://com.webos.service.tvpower/power/responseScreenSaverRequest` and `{clientName, ack: false, timestamp}`.

It runs once at start, logs `[keepAwake] ...` lines to the console (`bun run inspect:tv`), never throws, and is a no-op in a desktop browser (no service bridge). Keeping the screen on is acceptable here because the content relocates every minute (burn-in protection above).

`appinfo.json` has no `requiredACG`: per LG's [ACG guide](https://webostv.developer.lge.com/develop/guides/acg-guide) the field is unsupported up to webOS TV 25, optional on 26 (adding it turns enforcement on) and mandatory from 27, and none of its listed groups covers tvpower, so declaring `[]` could make the call fail. `ares-package` therefore still prints a warning about it. If webOS 27 requires it and the call is then refused, the console line `tvpower refused: ...` is where it shows.

What the app cannot override, because they are user settings or firmware:

- **Auto Power Off** (Settings > General > System > Time & Timer, a 4 hour no-input timer on some regions and models) switches the TV off; Always Ready may then show. Turn it off in that menu if the TV should stay on all day.
- **Energy Saving** (Settings > General > Energy Saving / Eco) dims or blanks the screen on its own timers.
- **Always Ready** (Settings > General > Always Ready) is the TV's own off-state; it can be disabled there.
- Any remote key, an input switch or the TV's own timers can still leave the app.

## Launch from Home Assistant

Use the `webostv.command` action with `system.launcher/launch`:

```yaml
action: webostv.command
data:
  entity_id: media_player.lg_tv
  command: system.launcher/launch
  payload:
    id: dev.ryanrs.ambient
    params:
      theme: minimal # or any other id in the theme table, e.g. cat
```

If the app is already running, `theme` is applied through the `webOSRelaunch` event.

## Open items

- Untested: whether the app can stop the webOS screensaver. Until checked, assume the TV's own screensaver settings apply.
- Auto Power Off after 4 hours puts the TV in standby (Always Ready), so the app does not stay on screen through the night unless that setting is changed.
