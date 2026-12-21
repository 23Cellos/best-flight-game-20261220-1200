// Every tuning number and colour for Aurora Rescue: Night Mail in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule depends on the screen size. The world itself is wider
// than the screen (WORLD.width) and the camera follows the helicopter.

export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The full valley the helicopter can fly, left depot to farthest cabin. */
export const WORLD = { width: 5200 };

/** The simulation's fixed step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

export const LIVES = 3;
export const MISSION_TIME = 180;

/** Helicopter body size (collision uses radius around its centre). */
export const HELI = { width: 88, height: 34, radius: 24 };

export const PHYSICS = {
  gravity: 355,
  thrustUp: 718,
  thrustDown: 300,
  tiltAccel: 650,
  maxVx: 435,
  maxVyUp: 350,
  maxVyDown: 435,
  dragHeld: 0.55,
  dragFree: 1.15,
  crateGravity: 520,
};

export const FUEL = {
  capacity: 100,
  baseDrain: 0.5,
  thrustDrain: 1.25,
  tiltDrain: 0.35,
  refuelRate: 34,
  lowWarning: 25,
};

export const SCORE = {
  perfect: 400,
  great: 250,
  good: 120,
  cabinBonus: 300,
  beacon: 150,
  pickup: 25,
  stockedBonus: 50,
  perfectRadius: 32,
  greatRadius: 68,
  goodRadius: 108,
  comboWindow: 14,
  comboMax: 5,
  rescueTimeBonus: 8,
  beaconTimeBonus: 3,
};

export const PALETTE = {
  backdrop: '#040914',
  skyTop: '#04102a',
  skyMid: '#0a2140',
  skyHorizon: '#1b4a5e',
  auroraGreen: '#4dff9d',
  auroraTeal: '#35e0d0',
  auroraViolet: '#9a6bff',
  moon: '#e8f1ff',
  farMountain: '#3d5a80',
  midMountain: '#2c4767',
  snowLight: '#eef6ff',
  snowMid: '#b9d2e8',
  snowShadow: '#7fa3c4',
  pineDark: '#123b36',
  pineMid: '#1c574c',
  rock: '#5a6d84',
  rockLight: '#8198b2',
  cabinWall: '#6b4630',
  cabinRoof: '#3a2c26',
  windowWarm: '#ffc65c',
  depot: '#d8e2ec',
  heliBody: '#ff6b35',
  heliCream: '#fff3e0',
  glass: '#8fe8ff',
  rope: '#20242c',
  crateWood: '#c98a3d',
  crateDark: '#8a5a24',
  fuelBar: '#ffd23f',
  fuelLow: '#ff4d4d',
  text: '#f2f7ff',
  muted: '#9fb8d8',
  panel: 'rgba(6, 18, 38, 0.88)',
  accent: '#53ffb0',
  gold: '#ffd23f',
  danger: '#ff5a5a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "Cascadia Mono", Consolas, monospace';

/** Clamp v into [lo, hi]. */
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'aurora-rescue-night-mail.best';
