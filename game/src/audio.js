// Senja Grand Prix — all sound is synthesized with WebAudio: no audio files, no
// network. Engine hum follows speed, tyres hiss on a drift, beeps count the start.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let master = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // Engine: two detuned saws through a lowpass, pitch follows speed.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();
      // Skid: looped noise through a bandpass.
      const len = ctx.sampleRate * 1;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      band.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(master);
      noise.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, dur, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, ctx.currentTime + when);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    // Call from any user gesture; browsers block audio before one.
    unlock() {
      if (ensure() && ctx.state === 'suspended') void ctx.resume();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    // Per-frame engine + skid levels, from the player car.
    update(speedRatio, drifting, offTrack, racing) {
      if (!ctx || !started) return;
      const t = ctx.currentTime;
      const rpm = 55 + speedRatio * 175 + (drifting ? 22 : 0);
      engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
      engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.055 + speedRatio * 0.05 : 0, t, 0.1);
      const skid = drifting ? 0.11 : offTrack ? 0.05 : 0;
      skidGain.gain.setTargetAtTime(skid, t, 0.08);
    },
    countdownBeep(final) {
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 0.25);
    },
    lapBeep() {
      beep(660, 0, 0.12, 0.2);
      beep(990, 0.1, 0.2, 0.2);
    },
    finishJingle() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.3, 0.22));
    },
  };
}
