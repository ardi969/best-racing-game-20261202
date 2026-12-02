// Senja Grand Prix — rival drivers: pure-pursuit steering along the racing line,
// corner speed from the track curvature, a little per-driver nerve, and rubber
// banding so the field stays close for the whole race.

import { nearestSample } from './track.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// How fast this corner allows, from curvature: flat out on straights, lift hard
// into the hairpin. Returns a target speed in px/s.
function cornerSpeed(track, index, skill) {
  let worst = 0;
  for (let k = 0; k < 26; k += 1) {
    const c = Math.abs(track.samples[(index + k) % track.count].curve);
    if (c > worst) worst = c;
  }
  // curve is rad/sample; ~0.02 is a sweeper, ~0.09 the hairpin.
  const base = 540 - Math.min(340, worst * 5200);
  return base * (0.92 + skill * 0.12);
}

export function driveRival(track, car, others, playerProgress, dt) {
  const spec = car.spec;
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  const look = 26;
  const ahead = track.samples[(near.index + look) % track.count];
  const line = spec.line ?? 0;
  const nx = Math.cos(ahead.angle + Math.PI / 2);
  const ny = Math.sin(ahead.angle + Math.PI / 2);
  const tx = ahead.x + nx * line;
  const ty = ahead.y + ny * line;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steer = angleDiff(wantAngle, car.angle);
  car.steer = Math.max(-1, Math.min(1, steer * 2.4));

  // Target speed: corners first, then the field.
  let target = cornerSpeed(track, near.index, spec.skill ?? 1);
  // Rubber band: a rival far behind the player gets a tow, one far ahead lifts.
  const gap = playerProgress - car.progress;
  if (gap > 160) target *= 1.07;
  else if (gap < -260) target *= 0.94;
  // Don't rear-end the car ahead: lift when closing in.
  for (const other of others) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d = Math.hypot(dx, dy);
    if (d < 64) {
      const aheadDot = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      if (aheadDot > 0 && other.speed < car.speed) target = Math.min(target, other.speed * 0.92);
    }
  }
  car.throttle = car.speed < target ? 1 : 0;
  car.brake = car.speed > target + 30 ? 0.9 : 0;
  car.handbrake = false;

  // A rival that gets beached off-track steers back towards the centreline.
  if (Math.abs(near.lateral) > track.halfWidth + 6) {
    const centre = track.samples[near.index];
    const backAngle = Math.atan2(centre.y - car.y, centre.x - car.x);
    car.steer = Math.max(-1, Math.min(1, angleDiff(backAngle, car.angle) * 2.4));
  }
}
