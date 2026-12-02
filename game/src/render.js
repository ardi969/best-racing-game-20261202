// Senja Grand Prix — everything you see: the sunset coast, the asphalt, the curbs,
// the cars, the smoke and sparks. The camera follows the player with a little
// lookahead so speed reads in the frame.

import { WORLD } from './config.js';

const SAND = '#d9a55f';
const SAND_DARK = '#c68f4b';
const GRASS = '#7d9b4e';
const ASPHALT = '#3d414d';
const ASPHALT_EDGE = '#f4ede0';
const SEA = '#2e6f8e';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  let decor = null;

  // Scatter the static dressing once per track: palms, tyre stacks, grandstands,
  // beach umbrellas. Deterministic, from the same seed every load.
  function buildDecor(track, rng) {
    const palms = [];
    const tyres = [];
    const umbrellas = [];
    for (let i = 0; i < 46; i += 1) {
      const x = 60 + rng() * (WORLD.width - 120);
      const y = 60 + rng() * (WORLD.height - 120);
      const near = track.samples.reduce((best, s, idx) => {
        const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        return d < best.d ? { d, idx } : best;
      }, { d: Infinity, idx: 0 });
      if (near.d < 130 * 130) continue;
      const r = rng();
      if (r < 0.55) palms.push({ x, y, s: 0.8 + rng() * 0.5 });
      else if (r < 0.8) tyres.push({ x, y });
      else umbrellas.push({ x, y, c: ['#e5484d', '#f4ede0', '#19b8a6'][Math.floor(rng() * 3)] });
    }
    return { palms, tyres, umbrellas };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTrackShape(track, halfWidth, fill) {
    ctx.beginPath();
    const { samples, count } = track;
    for (let i = 0; i < count; i += 1) {
      const s = samples[i];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      const x = s.x + nx * halfWidth;
      const y = s.y + ny * halfWidth;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = count - 1; i >= 0; i -= 1) {
      const s = samples[i];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      ctx.lineTo(s.x - nx * halfWidth, s.y - ny * halfWidth);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawCurbs(track) {
    // Red-white curbs only where the road actually turns, in short dashes.
    const { samples, count } = track;
    for (let i = 0; i < count; i += 8) {
      const c = Math.abs(samples[i].curve);
      if (c < 0.018) continue;
      const s = samples[i];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      const side = samples[i].curve > 0 ? 1 : -1;
      const w = track.halfWidth;
      const x1 = s.x + nx * side * (w - 2);
      const y1 = s.y + ny * side * (w - 2);
      const x2 = s.x + nx * side * (w + 10);
      const y2 = s.y + ny * side * (w + 10);
      ctx.strokeStyle = Math.floor(i / 8) % 2 === 0 ? '#e5484d' : '#f4ede0';
      ctx.lineWidth = 10;
      ctx.beginPath();
      const a = samples[(i + 4) % count];
      const ax = a.x + nx * side * (w + 4);
      const ay = a.y + ny * side * (w + 4);
      ctx.moveTo((x1 + x2) / 2, (y1 + y2) / 2);
      ctx.lineTo(ax, ay);
      ctx.stroke();
    }
  }

  function drawStartLine(track) {
    const s = track.samples[0];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const w = track.halfWidth;
    const rows = 2;
    const cols = 8;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const along = (r - 0.5) * 7;
        const across = -w + ((c + 0.5) / cols) * w * 2;
        const x = s.x + Math.cos(s.angle) * along + nx * across;
        const y = s.y + Math.sin(s.angle) * along + ny * across;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle);
        ctx.fillRect(-4, (-w * 2) / cols / 2, 8, (w * 2) / cols);
        ctx.restore();
      }
    }
  }

  function drawPalm(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(4, -14, 10, -20);
    ctx.stroke();
    ctx.strokeStyle = '#3f7a34';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(10, -20);
      ctx.quadraticCurveTo(10 + Math.cos(a) * 16, -20 + Math.sin(a) * 12, 10 + Math.cos(a) * 26, -20 + Math.sin(a) * 16 + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    roundRect(-19, -11 + 3, 40, 24, 8);
    ctx.fill();
    // Headlight wash ahead.
    const glow = ctx.createLinearGradient(18, 0, 90, 0);
    glow.addColorStop(0, 'rgba(255, 240, 180, 0.20)');
    glow.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.moveTo(16, -8);
    ctx.lineTo(90, -26);
    ctx.lineTo(90, 26);
    ctx.lineTo(16, 8);
    ctx.closePath();
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#16181d';
    ctx.fillRect(-13, -13, 9, 5);
    ctx.fillRect(-13, 8, 9, 5);
    ctx.fillRect(9, -13, 9, 5);
    ctx.fillRect(9, 8, 9, 5);
    // Body.
    ctx.fillStyle = car.spec.color;
    roundRect(-19, -11, 40, 22, 8);
    ctx.fill();
    ctx.fillStyle = car.spec.dark;
    roundRect(-19, -11, 40, 6, 3);
    ctx.fill();
    // Cabin + windshield.
    ctx.fillStyle = '#1d2733';
    roundRect(-4, -8, 13, 16, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,220,255,0.85)';
    roundRect(6, -7, 4, 14, 2);
    ctx.fill();
    // Spoiler and nose stripe.
    ctx.fillStyle = car.spec.dark;
    ctx.fillRect(-21, -12, 4, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-2, -2, 22, 4);
    // Number roundel.
    ctx.fillStyle = '#f4ede0';
    ctx.beginPath();
    ctx.arc(-8, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.spec.number), -8, 0.5);
    if (isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawParticles(particles) {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(220,220,220,${0.5 * a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(214,178,120,${0.45 * a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - a * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = `rgba(255,200,60,${a})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
        ctx.stroke();
      }
    }
  }

  return {
    buildDecor,
    setDecor(d) {
      decor = d;
    },
    render(state) {
      const { track, cars, player, particles, camera, phase, countdown } = state;
      ctx.clearRect(0, 0, W, H);
      // Warm sunset wash behind everything.
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#f7b267');
      sky.addColorStop(0.55, '#e07a4f');
      sky.addColorStop(1, '#8a4b6e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.translate(W / 2 - camera.x, H / 2 - camera.y);
      // Sea along the top edge of the world.
      ctx.fillStyle = SEA;
      ctx.fillRect(-400, -400, WORLD.width + 800, 330);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const y = -320 + i * 36;
        ctx.beginPath();
        for (let x = -300; x < WORLD.width + 300; x += 60) {
          const yy = y + Math.sin(x * 0.01 + i * 2) * 5;
          if (x === -300) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      // Sand.
      ctx.fillStyle = SAND;
      ctx.fillRect(-400, -70, WORLD.width + 800, WORLD.height + 470);
      // Grass infield patches.
      ctx.fillStyle = GRASS;
      for (const [gx, gy, gr] of [[700, 700, 150], [1700, 950, 170], [1150, 1250, 110], [2100, 1150, 130]]) {
        ctx.beginPath();
        ctx.ellipse(gx, gy, gr, gr * 0.7, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Speckles for texture.
      ctx.fillStyle = SAND_DARK;
      if (decor) {
        for (let i = 0; i < 90; i += 1) {
          const x = ((i * 397) % WORLD.width) + 20;
          const y = ((i * 211) % WORLD.height) + 20;
          ctx.fillRect(x, y, 3, 2);
        }
      }
      // Track: outer sand edge, asphalt, centre dashes.
      drawTrackShape(track, track.halfWidth + 14, '#b98a4e');
      drawTrackShape(track, track.halfWidth, ASPHALT);
      ctx.strokeStyle = ASPHALT_EDGE;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < track.count; i += 1) {
        const s = track.samples[i];
        const nx = Math.cos(s.angle + Math.PI / 2);
        const ny = Math.sin(s.angle + Math.PI / 2);
        const x = s.x + nx * (track.halfWidth - 4);
        const y = s.y + ny * (track.halfWidth - 4);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < track.count; i += 1) {
        const s = track.samples[i];
        const nx = Math.cos(s.angle + Math.PI / 2);
        const ny = Math.sin(s.angle + Math.PI / 2);
        const x = s.x - nx * (track.halfWidth - 4);
        const y = s.y - ny * (track.halfWidth - 4);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
      // Centre dashes.
      ctx.strokeStyle = 'rgba(244,237,224,0.55)';
      ctx.lineWidth = 3;
      ctx.setLineDash([26, 34]);
      ctx.beginPath();
      for (let i = 0; i < track.count; i += 1) {
        const s = track.samples[i];
        if (i === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      drawCurbs(track);
      drawStartLine(track);
      // Dressing.
      if (decor) {
        for (const t of decor.tyres) {
          ctx.fillStyle = '#22252c';
          ctx.beginPath();
          ctx.arc(t.x, t.y, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#3a3e48';
          ctx.beginPath();
          ctx.arc(t.x, t.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        for (const u of decor.umbrellas) {
          ctx.fillStyle = u.c;
          ctx.beginPath();
          ctx.arc(u.x, u.y, 12, Math.PI, 0);
          ctx.fill();
          ctx.fillRect(u.x - 1, u.y, 2, 10);
        }
        for (const p of decor.palms) drawPalm(p.x, p.y, p.s);
        // Grandstand on the start straight.
        ctx.fillStyle = '#5b4a68';
        ctx.fillRect(900, 1600, 420, 60);
        ctx.fillStyle = '#f4ede0';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PANTAI SENJA', 1110, 1630);
      }
      // Cars, back to front by progress so the leader draws on top.
      const ordered = [...cars].sort((a, b) => a.progress - b.progress);
      for (const car of ordered) drawCar(car, car === player);
      drawParticles(particles);
      ctx.restore();

      // Sunset vignette over the whole frame.
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
      vg.addColorStop(0, 'rgba(255,170,90,0)');
      vg.addColorStop(1, 'rgba(120,40,60,0.28)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);

      if (phase === 'countdown') {
        const lights = countdown.lights;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#1d2733';
        roundRect(W / 2 - 150, 150, 300, 84, 12);
        ctx.fill();
        for (let i = 0; i < 3; i += 1) {
          ctx.fillStyle = i < lights ? '#ff3b30' : '#3a3e48';
          ctx.beginPath();
          ctx.arc(W / 2 - 90 + i * 90, 192, 30, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.beginPath();
          ctx.arc(W / 2 - 90 + i * 90 - 8, 184, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(lights === 0 ? 'READY…' : lights === 3 ? 'GO!' : 'GET SET…', W / 2, 290);
      }
    },
  };
}
