(function (global) {
  "use strict";

  /**
   * ConnectedTanksChamber renders an underwater pressurized chamber housing
   * with either 3 (Level 2) or 5 (Level 3) hydraulically interconnected
   * pressure chambers linked by manifold pipes with directional flow.
   */
  class ConnectedTanksChamber {
    constructor() {
      this.time = 0;
      this.maxPressureAtm = 40;
      this.critThresholdAtm = 32;

      this.count = 3;
      this.pressures = [17.0, 9.0, 1.0];
      this.capacities = [1.0, 2.2, 1.0];
      this.labels = ["TANK A", "MAIN", "TANK B"];
      this.levels = [0.42, 0.22, 0.05];
      this.flows = [0, 0];
      this.flowDots = [this.createFlowDots(8), this.createFlowDots(8)];
    }

    createFlowDots(count) {
      const dots = [];
      for (let i = 0; i < count; i++) {
        dots.push({ t: i / count });
      }
      return dots;
    }

    reset(initialPressures = [17.0, 9.0, 1.0]) {
      this.count = initialPressures.length;
      this.pressures = [...initialPressures];

      if (this.count === 5) {
        this.capacities = [1.0, 1.4, 1.8, 1.4, 1.0];
        this.labels = ["C1 PORT", "C2 FORE", "C3 CORE", "C4 AFT", "C5 STBD"];
      } else {
        this.capacities = [1.0, 2.2, 1.0];
        this.labels = ["TANK A", "MAIN CHAMBER", "TANK B"];
      }

      this.levels = new Array(this.count).fill(0.2);
      this.flows = new Array(this.count - 1).fill(0);
      this.flowDots = Array.from({ length: this.count - 1 }, () =>
        this.createFlowDots(this.count === 5 ? 6 : 9)
      );
      this.syncLevels();
    }

    syncLevels() {
      for (let i = 0; i < this.count; i++) {
        this.levels[i] = Math.min(
          0.94,
          Math.max(0.06, this.pressures[i] / this.maxPressureAtm)
        );
      }
    }

    /**
     * Drives outer chambers from external ballast valves and simulates
     * coupled hydraulic flow across all adjacent interconnected chambers.
     */
    update(leftTargetAtm, rightTargetAtm, dt, valves = {}) {
      this.time += dt;
      const portOpen = valves.portOpen !== false;
      const crossFlowOpen = valves.crossFlowOpen !== false;
      const reliefOpen = Boolean(valves.reliefOpen);

      const lastIdx = this.count - 1;
      const portDrive = 2.6;
      if (portOpen) {
        this.pressures[0] += (leftTargetAtm - this.pressures[0]) * Math.min(1, portDrive * dt);
      }
      this.pressures[lastIdx] +=
        (rightTargetAtm - this.pressures[lastIdx]) * Math.min(1, portDrive * dt);

      if (reliefOpen) {
        this.pressures[lastIdx] += (1.0 - this.pressures[lastIdx]) * Math.min(1, 0.9 * dt);
      }

      // Coupled manifold flow across every adjacent pair of chambers
      const conductance = crossFlowOpen ? 1.6 : 0.04;
      for (let i = 0; i < this.count - 1; i++) {
        this.flows[i] = conductance * (this.pressures[i] - this.pressures[i + 1]);
      }

      for (let i = 0; i < this.count; i++) {
        const inflow = i > 0 ? this.flows[i - 1] : 0;
        const outflow = i < this.count - 1 ? this.flows[i] : 0;
        this.pressures[i] += ((inflow - outflow) / this.capacities[i]) * dt;
        this.pressures[i] = Math.min(this.maxPressureAtm, Math.max(0.5, this.pressures[i]));
      }

      this.syncLevels();

      for (let i = 0; i < this.flows.length; i++) {
        const flow = this.flows[i];
        const dir = flow >= 0 ? 1 : -1;
        const speed = dir * (0.15 + Math.min(1.6, Math.abs(flow) * 0.09));
        for (const dot of this.flowDots[i]) {
          dot.t = (dot.t + speed * dt + 1) % 1;
        }
      }
    }

    isBalanced(toleranceAtm = 0.7) {
      const minP = Math.min(...this.pressures);
      const maxP = Math.max(...this.pressures);
      return maxP - minP <= toleranceAtm;
    }

    render(ctx, canvasWidth, canvasHeight, zone) {
      const isFive = this.count === 5;
      const chamberX = isFive ? 266 : 278;
      const chamberY = 180;
      const chamberW = isFive ? 414 : 396;
      const chamberH = 260;

      ctx.save();

      ctx.fillStyle = "rgba(6, 16, 32, 0.8)";
      ctx.strokeStyle =
        zone === "crit" ? "rgba(239, 68, 68, 0.7)" : "rgba(56, 189, 248, 0.42)";
      ctx.lineWidth = 2;
      this.roundRect(ctx, chamberX, chamberY, chamberW, chamberH, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#e5be67";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(
        isFive
          ? "CHAMBER BAY 03 • 5 INTERCONNECTED CHAMBERS"
          : "CHAMBER BAY 02 • LINKED MANIFOLD TANKS",
        chamberX + 16,
        chamberY + 20
      );

      const tanks = this.buildTankLayout(chamberX, chamberY, chamberW);
      const pipeY = chamberY + 190;

      for (let i = 0; i < tanks.length - 1; i++) {
        this.renderManifoldPipe(
          ctx,
          tanks[i].x + tanks[i].w,
          pipeY,
          tanks[i + 1].x,
          isFive ? 11 : 14,
          this.flowDots[i],
          zone
        );
      }

      for (const tank of tanks) {
        this.renderTank(ctx, tank, zone, isFive);
      }

      const balanced = this.isBalanced();
      ctx.textAlign = "center";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.fillStyle = balanced ? "#22c55e" : "#8ea4c0";
      ctx.fillText(
        balanced
          ? "ALL INTERCONNECTED CHAMBERS EQUALIZED"
          : `LINKED FLOW ACTIVE — EQUALIZE ALL ${this.count} CHAMBERS`,
        chamberX + chamberW / 2,
        chamberY + chamberH - 12
      );

      ctx.restore();
    }

    buildTankLayout(chamberX, chamberY, chamberW) {
      if (this.count === 5) {
        const padX = 16;
        const gap = 14;
        const tankW = 58;
        const coreW = 74;
        const widths = [tankW, tankW, coreW, tankW, tankW];
        const totalW = widths.reduce((a, b) => a + b, 0) + gap * 4;
        let curX = chamberX + (chamberW - totalW) / 2;

        return widths.map((w, idx) => {
          const isCore = idx === 2;
          const tank = {
            x: curX,
            y: chamberY + (isCore ? 34 : 42),
            w,
            h: isCore ? 188 : 174,
            label: this.labels[idx],
            level: this.levels[idx],
            atm: this.pressures[idx]
          };
          curX += w + gap;
          return tank;
        });
      }

      return [
        { x: chamberX + 24, y: chamberY + 42, w: 68, h: 174, label: this.labels[0], level: this.levels[0], atm: this.pressures[0] },
        { x: chamberX + 124, y: chamberY + 34, w: 148, h: 188, label: this.labels[1], level: this.levels[1], atm: this.pressures[1] },
        { x: chamberX + 304, y: chamberY + 42, w: 68, h: 174, label: this.labels[2], level: this.levels[2], atm: this.pressures[2] }
      ];
    }

    renderManifoldPipe(ctx, x1, y, x2, height, dots, zone) {
      const top = y - height / 2;
      ctx.fillStyle = "#0a1c33";
      ctx.strokeStyle =
        zone === "crit" ? "rgba(239, 68, 68, 0.6)" : "rgba(200, 155, 60, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(x1, top, x2 - x1, height);
      ctx.strokeRect(x1, top, x2 - x1, height);

      ctx.fillStyle = zone === "crit" ? "#fca5a5" : "#7dd3fc";
      for (const dot of dots) {
        const dx = x1 + 3 + dot.t * (x2 - x1 - 6);
        ctx.beginPath();
        ctx.arc(dx, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    renderTank(ctx, tank, zone, compact) {
      ctx.fillStyle = "rgba(4, 12, 24, 0.92)";
      this.roundRect(ctx, tank.x, tank.y, tank.w, tank.h, 8);
      ctx.fill();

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

      ctx.fillStyle = "rgba(224, 242, 254, 0.85)";
      ctx.fillRect(tank.x, liquidY, tank.w, 2.5);

      ctx.restore();

      ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, tank.x, tank.y, tank.w, tank.h, 8);
      ctx.stroke();

      ctx.fillStyle = "#cbd5e1";
      ctx.font = compact ? "700 9px Segoe UI, sans-serif" : "700 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(tank.label, tank.x + tank.w / 2, tank.y + 15);

      ctx.fillStyle = "#7dd3fc";
      ctx.font = compact ? "700 9px Segoe UI, sans-serif" : "700 10px Segoe UI, sans-serif";
      ctx.fillText(`${tank.atm.toFixed(1)}`, tank.x + tank.w / 2, tank.y + 29);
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
