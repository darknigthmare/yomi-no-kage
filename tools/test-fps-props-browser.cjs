"use strict";

// Inspecter les vrais intérieurs et le découpage par colonne sans changer
// l'API du jeu ni attendre qu'un ennemi passe devant chaque accessoire.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { ctx, game, FPS_DEFS, bitmapAssets, fpsAtlasBitmap, requestBitmap, makeFpsMission, isFpsWalkableCell,
    fpsInteriorFor, currentFpsMaterialScheme, openFpsShortcut, drawFpsSceneObjects, drawFps } = window.fpsPropsProbe;
  const check = (v, label) => { if (!v) throw Error(label); };
  const courts = [...KageLevels.duelArenas, ...[...KageLevels.oaths, ...KageLevels.alliances,
    ...KageLevels.bossRush].map(fight => fight.court)];
  const defs = [...FPS_DEFS, ...courts.map(court => ({ ...court, altar: court.boss, enemies: [] }))];
  const stats = { interiors: FPS_DEFS.length, arenas: courts.length, campaignProps: 0,
    arenaProps: 0, shortcuts: 0, entries: 0, models: 0, lit: 0, basins: 0 };
  const lamps = new Set(["brasero-fer", "lanterne-pierre", "moss-stone-lantern", "infected-root-cluster",
    "quarantine-barrier", "emergency-generator", "vending-machine", "damaged-power-relay",
    "sealed-cargo-crate", "cyber-shrine-lantern", "coolant-pipe"]);
  const models = new Map(), layouts = [];
  await Promise.all(["feudal", "contemporary", "cyber"].map(id => requestBitmap(fpsAtlasBitmap(id)).decode()));
  for (const [i, def] of defs.entries()) {
    const mission = makeFpsMission(def.crest ? 0 : i, new Set(), def);
    game.fps.missions[0] = mission;
    const scheme = currentFpsMaterialScheme();
    const { props } = fpsInteriorFor(mission, scheme);
    check(props.length > 0, mission.label + " vide");
    const reserved = [mission.player, mission.altar, ...mission.lanterns, ...mission.enemies, mission.detour].filter(Boolean);
    for (const p of props) {
      const x = Math.floor(p.x), y = Math.floor(p.y);
      const label = mission.label + " · " + p.file;
      let gap = Infinity;
      for (let v = y - 1; v <= y + 1; v++) {
        for (let u = x - 1; u <= x + 1; u++) {
          if (isFpsWalkableCell(mission.map[v][u])) continue;
          const dx = Math.max(0, u - p.x, p.x - u - 1), dy = Math.max(0, v - p.y, p.y - v - 1);
          gap = Math.min(gap, Math.hypot(dx, dy));
        }
      }
      const radius = p.width * 180 * Math.tan(Math.PI / 6) / 320;
      check(gap > radius && gap < 0.35, label + " hors bordure");
      check(reserved.every(q => Math.hypot(p.x - q.x, p.y - q.y) > 0.9), label + " gêne au départ");
      check(props.every(q => p === q || Math.hypot(p.x - q.x, p.y - q.y) > 2), label + " empilement");
      check(p.image, label + " sprite absent");
      if (lamps.has(p.file)) stats.lit++;
      if (p.file === "bassin-purification") stats.basins++;
      models.set(p.file, p);
    }
    stats[def.crest ? "arenaProps" : "campaignProps"] += props.length;
    layouts.push({ ...mission });
    if (mission.detour?.shortcut) {
      const positions = list => JSON.stringify(list.map(p => [p.x, p.y, p.file]));
      check(openFpsShortcut(mission), mission.label + " passage fermé");
      check(positions(fpsInteriorFor(mission, scheme).props) === positions(props), mission.label + " décor déplacé");
      stats.shortcuts++;
    }
  }
  stats.models = models.size;
  const images = new Set([...models.values()].map(p => p.image));
  await Promise.all([...images].map(image => requestBitmap(image).decode()));
  ctx.resetTransform();
  const draw = ctx.drawImage.bind(ctx);
  let calls;
  const altar = bitmapAssets.fpsAltars[0];
  await requestBitmap(altar).decode();
  let order, peakGlow;
  ctx.drawImage = (image, ...args) => {
    if (order && ctx.globalCompositeOperation === "screen") peakGlow = Math.max(peakGlow, ctx.globalAlpha);
    const source = image.kageScenerySource || image;
    if (images.has(source)) {
      calls.push(args);
      order?.push(ctx.globalAlpha);
    }
    if (source === altar) order?.push("autel");
    draw(image, ...args);
  };
  for (const mission of layouts) {
    game.fps.missions[0] = mission;
    calls = [];
    drawFps();
    check(calls.length, mission.label + " entrée vide");
    stats.entries++;
  }
  game.fps.missions[0] = layouts[0];
  for (const p of models.values()) {
    const scene = { props: [p] };
    const camera = depth => ({ x: p.x - depth, y: p.y, angle: 0 });
    game.fps.zBuffer.fill(20);
    for (const depth of [1.5, 3]) {
      calls = [];
      drawFpsSceneObjects(scene, camera(depth));
      check(calls.length === 1, p.file + " projection");
      const [, , sw, sh, x, y, w, h] = calls[0];
      check(Math.abs(x + w / 2 - 320) <= 0.5 && y + h === 180 + 180 / depth, p.file + " appui");
      check(w === Math.round(360 * p.width / depth) && h === Math.round(w * sh / sw), p.file + " déformation");
      check(h < 360 / depth, p.file + " plafond traversé");
    }
    calls = [];
    game.fps.zBuffer.fill(0.5);
    drawFpsSceneObjects(scene, camera(2));
    check(!calls.length, p.file + " visible derrière un mur");
    // Un fond gris révèle aussi bien une fuite de lumière qu'une ombre.
    const render = (time, reducedMotion, cameraX = 320) => {
      game.settings.reducedMotion = reducedMotion;
      game.elapsed = time;
      ctx.fillStyle = "#444";
      ctx.fillRect(0, 0, 640, 360);
      const eye = camera(2);
      eye.y -= (cameraX - 320) * 2 * Math.tan(Math.PI / 6) / 320;
      drawFpsSceneObjects(scene, eye);
      return new Uint32Array(ctx.getImageData(cameraX - 150, 70, 300, 240).data.buffer);
    };
    // Le montant occulte seulement le modèle. Les bords de son halo,
    // plus larges, restent hors du montant mais doivent disparaître.
    game.fps.zBuffer.fill(20);
    const margin = Math.ceil(45 * p.width) + 1;
    game.fps.zBuffer.fill(0.5, 160 - margin, 160 + margin);
    const hidden = render(0, false);
    check(hidden.every(c => c === hidden[0]), p.file + " halo derrière un mur");
    game.fps.zBuffer.fill(0.5);
    game.fps.zBuffer.fill(20, 160);
    const strip = render(0, false);
    let visible = 0;
    for (let i = 0; i < strip.length; i++) {
      if (strip[i] === hidden[0]) continue;
      check(i % 300 >= 150, p.file + " dépassement du montant");
      visible++;
    }
    check(visible, p.file + " masquage intégral au coin du mur");
    game.fps.zBuffer.fill(20);
    const paused = render(0, false);
    const same = (a, b) => a.every((c, i) => c === b[i]);
    check(same(paused, render(0, false)), p.file + " animation en pause");
    check(same(render(0, true), render(1, true)), p.file + " mouvement réduit");
    const animated = lamps.has(p.file) || p.file === "bassin-purification";
    check(same(paused, render(0.54, false)) !== animated, p.file + " animation");
    if (lamps.has(p.file)) {
      check(paused.subarray(201 * 300).some(c => c !== hidden[0]), p.file + " reflet absent");
    }
    if (p.file === "cyber-shrine-lantern") {
      // En quittant l'axe de la caméra, le reflet s'écarte de la ligne
      // verticale de la lanterne et suit le plan des dalles.
      for (const x of [180, 460]) {
        const pixels = render(0, true, x);
        let moment = 0;
        for (let i = 207 * 300; i < pixels.length; i++) {
          if (pixels[i] !== hidden[0]) moment += i % 300 + 0.5 - 150;
        }
        check(moment * (x - 320) > 0, "reflet hors perspective");
      }
    }
    // L'accessoire passe en avant de l'autel mais laisse voir la cible.
    for (const offset of [-0.5, 0.5]) {
      order = [];
      peakGlow = 0;
      const target = { x: p.x + offset, y: p.y };
      drawFpsSceneObjects(scene, camera(2), [target],
        { definition: { altarAssetIndex: 0 }, altar: target, purified: true });
      if (offset > 0) check(order[0] === "autel" && order[1] > 0 && order[1] < 0.45,
        p.file + " cible masquée");
      else check(order[0] === 1 && order[1] === "autel", p.file + " profondeur inversée");
      if (offset > 0 && lamps.has(p.file)) check(peakGlow > 0 && peakGlow < 0.1, p.file + " lueur devant la cible");
    }
    order = null;
  }
  return stats;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.fpsPropsProbe = { ctx, game, FPS_DEFS, bitmapAssets, fpsAtlasBitmap, requestBitmap, makeFpsMission,
          isFpsWalkableCell, fpsInteriorFor, currentFpsMaterialScheme, openFpsShortcut, drawFpsSceneObjects, drawFps };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    const stats = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.equal(stats.entries, 38);
    assert.equal(stats.models, 23);
    assert.equal(stats.lit, 217);
    assert.equal(stats.basins, 25);
    assert.equal(stats.shortcuts, 7);
    assert.equal(stats.campaignProps + stats.arenaProps, 525);
    console.log("Décors FPS", stats);
  } finally { await browser.close(); }
})();
