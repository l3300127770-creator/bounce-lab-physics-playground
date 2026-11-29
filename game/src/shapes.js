// Solid factories: every shape a player can spawn, with its mass, inertia and
// material worked out from its geometry, plus the static scenery (floor and walls)
// the lab stands on. The engine in engine.js simulates the plain objects these return.

import { CANDY, FIELD } from './config.js';

/** How heavy, grippy and bouncy each material is. */
export const MATERIALS = {
  bouncy: { density: 0.0011, friction: 0.35, restitution: 0.62 },
  wood: { density: 0.0013, friction: 0.62, restitution: 0.04 },
  candy: { density: 0.0012, friction: 0.55, restitution: 0.18 },
  stone: { density: 0.0028, friction: 0.78, restitution: 0.12 },
  bomb: { density: 0.0016, friction: 0.5, restitution: 0.25 },
  scenery: { density: 0, friction: 0.7, restitution: 0.05 },
};

let candyCursor = 0;

/** The next candy colour pair, in turn, so a build comes out rainbow without trying. */
export function nextCandy() {
  const pair = CANDY[candyCursor % CANDY.length];
  candyCursor += 1;
  return pair;
}

function newSolid(kind, x, y, material) {
  return {
    id: 0,
    kind,
    shape: 'circle',
    radius: 0,
    verts: null,
    normals: null,
    x, y, angle: 0,
    vx: 0, vy: 0, va: 0,
    fx: 0, fy: 0,
    mass: 0, invMass: 0, inertia: 0, invInertia: 0,
    density: material.density,
    friction: material.friction,
    restitution: material.restitution,
    isStatic: false,
    sleeping: false,
    sleepTime: 0,
    fill: '#ffffff',
    shade: '#cccccc',
    aabb: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  };
}

function sealDynamic(body) {
  body.invMass = body.mass > 0 ? 1 / body.mass : 0;
  body.invInertia = body.inertia > 0 ? 1 / body.inertia : 0;
  return body;
}

/** A round solid: balls, boulders and bombs differ by material and paint, not by shape. */
export function makeRound(kind, x, y, radius, material, fill, shade) {
  const body = newSolid(kind, x, y, material);
  body.shape = 'circle';
  body.radius = radius;
  body.mass = material.density * Math.PI * radius * radius;
  body.inertia = 0.5 * body.mass * radius * radius;
  body.fill = fill;
  body.shade = shade;
  return sealDynamic(body);
}

export function makeBall(x, y, radius, random) {
  const [fill, shade] = nextCandy();
  const ball = makeRound('ball', x, y, radius, MATERIALS.bouncy, fill, shade);
  ball.faceSeed = random();
  return ball;
}

export function makeBoulder(x, y, radius) {
  return makeRound('boulder', x, y, radius, MATERIALS.stone, '#9aa3b2', '#6e7789');
}

export function makeBomb(x, y) {
  const bomb = makeRound('bomb', x, y, 21, MATERIALS.bomb, '#3a4157', '#22273a');
  bomb.fuse = 0.9; // seconds until it goes off, counted down in tools.js
  return bomb;
}

/** A convex polygon solid from local vertices: recentres them, works out area and inertia. */
export function makePoly(kind, x, y, verts, material, fill, shade) {
  // Work on counter-clockwise verts (positive signed area) so the normals point outward.
  let twiceArea = 0;
  for (let i = 0; i < verts.length; i += 1) {
    const [x0, y0] = verts[i];
    const [x1, y1] = verts[(i + 1) % verts.length];
    twiceArea += x0 * y1 - x1 * y0;
  }
  const ordered = twiceArea < 0 ? [...verts].reverse() : verts;
  // Centroid of the ordered verts, then every vertex relative to it.
  let a2 = 0;
  let ccx = 0;
  let ccy = 0;
  for (let i = 0; i < ordered.length; i += 1) {
    const [x0, y0] = ordered[i];
    const [x1, y1] = ordered[(i + 1) % ordered.length];
    const cross = x0 * y1 - x1 * y0;
    a2 += cross;
    ccx += (x0 + x1) * cross;
    ccy += (y0 + y1) * cross;
  }
  const signedArea = a2 / 2;
  ccx /= 6 * signedArea;
  ccy /= 6 * signedArea;
  const centred = ordered.map(([vx, vy]) => [vx - ccx, vy - ccy]);
  let numerator = 0;
  for (let i = 0; i < centred.length; i += 1) {
    const [x0, y0] = centred[i];
    const [x1, y1] = centred[(i + 1) % centred.length];
    const cross = x0 * y1 - x1 * y0;
    numerator += cross * (x0 * x0 + x0 * x1 + x1 * x1 + y0 * y0 + y0 * y1 + y1 * y1);
  }
  const body = newSolid(kind, x, y, material);
  body.shape = 'poly';
  body.verts = centred;
  body.normals = centred.map(([vx, vy], i) => {
    const [wx, wy] = centred[(i + 1) % centred.length];
    const ex = wx - vx;
    const ey = wy - vy;
    const len = Math.sqrt(ex * ex + ey * ey) || 1;
    return [ey / len, -ex / len];
  });
  body.mass = material.density * Math.abs(signedArea);
  body.inertia = (material.density / 12) * numerator;
  if (body.inertia <= 0) body.inertia = body.mass * 100;
  body.fill = fill;
  body.shade = shade;
  return sealDynamic(body);
}

function rectVerts(w, h) {
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
}

export function makeCrate(x, y, size, random) {
  void random;
  const [fill, shade] = nextCandy();
  return makePoly('crate', x, y, rectVerts(size, size), MATERIALS.candy, fill, shade);
}

export function makePlank(x, y, width, height, angle = 0) {
  const plank = makePoly('plank', x, y, rectVerts(width, height), MATERIALS.wood, '#e0a458', '#b07a45');
  plank.angle = angle;
  return plank;
}

export function makeDomino(x, y, angle = 0) {
  const [fill, shade] = nextCandy();
  const domino = makePoly('domino', x, y, rectVerts(13, 62), MATERIALS.candy, fill, shade);
  domino.angle = angle;
  return domino;
}

export function makeWedge(x, y, size) {
  const [fill, shade] = nextCandy();
  const h = size * 0.92;
  return makePoly('tri', x, y, [[0, -h / 2], [size / 2, h / 2], [-size / 2, h / 2]], MATERIALS.candy, fill, shade);
}

/** An immovable box: floor, walls, ramps and the cradle frame. */
export function makeFixture(kind, x, y, width, height, angle = 0) {
  const body = newSolid(kind, x, y, MATERIALS.scenery);
  body.shape = 'poly';
  body.verts = rectVerts(width, height);
  body.normals = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  body.isStatic = true;
  body.angle = angle;
  body.fill = '#8a5a33';
  body.shade = '#6e4525';
  return body;
}

/** The lab's floor and side walls, added on every reset so builds stay in the room. */
export function addRoom(sim) {
  const floor = makeFixture('floor', FIELD.width / 2, FIELD.groundY + 30, FIELD.width + 400, 60);
  const left = makeFixture('wall', FIELD.wallX - 30, FIELD.height / 2, 60, FIELD.height * 2);
  const right = makeFixture('wall', FIELD.width - FIELD.wallX + 30, FIELD.height / 2, 60, FIELD.height * 2);
  sim.addSolid(floor);
  sim.addSolid(left);
  sim.addSolid(right);
}
