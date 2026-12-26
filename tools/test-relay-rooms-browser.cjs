"use strict";

// Portes de rue, transactions, traversée des deux étages et retour dans la
// même simulation, puis relecture du journal depuis le stockage du navigateur.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

function install() {
  const send = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key }));
  const tap = key => { send("keydown", key); send("keyup", key); };
  const atDoor = id => {
    const { game } = street;
    street.setCurrentSideArea(id, null, true);
    game.transition = game.shake = game.hurtTimer = game.attackTimer = game.dodgeTimer = 0;
    const { side } = game;
    const p = side.player;
    Object.assign(p, { x: side.village.x - p.w / 2, y: 300 - p.h, grounded: true });
    side.enemies.forEach(e => { e.dead = true; });
    side.cameraX = Math.max(0, p.x - 320);
    street.drawSide();
  };
  function driver(dt) {
    const { game, update, drawSide } = street;
    const { player: p, levels } = game.side.room;
    const center = () => game.side.room.player.x + p.w / 2;
    const advance = n => { for (let j = 0; j < n; j++) update(dt); };
    const check = (v, msg) => { if (!v) throw Error(game.side.areaId + " · " + msg); };
    const walk = x => {
      const right = x > center();
      const key = right ? "ArrowRight" : "ArrowLeft";
      send("keydown", key);
      for (let n = 0; n < 800 && (right ? center() < x : center() > x); n++) advance(1);
      send("keyup", key);
      advance(1);
      check(Math.abs(center() - x) <= 6, "destination " + x + " · " + center());
    };
    function lift(up) {
      walk(game.side.room.lift);
      tap("e");
      advance(Math.ceil(1.05 / dt));
      check(p.grounded && p.y + p.h === (up ? game.side.room.liftY : 292), "niveau");
      drawSide();
    }
    function gallery(x) {
      const from = levels.findIndex(d => center() >= d.left && center() < d.right && d.y === p.y + p.h);
      const to = levels.findIndex(d => d.x === x);
      const step = Math.sign(to - from);
      check(from >= 0 && to >= 0, "palier initial");
      for (let n = from; n !== to; n += step) {
        const a = levels[n], b = levels[n + step];
        walk(a.x + 29 * step);
        tap(" ");
        walk(b.x);
        advance(Math.ceil(0.16 / dt));
        check(p.grounded && p.y + p.h === b.y, "palier " + n + " vers " + (n + step) + " · " + (p.y + p.h) + " / " + b.y);
      }
    }
    return { advance, walk, lift, gallery, check };
  }
  Object.assign(window, { atDoor, tap, send, driver });
}

