// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game runs in two modes: BUILD, where the world is frozen and the player
// places parts, and RUN, where the simulation plays and the crane does its work.
//
// ?seed=N fixes the random dust. ?shot=cover|build|collapse|delivered (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BREAK, EVENT_DELIVERED } from './world.js';
import { ACTION_CLEAR, ACTION_GRAVITY, ACTION_MUTE, ACTION_RESET, ACTION_RUN, createInput, TOOLBAR } from './input.js';
import { createRenderer, SCREEN_BUILD, SCREEN_RUN } from './render.js';
import { createEffects } from './effects.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';
import {
  TOOL_CRATE, TOOL_DELETE, TOOL_MOTOR, TOOL_PIN, TOOL_ROPE, TOOL_STEEL,
  TOOL_WHEEL, TOOL_WINCH, TOOL_WOOD, TOOLS,
  deleteAt, placeBeam, placeCrate, placeMotor, placePin, placeRope, placeWheel,
} from './parts.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
/** How far a drag must go before it counts as a beam or rope, not a click. */
const DRAG_MIN = 6;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas);
const effects = createEffects(random);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, effects, scene.screen, 0, scene.tool, scene.preview, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_RUN;
  let best = readBest();
  let selectedTool = TOOL_WOOD;
  let dragFrom = null;
  let preview = null;
  let hint = 'The demo crane is lifting — press SPACE to build your own rig';
  let hintUntil = 9;
  let accumulator = 0;
  let last = performance.now();

  world.buildDemoCrane();

  function announce(message) {
    status.textContent = message;
  }

  function toolHint(toolId) {
    for (const t of TOOLS) if (t.id === toolId) return t.hint;
    return '';
  }

  function selectTool(toolId) {
    selectedTool = toolId;
    preview = null;
    hint = toolHint(toolId);
    hintUntil = 4;
    sound.click();
  }

  function resetYard() {
    world.reset();
    world.buildDemoCrane();
    screen = SCREEN_RUN;
    accumulator = 0;
    hint = 'Fresh yard — the demo crane is lifting again';
    hintUntil = 4;
    announce('Fresh yard. The demo crane is lifting.');
  }

  function clearYard() {
    world.reset();
    screen = SCREEN_BUILD;
    hint = 'Empty yard — build something and press SPACE to run it';
    hintUntil = 6;
    announce('Empty yard. Build something, then press Space to run it.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RUN) {
      screen = screen === SCREEN_RUN ? SCREEN_BUILD : SCREEN_RUN;
      preview = null;
      hint = screen === SCREEN_RUN
        ? 'Running — watch it hold, or break'
        : 'Building — drag beams, ropes and wheels into place';
      hintUntil = 4;
      sound.click();
      announce(screen === SCREEN_RUN ? 'Running.' : 'Building. The world is frozen.');
    }
    if (actions & ACTION_RESET) { resetYard(); sound.click(); }
    if (actions & ACTION_CLEAR) { clearYard(); sound.click(); }
    if (actions & ACTION_GRAVITY) {
      world.physics.setGravity(!world.physics.isGravityOn());
      hint = world.physics.isGravityOn() ? 'Gravity on' : 'Zero gravity — everything floats';
      hintUntil = 3;
      sound.click();
    }
    if (actions & ACTION_MUTE) {
      const on = sound.toggle();
      hint = on ? 'Sound on' : 'Sound off (M to turn back on)';
      hintUntil = 3;
    }
  }

  function placeAt(x, y, isDrag, from) {
    if (selectedTool === TOOL_WOOD) return placeBeam(world, from, { x, y }, false, world.partIds) ? 'placed' : null;
    if (selectedTool === TOOL_STEEL) return placeBeam(world, from, { x, y }, true, world.partIds) ? 'placed' : null;
    if (selectedTool === TOOL_ROPE) return placeRope(world, from, { x, y }, false, world.partIds) ? 'placed' : null;
    if (selectedTool === TOOL_WINCH) return placeRope(world, from, { x, y }, true, world.partIds) ? 'placed' : null;
    if (selectedTool === TOOL_WHEEL) return placeWheel(world, x, y, world.partIds) ? 'placed' : null;
    if (selectedTool === TOOL_CRATE) return placeCrate(world, x, y, world.partIds) ? 'placed' : null;
    if (selectedTool === TOOL_MOTOR) return placeMotor(world, x, y);
    if (selectedTool === TOOL_PIN) return placePin(world, x, y);
    if (selectedTool === TOOL_DELETE) return deleteAt(world, x, y) ? 'deleted' : null;
    return null;
  }

  const input = createInput(canvas, {
    onTool(toolId) { selectTool(toolId); },
    onPointerDown() { sound.unlock(); },
    onHover() { /* the ghost preview only follows a drag */ },
    onDragStart(x, y) {
      if (screen !== SCREEN_BUILD) return;
      dragFrom = { x, y };
      preview = null;
    },
    onDragMove(x, y) {
      if (screen !== SCREEN_BUILD || !dragFrom) return;
      const dragTool = selectedTool === TOOL_WOOD || selectedTool === TOOL_STEEL
        || selectedTool === TOOL_ROPE || selectedTool === TOOL_WINCH;
      if (!dragTool) return;
      const len = Math.hypot(x - dragFrom.x, y - dragFrom.y);
      preview = { from: dragFrom, to: { x, y }, valid: len >= 30 && len <= 280, tool: selectedTool };
    },
    onDragEnd(x0, y0, x1, y1) {
      if (screen !== SCREEN_BUILD || !dragFrom) return;
      const len = Math.hypot(x1 - x0, y1 - y0);
      const dragTool = selectedTool === TOOL_WOOD || selectedTool === TOOL_STEEL
        || selectedTool === TOOL_ROPE || selectedTool === TOOL_WINCH;
      let result = null;
      if (dragTool && len >= DRAG_MIN) {
        result = placeAt(x1, y1, true, dragFrom);
      } else if (!dragTool || len < DRAG_MIN) {
        result = placeAt(x1, y1, false, { x: x1, y: y1 });
      }
      if (result) sound.place();
      dragFrom = null;
      preview = null;
    },
  });

  function step() {
    const events = world.step(STEP, screen === SCREEN_RUN);
    if (events & EVENT_BREAK) {
      sound.snap();
      for (const b of world.state.lastBreaks) effects.breakBurst(b.x, b.y, !b.steel);
    }
    if (events & EVENT_DELIVERED) {
      sound.win();
      effects.deliveryBurst(1140, 440);
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      announce(`Crate delivered! Score ${world.state.score}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      if (screen === SCREEN_RUN) step();
      effects.step(STEP);
      if (hintUntil > 0) hintUntil -= STEP;
      accumulator -= STEP;
    }
    renderer.draw(world, effects, screen, best, selectedTool, preview, hintUntil > 0 ? hint : null);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RUN) {
      screen = SCREEN_BUILD;
      announce('Paused for building.');
    }
  });

  announce('Cantilever Crane Yard. The demo crane is lifting. Press Space to build.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
