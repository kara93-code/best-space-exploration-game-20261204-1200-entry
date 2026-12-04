# KITEWAKE SALVAGE — 6 Sites · 1 Carrier · 720 Alloy · 6 Origins

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/kara93-code/best-space-exploration-game-20261204-1200-entry/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/kara93-code/best-space-exploration-game-20261204-1200-entry/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Entry for the [make.fun bounty "Make the best space exploration game"](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

A complete 3D space exploration game for the make.fun
best-space-exploration-game bounty. Fly a salvage ship through a dense
debris field near a small moon, tractor-lock the marked module at each of
six named wreck sites, and tow it to the carrier docking net. Every
delivery logs the module's origin and unlocks the next site.

## The tow pays

Delivery Alloy = module value × tension bonus (up to ×1.8) × origin bonus
(×1.4 first time) — a slingshot release that coasts into the net pays
×1.5 more. The banner on every frame shows the factors, never a bare
number.

## Play

- **W/S** thrust, **A/D** turn — thrust burns fuel, the carrier refuels you
- **Click** a marked module to lock the tractor beam; the load swings on
  its tether with real momentum
- **Space / right-click** slingshot-release the load toward the net
- **E** scan (320 m) to tag modules and their Alloy values
- 5:00 shift clock; log all 6 origins before it runs out

## Tech

Three.js (vendored `game/vendor/three.module.min.js`), plain ES modules,
no network requests. `main.ts` hands in `game/` + `screenshots/` +
`dossier.json` via the kit's `buildDossier`. Screenshots are real renders
of this code, staged with `?shot=tow|deliver|scan|start` (see `shots.json`).
