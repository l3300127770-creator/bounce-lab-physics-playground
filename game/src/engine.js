// The physics engine: a small impulse-based rigid-body solver written for Bounce Lab.
// Circles and convex polygons, gravity in any direction, friction and restitution,
// stacking that settles (iterative solver + positional correction + sleeping), and
// four joint kinds: pins (a point nailed to the world), distance joints (ropes and
// rods), springs, and the mouse joint the drag tool holds bodies with. Bodies are
// plain objects made by shapes.js; this file only simulates them.

import { GRAVITY, SOLVER_PASSES, SUBSTEPS } from './config.js';

const PEN_SLOP = 0.5; // penetration (px) the solver tolerates before pushing bodies apart
const CORRECTION = 0.25; // share of the overlap fed back as velocity each substep
const BOUNCE_SPEED = 120; // impacts slower than this (px/s) do not bounce
const MAX_SPEED = 2600;
const MAX_SPIN = 32;
const SLEEP_MOTION = 24 * 24; // squared motion under which a body starts dozing
const SLEEP_WAIT = 0.6; // seconds of calm before a body falls asleep

let bodyCounter = 1;

export function createSim() {
  const sim = {
    solids: [],
    links: [],
    gravity: { x: 0, y: GRAVITY },
    /** Hard contacts from the last step, {x, y, strength}: boot.js turns them into dust and thuds. */
    hits: [],

    addSolid(body) {
      body.id = bodyCounter;
      bodyCounter += 1;
      sim.solids.push(body);
      return body;
    },

    removeSolid(body) {
      const index = sim.solids.indexOf(body);
      if (index !== -1) sim.solids.splice(index, 1);
      sim.links = sim.links.filter((link) => link.a !== body && link.b !== body && link.body !== body);
    },

    addLink(link) {
      sim.links.push(link);
      return link;
    },

    removeLink(link) {
      const index = sim.links.indexOf(link);
      if (index !== -1) sim.links.splice(index, 1);
    },

    /** The topmost solid whose shape holds the point, or null. Static scenery counts. */
    solidAt(x, y) {
      for (let i = sim.solids.length - 1; i >= 0; i -= 1) {
        if (containsPoint(sim.solids[i], x, y)) return sim.solids[i];
      }
      return null;
    },

    /** Wake a solid (and anything pinned or roped to it stays as it is). */
    wake(body) {
      if (body.sleeping) {
        body.sleeping = false;
        body.sleepTime = 0;
      }
    },

    step(dt) {
      sim.hits.length = 0;
      const h = dt / SUBSTEPS;
      for (let s = 0; s < SUBSTEPS; s += 1) substep(sim, h);
    },
  };
  return sim;
}

/** World-space vertices of a polygon solid at its current pose. */
export function solidVerts(body) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return body.verts.map(([lx, ly]) => [
    body.x + lx * cos - ly * sin,
    body.y + lx * sin + ly * cos,
  ]);
}

/** World-space edge normals of a polygon solid at its current pose. */
function solidNormals(body) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return body.normals.map(([lx, ly]) => [lx * cos - ly * sin, lx * sin + ly * cos]);
}

/** A local point of a solid, in world space. */
export function toWorld(body, lx, ly) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  return [body.x + lx * cos - ly * sin, body.y + lx * sin + ly * cos];
}

/** A world point, in a solid's local space. */
export function toLocal(body, wx, wy) {
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return [dx * cos + dy * sin, -dx * sin + dy * cos];
}

export function containsPoint(body, x, y) {
  if (body.shape === 'circle') {
    const dx = x - body.x;
    const dy = y - body.y;
    return dx * dx + dy * dy <= body.radius * body.radius;
  }
  const [lx, ly] = toLocal(body, x, y);
  for (let i = 0; i < body.verts.length; i += 1) {
    const [nx, ny] = body.normals[i];
    const [vx, vy] = body.verts[i];
    if ((lx - vx) * nx + (ly - vy) * ny > 0) return false;
  }
  return true;
}

function refreshAabb(body) {
  if (body.shape === 'circle') {
    body.aabb.minX = body.x - body.radius;
    body.aabb.maxX = body.x + body.radius;
    body.aabb.minY = body.y - body.radius;
    body.aabb.maxY = body.y + body.radius;
    return;
  }
  const verts = solidVerts(body);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [vx, vy] of verts) {
    if (vx < minX) minX = vx;
    if (vy < minY) minY = vy;
    if (vx > maxX) maxX = vx;
    if (vy > maxY) maxY = vy;
  }
  body.aabb.minX = minX;
  body.aabb.minY = minY;
  body.aabb.maxX = maxX;
  body.aabb.maxY = maxY;
}

