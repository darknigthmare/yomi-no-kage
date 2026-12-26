"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

// Comparer les points réellement dessinés après les deux retournements
// (attelage et conducteur), sans recopier la cinématique dans le test.
function checkHarness() {
  const { ctx, drawPasserby } = transportTest;
  const point = (x, y) => ctx.getTransform().transformPoint(new DOMPoint(x, y));
  let feet, end, hand, grips = 0, contacts = 0;
  const sample = (x, y, w, h, color) => {
    if (w === 6 && h === 3 && color === "#151425") feet.push(y === -3 ? point(x, y).x : null);
    if (w === 2 && h === 1 && color === "#ffc777") end = point(x + 1, y + 0.5);
  };
  const original = ctx.fillRect;
  ctx.save();
  ctx.resetTransform();
  ctx.fillRect = function (x, y, w, h) {
    if (this.fillStyle === "#d09772" && w === 3 && h === 3) hand = point(x + 1.5, y + 1.5);
  };
  try {
    for (let act = 1; act <= 7; act++) for (const direction of [-1, 1]) {
      let prev = [];
      for (let i = 0; i < 98; i++) {
        const c = { act, direction, phase: "safe", moving: i < 96, scare: i === 97 ? 1 : 0,
          clock: i / 60, stride: i * 0.5, x: 320 + direction * i * 0.5 };
        feet = [];
        end = hand = null;
        KageConvoys.draw(c, ctx, sample, drawPasserby, null, act >= 6 ? act - 3 : 0, 300);
        if (!end || !hand || Math.hypot(end.x - hand.x, end.y - hand.y) > 0.36) throw Error("Rêne détachée");
        grips++;
        if (feet.length !== 4 || feet.filter(x => x != null).length < 2) throw Error("Appui absent");
        if (c.moving) feet.forEach((x, k) => {
          if (x == null || prev[k] == null) return;
          if (Math.abs(x - prev[k]) > 1e-6) throw Error("Glissement du sabot");
          contacts++;
        });
        prev = feet;
      }
    }
  } finally {
    ctx.fillRect = original;
    ctx.restore();
  }
  return { grips, contacts };
}

