/**
 * G1553: Isotope Potentiometer - 2D Canvas Engine
 * Handles responsive HiDPI rendering, particle effects, oscilloscope, and potentiometer physics.
 */
window.G1553 = window.G1553 || {};

window.G1553.Engine = class GameEngine {
  constructor(canvas, audio, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.callbacks = callbacks; // { onHudUpdate, onLevelComplete, onGameOver }

    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.level = null;
    this.mode = 'standard';
    this.running = false;
    this.paused = false;

    // Gameplay state
    this.voltage = 0.5;        // 0..1 player dial
    this.frequency = 0.5;      // 0..1 player dial
    this.targetVoltage = 0.5;  // 0..1 moving target
    this.targetFreq = 0.5;     // 0..1 moving target

    this.stability = 100;
    this.lockProgress = 0;     // 0..1
    this.score = 0;
    this.scoreAccum = 0;
    this.time = 0;
    this.timeRemaining = 60;
    this.spikeTimer = 0;
    this.pulseCooldown = 0;
    this.inResonance = false;

    // Visuals
    this.particles = [];
    this.trailParticles = [];
    this.trailSpawnTimer = 0;
    this.collectibles = [];
    this.activeDrag = null;    // 'voltage' | 'frequency' | null
    this.lastPointerY = 0;
    this.keys = {};

    // Dial & Potentiometer hitboxes (updated on resize/render)
    this.dials = {
      voltage: { x: 0, y: 0, w: 220, h: 28 },
      frequency: { x: 0, y: 0, r: 44 },
      pulseBtn: { x: 0, y: 0, r: 30 },
      coolantNode: { x: 0, y: 0, r: 22 }
    };

    this.coolantCooldown = 0;
    this.obstacleActive = false;
    this.obstacleTimer = 0;
    this.puzzleIndex = 0;
    this.puzzleStageProgress = 0;

    // Twin Motor States driven by Potentiometer Voltage Distribution
    this.motors = {
      leftPower: 0.5,
      rightPower: 0.5,
      leftActive: true,
      rightActive: true,
      leftAngle: 0,
      rightAngle: 0
    };

    // 3 Concentric Cyclotron Containment Rings
    this.rings = [
      { active: false, charge: 0, angle: 0 }, // Inner: Motor-L
      { active: false, charge: 0, angle: 0 }, // Middle: Motor-R
      { active: false, charge: 0, angle: 0 }  // Outer: Full Resonance
    ];
    this.ringSurgeCooldown = 0;

    // Room Friction Mode ('high' | 'zero') & Movable Containment Block
    this.frictionMode = 'high';
    this.block = { x: 0, y: 0, vx: 0, w: 22, h: 22, docked: false };
    this.dials.frictionBtn = { x: 0, y: 0, r: 24 };

    // Playable Character (Lab Operator)
    this.player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      w: 18,
      h: 28,
      grounded: false,
      facing: 1,
      hurtTimer: 0
    };

    this.resize();
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const prevW = this.width;
    const prevH = this.height;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.updateLayout();

    // Reposition active level entities relative to new stage center/floor
    if (this.level && prevW > 0 && prevH > 0) {
      const prevCx = prevW * 0.5;
      const cx = this.width * 0.5;
      const cy = this.height * 0.42;
      const floorY = cy + 34;
      const motorOffset = Math.min(this.width * 0.34, 290);
      const minX = cx - motorOffset - 32;
      const maxX = cx + motorOffset + 32;

      this.player.x = Math.max(minX + this.player.w / 2, Math.min(maxX - this.player.w / 2, cx + (this.player.x - prevCx)));
      this.player.y = Math.min(this.player.y, floorY - this.player.h / 2);
      this.block.x = Math.max(minX + this.block.w / 2, Math.min(maxX - this.block.w / 2, cx + (this.block.x - prevCx)));
      this.block.y = floorY - this.block.h / 2;

      if (this.collectibles) {
        this.collectibles.forEach((c) => {
          if (c.id.endsWith('_crystal')) {
            c.x = cx - motorOffset + 20;
            c.y = cy - 36;
          } else if (c.id.endsWith('_relic')) {
            c.x = cx + motorOffset - 20;
            c.y = cy - 42;
          }
        });
      }
    }
  }

  updateLayout() {
    const w = this.width;
    const h = this.height;
    const isCompact = w < 700;
    const dialY = h - (isCompact ? 82 : 95);
    const dialR = isCompact ? 38 : 48;

    if (this.level && this.level.dualChannel) {
      this.dials.voltage = { x: w * 0.28, y: dialY, w: isCompact ? 150 : 210, h: 28 };
      this.dials.frequency = { x: w * 0.72, y: dialY, r: dialR };
      this.dials.pulseBtn = { x: w * 0.5, y: dialY, r: isCompact ? 26 : 32 };
    } else {
      this.dials.voltage = { x: w * 0.36, y: dialY, w: isCompact ? 170 : 240, h: 28 };
      this.dials.frequency = { x: -999, y: -999, r: 0 };
      this.dials.pulseBtn = { x: w * 0.68, y: dialY, r: isCompact ? 26 : 32 };
    }
    this.dials.coolantNode = { x: w * 0.5, y: h * 0.42 + (isCompact ? 92 : 112), r: 18 };
    this.dials.frictionBtn = { x: w * 0.5 - (isCompact ? 52 : 66), y: h * 0.42 + (isCompact ? 92 : 112), r: 18 };
  }

  loadLevel(levelConfig, carryScore = 0, mode = 'standard') {
    this.level = levelConfig;
    this.mode = mode;
    this.voltage = 0.5;
    this.frequency = 0.5;
    this.targetVoltage = 0.5;
    this.targetFreq = 0.5;
    this.stability = window.G1553.CONFIG.PHYSICS.STABILITY_MAX;
    this.lockProgress = 0;
    this.score = carryScore;
    this.scoreAccum = 0;
    this.time = 0;
    this.timeRemaining = mode === 'time_challenge' ? 45 : (mode === 'survival' ? 9999 : (levelConfig.timeLimit || 60));
    this.spikeTimer = 0;
    this.pulseCooldown = 0;
    this.coolantCooldown = 0;
    this.obstacleActive = false;
    this.obstacleTimer = 0;
    this.ringSurgeCooldown = 0;
    this.inResonance = false;
    this.activeDrag = null;
    this.particles = [];
    this.trailParticles = [];
    this.trailSpawnTimer = 0;
    this.puzzleIndex = 0;
    this.puzzleStageProgress = 0;
    this.running = true;
    this.paused = false;

    // Reset twin motors & concentric containment rings
    this.motors = {
      leftPower: 0.5,
      rightPower: 0.5,
      leftActive: true,
      rightActive: true,
      leftAngle: 0,
      rightAngle: 0
    };
    this.rings.forEach((r) => {
      r.active = false;
      r.charge = 0;
      r.angle = 0;
    });

    // Reset playable character onto the central platform
    const cx = this.width * 0.5;
    const cy = this.height * 0.42;
    const floorY = cy + 34;
    this.player.x = cx;
    this.player.y = floorY - this.player.h / 2;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = true;
    this.player.facing = 1;
    this.player.hurtTimer = 0;

    // Reset friction mode & movable containment block
    this.frictionMode = 'high';
    this.block.x = cx - 110;
    this.block.y = floorY - this.block.h / 2;
    this.block.vx = 0;
    this.block.docked = false;

    // Hidden Treasures, Bonus Energy Crystals & Secret Collectibles
    const motorOffset = Math.min(this.width * 0.34, 290);
    const collected = (this.callbacks.getCollected && this.callbacks.getCollected()) || [];
    const defs = [
      { id: `lvl${levelConfig.id}_crystal`, x: cx - motorOffset + 20, y: cy - 36, coins: 25, label: 'CRYSTAL', color: '#00f0ff' },
      { id: `lvl${levelConfig.id}_relic`, x: cx + motorOffset - 20, y: cy - 42, coins: 50, label: 'RELIC', color: '#ffb703' }
    ];
    this.collectibles = defs.filter((c) => !collected.includes(c.id));

    this.updateLayout();
    this.emitHud();
  }

  triggerPulse() {
    if (!this.running || this.paused || this.pulseCooldown > 0) return;
    const cfg = window.G1553.CONFIG.PHYSICS;
    this.pulseCooldown = cfg.PULSE_COOLDOWN;
    this.stability = Math.min(cfg.STABILITY_MAX, this.stability + cfg.PULSE_STABILITY_BOOST);
    this.audio.playPulse();

    // Spawn burst particles around core
    const cx = this.width * 0.5;
    const cy = this.height * 0.42;
    for (let i = 0; i < 24; i++) {
      const angle = (Math.PI * 2 * i) / 24;
      const speed = 80 + Math.random() * 120;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.65,
        maxLife: 0.65,
        color: window.G1553.CONFIG.COLORS.cyan,
        size: 3
      });
    }
  }

  toggleFriction() {
    if (!this.running || this.paused) return;
    this.frictionMode = this.frictionMode === 'high' ? 'zero' : 'high';
    this.audio.playTone(this.frictionMode === 'zero' ? 580 : 340, 0.1, 'triangle', 0.06);
  }

  handlePointerDown(x, y) {
    if (!this.running || this.paused) return;
    const vSlider = this.dials.voltage;
    if (
      x >= vSlider.x - vSlider.w / 2 - 14 &&
      x <= vSlider.x + vSlider.w / 2 + 14 &&
      Math.abs(y - vSlider.y) <= 28
    ) {
      this.activeDrag = 'voltage';
      this.voltage = Math.max(0, Math.min(1, (x - (vSlider.x - vSlider.w / 2)) / vSlider.w));
      return;
    }
    if (this.level && this.level.dualChannel) {
      const dF = Math.hypot(x - this.dials.frequency.x, y - this.dials.frequency.y);
      if (dF <= this.dials.frequency.r + 12) {
        this.activeDrag = 'frequency';
        this.lastPointerY = y;
        return;
      }
    }
    const dP = Math.hypot(x - this.dials.pulseBtn.x, y - this.dials.pulseBtn.y);
    if (dP <= this.dials.pulseBtn.r + 8) {
      this.triggerPulse();
      return;
    }
    const dC = Math.hypot(x - this.dials.coolantNode.x, y - this.dials.coolantNode.y);
    if (dC <= this.dials.coolantNode.r + 10 && this.coolantCooldown <= 0) {
      this.coolantCooldown = 8.0;
      this.spikeTimer = 0;
      this.stability = Math.min(100, this.stability + 8);
      this.obstacleActive = false;
      this.trailParticles = [];
      this.audio.playTone(660, 0.14, 'sine', 0.07);
      return;
    }

    const dFr = Math.hypot(x - this.dials.frictionBtn.x, y - this.dials.frictionBtn.y);
    if (dFr <= this.dials.frictionBtn.r + 10) {
      this.toggleFriction();
      return;
    }

    // Click/tap central cyclotron rings for Harmonic Surge when all 3 rings are active
    const cx = this.width * 0.5;
    const cy = this.height * 0.42;
    const dCore = Math.hypot(x - cx, y - cy);
    if (dCore <= 85 && this.ringSurgeCooldown <= 0 && this.rings.every((r) => r.active)) {
      this.ringSurgeCooldown = 6.0;
      const puzzles = (this.level && this.level.puzzles) || [{ label: 'CALIBRATION', targetV: 0.5, targetF: 0.5 }];
      this.puzzleStageProgress = Math.min(1, this.puzzleStageProgress + 0.25);
      if (this.puzzleStageProgress >= 1 && this.puzzleIndex + 1 < puzzles.length) {
        this.puzzleIndex += 1;
        this.puzzleStageProgress = 0;
        this.audio.playTone(740, 0.16, 'sine', 0.08);
      }
      this.lockProgress = Math.min(1, (this.puzzleIndex + Math.min(1, this.puzzleStageProgress)) / puzzles.length);
      this.score += 100;
      this.audio.playPulse();
      for (let i = 0; i < 16; i++) {
        const angle = (Math.PI * 2 * i) / 16;
        const speed = 70 + Math.random() * 90;
        this.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.55,
          maxLife: 0.55,
          color: window.G1553.CONFIG.COLORS.green,
          size: 2.5
        });
      }
      this.emitHud();
    }
  }

  handlePointerMove(x, y) {
    if (!this.activeDrag || !this.running || this.paused) return;
    if (this.activeDrag === 'voltage') {
      const vSlider = this.dials.voltage;
      this.voltage = Math.max(0, Math.min(1, (x - (vSlider.x - vSlider.w / 2)) / vSlider.w));
    } else if (this.activeDrag === 'frequency') {
      const dy = this.lastPointerY - y;
      this.lastPointerY = y;
      const sens = window.G1553.CONFIG.PHYSICS.DIAL_SENSITIVITY;
      this.frequency = Math.max(0, Math.min(1, this.frequency + dy * sens));
    }
  }

  handlePointerUp() {
    this.activeDrag = null;
  }

  update(dt) {
    if (!this.running || this.paused || !this.level) return;

    this.time += dt;
    if (this.mode !== 'survival') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    }
    if (this.pulseCooldown > 0) {
      this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);
    }
    if (this.coolantCooldown > 0) {
      this.coolantCooldown = Math.max(0, this.coolantCooldown - dt);
    }
    if (this.level.id >= 2) {
      this.obstacleTimer += dt;
      if (this.obstacleTimer > 6.5) {
        this.obstacleActive = !this.obstacleActive;
        this.obstacleTimer = 0;
      }
      // Level 2: Alternating friction conditions every 8 seconds
      if (this.level.id === 2 && Math.floor(this.time / 8) !== Math.floor((this.time - dt) / 8)) {
        this.frictionMode = this.frictionMode === 'high' ? 'zero' : 'high';
        this.audio.playTone(this.frictionMode === 'zero' ? 580 : 340, 0.08, 'triangle', 0.04);
      }
    } else {
      this.obstacleActive = false;
    }

    // Keyboard controls: Character Movement (A/D or Left/Right, W/Up to Jump)
    const isZero = this.frictionMode === 'zero';
    const moveAccel = isZero ? 720 : 1500;
    const maxSpeed = isZero ? 280 : 230;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) {
      this.player.vx = Math.max(-maxSpeed, this.player.vx - moveAccel * dt);
      this.player.facing = -1;
    } else if (this.keys['KeyD'] || this.keys['ArrowRight']) {
      this.player.vx = Math.min(maxSpeed, this.player.vx + moveAccel * dt);
      this.player.facing = 1;
    } else {
      // High-friction stops crisply; zero-friction glides smoothly
      const damping = isZero ? 0.85 : 0.0005;
      this.player.vx *= Math.pow(damping, dt);
      if (!isZero && Math.abs(this.player.vx) < 4) this.player.vx = 0;
    }

    if ((this.keys['KeyW'] || this.keys['ArrowUp']) && this.player.grounded) {
      this.player.vy = -340;
      this.player.grounded = false;
      this.audio.playTone(320, 0.08, 'sine', 0.05);
    }

    // Gravity & Position Integration
    this.player.vy += 920 * dt;
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;

    // Platform & Boundary Collision Detection
    const cx = this.width * 0.5;
    const cy = this.height * 0.42;
    const motorOffset = Math.min(this.width * 0.34, 290);
    const minX = cx - motorOffset - 32;
    const maxX = cx + motorOffset + 32;
    const floorY = cy + 34;

    if (this.player.x < minX + this.player.w / 2) {
      this.player.x = minX + this.player.w / 2;
      this.player.vx = 0;
    } else if (this.player.x > maxX - this.player.w / 2) {
      this.player.x = maxX - this.player.w / 2;
      this.player.vx = 0;
    }

    if (this.player.y + this.player.h / 2 >= floorY) {
      this.player.y = floorY - this.player.h / 2;
      this.player.vy = 0;
      this.player.grounded = true;
    } else {
      this.player.grounded = false;
    }

    // Movable Containment Block Physics & Docking Puzzle
    if (Math.abs(this.player.x - this.block.x) < (this.player.w + this.block.w) / 2 &&
        Math.abs(this.player.y - this.block.y) < (this.player.h + this.block.h) / 2) {
      this.block.vx = this.player.vx * (isZero ? 1.15 : 0.75);
    }
    this.block.x += this.block.vx * dt;
    this.block.vx *= Math.pow(isZero ? 0.88 : 0.0002, dt);
    if (this.block.x < minX + 12) { this.block.x = minX + 12; this.block.vx = 0; }
    if (this.block.x > maxX - 12) { this.block.x = maxX - 12; this.block.vx = 0; }
    this.block.y = floorY - this.block.h / 2;

    const dockX = cx + 110;
    const wasDocked = this.block.docked;
    this.block.docked = Math.abs(this.block.x - dockX) < 18 && Math.abs(this.block.vx) < 25;
    if (this.block.docked && !wasDocked) {
      this.score += 150;
      this.audio.playTone(880, 0.14, 'sine', 0.07);
    }

    // Collectible Discovery Collision
    if (this.collectibles) {
      for (let i = this.collectibles.length - 1; i >= 0; i--) {
        const c = this.collectibles[i];
        if (Math.hypot(this.player.x - c.x, this.player.y - c.y) < 22) {
          this.stability = Math.min(100, this.stability + 10);
          this.score += 100;
          this.audio.playTone(980, 0.16, 'sine', 0.08);
          if (this.callbacks.onCollect) this.callbacks.onCollect(c);
          this.collectibles.splice(i, 1);
        }
      }
    }

    // Obstacle Collision (Levels 2 & 3)
    if (this.player.hurtTimer > 0) this.player.hurtTimer = Math.max(0, this.player.hurtTimer - dt);
    if (this.obstacleActive && this.player.hurtTimer <= 0) {
      const leftObsX = cx - motorOffset + 50;
      const rightObsX = cx + motorOffset - 50;
      const hitVert = this.player.y + this.player.h / 2 > cy - 16;
      if (hitVert && (Math.abs(this.player.x - leftObsX) < 16 || Math.abs(this.player.x - rightObsX) < 16)) {
        this.player.hurtTimer = 1.1;
        this.stability = Math.max(0, this.stability - 5);
        this.player.vy = -180;
        this.audio.playTone(180, 0.12, 'sawtooth', 0.07);
      }
    }

    // Keyboard dial controls (Q/E for Voltage, Z/C for Frequency)
    const keySpeed = window.G1553.CONFIG.PHYSICS.KEY_DIAL_SPEED * dt;
    if (this.keys['KeyQ']) this.voltage = Math.max(0, this.voltage - keySpeed);
    if (this.keys['KeyE']) this.voltage = Math.min(1, this.voltage + keySpeed);
    if (this.level.dualChannel) {
      if (this.keys['KeyZ']) this.frequency = Math.max(0, this.frequency - keySpeed);
      if (this.keys['KeyC']) this.frequency = Math.min(1, this.frequency + keySpeed);
    }

    // Target harmonic voltage & frequency from active puzzle stage
    const lvl = this.level;
    const puzzles = lvl.puzzles || [{ label: 'CALIBRATION', targetV: 0.5, targetF: 0.5 }];
    const activePuzzle = puzzles[this.puzzleIndex] || puzzles[0];
    this.targetVoltage = activePuzzle.targetV + Math.sin(this.time * lvl.driftOscillation) * 0.04;
    this.targetVoltage = Math.max(0.12, Math.min(0.88, this.targetVoltage));

    if (lvl.dualChannel) {
      this.targetFreq = activePuzzle.targetF + Math.cos(this.time * lvl.driftOscillation * 0.85) * 0.04;
      this.targetFreq = Math.max(0.12, Math.min(0.88, this.targetFreq));
    }

    // Thermal spikes
    if (lvl.thermalSpikeInterval > 0) {
      this.spikeTimer += dt;
      if (this.spikeTimer >= lvl.thermalSpikeInterval) {
        this.spikeTimer = 0;
        const shift = (Math.random() > 0.5 ? 1 : -1) * 0.11;
        this.voltage = Math.max(0, Math.min(1, this.voltage + shift));
        this.audio.playTone(220, 0.14, 'sawtooth', 0.06);
        for (let i = 0; i < 12; i++) {
          const angle = (Math.PI * 2 * i) / 12;
          const speed = 65 + Math.random() * 75;
          this.particles.push({
            x: cx,
            y: cy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.5,
            maxLife: 0.5,
            color: lvl.theme.obstacle || '#f97316',
            size: 2.5
          });
        }
      }
    }

    // Twin Motor Voltage Distribution (Left = 1 - voltage, Right = voltage)
    this.motors.leftPower = 1 - this.voltage;
    this.motors.rightPower = this.voltage;
    this.motors.leftActive = this.motors.leftPower >= 0.25;
    this.motors.rightActive = this.motors.rightPower >= 0.25;
    this.motors.leftAngle += dt * (this.motors.leftActive ? 1.5 + this.motors.leftPower * 5.0 : 0.3);
    this.motors.rightAngle -= dt * (this.motors.rightActive ? 1.5 + this.motors.rightPower * 5.0 : 0.3);

    // Check resonance & motor activation (docked block grants +20% tolerance boost; puzzle_master tightens by 25%)
    const modeMult = this.mode === 'puzzle_master' ? 0.75 : 1.0;
    const dockBoost = (this.block.docked ? 1.2 : 1.0) * modeMult;
    const vDiff = Math.abs(this.voltage - this.targetVoltage);
    const fDiff = lvl.dualChannel ? Math.abs(this.frequency - this.targetFreq) : 0;
    const bothMotorsActive = this.motors.leftActive && this.motors.rightActive;
    this.inResonance =
      bothMotorsActive &&
      vDiff <= lvl.toleranceVoltage * dockBoost &&
      fDiff <= lvl.toleranceFreq * dockBoost;

    // Update 3 Concentric Cyclotron Containment Rings
    if (this.ringSurgeCooldown > 0) this.ringSurgeCooldown = Math.max(0, this.ringSurgeCooldown - dt);
    this.rings[0].active = this.motors.leftActive;
    this.rings[1].active = this.motors.rightActive;
    this.rings[2].active = this.inResonance;
    this.rings.forEach((ring, idx) => {
      ring.charge = ring.active ? Math.min(1, ring.charge + dt * 2.5) : Math.max(0, ring.charge - dt * 1.8);
      ring.angle += dt * (ring.active ? 0.6 + idx * 0.35 : 0.1) * (idx % 2 === 0 ? 1 : -1);
    });

    if (this.inResonance) {
      const stageDuration = lvl.lockDuration / puzzles.length;
      this.puzzleStageProgress += dt / stageDuration;
      if (this.puzzleStageProgress >= 1 && this.puzzleIndex + 1 < puzzles.length) {
        this.puzzleIndex += 1;
        this.puzzleStageProgress = 0;
        this.audio.playTone(740, 0.16, 'sine', 0.08);
      }
      this.lockProgress = Math.min(1, (this.puzzleIndex + Math.min(1, this.puzzleStageProgress)) / puzzles.length);
      this.stability = Math.min(100, this.stability + lvl.stabilityRecoverRate * dt);
      this.scoreAccum += 120 * dt;
      if (this.scoreAccum >= 1) {
        const pts = Math.floor(this.scoreAccum);
        this.score += pts;
        this.scoreAccum -= pts;
      }
    } else {
      const severity = Math.min(1.5, (vDiff + fDiff) * 3.2);
      this.stability = Math.max(0, this.stability - lvl.stabilityDrainRate * severity * dt);
    }

    // Spawn ambient core particles (capped at 40 for smooth performance)
    if (this.particles.length < 40 && Math.random() < (this.inResonance ? 0.25 : 0.45)) {
      const cx = this.width * 0.5;
      const cy = this.height * 0.42;
      const angle = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * 55;
      this.particles.push({
        x: cx + Math.cos(angle) * 24,
        y: cy + Math.sin(angle) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.8,
        maxLife: 0.8,
        color: this.inResonance ? window.G1553.CONFIG.COLORS.green : lvl.coreColor,
        size: 2
      });
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Decaying Pathway Particle Trails (temporary route restrictions)
    this.trailSpawnTimer += dt;
    const spawnRate = lvl.id === 1 ? 2.4 : (lvl.id === 2 ? 1.5 : 1.0);
    if (this.trailSpawnTimer >= spawnRate && this.trailParticles.length < 18) {
      this.trailSpawnTimer = 0;
      const fromLeft = Math.random() > 0.5;
      const spawnX = fromLeft ? cx - motorOffset + 36 : cx + motorOffset - 36;
      this.trailParticles.push({
        x: spawnX,
        y: floorY - 10,
        vx: fromLeft ? 75 : -75,
        life: 2.6,
        maxLife: 2.6,
        r: 6
      });
    }

    for (let i = this.trailParticles.length - 1; i >= 0; i--) {
      const tp = this.trailParticles[i];
      tp.x += tp.vx * dt;
      tp.life -= dt;
      // Player collision with decaying trail particle
      if (this.player.hurtTimer <= 0 &&
          Math.abs(this.player.x - tp.x) < 14 &&
          Math.abs(this.player.y - tp.y) < 18) {
        this.player.hurtTimer = 0.9;
        this.player.vy = -170;
        this.stability = Math.max(0, this.stability - 3);
        this.audio.playTone(210, 0.1, 'sawtooth', 0.05);
        this.trailParticles.splice(i, 1);
        continue;
      }
      if (tp.life <= 0 || Math.abs(tp.x - cx) < 20) {
        this.trailParticles.splice(i, 1);
      }
    }

    this.emitHud();

    // Win / Loss checks
    if (this.lockProgress >= 1) {
      this.running = false;
      this.score += Math.round(this.stability * 5);
      this.audio.playLockComplete();
      this.callbacks.onLevelComplete({
        level: this.level,
        stability: Math.round(this.stability),
        score: this.score
      });
    } else if (this.stability <= 0) {
      this.running = false;
      this.audio.playBreach();
      this.callbacks.onGameOver({
        level: this.level,
        score: this.score,
        reason: 'CORE OVERLOAD'
      });
    } else if (this.mode !== 'survival' && this.timeRemaining <= 0) {
      this.running = false;
      this.audio.playBreach();
      this.callbacks.onGameOver({
        level: this.level,
        score: this.score,
        reason: 'TIME EXPIRED'
      });
    }
  }

  emitHud() {
    this.callbacks.onHudUpdate({
      levelId: this.level ? this.level.id : 1,
      stability: Math.round(this.stability),
      lockProgress: Math.round(this.lockProgress * 100),
      score: this.score,
      timeRemaining: Math.ceil(this.timeRemaining),
      inResonance: this.inResonance
    });
  }

  render() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const colors = window.G1553.CONFIG.COLORS;

    ctx.clearRect(0, 0, w, h);

    const theme = this.level ? this.level.theme : null;
    if (theme) {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, theme.bgTop);
      bgGrad.addColorStop(1, theme.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);
    }

    // 1. Lab Background Grid
    this.drawGrid(ctx, w, h, colors);

    if (!this.level) return;

    const cx = w * 0.5;
    const cy = h * 0.42;

    // 1b. Platforms, Pathways, Twin Motors & Scientific Equipment
    this.drawLabEnvironment(ctx, cx, cy, w, h, theme);

    // 2. Oscilloscope / Resonance Band & Active Puzzle Prompt
    const puzzles = this.level.puzzles || [{ label: 'CALIBRATION', targetV: 0.5 }];
    const activePuzzle = puzzles[this.puzzleIndex] || puzzles[0];
    if (this.level.id === 1) {
      ctx.fillStyle = colors.textDim;
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        'TUTORIAL: Drag Wiper (or Q/E) to Target Voltage -> Power Both Motors -> Lock 3 Rings',
        cx,
        cy - 146
      );
    } else if (this.level.id === 2) {
      ctx.fillStyle = colors.textDim;
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        'SECTOR 02: Tune Voltage + Freq • Watch Alternating Friction & Particle Trails',
        cx,
        cy - 146
      );
    } else if (this.level.id === 3) {
      ctx.fillStyle = colors.textDim;
      ctx.font = '11px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        'SECTOR 03: Precision Dual-Tuning • Dock Core Block for +20% Tolerance Boost',
        cx,
        cy - 146
      );
    }
    ctx.fillStyle = this.inResonance ? colors.green : colors.amber;
    ctx.font = 'bold 12px Consolas, monospace';
    ctx.textAlign = 'center';
    const freqTargetText = this.level.dualChannel
      ? ` • FREQ ${Math.round(this.targetFreq * 100)}`
      : '';
    ctx.fillText(
      `PUZZLE ${this.puzzleIndex + 1}/${puzzles.length}: ${activePuzzle.label} — TARGET ${(this.targetVoltage * 12).toFixed(2)}V${freqTargetText}`,
      cx,
      cy - 128
    );
    this.drawOscilloscope(ctx, cx, cy, w, colors);

    // 3. Containment Chamber & Isotope Core
    this.drawCore(ctx, cx, cy, colors);

    // 3b. Interactive Coolant Node, Friction Toggle, Movable Block & Player
    this.drawCoolantNode(ctx, theme);
    this.drawFrictionButton(ctx, theme);
    this.drawMovableBlock(ctx, cx + 110, cy + 34, theme);
    this.drawCollectibles(ctx);
    this.drawPlayer(ctx, theme);

    // 4. Particles & Decaying Pathway Trails
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const tp of this.trailParticles) {
      const ratio = Math.max(0, tp.life / tp.maxLife);
      ctx.globalAlpha = ratio * 0.85;
      ctx.fillStyle = theme.obstacle;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tp.r * (0.5 + 0.5 * ratio), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 5. Half-Life Potentiometer Slider, Frequency Dial & Pulse Button
    const modeMult = this.mode === 'puzzle_master' ? 0.75 : 1.0;
    const dockBoost = (this.block.docked ? 1.2 : 1.0) * modeMult;
    this.drawPotentiometerSlider(ctx, this.dials.voltage, this.voltage, this.targetVoltage, this.level.toleranceVoltage * dockBoost, colors);
    if (this.level.dualChannel) {
      this.drawDial(ctx, this.dials.frequency, this.frequency, this.targetFreq, this.level.toleranceFreq * dockBoost, 'FREQ (Z/C)', colors.amber);
    }
    this.drawPulseButton(ctx, this.dials.pulseBtn, colors);
  }

  drawGrid(ctx, w, h, colors) {
    const step = 40;
    ctx.strokeStyle = colors.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  drawOscilloscope(ctx, cx, cy, w, colors) {
    const scopeW = Math.min(w * 0.82, 620);
    const scopeX = cx - scopeW / 2;
    const scopeY = cy - 115;

    ctx.strokeStyle = this.inResonance ? 'rgba(57, 255, 20, 0.35)' : 'rgba(0, 240, 255, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(scopeX, scopeY, scopeW, 54);

    // Target wave
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 183, 3, 0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 60; i++) {
      const px = scopeX + (i / 60) * scopeW;
      const freq = 2 + this.targetFreq * 6;
      const amp = 8 + this.targetVoltage * 14;
      const py = scopeY + 27 + Math.sin((i / 60) * Math.PI * freq + this.time * 4) * amp;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Player wave
    ctx.beginPath();
    ctx.strokeStyle = this.inResonance ? colors.green : colors.cyan;
    ctx.lineWidth = 2;
    for (let i = 0; i <= 60; i++) {
      const px = scopeX + (i / 60) * scopeW;
      const freq = 2 + (this.level.dualChannel ? this.frequency : this.targetFreq) * 6;
      const amp = 8 + this.voltage * 14;
      const py = scopeY + 27 + Math.sin((i / 60) * Math.PI * freq + this.time * 4) * amp;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  drawCore(ctx, cx, cy, colors) {
    const baseR = Math.min(this.width, this.height) * 0.11;
    const pulse = Math.sin(this.time * 5) * 4;

    // 3 Concentric Interactive Containment Rings
    this.rings.forEach((ring, idx) => {
      const r = baseR + 18 + idx * 14;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ring.angle);
      ctx.strokeStyle = ring.active
        ? (idx === 2 ? colors.green : this.level.theme.accent)
        : 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = ring.active ? 2.5 : 1.5;
      ctx.setLineDash([14 - idx * 2, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    // Lock progress arc
    ctx.strokeStyle = colors.green;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR + 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.lockProgress);
    ctx.stroke();

    // Isotope Core glow
    const coreColor = this.inResonance ? colors.green : this.level.coreColor;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, baseR + pulse);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, coreColor);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR + pulse + 10, 0, Math.PI * 2);
    ctx.fill();

    // Isotope label
    ctx.fillStyle = colors.textDim;
    ctx.font = '12px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${this.level.isotope} // ${this.inResonance ? 'HARMONIC LOCKING' : 'DRIFTING'}`, cx, cy + baseR + 50);

    // Subtle cue when all 3 rings are active and Harmonic Surge is ready
    if (this.ringSurgeCooldown <= 0 && this.rings.every((r) => r.active)) {
      ctx.fillStyle = colors.green;
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.fillText('CLICK CORE: HARMONIC SURGE (+25%)', cx, cy + baseR + 66);
    }
  }

  drawDial(ctx, dial, value, target, tolerance, label, color) {
    const startA = Math.PI * 0.75;
    const endA = Math.PI * 2.25;
    const span = endA - startA;

    // Track
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(dial.x, dial.y, dial.r, startA, endA);
    ctx.stroke();

    // Target tolerance band
    const tMin = Math.max(0, target - tolerance);
    const tMax = Math.min(1, target + tolerance);
    ctx.strokeStyle = 'rgba(57, 255, 20, 0.45)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(dial.x, dial.y, dial.r, startA + tMin * span, startA + tMax * span);
    ctx.stroke();

    // Value arc
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(dial.x, dial.y, dial.r, startA, startA + value * span);
    ctx.stroke();

    // Knob center
    ctx.fillStyle = '#0b1324';
    ctx.beginPath();
    ctx.arc(dial.x, dial.y, dial.r - 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Value text & label
    const aligned = Math.abs(value - target) <= tolerance;
    ctx.fillStyle = aligned ? '#39ff14' : '#e6f1ff';
    ctx.font = 'bold 13px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(Math.round(value * 100), dial.x, dial.y + 5);

    ctx.fillStyle = '#7f92b0';
    ctx.font = '11px Consolas, monospace';
    ctx.fillText(label, dial.x, dial.y + dial.r + 20);
  }

  drawPulseButton(ctx, btn, colors) {
    const ready = this.pulseCooldown <= 0;
    ctx.fillStyle = ready ? 'rgba(0, 240, 255, 0.16)' : 'rgba(255, 255, 255, 0.05)';
    ctx.strokeStyle = ready ? colors.cyan : colors.textDim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ready ? colors.cyan : colors.textDim;
    ctx.font = 'bold 11px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(ready ? 'PULSE' : `${this.pulseCooldown.toFixed(1)}s`, btn.x, btn.y + 4);

    ctx.fillStyle = colors.textDim;
    ctx.font = '10px Consolas, monospace';
    ctx.fillText('SPACE', btn.x, btn.y + btn.r + 18);
  }

  drawLabEnvironment(ctx, cx, cy, w, h, theme) {
    const motorOffset = Math.min(w * 0.34, 290);
    const leftX = cx - motorOffset;
    const rightX = cx + motorOffset;

    // Platforms & Energy Pathways
    ctx.fillStyle = theme.platform;
    ctx.fillRect(leftX - 42, cy + 34, motorOffset * 2 + 84, 14);
    ctx.strokeStyle = theme.secondary;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftX + 36, cy);
    ctx.lineTo(cx - 70, cy);
    ctx.moveTo(rightX - 36, cy);
    ctx.lineTo(cx + 70, cy);
    ctx.stroke();

    // Environmental Obstacles (Thermal/Radiation Arcs on pathways)
    if (this.obstacleActive) {
      ctx.strokeStyle = theme.obstacle;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(leftX + 50, cy - 16);
      ctx.lineTo(leftX + 50, cy + 28);
      ctx.moveTo(rightX - 50, cy - 16);
      ctx.lineTo(rightX - 50, cy + 28);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Twin Motors (Left & Right) driven by Potentiometer Voltage Distribution
    [leftX, rightX].forEach((mx, idx) => {
      const isLeft = idx === 0;
      const power = isLeft ? this.motors.leftPower : this.motors.rightPower;
      const active = isLeft ? this.motors.leftActive : this.motors.rightActive;
      const angle = isLeft ? this.motors.leftAngle : this.motors.rightAngle;

      ctx.save();
      ctx.translate(mx, cy);
      ctx.fillStyle = '#0b1426';
      ctx.strokeStyle = active ? theme.accent : '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-34, -34, 68, 68, 8);
      ctx.fill();
      ctx.stroke();

      // Rotating Rotor (speed scales with motor power)
      ctx.rotate(angle);
      ctx.strokeStyle = active ? theme.secondary : '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.moveTo(-18, 0);
      ctx.lineTo(18, 0);
      ctx.moveTo(0, -18);
      ctx.lineTo(0, 18);
      ctx.stroke();
      ctx.restore();

      // Motor Activation & Power Status Feedback
      ctx.fillStyle = active ? '#39ff14' : '#ff2a5f';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `${isLeft ? 'MOTOR-L' : 'MOTOR-R'}: ${Math.round(power * 100)}%`,
        mx,
        cy - 44
      );
      ctx.fillStyle = active ? theme.accent : '#94a3b8';
      ctx.font = '9px Consolas, monospace';
      ctx.fillText(active ? 'ACTIVE' : 'STANDBY', mx, cy + 62);

      // Scientific Equipment: Cryo-Tank / Spectrometer beside each motor
      const eqX = idx === 0 ? mx - 58 : mx + 44;
      ctx.fillStyle = 'rgba(14, 28, 48, 0.85)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.lineWidth = 1;
      ctx.fillRect(eqX, cy - 24, 14, 58);
      ctx.strokeRect(eqX, cy - 24, 14, 58);
    });
  }

  drawCoolantNode(ctx, theme) {
    const node = this.dials.coolantNode;
    const ready = this.coolantCooldown <= 0;
    ctx.fillStyle = ready ? 'rgba(0, 240, 255, 0.15)' : 'rgba(255, 255, 255, 0.05)';
    ctx.strokeStyle = ready ? theme.accent : '#7f92b0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ready ? theme.accent : '#7f92b0';
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(ready ? 'VENT' : `${this.coolantCooldown.toFixed(0)}s`, node.x, node.y + 3);
  }

  drawPlayer(ctx, theme) {
    const p = this.player;
    const custom = window.G1553.CUSTOMIZATION || { suitColor: '#1e293b', accessory: 'none' };
    const accent = this.inResonance ? '#39ff14' : (theme && theme.accent ? theme.accent : '#00f0ff');

    // Contact shadow on platform beneath player
    const floorY = this.height * 0.42 + 34;
    const distFromFloor = Math.max(0, floorY - (p.y + p.h / 2));
    const shadowScale = Math.max(0.35, 1 - distFromFloor / 110);
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${0.42 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(p.x, floorY + 1, 10 * shadowScale, 2.8 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle resonance halo when locked in
    if (this.inResonance) {
      const pulse = 0.25 + Math.sin(this.time * 6) * 0.1;
      ctx.save();
      ctx.strokeStyle = `rgba(57, 255, 20, ${pulse})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 15, 19, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.hurtTimer > 0 && Math.floor(p.hurtTimer * 15) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    this.drawOperatorSprite(ctx, {
      suitColor: custom.suitColor,
      accessory: custom.accessory,
      accent,
      facing: p.facing,
      vx: p.vx,
      vy: p.vy,
      grounded: p.grounded,
      time: this.time
    });

    ctx.restore();
  }

  drawOperatorSprite(ctx, opts) {
    const suitColor = opts.suitColor || '#1e293b';
    const accessory = opts.accessory || 'none';
    const accent = opts.accent || '#00f0ff';
    const facing = opts.facing >= 0 ? 1 : -1;
    const vx = opts.vx || 0;
    const grounded = opts.grounded !== false;
    const t = opts.time || 0;

    const speedRatio = Math.min(1, Math.abs(vx) / 220);
    const moving = grounded && speedRatio > 0.08;
    const runPhase = t * (9 + speedRatio * 5);
    const bob = moving
      ? -Math.abs(Math.sin(runPhase)) * 1.6
      : (grounded ? Math.sin(t * 3.2) * 0.65 : -0.6);
    const legSwing = moving ? Math.sin(runPhase) * 3.8 * speedRatio : (grounded ? 0 : 2.2);
    const armSwing = moving ? -Math.sin(runPhase) * 3.2 * speedRatio : (grounded ? Math.sin(t * 3.2) * 0.5 : -2.6);
    const lean = Math.max(-0.14, Math.min(0.14, (vx / 260) * 0.12));

    ctx.save();
    ctx.scale(facing, 1);
    ctx.rotate(lean);

    // 1. Flowing Energy Cape (behind body)
    if (accessory === 'cape') {
      const wave1 = Math.sin(t * 6.5) * (1.8 + speedRatio * 2.5);
      const wave2 = Math.cos(t * 5.5) * (1.4 + speedRatio * 2.0);
      const capeGrad = ctx.createLinearGradient(-4, -5, -18 - speedRatio * 4, 14);
      capeGrad.addColorStop(0, accent);
      capeGrad.addColorStop(0.55, 'rgba(0, 240, 255, 0.42)');
      capeGrad.addColorStop(1, 'rgba(0, 240, 255, 0.05)');
      ctx.fillStyle = capeGrad;
      ctx.beginPath();
      ctx.moveTo(-4, -5 + bob);
      ctx.quadraticCurveTo(-11, 2 + wave1 * 0.5, -16 - speedRatio * 4, 11 + wave1);
      ctx.lineTo(-10 - speedRatio * 2, 13 + wave2);
      ctx.quadraticCurveTo(-6, 5, -3, 7 + bob);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Containment Jetpack / Backpack
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-10.5, -4 + bob, 4.5, 11, 2);
    ctx.fill();
    ctx.stroke();
    // Backpack status LED
    ctx.fillStyle = accent;
    ctx.fillRect(-9.2, -2 + bob, 2, 2);
    // Airborne thruster flame
    if (!grounded) {
      const flameH = 4 + Math.sin(t * 36) * 2;
      const flameGrad = ctx.createLinearGradient(-8.2, 7 + bob, -8.2, 7 + bob + flameH);
      flameGrad.addColorStop(0, '#ffffff');
      flameGrad.addColorStop(0.5, accent);
      flameGrad.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-10, 7 + bob);
      ctx.lineTo(-6.5, 7 + bob);
      ctx.lineTo(-8.2, 7 + bob + flameH);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Back Arm
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1.5, -2.5 + bob);
    ctx.lineTo(3.5 - armSwing * 0.7, 3.5 + bob);
    ctx.stroke();

    // 4. Articulated Legs & Armored Boots
    const drawLeg = (offsetX, swing, isFront) => {
      const footX = offsetX + swing;
      const footY = grounded ? 12.2 : 10.6;
      ctx.strokeStyle = isFront ? suitColor : '#0f172a';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(offsetX, 6.2 + bob);
      ctx.lineTo(footX, footY - 1.2);
      ctx.stroke();

      // Boot shell
      ctx.fillStyle = isFront ? '#1e293b' : '#0f172a';
      ctx.beginPath();
      ctx.roundRect(footX - 2.3, footY - 1.8, 5.4, 3.4, 1.4);
      ctx.fill();
      // Glowing sole accent
      ctx.fillStyle = accent;
      ctx.fillRect(footX - 1.5, footY + 0.9, 3.8, 0.9);
    };
    drawLeg(-2.5, -legSwing, false);
    drawLeg(2.2, legSwing, true);

    // 5. Layered Lab Suit Torso
    const bodyGrad = ctx.createLinearGradient(-7, -6 + bob, 7, 7 + bob);
    bodyGrad.addColorStop(0, suitColor);
    bodyGrad.addColorStop(1, '#090f1d');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-6.5, -5.5 + bob, 13, 13, 3.5);
    ctx.fill();
    ctx.stroke();

    // Chest armor collar / shoulder trim
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.roundRect(-5.2, -4.5 + bob, 10.4, 3.2, 1.5);
    ctx.fill();

    // Chest Arc-Core Indicator
    ctx.fillStyle = '#090f1d';
    ctx.beginPath();
    ctx.arc(1.2, 1.0 + bob, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(1.2, 1.0 + bob, 1.35, 0, Math.PI * 2);
    ctx.fill();

    // Utility Belt
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-6.2, 5.0 + bob, 12.4, 2.2);
    ctx.fillStyle = accent;
    ctx.fillRect(0.2, 5.3 + bob, 2.4, 1.5);

    // 6. Front Arm & Glove
    ctx.strokeStyle = suitColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-1.5, -2.5 + bob);
    ctx.lineTo(-0.5 + armSwing, 3.8 + bob);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(-0.5 + armSwing, 4.2 + bob, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // 7. Holo-Antenna Accessory
    if (accessory === 'antenna') {
      const pulseR = 1.8 + Math.sin(t * 7) * 0.6;
      ctx.strokeStyle = '#39ff14';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-2.5, -15 + bob);
      ctx.lineTo(-4.0, -22 + bob);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(57, 255, 20, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(-4.0, -22 + bob, pulseR + 1.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#39ff14';
      ctx.beginPath();
      ctx.arc(-4.0, -22 + bob, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Futuristic Helmet & Reflective Visor
    const headY = -10.2 + bob;
    const helmGrad = ctx.createRadialGradient(-2, headY - 2, 1, 0, headY, 8);
    helmGrad.addColorStop(0, '#334155');
    helmGrad.addColorStop(0.6, '#0f172a');
    helmGrad.addColorStop(1, '#020617');
    ctx.fillStyle = helmGrad;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, headY, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ear comms node
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(-7.2, headY - 1.8, 2.2, 3.6, 1);
    ctx.fill();

    // Visor faceplate
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.roundRect(-0.5, headY - 3.3, 6.8, 5.4, 2.4);
    ctx.fill();

    // Glowing Visor Strip
    const visorGrad = ctx.createLinearGradient(0, headY - 2, 6, headY + 1);
    visorGrad.addColorStop(0, accent);
    visorGrad.addColorStop(1, '#ffffff');
    ctx.fillStyle = visorGrad;
    ctx.beginPath();
    ctx.roundRect(0.6, headY - 2.1, 4.9, 2.9, 1.3);
    ctx.fill();

    // Specular glint on helmet dome
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-2.0, headY - 3.6, 2.2, 1.0, -0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawFrictionButton(ctx, theme) {
    const btn = this.dials.frictionBtn;
    const isZero = this.frictionMode === 'zero';
    ctx.fillStyle = isZero ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 183, 3, 0.18)';
    ctx.strokeStyle = isZero ? '#38bdf8' : '#ffb703';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isZero ? '#38bdf8' : '#ffb703';
    ctx.font = 'bold 8px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isZero ? 'ZERO-F' : 'HIGH-F', btn.x, btn.y + 3);
  }

  drawMovableBlock(ctx, dockX, floorY, theme) {
    // Docking Pad
    ctx.fillStyle = this.block.docked ? 'rgba(57, 255, 20, 0.28)' : 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = this.block.docked ? '#39ff14' : theme.secondary;
    ctx.lineWidth = 1.5;
    ctx.fillRect(dockX - 16, floorY - 4, 32, 4);
    ctx.strokeRect(dockX - 16, floorY - 4, 32, 4);

    // Movable Containment Block
    ctx.fillStyle = this.block.docked ? '#14532d' : '#1e293b';
    ctx.strokeStyle = this.block.docked ? '#39ff14' : theme.accent;
    ctx.lineWidth = 1.5;
    ctx.fillRect(this.block.x - this.block.w / 2, this.block.y - this.block.h / 2, this.block.w, this.block.h);
    ctx.strokeRect(this.block.x - this.block.w / 2, this.block.y - this.block.h / 2, this.block.w, this.block.h);

    ctx.fillStyle = this.block.docked ? '#39ff14' : '#7f92b0';
    ctx.font = '9px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(this.block.docked ? 'DOCKED +20%' : 'DOCK +20%', dockX, floorY + 24);
  }

  drawCollectibles(ctx) {
    if (!this.collectibles) return;
    for (const c of this.collectibles) {
      const bob = Math.sin(this.time * 4 + c.x) * 3;
      ctx.save();
      ctx.translate(c.x, c.y + bob);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = c.color;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
    }
  }

  drawPotentiometerSlider(ctx, slider, value, target, tolerance, colors) {
    const left = slider.x - slider.w / 2;
    const y = slider.y;
    const aligned = Math.abs(value - target) <= tolerance;

    // Resistive track background
    ctx.fillStyle = 'rgba(11, 19, 36, 0.9)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(left, y - 8, slider.w, 16, 8);
    ctx.fill();
    ctx.stroke();

    // Target half-life tolerance band
    const tMin = Math.max(0, target - tolerance);
    const tMax = Math.min(1, target + tolerance);
    ctx.fillStyle = 'rgba(57, 255, 20, 0.35)';
    ctx.fillRect(left + tMin * slider.w, y - 7, (tMax - tMin) * slider.w, 14);

    // Movable Sliding Wiper
    const wiperX = left + value * slider.w;
    ctx.fillStyle = aligned ? colors.green : colors.cyan;
    ctx.beginPath();
    ctx.roundRect(wiperX - 7, y - 15, 14, 30, 4);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Real-time Voltage & Alignment Feedback
    const volts = (value * 12).toFixed(2);
    const targetVolts = (target * 12).toFixed(2);
    ctx.fillStyle = aligned ? colors.green : colors.text;
    ctx.font = 'bold 12px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `HALF-LIFE POTENTIOMETER: ${volts}V / ${targetVolts}V  [${aligned ? 'ALIGNED' : 'ADJUST'}]`,
      slider.x,
      y - 24
    );
    ctx.fillStyle = colors.textDim;
    ctx.font = '10px Consolas, monospace';
    ctx.fillText('DRAG WIPER OR PRESS Q / E', slider.x, y + 30);
  }
};
