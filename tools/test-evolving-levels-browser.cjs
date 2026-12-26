"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit(dt) {
  const { start, attack, heavy, debug } = KageGame;
  const { input, currentSidePlatforms, setCurrentSideArea, updateHearthGuide,
    enterFps, currentMission, isFpsWalkableCell, fpsInteriorFor, currentFpsMaterialScheme,
    fpsAtlasBitmap, requestBitmap, collectFpsCache, lineOfSight, breakFpsScenery, drawFps } = levelsTest;
  await start();
  const g = levelsTest.game;
  g.settings.reducedMotion = dt > 0.03;
  const check = (v, tag) => { if (!v) throw Error(tag); };
  function journal(expected) {
    const { bridges, walls } = KageGame.campaignSnapshot().passages;
    check(bridges.length === 14 && walls.length === 17
      && [...bridges, ...walls].filter(p => p.open).length === expected, "décompte des passages");
  }
  journal(0);
  const report = { guides: 0, fragments: 0, crossings: 0, passages: 0, savings: [], caches: 0 };
  const { side } = g;
  const p = side.player;
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    const area = KageLevels.areas[id];
    setCurrentSideArea(id, null, true);
    side.enemies = [];
    check(!currentSidePlatforms().some(s => s.hearth), id + " · accès avant le foyer");
    const cp = area.checkpoints[0];
    Object.assign(p, { x: cp.x - p.w / 2, y: 300 - p.h, grounded: true });
    g.transition = 0;
    debug.step(dt);
    const guide = side.guide;
    check(guide?.target && g.consumedCheckpointIds.has(cp.id), id + " · grue absente");
    report.guides++;
    if (guide.target.kind === "fragment") {
      report.fragments++;
      guide.target.taken = true;
      updateHearthGuide(side, dt);
      check(guide.target?.id === area.supply.id, id + " · seconde destination");
    }
    check(guide.target?.id === area.supply.id, id + " · réserve absente");
    g.takenPickupIds.add(area.supply.id);
    updateHearthGuide(side, dt);
    check(!guide.target, id + " · réserve déjà prise");
    const deck = currentSidePlatforms().find(s => s.hearth);
    if (!deck) continue;
    const left = area.platforms.find(s => s.x + s.w === deck.x);
    const right = area.platforms.find(s => s.x === deck.x + deck.w);
    check(left && right && deck.y + deck.h <= 300 - p.h, id + " · appuis ou hauteur libre");
    for (const direction of [1, -1]) {
      const first = direction === 1 ? left : right;
      const center = direction === 1 ? deck.x - 20 : deck.x + deck.w + 20;
      Object.assign(p, { x: center - p.w / 2, y: first.y - p.h, vx: 0, vy: 0, grounded: true });
      const key = direction === 1 ? "d" : "a";
      input.keys.add(key);
      for (let t = 0; t < 6 && (p.x + p.w / 2 - center) * direction < deck.w + 40; t += dt) {
        debug.step(dt);
        check(p.grounded && Math.abs(p.y + p.h - deck.y) <= 3, id + " · rupture du tablier");
      }
      input.keys.delete(key);
      check((p.x + p.w / 2 - center) * direction >= deck.w + 40, id + " · franchissement");
      report.crossings++;
    }
    Object.assign(p, { x: deck.x - 26, y: 300 - p.h, vx: 0, vy: 0, grounded: true });
    input.keys.add("d");
    for (let t = 0; t < (deck.w + 60) / 112; t += dt) {
      debug.step(dt);
      check(p.y + p.h === 300, id + " · passage inférieur");
    }
    input.keys.delete("d");
    check(p.x > deck.x + deck.w, id + " · rue impraticable");
  }

  journal(14);
  await Promise.all(["feudal", "contemporary", "cyber"].map(k => requestBitmap(fpsAtlasBitmap(k)).decode()));
  const inside = m => fpsInteriorFor(m, currentFpsMaterialScheme());
  const ids = m => inside(m).props.map(p => p.id).join(",");
  const labels = new Map();
  for (const [i, m] of g.fps.missions.entries()) {
    enterFps(i, false);
    check(currentMission() === m && m.breach, m.id);
    m.enemies = [];
    const { x, y, id } = m.breach;
    const open = (a, b) => isFpsWalkableCell(m.map[b]?.[a]);
    const dx = +open(x + 1, y), dy = +open(x, y + 1);
    check(dx + dy === 1 && open(x - dx, y - dy) && !open(x, y), "cloison · " + id);
    const a = x - dx, b = y - dy, c = x + dx, d = y + dy;
    const visible = () => lineOfSight(m, a + 0.5, b + 0.5, c + 0.5, d + 0.5);
    function distance() {
      const queue = [[a, b, 0]], seen = new Set();
      for (const [u, v, n] of queue) {
        if (u === c && v === d) return n;
        const key = u + "," + v;
        if (seen.has(key) || !open(u, v)) continue;
        seen.add(key);
        for (const [i, j] of [[1,0],[0,1],[-1,0],[0,-1]]) queue.push([u + i, v + j, n + 1]);
      }
    }
    const before = distance();
    check(!visible() && before > 2, id + " · détour initial");
    labels.set(m.id, ids(m));
    function takeCache() {
      const { x, y, shortcut, id } = m.detour;
      const previous = { ...m.player };
      const ash = KageSave.load().currencies.yomiAsh;
      Object.assign(m.player, { x, y });
      collectFpsCache(m);
      collectFpsCache(m);
      check(open(shortcut.x, shortcut.y) && g.takenPickupIds.has(id)
        && KageSave.load().currencies.yomiAsh === ash + 1, id + " · cache et paiement unique");
      Object.assign(m.player, previous);
    }
    if (m.detour && g.settings.reducedMotion) takeCache();
    Object.assign(m.player, { x: a + 0.5, y: b + 0.5, angle: Math.atan2(dy, dx) });
    Object.assign(g, { transition: 0, attackCooldown: 0, attackTimer: 0, stamina: 100, comboTimer: 0 });
    drawFps();
    check(inside(m).fracture, id + " · fissure manquante");
    breakFpsScenery(m, 0.35, null, true);
    m.player.angle += Math.PI;
    breakFpsScenery(m, 2, null, true);
    m.player.angle -= Math.PI;
    breakFpsScenery(m, 2, m.player, true);
    check(attack(), id + " · coup léger");
    for (let t = 0; t < 1; t += dt) debug.step(dt);
    check(!open(x, y) && heavy(), id + " · coup lourd");
    for (let t = 0; t < 1; t += dt) debug.step(dt);
    check(g.brokenScenery.has(id) && distance() === 2 && visible(), id + " · ouverture");
    report.savings.push(before - 2);
    check(ids(m) === labels.get(m.id), id + " · mobilier déplacé");
    if (m.detour) {
      if (!g.settings.reducedMotion) takeCache();
      check(ids(m) === labels.get(m.id), id + " · cumul des raccourcis");
      report.caches++;
    }
    input.keys.add("w");
    for (let t = 0; t < 0.88; t += dt) debug.step(dt);
    input.keys.delete("w");
    check(Math.floor(m.player.x) === c && Math.floor(m.player.y) === d, id + " · traversée FPS");
    check(!m.purified, id + " · sceau acquis sans autel");
    report.passages++;
  }
  journal(31);
  await start({ continue: true });
  journal(31);
  const restored = levelsTest.game;
  for (const m of restored.fps.missions) {
    const { x, y, id } = m.breach;
    check(m.map[y][x] === "0" && restored.brokenScenery.has(id), id + " · reprise");
    if (m.detour) {
      const gate = m.detour.shortcut;
      check(m.map[gate.y][gate.x] === "0" && restored.takenPickupIds.has(m.detour.id), id + " · reprise du coffre");
    }
  }
  for (const area of Object.values(KageLevels.areas)) {
    setCurrentSideArea(area.id, null, true);
    check(restored.side.guide && Boolean(restored.side.litPlatforms) === Boolean(levelsTest.HEARTH_SPANS[area.id]),
      area.id + " · reprise du foyer");
  }
  KageGame.openCampaign();
  check(document.getElementById("passage-count").textContent.includes("31/31 · 100 %"), "journal du refuge");
  return report;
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
        window.levelsTest = { get game(){ return game; }, input, currentSidePlatforms, HEARTH_SPANS,
          setCurrentSideArea, updateHearthGuide, enterFps, currentMission, isFpsWalkableCell, fpsInteriorFor,
          currentFpsMaterialScheme, fpsAtlasBitmap, requestBitmap, collectFpsCache, lineOfSight,
          breakFpsScenery, drawFps };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    const first = await page.evaluate(audit, 1 / 60);
    assert.deepEqual(await page.evaluate(audit, 0.033), first);
    assert.deepEqual(errors, []);
    assert.deepEqual([first.guides, first.fragments, first.crossings, first.passages, first.caches], [28, 21, 28, 17, 7]);
    console.log("Foyers et passages à 60 Hz et à 33 ms avec mouvement réduit", first);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
