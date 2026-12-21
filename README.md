[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/23Cellos/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/23Cellos/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Aurora Rescue: Night Mail

Built with the Muse Ember model (opencode/muse-ember-1.1-free) via OpenCode.

An original browser flight game: pilot a small rescue helicopter under aurora
skies, delivering supply crates to stranded mountain cabins before dawn.

## How to play

- **Tilt left/right** — `←` / `→` or `A` / `D`: lean the helicopter and build
  sideways speed. Feather the tilt; full tilt at full speed is how crates miss.
- **Thrust / descend** — `↑` / `W` climbs, `↓` / `S` pushes down. Release both
  and the stabilizer settles you toward a hover.
- **Drop crate** — `Space` (or a quick tap). Watch the dashed drop guide: it
  simulates the crate's fall and paints the predicted landing spot. Green is a
  PERFECT drop, gold is close. Chain successful drops within 14 seconds to grow
  the combo multiplier (up to x5).
- **Load & refuel** — hover low and slow over the DEPOT pad (left edge of the
  valley) to pick up a crate and take on fuel. You start each run already loaded.
- **Pause** — `P` or `Esc`. **Restart** — `R`. **Mute** — `M`.
- **Touch / mouse** — hold and drag: horizontal position tilts, vertical thrusts.
  A quick tap drops a crate / confirms a screen.

## The mission

- Rescue all **6 cabins**. Each cabin pad shows concentric target rings
  (red = good, gold = great, green = perfect) and a lamp: red blinking SOS while
  it still needs crates, steady green with a waving flag once saved. Later cabins
  may need two crates. A rescued cabin grants +8 seconds and a bonus scaled by
  your combo.
- Fly through **SOS beacon rings** to tune them: +150 points, +8 fuel, +3 seconds.
- **Fuel** burns faster while thrusting hard and tilting. The gauge flashes red
  under 25% — get back to the depot or flame out and sink.
- **Timer**: 180 seconds to dawn. Deliveries and beacons add time back.
- **Hull**: 3 hearts. Rock spires always hurt; hard landings on steep slopes
  hurt, gentle ones don't. A crash costs a heart, the carried crate, and four
  seconds, and puts you back at the depot with reserve fuel.
- **Storm gusts** — dashed wind zones with streaming arrows shove the helicopter
  sideways and buffet it vertically. Gusts strengthen every two deliveries
  (Level 2–6), as does the ambient valley wind.
- The valley is a seeded 5,200-unit night landscape: aurora ribbons, parallax
  mountain ranges, snowfields, pines, rock spires, one depot and six cabins.
  A minimap along the bottom edge tracks depot, cabins, beacons and your camera.

The HUD shows score and combo, mission time, level, cabins saved, hull hearts,
fuel, cargo state, wind — plus flight instruments for **altitude** (ft), **speed**
(kt), **heading** (compass tape) and climb/sink. Win by rescuing every cabin;
lose when the timer expires or the hull is gone.

## Running it

No build step, no dependencies, no network, no assets — plain static files.

```sh
node serve.ts            # serves game/ at http://localhost:8080
# then open http://localhost:8080 in a desktop browser
```

Serve it rather than opening the file directly — browsers block ES-module
imports from `file://` pages, and `serve.ts` above is the supported way.

Hand-in build (writes `out/dossier.json` via the vendored make.fun library):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshot modes

Deterministic staged scenes (same `seed` gives the same frame):

- `game/?shot=start&seed=1` — title screen over the valley
- `game/?shot=play&seed=1` — mid-run crate delivery lined up on Cabin 2's pad
- `game/?shot=end&seed=1` — rescue-complete finale

`screenshots/` holds JPEG captures of these three scenes (1-start, 2-play, 3-end).

## Structure

- `game/index.html` — the page; loads only `./src/main.js`.
- `game/src/config.js` — all tuning numbers, colours and scoring.
- `game/src/random.js` — seeded mulberry32 RNG (deterministic valleys).
- `game/src/world.js` — simulation only: terrain, cabins, spires, beacons,
  gusts, physics, fuel, collisions, combos, events. No DOM.
- `game/src/input.js` — keyboard + touch/mouse axes and one-shot actions.
- `game/src/sound.js` — WebAudio bleeps synthesized on the fly (M mutes).
- `game/src/render.js` — canvas drawing: aurora, parallax mountains, valley,
  helicopter, HUD instruments, minimap, title/pause/game-over panels.
- `game/src/shots.js` — the deterministic `?shot=` staging scenes.
- `game/src/main.js` — boot, fixed-step loop, screens, sound triggers, best score.
- `main.ts`, `serve.ts`, `vendor/makefun-game.ts`, `shots.json`, `LICENSE` —
  the make.fun hand-in program, local server, vendored dossier library,
  screenshot manifest and MIT license.

Sound is generated with WebAudio (no audio files) and starts after your first
key press or tap, as browsers require.
