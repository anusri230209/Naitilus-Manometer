(function (global) {
  "use strict";

  /**
   * ConnectedTanksChamber renders Level 2's larger underwater chamber
   * with three hydraulically linked tanks (Tank A <-> Main Chamber <-> Tank B).
   * Changing pressure in any tank drives directional flow through the manifold
   * pipes into the linked chambers.
   */
  class ConnectedTanksChamber {
    constructor() {
      this.time = 0;
      this.maxPressureAtm = 40;
      this.critThresholdAtm = 32;

      // Pressures (ATM) and relative hydraulic capacities of the 3 linked tanks
      this.pressures = [17.0, 9.0, 1.0];
      this.capacities = [1.0, 2.2, 1.0];
      this.levels = [0.42, 0.22, 0.05];
      this.flowLeft = 0;
      this.flowRight = 0;

      this.flowDotsLeft = this.createFlowDots(9);
      this.flowDotsRight = this.createFlowDots(9);
    }

    createFlowDots(count) {
      const dots = [];
      for (let i = 0; i < count; i++) {
        dots.push({ t: i / count });
      }
      return dots;
    }

    reset(initialLeftAtm = 17.0, initialRightAtm = 1.0) {
      const mid = (initialLeftAtm + initialRightAtm) * 0.5;
      this.pressures = [initialLeftAtm, mid, initialRightAtm];
      this.flowLeft = 0;
      this.flowRight = 0;
      this.syncLevels();
    }

    syncLevels() {
      for (let i = 0; i < 3; i++) {
        this.levels[i] = Math.min(
          0.94,
          Math.max(0.06, this.pressures[i] / this.maxPressureAtm)
        );
      }
    }

    /**
     * Couples Tank A to external left pressure and Tank B to external right
     * pressure while simulating hydraulic flow across all linked chambers.
     */
    update(leftTargetAtm, rightTargetAtm, dt, valves = {}) {
      this.time += dt;
      const portOpen = valves.portOpen !== false;
      const crossFlowOpen = valves.crossFlowOpen !== false;
      const reliefOpen = Boolean(valves.reliefOpen);

      // External ballast valves drive Tank A (when Port V1 is open) and Tank B
      const portDrive = 2.6;
      if (portOpen) {
        this.pressures[0] += (leftTargetAtm - this.pressures[0]) * Math.min(1, portDrive * dt);
      }
      this.pressures[2] += (rightTargetAtm - this.pressures[2]) * Math.min(1, portDrive * dt);

      // Relief valve (V3) bleeds excess starboard pressure toward 1.0 ATM when open
      if (reliefOpen) {
        this.pressures[2] += (1.0 - this.pressures[2]) * Math.min(1, 0.9 * dt);
      }

      // Coupled manifold flow: Q = k * (P_from - P_to), gated by Cross-Flow V2
      const conductance = crossFlowOpen ? 1.6 : 0.04;
      this.flowLeft = conductance * (this.pressures[0] - this.pressures[1]);
      this.flowRight = conductance * (this.pressures[1] - this.pressures[2]);

      // Apply flow to linked chambers inversely proportional to capacity
      this.pressures[0] -= (this.flowLeft / this.capacities[0]) * dt;
      this.pressures[1] += ((this.flowLeft - this.flowRight) / this.capacities[1]) * dt;
      this.pressures[2] += (this.flowRight / this.capacities[2]) * dt;

      for (let i = 0; i < 3; i++) {
        this.pressures[i] = Math.min(this.maxPressureAtm, Math.max(0.5, this.pressures[i]));
      }

      this.syncLevels();

      // Animate manifold pipe dots in the actual direction of flow
      const advanceDots = (dots, flow) => {
        const dir = flow >= 0 ? 1 : -1;
        const speed = dir * (0.15 + Math.min(1.6, Math.abs(flow) * 0.09));
        for (const dot of dots) {
          dot.t = (dot.t + speed * dt + 1) % 1;
        }
      };

      advanceDots(this.flowDotsLeft, this.flowLeft);
      advanceDots(this.flowDotsRight, this.flowRight);
    }

    isBalanced(toleranceAtm = 0.7) {
      return (
        Math.abs(this.pressures[0] - this.pressures[1]) <= toleranceAtm &&
        Math.abs(this.pressures[1] - this.pressures[2]) <= toleranceAtm
      );
    }

    render(ctx, canvasWidth, canvasHeight, zone) {
      const chamberX = 278;
      const chamberY = 180;
      const chamberW = 396;
      const chamberH = 260;

      ctx.save();

      // Larger underwater chamber outer hull frame
      ctx.fillStyle = "rgba(6, 16, 32, 0.78)";
      ctx.strokeStyle =
        zone === "crit" ? "rgba(239, 68, 68, 0.7)" : "rgba(56, 189, 248, 0.42)";
      ctx.lineWidth = 2;
      this.roundRect(ctx, chamberX, chamberY, chamberW, chamberH, 14);
      ctx.fill();
      ctx.stroke();

      // Chamber header label
      ctx.fillStyle = "#e5be67";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("CHAMBER BAY 02 • LINKED MANIFOLD TANKS", chamberX + 16, chamberY + 20);

      // Tank geometry: Tank A (left), Main Chamber (center), Tank B (right)
      const tanks = [
        { x: chamberX + 24, y: chamberY + 42, w: 68, h: 174, label: "TANK A", level: this.levels[0], atm: this.pressures[0] },
        { x: chamberX + 124, y: chamberY + 34, w: 148, h: 188, label: "MAIN CHAMBER", level: this.levels[1], atm: this.pressures[1] },
        { x: chamberX + 304, y: chamberY + 42, w: 68, h: 174, label: "TANK B", level: this.levels[2], atm: this.pressures[2] }
      ];

      // Connecting manifold pipes with directional flow particles
      const pipeY = chamberY + 190;
      this.renderManifoldPipe(
        ctx,
        tanks[0].x + tanks[0].w,
        pipeY,
        tanks[1].x,
        14,
        this.flowDotsLeft,
        zone
      );
      this.renderManifoldPipe(
        ctx,
        tanks[1].x + tanks[1].w,
        pipeY,
        tanks[2].x,
        14,
        this.flowDotsRight,
        zone
      );

      // Draw each tank with liquid column, brass frame & live pressure
      for (const tank of tanks) {
        this.renderTank(ctx, tank, zone);
      }

      // Status footer inside chamber
      const balanced = this.isBalanced();
      ctx.textAlign = "center";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.fillStyle = balanced ? "#22c55e" : "#8ea4c0";
      ctx.fillText(
        balanced ? "LINKED CHAMBERS EQUALIZED" : "LINKED FLOW ACTIVE — EQUALIZE ALL 3 TANKS",
        chamberX + chamberW / 2,
        chamberY + chamberH - 12
      );

      ctx.restore();
    }

    renderManifoldPipe(ctx, x1, y, x2, height, dots, zone) {
      const top = y - height / 2;
      ctx.fillStyle = "#0a1c33";
      ctx.strokeStyle =
        zone === "crit" ? "rgba(239, 68, 68, 0.6)" : "rgba(200, 155, 60, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(x1, top, x2 - x1, height);
      ctx.strokeRect(x1, top, x2 - x1, height);

      // Flowing fluid dots inside the connecting pipe
      ctx.fillStyle = zone === "crit" ? "#fca5a5" : "#7dd3fc";
      for (const dot of dots) {
        const dx = x1 + 4 + dot.t * (x2 - x1 - 8);
        ctx.beginPath();
        ctx.arc(dx, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderTank(ctx, tank, zone) {
      // Tank interior
      ctx.fillStyle = "rgba(4, 12, 24, 0.92)";
      this.roundRect(ctx, tank.x, tank.y, tank.w, tank.h, 8);
      ctx.fill();

      // Liquid fill clipped to tank interior
      ctx.save();
      this.roundRect(ctx, tank.x + 2, tank.y + 2, tank.w - 4, tank.h - 4, 6);
      ctx.clip();

      const fillH = tank.h * tank.level;
      const liquidY = tank.y + tank.h - fillH;

      const grad = ctx.createLinearGradient(0, liquidY, 0, tank.y + tank.h);
      if (zone === "crit") {
        grad.addColorStop(0, "rgba(248, 113, 113, 0.85)");
        grad.addColorStop(1, "rgba(185, 28, 28, 0.92)");
      } else if (zone === "warn") {
        grad.addColorStop(0, "rgba(251, 191, 36, 0.85)");
        grad.addColorStop(1, "rgba(217, 119, 6, 0.92)");
      } else {
        grad.addColorStop(0, "rgba(56, 189, 248, 0.85)");
        grad.addColorStop(1, "rgba(2, 132, 199, 0.92)");
      }

      ctx.fillStyle = grad;
      ctx.fillRect(tank.x, liquidY, tank.w, fillH + 2);

      // Meniscus highlight
      ctx.fillStyle = "rgba(224, 242, 254, 0.85)";
      ctx.fillRect(tank.x, liquidY, tank.w, 2.5);

      ctx.restore();

      // Tank glass & brass border
      ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, tank.x, tank.y, tank.w, tank.h, 8);
      ctx.stroke();

      // Tank label & live ATM readout
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(tank.label, tank.x + tank.w / 2, tank.y + 15);

      ctx.fillStyle = "#7dd3fc";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.fillText(`${tank.atm.toFixed(1)} ATM`, tank.x + tank.w / 2, tank.y + 30);
    }

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  }

  global.ConnectedTanksChamber = ConnectedTanksChamber;
})(window);
