"use strict";

// Mesurer le travail évité sans imposer de durée dépendante du GPU de test.
// Le trajet de référence emploie les mêmes dessins et caméras, sans les caches tactiles.
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function compare() {
  const { ctx, touchDisplay, draw, currentMission, currentAtmosphere, enterFps, openFpsShortcut } = mobileProbe;
  const { debug } = KageGame;
  const check = (v, why) => { if (!v) throw Error(why); };
  check(touchDisplay.matches, "Pointeur tactile absent");
  let comparisons = 0;
  const settle = async () => {
    const end = performance.now() + 20000;
    let stable = 0;
    while (stable < 3) {
      check(performance.now() < end, "Chargement de la scène");
      draw();
      await new Promise(resolve => setTimeout(resolve, 50));
      stable = debug.assetLoadMetrics().inFlight ? 0 : stable + 1;
    }
  };
  const frame = () => {
    draw();
    return new Uint32Array(ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data.buffer);
  };
  const verify = why => {
    const initial = frame();
    const reused = frame();
    // Seule la mise en cache change. Conserver les commandes et le HUD mobile.
    Object.defineProperty(touchDisplay, "matches", { value: false, configurable: true });
    const direct = frame();
    delete touchDisplay.matches;
    const mismatch = direct.findIndex((color, i) => color !== initial[i] || color !== reused[i]);
    check(mismatch === -1, why + " · écart au pixel " + mismatch);
    comparisons++;
  };
  const countDraws = (context, action) => {
    const original = context.drawImage;
    let n = 0;
    context.drawImage = function (...args) { n++; return original.apply(this, args); };
    try { action(); } finally { context.drawImage = original; }
    return n;
  };
  await KageGame.start();
  KageGame.pause();
  for (const id of ["kai-forest-pass", "tokyo-contemporary-rift", "cyber-maglev-ruins"]) {
    debug.setSideArea(id);
    const game = mobileProbe.game;
    game.side.cameraX = 510;
    await settle();
    const { distant } = mobileProbe;
    check(distant && distant.scene === KageLevels.areas[id].scenery, id + " · cache absent");
    check(countDraws(distant.context, draw) === 0, id + " · plans redessinés sans déplacement");
    verify(id);
    game.side.cameraX += 64;
    check(countDraws(distant.context, draw) === 3, id + " · plans manquants après déplacement");
    verify(id + " · caméra");
    if (KageLevels.areas[id].scenery.weather === "storm") {
      const weather = currentAtmosphere();
      for (let i = 0; i < 600 && weather.climate.flash < 0.9; i++) weather.advance(0.1, () => {});
      check(weather.climate.flash >= 0.9, "Orage absent");
      verify(id + " · éclair");
    }
    game.settings.reducedMotion = true;
    verify(id + " · mouvement réduit");
    game.settings.reducedMotion = false;
  }
  for (const i of [1, 5, 10, 11]) {
    await KageGame.start();
    enterFps(i, false);
    for (let n = 0; n < 4; n++) debug.step(0.225);
    KageGame.pause();
    await settle();
    const { interior } = mobileProbe;
    const { player } = currentMission();
    check(interior.room.canvas.width === 320 && interior.room.canvas.height === ctx.canvas.height, "Résolution des murs");
    check(countDraws(interior.room.context, draw) === 0, "Murs statiques redessinés");
    player.angle += 0.08;
    check(countDraws(interior.room.context, draw) === 321, "Sol ou murs figés pendant la rotation");
    verify(i + " · rotation");
    player.x += 0.08;
    verify(i + " · déplacement");
    draw();
    const { light } = interior;
    const lamp = interior.props.find(p => mobileProbe.FPS_PROP_LIGHTS[p.file] && mobileProbe.SCENERY_MATERIAL[p.file]);
    check(lamp, i + " · source lumineuse cassable absente");
    mobileProbe.breakScenery(lamp, currentMission());
    check(interior.light !== light && light.data.some((value, j) => value !== interior.light.data[j]),
      lamp.file + " · éclairage inchangé après destruction");
    const full = mobileProbe.bakeFpsLight({ ...interior, light: null });
    check(interior.light.data.every((value, j) => value === full.data[j]), lamp.file + " · rémanence");
    check(countDraws(interior.room.context, draw) === 321, "Lumière figée à caméra fixe");
    check(mobileProbe.floor.light === interior.light, "Lumière du sol obsolète");
    check(countDraws(interior.room.context, draw) === 0, "Rendu inutile après extinction");
    verify(i + " · extinction");
    if (currentMission().detour?.shortcut) {
      check(openFpsShortcut(currentMission()), "Raccourci initialement fermé");
      draw();
      check(mobileProbe.interior !== interior, "Ancien mur après ouverture");
      verify(i + " · raccourci");
    }
  }
  return comparisons;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem("yomi-no-kage-ui-settings-v1", JSON.stringify({ quality: "low" }));
      window.requestAnimationFrame = () => 1;
    });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.mobileProbe = { ctx, touchDisplay, draw, currentMission, currentAtmosphere, enterFps, openFpsShortcut,
          bakeFpsLight, breakScenery, FPS_PROP_LIGHTS, SCENERY_MATERIAL,
          get game() {return game;}, get interior() {return fpsInterior;},
          get floor() {return fpsFloorRenderSurface;}, get distant() {return distantLayers;} };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.mobileProbe && KageGame.debug.assetStatus().roster.ready, null, { polling: 100 });
    const comparisons = await page.evaluate(compare);
    assert.deepEqual(errors, []);
    console.log("OK —", comparisons, "vues tactiles identiques au pixel près, météo, lumière et raccourcis.");
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
