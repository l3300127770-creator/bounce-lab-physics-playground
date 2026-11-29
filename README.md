# bounce-lab-physics-playground

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/l3300127770-creator/bounce-lab-physics-playground/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/l3300127770-creator/bounce-lab-physics-playground/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Bounce Lab — an original 2D physics sandbox playground: stack towers, run dominoes, swing a wrecking boulder, with a hand-written rigid-body engine and twelve tools.

## Run it

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>

# Bounce Lab — Physics Playground

An original 2D physics sandbox that runs in a desktop browser from static files.
Stack crates and planks into towers, string ropes and springs between things, pin a
boulder to a crane, drop a bomb, stir a vortex, flip gravity — then watch it all
fall down. The physics engine (rigid bodies, stacking, friction, restitution,
sleeping, rope/rod/spring/pin joints) is written from scratch in `game/src/engine.js`;
there are no libraries and no network requests.

## Play it

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

Open the address in desktop Chrome. Pick a tool from the top bar, drag on the canvas
to size a shape, and let go. Ready-made scenes (Tower Trouble, Domino Day, Pyramid
Party, Newton's Cradle) are one click away in the same bar. Keys: `1`–`0`/`Q`/`E`
choose tools, `Space` pauses, `S` slow motion, `G` cycles gravity, `C` rebuilds the scene.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library (`vendor/makefun-game.ts`,
unchanged from the kit).

## Layout

- `game/index.html` — the page, toolbar and title card (DOM), all styling inline
- `game/src/engine.js` — the engine: broadphase, collision, impulse solver, joints, sleeping
- `game/src/shapes.js` — shape factories and materials
- `game/src/presets.js` — the preset builds
- `game/src/tools.js` — the twelve player tools
- `game/src/render.js` — canvas painting: bench, shadows, ropes, springs, pins
- `game/src/fx.js`, `game/src/sound.js` — dust, sparks, confetti; synthesized pops and thuds
- `game/src/controls.js`, `game/src/stage.js`, `game/src/boot.js` — input, screenshot staging, boot and the loop
- `screenshots/` — the three entry screenshots (`?shot=start|play|end&seed=1` reproduces them)
