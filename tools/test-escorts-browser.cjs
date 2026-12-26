"use strict";

// Rejouer les sept escortes seules, puis au clavier avec les patrouilles de la rue.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

function install() {
  const button = k => document.getElementById("encounter-" + k);
  const check = (v, msg) => { if (!v) throw Error(msg); };
  const meet = (id, name) => {
    const { game, setCurrentSideArea } = road;
    setCurrentSideArea(id, null, true);
    game.transition = game.engagementGrace = game.hurtTimer = game.attackTimer = game.playerStagger = 0;
    game.side.enemies.forEach(e => { e.dead = true; });
    const actor = game.side.roadside.find(a => a.person?.[0] === name);
    const p = game.side.player;
    Object.assign(p, { x: actor.x - p.w / 2 - 38, y: actor.y - p.h, grounded: true, vx: 0, vy: 0 });
    game.side.cameraX = Math.max(0, actor.x - 350);
    KageGame.interact();
    check(game.status === "encounter" && game.traveller === actor, name + " indisponible");
  };
  const begin = r => {
    meet(r.area, r.name);
    button("alt").click();
    check(button("line").textContent.includes(r.request), r.name + " requête");
    button("accept").click();
    check(road.game.side.escort?.route === r && road.game.status === "playing", r.name + " départ");
  };
  const walk = (until, frames = 1200) => {
    const { side } = road.game;
    const run = side.escort;
    const p = side.player;
    for (let i = 0; i < frames && side.escort && run.phase !== until; i++) {
      if (run.phase === "walk" || run.phase === "clear") {
        const d = run.route.goal - p.x - p.w / 2;
        p.x += Math.sign(d) * Math.min(Math.abs(d), 92 / 60);
      }
      road.updateEscort(side, 1 / 60);
    }
    check(until ? run.phase === until : !side.escort, run.route.name + " trajet " + until);
  };
  Object.assign(window, { button, check, meet, begin, walk });
}

async function mixedPatrols(dt) {
  const { ESCORTS, setCurrentSideArea } = road;
  const center = e => e.x + e.w / 2;
  const send = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key }));
  const tap = key => { send("keydown", key); send("keyup", key); };
  let patrols = 0, total = 0, mixed = 0;
  for (const r of ESCORTS) {
    KageSave.clear();
    await KageGame.start();
    setCurrentSideArea(r.area, null, true);
    const { game } = road;
    const { side } = game;
    const p = side.player;
    const actor = side.roadside.find(a => a.person?.[0] === r.name);
    const dir = Math.sign(r.goal - actor.x);
    game.transition = game.engagementGrace = 0;
    Object.assign(p, { x: actor.x - p.w / 2 + dir * 38, y: actor.y - p.h, grounded: true });
    // Seuls les gardes de la rue restent en jeu, à leurs emplacements et PV
    // d'origine. Le point de départ doit être sûr pour permettre le dialogue.
    for (const e of side.enemies) {
      const along = (center(e) - actor.x) * dir;
      e.dead = e.y + e.h !== actor.y || along < 110 || along > Math.abs(r.goal - actor.x) + 115;
    }
    const guards = side.enemies.filter(e => !e.dead);
    check(guards.length, r.name + " patrouille absente");
    KageGame.interact();
    button("alt").click();
    button("accept").click();
    check(side.escort, r.name + " départ");
    const seen = new Set();
    let overlap = false;
    const range = KageGame.debug.progressionSnapshot().melee.sideReach;
    let key;
    for (let frame = 0; frame < 45 / dt && side.escort; frame++) {
      const distance = e => Math.abs(center(e) - center(p));
      const living = side.enemies.filter(e => !(e.dead || e.dying || e.hp <= 0));
      for (const e of living) if (e.ambush) seen.add(e);
      if (living.some(e => e.ambush) && living.some(e => !e.ambush && distance(e) < 225)) overlap = true;
      const foe = living.filter(e => distance(e) < 215).sort((a, b) => distance(a) - distance(b))[0];
      const dx = (foe ? center(foe) : side.escort.phase === "fight" ? actor.x : r.goal) - center(p);
      const moving = foe ? Math.abs(dx) > range * 0.63 || (Math.abs(dx) > 10 && p.facing !== Math.sign(dx)) : Math.abs(dx) > 9;
      const next = moving ? (dx < 0 ? "a" : "d") : null;
      if (key !== next) {
        if (key) send("keyup", key);
        if (next) send("keydown", next);
        key = next;
      }
      if (living.some(e => e.ai?.state === "attack" && distance(e) < 120) && game.parryTimer <= dt) tap("u");
      else if (foe && Math.abs(dx) < range && !game.attackTimer && game.stamina > 10) tap("j");
      KageGame.debug.step(dt);
      check(game.status === "playing", r.name + " " + game.status);
    }
    if (key) send("keyup", key);
    check(KageSave.load().decisions["escort:" + r.area] === "safe",
      r.name + " " + side.escort?.phase + " " + p.x + " " + actor.x);
    check([...seen].every(e => e.hp <= 0), r.name + " assaillant en vie");
    total += seen.size;
    mixed += Number(overlap);
    patrols += guards.filter(e => e.hp <= 0).length;
  }
  return { total, mixed, patrols };
}

