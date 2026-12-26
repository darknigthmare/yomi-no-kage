"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

// Rejouer les deux plans supplémentaires sur un canevas transparent pour
// contrôler la place qu'ils occupent, même derrière les décors opaques.
function landscapeAudit() {
  const { setCurrentSideArea, drawSideBackdrop, currentAtmosphere, sideSceneryStrips, game } = probe;
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 140;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const result = { roads: 0, interiors: 0, foliage: 0, still: 0, comparisons: 0 };
  const requireThat = (ok, where) => { if (!ok) throw Error(where); };
  const equal = (a, b) => a.every((v, i) => v === b[i]);
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    setCurrentSideArea(id, "campaignWest", true);
    const area = KageLevels.areas[id];
    const { scenery: scene, cameraMinX: left = 0 } = area;
    const weather = currentAtmosphere();
    const day = KageAtmosphere.daylight(90);
    const layers = sideSceneryStrips(scene).landscape;
    const right = area.width - 640;
    const paint = (pass, cam, still = false) => {
      ctx.clearRect(0, 0, 640, 140);
      layers[pass](ctx, cam, weather, day, still);
      const pixels = new Uint32Array(ctx.getImageData(0, 0, 640, 140).data.buffer);
      requireThat(!pixels.subarray(640 * 120).some(Boolean), id + " débordement sous le ciel");
      return pixels;
    };
    const seen = [];
    for (const pass of ["near", "far"]) {
      const render = layers[pass];
      layers[pass] = (...args) => { seen.push(pass); render(...args); };
    }
    drawSideBackdrop(left, scene);
    requireThat(seen.join() === "far,near", id + " ordre des plans");
    const near = paint("near", left);
    requireThat(near.some(Boolean) && !equal(near, paint("near", right)), id + " trajet");
    const nearStill = paint("near", left, true);
    for (const cam of [left, (right + left) / 2, right]) {
      const a = paint("near", cam);
      requireThat(a.some(Boolean) && equal(a, paint("near", cam)), id + " stabilité");
      result.comparisons++;
    }
    // Une formation peut se trouver hors champ. Avancer le temps local
    // jusqu'à la traversée. Un retour appareil ne doit pas avancer le vol.
    let far = paint("far", left);
    for (let i = 0; i < 50 && !far.some(Boolean); i++) {
      weather.advance(1, () => {});
      far = paint("far", left);
    }
    requireThat(far.some(Boolean) && equal(far, paint("far", left)), id + " arrière-plan");
    requireThat(!equal(far, paint("far", right)), id + " parallaxe lointaine");
    weather.advance(1.48, () => {});
    requireThat(!equal(far, paint("far", left)), id + " mouvement lointain");
    requireThat(!equal(near, paint("near", left)), id + " balancement");
    requireThat(equal(nearStill, paint("near", right, true))
      && equal(paint("far", left, true), paint("far", right, true)), id + " mouvement réduit");
    requireThat(layers === sideSceneryStrips(scene).landscape, id + " régénération du décor");
    result.still++;
    if (scene.panorama) result.interiors++;
    else if ([1, 2, 5, 6].includes(area.environmentIndex)) result.foliage++;
    result.roads++;
  }
  return result;
}

// Calcul direct avant mise en cache des angles de projection. Tester les
// octets RGBA avant filtrage du Canvas, y compris les très faibles intensités.
function lampAudit() {
  const { game, enterFps, currentFpsMaterialScheme, fpsInteriorFor, drawFpsGeometry,
    shadeLamp, lampProjection, ctx, FOV } = probe;
  const width = 160, height = 90;
  const layer = { frame: ctx.createImageData(width, height), ...lampProjection(width, height) };
  const direct = new Uint8ClampedArray(width * height * 4);
  const versions = [
    [[255, 188, 118], 0.18, -0.17, 0.39], [[255, 188, 118], 0.21, -0.122, 0.421],
    [[90, 237, 211], 0.39, -0.17, 0.39], [[255, 158, 66], 0.96, 0.16, 0.48],
    [[116, 174, 255], 0.27, -0.22, 0.427],
  ];
  let maps = 0;
  for (const [i, mission] of game.fps.missions.entries()) {
    enterFps(i, false);
    const scheme = currentFpsMaterialScheme();
    const interior = fpsInteriorFor(mission, scheme);
    const { gloss } = interior;
    for (const [color, power, sx, sz] of versions) {
      mission.player.angle += 0.47;
      drawFpsGeometry(mission, scheme, interior, ctx);
      const walls = game.fps.zBuffer;
      shadeLamp(layer, walls, color, power, sx, sz, gloss);
      for (let x = 0; x < width; x++) {
        const wall = walls[2 * x + 1];
        const slope = ((x + 0.5) * 2 / width - 1) * Math.tan(FOV / 2);
        for (let y = 0; y < height; y++) {
          const v = (y + 0.5) / height - 0.5;
          const d = Math.min(wall, 0.5 / Math.abs(v));
          const dx = slope * d - sx, dz = 0.5 - v * d - sz;
          const distance2 = dx * dx + dz * dz + d * d;
          let energy = (d === wall ? 0.83 : v > 0 ? 0.64 : 0.31) / (1 + distance2 * 0.76);
          if (gloss && v > 0 && d < wall) {
            const axis = dx + sx * 0.61;
            energy += gloss / (1 + 29 * axis * axis + d * d * 0.38);
          }
          const at = (y * width + x) * 4;
          direct[at] = color[0];
          direct[at + 1] = color[1];
          direct[at + 2] = color[2];
          direct[at + 3] = 255 * power * energy;
        }
      }
      const wrong = direct.findIndex((v, j) => layer.frame.data[j] !== v);
      if (wrong !== -1) throw Error(mission.id + " intensité différente à " + wrong);
      maps++;
    }
  }
  return { maps, pixels: maps * width * height };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1;
      localStorage.setItem("yomi-no-kage-ui-settings-v1", JSON.stringify({ quality: "low" }));
    });
    await page.route(/\/game\.js\b/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.probe = { get game() {return game;}, setCurrentSideArea, drawSideBackdrop, currentAtmosphere,
          sideSceneryStrips, enterFps, currentFpsMaterialScheme, fpsInteriorFor, drawFpsGeometry,
          shadeLamp, lampProjection, ctx, FOV, requestBitmap, fpsAtlasBitmap };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(async () => {
      await KageGame.start();
      await Promise.all(["feudal", "contemporary", "cyber"].map(k => probe.requestBitmap(probe.fpsAtlasBitmap(k)).decode()));
    });
    const areas = await page.evaluate(landscapeAudit);
    const lamps = await page.evaluate(lampAudit);
    console.log("Paysage et lampe mobile", areas, lamps);
    assert.deepEqual(errors, []);
    assert.deepEqual(areas, { roads: 28, interiors: 8, foliage: 12, still: 28, comparisons: 84 });
    assert.equal(lamps.maps, 85);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
