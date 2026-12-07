(function (global) {
  "use strict";

  const STATE = {
    MENU: "menu",
    INSTRUCTIONS: "instructions",
    SETTINGS: "settings",
    PLAYING: "playing",
    PAUSED: "paused",
    GAMEOVER: "gameover"
  };

  class NautilusGame {
    constructor(elements) {
      this.canvas = elements.gameCanvas;
      this.ctx = this.canvas.getContext("2d");

      this.manometer = new global.Manometer(
        elements.manometerCanvas,
        elements.manometerZone
      );
      this.utubes = [
        new global.UTubeManometer(elements.utubeCanvas1, elements.utubeDelta1, {
          leftLabel: "SEA",
          rightLabel: "REF"
        }),
        new global.UTubeManometer(elements.utubeCanvas2, elements.utubeDelta2, {
          leftLabel: "FORE",
          rightLabel: "AFT"
        }),
        new global.UTubeManometer(elements.utubeCanvas3, elements.utubeDelta3, {
          leftLabel: "AUX",
          rightLabel: "LAB"
        })
      ];
      this.utubeSummaryEl = elements.utubeSummary;

      this.hud = {
        depth: elements.hudDepth,
        pressure: elements.hudPressure,
        hullFill: elements.hudHullFill,
        hullText: elements.hudHullText,
        score: elements.hudScore,
        statusHint: elements.statusHint,
        pauseBtn: elements.pauseBtn
      };

      this.overlays = {
        menu: elements.overlayMenu,
        instructions: elements.overlayInstructions,
        settings: elements.overlaySettings,
        pause: elements.overlayPause,
        gameover: elements.overlayGameover,
        finalDepth: elements.finalDepth,
        finalScore: elements.finalScore
      };

      this.levelBanner = {
        root: elements.levelBanner,
        tag: elements.levelTag,
        title: elements.levelTitle,
        timer: elements.levelTimer,
        desc: elements.levelDesc,
        progressFill: elements.levelProgressFill
      };

      this.valveButtons = {
        portOpen: elements.valvePortBtn,
        crossFlowOpen: elements.valveCrossBtn,
        reliefOpen: elements.valveReliefBtn
      };
      this.ballastButtons = elements.ballastButtons || [];
      this.adjustmentsEl = elements.adjustmentsLeft;

      this.stageWrapper = elements.stageWrapper;
      this.sfx = new global.SoundFX();
      this.settings = {
        difficulty: "standard",
        units: "atm",
        showGrid: true,
        sound: true,
        effects: true
      };

      this.state = STATE.MENU;
      this.keys = new Set();
      this.lastTime = 0;
      this.rafId = null;

      this.maxDepthMeters = 420;
      this.background = new global.DeepSeaBackground(
        this.canvas.width,
        this.canvas.height
      );
      this.chamber = new global.ConnectedTanksChamber();
      this.vents = new global.TrenchVentSystem(
        this.canvas.width,
        this.canvas.height
      );
      this.crushingDepth = new global.CrushingDepthSystem(
        this.canvas.width,
        this.canvas.height,
        this.maxDepthMeters
      );
      this.resetWorld();
    }

    resetWorld() {
      this.touchDepthDir = 0;
      this.sub = {
        x: 220,
        depth: 60, // Level 1 starts at 60m (7.0 ATM) for clear column imbalance
        vy: 0,     // m/s
        hull: 100, // %
        tilt: 0
      };
      this.ballast = {
        leftOffsetAtm: 0,
        rightPressureAtm: 1.0,
        sealedLeftAtm: null,
        activeHold: null // { side: "left" | "right", dir: 1 | -1 }
      };
      this.valves = {
        portOpen: true,
        crossFlowOpen: true,
        reliefOpen: false
      };
      const baseAdj = this.settings.difficulty === "abyssal" ? 20 : 24;
      this.level = {
        index: 1,
        title: "Equalize Columns",
        toleranceAtm: 0.6,
        holdTime: 0,
        requiredHold: 1.5,
        timeRemaining: null,
        adjustmentsLeft: baseAdj,
        redlineCrossed: false,
        completed: false,
        completeBannerTimer: 0,
        endless: false
      };
      this.holdChargeTimer = 0;
      this.celebration = null;
      this.scorePopTimer = 0;
      this.maxDepthReached = this.sub.depth;
      this.score = 0;
      this.elapsed = 0;
      this.manometer.reset();
      for (const u of this.utubes) {
        u.reset();
      }
      this.chamber.reset([
        global.Manometer.depthToPressure(this.sub.depth),
        4.0,
        this.ballast.rightPressureAtm
      ]);
      this.vents.reset();
      this.crushingDepth.reset();
      this.syncValveButtons();
      this.syncLevelBanner();
      this.syncHud();
    }

    setupLevel(levelIndex) {
      const isAbyssal = this.settings.difficulty === "abyssal";
      const level2Time = isAbyssal ? 35 : 45;
      const configs = {
        1: { depth: 60, rightAtm: 1.0, title: "Equalize Columns", tolerance: 0.6, hold: 1.5, timeLimit: null, adj: isAbyssal ? 20 : 24 },
        2: { depth: 160, rightAtm: 1.0, title: "Deep Trench Balance", tolerance: 0.5, hold: 2.0, timeLimit: level2Time, adj: isAbyssal ? 16 : 20 },
        3: { depth: 250, rightAtm: 4.5, title: "Abyssal Redline Trial", tolerance: 0.4, hold: 2.5, timeLimit: isAbyssal ? 32 : 40, adj: isAbyssal ? 14 : 16 },
        4: { depth: 255, rightAtm: 4.5, title: "Final Convergence", tolerance: 0.35, hold: 3.0, timeLimit: isAbyssal ? 30 : 38, adj: isAbyssal ? 14 : 16 }
      };
      const cfg = configs[levelIndex];
      if (!cfg) {
        this.level.endless = true;
        this.level.completed = true;
        this.level.adjustmentsLeft = isAbyssal ? 14 : 18;
        this.syncValveButtons();
        this.syncLevelBanner();
        return;
      }

      this.sub.depth = cfg.depth;
      this.sub.vy = 0;
      this.ballast.leftOffsetAtm = 0;
      this.ballast.rightPressureAtm = cfg.rightAtm;
      this.level = {
        index: levelIndex,
        title: cfg.title,
        toleranceAtm: cfg.tolerance,
        holdTime: 0,
        requiredHold: cfg.hold,
        timeRemaining: cfg.timeLimit,
        adjustmentsLeft: cfg.adj,
        redlineCrossed: false,
        completed: false,
        completeBannerTimer: 0,
        endless: false
      };
      this.holdChargeTimer = 0;
      const leftStart = global.Manometer.depthToPressure(cfg.depth);
      this.ballast.sealedLeftAtm = null;
      this.valves.portOpen = true;
      this.valves.crossFlowOpen = true;
      this.valves.reliefOpen = false;
      this.chamber.reset(
        levelIndex === 4
          ? [leftStart, 21.0, 14.5, 8.0, cfg.rightAtm]
          : levelIndex === 3
            ? [leftStart, 21.5, 14.0, 7.5, cfg.rightAtm]
            : [leftStart, (leftStart + cfg.rightAtm) * 0.5, cfg.rightAtm]
      );
      this.crushingDepth.reset();
      this.syncValveButtons();
      this.syncLevelBanner();
    }

    toggleValve(key) {
      if (this.state !== STATE.PLAYING) return;
      if (!(key in this.valves)) return;
      if (this.level.adjustmentsLeft <= 0) return;

      this.level.adjustmentsLeft = Math.max(0, this.level.adjustmentsLeft - 1);

      if (key === "portOpen") {
        if (this.valves.portOpen) {
          this.ballast.sealedLeftAtm = this.getSidePressures().leftPressureAtm;
        } else {
          this.ballast.sealedLeftAtm = null;
        }
      }

      this.valves[key] = !this.valves[key];
      this.sfx.playValveClick(this.valves[key] ? 1 : -1);
      this.syncValveButtons();
      this.syncHud();
    }

    syncValveButtons() {
      const exhausted = this.level && this.level.adjustmentsLeft <= 0;
      if (this.valveButtons) {
        for (const [key, btn] of Object.entries(this.valveButtons)) {
          if (btn) {
            btn.classList.toggle("is-open", Boolean(this.valves[key]));
            btn.disabled = exhausted;
          }
        }
      }
      if (this.ballastButtons) {
        for (const btn of this.ballastButtons) {
          if (btn) btn.disabled = exhausted;
        }
      }
      if (this.adjustmentsEl && this.level) {
        this.adjustmentsEl.textContent = `ADJUSTMENTS: ${this.level.adjustmentsLeft}`;
        this.adjustmentsEl.classList.toggle(
          "is-low",
          this.level.adjustmentsLeft > 0 && this.level.adjustmentsLeft <= 5
        );
        this.adjustmentsEl.classList.toggle("is-empty", exhausted);
      }
    }

    adjustBallast(side, deltaAtm, playClick = true, consumeCharge = true) {
      if (this.state !== STATE.PLAYING) return;
      if (this.level.adjustmentsLeft <= 0) return;

      if (consumeCharge) {
        this.level.adjustmentsLeft = Math.max(0, this.level.adjustmentsLeft - 1);
      }
      if (side === "left") {
        if (!this.valves.portOpen) {
          this.ballast.sealedLeftAtm = Math.max(
            0.5,
            Math.min(40, (this.ballast.sealedLeftAtm ?? 7.0) + deltaAtm * 0.5)
          );
        } else {
          this.ballast.leftOffsetAtm = Math.max(
            -15,
            Math.min(25, this.ballast.leftOffsetAtm + deltaAtm)
          );
        }
      } else if (side === "right") {
        this.ballast.rightPressureAtm = Math.max(
          0.5,
          Math.min(40, this.ballast.rightPressureAtm + deltaAtm)
        );
      }
      if (playClick) {
        this.sfx.playValveClick(deltaAtm);
      }
      this.syncValveButtons();
      this.syncHud();
    }

    setBallastHold(side, dir) {
      if (side === null || dir === 0) {
        this.ballast.activeHold = null;
        return;
      }
      this.ballast.activeHold = { side, dir };
    }

    setDepthHold(dir) {
      this.touchDepthDir = dir;
    }

    getSidePressures() {
      const ambient = global.Manometer.depthToPressure(this.sub.depth);
      const ventSurge = this.vents ? this.vents.currentSurgeAtm : 0;
      const crushSurge = this.crushingDepth ? this.crushingDepth.activeCrushAtm : 0;
      const leftPressureAtm =
        !this.valves.portOpen && this.ballast.sealedLeftAtm !== null
          ? this.ballast.sealedLeftAtm + crushSurge
          : Math.max(0.5, ambient + this.ballast.leftOffsetAtm + ventSurge + crushSurge);
      const rightPressureAtm = this.ballast.rightPressureAtm;

      let netPressureAtm;
      if (!this.level.endless && this.level.index >= 2 && this.chamber) {
        const ps = this.chamber.pressures;
        const spread = Math.max(...ps) - Math.min(...ps);
        const avgLoad = ps.reduce((a, b) => a + b, 0) / ps.length;
        netPressureAtm = Math.min(40, 1.0 + spread + Math.max(0, avgLoad - 1.0) * 0.35);
      } else {
        const avgLoad = (leftPressureAtm + rightPressureAtm) * 0.5;
        netPressureAtm = Math.min(
          40,
          1.0 + Math.abs(leftPressureAtm - rightPressureAtm) + Math.max(0, avgLoad - 1.0) * 0.2
        );
      }

      return { leftPressureAtm, rightPressureAtm, netPressureAtm };
    }

    updateLevelProgression(leftPressureAtm, rightPressureAtm, zone, dt) {
      if (this.level.endless) {
        if (zone === "crit") {
          this.sub.hull = 0;
          const summary = document.getElementById("gameover-summary");
          if (summary) {
            summary.textContent =
              "Central pressure gauge hit the redline while managing U-tube columns.";
          }
          return;
        }
        const allBalanced = this.utubes.every((u) => u.isBalanced(this.level.toleranceAtm));
        if (allBalanced) {
          this.level.holdTime = Math.min(3.0, this.level.holdTime + dt);
          if (this.level.holdTime >= 3.0) {
            this.level.holdTime = 0;
            this.score += 500;
            this.scorePopTimer = 0.8;
            this.sfx.playLevelComplete();
            this.triggerCelebration("ALL COLUMNS BALANCED!", "+500 SURVIVAL BONUS", false);
          }
        } else {
          this.level.holdTime = Math.max(0, this.level.holdTime - dt);
        }
        this.syncLevelBanner();
        return;
      }

      if (this.level.completed) {
        if (this.level.completeBannerTimer > 0) {
          this.level.completeBannerTimer = Math.max(0, this.level.completeBannerTimer - dt);
          this.syncLevelBanner();
          if (this.level.completeBannerTimer === 0) {
            this.setupLevel(this.level.index + 1);
          }
        }
        return;
      }

      if (this.level.timeRemaining !== null) {
        this.level.timeRemaining = Math.max(0, this.level.timeRemaining - dt);
        if (this.level.timeRemaining <= 0) {
          this.sub.hull = 0;
          const summary = document.getElementById("gameover-summary");
          if (summary) {
            summary.textContent = `Level ${this.level.index} timer expired before all units were balanced.`;
          }
          this.syncLevelBanner();
          return;
        }
      }

      if (zone === "crit") {
        // Central gauge reached the redline before all units were balanced
        this.level.redlineCrossed = true;
        this.level.holdTime = 0;
        this.sub.hull = 0;
        const summary = document.getElementById("gameover-summary");
        if (summary) {
          summary.textContent =
            "Central pressure gauge hit the redline before all units were balanced.";
        }
      } else {
        const allUtubesBalanced = this.utubes.every((u) =>
          u.isBalanced(this.level.toleranceAtm)
        );
        const balanced =
          this.level.index >= 2
            ? allUtubesBalanced && this.chamber.isBalanced(this.level.toleranceAtm + 0.25)
            : allUtubesBalanced;
        if (balanced) {
          this.level.holdTime = Math.min(
            this.level.requiredHold,
            this.level.holdTime + dt
          );
          if (this.level.holdTime >= this.level.requiredHold) {
            this.completeCurrentLevel();
          }
        } else {
          this.level.holdTime = Math.max(0, this.level.holdTime - dt * 1.5);
        }
      }

      this.syncLevelBanner();
    }

    completeCurrentLevel() {
      const baseBonus = 150 + this.level.index * 100;
      const clearBonus = this.level.redlineCrossed ? Math.round(baseBonus * 0.5) : baseBonus;
      const timeBonus =
        this.level.timeRemaining !== null ? Math.round(this.level.timeRemaining * 15) : 0;
      const totalBonus = clearBonus + timeBonus;

      this.score += totalBonus;
      this.level.completed = true;
      this.level.completeBannerTimer = this.level.index === 2 ? 3.0 : 2.6;
      this.scorePopTimer = 0.9;

      this.sfx.playLevelComplete();
      const subtitle =
        timeBonus > 0
          ? `+${clearBonus} CLEAR  •  +${timeBonus} TIME BONUS`
          : `+${totalBonus} BONUS`;
      const isFinal = this.level.index === 4;
      const isGrand = this.level.index === 2 || isFinal;
      if (isFinal) {
        this.level.completeBannerTimer = 4.2;
      }
      const title =
        isFinal
          ? "FINAL VICTORY — ABYSS CONQUERED!"
          : this.level.index === 2
            ? "LEVEL 2 VICTORY!"
            : `LEVEL ${this.level.index} COMPLETE!`;
      this.triggerCelebration(title, subtitle, isGrand, isFinal);
      this.syncLevelBanner();
    }

    triggerCelebration(title, subtitle, isGrand = false, isFinal = false) {
      const subY = 70 + (this.sub.depth / this.maxDepthMeters) * (this.canvas.height - 140);
      const count = isFinal ? 64 : isGrand ? 46 : 28;
      const sparkles = [];
      const colors = ["#38bdf8", "#e5be67", "#22c55e", "#a78bfa"];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.25;
        const speed = (isFinal ? 120 : isGrand ? 95 : 70) + Math.random() * 175;
        const originX = (isGrand || isFinal) && i % 2 === 1 ? 476 : this.sub.x;
        const originY = (isGrand || isFinal) && i % 2 === 1 ? 310 : subY;
        sparkles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: 2 + Math.random() * 3.5,
          color: colors[i % colors.length]
        });
      }

      const bubbles = [];
      if (isFinal) {
        for (let i = 0; i < 45; i++) {
          bubbles.push({
            x: 80 + Math.random() * (this.canvas.width - 160),
            y: this.canvas.height + Math.random() * 140,
            r: 3 + Math.random() * 7,
            speedY: 75 + Math.random() * 95,
            phase: Math.random() * Math.PI * 2
          });
        }
      }

      this.celebration = {
        elapsed: 0,
        duration: isFinal ? 4.0 : isGrand ? 2.8 : 2.2,
        originX: this.sub.x,
        originY: subY,
        isGrand,
        isFinal,
        title,
        subtitle,
        sparkles,
        bubbles
      };
    }

    syncLevelBanner() {
      const b = this.levelBanner;
      if (!b || !b.root) return;

      const visible = this.state === STATE.PLAYING;
      b.root.hidden = !visible;
      if (!visible) return;

      if (this.level.endless) {
        b.timer.hidden = true;
        b.root.className = this.manometer.getZone() === "warn" ? "level-banner is-warn" : "level-banner";
        b.tag.textContent = "ABYSSAL";
        b.title.textContent = "Manage All 3 U-Tubes";
        b.desc.textContent =
          "Keep all U-tube columns balanced while keeping central pressure below the redline.";
        b.progressFill.style.width = `${Math.round((this.level.holdTime / 3.0) * 100)}%`;
        return;
      }

      if (b.timer) {
        if (this.level.timeRemaining !== null && !this.level.completed) {
          b.timer.hidden = false;
          b.timer.textContent = `${this.level.timeRemaining.toFixed(1)} s`;
          b.timer.classList.toggle("is-urgent", this.level.timeRemaining <= 10);
        } else {
          b.timer.hidden = true;
        }
      }

      if (this.level.completed) {
        b.root.className = "level-banner is-complete";
        b.tag.textContent = "COMPLETE";
        b.title.textContent = `Level ${this.level.index} Cleared`;
        b.desc.textContent = this.level.redlineCrossed
          ? "Columns equalized! Preparing next depth..."
          : "Flawless equalization without crossing the redline!";
        b.progressFill.style.width = "100%";
        return;
      }

      const zone = this.manometer.getZone();
      const pct = Math.round((this.level.holdTime / this.level.requiredHold) * 100);
      b.progressFill.style.width = `${pct}%`;

      if (zone === "crit") {
        b.root.className = "level-banner is-warn";
        b.tag.textContent = "REDLINE";
        b.title.textContent = "Pressure Too High!";
        b.desc.textContent = "Redline crossed! Ease ballast pressure and equalize both columns.";
      } else {
        b.root.className = "level-banner";
        b.tag.textContent = `LEVEL ${this.level.index}`;
        b.title.textContent = this.level.title;
        b.desc.textContent =
          `Equalize both U-tube columns (±${this.level.toleranceAtm.toFixed(1)} ATM) without crossing the redline.`;
      }
    }

    startLoop() {
      if (this.rafId !== null) return;
      this.lastTime = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
        this.lastTime = now;

        if (this.state === STATE.PLAYING) {
          this.update(dt);
        } else if (
          this.state === STATE.MENU ||
          this.state === STATE.INSTRUCTIONS ||
          this.state === STATE.SETTINGS
        ) {
          this.background.update(dt * 0.45);
        }
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    startNewDive() {
      this.resetWorld();
      this.setState(STATE.PLAYING);
    }

    showInstructions() {
      this.setState(STATE.INSTRUCTIONS);
    }

    showSettings() {
      this.setState(STATE.SETTINGS);
    }

    returnToMenu() {
      this.resetWorld();
      this.setState(STATE.MENU);
    }

    applySettings(nextSettings) {
      this.settings = { ...this.settings, ...nextSettings };
      this.manometer.setUnit(this.settings.units);
      this.sfx.setEnabled(this.settings.sound);
      if (this.stageWrapper) {
        this.stageWrapper.classList.toggle("no-effects", !this.settings.effects);
      }
      this.syncHud();
    }

    togglePause() {
      if (this.state === STATE.PLAYING) {
        this.setState(STATE.PAUSED);
      } else if (this.state === STATE.PAUSED) {
        this.setState(STATE.PLAYING);
      }
    }

    setState(nextState) {
      this.state = nextState;

      this.overlays.menu.hidden = nextState !== STATE.MENU;
      this.overlays.instructions.hidden = nextState !== STATE.INSTRUCTIONS;
      this.overlays.settings.hidden = nextState !== STATE.SETTINGS;
      this.overlays.pause.hidden = nextState !== STATE.PAUSED;
      this.overlays.gameover.hidden = nextState !== STATE.GAMEOVER;

      this.hud.pauseBtn.disabled =
        nextState !== STATE.PLAYING && nextState !== STATE.PAUSED;
      this.hud.pauseBtn.textContent = nextState === STATE.PAUSED ? "Resume" : "Pause";
      this.syncLevelBanner();

      if (nextState === STATE.PLAYING) {
        this.hud.statusHint.textContent = "W/Up: Ascend • S/Down: Dive • P: Pause";
      } else if (nextState === STATE.PAUSED) {
        this.hud.statusHint.textContent = "Dive paused";
      } else if (nextState === STATE.INSTRUCTIONS) {
        this.hud.statusHint.textContent = "Reviewing dive manual";
      } else if (nextState === STATE.SETTINGS) {
        this.hud.statusHint.textContent = "Adjusting laboratory settings";
      } else if (nextState === STATE.GAMEOVER) {
        this.overlays.finalDepth.textContent = `${Math.round(this.maxDepthReached)} m`;
        this.overlays.finalScore.textContent = `${Math.floor(this.score)}`;
        this.hud.statusHint.textContent = "Hull breached — press Dive Again";
      } else {
        this.hud.statusHint.textContent = "Select Start Game to launch";
      }
    }

    handleKeyDown(code) {
      this.keys.add(code);
      if (code === "Escape" && (this.state === STATE.INSTRUCTIONS || this.state === STATE.SETTINGS)) {
        this.setState(STATE.MENU);
        return;
      }
      if (code === "KeyP" || code === "Escape") {
        this.togglePause();
      } else if (code === "Digit1") {
        this.toggleValve("portOpen");
      } else if (code === "Digit2") {
        this.toggleValve("crossFlowOpen");
      } else if (code === "Digit3") {
        this.toggleValve("reliefOpen");
      }
    }

    handleKeyUp(code) {
      this.keys.delete(code);
    }

    update(dt) {
      this.elapsed += dt;

      const ascend = this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.touchDepthDir < 0;
      const dive = this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.touchDepthDir > 0;

      const accel = 75; // m/s^2
      if (ascend && !dive) {
        this.sub.vy -= accel * dt;
      } else if (dive && !ascend) {
        this.sub.vy += accel * dt;
      }

      // Water drag
      this.sub.vy *= Math.exp(-3.2 * dt);

      // Update depth
      this.sub.depth = Math.max(
        0,
        Math.min(this.maxDepthMeters, this.sub.depth + this.sub.vy * dt)
      );
      if (this.sub.depth === 0 || this.sub.depth === this.maxDepthMeters) {
        this.sub.vy = 0;
      }

      this.sub.tilt = Math.max(-0.35, Math.min(0.35, this.sub.vy * 0.012));

      if (this.sub.depth > this.maxDepthReached) {
        this.maxDepthReached = this.sub.depth;
      }

      // Continuous ballast adjustment while holding valve buttons (costs 1 adjustment per 0.35s)
      if (this.ballast.activeHold && this.level.adjustmentsLeft > 0) {
        this.holdChargeTimer += dt;
        const consume = this.holdChargeTimer >= 0.35;
        if (consume) {
          this.holdChargeTimer = 0;
        }
        this.adjustBallast(
          this.ballast.activeHold.side,
          this.ballast.activeHold.dir * 8 * dt,
          false,
          consume
        );
      } else {
        this.holdChargeTimer = 0;
      }

      // Strategic valve effects: V3 RELIEF bleeds excess right-chamber pressure;
      // V2 CROSS gently equalizes starboard pressure toward port when open
      if (this.valves.reliefOpen) {
        this.ballast.rightPressureAtm += (1.0 - this.ballast.rightPressureAtm) * Math.min(1, 0.85 * dt);
      }
      if (this.valves.crossFlowOpen && (this.level.endless || this.level.index < 2)) {
        const { leftPressureAtm } = this.getSidePressures();
        this.ballast.rightPressureAtm += (leftPressureAtm - this.ballast.rightPressureAtm) * Math.min(1, 0.12 * dt);
      }

      // Update underwater trench vents (faster in higher levels & Abyssal difficulty) & crushing-depth routes
      const pressureSpeedScale =
        (1.0 + (this.level.index - 1) * 0.28) *
        (this.settings.difficulty === "abyssal" ? 1.3 : 1.0);
      this.vents.update(this.sub.x, this.sub.depth, dt, pressureSpeedScale);
      this.crushingDepth.update(this.sub.depth, this.level.index, this.level.endless, dt);

      // Update manometer, 3 U-tube units, linked chambers & pressure damage
      const { leftPressureAtm, rightPressureAtm, netPressureAtm } = this.getSidePressures();
      this.manometer.update(this.sub.depth, dt, netPressureAtm);

      const tol = this.level.toleranceAtm;
      if (!this.level.endless && this.level.index >= 2) {
        this.chamber.update(leftPressureAtm, rightPressureAtm, dt, this.valves);
        const ps = this.chamber.pressures;
        if (ps.length === 5) {
          this.utubes[0].update(ps[0], ps[2], dt, tol);
          this.utubes[1].update(ps[2], ps[4], dt, tol);
          this.utubes[2].update(ps[1], ps[3], dt, tol);
        } else {
          this.utubes[0].update(ps[0], ps[1], dt, tol);
          this.utubes[1].update(ps[1], ps[2], dt, tol);
          this.utubes[2].update(ps[0], ps[2], dt, tol);
        }
      } else {
        this.utubes[0].update(leftPressureAtm, rightPressureAtm, dt, tol);
        this.utubes[1].update(
          leftPressureAtm + this.sub.tilt * 8,
          rightPressureAtm - this.sub.tilt * 4,
          dt,
          tol
        );
        this.utubes[2].update(
          (leftPressureAtm + rightPressureAtm) * 0.5,
          this.valves.crossFlowOpen ? rightPressureAtm : rightPressureAtm + 2.0,
          dt,
          tol
        );
      }
      const zone = this.manometer.getZone();
      const damageMult = this.settings.difficulty === "abyssal" ? 1.65 : 1.0;
      if (this.level.timeRemaining !== null) {
        this.level.timeRemaining = Math.max(0, this.level.timeRemaining - dt);
        if (this.level.timeRemaining <= 0) {
          this.sub.hull = 0;
          const summary = document.getElementById("gameover-summary");
          if (summary) {
            summary.textContent = `Level ${this.level.index} timer expired before all units were balanced.`;
          }
          this.syncLevelBanner();
          return;
        }
      }

      if (zone === "crit") {
        const excess = this.manometer.targetPressureAtm - this.manometer.critThresholdAtm;
        this.sub.hull = Math.max(0, this.sub.hull - (10 + excess * 3.5) * damageMult * dt);
        this.sfx.playRedlineAlarm();
      } else if (zone === "safe" && this.sub.hull < 100) {
        // Minor surface/shallow hull stabilization
        this.sub.hull = Math.min(100, this.sub.hull + 1.5 * dt);
      }

      // Level progression & equalization
      this.updateLevelProgression(leftPressureAtm, rightPressureAtm, zone, dt);

      // Update success celebration animation
      if (this.celebration) {
        this.celebration.elapsed += dt;
        for (const s of this.celebration.sparkles) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.vx *= Math.exp(-1.8 * dt);
          s.vy *= Math.exp(-1.8 * dt);
        }
        if (this.celebration.bubbles) {
          for (const b of this.celebration.bubbles) {
            b.y -= b.speedY * dt;
            b.x += Math.sin(this.celebration.elapsed * 3.5 + b.phase) * 24 * dt;
          }
        }
        if (this.celebration.elapsed >= this.celebration.duration) {
          this.celebration = null;
        }
      }

      if (this.scorePopTimer > 0) {
        this.scorePopTimer = Math.max(0, this.scorePopTimer - dt);
      }

      // Score increases faster at deeper safe/warning depths
      this.score += (10 + this.sub.depth * 0.15) * dt;

      // Update deep-sea background & ambient lab visuals
      this.background.update(dt);

      this.syncHud();

      if (this.sub.hull <= 0) {
        this.sfx.playGameOver();
        this.setState(STATE.GAMEOVER);
      }
    }

    syncHud() {
      const { netPressureAtm } = this.getSidePressures();
      const pressureAtm = netPressureAtm;
      const hullPct = Math.round(this.sub.hull);

      this.hud.depth.textContent = `${Math.round(this.sub.depth)} m`;
      if (this.settings.units === "psi") {
        const psi = pressureAtm * 14.696;
        this.hud.pressure.textContent = `${psi.toFixed(0)} PSI`;
      } else {
        this.hud.pressure.textContent = `${pressureAtm.toFixed(1)} ATM`;
      }
      this.hud.hullText.textContent = `${hullPct}%`;
      this.hud.hullFill.style.width = `${hullPct}%`;
      this.hud.hullFill.style.backgroundColor =
        hullPct > 55 ? "#22c55e" : hullPct > 25 ? "#f59e0b" : "#ef4444";
      this.hud.score.textContent = `${Math.floor(this.score)}`;
      this.hud.score.classList.toggle("score-pop", this.scorePopTimer > 0);

      if (this.utubeSummaryEl && this.utubes) {
        const tol = this.level ? this.level.toleranceAtm : 0.6;
        const balancedCount = this.utubes.filter((u) => u.isBalanced(tol)).length;
        const zone = this.manometer.getZone();
        this.utubeSummaryEl.textContent = `COLUMNS: ${balancedCount} / 3 BALANCED`;
        this.utubeSummaryEl.classList.toggle(
          "is-all-balanced",
          balancedCount === 3 && zone !== "crit"
        );
      }
    }

    render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      // Deep-sea underwater & submarine laboratory background (Level 3 deep abyss mode)
      const isDeepAbyss =
        (!this.level.endless && this.level.index >= 3) || this.sub.depth >= 250;
      this.background.render(ctx, this.sub.depth, this.maxDepthMeters, isDeepAbyss);

      // Depth grid lines
      if (this.settings.showGrid) {
        this.renderDepthGrid(ctx, w, h);
      }

      // Crushing-depth gradients that gradually block routes
      if (this.state === STATE.PLAYING) {
        this.crushingDepth.render(ctx, this.level.index, this.level.endless);
      }

      // Hydrothermal trench vents & pressure plumes
      this.vents.render(ctx);

      // Submarine mapped to viewport vertical position
      const subY = 70 + (this.sub.depth / this.maxDepthMeters) * (h - 140);
      if (isDeepAbyss && this.state === STATE.PLAYING) {
        const sonarPhase = (this.elapsed * 0.45) % 1;
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.sub.x, subY, 34 + sonarPhase * 220, 0, Math.PI * 2);
        ctx.lineWidth = 1.5 * (1 - sonarPhase);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - sonarPhase) * 0.38})`;
        ctx.stroke();
        ctx.restore();
      }
      this.renderSubmarine(ctx, this.sub.x, subY, this.sub.tilt);

      // Vent surge/drop indicator near submarine when passing over an active plume
      if (this.state === STATE.PLAYING && Math.abs(this.vents.currentSurgeAtm) > 0.6) {
        const isDrop = this.vents.currentSurgeAtm < 0;
        ctx.save();
        ctx.font = "700 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = !this.valves.portOpen
          ? "#38bdf8"
          : isDrop
            ? "#c4b5fd"
            : "#fbbf24";
        const surgeLabel = !this.valves.portOpen
          ? "VENT BLOCKED (V1 SHUT)"
          : isDrop
            ? `VENT DROP ${this.vents.currentSurgeAtm.toFixed(1)} ATM`
            : `VENT SURGE +${this.vents.currentSurgeAtm.toFixed(1)} ATM`;
        ctx.fillText(surgeLabel, this.sub.x, subY - 34);
        ctx.restore();
      }

      // Level 2 (3-tank) & Level 3/4 (5-chamber) interconnected manifold
      if (this.state === STATE.PLAYING && !this.level.endless && this.level.index >= 2) {
        this.chamber.render(ctx, w, h, this.manometer.getZone());
      }

      // Critical pressure red vignette
      if (this.manometer.getZone() === "crit" && this.state === STATE.PLAYING) {
        const pulse = 0.14 + 0.08 * Math.sin(this.elapsed * 10);
        ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
        ctx.fillRect(0, 0, w, h);
      }

      // Level completion success animation
      if (this.celebration) {
        this.renderCelebration(ctx, w, h);
      }

      this.manometer.render();
      for (const u of this.utubes) {
        u.render();
      }
    }

    renderCelebration(ctx, w, h) {
      const c = this.celebration;
      const progress = Math.min(1, c.elapsed / c.duration);
      const alpha = Math.max(0, 1 - progress);

      ctx.save();

      // Dramatic sweeping underwater searchlights for Final Victory
      if (c.isFinal) {
        const beamColors = [
          "56, 189, 248",
          "229, 190, 103",
          "34, 197, 94",
          "56, 189, 248",
          "167, 139, 250"
        ];
        for (let i = 0; i < beamColors.length; i++) {
          const baseX = (w / (beamColors.length + 1)) * (i + 1);
          const sway = Math.sin(c.elapsed * 1.9 + i * 1.2) * 140;
          const beamAlpha = Math.min(0.22, alpha * 0.32);
          const grad = ctx.createLinearGradient(baseX, h, baseX + sway, 0);
          grad.addColorStop(0, `rgba(${beamColors[i]}, ${beamAlpha})`);
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(baseX - 18, h);
          ctx.lineTo(baseX + 18, h);
          ctx.lineTo(baseX + sway + 95, 0);
          ctx.lineTo(baseX + sway - 95, 0);
          ctx.closePath();
          ctx.fill();
        }

        // Rising celebratory bubbles with specular highlights
        for (const b of c.bubbles) {
          ctx.globalAlpha = Math.min(0.75, alpha * 1.1);
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(186, 230, 253, 0.22)";
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = "rgba(125, 211, 252, 0.7)";
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.22, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
          ctx.fill();
        }
      }

      // Expanding cyan, gold, emerald & violet sonar shockwave rings
      const ringCount = c.isFinal ? 4 : c.isGrand ? 3 : 2;
      const ringColors = ["56, 189, 248", "229, 190, 103", "34, 197, 94", "167, 139, 250"];
      for (let i = 0; i < ringCount; i++) {
        const ringProgress = Math.max(0, Math.min(1, progress * 1.25 - i * 0.14));
        if (ringProgress > 0 && ringProgress < 1) {
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(c.originX, c.originY, 24 + ringProgress * (c.isFinal ? 420 : c.isGrand ? 340 : 260), 0, Math.PI * 2);
          ctx.lineWidth = (c.isFinal ? 4 : c.isGrand ? 3.5 : 3) * (1 - ringProgress);
          ctx.strokeStyle = `rgba(${ringColors[i]}, ${(1 - ringProgress) * 0.82})`;
          ctx.stroke();
        }
      }

      // Celebratory sparkles
      for (const s of c.sparkles) {
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.fill();
      }

      // Floating level-complete banner text
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      const floatY = h * 0.52 - progress * 34;
      ctx.textAlign = "center";
      ctx.font = "800 28px Segoe UI, sans-serif";
      ctx.fillStyle = "#e5be67";
      ctx.fillText(c.title, w * 0.5, floatY);

      ctx.font = "700 16px Segoe UI, sans-serif";
      ctx.fillStyle = "#38bdf8";
      ctx.fillText(c.subtitle, w * 0.5, floatY + 26);

      ctx.restore();
    }

    renderDepthGrid(ctx, w, h) {
      ctx.save();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.lineWidth = 1;

      for (let d = 50; d <= 400; d += 50) {
        const y = 70 + (d / this.maxDepthMeters) * (h - 140);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        ctx.fillText(`${d}m`, 12, y - 4);
      }
      ctx.restore();
    }

    renderSubmarine(ctx, x, y, tilt) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);

      // Headlamp beam
      const beam = ctx.createLinearGradient(35, 0, 220, 0);
      beam.addColorStop(0, "rgba(56, 189, 248, 0.28)");
      beam.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.beginPath();
      ctx.moveTo(34, -6);
      ctx.lineTo(220, -48);
      ctx.lineTo(220, 48);
      ctx.lineTo(34, 6);
      ctx.closePath();
      ctx.fillStyle = beam;
      ctx.fill();

      // Conning tower
      ctx.fillStyle = "#9a7426";
      ctx.fillRect(-10, -24, 22, 12);

      // Main hull
      ctx.beginPath();
      ctx.ellipse(0, 0, 42, 16, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#c89b3c";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#f3d488";
      ctx.stroke();

      // Porthole
      ctx.beginPath();
      ctx.arc(16, -2, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#38bdf8";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#0b1626";
      ctx.stroke();

      // Propeller
      ctx.fillStyle = "#7a5c1e";
      ctx.fillRect(-48, -9, 6, 18);

      ctx.restore();
    }
  }

  global.NautilusGame = NautilusGame;
})(window);
