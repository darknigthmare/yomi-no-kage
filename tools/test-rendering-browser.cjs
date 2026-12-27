"use strict";

// Ciel, lumière, flaques, streaming et repli, sur un vrai contexte WebGL2.
// node tools/test-rendering-browser.cjs http://127.0.0.1:8765/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const url = process.argv[2] || "http://127.0.0.1:8765/";

async function open(browser, quality) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (["error", "warning"].includes(m.type()) && !m.text().includes("GL Driver Message")) errors.push(m.text());
  });
  await page.addInitScript(value => {
    localStorage.setItem("yomi-no-kage-ui-settings-v1", JSON.stringify({ quality: value }));
    // Garder les contextes WebGL du moteur pour simuler leur perte.
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      const context = getContext.call(this, type, ...args);
      if (type === "webgl2" && context) (window.testGl ||= new Set()).add(context);
      return context;
    };
  }, quality);
  await page.goto(url);
  await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
  await page.evaluate(() => {
    window.visit = async (id, position) => {
      const area = KageLevels.areas[id];
      area.spawns.test = { x: position };
      KageGame.debug.setSideArea(id, "test");
      delete area.spawns.test;
      KageGame.debug.clearSide();
      const end = performance.now() + 20000;
      let still = 0;
      while (still < 6 && performance.now() < end) {
        await new Promise(requestAnimationFrame);
        still = KageGame.debug.assetLoadMetrics().inFlight ? 0 : still + 1;
      }
    };
    window.shot = async () => {
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const c = document.createElement("canvas");
      c.width = 320; c.height = 180;
      const context = c.getContext("2d");
      context.drawImage(document.getElementById("game-canvas"), 0, 0, 320, 180);
      return context.getImageData(0, 0, 320, 180).data;
    };
    window.mean = (data, [x0, y0, w, h]) => {
      const sum = [0, 0, 0];
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
        for (let c = 0; c < 3; c++) sum[c] += data[(y * 320 + x) * 4 + c] / (w * h);
      }
      return sum;
    };
    window.setQuality = value => {
      const select = document.getElementById("settings-quality");
      select.value = value;
      select.dispatchEvent(new Event("change"));
    };
  });
  await page.evaluate(() => KageGame.start());
  return { page, errors };
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
  try {
    const { page, errors } = await open(browser, "high");
    const result = await page.evaluate(async () => {
      const { debug } = KageGame;
      const out = {};
      const drift = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);
      const same = (a, b) => drift(a, b) === 0;
      const reduced = document.getElementById("settings-reduced-motion");
      const motion = value => {
        reduced.checked = value;
        reduced.dispatchEvent(new Event("change"));
      };
      const fire = KageLevels.areas["fields-burning-granary"].props.find(p => p.file === "burning-crop-pile");
      await visit("fields-burning-granary", fire.x + fire.width + 90);
      KageGame.pause();
      motion(true);
      const camera = debug.worldSnapshot().bounds.cameraX;
      const fx = Math.round((fire.x + fire.width / 2 - camera) / 2);
      const near = [Math.max(0, fx - 45), 152, 90, 4], far = [Math.min(270, fx + 150), 152, 40, 4];
      const lit = await shot();
      out.status = debug.renderStatus();
      out.still = drift(lit, await shot());
      setQuality("low");
      out.low = debug.renderStatus().tier;
      const flat = await shot();
      const gain = zone => mean(lit, zone).map((v, i) => v / mean(flat, zone)[i]);
      out.near = gain(near);
      out.far = gain(far);
      out.skyChanged = !same(lit.slice(0, 320 * 40 * 4), flat.slice(0, 320 * 40 * 4));

      setQuality("medium");
      out.medium = debug.renderStatus().tier;
      out.mediumChanged = !same(flat, await shot());
      motion(false);

      // La zone suivante se charge avant le passage de la porte.
      setQuality("high");
      const from = KageLevels.areas["forest-root-sanctuary"];
      const door = from.portals.find(p => p.destination?.areaId === "shigure-bamboo-grove");
      KageGame.pause();
      await visit("forest-root-sanctuary", door.x - 250);
      out.streamed = debug.assetStatus().parallaxBackgrounds[1];

      // Braises instanciées, moins nombreux au palier moyen.
      await visit("fields-burning-granary", 900);
      await shot();
      out.high = debug.renderStatus().particles;
      setQuality("medium");
      await shot();
      out.reduced = debug.renderStatus().particles;
      setQuality("high");

      // Perte du pilote en pleine partie : une image, sans erreur.
      for (const gl of window.testGl) gl.getExtension("WEBGL_lose_context").loseContext();
      await new Promise(resolve => setTimeout(resolve, 100));
      out.lost = debug.renderStatus().accelerated;
      out.afterLoss = mean(await shot(), [0, 0, 320, 180]).reduce((a, b) => a + b);
      return out;
    });
    assert.deepEqual(result.status, { quality: "high", tier: "high", accelerated: true, interiorLight: false, postfx: true, particles: 0 });
    assert.ok(result.high > result.reduced && result.reduced > 0, `particules instanciées : ${result.high} puis ${result.reduced}`);
    assert.ok(result.still <= 2, result.still + " — image fixe en pause et en mouvement réduit");
    assert.equal(result.low, "low");
    assert.equal(result.medium, "medium");
    assert.ok(result.skyChanged && result.mediumChanged);
    assert.ok(result.near[0] > result.far[0] * 1.15, `brasier : ${result.near} / ${result.far}`);
    assert.ok(result.near[0] > result.near[2] * 1.1, "lumière du feu orangée");
    assert.ok(result.far.every(v => v > 0.75 && v < 1.35), `lisibilité loin des sources : ${result.far}`);
    assert.ok(Object.values(result.streamed).every(Boolean), `zone suivante préchargée : ${JSON.stringify(result.streamed)}`);
    assert.equal(result.lost, false);
    assert.ok(result.afterLoss > 20, "repli Canvas après perte du contexte");
    assert.deepEqual(errors, []);
    await page.close();
    console.log("OK — ciel, lumière du brasier, paliers, image fixe, préchargement et perte du contexte WebGL.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
