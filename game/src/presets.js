// Preset scenes: one-click builds that show off the engine and photograph beautifully.
// Every scene is laid out with fixed coordinates (the random stream only jitters paint),
// so the screenshot staging in stage.js can reproduce the same frame from a seed.

import { FIELD } from './config.js';
import {
  addRoom, makeBall, makeBoulder, makeCrate, makeDomino, makeFixture, makePlank,
} from './shapes.js';

export const SCENES = [
  { id: 'tower', label: 'Tower Trouble' },
  { id: 'domino', label: 'Domino Day' },
  { id: 'pyramid', label: 'Pyramid Party' },
  { id: 'cradle', label: "Newton's Cradle" },
  { id: 'empty', label: 'Empty Lab' },
];

const GROUND = FIELD.groundY;

/** Clear the lab back to bare floor and walls. */
export function clearLab(sim) {
  sim.solids.length = 0;
  sim.links.length = 0;
  addRoom(sim);
}

function hangFrom(sim, body, anchorX, anchorY, mode = 'rope') {
  const dx = body.x - anchorX;
  const dy = body.y - anchorY;
  const length = Math.sqrt(dx * dx + dy * dy);
  sim.addLink({
    type: 'distance', a: body, b: null,
    localA: [0, 0], localB: null, anchorX, anchorY, length, mode,
  });
}

function putCrate(sim, x, y, size, random) {
  const crate = makeCrate(x, y, size, random);
  sim.addSolid(crate);
  return crate;
}

/** A six-storey crate-and-plank tower, and a wrecking boulder already swinging at it. */
export function buildTower(sim, random) {
  clearLab(sim);
  const cx = 700;
  const crate = 46;
  const plankH = 16;
  let y = GROUND;
  for (let level = 0; level < 6; level += 1) {
    putCrate(sim, cx - 58, y - crate / 2, crate, random);
    putCrate(sim, cx + 58, y - crate / 2, crate, random);
    y -= crate;
    const plank = makePlank(cx, y - plankH / 2, 196, plankH);
    sim.addSolid(plank);
    y -= plankH;
  }
  const topBall = makeBall(cx, y - 18, 17, random);
  sim.addSolid(topBall);

  // The crane: a post and beam beside the tower, a boulder on a long rope, pulled well
  // aside so its swing lands mid-tower with real momentum.
  sim.addSolid(makeFixture('beam', 395, (100 + GROUND) / 2, 22, GROUND - 100));
  sim.addSolid(makeFixture('beam', 517, 92, 270, 20));
  const boulder = makeBoulder(452, 261, 36);
  sim.addSolid(boulder);
  hangFrom(sim, boulder, 640, 100, 'rope');

  for (let i = 0; i < 4; i += 1) {
    sim.addSolid(makeBall(120 + i * 52, GROUND - 16, 15, random));
  }
}

/** A ramp, a rolling ball, fifteen dominoes in a row, and a prize stack at the end. */
export function buildDomino(sim, random) {
  clearLab(sim);
  // The ramp ends just above the floor, so the ball rolls off at ground level and meets
  // the first domino head-on instead of sailing over the row.
  const ramp = makeFixture('ramp', 170, 590, 300, 16, 0.30);
  sim.addSolid(ramp);
  sim.addSolid(makeFixture('beam', 52, 618, 20, 130));
  const ball = makeBall(70, 528, 17, random);
  ball.vx = 120;
  sim.addSolid(ball);

  const firstX = 392;
  for (let i = 0; i < 15; i += 1) {
    const domino = makeDomino(firstX + i * 45, GROUND - 31);
    sim.addSolid(domino);
  }
  // The last domino topples onto a little pyramid with a ball on top.
  const px = 1128;
  putCrate(sim, px - 26, GROUND - 23, 46, random);
  putCrate(sim, px + 26, GROUND - 23, 46, random);
  putCrate(sim, px, GROUND - 69, 46, random);
  sim.addSolid(makeBall(px, GROUND - 108, 16, random));
  sim.addSolid(makeBall(1206, GROUND - 15, 14, random));
}

/** A six-row pyramid of crates with balls balanced on top and ramps leaning at its sides. */
export function buildPyramid(sim, random) {
  clearLab(sim);
  const size = 47;
  const cx = 640;
  for (let row = 0; row < 6; row += 1) {
    const count = 6 - row;
    const y = GROUND - size / 2 - row * size;
    for (let i = 0; i < count; i += 1) {
      const x = cx + (i - (count - 1) / 2) * (size + 1);
      putCrate(sim, x, y, size, random);
    }
  }
  sim.addSolid(makeBall(cx, GROUND - 6 * size - 16, 16, random));
  const leftRamp = makeFixture('ramp', 268, GROUND - 44, 250, 16, 0.36);
  sim.addSolid(leftRamp);
  const rightRamp = makeFixture('ramp', 1012, GROUND - 44, 250, 16, -0.36);
  sim.addSolid(rightRamp);
  sim.addSolid(makeBall(196, GROUND - 128, 18, random));
  sim.addSolid(makeBall(1084, GROUND - 128, 18, random));
  sim.addSolid(makeBoulder(120, GROUND - 30, 29));
}

/** Five balls on rods from a frame; the first is pulled aside, ready to click-clack. */
export function buildCradle(sim, random) {
  clearLab(sim);
  const barY = 138;
  sim.addSolid(makeFixture('beam', 420, (barY + GROUND) / 2, 20, GROUND - barY + 40));
  sim.addSolid(makeFixture('beam', 860, (barY + GROUND) / 2, 20, GROUND - barY + 40));
  sim.addSolid(makeFixture('beam', 640, barY, 470, 20));
  const radius = 21;
  const length = 216;
  const firstAnchor = 580;
  for (let i = 0; i < 5; i += 1) {
    const anchorX = firstAnchor + i * (radius * 2);
    let bx = anchorX;
    let by = barY + 10 + length;
    if (i === 0) {
      const pull = 0.62;
      bx = anchorX - Math.sin(pull) * length;
      by = barY + 10 + Math.cos(pull) * length;
    }
    const ball = makeBall(bx, by, radius, random);
    sim.addSolid(ball);
    hangFrom(sim, ball, anchorX, barY + 10, 'rod');
  }
  sim.addSolid(makeBall(180, GROUND - 16, 16, random));
  sim.addSolid(makeBall(1100, GROUND - 16, 16, random));
  putCrate(sim, 1080, GROUND - 23, 46, random);
}

/** Bare floor, walls, and two balls to get a new builder started. */
export function buildEmpty(sim, random) {
  clearLab(sim);
  sim.addSolid(makeBall(600, GROUND - 120, 20, random));
  sim.addSolid(makeBall(680, GROUND - 200, 15, random));
}

export const SCENE_BUILDERS = {
  tower: buildTower,
  domino: buildDomino,
  pyramid: buildPyramid,
  cradle: buildCradle,
  empty: buildEmpty,
};
