(function (global) {
  "use strict";

  /**
   * TrenchVentSystem manages multiple hydrothermal and cold-seep trench vents
   * along the abyssal floor, generating unpredictable positive pressure surges
   * and occasional negative pressure drops as the Nautilus passes overhead.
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
        this.createVent(380),
        this.createVent(610),
        this.createVent(840),
        this.createVent(1070),
        this.createVent(1300)
      ];
    }

    createVent(x) {
      const isNegative = Math.random() < 0.28;
      return {
        x,
        width: 40 + Math.random() * 20,
        speedX: 36 + Math.random() * 18,
        polarity: isNegative ? -1 : 1,
        strengthAtm: isNegative ? 3.0 + Math.random() * 2.8 : 5.0 + Math.random() * 6.5,
        stateTimer: 0.8 + Math.random() * 2.5,
        active: Math.random() < 0.45,
        targetIntensity: Math.random() < 0.45 ? 0.8 : 0,
        intensity: 0,
        jitterPhase: Math.random() * Math.PI * 2
      };
    }

    update(subX, subDepth, dt, speedScale = 1.0) {
      this.time += dt * speedScale;
      let surge = 0;
      const depthScale = (0.75 + Math.min(0.65, subDepth / 340)) * (0.9 + speedScale * 0.12);

      for (const vent of this.vents) {
        vent.x -= vent.speedX * speedScale * dt;
        if (vent.x < -90) {
          const fresh = this.createVent(this.width + 80 + Math.random() * 120);
          Object.assign(vent, fresh);
        }

        // Unpredictable stochastic eruption / dormancy switching
        vent.stateTimer -= dt * speedScale;
        if (vent.stateTimer <= 0) {
          vent.active = !vent.active;
          if (vent.active) {
            vent.polarity = Math.random() < 0.28 ? -1 : 1;
            vent.strengthAtm =
              vent.polarity < 0 ? 3.0 + Math.random() * 3.0 : 5.0 + Math.random() * 7.0;
            vent.targetIntensity = 0.55 + Math.random() * 0.45;
            vent.stateTimer = 1.4 + Math.random() * 2.4;
          } else {
            vent.targetIntensity = 0;
            vent.stateTimer = 1.0 + Math.random() * 2.6;
          }
        }

        const flutter = vent.active
          ? Math.sin(this.time * 7.5 + vent.jitterPhase) * 0.14
          : 0;
        const desired = Math.max(0, Math.min(1, vent.targetIntensity + flutter));
        vent.intensity += (desired - vent.intensity) * Math.min(1, 4.5 * dt);

        // Apply unpredictable surge/drop when submarine passes over an active plume
        const dist = Math.abs(subX - vent.x);
        const plumeRadius = vent.width * 1.2;
        if (dist < plumeRadius && vent.intensity > 0.08) {
          const proximity = 1 - dist / plumeRadius;
          surge += vent.polarity * vent.strengthAtm * vent.intensity * proximity * depthScale;
        }
      }

      this.currentSurgeAtm += (surge - this.currentSurgeAtm) * Math.min(1, 5.5 * speedScale * dt);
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

        // Glowing fissure rim (amber/cyan for thermal surge, violet for cold-seep drop)
        const glowAlpha = 0.25 + vent.intensity * 0.65;
        if (vent.polarity < 0) {
          ctx.strokeStyle = `rgba(167, 139, 250, ${glowAlpha})`;
        } else {
          ctx.strokeStyle =
            vent.intensity > 0.55
              ? `rgba(245, 158, 11, ${glowAlpha})`
              : `rgba(56, 189, 248, ${glowAlpha})`;
        }
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(vent.x - vent.width * 0.24, floorY - 14);
        ctx.lineTo(vent.x + vent.width * 0.24, floorY - 14);
        ctx.stroke();

        // Rising thermal / cold-seep plume
        if (vent.intensity > 0.05) {
          const plumeHeight = 110 + vent.intensity * (this.height * 0.6);
          const topY = floorY - 14 - plumeHeight;
          const grad = ctx.createLinearGradient(vent.x, floorY - 14, vent.x, topY);
          if (vent.polarity < 0) {
            grad.addColorStop(0, `rgba(139, 92, 246, ${0.32 * vent.intensity})`);
            grad.addColorStop(1, "rgba(139, 92, 246, 0)");
          } else if (vent.intensity > 0.6) {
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
