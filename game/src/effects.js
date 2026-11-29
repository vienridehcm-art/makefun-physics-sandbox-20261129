// Dust, debris and confetti: small particles that show force when something breaks,
// lands hard, or the crate is delivered. They are visual only — the physics engine
// never sees them.
import { createRandom } from './random.js';

export function createEffects(random) {
  const sparks = [];
  const shake = { amount: 0 };

  function burst(x, y, count, color, speed, gravity, life) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      sparks.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.3,
        life: life * (0.6 + random() * 0.6),
        age: 0,
        size: 2 + random() * 4,
        color,
        gravity,
      });
    }
  }

  function breakBurst(x, y, wood) {
    burst(x, y, 14, wood ? '#c98f4e' : '#9aa7bd', 160, 500, 0.7);
    shake.amount = Math.min(10, shake.amount + 5);
  }

  function landThud(x, y) {
    burst(x, y, 6, '#8a7a5f', 70, 300, 0.4);
    shake.amount = Math.min(10, shake.amount + 2);
  }

  function deliveryBurst(x, y) {
    const colors = ['#f2c94c', '#57c785', '#4fc3f7', '#e5534b', '#ffffff'];
    for (let i = 0; i < 5; i += 1) burst(x, y, 12, colors[i], 260, 420, 1.4);
  }

  function step(dt) {
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.age += dt;
      if (s.age >= s.life) { sparks.splice(i, 1); continue; }
      s.vy += s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    shake.amount = Math.max(0, shake.amount - 26 * dt);
  }

  function offset() {
    if (shake.amount < 0.5) return { x: 0, y: 0 };
    return {
      x: (random() - 0.5) * shake.amount,
      y: (random() - 0.5) * shake.amount,
    };
  }

  return { sparks, shake, burst, breakBurst, landThud, deliveryBurst, step, offset };
}
