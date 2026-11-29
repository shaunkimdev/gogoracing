export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.osc1 = null;
    this.osc2 = null;
    this.oscSub = null;
    this.turboOsc = null;
    this.turboGain = null;
    this.engineFilter = null;
    this.screechGain = null;
    this.windGain = null;
    this.curbOsc = null;
    this.curbGain = null;
    this.muted = false;
    this.started = false;
    this.lastGear = 1;
  }

  init() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.26;
      this.master.connect(this.ctx.destination);

      // Engine harmonic filter
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 340;
      this.engineFilter.Q.value = 3.0;
      this.engineFilter.connect(this.master);

      // Primary sawtooth growl
      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 54;
      const g1 = this.ctx.createGain();
      g1.gain.value = 0.42;
      this.osc1.connect(g1);
      g1.connect(this.engineFilter);

      // Upper V10 harmonic
      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 108;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.34;
      this.osc2.connect(g2);
      g2.connect(this.engineFilter);

      // Sub-bass rumble
      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'sine';
      this.oscSub.frequency.value = 27;
      const gSub = this.ctx.createGain();
      gSub.gain.value = 0.38;
      this.oscSub.connect(gSub);
      gSub.connect(this.engineFilter);

      // Turbo / DRS whine
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 950;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.master);

      // Shared white-noise buffer for tire screech & wind rush
      const bufLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

      // Tire screech
      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechBp = this.ctx.createBiquadFilter();
      screechBp.type = 'bandpass';
      screechBp.frequency.value = 1480;
      screechBp.Q.value = 6.0;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechSrc.connect(screechBp);
      screechBp.connect(this.screechGain);
      this.screechGain.connect(this.master);

      // High-speed aerodynamic wind rush
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windLp = this.ctx.createBiquadFilter();
      windLp.type = 'bandpass';
      windLp.frequency.value = 520;
      windLp.Q.value = 0.8;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(windLp);
      windLp.connect(this.windGain);
      this.windGain.connect(this.master);

      // FIA Curb rumble oscillator
      this.curbOsc = this.ctx.createOscillator();
      this.curbOsc.type = 'square';
      this.curbOsc.frequency.value = 42;
      const curbLp = this.ctx.createBiquadFilter();
      curbLp.type = 'lowpass';
      curbLp.frequency.value = 120;
      this.curbGain = this.ctx.createGain();
      this.curbGain.gain.value = 0;
      this.curbOsc.connect(curbLp);
      curbLp.connect(this.curbGain);
      this.curbGain.connect(this.master);

      this.osc1.start();
      this.osc2.start();
      this.oscSub.start();
      this.turboOsc.start();
      screechSrc.start();
      windSrc.start();
      this.curbOsc.start();
      this.started = true;
    } catch {
      // Audio unavailable
    }
  }

  update({ rpmRatio, throttle, slip, kmh, onCurb, nitro, gear }) {
    if (!this.started || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const baseFreq = 44 + rpmRatio * 205 + (nitro ? 24 : 0);
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.035);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.505, now, 0.035);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.035);
    this.engineFilter.frequency.setTargetAtTime(
      260 + rpmRatio * 1900 + (throttle ? 550 : 0) + (nitro ? 900 : 0),
      now,
      0.045
    );

    // Turbo spool whine
    const turboLevel = throttle ? Math.max(0, (rpmRatio - 0.35) * 0.065) + (nitro ? 0.08 : 0) : 0;
    this.turboOsc.frequency.setTargetAtTime(800 + rpmRatio * 2100 + (nitro ? 700 : 0), now, 0.06);
    this.turboGain.gain.setTargetAtTime(turboLevel, now, 0.06);

    // Tire screech
    this.screechGain.gain.setTargetAtTime(Math.min(0.22, slip * 0.25), now, 0.05);

    // Wind rush above 140 km/h
    const windLevel = Math.max(0, Math.min(0.16, ((kmh - 120) / 200) * 0.16));
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);

    // Curb rumble
    const curbLevel = onCurb && kmh > 18 ? Math.min(0.28, (kmh / 180) * 0.25) : 0;
    this.curbOsc.frequency.setTargetAtTime(24 + Math.min(55, kmh * 0.22), now, 0.04);
    this.curbGain.gain.setTargetAtTime(curbLevel, now, 0.04);

    // Gear shift exhaust pop
    if (gear !== this.lastGear && typeof gear === 'number' && typeof this.lastGear === 'number') {
      this.shiftPop(gear > this.lastGear);
    }
    this.lastGear = gear;
  }

  shiftPop(isUpshift) {
    if (!this.started || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isUpshift ? 140 : 95, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.11);
    } catch {
      // ignore
    }
  }

  collisionThud(intensity = 0.6) {
    if (!this.started || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(26, now + 0.18);
      gain.gain.setValueAtTime(Math.min(0.45, 0.2 + intensity * 0.25), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.22);
    } catch {
      // ignore
    }
  }

  beep(freq, dur = 0.16) {
    if (this.muted) return;
    if (!this.started) this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // ignore
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.26, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }
}
