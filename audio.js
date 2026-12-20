/* =====================================================================
 * APEX GP — Procedural Web Audio Engine
 * Synthesizes F1 V6 turbo-hybrid engine roar, gear shifts, tire slip,
 * curb rumble, ERS whine, gantry beeps, pit guns & race chimes.
 * ===================================================================== */

(function () {
  class F1Audio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.ready = false;
      this.engineGain = null;
      this.osc1 = null;
      this.osc2 = null;
      this.oscWhine = null;
      this.engineFilter = null;
      this.screechGain = null;
      this.screechFilter = null;
      this.ersGain = null;
      this.ersOsc = null;
      this.curbTimer = 0;
      this.lastGear = 1;
    }

    init() {
      if (this.ready) {
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;

      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);

      // Engine bus
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = "lowpass";
      this.engineFilter.frequency.value = 900;
      this.engineFilter.Q.value = 2.6;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = "sawtooth";
      this.osc1.frequency.value = 110;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = "triangle";
      this.osc2.frequency.value = 220;

      this.oscWhine = this.ctx.createOscillator();
      this.oscWhine.type = "sine";
      this.oscWhine.frequency.value = 540;
      const whineGain = this.ctx.createGain();
      whineGain.gain.value = 0.10;

      this.osc1.connect(this.engineFilter);
      this.osc2.connect(this.engineFilter);
      this.oscWhine.connect(whineGain);
      whineGain.connect(this.engineGain);

      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);

      this.osc1.start();
      this.osc2.start();
      this.oscWhine.start();

      // ERS electric motor whine
      this.ersOsc = this.ctx.createOscillator();
      this.ersOsc.type = "sine";
      this.ersOsc.frequency.value = 600;
      this.ersGain = this.ctx.createGain();
      this.ersGain.gain.value = 0;
      this.ersOsc.connect(this.ersGain);
      this.ersGain.connect(this.master);
      this.ersOsc.start();

      // Noise buffer for tire screech / gravel / impacts
      const bufSize = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noiseSrc = this.ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuf;
      noiseSrc.loop = true;

      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = "bandpass";
      this.screechFilter.frequency.value = 1450;
      this.screechFilter.Q.value = 4.5;

      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;

      noiseSrc.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.master);
      noiseSrc.start();

      this.ready = true;
    }

    setMuted(m) {
      this.muted = m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.03);
      }
    }

    silenceEngine() {
      if (!this.ready || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.08);
      this.ersGain.gain.setTargetAtTime(0, now, 0.08);
    }

    update(dt, state) {
      if (!this.ready || !this.ctx) return;
      const now = this.ctx.currentTime;
      const { rpmNorm, gear, throttle, slip, surface, speedNorm, ersActive, drsActive, active } = state;

      if (!active) {
        this.silenceEngine();
        return;
      }

      const baseFreq = 72 + rpmNorm * 315 + (gear - 1) * 14;
      this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.025);
      this.osc2.frequency.setTargetAtTime(baseFreq * 1.995, now, 0.025);
      this.oscWhine.frequency.setTargetAtTime(420 + rpmNorm * 1350 + speedNorm * 400, now, 0.03);

      const cutoff = 520 + rpmNorm * 2200 + throttle * 900 + (drsActive ? 350 : 0);
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.04);

      const engLevel = 0.07 + throttle * 0.14 + rpmNorm * 0.09;
      this.engineGain.gain.setTargetAtTime(engLevel, now, 0.035);

      // Subtle shift pop
      if (gear !== this.lastGear) {
        if (gear > this.lastGear && throttle > 0.3) {
          this.playShiftPop();
        }
        this.lastGear = gear;
      }

      // ERS electric turbine
      if (ersActive && speedNorm > 0.08) {
        this.ersOsc.frequency.setTargetAtTime(820 + speedNorm * 950, now, 0.05);
        this.ersGain.gain.setTargetAtTime(0.06, now, 0.05);
      } else {
        this.ersGain.gain.setTargetAtTime(0, now, 0.08);
      }

      // Tire screech / gravel scrape
      if (surface === "gravel" || surface === "grass") {
        this.screechFilter.frequency.setTargetAtTime(surface === "gravel" ? 680 : 420, now, 0.05);
        this.screechFilter.Q.value = 1.2;
        this.screechGain.gain.setTargetAtTime(Math.min(0.16, speedNorm * 0.18), now, 0.05);
      } else {
        this.screechFilter.frequency.setTargetAtTime(1500 + slip * 350, now, 0.04);
        this.screechFilter.Q.value = 5.5;
        const sc = Math.max(0, slip - 0.18) * 0.24 * Math.min(1, speedNorm * 2);
        this.screechGain.gain.setTargetAtTime(Math.min(0.15, sc), now, 0.04);
      }

      // Curb rumble pulse
      if (surface === "curb" && speedNorm > 0.12) {
        this.curbTimer -= dt;
        if (this.curbTimer <= 0) {
          this.curbTimer = Math.max(0.032, 0.085 - speedNorm * 0.05);
          this.playCurbThump();
        }
      }
    }

    playShiftPop() {
      if (!this.ready || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.07);
    }

    playCurbThump() {
      if (!this.ready || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(78, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.035);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.045);
    }

    playTone(freq, dur, vol = 0.2, type = "sine", delay = 0) {
      if (!this.ready || !this.ctx || this.muted) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    playStartBeep() {
      this.playTone(520, 0.16, 0.22, "square");
    }

    playLightsOut() {
      this.playTone(980, 0.36, 0.26, "sawtooth");
    }

    playDrsToggle(on) {
      this.playTone(on ? 880 : 540, 0.09, 0.12, "triangle");
    }

    playImpact(strength = 0.5) {
      if (!this.ready || !this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 340 + strength * 400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(Math.min(0.32, 0.08 + strength * 0.24), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(now);
      src.stop(now + 0.2);
    }

    playPitGun() {
      if (!this.ready || !this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      [0, 0.42, 0.85, 1.28].forEach((d) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(1150, t + d);
        osc.frequency.linearRampToValueAtTime(1560, t + d + 0.18);
        g.gain.setValueAtTime(0.09, t + d);
        g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.22);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t + d);
        osc.stop(t + d + 0.24);
      });
    }

    playLapChime(fastest = false) {
      if (fastest) {
        this.playTone(660, 0.11, 0.18, "triangle", 0);
        this.playTone(880, 0.11, 0.18, "triangle", 0.09);
        this.playTone(1320, 0.22, 0.22, "triangle", 0.18);
      } else {
        this.playTone(620, 0.12, 0.14, "triangle", 0);
        this.playTone(840, 0.16, 0.16, "triangle", 0.09);
      }
    }

    playFinishFanfare(win) {
      const notes = win ? [523, 659, 784, 1046] : [440, 523, 659];
      notes.forEach((n, idx) => this.playTone(n, 0.28, 0.2, "triangle", idx * 0.11));
    }
  }

  window.F1Audio = new F1Audio();
})();
