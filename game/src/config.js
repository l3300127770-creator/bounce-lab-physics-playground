// Bounce Lab tuning, all in one place: the playfield, the physics step and the
// candy-lab palette. The field is a fixed 1280x720 logical area; the renderer
// scales it to the window, so nothing here depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 676, wallX: 10 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Each step is split into this many substeps: stacks settle instead of jittering apart. */
export const SUBSTEPS = 2;

/** Solver passes over the joints and contacts inside one substep. */
export const SOLVER_PASSES = 10;

/** Bodies allowed in the lab at once; the oldest loose body is recycled past this. */
export const MAX_BODIES = 240;

/** Gravity strength in px/s^2, pointed by the gravity control (down by default). */
export const GRAVITY = 1500;

export const PALETTE = {
  backdrop: '#f7f3e8',
  paper: '#fffdf4',
  gridDot: 'rgba(90, 110, 150, 0.16)',
  bench: '#8a5a33',
  benchTop: '#b07a45',
  benchStripe: '#96683c',
  ink: '#2c3550',
  muted: '#7c8698',
  panel: '#ffffff',
  accent: '#ff7847',
  accentDark: '#e85d2f',
  good: '#37b24d',
};

/** Candy colours for spawned shapes: [fill, shade] pairs, picked in turn. */
export const CANDY = [
  ['#ff6b6b', '#d64545'],
  ['#ffa94d', '#e8830c'],
  ['#ffd43b', '#e0a800'],
  ['#69db7c', '#37b24d'],
  ['#38d9a9', '#0ca678'],
  ['#4dabf7', '#1971c2'],
  ['#9775fa', '#7048e8'],
  ['#f783ac', '#d6336c'],
];

export const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
