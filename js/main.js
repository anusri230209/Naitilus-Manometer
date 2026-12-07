(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    const game = new window.NautilusGame({
      gameCanvas: document.getElementById("game-canvas"),
      manometerCanvas: document.getElementById("manometer-canvas"),
      manometerZone: document.getElementById("manometer-zone"),
      hudDepth: document.getElementById("hud-depth"),
      hudPressure: document.getElementById("hud-pressure"),
      hudHullFill: document.getElementById("hud-hull-fill"),
      hudHullText: document.getElementById("hud-hull-text"),
      hudScore: document.getElementById("hud-score"),
      statusHint: document.getElementById("status-hint"),
      pauseBtn: document.getElementById("btn-pause"),
      overlayMenu: document.getElementById("overlay-menu"),
      overlayPause: document.getElementById("overlay-pause"),
      overlayGameover: document.getElementById("overlay-gameover"),
      finalDepth: document.getElementById("final-depth"),
      finalScore: document.getElementById("final-score")
    });

    document.getElementById("btn-start").addEventListener("click", () => {
      game.startNewDive();
    });

    document.getElementById("btn-resume").addEventListener("click", () => {
      game.togglePause();
    });

    document.getElementById("btn-pause").addEventListener("click", () => {
      game.togglePause();
    });

    document.getElementById("btn-restart").addEventListener("click", () => {
      game.startNewDive();
    });

    document.getElementById("btn-restart-pause").addEventListener("click", () => {
      game.startNewDive();
    });

    window.addEventListener("keydown", (event) => {
      if (["ArrowUp", "ArrowDown", "Space"].includes(event.code)) {
        event.preventDefault();
      }
      game.handleKeyDown(event.code);
    });

    window.addEventListener("keyup", (event) => {
      game.handleKeyUp(event.code);
    });

    game.startLoop();
  });
})();
