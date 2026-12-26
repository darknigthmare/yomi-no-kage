"use strict";

// Le serveur fournit les sprites et les cartes du jeu. L'instrumentation
// permet de comparer deux reflets à position et profondeur identiques.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { start } = KageGame;
  await start();
  const { game: g, enterFps, currentMission, setCurrentSideArea, drawFpsGeometry,
    currentFpsMaterialScheme, fpsInteriorFor, requestBitmap, fpsAtlasBitmap,
    localAmbience, ctx, sideLightDirection, fpsShadowDirection, drawCastShadow } = lightTest;
  const check = (v, tag) => { if (!v) throw Error(tag); };
  const report = { interiors: 0, reflections: 0, bearings: 0, shadows: 0 };
  const zone = "kai-forest-pass";
  setCurrentSideArea(zone, null, true);
  const props = KageLevels.areas[zone].props;
  const lamp = props.find(q => q.file === "votive-lanterns");
  const x = lamp.x + lamp.width / 2;
  const right = sideLightDirection(x + 33), left = sideLightDirection(x - 33);
  check(right.skew > 0 && left.skew < 0, "direction de la lampe");
  g.brokenScenery.set(lamp.id, -1);
  check(sideLightDirection(x + 33).strength < right.strength, "ombre après extinction");
  g.brokenScenery.delete(lamp.id);

  // La silhouette doit s'arrêter sur la plateforme et disparaître au-delà.
  const ledge = KageLevels.areas[zone].platforms[0];
  const p = g.side.player;
  p.x = ledge.x + ledge.w / 2 - p.w / 2;
  p.y = ledge.y - p.h;
  g.side.cameraX = p.x - 280;
  const sheet = lightTest.idle;
  await requestBitmap(sheet).decode();
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 640, 360);
  ctx.save();
  ctx.translate(-g.side.cameraX, 0);
  drawCastShadow(p, sheet, 0, null, 96, 80, 1);
  ctx.restore();
  const scale = ctx.canvas.height / 360;
  const mask = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  let pixels = 0;
  for (let i = 3; i < mask.data.length; i += 4) {
    if (mask.data[i - 1] === 255) continue;
    const y = Math.floor(i / 4 / mask.width) / scale;
    check(y >= ledge.y && y < ledge.y + ledge.h, "ombre hors de l’appui en y=" + y);
    pixels++;
  }
  check(pixels > 10, "silhouette absente");

  await Promise.all(["feudal", "contemporary", "cyber"].map(k => requestBitmap(fpsAtlasBitmap(k)).decode()));
  for (const [i, m] of g.fps.missions.entries()) {
    enterFps(i, false);
    check(currentMission() === m, m.id);
    const scheme = currentFpsMaterialScheme();
    const room = fpsInteriorFor(m, scheme);
    const p = m.player;
    const { props, gloss } = room;
    const anchor = { file: "brasero-fer", id: "witness", x: p.x, y: p.y + 0.18 };
    // Écarter les autres émetteurs pour isoler l'angle, sans changer le plan.
    room.props = [anchor];
    const angle = p.angle;
    p.angle = 0;
    const a = localAmbience("fire");
    const s = fpsShadowDirection(room, p);
    p.angle = Math.PI;
    const b = localAmbience("fire");
    check(a.pan > 0 && Math.abs(a.pan + b.pan) < 1e-6 && b.gain === a.gain, m.id + " · stéréo");
    check(s < 0 && fpsShadowDirection(room, p) > 0, m.id + " · ombre FPS");
    g.brokenScenery.set(anchor.id, -1);
    check(!fpsShadowDirection(room, p) && localAmbience("fire").gain < b.gain, m.id + " · source brisée");
    g.brokenScenery.delete(anchor.id);
    report.bearings++;
    report.shadows++;
    p.angle = angle;
    room.props = props;
    if (gloss > 0) {
      // Invalider uniquement le cache du sol entre les deux rendus.
      const surface = strength => {
        room.gloss = strength;
        drawFpsGeometry(m, scheme, room, ctx);
        const floor = lightTest.floor;
        floor.interior = null;
        return floor.image.data.slice();
      };
      const matte = surface(0), mirror = surface(gloss);
      let changed = 0;
      for (let n = 0; n < matte.length; n++) if (mirror[n] !== matte[n]) {
        check(n >= matte.length / 2, m.id + " · reflet au plafond");
        changed++;
      }
      check(changed > 100, m.id + " · reflet absent");
      const again = surface(gloss);
      check(mirror.every((v, j) => v === again[j]), "stabilité du reflet");
      report.reflections++;
    }
    report.interiors++;
  }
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
        window.lightTest = { get game(){return game}, get floor(){return fpsFloorRenderSurface},
          get idle(){return bitmapAssets.akioModular.idle}, enterFps, currentMission, setCurrentSideArea,
          drawFpsGeometry, currentFpsMaterialScheme, fpsInteriorFor, requestBitmap, fpsAtlasBitmap,
          localAmbience, ctx, sideLightDirection, fpsShadowDirection, drawCastShadow };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    const report = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.deepEqual(report, { interiors: 17, reflections: 7, bearings: 17, shadows: 17 });
    console.log("Ombres, reflets et spatialisation", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
