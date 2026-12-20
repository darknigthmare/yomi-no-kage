"use strict";

// Isoler le rendu de chaque plateforme. Un arrière-plan opaque masquerait
// aussi bien un tablier manquant qu'un trou sous les pieds du personnage.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function checkPlatforms() {
  await KageGame.start();
  KageGame.pause();
  const { ctx, drawPlatform, setCamera, platformTiles, requestBitmap } = window.platformTest;
  const scale = ctx.getTransform().a;
  const original = ctx.drawImage;
  const issues = [];
  let count = 0;
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    KageGame.debug.setSideArea(id, "campaignWest");
    const area = KageLevels.areas[id];
    const tiles = platformTiles[area.environmentIndex];
    await Promise.all(Object.values(tiles).map(image => requestBitmap(image).decode()));
    for (const p of area.platforms) {
      const left = p.x + (p.visualOffsetX || 0);
      const width = p.visualWidth || p.w;
      let drawn = false;
      setCamera(left);
      ctx.save();
      ctx.fillStyle = "#00fd13";
      ctx.fillRect(0, 0, width, 360);
      ctx.translate(-left, 0);
      ctx.drawImage = function (image, ...args) {
        const [, , sw, sh, , , w, h] = args;
        if (Math.abs(w * sh / (sw * h) - 1) > 0.1) issues.push(p.id + " image déformée");
        drawn = true;
        return original.call(this, image, ...args);
      };
      drawPlatform(p);
      ctx.drawImage = original;
      ctx.restore();
      if (!drawn) throw Error(p.id + " tuile absente");
      const row = (x, y, w) => ctx.getImageData((x - left) * scale, y * scale, w * scale, 1).data;
      // Sur le Canvas opaque, distinguer la couleur témoin des pixels noirs.
      const solid = (data, i) => data[i] !== 0 || data[i + 1] !== 253 || data[i + 2] !== 19;
      const deck = row(p.x, p.y, p.w);
      for (let i = 0; i < deck.length; i += 4) {
        if (!solid(deck, i)) throw Error(p.id + " trou à x=" + (p.x + i / (4 * scale)));
      }
      if (!p.ownerPropId && !area.rescueRoute?.includes(p.id)) {
        const floors = [...area.platforms, ...area.groundSegments];
        // Vérifier chaque pilotis séparément. Un seul appui au sol ne
        // garantit pas le raccord des autres au premier étage inférieur.
        if (p.accessTo && p.tile === "step") {
          const ground = area.groundSegments.find(f => f.x <= left && left + width <= f.x + f.w);
          if (!ground || p.y + p.visualHeight !== ground.y ||
              !row(left, ground.y - 1, width).some((_, i, base) => i % 4 === 0 && solid(base, i))) {
            issues.push(p.id + " marche flottante");
          }
        } else {
          const spans = Math.max(1, Math.ceil((p.w - 32) / 96));
          const posts = p.supportXs || Array.from({ length: spans + 1 },
            (_, i) => p.x + 16 + Math.round((p.w - 32) * i / spans));
          for (const x of posts) {
            const y = Math.min(...floors.filter(f => f.y > p.y && f.x <= x && x < f.x + f.w).map(f => f.y));
            if (x < p.x || x >= p.x + p.w || !Number.isFinite(y) || !solid(row(x, y - 1, 1), 0)) {
              issues.push(p.id + " pilotis sans appui à x=" + x);
            }
          }
        }
      }
      count++;
    }
  }
  if (issues.length) throw Error(issues.join("\n"));
  return count;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    // Exposer le dessinateur uniquement dans cette page de test.
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =",
        "window.platformTest = {ctx, drawPlatform, setCamera(x){game.side.cameraX=x}," +
        "platformTiles:bitmapAssets.platformTiles, requestBitmap}; window.KageGame =");
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8769/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    const count = await page.evaluate(checkPlatforms);
    assert.equal(count, 264);
    assert.deepEqual(errors, []);
    console.log(count + " plateformes — largeur, proportions et appuis autonomes vérifiés.");
  } finally {
    await browser.close();
  }
})();
