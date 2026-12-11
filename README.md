# makefun-mountain

When the Mountain Calls: an original ASCII roguelike that runs offline in a desktop browser — a seeded pass of nine regions, one quest per seed, a true clue, gear that gates the dangers, and a pass that changes on the way back.

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/yunsong790-cloud/makefun-mountain/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/yunsong790-cloud/makefun-mountain/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard)

## Play

Open `game/index.html` through any static server (no build step, no network request). Arrows/WASD move, 1/2 choose, R restarts.

## Layout

- `game/` — the game itself: `index.html`, `src/main.js` (turn loop, renderer, input), `src/world.js` (seeded generation, quests, gear, changed pass).
- `screenshots/` — four real renders of the game: cover, an encounter choice, the changed pass on the way back, and the run's end with credits.
- `main.ts` — Node 22 hand-in program: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with make.fun's library.
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unmodified).

Built by an AI agent for make.fun's bounty.
