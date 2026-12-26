"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

// Rejouer les déclencheurs en contrôlant uniquement le temps et la position
// des acteurs. Les attaques, changements de zone et dialogues passent par le jeu.
function audit() {
  const { game: g, draw, frame, advanceChronicle, setCurrentSideArea, queueSideTravel,
    applyPendingTravel, enterFps, currentMission, hitEnemy, speakToTraveller, leaveTraveller } = scenes;
  const check = (v, label) => { if (!v) throw Error(label); };
  const stats = { side: 0, fps: 0, victories: 0, crossings: 0, dialogues: 0 };
  const go = id => {
    g.mode = "side";
    setCurrentSideArea(id, null, true);
    g.transition = g.engagementGrace = g.hitStop = g.invulnerable = 0;
    g.side.player.grounded = true;
  };
  const route = KageLevels.campaignRuntime.linearRoute.map(id => KageLevels.areas[id]);
  for (let i = 0; i < route.length; i++) {
    const area = route[i];
    go(area.id);
    const initial = g.side.enemies;
    g.side.enemies = [];
    for (const actor of g.side.roadside.filter(a => a.person)) {
      speakToTraveller(actor);
      check(g.chronicle?.type === "dialogue" && g.status === "encounter", "dialogue " + area.id);
      draw();
      check(!KageGame.skipChronicle(), "ne pas passer un choix");
      leaveTraveller();
      check(!g.chronicle && g.status === "playing", "retour " + area.id);
      stats.dialogues++;
    }
    g.side.enemies = initial;
    const next = route[i + 1];
    if (next && next.actOrder !== area.actOrder) {
      queueSideTravel({ areaId: next.id });
      applyPendingTravel();
      check(!advanceChronicle(0), "attendre le fondu");
      g.transition = 0;
      g.pendingTravel = null;
      g.side.player.grounded = true;
      check(advanceChronicle(0) && g.chronicle?.type === "era" &&
        g.chronicle.departed === area && g.chronicle.area === next, "passage " + next.id);
      draw();
      KageGame.skipChronicle();
      stats.crossings++;
    }
  }

  const lines = new Set();
  function recordLine(line) {
    const text = line.textContent.split("« ")[1];
    check(text && !lines.has(text), "réplique manquante ou répétée " + text);
    lines.add(text);
  }
  const confront = (field, fps) => {
    const p = field.player;
    const e = field.enemies.find(q => q.boss);
    if (!e) return;
    const id = e.modularEntry.id;
    field.enemies = [e];
    if (fps) {
      p.x = 1.5; p.y = 1.5; p.angle = Math.PI;
      e.x = 3.55; e.y = 1.5;
      check(!advanceChronicle(0), "hors champ " + id);
      p.angle = 0;
    } else {
      p.x = e.x - 164;
      g.attackTimer = 0.1;
      check(!advanceChronicle(0), "frappe " + id);
      g.attackTimer = 0;
    }
    e.attack = 0.2;
    check(!advanceChronicle(0), "télégraphe " + id);
    e.attack = 0;
    check(advanceChronicle(0) && g.chronicle.type === "boss", "introduction " + id);
    const line = document.querySelector("#chronicle-panel p");
    const first = line.textContent;
    recordLine(line);
    check(getComputedStyle(document.getElementById("announcement")).display === "none", "masquage des annonces");
    const elapsed = g.elapsed;
    const x = e.x;
    const t = performance.now();
    frame(t + 80);
    check(g.chronicle.time > 0 && g.elapsed === elapsed && e.x === x, "suspension du combat");
    KageGame.pause();
    const paused = g.chronicle.time;
    frame(t + 380);
    check(g.chronicle.time === paused && !KageGame.skipChronicle(), "pause");
    KageGame.pause();
    for (let k = 0; k < 23; ++k) advanceChronicle(0.125);
    check(line.textContent !== first && line.textContent.includes("Akio"), "réponse " + id);
    recordLine(line);
    draw();
    if (fps) window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    else document.getElementById("chronicle-skip").click();
    check(!g.chronicle && !advanceChronicle(0), "pas de deuxième introduction " + id);
    hitEnemy(e, e.maxHp * 10, { mode: g.mode });
    check(g.lastGuardian === e, "défaite enregistrée " + id);
    for (let k = 0; k < 72 && !e.dead; k++) {
      check(!advanceChronicle(0.033), "respect de l’animation de chute");
      scenes.update(0.033);
    }
    check(advanceChronicle(0) && g.chronicle?.type === "win", "victoire " + id);
    recordLine(line);
    draw();
    for (let i = 0; i < 29; ++i) advanceChronicle(0.125);
    check(!g.chronicle && !document.body.dataset.chronicle, "fin automatique " + id);
    stats.victories++;
    stats[fps ? "fps" : "side"]++;
  };
  for (const area of route) {
    go(area.id);
    confront(g.side, false);
  }
  for (const index of [1, 4]) {
    go("castle-armory");
    enterFps(index, false);
    g.transition = g.engagementGrace = 0;
    confront(currentMission(), true);
  }
  return stats;
}

