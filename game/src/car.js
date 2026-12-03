// A race car: arcade physics with a velocity vector (so slides and drifts
// feel real), an AI driver that follows the racing line, and its drawing.
'use strict';

/** Create a car on the grid. def comes from RC_CARS, startIndex is its grid slot. */
function rcMakeCar(def, track, startIndex, gridOffset) {
  const idx = (startIndex + track.count) % track.count;
  const p = track.points[idx];
  const a = track.angle[idx];
  const nx = Math.cos(a + Math.PI / 2);
  const ny = Math.sin(a + Math.PI / 2);
  return {
    def,
    x: p[0] + nx * gridOffset,
    y: p[1] + ny * gridOffset,
    heading: a,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: false,
    index: idx,
    lap: 0,
    progress: 0,
    passedHalf: false,
    finished: false,
    finishTime: 0,
    bestLap: 0,
    lapStart: 0,
    offTrack: false,
    drifting: false,
    color: def.color,
    dark: def.dark,
    nose: def.nose,
  };
}

/** One physics step for a car. dt is seconds; track decides grip and walls. */
function rcStepCar(car, dt, track, controls) {
  const half = RC_CONFIG.roadHalfWidth;
  const near = rcNearestOnTrack(track, car.x, car.y, car.index);
  car.index = near.index;
  car.offTrack = near.dist > half + 4;

  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  let vF = car.vx * fx + car.vy * fy;
  let vL = car.vx * rx + car.vy * ry;

  const maxSpeed = car.offTrack ? RC_CONFIG.offTrackMaxSpeed : car.def.maxSpeed;
  if (controls.throttle > 0 && vF < maxSpeed) {
    vF += car.def.accel * controls.throttle * dt;
  }
  if (controls.brake) {
    if (vF > 5) vF -= RC_CONFIG.playerBrake * dt;
    else vF -= RC_CONFIG.playerReverseAccel * dt;
  }
  if (vF < -130) vF = -130;
  // Drag: stronger on grass, plus rolling drag everywhere.
  const drag = RC_CONFIG.drag + (car.offTrack ? RC_CONFIG.grassDrag : 0);
  vF -= vF * drag * dt;

  // Steering: full lock at low speed, less as speed rises.
  const speedFactor = Math.max(-1, Math.min(1, vF / 200));
  const highSpeedCut = 1 - Math.min(Math.abs(vF) / 520, 0.55);
  const turn = controls.steer * RC_CONFIG.steerRate * speedFactor * highSpeedCut;
  car.heading += turn * dt;

  // Lateral grip: the slide decays fast on road, slowly on grass or in a drift.
  car.drifting = Math.abs(controls.steer) > 0.65 && Math.abs(vF) > 250 && !car.offTrack;
  const grip = car.offTrack ? RC_CONFIG.gripGrass : (car.drifting ? RC_CONFIG.gripDrift : RC_CONFIG.gripRoad);
  vL *= Math.exp(-grip * dt);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * vF + nrx * vL;
  car.vy = nfy * vF + nry * vL;
  car.speed = vF;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Soft wall: never let a car leave the road by more than a car length.
  const after = rcNearestOnTrack(track, car.x, car.y, car.index);
  car.index = after.index;
  if (after.dist > half + 52) {
    const p = track.points[after.index];
    const d = after.dist || 1;
    car.x = p[0] + (car.x - p[0]) * ((half + 52) / d);
    car.y = p[1] + (car.y - p[1]) * ((half + 52) / d);
    car.vx *= 0.6;
    car.vy *= 0.6;
  }
}

/** Update lap counting from the car's centerline index. raceTime is seconds. */
function rcUpdateLap(car, track, raceTime) {
  const n = track.count;
  const prev = car._prevIndex === undefined ? car.index : car._prevIndex;
  const delta = rcIndexDelta(prev, car.index, n);
  car.progress += delta;
  car._prevIndex = car.index;
  if (car.index > n * 0.45 && car.index < n * 0.55) car.passedHalf = true;
  if (prev > n * 0.7 && car.index < n * 0.3 && car.passedHalf && !car.finished) {
    car.lap += 1;
    car.passedHalf = false;
    const lapTime = raceTime - car.lapStart;
    if (car.lap > 1 && (car.bestLap === 0 || lapTime < car.bestLap)) car.bestLap = lapTime;
    car.lapStart = raceTime;
    if (car.lap >= RC_CONFIG.laps) {
      car.finished = true;
      car.finishTime = raceTime;
    }
  }
}

