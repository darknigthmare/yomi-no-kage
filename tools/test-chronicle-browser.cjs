"use strict";

// Node + Playwright. Passer l'URL de la racine locale servie en HTTP.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const baseUrl = process.argv[2] || "http://127.0.0.1:8765/";

async function testJournal(page) {
  await page.goto(baseUrl);
  await page.evaluate(async () => {
    await KageGame.start();
    KageGame.openCampaign();
  });
  const counters = page.locator("#campaign-completion");
  assert.match(await counters.innerText(), /0 %/);
  assert.equal(await page.innerText("[data-total]"), "0 %");
  assert.match(await counters.innerText(), /3\/53/);
  assert.match(await counters.innerText(), /Sauvetages bonus\s*0\/5/);
  assert.match(await counters.innerText(), /Lanternes recueillies\s*0\/10/);
  assert.match(await counters.innerText(), /Réserves ouvertes\s*0\/28/);
  assert.match(await page.innerText("#checkpoint-count"), /· 0$/);
  await page.click("#fragment-count");
  assert.equal(await page.locator("#fragment-list .missing-fragment").count(), 3);
  assert.match(await page.innerText("#fragment-list"), /2D · \d+:\d+:\d+ — FPS · \d+:\d+:\d+/);
  assert.doesNotMatch(await page.innerText("#fragment-list"), /neuf au départ/);
  assert.match(await page.innerText("#fragment-list"), /Le feu de garde · 0\/2/);
  await page.evaluate(() => {
    KageGame.campaignAction("close");
    const area = KageLevels.areas[KageLevels.startAreaId];
    const item = area.pickups.find(p => p.kind === "fragment");
    KageGame.debug.setPlayer2d({ x: item.x - 7, y: item.y - 7, vx: 0, vy: 0 });
    KageGame.debug.step(1 / 60);
    KageGame.openCampaign();
  });
  assert.match(await page.innerText("#fragment-count"), /1\/21/);
  assert.equal(await page.innerText("[data-total]"), "1 %");
  assert.match(await page.innerText("#campaign-act-list li.active"), /9 %/);
  assert.match(await page.innerText("#fragment-list"), /neuf au départ/);
  await page.reload();
  await page.evaluate(async () => {
    await KageGame.continue();
    KageGame.openCampaign();
  });
  await page.waitForSelector("#campaign-screen.active");
  assert.match(await page.innerText("#fragment-count"), /1\/21/);
  for (const [width, height] of [[390, 844], [568, 320], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await page.click('[data-journal-act="1"]');
    assert.equal(await page.evaluate(() => document.activeElement.id), "journal-act-1");
    assert.match(await page.innerText("#journal-act-1"), /9 %/);
    await page.waitForFunction(() => {
      const title = document.getElementById("journal-act-1");
      const pane = title.closest(".campaign-layout").getBoundingClientRect();
      const bounds = title.getBoundingClientRect();
      return bounds.top >= pane.top - 1 && bounds.bottom <= pane.bottom + 1;
    });
    assert.match(await page.innerText("#fragment-list"), /Étapes 1\/11/);
    assert.equal(await page.locator(".locked [data-journal-act]").count(), 0);
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll(".campaign-panel, .campaign-layout, .campaign-acts, .campaign-quests, .campaign-hub")]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
    assert.deepEqual(overflow, [], String(width));
  }
}

async function testTravel(page) {
  const [from, to] = await page.evaluate(() => {
    const profile = KageSave.load();
    const ids = KageLevels.campaignRuntime.linearRoute.slice(0, 2);
    const areas = ids.map(id => KageLevels.areas[id]);
    profile.progress.consumedCheckpointIds = areas.map(a => a.checkpoints[0].id);
    profile.campaign.completedZoneIds = areas.map(a => a.campaignZoneId);
    profile.campaign.completedObjectiveIds = areas.flatMap(a => a.objectives.map(o => o.id));
    KageSave.save(profile);
    return ids;
  });
  await page.reload();
  await page.evaluate(async () => {
    await KageGame.continue();
    KageGame.pause();
    KageGame.openCampaign();
  });
  await page.click("#checkpoint-count");
  const button = id => page.locator(`[data-campaign-action="travel"][data-campaign-id="${id}"]`);
  assert.equal(await button(from).isDisabled(), true);
  assert.match(await button(to).innerText(), /fragment/i);
  await button(to).click();
  await page.waitForFunction(id => {
    const state = KageGame.getState();
    return state.status === "playing" && state.sideAreaId === id && !state.pendingTravel;
  }, to);
  assert.equal(await page.evaluate(() => KageSave.getProgress().areaId), to);
}

