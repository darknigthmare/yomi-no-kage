"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("asset-runtime.js", "utf8");

function boot(hostname) {
  const sandbox = {
    location: { hostname },
    window: null,
  };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename: "asset-runtime.js" });
  return sandbox.KageAssets;
}

const local = boot("127.0.0.1");
assert.equal(local.remoteAssets, false);
assert.equal(local.resolve("assets/modular/registry.json"), "assets/modular/registry.json");

const production = boot("yomi-no-kage.vercel.app");
assert.equal(production.remoteAssets, true);
assert.match(production.releaseRef, /^[a-f0-9]{40}$/);
assert.equal(production.compressedRegistry, true);
assert.equal(
  production.resolve("assets/modular/registry.json?v=test"),
  `https://raw.githubusercontent.com/darknigthmare/yomi-no-kage/${production.releaseRef}/assets/modular/registry.json?v=test`,
);
assert.equal(production.resolve("game.js?v=42"), "game.js?v=42");
assert.equal(production.resolve("assets/scenery/station.png"), "assets/scenery/station.png");

const index = fs.readFileSync("index.html", "utf8");
function scriptIndex(name, page = index) {
  const sources = [...page.matchAll(/<script src="([^"?]+)\?v=[^"]+"><\/script>/g)];
  const matches = sources.filter(([, src]) => src === name);
  assert.equal(matches.length, 1, name + " doit être chargé une seule fois avec une version");
  return matches[0].index;
}
for (const name of ["game.js", "cinematic.js"]) {
  assert.ok(scriptIndex("asset-runtime.js") < scriptIndex(name), "le résolveur doit précéder " + name);
}
assert.ok(scriptIndex("controls.js") < scriptIndex("game.js"));

const gallery = fs.readFileSync("assets.html", "utf8");
for (const src of ["asset-runtime.js", "level-data.js"]) {
  assert.ok(scriptIndex(src, gallery) < scriptIndex("assets-gallery.js", gallery),
    src + " doit précéder la galerie");
}

const vercelIgnore = fs.readFileSync(".vercelignore", "utf8");
assert.match(vercelIgnore, /^assets\/generated\/$/m);
assert.match(vercelIgnore, /^assets\/modular\/$/m);

const game = fs.readFileSync("game.js", "utf8");
assert.match(game, /resolveAssetPath\(`assets\/modular\/registry\.json/);
assert.match(game, /const resolvedPath = resolveAssetPath\(path\)/);
assert.match(game, /const previewUrl = resolveAssetPath\(preview\)/);

console.log("Asset runtime smoke test passed — local assets + GitHub release CDN production.");
