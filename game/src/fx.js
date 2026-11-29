// Particles: dust puffs where solids land hard, sparks and rings where bombs go off,
// confetti when a scene loads. Pure decoration: a fixed pool, updated and drawn by the
// renderer, never touching the physics.

const MAX_PARTICLES = 420;

export function createParticles() {
  const pool = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    pool.push({ live: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 3, color: '#fff', shape: 'dot', gravity: 0, drag: 0 });
  }
  let cursor = 0;

  function spawn(props) {
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX_PARTICLES;
    Object.assign(p, props, { live: true, life: 0 });
    return p;
  }

  return {
    /** A soft puff of dust at a hard landing. */
    puff(x, y, strength, random) {
      const count = Math.min(3 + Math.floor(strength * 2), 9);
      for (let i = 0; i < count; i += 1) {
        const angle = random() * Math.PI - Math.PI;
        const speed = 24 + random() * 60 * Math.min(strength, 2);
        spawn({
          x: x + (random() - 0.5) * 14, y: y - 2,
          vx: Math.cos(angle) * speed, vy: -Math.abs(Math.sin(angle)) * speed * 0.5 - 12,
          maxLife: 0.45 + random() * 0.4, size: 3 + random() * 5,
          color: 'rgba(176, 152, 120, 0.5)', shape: 'dot', gravity: -60, drag: 2.2,
        });
      }
    },

    /** Sparks, smoke and a shockwave ring for a bomb. */
    explosion(x, y, random) {
      for (let i = 0; i < 26; i += 1) {
        const angle = random() * Math.PI * 2;
        const speed = 120 + random() * 420;
        spawn({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          maxLife: 0.3 + random() * 0.35, size: 2 + random() * 3.5,
          color: random() < 0.5 ? '#ffd43b' : '#ff7847', shape: 'spark', gravity: 300, drag: 1.4,
        });
      }
      for (let i = 0; i < 10; i += 1) {
        const angle = random() * Math.PI * 2;
        const speed = 30 + random() * 90;
        spawn({
          x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40,
          maxLife: 0.7 + random() * 0.6, size: 7 + random() * 9,
          color: 'rgba(90, 90, 100, 0.35)', shape: 'dot', gravity: -120, drag: 1.8,
        });
      }
      spawn({ x, y, vx: 0, vy: 0, maxLife: 0.32, size: 12, color: '#ffb35c', shape: 'ring', gravity: 0, drag: 0 });
    },

    /** A little celebration when a fresh scene is built. */
    confetti(x, y, random) {
      const colors = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#f783ac'];
      for (let i = 0; i < 22; i += 1) {
        spawn({
          x: x + (random() - 0.5) * 260, y,
          vx: (random() - 0.5) * 60, vy: -40 - random() * 90,
          maxLife: 0.9 + random() * 0.7, size: 3 + random() * 3,
          color: colors[i % colors.length], shape: 'confetti', gravity: 190, drag: 1.1,
        });
      }
    },

    update(dt) {
      for (const p of pool) {
        if (!p.live) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.live = false;
          continue;
        }
        const dragK = Math.max(0, 1 - p.drag * dt);
        p.vx *= dragK;
        p.vy = p.vy * dragK + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    },

    /** Draw every live particle; rings grow, sparks streak, the rest fade out. */
    draw(ctx) {
      for (const p of pool) {
        if (!p.live) continue;
        const t = p.life / p.maxLife;
        const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        if (p.shape === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 5 * (1 - t) + 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size + t * 150, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.shape === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * 0.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
        } else if (p.shape === 'confetti') {
          ctx.fillStyle = p.color;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.life * 7 + p.size);
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (p.shape === 'dot' ? 0.6 + t * 0.7 : 1), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    },
  };
}
