"use strict";

// Depuis la racine, lancer python3 -m http.server 8769 --bind 127.0.0.1
// puis node tools/capture-fps-levels.cjs [URL locale]. Playwright + Chromium.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const url = process.argv[2] || "http://127.0.0.1:8769/";
const labels = ["Entrée", "Rencontre", "Autel", "Lanterne"];

// Placer la caméra dans une cellule accessible, face à une cible non masquée.
// La rencontre privilégie une vue dégagée loin de l'entrée, avec une silhouette
// assez grande pour contrôler la planche. Les adversaires restent à leur place.
function camera({ walkable, altar, detour, id }, start, enemies) {
  const cell = ({ x, y }) => Math.floor(y) * walkable[0].length + Math.floor(x);
  const valid = (x, y) => walkable[Math.floor(y)]?.[Math.floor(x)];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const queue = [{ x: Math.floor(start.x) + 0.5, y: Math.floor(start.y) + 0.5 }];
  const reached = new Set([cell(start)]);
  for (const point of queue) {
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const next = { x: point.x + dx, y: point.y + dy };
      if (valid(next.x, next.y) && !reached.has(cell(next))) {
        reached.add(cell(next));
        queue.push(next);
      }
    }
  }
  assert.ok(reached.has(cell(altar)), id + " — autel inaccessible");
  if (detour) assert.ok(reached.has(cell(detour)), id + " — détour inaccessible");
  let best;
  for (const point of queue) {
    if (distance(point, start) < 2 || enemies.some(e => distance(point, e) < 1.4)) continue;
    for (const target of enemies.length ? enemies : [altar]) {
      const d = distance(point, target);
      if (d < 1.5 || d > 5) continue;
      const angle = Math.atan2(target.y - point.y, target.x - point.x);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let clear = true;
      for (let t = 0; t < d && clear; t += 0.1) {
        for (const span of [-0.22, 0, 0.22]) {
          if (!valid(point.x + t * dx - span * dy, point.y + t * dy + span * dx)) clear = false;
        }
      }
      if (!clear) continue;
      const score = Math.abs(d - (enemies.length ? 2.6 : 2)) - distance(point, start) * 0.03;
      // Cadrage au tiers gauche pour dégager la silhouette des mains d'Akio.
      if (!best || score < best.score) best = { score, pose: { ...point, angle: angle + 0.21 } };
    }
  }
  assert.ok(best, id + " — aucune vue dégagée");
  return best.pose;
}

// Lire une vraie frame de jeu, sans redessiner la scène. En pause le moteur
// continue de rendre le Canvas, sans déplacer les ennemis entre deux images.
async function readFrame(atlas) {
  const { debug } = KageGame;
  const frame = () => new Promise(requestAnimationFrame);
  const deadline = performance.now() + 12000;
  let last = -1;
  let stable = 0;
  while (stable < 2) {
    await frame();
    const { requested, inFlight, failed } = debug.assetLoadMetrics();
    if (failed || performance.now() > deadline) throw Error("Chargement FPS incomplet");
    stable = !inFlight && requested === last ? stable + 1 : 0;
    last = requested;
  }

  const canvas = document.querySelector("#game-canvas");
  const ctx = canvas.getContext("2d");
  const draw = ctx.drawImage;
  const evidence = { walls: 0, floor: false, player: false, enemies: 0, altar: false };
  const texture = { feudal: "wall", contemporary: "modern", cyber: "cyber" }[atlas];
  ctx.drawImage = function (image, ...args) {
    const src = image.src || window.qaPanels.get(image) || "";
    if (image instanceof HTMLCanvasElement && args.length === 4 && args[3] === 360) {
      evidence.floor = true;
    }
    if (src.includes("fps-" + texture + "-texture-atlas.png")) {
      if (image instanceof HTMLCanvasElement && args[2] === 1) evidence.walls++;
      else if (atlas !== "feudal" && args[6] > 20) evidence.altar = true;
    }
    if (/\/(autel-purification|racines-donjon)\.png/.test(src)) evidence.altar = true;
    if (src.includes("/fps/player/akio/body/")) evidence.player = true;
    if (src.includes("/fps/characters/")) evidence.enemies++;
    return draw.call(this, image, ...args);
  };
  try {
    await frame();
  } finally {
    ctx.drawImage = draw;
  }
  const { width, height } = canvas;
  const pixels = ctx.getImageData(width / 4, height / 4, width / 2, height / 2).data;
  const colors = new Set();
  for (let i = 0; i < pixels.length; i += 28) {
    if (pixels[i + 3]) colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
  }
  // Détecter le papier rose et les nervures au centre de la vue. Les
  // marqueurs de carte seuls ne valident pas la présence du sprite FPS.
  const lantern = colors.has(0xff839f) && colors.has(0xb83359);
  return { ...evidence, lantern, colors: colors.size, png: canvas.toDataURL("image/png") };
}

