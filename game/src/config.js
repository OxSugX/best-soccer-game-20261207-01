// Lapangan Senja — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle and the two goals (goals sit on the left and right edges). */
export const PITCH = { x: 96, y: 108, width: 1088, height: 504 };
export const GOAL = { halfHeight: 62, depth: 26, postRadius: 5 };

/** Match length: two halves of 60 seconds, then golden-goal extra time, then penalties. */
export const MATCH = { halfSeconds: 60, extraTimeSeconds: 60, penaltiesRounds: 5 };

export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 305,
  accel: 1500,
  staminaMax: 100,
  sprintDrain: 24,
  staminaRegen: 16,
  tiredSpeed: 0.62,
  tiredShot: 0.72,
  kickPower: 640,
  passPower: 470,
  tackleRadius: 30,
};

export const BALL = {
  radius: 8,
  friction: 0.92,
  stopSpeed: 8,
  maxSpeed: 980,
  shotRise: 46,
  curlRate: 340,
};

export const TEAMS = {
  home: { key: 'home', name: 'Senja FC', short: 'SEN', kit: '#ff7a1a', trim: '#ffd166', socks: '#fff3e0' },
  away: { key: 'away', name: 'Bulan FC', short: 'BUL', kit: '#14b8a6', trim: '#99f6e4', socks: '#ecfeff' },
};

/** Home attacks right in the first half; the sides swap at half-time. */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.28 },
  { role: 'DF', x: 0.24, y: 0.72 },
  { role: 'FW', x: 0.44, y: 0.32 },
  { role: 'FW', x: 0.44, y: 0.68 },
];

export const PALETTE = {
  backdrop: '#1a1030',
  stands: '#241640',
  standSeatA: '#3b2a63',
  standSeatB: '#2c1d4e',
  pitchA: '#2f9e44',
  pitchB: '#2b9340',
  pitchLine: '#e8f5e9',
  goalNet: '#f8fafc',
  ball: '#f8fafc',
  panel: '#171233',
  panelEdge: '#4c3a78',
  text: '#f5f1ff',
  muted: '#b7aed6',
  gold: '#ffd166',
  banner: '#ffcf3d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'lapangan-senja-best';
