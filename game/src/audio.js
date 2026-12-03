// Synthesised sound only: an engine hum that follows the player's speed,
// tyre noise on a drift, countdown beeps and a finish jingle. No audio files.
'use strict';

function rcMakeAudio() {
  const audio = {
    ctx: null,
    master: null,
    engineOsc1: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    muted: false,
    started: false,
  };

  /** Build the graph on the first user gesture (browsers require one). */
  audio.ensure = function ensure() {
    if (audio.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      audio.ctx = ctx;
      audio.master = ctx.createGain();
      audio.master.gain.value = audio.muted ? 0 : 0.5;
      audio.master.connect(ctx.destination);
      // Engine: two detuned saws through a low-pass filter.
      audio.engineOsc1 = ctx.createOscillator();
      audio.engineOsc1.type = 'sawtooth';
      audio.engineOsc2 = ctx.createOscillator();
      audio.engineOsc2.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      audio.engineGain = ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc1.connect(filter);
      audio.engineOsc2.connect(filter);
      filter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc1.start();
      audio.engineOsc2.start();
      // Skid: looped noise through a band-pass filter.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 800;
      audio.skidGain = ctx.createGain();
      audio.skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(audio.skidGain);
      audio.skidGain.connect(audio.master);
      noise.start();
      audio.started = true;
    } catch (err) {
      audio.started = false;
    }
  };

  /** Call every frame: engine pitch follows speed, skid follows drifting. */
  audio.update = function update(speed, maxSpeed, drifting, offTrack) {
    if (!audio.started || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    const f = 55 + (Math.abs(speed) / maxSpeed) * 165;
    audio.engineOsc1.frequency.setTargetAtTime(f, t, 0.05);
    audio.engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, t, 0.05);
    audio.engineGain.gain.setTargetAtTime(0.05 + (Math.abs(speed) / maxSpeed) * 0.05, t, 0.08);
    const skid = drifting || offTrack ? 0.11 : 0;
    audio.skidGain.gain.setTargetAtTime(skid, t, 0.06);
  };

  /** One short beep. */
  audio.beep = function beep(freq, when, dur) {
    if (!audio.started || !audio.ctx) return;
    try {
      const osc = audio.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = audio.ctx.createGain();
      gain.gain.setValueAtTime(0.22, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
      osc.connect(gain);
      gain.connect(audio.master);
      osc.start(when);
      osc.stop(when + dur + 0.02);
    } catch (err) { /* sound is optional */ }
  };

  audio.countdownBeep = function countdownBeep(final) {
    if (!audio.ctx) return;
    audio.beep(final ? 1318 : 880, audio.ctx.currentTime, final ? 0.5 : 0.22);
  };

  audio.jingle = function jingle() {
    if (!audio.ctx) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, i) => audio.beep(freq, audio.ctx.currentTime + i * 0.13, 0.3));
  };

  audio.toggleMute = function toggleMute() {
    audio.muted = !audio.muted;
    if (audio.master && audio.ctx) {
      audio.master.gain.setTargetAtTime(audio.muted ? 0 : 0.5, audio.ctx.currentTime, 0.02);
    }
    return audio.muted;
  };

  return audio;
}