function aabbsTouch(a, b) {
  return a.aabb.minX <= b.aabb.maxX && a.aabb.maxX >= b.aabb.minX
    && a.aabb.minY <= b.aabb.maxY && a.aabb.maxY >= b.aabb.minY;
}

/** Pairs of solids worth a narrowphase test, found with a uniform grid over the AABBs. */
function candidatePairs(solids) {
  const CELL = 96;
  const grid = new Map();
  for (const body of solids) {
    refreshAabb(body);
    // A body whose box is not finite (or absurdly wide) cannot be gridded: a cell
    // index near 1e308 never advances when 1 is added to it, so the loop below
    // would spin forever. Park such a body in its own centre cell instead.
    let x0 = Math.floor(body.aabb.minX / CELL);
    let x1 = Math.floor(body.aabb.maxX / CELL);
    let y0 = Math.floor(body.aabb.minY / CELL);
    let y1 = Math.floor(body.aabb.maxY / CELL);
    if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(y0) || !Number.isFinite(y1)) continue;
    if (x1 - x0 > 64 || y1 - y0 > 64) {
      const cx = Math.floor(body.x / CELL);
      const cy = Math.floor(body.y / CELL);
      x0 = cx - 1;
      x1 = cx + 1;
      y0 = cy - 1;
      y1 = cy + 1;
    }
    for (let cx = x0; cx <= x1; cx += 1) {
      for (let cy = y0; cy <= y1; cy += 1) {
        const key = `${cx},${cy}`;
        let cell = grid.get(key);
        if (!cell) {
          cell = [];
          grid.set(key, cell);
        }
        cell.push(body);
      }
    }
  }
  const seen = new Set();
  const pairs = [];
  for (const cell of grid.values()) {
    for (let i = 0; i < cell.length; i += 1) {
      for (let j = i + 1; j < cell.length; j += 1) {
        const a = cell[i];
        const b = cell[j];
        if (a === b) continue;
        const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (a.isStatic && b.isStatic) continue;
        if (a.sleeping && b.sleeping) continue;
        if (aabbsTouch(a, b)) pairs.push([a, b]);
      }
    }
  }
  return pairs;
}

// ---------------------------------------------------------------------------
// Narrowphase. Every collide function returns contacts with the normal
// pointing from solid A to solid B and pen > 0, or an empty array.
// ---------------------------------------------------------------------------

function circleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rSum = a.radius + b.radius;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rSum * rSum) return [];
  const d = Math.sqrt(d2);
  const nx = d > 0.0001 ? dx / d : 1;
  const ny = d > 0.0001 ? dy / d : 0;
  const pen = rSum - d;
  return [{
    a, b, nx, ny, pen,
    px: a.x + nx * (a.radius - pen / 2),
    py: a.y + ny * (a.radius - pen / 2),
  }];
}

function circlePoly(circle, poly, swapped) {
  const verts = solidVerts(poly);
  const normals = solidNormals(poly);
  // Closest point on the polygon boundary to the circle centre.
  let bestD2 = Infinity;
  let bestX = 0;
  let bestY = 0;
  let inside = true;
  for (let i = 0; i < verts.length; i += 1) {
    const [vx, vy] = verts[i];
    const [wx, wy] = verts[(i + 1) % verts.length];
    if ((circle.x - vx) * normals[i][0] + (circle.y - vy) * normals[i][1] > 0) inside = false;
    const ex = wx - vx;
    const ey = wy - vy;
    const len2 = ex * ex + ey * ey;
    let t = len2 > 0 ? ((circle.x - vx) * ex + (circle.y - vy) * ey) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const qx = vx + ex * t;
    const qy = vy + ey * t;
    const ddx = circle.x - qx;
    const ddy = circle.y - qy;
    const d2 = ddx * ddx + ddy * ddy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestX = qx;
      bestY = qy;
    }
  }
  const d = Math.sqrt(bestD2);
  let nx;
  let ny;
  let pen;
  if (inside) {
    // Centre is inside the polygon: push out through the nearest face.
    nx = (bestX - circle.x) / (d || 1);
    ny = (bestY - circle.y) / (d || 1);
    pen = circle.radius + d;
  } else {
    if (d >= circle.radius) return [];
    nx = (circle.x - bestX) / (d || 1);
    ny = (circle.y - bestY) / (d || 1);
    pen = circle.radius - d;
  }
  // The normal above points from the polygon toward the circle.
  if (swapped) return [{ a: poly, b: circle, nx, ny, pen, px: bestX, py: bestY }];
  return [{ a: circle, b: poly, nx: -nx, ny: -ny, pen, px: bestX, py: bestY }];
}

