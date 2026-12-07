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
      this.utube = new global.UTubeManometer(
        elements.utubeCanvas,
        elements.utubeDelta
      );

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
        desc: elements.levelDesc,
        progressFill: elements.levelProgressFill
      };

      this.stageWrapper = elements.stageWrapper;
      this.settings = {
        difficulty: "standard",
        units: "atm",
        showGrid: true,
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
      this.resetWorld();
    }

    resetWorld() {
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
        activeHold: null // { side: "left" | "right", dir: 1 | -1 }
      };
      this.level1 = {
        active: true,
        completed: false,
        holdTime: 0,
        requiredHold: 1.5,
        redlineCrossed: false,
        completeBannerTimer: 0
      };
      this.maxDepthReached = this.sub.depth;
      this.score = 0;
      this.elapsed = 0;
      this.manometer.reset();
      this.utube.reset();
      this.syncLevelBanner();
      this.syncHud();
    }

    adjustBallast(side, deltaAtm) {
      if (this.state !== STATE.PLAYING) return;
      if (side === "left") {
        this.ballast.leftOffsetAtm = Math.max(
          -15,
          Math.min(25, this.ballast.leftOffsetAtm + deltaAtm)
        );
      } else if (side === "right") {
        this.ballast.rightPressureAtm = Math.max(
          0.5,
          Math.min(40, this.ballast.rightPressureAtm + deltaAtm)
        );
      }
      this.syncHud();
    }

    setBallastHold(side, dir) {
      if (side === null || dir === 0) {
        this.ballast.activeHold = null;
        return;
      }
      this.ballast.activeHold = { side, dir };
    }

    getSidePressures() {
      const ambient = global.Manometer.depthToPressure(this.sub.depth);
      const leftPressureAtm = Math.max(0.5, ambient + this.ballast.leftOffsetAtm);
      const rightPressureAtm = this.ballast.rightPressureAtm;
      const netPressureAtm = 1.0 + Math.abs(leftPressureAtm - rightPressureAtm);
      return { leftPressureAtm, rightPressureAtm, netPressureAtm };
    }

    updateLevel1(leftPressureAtm, rightPressureAtm, zone, dt) {
      if (this.level1.completed) {
        if (this.level1.completeBannerTimer > 0) {
          this.level1.completeBannerTimer = Math.max(0, this.level1.completeBannerTimer - dt);
          this.syncLevelBanner();
        }
        return;
      }

      if (zone === "crit") {
        this.level1.redlineCrossed = true;
        this.level1.holdTime = 0;
      } else {
        const diff = Math.abs(leftPressureAtm - rightPressureAtm);
        if (diff <= 0.6) {
          this.level1.holdTime = Math.min(
            this.level1.requiredHold,
            this.level1.holdTime + dt
          );
          if (this.level1.holdTime >= this.level1.requiredHold) {
            this.level1.completed = true;
            this.level1.active = false;
            this.level1.completeBannerTimer = 3.5;
            this.score += this.level1.redlineCrossed ? 100 : 250;
          }
        } else {
          this.level1.holdTime = Math.max(0, this.level1.holdTime - dt * 1.5);
        }
      }

      this.syncLevelBanner();
    }

    syncLevelBanner() {
      const b = this.levelBanner;
      if (!b || !b.root) return;

      const visible =
        this.state === STATE.PLAYING &&
        (this.level1.active || this.level1.completeBannerTimer > 0);
      b.root.hidden = !visible;
      if (!visible) return;

      if (this.level1.completed) {
        b.root.className = "level-banner is-complete";
        b.tag.textContent = "COMPLETE";
        b.title.textContent = "Columns Equalized";
        b.desc.textContent = this.level1.redlineCrossed
          ? "Equalized! (+100 pts — try staying out of the redline next time)"
          : "Perfect balance without crossing the redline! (+250 pts)";
        b.progressFill.style.width = "100%";
        return;
      }

      const zone = this.manometer.getZone();
      const pct = Math.round((this.level1.holdTime / this.level1.requiredHold) * 100);
      b.progressFill.style.width = `${pct}%`;

      if (zone === "crit") {
        b.root.className = "level-banner is-warn";
        b.tag.textContent = "REDLINE";
        b.title.textContent = "Pressure Too High!";
        b.desc.textContent = "Redline crossed! Ease ballast pressure and equalize both columns.";
      } else {
        b.root.className = "level-banner";
        b.tag.textContent = "LEVEL 1";
        b.title.textContent = "Equalize Columns";
        b.desc.textContent =
          "Use LEFT / RIGHT + / − valves to level both U-tube columns without crossing the redline.";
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
      }
    }

    handleKeyUp(code) {
      this.keys.delete(code);
    }

    update(dt) {
      this.elapsed += dt;

      const ascend = this.keys.has("ArrowUp") || this.keys.has("KeyW");
      const dive = this.keys.has("ArrowDown") || this.keys.has("KeyS");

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

      // Continuous ballast adjustment while holding valve buttons
      if (this.ballast.activeHold) {
        this.adjustBallast(
          this.ballast.activeHold.side,
          this.ballast.activeHold.dir * 8 * dt
        );
      }

      // Update manometer, U-tube columns & pressure damage
      const { leftPressureAtm, rightPressureAtm, netPressureAtm } = this.getSidePressures();
      this.manometer.update(this.sub.depth, dt, netPressureAtm);
      this.utube.update(leftPressureAtm, rightPressureAtm, dt);
      const zone = this.manometer.getZone();
      const damageMult = this.settings.difficulty === "abyssal" ? 1.65 : 1.0;
      if (zone === "crit") {
        const excess = this.manometer.targetPressureAtm - this.manometer.critThresholdAtm;
        this.sub.hull = Math.max(0, this.sub.hull - (10 + excess * 3.5) * damageMult * dt);
      } else if (zone === "safe" && this.sub.hull < 100) {
        // Minor surface/shallow hull stabilization
        this.sub.hull = Math.min(100, this.sub.hull + 1.5 * dt);
      }

      // Level 1 equalization tutorial progression
      this.updateLevel1(leftPressureAtm, rightPressureAtm, zone, dt);

      // Score increases faster at deeper safe/warning depths
      this.score += (10 + this.sub.depth * 0.15) * dt;

      // Update deep-sea background & ambient lab visuals
      this.background.update(dt);

      this.syncHud();

      if (this.sub.hull <= 0) {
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
    }

    render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;

      // Deep-sea underwater & submarine laboratory background
      this.background.render(ctx, this.sub.depth, this.maxDepthMeters);

      // Depth grid lines
      if (this.settings.showGrid) {
        this.renderDepthGrid(ctx, w, h);
      }

      // Submarine mapped to viewport vertical position
      const subY = 70 + (this.sub.depth / this.maxDepthMeters) * (h - 140);
      this.renderSubmarine(ctx, this.sub.x, subY, this.sub.tilt);

      // Critical pressure red vignette
      if (this.manometer.getZone() === "crit" && this.state === STATE.PLAYING) {
        const pulse = 0.14 + 0.08 * Math.sin(this.elapsed * 10);
        ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
        ctx.fillRect(0, 0, w, h);
      }

      this.manometer.render();
      this.utube.render();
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
