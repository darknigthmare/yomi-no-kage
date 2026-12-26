"use strict";

// Rejouer chaque bifurcation au clavier, sans avoir résolu la réserve de droite.
const assert = require("node:assert/strict");
const { run } = require("./test-relay-rooms-browser.cjs");

async function auditWings() {
  const route = KageLevels.campaignRuntime.linearRoute;
  const profile = KageSave.load();
  profile.campaign.completedZoneIds = route.map(id => KageLevels.areas[id].campaignZoneId);
  // Une sauvegarde de la version précédente garde ses trouvailles.
  profile.decisions["relay:" + route[0]] = { open: true, service: true, prize: true, vault: true, unlocked: true };
  KageSave.save(profile);
  const plans = new Set(), names = new Set();
  const report = { layouts: 0, names: 0, mapped: 0, wings: 0, rewards: 0, steps: 0 };
  for (const [j, id] of route.entries()) {
    const dt = j % 2 ? 0.033 : 1 / 60;
    const { game, drawSide } = street;
    atDoor(id);
    game.settings.reducedMotion = j % 4 === 1;
    const enter = () => tap(street.nearbyTraveller() ? "v" : "e");
    enter();
    const r = game.side.room;
    const { walk, lift, gallery, advance, check } = driver(dt);
    plans.add(JSON.stringify([r.slots, r.levels, r.latch, r.glyphs]));
    names.add(r.wingName);
    check(!r.revealed && !r.mapped && !r.bonus, "aile initiale");
    if (!j) check(r.open && r.prize && r.unlocked && r.vault && r.service, "ancienne sauvegarde");
    walk(r.board);
    tap("e");
    check(r.mapped && r.reading, "plan");
    report.mapped++;
    drawSide();
    lift(true);
    check(!r.reading, "plan rangé en marchant");
    gallery(r.latch);
    tap("e");
    advance(Math.ceil(0.7 / dt));
    check(r.revealed && r.westDoor === 1, "loquet");
    report.wings++;
    gallery(r.lift);
    lift(false);
    const p = r.player;
    const before = KageSave.load().currencies;
    for (const [n, step] of r.wing.entries()) {
      if (!n) walk(step.x);
      tap(" ");
      if (n) walk(step.x);
      advance(Math.ceil((n ? 0.39 : 0.9) / dt));
      check(p.grounded && p.y + p.h === step.y, "cache · marche " + n);
      report.steps++;
    }
    drawSide();
    const [currency, number] = [["yomogi", 1], ["mon", 16], ["tamahagane", 1], ["yomiAsh", 1]][r.kind];
    const full = KageSave.load();
    full.currencies[currency] = KageSave.currencyLimits[currency] - number + 1;
    KageSave.save(full);
    tap("e");
    check(!r.bonus && KageSave.load().currencies[currency] === full.currencies[currency], "gain tronqué");
    full.currencies = before;
    KageSave.save(full);
    tap("e"); tap("e");
    const after = KageSave.load().currencies;
    check(r.bonus && after[currency] === before[currency] + number, "gain unique");
    report.rewards++;
    walk(78);
    advance(Math.ceil(0.9 / dt));
    tap("e");
    check(!game.side.room, "sortie de la galerie");
    enter();
    const room = game.side.room;
    check(room.mapped && room.revealed && room.bonus, "cache conservée");
    check(Boolean(room.open) === (j === 0) && Boolean(room.prize) === (j === 0), "parcours indépendants");
    walk(room.hatch);
    tap("e");
    check(room.mine, "accès au souterrain");
    tap("e");
    walk(78);
    tap("e");
    if (j % 5 === 0) await new Promise(resolve => setTimeout(resolve, 10));
  }
  report.layouts = plans.size;
  report.names = names.size;
  await KageGame.start({ continue: true });
  KageGame.openCampaign();
  const count = document.getElementById("wing-count").textContent;
  if (count.match(/28\/28/g)?.length !== 3) throw Error(count);
  KageGame.closeCampaign();
  return report;
}

run(async page => {
  const report = await page.evaluate(auditWings);
  console.log("Ailes ouest", report);
  assert.deepEqual(report, { layouts: 28, names: 28, mapped: 28, wings: 28, rewards: 28, steps: 111 });
  for (const [width, height] of [[390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => {
      atDoor("kai-forest-pass");
      tap("v");
      driver(1 / 60).walk(street.game.side.room.board);
    });
    const button = page.locator('.touch-button[data-action="interact"]');
    await button.tap({ timeout: 5000 });
    assert.ok(await page.evaluate(() => {
      driver(1 / 60).advance(510);
      street.drawSide();
      return street.game.side.room.reading;
    }));
    await button.tap({ timeout: 5000 });
    assert.equal(await page.evaluate(() => street.game.side.room.reading), false);
  }
}).catch(error => { console.error(error); process.exitCode = 1; });
