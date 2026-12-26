"use strict";

// Servir le jeu puis lancer node tools/test-boss-phases-browser.cjs URL
const { chromium } = require("playwright");
const { existsSync } = require("node:fs");
const assert = require("node:assert/strict");

async function exercise(dt) {
  const { ctx, setCurrentSideArea, enterFps, currentMission, updateSideEnemies, updateFpsEnemies,
    drawBossMantle, sideStrikeBlocked, lineOfSight, hitEnemy } = window.phaseProbe;
  const check = (v, msg) => { if (!v) throw Error(msg); };
  KageSave.clear();
  await KageGame.start();
  const { game } = window.phaseProbe;
  game.settings.reducedMotion = dt < 0.02;
  const fighters = [];
  let marks = 0, transitions = 0;
  const signatures = new Set();
  function mantle(e) {
    ctx.resetTransform();
    ctx.clearRect(0, 0, 240, 240);
    drawBossMantle(e, 120, 166, 100);
    return ctx.getImageData(0, 0, 240, 240).data.filter((x, i) => i % 4 === 1 && x).length;
  }
  function duel(id, m = null) {
    const area = m || game.side;
    const e = area.enemies.find(enemy => enemy.boss);
    if (!e) return;
    area.enemies = [e];
    check(e.banner && !mantle(e), "Forme initiale " + id);
    const p = area.player;
    const tick = () => m ? updateFpsEnemies(m, dt) : updateSideEnemies(dt);
    const images = [];
    for (const form of [2, 3]) {
      Object.assign(game, { health: 100, transition: 0, engagementGrace: 0, invulnerable: 0 });
      if (m) Object.assign(p, { x: e.x - 1.65, y: e.y, angle: 0 });
      else Object.assign(p, { x: e.x + e.w / 2 - p.w / 2 - 60, y: 300 - p.h });
      const target = Math.max(1, Math.round(e.maxHp * (form === 2 ? 0.4 : 0.2)));
      hitEnemy(e, e.hp - target, { heavy: true });
      tick();
      const w = e.rupture;
      check(e.form === form && w?.marks.length && !e.attack, "Transition " + form + " " + id);
      signatures.add(w.spec.name);
      images.push(mantle(e));
      transitions++;
      const previous = e.scars?.length || 0;
      for (const point of w.marks) {
        check(m ? lineOfSight(m, e.x, e.y, point.x, point.y)
          : !sideStrikeBlocked(e.x + e.w / 2, point.x), "Rupture au-delà d'une paroi");
      }
      while (w.elapsed + dt < w.marks[0].impact) tick();
      check(game.health === 100 && (e.scars?.length || 0) === previous, "Impact précoce " + id);
      // Rejoindre la première marque ou s'écarter de toute la salve.
      if (form === 2) {
        const [spot] = w.marks;
        if (m) Object.assign(p, { x: spot.x, y: spot.y });
        else p.x = spot.x - p.w / 2;
      } else if (m) Object.assign(p, { x: 1.5, y: 1.5 });
      else p.x = e.x + e.w / 2 + 220;
      for (let i = 0; i < 3 / dt && e.rupture; i++) tick();
      check(!e.rupture && e.scars.length === previous + w.marks.length, "Sol " + id);
      check(form === 2 ? game.health < 100 && game.health > 87 : game.health === 100, "Dégâts " + id + " " + form);
    }
    check(images[0] && images[1] && images[0] !== images[1], "Silhouette identique " + id);
    marks += e.scars.length;
    const saved = KageSave.getBossRuntime(m ? e.placementId : e.sourceId);
    check(saved?.areaId === id && saved.form === 3, "Sauvegarde du secteur " + id);
    fighters.push({ id, hp: e.hp, placement: e.placementId, scars: JSON.stringify(e.scars) });
  }
  for (const id of Object.keys(KageLevels.areas)) {
    setCurrentSideArea(id, null, true);
    duel(id);
  }
  for (const m of game.fps.missions) {
    if (!m.enemies.some(e => e.boss)) continue;
    enterFps(game.fps.missions.indexOf(m), false);
    duel(currentMission().id, m);
  }
  await KageGame.start({ continue: true });
  const fresh = window.phaseProbe.game;
  for (const state of fighters) {
    const m = fresh.fps.missions.find(m => m.id === state.id);
    if (!m) setCurrentSideArea(state.id, null, true);
    const e = (m || fresh.side).enemies.find(e => e.placementId === state.placement);
    check(e && e.hp === state.hp && e.form === 3 && !e.rupture && JSON.stringify(e.scars) === state.scars,
      "Reprise " + state.id + " " + e?.hp + "/" + state.hp);
  }
  return { dt, bosses: fighters.length, signatures: signatures.size, transitions, marks };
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
        window.phaseProbe = { get game() { return game; }, ctx, currentMission, enterFps, setCurrentSideArea,
          hitEnemy, updateSideEnemies, updateFpsEnemies, sideStrikeBlocked, lineOfSight, drawBossMantle };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100, timeout: 90000 });
    for (const dt of [0.033, 1 / 60]) {
      const result = await page.evaluate(exercise, dt);
      assert.equal(result.bosses, 12);
      assert.equal(result.signatures, 12);
      assert.equal(result.transitions, 24);
      console.log("Phases, impacts et reprise OK", result);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})();
