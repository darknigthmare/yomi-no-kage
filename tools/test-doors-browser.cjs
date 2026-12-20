"use strict";
// node tools/test-doors-browser.cjs http://127.0.0.1:8765/
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function test() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.probe = { get game() { return game; }, ctx, currentSidePortals, requestBitmap, worldPropImageByFile,
          drawSideEntranceWorld, drawSideEntrancePrompt, sidePortalBlocksMovement };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    const measure = async compact => {
      if (!compact) {
        await KageGame.start();
        KageGame.pause();
      }
      const { game, ctx, currentSidePortals, requestBitmap, worldPropImageByFile,
        drawSideEntranceWorld, drawSideEntrancePrompt, sidePortalBlocksMovement } = window.probe;
      const { debug } = KageGame;
      const canvas = document.createElement("canvas");
      const sample = canvas.getContext("2d", { willReadFrequently: true });
      const { drawImage, fillRect } = ctx;
      const stats = { doors: 0, rescues: 0, locks: 0, arrows: 0 };
      const route = KageLevels.campaignRuntime.linearRoute;
      const images = route.flatMap(id => KageLevels.areas[id].portals
        .filter(p => !p.rescue && !p.hideWorldPortal && p.visual)
        .map(p => worldPropImageByFile(p.visual)));
      await Promise.all(Array.from(new Set(images), image => requestBitmap(image).decode()));
      for (const id of route) {
        debug.setSideArea(id);
        for (const p of currentSidePortals().filter(p => !p.hideWorldPortal)) {
          const check = (ok, reason) => { if (!ok) throw Error(p.id + " " + reason); };
          debug.warpToPortal(p.id);
          game.side.cameraX = p.x - 320;
          const image = p.rescue ? null : worldPropImageByFile(p.visual);
          let sprite, bar, arrow, beam, panel;
          ctx.drawImage = function (src, ...args) {
            if ((src.kageScenerySource || src) === image && Math.abs(args[4] + args[6] / 2 - p.x) <= 0.5) sprite = args;
            return drawImage.call(this, src, ...args);
          };
          ctx.fillRect = function (x, y, w, h) {
            if (Math.abs(x + w / 2 - p.x) <= 0.5) {
              if (w === 23 && h === 15) arrow = y + h;
              if (w >= 36 && h === 7 && (this.fillStyle === "#28191a" || this.fillStyle === "#111927")) {
                bar = { x, y, w };
              }
            }
            if (p.rescue && w === 66 && h === 4) beam = y + h;
            if (w === 230 && h === 37) {
              if (compact) check(x === 205 && y >= 100, "invite derrière le HUD mobile");
              panel = y + h;
            }
            return fillRect.call(this, x, y, w, h);
          };
          drawSideEntranceWorld();
          drawSideEntrancePrompt(game.side.cameraX);
          ctx.drawImage = drawImage;
          ctx.fillRect = fillRect;
          check(panel, "invite absente");
          if (p.rescue) {
            const clear = compact ? panel - 37 > p.floorY : panel < p.floorY + beam - 18;
            check(-beam >= 68 && clear, "poutre trop basse ou invite superposée");
            stats.rescues++;
            continue;
          }
          check(sprite, "sprite manquant ou décentré");
          const [sx, sy, sw, sh, dx, dy, w, h] = sprite;
          check(dy + h === 300 && h >= 80 && Math.abs(h - w * sh / sw) <= 0.5, "sol ou proportions");
          if (p.id.startsWith("campaign-route-")) {
            check(arrow < dy && arrow - 15 > panel, "chevrons masqués");
            const decks = KageLevels.areas[id].platforms.filter(d => d.visual !== false);
            check(!decks.some(d => p.x >= d.x && p.x <= d.x + d.w
              && d.y >= arrow - 15 && d.y < arrow), "chevrons derrière une plateforme");
            stats.arrows++;
          }
          check(Boolean(bar) === sidePortalBlocksMovement(p), "verrou incohérent");
          if (bar) {
            // Les extrémités de la barre doivent se fixer à deux pixels opaques.
            canvas.width = w;
            canvas.height = h;
            sample.drawImage(image, sx, sy, sw, sh, 0, 0, w, h);
            for (const x of [bar.x, bar.x + bar.w - 1]) {
              const pixel = sample.getImageData(x - dx, bar.y + 3 - dy, 1, 1).data;
              check(pixel[3] >= 128, "verrou détaché à x=" + x);
            }
            stats.locks++;
          }
          stats.doors++;
        }
      }
      return stats;
    };
    const result = await page.evaluate(measure, false);
    await page.setViewportSize({ width: 640, height: 360 });
    assert.deepEqual(await page.evaluate(measure, true), result);
    assert.deepEqual(errors, []);
    assert.equal(result.doors, 67);
    assert.equal(result.rescues, 5);
    assert.equal(result.arrows, 54);
    console.log(result);
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
