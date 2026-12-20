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
    assert.equal(await page.innerText("#trial-count"), "0/40 · 0 %");
    await page.click("#trial-next");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.campaignId), entries[0].id);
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
    async function capture(entry) {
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
      return id;
    }
    for (const [index, entry] of entries.entries()) {
      await rows.nth(index).click();
      const id = await capture(entry);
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
    await page.click("#duel-hall > summary");
    await page.click("#procession-hall > summary");
    const rush = await page.evaluate(() => KageGame.campaignSnapshot().duels.rush);
    assert.equal(rush.entries.length, 6);
    const start = page.locator("#procession-start");
    for (const [width, height] of [[390, 844], [568, 320], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      await start.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => {
        const imgs = [...document.querySelectorAll("#procession-faces img")];
        return imgs.length === 6 && imgs.every(img => img.naturalWidth === 576);
      });
      const hall = page.locator("#procession-hall");
      assert.ok(await hall.evaluate(n => n.scrollWidth <= n.clientWidth + 1));
      await page.screenshot({ path: path.join(dir, "procession-" + width + ".png") });
    }
    await start.click();
    for (const [i, boss] of rush.entries.entries()) {
      await capture(boss);
      await page.evaluate(round => {
        const { debug, getState } = KageGame;
        if (getState().bossRushRound !== round) throw Error("Mauvaise salle " + round);
        const p = getState().playerFps;
        debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.45, hp: 1 });
        KageGame.attack();
        for (let n = 0; n < 20 && getState().bossRushRound === round; n++) debug.step(0.1);
      }, i + 1);
    }
    await page.waitForSelector("#campaign-screen.active", { timeout: 4500 });
    assert.equal(await page.innerText("#procession-count"), "6/6 · 100 %");
    assert.match(await page.innerText("#procession-result"), /Record/);
    assert.equal(await page.evaluate(() => document.activeElement.id), "procession-start");
    assert.deepEqual(await hero(), before);
    assert.equal(await page.innerText("[data-total]"), "0 %");
    await page.click("#procession-hall > summary");
    await page.click("#oath-hall > summary");
    const oaths = await page.evaluate(() => KageGame.campaignSnapshot().duels.oaths);
    const challenges = page.locator("#oath-list button");
    assert.equal(oaths.length, 6);
    assert.equal(await page.innerText("#oath-count"), "0/6 · 0 %");
    assert.deepEqual(await challenges.locator(".oath-goal").allTextContents(), oaths.map(d => d.goal));
    for (const [width, height] of [[390, 844], [568, 320], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      await challenges.first().scrollIntoViewIfNeeded();
      const percentages = page.locator("#campaign-completion strong");
      assert.equal(await percentages.count(), 2);
      assert.ok(await percentages.evaluateAll(nodes => nodes.every(n => {
        const range = document.createRange();
        range.selectNodeContents(n);
        return range.getClientRects().length === 1 && n.parentElement.scrollWidth <= n.parentElement.clientWidth + 1;
      })), "Pourcentage sur une seule ligne à " + width + " px");
      assert.equal(await challenges.evaluateAll(nodes => nodes.filter(n =>
        n.scrollWidth > n.clientWidth + 1 || n.clientHeight < 44).length), 0, String(width));
      await page.waitForFunction(() => document.querySelector("#oath-list img").naturalWidth === 576);
      await page.screenshot({ path: path.join(dir, "serments-" + width + ".png") });
    }
    for (const [i, entry] of oaths.entries()) {
      await challenges.nth(i).click();
      await capture(entry);
      assert.equal(await page.textContent("#view-mode-label"), "SERMENTS DE MINUIT");
      assert.ok((await page.innerText("#hud-objective")).includes(entry.goal));
      await page.evaluate(() => {
        const { debug, getState } = KageGame;
        const p = getState().playerFps;
        debug.setFpsEnemy(0, { x: p.x, y: p.y - 0.45, hp: 1 });
        KageGame.attack();
        for (let n = 0; n < 20 && getState().mode === "fps"; n++) debug.step(0.1);
      });
      await page.waitForSelector("#campaign-screen.active");
      assert.equal(await page.evaluate(() => document.activeElement.dataset.campaignId), entry.id);
      assert.match(await page.innerText("#oath-result"), i === 1 || i === 4 ? /Serment tenu/ : /Serment rompu/);
      assert.deepEqual(await hero(), before);
    }
    assert.equal(await page.innerText("#oath-count"), "2/6 · 33 %");
    assert.equal(await page.innerText("#trial-count"), "21/40 · 52 %");
    assert.equal(await page.innerText("[data-total]"), "0 %");
    await page.reload();
    await page.evaluate(async () => { await KageGame.continue(); KageGame.openCampaign(); });
    assert.equal(await page.innerText("#duel-count"), "13/13 · 100 %");
    assert.equal(await page.innerText("#procession-count"), "6/6 · 100 %");
    assert.equal(await page.innerText("#oath-count"), "2/6 · 33 %");
    assert.deepEqual(errors, []);
    console.log("13 duels, procession, 6 serments, records et 3 formats validés dans Chromium", browser.version(), dir);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
