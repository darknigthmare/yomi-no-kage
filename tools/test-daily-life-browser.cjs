"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { setCurrentSideArea, updateStreetPost, updateRoadsideLife, nearbyStreetPost,
    draw, currentWorldProps, currentSideSurfaces, exchangeWithTraveller, enterFps } = dayProbe;
  const route = KageLevels.campaignRuntime.linearRoute;
  const labels = new Set(), contacts = new Set(), sites = new Set();
  const stats = { sites: 0, contacts: 0, actions: 0, done: 0, paid: 0, interrupts: 0, restored: 0 };
  const button = k => document.getElementById("encounter-" + k);
  const check = (v, label) => { if (!v) throw Error(label); };
  const advance = n => { while (n--) updateStreetPost(1 / 60); };
  function jump(id, elapsed, still) {
    const { game: g } = dayProbe;
    setCurrentSideArea(id, null, true);
    g.elapsed = elapsed;
    g.settings.reducedMotion = still;
    g.transition = 0;
    g.side.enemies = [];
    updateStreetPost(0);
    const { post, player: p } = g.side;
    check(post?.id === id, id + " atelier");
    Object.assign(p, { x: post.x - p.w / 2 - 23, grounded: true, y: 300 - p.h });
    g.side.cameraX = Math.max(0, post.x - 315);
    return post;
  }
  for (const shift of ["day", "night"]) {
    const elapsed = shift === "day" ? 90 : 420;
    const still = shift === "night";
    for (const id of route) {
      let post = jump(id, elapsed, still);
      const label = id + " " + shift;
      const { x, action } = post;
      sites.add(x + id);
      labels.add(action);
      check(post.state === "idle" && post.shift === shift, label + " horaire");
      const { game: g } = dayProbe;
      const { side } = g;
      for (const a of side.roadside) if (a.person) contacts.add(a.person[0]);
      const { player: p } = side;
      check(currentSideSurfaces().some(a => a.y === 300 && a.x <= x - 34 && a.x + a.w >= x + 34), label + " appuis");
      check(!currentWorldProps().some(a => a.layer !== "back" && a.x < x + 34 && a.x + a.width > x - 34), label + " encombré");
      g.side.escort = {};
      check(!nearbyStreetPost(), label + " escorte");
      g.side.escort = null;
      g.side.room = {};
      check(!nearbyStreetPost(), label + " salle");
      g.side.room = null;
      p.grounded = false;
      check(!nearbyStreetPost(), label + " saut");
      p.grounded = true;
      check(nearbyStreetPost() === post, label + " portée");
      KageGame.interact();
      check(post.state === "adjust", label + " prise en main");
      side.enemies = [{ hp: 1, x: x + 75, w: 17 }];
      advance(3);
      check(post.state === "idle" && !nearbyStreetPost(), label + " combat");
      stats.interrupts++;
      side.enemies = [];
      KageGame.interact();
      if (!still) {
        KageGame.interact();
        check(post.misses === 1 && post.state === "adjust", label + " essai");
        for (let i = 0; i < 160 && Math.abs(post.needle - post.goal) > 0.06; i++) advance(1);
      } else {
        const before = post.time;
        advance(15);
        check(post.needle === post.goal && post.time === before, label + " mouvement réduit");
      }
      draw();
      const wallet = KageSave.load().currencies.mon;
      KageGame.interact();
      check(post.state === "ready" && KageSave.load().currencies.mon === wallet, label + " réussite");
      if (id === route[0]) {
        await KageGame.start({ continue: true });
        stats.restored++;
      }
      post = jump(id, still ? 90 : 420, still);
      check(post.state === "ready" && post.shift === shift, label + " attente à la relève");
      const { player, roadside } = dayProbe.game.side;
      const a = post.host;
      check(roadside.includes(a), label + " interlocuteur");
      Object.assign(player, { x: a.x - player.w / 2 - 25, y: a.y - player.h });
      KageGame.interact();
      check(dayProbe.game.status === "encounter" && button("accept").textContent.includes("+12"), label + " dialogue");
      button("alt").click();
      check(!button("accept").textContent.includes("+12"), label + " autres sujets");
      button("close").click();
      if (id === route[1]) {
        const full = KageSave.load();
        full.currencies.mon = 9999999;
        KageSave.save(full);
        KageGame.interact();
        check(button("accept").disabled && post.state === "ready", label + " bourse pleine");
        button("close").click();
        full.currencies.mon = wallet;
        KageSave.save(full);
      }
      KageGame.interact();
      const beforeReport = KageSave.load().currencies.mon;
      button("accept").click();
      check(post.state === "done" && button("note").textContent.includes("+12"), label + " accord");
      exchangeWithTraveller("report");
      button("close").click();
      check(KageSave.load().currencies.mon === beforeReport + 12, label + " paie unique " + [beforeReport, KageSave.load().currencies.mon, post.state]);
      stats.paid += 12;
      stats.done++;
      post = jump(id, elapsed, still);
      check(post.state === "done" && !nearbyStreetPost(), label + " retour");
      draw();
    }
  }
  const last = jump(route[0], 0, false);
  for (const [t, phase] of [[0, "dawn"], [90, "day"], [315, "dusk"], [430, "night"]]) {
    const { game: g } = dayProbe;
    g.elapsed = t;
    updateStreetPost(0.01);
    updateRoadsideLife(g.side, 0.01);
    check(last.phase === phase, phase + " relève");
  }
  enterFps(1, false);
  check(!nearbyStreetPost() && !KageGame.getState().streetEvent, "pas de poste en intérieur");
  return { ...stats, sites: sites.size, actions: labels.size, contacts: contacts.size };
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
        window.dayProbe = { get game() { return game; }, setCurrentSideArea, updateStreetPost, updateRoadsideLife,
          nearbyStreetPost, currentWorldProps, currentSideSurfaces, exchangeWithTraveller, draw, enterFps,
          pressControl, releaseInputGuard, suspendControls };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    await page.evaluate(async () => {
      await KageGame.start();
      window.atPost = id => {
        const { game: g } = dayProbe;
        const profile = KageSave.load();
        delete profile.decisions["street:" + id + ":day"];
        KageSave.save(profile);
        dayProbe.setCurrentSideArea(id, null, true);
        g.elapsed = 100;
        g.transition = 0;
        g.settings.reducedMotion = true;
        g.side.enemies = [];
        dayProbe.updateStreetPost(0);
        const { player, post } = g.side;
        Object.assign(player, { x: post.x - player.w / 2 - 23, grounded: true, y: 300 - player.h });
        dayProbe.draw();
      };
      atPost("kai-forest-pass");
    });
    const state = () => page.evaluate(() => KageGame.getState().streetEvent.state);
    await page.keyboard.press("e");
    assert.equal(await state(), "adjust");
    await page.keyboard.press("e");
    assert.equal(await state(), "ready");
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => atPost("castle-armory"));
      const interact = page.locator('.touch-button[data-action="interact"]');
      await interact.tap({ timeout: 5000 });
      assert.equal(await state(), "adjust");
      await interact.tap({ timeout: 5000 });
      assert.equal(await state(), "ready");
    }
    await page.evaluate(() => {
      atPost("cyber-neon-market");
      const pad = { mapping: "standard", index: 0, axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })) };
      Object.defineProperty(navigator, "getGamepads", { value: () => [pad] });
      let now = performance.now();
      const tick = pressed => {
        pad.buttons[5].pressed = pressed;
        KageControls.poll(now += 16, true, dayProbe.pressControl, dayProbe.releaseInputGuard, dayProbe.suspendControls);
      };
      tick(false);
      tick(true);
      tick(true);
      if (dayProbe.game.side.post.state !== "adjust") throw Error("appui prolongé");
      tick(false);
      tick(true);
    });
    assert.equal(await state(), "ready");
    assert.deepEqual(errors, []);
    assert.deepEqual(report, { sites: 28, contacts: 38, actions: 14, done: 56, paid: 672, interrupts: 56, restored: 2 });
    console.log("Services du jour et de la nuit", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
