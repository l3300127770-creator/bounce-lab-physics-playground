// Player tools: what the mouse does in the lab. Spawning shapes (drag to size them),
// grabbing and flinging solids, pins, ropes and springs between things, bombs with a
// burning fuse, a swirl vortex, and the eraser. The toolbar in index.html picks the
// tool; this file is the state machine behind it.

import { MAX_BODIES } from './config.js';
import { blast, toLocal } from './engine.js';
import { makeBall, makeBomb, makeBoulder, makeCrate, makePlank, makeWedge } from './shapes.js';

export const TOOLS = [
  { id: 'drag', label: 'Drag', glyph: '✥' },
  { id: 'ball', label: 'Ball', glyph: '●' },
  { id: 'crate', label: 'Crate', glyph: '■' },
  { id: 'plank', label: 'Plank', glyph: '▬' },
  { id: 'tri', label: 'Wedge', glyph: '▲' },
  { id: 'boulder', label: 'Rock', glyph: '⬤' },
  { id: 'pin', label: 'Pin', glyph: '📌' },
  { id: 'rope', label: 'Rope', glyph: '⌒' },
  { id: 'spring', label: 'Spring', glyph: '∿' },
  { id: 'bomb', label: 'Bomb', glyph: '💣' },
  { id: 'vortex', label: 'Vortex', glyph: '🌀' },
  { id: 'erase', label: 'Erase', glyph: '⌫' },
];

const SHAPE_TOOLS = ['ball', 'crate', 'plank', 'tri', 'boulder'];
const BOMB_RADIUS = 205;
const BOMB_POWER = 820;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** The dimensions a shape tool makes from a drag length: tools spawn with these, the
 *  renderer previews with these, so the ghost is always the shape you get. */
export function shapeSize(kind, size) {
  if (kind === 'ball') return { radius: clamp(11 + size * 0.32, 11, 44) };
  if (kind === 'crate') return { size: clamp(28 + size * 0.55, 24, 86) };
  if (kind === 'plank') return { width: clamp(64 + size * 1.15, 56, 250), height: 16 };
  if (kind === 'tri') return { size: clamp(30 + size * 0.55, 26, 92) };
  if (kind === 'boulder') return { radius: clamp(15 + size * 0.3, 14, 50) };
  return {};
}

/** Blow up at a point: shove everything nearby, burst particles, boom, shake the camera. */
export function detonate(sim, fx, x, y, bombBody = null) {
  if (bombBody) sim.removeSolid(bombBody);
  blast(sim, x, y, BOMB_RADIUS, BOMB_POWER);
  fx.particles.explosion(x, y, fx.random);
  fx.sound.boom();
  return 14; // camera shake, px
}

