// The renderer: paints the lab on canvas. A paper-and-grid workbench, a wooden bench
// for a floor, soft shadows under everything, candy-coloured shapes with little details
// (crate braces, ball faces, domino pips), ropes with a hint of sag, zigzag springs and
// brass pins. The toolbar and title are DOM in index.html; this file draws only the sim.

import { FIELD, PALETTE } from './config.js';
import { solidVerts, toWorld } from './engine.js';
import { shapeSize } from './tools.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, offsetX: 0, offsetY: 0, dpr: 1 };

  function resize() {
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * view.dpr);
    canvas.height = Math.floor(window.innerHeight * view.dpr);
    view.scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    view.offsetX = (window.innerWidth - FIELD.width * view.scale) / 2;
    view.offsetY = (window.innerHeight - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  /** A pointer event's position in field coordinates. */
  function toField(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.offsetX) / view.scale,
      y: (clientY - rect.top - view.offsetY) / view.scale,
    };
  }

  function traceBody(body) {
    ctx.beginPath();
    if (body.shape === 'circle') {
      ctx.arc(body.x, body.y, body.radius, 0, Math.PI * 2);
    } else {
      const verts = solidVerts(body);
      ctx.moveTo(verts[0][0], verts[0][1]);
      for (let i = 1; i < verts.length; i += 1) ctx.lineTo(verts[i][0], verts[i][1]);
      ctx.closePath();
    }
  }

  function paintBackdrop() {
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, '#fdf8ec');
    grad.addColorStop(0.75, '#f4efe0');
    grad.addColorStop(1, '#efe6d0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Graph-paper dots, the lab notebook look.
    ctx.fillStyle = PALETTE.gridDot;
    for (let x = 24; x < FIELD.width; x += 42) {
      for (let y = 24; y < FIELD.groundY - 8; y += 42) {
        ctx.fillRect(x, y, 2.4, 2.4);
      }
    }
  }

  function paintBench() {
    // The floor solid is a box whose top is FIELD.groundY: paint it as a wooden bench.
    ctx.fillStyle = PALETTE.benchTop;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 10);
    ctx.fillStyle = PALETTE.bench;
    ctx.fillRect(0, FIELD.groundY + 10, FIELD.width, FIELD.height - FIELD.groundY - 10);
    ctx.fillStyle = PALETTE.benchStripe;
    for (let x = 34; x < FIELD.width; x += 68) {
      ctx.fillRect(x, FIELD.groundY + 14, 3, FIELD.height - FIELD.groundY - 20);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 2.5);
    // Wall faces: slim ink lines where the side walls hold the lab in.
    ctx.fillStyle = 'rgba(44, 53, 80, 0.20)';
    ctx.fillRect(FIELD.wallX - 2, 0, 4, FIELD.groundY);
    ctx.fillRect(FIELD.width - FIELD.wallX - 2, 0, 4, FIELD.groundY);
  }

  function paintFixture(body) {
    if (body.kind === 'floor' || body.kind === 'wall') return; // the bench pass paints them
    traceBody(body);
    if (body.kind === 'beam') {
      ctx.fillStyle = '#61708f';
      ctx.fill();
      ctx.strokeStyle = '#43506e';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Bolt heads near the corners.
      const verts = solidVerts(body);
      const xs = verts.map((v) => v[0]);
      const ys = verts.map((v) => v[1]);
      const minX = Math.min(...xs) + 9;
      const maxX = Math.max(...xs) - 9;
      const minY = Math.min(...ys) + 9;
      const maxY = Math.max(...ys) - 9;
      ctx.fillStyle = 'rgba(230, 236, 248, 0.8)';
      for (const [bx, by] of [[minX, minY], [maxX, minY], [minX, maxY], [maxX, maxY]]) {
        if (maxX - minX < 12 || maxY - minY < 12) break;
        ctx.beginPath();
        ctx.arc(bx, by, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Ramps and other scenery: warm wood like the bench.
      ctx.fillStyle = '#c98d54';
      ctx.fill();
      ctx.strokeStyle = '#96683c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function paintDetails(body) {
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.angle);
    if (body.kind === 'ball') {
      const r = body.radius;
      // Two eyes and a grin, turning with the ball as it rolls.
      ctx.fillStyle = 'rgba(44, 53, 80, 0.85)';
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.12, Math.max(1.8, r * 0.09), 0, Math.PI * 2);
      ctx.arc(r * 0.32, -r * 0.12, Math.max(1.8, r * 0.09), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(44, 53, 80, 0.7)';
      ctx.lineWidth = Math.max(1.4, r * 0.07);
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.42, Math.PI * 0.25, Math.PI * 0.75);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(-r * 0.38, -r * 0.45, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.kind === 'crate') {
      const s = body.verts[1][0] * 2; // width from local verts
      const half = s / 2;
      ctx.strokeStyle = body.shade;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      ctx.strokeRect(-half + 6, -half + 6, s - 12, s - 12);
      ctx.beginPath();
      ctx.moveTo(-half + 6, -half + 6);
      ctx.lineTo(half - 6, half - 6);
      ctx.moveTo(half - 6, -half + 6);
      ctx.lineTo(-half + 6, half - 6);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (body.kind === 'plank') {
      const w = body.verts[1][0] * 2;
      ctx.strokeStyle = 'rgba(122, 74, 32, 0.4)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 8, -3);
      ctx.lineTo(w / 2 - 8, -3);
      ctx.moveTo(-w / 2 + 8, 3.5);
      ctx.lineTo(w / 2 - 8, 3.5);
      ctx.stroke();
    } else if (body.kind === 'domino') {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(0, -16, 3.4, 0, Math.PI * 2);
      ctx.arc(0, 16, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4.5, 0);
      ctx.lineTo(4.5, 0);
      ctx.stroke();
    } else if (body.kind === 'boulder') {
      ctx.fillStyle = 'rgba(60, 66, 82, 0.35)';
      const r = body.radius;
      const seed = ((body.id * 7919) % 100) / 100;
      for (let i = 0; i < 4; i += 1) {
        const a = seed * 6.28 + i * 1.9;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.4, r * (0.1 + (i % 3) * 0.04), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (body.kind === 'bomb') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(-7, -8, 6, 0, Math.PI * 2);
      ctx.fill();
      // The fuse: a little stem on top, sparking while it burns.
      ctx.strokeStyle = '#8a5a33';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(3, -body.radius + 3);
      ctx.quadraticCurveTo(8, -body.radius - 7, 13, -body.radius - 6);
      ctx.stroke();
    } else if (body.kind === 'tri') {
      ctx.strokeStyle = body.shade;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const v = body.verts;
      ctx.moveTo(v[0][0] * 0.55, v[0][1] * 0.55);
      ctx.lineTo(v[1][0] * 0.55, v[1][1] * 0.55);
      ctx.lineTo(v[2][0] * 0.55, v[2][1] * 0.55);
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function paintLink(link, now) {
    if (link.type === 'distance' || link.type === 'spring') {
      const [ax, ay] = toWorld(link.a, link.localA[0], link.localA[1]);
      const [bx, by] = link.b ? toWorld(link.b, link.localB[0], link.localB[1]) : [link.anchorX, link.anchorY];
      if (link.type === 'spring') {
        paintSpring(ax, ay, bx, by);
      } else if (link.mode === 'rod') {
        ctx.strokeStyle = '#5b6b8c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.fillStyle = '#43506e';
        ctx.beginPath();
        ctx.arc(ax, ay, 3.5, 0, Math.PI * 2);
        ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Rope: a gentle sag when it hangs slack, straight when it pulls taut.
        const dist = Math.hypot(bx - ax, by - ay);
        const sag = Math.max(3, (link.length - dist) * 0.22 + 3);
        ctx.strokeStyle = '#9a6a38';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag, bx, by);
        ctx.stroke();
      }
    } else if (link.type === 'pin') {
      // A brass nail through the solid at the anchor point.
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#2c3550';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(link.anchorX, link.anchorY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(44,53,80,0.8)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(link.anchorX - 3.4, link.anchorY);
      ctx.lineTo(link.anchorX + 3.4, link.anchorY);
      ctx.moveTo(link.anchorX, link.anchorY - 3.4);
      ctx.lineTo(link.anchorX, link.anchorY + 3.4);
      ctx.stroke();
    } else if (link.type === 'mouse') {
      const [ax, ay] = toWorld(link.body, link.localX, link.localY);
      ctx.strokeStyle = 'rgba(232, 93, 47, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(link.targetX, link.targetY);
      ctx.stroke();
      ctx.setLineDash([]);
      void now;
    }
  }

  function paintSpring(x1, y1, x2, y2) {
    const coils = 9;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.strokeStyle = '#e85d2f';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    for (let i = 1; i < coils; i += 1) {
      const t = i / coils;
      const off = (i % 2 === 0 ? -1 : 1) * 7;
      ctx.lineTo(x1 + dx * t + nx * off, y1 + dy * t + ny * off);
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function paintGhost(ghost) {
    if (!ghost) return;
    const dims = shapeSize(ghost.kind, ghost.size);
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#4dabf7';
    ctx.strokeStyle = '#1971c2';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    if (dims.radius) ctx.arc(ghost.x, ghost.y, dims.radius, 0, Math.PI * 2);
    else if (ghost.kind === 'crate') ctx.rect(ghost.x - dims.size / 2, ghost.y - dims.size / 2, dims.size, dims.size);
    else if (ghost.kind === 'plank') ctx.rect(ghost.x - dims.width / 2, ghost.y - dims.height / 2, dims.width, dims.height);
    else if (ghost.kind === 'tri') {
      const s = dims.size;
      ctx.moveTo(ghost.x, ghost.y - s * 0.46);
      ctx.lineTo(ghost.x + s / 2, ghost.y + s * 0.46);
      ctx.lineTo(ghost.x - s / 2, ghost.y + s * 0.46);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function paintVortex(vortex, now) {
    if (!vortex.active) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(112, 72, 232, 0.55)';
    ctx.lineWidth = 3.5;
    for (let arm = 0; arm < 3; arm += 1) {
      ctx.beginPath();
      for (let t = 0; t <= 1.01; t += 0.08) {
        const angle = arm * (Math.PI * 2 / 3) + now * 5 + t * 4.2;
        const r = 12 + t * 66;
        const px = vortex.x + Math.cos(angle) * r;
        const py = vortex.y + Math.sin(angle) * r;
        if (t === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw(state) {
    const { sim, particles, tools, now, shakeX, shakeY } = state;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#e9e2cf';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(
      view.dpr * view.scale, 0, 0, view.dpr * view.scale,
      view.dpr * (view.offsetX + shakeX * view.scale), view.dpr * (view.offsetY + shakeY * view.scale),
    );

    paintBackdrop();
    paintBench();

    // Links that hang or stretch sit behind the solids they hold.
    for (const link of sim.links) {
      if (link.type === 'distance' || link.type === 'spring') paintLink(link, now);
    }

    // Soft shadows first, then the solids themselves.
    for (const body of sim.solids) {
      if (body.isStatic) continue;
      ctx.save();
      ctx.translate(7, 11);
      ctx.fillStyle = 'rgba(44, 53, 80, 0.15)';
      traceBody(body);
      ctx.fill();
      ctx.restore();
    }
    for (const body of sim.solids) {
      if (body.isStatic) {
        paintFixture(body);
        continue;
      }
      traceBody(body);
      ctx.fillStyle = body.fill;
      ctx.fill();
      ctx.strokeStyle = body.shade;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      paintDetails(body);
      // A burning bomb throws sparks.
      if (body.kind === 'bomb' && body.fuse !== undefined && body.fuse < 0.9) {
        const flicker = 3 + Math.sin(now * 47 + body.id) * 1.6;
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.arc(body.x + 13, body.y - body.radius - 6, flicker, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff7847';
        ctx.beginPath();
        ctx.arc(body.x + 13, body.y - body.radius - 6, flicker * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pins and the drag band sit on top of the solids.
    for (const link of sim.links) {
      if (link.type === 'pin' || link.type === 'mouse') paintLink(link, now);
    }

    particles.draw(ctx);

    const line = tools.linkLine();
    if (line) {
      ctx.save();
      ctx.strokeStyle = line.tool === 'spring' ? '#e85d2f' : '#9a6a38';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
      ctx.stroke();
      ctx.restore();
    }
    paintGhost(tools.ghost());
    paintVortex(tools.vortex, now);
  }

  return { draw, toField, resize };
}
