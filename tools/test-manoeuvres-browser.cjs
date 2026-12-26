"use strict";

// Servir le jeu puis lancer node tools/test-manoeuvres-browser.cjs URL
const { chromium } = require("playwright");
const { existsSync } = require("node:fs");
const assert = require("node:assert/strict");

async function exercise(dt) {
  const { setCurrentSideArea, enterFps, currentMission, updateSideEnemies, updateFpsEnemies,
    alertNearbyAlly, vaultPath, damagePlayer, isWalkable, canOccupySideEnemy, ESCORTS } = window.partyProbe;
  const check = (v, msg) => { if (!v) throw Error(msg); };
  KageSave.clear();
  await KageGame.start();
  const { game } = window.partyProbe;
  game.settings.reducedMotion = dt < 0.02;
  let a, b, p, area, mission, peak = 0, angle = 0;
  const orders = new Set();
  function place(id, x, offsets = [71, 135]) {
    const fps = typeof id === "number";
    if (fps) enterFps(id, false);
    else {
      game.mode = "side";
      setCurrentSideArea(id, null, true);
    }
    mission = fps ? currentMission() : null;
    area = mission || game.side;
    area.enemies = area.enemies.filter(e => !e.boss && !e.ai.platformId).slice(0, 2);
    [a, b] = area.enemies;
    p = area.player;
    if (fps) Object.assign(p, { x, y: 2.48, angle: 0 });
    else Object.assign(p, { x: x - p.w / 2, y: 300 - p.h, grounded: true, facing: 1 });
    Object.assign(game, { health: 100, transition: 0, engagementGrace: 0, invulnerable: 0 });
    area.enemies.forEach((e, i) => {
      Object.assign(e, { x: fps ? x + 1.55 + i * 0.82 : x + offsets[i] - e.w / 2,
        y: fps ? p.y + (i ? 0.42 : -0.25) : 300 - e.h, hp: 6, maxHp: 6,
        attack: 0, attackCooldown: 0, behaviorFamily: "melee", facing: offsets[i] < 0 ? 1 : -1,
        order: null, regroup: 0, hurtTimer: 0 });
      Object.assign(e.ai, { state: "pursue", sight: 300, heading: Math.PI, targetVisible: true,
        memoryTime: 1, lastKnownX: p.x, lastKnownY: p.y });
    });
  }
  function advance(time) {
    for (let t = 0; t < time; t += dt) {
      if (mission) updateFpsEnemies(mission, dt);
      else updateSideEnemies(dt);
      game.elapsed += dt;
      const windups = area.enemies.filter(e => e.attack > 0 && !e.attackHitApplied);
      check(windups.length <= 1, "Deux attaques simultanées");
      for (const e of area.enemies) {
        if (e.order) orders.add(e.order.kind);
        if (mission) check(isWalkable(mission.map, e.x, e.y, 0.18), "Ennemi dans un mur");
        else peak = Math.max(peak, 300 - e.y - e.h);
      }
    }
  }
  place("kai-forest-pass", 335);
  const old = area.litPlatforms;
  area.litPlatforms = [{ x: 300, y: 247, w: 80, h: 10 }];
  check(!vaultPath(a, p), "Arc à travers un plafond");
  area.litPlatforms = old;
  advance(0.65);
  check(a.order?.kind === "vault" && !canOccupySideEnemy(b, a.order.end - b.w / 2), "Réservation de la réception");
  advance(0.64);
  check(peak > 60 && a.x < p.x && a.y + a.h === 300 && a.order?.kind === "pincer", "Réception du revers");
  place("bamboo-hollow-path", 1520, [58, -100]);
  advance(0.24);
  check([a, b].every(e => e.order?.kind === "pincer"), "Tenaille latérale");
  advance(1.7);
  place("cyber-shogun-core", 1410, [51, 136]);
  const start = a.x;
  a.hp = 2;
  advance(0.37);
  check(a.x > start && a.fellBack && b.order?.kind === "cover", "Relève du blessé");
  place("kurokawa-back-street", 1406, [-23, 100]);
  area.village.stage = 1;
  area.village.guard.x = 1460;
  function hit() {
    game.invulnerable = 0;
    damagePlayer(10, { attacker: a, mode: mission ? "fps" : "side", direction: 1 });
  }
  hit();
  check(game.health === 100 && a.hp === 6 && a.hurtTimer > 0 && game.watchCover?.label === "GUETTEUR",
    "Couverture de dos par le guetteur");
  hit();
  check(game.health < 100, "Délai du guetteur");
  place("kai-forest-pass", 335);
  advance(0.1);
  a.hurtTimer = 0.3;
  advance(0.12);
  check(!a.order && a.y + a.h === 300 && a.x > p.x, "Interruption de l’appel avant le saut");
  place("kai-forest-pass", 335);
  a.ai.memoryTime = b.ai.memoryTime = 0;
  b.ai.state = "patrol";
  const secondX = b.x;
  alertNearbyAlly(a);
  advance(0.45);
  check(b.x === secondX && b.order?.kind === "ambush", "Attente du second combattant en 2D");
  advance(0.54);
  check(b.x < secondX, "Sortie d’embuscade en 2D");
  setCurrentSideArea(game.fps.missions[11].sourceAreaId || "kurokawa-back-street", null, true);
  game.side.village.stage = 1;
  place(11, 3.9);
  check(mission.watch, "Transfert de la protection du guetteur en FPS");
  advance(1.86);
  angle = Math.abs(Math.atan2(b.y - p.y, b.x - p.x) - Math.atan2(a.y - p.y, a.x - p.x));
  check(angle > 1.4 && orders.has("flank"), "Débordement FPS");
  game.health = 30;
  hit();
  check(game.health < 30, "Délai commun du relais après une transition");
  game.health = 30;
  game.elapsed = game.watchReady + 0.1;
  hit();
  check(game.health === 30 && game.watchCover?.fps && a.hurtTimer > 0, "Sceau du relais");
  place(11, 3.9);
  a.ai.memoryTime = b.ai.memoryTime = 0;
  b.ai.state = "patrol";
  const x = b.x;
  alertNearbyAlly(a, mission);
  advance(0.46);
  check(b.x === x && b.order?.kind === "ambush", "Attente du second combattant");
  advance(0.52);
  check(b.x !== x, "Sortie d’embuscade");
  place(11, 3.9);
  const d = Math.hypot(a.x - p.x, a.y - p.y);
  a.hp = 2;
  advance(0.25);
  check(a.order?.kind === "retreat" && Math.hypot(a.x - p.x, a.y - p.y) > d, "Repli FPS");
  let rescues = 0;
  for (const [i, m] of game.fps.missions.entries()) {
    if (!m.rescue) continue;
    setCurrentSideArea(m.sourceAreaId, null, true);
    game.side.village.stage = 0;
    enterFps(i, false);
    mission = m;
    a = m.enemies.find(e => !e.boss);
    Object.assign(a, { x: m.player.x + 0.05, y: m.player.y });
    Object.assign(game, { elapsed: game.watchReady + 0.1, health: 30, engagementGrace: 0 });
    hit();
    check(game.health < 30, "Lanterne éteinte " + m.sourceAreaId);
    game.takenPickupIds.add(m.lanterns[0].id);
    game.health = 30;
    hit();
    check(game.health === 30 && game.watchCover?.label === "LANTERNE", "Lanterne " + m.sourceAreaId);
    rescues++;
  }
  check(rescues === 5, "Sauvetages");
  place("kai-forest-pass", 335, [38, 95]);
  game.elapsed = game.watchReady + 0.1;
  game.health = 30;
  area.escort = { phase: "fight", actor: { x: 315 }, route: ESCORTS[0] };
  hit();
  check(game.health === 30 && game.watchCover?.label === "NAO", "Interception de l’escorte");
  game.elapsed = game.watchReady + 0.1;
  area.escort = null;
  area.village.stage = 2;
  area.village.guard.x = 315;
  game.health = 90;
  hit();
  check(game.health < 90, "Coup frontal au-dessus du seuil d’assistance");
  area.village.stage = 2;
  game.health = 30;
  hit();
  check(game.health === 30 && Math.abs(game.watchReady - game.elapsed - 9) < 0.01,
    "Soutien accéléré du relais restauré " + [game.health, game.watchReady, game.elapsed, area.village.stage]);
  return { dt, orders: [...orders], peak, angle: Math.round(angle * 180 / Math.PI), rescues };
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
        window.partyProbe = { get game() { return game; }, currentMission, enterFps, setCurrentSideArea,
          updateSideEnemies, updateFpsEnemies, alertNearbyAlly, vaultPath, damagePlayer, isWalkable,
          canOccupySideEnemy, ESCORTS };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100, timeout: 90000 });
    for (const dt of [0.033, 1 / 60]) {
      const result = await page.evaluate(exercise, dt);
      assert.equal(result.orders.length, 6);
      console.log("Manœuvres et soutien OK", result);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})();