export function createTools(sim, fx) {
  const { particles, sound, random } = fx;
  let tool = 'ball';
  let pointer = { x: 0, y: 0, down: false };
  let spawnStart = null; // {x, y} while a shape is being sized
  let grabLink = null; // the mouse link holding a grabbed solid
  let linkStart = null; // {body|null, lx, ly, x, y} while a rope/spring is being strung
  const vortex = { active: false, x: 0, y: 0 };
  let shake = 0;

  function trimToCap() {
    let loose = sim.solids.filter((b) => !b.isStatic);
    while (loose.length >= MAX_BODIES) {
      const victim = loose.find((b) => b.kind !== 'bomb') || loose[0];
      sim.removeSolid(victim);
      loose = sim.solids.filter((b) => !b.isStatic);
    }
  }

  function spawnAt(kind, x, y, size) {
    trimToCap();
    const dims = shapeSize(kind, size);
    let body = null;
    if (kind === 'ball') body = makeBall(x, y, dims.radius, random);
    else if (kind === 'crate') body = makeCrate(x, y, dims.size, random);
    else if (kind === 'plank') body = makePlank(x, y, dims.width, dims.height);
    else if (kind === 'tri') body = makeWedge(x, y, dims.size);
    else if (kind === 'boulder') body = makeBoulder(x, y, dims.radius);
    if (body) {
      sim.addSolid(body);
      sound.pop(size);
    }
    return body;
  }

  function pinAt(x, y) {
    // Clicking an existing nail pulls it out.
    for (const link of [...sim.links]) {
      if (link.type !== 'pin') continue;
      const dx = link.anchorX - x;
      const dy = link.anchorY - y;
      if (dx * dx + dy * dy < 18 * 18) {
        sim.removeLink(link);
        sound.click();
        return;
      }
    }
    const body = sim.solidAt(x, y);
    if (!body || body.isStatic) return;
    const [lx, ly] = toLocal(body, x, y);
    sim.wake(body);
    sim.addLink({ type: 'pin', body, localX: lx, localY: ly, anchorX: x, anchorY: y });
    sound.click();
  }

  function finishLink(x, y) {
    const start = linkStart;
    linkStart = null;
    if (!start) return;
    const endBody = sim.solidAt(x, y);
    const a = start.body;
    const b = endBody && endBody !== a ? endBody : null;
    if (!a && !b) return;
    if (a && endBody === a) return;
    const dist = Math.hypot(x - start.x, y - start.y);
    if (dist < 24) return;
    if (a && b) {
      const [blx, bly] = toLocal(b, x, y);
      if (tool === 'rope') {
        sim.addLink({ type: 'distance', a, b, localA: [start.lx, start.ly], localB: [blx, bly], length: dist, mode: 'rope' });
      } else {
        sim.addLink({ type: 'spring', a, b, localA: [start.lx, start.ly], localB: [blx, bly], restLength: dist, stiffness: 55, damping: 5 });
      }
    } else {
      const body = a || b;
      const local = a ? [start.lx, start.ly] : toLocal(body, x, y);
      const anchorX = a ? x : start.x;
      const anchorY = a ? y : start.y;
      if (tool === 'rope') {
        sim.addLink({ type: 'distance', a: body, b: null, localA: local, localB: null, anchorX, anchorY, length: dist, mode: 'rope' });
      } else {
        sim.addLink({ type: 'spring', a: body, b: null, localA: local, localB: null, anchorX, anchorY, restLength: dist, stiffness: 55, damping: 5 });
      }
    }
    sim.wake(a || b);
    sound.spring();
  }

  function eraseAt(x, y) {
    const body = sim.solidAt(x, y);
    if (body && !body.isStatic) {
      sim.removeSolid(body);
      sound.click();
      return;
    }
    for (const link of [...sim.links]) {
      if (link.type === 'pin' && Math.hypot(link.anchorX - x, link.anchorY - y) < 18) {
        sim.removeLink(link);
        sound.click();
        return;
      }
    }
  }

  return {
    get tool() { return tool; },
    vortex,

    setTool(id) {
      tool = id;
      spawnStart = null;
      linkStart = null;
      vortex.active = false;
      if (grabLink) {
        sim.removeLink(grabLink);
        grabLink = null;
      }
    },

    pointerDown(x, y) {
      pointer = { x, y, down: true };
      sound.unlock();
      if (SHAPE_TOOLS.includes(tool)) {
        spawnStart = { x, y };
      } else if (tool === 'drag') {
        const body = sim.solidAt(x, y);
        if (body && !body.isStatic) {
          sim.wake(body);
          const [lx, ly] = toLocal(body, x, y);
          grabLink = sim.addLink({
            type: 'mouse', body, localX: lx, localY: ly,
            targetX: x, targetY: y, maxForce: body.mass * 4200 + 800,
          });
        }
      } else if (tool === 'pin') {
        pinAt(x, y);
      } else if (tool === 'rope' || tool === 'spring') {
        const body = sim.solidAt(x, y);
        const [lx, ly] = body && !body.isStatic ? toLocal(body, x, y) : [0, 0];
        linkStart = { body: body && !body.isStatic ? body : null, lx, ly, x, y };
      } else if (tool === 'bomb') {
        const hit = sim.solidAt(x, y);
        if (hit && hit.kind === 'bomb') {
          shake += detonate(sim, fx, hit.x, hit.y, hit);
        } else {
          trimToCap();
          sim.addSolid(makeBomb(x, y));
          sound.pop(30);
        }
      } else if (tool === 'vortex') {
        vortex.active = true;
        vortex.x = x;
        vortex.y = y;
      } else if (tool === 'erase') {
        eraseAt(x, y);
      }
    },

    pointerMove(x, y) {
      pointer.x = x;
      pointer.y = y;
      if (grabLink) {
        grabLink.targetX = x;
        grabLink.targetY = y;
      }
      if (vortex.active) {
        vortex.x = x;
        vortex.y = y;
      }
      if (tool === 'erase' && pointer.down) eraseAt(x, y);
    },

    pointerUp(x, y) {
      pointer.down = false;
      if (spawnStart) {
        const size = Math.hypot(x - spawnStart.x, y - spawnStart.y);
        spawnAt(tool, x, y, size < 6 ? 34 : size);
        spawnStart = null;
      }
      if (grabLink) {
        sim.removeLink(grabLink);
        grabLink = null;
      }
      if (linkStart) finishLink(x, y);
      vortex.active = false;
    },

    /** The shape being sized right now, for the renderer's ghost preview. */
    ghost() {
      if (!spawnStart) return null;
      const size = Math.hypot(pointer.x - spawnStart.x, pointer.y - spawnStart.y);
      return { kind: tool, x: pointer.x, y: pointer.y, size: size < 6 ? 34 : size };
    },

    /** The rope or spring currently being strung, for the renderer to draw. */
    linkLine() {
      if (!linkStart) return null;
      return { x1: linkStart.x, y1: linkStart.y, x2: pointer.x, y2: pointer.y, tool };
    },

    isGrabbing() { return grabLink !== null; },

    /** Per-frame work: vortex forces and bomb fuses. Returns camera shake to apply. */
    update(dt) {
      if (vortex.active) {
        for (const body of sim.solids) {
          if (body.isStatic) continue;
          const dx = body.x - vortex.x;
          const dy = body.y - vortex.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > 250 || d < 4) continue;
          sim.wake(body);
          const fall = 1 - d / 250;
          const tx = -dy / d;
          const ty = dx / d;
          body.vx += (tx * 1050 - (dx / d) * 300) * fall * dt;
          body.vy += (ty * 1050 - (dy / d) * 300) * fall * dt;
          body.va += 2.4 * fall * dt;
        }
      }
      for (const body of [...sim.solids]) {
        if (body.kind !== 'bomb' || body.fuse === undefined) continue;
        body.fuse -= dt;
        if (body.fuse <= 0) {
          shake += detonate(sim, fx, body.x, body.y, body);
        }
      }
      const out = shake;
      shake = 0;
      return out;
    },
  };
}
