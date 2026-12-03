# Cinder Loop GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/tiars837/racing-game-02-dec/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/tiars837/racing-game-02-dec/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down 2D circuit racer built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Four cars, three laps, one loop: a fast top straight, a tight hairpin, a bottom chicane and a sweeping left-hander. Brake early, carry speed through the sweeper, and don't let the grass eat your pace.

## How to play

- **Arrow keys / WASD** — drive (up accelerates, down brakes and reverses)
- **R** — reset the car to the track / race again after the finish
- **P** — pause, **M** — mute
- **Enter / click** — start the race

The HUD shows the lap counter, your position out of four, a speed readout in km/h and the race clock. Off the asphalt the car slows and kicks up dust; hard steering at speed breaks the rear loose into a visible drift.

## Under the hood

- Vanilla JavaScript on a 2D canvas — no libraries, no network requests, every file under `game/`.
- The circuit is a closed Catmull-Rom spline resampled to evenly spaced points; cars track their progress along it for laps, positions and the AI racing line.
- AI drivers brake for corners by the bend ahead and rubber-band to keep the field close for the whole race.
- Engine hum, tyre noise, countdown beeps and a finish jingle are synthesised with WebAudio — no audio files.
- Seeded randomness only (`src/random.js`), so races and screenshots are reproducible.

## Layout

- `main.ts` — entrypoint: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the kit's `buildDossier`.
- `game/index.html` — the page; `game/src/` holds the game, one file per job (`config`, `track`, `car`, `audio`, `input`, `main`, `random`).
- `screenshots/` — four renders of the game itself, taken in a headless browser.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.

## Run it locally

Serve the repository over HTTP and open `game/index.html`, for example:

```sh
python3 -m http.server 8000
# open http://localhost:8000/game/index.html
```

Add `?demo=1` to let the AI drive your car, and `?fast=25` to jump 25 seconds into the race.
