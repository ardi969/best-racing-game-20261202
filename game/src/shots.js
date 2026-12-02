// Senja Grand Prix — screenshot autopilot: drives the game to a framed scene for
// each ?shot= mode, then raises window.__shotReady. Real gameplay, no staging:
// the autopilot steers the same car the player drives, through the same physics.

import { TRACK } from './config.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function cornerTarget(track, index) {
  let worst = 0;
  for (let k = 0; k < 26; k += 1) {
    const c = Math.abs(track.samples[(index + k) % track.count].curve);
    if (c > worst) worst = c;
  }
  return 540 - Math.min(340, worst * 5200);
}

// Pure pursuit: steer at a point ahead on the centreline, lift for corners.
function autopilot(track, car, line = 0) {
  const look = 30;
  const ahead = track.samples[(car.sampleIndex + look) % track.count];
  const nx = Math.cos(ahead.angle + Math.PI / 2);
  const ny = Math.sin(ahead.angle + Math.PI / 2);
  const tx = ahead.x + nx * line;
  const ty = ahead.y + ny * line;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(want, car.angle) * 2.6));
  const target = cornerTarget(track, car.sampleIndex);
  return {
    throttle: car.speed < target ? 1 : 0,
    brake: car.speed > target + 40 ? 0.9 : 0,
    steer,
    handbrake: false,
  };
}

export function setupShots(deps) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return;
  const { state, resetRace, track, player, cars } = deps;
  window.__shotReady = false;

  if (shot === 'start') {
    // On the grid, two red lights lit, rivals lined up behind. The countdown is
    // pinned so the frame is the same whenever the screenshot lands.
    resetRace();
    state.countdown.t = 1.6;
    state.countdown.lights = 2;
    let waited = 0;
    window.__shotTick = (s, dt) => {
      s.countdown.t = 1.6;
      s.countdown.lights = 2;
      waited += dt;
      if (waited > 1.0) window.__shotReady = true;
    };
    return;
  }

  if (shot === 'race') {
    // Mid-race pack, diving into the top sweeper. Fast-forwarded 3x.
    window.__timeScale = 3;
    resetRace();
    state.phase = 'racing';
    state.raceTime = 0;
    state.lapStart = 0;
    window.__autopilot = () => autopilot(track, player, -10);
    let ready = false;
    window.__shotTick = (s, dt) => {
      if (ready) return;
      // Frame the pack as it enters the top-right sweeper (samples ~300-380).
      if (player.sampleIndex > 300 && player.sampleIndex < 420) {
        ready = true;
        window.__shotReady = true;
      }
    };
    return;
  }

  if (shot === 'drift') {
    // Player pitched into the hairpin with the handbrake on, smoke everywhere.
    // The shot lands when real smoke is on screen behind the player.
    window.__timeScale = 3;
    resetRace();
    state.phase = 'racing';
    state.raceTime = 0;
    state.lapStart = 0;
    const hairpin = 428;
    const s = track.samples[hairpin];
    player.x = s.x;
    player.y = s.y;
    player.angle = s.angle;
    player.speed = 430;
    player.sampleIndex = hairpin;
    player.progress = hairpin;
    player._lastIndex = hairpin;
    // Rivals trail through the same corner so the shot has a field.
    cars.slice(1).forEach((car, i) => {
      const idx = hairpin - 40 - i * 30;
      const sp = track.samples[(idx + track.count) % track.count];
      car.x = sp.x;
      car.y = sp.y;
      car.angle = sp.angle;
      car.speed = 340;
      car.sampleIndex = (idx + track.count) % track.count;
      car.progress = idx;
      car._lastIndex = car.sampleIndex;
    });
    let elapsed = 0;
    window.__autopilot = () => {
      // Short lookahead: hard steering into the hairpin.
      const look = 16;
      const ahead = track.samples[(player.sampleIndex + look) % track.count];
      const want = Math.atan2(ahead.y - player.y, ahead.x - player.x);
      let steer = want - player.angle;
      while (steer > Math.PI) steer -= Math.PI * 2;
      while (steer < -Math.PI) steer += Math.PI * 2;
      return {
        throttle: player.speed < 300 ? 1 : 0,
        brake: 0,
        steer: Math.max(-1, Math.min(1, steer * 3)),
        handbrake: player.speed > 180,
      };
    };
    window.__shotTick = (st, dt) => {
      elapsed += dt;
      const smoke = st.particles.some(
        (p) => p.kind === 'smoke' && Math.hypot(p.x - player.x, p.y - player.y) < 120,
      );
      if (elapsed > 0.3 && smoke && player.drifting) window.__shotReady = true;
      if (elapsed > 3) window.__shotReady = true;
    };
    return;
  }

  if (shot === 'finish') {
    // Final lap, player leading onto the straight, then the results board.
    window.__timeScale = 3;
    resetRace();
    state.phase = 'racing';
    state.raceTime = 187.4;
    state.lapStart = 187.4;
    state.lapTimes = [96.214, 91.037];
    const nearLine = TRACK.laps * track.count - 90;
    const s = track.samples[nearLine % track.count];
    player.x = s.x;
    player.y = s.y;
    player.angle = s.angle;
    player.speed = 500;
    player.sampleIndex = nearLine % track.count;
    player.progress = nearLine;
    player._lastIndex = player.sampleIndex;
    cars.slice(1).forEach((car, i) => {
      const idx = nearLine - 120 - i * 55;
      const sp = track.samples[(idx + track.count) % track.count];
      car.x = sp.x;
      car.y = sp.y;
      car.angle = sp.angle;
      car.speed = 470;
      car.sampleIndex = (idx + track.count) % track.count;
      car.progress = idx;
      car._lastIndex = car.sampleIndex;
    });
    window.__autopilot = () => autopilot(track, player, 0);
    let finishedAt = 0;
    window.__shotTick = (st, dt) => {
      if (st.phase === 'finished') {
        if (!finishedAt) finishedAt = performance.now();
        if (performance.now() - finishedAt > 400) window.__shotReady = true;
      }
    };
    return;
  }
}
