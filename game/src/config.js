// Senja Grand Prix — every tunable number and the Pantai Senja Circuit itself.
// One file, one job: if you want a different track or different cars, edit here.

export const WORLD = { width: 2600, height: 1800 };

// Track centreline control points (world pixels, clockwise). The loop has a long
// start straight, a fast right-hander, a top sweeper, a tight hairpin, then S-curves
// back to the line. The start/finish sits on the bottom straight at index 0.
export const TRACK_POINTS = [
  [450, 1480],
  [1200, 1500],
  [1900, 1490],
  [2280, 1360],
  [2400, 1050],
  [2320, 760],
  [2050, 560],
  [1680, 430],
  [1350, 470],
  [1180, 650],
  [1250, 900],
  [1050, 1080],
  [760, 1150],
  [520, 1300],
];

export const TRACK = {
  halfWidth: 58,
  samples: 720,
  laps: 3,
};

// Car specs. The player car and the four rivals share the physics; rivals differ
// in top speed, cornering nerve and the racing line they hold.
export const PLAYER_SPEC = {
  name: 'Kancil GT',
  number: 7,
  color: '#ff8c1a',
  dark: '#c25e00',
  accel: 430,
  brake: 720,
  reverseAccel: 260,
  maxSpeed: 540,
  maxReverse: 140,
  grip: 3.4,
  driftGrip: 1.5,
  turnRate: 3.1,
};

export const RIVAL_SPECS = [
  { name: 'Komodo', number: 12, color: '#19b8a6', dark: '#0d7a6e', accel: 415, brake: 700, reverseAccel: 240, maxSpeed: 528, maxReverse: 130, grip: 3.3, driftGrip: 1.5, turnRate: 3.0, skill: 0.97, line: -22 },
  { name: 'Garuda', number: 23, color: '#8b5cf6', dark: '#5b21b6', accel: 425, brake: 710, reverseAccel: 250, maxSpeed: 536, maxReverse: 135, grip: 3.35, driftGrip: 1.5, turnRate: 3.05, skill: 1.0, line: 18 },
  { name: 'Elang', number: 31, color: '#e5484d', dark: '#a11d21', accel: 405, brake: 690, reverseAccel: 230, maxSpeed: 520, maxReverse: 125, grip: 3.25, driftGrip: 1.45, turnRate: 2.95, skill: 0.94, line: -8 },
  { name: 'Banteng', number: 44, color: '#84cc16', dark: '#4d7c0f', accel: 435, brake: 715, reverseAccel: 255, maxSpeed: 532, maxReverse: 135, grip: 3.3, driftGrip: 1.5, turnRate: 3.0, skill: 0.99, line: 30 },
];

// Race rules and feel.
export const RACE = {
  countdownSeconds: 3,
  nitroCharges: 3,
  nitroBoost: 190,
  nitroSeconds: 1.6,
  offTrackMaxSpeed: 240,
  offTrackGrip: 1.6,
  wallBounce: 0.55,
};

// km/h shown for a world speed in px/s.
export const KMH_PER_PXS = 0.42;
