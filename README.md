# makefun-best-turn-based-tactics-game-20261213

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/alprasta/makefun-best-turn-based-tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/alprasta/makefun-best-turn-based-tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**The Ninth Bell — tactics of the flooded archive.** A complete turn-based
tactics game painted as a living nautical chart. Five Chartkeepers — a
Captain, a Harpooner, a Tidecaller, a Runner and a Bulwark — hold the
causeways of a drowned archive against the Wreckborn, who climb out of the
shallows whenever a bell-shrine tolls. Three campaign maps that each end a
different way: rout the Wreckborn on the causeway, hold the bell-shrine for
three tolls, then cross the whirlpool flats and silence the Cantor before
the twelfth bell.

## How it plays

- **Grid tactics with honest numbers.** Click a Chartkeeper: blue tiles are
  its movement reach over real terrain costs, red marks its attack range,
  and hovering an enemy shows the exact forecast — damage, hit chance,
  flanking, cover, and the counterattack coming back — before you commit.
- **Terrain that matters.** Kelpwood is cover (-3 damage taken), shallows
  slow wading units, reef rock blocks the tile, causeway planks are fast,
  bell-tower rises grant +1 range and +2 damage, whirlpools bite whoever
  ends a phase in them, and the bell-shrine heals its holder.
- **Five distinct Chartkeepers**, each with a signature ability on a
  cooldown: Rally the Watch, Pinning Throw, Mending Tide, Second Wind and
  Stand Behind Me. The Wreckborn answer with Husks, Spitters, Brutes and
  the Cantor, whose Hymn of the Deep knits its guard back together.
- **Flanking and counterattacks.** Strike with an ally on the far side of
  your target for +2 damage; defenders hit back when you attack from
  inside their range, so positioning is the whole game.
- **A turn order you can read.** The side panel carries the objective, a
  speed-ordered turn ribbon for both sides, the selected unit's card, the
  combat forecast and a running battle log. Player phase, Wreckborn phase,
  a tide-clock turn limit on every map.
- **An enemy that thinks.** The Wreckborn AI scores every tile it can reach
  — damage dealt, kills, cover, high ground, the shrine, and who is worth
  hunting — then moves and strikes in speed order while you watch.
- **Sound from nothing.** Bells, splashes and harpoon strings are
  synthesised with WebAudio; there are no audio or image files at all.
  The whole game is hand-written static HTML, CSS and JavaScript modules.

Keyboard: arrows/WASD move the cursor, Enter selects, Tab cycles ready
Chartkeepers, Q uses the ability, E ends the phase, Esc cancels, M mutes.
Mouse does everything too. Deterministic screenshot states live in
`game/src/shots.js` (`?shot=cover|battle|shrine|cantor&seed=7`, see
`shots.json`).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` through any static file server. It plays offline
in a desktop browser with no network request.

To hand the entry in (copies `game/` and `screenshots/` out and writes
`dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable game: `index.html`, `style.css`, and ES modules
  under `game/src/` (`config.js` data, `engine.js` rules + AI,
  `render.js` the chart painter, `main.js` input/loop, `audio.js` synth,
  `rng.js` seeded random, `shots.js` screenshot states).
- `main.ts` — Node 22 entrypoint (plain JavaScript) that writes the dossier.
- `serve.ts` — tiny local static server for `game/`.
- `screenshots/` — four real renders of the game (cover first).
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
