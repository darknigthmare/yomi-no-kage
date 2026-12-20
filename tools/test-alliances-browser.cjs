"use strict";

// Le test de parcours assure le combat réel. Ici on vérifie les deux
// dessins simultanés, les jauges, le retour au refuge et le rechargement.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

(async () => {
  const tmp = path.join(__dirname, "..", "tmp");
  fs.mkdirSync(tmp, { recursive: true });
  const dir = fs.mkdtempSync(path.join(tmp, "alliances-"));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const errors = [];
    const page = await browser.newPage();
    page.on("pageerror", e => errors.push(e.message));
    page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    const pairs = await page.evaluate(async () => {
      await KageGame.start();
      KageGame.openCampaign();
      const ctx = document.querySelector("#game-canvas").getContext("2d");
      const draw = ctx.drawImage.bind(ctx);
      window.actors = new Set();
      window.equipment = new Set();
      // Un ordre de dessin peut ne laisser passer que l'arme derrière un
      // pilier. Comparer les pixels modifiés au même corps sans occlusion.
      window.visibility = new Map();
      ctx.drawImage = (image, ...args) => {
        if (image.src?.includes("/fps/characters/")) actors.add(image.src);
        if (image.src?.includes("/fps/characters/giant/")) window.giantRect = args.slice(-4);
        if (image.src?.includes("/modular/weapons/")) equipment.add(image.src);
        const id = image.src?.match(/\/fps\/characters\/boss\/([^/]+)\/directions\//)?.[1];
        if (visibility.has(id) && visibility.get(id) === null) {
          const { a, d } = ctx.getTransform();
          const [x, y, w, h] = args.slice(-4).map((v, i) => v * (i % 2 ? d : a));
          const pixels = () => new Uint32Array(ctx.getImageData(x, y, w, h).data.buffer);
          const before = pixels();
          draw(image, ...args);
          const after = pixels();
          const ref = new OffscreenCanvas(w, h).getContext("2d");
          ref.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
          ref.drawImage(image, ...args.slice(0, 4), 0, 0, w, h);
          const mask = ref.getImageData(0, 0, w, h).data;
          let opaque = 0, visible = 0;
          for (let i = 0; i < before.length; i++) {
            if (mask[i * 4 + 3] < 128) continue;
            opaque++;
            if (before[i] !== after[i]) visible++;
          }
          visibility.set(id, visible / opaque);
          return;
        }
        draw(image, ...args);
      };
      return KageLevels.alliances;
    });
    const buttons = page.locator("#alliance-list button");
    await page.click("#alliance-hall summary");
    assert.equal(await buttons.count(), 5);
    assert.equal(await page.innerText("#alliance-count"), "0/5 · 0 %");
    for (const [width, height] of [[390, 844], [568, 320], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      await buttons.first().scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector("#alliance-list img").naturalWidth === 576);
      assert.ok(await buttons.evaluateAll(nodes => nodes.every(n =>
        n.scrollWidth <= n.clientWidth + 1 && n.querySelectorAll("img").length === 2)), String(width));
      await page.screenshot({ path: path.join(dir, "refuge-" + width + ".png") });
    }
    for (const [i, pair] of pairs.entries()) {
      await buttons.nth(i).click();
      await page.evaluate(() => {
        for (let n = 0; n < 5; n++) KageGame.debug.step(0.2);
        KageGame.pause();
      });
      const ids = pair.fighters.map(f => f.id);
      await page.waitForFunction(ids => ids.every(id => [...actors].some(src =>
        src.includes("/" + id + "/directions/"))), ids, { timeout: 15000 });
      assert.equal(await page.innerText("#view-mode-label"), "LES CINQ ALLIANCES");
      assert.deepEqual(await page.locator(".boss-bar.paired span").allTextContents(),
        pair.fighters.map(f => f.alias.toUpperCase()));
      const frame = await page.evaluate(async ids => {
        await new Promise(requestAnimationFrame);
        actors.clear();
        window.visibility = new Map(ids.map(id => [id, null]));
        await new Promise(requestAnimationFrame);
        for (const id of ids) {
          if (![...actors].some(src => src.includes("/" + id + "/directions/"))) throw Error("Boss absent " + id);
          if (!(visibility.get(id) >= 0.9)) throw Error("Silhouette masquée " + id + " " + visibility.get(id));
        }
        return document.querySelector("#game-canvas").toDataURL();
      }, ids);
      fs.writeFileSync(path.join(dir, pair.id + ".png"), Buffer.from(frame.split(",")[1], "base64"));
      await page.evaluate(() => KageGame.pause());
      if (i === 0) {
        for (const [width, height] of [[390, 844], [568, 320], [1366, 768]]) {
          await page.setViewportSize({ width, height });
          assert.ok(await page.locator("#boss-bar").evaluate(n => n.scrollWidth <= n.clientWidth + 1));
          await page.screenshot({ path: path.join(dir, "combat-" + width + ".png") });
        }
      }
      for (const slot of [1, 0]) {
        await page.evaluate(slot => {
          const { debug, getState } = KageGame;
          const p = getState().playerFps;
          debug.setFpsEnemy(slot, { x: p.x, y: p.y - 0.45, hp: 1 });
          KageGame.attack();
          for (let n = 0; n < 12 && getState().mode === "fps"; n++) debug.step(0.1);
        }, slot);
        if (slot) {
          assert.equal(await page.evaluate(() => KageGame.getState().fpsRemaining), 1);
          assert.equal(await page.locator("#partner-health").evaluate(n => n.style.width), "0%");
          assert.notEqual(await page.locator("#boss-health").evaluate(n => n.style.width), "0%");
        }
      }
      await page.waitForSelector("#campaign-screen.active");
      assert.match(await page.innerText("#alliance-result"), /Record/);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.campaignId), pair.id);
    }
    assert.equal(await page.innerText("#alliance-count"), "5/5 · 100 %");
    await page.click("#hunt-hall summary");
    const hunts = await page.evaluate(() => KageLevels.hunts);
    const giants = page.locator("#hunt-list button");
    assert.equal(await giants.count(), 10);
    let phaseCount = 0;
    for (const [i, hunt] of hunts.entries()) {
      await giants.nth(i).click();
      const { phases, detachableParts: [gear] } = await page.evaluate(id => {
        const { debug } = KageGame;
        for (let n = 0; n < 5; n++) debug.step(0.2);
        KageGame.pause();
        const foe = debug.combatSnapshot().fpsEnemies[0];
        debug.setFpsPlayer({ x: foe.x, y: foe.y + 2.15, angle: -Math.PI / 2 + 0.19 });
        return KageMassiveBossProfiles[id];
      }, hunt.id);
      for (const [j, phase] of phases.entries()) {
        const hp = Math.round(hunt.hp * (phase.healthRange[0] + phase.healthRange[1]) / 2);
        const current = await page.evaluate(hp => {
          KageGame.debug.setFpsEnemy(0, { hp });
          KageGame.pause();
          KageGame.debug.step(0.05);
          KageGame.pause();
          return KageGame.debug.combatSnapshot().fpsEnemies[0];
        }, hp);
        assert.equal(current.phase, j + 1, hunt.id);
        const attached = gear.attachPhase ? j >= phases.findIndex(p => p.id === gear.attachPhase)
          : !(j && gear.detachTransition);
        assert.equal(current.equipmentAttached, attached);
        await page.waitForFunction(id => [...actors].some(src => src.includes("/" + id + "/directions/"))
          && !KageGame.debug.assetLoadMetrics().inFlight, hunt.id);
        const { image, rect, equipped } = await page.evaluate(async () => {
          await new Promise(requestAnimationFrame);
          equipment.clear();
          window.giantRect = null;
          await new Promise(requestAnimationFrame);
          return {
            image: document.querySelector("#game-canvas").toDataURL(),
            rect: giantRect, equipped: [...equipment],
          };
        });
        const [x, y, w, h] = rect;
        assert.ok(x >= 0 && x + w <= 640 && y >= 0 && y + h <= 360, hunt.id);
        const p = await page.evaluate(() => KageGame.getState().playerFps);
        const depth = (current.x - p.x) * Math.cos(p.angle) + (current.y - p.y) * Math.sin(p.angle);
        assert.ok(Math.abs(y + h - (180 + 180 / depth)) < 1, hunt.id + " pieds");
        assert.equal(equipped.some(src => src.endsWith("/" + gear.weaponId + ".png") ||
          src.includes("/" + gear.weaponId + ".png?")), attached, hunt.id + " " + phase.id);
        fs.writeFileSync(path.join(dir, hunt.id + "-" + current.phase + ".png"), Buffer.from(image.split(",")[1], "base64"));
        phaseCount++;
      }
      await page.evaluate(() => {
        KageGame.pause();
        const p = KageGame.getState().playerFps;
        KageGame.debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.9, hp: 1 });
        KageGame.attack();
        for (let n = 0; n < 18 && KageGame.getState().mode === "fps"; n++) KageGame.debug.step(0.1);
      });
      await page.waitForSelector("#campaign-screen.active");
      assert.match(await page.innerText("#hunt-result"), /Record/);
    }
    assert.equal(phaseCount, 21);
    assert.equal(await page.innerText("#hunt-count"), "10/10 · 100 %");
    assert.equal(await page.innerText("#trial-count"), "15/40 · 37 %");
    assert.equal(await page.innerText("[data-total]"), "0 %");
    await page.reload();
    await page.evaluate(async () => { await KageGame.continue(); KageGame.openCampaign(); });
    assert.equal(await page.innerText("#alliance-count"), "5/5 · 100 %");
    assert.equal(await page.innerText("#oath-count"), "0/6 · 0 %");
    assert.equal(await page.innerText("#hunt-count"), "10/10 · 100 %");
    assert.deepEqual(errors, []);
    console.log("5 alliances, deux jauges, 10 géants, 21 phases, équipements, trois formats et reprise", dir);
  } finally {
    await browser.close();
  }
})();
