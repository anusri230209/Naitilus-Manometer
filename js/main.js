(function () {
  "use strict";

  const SETTINGS_KEY = "nautilus-manometer-settings-v1";

  function loadSettings() {
    const defaults = {
      difficulty: "standard",
      units: "atm",
      showGrid: true,
      sound: true,
      effects: true
    };
    try {
      const raw = window.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch (_err) {
      return defaults;
    }
  }

  function saveSettings(settings) {
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (_err) {
      // Ignore storage errors (e.g. restricted private mode)
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const game = new window.NautilusGame({
      gameCanvas: document.getElementById("game-canvas"),
      manometerCanvas: document.getElementById("manometer-canvas"),
      manometerZone: document.getElementById("manometer-zone"),
      utubeCanvas1: document.getElementById("utube-canvas-1"),
      utubeDelta1: document.getElementById("utube-delta-1"),
      utubeCanvas2: document.getElementById("utube-canvas-2"),
      utubeDelta2: document.getElementById("utube-delta-2"),
      utubeCanvas3: document.getElementById("utube-canvas-3"),
      utubeDelta3: document.getElementById("utube-delta-3"),
      utubeSummary: document.getElementById("utube-summary"),
      stageWrapper: document.querySelector(".stage-wrapper"),
      hudDepth: document.getElementById("hud-depth"),
      hudPressure: document.getElementById("hud-pressure"),
      hudHullFill: document.getElementById("hud-hull-fill"),
      hudHullText: document.getElementById("hud-hull-text"),
      hudScore: document.getElementById("hud-score"),
      statusHint: document.getElementById("status-hint"),
      pauseBtn: document.getElementById("btn-pause"),
      overlayMenu: document.getElementById("overlay-menu"),
      overlayInstructions: document.getElementById("overlay-instructions"),
      overlaySettings: document.getElementById("overlay-settings"),
      overlayPause: document.getElementById("overlay-pause"),
      overlayGameover: document.getElementById("overlay-gameover"),
      finalDepth: document.getElementById("final-depth"),
      finalScore: document.getElementById("final-score"),
      levelBanner: document.getElementById("level-banner"),
      levelTag: document.getElementById("level-tag"),
      levelTitle: document.getElementById("level-title"),
      levelTimer: document.getElementById("level-timer"),
      levelDesc: document.getElementById("level-desc"),
      levelProgressFill: document.getElementById("level-progress-fill"),
      valvePortBtn: document.getElementById("btn-valve-port"),
      valveCrossBtn: document.getElementById("btn-valve-cross"),
      valveReliefBtn: document.getElementById("btn-valve-relief"),
      ballastButtons: [
        document.getElementById("btn-left-inc"),
        document.getElementById("btn-left-dec"),
        document.getElementById("btn-right-inc"),
        document.getElementById("btn-right-dec")
      ],
      adjustmentsLeft: document.getElementById("adjustments-left")
    });

    // Settings controls
    const difficultySelect = document.getElementById("setting-difficulty");
    const unitsSelect = document.getElementById("setting-units");
    const gridToggle = document.getElementById("setting-grid");
    const soundToggle = document.getElementById("setting-sound");
    const effectsToggle = document.getElementById("setting-effects");

    const initialSettings = loadSettings();
    difficultySelect.value = initialSettings.difficulty;
    unitsSelect.value = initialSettings.units;
    gridToggle.checked = initialSettings.showGrid;
    soundToggle.checked = initialSettings.sound;
    effectsToggle.checked = initialSettings.effects;
    game.applySettings(initialSettings);

    const onSettingsChange = () => {
      const updated = {
        difficulty: difficultySelect.value,
        units: unitsSelect.value,
        showGrid: gridToggle.checked,
        sound: soundToggle.checked,
        effects: effectsToggle.checked
      };
      saveSettings(updated);
      game.applySettings(updated);
    };

    difficultySelect.addEventListener("change", onSettingsChange);
    unitsSelect.addEventListener("change", onSettingsChange);
    gridToggle.addEventListener("change", onSettingsChange);
    soundToggle.addEventListener("change", onSettingsChange);
    effectsToggle.addEventListener("change", onSettingsChange);

    // Main screen & overlay navigation
    document.getElementById("btn-start").addEventListener("click", () => {
      game.startNewDive();
    });

    document.getElementById("btn-instructions").addEventListener("click", () => {
      game.showInstructions();
    });

    document.getElementById("btn-settings").addEventListener("click", () => {
      game.showSettings();
    });

    document.getElementById("btn-instructions-back").addEventListener("click", () => {
      game.returnToMenu();
    });

    document.getElementById("btn-settings-back").addEventListener("click", () => {
      game.returnToMenu();
    });

    document.getElementById("btn-resume").addEventListener("click", () => {
      game.togglePause();
    });

    document.getElementById("btn-pause").addEventListener("click", () => {
      game.togglePause();
    });

    document.getElementById("btn-restart").addEventListener("click", () => {
      game.startNewDive();
    });

    document.getElementById("btn-restart-pause").addEventListener("click", () => {
      game.startNewDive();
    });

    document.getElementById("btn-menu-pause").addEventListener("click", () => {
      game.returnToMenu();
    });

    document.getElementById("btn-menu-gameover").addEventListener("click", () => {
      game.returnToMenu();
    });

    // Interactive left/right ballast pressure controls (pointer tap/hold + keyboard click)
    const bindValve = (id, side, dir) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener("click", (event) => {
        // Keyboard activation only (pointer taps are handled in pointerdown)
        if (event.detail === 0) {
          game.adjustBallast(side, dir * 1.5);
        }
      });
      btn.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        game.adjustBallast(side, dir * 1.5);
        game.setBallastHold(side, dir);
      });
      const stopHold = () => game.setBallastHold(null, 0);
      btn.addEventListener("pointerup", stopHold);
      btn.addEventListener("pointerleave", stopHold);
      btn.addEventListener("pointercancel", stopHold);
    };

    bindValve("btn-left-inc", "left", 1);
    bindValve("btn-left-dec", "left", -1);
    bindValve("btn-right-inc", "right", 1);
    bindValve("btn-right-dec", "right", -1);

    // Mobile / touch Ascend & Dive buttons
    const bindDepthTouch = (id, dir) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        game.setDepthHold(dir);
      });
      const stopDepth = () => game.setDepthHold(0);
      btn.addEventListener("pointerup", stopDepth);
      btn.addEventListener("pointerleave", stopDepth);
      btn.addEventListener("pointercancel", stopDepth);
    };

    bindDepthTouch("btn-mobile-ascend", -1);
    bindDepthTouch("btn-mobile-dive", 1);

    document.getElementById("btn-valve-port").addEventListener("click", () => {
      game.toggleValve("portOpen");
    });
    document.getElementById("btn-valve-cross").addEventListener("click", () => {
      game.toggleValve("crossFlowOpen");
    });
    document.getElementById("btn-valve-relief").addEventListener("click", () => {
      game.toggleValve("reliefOpen");
    });

    window.addEventListener("keydown", (event) => {
      if (["ArrowUp", "ArrowDown", "Space"].includes(event.code)) {
        event.preventDefault();
      }
      game.handleKeyDown(event.code);
    });

    window.addEventListener("keyup", (event) => {
      game.handleKeyUp(event.code);
    });

    game.startLoop();
  });
})();
