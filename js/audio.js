export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.osc1 = null;
    this.osc2 = null;
    this.oscSub = null;
    this.subGainNode = null;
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

    // Car-specific acoustic profile
    this.profile = {
      baseFreq: 52,
      maxFreqAdd: 215,
      harmonicMult: 1.505,
      subGain: 0.36,
      turboGain: 0.04,
      wave: 'sawtooth'
    };
  }

  setCarProfile(profile) {
    if (!profile) return;
    this.profile = { ...this.profile, ...profile };
    if (this.osc1 && profile.wave) {
      this.osc1.type = profile.wave;
    }
    if (this.subGainNode && this.ctx) {
      this.subGainNode.gain.setTargetAtTime(this.profile.subGain, this.ctx.currentTime, 0.08);
    }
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
      this.master.gain.value = this.muted ? 0 : 0.24;
      this.master.connect(this.ctx.destination);

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 320;
      this.engineFilter.Q.value = 2.6;
      this.engineFilter.connect(this.master);

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = this.profile.wave || 'sawtooth';
      this.osc1.frequency.value = this.profile.baseFreq;
      const g1 = this.ctx.createGain();
      g1.gain.value = 0.40;
      this.osc1.connect(g1);
      g1.connect(this.engineFilter);

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = this.profile.baseFreq * this.profile.harmonicMult;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.34;
      this.osc2.connect(g2);
      g2.connect(this.engineFilter);

      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'sine';
      this.oscSub.frequency.value = this.profile.baseFreq * 0.5;
      this.subGainNode = this.ctx.createGain();
      this.subGainNode.gain.value = this.profile.subGain;
      this.oscSub.connect(this.subGainNode);
      this.subGainNode.connect(this.engineFilter);

      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 950;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.master);

      // Shared white-noise buffer for tire screech & wind
      const bufLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

      const screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechBp = this.ctx.createBiquadFilter();
      screechBp.type = 'bandpass';
      screechBp.frequency.value = 1420;
      screechBp.Q.value = 6.2;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      screechSrc.connect(screechBp);
      screechBp.connect(this.screechGain);
      this.screechGain.connect(this.master);

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windLp = this.ctx.createBiquadFilter();
      windLp.type = 'bandpass';
      windLp.frequency.value = 480;
      windLp.Q.value = 0.7;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(windLp);
      windLp.connect(this.windGain);
      this.windGain.connect(this.master);

      this.curbOsc = this.ctx.createOscillator();
      this.curbOsc.type = 'square';
      this.curbOsc.frequency.value = 40;
      const curbLp = this.ctx.createBiquadFilter();
      curbLp.type = 'lowpass';
      curbLp.frequency.value = 115;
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

  update({ rpmRatio, throttleAxis, slip, kmh, onCurb, nitro, gear }) {
    if (!this.started || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const p = this.profile;
    const baseFreq = p.baseFreq + rpmRatio * p.maxFreqAdd + (nitro ? 22 : 0);
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.055);
    this.osc2.frequency.setTargetAtTime(baseFreq * p.harmonicMult, now, 0.055);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.055);

    this.engineFilter.frequency.setTargetAtTime(
      240 + rpmRatio * 1750 + throttleAxis * 560 + (nitro ? 850 : 0),
      now,
      0.065
    );

    const turboLevel = throttleAxis * Math.max(0, (rpmRatio - 0.3) * p.turboGain * 1.4) + (nitro ? 0.075 : 0);
    this.turboOsc.frequency.setTargetAtTime(780 + rpmRatio * 2200 + (nitro ? 700 : 0), now, 0.07);
    this.turboGain.gain.setTargetAtTime(turboLevel, now, 0.07);

    this.screechGain.gain.setTargetAtTime(Math.min(0.2, slip * 0.22), now, 0.06);

    const windLevel = Math.max(0, Math.min(0.15, ((kmh - 130) / 210) * 0.15));
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.09);

    const curbLevel = onCurb && kmh > 20 ? Math.min(0.24, (kmh / 190) * 0.22) : 0;
    this.curbOsc.frequency.setTargetAtTime(22 + Math.min(52, kmh * 0.2), now, 0.05);
    this.curbGain.gain.setTargetAtTime(curbLevel, now, 0.05);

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
      osc.frequency.setValueAtTime(isUpshift ? 132 : 90, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.09);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.11);
    } catch {}
  }

  collisionThud(intensity = 0.6) {
    if (!this.started || !this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(105, now);
      osc.frequency.exponentialRampToValueAtTime(24, now + 0.18);
      gain.gain.setValueAtTime(Math.min(0.42, 0.18 + intensity * 0.24), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.22);
    } catch {}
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
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.24, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }
}
