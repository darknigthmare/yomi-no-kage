"use strict";

// Servir le jeu puis lancer node tools/test-boss-counters-browser.cjs URL
const { chromium } = require("playwright");
const { existsSync } = require("node:fs");
const assert = require("node:assert/strict");

async function exercise(dt) {
  const { setCurrentSideArea, enterFps, currentMission, updateSideEnemies, updateFpsEnemies,
    drawReversal, performGuard, hitEnemy, isWalkable } = window.answerProbe;
  const check = (v, msg) => { if (!v) throw Error(msg + " @ " + dt); };
  KageSave.clear();
  await KageGame.start();
  const { game } = window.answerProbe;
  game.settings.reducedMotion = dt < 0.02;
  const labels = new Set();
  let bosses = 0, hits = 0, parries = 0, escapes = 0, breaks = 0, finalForms = 0;
  function reset() {
    Object.assign(game, { health: 100, transition: 0, engagementGrace: 0, invulnerable: 0,
      guardHeld: false, guardTimer: 0, parryTimer: 0, playerStagger: 0, parryExpiredAgo: Infinity });
  }
  function fight(id, mission = null) {
    const area = mission || game.side;
    const e = area.enemies.find(enemy => enemy.boss);
    if (!e) return;
    bosses++;
    area.enemies = [e];
    const p = area.player;
    function tick() {
      game.elapsed += dt;
      if (mission) updateFpsEnemies(mission, dt);
      else updateSideEnemies(dt);
      if (e.reversal || e.read) drawReversal(e, mission);
    }
    function position() {
      if (mission) Object.assign(p, { x: e.x - 1.65, y: e.y, angle: 0 });
      else Object.assign(p, { x: e.x + e.w / 2 - p.w / 2 - 59, y: 300 - p.h, facing: 1 });
    }
    reset();
    position();
    // Laisser assez de vie au chef pour exercer les cinq issues sur
    // le même acteur, sans forcer le déclenchement de son observation.
    e.hp = e.maxHp = 100;
    game.invulnerable = 5;
    hitEnemy(e, 60);
    tick();
    for (let t = 0; t < 3 && e.rupture; t += dt) tick();
    check(e.form === 2 && e.read?.move === "light", "Lecture après fracture " + id);
    for (const action of ["impact", "parade", "sortie", "charge", "varier"]) {
      reset();
      position();
      e.hurtTimer = e.posture = e.postureBrokenTimer = 0;
      e.read ||= { move: "light", left: 2.2 };
      hitEnemy(e, 1, { heavy: action === "varier" });
      if (action === "varier") {
        check(!e.reversal && e.hurtTimer >= 0.9, "Variation " + id);
        breaks++;
        continue;
      }
      const r = e.reversal;
      check(r && r.left >= 0.85, "Annonce " + id);
      labels.add(r.label);
      for (let t = 0; t < 2 && r.left > 0.12; t += dt) tick();
      check(game.health === 100, "Dégâts précoces " + id);
      const before = game.perfectParries;
      if (action === "parade") performGuard();
      if (action === "sortie") {
        if (mission) p.y += 0.43;
        else if (r.low) p.y -= 36;
        else p.x = r.leftEdge - p.w - 8;
      }
      if (action === "charge") hitEnemy(e, 1, { heavy: true, charged: true });
      for (let t = 0; t < 0.25 && e.reversal; t += dt) tick();
      check(!e.reversal && !e.attack, "Riposte bloquée " + id);
      if (action === "impact") {
        check(game.health < 100 && game.health > 85, "Impact " + id);
        hits++;
      } else {
        check(game.health === 100 && e.hurtTimer >= 0.7, action + " " + id);
        if (action === "parade") {
          check(game.perfectParries > before, "Parade " + id);
          parries++;
        } else if (action === "sortie") escapes++;
        else breaks++;
      }
    }
    // Répéter un tir dès la fracture finale doit engager une riposte,
    // même si le sol déstabilise temporairement le chef à la réception.
    reset();
    position();
    game.invulnerable = 5;
    e.hurtTimer = e.posture = e.postureBrokenTimer = 0;
    hitEnemy(e, e.hp - 20, { ranged: true });
    tick();
    check(e.form === 3 && e.rupture?.watched === "shot", "Phase finale " + id);
    hitEnemy(e, 1, { ranged: true });
    check(e.rupture.answer, "Lecture du tir " + id);
    for (let t = 0; t < 3 && e.rupture; t += dt) tick();
    if (e.read) hitEnemy(e, 1, { ranged: true });
    check(e.reversal?.duration >= 0.86 && e.reversal.duration < 1.03, "Cadence finale " + id);
    hitEnemy(e, 1, { postureDamage: e.maxPosture });
    check(!e.reversal && e.postureBrokenTimer > 0, "Rupture de posture " + id);
    finalForms++;
  }
  for (const id of Object.keys(KageLevels.areas)) {
    setCurrentSideArea(id, null, true);
    fight(id);
  }
  for (const [i, m] of game.fps.missions.entries()) {
    if (!m.enemies.some(e => e.boss)) continue;
    enterFps(i, false);
    fight(m.id, m);
  }
  let falls = 0;
  for (const fps of [false, true]) {
    if (fps) enterFps(11, false);
    else {
      game.mode = "side";
      setCurrentSideArea("kai-forest-pass", null, true);
    }
    const area = fps ? currentMission() : game.side;
    const e = area.enemies.find(a => !a.ai.platformId);
    area.enemies = [e];
    const p = area.player;
    for (const blocked of [false, true]) {
      reset();
      const x = fps ? blocked ? 6.56 : 4.5 : blocked ? 340 : 480;
      Object.assign(e, { x, y: fps ? 2.5 : 300 - e.h, hp: 10, maxHp: 10, armGuard: 0 });
      if (fps) Object.assign(p, { x: x - 1, y: 2.5, angle: 0 });
      else {
        p.x = x - 32;
        area.litPlatforms = blocked ? [{ x: 368, y: 271, w: 42, h: 29, ownerPropId: "test" }] : [];
      }
      hitEnemy(e, 1, { heavy: true, charged: true, direction: 1 });
      const f = e.flight;
      check(f && e.reaction && !e.reaction.leg, "Projection");
      let peak = 0;
      for (let t = 0; t < 0.7 && e.flight; t += dt) {
        game.elapsed += dt;
        if (fps) updateFpsEnemies(area, dt);
        else updateSideEnemies(dt);
        peak = Math.max(peak, f.lift);
        if (fps) check(isWalkable(area.map, e.x, e.y, 0.26), "Mur traversé");
      }
      check(!e.flight && e.x > x && peak > 0.99 && Boolean(f.blocked) === blocked, "Réception " + fps + blocked);
      if (blocked) check(e.hurtTimer >= 0.45 && (fps || e.x + e.w <= 368), "Choc à la paroi");
      falls++;
    }
    e.legGuard = 1;
    hitEnemy(e, 1, { ranged: true });
    check(e.reaction?.leg && e.legGuard === 2, "Réaction à la jambe");
  }
  return { dt, bosses, labels: [...labels], hits, parries, escapes, breaks, finalForms, falls };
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
        window.answerProbe = { get game() { return game; }, currentMission, enterFps, setCurrentSideArea,
          hitEnemy, updateSideEnemies, updateFpsEnemies, drawReversal, performGuard, isWalkable };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100, timeout: 90000 });
    for (const dt of [0.033, 1 / 60]) {
      const result = await page.evaluate(exercise, dt);
      assert.equal(result.bosses, 12);
      assert.equal(result.labels.length, 5);
      assert.equal(result.parries, 12);
      console.log("Ripostes des chefs et projections OK", result);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})();