async function testEpilogue(page) {
  const resumeArea = await page.evaluate(() => {
    const profile = KageSave.load();
    profile.progress.completed = true;
    KageSave.save(profile);
    if (KageSave.hasContinue()) throw Error("Une ancienne fin sans zone finale ne doit pas ouvrir l’épilogue");
    const final = KageLevels.areas[KageLevels.campaignRuntime.finalAreaId];
    profile.campaign.completedZoneIds.push(final.campaignZoneId);
    KageSave.save(profile);
    return profile.progress.areaId;
  });
  await page.reload();
  assert.equal(await page.innerText("#continue-button"), "EXPLORATION LIBRE");
  assert.match(await page.innerText("#continue-note"), /Victoire conservée/);
  await page.click("#start-button");
  await page.click("#new-game-confirm-cancel");
  await page.click("#continue-button");
  await page.waitForFunction(id => {
    const state = KageGame.getState();
    return state.status === "playing" && state.sideAreaId === id;
  }, resumeArea);
  await page.click("#campaign-button");
  await page.waitForSelector("#campaign-screen.active");
  assert.equal(await page.evaluate(() => KageSave.getProgress().completed), true);
  assert.match(await page.innerText("#fragment-count"), /1\/21/);
  const before = await page.innerText("[data-total]");
  const pending = await page.evaluate(() => KageGame.campaignSnapshot().completion.pendingRewards);
  assert.ok(pending > 0);
  await page.click("[data-refuge-dojo]");
  assert.equal(await page.innerText("#dojo-unlocked-count"), String(3 + pending));
  await page.click("#dojo-close");
  await page.waitForSelector("#campaign-screen.active");
  assert.equal(await page.innerText("[data-total]"), before);
  assert.equal(await page.evaluate(() => KageGame.campaignSnapshot().completion.pendingRewards), 0);
  assert.equal(await page.evaluate(() => KageSave.getProgress().completed), true);
}

