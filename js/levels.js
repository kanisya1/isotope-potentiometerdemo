/**
 * G1553: Isotope Potentiometer - Level Definitions
 * Each level defines isotope parameters, drift behavior, target bands, and win conditions.
 */
window.G1553 = window.G1553 || {};

window.G1553.LEVELS = [
  {
    id: 1,
    code: 'SECTOR 01',
    name: 'Calibration Chamber',
    isotope: 'Isotope-1553A',
    description: 'Guided tutorial: Align the potentiometer wiper to power both twin motors and activate all 3 containment rings.',
    dualChannel: false,
    timeLimit: 60,
    lockDuration: 10.0,          // seconds of resonance needed to lock
    toleranceVoltage: 0.16,
    toleranceFreq: 1.0,          // ignored when dualChannel is false
    driftSpeed: 0.04,
    driftOscillation: 0.15,
    thermalSpikeInterval: 0,     // no thermal spikes in tutorial
    stabilityDrainRate: 3.6,     // gentle drain in tutorial (~40% reduced)
    stabilityRecoverRate: 8,     // fast recovery when aligned
    coreColor: '#00f0ff',
    puzzles: [
      { label: 'STEP 1: 50/50 MOTOR SPLIT', targetV: 0.50, targetF: 0.50 },
      { label: 'STEP 2: ACTIVATE ALL 3 RINGS', targetV: 0.35, targetF: 0.50 }
    ],
    theme: {
      name: 'Cryo-Calibration Bay',
      bgTop: '#040b16',
      bgBottom: '#071426',
      accent: '#00f0ff',
      secondary: '#00b4d8',
      platform: '#0e223d',
      obstacle: '#38bdf8'
    }
  },
  {
    id: 2,
    code: 'SECTOR 02',
    name: 'Dual-Core Harmonic',
    isotope: 'Isotope-1553B',
    description: 'High-Voltage Testing Bay: Alternating friction, dual-channel tuning, and moving particle trails.',
    dualChannel: true,
    timeLimit: 75,
    lockDuration: 16.0,
    toleranceVoltage: 0.11,
    toleranceFreq: 0.12,
    driftSpeed: 0.12,
    driftOscillation: 0.45,
    thermalSpikeInterval: 9.5,
    stabilityDrainRate: 9.6,
    stabilityRecoverRate: 5,
    coreColor: '#ffb703',
    puzzles: [
      { label: 'RIGHT-MOTOR OVERDRIVE', targetV: 0.65, targetF: 0.40 },
      { label: 'HARMONIC EQUILIBRIUM', targetV: 0.40, targetF: 0.70 },
      { label: 'THERMAL VENTING LOCK', targetV: 0.70, targetF: 0.55 }
    ],
    theme: {
      name: 'High-Voltage Testing Bay',
      bgTop: '#100a04',
      bgBottom: '#1c1206',
      accent: '#ffb703',
      secondary: '#fb8500',
      platform: '#2a1c0a',
      obstacle: '#f97316'
    }
  },
  {
    id: 3,
    code: 'SECTOR 03',
    name: 'Criticality Cascade',
    isotope: 'Isotope-1553X',
    description: 'High-energy containment. Rapid harmonic drift and frequent radiation pulses.',
    dualChannel: true,
    timeLimit: 90,
    lockDuration: 20.0,
    toleranceVoltage: 0.10,
    toleranceFreq: 0.11,
    driftSpeed: 0.18,
    driftOscillation: 0.65,
    thermalSpikeInterval: 7.0,
    stabilityDrainRate: 10.8,
    stabilityRecoverRate: 6.0,
    coreColor: '#ff2a5f',
    puzzles: [
      { label: 'CONTAINMENT SURGE LEFT', targetV: 0.30, targetF: 0.65 },
      { label: 'CONTAINMENT SURGE RIGHT', targetV: 0.70, targetF: 0.35 },
      { label: 'CRITICALITY LOCKDOWN', targetV: 0.50, targetF: 0.80 }
    ],
    theme: {
      name: 'Criticality Containment Vault',
      bgTop: '#11040c',
      bgBottom: '#1d0714',
      accent: '#ff2a5f',
      secondary: '#a855f7',
      platform: '#260d1c',
      obstacle: '#ef4444'
    }
  }
];
