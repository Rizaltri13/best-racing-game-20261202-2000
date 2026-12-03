// Every tuning number and colour in one place. The screen is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const LAPS = 3;

/** How far a car travels, in pixels, per unit of the track's sampled centreline. */
export const TRACK = {
  halfWidth: 58,
  kerbWidth: 12,
  /** Pixels per second at full throttle on tarmac. */
  topSpeed: 430,
  /** Pixels per second squared while accelerating. */
  accel: 320,
  /** Braking deceleration, pixels per second squared. */
  brake: 620,
  /** Rolling drag, per second, on tarmac. */
  drag: 0.55,
  /** Extra drag multiplier while off the tarmac. */
  offTrackDrag: 2.6,
  /** Steering rate, radians per second, at full lock and low speed. */
  steerRate: 2.6,
  /** How much grip falls away as speed rises (drift starts above this). */
  gripFalloff: 0.55,
};

/** The four cars on the grid: the player first, then the rivals. */
export const CARS = [
  { name: 'Kamu', colour: '#ff7a1a', dark: '#c24e00', accent: '#ffd23e', ai: false },
  { name: 'Rani', colour: '#19b8a6', dark: '#0a6e63', accent: '#d8fff8', ai: true },
  { name: 'Bimo', colour: '#8b5cf6', dark: '#4c1d95', accent: '#e6dcff', ai: true },
  { name: 'Sinta', colour: '#a3e635', dark: '#4d7c0f', accent: '#f7fee7', ai: true },
];

export const PALETTE = {
  skyTop: '#2b1055',
  skyMid: '#7597de',
  skyLow: '#ff9a5a',
  sunCore: '#ffd23e',
  sunGlow: '#ff7a1a',
  water: '#1d4e6b',
  waterLine: '#2f7ea6',
  land: '#3d5a3a',
  landDark: '#2f4a2d',
  sand: '#c9a86a',
  asphalt: '#3a3f4a',
  asphaltEdge: '#2b2f38',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2ede4',
  centreLine: '#e8d44d',
  startWhite: '#f8f8f8',
  tyre: '#1c1e24',
  containerA: '#c25e3a',
  containerB: '#3a7ca5',
  containerC: '#7a9a3a',
  panel: 'rgba(12, 16, 28, 0.78)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f4f1e8',
  muted: '#b8b2a4',
  gold: '#ffd23e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'senja-sprint.best-ms';
