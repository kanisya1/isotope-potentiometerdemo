/**
 * G1553: Isotope Potentiometer - Procedural Web Audio Synthesizer
 * Generates subtle laboratory UI clicks, harmonic hums, and alert chimes without external assets.
 */
window.G1553 = window.G1553 || {};

window.G1553.Audio = class AudioSystem {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freq, duration = 0.12, type = 'sine', volume = 0.08) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playPulse() {
    this.playTone(520, 0.18, 'triangle', 0.1);
    setTimeout(() => this.playTone(780, 0.22, 'sine', 0.08), 60);
  }

  playLockComplete() {
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.25, 'sine', 0.09), idx * 75);
    });
  }

  playBreach() {
    this.playTone(150, 0.35, 'sawtooth', 0.11);
    setTimeout(() => this.playTone(110, 0.45, 'sawtooth', 0.11), 150);
  }
};
