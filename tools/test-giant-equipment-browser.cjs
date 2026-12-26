"use strict";

// Servir le jeu puis lancer node tools/test-giant-equipment-browser.cjs URL
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function audit() {
  const { ctx, game, currentMission, modularRoster, equipRosterEntry, weaponBitmapForEnemy,
    requestBitmap, fpsAnimationSetForRosterEntry, animationSetForRosterEntry, drawZombie2d,
    drawFpsEnemy, ENEMY_HURT_DURATION } = window.giantProbe;
  const player = currentMission().player;
  const rows = modularRoster.characters.filter(c =>
    (c.id.startsWith("giant-") && !c.id.includes("aka-ushi")) || c.id === "new-modern-metro-colossus");
  // Mesures sur la première cellule de profil en FPS, avant recadrage.
  // Le contact avec le corps seul ne suffit pas pour exclure une arme
  // posée sur le coude ou une plaque accrochée aux pattes.
  const profileContacts = {
    "metro-car-door": [47, 103],
    "poutre-massue-kurogane": [71, 76],
    "belier-bambou-take-mori": [59, 74],
    "fleau-cloche-enjin": [62, 82],
    "ancre-riviere-numa": [56, 83],
    "encensoir-spores-kinoko": [44, 82],
    "bouclier-carapace-shiro": [54, 91],
    "chaines-menottes-nuno": [70, 80],
    "marteau-carriere-ganseki": [78, 89],
    "nodachi-geant-yomi": [66, 74],
  };
  const defects = [], mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const imageMasks = new WeakMap();
  function bitmap(image) {
    if (imageMasks.has(image)) return imageMasks.get(image);
    const w = mask.canvas.width = image.naturalWidth;
    const h = mask.canvas.height = image.naturalHeight;
    mask.drawImage(image, 0, 0);
    const pixels = mask.getImageData(0, 0, w, h).data;
    const visible = (x, y) => pixels[4 * (y * w + x) + 3] > 28;
    imageMasks.set(image, visible);
    return visible;
  }
  let poses = 0, pivots = 0, body, weapon, parts;
  const draw = ctx.drawImage.bind(ctx);
  ctx.resetTransform();
  ctx.drawImage = (image, sx, sy, sw, sh, dx, dy, dw, dh) => {
    const command = { image, matrix: ctx.getTransform(), sx, sy, sw, sh, dx, dy, dw, dh };
    if (image === weapon) parts.push(command);
    else body = command;
    draw(image, sx, sy, sw, sh, dx, dy, dw, dh);
  };
  for (const row of rows) {
    const enemy = { seed: 0, spriteIndex: 0, w: 20, h: 50, hp: 10, ai: {}, attackDuration: 1 };
    equipRosterEntry(enemy, row, 0);
    enemy.detachablePartAttached = true;
    weapon = weaponBitmapForEnemy(enemy);
    await requestBitmap(weapon).decode();
    const outlines = new Map();
    function outline({ sx, sy, sw, sh }) {
      if (outlines.has(sx)) return outlines.get(sx);
      // Enveloppe des pixels visibles, y compris les armes dessinées en biais.
      const points = [], visible = bitmap(weapon);
      for (let x = 0; x < sw; x++) {
        let low = sh - 1, high = 0;
        while (low >= 0 && !visible(x + sx, low + sy)) low--;
        if (low < 0) continue;
        while (high < low && !visible(x + sx, high + sy)) high++;
        points.push([(x + 0.5) / sw, (high + 0.5) / sh], [(x + 0.5) / sw, (low + 0.5) / sh]);
      }
      outlines.set(sx, points);
      return points;
    }
    const views = ["front", "front-left", "left", "back-left", "back", "back-right", "right", "front-right"];
    for (const view of ["side", "mirror", ...views]) {
      const fps = views.includes(view);
      const bank = fps ? fpsAnimationSetForRosterEntry(row, view) : animationSetForRosterEntry(row);
      enemy.facing = view === "mirror" ? 1 : -1;
      enemy.x = fps ? player.x - 2 : 310;
      enemy.y = fps ? player.y : 250;
      enemy.ai.heading = views.indexOf(view) * Math.PI / 4;
      const actions = ["idle", "move", "attack", "hurt"];
      await Promise.all(actions.map(a => requestBitmap(bank[a]).decode()));
      for (const action of actions) {
        enemy.ai.moveVelocity = action === "move" ? 1 : 0;
        for (let frame = 0; frame < 6; frame++) {
          const rest = 1 - (frame + 0.5) / 6;
          enemy.hurtTimer = action === "hurt" ? rest * ENEMY_HURT_DURATION : 0;
          enemy.attack = action === "attack" ? rest : 0;
          game.elapsed = (frame + 0.5) * (action === "move" ? fps ? 0.105 : 0.110 : fps ? 0.155 : 0.175);
          body = null;
          parts = [];
          if (fps) drawFpsEnemy(enemy, 2, 0);
          else drawZombie2d(enemy);
          const tag = [row.id, view, action, frame].join(" ");
          if (body?.image !== bank[action] || !parts.length ||
              Math.floor((body.sx + body.sw / 2) * 6 / body.image.naturalWidth) !== frame) {
            throw Error(tag + " image ou équipement absent");
          }
          poses++;
          const ground = body.matrix.transformPoint({ x: body.dx, y: body.dy + body.dh }).y;
          if (action === "idle" && row.id.includes("nuno") && !view.startsWith("back") && parts.length !== 2) {
            defects.push(tag + " paire de bracelets absente");
          }
          for (const part of parts) {
            pivots++;
            const m = part.matrix;
            const pivot = body.matrix.inverse().transformPoint({ x: m.e, y: m.f });
            const px = Math.floor((pivot.x - body.dx) * body.sw / body.dw);
            const py = Math.floor((pivot.y - body.dy) * body.sh / body.dh);
            if (action === "idle" && !frame && ["left", "right"].includes(view) && part === parts.at(-1)) {
              const [x, y] = profileContacts[row.weaponId];
              if (Math.hypot(body.sx + px - (view === "left" ? x : 96 - x), body.sy + py - y) > 3) {
                defects.push(tag + " point de contact déplacé");
              }
            }
            if (row.id.includes("shiro") && action === "idle" && py > body.sh * 0.52) {
              defects.push(tag + " carapace sous le thorax");
            }
            if (px < 0 || px >= body.sw || py < 0 || py >= body.sh || !bitmap(body.image)(px + body.sx, py + body.sy)) {
              defects.push(tag + " pivot hors du corps");
            }
            const points = outline(part);
            let bottom = -Infinity;
            for (const [x, y] of points) {
              bottom = Math.max(bottom, m.f + m.b * (part.dx + part.dw * x) + m.d * (part.dy + part.dh * y));
            }
            if (bottom > ground + 1) defects.push(tag + " sol +" + (bottom - ground).toFixed(1));
            if (row.id.includes("take-mori") && (view.includes("left") || view.includes("right") || !fps)) {
              const facing = fps ? (view.endsWith("left") ? -1 : 1) : enemy.facing;
              if ((m.c - m.a) * facing < 0) defects.push(tag + " bélier inversé");
            }
          }
        }
      }
    }
  }
  return { giants: rows.length, poses, pivots, defects };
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
        window.giantProbe = { ctx, game, currentMission, modularRoster, equipRosterEntry,
          weaponBitmapForEnemy, requestBitmap, fpsAnimationSetForRosterEntry, animationSetForRosterEntry,
          drawZombie2d, drawFpsEnemy, ENEMY_HURT_DURATION };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.giantProbe?.modularRoster.ready, null, { polling: 100, timeout: 90000 });
    const output = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.deepEqual(output.defects, []);
    assert.equal(output.giants, 10);
    assert.equal(output.poses, output.giants * 10 * 4 * 6);
    console.log("Équipements des géants 2D et FPS OK", output);
  } finally {
    await browser.close();
  }
})();