async function audit() {
  const { ESCORTS, updateEscort, updateSideEnemies, hitEnemy, areaThreat, sideStrikeBlocked } = road;
  const stats = { safe: 0, heirs: 0, enemies: 0, heals: 0 };
  const journal = () => KageGame.campaignSnapshot().escorts;
  const first = ESCORTS[0];
  meet(first.next, first.heir);
  check(button("alt").hidden && !road.game.traveller.heir, "héritage prématuré");
  button("close").click();
  begin(first);
  walk("fight");
  const beforeTravel = road.game.side.enemies;
  road.enterFps(0, false);
  check(road.game.mode === "fps" && !road.game.side.escort && !beforeTravel.some(e => e.ambush),
    "nettoyage lors du passage en FPS");
  await KageGame.start({ continue: true });
  begin(first);
  walk("fight");
  const areaEnemies = road.game.side.enemies;
  road.game.side.player.x = 200;
  updateEscort(road.game.side, 1 / 60);
  check(!road.game.side.escort && !areaEnemies.some(e => e.ambush), "abandon sans ennemi orphelin");
  await KageGame.start({ continue: true });
  check(journal()[0].state === "started", "reprise au départ");
  for (const [i, r] of ESCORTS.entries()) {
    const { game } = road;
    const { side } = game;
    game.settings.reducedMotion = i % 2 === 0;
    begin(r);
    const { actor } = side.escort;
    check(!sideStrikeBlocked(actor.x, r.goal), "porte " + r.name);
    check(KageLevels.areas[r.area].groundSegments.some(g =>
      g.y === actor.y && g.x <= Math.min(actor.x, r.goal) && g.x + g.w >= Math.max(actor.x, r.goal)), "sol " + r.name);
    walk("warning");
    check(side.escort.delay >= 1 && !side.enemies.some(e => e.ambush), "préavis " + r.name);
    walk("fight");
    const enemies = side.enemies.filter(e => e.ambush);
    check(enemies.length && !side.enemies.some(areaThreat), "embuscade facultative " + r.name);
    check(!road.sidePortalLockMessage({ requiresAreaClear: true }), "sortie indépendante " + r.name);
    check(!!road.game.side.enemies.find(e => !e.ambush), "patrouille " + r.name);
    const sentry = road.game.side.enemies.find(e => !e.ambush);
    sentry.dead = false;
    sentry.hp = 1;
    check(road.sidePortalLockMessage({ requiresAreaClear: true }).includes("1 INFECTÉ"), "seuil de campagne " + r.name);
    sentry.dead = true;
    check(enemies.every(e => e.modularEntry && !e.boss && e.hp > 0), "renforts " + r.name);
    const before = enemies.map(e => e.x);
    const savedX = actor.x;
    for (let f = 0; f < 32; f++) {
      updateSideEnemies(1 / 60);
      updateEscort(side, 1 / 60);
    }
    check(enemies.some((e, j) => e.x !== before[j]) && actor.x === savedX, "poursuite " + r.name);
    const { kills, score } = game;
    for (const e of enemies) {
      check(hitEnemy(e, 99, { mode: "side" }), "cible " + r.name);
      stats.enemies++;
    }
    check(kills === game.kills && score === game.score, "gain répétable");
    game.health = 60;
    updateEscort(side, 1 / 60);
    check(side.escort.phase === "clear" && game.health === 75, "soin " + r.name);
    stats.heals++;
    if (i === 0) {
      await KageGame.start({ continue: true });
      begin(r);
      check(road.game.side.escort.phase === "clear", "pas de combat en double");
      road.game.health = 75;
    }
    walk(null);
    check(road.game.health === 75 && journal()[i].state === "safe", "arrivée " + r.name);
    stats.safe++;
  }
  await KageGame.start({ continue: true });
  check(journal().every(r => r.state === "safe"), "escortes persistantes");
  for (const r of ESCORTS) {
    meet(r.next, r.heir);
    check(road.game.traveller.heir, "repère d’héritage " + r.heir);
    const stock = () => {
      const p = KageSave.load();
      return r.gift === "supplies" ? p.hub.supplies : p.currencies.tamahagane;
    };
    const before = stock();
    if (r === first) {
      const full = KageSave.load();
      full.hub.supplies = 9999;
      KageSave.save(full);
      button("alt").click();
      check(button("accept").disabled && !journal()[0].received, "réserve pleine");
      full.hub.supplies = before;
      KageSave.save(full);
      button("alt").click();
    }
    button("alt").click();
    check(button("line").textContent.includes(r.echo), "mémoire " + r.heir);
    button("accept").click();
    road.exchangeWithTraveller("inherit");
    button("close").click();
    check(stock() === before + 1, "héritage unique " + r.heir);
    stats.heirs++;
  }
  await KageGame.start({ continue: true });
  check(journal().every(r => r.received), "héritages persistants");
  KageGame.openCampaign();
  check(document.querySelectorAll("#escort-list h4").length === 7 &&
    document.getElementById("escort-count").textContent.includes("Héritages 7/7"), "journal");
  KageGame.closeCampaign();
  return stats;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage({ hasTouch: true });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.road = { get game(){return game}, setCurrentSideArea, ESCORTS, exchangeWithTraveller,
          areaThreat, sidePortalLockMessage, enterFps, sideStrikeBlocked, updateEscort, updateSideEnemies, hitEnemy };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/", { timeout: 90000 });
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(install);
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    assert.deepEqual(report, { safe: 7, heirs: 7, enemies: 12, heals: 7 });
    for (const [width, height] of [[320, 568], [568, 320], [320, 240]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => {
        const p = KageSave.load();
        p.decisions = {};
        KageSave.save(p);
        const r = road.ESCORTS[0];
        meet(r.area, r.name);
      });
      await page.tap("#encounter-alt");
      assert.ok(await page.evaluate(() => {
        const panel = document.querySelector(".encounter-panel");
        return panel.scrollWidth <= panel.clientWidth &&
          button("accept").getBoundingClientRect().height >= 44;
      }));
      await page.tap("#encounter-accept");
      assert.equal(await page.evaluate(() => road.game.side.escort?.phase), "walk");
    }
    // Approche réelle au clavier puis une attaque ordinaire sur un assaillant.
    await page.keyboard.down("a");
    await page.waitForFunction(() => road.game.side.escort?.phase === "warning", null, { timeout: 18000 });
    await page.keyboard.up("a");
    await page.waitForFunction(() => road.game.side.escort?.phase === "fight", null, { timeout: 12000 });
    await page.evaluate(() => {
      const { side } = road.game;
      const enemy = side.enemies.find(e => e.ambush);
      side.player.x = enemy.x + 22;
      side.player.facing = -1;
    });
    await page.keyboard.press("j");
    await page.waitForFunction(() => road.game.side.enemies.some(e => e.ambush && e.hp < e.maxHp), null, { timeout: 6000 });
    for (const dt of [0.033, 1 / 60]) {
      const patrols = await page.evaluate(mixedPatrols, dt);
      assert.deepEqual(patrols, { total: 12, mixed: 2, patrols: 9 });
      console.log("Escortes au clavier avec patrouilles", dt, patrols);
    }
    assert.deepEqual(errors, []);
    console.log("Escortes, embuscades, soins, héritages et reprise", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