async function testArtbook(page) {
  await page.goto(new URL("assets.html", baseUrl).href);
  const { execFileSync } = require("node:child_process");
  const report = JSON.parse(execFileSync(process.execPath,
    [require.resolve("./audit-completion.mjs"), "--json"], { encoding: "utf8" }));
  const audit = page.locator("#campaign-audit");
  await audit.locator(":scope > summary").click();
  const ratio = ({ ready, total, percent }) => ready + "/" + total + " (" + percent.toLocaleString("fr-FR") + " %)";
  assert.equal(await audit.locator(":scope > summary").textContent(),
    `Vues FPS dessinées · Campagne ${ratio(report.campaignViews)} · Bestiaire ${ratio(report.rosterViews)}`);
  assert.equal(await page.innerText("#mission-coverage"), "Toutes les missions · " + ratio(report.encounterViews));
  assert.equal(report.bossRush.length, 6);
  assert.equal(report.bossRushViews.total, 36);
  assert.equal(await page.locator("#coverage-acts h3").nth(-4).textContent(),
    "La procession des six · " + ratio(report.bossRushViews));
  assert.equal(report.oaths.length, 6);
  assert.equal(report.oathViews.ready, 36);
  assert.equal(await page.locator("#coverage-acts h3").nth(-3).textContent(),
    "Serments de minuit · " + ratio(report.oathViews));
  assert.equal(report.alliances.length, 5);
  assert.equal(report.allianceViews.ready, 60);
  assert.equal(await page.locator("#coverage-acts h3").nth(-2).textContent(),
    "Les cinq alliances · " + ratio(report.allianceViews));
  assert.equal(report.hunts.length, 10);
  assert.equal(report.huntViews.ready, 60);
  assert.equal(await page.locator("#coverage-acts h3").last().textContent(),
    "Chasse aux géants · " + ratio(report.huntViews));
  const challenges = [...report.bossRush, ...report.oaths, ...report.alliances, ...report.hunts];
  assert.deepEqual(await page.locator("#coverage-acts b").allTextContents(),
    [...report.acts, ...report.annexes, ...report.rescues, ...report.duels, ...challenges].map(row => ratio(row.views)));
  const stages = await page.locator("#coverage-acts details").evaluateAll((rows, count) => rows.slice(-count).map(row => ({
    label: row.querySelector("summary span").textContent,
    ids: [...row.querySelectorAll("[data-character]")].map(b => b.dataset.character),
  })), challenges.length);
  assert.deepEqual(stages, challenges.map(({ label, ids }) => ({ label, ids })));
  assert.ok(stages.every(stage => stage.ids.every(id => report.playableEnemies.includes(id))));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#coverage-acts summary").first().click();
  assert.equal(await audit.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  await page.click('[data-character="r09-haka-digger"]');
  assert.match(await page.textContent("#direction-source"), /dessinée/);
  assert.equal(await page.getAttribute('[data-view="front"]', "aria-pressed"), "true");
  await page.click("[data-compare]");
  await page.click('[data-animation="move"]');
  await page.click('[data-frame-index="4"]');
  const comparison = page.locator("#dialog-comparison");
  const { characters } = require("../assets/modular/registry.json");
  const banks = characters.find(c => c.id === "r09-haka-digger").fpsDirections;
  const expected = Object.fromEntries(Object.entries(banks).map(([id, bank]) => [id, bank.animations.move]));
  assert.equal(await comparison.locator("button").count(), 8);
  assert.match(await page.textContent("#direction-source"), /Pose 5 · 6\/6/);
  for (const [width, height] of [[390, 844], [780, 360], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    const cards = await comparison.locator("button").evaluateAll(async (buttons, sheets) => {
      const box = buttons[0].closest(".dialog-visual").getBoundingClientRect();
      return Promise.all(buttons.map(async button => {
        const icon = button.querySelector("i");
        const rect = icon.getBoundingClientRect();
        const image = new Image();
        image.src = icon.style.backgroundImage.slice(5, -2);
        await image.decode();
        return rect.top >= box.top && rect.bottom <= box.bottom
          && rect.left >= box.left && rect.right <= box.right
          && icon.style.backgroundPositionX === "80%" && image.naturalWidth === 576
          && image.src.endsWith("/" + sheets[button.dataset.angle]);
      }));
    }, expected);
    assert.ok(cards.every(Boolean), "Comparaison complète à " + width);
  }
  await comparison.locator('[data-angle="back-left"]').click();
  await page.waitForSelector('#dialog-image[alt*="Dos G"][alt$="Pose 5"]');
  assert.equal(await comparison.isVisible(), false);
  await page.click("#dialog-close");
  await page.click('[data-filter="original"]');
  const ids = report.playableEnemies.filter(id =>
    Object.values(characters.find(c => c.id === id).fpsDirections).filter(d => d.authoredDirection).length === 6);
  assert.equal(ids.length * 6, report.playableViews.ready);
  for (const id of ids) {
    await page.click(`.asset-card[data-id="${id}"]`);
    await page.click('[data-animation="attack"]');
    await page.click('[data-frame-index="3"]');
    // Une seule traversée du dialogue par personnage. L'événement load
    // sépare chaque changement de vue, y compris si la planche est en cache.
    const views = await page.evaluate(async () => {
      const el = document.getElementById("dialog-image");
      const result = [];
      for (const direction of ["front", "front-left", "left", "back-left", "back", "back-right", "right", "front-right"]) {
        const button = document.querySelector(`[data-view="${direction}"]`);
        if (!button?.checkVisibility() || button.disabled) throw Error("Vue inaccessible " + direction);
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error("Vue non chargée " + direction)), 12000);
          function loaded() {
            if (!el.alt.includes(button.textContent) || !el.alt.endsWith("ATTAQUE · Pose 4")) return;
            clearTimeout(timer);
            el.removeEventListener("load", loaded);
            resolve();
          }
          el.addEventListener("load", loaded);
          button.click();
        });
        result.push({
          direction, size: [el.naturalWidth, el.naturalHeight],
          file: document.getElementById("dialog-file").textContent,
          sourceLabel: document.getElementById("direction-source").textContent,
          pressed: button.getAttribute("aria-pressed"),
        });
      }
      return result;
    });
    for (const { direction, size, sourceLabel, file, pressed } of views) {
      assert.deepEqual(size, [96, 128], id + " " + direction);
      assert.equal(pressed, "true");
      assert.match(sourceLabel,
        ["left", "right"].includes(direction) ? /latéral/ : /dessinée/);
      // Les profils de la miko ont des noms de fichiers inversés.
      const source = id === "04-onryo-miko" ? ({ left: "right", right: "left" })[direction] || direction : direction;
      const bank = characters.find(c => c.id === id).fpsDirections[source];
      assert.equal(file, bank.animations.attack);
    }
    await page.click("#dialog-close");
  }
  const projected = characters.find(c => c.fpsDirections && !c.fpsDirections.front.authoredDirection);
  if (!projected) return;
  await page.click(`[data-filter="${projected.category}"]`);
  await page.click(`.asset-card[data-id="${projected.id}"]`);
  await page.click('[data-view="front"]');
  assert.match(await page.textContent("#direction-source"), /Projection/);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    page.setDefaultNavigationTimeout(60000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
    await testJournal(page);
    await testTravel(page);
    await testEpilogue(page);
    await testArtbook(page);
    assert.deepEqual(errors, []);
    console.log("OK — journal, reprise, voyage depuis la pause, exploration libre, trois formats et huit directions pour chaque personnage des missions et épreuves du refuge.");
  } finally {
    await browser.close();
  }
})();
