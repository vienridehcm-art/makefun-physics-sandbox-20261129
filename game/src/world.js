// The game's rules and state, with no drawing and no browser in it: the parts in the yard,
// the demo crane, the delivery goal and the score. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound.
import { CRATE_SIZE, DELIVERY_POINTS, FIELD, HEIGHT_POINTS, INTACT_BONUS, PLATFORM, STEP } from './config.js';
import { createPhysics, TYPE_BEAM, TYPE_CRATE, TYPE_ROPE, TYPE_STEEL, TYPE_WINCH } from './physics.js';
import { createPartIds, crateCentre, crateSpeed, placeBeam, placeCrate, placeRope, placeWheel } from './parts.js';

export const EVENT_BREAK = 1;
export const EVENT_DELIVERED = 2;
export const EVENT_SCORE = 4;

export function createWorld(random) {
  const physics = createPhysics();
  const partIds = createPartIds();
  const partKinds = new Map();
  const state = {
    score: 0,
    bestHeight: 0,
    heightScore: 0,
    delivered: false,
    deliveredAt: 0,
    elapsed: 0,
    settle: 0,
    parts: 0,
    breaks: 0,
    running: true,
  };

  function countPart(id, kind) {
    partKinds.set(id, kind);
    state.parts += 1;
  }

  function uncountPart(id) {
    if (partKinds.delete(id)) state.parts -= 1;
  }

  function partKind(id) {
    return partKinds.get(id);
  }

  function reset() {
    physics.clear();
    partKinds.clear();
    state.score = 0;
    state.bestHeight = 0;
    state.heightScore = 0;
    state.delivered = false;
    state.deliveredAt = 0;
    state.elapsed = 0;
    state.settle = 0;
    state.parts = 0;
    state.breaks = 0;
    state.lastBreaks = [];
  }

  /** The nearest particle already sitting at (x, y), so demo beams share their joints. */
  function jointNear(x, y, radius, excludePartId) {
    let best = null;
    let bestD = radius;
    for (const p of physics.particles) {
      if (excludePartId !== undefined && p.partId === excludePartId) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  /** A helper for demo builds: a beam between two exact points, pinned or free. */
  function beam(x1, y1, x2, y2, steel, pinA, pinB) {
    const inv = steel ? 1 / 2 : 1;
    const id = partIds.next();
    const a = jointNear(x1, y1, 12) || physics.addParticle(x1, y1, 6, inv, !!pinA, 'joint', id);
    const b = jointNear(x2, y2, 12) || physics.addParticle(x2, y2, 6, inv, !!pinB, 'joint', id);
    if (a === b) return { a, b };
    if (pinA) { a.fixed = true; a.px = a.x; a.py = a.y; }
    if (pinB) { b.fixed = true; b.px = b.x; b.py = b.y; }
    physics.addConstraint(a, b, steel ? TYPE_STEEL : TYPE_BEAM);
    countPart(id, steel ? 'steel' : 'wood');
    return { a, b };
  }

  /** One pull-only rope between two exact points (see placeRope for why it is one). */
  function ropeChain(x1, y1, x2, y2, winch, slack) {
    const id = partIds.next();
    const a = jointNear(x1, y1, 26) || physics.addParticle(x1, y1, 4, 1, false, 'joint', id);
    const b = jointNear(x2, y2, 40, id) || physics.addParticle(x2, y2, 4, 1, false, 'joint', id);
    if (a === b) return b;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    physics.addConstraint(a, b, winch ? TYPE_WINCH : TYPE_ROPE, winch ? len : len * (slack ?? 1.03));
    countPart(id, winch ? 'winch' : 'rope');
    return b;
  }

  /**
   * The demo crane the yard opens with: a steel mast with wooden cross-bracing, a jib
   * held by a stay rope, and a winch line down to the crate. It lifts the crate as soon
   * as the game runs, so the opening frame is already a machine at work.
   */
  function buildDemoCrane() {
    // Mast: two steel uprights in two segments each, pinned to the ground.
    beam(160, FIELD.groundY, 160, 500, true, true, false);
    beam(160, 500, 160, 360, true, false, false);
    beam(320, FIELD.groundY, 320, 500, true, true, false);
    beam(320, 500, 320, 360, true, false, false);
    // Cross-bracing and horizontals on the shared segment joints. Both mast rectangles
    // get an X, so neither can shear into a parallelogram under the jib's pull.
    beam(160, 500, 320, 500, true, false, false);
    beam(160, FIELD.groundY, 320, 500, true, false, false);
    beam(320, FIELD.groundY, 160, 500, true, false, false);
    beam(160, 500, 320, 360, true, false, false);
    beam(320, 500, 160, 360, true, false, false);
    beam(160, 360, 240, 360, true, false, false);
    beam(240, 360, 320, 360, true, false, false);
    // Masthead and the diagonals that hold it.
    const post = beam(240, 360, 240, 240, true, false, false);
    beam(160, 360, 240, 240, true, false, false);
    beam(320, 360, 240, 240, true, false, false);
    // Jib out to the right, stayed from the masthead.
    const jib = beam(160, 360, 620, 360, true, false, false);
    beam(240, 360, 620, 360, true, false, false);
    ropeChain(240, 240, 620, 360, false);
    // The masthead and the jib tip are the crane's hard points: heavy, so the solver
    // moves the load toward them instead of dragging them toward the load.
    post.b.invMass = 0.05;
    jib.b.invMass = 0.05;
    // A backstay rope to a pinned ground anchor, holding the mast against the jib.
    const anchorId = partIds.next();
    physics.addParticle(40, FIELD.groundY, 6, 1, true, 'joint', anchorId);
    countPart(anchorId, 'pin');
    ropeChain(40, FIELD.groundY, 240, 240, false, 1.0);
    // The crate on the ground under the jib tip, hooked to a winch line.
    placeCrate({ physics, countPart, uncountPart, partKind }, 600, FIELD.groundY - CRATE_SIZE / 2, partIds);
    ropeChain(620, 360, 600, FIELD.groundY - CRATE_SIZE - 6, true);
    // A spare wheel and a ball of rope on the ground for the player to find.
    placeWheel({ physics, countPart, uncountPart, partKind }, 120, FIELD.groundY - 26, partIds);
  }

  /** A taller crane that can actually reach the platform, for the delivery scene. */
  function buildDeliveryCrane() {
    // A wide steel mast (160 apart) with steel cross-bracing, so the masthead cannot
    // sink under the crate's weight the way a narrow wooden mast does.
    beam(800, FIELD.groundY, 800, 470, true, true, false);
    const upL = beam(800, 470, 800, 300, true, false, false);
    beam(960, FIELD.groundY, 960, 470, true, true, false);
    const upR = beam(960, 470, 960, 300, true, false, false);
    beam(800, 470, 960, 470, true, false, false);
    beam(800, FIELD.groundY, 960, 470, true, false, false);
    beam(960, FIELD.groundY, 800, 470, true, false, false);
    beam(800, 470, 960, 300, true, false, false);
    beam(960, 470, 800, 300, true, false, false);
    beam(800, 300, 880, 300, true, false, false);
    beam(880, 300, 960, 300, true, false, false);
    beam(880, 300, 880, 180, true, false, false);
    beam(800, 300, 880, 180, true, false, false);
    beam(960, 300, 880, 180, true, false, false);
    const jib = beam(800, 300, 1060, 300, true, false, false);
    beam(880, 300, 1060, 300, true, false, false);
    ropeChain(880, 180, 1060, 300, false);
    // The masthead and the jib tip are the crane's hard points: heavy, so the solver
    // moves the load toward them instead of dragging them toward the load.
    const masthead = physics.particles.find((p) => Math.hypot(p.x - 880, p.y - 180) < 12);
    if (masthead) masthead.invMass = 0.05;
    jib.b.invMass = 0.05;
    // The mast-top joints are hard points too: the whole load path is heavy, so the
    // solver holds the mast up instead of letting it sink under the winch's pull.
    upL.b.invMass = 0.05;
    upR.b.invMass = 0.05;
    // Backstays to far anchors, exactly taut: a far anchor makes the rope lengthen
    // fast when the masthead drifts, so it catches the lean after a few pixels.
    const anchorId = partIds.next();
    physics.addParticle(60, FIELD.groundY, 6, 1, true, 'joint', anchorId);
    countPart(anchorId, 'pin');
    ropeChain(60, FIELD.groundY, 880, 180, false, 1.0);
    // A second backstay from the mast top to a nearer anchor.
    const anchor2Id = partIds.next();
    physics.addParticle(560, FIELD.groundY, 6, 1, true, 'joint', anchor2Id);
    countPart(anchor2Id, 'pin');
    ropeChain(560, FIELD.groundY, 800, 300, false, 1.0);
    placeCrate({ physics, countPart, uncountPart, partKind }, 1000, FIELD.groundY - CRATE_SIZE / 2, partIds);
    ropeChain(1060, 300, 1000, FIELD.groundY - CRATE_SIZE - 6, true);
  }

  /** A rickety wooden tower, for the collapse scene: tall, braced badly on purpose. */
  function buildRicketyTower() {
    let x = 300;
    for (let level = 0; level < 5; level += 1) {
      const y0 = FIELD.groundY - level * 96;
      beam(x, y0, x, y0 - 96, false, level === 0, false);
      beam(x + 96, y0, x + 96, y0 - 96, false, level === 0, false);
      beam(x, y0 - 96, x + 96, y0 - 96, false, false, false);
      if (level % 2 === 0) beam(x, y0, x + 96, y0 - 96, false, false, false);
      else beam(x + 96, y0, x, y0 - 96, false, false, false);
      x += 8;
    }
    placeCrate({ physics, countPart, uncountPart, partKind }, 348, FIELD.groundY - 5 * 96 - CRATE_SIZE / 2, partIds);
    placeWheel({ physics, countPart, uncountPart, partKind }, 620, FIELD.groundY - 26, partIds);
  }

  function checkGoal() {
    if (state.delivered) return 0;
    const c = crateCentre(api);
    if (!c) return 0;
    const height = Math.max(0, FIELD.groundY - CRATE_SIZE / 2 - c.y);
    if (height > state.bestHeight) {
      // Height points come from the total best height, not the per-step delta:
      // the crate rises smoothly, so per-step deltas round to zero and the
      // score never moves.
      state.bestHeight = height;
      const heightScore = Math.round(height / 10) * HEIGHT_POINTS;
      state.score += heightScore - state.heightScore;
      state.heightScore = heightScore;
    }
    const onPlatform = c.y < PLATFORM.y && c.y > PLATFORM.y - 90
      && c.x > PLATFORM.x + 10 && c.x < PLATFORM.x + PLATFORM.w - 10;
    if (!onPlatform) { state.settle = 0; return 0; }
    if (crateSpeed(api) > 40) { state.settle = 0; return 0; }
    state.settle += STEP;
    if (state.settle < 0.8) return 0;
    state.delivered = true;
    state.deliveredAt = state.elapsed;
    const intact = physics.constraints.filter((cc) => cc.type !== TYPE_ROPE && cc.type !== TYPE_WINCH).length;
    const bonus = intact >= 8 ? INTACT_BONUS : 0;
    state.score += DELIVERY_POINTS + bonus;
    return EVENT_DELIVERED;
  }

  /**
   * One fixed step. With `running` false the world is frozen for building; the winch
   * only reels in while running.
   */
  function step(dt, running) {
    let events = 0;
    state.elapsed += dt;
    if (!running) return events;
    const snapped = physics.step(dt, true);
    if (snapped.length > 0) {
      state.breaks += snapped.length;
      state.lastBreaks = snapped.map((c) => ({
        x: (c.a.x + c.b.x) / 2,
        y: (c.a.y + c.b.y) / 2,
        steel: c.type === TYPE_STEEL,
      }));
      events |= EVENT_BREAK;
    } else {
      state.lastBreaks = [];
    }
    events |= checkGoal();
    return events;
  }

  const api = {
    physics, state, random, partIds,
    reset, step, countPart, uncountPart, partKind,
    buildDemoCrane, buildDeliveryCrane, buildRicketyTower,
    placeBeam, placeRope, placeWheel, placeCrate,
  };
  return api;
}
