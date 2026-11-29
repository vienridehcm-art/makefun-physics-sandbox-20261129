// The verlet physics engine: point masses, distance constraints, and circle collisions.
// No drawing and no browser in here — the world owns the parts, this owns the motion.
//
// A particle is a point with a position, a previous position (its velocity is the difference),
// a radius for collisions, an inverse mass, and a fixed flag for pinned joints. A constraint
// holds two particles at a rest length: rigid for beams, pull-only for ropes, and a winch is a
// rope whose rest length shrinks while the game runs. Constraints snap when stretched past
// their break strain, which is how structures collapse.
import { BREAK, FIELD, GRAVITY, ITERATIONS, PLATFORM, WINCH_RATE } from './config.js';

/** Drive speed of a motorised wheel, in radians per second. */
export const MOTOR_SPEED = 5;

export const TYPE_BEAM = 'beam';
export const TYPE_STEEL = 'steel';
export const TYPE_ROPE = 'rope';
export const TYPE_WINCH = 'winch';
export const TYPE_CRATE = 'crate';

/** A static rectangle the particles collide with: the ground, the platform, the walls. */
function staticRect(x, y, w, h) {
  return { x, y, w, h };
}

export function createPhysics() {
  const particles = [];
  const constraints = [];
  // The colliders never move: ground, delivery platform, left and right walls.
  const statics = [
    staticRect(-40, FIELD.groundY, FIELD.width + 80, FIELD.height - FIELD.groundY + 40),
    staticRect(PLATFORM.x, PLATFORM.y, PLATFORM.w, PLATFORM.h),
    staticRect(-40, -400, 40, FIELD.height + 440),
    staticRect(FIELD.width, -400, 40, FIELD.height + 440),
  ];
  let gravityOn = true;
  let nextId = 1;

  function addParticle(x, y, radius, invMass, fixed, kind, partId) {
    const p = { id: nextId++, x, y, px: x, py: y, r: radius, invMass, fixed, kind: kind || 'joint', partId: partId || 0, spin: 0, motor: false, grounded: false };
    particles.push(p);
    return p;
  }

  function removeParticle(p) {
    const at = particles.indexOf(p);
    if (at >= 0) particles.splice(at, 1);
    for (let i = constraints.length - 1; i >= 0; i -= 1) {
      if (constraints[i].a === p || constraints[i].b === p) constraints.splice(i, 1);
    }
  }

  function addConstraint(a, b, type, rest) {
    const c = { a, b, type, rest: rest ?? Math.hypot(b.x - a.x, b.y - a.y), broken: false };
    constraints.push(c);
    return c;
  }

  function removeConstraint(c) {
    const at = constraints.indexOf(c);
    if (at >= 0) constraints.splice(at, 1);
  }

  function breakStrainOf(type) {
    if (type === TYPE_STEEL) return BREAK.steel;
    if (type === TYPE_ROPE || type === TYPE_WINCH) return BREAK.rope;
    if (type === TYPE_CRATE) return BREAK.crate;
    return BREAK.wood;
  }

  function collideStatic(p) {
    p.grounded = false;
    for (let i = 0; i < statics.length; i += 1) {
      const s = statics[i];
      const cx = Math.max(s.x, Math.min(p.x, s.x + s.w));
      const cy = Math.max(s.y, Math.min(p.y, s.y + s.h));
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= p.r * p.r) continue;
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (p.r - d) / d;
        p.x += dx * push;
        p.y += dy * push;
        if (dy < -p.r * 0.5) p.grounded = true;
      } else {
        // Centre inside the rectangle: push out along the shallowest side.
        const left = p.x - s.x;
        const right = s.x + s.w - p.x;
        const top = p.y - s.y;
        const bottom = s.y + s.h - p.y;
        const m = Math.min(left, right, top, bottom);
        if (m === top) { p.y = s.y - p.r; p.grounded = true; }
        else if (m === bottom) p.y = s.y + s.h + p.r;
        else if (m === left) p.x = s.x - p.r;
        else p.x = s.x + s.w + p.r;
      }
    }
  }

  function collideParticles() {
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j];
        // Two corners of the same crate never push each other apart.
        if (a.partId !== 0 && a.partId === b.partId) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const wa = a.invMass / (a.invMass + b.invMass);
        const wb = b.invMass / (a.invMass + b.invMass);
        if (!a.fixed) { a.x -= dx * push * wb; a.y -= dy * push * wb; }
        if (!b.fixed) { b.x += dx * push * wa; b.y += dy * push * wa; }
      }
    }
  }

  function solveConstraint(c) {
    const dx = c.b.x - c.a.x;
    const dy = c.b.y - c.a.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.0001) return;
    if ((c.type === TYPE_ROPE || c.type === TYPE_WINCH) && dist <= c.rest) return;
    const diff = (dist - c.rest) / dist;
    const wa = c.a.invMass / (c.a.invMass + c.b.invMass);
    const wb = c.b.invMass / (c.a.invMass + c.b.invMass);
    if (!c.a.fixed) { c.a.x += dx * diff * wa; c.a.y += dy * diff * wa; }
    if (!c.b.fixed) { c.b.x -= dx * diff * wb; c.b.y -= dy * diff * wb; }
  }

  /**
   * One fixed step. Returns the constraints that snapped this step, so the caller can
   * make dust and sound for each break.
   */
  function step(dt, running) {
    const g = gravityOn ? GRAVITY : 0;
    const damp = 0.999;
    for (const p of particles) {
      if (p.fixed) { p.px = p.x; p.py = p.y; continue; }
      const vx = (p.x - p.px) * damp;
      const vy = (p.y - p.py) * damp;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + g * dt * dt;
    }

    // A motorised wheel touching the ground rolls: its drive speed becomes forward motion.
    for (const p of particles) {
      if (p.kind !== 'wheel' || !p.motor || p.fixed) continue;
      if (p.grounded) {
        const vx = (p.x - p.px) / dt;
        const target = MOTOR_SPEED * p.r;
        const nvx = vx + (target - vx) * 0.35;
        p.px = p.x - nvx * dt;
      }
    }

    // Winches reel in while the game runs. A winch is a motor: it imposes a velocity
    // on its load end, toward the anchor, at a capped rate. Imposing the velocity —
    // rather than shortening a tether that yanks the whole mast — is what hauls the
    // load up without deforming the crane: the rope stays taut (rest tracks the
    // distance) but never pulls, because the load end is driven, not dragged. It
    // stops 110 px short of the anchor: a load that reaches the jib tip carries
    // enough momentum to yank the whole crane after it. And it only reels while the
    // rope hangs near vertical — pulling a swinging load toward the tip would pump
    // the swing wider on every pass, like pumping a swing.
    if (running) {
      for (const c of constraints) {
        if (c.type !== TYPE_WINCH) continue;
        const dx = c.a.x - c.b.x;
        const dy = c.a.y - c.b.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 110 || Math.abs(dx) > 0.35 * dist) {
          if (dist <= 110) {
            // Hard stop: the load end cannot pass 110 px from the anchor. Push it
            // back out to the stop distance (carrying its velocity), so the load
            // hangs at the stop instead of coasting into the jib tip. Zeroing the
            // velocity alone does not hold it: the solver re-creates the velocity
            // from the crate's momentum on the next pass.
            if (dist < 110 && dist > 0.01) {
              const push = 110 - dist;
              const nx = dx / dist;
              const ny = dy / dist;
              c.b.x -= nx * push;
              c.b.y -= ny * push;
              c.b.px -= nx * push;
              c.b.py -= ny * push;
            }
            c.rest = 110;
          } else {
            c.rest = Math.min(c.rest, dist);
          }
          continue;
        }
        // Taper the imposed rate to zero over the last 60 px above the stop: a
        // load arriving at full speed coasts past the stop into the jib tip and
        // whipsaws the whole crane.
        const approach = Math.min(1, Math.max(0, (dist - 110) / 90));
        const move = WINCH_RATE * dt * approach;
        const nx = dx / dist;
        const ny = dy / dist;
        // Impose the winch rate as the load end's velocity; the integration step
        // then moves it. Gravity does not get to accumulate a downward speed here.
        c.b.px = c.b.x - nx * move;
        c.b.py = c.b.y - ny * move;
        c.rest = dist;
      }
    }

    const snapped = [];
    for (let iter = 0; iter < ITERATIONS; iter += 1) {
      for (const c of constraints) solveConstraint(c);
      for (const p of particles) collideStatic(p);
      collideParticles();
    }

    // Break check, after solving: a constraint stretched past its strain snaps.
    for (let i = constraints.length - 1; i >= 0; i -= 1) {
      const c = constraints[i];
      const dist = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y);
      const strain = Math.abs(dist - c.rest) / c.rest;
      if (strain > breakStrainOf(c.type)) {
        constraints.splice(i, 1);
        snapped.push(c);
      }
    }

    // Wheel spin follows its rolling (or its motor, when driven) for the spokes on screen.
    for (const p of particles) {
      if (p.kind !== 'wheel') continue;
      const vx = (p.x - p.px) / dt;
      p.angle = (p.angle || 0) + ((p.motor ? MOTOR_SPEED : vx / p.r)) * dt;
    }

    // Friction: a particle resting on something loses horizontal speed, so a crate
    // that lands on the platform stays there instead of sliding off it. Wheels roll.
    for (const p of particles) {
      if (!p.grounded || p.fixed) continue;
      const keep = p.kind === 'wheel' ? 0.985 : 0.82;
      p.px = p.x - (p.x - p.px) * keep;
    }
    return snapped;
  }

  function clear() {
    particles.length = 0;
    constraints.length = 0;
    nextId = 1;
  }

  return {
    particles, constraints, statics,
    addParticle, removeParticle, addConstraint, removeConstraint,
    step, clear,
    setGravity(on) { gravityOn = on; },
    isGravityOn() { return gravityOn; },
  };
}
