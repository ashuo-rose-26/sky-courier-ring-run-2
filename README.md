# Sky Courier: Ring Run

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/ashuo-rose-26/sky-courier-ring-run-2/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/ashuo-rose-26/sky-courier-ring-run-2/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A complete little flight game that plays offline in a desktop browser.
You are the valley's mail pilot: thread golden rings over river, pine
forest and snowline, drop parcels on the river docks, mind your fuel
and hull, and bring the plane home to the home strip.

Entered in the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).

## Play

Open `game/index.html` in desktop Chrome, or serve it:

```sh
node serve.ts   # http://localhost:8080
```

Pick one of three sorties — Ring Run, River Post, Snowline Mail — then
take off: hold **W** for throttle and ease **↑** to rotate.

| Control | What it does |
| --- | --- |
| Mouse | steer (bank and pitch) |
| A / D or ← / → | bank |
| ↑ / ↓ | pitch |
| W / S | throttle up / down |
| B or Space | brake |
| G | landing gear |
| E | drop a parcel (River Post) |
| C | chase / cockpit camera |
| P | pause |
| R | restart the sortie |
| M | mute |

## The flying

- **Rings** pay 300. Through the centre third pays +250; kissing the
  rim pays +150. Chain rings inside 14 seconds and each next ring is
  worth 25% more — the chime climbs a scale as the combo grows.
- **Throttle discipline matters**: climbing bleeds speed, gear and
  brakes add drag, and below stall speed the nose drops until you
  trade height for speed again.
- **Fuel and hull** turn each sortie into decisions. A smooth landing
  on the strip pays +500; a field landing is survivable and
  embarrassing; anything harder ends the day in the workshop.
- The valley is one analytic landscape — winding river with sun
  glint, pine hills, cottages, fluffy drifting clouds and misty snow
  peaks — rendered on plain canvas with a chase camera. No assets,
  no network, no build step.

## Layout

- `game/` — the playable game: `index.html`, `style.css`, and
  `src/` modules with one job each (`world`, `flight`, `render`,
  `hud`, `input`, `audio`, `config`, `main`).
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` via
  `vendor/makefun-game.ts` (the kit's copy, unchanged).
- `screenshots/` — real renders of the game (`?shot=1..4` scenes
  flown by the in-game autopilot).
- `serve.ts` — dependency-free static server for play-testing.

## Hand in / reproduce

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Node 22.18 or later; nothing to install.

## License

MIT — see `LICENSE`.
