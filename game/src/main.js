// Cinder Loop GP — the race itself: states, loop, HUD, particles and the
// pre-rendered circuit background. All four cars race 3 laps of one loop.
'use strict';

(function main() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = RC_CONFIG.canvasWidth;
  const H = RC_CONFIG.canvasHeight;

  const params = new URLSearchParams(window.location.search);
  const demoMode = params.get('demo') === '1';
  const fastSeconds = Math.max(0, parseInt(params.get('fast') || '0', 10) || 0);

  const track = rcBuildTrack(RC_TRACK_POINTS, 48, 720);
  const rng = rcRandom(20261202);
  const input = rcMakeInput();
  const audio = rcMakeAudio();

  // Cars on the grid: two rows behind the start line.
  const cars = [];
  const gridSpots = [[-14, -24], [-14, 24], [-52, -24], [-52, 24]];
  for (let i = 0; i < RC_CARS.length; i++) {
    const back = -gridSpots[i][0];
    const side = gridSpots[i][1];
    const startIdx = 0;
    const p = track.points[startIdx];
    const a = track.angle[startIdx];
    const nx = Math.cos(a + Math.PI / 2);
    const ny = Math.sin(a + Math.PI / 2);
    const bx = p[0] - Math.cos(a) * back + nx * side;
    const by = p[1] - Math.sin(a) * back + ny * side;
    const car = rcMakeCar(RC_CARS[i], track, 0, 0);
    car.x = bx;
    car.y = by;
    car.heading = a;
    car.index = 0;
    car._prevIndex = 0;
    cars.push(car);
  }
  const player = cars[0];

  const state = {
    mode: demoMode ? 'countdown' : 'menu',
    countdown: 3.0,
    countdownStep: 4,
    raceTime: 0,
    paused: false,
    results: null,
    message: '',
    messageUntil: 0,
  };

  const particles = [];
  const aiRngs = [rcRandom(11), rcRandom(23), rcRandom(37)];

  // ---- static circuit background, painted once (grass, road, curbs, start) ----
  const background = document.createElement('canvas');
  background.width = W;
  background.height = H;
  (function paintBackground() {
    const b = background.getContext('2d');
    const brng = rcRandom(777);
    // Grass with mown patches.
    b.fillStyle = '#3f8f3a';
    b.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      b.fillStyle = brng.pick(['#458f3d', '#3a8434', '#4a9a41']);
      b.beginPath();
      b.ellipse(brng.range(0, W), brng.range(0, H), brng.range(14, 46), brng.range(10, 30), brng.range(0, 3), 0, Math.PI * 2);
      b.fill();
    }
    // Trees outside the road.
    for (let i = 0; i < 46; i++) {
      const x = brng.range(24, W - 24);
      const y = brng.range(24, H - 24);
      const near = rcNearestOnTrack(track, x, y, 0);
      if (near.dist < RC_CONFIG.roadHalfWidth + 34) continue;
      b.fillStyle = '#2c6e2a';
      b.beginPath();
      b.arc(x, y, brng.range(10, 18), 0, Math.PI * 2);
      b.fill();
      b.fillStyle = '#3c8a38';
      b.beginPath();
      b.arc(x - 3, y - 3, brng.range(6, 11), 0, Math.PI * 2);
      b.fill();
    }
    // Road: wide asphalt band along the centerline.
    b.lineJoin = 'round';
    b.lineCap = 'round';
    b.strokeStyle = '#3a3f46';
    b.lineWidth = RC_CONFIG.roadHalfWidth * 2;
    b.beginPath();
    track.points.forEach((p, i) => (i === 0 ? b.moveTo(p[0], p[1]) : b.lineTo(p[0], p[1])));
    b.closePath();
    b.stroke();
    // Red-white curbs on the outer edge.
    b.strokeStyle = '#c8442c';
    b.lineWidth = 5;
    b.setLineDash([16, 16]);
    b.beginPath();
    track.points.forEach((p, i) => (i === 0 ? b.moveTo(p[0], p[1]) : b.lineTo(p[0], p[1])));
    b.closePath();
    b.stroke();
    b.setLineDash([]);
    // Centre dashed line.
    b.strokeStyle = 'rgba(255,255,255,0.55)';
    b.lineWidth = 3;
    b.setLineDash([18, 22]);
    b.beginPath();
    track.points.forEach((p, i) => (i === 0 ? b.moveTo(p[0], p[1]) : b.lineTo(p[0], p[1])));
    b.closePath();
    b.stroke();
    b.setLineDash([]);
    // Start / finish: checkered line across the road at index 0.
    const p0 = track.points[0];
    const a0 = track.angle[0];
    const nx = Math.cos(a0 + Math.PI / 2);
    const ny = Math.sin(a0 + Math.PI / 2);
    const half = RC_CONFIG.roadHalfWidth;
    const cell = 11.5;
    for (let r = -2; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        const along = r * cell;
        const across = -half + c * cell;
        b.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        const cx = p0[0] + Math.cos(a0) * along + nx * across;
        const cy = p0[1] + Math.sin(a0) * along + ny * across;
        b.save();
        b.translate(cx, cy);
        b.rotate(a0);
        b.fillRect(-cell / 2, -cell / 2, cell, cell);
        b.restore();
      }
    }
    // Grandstand block beside the start straight.
    b.fillStyle = '#5a6270';
    b.fillRect(430, 22, 260, 26);
    b.fillStyle = '#e8e4d8';
    for (let i = 0; i < 12; i++) b.fillRect(438 + i * 21, 28, 12, 14);
    b.fillStyle = '#e33f2f';
    b.font = 'bold 15px sans-serif';
    b.textAlign = 'center';
    b.fillText('CINDER LOOP GP', 560, 18);
  })();

  function spawnDust(x, y, color) {
    if (particles.length > 260) return;
    particles.push({ x, y, vx: (rng.next() - 0.5) * 40, vy: (rng.next() - 0.5) * 40, life: 0.55, max: 0.55, size: 5 + rng.next() * 6, color });
  }

  function spawnSparks(x, y) {
    for (let i = 0; i < 10; i++) {
      particles.push({ x, y, vx: (rng.next() - 0.5) * 260, vy: (rng.next() - 0.5) * 260, life: 0.3, max: 0.3, size: 2.5, color: '#ffd94a' });
    }
  }

  function spawnConfetti() {
    for (let i = 0; i < 120; i++) {
      particles.push({
        x: rng.range(0, W), y: rng.range(-40, 0),
        vx: rng.range(-30, 30), vy: rng.range(60, 160),
        life: rng.range(1.5, 2.6), max: 2.6, size: 4 + rng.next() * 4,
        color: rng.pick(['#e33f2f', '#f2a007', '#19b8a6', '#8a5cf6', '#fff']),
      });
    }
  }

  function playerControls() {
    if (demoMode) return rcDriveAI(player, track, aiRngs[0], player.progress);
    return rcReadDriveControls(input);
  }

  function stepRace(dt) {
    state.raceTime += dt;
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (car.finished) continue;
      const controls = i === 0 ? playerControls() : rcDriveAI(car, track, aiRngs[i - 1], player.progress);
      rcStepCar(car, dt, track, controls);
      rcUpdateLap(car, track, state.raceTime);
      if (car.offTrack && Math.abs(car.speed) > 60 && rng.next() < 0.5) {
        spawnDust(car.x - Math.cos(car.heading) * 14, car.y - Math.sin(car.heading) * 14, '#b9a06a');
      }
      if (car.drifting && rng.next() < 0.6) {
        spawnDust(car.x - Math.cos(car.heading) * 16, car.y - Math.sin(car.heading) * 16, '#cfd2d6');
      }
    }
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        if (rcCollideCars(cars[i], cars[j]) && rng.next() < 0.3) {
          spawnSparks((cars[i].x + cars[j].x) / 2, (cars[i].y + cars[j].y) / 2);
        }
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    audio.update(player.speed, player.def.maxSpeed, player.drifting, player.offTrack);
    if (player.finished && !state.results) {
      state.results = finishResults();
      audio.jingle();
      spawnConfetti();
      state.mode = 'finished';
    }
  }

  function racePositions() {
    return cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  function finishResults() {
    const order = racePositions();
    return order.map((car, i) => ({
      place: i + 1,
      name: car.def.name,
      color: car.def.color,
      time: car.finished ? car.finishTime : null,
      bestLap: car.bestLap,
    }));
  }

  function formatTime(seconds) {
    if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.--';
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return m + ':' + s.toFixed(2).padStart(5, '0');
  }

  function placeWord(place) {
    return place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : place + 'th';
  }

  // ---- drawing ----
  function draw() {
    ctx.drawImage(background, 0, 0);
    // Particles under the cars.
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.85;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Cars, slowest first so the leader draws on top.
    const order = cars.slice().sort((a, b) => a.progress - b.progress);
    for (const car of order) rcDrawCar(ctx, car);
    drawHud();
    if (state.mode === 'menu') drawMenu();
    if (state.mode === 'countdown') drawCountdown();
    if (state.mode === 'finished') drawResults();
    if (state.paused) drawPaused();
  }

  function drawHud() {
    const order = racePositions();
    const place = order.indexOf(player) + 1;
    const kmh = player.finished ? 0 : Math.round(Math.abs(player.speed) * RC_CONFIG.speedToKmh);
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    // Top-left: lap and position.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.fillRect(14, 12, 218, 64);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('LAP ' + Math.min(player.lap + 1, RC_CONFIG.laps) + '/' + RC_CONFIG.laps, 26, 20);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = place === 1 ? '#ffd94a' : '#fff';
    ctx.fillText(placeWord(place) + ' / 4', 26, 50);
    // Top-right: speed and time.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.fillRect(W - 232, 12, 218, 64);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(kmh + '', W - 76, 18);
    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText('km/h', W - 26, 30);
    ctx.fillText(formatTime(state.raceTime), W - 26, 52);
    ctx.textAlign = 'left';
    // Off-track warning.
    if (player.offTrack && state.mode === 'racing') {
      ctx.fillStyle = '#ffb020';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOWING', W / 2, 84);
      ctx.textAlign = 'left';
    }
    // Bottom hint.
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    ctx.font = '13px sans-serif';
    ctx.fillText('Arrows / WASD drive · R reset · P pause · M mute', 14, H - 26);
    ctx.restore();
  }

  function drawMenu() {
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,18,0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('CINDER LOOP GP', W / 2, 150);
    ctx.fillStyle = '#fff';
    ctx.font = '28px sans-serif';
    ctx.fillText('3 laps. 4 cars. One loop, no shortcuts.', W / 2, 225);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#c9d2dc';
    ctx.fillText('Arrow keys or WASD to drive · brake early into the hairpin ·', W / 2, 285);
    ctx.fillText('stay on the asphalt or the grass eats your speed', W / 2, 312);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Press ENTER to start', W / 2, 380);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#9fb0c0';
    ctx.fillText('R reset car · P pause · M mute · click also works', W / 2, 420);
    ctx.restore();
  }

  function drawCountdown() {
    const step = state.countdownStep;
    ctx.save();
    ctx.textAlign = 'center';
    const cx = W / 2;
    // Three lights.
    for (let i = 0; i < 3; i++) {
      const lit = step <= 3 - i;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(cx - 56 + i * 56, 120, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText(step > 0 ? String(step) : 'GO!', cx, 180);
    ctx.restore();
  }

  function drawResults() {
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,18,0.66)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94a';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText('RACE COMPLETE', W / 2, 120);
    const rows = state.results;
    ctx.font = '22px sans-serif';
    rows.forEach((row, i) => {
      const y = 200 + i * 52;
      ctx.fillStyle = row.name === 'YOU' ? '#fff' : '#c9d2dc';
      ctx.fillText(placeWord(row.place) + '   ' + row.name + '   ' + formatTime(row.time)
        + '   best lap ' + formatTime(row.bestLap), W / 2, y);
      ctx.fillStyle = row.color;
      ctx.fillRect(W / 2 - 260, y + 4, 14, 14);
    });
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Press R to race again', W / 2, 440);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(8,12,18,0.5)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2);
    ctx.restore();
  }

  // ---- main loop ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (rcWasPressed(input, 'm') || rcWasPressed(input, 'M')) audio.toggleMute();
    if (rcWasPressed(input, 'p') || rcWasPressed(input, 'P')) {
      if (state.mode === 'racing') state.paused = !state.paused;
    }
    if (rcWasPressed(input, 'r') || rcWasPressed(input, 'R')) {
      if (state.mode === 'finished' || state.mode === 'racing') restartRace();
    }

    if (state.mode === 'menu') {
      if (rcWasPressed(input, 'Enter') || input.mouseClicked) startRace();
    } else if (state.mode === 'countdown') {
      const before = state.countdown;
      state.countdown -= dt;
      const step = Math.ceil(state.countdown);
      if (step !== state.countdownStep && step >= 0) {
        state.countdownStep = step;
        audio.ensure();
        audio.countdownBeep(step === 0);
      }
      if (state.countdown <= 0) state.mode = 'racing';
    } else if (state.mode === 'racing' && !state.paused) {
      stepRace(dt);
    } else if (state.mode === 'finished') {
      // The race goes on behind the results: the rest of the field still
      // crosses the line, and the table fills in as they do.
      stepRace(dt);
      state.results = finishResults();
    }
    input.mouseClicked = false;
    draw();
    requestAnimationFrame(frame);
  }

  function startRace() {
    audio.ensure();
    state.mode = 'countdown';
    state.countdown = 3.0;
    state.countdownStep = 3;
    audio.countdownBeep(false);
  }

  function restartRace() {
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const spot = gridSpots[i];
      const p = track.points[0];
      const a = track.angle[0];
      const nx = Math.cos(a + Math.PI / 2);
      const ny = Math.sin(a + Math.PI / 2);
      car.x = p[0] - Math.cos(a) * -spot[0] + nx * spot[1];
      car.y = p[1] - Math.sin(a) * -spot[0] + ny * spot[1];
      car.heading = a;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.index = 0;
      car._prevIndex = 0;
      car.lap = 0;
      car.progress = 0;
      car.passedHalf = false;
      car.finished = false;
      car.finishTime = 0;
      car.bestLap = 0;
      car.lapStart = 0;
    }
    particles.length = 0;
    state.raceTime = 0;
    state.results = null;
    state.paused = false;
    startRace();
  }

  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = event.clientX - rect.left;
    input.mouseY = event.clientY - rect.top;
    input.mouseDown = true;
    input.mouseClicked = true;
    audio.ensure();
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });

  // Fast-forward: simulate N seconds of AI racing before the first frame,
  // so screenshots can show any phase of the race deterministically.
  if (fastSeconds > 0) {
    state.mode = 'racing';
    const step = 1 / 60;
    for (let t = 0; t < fastSeconds; t += step) stepRace(step);
  }

  requestAnimationFrame(frame);
})();