/** Signed distance from a point to a convex polygon: negative inside, else the gap. */
function pointPolyGap(verts, normals, px, py) {
  let worst = -Infinity;
  for (let i = 0; i < verts.length; i += 1) {
    const d = (px - verts[i][0]) * normals[i][0] + (py - verts[i][1]) * normals[i][1];
    if (d > worst) worst = d;
  }
  return worst;
}

function polyPoly(a, b) {
  const va = solidVerts(a);
  const vb = solidVerts(b);
  const na = solidNormals(a);
  const nb = solidNormals(b);
  let minPen = Infinity;
  let nx = 0;
  let ny = 0;
  for (const [axes, vertsA, vertsB] of [[na, va, vb], [nb, vb, va]]) {
    for (let i = 0; i < axes.length; i += 1) {
      const [ax, ay] = axes[i];
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (const [vx, vy] of vertsA) {
        const d = vx * ax + vy * ay;
        if (d < minA) minA = d;
        if (d > maxA) maxA = d;
      }
      for (const [vx, vy] of vertsB) {
        const d = vx * ax + vy * ay;
        if (d < minB) minB = d;
        if (d > maxB) maxB = d;
      }
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return [];
      if (overlap < minPen) {
        minPen = overlap;
        nx = ax;
        ny = ay;
      }
    }
  }
  // Point the normal from A to B.
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const points = [];
  for (const [vx, vy] of va) {
    const depth = pointPolyGap(vb, nb, vx, vy);
    if (depth <= 0.5) points.push({ px: vx, py: vy, pen: Math.min(minPen, -depth + minPen * 0.5) });
  }
  for (const [vx, vy] of vb) {
    const depth = pointPolyGap(va, na, vx, vy);
    if (depth <= 0.5) points.push({ px: vx, py: vy, pen: Math.min(minPen, -depth + minPen * 0.5) });
  }
  if (points.length === 0) {
    // Edges crossing with no vertex inside either: meet halfway between the centres.
    points.push({ px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, pen: minPen * 0.6 });
  }
  points.sort((p, q) => q.pen - p.pen);
  const chosen = [points[0]];
  if (points.length > 1) {
    let far = points[1];
    let farD = -1;
    for (const p of points) {
      const d = (p.px - points[0].px) ** 2 + (p.py - points[0].py) ** 2;
      if (d > farD) {
        farD = d;
        far = p;
      }
    }
    if (far !== points[0]) chosen.push(far);
  }
  return chosen.map((p) => ({ a, b, nx, ny, pen: Math.max(p.pen, minPen * 0.5), px: p.px, py: p.py }));
}

function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return circleCircle(a, b);
  if (a.shape === 'circle') return circlePoly(a, b, false);
  if (b.shape === 'circle') return circlePoly(b, a, true);
  return polyPoly(a, b);
}

// ---------------------------------------------------------------------------
// Solving
// ---------------------------------------------------------------------------

function effInvMass(body) {
  return body.isStatic || body.sleeping ? 0 : body.invMass;
}

function effInvInertia(body) {
  return body.isStatic || body.sleeping ? 0 : body.invInertia;
}

function pointVel(body, rx, ry) {
  return [body.vx - body.va * ry, body.vy + body.va * rx];
}

function pushImpulse(body, jx, jy, rx, ry) {
  const im = effInvMass(body);
  if (im === 0) return;
  body.vx += jx * im;
  body.vy += jy * im;
  body.va += effInvInertia(body) * (rx * jy - ry * jx);
}

