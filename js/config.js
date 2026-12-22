/**
 * G1553: Isotope Potentiometer - Global Configuration & Constants
 * Organized for extensibility with future lab modules, upgrades, and telemetry.
 */
window.G1553 = window.G1553 || {};

window.G1553.CONFIG = {
  GAME_TITLE: 'G1553: ISOTOPE POTENTIOMETER',
  COLORS: {
    bg: '#050811',
    grid: 'rgba(0, 240, 255, 0.06)',
    gridAccent: 'rgba(0, 240, 255, 0.14)',
    cyan: '#00f0ff',
    teal: '#00b4d8',
    amber: '#ffb703',
    green: '#39ff14',
    danger: '#ff2a5f',
    text: '#e6f1ff',
    textDim: '#7f92b0',
    panelBg: 'rgba(10, 18, 34, 0.85)',
  },
  PHYSICS: {
    DIAL_SENSITIVITY: 0.0045,
    KEY_DIAL_SPEED: 0.65,        // units per second
    STABILITY_MAX: 100,
    PULSE_COOLDOWN: 5.0,         // seconds
    PULSE_STABILITY_BOOST: 14,
  },
  // Feature flags for future gameplay expansions
  FEATURES: {
    ENABLE_UPGRADES: false,
    ENABLE_TELEMETRY_LOG: false,
    ENABLE_CUSTOM_ISOTOPES: false,
  }
};
