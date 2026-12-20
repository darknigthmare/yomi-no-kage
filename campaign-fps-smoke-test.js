"use strict";

/*
 * Contrat executable de l'alternance 2D/FPS sur la campagne complete.
 *
 * Vérifie le plan et rejoint les ennemis à leur emplacement d'origine en
 * utilisant les collisions du jeu. Leur IA est figée et leur vie ramenée à
 * un point pour tester aussi les salles qui ne sont pas visibles à l'entrée.
 */

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const modularRegistry = JSON.parse(
  fs.readFileSync(path.join(__dirname, "assets", "modular", "registry.json"), "utf8"),
);

class ClassList {
  constructor() { this.values = new Set(); }
  add(...values) { values.forEach((value) => this.values.add(value)); }
  remove(...values) { values.forEach((value) => this.values.delete(value)); }
  contains(value) { return this.values.has(value); }
  toggle(value, force) {
    const active = force === undefined ? !this.values.has(value) : Boolean(force);
    if (active) this.values.add(value);
    else this.values.delete(value);
    return active;
  }
}

class StubElement {
  constructor(id = "") {
    this.id = id;
    this.classList = new ClassList();
    this.style = {};
    this.dataset = {};
    this.attributes = {};
    this.children = [];
    this.hidden = false;
    this.disabled = false;
    this.textContent = "";
    this.innerHTML = "";
    this.value = "";
    this.offsetWidth = 640;
    this.width = 0;
    this.height = 0;
  }
  addEventListener() {}
  removeEventListener() {}
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  querySelector(selector) { return new StubElement(selector); }
  querySelectorAll() { return []; }
  append(...nodes) { this.children.push(...nodes); }
  appendChild(node) { this.children.push(node); return node; }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  closest() { return null; }
  focus() {}
  setPointerCapture() {}
  releasePointerCapture() {}
  getBoundingClientRect() {
    return { x: 0, y: 0, left: 0, top: 0, width: this.offsetWidth, height: 360 };
  }
}

const gradient = { addColorStop() {} };
const context = new Proxy(
  {
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    measureText: (text) => ({ width: String(text || "").length * 6 }),
  },
  {
    get(target, property) {
      if (property in target) return target[property];
      return () => {};
    },
    set(target, property, value) {
      target[property] = value;
      return true;
    },
  },
);

const elements = new Map();
const canvas = new StubElement("game-canvas");
canvas.width = 1280;
canvas.height = 720;
canvas.getContext = () => context;
canvas.requestPointerLock = undefined;
elements.set("game-canvas", canvas);

const storage = new Map();
global.window = global;
global.HTMLElement = StubElement;
global.CustomEvent = class CustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
};
global.localStorage = {
  getItem(key) { return storage.has(String(key)) ? storage.get(String(key)) : null; },
  setItem(key, value) { storage.set(String(key), String(value)); },
  removeItem(key) { storage.delete(String(key)); },
  clear() { storage.clear(); },
};
global.document = {
  body: new StubElement("body"),
  activeElement: null,
  pointerLockElement: null,
  createElement(tagName) { return new StubElement(tagName); },
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, new StubElement(id));
    return elements.get(id);
  },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  addEventListener() {},
  removeEventListener() {},
  exitPointerLock() {},
};
const controls = {};
global.addEventListener = (type, callback) => { controls[type] = callback; };
global.removeEventListener = () => {};
global.dispatchEvent = () => true;
global.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
});
global.requestAnimationFrame = () => 1;
global.cancelAnimationFrame = () => {};
global.fetch = async (url) => {
  if (String(url).startsWith("assets/modular/registry.json")) {
    return { ok: true, status: 200, json: async () => modularRegistry };
  }
  return { ok: false, status: 404, json: async () => ({}) };
};

require("./level-data.js");
require("./arsenal.js");
require("./save.js");
require("./game.js");

function findPortal(snapshot, portalId) {
  return snapshot.portals.find((portal) => portal.id === portalId);
}

const moves = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x, y) => `${Math.floor(x)},${Math.floor(y)}`;

function pathsFrom(grid, x, y, blocked = new Set(), steps = moves) {
  const paths = new Map([[key(x, y), []]]);
  const queue = [[Math.floor(x), Math.floor(y)]];
  for (const [col, row] of queue) {
    for (const [dx, dy] of steps) {
      const next = key(col + dx, row + dy);
      if (!grid[row + dy]?.[col + dx] || paths.has(next) || blocked.has(next)) continue;
      queue.push([col + dx, row + dy]);
      paths.set(next, [...paths.get(key(col, row)), [dx, dy]]);
    }
  }
  return paths;
}

