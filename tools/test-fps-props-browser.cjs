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
    arenaProps: 0, shortcuts: 0, entries: 0, models: 0 };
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
  let order;
  ctx.drawImage = (image, ...args) => {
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
    // Un montant occulte la moitié gauche, y compris l'ombre portée.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 640, 360);
    game.fps.zBuffer.fill(20, 160);
    drawFpsSceneObjects(scene, camera(2));
    const strip = ctx.getImageData(250, 90, 140, 200).data;
    let visible = 0;
    for (let i = 0; i < strip.length; i += 4) {
      if (strip[i] === 255 && strip[i + 1] === 255 && strip[i + 2] === 255) continue;
      check(Math.floor(i / 4) % 140 >= 70, p.file + " dépassement du montant");
      visible++;
    }
    check(visible, p.file + " masquage intégral au coin du mur");
    // L'accessoire passe en avant de l'autel mais laisse voir la cible.
    game.fps.zBuffer.fill(20);
    for (const offset of [-0.5, 0.5]) {
      order = [];
      const target = { x: p.x + offset, y: p.y };
      drawFpsSceneObjects(scene, camera(2), [target],
        { definition: { altarAssetIndex: 0 }, altar: target, purified: true });
      if (offset > 0) check(order[0] === "autel" && order[1] > 0 && order[1] < 0.45,
        p.file + " cible masquée");
      else check(order[0] === 1 && order[1] === "autel", p.file + " profondeur inversée");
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
    assert.equal(stats.shortcuts, 7);
    assert.equal(stats.campaignProps + stats.arenaProps, 525);
    console.log("Décors FPS", stats);
  } finally { await browser.close(); }
})();
