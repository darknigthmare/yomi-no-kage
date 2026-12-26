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
      const create = KageAtmosphere.create;
      let climate, weatherPasses = 0, swaying = 0;
      KageAtmosphere.create = (...args) => {
        climate = create(...args);
        for (const layer of ["rear", "front", "propEffect", "lightning"]) {
          const draw = climate[layer];
          climate[layer] = (...params) => {
            weatherPasses++;
            return draw(...params);
          };
        }
        return climate;
      };
      await KageGame.start();
      KageGame.pause();
      const frame = () => new Promise(requestAnimationFrame);
      const check = (value, msg) => { if (!value) throw Error(msg); };
      const canvas = document.getElementById("game-canvas");
      const context = canvas.getContext("2d");
      const drawImage = context.drawImage;
      let layers = {};
      const strips = new Map();
      context.drawImage = function(image, ...args) {
        const source = image.kageScenerySource || image;
        const match = source.src?.match(/\/(?:layers|scenery)\/([\w-]+)\.png/);
        if (match && args.length === 4) {
          const [x, y, w, h] = args;
          check(x <= 0 && w + x >= 640, match[1] + " bord non couvert");
          check(Math.abs(h - w * source.naturalHeight / source.naturalWidth) < 1, "rapport de forme");
          check(!layers[match[1]], match[1] + " répété");
          layers[match[1]] = { x, y, w, h };
        } else if (image instanceof HTMLCanvasElement && image.width > 640 && args.length === 2) {
          // Les bandes décoratives sont tracées à l'échelle 1 et mises en cache.
          const [x, y] = args;
          const { width: w, height: h } = image;
          const key = y > 300 ? "verge" : h <= 70 ? "canopy" : h <= 124 && !y ? "fittings"
            : y === 203 ? "bank" : h === 300 && !layers.shafts ? "shafts" : "structure";
          check(!layers[key], key + " répété");
          check(Number.isInteger(x) && x <= 0 && x + w >= 640, key + " cadrage");
          if (key === "verge") check(y >= 315 && y + h === 360, "premier plan sur le joueur");
          if (!strips.has(key)) {
            const pixels = image.getContext("2d").getImageData(0, 0, w, h).data;
            check(new Uint32Array(pixels.buffer).some(pixel => pixel !== 0), key + " vide");
            strips.set(key, image);
          }
          check(strips.get(key) === image, key + " repeint à chaque déplacement");
          const { a, c, e } = this.getTransform();
          const shift = at => (c * at + e) / a;
          const anchor = key === "verge" ? y + h : y;
          const tip = key === "verge" ? y : y + h;
          check(Math.abs(shift(anchor)) < 0.001, key + " point d'attache déplacé");
          check(x + shift(tip) <= 0 && x + w + shift(tip) >= 640, key + " bord sous rafale");
          layers[key] = { x, y, w, h, wind: shift(tip) };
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
        const { panorama } = area.scenery;
        const expected = panorama ? [panorama, "shafts", panorama === "clinic" ? "near" : "fittings", "structure"]
          : ["sky", "far", "mid", "shafts", "near"];
        expected.push("bank", "canopy", "verge");
        const end = performance.now() + 10000;
        do {
          layers = {};
          await frame();
          if (expected.every(id => layers[id])) {
            check(Object.keys(layers).join() === expected.join(), area.id + " ordre de dessin");
            return layers;
          }
        } while (performance.now() < end);
        throw Error(area.id + " plan absent " + expected.filter(id => !layers[id]));
      }
      const route = KageLevels.campaignRuntime.linearRoute;
      for (const id of route) {
        const area = KageLevels.areas[id];
        strips.clear();
        setMotion(false);
        const start = await capture(area, 0);
        const mid = await capture(area, 0.5);
        const end = await capture(area, 1);
        const travel = area.width - 640 - (area.cameraMinX || 0);
        let previous = 0;
        for (const layer of Object.keys(start)) {
          const delta = start[layer].x - end[layer].x;
          check(delta > previous, id + " ordre des plans " + layer);
          check(layer === "verge" ? delta > travel : delta < travel, id + " vitesse " + layer);
          check(Math.abs(start[layer].x - mid[layer].x - delta / 2) <= 1, id + " à-coup " + layer);
          previous = delta;
        }
        check(JSON.stringify(start) === JSON.stringify(await capture(area, 0)), id + " retour caméra");
        climate.advance(5 + (area.campaignRouteIndex % 4) * 1.15, () => {});
        const gust = await capture(area, 0);
        const vegetation = [1, 5, 6].includes(area.environmentIndex);
        if (vegetation) swaying++;
        for (const key of ["canopy", "verge"]) {
          const wind = gust[key].wind;
          if (vegetation) {
            check(Math.abs(wind) > 3 && Math.sign(wind) === Math.sign(climate.mistShift), id + " rafale " + key);
          } else check(!wind, id + " structure rigide déformée");
        }
        check(JSON.stringify(gust) === JSON.stringify(await capture(area, 0)), id + " rafale en pause");
        setMotion(true);
        const passes = weatherPasses;
        const still = await capture(area, 0);
        check(JSON.stringify(still) === JSON.stringify(await capture(area, 1)), id + " mouvement réduit");
        check(!still.verge.wind && !still.canopy.wind && weatherPasses === passes, id + " météo active en mode réduit");
      }
      setMotion(false);
      strips.clear();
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
      return { zones: route.length, swaying };
    });
    assert.deepEqual(result, { zones: 28, swaying: 10 });
    assert.deepEqual(errors, []);
    console.log("OK — 28 zones, 5 ou 6 plans, 10 zones de végétation ancrée sous les rafales, cache, cadrages, mouvement réduit et demi-tour au clavier.");
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
