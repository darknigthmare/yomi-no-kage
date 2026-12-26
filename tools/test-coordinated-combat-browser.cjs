"use strict";

// Servir le jeu puis lancer node tools/test-coordinated-combat-browser.cjs URL
const { chromium } = require("playwright");
const { existsSync } = require("node:fs");
const assert = require("node:assert/strict");

async function exercise(dt) {
  const { currentMission, setCurrentSideArea, enterFps, performGuard, updateSideEnemies,
    updateFpsEnemies, hitEnemy, armorFinish, updateLooseArmor, isWalkable, drawDuoSignal } = window.pairProbe;
  const check = (v, msg) => { if (!v) throw Error(msg + " @ " + dt); };
  KageSave.clear();
  await KageGame.start();
  const { game } = window.pairProbe;
  const timings = [];
  const patrols = [];
  let pairCount = 0, detached = 0, landings = 0;
  let mission, area, p, a, b;
  // Vérifier aussi deux formations sans modifier les ennemis, leur
  // équipement, leurs emplacements ni leur perception dans la campagne.
  setCurrentSideArea("kurokawa-main-street", null, true);
  for (const fps of [false, true]) {
    if (fps) enterFps(11, false);
    const level = fps ? currentMission() : game.side;
    if (fps) Object.assign(level.player, { x: 3.5, y: 5 });
    else level.player.x = 363;
    Object.assign(game, { invulnerable: 8, engagementGrace: 0, transition: 0 });
    for (let t = 0; t < 7 && !level.duo; t += dt) {
      if (fps) updateFpsEnemies(level, dt);
      else updateSideEnemies(dt);
    }
    check(level.duo, "Patrouille de campagne " + fps);
    patrols.push(level.duo.label);
  }
  function place(fps, ranged = false) {
    if (fps) enterFps(11, false);
    else {
      game.mode = "side";
      setCurrentSideArea("kai-forest-pass", null, true);
    }
    mission = fps ? currentMission() : null;
    area = mission || game.side;
    area.duoDelay = 0;
    area.duo = null;
    area.enemies = area.enemies.filter(e => !e.boss && !e.ai.platformId).slice(0, 2);
    [a, b] = area.enemies;
    p = area.player;
    if (fps) Object.assign(p, { x: 3.9, y: 2.5, angle: 0 });
    else Object.assign(p, { x: 335 - p.w / 2, y: 300 - p.h, grounded: true, facing: 1 });
    Object.assign(game, { health: 100, transition: 0, engagementGrace: 0, invulnerable: 0,
      playerStagger: 0, guardHeld: false, parryTimer: 0, guardTimer: 0, parryExpiredAgo: Infinity });
    game.side.village.stage = 0;
    area.enemies.forEach((e, i) => {
      Object.assign(e, {
        x: fps ? p.x + (i ? (ranged ? 1.53 : 0.7) : 0.58) : 335 + (i ? (ranged ? -105 : -46) : 21) - e.w / 2,
        y: fps ? p.y + (i ? 0.77 : -0.22) : 300 - e.h,
        hp: 6, maxHp: 6, attack: 0, attackCooldown: 0, attackHitApplied: false, duoStrike: null,
        behaviorFamily: i && ranged ? "ranged" : "melee", facing: i ? 1 : -1,
        order: null, regroup: 0, hurtTimer: 0, armGuard: 0, guardNotice: null });
      Object.assign(e.ai, { state: "pursue", sight: 300, heading: Math.atan2(p.y - e.y, p.x - e.x),
        targetVisible: true, memoryTime: 1, lastKnownX: p.x, lastKnownY: p.y });
    });
  }
  function tick() {
    game.elapsed += dt;
    for (const timer of ["invulnerable", "guardTimer", "parryTimer", "playerStagger"]) {
      game[timer] = Math.max(0, game[timer] - dt);
    }
    if (mission) updateFpsEnemies(mission, dt);
    else updateSideEnemies(dt);
    const windups = area.enemies.filter(e => e.attack > 0 && !e.attackHitApplied);
    check(windups.length <= 1, "Deux attaques simultanées");
    drawDuoSignal(mission);
  }
  for (const fps of [false, true]) {
    for (const counter of ["aucun", "parade", "sortie", "interruption", "tir"]) {
      place(fps, counter === "tir");
      tick();
      check(area.duo?.lead === a && area.duo.other === b, "Pas de duo " + [fps, counter,
        a.attack, b.attack, a.order?.kind, b.order?.kind, a.frontlineBlocked, b.frontlineBlocked]);
      if (counter === "tir") check(area.duo.label === "TIR CROISÉ", "Archer ignoré");
      pairCount++;
      const parries = game.perfectParries;
      for (let t = 0; t < 0.8 && a.attack && !a.attackHitApplied; t += dt) {
        const left = a.attack - a.attackDuration * (1 - area.duo.firstAt);
        if (counter === "parade" && left < 0.09) performGuard();
        tick();
      }
      const first = game.elapsed;
      tick();
      if (counter === "parade") {
        check(!area.duo && !b.attack && b.attackCooldown > 0.7 && game.health === 100
          && game.perfectParries === parries + 1, "Annulation par parade " + fps);
        continue;
      }
      check(game.health < 100 && b.duoStrike, "Pas de seconde frappe " + fps + counter);
      const health = game.health;
      if (counter === "interruption") hitEnemy(b, 1, { heavy: true });
      if (counter === "sortie") {
        if (fps) p.y -= 0.58;
        else p.y -= 35;
      }
      for (let t = 0; t < 1.6 && area.duo; t += dt) tick();
      check(!area.duo && !b.duoStrike, "Enchaînement bloqué");
      if (counter === "interruption" || counter === "sortie") {
        check(game.health === health, "Seconde frappe non évitée " + fps + counter);
      } else {
        check(game.health < health, "Seconde frappe sans impact " + fps + counter);
        timings.push(game.elapsed - first - dt);
      }
    }
    place(fps);
    b.armGuard = 2;
    tick();
    check(!area.duo, "Un bras affaibli ne peut pas prendre la relève");
  }
  for (const fps of [false, true]) {
    if (fps) enterFps(10, false);
    else {
      game.mode = "side";
      setCurrentSideArea("castle-armory", null, true);
    }
    const m = fps ? currentMission() : null;
    const e = (m || game.side).enemies.find(e => !e.boss && armorFinish(e));
    if (fps) {
      Object.assign(e, { x: 4.5, y: 1.32 });
      Object.assign(m.player, { x: 2.5, y: 1.32, angle: 0 });
    } else {
      Object.assign(e, { x: 345, y: 300 - e.h });
      game.side.litPlatforms = [{ x: 310, y: 285, w: 230, h: 12, ownerPropId: "test" }];
    }
    e.hp = e.maxHp = 12;
    game.settings.reducedMotion = false;
    hitEnemy(e, 1, { heavy: true, charged: true, direction: 1 });
    hitEnemy(e, 1, { ranged: true, direction: 1 });
    hitEnemy(e, 1, { ranged: true, direction: 1 });
    const [arm, leg] = game.looseArmor;
    check(game.looseArmor.length === 2 && arm.parts.length === 3 && leg.parts.length === 1,
      "Démontage et unicité");
    const parts = [...arm.parts, ...leg.parts];
    detached += parts.length;
    const initial = arm.parts[0].z;
    for (let t = 0; t < 1.8; t += dt) {
      game.elapsed += dt;
      updateLooseArmor(dt);
      for (const part of parts) {
        check(part.z >= part.floor && (!fps || part.z <= 1), "Traversée de surface");
        if (fps) check(isWalkable(m.map, part.x, part.y), "Mur traversé");
      }
      if (!t) check(arm.parts[0].z > initial, "Impulsion verticale");
    }
    check(parts.every(part => part.rest && part.bounces >= 1 && part.z === (fps ? 0 : 15)), "Réception des pièces " + fps);
    landings += parts.reduce((sum, p) => sum + p.bounces, 0);
    check(new Set(arm.parts.map(p => p.x)).size === 3, "Lamelles non séparées");
    if (!fps) {
      game.side.litPlatforms = [];
      for (let t = 0; t < 0.9; t += dt) {
        game.elapsed += dt;
        updateLooseArmor(dt);
      }
      check(parts.every(p => p.rest && !p.z), "Plaque suspendue après effondrement");
    }
    game.elapsed += 4;
    updateLooseArmor(dt);
    check(!game.looseArmor.length, "Plaque persistante");
    game.settings.reducedMotion = true;
    e.armGuard = 0;
    hitEnemy(e, 1, { heavy: true });
    check(game.looseArmor[0].parts.every(p => p.rest && !p.bounces), "Mouvements réduits");
  }
  return { dt, patrols, pairCount, detached, landings, timings };
}

(async () => {
  const executablePath = process.env.CHROMIUM_PATH || (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route(/\/game\.js(\?|$)/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.pairProbe = { get game() { return game; }, currentMission, enterFps, setCurrentSideArea,
          updateSideEnemies, updateFpsEnemies, performGuard, hitEnemy, armorFinish, updateLooseArmor,
          isWalkable, drawDuoSignal };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100, timeout: 90000 });
    for (const dt of [0.033, 1 / 60]) {
      const result = await page.evaluate(exercise, dt);
      assert.equal(result.pairCount, 10);
      assert.equal(result.detached, 8);
      assert.equal(result.timings.length, 4);
      assert.ok(result.timings.every(t => t >= 0.84 && t <= 0.89));
      console.log("Attaques combinées et démontage OK", result);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})();
