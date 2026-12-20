"use strict";

// node tools/test-side-walkthrough.cjs [--60hz] [--damage]
// Chaque zone repart du point ouest avec l'équipement initial. Par défaut,
// seul Akio est invulnérable. Avec --damage, il doit parer pour survivre.
const assert = require("node:assert/strict");
const registry = require("../assets/modular/registry.json");
const storage = new Map();
const listeners = {};
global.window = global;
global.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};
class Element {
  style = {};
  dataset = {};
  classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
  addEventListener() {}
  setAttribute() {}
  focus() {}
  getContext() { return { setTransform() {} }; }
}
const elements = new Map();
global.document = {
  body: new Element(),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  },
  querySelectorAll: () => [],
  addEventListener() {},
  exitPointerLock() {},
};
global.addEventListener = (event, callback) => { listeners[event] = callback; };
global.requestAnimationFrame = () => 1;
global.cancelAnimationFrame = () => {};
global.matchMedia = () => ({ matches: false });
global.fetch = async url => ({
  ok: String(url).startsWith("assets/modular/registry.json"),
  json: async () => registry,
});
require("../level-data.js");
require("../arsenal.js");
require("../save.js");
require("../atmosphere.js");
require("../game.js");

const { KageGame: game, KageLevels: levels } = global;
const { debug } = game;
const dt = process.argv.includes("--60hz") ? 1 / 60 : 0.033;
const damage = process.argv.includes("--damage");
const center = actor => actor.x + actor.w / 2;
const press = key => listeners.keydown({ key, preventDefault() {} });
const release = key => listeners.keyup({ key });
const tap = key => { press(key); release(key); };
let held;
function walk(key) {
  if (key === held) return;
  if (held) release(held);
  if (key) press(key);
  held = key;
}

async function clearArea(id) {
  // Réinitialiser aussi le profil en mémoire et la maîtrise des armes.
  global.KageSave.clear();
  await game.start();
  let state = debug.setSideArea(id, "campaignWest");
  if (!damage) state = debug.setPlayerCombat({ invulnerable: 100 });
  assert.equal(state.sideAreaId, id);
  const reach = debug.progressionSnapshot().melee.sideReach;
  const count = levels.areas[id].enemies.length;
  let previousHP = Infinity;
  let stalled = 0;
  for (let elapsed = 0; elapsed < 90; elapsed += dt) {
    const p = state.player2d;
    assert.ok(state.health > 0, `${id} mort à x=${Math.round(p.x)}`);
    const living = debug.areaSnapshot().enemies.filter(e => !e.dead);
    if (!living.length) {
      walk(null);
      assert.equal(state.kills, count, id);
      return state;
    }
    const hp = living.reduce((total, e) => total + e.hp, 0);
    stalled = hp < previousHP ? 0 : stalled + dt;
    previousHP = hp;
    const distance = e => Math.abs(center(e) - center(p));
    const target = living.sort((a, b) => distance(a) - distance(b))[0];
    const dx = center(target) - center(p);
    const dy = p.y + p.h - target.feetY;
    assert.ok(stalled < 16, `${id} bloqué à x=${Math.round(p.x)} face à ${target.sourceId} (${target.hp} PV)`);

    const approach = Math.abs(dx) > reach * 0.68 || (Math.sign(dx) !== p.facing && Math.abs(dx) > 10);
    // Dans le donjon, rejoindre la galerie par l'escalier puis revenir au sol.
    const climb = id === "castle-donjon" && target.platformId && p.x >= 375 && p.x <= 1620 && dy > 16;
    if (p.grounded && (climb || (dy > 41 && Math.abs(dx) < 54))) tap(" ");
    if (p.grounded && !target.platformId && dy < -43) walk(p.x >= 1480 ? "d" : "a");
    else walk(approach ? (dx > 0 ? "d" : "a") : null);
    const threat = damage && living.some(e => e.ai?.state === "attack"
      && distance(e) < 120 && Math.abs(p.y + p.h - e.feetY) < 55);
    if (threat && !state.parryTimer) tap("u");
    else if (Math.abs(dx) < reach && Math.abs(dy) < 46 && state.stamina > 10 && !state.attackTimer) tap("j");
    state = debug.step(dt);
  }
  assert.fail(`${id} encore occupée après 90 secondes`);
}

(async () => {
  const { linearRoute } = levels.campaignRuntime;
  let kills = 0;
  let parries = 0;
  for (const id of linearRoute) {
    const result = await clearArea(id);
    kills += result.kills;
    parries += result.perfectParries;
  }
  if (damage) assert.ok(parries > 0, "Aucune parade réussie");
  const defense = damage ? `${parries} parades` : "invulnérabilité";
  console.log(`Parcours 2D OK, ${linearRoute.length} zones, ${kills} ennemis, ${defense}, pas de ${(dt * 1000).toFixed(2)} ms`);
})();
