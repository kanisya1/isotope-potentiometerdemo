/**
 * G1553: Isotope Potentiometer - Main Controller & State Machine
 */
(function () {
  const { LEVELS } = window.G1553;
  const audio = new window.G1553.Audio();

  const canvas = document.getElementById('game-canvas');
  const screens = {
    menu: document.getElementById('screen-menu'),
    levels: document.getElementById('screen-levels'),
    instructions: document.getElementById('screen-instructions'),
    settings: document.getElementById('screen-settings'),
    shop: document.getElementById('screen-shop'),
    exit: document.getElementById('screen-exit'),
    pause: document.getElementById('screen-pause'),
    complete: document.getElementById('screen-complete'),
    gameover: document.getElementById('screen-gameover'),
  };

  const hud = {
    level: document.getElementById('hud-level'),
    stability: document.getElementById('hud-stability'),
    lock: document.getElementById('hud-lock'),
    time: document.getElementById('hud-time'),
    score: document.getElementById('hud-score'),
    coins: document.getElementById('hud-coins'),
    dot: document.getElementById('core-status-dot'),
  };

  let currentLevelIdx = 0;
  let lastTime = performance.now();
  const STORAGE_KEY = 'g1553_completed_levels';
  const REWARDS_KEY = 'g1553_rewards_v1';

  const ACHIEVEMENTS = [
    { id: 'first_lock', title: 'First Calibration', coins: 50 },
    { id: 'dual_master', title: 'Harmonic Engineer', coins: 100 },
    { id: 'vault_hero', title: 'Criticality Hero', coins: 200 },
    { id: 'high_stability', title: 'Steady Hands (90%+)', coins: 60 }
  ];

  function loadRewards() {
    try {
      return JSON.parse(localStorage.getItem(REWARDS_KEY) || '{"coins":0,"unlocked":[]}');
    } catch {
      return { coins: 0, unlocked: [] };
    }
  }

  function saveRewards(data) {
    localStorage.setItem(REWARDS_KEY, JSON.stringify(data));
    if (hud.coins) hud.coins.textContent = String(data.coins);
  }

  function grantAchievement(id) {
    const data = loadRewards();
    if (data.unlocked.includes(id)) return 0; // Prevent duplicate collection
    const ach = ACHIEVEMENTS.find((a) => a.id === id);
    if (!ach) return 0;
    data.unlocked.push(id);
    data.coins += ach.coins;
    saveRewards(data);
    return ach.coins;
  }

  saveRewards(loadRewards());

  function getCompletedLevels() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function markLevelCompleted(levelId) {
    const completed = getCompletedLevels();
    if (!completed.includes(levelId)) {
      completed.push(levelId);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
    }
    refreshLevelCards();
  }

  function refreshLevelCards() {
    const completed = getCompletedLevels();
    document.querySelectorAll('.level-card').forEach((card) => {
      const idx = parseInt(card.dataset.level, 10);
      const lvlNum = card.querySelector('.lvl-num');
      if (lvlNum) {
        lvlNum.textContent = completed.includes(idx + 1) ? `LVL 0${idx + 1} ✓` : `LVL 0${idx + 1}`;
      }
    });
  }
  refreshLevelCards();

  function showScreen(name) {
    Object.values(screens).forEach((el) => el.classList.remove('active'));
    if (name && screens[name]) {
      screens[name].classList.add('active');
    }
  }

  const COLLECTIBLES_KEY = 'g1553_collectibles_v1';
  function getCollectedItems() {
    try {
      return JSON.parse(localStorage.getItem(COLLECTIBLES_KEY) || '[]');
    } catch {
      return [];
    }
  }

  const engine = new window.G1553.Engine(canvas, audio, {
    getCollected: getCollectedItems,
    onCollect(item) {
      const list = getCollectedItems();
      if (!list.includes(item.id)) {
        list.push(item.id);
        localStorage.setItem(COLLECTIBLES_KEY, JSON.stringify(list));
        const r = loadRewards();
        r.coins += item.coins;
        saveRewards(r);
      }
    },
    onHudUpdate(data) {
      hud.level.textContent = `0${data.levelId} / 0${LEVELS.length}`;
      hud.stability.textContent = `${data.stability}%`;
      hud.lock.textContent = `${data.lockProgress}%`;
      const mins = String(Math.floor(data.timeRemaining / 60)).padStart(2, '0');
      const secs = String(data.timeRemaining % 60).padStart(2, '0');
      hud.time.textContent = `${mins}:${secs}`;
      hud.time.style.color = data.timeRemaining <= 15 ? '#ff2a5f' : '#00f0ff';
      hud.score.textContent = String(data.score).padStart(4, '0');
      hud.dot.style.background = data.inResonance ? '#39ff14' : '#00f0ff';
    },
    onLevelComplete(result) {
      markLevelCompleted(result.level.id);
      let earnedCoins = 0;
      if (result.level.id === 1) earnedCoins += grantAchievement('first_lock');
      if (result.level.id === 2) earnedCoins += grantAchievement('dual_master');
      if (result.level.id === 3) earnedCoins += grantAchievement('vault_hero');
      if (result.stability >= 90) earnedCoins += grantAchievement('high_stability');

      // Mode-specific progress & non-duplicate rewards
      const mp = loadModeProgress();
      const mode = engine.mode || 'standard';
      if (mode === 'time_challenge' && !mp.time_challenge.includes(result.level.id)) {
        mp.time_challenge.push(result.level.id);
        localStorage.setItem(MODES_KEY, JSON.stringify(mp));
        const r = loadRewards(); r.coins += 75; saveRewards(r); earnedCoins += 75;
      } else if (mode === 'puzzle_master' && !mp.puzzle_master.includes(result.level.id)) {
        mp.puzzle_master.push(result.level.id);
        localStorage.setItem(MODES_KEY, JSON.stringify(mp));
        const r = loadRewards(); r.coins += 120; saveRewards(r); earnedCoins += 120;
      }
      refreshModeBadge();

      const hasNext = currentLevelIdx + 1 < LEVELS.length;
      document.getElementById('complete-title').textContent = hasNext
        ? `${result.level.code} STABILIZED`
        : 'ALL SECTORS STABILIZED';
      document.getElementById('complete-stats').textContent =
        `Stability: ${result.stability}% • Score: ${result.score}${earnedCoins > 0 ? ` • +${earnedCoins} Coins` : ''}`;
      document.getElementById('btn-next-level').style.display = hasNext ? 'block' : 'none';
      showScreen('complete');
    },
    onGameOver(result) {
      if (engine.mode === 'survival') {
        const survived = Math.floor(engine.time);
        const mp = loadModeProgress();
        if (survived > mp.survival_best) {
          mp.survival_best = survived;
          localStorage.setItem(MODES_KEY, JSON.stringify(mp));
        }
        const bonus = Math.floor(survived / 15) * 10;
        if (bonus > 0) {
          const r = loadRewards(); r.coins += bonus; saveRewards(r);
        }
        refreshModeBadge();
        document.getElementById('gameover-stats').textContent =
          `SURVIVED ${survived}s • +${bonus} Coins • Score: ${result.score}`;
      } else {
        document.getElementById('gameover-stats').textContent =
          `${result.reason || 'CORE OVERLOAD'} — ${result.level.isotope}. Final Score: ${result.score}`;
      }
      showScreen('gameover');
    }
  });

  const modeSelect = document.getElementById('game-mode-select');
  const modeBadge = document.getElementById('mode-progress-badge');
  const MODES_KEY = 'g1553_modes_v1';

  function loadModeProgress() {
    try {
      return JSON.parse(localStorage.getItem(MODES_KEY) || '{"time_challenge":[],"puzzle_master":[],"survival_best":0}');
    } catch {
      return { time_challenge: [], puzzle_master: [], survival_best: 0 };
    }
  }

  function refreshModeBadge() {
    if (!modeSelect || !modeBadge) return;
    const m = modeSelect.value;
    const mp = loadModeProgress();
    if (m === 'time_challenge') modeBadge.textContent = `Cleared: ${mp.time_challenge.length}/3`;
    else if (m === 'puzzle_master') modeBadge.textContent = `Cleared: ${mp.puzzle_master.length}/3`;
    else if (m === 'survival') modeBadge.textContent = `Best: ${mp.survival_best}s`;
    else modeBadge.textContent = '';
  }
  if (modeSelect) {
    modeSelect.addEventListener('change', refreshModeBadge);
    refreshModeBadge();
  }

  function startLevel(idx, carryScore = 0) {
    audio.init();
    currentLevelIdx = idx;
    showScreen(null);
    const selectedMode = modeSelect ? modeSelect.value : 'standard';
    engine.loadLevel(LEVELS[idx], carryScore, selectedMode);
  }

  function togglePause() {
    if (!engine.running) return;
    engine.paused = !engine.paused;
    showScreen(engine.paused ? 'pause' : null);
  }

  // Main Menu Navigation
  document.getElementById('btn-menu-play').addEventListener('click', () => {
    audio.init();
    audio.playTone(520, 0.08, 'sine', 0.06);
    showScreen('levels');
  });

  document.getElementById('btn-menu-instructions').addEventListener('click', () => {
    audio.init();
    audio.playTone(480, 0.08, 'sine', 0.06);
    showScreen('instructions');
  });

  document.getElementById('btn-menu-settings').addEventListener('click', () => {
    audio.init();
    audio.playTone(480, 0.08, 'sine', 0.06);
    showScreen('settings');
  });

  // Customization Shop
  const SHOP_KEY = 'g1553_shop_v1';
  const SHOP_CATALOG = [
    { id: 'suit_slate', type: 'suit', name: 'Standard Slate', color: '#1e293b', price: 0 },
    { id: 'suit_cobalt', type: 'suit', name: 'Cryo Cobalt', color: '#1d4ed8', price: 50 },
    { id: 'suit_gold', type: 'suit', name: 'Solar Gold', color: '#b45309', price: 100 },
    { id: 'suit_crimson', type: 'suit', name: 'Crimson Ops', color: '#9f1239', price: 150 },
    { id: 'acc_antenna', type: 'acc', name: 'Holo-Antenna', value: 'antenna', price: 60 },
    { id: 'acc_cape', type: 'acc', name: 'Energy Cape', value: 'cape', price: 120 }
  ];

  function loadShop() {
    try {
      return JSON.parse(localStorage.getItem(SHOP_KEY) || '{"owned":["suit_slate"],"suit":"suit_slate","acc":"none"}');
    } catch {
      return { owned: ['suit_slate'], suit: 'suit_slate', acc: 'none' };
    }
  }

  function applyCustomization() {
    const s = loadShop();
    const suitItem = SHOP_CATALOG.find((i) => i.id === s.suit) || SHOP_CATALOG[0];
    const accItem = SHOP_CATALOG.find((i) => i.id === s.acc);
    window.G1553.CUSTOMIZATION = {
      suitColor: suitItem.color,
      accessory: accItem ? accItem.value : 'none'
    };
  }
  applyCustomization();

  function renderShop() {
    const s = loadShop();
    const rewards = loadRewards();
    const coinsLbl = document.getElementById('shop-coins-label');
    if (coinsLbl) coinsLbl.textContent = `${rewards.coins} COINS`;

    // Draw live character preview
    const pCanvas = document.getElementById('shop-preview-canvas');
    if (pCanvas) {
      const pCtx = pCanvas.getContext('2d');
      pCtx.clearRect(0, 0, 110, 110);
      pCtx.save();
      pCtx.translate(55, 60);
      pCtx.scale(1.8, 1.8);
      const custom = window.G1553.CUSTOMIZATION;
      pCtx.fillStyle = custom.suitColor;
      pCtx.strokeStyle = '#00f0ff';
      pCtx.lineWidth = 1.5;
      pCtx.beginPath();
      pCtx.roundRect(-9, -8, 18, 22, 4);
      pCtx.fill();
      pCtx.stroke();
      pCtx.fillStyle = '#0f172a';
      pCtx.beginPath();
      pCtx.arc(0, -9, 7, 0, Math.PI * 2);
      pCtx.fill();
      pCtx.stroke();
      pCtx.fillStyle = '#00f0ff';
      pCtx.fillRect(1, -11, 5, 3);
      pCtx.restore();
    }

    const grid = document.getElementById('shop-items-grid');
    if (!grid) return;
    grid.innerHTML = '';
    SHOP_CATALOG.forEach((item) => {
      const owned = s.owned.includes(item.id);
      const equipped = s.suit === item.id || s.acc === item.id;
      const btn = document.createElement('button');
      btn.className = 'secondary-btn';
      btn.style.fontSize = '0.78rem';
      btn.style.padding = '8px';
      btn.textContent = equipped ? `${item.name} [EQUIPPED]` : (owned ? `${item.name} [EQUIP]` : `${item.name} (${item.price}c)`);
      btn.addEventListener('click', () => {
        if (owned) {
          if (item.type === 'suit') s.suit = item.id;
          else s.acc = s.acc === item.id ? 'none' : item.id;
          localStorage.setItem(SHOP_KEY, JSON.stringify(s));
          applyCustomization();
          renderShop();
        } else if (rewards.coins >= item.price) {
          rewards.coins -= item.price;
          saveRewards(rewards);
          s.owned.push(item.id);
          if (item.type === 'suit') s.suit = item.id;
          else s.acc = item.id;
          localStorage.setItem(SHOP_KEY, JSON.stringify(s));
          applyCustomization();
          audio.playTone(680, 0.12, 'sine', 0.07);
          renderShop();
        } else {
          audio.playTone(180, 0.12, 'sawtooth', 0.06);
        }
      });
      grid.appendChild(btn);
    });
  }

  document.getElementById('btn-menu-shop').addEventListener('click', () => {
    audio.init();
    audio.playTone(520, 0.08, 'sine', 0.06);
    renderShop();
    showScreen('shop');
  });

  document.getElementById('btn-menu-exit').addEventListener('click', () => {
    audio.init();
    audio.playTone(260, 0.14, 'triangle', 0.06);
    showScreen('exit');
  });

  document.getElementById('btn-reinit').addEventListener('click', () => {
    audio.playTone(560, 0.1, 'sine', 0.06);
    showScreen('menu');
  });

  document.querySelectorAll('.back-to-menu-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.playTone(420, 0.07, 'sine', 0.05);
      showScreen('menu');
    });
  });

  // Settings Controls
  const settingAudio = document.getElementById('setting-audio');
  const settingSensitivity = document.getElementById('setting-sensitivity');
  const settingGlow = document.getElementById('setting-glow');
  const muteBtn = document.getElementById('btn-mute');

  settingAudio.addEventListener('change', () => {
    audio.muted = !settingAudio.checked;
    muteBtn.textContent = audio.muted ? '🔇' : '🔊';
  });

  settingSensitivity.addEventListener('change', () => {
    window.G1553.CONFIG.PHYSICS.DIAL_SENSITIVITY = parseFloat(settingSensitivity.value);
  });

  settingGlow.addEventListener('change', () => {
    document.body.classList.toggle('no-glow', !settingGlow.checked);
  });

  // Level select buttons
  document.querySelectorAll('.level-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.level, 10);
      startLevel(idx, 0);
    });
  });

  // Modal & Header buttons
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-restart-pause').addEventListener('click', () => startLevel(currentLevelIdx, 0));
  document.getElementById('btn-retry').addEventListener('click', () => startLevel(currentLevelIdx, 0));
  document.getElementById('btn-next-level').addEventListener('click', () => {
    startLevel(currentLevelIdx + 1, engine.score);
  });

  ['btn-menu-pause', 'btn-menu-complete', 'btn-menu-gameover'].forEach((id) => {
    document.getElementById(id).addEventListener('click', () => {
      engine.running = false;
      showScreen('menu');
    });
  });

  muteBtn.addEventListener('click', () => {
    const muted = audio.toggleMute();
    muteBtn.textContent = muted ? '🔇' : '🔊';
    settingAudio.checked = !muted;
  });

  // Pointer Events (Mouse & Touch unified)
  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const pos = getCanvasPos(e);
    engine.handlePointerDown(pos.x, pos.y);
  });

  canvas.addEventListener('pointermove', (e) => {
    const pos = getCanvasPos(e);
    engine.handlePointerMove(pos.x, pos.y);
  });

  canvas.addEventListener('pointerup', () => engine.handlePointerUp());
  canvas.addEventListener('pointercancel', () => engine.handlePointerUp());

  // Keyboard Controls
  window.addEventListener('keydown', (e) => {
    engine.keys[e.code] = true;
    if (e.code === 'Space') {
      e.preventDefault();
      engine.triggerPulse();
    } else if (e.code === 'KeyF') {
      engine.toggleFriction();
    } else if (e.code === 'KeyP') {
      togglePause();
    } else if (e.code === 'KeyM') {
      const muted = audio.toggleMute();
      muteBtn.textContent = muted ? '🔇' : '🔊';
    }
  });

  window.addEventListener('keyup', (e) => {
    engine.keys[e.code] = false;
  });

  window.addEventListener('resize', () => engine.resize());

  // Mobile / Tablet Touch Controls
  function bindTouchKey(btnId, keyCode) {
    const el = document.getElementById(btnId);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      engine.keys[keyCode] = true;
    });
    const release = () => { engine.keys[keyCode] = false; };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  }
  bindTouchKey('touch-left', 'ArrowLeft');
  bindTouchKey('touch-right', 'ArrowRight');
  bindTouchKey('touch-jump', 'ArrowUp');

  // Main Animation Loop
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    engine.update(dt);
    engine.render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
