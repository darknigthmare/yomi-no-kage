"use strict";
// Observer les rectangles vraiment tracés dans le Canvas de jeu sous Chromium.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", err => errors.push(err.message));
    page.on("response", response => { if (response.status() >= 400) errors.push(response.url()); });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => KageGame.debug.assetStatus().roster.ready);
    const result = await page.evaluate(async () => {
      const { debug } = KageGame;
      await KageGame.start();
      KageGame.pause();
      const frame = () => new Promise(requestAnimationFrame);
      const check = (value, msg) => { if (!value) throw Error(msg); };
      const canvas = document.getElementById("game-canvas");
      const context = canvas.getContext("2d");
      const drawImage = context.drawImage;
      let layers = {};
      context.drawImage = function(image, ...args) {
        const match = image.src?.match(/\/(?:layers|scenery)\/([\w-]+)\.png/);
        if (match && args.length === 4) {
          const [x, y, w, h] = args;
          check(x <= 0 && w + x >= 640, match[1] + " bord non couvert");
          check(Math.abs(h - w * image.naturalHeight / image.naturalWidth) < 1, "rapport de forme");
          check(!layers[match[1]], match[1] + " répété");
          layers[match[1]] = { x, y, w, h };
        }
        return drawImage.call(this, image, ...args);
      };
      const reduced = document.getElementById("settings-reduced-motion");
      const setMotion = value => {
        reduced.checked = value;
        reduced.dispatchEvent(new Event("change"));
      };
      async function capture(area, position) {
        const minimum = area.cameraMinX || 0;
        const span = area.width - 640 - minimum;
        const spawn = Symbol();
        area.spawns[spawn] = { x: minimum + position * span + 640 * 0.32 };
        debug.setSideArea(area.id, spawn);
        delete area.spawns[spawn];
        const expected = area.scenery.panorama ? [area.scenery.panorama] : ["sky", "far", "mid", "near"];
        const end = performance.now() + 10000;
        do {
          layers = {};
          await frame();
          if (expected.every(id => layers[id])) return layers;
        } while (performance.now() < end);
        throw Error(area.id + " plan absent " + expected.filter(id => !layers[id]));
      }
      const route = KageLevels.campaignRuntime.linearRoute;
      for (const id of route) {
        const area = KageLevels.areas[id];
        setMotion(false);
        const start = await capture(area, 0);
        const mid = await capture(area, 0.5);
        const end = await capture(area, 1);
        let previous = 0;
        for (const layer of Object.keys(start)) {
          const delta = start[layer].x - end[layer].x;
          check(delta > previous, id + " ordre des plans " + layer);
          check(Math.abs(start[layer].x - mid[layer].x - delta / 2) <= 1, id + " à-coup " + layer);
          previous = delta;
        }
        setMotion(true);
        const still = await capture(area, 0);
        check(JSON.stringify(still) === JSON.stringify(await capture(area, 1)), id + " mouvement réduit");
      }
      setMotion(false);
      await capture(KageLevels.areas[route[0]], 0.55);
      context.drawImage = drawImage;
      debug.clearSide();
      KageGame.pause();
      const playerOffset = () => KageGame.getState().player2d.x - debug.worldSnapshot().bounds.cameraX;
      const start = playerOffset();
      for (const key of ["ArrowLeft", "ArrowRight"]) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key }));
        for (let i = 0; i < 145; i++) debug.step(1 / 60);
        window.dispatchEvent(new KeyboardEvent("keyup", { key }));
        if (key === "ArrowLeft") check(playerOffset() > 380, "Le retour manque de visibilité");
        else check(Math.abs(playerOffset() - start) < 1, "Retour au cadrage initial");
      }
      return route.length;
    });
    assert.equal(result, 28);
    assert.deepEqual(errors, []);
    console.log("OK — 28 zones, cadrages gauche/centre/droite, proportions, mouvement réduit et demi-tour au clavier.");
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
