(function (global) {
  "use strict";

  /**
   * DeepSeaBackground renders multi-layered abyssal ocean visuals:
   * - Depth-reactive ocean gradient & volumetric blue light shafts
   * - Parallax trench ridges & sunken submarine laboratory domes/pylons
   * - Pulsing bioluminescent orbs, flora, and sonar beacon rings
   * - Marine snow motes and rising bubbles
   */
  class DeepSeaBackground {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.time = 0;

      this.lightShafts = this.createLightShafts(5);
      this.farRidges = this.createRidgePoints(14, 0.72, 0.88);
      this.nearRidges = this.createRidgePoints(18, 0.82, 0.96);
      this.labStructures = this.createLabStructures();
      this.bioOrbs = this.createBioOrbs(22);
      this.motes = this.createMotes(55);
      this.jellyfish = this.createJellyfish(5);
      this.leviathan = { x: width + 160, y: 145, speedX: 18 };
    }

    createJellyfish(count) {
      const list = [];
      for (let i = 0; i < count; i++) {
        list.push({
          x: (i / count) * this.width + Math.random() * 120,
          y: 85 + Math.random() * (this.height - 200),
          size: 14 + Math.random() * 12,
          speedX: 10 + Math.random() * 14,
          phase: Math.random() * Math.PI * 2,
          color: i % 2 === 0 ? "56, 189, 248" : "167, 139, 250"
        });
      }
      return list;
    }

    createLightShafts(count) {
      const shafts = [];
      for (let i = 0; i < count; i++) {
        shafts.push({
          x: (i / count) * this.width + Math.random() * 140,
          width: 70 + Math.random() * 90,
          tilt: 0.18 + Math.random() * 0.14,
          phase: Math.random() * Math.PI * 2,
          speed: 8 + Math.random() * 10
        });
      }
      return shafts;
    }

    createRidgePoints(segments, minYFrac, maxYFrac) {
      const pts = [];
      const step = this.width / segments;
      for (let i = 0; i <= segments + 2; i++) {
        const yFrac = minYFrac + Math.random() * (maxYFrac - minYFrac);
        pts.push({
          x: i * step,
          y: this.height * yFrac
        });
      }
      return pts;
    }

    createLabStructures() {
      return [
        { x: 180, type: "dome", scale: 0.9, pulseOffset: 0.4 },
        { x: 520, type: "pylon", scale: 1.0, pulseOffset: 2.1 },
        { x: 840, type: "dome", scale: 0.75, pulseOffset: 4.0 }
      ];
    }

    createBioOrbs(count) {
      const orbs = [];
      for (let i = 0; i < count; i++) {
        orbs.push({
          x: Math.random() * this.width,
          y: 60 + Math.random() * (this.height - 90),
          radius: 4 + Math.random() * 10,
          speedX: 14 + Math.random() * 24,
          bobAmp: 6 + Math.random() * 12,
          bobSpeed: 1 + Math.random() * 1.5,
          phase: Math.random() * Math.PI * 2,
          hue: Math.random() > 0.35 ? "56, 189, 248" : "34, 211, 238"
        });
      }
      return orbs;
    }

    createMotes(count) {
      const motes = [];
      for (let i = 0; i < count; i++) {
        const layer = Math.random();
        motes.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          r: 0.8 + layer * 2.1,
          speedX: 18 + layer * 48,
          speedY: -6 - layer * 18,
          alpha: 0.16 + layer * 0.48,
          glow: layer > 0.6
        });
      }
      return motes;
    }

    update(dt) {
      this.time += dt;

      for (const shaft of this.lightShafts) {
        shaft.x -= shaft.speed * dt;
        if (shaft.x + shaft.width < -120) {
          shaft.x = this.width + 120;
        }
      }

      for (const lab of this.labStructures) {
        lab.x -= 16 * dt;
        if (lab.x < -140) {
          lab.x = this.width + 140;
        }
      }

      for (const orb of this.bioOrbs) {
        orb.x -= orb.speedX * dt;
        if (orb.x < -30) {
          orb.x = this.width + 30;
          orb.y = 60 + Math.random() * (this.height - 100);
        }
      }

      for (const m of this.motes) {
        m.x -= m.speedX * dt;
        m.y += m.speedY * dt;
        if (m.x < -10) m.x = this.width + 10;
        if (m.y < -10) m.y = this.height + 10;
      }

      for (const j of this.jellyfish) {
        j.x -= j.speedX * dt;
        if (j.x < -45) {
          j.x = this.width + 45;
          j.y = 85 + Math.random() * (this.height - 200);
        }
      }

      this.leviathan.x -= this.leviathan.speedX * dt;
      if (this.leviathan.x < -240) {
        this.leviathan.x = this.width + 220;
        this.leviathan.y = 110 + Math.random() * 130;
      }
    }

    render(ctx, depthMeters, maxDepthMeters, isDeepAbyss = false) {
      const w = this.width;
      const h = this.height;
      const depthRatio = Math.min(1, Math.max(0, depthMeters / maxDepthMeters));

      // 1. Deep-sea gradient (shifts to Mariana midnight indigo-black in Level 3)
      const topR = isDeepAbyss ? 2 : Math.round(4 + (1 - depthRatio) * 6);
      const topG = isDeepAbyss ? 5 : Math.round(18 + (1 - depthRatio) * 34);
      const topB = isDeepAbyss ? 16 : Math.round(42 + (1 - depthRatio) * 64);

      const botR = isDeepAbyss ? 6 : 2;
      const botG = isDeepAbyss ? 3 : Math.round(8 + (1 - depthRatio) * 14);
      const botB = isDeepAbyss ? 14 : Math.round(20 + (1 - depthRatio) * 28);

      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, `rgb(${topR}, ${topG}, ${topB})`);
      bgGrad.addColorStop(
        0.68,
        isDeepAbyss
          ? "rgb(4, 10, 26)"
          : `rgb(3, ${Math.round(botG * 1.2)}, ${Math.round(botB * 1.35)})`
      );
      bgGrad.addColorStop(1, `rgb(${botR}, ${botG}, ${botB})`);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Volumetric light shafts (shallow/mid) or abyssal bioluminescent ribbons (Level 3)
      if (isDeepAbyss) {
        this.renderAbyssalRibbons(ctx);
        this.renderLeviathan(ctx);
      } else {
        this.renderLightShafts(ctx, depthRatio);
      }

      // 3. Far parallax trench ridge
      this.renderRidge(
        ctx,
        this.farRidges,
        isDeepAbyss ? "rgba(5, 11, 28, 0.86)" : "rgba(7, 22, 42, 0.72)",
        10 * this.time
      );

      // 4. Distant underwater submarine laboratory structures
      this.renderLabStructures(ctx);

      // 5. Near parallax seafloor ridge
      this.renderRidge(
        ctx,
        this.nearRidges,
        isDeepAbyss ? "rgba(2, 6, 16, 0.96)" : "rgba(4, 14, 28, 0.92)",
        22 * this.time
      );

      // 6. Deep abyss bioluminescent jellyfish & trench fissures (Level 3)
      if (isDeepAbyss) {
        this.renderTrenchFissures(ctx);
        this.renderJellyfish(ctx);
      }

      // 7. Bioluminescent glowing blue orbs
      this.renderBioOrbs(ctx);

      // 8. Marine snow & glowing bubbles
      this.renderMotes(ctx);

      // 9. Subtle submarine lab viewport reticle & corner brackets
      this.renderLabViewportHud(ctx);
    }

    renderLightShafts(ctx, depthRatio) {
      const intensity = 0.11 * (1 - depthRatio * 0.55) + 0.03;
      ctx.save();
      for (const shaft of this.lightShafts) {
        const pulse = 0.75 + 0.25 * Math.sin(this.time * 0.9 + shaft.phase);
        const alpha = intensity * pulse;
        const grad = ctx.createLinearGradient(shaft.x, 0, shaft.x + shaft.width * 0.5, this.height * 0.85);
        grad.addColorStop(0, `rgba(56, 189, 248, ${alpha})`);
        grad.addColorStop(0.55, `rgba(14, 165, 233, ${alpha * 0.45})`);
        grad.addColorStop(1, "rgba(14, 165, 233, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(shaft.x, 0);
        ctx.lineTo(shaft.x + shaft.width, 0);
        ctx.lineTo(shaft.x + shaft.width + this.height * shaft.tilt, this.height);
        ctx.lineTo(shaft.x + this.height * shaft.tilt, this.height);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    renderRidge(ctx, points, fillStyle, scrollOffset) {
      const w = this.width;
      const h = this.height;
      const span = w + 120;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, h);

      for (let i = 0; i < points.length; i++) {
        const rawX = points[i].x - (scrollOffset % span);
        const wrappedX = rawX < -60 ? rawX + span : rawX;
        if (i === 0) {
          ctx.lineTo(0, points[i].y);
        }
        ctx.lineTo(wrappedX, points[i].y);
      }

      ctx.lineTo(w, points[points.length - 1].y);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fillStyle;
      ctx.fill();
      ctx.restore();
    }

    renderLabStructures(ctx) {
      const baseFloorY = this.height * 0.84;

      for (const lab of this.labStructures) {
        ctx.save();
        ctx.translate(lab.x, baseFloorY);
        ctx.scale(lab.scale, lab.scale);

        const pulse = 0.55 + 0.45 * Math.sin(this.time * 2.4 + lab.pulseOffset);

        if (lab.type === "dome") {
          // Pressurized research dome silhouette
          ctx.fillStyle = "#0a1b30";
          ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
          ctx.lineWidth = 1.5;

          ctx.beginPath();
          ctx.arc(0, 0, 44, Math.PI, 0);
          ctx.lineTo(48, 18);
          ctx.lineTo(-48, 18);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Glowing blue laboratory portholes
          for (let px = -24; px <= 24; px += 24) {
            this.drawGlowCircle(ctx, px, -12, 11, `rgba(56, 189, 248, ${0.28 * pulse})`);
            ctx.beginPath();
            ctx.arc(px, -12, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(125, 211, 252, ${0.7 + 0.3 * pulse})`;
            ctx.fill();
          }

          // Antenna & beacon
          ctx.beginPath();
          ctx.moveTo(0, -44);
          ctx.lineTo(0, -72);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
          ctx.stroke();
          this.drawGlowCircle(ctx, 0, -74, 14, `rgba(34, 211, 238, ${0.4 * pulse})`);
          ctx.beginPath();
          ctx.arc(0, -74, 3, 0, Math.PI * 2);
          ctx.fillStyle = "#67e8f9";
          ctx.fill();
        } else {
          // Deep-sea telemetry pylon with tether cable
          ctx.strokeStyle = "rgba(56, 189, 248, 0.18)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, -80);
          ctx.lineTo(0, -this.height);
          ctx.stroke();

          ctx.fillStyle = "#09192c";
          ctx.fillRect(-10, -75, 20, 90);
          ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
          ctx.strokeRect(-10, -75, 20, 90);

          // Vertical glowing blue status strips
          this.drawGlowCircle(ctx, 0, -56, 16, `rgba(56, 189, 248, ${0.32 * pulse})`);
          ctx.fillStyle = `rgba(56, 189, 248, ${0.6 + 0.4 * pulse})`;
          ctx.fillRect(-3, -64, 6, 16);
          ctx.fillRect(-3, -34, 6, 16);
        }

        ctx.restore();
      }
    }

    renderBioOrbs(ctx) {
      for (const orb of this.bioOrbs) {
        const y = orb.y + Math.sin(this.time * orb.bobSpeed + orb.phase) * orb.bobAmp;
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 2.2 + orb.phase);

        this.drawGlowCircle(
          ctx,
          orb.x,
          y,
          orb.radius * 2.6,
          `rgba(${orb.hue}, ${0.22 * pulse})`
        );

        ctx.beginPath();
        ctx.arc(orb.x, y, orb.radius * 0.45, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(186, 230, 253, ${0.65 * pulse})`;
        ctx.fill();
      }
    }

    renderMotes(ctx) {
      for (const m of this.motes) {
        if (m.glow) {
          this.drawGlowCircle(ctx, m.x, m.y, m.r * 3.2, `rgba(56, 189, 248, ${m.alpha * 0.35})`);
        }
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(186, 230, 253, ${m.alpha})`;
        ctx.fill();
      }
    }

    renderLabViewportHud(ctx) {
      const w = this.width;
      const h = this.height;
      const pad = 16;
      const len = 22;

      ctx.save();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
      ctx.lineWidth = 1.5;

      // Four observation viewport corner brackets
      const corners = [
        [pad, pad, 1, 1],
        [w - pad, pad, -1, 1],
        [pad, h - pad, 1, -1],
        [w - pad, h - pad, -1, -1]
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * len, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * len);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawGlowCircle(ctx, x, y, radius, color) {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
      grad.addColorStop(0, color);
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    renderAbyssalRibbons(ctx) {
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const yBase = 110 + i * 115;
        ctx.beginPath();
        for (let x = 0; x <= this.width; x += 40) {
          const y = yBase + Math.sin(x * 0.008 + this.time * 0.9 + i * 1.7) * 26;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.lineWidth = 18;
        ctx.strokeStyle =
          i % 2 === 0 ? "rgba(56, 189, 248, 0.045)" : "rgba(139, 92, 246, 0.05)";
        ctx.stroke();
      }
      ctx.restore();
    }

    renderLeviathan(ctx) {
      const lx = this.leviathan.x;
      const ly = this.leviathan.y + Math.sin(this.time * 0.8) * 10;
      ctx.save();
      ctx.translate(lx, ly);

      // Distant shadowy abyssal silhouette
      ctx.fillStyle = "rgba(6, 14, 34, 0.65)";
      ctx.beginPath();
      ctx.moveTo(-90, 0);
      ctx.quadraticCurveTo(-20, -28, 65, -8);
      ctx.quadraticCurveTo(95, 0, 65, 10);
      ctx.quadraticCurveTo(-20, 26, -90, 0);
      ctx.closePath();
      ctx.fill();

      // Tail fin
      ctx.beginPath();
      ctx.moveTo(65, 0);
      ctx.lineTo(108, -20);
      ctx.lineTo(96, 0);
      ctx.lineTo(108, 20);
      ctx.closePath();
      ctx.fill();

      // Glowing bioluminescent eye & dorsal nodes
      this.drawGlowCircle(ctx, -64, -3, 10, "rgba(56, 189, 248, 0.45)");
      ctx.fillStyle = "#7dd3fc";
      ctx.beginPath();
      ctx.arc(-64, -3, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    renderTrenchFissures(ctx) {
      const y = this.height * 0.93;
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const fx = ((i * 190 - (this.time * 22) % 190) + this.width) % this.width;
        const pulse = 0.45 + 0.45 * Math.sin(this.time * 2.5 + i);
        this.drawGlowCircle(ctx, fx, y, 28, `rgba(139, 92, 246, ${0.18 * pulse})`);
        ctx.strokeStyle = `rgba(167, 139, 250, ${0.55 * pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(fx - 18, y + 4);
        ctx.lineTo(fx, y - 3);
        ctx.lineTo(fx + 16, y + 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    renderJellyfish(ctx) {
      for (const j of this.jellyfish) {
        const bobY = j.y + Math.sin(this.time * 1.4 + j.phase) * 14;
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 3 + j.phase);

        ctx.save();
        ctx.translate(j.x, bobY);

        this.drawGlowCircle(ctx, 0, 0, j.size * 2.1, `rgba(${j.color}, ${0.22 * pulse})`);

        // Bell
        ctx.beginPath();
        ctx.arc(0, 0, j.size, Math.PI, 0);
        ctx.quadraticCurveTo(0, j.size * 0.35, -j.size, 0);
        ctx.fillStyle = `rgba(${j.color}, ${0.42 * pulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(224, 242, 254, ${0.65 * pulse})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Trailing tentacles
        ctx.strokeStyle = `rgba(${j.color}, ${0.45 * pulse})`;
        ctx.lineWidth = 1.2;
        for (let t = -2; t <= 2; t++) {
          ctx.beginPath();
          ctx.moveTo(t * (j.size * 0.32), 2);
          ctx.quadraticCurveTo(
            t * (j.size * 0.32) + Math.sin(this.time * 4 + t + j.phase) * 5,
            j.size * 0.9,
            t * (j.size * 0.28),
            j.size * 1.7
          );
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  global.DeepSeaBackground = DeepSeaBackground;
})(window);
