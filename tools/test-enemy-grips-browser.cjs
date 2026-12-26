"use strict";

// Servir le dépôt puis lancer node tools/test-enemy-grips-browser.cjs URL.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { ctx, modularRoster, equipRosterEntry, weaponBitmapForEnemy, requestBitmap,
    drawEnemyWeapon, animationSetForRosterEntry, drawZombie2d } = window.enemyProbe;
  const check = (ok, label) => { if (!ok) throw Error(label); };
  const mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const enemies = modularRoster.characters.filter(c => c.category !== "player").map(c => {
    const enemy = { x: 310, y: 250, w: 20, h: 50, facing: -1, seed: 0, hp: 10, ai: {} };
    equipRosterEntry(enemy, c, 0);
    return enemy;
  });
  const weapons = new Set(enemies.map(weaponBitmapForEnemy));
  const probes = enemies.filter(e => ["02-ashigaru-revenant", "new-cyber-shogun-zero",
    "new-modern-metro-colossus", "giant-02-aka-ushi"].includes(e.modularEntry.id));
  const images = [...weapons, ...probes.map(e => animationSetForRosterEntry(e.modularEntry).idle)];
  images.forEach(requestBitmap);
  await Promise.all(images.map(image => image.decode()));

  // Lire le pixel réellement envoyé au pivot du Canvas, marges du PNG
  // comprises, indépendamment de la formule de pose et du miroir.
  let grip, body, poses = 0;
  const tested = new Set();
  ctx.resetTransform();
  const draw = ctx.drawImage.bind(ctx);
  ctx.drawImage = (image, sx, sy, sw, sh, dx, dy, dw, dh) => {
    const matrix = ctx.getTransform();
    if (weapons.has(image)) {
      grip = matrix;
      grip.weaponSize = Math.max(dw, dh);
      if (!tested.has(image) && !image.src.includes("joug-tranchant")) {
        const x = Math.floor(sx - dx * sw / dw);
        const y = Math.floor(sy - dy * sh / dh);
        mask.clearRect(0, 0, 1, 1);
        mask.drawImage(image, x, y, 1, 1, 0, 0, 1, 1);
        check(mask.getImageData(0, 0, 1, 1).data[3] > 100, image.src + " prise transparente");
        tested.add(image);
      }
    } else {
      body = { image, matrix, sx, sy, sw, sh, dx, dy, dw, dh };
    }
    draw(image, sx, sy, sw, sh, dx, dy, dw, dh);
  };
  for (const enemy of enemies) {
    const c = enemy.modularEntry;
    enemy.detachablePartAttached = true;
    for (const view of ["side", ...Object.keys(c.fpsDirections)]) {
      enemy.viewDirection = view;
      const fps = view !== "side";
      const size = { width: fps ? 96 : 128, height: 128 };
      for (const action of ["idle", "move", "attack", "hurt", "death"]) {
        for (let frame = 0; frame < 6; frame++) {
          grip = null;
          drawEnemyWeapon(enemy, action, size, fps, frame);
          const tag = [c.id, view, action, frame].join(" ");
          check(Boolean(grip) === (action !== "death"), tag + " visibilité");
          if (!grip) continue;
          check(Number.isFinite(grip.e + grip.f), tag + " position");
          const scale = c.fpsWeaponRig.lateralRenderScales?.[action]?.[frame];
          if (["left", "right"].includes(view) && scale < 1 && ["boss-09-maitre-noh-utsuro", "boss-11-brigadier-engeki"].includes(c.id)) {
            const original = grip;
            drawEnemyWeapon(enemy, action, { width: 96 * scale, height: 128 * scale, weaponHeight: 128 }, true, frame);
            check(Math.abs(grip.weaponSize - original.weaponSize) < 0.01, tag + " arme raccourcie de profil");
            check(Math.hypot(grip.e - original.e * scale, grip.f - original.f * scale) < 0.01, tag + " main décalée");
          }
          if (c.weaponId === "yumi-daikyu") check(grip.d > 0.95, tag + " arc couché");
          if (["side", "left", "right"].includes(view)) {
            const facing = view === "right" ? 1 : -1;
            if (["tanegashima-teppo", "bajozutsu"].includes(c.weaponId)) {
              check(grip.a * facing > 0, tag + " canon inversé");
            }
            if (["phase-nodachi", "holo-shakujo", "metro-car-door"].includes(c.weaponId)) {
              check(grip.a * facing < 0, tag + " poignée inversée");
            }
          }
          poses++;
        }
      }
    }
  }

  // Contrôler le pied et le poignet dans le même repère que le corps,
  // notamment après le recadrage des géants et le retournement en 2D.
  for (const enemy of probes) {
    for (const facing of [-1, 1]) {
      grip = body = null;
      enemy.facing = facing;
      drawZombie2d(enemy);
      const c = enemy.modularEntry;
      check(body && grip, c.id + " équipement");
      const { image, matrix, sx, sy, sw, sh, dx, dy, dw, dh } = body;
      const frame = Math.floor((sx + sw / 2) * 6 / image.width);
      mask.canvas.width = sw;
      mask.canvas.height = sh;
      mask.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
      const pixels = mask.getImageData(0, 0, sw, sh).data;
      let bottom = sw * sh - 1;
      while (bottom >= 0 && pixels[4 * bottom + 3] < 18) bottom--;
      const feet = matrix.transformPoint({ x: dx, y: dy + (1 + Math.floor(bottom / sw)) * dh / sh });
      check(Math.abs(feet.y - 300) < 1.5, c.id + " pieds " + feet.y);
      if (c.weaponId === "joug-tranchant-aka-ushi") {
        enemy.detachablePartAttached = false;
        grip = null;
        drawZombie2d(enemy);
        check(!grip, c.id + " joug détaché");
        enemy.detachablePartAttached = true;
        continue;
      }
      // Poignets relevés sur les trois profils, dans la grille 96 × 128.
      const [x, y] = {
        "02-ashigaru-revenant": [[53, 72], [53, 73], [53, 72], [52, 72], [52, 73], [52, 72]][frame],
        "new-cyber-shogun-zero": [[53, 87], [54, 87], [54, 86], [55, 86], [54, 87], [54, 86]][frame],
        "new-modern-metro-colossus": [46.5, 100.5],
      }[c.id];
      const u = (x + 0.5) / 96, v = (y + 0.5) / 128;
      const start = Math.round(frame * image.width / 6);
      const end = Math.round((frame + 1) * image.width / 6);
      const hand = matrix.transformPoint({
        x: dx + (start + (end - start) * u - sx) * dw / sw,
        y: dy + (image.height * v - sy) * dh / sh,
      });
      check(Math.hypot(hand.x - grip.e, hand.y - grip.f) < 0.01, c.id + " poignet");
    }
  }
  return { enemies: enemies.length, weapons: tested.size, poses, feet: 2 * probes.length };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    await require("./original-sheets.cjs")(page);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.enemyProbe = { ctx, modularRoster, equipRosterEntry, weaponBitmapForEnemy,
          requestBitmap, drawEnemyWeapon, animationSetForRosterEntry, drawZombie2d };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.enemyProbe?.modularRoster.ready, null, { polling: 100, timeout: 90000 });
    const result = await page.evaluate(audit);
    assert.ok(result.enemies >= 105 && result.weapons >= 44 && result.feet === 8);
    assert.equal(result.poses, result.enemies * 9 * 4 * 6);
    assert.deepEqual(errors, []);
    console.log("Prises ennemies 2D et FPS OK", result);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
