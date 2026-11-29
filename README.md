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
