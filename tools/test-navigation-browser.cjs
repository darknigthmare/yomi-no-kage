"use strict";

// Avec le dépôt servi par HTTP, Playwright et Chromium.
// node tools/test-navigation-browser.cjs http://127.0.0.1:8765/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function run() {
  const executablePath = process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    const counts = await page.evaluate(async () => {
      const check = (ok, message) => { if (!ok) throw Error(message); };
      const frame = () => new Promise(requestAnimationFrame);
      // Observer le tracé natif sans remplacer les données du niveau.
      const ctx = document.getElementById("game-canvas").getContext("2d");
      let current;
      let last;
      const { fillRect, fillText, strokeRect, restore } = ctx;
      ctx.strokeRect = function (...args) {
        if (this.strokeStyle === "#897352") current = { cells: [], labels: [], cache: false, shortcut: false, echoes: 0 };
        return strokeRect.apply(this, args);
      };
      ctx.fillRect = function (x, y, w, h) {
        if (current) {
          if (this.fillStyle === "#ffb54a" && w === 6 && h === 2) current.cache = true;
          if (this.fillStyle === "#72ffb9") current.shortcut = true;
          if (this.fillStyle === "#ff6465") current.echoes++;
          if (this.fillStyle === "#161a25" || this.fillStyle === "#226563") {
            current.cells.push([x / w, y / h]);
          }
        }
        return fillRect.call(this, x, y, w, h);
      };
      ctx.fillText = function (...args) {
        if (current) current.labels.push(args[0]);
        return fillText.apply(this, args);
      };
      ctx.restore = function () {
        if (current) {
          last = current;
          current = null;
        }
        return restore.call(this);
      };
      const { debug } = KageGame;
      await KageGame.start();
      KageGame.pause();
      const route = KageLevels.campaignRuntime.linearRoute;
      for (const [i, id] of route.entries()) {
        debug.setSideArea(id);
        await frame();
        check(last?.labels[0] === `ZONE ${i + 1}/${route.length}`, id + " · ordinal");
        check(last.labels[1], id + " · indication de direction absente");
      }
      KageGame.pause();
      let total = 0;
      for (const mission of KageLevels.campaignFpsMissions) {
        const checkHere = (ok, message) => check(ok, mission.id + " · " + message);
        debug.setSideArea(mission.sourceAreaId, "campaignFpsReturn");
        debug.clearSide();
        debug.warpToPortal("campaign-fps-" + mission.id);
        KageGame.interact();
        checkHere(KageGame.getState().mode === "fps", "entrée");
        debug.warpToAltar();
        KageGame.interact();
        await frame();
        checkHere(last.echoes === mission.enemies.length, "échos des infectés à l'autel");
        debug.setFpsPlayer({ x: mission.start[0], y: mission.start[1], angle: mission.start[2] });
        debug.clearFps();
        for (let i = 0; i < 5; i++) debug.step(0.25);
        await frame();
        const { walkable, detour } = debug.fpsMissionSnapshot();
        checkHere(!last.cache, "détour révélé à l’entrée");
        checkHere(!last.shortcut, "traverse révélée avant la collecte");
        checkHere(!last.echoes, "un écho subsiste après la disparition des infectés");
        const cells = new Set(last.cells.map(([x, y]) => x + "," + y));
        walkable.forEach((row, y) => row.forEach((open, x) => {
          checkHere(open === cells.has(x + "," + y), `case ${x}, ${y}`);
          total++;
        }));
        const { x, y } = detour;
        const [dx, dy] = [[0, 1], [1, 0], [0, -1], [-1, 0]].find(([a, b]) =>
          walkable[Math.floor(y + b)]?.[Math.floor(x + a)]);
        debug.setFpsPlayer({ x: x + dx, y: y + dy });
        await frame();
        checkHere(last.cache, "détour proche absent");
        debug.setFpsPlayer({ x: mission.start[0], y: mission.start[1] });
        await frame();
        checkHere(last.cache, "détour oublié");
        debug.setFpsPlayer({ x, y });
        debug.step();
        await frame();
        checkHere(debug.fpsMissionSnapshot().detour.found && !last.cache, "détour après collecte");
        const gate = detour.shortcut;
        checkHere(last.shortcut && last.cells.length === cells.size + 1
          && last.cells.some(([x, y]) => x === gate.x && y === gate.y), "traverse absente du plan");
        debug.warpToAltar();
        KageGame.interact();
        checkHere(KageGame.getState().mode === "side", "sortie");
      }
      return { zones: route.length, missions: KageLevels.campaignFpsMissions.length, cells: total };
    });
    assert.equal(counts.zones, 28);
    assert.equal(counts.missions, 7);
    assert.deepEqual(errors, []);
    console.log("OK — cartes locales, géométrie FPS et découverte des détours", counts);
  } finally {
    await browser.close();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
