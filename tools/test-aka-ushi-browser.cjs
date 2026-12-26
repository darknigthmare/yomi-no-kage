"use strict";

// Vérifier les dessins projetés par le jeu, indépendamment des coordonnées
// du registre. Le repère de contact est la corde rouge peinte sur le cou.
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function audit() {
  const { ctx, game, currentMission, modularRoster, equipRosterEntry, weaponBitmapForEnemy,
    animationSetForRosterEntry, fpsAnimationSetForRosterEntry, requestBitmap, drawFpsEnemy,
    drawZombie2d, drawDetachedEnemyEquipment, ENEMY_HURT_DURATION, ENEMY_DEATH_DURATION } = window.yokeProbe;
  const entry = modularRoster.characters.find(c => c.id === "giant-02-aka-ushi");
  const enemy = { w: 20, h: 50, hp: 100, seed: 0, spriteIndex: 0, attackDuration: 1, ai: {} };
  equipRosterEntry(enemy, entry, 0);
  const player = currentMission().player;
  const weapon = weaponBitmapForEnemy(enemy);
  await requestBitmap(weapon).decode();
  const mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const result = { poses: 0, contacts: 0, maxGap: 0, released: 0, deaths: 0 };
  const views = Object.keys(entry.fpsDirections);
  let body, links;
  ctx.resetTransform();
  const draw = ctx.drawImage.bind(ctx);
  ctx.drawImage = (image, ...args) => {
    const [sx, sy, sw, sh, dx, dy, dw, dh] = args;
    const matrix = ctx.getTransform();
    if (image === weapon) links.push({ sx, dx, dy, dw, dh, matrix, behind: !body });
    if (image.src?.includes("/giant-02-aka-ushi/")) body = { image, sx, sy, sw, sh, dx, dy, dw, dh, matrix };
    draw(image, ...args);
  };
  for (const view of ["side", "mirror", ...views]) {
    const fps = views.includes(view);
    const profile = !fps || view === "left" || view === "right";
    const axial = view === "front" || view === "back";
    const bank = fps ? fpsAnimationSetForRosterEntry(entry, view) : animationSetForRosterEntry(entry);
    enemy.facing = view === "mirror" ? 1 : -1;
    enemy.ai.heading = views.indexOf(view) * Math.PI / 4;
    enemy.x = fps ? player.x - 2 : 310;
    enemy.y = fps ? player.y : 250;
    const actions = ["idle", "move", "attack", "hurt", "death"];
    await Promise.all(actions.map(a => requestBitmap(bank[a]).decode()));
    for (const action of actions) {
      const image = bank[action];
      mask.canvas.width = image.width;
      mask.canvas.height = image.height;
      mask.drawImage(image, 0, 0);
      const data = mask.getImageData(0, 0, image.width, image.height).data;
      for (let frame = 0; frame < 6; frame++) {
        const label = [view, action, frame].join("/");
        const check = (v, name) => { if (!v) throw Error(label + " " + name); };
        const rest = 1 - (frame + 0.5) / 6;
        enemy.ai.moveVelocity = action === "move" ? 1 : 0;
        enemy.attack = action === "attack" ? rest : 0;
        enemy.hurtTimer = action === "hurt" ? rest * ENEMY_HURT_DURATION : 0;
        enemy.dying = action === "death";
        enemy.deathTimer = enemy.dying ? rest * ENEMY_DEATH_DURATION : 0;
        game.elapsed = (frame + 0.5) * (action === "move" ? fps ? 0.105 : 0.110 : fps ? 0.155 : 0.175);
        function render(attached) {
          body = null;
          links = [];
          enemy.detachablePartAttached = attached;
          if (fps) drawFpsEnemy(enemy, 2, 0);
          else drawZombie2d(enemy);
          check(body?.image === image, "mauvaise planche");
          check(Math.floor((body.sx + body.sw / 2) * 6 / image.width) === frame, "mauvaise pose");
        }
        render(true);
        if (enemy.dying) {
          check(!links.length, "joug à la mort");
          result.deaths++;
          continue;
        }
        const { sx, sy, sw, sh, dx, dy, dw, dh, matrix } = body;
        const ground = matrix.transformPoint({ x: dx, y: dy + dh }).y;
        check(Math.abs(ground - (fps ? 270 : 300)) < 1, "appui");
        const row = ((sy + sh - 1) * image.width + sx) * 4;
        check(data.subarray(row, row + sw * 4).some((value, i) => i % 4 === 3 && value >= 18),
          "marge transparente sous les sabots");
        check(links.some(l => l.behind) === !profile, "partie éloignée");
        check(links.some(l => !l.behind) === (view !== "back"), "partie proche");
        for (const link of links) {
          for (const x of [link.dx, link.dx + link.dw]) {
            const bottom = link.matrix.transformPoint({ x, y: link.dy + link.dh }).y;
            check(bottom < ground - dh * 0.03, "lame au sol");
          }
        }
        if (axial) {
          const beam = links.find(l => l.behind);
          const center = beam.matrix.transformPoint({ x: beam.dx + beam.dw / 2, y: beam.dy + beam.dh / 3 });
          check(Math.abs(center.x - 320) < dh * 0.04, "traverse décentrée");
          check(beam.dw * Math.abs(beam.matrix.a) > dh, "traverse trop courte");
          for (const l of links.filter(l => !l.behind)) {
            const inner = l.matrix.transformPoint({ x: l.dx, y: l.dy });
            check(Math.abs(inner.x - 320) > dh * 0.20, "museau masqué");
          }
        } else {
          const knot = links.find(l => l.sx === 326 && !l.behind);
          check(knot, "ligature absente");
          const point = knot.matrix.transformPoint({ x: knot.dx + knot.dw / 2, y: knot.dy + knot.dh / 2 });
          const local = matrix.inverse().transformPoint(point);
          const ax = (local.x - dx) * sw / dw;
          const ay = (local.y - dy) * sh / dh;
          const facing = view === "mirror" || view.endsWith("right") ? 1 : -1;
          check((point.x - 320) * facing > dw * 0.035, "ligature du mauvais côté");
          let gap = Infinity;
          for (let y = 0; y < sh * 0.53; y++) {
            for (let x = 0; x < sw; x++) {
              const i = ((y + sy) * image.width + x + sx) * 4;
              if (data[i + 3] < 128 || data[i] < 80 || data[i] < 2 * data[i + 1]
                  || data[i] < 1.35 * data[i + 2]) continue;
              gap = Math.min(gap, Math.hypot(ax - x - 0.5, ay - y - 0.5) / sh);
            }
          }
          check(gap < 0.08, "hors cordage " + gap);
          result.maxGap = Math.max(result.maxGap, gap);
          result.contacts++;
        }
        result.poses++;
        render(false);
        check(!links.length, "joug encore équipé après la rupture");
        result.released++;
      }
    }
  }
  // Le canvas du jeu est opaque. Mesurer l'empreinte sur un aplat vert.
  ctx.fillStyle = "#00ff00";
  ctx.fillRect(0, 0, 640, 360);
  enemy.detachedEquipment = { weaponId: entry.weaponId, active: true, x: 320, bottomY: 300, width: 120 };
  drawDetachedEnemyEquipment(enemy);
  const pixels = ctx.getImageData(0, 0, 640, 360).data;
  const rows = new Set();
  for (let i = 1; i < pixels.length; i += 4) if (pixels[i] < 210) rows.add(Math.floor(i / 2560));
  if (Math.max(...rows) !== 299 || Math.min(...rows) < 269) {
    throw Error("joug détaché hors sol ou resté debout " + Math.min(...rows) + "…" + Math.max(...rows));
  }
  return result;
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
        window.yokeProbe = { ctx, game, currentMission, modularRoster, equipRosterEntry,
          weaponBitmapForEnemy, animationSetForRosterEntry, fpsAnimationSetForRosterEntry,
          requestBitmap, drawFpsEnemy, drawZombie2d, drawDetachedEnemyEquipment, drawSide,
          ENEMY_HURT_DURATION, ENEMY_DEATH_DURATION };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.yokeProbe?.modularRoster.ready, null, { polling: 100 });
    const result = await page.evaluate(audit);
    // Au niveau de la cloche, son panneau couvrait l'annonce de charge.
    const prompts = await page.evaluate(async () => {
      const { ctx, drawSide } = window.yokeProbe;
      await KageGame.start();
      const { debug } = KageGame;
      debug.setSideArea("kurokawa-market-east", "bossCheckpoint");
      debug.setPlayer2d({ x: 1205, y: 273, grounded: true });
      const index = debug.areaSnapshot().enemies.findIndex(e => e.boss);
      const text = [];
      const write = ctx.fillText.bind(ctx);
      ctx.fillText = (...args) => { text.push(args[0]); write(...args); };
      const sample = patch => {
        debug.setSideEnemy(index, patch);
        text.length = 0;
        drawSide();
        return text.filter(s => /CHARGE|SANGLES|CLOCHE/.test(s));
      };
      return [
        sample({ x: 1260, attack: 0.8, attackDuration: 1.08, attackKind: "charge", attackHitApplied: false,
          bossStrike: { direction: -1, end: 1210, activeAt: 0.58 } }),
        sample({ attack: 0, weakPointTimer: 1, weakPoint: { attachTo: "shoulders" } }),
        sample({ weakPointTimer: 0 }),
      ];
    });
    assert.deepEqual(prompts, [["CHARGE"], ["SANGLES EXPOSÉES"], ["CLOCHE D'INCENDIE"]]);
    assert.deepEqual(errors, []);
    assert.equal(result.poses, 240);
    assert.equal(result.contacts, 192);
    assert.equal(result.released, result.poses);
    assert.equal(result.deaths, 60);
    console.log("Joug d’Aka-Ushi, profil et vues FPS", result);
  } finally { await browser.close(); }
})();
