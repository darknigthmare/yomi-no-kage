"use strict";

// Servir le jeu puis lancer node tools/test-regular-equipment-browser.cjs URL
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function audit() {
  const { ctx, game, currentMission, modularRoster, equipRosterEntry, weaponBitmapForEnemy,
    requestBitmap, fpsAnimationSetForRosterEntry, animationSetForRosterEntry, drawZombie2d,
    drawFpsEnemy, ENEMY_HURT_DURATION } = window.regularProbe;
  const player = currentMission().player;
  const rows = modularRoster.characters.filter(c => c.category === "regular");
  // Centres des paumes relevés sur les profils de repos. Un pivot au
  // coude passe le test alpha mais ne doit pas passer ce contrôle.
  const profileContacts = {
    "new-cyber-neon-shinobi": [63, 77], "new-modern-commuter": [62, 77],
    "r01-nureta-fisher": [67, 77], "r02-sekisho-messenger": [61, 77],
    "r03-kurokawa-miner": [64, 78], "r04-chaya-servant": [57, 77],
    "r05-kome-porter": [54, 92], "r06-yama-woodcutter": [54, 94],
    "r07-shio-worker": [54, 77], "r08-kawara-roofer": [61, 77],
    "r09-haka-digger": [33, 77], "r10-hikeshi-watchman": [59, 77],
    "r11-nohara-ronin": [62, 77], "r12-miya-porter": [62, 74],
    "r13-yakushi-apprentice": [59, 77], "r14-kaido-bandit": [66, 81],
    "r15-oku-servant": [57, 81], "r16-kusari-prisoner": [53, 76],
    "r17-umaya-groom": [59, 72], "r18-washi-maker": [51, 81],
    "r19-kago-bearer": [62, 73], "r20-komuso-wanderer": [58, 80],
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
  let poses = 0, profiles = 0, body, weapon, part;
  const draw = ctx.drawImage.bind(ctx);
  ctx.resetTransform();
  ctx.drawImage = (image, sx, sy, sw, sh, dx, dy, dw, dh) => {
    const command = { image, matrix: ctx.getTransform(), sx, sy, sw, sh, dx, dy, dw, dh };
    if (image === weapon) {
      if (part) throw Error(image.src + " arme en double");
      part = command;
    } else body = command;
    draw(image, sx, sy, sw, sh, dx, dy, dw, dh);
  };
  for (const row of rows) {
    const enemy = { seed: 0, spriteIndex: 0, w: 20, h: 50, hp: 10, ai: {}, attackDuration: 1 };
    equipRosterEntry(enemy, row, 0);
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
      let restingSign;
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
          part = null;
          if (fps) drawFpsEnemy(enemy, 2, 0);
          else drawZombie2d(enemy);
          const tag = [row.id, view, action, frame].join(" ");
          if (body?.image !== bank[action] || !part ||
              Math.floor((body.sx + body.sw / 2) * 6 / body.image.naturalWidth) !== frame) {
            throw Error(tag + " image ou équipement absent");
          }
          poses++;
          const ground = fps ? 270 : 300;
          const m = part.matrix;
          const pivot = body.matrix.inverse().transformPoint({ x: m.e, y: m.f });
          const px = Math.floor((pivot.x - body.dx) * body.sw / body.dw);
          const py = Math.floor((pivot.y - body.dy) * body.sh / body.dh);
          if (action === "idle" && !frame && ["left", "right"].includes(view)) {
            profiles++;
            const [x, y] = profileContacts[row.id];
            if (Math.hypot(body.sx + px - (view === "left" ? x : 96 - x), body.sy + py - y) > 3) {
              defects.push(tag + " point de contact déplacé");
            }
          }
          if (px < 0 || px >= body.sw || py < 0 || py >= body.sh || !bitmap(body.image)(px + body.sx, py + body.sy)) {
            defects.push(tag + " pivot hors du corps");
          }
          if (row.id === "r17-umaya-groom" && view === "front" && action === "attack" && !frame &&
              Math.hypot(px - 17, py - 72) > 4) defects.push(tag + " fléau au genou");
          const points = outline(part);
          let bottom = -Infinity;
          for (const [x, y] of points) {
            bottom = Math.max(bottom, m.f + m.b * (part.dx + part.dw * x) + m.d * (part.dy + part.dh * y));
          }
          if (bottom > ground + 1) defects.push(tag + " sol +" + (bottom - ground).toFixed(1));
          // De face et de dos, conserver le côté choisi au repos même
          // quand le poing passe de l'autre côté du buste.
          const determinant = m.a * m.d - m.b * m.c;
          restingSign ??= Math.sign(determinant);
          const axial = view === "front" || view === "back";
          const expected = axial ? restingSign : fps ? (view.endsWith("left") ? -1 : 1) : enemy.facing;
          if (!determinant || Math.sign(determinant) !== expected) defects.push(tag + " inversion");
          if (row.weaponId === "manrikigusari" && part.dy < -0.1 * part.dh) {
            defects.push(tag + " chaîne au-dessus du poing");
          }
          if (axial && Math.abs(determinant) > 0.75
              && row.weaponId !== "manrikigusari") defects.push(tag + " perspective axiale");
        }
      }
    }
  }
  return { regulars: rows.length, poses, profiles, defects };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.regularProbe = { ctx, game, currentMission, modularRoster, equipRosterEntry,
          weaponBitmapForEnemy, requestBitmap, fpsAnimationSetForRosterEntry, animationSetForRosterEntry,
          drawZombie2d, drawFpsEnemy, ENEMY_HURT_DURATION };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.regularProbe?.modularRoster.ready, null, { polling: 100, timeout: 90000 });
    const output = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.deepEqual(output.defects, []);
    assert.equal(output.regulars, 22);
    assert.equal(output.profiles, output.regulars * 2);
    assert.equal(output.poses, output.regulars * 10 * 4 * 6);
    console.log("Équipements des ordinaires 2D et FPS OK", output);
  } finally {
    await browser.close();
  }
})();
