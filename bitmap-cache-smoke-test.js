"use strict";

// Exécute le moteur sans navigateur. L'horloge et les réponses d'Image sont
// pilotées par le test pour reproduire un chargement lent ou interrompu.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
const registry = JSON.parse(read("assets/modular/registry.json"));
const requests = [];
let now = 0;
const noop = () => {};
const ctx = new Proxy({
  createLinearGradient: () => ({ addColorStop: noop }),
  createRadialGradient: () => ({ addColorStop: noop }),
}, { get: (target, key) => target[key] || noop });
function element() {
  return {
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    dataset: {}, style: {}, width: 1280, height: 720,
    addEventListener: noop, setAttribute: noop, getContext: () => ctx, focus: noop,
  };
}
const sandbox = vm.createContext({
  performance: { now: () => now },
  Image: class {
    set src(url) { requests.push({ url, image: this }); }
  },
  document: {
    body: element(), getElementById: element, querySelectorAll: () => [],
    addEventListener: noop, exitPointerLock: noop,
  },
  addEventListener: noop, matchMedia: () => ({ matches: false }),
  requestAnimationFrame: noop, cancelAnimationFrame: noop,
  fetch: async () => ({ ok: true, json: async () => registry }),
});
sandbox.window = sandbox;
vm.runInContext(read("level-data.js"), sandbox);
// Accès local au test uniquement, sans ajouter d'API de mutation au jeu.
const engine = read("game.js").replace("window.KageGame = {", `
  window.testAssets = {
    draw, bitmapReady, loadBitmap, playerWeaponBitmap, nearSideViewport, fetchModularRegistry,
    fpsAnimationSetForRosterEntry, modularRoster, FPS_ANIMATION_CACHE_LIMIT,
  };
  window.KageGame = {`);
vm.runInContext(engine, sandbox, { filename: "game.js" });

(async () => {
  const { KageGame, testAssets: engine } = sandbox;
  await new Promise(setImmediate);
  const debug = KageGame.debug;
  assert.equal(KageGame.getState().status, "title");
  assert.ok(debug.assetStatus().roster.ready);
  debug.worldSnapshot();
  engine.draw();
  assert.equal(requests.length, 0, "aucun PNG moteur sous le menu ni à la lecture des diagnostics");

  await KageGame.start();
  engine.draw();
  const first = requests.length;
  assert.ok(first > 0);
  assert.ok(requests.some(({ url }) => url.includes("/kai-forest/")));
  assert.ok(requests.every(({ url }) => !url.includes("/directions/")));
  assert.ok(debug.worldSnapshot().pendingPropFiles.length > 0);
  assert.equal(debug.worldSnapshot().missingPropFiles.length, 0);
  const visibleSets = debug.assetLoadMetrics().sideAnimationSets;
  assert.ok(visibleSets > 0 && visibleSets < debug.areaSnapshot().enemies.length);
  assert.ok(engine.nearSideViewport(-1000, 1100), "grande façade coupée à gauche");
  assert.ok(!engine.nearSideViewport(1600, 80), "décor situé après la marge");
  debug.assetStatus();
  engine.draw();
  assert.equal(requests.length, first, "aucune requête en double pendant le chargement");
  const item = { sprites: { side: "item.png", fps: "item.png" } };
  assert.equal(engine.playerWeaponBitmap(item, "side"), engine.playerWeaponBitmap(item, "fps"));

  const cache = engine.modularRoster.fpsAnimationSets;
  const limit = engine.FPS_ANIMATION_CACHE_LIMIT;
  const banks = registry.characters.flatMap(entry =>
    Object.keys(entry.fpsDirections || {}).map(direction => ({ entry, direction })));
  const resolve = ({ entry, direction }) => engine.fpsAnimationSetForRosterEntry(entry, direction);
  const firstBanks = banks.slice(0, limit).map(resolve);
  assert.equal(cache.size, limit);
  assert.equal(resolve(banks[0]), firstBanks[0]);
  resolve(banks[limit]);
  assert.equal(resolve(banks[0]), firstBanks[0], "direction réutilisée conservée");
  assert.notEqual(resolve(banks[1]), firstBanks[1], "direction la plus ancienne évincée");
  banks.forEach(resolve);
  assert.equal(cache.size, limit);
  assert.ok(debug.assetLoadMetrics().animationSetEvictions >= banks.length - limit);
  assert.equal(requests.length, first, "résoudre une banque ne doit télécharger aucune image");

  const image = engine.loadBitmap("https://example.invalid/test.png?x=1");
  assert.equal(engine.bitmapReady(image), false);
  assert.equal(image.crossOrigin, "anonymous");
  assert.match(requests.at(-1).url, /test\.png\?x=1&v=/);
  image.onerror();
  now = 499;
  engine.bitmapReady(image);
  assert.equal(requests.length, first + 1, "pas de répétition à chaque frame");
  now = 500;
  engine.bitmapReady(image);
  assert.equal(requests.length, first + 2);
  image.complete = true;
  image.naturalWidth = 128;
  image.onload();
  assert.ok(engine.bitmapReady(image));

  const broken = engine.loadBitmap("missing.png");
  for (let i = 0; i < 3; i++) {
    engine.bitmapReady(broken);
    assert.equal(requests.at(-1).image, broken);
    broken.onerror();
    now += 5000;
  }
  engine.bitmapReady(broken);
  assert.equal(requests.length, first + 5);
  const metrics = debug.assetLoadMetrics();
  assert.equal(metrics.inFlight, first);
  assert.equal(metrics.loaded, 1);
  assert.equal(metrics.failed, 1);
  assert.equal(metrics.retries, 3);

  // Ni le tag CDN historique, ni les anciens navigateurs ne doivent tenter
  // de télécharger le dérivé gzip local.
  const urls = [];
  sandbox.fetch = async url => {
    urls.push(url);
    return { ok: true, json: async () => registry };
  };
  sandbox.KageAssets = { remoteAssets: false };
  assert.equal(await engine.fetchModularRegistry(), registry);
  sandbox.KageAssets = { remoteAssets: true, resolve: file => "https://example.invalid/" + file };
  sandbox.DecompressionStream = class {};
  assert.equal(await engine.fetchModularRegistry(), registry);
  assert.equal(urls.length, 2);
  assert.match(urls[0], /^assets\/modular\/registry\.json\?v=/);
  assert.match(urls[1], /^https:\/\/example\.invalid\/assets\/modular\/registry\.json\?v=/);
  // Le nouveau lot distant annonce le cache gzip. En cas de fichier
  // indisponible, le navigateur doit réessayer avec le JSON complet.
  sandbox.KageAssets.compressedRegistry = true;
  assert.equal(await engine.fetchModularRegistry(), registry);
  assert.equal(urls.length, 4);
  assert.match(urls[2], /^https:\/\/example\.invalid\/assets\/modular\/registry\.json\.gz\?v=/);
  assert.equal(urls[3], urls[1]);
  console.log(`Cache des images validé — ${banks.length} banques FPS, limite ${limit}, reprise bornée.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
