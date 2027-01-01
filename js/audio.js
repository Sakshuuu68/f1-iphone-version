(function () {
  'use strict';

  function createNoiseBuffer(ctx, seconds, kind) {
    var length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    if (kind === 'pink') {
      var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (var i = 0; i < length; i++) {
        var white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
      }
    } else {
      for (var j = 0; j < length; j++) {
        data[j] = Math.random() * 2 - 1;
      }
    }
    return buffer;
  }

  function ApexAudio() {
    this.ctx = null;
    this.enabled = true;
    this.soundVolume = 0.85;
    this.musicVolume = 0.35;
    this.started = false;

    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;

    // Engine voice (modern V6 hybrid + sub rumble + subtle turbo whine)
    this.osc1 = null;
    this.osc2 = null;
    this.oscSub = null;
    this.oscTurbo = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.turboGain = null;

    // Continuous ambience voices
    this.screechFilter = null;
    this.screechGain = null;
    this.brakeFilter = null;
    this.brakeGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.crowdFilter = null;
    this.crowdGain = null;
    this.rainFilter = null;
    this.rainGain = null;

    // Subtle music pulse nodes
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicActive = false;

    this.lastGear = 1;
    this.shiftDip = 0;
    this.lastImpactAt = 0;
    this.noiseBuf = null;
    this.pinkBuf = null;
  }

  ApexAudio.prototype.init = function () {
    if (this.started) return;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();

      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 1.0 : 0.0;
      this.master.connect(this.ctx.destination);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.30 * this.soundVolume;
      this.sfxBus.connect(this.master);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.14 * this.musicVolume;
      this.musicBus.connect(this.master);

      this.noiseBuf = createNoiseBuffer(this.ctx, 2.0, 'white');
      this.pinkBuf = createNoiseBuffer(this.ctx, 2.5, 'pink');

      // 1. Engine (sawtooth + triangle harmonic + low sub + turbo whistler)
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'bandpass';
      this.engineFilter.frequency.value = 340;
      this.engineFilter.Q.value = 1.6;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 90;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 180;

      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'sine';
      this.oscSub.frequency.value = 48;

      var subGain = this.ctx.createGain();
      subGain.gain.value = 0.38;

      this.osc1.connect(this.engineFilter);
      this.osc2.connect(this.engineFilter);
      this.oscSub.connect(subGain);
      subGain.connect(this.engineGain);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.sfxBus);

      this.oscTurbo = this.ctx.createOscillator();
      this.oscTurbo.type = 'sine';
      this.oscTurbo.frequency.value = 1800;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0.0;
      this.oscTurbo.connect(this.turboGain);
      this.turboGain.connect(this.sfxBus);

      // 2. Tyre screech (filtered white noise)
      var screechSrc = this.ctx.createBufferSource();
      screechSrc.buffer = this.noiseBuf;
      screechSrc.loop = true;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1480;
      this.screechFilter.Q.value = 5.5;
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0.0;
      screechSrc.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.sfxBus);

      // 3. Carbon brake hiss
      var brakeSrc = this.ctx.createBufferSource();
      brakeSrc.buffer = this.noiseBuf;
      brakeSrc.loop = true;
      this.brakeFilter = this.ctx.createBiquadFilter();
      this.brakeFilter.type = 'highpass';
      this.brakeFilter.frequency.value = 2200;
      this.brakeGain = this.ctx.createGain();
      this.brakeGain.gain.value = 0.0;
      brakeSrc.connect(this.brakeFilter);
      this.brakeFilter.connect(this.brakeGain);
      this.brakeGain.connect(this.sfxBus);

      // 4. Wind ambience
      var windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.pinkBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 420;
      this.windFilter.Q.value = 0.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.sfxBus);

      // 5. Crowd stadium roar
      var crowdSrc = this.ctx.createBufferSource();
      crowdSrc.buffer = this.pinkBuf;
      crowdSrc.loop = true;
      this.crowdFilter = this.ctx.createBiquadFilter();
      this.crowdFilter.type = 'bandpass';
      this.crowdFilter.frequency.value = 680;
      this.crowdFilter.Q.value = 0.8;
      this.crowdGain = this.ctx.createGain();
      this.crowdGain.gain.value = 0.0;
      crowdSrc.connect(this.crowdFilter);
      this.crowdFilter.connect(this.crowdGain);
      this.crowdGain.connect(this.sfxBus);

      // 6. Rain ambience
      var rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuf;
      rainSrc.loop = true;
      this.rainFilter = this.ctx.createBiquadFilter();
      this.rainFilter.type = 'lowpass';
      this.rainFilter.frequency.value = 2600;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0;
      rainSrc.connect(this.rainFilter);
      this.rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.sfxBus);

      this.osc1.start();
      this.osc2.start();
      this.oscSub.start();
      this.oscTurbo.start();
      screechSrc.start();
      brakeSrc.start();
      windSrc.start();
      crowdSrc.start();
      rainSrc.start();

      this.started = true;
      this._startMusicLoop();
    } catch (e) {
      this.started = false;
    }
  };

  ApexAudio.prototype._startMusicLoop = function () {
    var self = this;
    if (this.musicTimer) return;
    // Subtle dark-synth motorsport bass/arpeggio pulse (120 BPM eighth notes)
    var notes = [110, 110, 130.81, 110, 146.83, 110, 130.81, 98];
    this.musicTimer = setInterval(function () {
      if (!self.started || !self.ctx || !self.enabled || self.musicVolume <= 0.01 || !self.musicActive) return;
      if (self.ctx.state !== 'running') return;
      try {
        var now = self.ctx.currentTime;
        var freq = notes[self.musicStep % notes.length];
        self.musicStep++;
        var osc = self.ctx.createOscillator();
        var flt = self.ctx.createBiquadFilter();
        var g = self.ctx.createGain();
        osc.type = self.musicStep % 4 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(420, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.24, now + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(flt);
        flt.connect(g);
        g.connect(self.musicBus);
        osc.start(now);
        osc.stop(now + 0.24);
      } catch (_) {}
    }, 250);
  };

  ApexAudio.prototype.setEnabled = function (enabled) {
    this.enabled = !!enabled;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 1.0 : 0.0, this.ctx.currentTime, 0.05);
    }
  };

  ApexAudio.prototype.setSoundVolume = function (vol) {
    this.soundVolume = Math.max(0, Math.min(1, typeof vol === 'number' ? vol : 0.85));
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(0.30 * this.soundVolume, this.ctx.currentTime, 0.05);
    }
  };

  ApexAudio.prototype.setMusicVolume = function (vol) {
    this.musicVolume = Math.max(0, Math.min(1, typeof vol === 'number' ? vol : 0.35));
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(0.14 * this.musicVolume, this.ctx.currentTime, 0.05);
    }
  };

  ApexAudio.prototype.resume = function () {
    if (!this.started) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
  };

  ApexAudio.prototype.update = function (rpm, throttle, speedKmh, gear, active, extras) {
    extras = extras || {};
    this.musicActive = extras.musicActive !== undefined ? !!extras.musicActive : true;

    if (!this.started || !this.ctx || !this.enabled) return;
    var now = this.ctx.currentTime;

    var wetness = Math.max(0, Math.min(1, extras.wetness || 0));
    var rainTarget = wetness * (active ? 0.22 : 0.14);
    if (this.rainGain) this.rainGain.gain.setTargetAtTime(rainTarget, now, 0.25);

    if (!active) {
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0.0, now, 0.08);
      if (this.turboGain) this.turboGain.gain.setTargetAtTime(0.0, now, 0.08);
      if (this.screechGain) this.screechGain.gain.setTargetAtTime(0.0, now, 0.08);
      if (this.brakeGain) this.brakeGain.gain.setTargetAtTime(0.0, now, 0.08);
      if (this.windGain) this.windGain.gain.setTargetAtTime(0.0, now, 0.12);
      if (this.crowdGain) this.crowdGain.gain.setTargetAtTime(extras.crowdLevel ? extras.crowdLevel * 0.10 : 0.02, now, 0.25);
      return;
    }

    var normRpm = Math.max(0, Math.min(1, (rpm - 3500) / 11500));
    var baseFreq = 92 + normRpm * 355 + Math.min(speedKmh, 340) * 0.14;
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.028);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.994, now, 0.028);
    this.oscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.035);
    this.engineFilter.frequency.setTargetAtTime(280 + normRpm * 1650 + throttle * 420, now, 0.035);

    // Subtle turbo spool whine at high RPM & throttle
    this.oscTurbo.frequency.setTargetAtTime(1600 + normRpm * 3100, now, 0.06);
    this.turboGain.gain.setTargetAtTime(throttle * normRpm * 0.042, now, 0.06);

    // Gear shift bark/cut
    var gainTarget = 0.22 + throttle * 0.34 + normRpm * 0.24;
    if (gear !== this.lastGear && gear > 0) {
      this.shiftDip = 1.0;
      this._playShiftPop(gear > this.lastGear);
      this.lastGear = gear;
    }
    if (this.shiftDip > 0.02) {
      gainTarget *= (1.0 - this.shiftDip * 0.55);
      this.shiftDip *= 0.80;
    }
    this.engineGain.gain.setTargetAtTime(gainTarget, now, 0.028);

    // Tyre screech / wet slide hiss
    var slip = Math.abs(extras.lateralSpeedMs || 0);
    var brake = extras.brake || 0;
    var speedMs = speedKmh / 3.6;
    var screechIntensity = 0;
    if (speedMs > 8) {
      screechIntensity = Math.min(1, Math.max(0, (slip - 1.6) / 6.5) + (brake > 0.65 && speedMs > 18 ? 0.35 : 0));
    }
    var screechFreq = wetness > 0.35 ? 950 + slip * 45 : 1380 + normRpm * 360 + slip * 32;
    this.screechFilter.frequency.setTargetAtTime(screechFreq, now, 0.06);
    this.screechFilter.Q.setTargetAtTime(wetness > 0.35 ? 1.4 : 5.8, now, 0.08);
    this.screechGain.gain.setTargetAtTime(screechIntensity * (wetness > 0.35 ? 0.14 : 0.16), now, 0.05);

    // Carbon brake hiss under hard deceleration
    var brakeHiss = (brake > 0.25 && speedMs > 14) ? Math.min(1, brake * (speedMs / 65)) : 0;
    this.brakeGain.gain.setTargetAtTime(brakeHiss * 0.09, now, 0.05);

    // Aerodynamic wind rush
    var windLevel = Math.min(1, speedKmh / 310);
    this.windFilter.frequency.setTargetAtTime(280 + windLevel * 1250, now, 0.08);
    this.windGain.gain.setTargetAtTime(windLevel * windLevel * 0.22, now, 0.08);

    // Stadium crowd cheer swell near start/finish straight
    var crowd = Math.max(0.08, Math.min(1, extras.crowdLevel || 0.15));
    this.crowdGain.gain.setTargetAtTime(crowd * 0.14, now, 0.18);
  };

  ApexAudio.prototype._playShiftPop = function (upshift) {
    if (!this.started || !this.ctx || !this.enabled || !this.noiseBuf) return;
    try {
      var now = this.ctx.currentTime;
      var src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      var flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(upshift ? 420 : 280, now);
      flt.Q.value = 1.4;
      var g = this.ctx.createGain();
      g.gain.setValueAtTime(upshift ? 0.28 : 0.20, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.sfxBus);
      src.start(now);
      src.stop(now + 0.10);
    } catch (_) {}
  };

  ApexAudio.prototype.playCountdownBeep = function (isGo) {
    if (!this.started || !this.ctx || !this.enabled) return;
    try {
      var now = this.ctx.currentTime;
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = isGo ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
      if (isGo) osc.frequency.exponentialRampToValueAtTime(1175, now + 0.18);
      var dur = isGo ? 0.42 : 0.16;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(isGo ? 0.34 : 0.24, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (_) {}
  };

  ApexAudio.prototype.playFinishChime = function () {
    if (!this.started || !this.ctx || !this.enabled) return;
    try {
      var now = this.ctx.currentTime;
      var notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (f, i) {
        var t = now + i * 0.09;
        var osc = this.ctx.createOscillator();
        var g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.22, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        osc.connect(g);
        g.connect(this.sfxBus);
        osc.start(t);
        osc.stop(t + 0.38);
      }, this);
    } catch (_) {}
  };

  ApexAudio.prototype.playImpact = function (strength) {
    if (!this.started || !this.ctx || !this.enabled) return;
    var nowMs = performance.now();
    if (nowMs - this.lastImpactAt < 180) return;
    this.lastImpactAt = nowMs;

    try {
      var now = this.ctx.currentTime;
      // Low chassis thud
      var osc = this.ctx.createOscillator();
      var g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
      var amp = Math.min(0.65, 0.16 + strength * 0.45);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.19);

      // Debris crunch burst
      if (this.noiseBuf) {
        var nSrc = this.ctx.createBufferSource();
        nSrc.buffer = this.noiseBuf;
        var nFlt = this.ctx.createBiquadFilter();
        nFlt.type = 'lowpass';
        nFlt.frequency.setValueAtTime(1100, now);
        var nG = this.ctx.createGain();
        nG.gain.setValueAtTime(Math.min(0.45, 0.08 + strength * 0.32), now);
        nG.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        nSrc.connect(nFlt);
        nFlt.connect(nG);
        nG.connect(this.sfxBus);
        nSrc.start(now);
        nSrc.stop(now + 0.16);
      }
    } catch (_) {}
  };

  window.ApexAudio = ApexAudio;
})();