function warmContact(c) {
  c.raX = c.px - c.a.x;
  c.raY = c.py - c.a.y;
  c.rbX = c.px - c.b.x;
  c.rbY = c.py - c.b.y;
  const ima = effInvMass(c.a);
  const imb = effInvMass(c.b);
  const iia = effInvInertia(c.a);
  const iib = effInvInertia(c.b);
  const raCn = c.raX * c.ny - c.raY * c.nx;
  const rbCn = c.rbX * c.ny - c.rbY * c.nx;
  c.massN = 1 / Math.max(0.0001, ima + imb + iia * raCn * raCn + iib * rbCn * rbCn);
  const tx = -c.ny;
  const ty = c.nx;
  const raCt = c.raX * ty - c.raY * tx;
  const rbCt = c.rbX * ty - c.rbY * tx;
  c.massT = 1 / Math.max(0.0001, ima + imb + iia * raCt * raCt + iib * rbCt * rbCt);
  const [vax, vay] = pointVel(c.a, c.raX, c.raY);
  const [vbx, vby] = pointVel(c.b, c.rbX, c.rbY);
  const vn = (vbx - vax) * c.nx + (vby - vay) * c.ny;
  c.vn0 = vn;
  c.relSpeed = Math.hypot(vbx - vax, vby - vay);
  const e = Math.max(c.a.restitution, c.b.restitution);
  c.bounce = vn < -BOUNCE_SPEED ? -e * vn : 0;
  c.mu = Math.sqrt(c.a.friction * c.b.friction);
  c.accN = 0;
  c.accT = 0;
}

function solveContact(c, h) {
  const [vax, vay] = pointVel(c.a, c.raX, c.raY);
  const [vbx, vby] = pointVel(c.b, c.rbX, c.rbY);
  const vn = (vbx - vax) * c.nx + (vby - vay) * c.ny;
  const bias = Math.max((CORRECTION / h) * Math.max(0, c.pen - PEN_SLOP), c.bounce);
  let lambda = (bias - vn) * c.massN;
  const newAcc = Math.max(0, c.accN + lambda);
  lambda = newAcc - c.accN;
  c.accN = newAcc;
  pushImpulse(c.a, -lambda * c.nx, -lambda * c.ny, c.raX, c.raY);
  pushImpulse(c.b, lambda * c.nx, lambda * c.ny, c.rbX, c.rbY);

  const [wax, way] = pointVel(c.a, c.raX, c.raY);
  const [wbx, wby] = pointVel(c.b, c.rbX, c.rbY);
  const tx = -c.ny;
  const ty = c.nx;
  const vt = (wbx - wax) * tx + (wby - way) * ty;
  let lambdaT = -vt * c.massT;
  const maxFriction = c.mu * c.accN;
  const newAccT = Math.max(-maxFriction, Math.min(maxFriction, c.accT + lambdaT));
  lambdaT = newAccT - c.accT;
  c.accT = newAccT;
  pushImpulse(c.a, -lambdaT * tx, -lambdaT * ty, c.raX, c.raY);
  pushImpulse(c.b, lambdaT * tx, lambdaT * ty, c.rbX, c.rbY);
}

/** A point of a solid held to a world anchor (pin and mouse joints share this solve). */
function warmPointLink(link) {
  const [ax, ay] = toWorld(link.body, link.localX, link.localY);
  link.holdX = link.type === 'mouse' ? link.targetX : link.anchorX;
  link.holdY = link.type === 'mouse' ? link.targetY : link.anchorY;
  link.rX = ax - link.body.x;
  link.rY = ay - link.body.y;
  const ii = effInvInertia(link.body);
  // Effective mass for a 2D point constraint, solved axis by axis.
  link.massX = 1 / Math.max(0.0001, effInvMass(link.body) + ii * link.rY * link.rY);
  link.massY = 1 / Math.max(0.0001, effInvMass(link.body) + ii * link.rX * link.rX);
  link.errX = ax - link.holdX;
  link.errY = ay - link.holdY;
  link.accX = 0;
  link.accY = 0;
}

function solvePointLink(link, h) {
  const cap = (link.maxForce ?? Infinity) * h;
  for (const axis of ['X', 'Y']) {
    const [pvx, pvy] = pointVel(link.body, link.rX, link.rY);
    const v = axis === 'X' ? pvx : pvy;
    const err = axis === 'X' ? link.errX : link.errY;
    const mass = axis === 'X' ? link.massX : link.massY;
    const bias = -(CORRECTION / h) * err;
    let lambda = (bias - v) * mass;
    const accKey = axis === 'X' ? 'accX' : 'accY';
    let newAcc = link[accKey] + lambda;
    if (Number.isFinite(cap)) newAcc = Math.max(-cap, Math.min(cap, newAcc));
    lambda = newAcc - link[accKey];
    link[accKey] = newAcc;
    pushImpulse(link.body, axis === 'X' ? lambda : 0, axis === 'Y' ? lambda : 0, link.rX, link.rY);
  }
}

