# Senja Sprint — Harbour Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Rizaltri13/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Rizaltri13/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Entry for the [make.fun](https://make.fun) bounty
[**best-racing-game-20261202-2000: Make the best racing game**](https://make.fun/bounty/best-racing-game-20261202-2000).

A top-down arcade racer set on a harbour circuit at sunset. Three laps against
three rivals — brake early for the hairpin, cut the apex, stay off the sand.
Keyboard and mouse, no network, no assets: every pixel is drawn in code and
every sound is synthesised with WebAudio.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open
http://localhost:8080).

- **↑ / W** — gas, **↓ / S** — brake, **← → / A D** — steer
- **Enter / Space** or click — start, restart
- **P / Esc** — pause

The HUD shows the lap counter, your position, race time, best lap, a live
minimap of the whole circuit and a big speed readout. Off the tarmac the car
slows on sand; hard steering at speed breaks into a drift and leaves skid
marks. The race ends at the checkered line after lap 3, with final standings
and your best lap.

## The circuit

A 14-corner harbour loop: a long start straight past the grandstand, a fast
right-hand sweeper, a tight hairpin by the containers, and an S-curve back
along the basin. Kerbs mark the hard corners; the infield holds the harbour
water, moored boats and the cranes that load them.

## Files

- `game/` — the playable game, plain static files: `index.html` plus ES
  modules under `src/` (one job each: `track.js` builds the circuit,
  `car.js` drives, `world.js` runs the race, `render.js` paints it,
  `audio.js` synthesises the sound, `input.js` reads keys and clicks,
  `shots.js` stages the screenshots, `main.js` boots the loop)
- `main.ts` — the hand-in program (Node 22): copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — four real renders of the game's own code: title,
  mid-race, the finish-line run and the results
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
