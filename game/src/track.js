// Senja Grand Prix — the circuit: sampling, curvature, nearest point, progress.
// The track is a closed Catmull-Rom spline through TRACK_POINTS, sampled into a
// dense polyline. Every car measures its race progress against that polyline.

import { TRACK_POINTS, TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline: [{x, y, angle, curve}] where angle is the driving
// direction and curve is the signed turn rate (rad per sample) used for braking.
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  const per = TRACK.samples / n;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
      samples.push({ x, y, angle: 0, curve: 0 });
    }
  }
  const m = samples.length;
  for (let i = 0; i < m; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % m];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Curvature: how much the direction changes over a short lookahead. Smoothed so
  // the AI and the curb painter agree on where the corners are.
  for (let i = 0; i < m; i += 1) {
    let turn = 0;
    for (let k = 0; k < 6; k += 1) {
      const a1 = samples[(i + k) % m].angle;
      const a2 = samples[(i + k + 1) % m].angle;
      let d = a2 - a1;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      turn += d;
    }
    samples[i].curve = turn / 6;
  }
  // Total length, for the minimap and the speed trap.
  let length = 0;
  for (let i = 0; i < m; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % m];
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { samples, length, count: m, halfWidth: TRACK.halfWidth };
}

// Nearest centreline sample to (x, y), searching a window around a hint index.
// Cars move less than one sample per frame, so a small window stays correct and
// cheap; a full scan is the fallback when the hint is stale (respawns, shots).
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = hint;
  let bestD = Infinity;
  const span = 48;
  for (let k = -span; k <= span; k += 1) {
    const i = (hint + k + count) % count;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (bestD > 120 * 120) {
    for (let i = 0; i < count; i += 1) {
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  const s = samples[best];
  const dx = x - s.x;
  const dy = y - s.y;
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  return { index: best, lateral: dx * nx + dy * ny, dist: Math.sqrt(bestD) };
}

// Unwrapped progress along the loop: how many samples a car has covered since the
// start, counting laps. delta is wrapped so crossing the line adds, never jumps.
export function advanceProgress(track, progress, index, lastIndex) {
  const { count } = track;
  let delta = index - lastIndex;
  if (delta < -count / 2) delta += count;
  if (delta > count / 2) delta -= count;
  // A teleport backwards (reset) should not rewind the race: clamp wild deltas.
  if (Math.abs(delta) > count / 4) return { progress, lastIndex };
  return { progress: progress + delta, lastIndex: index };
}

export function lapOf(track, progress) {
  return Math.floor(progress / track.count) + 1;
}

export function isFinished(track, progress) {
  return progress >= TRACK.laps * track.count;
}
