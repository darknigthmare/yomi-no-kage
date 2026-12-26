"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

// Repartir des décisions au format des anciennes chroniques. Déclencher le
// mauvais temps avec la simulation du lieu, sans imposer de météo au poste.
async function audit() {
  const { setCurrentSideArea, updateStreetPost, updateRoadsideLife, nearbyStreetPost,
    currentAtmosphere, draw, drawRoadsideLife, ctx, currentSideSurfaces } = probe;
  const route = KageLevels.campaignRuntime.linearRoute;
  const fronts = new Set(), contacts = new Set();
  const stats = { sites: 0, contacts: 0, fronts: 0, repairs: 0, saved: 0, supplies: 0, layouts: 0, news: 0 };
  const check = (v, label) => { if (!v) throw Error(label); };
  function jump(id, elapsed = 90, still = false) {
    const { game: g } = probe;
    g.elapsed = elapsed;
    g.transition = 0;
    g.settings.reducedMotion = still;
    setCurrentSideArea(id, null, true);
    g.side.enemies = [];
    updateStreetPost(0);
    const { player: p, post } = g.side;
    Object.assign(p, { x: post.x - p.w / 2, grounded: true, y: 300 - p.h });
    g.side.cameraX = Math.max(0, post.x - 315);
    return post;
  }
  function pixels(e) {
    ctx.save();
    ctx.fillStyle = "#181821";
    ctx.fillRect(0, 0, 640, 360);
    ctx.translate(300 - e.x, 0);
    drawRoadsideLife(probe.game.side);
    ctx.restore();
    return ctx.canvas.toDataURL();
  }
  function weather(e) {
    const atmosphere = currentAtmosphere();
    let i = 0;
    while (!e.alert && i++ < 250) {
      atmosphere.advance(0.1, () => {});
      updateStreetPost(0.1);
    }
    check(e.alert && e.step === 1, e.id + " " + e.weather + " · alerte absente");
    fronts.add(e.weather);
  }
  const input = () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "e", code: "KeyE", bubbles: true }));
  const release = () => window.dispatchEvent(new KeyboardEvent("keyup", { key: "e", code: "KeyE", bubbles: true }));
  for (const [i, id] of route.entries()) {
    const prefix = "street:" + id + ":";
    const original = jump(id);
    const before = pixels(original);
    const save = KageSave.load();
    save.decisions[prefix + "day"] = "done";
    save.decisions["met:" + id + ":" + original.host.kind] = true;
    KageSave.save(save);
    const daytime = jump(id, 430);
    check(daytime.day && !daytime.night && daytime.state === "idle", id + " relève");
    const day = pixels(daytime);
    check(before !== day, id + " effet diurne");
    const both = KageSave.load();
    both.decisions[prefix + "night"] = "done";
    KageSave.save(both);
    let post = jump(id, 90, i % 2 === 0);
    const lit = pixels(post);
    check(post.night && post.day && !post.alert && day !== lit, id + " effet nocturne");
    const initial = KageSave.load().hub.supplies;
    weather(post);
    check(pixels(post) !== lit, id + " alerte visible");
    const seen = new Set();
    while (post.alert) {
      const { side } = probe.game;
      const p = side.player;
      const marker = KageGame.getState().streetEvent.repair;
      const step = post.step;
      check(!seen.has(step) && step > 0 && step < 5, id + " étape " + step);
      seen.add(step);
      check(currentSideSurfaces().some(s => s.y === 300 && s.x <= marker.x - 7 && s.x + s.w >= marker.x + 7),
        id + " sol " + step);
      p.x = post.x - p.w / 2 + (marker.x > post.x ? -21 : 21);
      KageGame.interact();
      check(post.step === step, id + " mauvais côté");
      p.x = marker.x - p.w / 2;
      side.enemies = [{ hp: 1, x: post.x + 77, w: 17 }];
      check(!nearbyStreetPost(), id + " combat");
      side.enemies = [];
      updateStreetPost(0);
      draw();
      input();
      release();
      check(probe.game.status === "playing" && post.step !== step, id + " action bloquée " + step);
      stats.repairs++;
      if (step === 1) {
        if (i % 7 === 0) await KageGame.start({ continue: true });
        post = jump(id, 440, true);
        check(post.alert && post.step === 2, id + " reprise");
        stats.saved++;
      }
    }
    const result = jump(id);
    check(result.protected && !result.alert && !result.step && pixels(result) !== lit, id + " consolidation");
    stats.layouts++;
    const player = probe.game.side.player;
    player.x = result.host.x - player.w / 2 - 25;
    player.y = result.host.y - player.h;
    KageGame.interact();
    const line = document.getElementById("encounter-line").textContent;
    check(probe.game.status === "encounter" && line.includes(KageDailyLife.memory(result, result.host)),
      id + " témoignage " + line);
    stats.news++;
    document.getElementById("encounter-close").click();
    for (let k = 0; k < 150; k++) {
      currentAtmosphere().advance(0.1, () => {});
      updateStreetPost(0.1);
      updateRoadsideLife(probe.game.side, 0.1);
    }
    check(!nearbyStreetPost() && KageSave.load().hub.supplies === initial + 1, id + " prime unique");
    stats.supplies++;
    for (const a of probe.game.side.roadside.filter(a => a.person)) {
      check(KageDailyLife.memory(result, a) && a.x >= a.left && a.x <= a.right, id + " habitant");
      contacts.add(a.person[0]);
    }
    stats.sites++;
  }
  await KageGame.start({ continue: true });
  const streets = KageGame.campaignSnapshot().streets;
  check(streets.every(e => e.protected && e.day && e.night), "reprise générale");
  KageGame.openCampaign();
  const summary = document.getElementById("street-count").textContent;
  check(summary.includes("56/56") && summary.includes("28/28") &&
    document.querySelectorAll("#street-list h4").length === 28, summary);
  return { ...stats, fronts: fronts.size, contacts: contacts.size };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.probe = { get game() { return game; }, setCurrentSideArea, updateStreetPost, updateRoadsideLife,
          nearbyStreetPost, currentAtmosphere, drawRoadsideLife, ctx, currentSideSurfaces, draw };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    await page.evaluate(async () => {
      await KageGame.start();
      window.resumePost = () => {
        const id = "kai-forest-pass", prefix = "street:" + id + ":";
        const profile = KageSave.load();
        profile.hub.supplies = 9999;
        profile.decisions[prefix + "weather"] = 3;
        delete profile.decisions[prefix + "night"];
        KageSave.save(profile);
        const g = probe.game;
        g.elapsed = 440;
        probe.setCurrentSideArea(id, null, true);
        g.transition = 0;
        g.side.enemies = [];
        g.settings.reducedMotion = true;
        probe.updateStreetPost(0);
        const { player: p, post } = g.side;
        if (post.alert || post.state !== "idle") throw Error("Le service de nuit doit rester libre");
        g.elapsed = 90;
        probe.updateStreetPost(0);
        Object.assign(p, { x: KageGame.getState().streetEvent.repair.x - p.w / 2, grounded: true, y: 300 - p.h });
        probe.draw();
      };
    });
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => resumePost());
      await page.locator('.touch-button[data-action="interact"]').tap({ timeout: 5000 });
      assert.ok(await page.evaluate(() => KageGame.getState().streetEvent.protected && KageSave.load().hub.supplies === 9999));
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(report, { sites: 28, contacts: 38, fronts: 12, repairs: 89, saved: 28, supplies: 28, layouts: 28, news: 28 });
    console.log("Rues, anciennes chroniques, météo et protections", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
