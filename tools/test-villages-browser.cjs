"use strict";

// Les trois états se déduisent de la sauvegarde, sans drapeau supplémentaire.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function audit() {
  const { setCurrentSideArea, updateSideCheckpoint, updateVillageWatch, drawSide, currentWorldProps,
    sideStrikeBlocked, ESCORTS } = streetTest;
  const { areas, campaignRuntime, rescueFpsMissions } = KageLevels;
  const route = campaignRuntime.linearRoute;
  const profile = KageSave.load();
  let checks = 0;
  profile.decisions = {};
  profile.secrets = {};
  for (const id of route) {
    const check = (v, msg) => { if (!v) throw Error(id + " · " + msg); };
    const a = areas[id];
    setCurrentSideArea(id, "campaignWest", true);
    const { game } = streetTest;
    const { side } = game;
    const v = side.village;
    profile.campaign.completedZoneIds = [];
    profile.progress.consumedCheckpointIds = [];
    KageSave.save(profile);
    check(v?.stage === 0, "fermeture");
    const { left, right, x, guard } = v;
    check(a.groundSegments.some(g => g.x <= Math.min(left, x - 47)
      && g.x + g.w >= Math.max(right, x + 47)), "sol");
    check(!sideStrikeBlocked(left, right), "porte");
    check(!currentWorldProps().some(p => p.layer !== "back" && p.x < x + 47
      && p.x + p.width > x - 47), "décor");
    side.cameraX = Math.max(0, v.x - 320);
    game.transition = 0;
    drawSide();
    // Atteindre le foyer en jeu. Certaines zones se terminent dès ce contact.
    side.player.x = a.checkpoints[0].x - side.player.w / 2;
    check(updateSideCheckpoint() && v.stage > 0, "activation du foyer");
    profile.progress.consumedCheckpointIds = [a.checkpoints[0].id];
    KageSave.save(profile);
    check(v.stage === 1 && guard === v.guard, "veille");
    const enemies = side.enemies;
    side.enemies = [];
    game.settings.reducedMotion = false;
    const advance = n => {
      for (let i = 0; i < n; i++) {
        updateVillageWatch(side, 1 / 60);
        check(guard.x >= left && guard.x <= right, "limites");
      }
    };
    advance(50);
    check(guard.x > left, "ronde");
    side.enemies = [{ x: Math.min(right, guard.x + 98) - 4, w: 8, hp: 3 }];
    advance(22);
    check(guard.alert && guard.lift > 0 && guard.facing === 1, "alerte");
    side.enemies = [];
    drawSide();
    advance(160);
    check(!guard.alert && !guard.lift, "retour au calme");
    game.settings.reducedMotion = true;
    const frozen = JSON.stringify(guard);
    advance(12);
    check(JSON.stringify(guard) === frozen, "mouvement réduit");
    game.settings.reducedMotion = false;
    side.activeEncounterId = "test";
    advance(12);
    check(JSON.stringify(guard) === frozen, "retrait pendant un duel");
    side.activeEncounterId = null;
    side.enemies = enemies;
    profile.campaign.completedZoneIds = [a.campaignZoneId];
    profile.progress.consumedCheckpointIds = [];
    KageSave.save(profile);
    check(v.stage === 2, "réouverture");
    drawSide();
    checks += 3;
  }
  profile.campaign.completedZoneIds = [];
  for (const r of ESCORTS) {
    profile.decisions["heir:" + r.area] = true;
    for (const id of [r.area, r.next]) {
      setCurrentSideArea(id, null, true);
      KageSave.save(profile);
      const v = streetTest.game.side.village;
      if (v.stage !== 1 || !v.families.includes(r)) throw Error("Héritage · " + id);
    }
  }
  for (const mission of rescueFpsMissions) {
    setCurrentSideArea(mission.sourceAreaId, null, true);
    profile.secrets[mission.secretId] = true;
    KageSave.save(profile);
    const v = streetTest.game.side.village;
    if (v.reunion !== mission.id || v.stage !== 2) throw Error(mission.id);
  }
  profile.campaign.completedZoneIds = route.map(id => areas[id].campaignZoneId);
  KageSave.save(profile);
  await KageGame.start({ continue: true });
  const villages = KageGame.campaignSnapshot().completion.route.flatMap(a => a.villages);
  KageGame.openCampaign();
  return {
    checks, open: villages.filter(v => v.stage === 2).length,
    reunions: villages.filter(v => v.reunion).length,
    banners: villages.flatMap(v => v.banners).length,
    chapters: document.querySelectorAll("#village-list h4").length,
    count: document.getElementById("village-count").textContent,
  };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 648 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.streetTest = { get game() { return game; }, setCurrentSideArea, currentWorldProps,
          updateSideCheckpoint, updateVillageWatch, drawSide, sideStrikeBlocked, ESCORTS };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    await page.setViewportSize({ width: 360, height: 740 });
    const journal = await page.evaluate(() => {
      document.getElementById("village-count").click();
      const list = document.getElementById("village-list");
      return list.clientWidth > 0 && list.scrollWidth <= list.clientWidth;
    });
    assert.ok(journal, "Journal sur téléphone");
    assert.deepEqual(errors, []);
    assert.deepEqual(report, { checks: 84, open: 28, reunions: 5, banners: 14, chapters: 7, count: "Relais ouverts · 28/28" });
    console.log(report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
