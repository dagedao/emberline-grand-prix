// Emberline Grand Prix — configuration: the circuit, the cars, the tuning.
// One closed circuit ("Emberline Circuit") and three cars that play differently:
// a balanced all-rounder, a top-speed specialist that is loose in corners, and a
// grippy car that corners flat but tops out early. All values are in pixels and
// seconds; the world is 2600 x 1700 and the camera follows the player's car.

export const WORLD = { width: 2600, height: 1700 };

// Control points of the circuit's centreline, in race order. The shape is the
// race: a long start straight, a fast right sweeper, a tight hairpin at the far
// end, a pair of S-curves back through the infield, and a kink onto the straight.
export const TRACK_POINTS = [
  [340, 1420], // start/finish straight (sample 0 sits here)
  [900, 1460],
  [1480, 1400],
  [1980, 1280],
  [2300, 1020], // fast right sweeper
  [2340, 660],
  [2080, 420],
  [1680, 330],
  [1300, 330], // hairpin approach
  [1060, 480], // hairpin apex
  [1020, 780],
  [1180, 1020], // S-curves
  [900, 1140],
  [520, 1120],
  [330, 1260],
];

export const TRACK = {
  width: 124, // asphalt width, pixels
  curb: 14, // red/white curb strip on each edge
  laps: 3,
  samples: 720, // centreline samples around the loop
};

// The three cars the player can pick on the title screen. AI drivers use the
// same three bodies, so every car on the grid is one of these silhouettes.
export const CARS = {
  comet: {
    id: 'comet',
    name: 'Comet',
    blurb: 'Balanced — quick everywhere.',
    topSpeed: 470,
    accel: 330,
    brake: 620,
    grip: 1.0,
    color: '#2dd4bf',
    dark: '#0f766e',
  },
  falcon: {
    id: 'falcon',
    name: 'Falcon',
    blurb: 'Top speed — slides in corners.',
    topSpeed: 530,
    accel: 265,
    brake: 560,
    grip: 0.86,
    color: '#f43f5e',
    dark: '#9f1239',
  },
  badger: {
    id: 'badger',
    name: 'Badger',
    blurb: 'Grip — corners flat and early.',
    topSpeed: 435,
    accel: 305,
    brake: 680,
    grip: 1.2,
    color: '#f59e0b',
    dark: '#92400e',
  },
};

// The AI field: name, car, and a small skill spread so the race stays close.
export const RIVALS = [
  { name: 'Vex', car: 'falcon', color: '#8b5cf6', skill: 0.97 },
  { name: 'Mira', car: 'comet', color: '#22c55e', skill: 0.94 },
  { name: 'Juno', car: 'badger', color: '#3b82f6', skill: 0.91 },
];

export const PLAYER_NAME = 'You';

// Physics tuning shared by every car.
export const PHYSICS = {
  steerRate: 2.6, // radians per second at full lock, scaled by speed and grip
  steerAtSpeed: 0.55, // steering authority fades toward this at top speed
  offTrackDrag: 260, // extra deceleration on grass, px/s^2
  wallBounce: 0.45, // speed kept after a wall scrape
  driftThreshold: 0.62, // steering * speed fraction that starts a slide
  driftGrip: 0.35, // grip while sliding
  reverseSpeed: 140,
  carRadius: 15, // collision circle
};

// Countdown lights before the green flag, seconds per light.
export const START_LIGHTS = { count: 3, hold: 0.8 };

// Colours for the world dressing: grass, run-off, stands, trees.
export const PALETTE = {
  grass: '#3f7a3a',
  grassDark: '#356b32',
  asphalt: '#3a3f46',
  asphaltEdge: '#2b2f36',
  curbRed: '#d43d2a',
  curbWhite: '#f2ede4',
  startLine: '#f5f2ea',
  sand: '#c9a86a',
  water: '#3d7ea6',
};