async function audit() {
  const route = KageLevels.campaignRuntime.linearRoute;
  const profile = KageSave.load();
  const result = { exits: 0, jumps: 0, services: 0, puzzles: [0, 0, 0], seals: 0, shortcuts: 0 };
  profile.currencies.mon = 500;
  atDoor(route[0]);
  tap("v");
  if (street.game.side.room) throw Error("Relais fermé");
  profile.campaign.completedZoneIds = route.map(id => KageLevels.areas[id].campaignZoneId);
  KageSave.save(profile);
  for (const [i, id] of route.entries()) {
    const { game, update, drawSide } = street;
    const check = (v, msg) => { if (!v) throw Error(id + " · " + msg); };
    const dt = i % 2 ? 1 / 30 : 1 / 60;
    const advance = n => { for (let j = 0; j < n; j++) update(dt); };
    atDoor(id);
    game.health = 60;
    game.settings.reducedMotion = i % 3 === 1;
    const { side } = game;
    const enter = () => tap(street.nearbyTraveller() ? "v" : "e");
    const foe = { x: side.village.x, w: 12, hp: 2 };
    side.enemies.push(foe);
    enter();
    check(!side.room, "menace ignorée");
    side.enemies.pop();
    const outside = JSON.stringify([side.player, side.enemies, side.projectiles, side.village.guard, game.elapsed]);
    enter();
    check(side.room?.id === id && KageGame.getState().room, "entrée");
    drawSide();
    for (const key of ["j", "l", "u", "h", "k", "v"]) tap(key);
    check(!game.attackTimer && !game.guardTimer && !game.dodgeTimer && game.mode === "side", "combat en intérieur");
    KageGame.pause();
    check(game.status === "paused", "pause");
    KageGame.pause();
    const { walk, lift, gallery } = driver(dt);
    const r = side.room;
    walk(r.desk);
    const purse = KageSave.load().currencies;
    if (r.kind === 1) {
      const poor = KageSave.load();
      poor.currencies.mon = 0;
      KageSave.save(poor);
      tap("e");
      check(!r.service && KageSave.load().currencies.yomogi === purse.yomogi, "crédit");
      poor.currencies.mon = purse.mon;
      poor.currencies.yomogi = KageSave.currencyLimits.yomogi;
      KageSave.save(poor);
      tap("e");
      check(!r.service && KageSave.load().currencies.mon === purse.mon, "débit alors que le sac est plein");
      poor.currencies = purse;
      KageSave.save(poor);
    }
    tap("e"); tap("e");
    const afterwards = KageSave.load().currencies;
    check(r.service && [
      game.health === 72,
      afterwards.mon === purse.mon - 12 && afterwards.yomogi === purse.yomogi + 1,
      afterwards.mon === purse.mon + 8,
      afterwards.tamahagane === purse.tamahagane + 1,
    ][r.kind], "service");
    result.services++;
    lift(true);
    lift(false);
    lift(true);
    const press = n => {
      gallery(r.glyphs[n]);
      tap("e");
      drawSide();
    };
    if (r.type === 1) {
      const mask = [...Array(8).keys()].find(k => (r.lights ^ (k & 1 ? 3 : 0)
        ^ (k & 2 ? 7 : 0) ^ (k & 4 ? 6 : 0)) === 7);
      for (let n = 0; n < 3; n++) if (mask & 1 << n) press(n);
    } else {
      press((r.route[0] + 1) % 3);
      check(!r.open && r.step === 0, "erreur de séquence");
      r.route.forEach(press);
    }
    advance(29);
    check(r.open && r.panel === 1, "cloison");
    result.puzzles[r.type]++;
    // Marcher dans la brèche puis refaire le parcours en sautant.
    gallery(r.levels[r.reserve - 1].x);
    walk(r.partition);
    advance(Math.ceil(0.9 / dt));
    check(r.player.y + r.player.h === 292, "retour après une chute");
    lift(true);
    gallery(r.treasure.x);
    check(r.player.y + r.player.h === r.treasure.y, "franchissement");
    result.jumps++;
    drawSide();
    tap("e"); tap("e");
    check(r.prize && KageSave.load().currencies.mon === afterwards.mon + 12, "coffret");
    gallery(r.escape.x);
    tap("e");
    check(!side.room, "sortie de la réserve");
    result.shortcuts++;
    check(outside === JSON.stringify([side.player, side.enemies, side.projectiles, side.village.guard, game.elapsed]), "rue altérée");
    enter();
    check(side.room?.open && side.room.prize && side.room.service, "seconde visite");
    walk(side.room.desk);
    tap("e");
    check(KageSave.load().currencies.mon === afterwards.mon + 12, "double encaissement");
    walk(78);
    tap("e");
    check(!side.room, "sortie principale");
    result.exits++;
    if (i % 5 === 0) await new Promise(resolve => setTimeout(resolve, 10));
  }
  await KageGame.start({ continue: true });
  const villages = KageGame.campaignSnapshot().completion.route.flatMap(act => act.villages);
  result.seals = new Set(villages.filter(v => v.room.prize).map(v => v.room.token)).size;
  KageGame.openCampaign();
  if ((document.getElementById("interior-count").textContent.match(/28\/28/g) || []).length !== 3) throw Error("Journal");
  KageGame.closeCampaign();
  return result;
}

async function run(test) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 648 }, hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => { window.requestAnimationFrame = () => 1; });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.street = { get game() { return game; }, setCurrentSideArea, drawSide, update, nearbyTraveller,
          pressControl, releaseInputGuard, suspendControls };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    await page.evaluate(install);
    if (test) {
      await test(page);
      assert.deepEqual(errors, []);
      return;
    }
    const report = await page.evaluate(audit);
    assert.deepEqual(report, { exits: 28, jumps: 28, services: 28, puzzles: [19, 4, 5], seals: 28, shortcuts: 28 });
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => atDoor("kai-forest-pass"));
      const button = page.locator('.touch-button[data-action="interact"]');
      await button.tap({ timeout: 5000 });
      assert.ok(await page.evaluate(() => Boolean(KageGame.getState().room)));
      await button.tap({ timeout: 5000 });
      assert.equal(await page.evaluate(() => KageGame.getState().room), null);
    }
    // Manette standard virtuelle. Aucun appui maintenu ne doit ressortir
    // automatiquement du relais au passage du seuil.
    await page.evaluate(() => {
      atDoor("kai-forest-pass");
      const pad = { mapping: "standard", index: 0, axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })) };
      Object.defineProperty(navigator, "getGamepads", { value: () => [pad] });
      let now = performance.now();
      const tick = (frames, rb, axis = 0) => {
        pad.buttons[5].pressed = rb;
        pad.axes[0] = axis;
        for (let i = 0; i < frames; i++) {
          KageControls.poll(now += 16, true, street.pressControl, street.releaseInputGuard, street.suspendControls);
          if (street.game.side.room) street.update(1 / 60);
        }
      };
      tick(2, false);
      tick(10, true);
      const initial = KageGame.getState().room?.player.x;
      if (!initial) throw Error("Entrée manette");
      tick(2, false);
      tick(14, false, -1);
      if (initial <= KageGame.getState().room.player.x) throw Error("Stick gauche");
      tick(1, true);
      if (KageGame.getState().room) throw Error("Sortie manette");
    });
    assert.deepEqual(errors, []);
    console.log("Relais 2D · clavier, tactile et manette virtuelle", report);
  } finally { await browser.close(); }
}

module.exports = { run };
if (require.main === module) run().catch(err => { console.error(err); process.exitCode = 1; });
