// The build toolbar: the catalog of parts and how each one is placed with the mouse.
// Placement snaps a beam, rope or winch end onto a nearby joint, else onto the grid, so
// structures join up cleanly; a click places a wheel, motor, crate or pin. Every part owns
// its particles through a part id, so deleting one part removes the whole of it.
import {
  BEAM_MAX, BEAM_MIN, CRATE_CORNER_MASS, CRATE_SIZE, FIELD, SNAP_GRID, SNAP_JOINT, WHEEL_RADIUS,
} from './config.js';
import { TYPE_BEAM, TYPE_CRATE, TYPE_ROPE, TYPE_STEEL, TYPE_WINCH } from './physics.js';

export const TOOL_WOOD = 'wood';
export const TOOL_STEEL = 'steel';
export const TOOL_ROPE = 'rope';
export const TOOL_WINCH = 'winch';
export const TOOL_WHEEL = 'wheel';
export const TOOL_MOTOR = 'motor';
export const TOOL_CRATE = 'crate';
export const TOOL_PIN = 'pin';
export const TOOL_DELETE = 'delete';

/** The toolbar, left to right: id, hotkey, short label, and what it does. */
export const TOOLS = [
  { id: TOOL_WOOD, key: '1', label: 'Wood beam', hint: 'Drag to place a beam' },
  { id: TOOL_STEEL, key: '2', label: 'Steel beam', hint: 'Drag to place a beam' },
  { id: TOOL_ROPE, key: '3', label: 'Rope', hint: 'Drag between two points' },
  { id: TOOL_WINCH, key: '4', label: 'Winch rope', hint: 'Drag — reels in while running' },
  { id: TOOL_WHEEL, key: '5', label: 'Wheel', hint: 'Click to place a wheel' },
  { id: TOOL_MOTOR, key: '6', label: 'Motor', hint: 'Click a wheel to drive it' },
  { id: TOOL_CRATE, key: '7', label: 'Crate', hint: 'Click to drop a crate' },
  { id: TOOL_PIN, key: '8', label: 'Pin', hint: 'Click a joint to anchor it' },
  { id: TOOL_DELETE, key: '9', label: 'Delete', hint: 'Click a part to remove it' },
];

export function toolByKey(code) {
  for (const tool of TOOLS) if (tool.key === code) return tool.id;
  return null;
}

/** A part id counter shared by every part the player or a demo build creates. */
export function createPartIds() {
  let next = 1;
  return { next() { return next++; } };
}

function snapPoint(world, x, y) {
  let best = null;
  let bestD = SNAP_JOINT;
  for (const p of world.physics.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) return { x: best.x, y: best.y, particle: best };
  return {
    x: Math.round(x / SNAP_GRID) * SNAP_GRID,
    y: Math.round(y / SNAP_GRID) * SNAP_GRID,
    particle: null,
  };
}

/** Place one beam end: reuse a snapped joint or make a fresh particle for the part. */
function beamEnd(world, snapped, invMass, partId) {
  if (snapped.particle) return snapped.particle;
  return world.physics.addParticle(snapped.x, snapped.y, 6, invMass, false, 'joint', partId);
}

/** Drag a beam (wood or steel) from `from` to `to`; returns the part id or 0 when too short. */
export function placeBeam(world, from, to, steel, partIds) {
  const a = snapPoint(world, from.x, from.y);
  const b = snapPoint(world, to.x, to.y);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < BEAM_MIN) return 0;
  const clamped = len > BEAM_MAX;
  const bx = clamped ? a.x + ((b.x - a.x) / len) * BEAM_MAX : b.x;
  const by = clamped ? a.y + ((b.y - a.y) / len) * BEAM_MAX : b.y;
  const end = clamped ? snapPoint(world, bx, by) : b;
  const partId = partIds.next();
  const invMass = steel ? 1 / 2 : 1;
  const pa = beamEnd(world, a, invMass, partId);
  const pb = beamEnd(world, end, invMass, partId);
  if (pa === pb) return 0;
  world.physics.addConstraint(pa, pb, steel ? TYPE_STEEL : TYPE_BEAM);
  world.countPart(partId, steel ? 'steel' : 'wood');
  return partId;
}

/** Drag a rope or winch line: one pull-only constraint between the snapped ends, so the
 * pull reaches the load at once. The renderer draws the sag; the physics stays a single
 * line, which a chain of small links never is (it goes slack and never lifts). */
export function placeRope(world, from, to, winch, partIds) {
  const a = snapPoint(world, from.x, from.y);
  const b = snapPoint(world, to.x, to.y);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < BEAM_MIN) return 0;
  const partId = partIds.next();
  const type = winch ? TYPE_WINCH : TYPE_ROPE;
  const pa = a.particle || world.physics.addParticle(a.x, a.y, 4, 1, false, 'joint', partId);
  const pb = b.particle || world.physics.addParticle(b.x, b.y, 4, 1, false, 'joint', partId);
  if (pa === pb) return 0;
  // A plain rope starts with a little slack so it can sag; a winch starts taut.
  world.physics.addConstraint(pa, pb, type, winch ? len : len * 1.03);
  world.countPart(partId, winch ? 'winch' : 'rope');
  return partId;
}

