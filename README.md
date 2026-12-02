# emberline-grand-prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/dagedao/emberline-grand-prix/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/dagedao/emberline-grand-prix/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Emberline Grand Prix** — a top-down 2D circuit racer, built from scratch for make.fun's "Make the best racing game" bounty. Three laps of the Emberline Circuit against three AI rivals: a long start straight, a fast right sweeper, a tight hairpin that rewards braking early, and a pair of S-curves to drift through. Pick your car — the balanced Comet, the top-speed Falcon, or the grippy Badger — and hold the field behind you to the chequered flag.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files (canvas, ES modules, WebAudio synth sounds) that run offline in a desktop browser.

## Drive

- **↑ / W** accelerate · **↓ / S** brake · **← → / A D** steer · **Space** handbrake (drift)
- **Enter** start · **Esc** pause · **R** restart · **M** mute
- Mouse: pick a car on the title screen, then click **RACE**

## The race

- 3 laps, 4 cars, grid start under three red lights
- Lap counter, live position, race time, best lap and a big speed readout up top; minimap bottom-right
- Off-track grass drags, the wall scrapes speed off and throws sparks, hard steering at speed slides the tail out with smoke and skid marks
- AI rivals rubber-band just enough to keep the field close for a whole race
- Deterministic screenshot scenes: `?shot=start`, `?shot=race`, `?shot=duel`, `?shot=finish`

## Layout

- `game/index.html` — the page; `game/src/` — one file per job: `config` (circuit, cars, tuning), `track` (spline geometry), `world` (race, physics, AI), `render` (canvas, HUD, menus), `input`, `audio`, `shots`, `main`
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — real renders of the game in a desktop browser

---

<sub>Entered on [make.fun](https://make.fun/?ref=hbm07qwe&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
