"use strict";

// Simulation sans affichage. Le moteur reçoit les mêmes appuis que dans le navigateur.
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

function chooseDifficulty(difficulty) {
  listeners["yomi:settings-updated"]({ detail: { difficulty } });
  if (game.getState().difficulty !== difficulty) throw new Error("Difficulté inconnue " + difficulty);
}
module.exports = { game, levels, debug, walk, tap, chooseDifficulty };
