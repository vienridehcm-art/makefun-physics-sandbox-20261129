// Keyboard and pointer input, translated into the game's logical 1280x720 coordinates.
// The toolbar lives at the bottom of the field; a click there picks a tool or an action,
// a drag in the yard above it places parts. One-shot presses are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost or counted twice.
import { FIELD } from './config.js';
import { TOOLS, toolByKey } from './parts.js';

export const ACTION_RUN = 1;
export const ACTION_RESET = 2;
export const ACTION_GRAVITY = 4;
export const ACTION_CLEAR = 8;
export const ACTION_MUTE = 16;

/** The toolbar strip and its buttons, in logical coordinates; the renderer draws these. */
export const TOOLBAR = { y: 656, height: 64 };
export const TOOL_BUTTON = { w: 92, h: 48, gap: 4, x0: 8, y: 664 };
export const ACTION_BUTTONS = [
  { id: 'run', label: 'RUN', w: 96 },
  { id: 'reset', label: 'RESET', w: 88 },
  { id: 'gravity', label: 'GRAVITY', w: 88 },
  { id: 'clear', label: 'CLEAR', w: 98 },
];

export function toolButtonRect(index) {
  return {
    x: TOOL_BUTTON.x0 + index * (TOOL_BUTTON.w + TOOL_BUTTON.gap),
    y: TOOL_BUTTON.y,
    w: TOOL_BUTTON.w,
    h: TOOL_BUTTON.h,
  };
}

export function actionButtonRects() {
  const rects = [];
  let x = FIELD.width - 8;
  for (let i = ACTION_BUTTONS.length - 1; i >= 0; i -= 1) {
    x -= ACTION_BUTTONS[i].w;
    rects[i] = { x, y: TOOL_BUTTON.y, w: ACTION_BUTTONS[i].w, h: TOOL_BUTTON.h, id: ACTION_BUTTONS[i].id };
    x -= TOOL_BUTTON.gap;
  }
  return rects;
}

function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

export function createInput(canvas, handlers) {
  let actions = 0;
  let pointer = { x: 0, y: 0, down: false };
  let drag = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const tool = toolByKey(event.key);
    if (tool) { handlers.onTool(tool); event.preventDefault(); return; }
    if (event.code === 'Space') { actions |= ACTION_RUN; event.preventDefault(); }
    else if (event.code === 'KeyR') actions |= ACTION_RESET;
    else if (event.code === 'KeyG') actions |= ACTION_GRAVITY;
    else if (event.code === 'KeyC') actions |= ACTION_CLEAR;
    else if (event.code === 'KeyM') actions |= ACTION_MUTE;
  });
  window.addEventListener('blur', () => {
    pointer.down = false;
    drag = null;
  });

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const p = toLogical(event);
    pointer = { x: p.x, y: p.y, down: true };
    handlers.onPointerDown(p.x, p.y);
    for (let i = 0; i < TOOLS.length; i += 1) {
      if (inside(toolButtonRect(i), p.x, p.y)) { handlers.onTool(TOOLS[i].id); return; }
    }
    for (const rect of actionButtonRects()) {
      if (inside(rect, p.x, p.y)) {
        if (rect.id === 'run') actions |= ACTION_RUN;
        else if (rect.id === 'reset') actions |= ACTION_RESET;
        else if (rect.id === 'gravity') actions |= ACTION_GRAVITY;
        else if (rect.id === 'clear') actions |= ACTION_CLEAR;
        return;
      }
    }
    if (p.y < TOOLBAR.y) drag = { x: p.x, y: p.y };
    handlers.onDragStart(p.x, p.y);
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event);
    pointer = { x: p.x, y: p.y, down: pointer.down };
    if (drag) handlers.onDragMove(p.x, p.y);
    else handlers.onHover(p.x, p.y);
  });

  canvas.addEventListener('pointerup', (event) => {
    const p = toLogical(event);
    pointer = { x: p.x, y: p.y, down: false };
    if (drag) {
      handlers.onDragEnd(drag.x, drag.y, p.x, p.y);
      drag = null;
    }
  });

  return {
    pointer() { return pointer; },
    dragging() { return drag !== null; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
