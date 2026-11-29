// Drawing only: the world's state, the toolbar and the HUD in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Materials are drawn, not flat: wood gets grain and knots, steel gets rivets,
// ropes sag, wheels spin on their spokes, and the crate wears hazard stripes.
import { FIELD, FONT, PALETTE, PLATFORM } from './config.js';
import { TOOL_WOOD, TOOL_STEEL, TOOL_ROPE, TOOL_WINCH, TOOL_WHEEL, TOOL_MOTOR, TOOL_CRATE, TOOL_PIN, TOOL_DELETE, TOOLS } from './parts.js';
import { TYPE_BEAM, TYPE_CRATE, TYPE_ROPE, TYPE_STEEL, TYPE_WINCH } from './physics.js';
import { ACTION_BUTTONS, actionButtonRects, TOOLBAR, toolButtonRect } from './input.js';

export const SCREEN_RUN = 'run';
export const SCREEN_BUILD = 'build';

const CLOUDS = [
  { x: 150, y: 90, s: 1.1 }, { x: 520, y: 60, s: 0.8 }, { x: 900, y: 110, s: 1.3 },
  { x: 1150, y: 70, s: 0.9 }, { x: 700, y: 150, s: 0.7 },
];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawSky() {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1120, 92, 34, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,217,122,0.25)';
    context.beginPath();
    context.arc(1120, 92, 52, 0, Math.PI * 2);
    context.fill();
    // Clouds.
    context.fillStyle = PALETTE.cloud;
    for (const c of CLOUDS) {
      context.beginPath();
      context.ellipse(c.x, c.y, 52 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      context.ellipse(c.x + 34 * c.s, c.y + 6 * c.s, 36 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawGround() {
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, FIELD.groundY, FIELD.width, 8);
    // Dirt speckles.
    context.fillStyle = PALETTE.groundDark;
    for (let x = 20; x < FIELD.width; x += 47) {
      context.fillRect(x, FIELD.groundY + 22 + (x % 3) * 9, 18, 5);
      context.fillRect(x + 24, FIELD.groundY + 48 + (x % 5) * 4, 12, 4);
    }
    // Delivery platform: a green ledge with a glowing target zone.
    context.fillStyle = PALETTE.platform;
    context.fillRect(PLATFORM.x, PLATFORM.y, PLATFORM.w, PLATFORM.h);
    context.fillStyle = PALETTE.platformTop;
    context.fillRect(PLATFORM.x, PLATFORM.y, PLATFORM.w, 5);
    context.fillStyle = PALETTE.platformEdge;
    context.fillRect(PLATFORM.x, PLATFORM.y + PLATFORM.h, 10, FIELD.groundY - PLATFORM.y - PLATFORM.h);
    context.fillRect(PLATFORM.x + PLATFORM.w - 10, PLATFORM.y + PLATFORM.h, 10, FIELD.groundY - PLATFORM.y - PLATFORM.h);
    context.strokeStyle = 'rgba(242,201,76,0.9)';
    context.lineWidth = 3;
    context.setLineDash([10, 8]);
    context.strokeRect(PLATFORM.x + 6, PLATFORM.y - 62, PLATFORM.w - 12, 58);
    context.setLineDash([]);
    text('DROP ZONE', PLATFORM.x + PLATFORM.w / 2, PLATFORM.y - 70, 15, PALETTE.accent, 'center', 'bold');
  }

  function drawBeam(a, b, steel) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const nx = -dy / len;
    const ny = dx / len;
    const w = steel ? 7 : 9;
    context.beginPath();
    context.moveTo(a.x + nx * w, a.y + ny * w);
    context.lineTo(b.x + nx * w, b.y + ny * w);
    context.lineTo(b.x - nx * w, b.y - ny * w);
    context.lineTo(a.x - nx * w, a.y - ny * w);
    context.closePath();
    context.fillStyle = steel ? PALETTE.steel : PALETTE.wood;
    context.fill();
    // Grain / edge line down the middle.
    context.strokeStyle = steel ? PALETTE.steelLight : PALETTE.woodLight;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.stroke();
    // Rivets on steel, knots on wood.
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    context.fillStyle = steel ? PALETTE.steelDark : PALETTE.woodDark;
    context.beginPath();
    context.arc(a.x + dx * 0.25, a.y + dy * 0.25, steel ? 2.5 : 3.5, 0, Math.PI * 2);
    context.arc(midX, midY, steel ? 2.5 : 3.5, 0, Math.PI * 2);
    context.arc(a.x + dx * 0.75, a.y + dy * 0.75, steel ? 2.5 : 3.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawRope(a, b, winch, rest) {
    // A slack rope sags below the straight line; a taut one hangs nearly straight.
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const slack = Math.max(0, rest - dist);
    const sag = 4 + slack * 0.4;
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 + sag;
    context.strokeStyle = winch ? '#e08a3c' : PALETTE.rope;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.quadraticCurveTo(mx, my, b.x, b.y);
    context.stroke();
    context.strokeStyle = PALETTE.ropeDark;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.quadraticCurveTo(mx, my, b.x, b.y);
    context.stroke();
  }

  function drawCrate(corners) {
    if (corners.length !== 4) return;
    const [tl, tr, br, bl] = corners;
    context.beginPath();
    context.moveTo(tl.x, tl.y);
    context.lineTo(tr.x, tr.y);
    context.lineTo(br.x, br.y);
    context.lineTo(bl.x, bl.y);
    context.closePath();
    context.fillStyle = PALETTE.crate;
    context.fill();
    context.strokeStyle = PALETTE.crateDark;
    context.lineWidth = 3;
    context.stroke();
    // Hazard stripe across the middle.
    context.save();
    context.beginPath();
    context.moveTo(tl.x, tl.y);
    context.lineTo(tr.x, tr.y);
    context.lineTo(br.x, br.y);
    context.lineTo(bl.x, bl.y);
    context.closePath();
    context.clip();
    context.strokeStyle = PALETTE.crateStripe;
    context.lineWidth = 8;
    const cx = (tl.x + br.x) / 2;
    const cy = (tl.y + br.y) / 2;
    context.beginPath();
    context.moveTo(cx - 60, cy + 60);
    context.lineTo(cx + 60, cy - 60);
    context.stroke();
    context.restore();
  }

  function drawWheel(p) {
    context.fillStyle = PALETTE.wheel;
    context.beginPath();
    context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#11141b';
    context.lineWidth = 3;
    context.stroke();
    // Spokes, turning with the wheel.
    context.strokeStyle = PALETTE.wheelHub;
    context.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const a = (p.angle || 0) + (i * Math.PI) / 3;
      context.beginPath();
      context.moveTo(p.x - Math.cos(a) * (p.r - 5), p.y - Math.sin(a) * (p.r - 5));
      context.lineTo(p.x + Math.cos(a) * (p.r - 5), p.y + Math.sin(a) * (p.r - 5));
      context.stroke();
    }
    context.fillStyle = PALETTE.wheelHub;
    context.beginPath();
    context.arc(p.x, p.y, 6, 0, Math.PI * 2);
    context.fill();
    if (p.motor) {
      context.fillStyle = PALETTE.motor;
      context.beginPath();
      context.arc(p.x, p.y - p.r - 8, 7, 0, Math.PI * 2);
      context.fill();
      text('M', p.x, p.y - p.r - 4, 11, '#ffffff', 'center', 'bold');
    }
  }

  function drawWorld(world, preview) {
    const physics = world.physics;
    // Ropes first (behind beams), then beams, then crates and wheels on top.
    for (const c of physics.constraints) {
      if (c.type === TYPE_ROPE || c.type === TYPE_WINCH) drawRope(c.a, c.b, c.type === TYPE_WINCH, c.rest);
    }
    for (const c of physics.constraints) {
      if (c.type === TYPE_BEAM) drawBeam(c.a, c.b, false);
      else if (c.type === TYPE_STEEL) drawBeam(c.a, c.b, true);
    }
    // Crates, grouped by part id.
    const crates = new Map();
    for (const p of physics.particles) {
      if (world.partKind(p.partId) === 'crate' && p.kind !== 'lug') {
        if (!crates.has(p.partId)) crates.set(p.partId, []);
        crates.get(p.partId).push(p);
      }
    }
    for (const corners of crates.values()) {
      // Order the corners: top-left, top-right, bottom-right, bottom-left.
      const cx = corners.reduce((s, p) => s + p.x, 0) / 4;
      const cy = corners.reduce((s, p) => s + p.y, 0) / 4;
      const ordered = corners.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
      // Sorted by angle: top-left, top-right, bottom-right, bottom-left.
      drawCrate(ordered);
    }
    for (const p of physics.particles) {
      if (p.kind === 'wheel') drawWheel(p);
    }
    // Joints and pins.
    for (const p of physics.particles) {
      if (p.kind === 'wheel') continue;
      if (world.partKind(p.partId) === 'crate') continue;
      context.fillStyle = p.fixed ? PALETTE.pin : '#dfe6ef';
      context.beginPath();
      context.arc(p.x, p.y, p.fixed ? 7 : 4, 0, Math.PI * 2);
      context.fill();
      if (p.fixed) {
        context.strokeStyle = '#7a5b12';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p.x, p.y, 7, 0, Math.PI * 2);
        context.stroke();
      }
    }
    if (preview) drawPreview(preview);
  }

  function drawPreview(preview) {
    const { from, to, valid, tool } = preview;
    context.save();
    context.strokeStyle = valid ? PALETTE.ghost : PALETTE.ghostBad;
    context.fillStyle = valid ? PALETTE.ghost : PALETTE.ghostBad;
    context.lineWidth = 3;
    context.setLineDash([8, 6]);
    if (tool === TOOL_WHEEL) {
      context.beginPath();
      context.arc(to.x, to.y, 26, 0, Math.PI * 2);
      context.stroke();
    } else if (tool === TOOL_CRATE) {
      context.strokeRect(to.x - 28, to.y - 28, 56, 56);
    } else if (from) {
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.lineTo(to.x, to.y);
      context.stroke();
      context.beginPath();
      context.arc(from.x, from.y, 6, 0, Math.PI * 2);
      context.arc(to.x, to.y, 6, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawEffects(effects) {
    for (const s of effects.sparks) {
      context.globalAlpha = Math.max(0, 1 - s.age / s.life);
      context.fillStyle = s.color;
      context.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
    context.globalAlpha = 1;
  }

  function drawToolIcon(toolId, x, y, w, h) {
    const cx = x + w / 2;
    const cy = y + h / 2 - 6;
    context.save();
    context.lineWidth = 4;
    context.lineCap = 'round';
    if (toolId === TOOL_WOOD || toolId === TOOL_STEEL) {
      context.strokeStyle = toolId === TOOL_STEEL ? PALETTE.steelLight : PALETTE.woodLight;
      context.beginPath();
      context.moveTo(cx - 26, cy + 12);
      context.lineTo(cx + 26, cy - 12);
      context.stroke();
      context.fillStyle = toolId === TOOL_STEEL ? PALETTE.steelLight : PALETTE.woodLight;
      context.beginPath();
      context.arc(cx - 26, cy + 12, 4, 0, Math.PI * 2);
      context.arc(cx + 26, cy - 12, 4, 0, Math.PI * 2);
      context.fill();
    } else if (toolId === TOOL_ROPE || toolId === TOOL_WINCH) {
      context.strokeStyle = toolId === TOOL_WINCH ? '#e08a3c' : PALETTE.rope;
      context.beginPath();
      context.moveTo(cx - 26, cy - 10);
      context.quadraticCurveTo(cx, cy + 18, cx + 26, cy - 10);
      context.stroke();
      if (toolId === TOOL_WINCH) {
        context.fillStyle = '#e08a3c';
        context.beginPath();
        context.arc(cx, cy + 12, 4, 0, Math.PI * 2);
        context.fill();
      }
    } else if (toolId === TOOL_WHEEL) {
      context.strokeStyle = PALETTE.wheelHub;
      context.beginPath();
      context.arc(cx, cy, 14, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(cx - 14, cy);
      context.lineTo(cx + 14, cy);
      context.moveTo(cx, cy - 14);
      context.lineTo(cx, cy + 14);
      context.stroke();
    } else if (toolId === TOOL_MOTOR) {
      context.fillStyle = PALETTE.motor;
      context.beginPath();
      context.arc(cx, cy, 12, 0, Math.PI * 2);
      context.fill();
      text('M', cx, cy + 4, 14, '#ffffff', 'center', 'bold');
    } else if (toolId === TOOL_CRATE) {
      context.strokeStyle = PALETTE.crateStripe;
      context.strokeRect(cx - 13, cy - 13, 26, 26);
      context.beginPath();
      context.moveTo(cx - 13, cy + 13);
      context.lineTo(cx + 13, cy - 13);
      context.stroke();
    } else if (toolId === TOOL_PIN) {
      context.fillStyle = PALETTE.pin;
      context.beginPath();
      context.arc(cx, cy, 7, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#7a5b12';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(cx, cy, 11, 0, Math.PI * 2);
      context.stroke();
    } else if (toolId === TOOL_DELETE) {
      context.strokeStyle = PALETTE.danger;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(cx - 11, cy - 11);
      context.lineTo(cx + 11, cy + 11);
      context.moveTo(cx + 11, cy - 11);
      context.lineTo(cx - 11, cy + 11);
      context.stroke();
    }
    context.restore();
  }

  function drawToolbar(selectedTool, running, gravityOn) {
    context.fillStyle = PALETTE.toolbar;
    context.fillRect(0, TOOLBAR.y, FIELD.width, TOOLBAR.height);
    context.fillStyle = PALETTE.toolbarEdge;
    context.fillRect(0, TOOLBAR.y, FIELD.width, 2);
    TOOLS.forEach((tool, i) => {
      const r = toolButtonRect(i);
      const active = tool.id === selectedTool;
      context.fillStyle = active ? PALETTE.buttonActive : PALETTE.button;
      context.fillRect(r.x, r.y, r.w, r.h);
      context.strokeStyle = active ? PALETTE.accent : PALETTE.toolbarEdge;
      context.lineWidth = active ? 2 : 1;
      context.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      drawToolIcon(tool.id, r.x, r.y, r.w, r.h);
      text(tool.label, r.x + r.w / 2, r.y + r.h - 6, 11, active ? '#ffffff' : PALETTE.muted, 'center');
      text(tool.key, r.x + r.w - 6, r.y + 13, 10, PALETTE.muted, 'right');
    });
    const rects = actionButtonRects();
    rects.forEach((r, i) => {
      const label = r.id === 'run' ? (running ? 'PAUSE' : 'RUN') : ACTION_BUTTONS[i].label;
      const active = (r.id === 'run' && running) || (r.id === 'gravity' && gravityOn);
      context.fillStyle = active ? PALETTE.buttonActive : PALETTE.button;
      context.fillRect(r.x, r.y, r.w, r.h);
      context.strokeStyle = active ? PALETTE.accent : PALETTE.toolbarEdge;
      context.lineWidth = active ? 2 : 1;
      context.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      text(label, r.x + r.w / 2, r.y + r.h / 2 + 5, 13, active ? '#ffffff' : PALETTE.text, 'center', 'bold');
    });
  }

  function drawHud(world, screen, best, hint) {
    const s = world.state;
    text('Cantilever Crane Yard', 16, 30, 22, PALETTE.text, 'left', 'bold');
    text(`SCORE ${s.score}`, 16, 58, 16, PALETTE.accent, 'left', 'bold');
    text(`BEST ${best}`, 130, 58, 16, PALETTE.muted, 'left');
    text(`PARTS ${s.parts}`, 240, 58, 16, PALETTE.muted, 'left');
    const goal = s.delivered
      ? `DELIVERED! +${1000} — build another rig or press R`
      : 'GOAL: lift the crate onto the green DROP ZONE';
    text(goal, FIELD.width / 2, 30, 16, s.delivered ? PALETTE.good : PALETTE.text, 'center', 'bold');
    const mode = screen === SCREEN_RUN ? 'RUNNING — Space to build' : 'BUILDING — Space to run it';
    text(mode, FIELD.width / 2, 58, 14, PALETTE.muted, 'center');
    if (hint) text(hint, FIELD.width / 2, 640 - 24, 15, '#ffffff', 'center');
    if (s.delivered) {
      context.fillStyle = 'rgba(16,24,16,0.82)';
      context.fillRect(FIELD.width / 2 - 260, 220, 520, 110);
      context.strokeStyle = PALETTE.good;
      context.lineWidth = 3;
      context.strokeRect(FIELD.width / 2 - 260, 220, 520, 110);
      text('CRATE DELIVERED!', FIELD.width / 2, 268, 34, PALETTE.good, 'center', 'bold');
      text(`Score ${s.score}  •  Best ${best}  •  Press R for a fresh yard`, FIELD.width / 2, 306, 16, PALETTE.text, 'center');
    }
  }

  /** Paint one frame: the yard, the toolbar and the HUD. */
  function draw(world, effects, screen, best, selectedTool, preview, hint) {
    const off = effects.offset();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x + off.x * view.scale, view.y + off.y * view.scale);
    drawSky();
    drawGround();
    drawWorld(world, preview);
    drawEffects(effects);
    drawHud(world, screen, best, hint);
    drawToolbar(selectedTool, screen === SCREEN_RUN, world.physics.isGravityOn());
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
