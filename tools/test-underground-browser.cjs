"use strict";

// Les 28 trappes du rez-de-chaussée, les énigmes et les deux puits de la
// galerie, au clavier, en alternant les pas de simulation.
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
  Object.assign(window, { atDoor, tap, send });
}

async function audit() {
  const route = KageLevels.campaignRuntime.linearRoute;
  const profile = KageSave.load();
  const result = { puzzles: [0, 0, 0, 0, 0, 0, 0], returns: 0, jumps: 0, vaults: 0, names: 0 };
  profile.campaign.completedZoneIds = route.map(id => KageLevels.areas[id].campaignZoneId);
  KageSave.save(profile);
  for (const [i, id] of route.entries()) {
    const { game, update, drawSide } = street;
    const check = (v, msg) => { if (!v) throw Error(id + " · " + msg); };
    const dt = i % 2 ? 0.033 : 1 / 60;
    const wait = s => { for (let j = 0; j < Math.ceil(s / dt); j++) update(dt); };
    atDoor(id);
    game.settings.reducedMotion = i % 3 === 1;
    const { side } = game;
    const enter = () => tap(street.nearbyTraveller() ? "v" : "e");
    const ash = KageSave.load().currencies.yomiAsh;
    enter();
    const r = side.room;
    const p = r.player;
    const center = () => p.x + p.w / 2;
    const walk = x => {
      const right = x > center();
      const key = right ? "ArrowRight" : "ArrowLeft";
      send("keydown", key);
      for (let n = 0; n < 780 && (right ? center() < x : center() > x); n++) update(dt);
      send("keyup", key);
      wait(dt);
      check(Math.abs(center() - x) <= 6, "destination " + x + " · " + center());
    };
    walk(r.hatch);
    tap("e");
    check(KageGame.getState().room.underground === r.cellar && r.below, "descente");
    tap("e");
    check(!r.mine, "premier puits");
    tap("e");
    const m = r.mine;
    check(m && !m.door && !r.open && !r.prize, "isolé de l’étage");
    drawSide();
    send("keydown", "ArrowRight");
    wait(8);
    send("keyup", "ArrowRight");
    check(center() < 900 && center() > 840, "grille fermée");
    wait(0.7);
    function ascend(path) {
      // Saut depuis la galerie basse, puis impulsion vers la corniche suivante.
      for (const [j, ledge] of path.entries()) {
        if (j === 0) {
          walk(ledge.x);
          wait(0.85);
        }
        tap(" ");
        if (j > 0) walk(ledge.x);
        wait(j ? 0.37 : 0.85);
        check(p.grounded && p.y + p.h === ledge.y, "marche " + j + " · " + ledge.x + " · " + (p.y + p.h) + " / " + ledge.y);
        result.jumps++;
      }
    }
    const operate = n => {
      const node = m.nodes[n];
      if (p.y + p.h !== node.y || Math.abs(center() - node.x) > 40) {
        const path = n === 1 ? m.gallery : n === 2 ? m.eastern : null;
        if (path) {
          if (p.y + p.h !== 291) {
            walk(191);
            wait(0.8);
          }
          ascend(path);
        } else {
          walk(node.x);
          wait(0.8);
        }
      }
      check(KageRooms.nearest(r)?.n === n, "console " + n);
      tap("e");
      drawSide();
    };
    switch (r.act) {
      case 0:
        operate(1);
        check(!m.lamps, "pas de feu sans braise");
        [0, 1, 0, 2].forEach(operate);
        break;
      case 1:
        operate(m.tone.indexOf(2));
        check(!m.step, "fausse note");
        for (let k = 0; k < 3; k++) operate(m.tone.indexOf(k));
        break;
      case 2:
        ({ 5: [0, 2, 1], 7: [0, 2], 9: [0, 0, 0], 8: [2, 2] })[m.target].forEach(operate);
        break;
      case 3:
        for (let n = 0; n < 3; n++) for (let k = 0; k < 4 && m.pipes[n]; k++) operate(n);
        break;
      case 4:
        ({ 5: [0, 1], 7: [0, 2], 8: [1, 2] })[m.target].forEach(operate);
        break;
      case 5:
        operate(0);
        if (!game.settings.reducedMotion) {
          check(m.timer > 0, "alimentation");
          wait(21);
          check(!m.step, "délai expiré");
          operate(0);
        } else check(!m.timer, "délai accessible");
        operate(1);
        operate(2);
        break;
      case 6: {
        const mask = [...Array(8).keys()].find(k => ((k & 1 ? 5 : 0)
          ^ (k & 2 ? 3 : 0) ^ (k & 4 ? 7 : 0)) === m.target);
        for (let n = 0; n < 3; n++) if (mask & 1 << n) operate(n);
      }
    }
    wait(0.6);
    check(r.unlocked && m.door === 1, "grille ouverte");
    result.puzzles[r.act]++;
    walk(950);
    wait(0.85);
    ascend(m.reserve);
    drawSide();
    check(KageRooms.nearest(r)?.key === "vault", "reliquaire");
    tap("e"); tap("e");
    check(r.vault && KageSave.load().currencies.yomiAsh === ash + 1, "gain unique");
    walk(m.width - 75);
    wait(0.9);
    tap("e");
    check(!r.mine && !r.prize && !r.open, "deuxième puits");
    result.returns += 2;
    walk(78);
    tap("e");
    check(!side.room, "sortie vers la rue");
    enter();
    check(side.room?.vault && side.room.unlocked && !side.room.prize, "seconde visite");
    tap("e");
    if (i % 3 === 0) await new Promise(resolve => setTimeout(resolve, 10));
  }
  await KageGame.start({ continue: true });
  const villages = KageGame.campaignSnapshot().completion.route.flatMap(act => act.villages);
  result.vaults = villages.filter(v => v.room.vault && v.room.unlocked && v.room.below).length;
  result.names = new Set(villages.map(v => v.room.cellar)).size;
  result.engravings = new Set(villages.map(v => v.room.engraving).filter(Boolean)).size;
  KageGame.openCampaign();
  if ((document.getElementById("underground-count").textContent.match(/28\/28/g) || []).length !== 3) throw Error("Journal");
  KageGame.closeCampaign();
  return result;
}

