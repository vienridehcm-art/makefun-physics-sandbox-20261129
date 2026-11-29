// The screenshot scenes behind ?shot=cover|build|collapse|delivered. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, so the frame is what
// a short game really looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { SCREEN_BUILD, SCREEN_RUN } from './render.js';

/** Steps of the demo crane lifting before the cover frame is taken. */
const COVER_STEPS = Math.round(4 / STEP);
/** Steps of the rickety tower falling before the collapse frame is taken. */
const COLLAPSE_STEPS = Math.round(1.3 / STEP);
/** Steps of the delivery crane lifting before the crate is released onto the platform. */
const DELIVERY_LIFT_STEPS = Math.round(9 / STEP);
const DELIVERY_SETTLE_STEPS = Math.round(2.5 / STEP);

/**
 * Set `world` to the named scene and return the screen to draw over it, the tool the
 * toolbar should show selected, and a drag preview to paint (build scene only).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'build') {
    world.buildDemoCrane();
    // A half-drawn steel beam over the mast, as if the player were placing it now.
    return {
      screen: SCREEN_BUILD,
      tool: 'steel',
      preview: { from: { x: 240, y: 240 }, to: { x: 520, y: 160 }, valid: true, tool: 'steel' },
    };
  }
  if (name === 'collapse') {
    world.buildRicketyTower();
    for (let i = 0; i < COLLAPSE_STEPS; i += 1) world.step(STEP, true);
    return { screen: SCREEN_RUN, tool: 'wood', preview: null };
  }
  if (name === 'delivered') {
    world.buildDeliveryCrane();
    for (let i = 0; i < DELIVERY_LIFT_STEPS; i += 1) world.step(STEP, true);
    // Let go of the winch line and swing the crate onto the platform: the crate was
    // lifted beside the platform, so a rightward push arcs it over the edge.
    const winch = world.physics.constraints.filter((c) => c.type === 'winch');
    for (const c of winch) world.physics.removeConstraint(c);
    for (const p of world.physics.particles) {
      if (world.partKind(p.partId) === 'crate') p.px = p.x - 260 * STEP;
    }
    for (let i = 0; i < DELIVERY_SETTLE_STEPS; i += 1) world.step(STEP, true);
    return { screen: SCREEN_RUN, tool: 'crate', preview: null };
  }
  // Cover: the demo crane, mid-lift, crate swinging under the jib.
  world.buildDemoCrane();
  for (let i = 0; i < COVER_STEPS; i += 1) world.step(STEP, true);
  return { screen: SCREEN_RUN, tool: 'wood', preview: null };
}
