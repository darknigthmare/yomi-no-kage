"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

// Rejouer les quatre heures avec le même cadrage, les mêmes acteurs et le
// même front de pluie. Les comparaisons portent sur le monde, sans l'horloge.
async function audit() {
  const { ctx, getGame, currentAtmosphere, currentWorldProps, drawSide, requestBitmap, drawFpsGeometry,
    currentFpsMaterialScheme, fpsInteriorFor, enterFps, fpsAtlasBitmap, drawCarriedLight, drawPropGrounding,
    setCurrentSideArea, drawStreetLight, contactIntervals, sideLightDirection, opaqueGroundBoundsForImage } = lamps;
  const g = getGame();
  const check = (v, msg) => { if (!v) throw Error(msg); };
  const time = h => (h + 24 - 7.5) % 24 * 30;
  const state = KageAtmosphere.daylight;
  const result = { streets: 0, contacts: 0, streetsWithWater: 0, halls: 0, polished: 0 };
  const sample = document.createElement("canvas");
  sample.width = 160;
  sample.height = 90;
  const reader = sample.getContext("2d", { willReadFrequently: true });
  const image = () => {
    reader.drawImage(ctx.canvas, 0, 0, 160, 90);
    return reader.getImageData(0, 0, 160, 90).data;
  };
  const bright = (pixels, y1 = 0, y2 = 73) => {
    let n = 0;
    for (let i = 640 * y1; i < 640 * y2; i += 4) n += pixels[i] + pixels[i + 1] + pixels[i + 2];
    return n;
  };
  const clear = () => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 640, 360);
  };
  check(state(0).hour === 7.5 && state(720).hour === 7.5, "retour du cycle");
  for (const [h, phase] of [[5, "dawn"], [8, "day"], [17, "dusk"], [20, "night"], [0, "night"]]) {
    const s = state(time(h));
    check(s.phase === phase, phase);
    for (const k of ["sun", "night", "slope", "twilight"]) {
      check(Math.abs(s[k] - state(time(h) - 0.01)[k]) < 0.001, "discontinuité " + k);
    }
  }
  const test = new Uint8ClampedArray(16 * 4);
  for (const i of [1, 2, 13, 14]) test[i * 4 + 3] = 255;
  const feet = contactIntervals(test, 16, { x: 0, y: 0, w: 16, h: 1 });
  check(feet.length === 2 && feet[0][1] === 3 / 16 && feet[1][0] === 13 / 16, "portique à deux pieds");
  g.settings.reducedMotion = true;
  const route = KageLevels.campaignRuntime.linearRoute;
  const wait = () => new Promise(resolve => setTimeout(resolve, 16));
  for (const id of route) {
    setCurrentSideArea(id, "campaignWest", true);
    g.transition = 0;
    g.side.enemies = [];
    g.side.cameraX = 512;
    const weather = currentAtmosphere();
    if (weather.hasWater) result.streetsWithWater++;
    const props = currentWorldProps();
    await Promise.all(props.map(p => requestBitmap(p.image).decode()));
    for (const prop of props) {
      if (prop.bottomY !== 300 || prop.layer !== "world") continue;
      const bounds = opaqueGroundBoundsForImage(prop.image);
      check(bounds && bounds.h && bounds.w, id + " " + prop.file);
      clear();
      drawPropGrounding(prop, 235, 300, prop.width);
      const mark = image();
      check(!bright(mark, 0, 71) && bright(mark, 73, 80), "contact " + id + " " + prop.file);
      result.contacts++;
    }
    for (let k = 0; k < 120; k++) {
      drawSide();
      await wait();
      if (k >= 3 && !KageGame.debug.assetLoadMetrics().inFlight) break;
    }
    const at = hour => {
      g.elapsed = time(hour);
      drawSide();
      return image();
    };
    const morning = at(7), noon = at(12), evening = at(17.4), night = at(22);
    check(bright(noon) > bright(night), "midi et nuit " + id);
    check(bright(morning) !== bright(evening) || KageLevels.areas[id].scenery.panorama, "crépuscule " + id);
    const again = at(12);
    check(noon.every((v, i) => v === again[i]), "retour à midi " + id);
    if (id === "kai-forest-pass") {
      g.elapsed = time(8);
      const a = sideLightDirection(170).skew;
      g.elapsed = time(16);
      check(a > 0 && sideLightDirection(170).skew < 0, "rotation de l'ombre");
      const prop = props.find(q => q.file === "votive-lanterns");
      const lamplight = () => {
        clear();
        drawStreetLight(prop.x - 280, [prop], KageLevels.areas[id].scenery);
        return bright(image(), 30, 80);
      };
      g.elapsed = time(22);
      const before = lamplight();
      g.brokenScenery.set(prop.id, -1);
      check(before > lamplight(), "lampe éteinte");
      g.brokenScenery.delete(prop.id);
    }
    result.streets++;
  }
  await Promise.all(["feudal", "contemporary", "cyber"].map(k => requestBitmap(fpsAtlasBitmap(k)).decode()));
  for (const [i, m] of g.fps.missions.entries()) {
    enterFps(i, false);
    const scheme = currentFpsMaterialScheme();
    const room = fpsInteriorFor(m, scheme);
    drawFpsGeometry(m, scheme, room, ctx);
    g.elapsed = time(12);
    m.watch = false;
    m.walking = true;
    const shot = () => { clear(); drawCarriedLight(room); return image(); };
    g.settings.reducedMotion = false;
    g.rangedViewTimer = 0;
    const normal = shot();
    check(bright(normal) > 0, m.id + " lumière portée");
    m.watch = true;
    check(bright(shot()) > bright(normal), m.id + " relais");
    m.watch = false;
    g.lastRangedWeaponId = "bajozutsu";
    g.rangedViewTimer = 0.2;
    check(bright(shot()) > bright(normal), m.id + " éclair du tir");
    g.settings.reducedMotion = true;
    m.walkDistance = 0.31;
    const steady = shot();
    g.rangedViewTimer = 0;
    m.walkDistance = 0.99;
    check(shot().every((v, k) => v === steady[k]), m.id + " mouvement réduit");
    if (room.gloss) {
      const gloss = room.gloss;
      gameFarWall();
      const wet = shot();
      room.gloss = 0;
      const dry = shot();
      check(bright(wet, 45, 90) > bright(dry, 45, 90) && bright(wet, 0, 44) === bright(dry, 0, 44),
        m.id + " réflexion");
      room.gloss = gloss;
      result.polished++;
    }
    function gameFarWall() {
      g.fps.zBuffer.fill(8);
      m.player.angle += 0.01;
    }
    gameFarWall();
    const far = shot();
    g.fps.zBuffer.fill(0.7);
    m.player.angle += 0.01;
    check(bright(shot()) > bright(far), m.id + " distance au mur");
    result.halls++;
  }
  return result;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1;
      localStorage.setItem("yomi-no-kage-ui-settings-v1", JSON.stringify({ quality: "low" }));
    });
    await page.route(/\/game\.js\b/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.lamps = { ctx, getGame: () => game, currentAtmosphere, currentWorldProps, drawSide,
          requestBitmap, drawFpsGeometry, currentFpsMaterialScheme, fpsInteriorFor, enterFps, fpsAtlasBitmap,
          drawCarriedLight, drawPropGrounding, setCurrentSideArea, drawStreetLight, contactIntervals,
          sideLightDirection, opaqueGroundBoundsForImage };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const r = await page.evaluate(audit);
    console.log("Cycle, ombres, lampe et reflets", r);
    assert.deepEqual(errors, []);
    assert.deepEqual([r.streets, r.halls, r.polished], [28, 17, 7]);
    assert.ok(r.contacts >= 475, "couverture des appuis au sol");
    assert.ok(r.streetsWithWater >= 15, "zones avec eau au repos");
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
