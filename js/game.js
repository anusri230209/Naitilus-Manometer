(function (global) {
  "use strict";

  const STATE = {
    MENU: "menu",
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
        pause: elements.overlayPause,
        gameover: elements.overlayGameover,
        finalDepth: elements.finalDepth,
        finalScore: elements.finalScore
      };

      this.state = STATE.MENU;
      this.keys = new Set();
      this.lastTime = 0;
      this.rafId = null;

      this.maxDepthMeters = 420;
      this.particles = this.createParticles(42);
      this.resetWorld();
    }

    resetWorld() {
      this.sub = {
        x: 220,
        depth: 20, // meters
        vy: 0,     // m/s
        hull: 100, // %
        tilt: 0
      };
      this.maxDepthReached = this.sub.depth;
      this.score = 0;
      this.elapsed = 0;
      this.manometer.reset();
      this.syncHud();
    }

    createParticles(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        list.push({
          x: Math.random() * this.canvas.width,
          y: Math.random() * this.canvas.height,
          r: 1 + Math.random() * 2.5,
          speedX: 25 + Math.random() * 45,
          speedY: -12 - Math.random() * 20,
          alpha: 0.15 + Math.random() * 0.45
        });
      }
      return list;
    }

    startLoop() {
      if (this.rafId !== null) return;
      this.lastTime = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
        this.lastTime = now;

        if (this.state === STATE.PLAYING) {
          this.update(dt);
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
      this.overlays.pause.hidden = nextState !== STATE.PAUSED;
      this.overlays.gameover.hidden = nextState !== STATE.GAMEOVER;

      this.hud.pauseBtn.disabled =
        nextState !== STATE.PLAYING && nextState !== STATE.PAUSED;
      this.hud.pauseBtn.textContent = nextState === STATE.PAUSED ? "Resume" : "Pause";

      if (nextState === STATE.PLAYING) {
        this.hud.statusHint.textContent = "W/Up: Ascend • S/Down: Dive • P: Pause";
      } else if (nextState === STATE.PAUSED) {
        this.hud.statusHint.textContent = "Dive paused";
      } else if (nextState === STATE.GAMEOVER) {
        this.overlays.finalDepth.textContent = `${Math.round(this.maxDepthReached)} m`;
        this.overlays.finalScore.textContent = `${Math.floor(this.score)}`;
        this.hud.statusHint.textContent = "Hull breached — press Dive Again";
      } else {
        this.hud.statusHint.textContent = "Press Launch Dive to begin";
      }
    }

    handleKeyDown(code) {
      this.keys.add(code);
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

      // Update manometer & pressure damage
      this.manometer.update(this.sub.depth, dt);
      const zone = this.manometer.getZone();
      if (zone === "crit") {
        const excess = this.manometer.targetPressureAtm - this.manometer.critThresholdAtm;
        this.sub.hull = Math.max(0, this.sub.hull - (10 + excess * 3.5) * dt);
      } else if (zone === "safe" && this.sub.hull < 100) {
        // Minor surface/shallow hull stabilization
        this.sub.hull = Math.min(100, this.sub.hull + 1.5 * dt);
      }

      // Score increases faster at deeper safe/warning depths
      this.score += (10 + this.sub.depth * 0.15) * dt;

      // Ambient particles
      for (const p of this.particles) {
        p.x -= p.speedX * dt;
        p.y += p.speedY * dt;
        if (p.x < -10) p.x = this.canvas.width + 10;
        if (p.y < -10) p.y = this.canvas.height + 10;
      }

      this.syncHud();

      if (this.sub.hull <= 0) {
        this.setState(STATE.GAMEOVER);
      }
    }

    syncHud() {
      const pressure = global.Manometer.depthToPressure(this.sub.depth);
      const hullPct = Math.round(this.sub.hull);

      this.hud.depth.textContent = `${Math.round(this.sub.depth)} m`;
      this.hud.pressure.textContent = `${pressure.toFixed(1)} ATM`;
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

      // Depth-dependent ocean gradient
      const depthRatio = Math.min(1, this.sub.depth / this.maxDepthMeters);
      const topBlue = Math.round(62 * (1 - depthRatio * 0.85));
      const botBlue = Math.round(24 * (1 - depthRatio * 0.8));

      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, `rgb(6, ${22 + topBlue}, ${45 + topBlue * 2})`);
      grad.addColorStop(1, `rgb(2, ${8 + botBlue}, ${18 + botBlue * 2})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Depth grid lines
      this.renderDepthGrid(ctx, w, h);

      // Ambient bubbles/particles
      for (const p of this.particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(186, 230, 253, ${p.alpha})`;
        ctx.fill();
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