async function audit() {
  const { setCurrentSideArea, updateRoadConvoy, roadConvoy, nearbyConvoy, currentSideSurfaces,
    draw, sideStrikeBlocked, enterFps } = transportTest;
  const check = (v, label) => { if (!v) throw Error(label); };
  const names = new Set(), jobs = new Set(), animals = new Set();
  const stats = { stops: 0, names: 0, jobs: 0, animals: 0, saved: 0, paid: 0, retreats: 0 };
  const state = () => KageGame.getState().convoy;
  const advance = n => { while (n--) updateRoadConvoy(1 / 60); };
  const use = () => {
    for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type,
      { key: "e", code: "KeyE", bubbles: true }));
  };
  function jump(id, reduced) {
    const { game: g } = transportTest;
    setCurrentSideArea(id, null, true);
    g.settings.reducedMotion = reduced;
    g.transition = 0;
    g.side.enemies = [];
    const c = roadConvoy();
    check(c, id + " · halte");
    const p = g.side.player;
    Object.assign(p, { x: c.halt - p.w / 2, grounded: true, y: 300 - p.h, vx: 0 });
    g.side.cameraX = Math.max(0, c.halt - 320);
    return c;
  }
  window.convoyJump = jump;
  for (const [i, id] of KageLevels.campaignRuntime.linearRoute.entries()) {
    const reduced = i % 2 === 1;
    let c = jump(id, reduced);
    const { side } = transportTest.game;
    const p = side.player;
    check(side.pickups.every(item => Math.abs(item.x - c.halt) >= 92), id + " butin superposé");
    const ground = currentSideSurfaces().find(s => s.y === 300 && c.left >= s.x && c.right < s.x + s.w);
    check(ground && c.left <= c.halt && c.halt <= c.right && !sideStrikeBlocked(c.left, c.right), id + " traversee");
    advance(266);
    check(state().phase === "halt" && state().x === c.halt, id + " arrivée");
    if (reduced) {
      const frozen = JSON.stringify(c);
      advance(120);
      check(frozen === JSON.stringify(c), id + " mouvement réduit");
    }
    names.add(c.name);
    jobs.add(c.incident);
    animals.add(state().mount);
    side.enemies = [{ hp: 100, x: c.x + 55, w: 17 }];
    advance(1);
    check(state().danger && !nearbyConvoy(), id + " arrêt en combat");
    stats.retreats++;
    side.enemies = [];
    advance(90);
    p.grounded = false;
    check(!nearbyConvoy(), id + " saut");
    p.grounded = true;
    side.room = {};
    check(!nearbyConvoy(), id + " salle");
    side.room = null;
    side.escort = {};
    check(!nearbyConvoy(), id + " escorte");
    side.escort = null;
    draw();
    use();
    check(c.phase === "started", id + " première interaction");
    const px = state().target;
    p.x = c.halt + (px > c.halt ? -39 : 39) - p.w / 2;
    use();
    check(c.phase === "started", id + " mauvaise position");
    p.x = state().target - p.w / 2;
    if (c.act === 1) advance(70);
    if (c.act >= 3) {
      use();
      check(c.phase === "loaded", id + " récupération");
    }
    const phase = c.phase;
    if (!(i % 7)) await KageGame.start({ continue: true });
    c = jump(id, reduced);
    advance(1);
    check(c.phase === phase, id + " reprise");
    stats.saved++;
    const player = transportTest.game.side.player;
    player.x = state().target - player.w / 2;
    if (c.act === 1) advance(72);
    const profile = KageSave.load();
    const before = profile.currencies.mon;
    profile.currencies.mon = KageSave.currencyLimits.mon - 19;
    KageSave.save(profile);
    use();
    const full = KageSave.load();
    check(c.phase === phase && KageConvoys.journal(id, full.decisions).state === phase &&
      full.currencies.mon === profile.currencies.mon, id + " bourse presque pleine");
    full.currencies.mon = before;
    KageSave.save(full);
    use();
    check(c.phase === "safe", id + " départ");
    KageConvoys.help(c, state().target, () => {}, () => {});
    check(KageSave.load().currencies.mon === before + 20, id + " paie unique");
    stats.paid += 20;
    advance(150);
    check(c.x >= c.left && c.x <= c.right && !nearbyConvoy(), id + " route");
    if (!reduced) check(c.moving && c.x !== c.halt, id + " marche");
    draw();
    stats.stops++;
  }
  await KageGame.start({ continue: true });
  const saved = KageGame.campaignSnapshot().convoys;
  check(Object.values(saved).every(c => c.state === "safe"), "reprise générale");
  KageGame.openCampaign();
  check(document.getElementById("street-list").textContent.includes("28/28"), "journal");
  KageGame.closeCampaign();
  enterFps(1, false);
  check(!state() && !nearbyConvoy(), "convoi en FPS");
  return { ...stats, names: names.size, jobs: jobs.size, animals: animals.size };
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
        window.transportTest = { get game() { return game; }, setCurrentSideArea, updateRoadConvoy, roadConvoy,
          nearbyConvoy, currentSideSurfaces, draw, ctx, drawPasserby, sideStrikeBlocked, enterFps, pressControl, releaseInputGuard, suspendControls };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    console.log("Appuis et rênes", await page.evaluate(checkHarness));
    const report = await page.evaluate(audit);
    await page.evaluate(async () => {
      await KageGame.start();
      window.resetConvoy = () => {
        const id = "shigure-bamboo-grove";
        const save = KageSave.load();
        delete save.decisions["convoy:" + id];
        KageSave.save(save);
        convoyJump(id, true);
        transportTest.updateRoadConvoy(1 / 60);
        transportTest.draw();
      };
      window.followKitten = () => {
        const { player } = transportTest.game.side;
        player.x = KageGame.getState().convoy.target - player.w / 2;
      };
    });
    const phase = () => page.evaluate(() => KageGame.getState().convoy.phase);
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => resetConvoy());
      const interact = page.locator('.touch-button[data-action="interact"]');
      await interact.tap({ timeout: 5000 });
      assert.equal(await phase(), "started");
      await page.evaluate(() => followKitten());
      await interact.tap({ timeout: 5000 });
      assert.equal(await phase(), "safe");
    }
    await page.evaluate(() => {
      resetConvoy();
      const pad = { mapping: "standard", index: 0, axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })) };
      Object.defineProperty(navigator, "getGamepads", { value: () => [pad] });
      let now = performance.now();
      const tick = pressed => {
        pad.buttons[5].pressed = pressed;
        KageControls.poll(now += 16, true, transportTest.pressControl, transportTest.releaseInputGuard, transportTest.suspendControls);
      };
      tick(false);
      tick(true);
      followKitten();
      tick(true);
      if (KageGame.getState().convoy.phase !== "started") throw Error("appui prolongé");
      tick(false);
      tick(true);
    });
    assert.equal(await phase(), "safe");
    assert.deepEqual(errors, []);
    assert.deepEqual(report, { stops: 28, names: 28, jobs: 7, animals: 6, saved: 28, paid: 560, retreats: 28 });
    console.log("Convois", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
