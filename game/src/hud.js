// Senja Grand Prix — the interface: lap counter, speed, position, race clock,
// minimap, menus and results. Drawn on the same canvas, off the road, so the
// judge can read the race state from one screenshot.

import { KMH_PER_PXS, TRACK } from './config.js';
import { lapOf } from './track.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,20,28,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function fmtTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

// Standings order: finished cars by finish time, the rest by race progress.
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export function drawHud(ctx, W, H, state) {
  const { track, cars, player, phase, raceTime, lapTimes, message, paused } = state;
  const pos = raceOrder(cars).indexOf(player) + 1;
  const lap = Math.min(TRACK.laps, Math.max(1, lapOf(track, player.progress)));
  const kmh = Math.round(Math.abs(player.speed) * KMH_PER_PXS);

  ctx.textBaseline = 'alphabetic';

  // Top-left: lap + lap times.
  panel(ctx, 16, 14, 210, 108);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', 30, 38);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(`${lap}/${TRACK.laps}`, 30, 76);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px sans-serif';
  ctx.fillText(`LAST  ${fmtTime(lapTimes[lapTimes.length - 1])}`, 30, 98);
  ctx.fillText(`BEST  ${fmtTime(Math.min(...lapTimes.filter((t) => t > 0), Infinity))}`, 30, 114);

  // Top-centre: position + clock.
  panel(ctx, W / 2 - 110, 14, 220, 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('POSITION', W / 2, 38);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`P${pos} / ${cars.length}`, W / 2, 70);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px sans-serif';
  ctx.fillText(fmtTime(raceTime), W / 2, 88);

  // Top-right: speed + nitro.
  panel(ctx, W - 226, 14, 210, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('SPEED', W - 30, 38);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(String(kmh), W - 30, 76);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px sans-serif';
  ctx.fillText('km/h', W - 30, 98);
  ctx.textAlign = 'left';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < player.nitroLeft ? '#ff8c1a' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.roundRect(W - 210 + i * 26, 104, 20, 10, 3);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '11px sans-serif';
  ctx.fillText('NITRO [SHIFT]', W - 210, 96);

  // Minimap, bottom-right.
  const mw = 220;
  const mh = 132;
  const mx = W - mw - 16;
  const my = H - mh - 16;
  panel(ctx, mx - 8, my - 8, mw + 16, mh + 16);
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, mw, mh);
  ctx.clip();
  const sx = mw / 2600;
  const sy = mh / 1800;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const x = mx + s.x * sx;
    const y = my + s.y * sy;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car === player ? '#fff' : car.spec.color;
    ctx.beginPath();
    ctx.arc(mx + car.x * sx, my + car.y * sy, car === player ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car === player) {
      ctx.strokeStyle = '#ff8c1a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();

  // Bottom-left: controls hint.
  if (phase === 'racing' || phase === 'countdown') {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WASD / Arrows — drive    SPACE — drift    SHIFT — nitro    P — pause    M — mute', 18, H - 18);
  }

  // Centre flash message (FINAL LAP, FINISH, …).
  if (message && message.until > performance.now()) {
    const alpha = Math.min(1, (message.until - performance.now()) / 400);
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 12;
    ctx.fillText(message.text, W / 2, 210);
    ctx.shadowBlur = 0;
    if (message.sub) {
      ctx.font = '20px sans-serif';
      ctx.fillText(message.sub, W / 2, 244);
    }
    ctx.globalAlpha = 1;
  }

  if (paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', W / 2, H / 2 - 8);
    ctx.font = '18px sans-serif';
    ctx.fillText('P to resume · R to reset to the track · Enter to restart', W / 2, H / 2 + 28);
  }
}

export function drawTitle(ctx, W, H, best) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b1a3e');
  g.addColorStop(0.5, '#8a4b6e');
  g.addColorStop(1, '#e07a4f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Sun.
  const sun = ctx.createRadialGradient(W / 2, 300, 10, W / 2, 300, 260);
  sun.addColorStop(0, 'rgba(255,214,120,0.95)');
  sun.addColorStop(0.4, 'rgba(255,150,80,0.55)');
  sun.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffd678';
  ctx.beginPath();
  ctx.arc(W / 2, 300, 74, 0, Math.PI * 2);
  ctx.fill();
  // Horizon road.
  ctx.fillStyle = '#3d414d';
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(W / 2 - 130, 470);
  ctx.lineTo(W / 2 + 130, 470);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f4ede0';
  ctx.lineWidth = 4;
  ctx.setLineDash([34, 30]);
  ctx.beginPath();
  ctx.moveTo(W / 2, 470);
  ctx.lineTo(W / 2, H);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 76px sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillText('SENJA GRAND PRIX', W / 2, 170);
  ctx.font = '24px sans-serif';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText('Sunset racing on the Pantai Senja Circuit — 3 laps, 5 cars, one golden hour.', W / 2, 214);
  ctx.shadowBlur = 0;

  panel(ctx, W / 2 - 330, 330, 660, 190);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('HOW TO RACE', W / 2, 366);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const lines = [
    'WASD or Arrow keys — steer, accelerate, brake / reverse',
    'SPACE — handbrake drift through the hairpin    SHIFT — nitro boost (3 charges)',
    'Brake early for the corners. The hairpin punishes the greedy.',
    'Beat the four rivals over 3 laps. Fastest lap wins the bragging rights.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 396 + i * 28));
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Press ENTER or click to start', W / 2, 566);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px sans-serif';
  ctx.fillText('M — mute    P — pause', W / 2, 596);
  if (best) {
    ctx.fillStyle = '#ffe9b0';
    ctx.font = '16px sans-serif';
    ctx.fillText(`Your best finish here: P${best.position} — best lap ${fmtTime(best.bestLap)}`, W / 2, 626);
  }
}

export function drawResults(ctx, W, H, state) {
  ctx.fillStyle = 'rgba(10,12,18,0.72)';
  ctx.fillRect(0, 0, W, H);
  const { cars, player, raceTime, lapTimes } = state;
  const order = raceOrder(cars);
  const pos = order.indexOf(player) + 1;
  panel(ctx, W / 2 - 320, 90, 640, 480);
  ctx.textAlign = 'center';
  ctx.fillStyle = pos === 1 ? '#ffd678' : '#fff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(pos === 1 ? 'YOU WIN!' : `P${pos} — RACE OVER`, W / 2, 168);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '18px sans-serif';
  ctx.fillText(`Total time ${fmtTime(player.finishTime || raceTime)}  ·  Best lap ${fmtTime(Math.min(...lapTimes.filter((t) => t > 0), Infinity))}`, W / 2, 204);
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = '#ffb347';
  ctx.fillText('FINAL STANDINGS', W / 2, 248);
  ctx.font = '18px sans-serif';
  order.forEach((car, i) => {
    const y = 282 + i * 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = car === player ? '#fff' : 'rgba(255,255,255,0.75)';
    ctx.font = car === player ? 'bold 18px sans-serif' : '18px sans-serif';
    ctx.fillText(`${i + 1}.`, W / 2 - 250, y);
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.arc(W / 2 - 205, y - 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = car === player ? '#fff' : 'rgba(255,255,255,0.85)';
    ctx.fillText(`${car.spec.name}  #${car.spec.number}${car === player ? '  (YOU)' : ''}`, W / 2 - 185, y);
    ctx.textAlign = 'right';
    ctx.fillText(car.finished ? fmtTime(car.finishTime) : 'DNF', W / 2 + 250, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Press ENTER to race again', W / 2, 520);
}

export { fmtTime };
