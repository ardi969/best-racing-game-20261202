// Senja Grand Prix — the game loop: states (title → countdown → racing → finished),
// the race clock, lap times, particles, camera and the pause/restart plumbing.

import { WORLD, PLAYER_SPEC, RIVAL_SPECS, RACE, KMH_PER_PXS } from './config.js';
import { buildTrack, lapOf, isFinished } from './track.js';
import { makeCar, placeOnGrid, stepCar, useNitro } from './physics.js';
import { driveRival } from './rivals.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { drawHud, drawTitle, drawResults, fmtTime } from './hud.js';
import { mulberry32 } from './random.js';
import { setupShots } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;

function fitCanvas() {
  canvas.width = 1280;
  canvas.height = 720;
}
fitCanvas();

const track = buildTrack();
const rng = mulberry32(seed);
const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);
renderer.setDecor(renderer.buildDecor(track, mulberry32(20261202)));

const player = makeCar(PLAYER_SPEC, 0, 0, 0);
const rivals = RIVAL_SPECS.map((spec) => makeCar(spec, 0, 0, 0));
const cars = [player, ...rivals];
const particles = [];

const state = {
  track,
  cars,
  player,
  particles,
  camera: { x: 1200, y: 1400 },
  phase: 'title',
  countdown: { t: 0, lights: 0, beeped: 0 },
  raceTime: 0,
  lapTimes: [],
  lapStart: 0,
  message: null,
  paused: false,
  best: null,
};

try {
  const saved = JSON.parse(localStorage.getItem('senja-grand-prix-best') ?? 'null');
  if (saved && typeof saved.position === 'number') state.best = saved;
} catch {
  state.best = null;
}

function resetRace() {
  cars.forEach((car, i) => {
    placeOnGrid(track, car, i);
    car.progress = -((14 + Math.floor(i / 2) * 26));
    car._lastIndex = car.sampleIndex;
    car.speed = 0;
    car.nitro = 0;
    car.nitroLeft = RACE.nitroCharges;
    car.finished = false;
    car.finishTime = 0;
    car.lapStartTime = 0;
  });
  particles.length = 0;
  state.raceTime = 0;
  state.lapTimes = [];
  state.lapStart = 0;
  state.message = null;
  state.phase = 'countdown';
  state.countdown = { t: 0, lights: 0, beeped: 0 };
  state.paused = false;
}

function flash(text, sub, ms = 2200) {
  state.message = { text, sub: sub ?? '', until: performance.now() + ms };
}