(async () => {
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
        window.street = { get game() { return game; }, setCurrentSideArea, drawSide, update, nearbyTraveller };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    await page.evaluate(install);
    const report = await page.evaluate(audit);
    assert.deepEqual(report.puzzles, [3, 3, 4, 4, 5, 4, 5]);
    assert.equal(report.returns, 56);
    assert.ok(report.jumps > 170);
    assert.equal(report.vaults, 28);
    assert.equal(report.names, 28);
    assert.equal(report.engravings, 28);
    for (const [width, height] of [[390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => atDoor("kai-forest-pass"));
      const interact = page.locator('.touch-button[data-action="interact"]');
      await interact.tap({ timeout: 5000 });
      await page.evaluate(() => {
        const room = street.game.side.room;
        send("keydown", "ArrowRight");
        for (let n = 0; n < 180 && room.player.x < room.hatch; n++) street.update(1 / 60);
        send("keyup", "ArrowRight");
      });
      await interact.tap({ timeout: 5000 });
      assert.equal(await page.evaluate(() => KageGame.getState().room.underground), "Mine des braises");
      await interact.tap({ timeout: 5000 });
      assert.equal(await page.evaluate(() => KageGame.getState().room.underground), null);
      await page.evaluate(() => {
        send("keydown", "ArrowLeft");
        for (let n = 0; n < 180 && street.game.side.room.player.x > 74; n++) street.update(1 / 60);
        send("keyup", "ArrowLeft");
      });
      await interact.tap({ timeout: 5000 });
      assert.equal(await page.evaluate(() => KageGame.getState().room), null);
    }
    assert.deepEqual(errors, []);
    console.log("Souterrains", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
