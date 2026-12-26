"use strict";

// Servir le jeu puis lancer node tools/test-armor-combat-browser.cjs URL
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function sockets() {
  const { PLATED_FIGHTERS, modularRoster, requestBitmap, animationSetForRosterEntry,
    fpsAnimationSetForRosterEntry, opaqueAnimationFrameBounds } = window.armorProbe;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const views = ["side", "front", "front-left", "left", "back-left", "back", "back-right", "right", "front-right"];
  const faults = [];
  let anchors = 0;
  for (const id of PLATED_FIGHTERS) {
    const row = modularRoster.characters.find(r => r.id === id);
    for (const view of views) {
      const direction = view !== "side" && KageLevels.fpsArtDirection(id, view);
      const set = direction ? fpsAnimationSetForRosterEntry(row, direction) : animationSetForRosterEntry(row);
      const poses = ["idle", "move", "attack", "hurt"];
      await Promise.all(poses.map(pose => requestBitmap(set[pose]).decode()));
      for (const pose of poses) {
        const sheet = set[pose];
        canvas.width = sheet.naturalWidth;
        canvas.height = sheet.naturalHeight;
        ctx.drawImage(sheet, 0, 0);
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (let frame = 0; frame < 6; frame++) {
          const bounds = opaqueAnimationFrameBounds(set, pose, frame);
          for (const part of ["shoulder", "thigh"]) {
            const socket = bounds[part];
            const u = view === "side" || direction.startsWith("back") ? socket?.rearX : socket?.x;
            const x = Math.floor((frame + u) * canvas.width / 6);
            const y = Math.floor(socket?.y * canvas.height);
            if (data[(y * canvas.width + x) * 4 + 3] >= 128) anchors++;
            else faults.push([id, view, pose, frame, part]);
          }
        }
      }
    }
  }
  return { anchors, faults };
}

