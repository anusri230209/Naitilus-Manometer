(function (global) {
  "use strict";

  /**
   * Analog Manometer: computes hydrostatic pressure from depth and renders
   * a brass-rimmed pressure dial with safe, warning, and critical zones.
   */
  class Manometer {
    constructor(canvas, zoneBadgeEl) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.zoneBadgeEl = zoneBadgeEl;

      this.maxPressureAtm = 40;
      this.warnThresholdAtm = 24;
      this.critThresholdAtm = 32;

      this.targetPressureAtm = 1.0;
      this.displayPressureAtm = 1.0;
      this.unitLabel = "ATM";
    }

    setUnit(unit) {
      this.unitLabel = unit === "psi" ? "PSI" : "ATM";
    }

    /**
     * Converts depth in meters to hydrostatic pressure in atmospheres (ATM).
     * Surface = 1.0 ATM, +1 ATM per 10 meters.
     */
    static depthToPressure(depthMeters) {
      return 1.0 + Math.max(0, depthMeters) * 0.1;
    }

    reset() {
      this.targetPressureAtm = 1.0;
      this.displayPressureAtm = 1.0;
      this.updateZoneBadge("safe");
      this.render();
    }

    update(depthMeters, dt) {
      this.targetPressureAtm = Manometer.depthToPressure(depthMeters);
      const smoothing = 1 - Math.exp(-10 * dt);
      this.displayPressureAtm += (this.targetPressureAtm - this.displayPressureAtm) * smoothing;

      const zone = this.getZone(this.targetPressureAtm);
      this.updateZoneBadge(zone);
    }

    getZone(pressureAtm = this.targetPressureAtm) {
      if (pressureAtm >= this.critThresholdAtm) return "crit";
      if (pressureAtm >= this.warnThresholdAtm) return "warn";
      return "safe";
    }

    updateZoneBadge(zone) {
      if (!this.zoneBadgeEl) return;
      const labels = {
        safe: "NOMINAL",
        warn: "HIGH",
        crit: "CRITICAL"
      };
      this.zoneBadgeEl.textContent = labels[zone] || "NOMINAL";
      this.zoneBadgeEl.className = `zone-badge zone-${zone}`;
    }

    render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.43;

      ctx.clearRect(0, 0, w, h);

      // Dial face
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = "#081220";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#7a5c1e";
      ctx.stroke();

      // Sweep angles: 135 deg to 405 deg (270 deg total)
      const startAngle = Math.PI * 0.75;
      const totalSweep = Math.PI * 1.5;

      const drawZoneArc = (fromAtm, toAtm, color) => {
        const f0 = Math.min(1, Math.max(0, fromAtm / this.maxPressureAtm));
        const f1 = Math.min(1, Math.max(0, toAtm / this.maxPressureAtm));
        ctx.beginPath();
        ctx.arc(
          cx,
          cy,
          radius * 0.82,
          startAngle + f0 * totalSweep,
          startAngle + f1 * totalSweep
        );
        ctx.lineWidth = 7;
        ctx.strokeStyle = color;
        ctx.stroke();
      };

      drawZoneArc(0, this.warnThresholdAtm, "#22c55e");
      drawZoneArc(this.warnThresholdAtm, this.critThresholdAtm, "#f59e0b");
      drawZoneArc(this.critThresholdAtm, this.maxPressureAtm, "#ef4444");

      // Tick marks
      for (let i = 0; i <= 8; i++) {
        const frac = i / 8;
        const angle = startAngle + frac * totalSweep;
        const inner = radius * 0.66;
        const outer = radius * 0.77;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.lineWidth = i % 2 === 0 ? 2 : 1;
        ctx.strokeStyle = "#cbd5e1";
        ctx.stroke();
      }

      // Label
      ctx.fillStyle = "#8ea4c0";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(this.unitLabel, cx, cy + radius * 0.45);

      // Needle
      const clamped = Math.min(this.maxPressureAtm, Math.max(0, this.displayPressureAtm));
      const needleAngle = startAngle + (clamped / this.maxPressureAtm) * totalSweep;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(needleAngle);

      ctx.beginPath();
      ctx.moveTo(-10, -2.5);
      ctx.lineTo(radius * 0.72, 0);
      ctx.lineTo(-10, 2.5);
      ctx.closePath();
      ctx.fillStyle = "#e5be67";
      ctx.fill();
      ctx.restore();

      // Center cap
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#c89b3c";
      ctx.fill();
    }
  }

  global.Manometer = Manometer;
})(window);
