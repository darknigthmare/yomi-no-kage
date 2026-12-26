"use strict";

// Un seul appui par attaque. On place l'impact cinq millisecondes avant ou
// après la fin de la parade, y compris au milieu d'une image lente.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function measure([difficulty, windowMs]) {
  const { debug } = KageGame;
  const { currentMission, sideEnemyCombatProfile, fpsEnemyCombatProfile } = window.balance;
  const check = (v, tag) => { if (!v) throw Error(difficulty + " " + tag); };
  const out = { difficulty, impacts: 0 };
  for (const mode of ["side", "fps"]) {
    await KageGame.start();
    if (mode === "fps") debug.setMode("fps");
    const game = window.balance.game;
    const field = mode === "side" ? game.side : currentMission();
    const enemy = field.enemies.find(e => !e.boss);
    const p = field.player;
    field.enemies = [enemy];
    const spec = (mode === "side" ? sideEnemyCombatProfile : fpsEnemyCombatProfile)(enemy);
    game.transition = game.engagementGrace = game.invulnerable = 0;
    game.stamina = 10;
    enemy.attackCooldown = 5;
    for (let i = 0; i < 10; i++) debug.step(0.02);
    out[mode + "Recovery"] = Math.round((game.stamina - 10) * 500) / 100;
    debug.setPlayerCombat({ invulnerable: 0 });
    debug.damagePlayer(20, { mode });
    out[mode + "Loss"] = Math.round((100 - game.health) * 100) / 100;
    for (const step of [1 / 60, 0.033, 0.05]) {
      for (const offset of [-5, 5]) {
        Object.assign(game, { stamina: 100, health: 100, playerPosture: 0, playerStagger: 0,
          guardTimer: 0, counterTimer: 0, guardHeld: false, hitStop: 0, hurtTimer: 0, invulnerable: 0 });
        Object.assign(enemy, { hurtTimer: 0, posture: 0, attackHitApplied: false, attackDuration: spec.attackDuration,
          attack: spec.attackDuration * (1 - spec.activeAt) + (windowMs + offset) / 1000 });
        if (mode === "side") {
          Object.assign(p, { x: 90, facing: 1, y: 300 - p.h, grounded: true, vx: 0, vy: 0 });
          Object.assign(enemy, { x: p.x + 14, y: 300 - enemy.h, facing: -1 });
        } else {
          p.angle = 0;
          Object.assign(enemy, { x: p.x + 0.38, y: p.y });
          enemy.ai.heading = Math.PI;
        }
        const before = game.perfectParries;
        check(KageGame.guard(), "garde refusée");
        KageGame.releaseGuard();
        check(Math.round(game.parryTimer * 1000) === windowMs, "durée");
        for (let t = 0; t < 0.35 && game.perfectParries === before && game.health === 100; t += step) debug.step(step);
        const perfect = game.perfectParries > before;
        check(perfect === (offset < 0) && (perfect || game.health < 100),
          [mode, step, offset, game.health, game.parryTimer, enemy.attack].join(" · "));
        out.impacts++;
      }
    }
  }
  await KageGame.start();
  check(KageGame.openCampaign(), "refuge");
  check(KageGame.campaignAction("duel", KageLevels.duelists[0].id).ok, "défi");
  check(KageGame.getState().difficulty === "standard", "défi sans modificateur");
  KageGame.interact();
  check(KageGame.getState().difficulty === difficulty, "retour du défi");
  return out;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.balance = { get game(){return game}, currentMission, sideEnemyCombatProfile, fpsEnemyCombatProfile };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    const base = process.argv[2] || "http://127.0.0.1:8765/";
    await page.goto(base);
    await page.tap("#settings-button");
    await page.tap("#settings-measure");
    for (const [width, height] of [[320, 240], [352, 264], [568, 320], [812, 375], [390, 844]]) {
      await page.setViewportSize({ width, height });
      for (const selector of [".settings-panel", ".settings-grid"]) {
        const [overflow, available] = await page.locator(selector).evaluate(node =>
          [node.scrollWidth - node.clientWidth, node.clientHeight]);
        assert.ok(!overflow && available >= 65, [width, height, selector, overflow, available].join(" · "));
      }
    }
    await page.tap("#settings-done");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    await page.evaluate(() => KageGame.start());
    for (const mode of ["side", "fps"]) {
      if (mode === "fps") await page.evaluate(() => KageGame.debug.setMode("fps"));
      await page.waitForFunction(view => KageGame.frameReport(true).some(r => r.mode === view && r.frames >= 5), mode);
    }
    await page.evaluate(() => KageGame.pause());
    await page.tap("#pause-settings-button");
    const report = await page.innerText("#frame-report");
    assert.match(report, /2D · \d+ i\/s .*FPS · \d+ i\/s/);
    const paused = await page.evaluate(() => KageGame.frameReport(true));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    assert.deepEqual(await page.evaluate(() => KageGame.frameReport(true)), paused);
    await page.tap("#settings-measure");
    assert.deepEqual(await page.evaluate(() => KageGame.frameReport(true)), []);
    const results = [];
    for (const pair of [["story", 250], ["standard", 180], ["veteran", 130]]) {
      await page.goto(base);
      await page.tap("#settings-button");
      await page.selectOption("#settings-difficulty", pair[0]);
      assert.match(await page.innerText("#difficulty-note"), new RegExp(pair[1] + " ms"));
      await page.tap("#settings-done");
      await page.reload();
      await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
      assert.equal(await page.evaluate(() => KageGame.getState().difficulty), pair[0]);
      results.push(await page.evaluate(measure, pair));
    }
    for (const mode of ["side","fps"]) {
      const [gentle, normal, hard] = results;
      const loss = mode + "Loss", recovery = mode + "Recovery";
      assert.equal(gentle[loss], normal[loss] * 0.7);
      assert.equal(hard[loss], normal[loss] * 1.25);
      assert.ok(gentle[recovery] > normal[recovery] && normal[recovery] > hard[recovery]);
    }
    assert.deepEqual(errors, []);
    console.table(results);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
