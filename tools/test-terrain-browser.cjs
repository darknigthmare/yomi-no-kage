"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

function audit() {
  const { getGame, ctx, setCurrentSideArea, currentAtmosphere, enterFps, breakScenery, updateSide, updateFps,
    moveStems, isFpsWalkableCell, drawFpsTracks, sideStrikeBlocked, brushEffect, fpsAirType } = probe;
  const game = getGame();
  game.settings.reducedMotion = false;
  const check = (v, msg) => { if (!v) throw Error(msg); };
  const key = (key, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { key }));
  const counts = { zones: 0, sources: 0, spills: 0, rooms: 0, drip: 0 };
  const open = id => {
    setCurrentSideArea(id, "campaignWest", true);
    game.transition = 0;
    game.side.enemies = [];
    return currentAtmosphere();
  };
  const place = x => {
    const p = game.side.player;
    Object.assign(p, { x: x - p.w / 2, y: 300 - p.h, grounded: true, facing: 1, vx: 0, vy: 0, walkDistance: 0 });
  };
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    const world = open(id);
    const props = KageLevels.areas[id].props;
    for (const p of props.filter(p => /^(forest-spring-basin|bassin-purification|irrigation-sluice)$/.test(p.file))) {
      check(world.surfaceAt(p.x + p.width / 2, "earth") === "water", id + " source");
      counts.sources++;
    }
    place(142);
    key("d", true);
    updateSide(0.033);
    key("d", false);
    check(tracks.length === 1, id + " appui");
    const start = tracks[0].x;
    world.drawTracks(ctx, 55);
    world.drawTracks(ctx, 95);
    check(tracks[0].x === start, id + " dérive");
    for (const p of props.filter(p => /^(coolant-pipe|bassin-purification|rainwater-pump)$/.test(p.file)
        && probe.isReactiveDetail(p, KageLevels.areas[id]))) {
      breakScenery(p);
      const x = p.x + p.width / 2;
      check(world.surfaceAt(x + 70, "earth") === "water", id + " fuite");
      game.atmospherePlace = null;
      check(currentAtmosphere().surfaceAt(x + 70, "earth") === "water", id + " reprise");
      counts.spills++;
    }
    counts.zones++;
  }
  const forest = open("kai-forest-pass");
  for (const [x, material] of [[2483, "water"], [2548, "mud"], [2582, "earth"]]) {
    place(x);
    key("d", true);
    updateSide(0.033);
    key("d", false);
    check(game.side.player.footstepSurface === material, material + " à " + x);
  }
  check(tracks[0].liquid && tracks[1].color === tracks[2].color && !tracks[1].liquid, "sortie de la berge");
  for (let i = 0; i < 48; i++) forest.footprint(i, 300, "earth", 1, 0.6);
  check(tracks.length === 32, "limite des empreintes");
  const camp = open("forest-abandoned-camp");
  place(2510);
  breakScenery(KageLevels.areas["forest-abandoned-camp"].props.find(p => p.file === "votive-lanterns"));
  function burn(world, dt, seconds, x, blocked = sideStrikeBlocked) {
    for (let i = 0; i < Math.round(seconds / dt); i++) {
      world.advance(dt, () => {});
      world.spread(x, blocked, brushEffect);
    }
    return plants.filter(p => p.charred).length;
  }
  check(!burn(camp, 1 / 60, 0.3, 2510), "départ immédiat");
  check(burn(camp, 1 / 60, 0.3, 2510) === 2, "premier rideau");
  check(burn(camp, 1 / 60, 0.6, 2510) === 4, "second rideau");
  for (const dt of [0.033, 1 / 60]) {
    for (const mode of ["normal", "coupe", "porte", "eau", "coupe sans mouvement"]) {
      game.atmospherePlace = null;
      const field = open("fields-burning-granary");
      place(1234);
      game.settings.reducedMotion = mode === "coupe sans mouvement";
      if (mode.startsWith("coupe")) moveStems(0, 52);
      if (mode === "eau") field.spill(1350);
      const n = burn(field, dt, 3, 1300, mode === "porte" ? () => true : sideStrikeBlocked);
      check(mode === "normal" ? n >= 3 : n === 0, mode + " " + n + " à " + dt);
    }
  }
  game.settings.reducedMotion = false;
  const moon = open("bamboo-moon-clearing");
  const lantern = KageLevels.areas["bamboo-moon-clearing"].props.find(p => p.file === "votive-lanterns" && p.x > 2100 && p.x < 2250);
  breakScenery(lantern);
  burn(moon, 0.033, 0.6, 2219);
  const shore = plants.find(p => p.x === 2132);
  check(shore.until > moon.climate.time, "rive en feu");
  place(2220);
  Object.assign(game.side.player, { grounded: false, vy: 300 });
  updateSide(0.033);
  check(shore.steam > moon.climate.time, "l'eau éteint les herbes");

  for (const [i, m] of game.fps.missions.entries()) {
    enterFps(i, false);
    game.transition = 0;
    m.enemies = [];
    const p = m.player;
    const y = m.map.findIndex(row => [...row].some((v, x) => isFpsWalkableCell(v) && isFpsWalkableCell(row[x + 1])));
    const x = [...m.map[y]].findIndex((v, j) => isFpsWalkableCell(v) && isFpsWalkableCell(m.map[y][j + 1]));
    Object.assign(p, { x: x + 0.5, y: y + 0.5, angle: 0 });
    m.stride = 0.83;
    key("w", true);
    updateFps(0.033);
    key("w", false);
    check(m.footprints?.length === 1, m.id + " appui FPS");
    const mark = m.footprints[0];
    p.x = mark.x + 1.18;
    p.angle = Math.PI;
    const pixels = depth => {
      game.fps.zBuffer.fill(depth);
      const { width, height } = ctx.canvas;
      ctx.clearRect(0, 0, width, height);
      drawFpsTracks(m);
      const data = new Uint32Array(ctx.getImageData(0, height / 2, width, height / 2).data.buffer);
      return data.some(px => px !== data[0]);
    };
    check(pixels(5) && !pixels(1), m.id + " mur");
    p.angle = 0;
    check(!pixels(5), m.id + " dos tourné");
    p.angle = Math.PI;
    game.settings.reducedMotion = true;
    check(!pixels(5), m.id + " option de mouvement");
    game.settings.reducedMotion = false;
    game.elapsed += 7;
    check(!pixels(5), m.id + " effacement");
    if (fpsAirType(m) === "drip") counts.drip++;
    counts.rooms++;
  }
  return counts;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route(/\/(game|atmosphere)\.js\b/, async route => {
      const response = await route.fetch();
      const body = (await response.text())
        .replace("const tracks = [];", "const tracks = window.tracks = []; window.plants = plants;")
        .replace("window.KageGame =", `window.probe = { getGame: () => game, ctx, setCurrentSideArea, currentAtmosphere,
          enterFps, breakScenery, updateSide, updateFps, moveStems, isFpsWalkableCell, drawFpsTracks,
          sideStrikeBlocked, brushEffect, fpsAirType, isReactiveDetail }; window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const r = await page.evaluate(audit);
    console.log("Appuis, fuites et incendies", r);
    assert.deepEqual(errors, []);
    assert.deepEqual([r.zones, r.rooms, r.drip], [28, 17, 3]);
    assert.deepEqual([r.spills, r.sources], [5, 13]);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
