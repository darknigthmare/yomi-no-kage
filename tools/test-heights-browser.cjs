"use strict";

// Le navigateur charge les vraies cartes. Seul le placement au pied de la
// première échelle est imposé, les volées se parcourent au clavier.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

function audit() {
  const { game, enterFps, drawFps, update } = test;
  const send = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key }));
  const tap = key => { send("keydown", key); send("keyup", key); };
  const report = { solved: 0, kinds: [0, 0, 0, 0], steps: 0, halls: new Set(), souvenirs: 0 };
  const initial = KageSave.load().currencies.tamahagane;
  for (const [i, m] of game.fps.missions.entries()) {
    function check(ok, msg) { if (!ok) throw Error(m.id + " · " + msg); }
    enterFps(i, false);
    game.transition = game.dodgeTimer = game.attackTimer = 0;
    game.weaponSwap = null;
    const a = KageHeights.landing(m);
    check(a, "échelle manquante");
    Object.assign(m.player, a.start);
    const original = JSON.stringify(m.player);
    for (const e of m.enemies) e.dead = true;
    drawFps();
    tap("e");
    let h = m.gallery;
    check(h && !h.solved && !h.found, "montée");
    report.kinds[h.kind]++;
    report.halls.add(JSON.stringify(h.cells));
    check(h.map[7][14] === "1" && h.map[4][6] === "1" && h.map[2][6] === "0", "occlusion sonore");
    drawFps();
    let p = h.player;
    const motion = game.settings.reducedMotion;
    game.settings.reducedMotion = true;
    const before = h.time;
    update(1 / 60);
    check(h.time === before, "scintillement en mouvement réduit");
    game.settings.reducedMotion = motion;
    const ammo = game.ammo;
    for (const key of ["j", "l", "k", "u", "h"]) tap(key);
    check(!game.attackTimer && !game.dodgeTimer && game.ammo === ammo, "action de combat");
    // Les coordonnées de la cible servent à piloter le regard seulement.
    function route(to) {
      const first = h.cells[Math.floor(p.y)][Math.floor(p.x)];
      const queue = [[first]];
      const seen = new Set([first]);
      for (const path of queue) {
        const d = path[path.length - 1];
        if (d.x === Math.floor(to.x) && d.y === Math.floor(to.y)) return path.slice(1);
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const n = h.cells[d.y + dy][d.x + dx];
          if (!n || seen.has(n) || h.map[n.y][n.x] === "1" || Math.abs(d.z - n.z) > 0.21) continue;
          seen.add(n);
          queue.push(path.concat(n));
        }
      }
      return null;
    }
    function walk(to) {
      const path = route(to);
      check(path, "trajet impossible " + JSON.stringify(to));
      for (const d of path) {
        const x = d.x + 0.5, y = d.y + 0.5;
        p.angle = Math.atan2(y - p.y, x - p.x);
        send("keydown", "w");
        for (let j = 0; j < 42 && Math.hypot(y - p.y, x - p.x) > 0.025; j++) update(1 / 60);
        send("keyup", "w");
        check(Math.hypot(y - p.y, x - p.x) < 0.05, "marche " + [x, y, p.x, p.y]);
        report.steps++;
      }
    }
    function press(n) {
      walk(h.nodes[n]);
      check(KageHeights.at(h)?.n === n, "console " + n);
      tap("e");
    }
    check(!route(h.chest), "grille franchissable");
    if (h.kind === 0) {
      press(h.order[1]);
      check(!h.next, "erreur de séquence");
      h.order.forEach(press);
    } else if (h.kind === 1) {
      ({ 5: [0, 1], 7: [0, 2], 8: [1, 2] })[h.target].forEach(press);
    } else if (h.kind === 2) {
      for (let n = 0; n < 3; n++) for (let j = 0; j < 4 && h.pointers[n]; j++) press(n);
    } else {
      const masks = [3, 5, 7];
      const bits = Array.from({ length: 8 }, (_, j) => j)
        .find(v => masks.reduce((s, b, n) => v & 1 << n ? s ^ b : s, 0) === h.target);
      for (let n = 0; n < 3; n++) if (bits & 1 << n) press(n);
    }
    check(h.solved && h.map[7][14] === "0", "mécanisme bloqué");
    report.solved++;
    tap("v");
    check(!m.gallery && JSON.stringify(m.player) === original, "retour exact");
    tap("e");
    h = m.gallery;
    check(h?.solved && !h.found, "progression de la grille");
    // Reprendre la marche avec la nouvelle caméra.
    p = h.player;
    walk(h.chest);
    drawFps();
    const profile = KageSave.load();
    profile.currencies.tamahagane = KageSave.currencyLimits.tamahagane;
    KageSave.save(profile);
    tap("e");
    const full = KageSave.load();
    check(!h.found && h.message.includes("pleine") && full.decisions["height:" + m.id] === "open", "réserve pleine");
    full.currencies.tamahagane = initial + i;
    KageSave.save(full);
    tap("e");
    tap("e");
    check(h.found && KageSave.load().currencies.tamahagane === initial + i + 1, "récompense unique");
    report.souvenirs++;
    tap("v");
    tap("e");
    check(m.gallery?.found, "relecture du coffre");
    tap("e");
    check(!m.gallery && JSON.stringify(m.player) === original, "retour par l’échelle");
  }
  return { ...report, halls: report.halls.size };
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
    assert.equal(report.solved, 17);
    assert.equal(report.halls, 17);
    assert.equal(report.souvenirs, 17);
    assert.ok(report.kinds.every(n => n > 0));
    await page.reload();
    assert.equal(await page.evaluate(() => KageHeights.journal(KageSave.load().decisions).filter(h => h.state === "found").length), 17);
    console.log(report);
  } finally { await browser.close(); }
})();
