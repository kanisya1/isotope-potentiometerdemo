/**
 * G1553: Isotope Potentiometer - Procedural Web Audio Synthesizer
 * Generates subtle laboratory UI clicks, harmonic hums, and alert chimes without external assets.
 */
window.G1553 = window.G1553 || {};

window.G1553.Audio = class AudioSystem {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterVolume = 1.0;
    this.musicStarted = false;
    this.musicGain = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.musicStarted) {
      this.startMusic();
    }
  }

  startMusic() {
    if (!this.ctx || this.musicStarted) return;
    this.musicStarted = true;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.setValueAtTime(this.muted ? 0 : 0.025 * this.masterVolume, this.ctx.currentTime);
    this.musicGain.connect(this.ctx.destination);

    // Subtle futuristic laboratory ambient drone
    [55, 110.5].forEach((freq) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      osc.connect(this.musicGain);
      osc.start();
    });
  }

  setVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setValueAtTime(
        this.muted ? 0 : 0.025 * this.masterVolume,
        this.ctx.currentTime
      );
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setValueAtTime(
        this.muted ? 0 : 0.025 * this.masterVolume,
        this.ctx.currentTime
      );
    }
    return this.muted;
  }

  playTone(freq, duration = 0.12, type = 'sine', volume = 0.08) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume * this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };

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