function spawnParticles(car, dt) {
  const speed = Math.abs(car.speed);
  if (car.drifting) {
    for (let i = 0; i < 4; i += 1) {
      particles.push({
        kind: 'smoke',
        x: car.x - Math.cos(car.angle) * 16 + (Math.random() - 0.5) * 12,
        y: car.y - Math.sin(car.angle) * 16 + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        size: 9 + Math.random() * 10,
        life: 1.4,
        max: 1.4,
      });
    }
  }
  if (car.offTrack && speed > 150) {
    particles.push({
      kind: 'dust',
      x: car.x + (Math.random() - 0.5) * 20,
      y: car.y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 30,
      vy: (Math.random() - 0.5) * 30,
      size: 5 + Math.random() * 6,
      life: 0.6,
      max: 0.6,
    });
  }
  if (car.scraping) {
    for (let i = 0; i < 3; i += 1) {
      particles.push({
        kind: 'spark',
        x: car.x + (Math.random() - 0.5) * 24,
        y: car.y + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 320,
        vy: (Math.random() - 0.5) * 320,
        size: 3,
        life: 0.25,
        max: 0.25,
      });
    }
  }
  void dt;
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

function updateCamera(dt) {
  const look = 0.28;
  const tx = player.x + Math.cos(player.angle) * player.speed * look;
  const ty = player.y + Math.sin(player.angle) * player.speed * look;
  const k = 1 - Math.exp(-dt * 4.5);
  state.camera.x += (tx - state.camera.x) * k;
  state.camera.y += (ty - state.camera.y) * k;
  state.camera.x = Math.max(640, Math.min(WORLD.width - 640, state.camera.x));
  state.camera.y = Math.max(360, Math.min(WORLD.height - 360, state.camera.y));
}

function finishCar(car, time) {
  car.finished = true;
  car.finishTime = time;
}

function updateRace(dt) {
  state.raceTime += dt;

  // Player input: the screenshot autopilot drives instead when it is set.
  const d = window.__autopilot ? window.__autopilot() : input.drive();
  player.throttle = d.throttle;
  player.brake = d.brake;
  player.steer = d.steer;
  player.handbrake = d.handbrake;
  if (input.wasPressed('Shift')) useNitro(player);
  if (input.mouse.clicked) {
    const { clickX, clickY } = input.mouse;
    if (clickX > 1280 - 226 && clickX < 1280 - 16 && clickY > 14 && clickY < 122) useNitro(player);
  }

  // Rivals drive themselves.
  for (const rival of rivals) {
    if (rival.finished) {
      rival.throttle = 0;
      rival.brake = 0.4;
      rival.steer = 0;
    } else {
      driveRival(track, rival, cars, player.progress, dt);
    }
  }

  for (const car of cars) {
    const wasLap = lapOf(track, car.progress);
    stepCar(track, car, dt);
    spawnParticles(car, dt);
    const nowLap = lapOf(track, car.progress);
    // nowLap 1 means the car just crossed the start line at the green light:
    // that is the race starting, not a lap completed. Laps count from 2 up.
    if (car === player && nowLap > wasLap && nowLap >= 2 && nowLap <= 3) {
      const lapTime = state.raceTime - state.lapStart;
      state.lapTimes.push(lapTime);
      state.lapStart = state.raceTime;
      if (nowLap === 2) {
        flash('LAP 2', 'Keep it clean through the hairpin');
        audio.lapBeep();
      } else if (nowLap === 3) {
        flash('FINAL LAP', 'Last lap — everything you have left');
        audio.lapBeep();
      }
    }
    if (!car.finished && isFinished(track, car.progress)) {
      finishCar(car, state.raceTime);
      if (car === player) {
        audio.finishJingle();
        // The final lap counts too, unless it is implausibly short (a teleport).
        const finalLap = state.raceTime - state.lapStart;
        if (finalLap > 5) state.lapTimes.push(finalLap);
        const order = [...cars].sort((a, b) => b.progress - a.progress);
        const pos = order.indexOf(player) + 1;
        const bestLap = Math.min(...state.lapTimes.filter((t) => t > 0), Infinity);
        const best = { position: pos, bestLap: Number.isFinite(bestLap) ? bestLap : 0, time: state.raceTime };
        try {
          const prev = JSON.parse(localStorage.getItem('senja-grand-prix-best') ?? 'null');
          if (!prev || pos < prev.position || (pos === prev.position && best.bestLap < prev.bestLap)) {
            localStorage.setItem('senja-grand-prix-best', JSON.stringify(best));
            state.best = best;
          }
        } catch {
          state.best = best;
        }
        // Let the other cars cross, then show the results.
        setTimeout(() => {
          if (state.phase === 'racing') state.phase = 'finished';
        }, 2500);
        flash(pos === 1 ? 'YOU WIN!' : `P${pos} — FINISH!`, 'Results in a moment…', 2400);
      }
    }
  }
  // Rivals that finish keep circulating slowly; the race ends on the player.
  updateParticles(dt);
  updateCamera(dt);
  audio.update(
    Math.min(1, Math.abs(player.speed) / PLAYER_SPEC.maxSpeed),
    player.drifting,
    player.offTrack,
    true,
  );
}

function updateCountdown(dt) {
  const c = state.countdown;
  c.t += dt;
  const lights = Math.min(3, Math.floor(c.t / 0.75));
  if (lights > c.lights) {
    c.lights = lights;
    audio.countdownBeep(false);
  }
  if (c.t >= 3.0 && c.beeped === 0) {
    c.beeped = 1;
    audio.countdownBeep(true);
    state.phase = 'racing';
    state.lapStart = 0;
    state.raceTime = 0;
    flash('GO!', '', 900);
  }
  // Hold the cars on the grid while the lights count.
  for (const car of cars) {
    car.throttle = 0;
    car.brake = 0;
    car.steer = 0;
  }
  updateCamera(dt);
}

let last = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = rawDt * (window.__timeScale ?? 1);

  // Global keys.
  if (input.wasPressed('m') || input.wasPressed('M')) audio.setMuted(!audio.isMuted());
  if (input.wasPressed('Enter')) {
    audio.unlock();
    if (state.phase === 'title' || state.phase === 'finished') resetRace();
  }
  if (input.mouse.clicked && (state.phase === 'title' || state.phase === 'finished')) {
    audio.unlock();
    resetRace();
  }
  if (input.wasPressed('p') || input.wasPressed('P')) {
    if (state.phase === 'racing' || state.phase === 'countdown') state.paused = !state.paused;
  }
  if (input.wasPressed('r') || input.wasPressed('R')) {
    if (state.phase === 'racing' && !state.paused) {
      const s = track.samples[player.sampleIndex];
      player.x = s.x;
      player.y = s.y;
      player.angle = s.angle;
      player.speed = 0;
    }
  }

  if (!state.paused) {
    if (state.phase === 'countdown') updateCountdown(dt);
    else if (state.phase === 'racing') updateRace(dt);
    else if (state.phase === 'title' || state.phase === 'finished') updateCamera(dt);
  }

  // Draw.
  renderer.render(state);
  if (state.phase === 'title') drawTitle(ctx, 1280, 720, state.best);
  else if (state.phase === 'finished') {
    drawHud(ctx, 1280, 720, state);
    drawResults(ctx, 1280, 720, state);
  } else {
    drawHud(ctx, 1280, 720, state);
  }
  if (window.__shotTick) window.__shotTick(state, dt);

  const status = document.getElementById('status');
  if (status) {
    const pos = [...cars].sort((a, b) => b.progress - a.progress).indexOf(player) + 1;
    status.textContent =
      state.phase === 'title'
        ? 'Senja Grand Prix. Press Enter to start.'
        : `Lap ${Math.min(3, Math.max(1, lapOf(track, player.progress)))} of 3, position ${pos} of ${cars.length}, ${Math.round(Math.abs(player.speed) * KMH_PER_PXS)} kilometres per hour.`;
  }
  input.endFrame();
  requestAnimationFrame(frame);
}

// Screenshot mode: the shots module drives the game to a framed scene.
setupShots({ state, resetRace, flash, track, player, cars, input, audio });

window.__game = { state, track, player, cars, resetRace, fmtTime };
requestAnimationFrame(frame);