function accessibility() {
  const { game: g, draw, stageChronicle, frame, setCurrentSideArea, advanceChronicle } = scenes;
  const check = (v, label) => { if (!v) throw Error(label); };
  g.mode = "side";
  setCurrentSideArea("modern-metropolitan-lab", null, true);
  g.transition = 0;
  const e = g.side.enemies.find(q => q.boss);
  Object.assign(e, { introduced: false, dead: false, dying: false, hp: e.maxHp });
  g.side.enemies = [e];
  g.side.player.x = e.x - 164;
  g.side.player.grounded = true;
  for (const key of ["duel", "epilogue"]) {
    g[key] = true;
    check(!advanceChronicle(0), key);
    g[key] = null;
  }
  g.side.room = {};
  check(!advanceChronicle(0), "intérieur");
  g.side.room = null;
  stageChronicle("boss", e);
  const panel = document.getElementById("chronicle-panel");
  const skip = document.getElementById("chronicle-skip").getBoundingClientRect();
  const pause = document.getElementById("pause-button").getBoundingClientRect();
  const title = panel.querySelector(".chronicle-place").getBoundingClientRect();
  const line = panel.querySelector("p").getBoundingClientRect();
  check(skip.width >= 44 && pause.width >= 44 && skip.right <= pause.left && title.right < skip.left,
    "commandes " + [innerWidth, skip.width, pause.width, skip.right, pause.left, title.right, skip.left]);
  check(line.bottom <= innerHeight && line.right <= innerWidth && line.top > title.bottom, "sous-titres " + [innerWidth, innerHeight, line.bottom, line.right, line.top, title.bottom]);
  draw();
  const canvas = document.getElementById("game-canvas");
  const image = canvas.toDataURL();
  check(KageCinematic.effectiveReducedMotion(), "préférence système");
  g.chronicle.time = 1.64;
  draw();
  check(canvas.toDataURL() === image, "mouvement réduit");
  const t = performance.now();
  frame(t + 20);
  window.pad.buttons[0].pressed = true;
  frame(t + 40);
  check(!g.chronicle && !g.attackTimer, "passer à la manette sans frapper");
  window.pad.buttons[0].pressed = false;
  stageChronicle("boss", e);
  canvas.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true }));
  check(!g.chronicle && !g.attackTimer, "passer au toucher sans frapper");
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => {
      window.requestAnimationFrame = () => 1;
      window.pad = { index: 0, mapping: "standard", axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => [pad];
    });
    await page.route("**/game.js*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("window.KageGame =", `
        window.scenes = { get game() { return game; }, draw, frame, advanceChronicle, setCurrentSideArea, queueSideTravel,
          applyPendingTravel, enterFps, currentMission, hitEnemy, speakToTraveller, leaveTraveller, stageChronicle, update };
        window.KageGame =`);
      await route.fulfill({ response, body });
    });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready, null, { polling: 100 });
    await page.evaluate(() => KageGame.start());
    const report = await page.evaluate(audit);
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const [width, height] of [[1280, 720], [390, 844], [640, 360]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(() => {
        const r = document.querySelector(".game-shell").getBoundingClientRect();
        return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1;
      }, null, { polling: 30 });
      await page.evaluate(accessibility);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(report, { side: 10, fps: 2, victories: 12, crossings: 6, dialogues: 38 });
    console.log("Scènes de campagne", report);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