/** A distance limit or exact distance between two anchor points (rope and rod joints). */
function warmDistanceLink(link) {
  const [ax, ay] = toWorld(link.a, link.localA[0], link.localA[1]);
  const [bx, by] = link.b ? toWorld(link.b, link.localB[0], link.localB[1]) : [link.anchorX, link.anchorY];
  link.paX = ax;
  link.paY = ay;
  link.pbX = bx;
  link.pbY = by;
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
  link.nx = dx / dist;
  link.ny = dy / dist;
  link.dist = dist;
  link.err = dist - link.length;
  link.raX = ax - link.a.x;
  link.raY = ay - link.a.y;
  link.rbX = link.b ? bx - link.b.x : 0;
  link.rbY = link.b ? by - link.b.y : 0;
  const raCn = link.raX * link.ny - link.raY * link.nx;
  const rbCn = link.rbX * link.ny - link.rbY * link.nx;
  let denom = effInvMass(link.a) + effInvInertia(link.a) * raCn * raCn;
  if (link.b) denom += effInvMass(link.b) + effInvInertia(link.b) * rbCn * rbCn;
  link.mass = 1 / Math.max(0.0001, denom);
  link.acc = 0;
  link.active = link.mode === 'rod' || link.err > 0;
}

function solveDistanceLink(link, h) {
  if (!link.active) return;
  const [vax, vay] = pointVel(link.a, link.raX, link.raY);
  const [vbx, vby] = link.b ? pointVel(link.b, link.rbX, link.rbY) : [0, 0];
  const vn = (vbx - vax) * link.nx + (vby - vay) * link.ny;
  // The impulse below pushes A along +n and B along -n, which lowers vn: it must
  // close the gap (vn + bias), not open it — with the sign flipped the joint feeds
  // on itself and flings the body to infinity within a step.
  const bias = (CORRECTION / h) * link.err;
  let lambda = (vn + bias) * link.mass;
  if (link.mode === 'rope') {
    const newAcc = Math.max(0, link.acc + lambda);
    lambda = newAcc - link.acc;
    link.acc = newAcc;
  }
  pushImpulse(link.a, lambda * link.nx, lambda * link.ny, link.raX, link.raY);
  if (link.b) pushImpulse(link.b, -lambda * link.nx, -lambda * link.ny, link.rbX, link.rbY);
}

/** Springs pull in the force phase, before velocities are integrated. */
function applySpringForces(sim) {
  for (const link of sim.links) {
    if (link.type !== 'spring') continue;
    const [ax, ay] = toWorld(link.a, link.localA[0], link.localA[1]);
    const [bx, by] = link.b ? toWorld(link.b, link.localB[0], link.localB[1]) : [link.anchorX, link.anchorY];
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001;
    const nx = dx / dist;
    const ny = dy / dist;
    const [vax, vay] = pointVel(link.a, ax - link.a.x, ay - link.a.y);
    const [vbx, vby] = link.b ? pointVel(link.b, bx - link.b.x, by - link.b.y) : [0, 0];
    const rel = (vbx - vax) * nx + (vby - vay) * ny;
    const force = link.stiffness * (dist - link.restLength) + link.damping * rel;
    if (link.a.invMass > 0 && !link.a.isStatic) {
      link.a.fx += force * nx;
      link.a.fy += force * ny;
    }
    if (link.b && link.b.invMass > 0 && !link.b.isStatic) {
      link.b.fx -= force * nx;
      link.b.fy -= force * ny;
    }
  }
}

