// Synthesised sound: no audio files, everything is WebAudio oscillators and
// filtered noise, built on first user gesture. Engine hum follows speed, the
// skid is looped noise while a car slides, and the lights, lap and finish get
// short beeps and a little fanfare. M toggles mute.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);

      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();

      // Skid: white noise through a band-pass, gain driven by sliding.
      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise.buffer = buffer;
      noise.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0.0;
      noise.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      noise.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function beep(freq, when, dur, vol, type = 'sine') {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    // Call on any key or click so the browser allows audio.
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    // Engine pitch and volume follow the player's speed, 0..1.
    engine(speedRatio, racing) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(racing ? 0.05 + speedRatio * 0.06 : 0.0, t, 0.1);
      engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, t, 0.08);
    },
    // Skid noise while sliding, 0..1.
    skid(amount) {
      if (!ctx || muted) return;
      skidGain.gain.setTargetAtTime(Math.min(0.12, amount * 0.12), ctx.currentTime, 0.05);
    },
    light() { beep(440, 0, 0.12, 0.25, 'square'); },
    go() { beep(880, 0, 0.35, 0.3, 'square'); },
    lap() { beep(660, 0, 0.1, 0.25); beep(990, 0.1, 0.18, 0.25); },
    scrape() { beep(180, 0, 0.08, 0.18, 'sawtooth'); },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.14, 0.3, 0.28, 'triangle'));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
  };
}
