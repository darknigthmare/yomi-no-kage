"use strict";

// Comparer la projection au sol et la prise de l'arme à profondeur constante
// pendant un tour complet. Les profils ont des marges propres à chaque pose.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { ctx, game, currentMission, modularRoster, ENEMY_HURT_DURATION, equipRosterEntry, weaponBitmapForEnemy,
    requestBitmap, fpsAnimationSetForRosterEntry, enemyWeaponRig, drawFpsEnemy } = window.directionProbe;
  const check = (v, label) => { if (!v) throw Error(label); };
  const mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const player = currentMission().player;
  const rect = ctx.fillRect.bind(ctx), draw = ctx.drawImage.bind(ctx);
  let shadow, body, grip, weapon, poses = 0;
  ctx.resetTransform();
  ctx.fillRect = (...args) => {
    if (!grip && !body) shadow.push(args);
    rect(...args);
  };
  ctx.drawImage = (image, ...args) => {
    if (image === weapon) grip = ctx.getTransform();
    else if (image.src?.includes("/fps/characters/")) body = { image, args };
    draw(image, ...args);
  };
  // Mesures sur les pixels sources, dans l'ordre des vues du joueur
  // (gauche, droite), indépendamment des noms des deux profils de la miko.
  const hands = {
    "04-onryo-miko": { idle: [[26, 59], [70, 59]], move: [[9, 45], [85, 46]] },
    "r09-haka-digger": { idle: [[33, 77], [63, 77]], move: [[11, 78], [85, 78]] },
  };
  const cases = ["s11-biwa-revenant", ...Object.keys(hands)].flatMap(id =>
    (hands[id] ? ["move", "idle", "attack", "hurt"] : ["move", "idle"]).map(action => [id, action]));
  for (const [id, action] of cases) {
    const entry = modularRoster.characters.find(c => c.id === id);
    const enemy = { x: player.x - 2, y: player.y, hp: 10, spriteIndex: 0,
      ai: { moveVelocity: action === "move" ? 1 : 0 } };
    equipRosterEntry(enemy, entry, 0);
    weapon = weaponBitmapForEnemy(enemy);
    const directions = Object.keys(entry.fpsDirections);
    const images = directions.map(d => fpsAnimationSetForRosterEntry(entry, d)[action]);
    await Promise.all([...images, weapon].map(i => requestBitmap(i).decode()));
    for (const depth of [2, 3.2]) {
      let footprint;
      const ground = 180 + Math.round(180 / depth);
      for (let frame = 0; frame < 6; frame++) {
        game.elapsed = (frame + 0.5) * (action === "move" ? 0.105 : 0.155);
        const remaining = 1 - (frame + 0.5) / 6;
        if (action === "hurt") enemy.hurtTimer = remaining * ENEMY_HURT_DURATION;
        if (action === "attack") enemy.attack = remaining * (enemy.attackDuration || 0.68);
        for (const [i, direction] of directions.entries()) {
          const label = [id, action, depth, frame, direction].join("/");
          enemy.ai.heading = i * Math.PI / 4;
          shadow = [];
          body = grip = null;
          drawFpsEnemy(enemy, depth, 0);
          const expected = KageLevels.fpsArtDirection(id, direction);
          check(body?.image === images[directions.indexOf(expected)], label + " mauvaise vue");
          const [sx, sy, sw, sh, x, y, w, h] = body.args;
          check(sx === frame * sw && y + h === ground, label + " pose ou appui");
          mask.clearRect(0, 0, sw, 1);
          mask.drawImage(body.image, sx, sy + sh - 1, sw, 1, 0, 0, sw, 1);
          check(mask.getImageData(0, 0, sw, 1).data.some((v, j) => j % 4 === 3 && v >= 18),
            label + " pieds transparents");
          const [u, v] = enemyWeaponRig(enemy, action, frame, true).primaryHand;
          check(grip && Math.hypot(grip.e - x - u * w, grip.f - y - v * h) < 0.01,
            label + " arme décalée");
          if (hands[id]) {
            const sign = direction.endsWith("left") ? -1 : 1;
            check(Math.sign(grip.a * grip.d - grip.b * grip.c) === sign, label + " arme inversée");
            mask.clearRect(0, 0, 1, 1);
            mask.drawImage(body.image, sx + Math.floor(u * sw), sy + Math.floor(v * sh), 1, 1, 0, 0, 1, 1);
            check(mask.getImageData(0, 0, 1, 1).data[3] >= 128, label + " prise dans le vide");
            if (!frame && hands[id][action] && ["left", "right"].includes(direction)) {
              const [hx, hy] = hands[id][action][sign === 1 ? 1 : 0];
              check(Math.floor(u * sw) === hx && Math.floor(v * sh) === hy, label + " main de profil");
            }
          }
          check(shadow.length && shadow.every(([, top, , depth]) => top <= ground && top + depth >= ground),
            label + " ombre");
          footprint ??= JSON.stringify(shadow);
          check(JSON.stringify(shadow) === footprint, label + " taille ou position de l'ombre");
          poses++;
        }
      }
    }
  }
  return poses;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    await require("./original-sheets.cjs")(page);
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.directionProbe = { ctx, game, currentMission, modularRoster, ENEMY_HURT_DURATION, equipRosterEntry, weaponBitmapForEnemy,
          requestBitmap, fpsAnimationSetForRosterEntry, enemyWeaponRig, drawFpsEnemy };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.directionProbe?.modularRoster.ready, null, { polling: 100 });
    const poses = await page.evaluate(audit);
    await page.goto(new URL("assets.html", page.url()).href);
    await page.waitForSelector(".asset-card", { state: "attached" });
    const profiles = await page.evaluate(() => {
      const select = selector => document.querySelector(selector);
      let total = 0;
      for (const [id, reversed] of [
        ["04-onryo-miko", []], ["05-kabuto-brute", ["move", "attack", "hurt", "death"]],
        ["06-daimyo-corrupted", ["idle", "move", "attack", "hurt", "death"]],
        ["s13-kegare-sumotori", ["idle"]],
      ]) {
        select(`.asset-card[data-id="${id}"]`).click();
        select("[data-compare]").click();
        for (const animation of ["idle", "move", "attack", "hurt", "death"]) {
          select(`[data-animation="${animation}"]`).click();
          for (const angle of ["left", "right", "front"]) {
            const icon = select(`[data-angle="${angle}"] i`);
            const flipped = new DOMMatrix(getComputedStyle(icon).transform).a < 0;
            if (flipped !== (angle !== "front" && reversed.includes(animation))) {
              throw Error([id, angle, animation].join(" · "));
            }
            total++;
          }
        }
        select("#dialog-close").click();
      }
      return total;
    });
    assert.equal(profiles, 60);
    assert.deepEqual(errors, []);
    assert.equal(poses, (2 + 2 * 4) * 2 * 6 * 8);
    console.log("Transitions FPS — ombres, appuis et armes contrôlés sur", poses, "projections et", profiles, "vues de l’artbook");
  } finally { await browser.close(); }
})();
