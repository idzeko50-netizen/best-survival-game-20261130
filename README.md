# Emberfall

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/idzeko50-netizen/best-survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/idzeko50-netizen/best-survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A lone keeper survives in a pine valley under an ash-grey sky. Chop wood, mine stone, pick berries, craft a campfire — and keep it lit, because when night falls the ember-wolves come out of the trees. Firelight holds them at the edge; a wooden spear drives them off. Hunger drains faster at night, and the cold bites anyone caught outside the light. Survive as many days as you can.

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network, just static files.

## Controls

- **WASD / arrows** — move
- **Space or click** — gather, chop, mine, attack
- **E** — eat a berry · cook berries and feed the fire at a campfire
- **C** — craft menu (1–4 to craft)
- **1–5** — hotbar (berry, wood, stone, torch, spear)
- **M** — mute · **P / Esc** — pause · **R** — try again after the valley keeps you

## The loop

Gather → craft → danger. Pines give wood, rocks give stone, bushes give berries. Wood and stone become a campfire, a torch, a spear, a log wall. Every choice spends one resource to save another: wood burned to keep the fire alive is wood that cannot become a wall. Berries roast over the fire into a far more filling meal. At dawn the wolves melt back into the trees — and night comes again.

## How it is built

Plain vanilla Canvas 2D, no libraries, no build step, no network requests. The source is split by job — `world.js` (terrain, clock, weather), `player` movement and survival in `world.js`, `gather.js` (chop/mine/pick/cook), `craft.js` (recipes), `creatures.js` (ember-wolves and crows), `render.js` (the valley, firelight, night), `hud.js` (meters, hotbar, craft menu), `audio.js` (synthesized WebAudio sounds, no audio files), `random.js` (seeded valley), `shots.js` (deterministic screenshot scenes). The valley is seeded and deterministic: `?seed=N` fixes it, and `?shot=night|day|craft|dawn` stages a real, reachable game state for a screenshot.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ad0wkz82&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
