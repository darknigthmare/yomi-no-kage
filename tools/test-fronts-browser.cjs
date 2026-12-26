"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

function audit() {
  const { game: g, ctx, currentAtmosphere, setCurrentSideArea, moveStems, enterFps,
    scatterFpsLight, currentFpsMaterialScheme, fpsInteriorFor } = probe;
  const stats = { zones: 0, forecasts: 0, groves: 0, vines: 0, grass: 0, cuts: 0, rooms: 0 };
  const nothing = () => {};
  const check = (v, why) => { if (!v) throw Error(why); };
  const layer = document.createElement("canvas");
  layer.width = 640;
  layer.height = 300;
  const light = layer.getContext("2d", { willReadFrequently: true });
  const image = (fn) => {
    light.clearRect(0, 0, 640, 300);
    fn();
    return new Uint32Array(light.getImageData(0, 0, 640, 300).data.buffer);
  };
  const equal = (a, b) => a.every((v, i) => v === b[i]);
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    const area = KageLevels.areas[id];
    g.elapsed = 0;
    setCurrentSideArea(id, null, true);
    const side = g.side;
    side.enemies = [];
    g.settings.reducedMotion = false;
    const weather = currentAtmosphere();
    const day = KageAtmosphere.daylight(120);
    const beams = still => image(() => weather.sunbeams(light, 390, day, still));
    const a = beams(false);
    check(a.some(Boolean) && equal(a, beams(false)), id + " lumière en pause");
    weather.setPlatforms([{ x: 0, y: 145, w: area.width }]);
    const roof = beams(false);
    check(roof.some(Boolean) && !roof.subarray(145 * 640).some(Boolean), id + " fuite de lumière");
    weather.setPlatforms(area.platforms);
    check(equal(a, beams(false)), id + " retour du tablier");
    let forecast = false, rain = false, dry = false, early = false;
    for (let t = 1; t <= 209; t++) {
      weather.advance(1, nothing);
      const c = weather.climate;
      if (c.approaching) forecast = true;
      if (c.rainfall > 0.6) {
        rain = true;
        if (forecast) early = true;
      }
      if (c.rainfall < 0.01 && c.puddle < 0.23) dry = true;
      if (t % 19) continue;
      const loaded = KageAtmosphere.create(area, 300, 640, null, side.village, t);
      for (const k of ["rainfall", "puddle", "pressure", "cover", "approaching"]) {
        check(c[k] === loaded.climate[k], id + " retour " + k);
      }
      for (let x = 25; x < area.width; x += 53)
        check(weather.surfaceAt(x, "earth") === loaded.surfaceAt(x, "earth"), id + " flaque déplacée");
    }
    if (rain) {
      check(dry && early, id + " prévision et ressuyage");
      stats.forecasts++;
    }
    const before = weather.climate;
    // Un retour réel par la carte doit reconstruire le front à la même seconde.
    setCurrentSideArea(id === "kai-forest-pass" ? "forest-abandoned-camp" : "kai-forest-pass", null, true);
    currentAtmosphere();
    g.elapsed = 209;
    setCurrentSideArea(id, null, true);
    const now = currentAtmosphere();
    check(now.climate.puddle === before.puddle && now.climate.rainfall === before.rainfall, id + " trajet");
    const s = g.side, player = s.player;
    s.enemies = [];
    s.projectiles = [];
    s.convoy = null;
    const place = (x, y) => Object.assign(player, { x: x - player.w / 2, y: y - player.h, vx: 105, facing: 1 });
    const advance = n => { while (n--) moveStems(1 / 60); };
    if (plants.length) {
      const stem = plants[0];
      place(stem.x - 132, 300);
      s.convoy = { moving: true, x: stem.x + 30, direction: 1 };
      advance(8);
      check(stem.bend > 3, id + " roue");
      s.convoy = null;
      advance(90);
      check(!stem.bend, id + " redressement");
      stats.grass++;
    }
    if (vines.size) stats.groves++;
    for (const [deck, v] of vines) {
      const { x, y, length } = v;
      const bottom = y + length;
      const draw = still => image(() => {
        light.save();
        light.translate(320 - x, 0);
        now.drawVines(light, deck, still);
        light.restore();
      });
      const base = draw(true);
      check(base.subarray(y * 640, (y + 1) * 640).some(Boolean) &&
        !base.subarray(0, deck.y * 640).some(Boolean), id + " racine sans attache");
      place(x - 107, 300);
      s.enemies = [{ x: x - 12, y: bottom - 25, w: 24, h: 36, hp: 100, vx: -51 }];
      advance(7);
      check(v.bend < -1, id + " passage ennemi");
      s.enemies = [];
      advance(90);
      s.projectiles = [{ x, y: bottom - 5, vx: 440 }];
      advance(3);
      check(v.bend > 0 && !equal(base, draw(false)), id + " souffle du tir");
      s.projectiles = [];
      advance(90);
      place(x - 8, Math.min(300, bottom + 7));
      advance(8);
      check(v.bend > 1, id + " contact");
      g.settings.reducedMotion = true;
      check(equal(base, draw(true)), id + " mouvement réduit");
      place(x - 23, Math.min(300, bottom + 7));
      s.particles.length = 0;
      moveStems(0, 38);
      check(v.cut > 0 && !s.particles.length && !equal(draw(true), base), id + " taille discrète");
      moveStems(8);
      check(!v.cut && equal(draw(true), base), id + " repousse");
      g.settings.reducedMotion = false;
      moveStems(0, 38);
      check(v.cut > 0 && s.particles.some(q => q.kind === "leaf"), id + " coupe");
      stats.vines++;
      stats.cuts += 2;
    }
    stats.zones++;
  }
  ctx.save();
  ctx.resetTransform();
  const rays = g.fps.zBuffer;
  for (const [i, m] of g.fps.missions.entries()) {
    enterFps(i, false);
    const room = fpsInteriorFor(m, currentFpsMaterialScheme());
    const measure = depth => {
      rays.fill(depth);
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, 640, 360);
      scatterFpsLight(room, 2, 0, 554, 1);
      const data = ctx.getImageData(0, 179, 640, 1).data;
      return data.reduce((s, v, j) => s + (j % 4 === 3 ? 0 : v), 0);
    };
    const near = measure(1), middle = measure(2), far = measure(3);
    check(!near && middle > 0 && far > middle && far === measure(3), m.id + " épaisseur et occultation");
    stats.rooms++;
  }
  ctx.restore();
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
    await page.route(/\/(game|atmosphere)\.js\b/, async route => {
      const response = await route.fetch();
      const body = (await response.text())
        .replace("function drawPlants(ctx, cam, still)", "window.plants = plants; window.vines = vines; function drawPlants(ctx, cam, still)")
        .replace("window.KageGame =", `window.probe = { get game(){return game}, ctx,
          currentAtmosphere, setCurrentSideArea, moveStems, enterFps, scatterFpsLight,
          currentFpsMaterialScheme, fpsInteriorFor, requestBitmap, fpsAtlasBitmap }; window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(async () => {
      await KageGame.start();
      await Promise.all(["feudal", "contemporary", "cyber"].map(k => probe.requestBitmap(probe.fpsAtlasBitmap(k)).decode()));
    });
    const stats = await page.evaluate(audit);
    console.log("Fronts, feuillage et lumière", stats);
    assert.deepEqual(errors, []);
    assert.deepEqual([stats.zones, stats.forecasts, stats.groves, stats.grass, stats.rooms], [28, 13, 20, 10, 17]);
    assert.equal(stats.vines, 53);
    assert.equal(stats.cuts, 106);
  } finally { await browser.close(); }
})();
