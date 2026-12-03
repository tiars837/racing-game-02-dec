// Cinder Loop GP — shared tuning and track layout.
// Every number the game uses lives here so the other files stay readable.
'use strict';

const RC_CONFIG = {
  canvasWidth: 1280,
  canvasHeight: 720,
  laps: 3,
  roadHalfWidth: 46,
  carRadius: 15,
  // Physics (pixels, seconds).
  playerAccel: 400,
  playerBrake: 640,
  playerReverseAccel: 220,
  playerMaxSpeed: 470,
  offTrackMaxSpeed: 175,
  drag: 0.32,
  grassDrag: 1.9,
  gripRoad: 9.0,
  gripGrass: 4.2,
  gripDrift: 2.4,
  steerRate: 2.9,
  // A car's speed in px/s reads as km/h through this factor on the HUD.
  speedToKmh: 0.55,
};

// The circuit, clockwise, as control points for a closed Catmull-Rom loop.
// Top straight, fast right sweeper, hairpin, bottom chicane, left sweeper.
const RC_TRACK_POINTS = [
  [300, 132], [620, 96], [960, 132], [1130, 290],
  [1075, 505], [830, 592], [640, 540], [470, 592],
  [205, 505], [145, 290],
];

// The four cars: name, colour, body silhouette, skill. The player is first.
const RC_CARS = [
  { name: 'YOU', color: '#e33f2f', dark: '#8f1d12', nose: 'wedge', maxSpeed: 470, accel: 400, skill: 1.0 },
  { name: 'NOVA', color: '#19b8a6', dark: '#0b6e63', nose: 'round', maxSpeed: 458, accel: 388, skill: 0.97 },
  { name: 'EMBER', color: '#f2a007', dark: '#9c6404', nose: 'wedge', maxSpeed: 466, accel: 396, skill: 0.99 },
  { name: 'VIOLET', color: '#8a5cf6', dark: '#4d2a9e', nose: 'long', maxSpeed: 450, accel: 380, skill: 0.95 },
];
