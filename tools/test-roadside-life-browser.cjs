"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { ctx, game, setCurrentSideArea, updateRoadsideLife, drawRoadsideLife,
    sideStrikeBlocked, currentWorldProps, currentAtmosphere, breakScenery, fpsAtlasBitmap, requestBitmap, makeFpsMission,
    updateLampWings, fpsInteriorFor, currentFpsMaterialScheme, isFpsWalkableCell, drawFpsSceneObjects } = window.lifeProbe;
  const check = (v, message) => { if (!v) throw Error(message); };
  const stats = { areas: 0, routes: 0, elevated: 0, kinds: {}, interiors: 0, swarms: 0, courts: 0 };
  const side = game.side;
  const advance = n => { for (let i = 0; i < n; i++) updateRoadsideLife(side, 1 / 60); };
  for (const area of Object.values(KageLevels.areas)) {
    check(setCurrentSideArea(area.id, "campaignWest", true), area.id);
    stats.areas++;
    const routes = side.roadside;
    check(routes.length >= 3, area.id + " vide");
    const props = currentWorldProps().filter(p => p.layer !== "back");
    for (const actor of routes) {
      const { kind, left, right, y } = actor;
      const label = area.id + " " + kind;
      stats.routes++;
      stats.kinds[kind] = (stats.kinds[kind] || 0) + 1;
      if (y < 300) stats.elevated++;
      check([...area.platforms, ...area.groundSegments].some(p => p.visual !== false && p.y === y &&
        p.x <= left - 6 && p.x + p.w >= right + 6), label + " hors sol");
      if (y === 300) check(!props.some(p => p.x <= right + 10 && p.x + p.width >= left - 10), label + " contre un décor");
      for (const compatibility of [true, false]) {
        game.campaignCompatibilityMode = compatibility;
        check(!sideStrikeBlocked(left - 8, right + 8), label + " traverse une porte");
      }
      side.cameraX = Math.max(0, actor.x - 320);
      ctx.save();
      ctx.translate(-side.cameraX, 0);
      drawRoadsideLife(side);
      ctx.restore();
    }
    const before = JSON.stringify([side.enemies, side.pickups, game.score, game.health]);
    side.player.x = -500;
    advance(180);
    for (const actor of routes) {
      const { kind, left, right } = actor;
      check(actor.x >= left && actor.x <= right, area.id + " sortie de piste");
      if (!["moth", "egret", "raven"].includes(kind)) check(actor.stride > 0, area.id + " pas immobile");
      side.player.x = actor.x - 11;
      const previous = actor.x;
      game.attackTimer = 0.3;
      advance(35);
      check(actor.alarm > 0 && actor.lift > 0.9, area.id + " réaction " + kind);
      if (kind === "watch" || kind === "drone") check(actor.x === previous && actor.facing < 0, area.id + " ronde");
      else check(actor.x >= previous && actor.x <= right, area.id + " sens de fuite");
      game.attackTimer = 0;
      side.player.x = -500;
      advance(205);
      check(actor.lift === 0 && !actor.alarm, area.id + " retour au calme");
    }
    check(JSON.stringify([side.enemies, side.pickups, game.score, game.health]) === before, area.id + " gameplay modifié");
    const still = JSON.stringify(routes);
    game.settings.reducedMotion = true;
    advance(120);
    check(JSON.stringify(routes) === still, area.id + " mouvement réduit");
    game.settings.reducedMotion = false;
  }

  setCurrentSideArea("fields-drowned-paddies", "campaignWest", true);
  side.player.x = -500;
  const birds = side.roadside.find(a => a.kind === "egret");
  for (let i = 0; i < 1200 && !birds.alarm; i++) {
    currentAtmosphere().advance(1 / 60, () => {});
    advance(1);
  }
  check(birds.alarm > 0, "Aigrettes indifférentes à l’orage");
  setCurrentSideArea("bamboo-moon-clearing", "campaignWest", true);
  side.player.x = -500;
  side.enemies = [];
  const lamp = currentWorldProps().find(p => p.file === "votive-lanterns" && p.x === 2188);
  breakScenery(lamp);
  check(game.sceneryFires.has(lamp.id), "Les lanternes ne brûlent pas");
  advance(1);
  check(side.roadside.find(a => a.kind === "raven").alarm > 0, "Corbeaux indifférents au feu");
  check(!side.roadside.find(a => a.kind === "fox").alarm, "Le feu alerte un animal trop éloigné");
  game.sceneryFires.clear();

  game.mode = "fps";
  await Promise.all(["feudal", "contemporary", "cyber"].map(id => requestBitmap(fpsAtlasBitmap(id)).decode()));
  for (const [i, mission] of game.fps.missions.entries()) {
    game.fps.current = i;
    const interior = fpsInteriorFor(mission, currentFpsMaterialScheme());
    const { wings } = interior;
    check(wings.length > 0, mission.id + " sans essaim");
    stats.interiors++;
    stats.swarms += wings.length;
    for (const group of wings) {
      check(group.lit && isFpsWalkableCell(mission.map[Math.floor(group.y)][Math.floor(group.x)]), mission.id + " hors grille");
      check(!interior.props.some(p => Math.hypot(group.x - p.x, group.y - p.y) < 0.8), mission.id + " contre un objet");
    }
    const first = wings[0];
    Object.assign(mission.player, { x: first.x, y: first.y });
    updateLampWings(mission, 0.25);
    check(first.spread === 1, mission.id + " dispersion");
    const scene = { ...interior, wings: [first], props: [] };
    const camera = { x: first.x - 2, y: first.y, angle: 0 };
    const pixels = distance => {
      game.fps.zBuffer.fill(distance);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, 640, 360);
      drawFpsSceneObjects(scene, camera, [], mission);
      return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data.some((v, j) => j % 4 !== 3 && v > 0);
    };
    check(pixels(8) && !pixels(1), mission.id + " occultation");
    game.settings.reducedMotion = true;
    const time = first.time;
    updateLampWings(mission, 0.5);
    check(first.time === time && !pixels(8), mission.id + " mouvement réduit");
    game.settings.reducedMotion = false;
  }
  game.fps.current = 0;
  const courts = [...KageLevels.duelArenas, ...[...KageLevels.oaths, ...KageLevels.alliances,
    ...KageLevels.bossRush].map(fight => fight.court)];
  for (const court of courts) {
    const mission = game.fps.missions[0] = makeFpsMission(0, new Set(), { ...court, altar: court.boss, enemies: [] });
    check(!fpsInteriorFor(mission, currentFpsMaterialScheme()).wings.length, "Arène encombrée");
    stats.courts++;
  }
  return stats;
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
        window.lifeProbe = { ctx, game, setCurrentSideArea, updateRoadsideLife, drawRoadsideLife,
          sideStrikeBlocked, currentWorldProps, currentAtmosphere, breakScenery, fpsAtlasBitmap, requestBitmap, makeFpsMission,
          updateLampWings, fpsInteriorFor, currentFpsMaterialScheme, isFpsWalkableCell, drawFpsSceneObjects };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    const stats = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.equal(stats.areas, 28);
    assert.equal(stats.routes, 92);
    assert.equal(stats.elevated, 4);
    assert.equal(stats.interiors, 17);
    assert.equal(stats.swarms, 214);
    assert.equal(stats.courts, 21);
    console.log("Monde vivant", stats);
  } finally { await browser.close(); }
})();