function verifyMap(mission, snapshot) {
  const { walkable, columns, rows, doorCells, detour, id } = snapshot;
  assert.deepEqual(detour, { ...mission.detour, found: false });
  assert.notEqual(detour.id, mission.secretId);
  assert.ok(detour.label && detour.hint);
  assert.equal(new Set(doorCells.map(cell => key(...cell))).size, 4, id);
  assert.deepEqual(snapshot.invalidDoorCells, [], id);
  for (const [x, y] of doorCells) {
    assert.ok(moves.some(([dx, dy]) => walkable[y + dy]?.[x + dx]), id + " : porte invisible");
    assert.ok(Math.hypot(x + 0.5 - snapshot.altar.x, y + 0.5 - snapshot.altar.y) > 2.25,
      id + " : porte masquée par la texture de l’autel");
  }
  assert.ok(walkable.every((row, y) =>
    row.length === columns && !row[0] && !row.at(-1)
    && (y > 0 && y < rows - 1 || !row.some(Boolean))), id + " : enceinte ouverte");
  const openCells = walkable.flat().filter(Boolean).length;
  // Les murs qui se touchent en diagonale ferment aussi le passage. Un
  // obstacle séparé de l'enceinte doit pouvoir être contourné entièrement.
  const walls = walkable.map(row => row.map(cell => !cell));
  const adjacent = [...moves, [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const perimeter = pathsFrom(walls, 0, 0, new Set(), adjacent);
  assert.ok(perimeter.size + openCells < rows * columns, id + " : aucune boucle de circulation");
  const [sx, sy, angle] = mission.start;
  const paths = pathsFrom(walkable, sx, sy);
  assert.equal(paths.size, openCells, id + " : salle inaccessible");
  for (const step of [1, 2]) {
    assert.ok(walkable[Math.floor(sy + step * Math.sin(angle))][Math.floor(sx + step * Math.cos(angle))],
      id + " : entrée face à un mur");
  }
  assert.ok(walkable.some((row, y) => row.some((_, x) =>
    x + 4 <= columns && y + 4 <= rows
    && walkable.slice(y, y + 4).every(line => line.slice(x, x + 4).every(Boolean)))),
    id + " : aucune arène dégagée de 4 × 4");
  const altar = key(...mission.altar);
  const cache = key(detour.x, detour.y);
  assert.ok(paths.has(cache), id + " : cache hors du plan");
  const approach = paths.get(cache).length;
  const closed = pathsFrom(walkable, detour.x, detour.y).get(altar).length;
  const extra = approach + closed - paths.get(altar).length;
  assert.ok(extra >= 8, id + " : cache sur la route directe");
  // Le trajet aller doit rester au moins aussi long que dans les plans
  // précédents. Le gain de la traverse concerne le retour vers l'autel.
  assert.ok(approach >= [10, 23, 20, 33, 23, 23, 16][mission.mapIndex - 5], id);
  const { x, y, dx, dy } = detour.shortcut;
  assert.ok(!walkable[y][x] && walkable[y - dy][x - dx] && walkable[y + dy][x + dx], id);
  assert.ok(!doorCells.some(([u, v]) => u === x && v === y), id);
  const opened = walkable.map(row => [...row]);
  opened[y][x] = true;
  const back = pathsFrom(opened, detour.x, detour.y).get(altar);
  const savedSteps = closed - back.length;
  assert.ok(savedSteps >= 4, id + " : aucun raccourci utile");
  const toGate = pathsFrom(opened, detour.x, detour.y).get(key(x, y));
  assert.deepEqual(toGate.at(-1), [dx, dy], id + " : chevrons inversés");
  assert.equal(pathsFrom(opened, sx, sy).get(altar).length, paths.get(altar).length,
    id + " : la traverse contourne la route principale");
  const blocked = new Set([cache, ...mission.enemies.map(cell => key(...cell))]);
  assert.equal(blocked.size, mission.enemies.length + 1, id + " : emplacements superposés");
  assert.ok(mission.enemies.every(([x, y]) => Math.hypot(x - sx, y - sy) >= 4),
    id + " : départ trop proche d'un adversaire");
  return { blocked, openCells, extra, savedSteps };
}

// La caméra est orientée par le test. Akio avance avec la commande clavier,
// sans téléportation ni passage à travers un ennemi ou la cache facultative.
function walk(path) {
  const { debug, getState } = global.KageGame;
  for (const [dx, dy] of path) {
    const { x, y } = getState().playerFps;
    debug.setFpsPlayer({ angle: Math.atan2(dy, dx) });
    controls.keydown({ key: "w" });
    debug.step(0.5 / 2.25);
    debug.step(0.5 / 2.25);
    controls.keyup({ key: "w" });
    const player = getState().playerFps;
    assert.ok(Math.hypot(player.x - x - dx, player.y - y - dy) < 0.001,
      `Collision inattendue à ${x},${y}`);
  }
}

function explore(mission, grid, blocked) {
  const { debug, getState, attack } = global.KageGame;
  const paths = () => {
    const { x, y } = getState().playerFps;
    return pathsFrom(grid, x, y, blocked);
  };
  const settle = () => { for (let i = 0; i < 6; i++) debug.step(0.2); };
  mission.enemies.forEach((_, index) => debug.setFpsEnemy(index, { hp: 1, hurtTimer: 1000 }));
  settle();
  for (const [index, [x, y]] of mission.enemies.entries()) {
    const reachable = paths();
    const approach = moves.map(([dx, dy]) => reachable.get(key(x + dx, y + dy)))
      .filter(Boolean).sort((a, b) => a.length - b.length)[0];
    assert.ok(approach, `${mission.id} : ennemi inaccessible en ${x},${y}`);
    walk(approach);
    const player = getState().playerFps;
    debug.setFpsPlayer({ angle: Math.atan2(y - player.y, x - player.x) });
    assert.ok(attack());
    settle();
    assert.ok(debug.combatSnapshot().fpsEnemies[index].dead, `${mission.id} : ennemi hors de portée`);
  }
  const toAltar = paths().get(key(...mission.altar));
  assert.ok(toAltar, mission.id + " : autel inaccessible");
  walk(toAltar);
  assert.equal(getState().fpsRemaining, 0);
  assert.equal(debug.fpsMissionSnapshot().detour.found, false, mission.id + " : cache imposée");
}

(async () => {
  const missions = global.KageLevels.campaignFpsMissions;
  const profiles = global.KageLevels.visualStandards.fpsMaterials.profiles;
  const acts = Object.values(global.KageLevels.campaignActs)
    .sort((left, right) => left.order - right.order);

  assert.equal(missions.length, 7, "Une mission FPS obligatoire est attendue par acte");
  assert.deepEqual(
    missions.map((mission) => mission.missionIndex),
    [5, 6, 7, 8, 9, 10, 11],
    "Les cinq missions historiques doivent conserver les indices 0..4",
  );
  assert.deepEqual(
    [...new Set(missions.map((mission) => mission.actId))],
    acts.map((act) => act.id),
    "L'alternance FPS doit couvrir les sept actes",
  );

  for (const mission of missions) {
    assert.equal(mission.mapIndex, mission.missionIndex,
      `${mission.id}: il faut un plan dédié à chaque intérieur de campagne`);
    assert.ok(profiles[mission.materialProfile], `${mission.id}: profil semantique inconnu`);
    assert.equal(mission.required, true, `${mission.id}: mission non obligatoire`);
    assert.equal(mission.optional, false, `${mission.id}: mission marquee optionnelle`);

    const area = global.KageLevels.areas[mission.sourceAreaId];
    const fpsPortal = area.portals.find(
      (portal) => portal.id === `campaign-fps-${mission.id}`,
    );
    const forwardPortal = area.portals.find(
      (portal) => portal.id === area.objectivePortalId,
    );
    assert.ok(fpsPortal, `${mission.id}: portail FPS absent`);
    assert.equal(fpsPortal.type, "fps");
    assert.equal(fpsPortal.interaction, "manual");
    assert.equal(fpsPortal.interactionKey, "E");
    assert.equal(fpsPortal.missionIndex, mission.missionIndex);
    assert.equal(fpsPortal.returnAreaId, area.id);
    assert.equal(forwardPortal.requiresFpsMissionId, mission.id);
    assert.equal(forwardPortal.requiresFpsPurification, true);
  }

  global.KageSave.reset();
  await global.KageGame.start();
  const plans = new Set();
  const geometry = [];

  for (const mission of missions) {
    const area = global.KageLevels.areas[mission.sourceAreaId];
    const fpsPortalId = `campaign-fps-${mission.id}`;
    const forwardPortalId = area.objectivePortalId;

    global.KageGame.debug.setSideArea(area.id, "campaignFpsReturn");
    global.KageGame.debug.clearSide();
    const sideObjective = area.objectives[0];
    if (sideObjective.completionMethod === "enemy-death") {
      global.KageGame.debug.campaignEvaluate("boss", {
        id: sideObjective.targetEnemyId,
        aliases: [sideObjective.targetEnemyId],
      });
    } else if (sideObjective.completionMethod === "area-clear") {
      global.KageGame.debug.campaignEvaluate("clear", { id: area.id });
    }
    let snapshot = global.KageGame.debug.areaSnapshot();
    assert.equal(
      findPortal(snapshot, forwardPortalId)?.locked,
      true,
      `${mission.id}: la sortie doit rester fermee apres le combat 2D`,
    );

    const fpsPortal = global.KageGame.debug.warpToPortal(fpsPortalId);
    assert.equal(fpsPortal?.id, fpsPortalId, `${mission.id}: portail manuel inaccessible`);
    assert.equal(global.KageGame.getState().mode, "side");
    global.KageGame.interact();

    let state = global.KageGame.getState();
    assert.equal(state.mode, "fps", `${mission.id}: la vue FPS ne s'active pas`);
    assert.equal(state.fpsMissionId, mission.id);
    assert.equal(state.fpsCampaignMission, true);
    assert.equal(state.fpsMapIndex, mission.mapIndex);
    const mapSnapshot = global.KageGame.debug.fpsMissionSnapshot();
    assert.ok(mapSnapshot.rows >= 15 && mapSnapshot.columns >= 15);
    assert.equal(mapSnapshot.startWalkable, true, `${mission.id}: depart hors carte`);
    assert.equal(mapSnapshot.altarWalkable, true, `${mission.id}: autel hors carte`);
    assert.deepEqual(
      mapSnapshot.invalidEnemyPositions,
      [],
      `${mission.id}: ennemi place dans un mur`,
    );

    const { blocked, openCells, extra, savedSteps } = verifyMap(mission, mapSnapshot);
    plans.add(JSON.stringify(mapSnapshot.walkable));
    geometry.push({ id: mission.id, openCells, extra, savedSteps });
    explore(mission, mapSnapshot.walkable, blocked);
    global.KageGame.interact();

    state = global.KageGame.getState();
    assert.equal(state.mode, "side", `${mission.id}: la mission ne rend pas la vue 2D`);
    assert.equal(state.sideAreaId, area.id, `${mission.id}: retour dans la mauvaise zone`);
    assert.equal(state.fpsPurified, true, `${mission.id}: purification non enregistree`);
    assert.equal(
      global.KageSave.load().secrets[mission.secretId],
      true,
      `${mission.id}: purification absente de la sauvegarde`,
    );

    snapshot = global.KageGame.debug.areaSnapshot();
    const unlockedForward = findPortal(snapshot, forwardPortalId);
    assert.equal(
      unlockedForward?.locked,
      false,
      `${mission.id}: la sortie reste fermee apres purification (${unlockedForward?.lockMessage || "sans message"})`,
    );
  }

  /*
   * Un rechargement reconstruit les missions depuis les secrets sauvegardes.
   * La premiere sortie doit donc rester ouverte sans rejouer son interieur.
   */
  await global.KageGame.start({ continue: true });
  const first = missions[0];
  global.KageGame.debug.setSideArea(first.sourceAreaId, "campaignFpsReturn");
  global.KageGame.debug.clearSide();
  const persistedSnapshot = global.KageGame.debug.areaSnapshot();
  assert.equal(
    findPortal(
      persistedSnapshot,
      global.KageLevels.areas[first.sourceAreaId].objectivePortalId,
    )?.locked,
    false,
    "La purification FPS doit survivre au rechargement",
  );

  assert.equal(plans.size, missions.length, "Un plan est partagé entre deux actes");
  assert.equal(new Set(missions.map(m => m.detour.id)).size, missions.length);
  console.log("Campaign FPS smoke test passed.");
  console.log(JSON.stringify({
    legacyMissionsPreserved: 5,
    geometry,
    enemiesReached: missions.reduce((sum, m) => sum + m.enemies.length, 0),
    campaignMissions: missions.length,
    coveredActs: new Set(missions.map((mission) => mission.actId)).size,
    semanticProfiles: new Set(missions.map((mission) => mission.materialProfile)).size,
    persistedPurifications: missions.filter(
      (mission) => global.KageSave.load().secrets[mission.secretId],
    ).length,
  }, null, 2));
})();