function combat() {
  const { game, hitEnemy, setCurrentSideArea, updateSideEnemies, armorFinish, sideEnemyCombatProfile,
    applyAuthoredCombatStats, enterFps, currentMission, fpsEnemyCombatProfile, drawFpsSceneObjects,
    ctx, armorTravel, updateFpsEnemies } = window.armorProbe;
  const verify = (valid, message) => { if (!valid) throw Error(message); };
  const sideStats = e => applyAuthoredCombatStats(e, sideEnemyCombatProfile(e));
  const fpsStats = e => applyAuthoredCombatStats(e, fpsEnemyCombatProfile(e));
  let side = 0, giants = 0;
  const signatures = [];
  for (const area of Object.values(KageLevels.areas)) {
    setCurrentSideArea(area.id, null, true);
    side += game.side.enemies.filter(armorFinish).length;
    const e = game.side.enemies.find(enemy => enemy.boss);
    if (!e) continue;
    if (!armorFinish(e)) {
      hitEnemy(e, 1, { heavy: true, charged: true });
      verify(!e.armGuard && !game.looseArmor.length, "Plaque parasite sur " + area.id);
      giants++;
      continue;
    }
    verify(!sideStats(e).label, "Ouverture modifiée");
    const player = game.side.player;
    game.engagementGrace = game.transition = game.invulnerable = 0;
    game.side.enemies = [e];
    player.x = e.x + e.w / 2 - player.w / 2 - 46;
    player.y = e.y + e.h - player.h;
    Object.assign(e, { strikeIndex: 1, attackCooldown: 0, attack: 0, facing: -1 });
    for (let i = 0; i < 20 && !e.attack; i++) updateSideEnemies(0.033);
    verify(e.signature && e.bossStrike, area.id);
    signatures.push(e.signature);
    const { travel, low, safe } = e.bossStrike;
    if (e.signature === "PILON") verify(!travel && sideStats(e).postureDamage === 47, "Pilon");
    else if (e.signature === "SURTENSION") {
      verify(low && safe === 40 && !travel, "Anneau");
      player.x += 21;
    } else verify(travel > 0 && low === (e.signature === "FAUCHAGE"), "Charge " + e.signature);
    const health = game.health;
    game.invulnerable = safe ? 0 : 1;
    for (let i = 0; i < 40 && !e.attackHitApplied; i++) updateSideEnemies(0.033);
    verify(e.strikeIndex === 2 && game.health === health, "Esquive " + e.signature);
  }
  setCurrentSideArea("castle-donjon", null, true);
  const boss = game.side.enemies.find(e => e.boss);
  boss.attack = 0;
  const score = game.score;
  const before = sideStats(boss);
  for (let stage = 1; stage <= 2; stage++) {
    hitEnemy(boss, 1, { heavy: true });
    hitEnemy(boss, 1, { ranged: true });
    verify(boss.armGuard === stage && boss.legGuard === stage, "Progression des pièces");
    verify(game.looseArmor.length === 2, "Double chute");
    const state = KageSave.getBossRuntime(boss.sourceId);
    verify(state.armGuard === stage && state.legGuard === stage, "Sauvegarde");
  }
  const after = sideStats(boss);
  verify(after.postureDamage === Math.round(before.postureDamage * 0.65)
    && after.recovery === before.recovery + 0.16 && after.speed === before.speed * 0.72
    && game.score === score + 100, "Conséquences des blessures");
  game.settings.reducedMotion = true;
  verify(armorTravel(game.looseArmor[0]) === 1, "Mouvement réduit");
  const fps = game.fps.missions.flatMap(m => m.enemies.filter(armorFinish)).length;
  for (const index of [1, 4]) {
    enterFps(index, false);
    verify(!game.looseArmor.length, "Fuite au changement de niveau");
    const m = currentMission();
    const e = m.enemies.find(enemy => enemy.boss);
    m.enemies = [e];
    game.transition = game.invulnerable = 0;
    Object.assign(e, index === 1 ? { x: 5.5, y: 11.5 } : { x: 2.5, y: 10.5 });
    Object.assign(m.player, { x: e.x + (index === 1 ? 0.9 : 2.9), y: e.y, angle: Math.PI });
    e.ai.heading = 0;
    Object.assign(e, { strikeIndex: 1, attackCooldown: 0 });
    for (let i = 0; i < 28 && !e.attack; i++) updateFpsEnemies(m, 0.033);
    verify(e.signature === (index === 1 ? "IAÏ" : "SCEAU"), m.id + " " + e.signature);
    m.player.y += 0.66;
    const health = game.health;
    for (let i = 0; i < 40 && !e.attackHitApplied; i++) updateFpsEnemies(m, 0.033);
    verify(e.strikeIndex === 2 && game.health === health, "Esquive dans " + m.id);
    // Sans pas de côté, la même attaque doit toucher avant que le chef
    // ne dépasse sa cible, même en partant à moins d'une case.
    m.player.y -= 0.66;
    e.ai.state = "pursue";
    if (index === 1) e.x = 5.5;
    Object.assign(e, { attack: 0, strikeIndex: 1, attackCooldown: 0, attackHitApplied: false });
    for (let i = 0; i < 50 && !e.attackHitApplied; i++) updateFpsEnemies(m, 0.033);
    verify(game.health < health, "Attaque sans impact dans " + m.id);
    e.attack = 0;
    const initial = fpsStats(e);
    hitEnemy(e, 1, { heavy: true, charged: true });
    verify(e.armGuard === 2 && fpsStats(e).recovery > initial.recovery, "Bras en FPS");
    if (index === 4) {
      verify(!game.looseArmor.length, "Plaque sans armure");
      continue;
    }
    const visible = depth => {
      game.fps.zBuffer.fill(depth);
      ctx.resetTransform();
      ctx.clearRect(0, 0, 640, 360);
      drawFpsSceneObjects(null, m.player, [], m);
      return ctx.getImageData(0, 0, 640, 360).data.some((value, i) => i % 4 === 0 && value > 0);
    };
    Object.assign(m.player, { x: e.x + 2, y: e.y });
    verify(!visible(0.1) && visible(20), "Profondeur de la plaque");
  }
  return { side, fps, giants, signatures };
}

(async () => {
  const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.armorProbe = { get game() { return game; }, ctx, currentMission, enterFps, setCurrentSideArea,
          PLATED_FIGHTERS, modularRoster, requestBitmap, animationSetForRosterEntry, fpsAnimationSetForRosterEntry,
          opaqueAnimationFrameBounds, armorFinish, armorTravel, hitEnemy, sideEnemyCombatProfile, updateSideEnemies,
          updateFpsEnemies, fpsEnemyCombatProfile, applyAuthoredCombatStats, drawFpsSceneObjects };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.armorProbe?.modularRoster.ready, null, { polling: 100, timeout: 90000 });
    await page.evaluate(() => KageGame.start());
    const result = await page.evaluate(combat);
    assert.equal(result.giants, 5);
    assert.equal(new Set(result.signatures).size, 5);
    const { anchors, faults } = await page.evaluate(sockets);
    assert.deepEqual(faults.slice(0, 5), []);
    assert.equal(anchors, 21 * 9 * 4 * 6 * 2);
    assert.deepEqual(errors, []);
    console.log("Armures 2D et FPS, blessures et techniques de boss OK", { anchors, ...result });
  } finally {
    await browser.close();
  }
})();
