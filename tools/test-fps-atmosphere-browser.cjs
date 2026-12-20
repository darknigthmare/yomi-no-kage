"use strict";

// Mesurer le rendu Canvas entre les colonnes des murs et les personnages.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");

async function testInteriors() {
  const { debug, getState, pause } = KageGame;
  const rooms = Object.values(KageLevels.areas).flatMap(a =>
    a.portals.filter(p => p.type === "fps").map(p => ({ area: a.id, gate: p.id })));
  KageLevels.duelArenas.forEach((_, i) => rooms.push({
    duel: KageLevels.duelists.find(d => d.arena === i).id,
  }));
  for (const { id } of KageLevels.oaths) rooms.push({ duel: id });
  for (const { id } of KageLevels.alliances) rooms.push({ duel: id });
  KageLevels.bossRush.forEach((boss, i) => rooms.push({ duel: "procession", round: i + 1 }));

  const ctx = document.querySelector("#game-canvas").getContext("2d");
  const frame = () => new Promise(requestAnimationFrame);
  const draw = ctx.drawImage, fill = ctx.fillRect;
  const reduced = document.getElementById("settings-reduced-motion");
  const motion = value => {
    reduced.checked = value;
    reduced.dispatchEvent(new Event("change"));
  };
  let beams = [], motes = [], order = [];
  ctx.drawImage = function (image, ...args) {
    if (args[2] === 1 && image instanceof HTMLCanvasElement) order.push("mur");
    if (image.src?.includes("/fps/characters/")) order.push("acteur");
    if (this.globalCompositeOperation === "lighter" && image instanceof HTMLCanvasElement) {
      order.push("rayon");
      beams.push([...args, this.globalAlpha]);
    }
    return draw.call(this, image, ...args);
  };
  ctx.fillRect = function (...args) {
    if (this.globalCompositeOperation === "lighter") motes.push(args);
    return fill.apply(this, args);
  };
  async function sample(pose) {
    debug.setFpsPlayer(pose);
    beams = []; motes = []; order = [];
    await frame();
    return { beams, motes };
  }

  for (const room of rooms) {
    if (room.round > 1) {
      // Reprendre la procession depuis la salle qui vient d’être mesurée.
      pause();
      const p = getState().playerFps;
      debug.setFpsPlayer({ angle: 0 });
      debug.setFpsEnemy(0, { x: p.x + 0.45, y: p.y, hp: 1 });
      KageGame.attack();
      for (let n = 0; n < 20 && getState().bossRushRound < room.round; n++) debug.step(0.1);
    } else if (room.duel) {
      await KageGame.start();
      KageGame.openCampaign();
      KageGame.campaignAction("duel", room.duel);
    } else {
      await KageGame.start();
      debug.setSideArea(room.area);
      debug.warpToPortal(room.gate);
      KageGame.interact();
    }
    for (let n = 0; n < 4; n++) debug.step(0.225);
    pause();
    const { walkable, id } = debug.fpsMissionSnapshot();
    const check = (v, message) => { if (!v) throw Error(id + " — " + message); };
    check(getState().mode === "fps" && getState().status === "paused", "entrée FPS");
    if (room.round) check(getState().duelId === KageLevels.bossRush[room.round - 1].id, "ordre des salles");
    // Aligner la caméra avec une lampe à deux cases, puis frôler un mur.
    let pose, wall;
    walkable.forEach((row, y) => row.forEach((open, x) => {
      if (!open) return;
      if (!row[x - 1]) wall = { x: x + 0.02, y: y + 0.5, angle: Math.PI };
      if (row[x + 1] && row[x + 2] && (x + 2 + y) % 3 === 1) {
        pose = { x: x + 0.5, y: y + 0.5, angle: 0 };
      }
    }));
    check(pose && wall, "couloir de contrôle");
    debug.setFpsEnemy(0, { x: pose.x + 1.5, y: pose.y });
    const deadline = performance.now() + 10000;
    let initial;
    do {
      check(performance.now() < deadline, "chargement des textures");
      initial = await sample(pose);
    } while (!order.includes("acteur") || order.filter(item => item === "mur").length < 320);
    check(order.indexOf("rayon") > order.lastIndexOf("mur")
      && order.lastIndexOf("rayon") < order.indexOf("acteur"), "ordre de profondeur");
    const near = (a, b) => Math.abs(a - b) < 0.1;
    const anchored = (x, y) => beams.some(([left, top, w, h]) =>
      near(left + w / 2, x) && near(top + h, y));
    check(anchored(320, 270) && motes.length, "faisceau au sol et particules");
    check(JSON.stringify(initial) === JSON.stringify(await sample(pose)), "pause");
    await sample({ ...pose, x: pose.x + 0.25 });
    check(anchored(320, 180 + 180 / 1.75), "approche");
    await sample({ ...pose, angle: 0.12 });
    check(anchored(320 - 320 * Math.tan(0.12) / Math.tan(Math.PI / 6),
      180 + 90 / Math.cos(0.12)), "rotation");
    check(JSON.stringify(initial) === JSON.stringify(await sample(pose)), "retour caméra");
    const advance = () => { pause(); debug.step(0.2); pause(); };
    advance();
    check(JSON.stringify(initial.motes) !== JSON.stringify((await sample(pose)).motes), "animation");
    await sample(wall);
    check(!beams.length && !motes.length, "occultation par le mur");
    motion(true);
    const still = await sample(pose);
    check(beams.length && !motes.length, "réduction des mouvements");
    advance();
    check(JSON.stringify(still) === JSON.stringify(await sample(pose)), "éclairage fixe");
    motion(false);
  }
  return rooms.length;
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH
    || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined) });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.goto(process.argv[2] || "http://127.0.0.1:8765/");
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    assert.equal(await page.evaluate(testInteriors), 38);
    assert.deepEqual(errors, []);
    console.log("17 intérieurs et 21 arènes — faisceaux, particules, profondeur, pause et mouvement réduit vérifiés.");
  } finally {
    await browser.close();
  }
})();