async function capture(page, portal, dir) {
  const { mission, start, enemies } = await page.evaluate(async ({ area, gate }) => {
    const { start, pause, debug, interact, getState } = KageGame;
    await start();
    debug.setSideArea(area);
    debug.warpToPortal(gate);
    if (getState().nearbyPortal !== gate) throw Error("Accès impossible à " + gate);
    interact();
    for (let i = 0; i < 4; i++) debug.step(0.225); // Fin du fondu d'entrée.
    pause();
    const state = getState();
    if (state.status !== "paused" || state.mode !== "fps") throw Error("Entrée FPS refusée");
    return {
      mission: debug.fpsMissionSnapshot(),
      start: state.playerFps,
      enemies: debug.combatSnapshot().fpsEnemies,
    };
  }, portal);
  const { id, atlasId } = mission;
  assert.equal(id, portal.id);
  assert.equal(Boolean(mission.detour), portal.campaign, id + " — détour de campagne");
  assert.ok(mission.startWalkable && mission.altarWalkable && enemies.length, id);
  assert.deepEqual(mission.invalidEnemyPositions, [], id);
  assert.deepEqual(mission.invalidDoorCells, [], id);

  const positions = [start, camera(mission, start, enemies), camera(mission, start, [])];
  assert.equal(mission.lanterns.length, portal.rescue ? 2 : 0);
  if (portal.rescue) {
    positions.push(camera({ ...mission, altar: mission.lanterns[0], detour: mission.lanterns[1] }, start, []));
  }
  const images = [];
  for (const [index, pose] of positions.entries()) {
    await page.evaluate(({ pose, index }) => {
      if (index === 2) KageGame.debug.clearFps();
      KageGame.debug.setFpsPlayer(pose);
    }, { pose, index });
    const { png, ...evidence } = await page.evaluate(readFrame, atlasId);
    const tag = id + " — " + labels[index] + " " + JSON.stringify(evidence);
    assert.ok(evidence.player && evidence.floor && evidence.walls === 320 && evidence.colors > 64, tag);
    if (index === 1) assert.ok(evidence.enemies > 0, tag);
    if (index === 2) assert.ok(evidence.altar && evidence.enemies === 0, tag);
    if (index === 3) assert.ok(evidence.lantern, tag);
    const name = id + "-" + index + ".png";
    fs.writeFileSync(path.join(dir, name), Buffer.from(png.split(",")[1], "base64"));
    images.push('<a href="' + name + '"><img src="' + name + '" alt="' + labels[index] + '"></a>');
  }
  console.log(id, atlasId, "✓");
  const roster = enemies.map(enemy => enemy.rosterId);
  assert.ok(roster.every(Boolean), id + " — personnage sans identité");
  return {
    roster,
    html: `<section class="${portal.rescue ? "bonus" : ""}"><h2>${id} · ${mission.columns} × ${mission.rows}</h2>${images.join("")}</section>`,
  };
}

// Vérifier les personnages réellement attribués dans les dix-sept intérieurs.
function measureCoverage(placements) {
  const { characters } = require("../assets/modular/registry.json");
  const views = new Map(characters.filter(c => c.fpsDirections).map(c =>
    [c.id, Object.entries(c.fpsDirections).filter(([name, bank]) =>
      name !== "left" && name !== "right" && bank.authoredDirection).length]));
  const ids = [...new Set(placements)];
  for (const id of ids) assert.ok(views.has(id), "Personnage hors registre " + id);
  const drawn = ids.reduce((n, id) => n + views.get(id), 0);
  const total = 6 * ids.length;
  return {
    placements: placements.length, ids, drawn, total,
    percent: Math.round(10000 * drawn / total) / 100,
    incomplete: ids.filter(id => views.get(id) < 6),
  };
}