/** The AI driver: steer at a look-ahead point, brake for corners, rubber-band. */
function rcDriveAI(car, track, rng, playerProgress) {
  const look = 16 + Math.floor(Math.abs(car.speed) * 0.045);
  const targetIdx = (car.index + look) % track.count;
  const tp = track.points[targetIdx];
  const want = Math.atan2(tp[1] - car.y, tp[0] - car.x);
  let diff = want - car.heading;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4 + (rng.next() - 0.5) * 0.06));

  // Target speed from the bend ahead: tighter bend, slower entry.
  const ahead = track.curve[(car.index + 26) % track.count]
    + track.curve[(car.index + 44) % track.count] * 0.7;
  let targetSpeed = car.def.maxSpeed - ahead * 950;
  // Rubber-band: keep the field close for a whole race.
  const gap = playerProgress - car.progress;
  if (gap > 300) targetSpeed *= 1.05;
  else if (gap < -300) targetSpeed *= 0.96;
  targetSpeed = Math.max(175, Math.min(car.def.maxSpeed, targetSpeed));

  return {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 55,
    steer,
  };
}

/** Push two overlapping cars apart and trade a little speed. */
function rcCollideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = RC_CONFIG.carRadius * 2 - 2;
  if (d === 0 || d >= min) return false;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const av = a.vx * nx + a.vy * ny;
  const bv = b.vx * nx + b.vy * ny;
  const swap = (av - bv) * 0.35;
  a.vx -= nx * swap;
  a.vy -= ny * swap;
  b.vx += nx * swap;
  b.vy += ny * swap;
  return true;
}

/** Draw one car: a top-down body whose nose shape tells it apart. */
function rcDrawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  const L = 34;
  const W = 17;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 3, L / 2 + 1, W / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: nose shape differs per car so silhouettes stay apart.
  ctx.fillStyle = car.color;
  ctx.strokeStyle = car.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (car.nose === 'wedge') {
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(L / 2 - 10, -W / 2);
    ctx.lineTo(-L / 2 + 6, -W / 2);
    ctx.lineTo(-L / 2, 0);
    ctx.lineTo(-L / 2 + 6, W / 2);
    ctx.lineTo(L / 2 - 10, W / 2);
  } else if (car.nose === 'long') {
    ctx.moveTo(L / 2 + 4, 0);
    ctx.lineTo(L / 2 - 6, -W / 2 + 2);
    ctx.lineTo(-L / 2 + 8, -W / 2 + 2);
    ctx.lineTo(-L / 2, 0);
    ctx.lineTo(-L / 2 + 8, W / 2 - 2);
    ctx.lineTo(L / 2 - 6, W / 2 - 2);
  } else {
    ctx.moveTo(L / 2 - 2, 0);
    ctx.quadraticCurveTo(L / 2, -W / 2, L / 2 - 12, -W / 2);
    ctx.lineTo(-L / 2 + 6, -W / 2);
    ctx.lineTo(-L / 2, 0);
    ctx.lineTo(-L / 2 + 6, W / 2);
    ctx.lineTo(L / 2 - 12, W / 2);
    ctx.quadraticCurveTo(L / 2, W / 2, L / 2 - 2, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cabin, rear wing and headlights.
  ctx.fillStyle = 'rgba(20,24,32,0.85)';
  ctx.fillRect(-4, -W / 2 + 4, 12, W - 8);
  ctx.fillStyle = car.dark;
  ctx.fillRect(-L / 2 - 1, -W / 2 - 2, 4, W + 4);
  ctx.fillStyle = '#fff6c9';
  ctx.fillRect(L / 2 - 3, -W / 2 + 2, 3, 3);
  ctx.fillRect(L / 2 - 3, W / 2 - 5, 3, 3);
  ctx.restore();
}
