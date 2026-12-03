// The circuit: a closed Catmull-Rom spline through the control points,
// resampled to evenly spaced points, plus the queries cars and AI use.
'use strict';

/** Catmull-Rom point between p1 and p2, with p0 before and p3 after. */
function rcCatmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t
    + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
    + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t
    + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
    + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

/** Build the track: dense centerline, tangents, curvature and total length. */
function rcBuildTrack(points, samplesPerSegment, resampleCount) {
  const dense = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < samplesPerSegment; s++) {
      dense.push(rcCatmullRom(p0, p1, p2, p3, s / samplesPerSegment));
    }
  }
  // Cumulative arc length of the dense polyline.
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[dense.length];
  // Resample to evenly spaced points so index maps linearly to distance.
  const pts = [];
  let seg = 0;
  for (let k = 0; k < resampleCount; k++) {
    const target = (k / resampleCount) * total;
    while (seg < dense.length - 1 && cum[seg + 1] < target) seg++;
    const a = dense[seg];
    const b = dense[(seg + 1) % dense.length];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  const count = pts.length;
  const angle = new Float64Array(count);
  const curve = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    angle[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  for (let i = 0; i < count; i++) {
    let d = angle[(i + 6) % count] - angle[(i - 6 + count) % count];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curve[i] = Math.abs(d);
  }
  return { points: pts, angle, curve, count, totalLength: total };
}

/**
 * Nearest centerline index to (x, y), searching around a hint first and the
 * whole loop only when the hint window looks wrong. Returns {index, dist}.
 */
function rcNearestOnTrack(track, x, y, hint) {
  const pts = track.points;
  const count = track.count;
  let best = -1;
  let bestD = Infinity;
  const window = 90;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % count) + count) % count;
    const dx = pts[i][0] - x;
    const dy = pts[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best === (((hint - window) % count) + count) % count
    || best === (((hint + window) % count) + count) % count) {
    // The closest point sits at the window edge: fall back to a full scan.
    bestD = Infinity;
    for (let i = 0; i < count; i++) {
      const dx = pts[i][0] - x;
      const dy = pts[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed progress delta between two centerline indices, wrapped to [-n/2, n/2]. */
function rcIndexDelta(from, to, count) {
  let d = to - from;
  if (d > count / 2) d -= count;
  if (d < -count / 2) d += count;
  return d;
}