async function main() {
  const executablePath = process.env.CHROMIUM_PATH || (fs.existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const tmp = path.join(__dirname, "..", "tmp");
    fs.mkdirSync(tmp, { recursive: true });
    const dir = fs.mkdtempSync(path.join(tmp, "fps-levels-"));
    const errors = [];
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", response => {
      if (response.status() >= 400) errors.push(response.status() + " " + response.url());
    });
    page.on("requestfailed", request => errors.push(request.failure().errorText + " " + request.url()));
    await page.goto(url);
    await page.waitForFunction(() => window.KageGame?.debug.assetStatus().roster.ready);
    // Les murs sont des panneaux éclairés préparés hors écran. Conserver leur
    // provenance pour détecter un mauvais atlas, même après mise en cache.
    await page.evaluate(() => {
      window.qaPanels = new WeakMap();
      const original = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
        if (source.src?.includes("-texture-atlas.png")) window.qaPanels.set(this.canvas, source.src);
        return original.call(this, source, ...args);
      };
    });
    const portals = await page.evaluate(() => Object.values(KageLevels.areas).flatMap(area =>
      area.portals.filter(p => p.type === "fps").map(p => ({
        area: area.id, gate: p.id, index: p.missionIndex ?? p.mission, campaign: Boolean(p.campaignMission), rescue: Boolean(p.rescue),
        id: ["contaminated-sanctuary", "kurokawa-donjon"][p.mission] || p.mission,
      }))));
    assert.equal(portals.length, 17);
    assert.equal(portals.filter(p => p.rescue).length, 5);
    assert.equal(portals.filter(p => p.campaign).length, 7);
    assert.equal(new Set(portals.map(p => p.id)).size, 17);
    const rows = [];
    const placements = await page.evaluate(() => Object.fromEntries(
      [...KageLevels.campaignFpsMissions, ...KageLevels.annexFpsMissions, ...KageLevels.rescueFpsMissions].map(m => {
        const ids = m.enemies.map((_, i) => m.rosterIds[i % m.rosterIds.length]);
        if (m.boss) ids.push(m.bossRosterId);
        return [m.id, ids];
      })));
    const encounters = {};
    for (const portal of portals.sort((a, b) => a.index - b.index)) {
      assert.match(portal.id, /^[a-z0-9-]+$/);
      const { roster, html } = await capture(page, portal, dir);
      assert.deepEqual(roster, placements[portal.id], portal.id + " — distribution réelle");
      encounters[portal.id] = roster;
      rows.push(html);
    }
    assert.deepEqual(errors, []);
    const coverage = {
      campaign: measureCoverage(portals.filter(p => p.campaign).flatMap(p => encounters[p.id])),
      annexes: measureCoverage(portals.filter(p => !p.campaign && !p.rescue).flatMap(p => encounters[p.id])),
      rescues: measureCoverage(portals.filter(p => p.rescue).flatMap(p => encounters[p.id])),
      all: measureCoverage(Object.values(encounters).flat()),
      encounters,
    };
    fs.writeFileSync(path.join(dir, "coverage.json"), JSON.stringify(coverage, null, 2) + "\n");
    console.log(`${portals.length} missions · ${coverage.all.placements} apparitions · ${coverage.all.ids.length} personnages · ${coverage.all.drawn}/${coverage.all.total} vues dessinées (${coverage.all.percent.toLocaleString("fr-FR")} %)`);
    const gallery = path.join(dir, "index.html");
    fs.writeFileSync(gallery, `<!doctype html><html lang="fr"><meta charset="utf-8">
<title>Yomi no Kage — Intérieurs FPS</title>
<style>body{margin:0;background:#151219;color:#efdeb9;font:14px system-ui}
h2{font:inherit;margin:0;padding:5px}img{width:33.333%;vertical-align:top}.bonus img{width:25%}</style>
<h1>Entrée · Rencontre · Autel · Lanterne des sauvetages</h1>${rows.join("\n")}</html>`);
    console.log("56 vues FPS, Chromium", browser.version(), gallery);
  } finally {
    await browser.close();
  }
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
