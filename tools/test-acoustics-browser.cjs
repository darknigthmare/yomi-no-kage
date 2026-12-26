"use strict";

// Les impulsions isolent les réflexions de gauche et de droite, y compris
// le délai du compresseur, sans faire dépendre la mesure du haut-parleur.
const { chromium } = require("playwright");
const fs = require("node:fs");
const assert = require("node:assert/strict");

async function listen() {
  const rate = 48000;
  const check = (v, why) => { if (!v) throw Error(why); };
  async function render(left, right, bus, shelter = 0, opening = 0) {
    const engine = new FeudalHorrorAudio({ autoUnlock: false, music: false });
    engine._ensureContext();
    const ac = engine.context;
    engine.setRoomResponse({ left, right, reflectivity: 0.9, shelter, opening });
    const room = engine.roomResponse;
    engine.setRoomResponse({ left, right, reflectivity: 0.9, shelter, opening });
    check(room === engine.roomResponse, "reconstruction du graphe");
    const source = ac.createBufferSource();
    const pulse = source.buffer = ac.createBuffer(1, 9600, rate);
    const data = pulse.getChannelData(0);
    data[0] = 0.09;
    if (bus === "rain") {
      let state = 57;
      for (let i = 0; i < data.length; i++) {
        state = (state * 16807) % 2147483647;
        data[i] = (state / 2147483647 - 0.5) * 0.051;
      }
    }
    source.connect(bus === "rain" ? room.rain : engine[bus]);
    source.start(0.45);
    const result = await ac.startRendering();
    return [result.getChannelData(0), result.getChannelData(1)];
  }
  const energy = (signal, start, end) => {
    let v = 0;
    for (let i = start; i < end; i++) v += signal[i] * signal[i];
    return v;
  };
  const measure = async (left, right) => {
    const channels = await render(left, right, "sfxGain");
    const zero = channels[0].findIndex(x => Math.abs(x) > 0.0001);
    check(zero > 0, "source directe absente");
    return [left, right].map((distance, i) => {
      const expected = zero + Math.round(2 * distance / 343 * rate);
      const start = expected - 8;
      const onset = channels[i].findIndex((v, j) => j >= start && Math.abs(v) > 0.00001);
      check(Math.abs(onset - expected) < 6, "retard de la paroi " + i + " " + (onset - expected));
      const here = energy(channels[i], start, expected + 120);
      check(here > 6 * energy(channels[1 - i], start, expected + 120), "mauvais côté");
      check(energy(channels[i], zero + 4500, channels[i].length) < 1e-12, "boucle sonore");
      return Math.round((onset - zero) * 1000 / rate);
    });
  };
  const forward = await measure(1.715, 10.29);
  const reverse = await measure(10.29, 1.715);
  const bypass = await render(1.715, 10.29, "musicGain");
  for (const channel of bypass) {
    const at = channel.findIndex(v => v !== 0);
    check(at > 0 && energy(channel, at + 3, channel.length) === 0, "retour hors du bus d'effets");
  }
  const power = channels => channels.map(c => energy(c, 0, c.length));
  const open = power(await render(4, 4, "rain"));
  const dry = power(await render(4, 4, "rain", 1, 1));
  check(dry[1] > 4 * dry[0] && dry[1] < open[1] * 0.2, "abri et ouverture");
  return { forward, reverse, shelteredDb: Math.round(10 * Math.log10((dry[0] + dry[1]) / (open[0] + open[1]))) };
}

