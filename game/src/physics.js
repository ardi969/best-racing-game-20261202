// Senja Grand Prix — car physics: arcade handling with drift, off-track grip loss,
// wall scrapes and a nitro boost. One car is one state object; the player and the
// rivals all step through here.

import { RACE } from './config.js';
import { nearestSample, advanceProgress } from './track.js';

export function makeCar(spec, x, y, angle) {
  return {
    spec,
    x,
    y,
    angle,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    nitro: 0,
    nitroLeft: RACE.nitroCharges,
    drifting: false,
    offTrack: false,
    scraping: false,
    sampleIndex: 0,
    progress: 0,
    lapStartTime: 0,
    finished: false,
    finishTime: 0,
  };
}

// Place a car on the grid: a few samples behind the line, offset across the track.
export function placeOnGrid(track, car, slot) {
  const behind = 14 + Math.floor(slot / 2) * 26;
  const side = slot % 2 === 0 ? -26 : 26;
  const idx = (track.count - behind + track.count) % track.count;
  const s = track.samples[idx];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  car.x = s.x + nx * side;
  car.y = s.y + ny * side;
  car.angle = s.angle;
  car.speed = 0;
  car.sampleIndex = idx;
  car.progress = -behind;
}

export function stepCar(track, car, dt) {
  const spec = car.spec;
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.offTrack = Math.abs(near.lateral) > track.halfWidth;

  // --- longitudinal ---
  let maxSpeed = car.offTrack ? RACE.offTrackMaxSpeed : spec.maxSpeed;
  if (car.nitro > 0) {
    car.nitro -= dt;
    maxSpeed += RACE.nitroBoost;
  }
  if (car.throttle > 0) {
    car.speed += spec.accel * car.throttle * dt;
  } else if (car.brake > 0) {
    // Brake, then reverse once stopped.
    if (car.speed > 5) car.speed -= spec.brake * car.brake * dt;
    else car.speed -= spec.reverseAccel * car.brake * dt;
  } else {
    // Coast: rolling drag plus a little engine braking.
    car.speed -= car.speed * 0.55 * dt;
    if (Math.abs(car.speed) < 4) car.speed = 0;
  }
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 900 * dt);
  if (car.speed < -spec.maxReverse) car.speed = -spec.maxReverse;

  // --- steering ---
  const grip = car.offTrack ? RACE.offTrackGrip : car.handbrake ? spec.driftGrip : spec.grip;
  const speedFactor = Math.min(1, Math.abs(car.speed) / 180);
  const targetSteer = car.steer * spec.turnRate * speedFactor * (car.handbrake ? 1.45 : 1);
  car.angle += targetSteer * dt * (car.speed < 0 ? -1 : 1);
  car.drifting = car.handbrake && Math.abs(car.speed) > 200 && Math.abs(car.steer) > 0.35;

  // --- integrate ---
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  // --- walls: the track edge is a soft barrier, not a crash ---
  const after = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = after.index;
  const limit = track.halfWidth + 16;
  car.scraping = false;
  if (Math.abs(after.lateral) > limit) {
    const s = track.samples[after.index];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const over = Math.abs(after.lateral) - limit;
    const sign = after.lateral > 0 ? 1 : -1;
    car.x -= nx * sign * over;
    car.y -= ny * sign * over;
    // Kill the outward velocity and scrub speed, like kissing the barrier.
    const vx = Math.cos(car.angle) * car.speed;
    const vy = Math.sin(car.angle) * car.speed;
    const outward = vx * nx * sign + vy * ny * sign;
    if (outward > 0) {
      car.speed *= 1 - Math.min(0.5, outward / 500);
      car.scraping = true;
    }
    car.speed *= 1 - RACE.wallBounce * dt * 4;
  }

  // --- progress ---
  const adv = advanceProgress(track, car.progress, car.sampleIndex, car._lastIndex ?? car.sampleIndex);
  car.progress = adv.progress;
  car._lastIndex = adv.lastIndex;
  return near;
}

// Fire one nitro charge. Returns true when a charge was spent.
export function useNitro(car) {
  if (car.nitroLeft <= 0 || car.nitro > 0) return false;
  car.nitroLeft -= 1;
  car.nitro = RACE.nitroSeconds;
  return true;
}
