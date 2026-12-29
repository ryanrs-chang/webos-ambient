# Calico cat demos

Four pixel-art calico scenes (a bed and a blanket in each), drawn by shapes on a 120x72 canvas scaled up. Reference
material like `demos/weather`: excluded from lint and from the build. Open `index.html`; no build, no network.

| Input | Does |
| --- | --- |
| `1`-`4`, Left / Right | Pick a scene: round bed, small bed, kotatsu, cave bed (default) |
| `H` | Hide the buttons |
| `?v=2`, `?clean` | Start on a scene; start with the buttons hidden |
| `?act=yawn&at=0.5` | Hold one pose (`ear`, `tail`, `knead`, `yawn`, `look`, `pom` on scene 4; progress 0-1) |

Motions fire every few seconds here; the app would space them 20-60 s apart.

## Weather theatre (`weather.html`)

The cat walks between its bed and the window and acts out the weather, one looping script per weather (`SCENES` in
`weather.js`). Drawing helpers shared by all pages are in `shared.js`; the bed and the walking cat are in `actor.js`. Temperatures shown are samples.

| Input | Does |
| --- | --- |
| `1`-`8`, Left / Right | Clear day, clear night, partly cloudy, overcast, rain, storm, snow, fog |
| `H` | Hide the buttons |
| `?k=rain` | Start on one weather (`clear-day`, `clear-night`, `partly`, `cloudy`, `rain`, `storm`, `snow`, `fog`) |
| `?t=6000` | Hold the frame 6 s into the script |

## On the clock (`clock.html`)

The chosen direction: a smaller cat walks on top of the clock digits, its bed stands to the right, and the weather fills
the whole screen. The background is `demos/weather/v1-cinematic.html?embed` in an iframe; `clock.js` tells it which
weather to show and when to fire lightning or a shooting star, so the cat reacts on cue. Each loop starts with a nap
(4 s here; minutes in the app). The whole group relocates about once a minute, only during a nap.

| Input | Does |
| --- | --- |
| `1`-`8`, Left / Right, `H` | As in the weather theatre |
| `?k=storm` | Start on one weather |
| `?size=4` | A larger cat (4 screen pixels per cat pixel instead of 3) |
| `?t=6000` | Hold the cat 6 s into the script |
