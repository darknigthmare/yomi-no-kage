"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function circuit() {
  const { setCurrentSideArea, updateRoadConvoy, roadConvoy, nearbyMerchant, sideStrikeBlocked,
    draw, enterFps } = tradeProbe;
  const check = (v, label) => { if (!v) throw Error(label); };
  const ids = KageLevels.campaignRuntime.linearRoute;
  const state = () => KageGame.getState().convoy.trade;
  const profile = () => KageSave.load();
  const amount = () => profile().currencies.mon;
  const balance = mon => {
    const p = profile();
    p.currencies.mon = mon;
    KageSave.save(p);
  };
  const use = () => {
    for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type,
      { key: "e", code: "KeyE", bubbles: true }));
  };
  const step = frames => { while (frames--) updateRoadConvoy(1 / 60); };
  const stats = { purchases: 0, sales: 0, visits: 0, rebates: 0, spent: 0, received: 0 };
  const fairs = new Set();
  let profit = 0;

  function jump(id, reduced = true) {
    const g = tradeProbe.game;
    setCurrentSideArea(id, null, true);
    g.settings.reducedMotion = reduced;
    g.transition = 0;
    const s = g.side;
    s.enemies = [];
    const c = roadConvoy();
    Object.assign(s.player, { x: c.halt - s.player.w / 2, grounded: true, y: 300 - s.player.h, vx: 0 });
    s.cameraX = Math.max(0, c.x - 320);
    step(1);
    draw();
    return c;
  }
  window.resetShop = () => {
    const p = profile();
    for (const id of ids) {
      p.decisions["convoy:" + id] = "safe";
      delete p.decisions["trade:" + id];
    }
    delete p.decisions["trade:load"];
    p.currencies.mon = 50;
    KageSave.save(p);
    jump(ids[0]);
  };

  jump(ids[0]);
  check(state().action === "help" && !nearbyMerchant(), "Dépannage obligatoire");
  resetShop();
  const first = state();
  check(first.action === "buy" && first.to === ids[1], "Ancienne sauvegarde");
  const { side } = tradeProbe.game;
  side.escort = {};
  check(!nearbyMerchant(), "Escorte");
  side.escort = null;
  side.room = {};
  check(!nearbyMerchant(), "Salle");
  side.room = null;
  use();
  check(state().review && amount() === 50, "Aperçu gratuit");
  side.player.x += 110;
  step(1);
  check(!state().review && amount() === 50, "Annulation par éloignement");
  side.player.x -= 110;
  use();
  side.enemies = [{ x: side.player.x + 30, w: 17, hp: 100 }];
  step(1);
  use();
  check(!nearbyMerchant() && !state().review && amount() === 50, "Interruption du marché");
  side.enemies = [];
  step(90);

  balance(first.cost - 1);
  use();
  use();
  check(amount() === first.cost - 1 && state().action === "buy", "Fonds insuffisants");
  balance(50);
  use();
  check(amount() === 50 - first.cost && state().action === "return", "Débit exact");
  use();
  step(140);
  check(amount() === 50 - first.cost && !state().review, "Appui pendant la remise");
  use();
  balance(KageSave.currencyLimits.mon);
  use();
  check(amount() === KageSave.currencyLimits.mon && state().action === "return", "Remboursement plafonné");
  balance(50 - first.cost);
  use();
  check(amount() === 50 && !profile().decisions["trade:load"], "Retour sans bénéfice");

  const stale = jump(ids[0]);
  use();
  jump(ids[0]);
  use();
  use();
  KageConvoys.trade(stale, stale.x, () => {}, () => {});
  check(amount() === 50 - first.cost && profile().decisions["trade:load"] === ids[0], "Devis périmé");
  jump(ids[3]);
  use();
  use();
  check(state().action === "travel" && amount() === 50 - first.cost, "Mauvais destinataire");

  const pending = profile();
  delete pending.decisions["convoy:" + ids[1]];
  KageSave.save(pending);
  jump(ids[1]);
  check(!nearbyMerchant() && state().action === "help", "Destinataire bloqué");
  use();
  const p = tradeProbe.game.side.player;
  p.x = KageGame.getState().convoy.target - p.w / 2;
  use();
  check(state().action === "sell" && amount() === 70 - first.cost, "Dépannage en transit");
  resetShop();
  for (const [i, id] of ids.entries()) {
    const reduced = i % 2 === 0;
    const next = ids[(i + 1) % ids.length];
    const act = KageLevels.areas[id].actOrder;
    const last = KageLevels.areas[next].actOrder !== act;
    const c = jump(id, reduced);
    const before = amount();
    if (!reduced) {
      step(26);
      check(c.moving && c.x !== c.halt, id + " · commerce itinérant");
    }
    const buy = state();
    const cost = 7 + act + i % 3 * 2 - (i ? 3 : 0);
    const price = 18 + act * 2 + i % 3 * 2 + (last ? 30 : 0);
    check(buy.action === "buy" && buy.cost === cost && buy.price === price && buy.to === next, id + " · tarif");
    if (buy.discount) stats.rebates++;
    use();
    check(state().review && amount() === before, id + " · devis");
    const x = c.x;
    step(36);
    check(c.x === x, id + " · arrêt");
    use();
    use();
    check(amount() === before - cost && state().action === "return", id + " · paiement");
    profit += amount() - before;
    stats.purchases++;
    stats.spent += cost;
    if (i % 4 === 0) await KageGame.start({ continue: true });
    const recipient = jump(next, reduced);
    const sale = state();
    check(sale.action === "sell" && sale.source === id && sale.price === price, id + " · reprise");
    use();
    const partner = state().partnerX;
    check(partner >= recipient.left && partner <= recipient.right && !sideStrikeBlocked(recipient.x, partner),
      id + " · arrivée du partenaire");
    step(85);
    draw();
    const d = Math.abs(recipient.x - state().partnerX);
    check(Math.abs(d - 202) < 1e-6 && (reduced ? partner === state().partnerX : recipient.meeting.stride > 0),
      id + " · appariement");
    stats.visits++;
    if (i === 0) {
      balance(KageSave.currencyLimits.mon - price + 1);
      use();
      check(amount() === KageSave.currencyLimits.mon - price + 1 && state().action === "sell", "Plafond vente");
      balance(before - cost);
      KageGame.openCampaign();
      const journal = document.getElementById("street-list").textContent;
      check(journal.includes("En transit") && journal.includes(sale.goods) && journal.includes(sale.buyer), "Journal actif");
      KageGame.closeCampaign();
    }
    const balanceAtSale = amount();
    use();
    use();
    step(135);
    draw();
    check(amount() === before - cost + price && !profile().decisions["trade:load"], id + " · vente unique");
    profit += amount() - balanceAtSale;
    stats.received += price;
    stats.sales++;
    step(145);
    check(state().partnerX == null && !state().exchange, id + " · séparation");
    jump(id);
    if (!last) { use(); use(); }
    check(state().sent && state().action === (last ? "fair" : "sold") && amount() === before - cost + price, id + " · stock unique");
    if (last) {
      check(state().fair && state().fair === sale.nextFair, id + " · ouverture de la foire");
      fairs.add(state().fair);
    }
  }
  await KageGame.start({ continue: true });
  const saved = Object.values(KageGame.campaignSnapshot().convoys);
  check(saved.length === ids.length && saved.every(x => x.trade.sent && x.trade.incoming && fairs.has(x.trade.fair)),
    "Événements sauvegardés");
  KageGame.openCampaign();
  const content = document.getElementById("street-list").textContent;
  check(content.includes("Commerce · 28/28") && content.includes("Foires · 7/7") && !content.includes("En transit"), "Journal final");
  KageGame.closeCampaign();
  // Les visites de zone peuvent aussi verser une prime de campagne.
  // Seul le delta de chaque transaction rentre dans le bilan commercial.
  let purchasesAtFairs = 0;
  for (let act = 1; act <= 7; act++) {
    const [shop, neighbor] = ids.filter(k => KageLevels.areas[k].actOrder === act);
    jump(shop);
    const { item, quantity, fee } = state().special;
    const full = profile();
    const initial = full.currencies[item];
    full.currencies[item] = KageSave.currencyLimits[item] - quantity + 1;
    KageSave.save(full);
    const mon = amount();
    use();
    use();
    check(amount() === mon && state().review, "Stock plein " + act);
    const restored = profile();
    restored.currencies[item] = initial;
    KageSave.save(restored);
    use();
    check(amount() === mon - fee && profile().currencies[item] === initial + quantity, "Offre " + act);
    jump(neighbor);
    use();
    use();
    check(state().action === "sold" && !state().special && amount() === mon - fee, "Stock partagé " + act);
    purchasesAtFairs++;
  }
  await KageGame.start({ continue: true });
  check(Object.values(KageGame.campaignSnapshot().convoys).every(c => c.trade.action === "sold"), "Foires persistantes");
  enterFps(1, false);
  check(!nearbyMerchant(), "Commerce en FPS");
  return { ...stats, fairs: fairs.size, profit, purchasesAtFairs };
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
        window.tradeProbe = { get game() { return game; }, setCurrentSideArea, updateRoadConvoy, roadConvoy,
          nearbyMerchant, draw, sideStrikeBlocked, enterFps, pressControl, releaseInputGuard, suspendControls };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(circuit);
    console.log("Commerce", report);
    await page.evaluate(async () => { await KageGame.start(); });
    const read = () => page.evaluate(() => KageGame.getState().convoy.trade);
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => resetShop());
      const interact = page.locator('.touch-button[data-action="interact"]');
      await interact.tap({ timeout: 5000 });
      assert.equal((await read()).review, true);
      await interact.tap({ timeout: 5000 });
      assert.equal((await read()).action, "return");
    }
    await page.evaluate(() => {
      resetShop();
      const pad = { mapping: "standard", index: 0, axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })) };
      Object.defineProperty(navigator, "getGamepads", { value: () => [pad] });
      let now = performance.now();
      const tick = pressed => {
        pad.buttons[5].pressed = pressed;
        KageControls.poll(now += 16, true, tradeProbe.pressControl, tradeProbe.releaseInputGuard, tradeProbe.suspendControls);
      };
      tick(false);
      tick(true);
      tick(true);
      if (!KageGame.getState().convoy.trade.review) throw Error("appui prolongé");
      tick(false);
      tick(true);
    });
    assert.equal((await read()).action, "return");
    assert.deepEqual(errors, []);
    assert.deepEqual([report.purchases, report.sales, report.visits, report.rebates, report.fairs], [28, 28, 28, 27, 7]);
    assert.equal(report.profit, report.received - report.spent);
    assert.equal(report.purchasesAtFairs, 7);
    console.log("Clavier, tactile vertical et horizontal, RB simulée");
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