function field() {
  const { currentAtmosphere, listenerSpace, setCurrentSideArea, drawSceneryFire, enterFps,
    game, ctx, currentFpsMaterialScheme, fpsInteriorFor, drawFpsGeometry, drawFpsAtmosphere } = probe;
  const check = (v, why) => { if (!v) throw Error(why); };
  const stats = { skies: 0, showers: 0, edges: 0, roofs: 0, interiors: 0, plumes: 0 };
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 360;
  const layer = c.getContext("2d", { willReadFrequently: true });
  const image = fn => {
    layer.clearRect(0, 0, 640, 360);
    fn();
    // Le canevas du jeu peut être opaque. Comparer les couleurs visibles.
    const data = layer.getImageData(0, 0, 640, 360).data;
    for (let i = 3; i < data.length; i += 4) data[i] = 0;
    return new Uint32Array(data.buffer);
  };
  const same = (a, b) => a.every((v, i) => v === b[i]);
  const nothing = () => {};
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    setCurrentSideArea(id, "campaignWest", true);
    const weather = currentAtmosphere(), p = game.side.player;
    const day = KageAtmosphere.daylight(0);
    const haze = still => image(() => weather.haze(layer, 0, day, still));
    const a = haze(false);
    check(a.some(Boolean) && !a.subarray(640 * 300).some(Boolean), id + " hauteur de brume");
    check(same(a, haze(false)), id + " dérive pendant la pause");
    weather.advance(2, nothing);
    check(!same(a, haze(false)), id + " brume figée");
    check(same(haze(true), image(() => weather.haze(layer, 214, day, true))), id + " mouvement réduit");
    stats.skies++;
    for (let t = 0; t < 50 && weather.climate.rainfall < 0.8; t++) weather.advance(1, nothing);
    if (weather.climate.rainfall < 0.8) continue;
    stats.showers++;
    const area = KageLevels.areas[id];
    let covered = false;
    const sky = new Uint16Array(area.width).fill(300);
    for (const d of area.platforms) if (d.visual !== false) {
      for (let x = Math.max(0, Math.ceil(d.x)); x < d.x + d.w && x < sky.length; x++) sky[x] = Math.min(d.y, sky[x]);
    }
    p.y = 300 - p.h;
    for (let x = 1; x < sky.length - 1; x++) {
      if (!covered && sky[x] < p.y && sky[x] === sky[x - 1]) {
        p.x = x - p.w / 2;
        if (listenerSpace().shelter > 0.5) {
          const y = p.y;
          p.y = sky[x] - p.h;
          check(!listenerSpace().shelter, id + " abrité sur le toit");
          p.y = y;
          covered = true;
        }
      }
      const origin = Math.min(sky[x - 1], sky[x + 1]);
      if (sky[x] - origin < 27) continue;
      const cam = x - 320;
      const pixels = image(() => weather.runoff(layer, cam));
      check(pixels[(sky[x] - 1) * 640 + 320] && pixels[origin * 640 + 320], id + " ruissellement");
      check(!pixels.subarray(640 * 300).some(Boolean), id + " fuite sous le sol");
      stats.edges++;
    }
    if (covered) stats.roofs++;
    weather.setPlatforms([]);
    check(!weather.coverAt(p.x, p.y), id + " toit disparu");
    check(!image(() => weather.runoff(layer, 0)).some(Boolean), id + " gouttière suspendue");
  }
  const prop = { x: 16, id: "flame" };
  const fire = (fps, remaining) => {
    ctx.clearRect(0, 0, 640, 360);
    drawSceneryFire(prop, 280, 300, 48, remaining, fps);
    return image(() => layer.drawImage(ctx.canvas, 0, 0, 640, 360));
  };
  for (const fps of [false, true]) {
    game.settings.reducedMotion = false;
    const plume = fire(fps, 3);
    check(plume.subarray(640 * 180, 640 * 248).some(Boolean), "fumée absente");
    game.elapsed += 0.63;
    check(!same(plume, fire(fps, 3)), "fumée figée");
    game.settings.reducedMotion = true;
    const frozen = fire(fps, 3);
    game.elapsed += 0.5;
    check(same(frozen, fire(fps, 3)), "mouvement résiduel");
    check(!fire(fps, 0).some(Boolean), "foyer éteint");
    stats.plumes++;
  }
  for (const [i, m] of game.fps.missions.entries()) {
    enterFps(i, false);
    const scheme = currentFpsMaterialScheme();
    const room = fpsInteriorFor(m, scheme);
    const p = m.player;
    p.angle = 0.37;
    const a = listenerSpace();
    p.angle += Math.PI;
    const b = listenerSpace();
    check(Math.abs(a.left - b.right) + Math.abs(a.right - b.left) < 1e-6, m.id + " demi-tour");
    drawFpsGeometry(m, scheme, room, ctx);
    const cell = { lit: true, phase: 0.6, x: p.x + 2 * Math.cos(p.angle), y: p.y + 2 * Math.sin(p.angle) };
    const screen = depth => {
      game.fps.zBuffer.fill(depth);
      ctx.clearRect(0, 0, 640, 360);
      drawFpsAtmosphere(room, [cell]);
      return image(() => layer.drawImage(ctx.canvas, 0, 0, 640, 360));
    };
    check(screen(4).some(Boolean) && !screen(1).some(Boolean), m.id + " brouillard derrière la paroi");
    stats.interiors++;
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
    await page.evaluate(() => {
      window.AudioContext = class extends OfflineAudioContext {
        constructor() { super(2, 48000, 48000); }
      };
    });
    await page.addScriptTag({ path: require.resolve("../audio.js") });
    const output = await page.evaluate(listen);
    console.log("Réflexions en ms et pluie sous abri", output);
    assert.deepEqual(output.forward, [10, 60]);
    assert.deepEqual(output.reverse, [60, 10]);
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1;
      localStorage.setItem("yomi-no-kage-ui-settings-v1", JSON.stringify({ quality: "low" }));
    });
    await page.route(/\/game\.js\b/, async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.probe = { get game() {return game;}, setCurrentSideArea, currentAtmosphere, listenerSpace,
          enterFps, currentFpsMaterialScheme, fpsInteriorFor, drawFpsGeometry, drawSceneryFire,
          drawFpsAtmosphere, ctx, requestBitmap, fpsAtlasBitmap };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(async () => {
      await KageGame.start();
      await Promise.all(["feudal", "contemporary", "cyber"].map(k => probe.requestBitmap(probe.fpsAtlasBitmap(k)).decode()));
    });
    const r = await page.evaluate(field);
    console.log("Brume, ruissellement et incendies", r);
    assert.deepEqual(errors, []);
    assert.deepEqual([r.skies, r.showers, r.interiors, r.plumes], [28, 13, 17, 2]);
    assert.equal(r.roofs, r.showers);
    assert.equal(r.edges, 196);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
