"use strict";

// Servir le jeu puis lancer node tools/test-living-arenas-browser.cjs URL
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function exercise(dt) {
  const { setCurrentSideArea, enterFps, currentMission, hitEnemy, liveBanner, updateBanner,
    updateSideEnemies, updateFpsEnemies, updateSideProjectiles, breakFpsScenery, volleyConnects,
    bossStrikeTerrain, sideStrikeBlocked, lineOfSight, drawWarBanner, ctx } = window.arenaProbe;
  const check = (v, msg) => { if (!v) throw Error(msg); };
  KageSave.clear();
  await KageGame.start();
  const { game } = window.arenaProbe;
  game.settings.reducedMotion = dt < 0.02;
  const destroyed = [];
  const labels = new Set();
  const initialKills = game.kills;
  const image = banner => {
    ctx.resetTransform();
    ctx.clearRect(0, 0, 128, 128);
    drawWarBanner(banner, 64, 110, 1);
    return ctx.getImageData(0, 0, 128, 128).data.filter((x, i) => i % 4 === 0 && x > 0).length;
  };
  function prepare(e, type) {
    Object.assign(game, { health: 100, engagementGrace: 0, transition: 0, invulnerable: 0, playerStagger: 0 });
    hitEnemy(e, 1, { heavy: type === 1, ranged: type === 2 });
    hitEnemy(e, 1, { heavy: type === 1, ranged: type !== 1 });
    Object.assign(e, { attack: 0, attackCooldown: 0, strikeIndex: 1, hurtTimer: 0,
      knockbackVx: 0, knockbackX: 0, knockbackY: 0 });
    return ["SCEAU", "RUPTURE", "TRAIT"][type];
  }
  function duel(e, tick, expected) {
    const b = liveBanner(e);
    const resting = image(b);
    for (let i = 0; i < 2 / dt && !e.attackHitApplied; i++) tick();
    check(e.attackHitApplied && b.attack > 1 && b.label === expected, b.id + " " + b.label + " / " + expected);
    labels.add(expected);
    check(image(b) !== resting, "Aucune évolution visible");
    check(e.attackCooldown > b.attack, "Chevauchement des attaques");
    game.invulnerable = 0;
  }
  for (const area of Object.values(KageLevels.areas)) {
    setCurrentSideArea(area.id, null, true);
    const e = game.side.enemies.find(enemy => enemy.boss);
    if (!e) continue;
    const b = liveBanner(e);
    const x = e.x + e.w / 2;
    check(b && b.y === 300 && !sideStrikeBlocked(b.x, x), area.id + " hors sol ou isolé");
    check(!area.props.some(o => o.layer === "world" && b.x > o.x - 8 && b.x < o.x + o.width + 8),
      area.id + " recouvrement");
    const p = game.side.player;
    game.side.enemies = [e];
    e.facing = Math.sign(x - b.x);
    Object.assign(p, { x: x + e.facing * 36 - p.w / 2, y: 300 - p.h });
    const expected = prepare(e, destroyed.length % 3);
    duel(e, () => updateSideEnemies(dt), expected);
    const hp = game.health;
    const score = game.score;
    check(volleyConnects(b), "Tir sans cible");
    if (expected === "TRAIT") p.y -= 48;
    else p.x += 47;
    check(!volleyConnects(b), "Esquive impossible");
    if (destroyed.length === 0) {
      p.x -= 47;
      updateBanner(e, b.duration);
      check(game.health < hp, "Sceau sans impact");
    } else if (destroyed.length === 1) {
      updateBanner(e, b.duration);
      check(game.health === hp, "Impact hors du cercle");
    } else if (destroyed.length === 2) {
      p.y += 48;
      p.facing = Math.sign(b.x - p.x - p.w / 2);
      game.playerStagger = 0;
      const parries = game.perfectParries;
      updateBanner(e, b.duration - 0.1);
      KageGame.guard(true);
      updateBanner(e, 0.11);
      check(game.perfectParries === parries + 1 && !liveBanner(e) && e.hurtTimer > 0, "Parade du trait");
      KageGame.releaseGuard();
      game.guardTimer = game.parryTimer = 0;
    }
    if (area.id === "castle-donjon") {
      // Le brasero dans l'axe cède. La bannière dans le dos reste debout.
      const fire = area.props.find(o => o.file === "brasero-fer" && o.x > x);
      e.bossStrike = { direction: 1, end: x + 120, safe: 0 };
      bossStrikeTerrain(e, {});
      check(game.brokenScenery.has(fire.id) && liveBanner(e), "Axe de la frappe");
    }
    const direction = Math.sign(x - b.x);
    game.side.projectiles = [{ x: b.x - direction * 24, y: 270, targetY: 270,
      vx: direction * 420, life: 0.25, damage: 1 }];
    updateSideProjectiles(0.08);
    check(!liveBanner(e) && image(b) < 280, "Étendard non détruit dans " + area.id);
    check(game.score === score && game.side.enemies.length === 1, "Objectif ou score parasite");
    destroyed.push(b.id);
  }
  for (const index of [1, 4]) {
    enterFps(index, false);
    const m = currentMission(), p = m.player;
    const e = m.enemies.find(enemy => enemy.boss), b = liveBanner(e);
    check(m.map[Math.floor(b.y)][Math.floor(b.x)] === "0", "Étendard dans un mur");
    const initialMap = m.map.join("");
    m.enemies = [e];
    Object.assign(p, { x: e.x - 0.7, y: e.y });
    const expected = prepare(e, index === 1 ? 2 : 1);
    e.ai.heading = Math.PI;
    duel(e, () => updateFpsEnemies(m, dt), expected);
    check(volleyConnects(b, m), "Visée FPS");
    p.y += 1;
    check(!volleyConnects(b, m), "Esquive FPS");
    // Viser d'abord à travers un mur, puis depuis l'angle libre.
    const aim = () => {
      p.angle = Math.atan2(b.y - p.y, b.x - p.x);
      breakFpsScenery(m, 30, null);
    };
    Object.assign(p, { x: 1.5, y: 1.5 });
    check(!lineOfSight(m, p.x, p.y, b.x, b.y), "Témoin non occulté");
    aim();
    check(liveBanner(e), "Casse derrière un mur");
    Object.assign(p, { x: b.x - 1, y: b.y });
    if (index === 1) aim();
    else {
      e.ai.heading = Math.atan2(b.y - e.y, b.x - e.x);
      bossStrikeTerrain(e, { reach: 3.8, aimWidth: 0.38 }, m);
    }
    check(!liveBanner(e) && b.attack === 0 && e.hurtTimer > 0, "Renfort encore actif");
    check(m.map.join("") === initialMap && m.enemies.length === 1, "Géométrie ou effectif modifié");
    destroyed.push(b.id);
  }
  check(game.kills === initialKills, "Votre renfort compte comme une victime");
  await KageGame.start({ continue: true });
  check(destroyed.every(id => window.arenaProbe.game.brokenScenery.has(id)), "Casse perdue après reprise");
  return { dt, arenas: new Set(destroyed).size, labels: [...labels] };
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
        window.arenaProbe = { get game() { return game; }, ctx, currentMission, enterFps, setCurrentSideArea,
          liveBanner, updateBanner, hitEnemy, updateSideEnemies, updateFpsEnemies, updateSideProjectiles,
          breakFpsScenery, volleyConnects, bossStrikeTerrain, sideStrikeBlocked, lineOfSight, drawWarBanner };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100, timeout: 90000 });
    for (const dt of [0.033, 1 / 60]) {
      const result = await page.evaluate(exercise, dt);
      assert.equal(result.arenas, 12);
      assert.equal(result.labels.length, 3);
      console.log("Arènes, renforts et sauvegarde OK", result);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
