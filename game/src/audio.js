// All sound is synthesised: a puttering engine, wind, and the ring
// chime that climbs a scale as a combo chain grows. No audio files.

const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return true;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();

    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    // Looping filtered noise for slipstream wind.
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(ctx.destination);
    wind.start();
    return true;
  }

  function tone(freq, when, length, volume, type = "sine") {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(when);
    osc.stop(when + length + 0.05);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    update(plane) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + plane.throttle * 74 + plane.speed * 0.22, t, 0.08);
      engineGain.gain.setTargetAtTime(0.015 + plane.throttle * 0.05, t, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.09, plane.speed / 1400), t, 0.15);
    },
    // Combo chime: each chained ring climbs one rung of the scale,
    // with a soft harmony note underneath.
    ring(combo, kind) {
      if (!ensure() || muted) return;
      const step = SCALE[Math.min(combo, SCALE.length - 1)];
      const now = ctx.currentTime;
      tone(step, now, 0.65, 0.16, "triangle");
      tone(step * 2, now, 0.4, 0.05);
      if (kind === "centre") tone(step * 1.5, now + 0.07, 0.55, 0.1, "triangle");
      if (kind === "rim") tone(step * 0.75, now + 0.05, 0.35, 0.07, "triangle");
    },
    missed() {
      if (!ensure() || muted) return;
      tone(196, ctx.currentTime, 0.3, 0.08, "triangle");
    },
    parcel() {
      if (!ensure() || muted) return;
      const now = ctx.currentTime;
      tone(659.25, now, 0.3, 0.12, "triangle");
      tone(987.77, now + 0.1, 0.45, 0.12, "triangle");
    },
    thud(hard) {
      if (!ensure() || muted) return;
      tone(hard ? 58 : 82, ctx.currentTime, 0.4, hard ? 0.3 : 0.16, "sine");
    },
    fanfare() {
      if (!ensure() || muted) return;
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, now + i * 0.13, 0.7, 0.13, "triangle"));
    },
  };
}
