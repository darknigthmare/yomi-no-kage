"use strict";

// Duels déclenchés dans le refuge avec les vrais boutons et le moteur Canvas.
// Une prise de vue fixe par adversaire vérifie le dessin affiché par le moteur.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const baseUrl = process.argv[2] || "http://127.0.0.1:8765/";

async function main() {
  const tmp = path.join(__dirname, "..", "tmp");
  fs.mkdirSync(tmp, { recursive: true });
  const dir = fs.mkdtempSync(path.join(tmp, "duels-"));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const errors = [];
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    page.on("pageerror", e => errors.push(e.message));
    page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.goto(baseUrl);
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    const entries = await page.evaluate(async () => {
      await KageGame.start();
      KageGame.openCampaign();
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      window.duelSprites = new Set();
      window.duelPanels = new WeakSet();
      window.duelWalls = 0;
      CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
        if (image.src?.includes("/fps-wall-texture-atlas.png")) window.duelPanels.add(this.canvas);
        if (this.canvas.id === "game-canvas" && window.duelPanels.has(image) && args[2] === 1) {
          window.duelWalls++;
        }
        if (this.canvas.id === "game-canvas" && image.src?.includes("/fps/characters/")) {
          window.duelSprites.add(image.src);
        }
        return draw.call(this, image, ...args);
      };
      return KageGame.campaignSnapshot().duels.entries;
    });
    assert.equal(entries.length, 13);
    const hero = () => page.evaluate(() => {
      const { player2d, score, ammo, health, kills, sideAreaId } = KageGame.getState();
      return { player2d, score, ammo, health, kills, sideAreaId };
    });
    const before = await hero();
    await page.click("#duel-hall > summary");
    assert.equal(await page.innerText("#duel-count"), "0/13 · 0 %");
    const rows = page.locator("#duel-list button");
    for (const [width, height] of [[390, 844], [568, 320], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      await rows.first().scrollIntoViewIfNeeded();
      assert.equal(await rows.evaluateAll(nodes => nodes.filter(n =>
        n.scrollWidth > n.clientWidth + 1 || n.clientHeight < 44).length), 0, String(width));
      await page.waitForFunction(() => document.querySelector(".duel-portrait img").naturalWidth === 576);
      await page.screenshot({ path: path.join(dir, "refuge-" + width + ".png") });
    }
    for (const [index, entry] of entries.entries()) {
      await rows.nth(index).click();
      const id = await page.evaluate(() => {
        const { debug } = KageGame;
        for (let i = 0; i < 5; i++) debug.step(0.2);
        KageGame.pause();
        const foe = debug.combatSnapshot().fpsEnemies[0];
        const player = KageGame.getState().playerFps;
        debug.setFpsPlayer({ x: foe.x, y: foe.y + 2.8, angle: player.angle + 0.19 });
        return foe.rosterId;
      });
      assert.equal(id, entry.id);
      await page.waitForFunction(id => [...window.duelSprites].some(src =>
        src.includes("/" + id + "/directions/front/")), id, { timeout: 9000 });
      await page.waitForFunction(() => {
        const { inFlight, failed } = KageGame.debug.assetLoadMetrics();
        return !inFlight && !failed;
      });
      const frame = await page.evaluate(async () => {
        // Capturer une trame complète avec ses 320 colonnes texturées.
        await new Promise(requestAnimationFrame);
        window.duelWalls = 0;
        await new Promise(requestAnimationFrame);
        if (window.duelWalls !== 320) throw Error("Décor de l’arène incomplet");
        return document.querySelector("#game-canvas").toDataURL();
      });
      fs.writeFileSync(path.join(dir, id + ".png"), Buffer.from(frame.split(",")[1], "base64"));
      await page.evaluate(() => KageGame.pause());
      if (index === 0) {
        await page.keyboard.press("e");
        await page.waitForSelector("#campaign-screen.active");
        assert.match(await page.innerText("#duel-result"), /interrompu/);
        assert.equal(await page.innerText("#duel-count"), "0/13 · 0 %");
        await rows.first().click();
      }
      await page.evaluate(() => {
        const { debug } = KageGame;
        for (let n = 0; n < 5; n++) debug.step(0.2);
        const p = KageGame.getState().playerFps;
        debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.45, hp: 1 });
        KageGame.attack();
        for (let n = 0; n < 20; n++) debug.step(0.1);
      });
      await page.waitForSelector("#campaign-screen.active", { timeout: 4500 });
      assert.match(await page.innerText("#duel-result"), /Record/);
      assert.equal(await page.evaluate(() => document.activeElement.dataset.campaignId), id);
      assert.deepEqual(await hero(), before);
    }
    assert.equal(await page.innerText("#duel-count"), "13/13 · 100 %");
    assert.equal(await page.innerText("[data-total]"), "0 %");
    await page.reload();
    await page.evaluate(async () => { await KageGame.continue(); KageGame.openCampaign(); });
    assert.equal(await page.innerText("#duel-count"), "13/13 · 100 %");
    assert.deepEqual(errors, []);
    console.log("13 duels et records, 3 formats validés dans Chromium", browser.version(), dir);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
