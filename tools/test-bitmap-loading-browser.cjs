"use strict";

// Avec Playwright et Chromium, servir le dépôt localement puis lancer
// node tools/test-bitmap-loading-browser.cjs http://127.0.0.1:8765/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function measure(page) {
  // Une couche terminée peut déclencher le chargement de la suivante.
  await page.waitForFunction(async () => {
    const tick = () => new Promise(requestAnimationFrame);
    const { requested } = KageGame.debug.assetLoadMetrics();
    await tick();
    await tick();
    const metrics = KageGame.debug.assetLoadMetrics();
    return !metrics.inFlight && metrics.requested === requested;
  });
  return page.evaluate(() => {
    const entries = performance.getEntriesByType("resource");
    const png = entries.filter(e => new URL(e.name).pathname.endsWith(".png"));
    const registry = entries.filter(e => e.name.includes("/modular/registry.json"));
    const total = list => list.reduce((sum, entry) => sum + entry.transferSize, 0);
    return {
      ...KageGame.debug.assetLoadMetrics(),
      transferredBytes: total(entries),
      registryPaths: registry.map(e => new URL(e.name).pathname.split("/").pop()),
      registryBytes: total(registry),
      png: png.length,
      pngBytes: total(png),
      fpsSheets: png.filter(e => e.name.includes("/directions/")).length,
    };
  });
}

async function run() {
  const url = process.argv[2] || "http://127.0.0.1:8765/";
  const executablePath = process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("requestfailed", r => errors.push(r.url()));
    page.on("response", r => { if (!r.ok() && r.status() >= 400) errors.push(r.url()); });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForFunction(() => KageGame.debug.assetStatus().roster.ready);
    const title = await measure(page);
    assert.deepEqual(title.registryPaths, ["registry.json.gz"]);
    assert.ok(title.registryBytes > 0 && title.registryBytes < 2 * 1024 * 1024);
    assert.equal(title.requested, 0);
    assert.equal(title.fpsSheets, 0);
    await page.evaluate(() => {
      KageGame.debug.assetStatus();
      KageGame.debug.worldSnapshot();
    });
    assert.equal((await measure(page)).requested, 0);

    await page.evaluate(() => KageGame.start());
    await page.waitForFunction(() => KageGame.debug.assetStatus().akio);
    const side = await measure(page);
    assert.ok(side.requested > 0 && side.sideAnimationSets > 0);
    assert.equal(side.fpsSheets, 0);
    await page.evaluate(() => KageGame.debug.setMode("fps"));
    await page.waitForFunction(() => KageGame.debug.assetLoadMetrics().fpsAnimationSets > 0);
    const fps = await measure(page);
    assert.ok(fps.fpsSheets > 0 && fps.fpsSheets < 4200);
    assert.equal(fps.failed, 0);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ title, side, fps }, null, 2));
    await page.close();

    // Nouvelle session isolée pour séparer les pannes simulées des mesures.
    const offline = await browser.newPage();
    offline.on("pageerror", e => errors.push(e.message));
    let transient = 0;
    let permanent = 0;
    await offline.route("**/modular/registry.json.gz*", route => route.fulfill({
      contentType: "application/gzip",
      body: Buffer.from([0x1f, 0x8b, 0x08]),
    }));
    await offline.route("**/kai-forest/layers/sky.png*", route => {
      transient += 1;
      return transient === 1 ? route.fulfill({ status: 503 }) : route.continue();
    });
    await offline.route("**/kai-forest/platforms/forest-earth-center.png*", route => {
      permanent += 1;
      return route.fulfill({ status: 503 });
    });
    await offline.goto(url);
    await offline.waitForFunction(() => KageGame.debug.assetStatus().roster.ready);
    await offline.evaluate(() => KageGame.start());
    await offline.waitForFunction(() => KageGame.debug.assetLoadMetrics().failed > 0);
    await offline.waitForFunction(() => KageGame.debug.assetStatus().parallaxBackgrounds[5].sky);
    const degraded = await measure(offline);
    assert.deepEqual(degraded.registryPaths, ["registry.json.gz", "registry.json"]);
    assert.equal(transient, 2);
    assert.equal(permanent, 3);
    assert.equal(degraded.retries, 3);
    assert.equal(degraded.failed, 1);
    assert.deepEqual(errors, []);
    console.log("OK — ciel récupéré après une erreur HTTP 503, sol abandonné après trois essais.");
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
