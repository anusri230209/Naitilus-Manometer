(function (global) {
  "use strict";

  /**
   * CrushingDepthSystem renders crushing-depth pressure gradients that
   * gradually expand to block certain depth routes, forcing players to
   * navigate safe corridors while managing chamber pressure.
   */
  class CrushingDepthSystem {
    constructor(canvasWidth, canvasHeight, maxDepthMeters) {
      this.width = canvasWidth;
      this.height = canvasHeight;
      this.maxDepthMeters = maxDepthMeters;
      this.time = 0;
      this.crushProgress = 0;
      this.activeCrushAtm = 0;
      this.inBlockedRoute = false;
      this.reset();
    }

    reset() {
      this.time = 0;
      this.crushProgress = 0;
      this.activeCrushAtm = 0;
      this.inBlockedRoute = false;
    }

    /**
     * Returns the current blocked depth corridors (in meters) as crushProgress grows.
     */
    getBlockedZones(levelIndex, isEndless) {
      const p = this.crushProgress;
      const zones = [];

      // Lower trench floor gradually rises to block deep routes
      const floorStart = this.maxDepthMeters - (24 + p * 95);
      zones.push({
        minDepth: floorStart,
        maxDepth: this.maxDepthMeters,
        label: "CRUSHING TRENCH FLOOR"
      });

      // In Level 2+, a secondary mid-abyss crush band gradually seals a mid-depth route
      if (isEndless || levelIndex >= 2) {
        const bandWidth = 10 + p * 38;
        const bandCenter = 115 + Math.sin(this.time * 0.22) * 18;
        zones.push({
          minDepth: bandCenter - bandWidth * 0.5,
          maxDepth: bandCenter + bandWidth * 0.5,
          label: "ROUTE BLOCKED"
        });
      }

      return zones;
    }

    update(subDepth, levelIndex, isEndless, dt) {
      this.time += dt;
      const rate = isEndless ? 0.025 : levelIndex >= 3 ? 0.032 : 0.018;
      this.crushProgress = Math.min(1, this.crushProgress + rate * dt);

      const zones = this.getBlockedZones(levelIndex, isEndless);
      let crushAtm = 0;
      let blocked = false;

      for (const z of zones) {
        if (subDepth >= z.minDepth && subDepth <= z.maxDepth) {
          blocked = true;
          const center = (z.minDepth + z.maxDepth) * 0.5;
          const half = Math.max(1, (z.maxDepth - z.minDepth) * 0.5);
          const depthFactor = 1 - Math.abs(subDepth - center) / half;
          crushAtm = Math.max(crushAtm, 7.5 + depthFactor * 7.5);
        }
      }

      this.inBlockedRoute = blocked;
      this.activeCrushAtm += (crushAtm - this.activeCrushAtm) * Math.min(1, 6 * dt);
      return this.activeCrushAtm;
    }

    depthToY(depthMeters) {
      return 70 + (depthMeters / this.maxDepthMeters) * (this.height - 140);
    }

    render(ctx, levelIndex, isEndless) {
      const zones = this.getBlockedZones(levelIndex, isEndless);
      const pulse = 0.72 + 0.28 * Math.sin(this.time * 3.5);

      for (const z of zones) {
        const yTop = Math.max(0, this.depthToY(z.minDepth));
        const yBot = Math.min(this.height, this.depthToY(z.maxDepth));
        const bandH = Math.max(4, yBot - yTop);

        ctx.save();
        const grad = ctx.createLinearGradient(0, yTop, 0, yBot);
        grad.addColorStop(0, `rgba(185, 28, 28, ${0.08 * pulse})`);
        grad.addColorStop(0.5, `rgba(220, 38, 38, ${0.32 * pulse})`);
        grad.addColorStop(1, `rgba(127, 29, 29, ${0.42 * pulse})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, yTop, this.width, bandH);

        // Dashed boundary lines marking the blocked route
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = `rgba(248, 113, 113, ${0.55 * pulse})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, yTop);
        ctx.lineTo(this.width, yTop);
        if (yBot < this.height - 4) {
          ctx.moveTo(0, yBot);
          ctx.lineTo(this.width, yBot);
        }
        ctx.stroke();

        // Route blocked label on the left edge
        ctx.setLineDash([]);
        ctx.fillStyle = `rgba(254, 202, 202, ${0.75 * pulse})`;
        ctx.font = "700 10px Segoe UI, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(z.label, 52, yTop + 13);

        ctx.restore();
      }
    }
  }

  global.CrushingDepthSystem = CrushingDepthSystem;
})(window);