/** Click to drop a wheel; it rolls, and a motor can drive it. */
export function placeWheel(world, x, y, partIds) {
  if (y > FIELD.groundY - WHEEL_RADIUS) y = FIELD.groundY - WHEEL_RADIUS;
  const partId = partIds.next();
  const p = world.physics.addParticle(x, y, WHEEL_RADIUS, 1 / 4, false, 'wheel', partId);
  p.angle = 0;
  world.countPart(partId, 'wheel');
  return partId;
}

/** Click a wheel to bolt a motor onto it; click again to take it off. */
export function placeMotor(world, x, y) {
  for (const p of world.physics.particles) {
    if (p.kind !== 'wheel') continue;
    if (Math.hypot(p.x - x, p.y - y) < p.r + 12) {
      p.motor = !p.motor;
      return p.motor ? 'motor-on' : 'motor-off';
    }
  }
  return null;
}

/** Click to drop a crate: four corners held square by beams and diagonals. */
export function placeCrate(world, x, y, partIds) {
  const s = CRATE_SIZE / 2;
  // Rest the bottom corners exactly on the ground (corner radius 7), not inside it:
  // starting overlapped makes the crate pop up on the first step.
  if (y + s + 7 > FIELD.groundY) y = FIELD.groundY - s - 7;
  const partId = partIds.next();
  const inv = 1 / CRATE_CORNER_MASS;
  const tl = world.physics.addParticle(x - s, y - s, 7, inv, false, 'joint', partId);
  const tr = world.physics.addParticle(x + s, y - s, 7, inv, false, 'joint', partId);
  const br = world.physics.addParticle(x + s, y + s, 7, inv, false, 'joint', partId);
  const bl = world.physics.addParticle(x - s, y + s, 7, inv, false, 'joint', partId);
  // A lifting lug at the top centre, so a winch line holds the crate level. The lug is
  // a heavy steel eye (far heavier than the crate), so when a winch walks it toward
  // the jib the solver moves the crate, not the lug, and the crate follows smoothly.
  const lug = world.physics.addParticle(x, y - s, 5, 0.1, false, 'lug', partId);
  world.physics.addConstraint(tl, tr, TYPE_CRATE);
  world.physics.addConstraint(tr, br, TYPE_CRATE);
  world.physics.addConstraint(br, bl, TYPE_CRATE);
  world.physics.addConstraint(bl, tl, TYPE_CRATE);
  world.physics.addConstraint(tl, br, TYPE_CRATE);
  world.physics.addConstraint(tr, bl, TYPE_CRATE);
  world.physics.addConstraint(lug, tl, TYPE_CRATE);
  world.physics.addConstraint(lug, tr, TYPE_CRATE);
  world.physics.addConstraint(lug, bl, TYPE_CRATE);
  world.physics.addConstraint(lug, br, TYPE_CRATE);
  world.countPart(partId, 'crate');
  return partId;
}

/** Click a joint to pin it to the sky; click a pinned joint to free it. */
export function placePin(world, x, y) {
  for (const p of world.physics.particles) {
    if (Math.hypot(p.x - x, p.y - y) < SNAP_JOINT) {
      p.fixed = !p.fixed;
      if (p.fixed) { p.px = p.x; p.py = p.y; }
      return p.fixed ? 'pinned' : 'unpinned';
    }
  }
  return null;
}

/** Click a part to remove it whole: beams, ropes, wheels, crates and their joints. */
export function deleteAt(world, x, y) {
  let target = null;
  let bestD = 30;
  for (const p of world.physics.particles) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; target = p; }
  }
  if (!target || target.partId === 0) return false;
  const id = target.partId;
  for (let i = world.physics.particles.length - 1; i >= 0; i -= 1) {
    if (world.physics.particles[i].partId === id) world.physics.removeParticle(world.physics.particles[i]);
  }
  world.uncountPart(id);
  return true;
}

/** The crate's centre, for the goal check and the height score. */
export function crateCentre(world) {
  const corners = world.physics.particles.filter((p) => world.partKind(p.partId) === 'crate' && p.kind !== 'lug');
  if (corners.length === 0) return null;
  let x = 0;
  let y = 0;
  for (const p of corners) { x += p.x; y += p.y; }
  return { x: x / corners.length, y: y / corners.length };
}

/** Average speed of the crate's corners, for the "settled on the platform" check. */
export function crateSpeed(world) {
  const corners = world.physics.particles.filter((p) => world.partKind(p.partId) === 'crate' && p.kind !== 'lug');
  if (corners.length === 0) return 0;
  let total = 0;
  for (const p of corners) total += Math.hypot(p.x - p.px, p.y - p.py) * 60;
  return total / corners.length;
}
