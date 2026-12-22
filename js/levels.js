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
    description: 'Single-channel voltage balancing. Keep the core inside the cyan resonance band.',
    dualChannel: false,
    lockDuration: 12.0,          // seconds of resonance needed to lock
    toleranceVoltage: 0.14,
    toleranceFreq: 1.0,          // ignored when dualChannel is false
    driftSpeed: 0.08,
    driftOscillation: 0.25,
    thermalSpikeInterval: 0,     // no thermal spikes in tutorial
    stabilityDrainRate: 12,      // per second when out of band
    stabilityRecoverRate: 6,     // per second when in band
    coreColor: '#00f0ff',
  },
  {
    id: 2,
    code: 'SECTOR 02',
    name: 'Dual-Core Harmonic',
    isotope: 'Isotope-1553B',
    description: 'Tune both Voltage and Frequency simultaneously while counteracting thermal spikes.',
    dualChannel: true,
    lockDuration: 16.0,
    toleranceVoltage: 0.12,
    toleranceFreq: 0.13,
    driftSpeed: 0.12,
    driftOscillation: 0.42,
    thermalSpikeInterval: 7.5,
    stabilityDrainRate: 16,
    stabilityRecoverRate: 5,
    coreColor: '#ffb703',
  },
  {
    id: 3,
    code: 'SECTOR 03',
    name: 'Criticality Cascade',
    isotope: 'Isotope-1553X',
    description: 'High-energy containment. Rapid harmonic drift and frequent radiation pulses.',
    dualChannel: true,
    lockDuration: 20.0,
    toleranceVoltage: 0.10,
    toleranceFreq: 0.11,
    driftSpeed: 0.18,
    driftOscillation: 0.65,
    thermalSpikeInterval: 4.8,
    stabilityDrainRate: 22,
    stabilityRecoverRate: 4.5,
    coreColor: '#ff2a5f',
  }
];
