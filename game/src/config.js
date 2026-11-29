// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Verlet gravity, in pixels per second squared. */
export const GRAVITY = 1400;

/** How many constraint relaxations each step runs; more is stiffer, fewer is faster. */
export const ITERATIONS = 64;

/** Grid step, in pixels, that free beam ends snap to while placing. */
export const SNAP_GRID = 20;
/** How close a pointer must be to an existing joint to snap onto it. */
export const SNAP_JOINT = 32;
/** Longest beam a player may place in one drag. */
export const BEAM_MAX = 280;
/** Shortest beam a player may place in one drag. */
export const BEAM_MIN = 30;

/** Breaking: a constraint snaps when its stretch passes this fraction of its rest length. */
export const BREAK = { wood: 0.14, steel: 0.30, rope: 0.35, crate: 0.30 };

export const CRATE_SIZE = 56;
export const WHEEL_RADIUS = 26;
export const WHEEL_MASS = 4;
export const CRATE_CORNER_MASS = 2;
export const BEAM_MASS = 1;
export const STEEL_MASS = 2;

/** Winch rope shortens this fast while the game runs, in pixels per second. */
export const WINCH_RATE = 20;
/** Shortest a winch rope ever gets. */
export const WINCH_MIN = 70;

/** The delivery platform: the crate must rest on its top face, inside its x range. */
export const PLATFORM = { x: 1020, y: 540, w: 240, h: 20 };
export const DELIVERY_POINTS = 1000;
/** Points per 10 px of the crate's best height above the ground. */
export const HEIGHT_POINTS = 1;
/** Bonus when the crate is delivered with the rig still standing. */
export const INTACT_BONUS = 250;

export const PALETTE = {
  backdrop: '#10131a',
  skyTop: '#2b3a55',
  skyBottom: '#8fa8c8',
  sun: '#ffd97a',
  cloud: 'rgba(255,255,255,0.55)',
  ground: '#5d4a33',
  groundTop: '#7a6244',
  groundDark: '#463729',
  platform: '#3f6d4e',
  platformTop: '#57a06b',
  platformEdge: '#2c4f38',
  wood: '#b07a3f',
  woodDark: '#8a5c2c',
  woodLight: '#d09a58',
  steel: '#7d8aa0',
  steelDark: '#55627a',
  steelLight: '#aab6c8',
  rope: '#d8c49a',
  ropeDark: '#a89468',
  crate: '#c96f2e',
  crateDark: '#9c5220',
  crateStripe: '#f2c94c',
  wheel: '#2e3440',
  wheelHub: '#c8ccd4',
  motor: '#e5534b',
  pin: '#f2c94c',
  ghost: 'rgba(255,255,255,0.55)',
  ghostBad: 'rgba(229,83,75,0.6)',
  toolbar: '#1c212c',
  toolbarEdge: '#2e3547',
  button: '#2a3040',
  buttonHover: '#39415a',
  buttonActive: '#4a6b8a',
  text: '#eef1f5',
  muted: '#9aa3b5',
  accent: '#f2c94c',
  danger: '#e5534b',
  good: '#57c785',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'cantilever-crane-yard.best';
