// The screenshot scenes behind ?shot=start|play|end&seed=N. Each stages a real scene and
// plays the real physics forward a fixed number of steps, so the frame is what the game
// honestly looks like a moment after a player set it up, and the same seed always gives
// the same frame. The three shots between them cover what the bounty asks to see: the
// title and toolbar over a built scene, parts in motion, and a structure mid-collapse.

import { FIELD, STEP } from './config.js';
import { buildDomino, buildTower } from './presets.js';
import { detonate } from './tools.js';

function runSteps(sim, fx, steps) {
  for (let i = 0; i < steps; i += 1) {
    sim.step(STEP);
    for (const hit of sim.hits) {
      fx.particles.puff(hit.x, hit.y, hit.strength, fx.random);
    }
    fx.particles.update(STEP);
  }
}

/**
 * Stage the named scene in `sim`. Returns true when the title overlay belongs over it
 * (the start shot), false for the in-play shots.
 */
export function stageShot(name, sim, fx) {
  if (name === 'play') {
    // Domino Day, two and a half seconds in: the wave is halfway down the row, the rest
    // still standing, the prize pyramid waiting at the end.
    buildDomino(sim, fx.random);
    runSteps(sim, fx, 150);
    return false;
  }
  if (name === 'end') {
    // Tower Trouble, plus a bomb at the tower's foot: the frame catches it mid-collapse,
    // pieces still in the air, the wrecking boulder swinging in behind.
    buildTower(sim, fx.random);
    runSteps(sim, fx, 42);
    detonate(sim, fx, 706, FIELD.groundY - 14);
    runSteps(sim, fx, 40);
    return false;
  }
  // start: the tower built, the wrecking boulder just beginning its swing, title over it.
  buildTower(sim, fx.random);
  runSteps(sim, fx, 26);
  return true;
}
