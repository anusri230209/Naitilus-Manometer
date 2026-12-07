(function (global) {
  "use strict";

  /**
   * Central Pressure Gauge (Manometer):
   * Computes hydrostatic pressure from depth and renders a detailed brass-rimmed
   * analog + digital gauge with a Safe Zone, Caution band, and Critical Redline.
   */
  class Manometer {
    constructor(canvas, zoneBadgeEl) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.zoneBadgeEl = zoneBadgeEl;
      this.panelEl = canvas.closest(".manometer-panel");

      this.maxPressureAtm = 40;
      this.warnThresholdAtm = 24;
      this.critThresholdAtm = 32;

      this.targetPressureAtm = 1.0;
      this.displayPressureAtm = 1.0;
      this.unitLabel = "ATM";
      this.pulseTime = 0;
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
      this.pulseTime = 0;
      this.updateZoneBadge("safe");
      this.render();
    }

    update(depthMeters, dt, pressureOverrideAtm = null) {
      this.pulseTime += dt;
      this.targetPressureAtm =
        pressureOverrideAtm !== null
          ? pressureOverrideAtm
          : Manometer.depthToPressure(depthMeters);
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
      if (this.panelEl) {
        this.panelEl.classList.toggle("is-critical", zone === "crit");
      }
      if (!this.zoneBadgeEl) return;
      const labels = {
        safe: "SAFE ZONE",
        warn: "HIGH PRESSURE",
        crit: "REDLINE CRITICAL"
      };
      this.zoneBadgeEl.textContent = labels[zone] || "SAFE ZONE";
      this.zoneBadgeEl.className = `zone-badge zone-${zone}`;
    }

    render() {
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.44;

      ctx.clearRect(0, 0, w, h);

      // Outer metallic dial ring
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      const faceGrad = ctx.createRadialGradient(cx, cy - radius * 0.2, radius * 0.1, cx, cy, radius);
      faceGrad.addColorStop(0, "#10233d");
      faceGrad.addColorStop(1, "#060e1a");
      ctx.fillStyle = faceGrad;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "#8a6823";
      ctx.stroke();

      // Inner instrumentation ring
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.91, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
      ctx.stroke();

      // Sweep angles: 135 deg to 405 deg (270 deg total)
      const startAngle = Math.PI * 0.75;
      const totalSweep = Math.PI * 1.5;

      const drawZoneArc = (fromAtm, toAtm, color, width) => {
        const f0 = Math.min(1, Math.max(0, fromAtm / this.maxPressureAtm));
        const f1 = Math.min(1, Math.max(0, toAtm / this.maxPressureAtm));
        ctx.beginPath();
        ctx.arc(
          cx,
          cy,
          radius * 0.81,
          startAngle + f0 * totalSweep,
          startAngle + f1 * totalSweep
        );
        ctx.lineWidth = width;
        ctx.strokeStyle = color;
        ctx.stroke();
      };

      // Safe zone, caution zone, and critical redline arc
      drawZoneArc(0, this.warnThresholdAtm, "#22c55e", 7);
      drawZoneArc(this.warnThresholdAtm, this.critThresholdAtm, "#f59e0b", 7);
      drawZoneArc(this.critThresholdAtm, this.maxPressureAtm, "#ef4444", 9);

      // Prominent Redline threshold marker at critThresholdAtm (32 ATM)
      const redlineAngle = startAngle + (this.critThresholdAtm / this.maxPressureAtm) * totalSweep;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(
        cx + Math.cos(redlineAngle) * (radius * 0.65),
        cy + Math.sin(redlineAngle) * (radius * 0.65)
      );
      ctx.lineTo(
        cx + Math.cos(redlineAngle) * (radius * 0.9),
        cy + Math.sin(redlineAngle) * (radius * 0.9)
      );
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ff4d4d";
      ctx.stroke();
      ctx.restore();

      // Major & minor ticks + scale numbers
      const majorCount = 4;
      const minorPerMajor = 4;
      const totalTicks = majorCount * minorPerMajor;
      ctx.font = "600 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let i = 0; i <= totalTicks; i++) {
        const frac = i / totalTicks;
        const angle = startAngle + frac * totalSweep;
        const isMajor = i % minorPerMajor === 0;
        const inner = radius * (isMajor ? 0.66 : 0.72);
        const outer = radius * 0.77;

        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.lineWidth = isMajor ? 2 : 1;
        ctx.strokeStyle = i >= totalTicks * 0.8 ? "#fca5a5" : "#cbd5e1";
        ctx.stroke();

        if (isMajor) {
          const valAtm = (i / totalTicks) * this.maxPressureAtm;
          const displayVal = this.unitLabel === "PSI" ? Math.round(valAtm * 14.7) : Math.round(valAtm);
          const labelR = radius * 0.54;
          ctx.fillStyle = valAtm >= this.critThresholdAtm ? "#fca5a5" : "#94a3b8";
          ctx.fillText(
            `${displayVal}`,
            cx + Math.cos(angle) * labelR,
            cy + Math.sin(angle) * labelR
          );
        }
      }

      // Redline warning LED at top-right of dial face
      const isCrit = this.getZone() === "crit";
      const ledPulse = isCrit ? 0.55 + 0.45 * Math.sin(this.pulseTime * 10) : 0.2;
      const ledX = cx + radius * 0.36;
      const ledY = cy - radius * 0.25;
      ctx.beginPath();
      ctx.arc(ledX, ledY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = isCrit ? `rgba(239, 68, 68, ${ledPulse})` : "rgba(127, 29, 29, 0.55)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = isCrit ? "#fecaca" : "#475569";
      ctx.stroke();

      // Digital pressure window in lower dial face
      const displayPressure =
        this.unitLabel === "PSI"
          ? `${Math.round(this.displayPressureAtm * 14.696)} PSI`
          : `${this.displayPressureAtm.toFixed(1)} ATM`;
      ctx.fillStyle = "rgba(4, 10, 20, 0.88)";
      ctx.strokeStyle = isCrit ? "rgba(239, 68, 68, 0.7)" : "rgba(56, 189, 248, 0.35)";
      ctx.lineWidth = 1;
      const boxW = 72;
      const boxH = 20;
      ctx.fillRect(cx - boxW / 2, cy + radius * 0.32, boxW, boxH);
      ctx.strokeRect(cx - boxW / 2, cy + radius * 0.32, boxW, boxH);

      ctx.fillStyle = isCrit ? "#fca5a5" : "#7dd3fc";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.fillText(displayPressure, cx, cy + radius * 0.32 + boxH / 2 + 0.5);

      ctx.fillStyle = "rgba(148, 163, 184, 0.72)";
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.fillText("ALL CHAMBERS", cx, cy + radius * 0.21);

      // Needle
      const clamped = Math.min(this.maxPressureAtm, Math.max(0, this.displayPressureAtm));
      const needleAngle = startAngle + (clamped / this.maxPressureAtm) * totalSweep;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(needleAngle);

      ctx.beginPath();
      ctx.moveTo(-12, -3);
      ctx.lineTo(radius * 0.74, 0);
      ctx.lineTo(-12, 3);
      ctx.closePath();
      ctx.fillStyle = isCrit ? "#f87171" : "#e5be67";
      ctx.fill();
      ctx.restore();

      // Brass center cap
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#c89b3c";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#f3d488";
      ctx.stroke();
    }
  }

  global.Manometer = Manometer;
})(window);
