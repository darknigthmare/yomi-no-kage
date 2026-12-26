"use strict";

// Le joueur est placé au pied de la première échelle de chaque foyer.
// Les deux voies, la traversée du pont et les déclenchements sont pilotés
// au clavier, en orientant seulement le regard au milieu de chaque case.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

function audit() {
  const { game, enterFps, drawFps, update } = test;
  const send = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key }));
  const tap = key => { send("keydown", key); send("keyup", key); };
  const layouts = new Set(), hazards = new Set(), failures = new Set();
  const report = { steps: 0, hazards: 0, branches: 0, bridges: 0, relics: 0, warnings: {} };
  const initial = KageSave.load().currencies.yomiAsh;
  const setting = (difficulty, reducedMotion) => window.dispatchEvent(new CustomEvent("yomi:settings-updated",
    { detail: { difficulty, reducedMotion } }));
  for (const [i, m] of game.fps.missions.entries()) {
    function check(ok, msg) { if (!ok) throw Error(m.id + " · " + msg); }
    enterFps(i, false);
    game.transition = game.dodgeTimer = game.attackTimer = 0;
    game.weaponSwap = null;
    Object.assign(m.player, KageHeights.landing(m).start);
    const original = JSON.stringify(m.player);
    const health = game.health;
    for (const e of m.enemies) e.dead = true;
    let h, p, r;
    function enter() {
      if (m.gallery) tap("v");
      check(!m.gallery && JSON.stringify(m.player) === original, "retour hors galerie");
      tap("e");
      h = m.gallery;
      r = h.route;
      p = h.player;
      check(!h.solved && !h.found, "contamination de l’énigme des balcons");
      step(1, 7);
      step(1, 8);
      step(1, 9);
      if (!r.open) {
        check(!h.cells[10][1] && KageHeights.at(h).route === "open", "sceau");
        tap("e");
      }
      check(r.open && h.cells[10][1] && Boolean(h.cells[21][7]) === r.found, "état du pont central");
      check(h.nodes.every(player => !KageHeights.inPassage({ route: r, player })), "repérage des anciens balcons");
      for (let y = 10; y <= 21; y++) step(1, y);
      step(2, 21);
      step(3, 21);
    }
    const tick = () => update(1 / 30);
    function waitFor(fn, msg) {
      for (let k = 0; k < 350 && !fn(); k++) tick();
      check(fn(), msg);
    }
    function step(x, y, fail = false) {
      const d = h.cells[y]?.[x];
      check(d, "plateforme " + [x, y]);
      const t = !r.found && d.trap;
      const previous = h.cells[Math.floor(p.y)][Math.floor(p.x)].trap;
      if (t && previous !== t) {
        hazards.add(t.type);
        if (!fail && !["P", "B"].includes(t.type)) {
          waitFor(() => t.stage === "rest" && t.left > 1.45, "fenêtre de passage " + t.type);
        }
        report.hazards++;
      }
      p.angle = Math.atan2(y + 0.5 - p.y, x + 0.5 - p.x);
      const n = r.failures;
      send("keydown", "w");
      let k = 0;
      while (k++ < 32 && r.failures === n && Math.hypot(y + 0.5 - p.y, x + 0.5 - p.x) > 0.039) tick();
      send("keyup", "w");
      if (fail) return;
      check(r.failures === n && k <= 32, "trajet vers " + [x, y] + " depuis " + [p.x, p.y] + " / " + h.message);
      report.steps++;
    }
    const cross = d => step(d.x, d.y);
    const difficulty = ["story", "standard", "veteran"][i % 3];
    const reduced = i % 4 === 3;
    setting(difficulty, reduced);
    enter();
    check(!r.found && !r.latched && r.traps.length === 4, "première visite");
    layouts.add(JSON.stringify(r.lanes.map(a => a.map(d => [d.x, d.y]))));
    // Vérifier le cycle et provoquer un échec au premier obstacle de la voie haute.
    const t = r.traps[0];
    const first = r.lanes[0].findIndex(d => d.trap);
    r.lanes[0].slice(0, first).forEach(cross);
    const plate = r.lanes[0][first];
    const pressure = ["B", "P"].includes(t.type);
    if (pressure) step(plate.x, plate.y, true);
    else waitFor(() => t.stage === "warning", "premier cycle");
    check(t.stage === "warning", "préavis " + t.type + " / " + t.stage);
    const expected = ({ story: 1.65, standard: 1.18, veteran: 0.86 })[difficulty] + (reduced ? 0.45 : 0);
    check(Math.abs(t.duration - expected) < 0.001, "durée de préavis");
    report.warnings[difficulty + (reduced ? "-reduced" : "")] = expected;
    if (reduced) check(!h.time && !t.progress, "animation en mouvement réduit");
    drawFps();
    if (t.type === "L") {
      waitFor(() => t.stage === "rest", "fin du balayage");
      cross(plate);
      waitFor(() => t.stage === "live", "balayage suivant");
      for (let j = 0; j < 5; j++) tick();
      check(!r.failures, "détection d’un joueur immobile");
      send("keydown", "w");
      tick();
      send("keyup", "w");
    } else if (!pressure) {
      waitFor(() => t.stage === "live", "armement");
      drawFps();
      step(plate.x, plate.y, true);
    }
    waitFor(() => r.failures === 1, "échec " + t.type);
    check(p.x === r.fork.x && p.y === r.fork.y && game.health === health, "retour au fanion sans dégât");
    failures.add(t.type);
    waitFor(() => !r.lock, "fin du rappel");
    r.lanes[0].forEach(cross);
    step(16, 21);
    check(KageHeights.at(h)?.route === "relic", "relique par le nord");
    step(15, 21);
    for (const d of r.lanes[1].slice(0, -1).reverse()) {
      cross(d);
      if (d.x === 9) {
        check(!h.cells[21][9] && KageHeights.at(h)?.route === "bridge", "treuil");
        tap("e");
        check(r.latched && h.cells[21][9] && !h.cells[21][8], "demi-pont");
      }
    }
    step(3, 21);
    report.branches += 2;
    enter();
    check(r.latched && !r.found, "treuil permanent");
    for (const d of r.lanes[1]) {
      cross(d);
      if (d.x === 9) break;
    }
    for (let y = Math.floor(r.winch.y) - 1; y >= 21; y--) step(9, y);
    for (let x = 10; x <= 16; x++) step(x, 21);
    check(KageHeights.at(h)?.route === "relic", "relique par le pont");
    report.bridges++;
    drawFps();
    const profile = KageSave.load();
    profile.currencies.yomiAsh = KageSave.currencyLimits.yomiAsh;
    KageSave.save(profile);
    tap("e");
    check(!r.found && h.message.includes("pleine"), "réserve pleine");
    const fresh = KageSave.load();
    fresh.currencies.yomiAsh = initial + i;
    KageSave.save(fresh);
    tap("e");
    check(r.found && KageSave.load().currencies.yomiAsh === initial + i + 1, "récompense");
    tap("e");
    check(!KageHeights.inPassage(h) && !h.solved, "retour direct");
    enter();
    check(r.found && r.latched, "relique persistante");
    for (let x = 4; x <= 16; x++) step(x, 21);
    check(!r.focus && !r.failures, "raccourci sécurisé");
    tap("e");
    tap("v");
    check(!m.gallery && JSON.stringify(m.player) === original, "retour au foyer");
    check(KageSave.load().currencies.yomiAsh === initial + i + 1, "récompense unique");
    report.relics++;
  }
  return { ...report, layouts: layouts.size, types: hazards.size, tested: failures.size };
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
        window.test = { get game() { return game; }, enterFps, update, drawFps };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    assert.deepEqual(errors, []);
    assert.equal(report.layouts, 17);
    assert.equal(report.branches, 34);
    assert.equal(report.bridges, 17);
    assert.equal(report.types, 5);
    assert.equal(report.tested, 5);
    assert.equal(report.relics, 17);
    await page.reload();
    assert.equal(await page.evaluate(() => KageHeights.journal(KageSave.load().decisions).filter(h => h.route === "found").length), 17);
    console.log(report);
  } finally { await browser.close(); }
})();
