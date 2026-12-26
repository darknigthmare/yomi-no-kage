"use strict";

// Le même rendu sans sélection des cases ni copie partielle sert de référence.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { ctx, game: g, enterFps, currentFpsMaterialScheme, fpsInteriorFor, fpsAtlasBitmap, requestBitmap,
    isFpsWalkableCell, drawFpsGeometry, drawFpsAtmosphere, mobileLayer, updateParticles, collectLanterns,
    spawnImpactParticles, projectRoomFragment, currentAtmosphere, setCurrentSideArea, moveStems } = probe;
  const check = (v, msg) => { if (!v) throw Error(msg); };
  let plots = 0, meadows = 0, lanterns = 0, comparisons = 0, cells = 0, selected = 0, rows = 0;
  g.settings.reducedMotion = false;
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    setCurrentSideArea(id, null, true);
    const plants = probe.plants;
    if (!plants.length) continue;
    plots += plants.length;
    meadows++;
    const a = KageLevels.areas[id], { side } = g;
    for (const plant of plants) {
      check(a.groundSegments.some(s => s.y === 300 && plant.x >= s.x && plant.x <= s.x + s.w), id + " sol");
      check(a.portals.every(p => Math.abs(p.x - plant.x) >= 55), id + " seuil");
      check(Math.abs(side.village.x - plant.x) >= 58, id + " relais");
      check(a.pickups.every(p => p.y <= 250 || Math.abs(p.x - plant.x) >= 34), id + " collecte");
      for (const step of a.platforms.filter(p => p.tile === "step" && p.accessTo)) {
        const start = step.x + step.visualOffsetX;
        check(plant.x <= start - 18 || plant.x >= start + step.visualWidth + 18, id + " escalier");
      }
    }
    const patch = plants[0];
    const p = side.player;
    Object.assign(p, { x: patch.x - p.w / 2 - 9, y: 300 - p.h, vx: 105, facing: 1 });
    moveStems(1 / 60);
    check(patch.bend > 0 && side.particles.some(f => f.kind === "leaf"), id + " déplacement");
    moveStems(0, 40);
    check(patch.cut > 0, id + " frappe");
    p.x = patch.x + 185;
    for (let t = 0; t < 156; t++) moveStems(0.033);
    check(!patch.bend && !patch.cut, id + " repousse");
    side.particles.length = 0;
    p.x = patch.x - p.w / 2 - 9;
    g.settings.reducedMotion = true;
    moveStems(0, 40);
    check(patch.cut > 0 && !patch.bend && !side.particles.length, id + " coupe-feu sans mouvement");
    moveStems(5);
    check(!patch.cut, id + " repousse sans mouvement");
    g.settings.reducedMotion = false;
    currentAtmosphere().drawPlants(ctx, 0, false);
  }
  await Promise.all(["feudal", "contemporary", "cyber"].map(k => requestBitmap(fpsAtlasBitmap(k)).decode()));
  const surface = probe.floorSurface();
  const upload = surface.context.putImageData;
  surface.context.putImageData = function (...args) {
    if (!window.reference) rows += args.length === 7 ? args[6] : surface.canvas.height;
    return upload.apply(this, args);
  };
  for (const [i, m] of g.fps.missions.entries()) {
    enterFps(i, false);
    const scheme = currentFpsMaterialScheme(), room = fpsInteriorFor(m, scheme), p = m.player;
    const open = (x, y) => isFpsWalkableCell(m.map[y]?.[x]);
    const cell = room.cells.find(c => open(c.x + 0.5, c.y - 0.5) && !open(c.x - 1.5, c.y - 0.5));
    check(cell, m.id);
    Object.assign(p, { x: cell.x, y: cell.y, angle: 0 });
    const pixels = reference => {
      window.reference = reference;
      surface.interior = null;
      room.room = reference ? null : mobileLayer(320);
      drawFpsGeometry(m, scheme, room, room.room?.context || ctx);
      if (room.room) {
        ctx.drawImage(room.room.canvas, 0, 0, 640, 360);
        selected += room.room.airCells.length;
        cells += room.cells.length;
      }
      drawFpsAtmosphere(room, room.room?.airCells);
      return new Uint32Array(ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data.buffer);
    };
    for (p.angle of [Math.PI, Math.PI * 0.67, 0]) {
      const touch = pixels(false), direct = pixels(true);
      check(touch.every((v, j) => v === direct[j]), m.id + " · écart tactile à " + p.angle);
      comparisons++;
    }
    m.particles.length = 0;
    spawnImpactParticles({ x: p.x + 0.96, y: p.y }, "armor", "fps");
    const spark = m.particles[0];
    const first = projectRoomFragment(spark, p);
    p.angle = 0.18;
    check(Math.abs(first.x - 320) < 0.1 && projectRoomFragment(spark, p).x < 240, m.id + " rotation");
    p.angle = Math.PI;
    check(!projectRoomFragment(spark, p), m.id + " derrière");
    drawFpsGeometry(m, scheme, room, ctx);
    check(!projectRoomFragment({ x: p.x - 1, y: p.y, z: 0.5 }, p), m.id + " occultation");
    Object.assign(spark, { x: p.x - 0.49, y: p.y, z: 0.01, vx: -1, vy: 0, vz: -1 });
    updateParticles(m.particles, 0.033);
    check(spark.vx > 0 && spark.vz > 0, m.id + " rebond");
    for (let n = 0; n < 45; n++) {
      updateParticles(m.particles, 1 / 60);
      check(m.particles.every(q => q.z >= 0 && q.z <= 1 && open(Math.floor(q.x), Math.floor(q.y))), m.id + " paroi");
    }
    check(!m.particles.length, m.id + " extinction");
    for (const item of m.lanterns) {
      const before = room.light;
      p.x = item.x;
      p.y = item.y;
      collectLanterns(m);
      check(g.takenPickupIds.has(item.id) && room.light.data.some((v, j) => v < before.data[j]), m.id + " lanterne");
      lanterns++;
    }
  }
  return { plots, meadows, lanterns, comparisons, cells, selected, rows, fullRows: comparisons * surface.canvas.height };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route(/\/(game|atmosphere)\.js\b/, async route => {
      const response = await route.fetch();
      const body = (await response.text())
        .replace("function drawPlants(ctx, cam, still)", "window.plants = plants; function drawPlants(ctx, cam, still)")
        .replace("target, minHalfHeight >> 1", "target, window.reference ? 0 : minHalfHeight >> 1")
        .replace("window.KageGame =", `
          window.probe = { get game(){return game}, get plants(){currentAtmosphere();return window.plants},
            ctx, enterFps, currentFpsMaterialScheme, fpsInteriorFor, fpsAtlasBitmap, requestBitmap,
            isFpsWalkableCell, drawFpsGeometry, drawFpsAtmosphere, mobileLayer, updateParticles, collectLanterns,
            spawnImpactParticles, projectRoomFragment, currentAtmosphere, setCurrentSideArea, moveStems,
            floorSurface:ensureFpsFloorRenderSurface };
          window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const r = await page.evaluate(audit);
    console.log("Herbes, impacts, lanternes et optimisations tactiles", r);
    assert.deepEqual(errors, []);
    assert.deepEqual([r.meadows, r.lanterns, r.comparisons], [10, 10, 51]);
    assert.ok(r.selected < r.cells && r.rows < r.fullRows);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
