"use strict";

// Exercer le vrai Canvas devant l'autel du sanctuaire, puis au ras d'un mur.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function sampleDepth() {
  const { debug } = KageGame;
  await KageGame.start();
  debug.setSideArea("kurokawa-main-street");
  debug.warpToPortal("contaminated-torii");
  KageGame.interact();
  for (let i = 0; i < 4; i++) debug.step(0.225);
  KageGame.pause();
  debug.clearFps();
  const { altar } = debug.fpsMissionSnapshot();
  const ctx = document.querySelector("#game-canvas").getContext("2d");
  const draw = ctx.drawImage, rect = ctx.rect;
  const row = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  row.canvas.height = 1;
  let order, right;
  ctx.rect = function (x, y, w, h) {
    if (y === -2 && h === 364) right = x + w;
    return rect.call(this, x, y, w, h);
  };
  ctx.drawImage = function (image, ...args) {
    const actor = image.src?.includes("/fps/characters/");
    if (actor || image.src?.includes("/autel-purification.png")) {
      const [sx, sy, sw, sh, , top, width, height] = args;
      row.canvas.width = sw;
      row.drawImage(image, sx, sy + sh - 1, sw, 1, 0, 0, sw, 1);
      const pixels = row.getImageData(0, 0, sw, 1).data;
      const grounded = pixels.some((channel, i) => i % 4 === 3 && channel >= 18);
      order.push({ actor, foot: top + height, grounded, width, height, right });
    }
    return draw.call(this, image, ...args);
  };
  async function sample(player, x, y, count) {
    debug.setFpsPlayer(player);
    debug.setFpsEnemy(0, { x, y, hp: 3, dead: false, dying: false });
    const end = performance.now() + 10000;
    do {
      order = [];
      await new Promise(requestAnimationFrame);
      if (performance.now() > end) throw Error("Chargement de la pose FPS");
    } while (!order.some(o => o.actor) || order.length < count);
    return order;
  }
  const player = { x: altar.x - 2.1, y: altar.y, angle: 0 };
  const behind = await sample(player, altar.x + 0.6, altar.y, 2);
  // Plus éloigné en distance radiale mais devant l'autel en profondeur.
  const front = await sample(player, altar.x - 0.02, altar.y + 0.38, 2);
  const wall = await sample({ x: 1.5, y: 1.51, angle: 0 }, 3.5, 1.76, 1);
  return { behind, front, wall };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(process.argv[2] || "http://127.0.0.1:8769/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    const { behind, front, wall } = await page.evaluate(sampleDepth);
    assert.deepEqual(errors, []);
    assert.deepEqual(behind.map(o => o.actor), [true, false]);
    assert.deepEqual(front.map(o => o.actor), [false, true]);
    assert.deepEqual(behind.map(o => o.foot), [247, 266]);
    assert.deepEqual(front.map(o => o.foot), [266, 267]);
    assert.ok([...behind, ...front, ...wall].every(o => o.grounded), "Rangée opaque au sol");
    const actor = wall.find(o => o.actor);
    assert.ok(Math.abs(actor.width - actor.height * 96 / 128) < 1);
    // Au droit de l'ennemi, le mur y=2 commence à 0,49 case de l'axe.
    const edge = 320 + 320 / Math.tan(Math.PI / 6) * 0.49 / 2;
    assert.ok(Math.abs(actor.right - edge) <= 1, "Découpe des colonnes au mur");
    console.log("FPS — ordre de profondeur, pieds, proportions et découpe murale vérifiés.");
  } finally {
    await browser.close();
  }
})();
