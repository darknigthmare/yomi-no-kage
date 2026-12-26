"use strict";

// Le dialogue et les transactions passent par les commandes du jeu.
// L'instrumentation place les deux interlocuteurs et écarte les adversaires.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

function install() {
  window.meet = (id, index = 0) => {
    const { game, setCurrentSideArea } = meetingTest;
    setCurrentSideArea(id, null, true);
    game.transition = 0;
    game.side.enemies = [];
    const actor = game.side.roadside.filter(a => a.person)[index];
    const p = game.side.player;
    Object.assign(p, { x: actor.x - p.w / 2 - 25, y: actor.y - p.h, grounded: true, vx: 0, vy: 0 });
    game.side.cameraX = Math.max(0, actor.x - 350);
    return actor;
  };
}

async function audit() {
  const { ROAD_MAIL, ROAD_SHOPS, exchangeWithTraveller } = meetingTest;
  const check = (v, msg) => { if (!v) throw Error(msg); };
  const button = k => document.getElementById("encounter-" + k);
  const close = () => button("close").click();
  const open = () => {
    KageGame.interact();
    check(meetingTest.game.status === "encounter", "dialogue inaccessible");
  };
  const game = meetingTest.game;
  const seen = new Set();
  for (const id of KageLevels.campaignRuntime.linearRoute) {
    meet(id);
    const actors = game.side.roadside.filter(a => a.person);
    check(actors.length > 0, id);
    for (let i = 0; i < actors.length; i++) {
      const current = meet(id, i);
      const name = current.person[0];
      check(!seen.has(name), name + " · doublon");
      seen.add(name);
      const t = game.elapsed;
      const { mon } = KageSave.load().currencies;
      open();
      check(button("name").textContent.startsWith(name + " ·"), name);
      KageGame.debug.step(0.25);
      check(t === game.elapsed && game.status === "encounter", "le monde doit attendre");
      check(game.side.player.vx === 0 && current.facing === -game.side.player.facing, "face à face");
      close();
      check(game.status === "playing", "retour");
      check(KageSave.load().currencies.mon === mon, "discuter ne doit rien coûter");
    }
  }
  const actor = meet("kai-forest-pass");
  const { side } = game;
  side.enemies = [{ hp: 100, x: actor.x + 82, w: 15 }];
  KageGame.interact();
  check(game.status === "playing", "ennemi à portée");
  side.enemies = [];
  const doors = KageLevels.areas[side.areaId].portals;
  doors.push({ type: "side", collision: "solidDoor", x: actor.x - 12, blockWidth: 6, interactionRange: 1 });
  KageGame.interact();
  check(game.status === "playing", "mur entre les interlocuteurs");
  doors.pop();
  side.player.y -= 37;
  KageGame.interact();
  check(game.status === "playing", "autre étage");
  meet(ROAD_SHOPS[0]);
  const empty = KageSave.load();
  empty.currencies.mon = 0;
  KageSave.save(empty);
  open();
  check(button("accept").disabled && button("alt").disabled, "prix");
  exchangeWithTraveller("supplies");
  close();
  check(!KageGame.campaignSnapshot().mail[0].sold, "vente sans fonds");
  for (const { from } of ROAD_MAIL) {
    meet(from);
    open();
    button("accept").click();
    close();
  }
  await KageGame.start({ continue: true });
  const mail = () => KageGame.campaignSnapshot().mail;
  check(mail().every(m => m.state === "carrying"), "colis conservés après reprise");
  const full = KageSave.load();
  const previous = structuredClone(full);
  full.currencies.mon = 9999999;
  full.currencies.tamahagane = 999999;
  full.hub.supplies = 9999;
  KageSave.save(full);
  meet(ROAD_SHOPS[0]);
  open();
  check(button("accept").disabled && button("alt").disabled, "réserves pleines");
  exchangeWithTraveller("supplies");
  close();
  meet(ROAD_MAIL[0].to);
  open();
  check(button("accept").disabled, "bourse pleine");
  exchangeWithTraveller("give");
  close();
  check(mail()[0].state === "carrying" && !mail()[0].sold, "aucune perte au plafond");
  KageSave.save(previous);
  for (const { from, to, reply, thanks } of ROAD_MAIL) {
    meet(to);
    const { mon } = KageSave.load().currencies;
    open();
    button("accept").click();
    check(button("line").textContent.includes(reply), "remise à " + to);
    exchangeWithTraveller("give");
    close();
    check(KageSave.load().currencies.mon === mon + 80, "revenu " + to);
    meet(from);
    open();
    check(button("accept").hidden, "une seule remise " + from);
    check(button("line").textContent.includes(thanks), "retour à " + from);
    close();
  }
  const wallet = KageSave.load();
  wallet.currencies.mon = 1000;
  KageSave.save(wallet);
  let cost = 0;
  for (const [i, id] of ROAD_SHOPS.entries()) {
    meet(id);
    open();
    button(i % 2 ? "alt" : "accept").click();
    cost += i % 2 ? 160 : 80;
    exchangeWithTraveller(i % 2 ? "supplies" : "tamahagane");
    close();
    check(KageSave.load().currencies.mon === 1000 - cost, id + " · débit unique");
  }
  await KageGame.start({ continue: true });
  const restored = KageSave.load();
  check(restored.hub.supplies === wallet.hub.supplies + 4
    && restored.currencies.tamahagane === wallet.currencies.tamahagane + 3, "lots enregistrés");
  check(mail().every(m => m.sold && m.state === "delivered"), "stocks et livraisons à la reprise");
  KageGame.openCampaign();
  check(document.getElementById("errand-count").textContent.includes("7/7"), "journal");
  check(document.querySelectorAll("#errand-list h4").length === 7, "actes");
  KageGame.closeCampaign();
  meet(ROAD_SHOPS[0]);
  open();
  check(button("accept").hidden && button("alt").hidden, "stock unique");
  close();
  return { contacts: seen.size, letters: ROAD_MAIL.length, merchants: ROAD_SHOPS.length, cost };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      window.pad = { index: 0, mapping: "standard", axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      Object.defineProperty(navigator, "getGamepads", { value: () => [window.pad] });
    });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.meetingTest = { get game(){return game}, setCurrentSideArea, ROAD_MAIL, ROAD_SHOPS, exchangeWithTraveller };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(install);
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    assert.deepEqual(report, { contacts: 38, letters: 7, merchants: 7, cost: 800 });
    const state = () => page.evaluate(() => KageGame.getState().status);
    await page.evaluate(() => { meet("shigure-bamboo-grove", 1); });
    await page.keyboard.press("e");
    assert.equal(await state(), "encounter");
    assert.ok(await page.evaluate(() => document.getElementById("game-screen").inert));
    await page.keyboard.press("Escape");
    assert.equal(await state(), "playing");
    const pad = async index => {
      for (const pressed of [true, false]) await page.evaluate(([i, down]) => {
        window.pad.buttons[i].pressed = down;
        return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      }, [index, pressed]);
    };
    await page.evaluate(() => {
      const profile = KageSave.load();
      profile.decisions = {};
      KageSave.save(profile);
      meet("kai-forest-pass");
    });
    await pad(5);
    assert.equal(await state(), "encounter");
    await pad(0);
    assert.equal(await page.evaluate(() => KageGame.campaignSnapshot().mail[0].state), "carrying");
    await pad(1);
    assert.equal(await state(), "playing");
    for (const [width, height] of [[320, 568], [568, 320], [320, 240]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => { meet("forest-abandoned-camp"); });
      await page.tap('#touch-controls [data-action="interact"]');
      assert.equal(await state(), "encounter");
      const usable = await page.evaluate(() => {
        const panel = document.querySelector(".encounter-panel");
        return panel.scrollWidth <= panel.clientWidth && panel.scrollHeight <= panel.clientHeight && [...panel.querySelectorAll("button")]
          .every(b => b.getBoundingClientRect().height >= 44 && !b.disabled && b.getBoundingClientRect().right <= innerWidth);
      });
      assert.ok(usable, width + " × " + height);
      await page.tap("#encounter-close");
      assert.equal(await state(), "playing");
    }
    assert.deepEqual(errors, []);
    console.log("Rencontres, livraisons, stock, reprise et trois formats tactiles", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
