(function (global) {
  "use strict";

  /**
   * TrenchVentSystem manages hydrothermal trench vents along the abyssal floor.
   * Vents cycle between simmering, telegraphing, and erupting, creating
   * dynamic external pressure surges as the Nautilus passes over their plumes.
   */
  class TrenchVentSystem {
    constructor(canvasWidth, canvasHeight) {
      this.width = canvasWidth;
      this.height = canvasHeight;
      this.vents = [];
      this.currentSurgeAtm = 0;
      this.time = 0;
      this.reset();
    }

    reset() {
      this.time = 0;
      this.currentSurgeAtm = 0;
      this.vents = [
        this.createVent(460),
        this.createVent(760),
        this.createVent(1060)
      ];
    }

    createVent(x) {
      return {
        x,
        width: 44 + Math.random() * 18,
        cyclePeriod: 5.5 + Math.random() * 2.5,
        phase: Math.random() * 6,
        strengthAtm: 5.5 + Math.random() * 5.0,
        speedX: 38 + Math.random() * 12,
        intensity: 0
      };
    }

    update(subX, subDepth, dt) {
      this.time += dt;
      let surge = 0;
      const depthScale = 0.75 + Math.min(0.6, subDepth / 350);

      for (const vent of this.vents) {
        vent.x -= vent.speedX * dt;
        if (vent.x < -80) {
          vent.x = this.width + 80 + Math.random() * 100;
          vent.strengthAtm = 5.5 + Math.random() * 5.5;
        }

        // Smooth periodic eruption wave (0..1)
        const wave = Math.sin((this.time + vent.phase) * ((Math.PI * 2) / vent.cyclePeriod));
        vent.intensity = Math.max(0, (wave - 0.15) / 0.85);

        // Apply pressure surge when submarine passes through an active plume
        const dist = Math.abs(subX - vent.x);
        const plumeRadius = vent.width * 1.15;
        if (dist < plumeRadius && vent.intensity > 0.1) {
          const proximity = 1 - dist / plumeRadius;
          surge += vent.strengthAtm * vent.intensity * proximity * depthScale;
        }
      }

      // Smoothly ramp external vent pressure surge
      this.currentSurgeAtm += (surge - this.currentSurgeAtm) * Math.min(1, 5.5 * dt);
      return this.currentSurgeAtm;
    }

    render(ctx) {
      const floorY = this.height * 0.92;

      for (const vent of this.vents) {
        ctx.save();

        // Seafloor vent chimney silhouette
        ctx.fillStyle = "#081424";
        ctx.beginPath();
        ctx.moveTo(vent.x - vent.width * 0.55, this.height);
        ctx.lineTo(vent.x - vent.width * 0.25, floorY - 14);
        ctx.lineTo(vent.x + vent.width * 0.25, floorY - 14);
        ctx.lineTo(vent.x + vent.width * 0.55, this.height);
        ctx.closePath();
        ctx.fill();

        // Glowing fissure rim
        const glowAlpha = 0.25 + vent.intensity * 0.65;
        ctx.strokeStyle =
          vent.intensity > 0.55
            ? `rgba(245, 158, 11, ${glowAlpha})`
            : `rgba(56, 189, 248, ${glowAlpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(vent.x - vent.width * 0.24, floorY - 14);
        ctx.lineTo(vent.x + vent.width * 0.24, floorY - 14);
        ctx.stroke();

        // Rising thermal pressure plume
        if (vent.intensity > 0.05) {
          const plumeHeight = 110 + vent.intensity * (this.height * 0.58);
          const topY = floorY - 14 - plumeHeight;
          const grad = ctx.createLinearGradient(vent.x, floorY - 14, vent.x, topY);
          if (vent.intensity > 0.6) {
            grad.addColorStop(0, `rgba(245, 158, 11, ${0.34 * vent.intensity})`);
            grad.addColorStop(0.5, `rgba(56, 189, 248, ${0.22 * vent.intensity})`);
            grad.addColorStop(1, "rgba(56, 189, 248, 0)");
          } else {
            grad.addColorStop(0, `rgba(56, 189, 248, ${0.26 * vent.intensity})`);
            grad.addColorStop(1, "rgba(56, 189, 248, 0)");
          }

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(vent.x - vent.width * 0.22, floorY - 14);
          ctx.lineTo(vent.x - vent.width * 0.85, topY);
          ctx.lineTo(vent.x + vent.width * 0.85, topY);
          ctx.lineTo(vent.x + vent.width * 0.22, floorY - 14);
          ctx.closePath();
          ctx.fill();
        }

        ctx.restore();
      }
    }
  }

  global.TrenchVentSystem = TrenchVentSystem;
})(window);