function substep(sim, h) {
  // Forces: gravity and springs become velocity changes.
  applySpringForces(sim);
  for (const body of sim.solids) {
    if (body.isStatic || body.sleeping) continue;
    body.vx += (sim.gravity.x + body.fx * body.invMass) * h;
    body.vy += (sim.gravity.y + body.fy * body.invMass) * h;
    body.fx = 0;
    body.fy = 0;
    const speed = Math.sqrt(body.vx * body.vx + body.vy * body.vy);
    if (speed > MAX_SPEED) {
      body.vx = (body.vx / speed) * MAX_SPEED;
      body.vy = (body.vy / speed) * MAX_SPEED;
    }
    body.va = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, body.va));
  }

  // Contacts and joints for this substep.
  const pairs = candidatePairs(sim.solids);
  const contacts = [];
  for (const [a, b] of pairs) {
    const found = collide(a, b);
    for (const c of found) contacts.push(c);
  }
  // Wake first, warm second. A sleeping solid wakes when something awake presses
  // into it or moves against it fast — a domino leaning on its neighbour must not
  // find the neighbour frozen. Warming before waking is a trap: a contact warmed
  // while its body slept carries the static-body effective mass, and the solver
  // would then fire that huge impulse into the freshly woken light body and
  // launch it across the lab. Every contact is warmed only once every body it
  // touches has had its chance to wake.
  for (const c of contacts) {
    const [vax, vay] = pointVel(c.a, c.px - c.a.x, c.py - c.a.y);
    const [vbx, vby] = pointVel(c.b, c.px - c.b.x, c.py - c.b.y);
    const rel = Math.hypot(vbx - vax, vby - vay);
    if (c.a.sleeping && !c.b.isStatic && !c.b.sleeping && (c.pen > 1.6 || rel > 45)) sim.wake(c.a);
    if (c.b.sleeping && !c.a.isStatic && !c.a.sleeping && (c.pen > 1.6 || rel > 45)) sim.wake(c.b);
  }
  for (const c of contacts) {
    warmContact(c);
    // A hard knock is reported for dust and sound.
    if (c.vn0 < -300) {
      if (sim.hits.length < 14) {
        sim.hits.push({ x: c.px, y: c.py, strength: Math.min(3, -c.vn0 / 260) });
      }
    }
  }
  const pointLinks = [];
  const distanceLinks = [];
  for (const link of sim.links) {
    if (link.type === 'pin' || link.type === 'mouse') {
      warmPointLink(link);
      pointLinks.push(link);
    } else if (link.type === 'distance') {
      warmDistanceLink(link);
      distanceLinks.push(link);
    }
  }
  for (let i = 0; i < SOLVER_PASSES; i += 1) {
    for (const c of contacts) solveContact(c, h);
    for (const link of pointLinks) solvePointLink(link, h);
    for (const link of distanceLinks) solveDistanceLink(link, h);
  }

  // Contact impulses run after the force-phase cap, so clamp again here: no
  // solver surprise, however it arises, may reach the integrator faster than this.
  for (const body of sim.solids) {
    if (body.isStatic || body.sleeping) continue;
    const speed = Math.sqrt(body.vx * body.vx + body.vy * body.vy);
    if (speed > MAX_SPEED) {
      body.vx = (body.vx / speed) * MAX_SPEED;
      body.vy = (body.vy / speed) * MAX_SPEED;
    }
    body.va = Math.max(-MAX_SPIN, Math.min(MAX_SPIN, body.va));
  }

  // Move, then push apart whatever still overlaps.
  for (const body of sim.solids) {
    if (body.isStatic || body.sleeping) continue;
    body.x += body.vx * h;
    body.y += body.vy * h;
    body.angle += body.va * h;
  }
  for (const [a, b] of pairs) {
    const found = collide(a, b);
    for (const c of found) {
      const ima = effInvMass(a);
      const imb = effInvMass(b);
      const sum = ima + imb;
      if (sum === 0) continue;
      const push = Math.max(0, c.pen - PEN_SLOP) * 0.55;
      a.x -= c.nx * push * (ima / sum);
      a.y -= c.ny * push * (ima / sum);
      b.x += c.nx * push * (imb / sum);
      b.y += c.ny * push * (imb / sum);
    }
  }

  // Sleeping: calm solids doze off so towers stand perfectly still.
  for (const body of sim.solids) {
    if (body.isStatic || body.sleeping) continue;
    const motion = body.vx * body.vx + body.vy * body.vy + (body.va * 34) * (body.va * 34);
    if (motion < SLEEP_MOTION) {
      body.sleepTime += h;
      if (body.sleepTime >= SLEEP_WAIT) {
        body.sleeping = true;
        body.vx = 0;
        body.vy = 0;
        body.va = 0;
      }
    } else {
      body.sleepTime = 0;
    }
  }
}

/** Push every solid within radius of (x, y) away from it: a bomb going off. Power is a px/s kick. */
export function blast(sim, x, y, radius, power) {
  for (const body of sim.solids) {
    if (body.isStatic) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > radius + 40) continue;
    sim.wake(body);
    const fall = Math.max(0, 1 - d / (radius + 40));
    const nx = d > 1 ? dx / d : 0;
    const ny = d > 1 ? dy / d : -1;
    const kick = power * fall * fall;
    body.vx += nx * kick;
    body.vy += ny * kick - kick * 0.35;
    body.va += (Math.random() - 0.5) * 7 * fall;
  }
}
