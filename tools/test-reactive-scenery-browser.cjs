"use strict";

// Impacts dans le moteur, puis relecture de la sauvegarde. Aucun crochet
// de test supplémentaire dans le jeu distribué.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { game, SCENERY_MATERIAL, SCENERY_BURSTS, setCurrentSideArea, currentWorldProps,
    isReactiveDetail, sideSceneryTarget, breakScenery, updateSideProjectiles,
    enterFps, currentMission, fpsInteriorFor, currentFpsMaterialScheme, fpsAtlasBitmap,
    requestBitmap, isFpsWalkableCell, breakFpsScenery, lineOfSight, beginPlayerAttack, resolvePlayerAttack } = sceneTest;
  const check = (v, tag) => { if (!v) throw Error(tag); };
  const broken = game.brokenScenery;
  const results = { areas: 0, side: 0, missions: 0, fps: 0, bursts: 0, walls: 0 };
  const { side } = game;
  const score = game.score;
  const strike = () => {
    game.transition = game.attackCooldown = 0;
    game.stamina = 100;
    check(beginPlayerAttack("light"), "attaque légère");
    resolvePlayerAttack();
  };
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    setCurrentSideArea(id, null, true);
    const area = KageLevels.areas[id];
    const player = side.player;
    const props = currentWorldProps();
    const items = props.filter(p => isReactiveDetail(p, area));
    check(items.length, "aucun objet · " + id);
    results.areas++;
    for (const p of props.filter(p => !items.includes(p))) {
      breakScenery(p);
      check(!broken.has(p.id), "réserve, fond ou appui supprimé · " + p.id);
    }
    const originalEnemies = side.enemies;
    for (const item of items) {
      const x = item.x + item.width / 2;
      const burst = SCENERY_BURSTS[SCENERY_MATERIAL[item.file]];
      const before = broken.size;
      Object.assign(player, { facing: 1, x: x - player.w / 2, y: 300 - player.h });
      check(sideSceneryTarget(40)?.id === item.id, "inaccessible · " + item.id);
      const enemy = (dx, boss = false) => ({ x: x + dx - 8, w: 16, y: 265, h: 35, hp: 100,
        attack: 1, attackCooldown: 0, boss });
      const near = enemy(0), boss = enemy(0, true), far = enemy(180), blocked = enemy(50);
      side.enemies = [near, boss, far, blocked];
      area.portals.push({ type: "side", collision: "solidDoor", x: x + 24, blockWidth: 8 });
      game.settings.reducedMotion = Boolean(results.side % 2);
      side.particles = [];
      if (results.side === 0) {
        side.enemies = [];
        const shot = (start, vx, y) => {
          side.projectiles = [{ x: start, y, targetY: y, vx, life: 1, damage: 1 }];
          updateSideProjectiles(0.2);
        };
        shot(x + 50, -350, 282);
        shot(x - 50, 350, 200);
        check(!broken.has(item.id), "tir en hauteur ou à travers une porte");
        shot(x - 50, 350, 282);
      } else if (results.side === 1) {
        side.enemies = [];
        strike();
      } else {
        breakScenery(item);
        check(near.attack === (burst ? 0 : 1) && near.hp === 100, "interruption · " + item.id);
        check(boss.attack && far.attack && blocked.attack, "rayon, porte ou boss · " + item.id);
      }
      area.portals.pop();
      check(!game.settings.reducedMotion || !side.particles.length, "mouvement réduit");
      near.attack = 1;
      breakScenery(item);
      check(near.attack && broken.has(item.id) && broken.size === before + 1, "impact unique · " + item.id);
      results.side++;
      if (burst) results.bursts++;
    }
    side.enemies = originalEnemies;
  }
  check(game.score === score && !game.openedSupplyIds.size, "gain indu");
  await Promise.all(["feudal", "contemporary", "cyber"].map(id => requestBitmap(fpsAtlasBitmap(id)).decode()));
  for (let i = 0; i < game.fps.missions.length; i++) {
    enterFps(i, false);
    const mission = currentMission();
    const interior = fpsInteriorFor(mission, currentFpsMaterialScheme());
    const items = interior.props.filter(p => SCENERY_MATERIAL[p.file]);
    check(items.length, "intérieur vide · " + mission.id);
    const p = mission.player;
    results.missions++;
    for (const item of items) {
      let clear, wall;
      for (let k = 0; k < 32; k++) {
        const angle = k * Math.PI / 16;
        for (const r of [1.1, 1.8, 2.2]) {
          const x = item.x - r * Math.cos(angle), y = item.y - r * Math.sin(angle);
          if (!isFpsWalkableCell(mission.map[Math.floor(y)]?.[Math.floor(x)])) continue;
          if (!lineOfSight(mission, x, y, item.x, item.y)) wall = { x, y, angle };
          else if (r === 1.1) clear = { x, y, angle };
        }
      }
      check(clear, "aucun angle de frappe · " + item.id);
      if (wall) {
        Object.assign(p, wall);
        breakFpsScenery(mission, 2.3);
        check(!broken.has(item.id), "tir à travers un mur · " + item.id);
        results.walls++;
      }
      Object.assign(p, clear);
      p.angle += Math.PI;
      const active = mission.enemies;
      mission.enemies = [];
      if (item === items[0]) {
        game.transition = game.attackCooldown = 0;
        game.ammo = 2;
        KageGame.ranged();
        check(game.ammo === 1, "tir · " + item.id);
      } else if (item === items[1]) strike();
      else breakFpsScenery(mission, 1.2);
      mission.enemies = active;
      p.angle = clear.angle;
      breakFpsScenery(mission, 0.9);
      breakFpsScenery(mission, 1.2, { x: (p.x + item.x) / 2, y: (p.y + item.y) / 2 });
      check(!broken.has(item.id), "dos, portée ou adversaire devant · " + item.id);
      breakFpsScenery(mission, 1.2);
      check(broken.has(item.id), "visée · " + item.id);
      results.fps++;
      if (SCENERY_BURSTS[SCENERY_MATERIAL[item.file]]) results.bursts++;
    }
  }
  check(broken.size === results.side + results.fps, "identifiants en double");
  await KageGame.start({ continue: true });
  const restored = sceneTest.game.brokenScenery;
  check([...broken.keys()].every(id => restored.get(id) === -1), "reprise sans répéter la détonation");
  return results;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.sceneTest = { get game(){return game}, SCENERY_MATERIAL, SCENERY_BURSTS,
          setCurrentSideArea, currentWorldProps, isReactiveDetail, sideSceneryTarget, breakScenery,
          updateSideProjectiles, enterFps, currentMission, fpsInteriorFor, currentFpsMaterialScheme,
          fpsAtlasBitmap, requestBitmap, isFpsWalkableCell, breakFpsScenery, lineOfSight,
          beginPlayerAttack, resolvePlayerAttack };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.deepEqual([report.areas, report.side, report.missions, report.fps, report.bursts], [28, 119, 17, 183, 148]);
    assert.ok(report.walls > 0);
    console.log("Décors réactifs OK", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
