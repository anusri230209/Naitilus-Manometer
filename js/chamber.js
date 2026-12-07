(function (global) {
  "use strict";

  /**
   * ConnectedTanksChamber renders Level 2's larger underwater chamber
   * with three connected pressurized tanks (Left, Main Chamber, Right)
   * linked by manifold pipes with animated fluid transfer.
   */
  class ConnectedTanksChamber {
    constructor() {
      this.time = 0;
      this.maxPressureAtm = 40;
      this.critThresholdAtm = 32;

      // Normalized fluid levels (0..1) for the 3 connected tanks
      this.levels = [0.5, 0.5, 0.5];
      this.velocities = [0, 0, 0];
      this.flowDots = this.createFlowDots(18);
    }

    createFlowDots(count) {
      const dots = [];
      for (let i = 0; i < count; i++) {
        dots.push({
          t: Math.random(),
          speed: 0.25 + Math.random() * 0.25
        });
      }
      return dots;
    }

    reset() {
      this.levels = [0.5, 0.5, 0.5];
      this.velocities = [0, 0, 0];
    }

    update(leftPressureAtm, rightPressureAtm, dt) {
      this.time += dt;

      const leftTarget = Math.min(0.92, Math.max(0.08, leftPressureAtm / this.maxPressureAtm));
      const rightTarget = Math.min(0.92, Math.max(0.08, rightPressureAtm / this.maxPressureAtm));
      // Central larger chamber averages and buffers the two outer tanks
      const centerTarget = (leftTarget + rightTarget) * 0.5;

      const targets = [leftTarget, centerTarget, rightTarget];
      const stiffness = [32, 18, 32]; // Center chamber has larger volume -> slower response
      const damping = [7.5, 6.0, 7.5];

      for (let i = 0; i < 3; i++) {
        const force = (targets[i] - this.levels[i]) * stiffness[i];
        this.velocities[i] += (force - this.velocities[i] * damping[i]) * dt;
        this.levels[i] = Math.min(0.95, Math.max(0.05, this.levels[i] + this.velocities[i] * dt));
      }

      const flowSpeed = 0.25 + Math.abs(leftTarget - rightTarget) * 1.4;
      for (const dot of this.flowDots) {
        dot.t = (dot.t + dot.speed * flowSpeed * dt) % 1;
      }
    }

    isBalanced(toleranceNorm = 0.025) {
      return (
        Math.abs(this.levels[0] - this.levels[1]) <= toleranceNorm &&
        Math.abs(this.levels[1] - this.levels[2]) <= toleranceNorm
      );
    }

    render(ctx, canvasWidth, canvasHeight, zone) {
      const chamberX = 335;
      const chamberY = 175;
      const chamberW = 420;
      const chamberH = 265;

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
      ctx.fillText("CHAMBER BAY 02 • CONNECTED MANIFOLD TANKS", chamberX + 16, chamberY + 20);

      // Tank geometry: Left Tank (T1), Larger Central Chamber (T2), Right Tank (T3)
      const tanks = [
        { x: chamberX + 34, y: chamberY + 42, w: 68, h: 176, label: "TANK A", level: this.levels[0] },
        { x: chamberX + 136, y: chamberY + 34, w: 148, h: 192, label: "MAIN CHAMBER", level: this.levels[1] },
        { x: chamberX + 318, y: chamberY + 42, w: 68, h: 176, label: "TANK B", level: this.levels[2] }
      ];

      // Connecting manifold pipes between Tank A <-> Main Chamber <-> Tank B
      const pipeY = chamberY + 194;
      this.renderManifoldPipe(ctx, tanks[0].x + tanks[0].w, pipeY, tanks[1].x, 14, zone);
      this.renderManifoldPipe(ctx, tanks[1].x + tanks[1].w, pipeY, tanks[2].x, 14, zone);

      // Draw each tank with liquid column & brass frame
      for (const tank of tanks) {
        this.renderTank(ctx, tank, zone);
      }

      // Status footer inside chamber
      const balanced = this.isBalanced();
      ctx.textAlign = "center";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.fillStyle = balanced ? "#22c55e" : "#8ea4c0";
      ctx.fillText(
        balanced ? "MANIFOLD EQUILIBRIUM REACHED" : "BALANCE ALL 3 CONNECTED TANKS",
        chamberX + chamberW / 2,
        chamberY + chamberH - 12
      );

      ctx.restore();
    }

    renderManifoldPipe(ctx, x1, y, x2, height, zone) {
      const top = y - height / 2;
      ctx.fillStyle = "#0a1c33";
      ctx.strokeStyle =
        zone === "crit" ? "rgba(239, 68, 68, 0.6)" : "rgba(200, 155, 60, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(x1, top, x2 - x1, height);
      ctx.strokeRect(x1, top, x2 - x1, height);

      // Flowing fluid dots inside the connecting pipe
      ctx.fillStyle = zone === "crit" ? "#fca5a5" : "#7dd3fc";
      for (const dot of this.flowDots) {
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

      // Tank label
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(tank.label, tank.x + tank.w / 2, tank.y + 15);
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
