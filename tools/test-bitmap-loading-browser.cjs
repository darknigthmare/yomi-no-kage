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

// Une demande d'image et le premier dessin ont lieu dans la même tâche :
// même sur localhost la nouvelle planche ne peut pas être prête à ce moment.
async function checkAnimationContinuity(browser, url) {
  const page = await browser.newPage();
  await page.route("**/game.js*", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace("window.KageGame = {", `
      window.probe = { get game() { return game; }, ctx, draw, drawZombie2d, drawFps, currentMission, updateHud };
      window.KageGame = {`);
    await route.fulfill({ response, body });
  });
  await page.goto(url);
  await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
  const result = await page.evaluate(async () => {
    await KageGame.start();
    KageGame.pause();
    const { debug } = KageGame;
    const { game, ctx, draw, drawZombie2d, drawFps, currentMission, updateHud } = window.probe;
    async function settle() {
      let ready = 0;
      const deadline = performance.now() + 30000;
      while (ready < 3) {
        if (performance.now() > deadline) throw Error("Chargement des poses bloqué");
        draw();
        await new Promise(requestAnimationFrame);
        ready = debug.assetLoadMetrics().inFlight ? 0 : ready + 1;
      }
    }
    function sheets(render) {
      const paths = [];
      const drawImage = ctx.drawImage;
      ctx.drawImage = function (image, ...args) {
        if (image.src) paths.push(new URL(image.src).pathname);
        return drawImage.call(this, image, ...args);
      };
      try { render(); } finally { ctx.drawImage = drawImage; }
      return paths.join("\n");
    }
    await settle();
    updateHud();
    const observer = new MutationObserver(() => {});
    observer.observe(document.querySelector("#hud"), { childList: true, attributes: true, subtree: true });
    for (let i = 0; i < 60; i++) updateHud();
    const writes = observer.takeRecords().length;
    observer.disconnect();
    game.health = 71.2;
    game.ammoByType[KageGame.getState().ammoType] = game.ammo = 3;
    updateHud();
    const hud = ["hud-health-text", "hud-ammo"].map(id => document.getElementById(id).textContent);

    game.side.player.vx = 90;
    const firstMove = sheets(draw);
    const enemy = game.side.enemies[0];
    enemy.attack = 0.33;
    const firstStrike = sheets(() => drawZombie2d(enemy));
    await settle();
    const side = sheets(draw);
    KageGame.pause();
    debug.setMode("fps");
    KageGame.pause();
    game.transition = 0;
    debug.clearFps();
    debug.setFpsPlayer({ x: 10.45, y: 11.5, angle: 0.19 });
    debug.setFpsEnemy(0, { dead: false, dying: false, hp: 3, x: 11.94, y: 11.41 });
    const foe = currentMission().enemies[0];
    foe.ai.moveVelocity = 0;
    foe.attack = 0;
    await settle();
    const before = foe.viewDirection;
    game.attackTimer = 0.17;
    game.attackDuration = 0.36;
    foe.ai.heading += Math.PI / 2;
    const firstTurn = sheets(drawFps);
    await settle();
    return { writes, hud, firstMove, firstStrike, side, before, firstTurn, fps: sheets(drawFps), after: foe.viewDirection };
  });
  assert.equal(result.writes, 0, "Le HUD stable doit rester intact");
  assert.deepEqual(result.hud, ["72", "3"]);
  assert.match(result.firstMove, /player\/akio\/sheets\/idle\.png/);
  assert.match(result.firstStrike, /characters\/.*\/sheets\/idle\.png/);
  assert.match(result.side, /player\/akio\/sheets\/move\.png/);
  assert.match(result.side, /characters\/regular\/.*\/sheets\/attack\.png/);
  assert.match(result.firstTurn, /akio\/body\/sheets\/idle\.png/);
  assert.match(result.firstTurn, /akio\/weapons\/.*\/weapon\.png/);
  assert.ok(result.firstTurn.includes(`/directions/${result.before}/sheets/idle.png`));
  assert.notEqual(result.before, result.after);
  assert.ok(result.fps.includes(`/directions/${result.after}/sheets/idle.png`));
  assert.match(result.fps, /akio\/body\/sheets\/attack\.png/);
  await page.close();
  console.log("OK — continuité des poses 2D et FPS avant décodage, HUD stable sur 60 images.");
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

    // Sans chronique, « Continuer » ouvre les ordres avant la première zone.
    await page.evaluate(() => KageGame.continue());
    assert.equal(await page.evaluate(() => KageGame.getState().status), "briefing");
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
    await offline.close();
    await checkAnimationContinuity(browser, url);
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
