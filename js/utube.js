(function (global) {
  "use strict";

  /**
   * UTubeManometer renders a glass U-tube differential pressure manometer
   * with two visible liquid columns that shift in opposite directions
   * as hydrostatic pressure changes with depth.
   */
  class UTubeManometer {
    constructor(canvas, deltaReadoutEl, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.deltaReadoutEl = deltaReadoutEl;
      this.leftLabel = options.leftLabel || "SEA";
      this.rightLabel = options.rightLabel || "REF";

      this.maxPressureAtm = 40;
      this.warnThresholdAtm = 24;
      this.critThresholdAtm = 32;

      this.targetNormalized = 0; // 0 (surface) to 1 (max pressure)
      this.displayNormalized = 0;
      this.velocity = 0;
      this.time = 0;
    }

    reset() {
      this.targetNormalized = 0;
      this.displayNormalized = 0;
      this.velocity = 0;
      this.lastDeltaAtm = 0;
      this.updateReadout(0);
      this.render();
    }

    isBalanced(toleranceAtm = 0.6) {
      return Math.abs(this.lastDeltaAtm || 0) <= toleranceAtm;
    }

    update(leftPressureAtm, rightPressureAtm, dt, toleranceAtm = 0.6) {
      this.time += dt;
      const deltaAtm = leftPressureAtm - rightPressureAtm;
      this.lastDeltaAtm = deltaAtm;
      const maxSpan = this.maxPressureAtm - 1.0;
      this.targetNormalized = Math.max(-1, Math.min(1, deltaAtm / maxSpan));

      // Damped spring physics so the two liquid columns slosh subtly on rapid changes
      const stiffness = 42;
      const damping = 9;
      const force = (this.targetNormalized - this.displayNormalized) * stiffness;
      this.velocity += (force - this.velocity * damping) * dt;
      this.displayNormalized = Math.min(
        1.05,
        Math.max(-1.05, this.displayNormalized + this.velocity * dt)
      );

      this.updateReadout(deltaAtm, toleranceAtm);
    }

    updateReadout(deltaAtm, toleranceAtm = 0.6) {
      if (!this.deltaReadoutEl) return;
      const sign = deltaAtm > 0.05 ? "+" : "";
      this.deltaReadoutEl.textContent = `ΔP ${sign}${deltaAtm.toFixed(1)}`;
      this.deltaReadoutEl.classList.toggle(
        "is-balanced",
        Math.abs(deltaAtm) <= toleranceAtm
      );
    }

    render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      const leftX = w * 0.3;
      const rightX = w * 0.7;
      const tubeRadius = Math.max(7, Math.round(w * 0.095));
      const topY = 24;
      const bendY = h - 30;
      const bendRadius = (rightX - leftX) / 2;
      const centerX = w / 2;

      // Graduated scale between the two columns
      this.renderScale(ctx, centerX, topY + 10, bendY - 10);

      // Column labels
      ctx.fillStyle = "#8ea4c0";
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(this.leftLabel, leftX, 14);
      ctx.fillText(this.rightLabel, rightX, 14);

      // Outer glass tube path
      const drawTubePath = (inset = 0) => {
        const r = tubeRadius - inset;
        ctx.beginPath();
        ctx.moveTo(leftX - r, topY);
        ctx.lineTo(leftX - r, bendY);
        ctx.arc(centerX, bendY, bendRadius + r, Math.PI, 0, true);
        ctx.lineTo(rightX + r, topY);
        ctx.lineTo(rightX - r, topY);
        ctx.lineTo(rightX - r, bendY);
        ctx.arc(centerX, bendY, bendRadius - r, 0, Math.PI, false);
        ctx.lineTo(leftX + r, topY);
        ctx.closePath();
      };

      // Glass interior backdrop
      drawTubePath(0);
      ctx.fillStyle = "rgba(6, 16, 30, 0.9)";
      ctx.fill();

      // Liquid column heights: equilibrium at midY, shifting oppositely with pressure
      const minY = topY + 18;
      const maxY = bendY - 12;
      const midY = (minY + maxY) / 2;
      const maxShift = (maxY - minY) * 0.44;
      const shift = this.displayNormalized * maxShift;

      // Sea pressure pushes left column DOWN and right column UP
      const leftLevelY = midY + shift;
      const rightLevelY = midY - shift;

      // Determine liquid color by absolute differential pressure zone
      const currentAtm = 1.0 + Math.abs(this.displayNormalized) * (this.maxPressureAtm - 1.0);
      let liquidTop = "#38bdf8";
      let liquidBottom = "#0284c7";
      let glowColor = "rgba(56, 189, 248, 0.45)";
      if (currentAtm >= this.critThresholdAtm) {
        liquidTop = "#f87171";
        liquidBottom = "#b91c1c";
        glowColor = "rgba(239, 68, 68, 0.55)";
      } else if (currentAtm >= this.warnThresholdAtm) {
        liquidTop = "#fbbf24";
        liquidBottom = "#d97706";
        glowColor = "rgba(245, 158, 11, 0.45)";
      }

      // Clip inside glass tube to draw the two liquid columns + U-bend fluid
      ctx.save();
      drawTubePath(2);
      ctx.clip();

      const fluidGrad = ctx.createLinearGradient(0, minY, 0, bendY + bendRadius);
      fluidGrad.addColorStop(0, liquidTop);
      fluidGrad.addColorStop(1, liquidBottom);
      ctx.fillStyle = fluidGrad;

      // Left column fluid
      ctx.fillRect(leftX - tubeRadius, leftLevelY, tubeRadius * 2, bendY - leftLevelY + 2);
      // Right column fluid
      ctx.fillRect(rightX - tubeRadius, rightLevelY, tubeRadius * 2, bendY - rightLevelY + 2);
      // Bottom U-bend fluid
      ctx.fillRect(leftX - tubeRadius, bendY - 2, rightX - leftX + tubeRadius * 2, bendRadius + tubeRadius + 6);

      // Meniscus highlights at the top of both visible liquid columns
      this.renderMeniscus(ctx, leftX, leftLevelY, tubeRadius - 2, glowColor);
      this.renderMeniscus(ctx, rightX, rightLevelY, tubeRadius - 2, glowColor);

      ctx.restore();

      // Glass tube outline & specular highlight
      drawTubePath(0);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
      ctx.stroke();

      // Vertical glass reflection streaks
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(leftX - tubeRadius * 0.45, topY + 6);
      ctx.lineTo(leftX - tubeRadius * 0.45, bendY - 4);
      ctx.moveTo(rightX - tubeRadius * 0.45, topY + 6);
      ctx.lineTo(rightX - tubeRadius * 0.45, bendY - 4);
      ctx.stroke();

      // Brass mounting clamps
      ctx.fillStyle = "#c89b3c";
      ctx.strokeStyle = "#7a5c1e";
      ctx.lineWidth = 1;
      for (const clampY of [topY + 4, bendY - 12]) {
        ctx.fillRect(leftX - tubeRadius - 3, clampY, tubeRadius * 2 + 6, 6);
        ctx.fillRect(rightX - tubeRadius - 3, clampY, tubeRadius * 2 + 6, 6);
      }

      // Differential height indicator dashed lines
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "rgba(229, 190, 103, 0.6)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftX + tubeRadius + 2, leftLevelY);
      ctx.lineTo(centerX - 3, leftLevelY);
      ctx.moveTo(centerX + 3, rightLevelY);
      ctx.lineTo(rightX - tubeRadius - 2, rightLevelY);
      ctx.stroke();
      ctx.restore();
    }

    renderMeniscus(ctx, cx, y, halfWidth, glowColor) {
      ctx.beginPath();
      ctx.ellipse(cx, y, halfWidth, 3.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#e0f2fe";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, y, halfWidth * 1.4, 0, Math.PI * 2);
      ctx.fillStyle = glowColor;
      ctx.fill();
    }

    renderScale(ctx, centerX, startY, endY) {
      const steps = 10;
      ctx.save();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.42)";
      for (let i = 0; i <= steps; i++) {
        const y = startY + (i / steps) * (endY - startY);
        const halfLen = i % 2 === 0 ? 7 : 4;
        ctx.beginPath();
        ctx.moveTo(centerX - halfLen, y);
        ctx.lineTo(centerX + halfLen, y);
        ctx.lineWidth = i === steps / 2 ? 1.8 : 1;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  global.UTubeManometer = UTubeManometer;
})(window);
