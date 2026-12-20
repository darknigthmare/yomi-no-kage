"use strict";

// Extraction sans redimensionnement de deux planches ImageGen RGBA, 4 × 2.
// Node et pngjs 7. Lancer depuis la racine avec --write ou --check.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { PNG } = require("pngjs");

const mode = process.argv[2];
if (!["--write", "--check"].includes(mode)) throw Error("Préciser --write ou --check");
const base = "assets/modular/environments";
const sheets = [
  [
    ["kai-forest", "jizo-moss", "Jizō couvert de mousse"],
    ["kai-forest", "mushroom-stump", "Souche aux champignons"],
    ["bamboo-shrine", "ema-rack", "Panneau de vœux ema"],
    ["bamboo-shrine", "votive-lanterns", "Lanternes votives"],
    ["tsuru-fields", "wicker-baskets", "Paniers de kakis et de radis"],
    ["tsuru-fields", "drying-fish", "Poissons mis à sécher"],
    ["daimyo-castle", "tea-bench", "Banc de la maison de thé"],
    ["daimyo-castle", "sake-casks", "Tonneaux de saké"],
  ],
  [
    ["contemporary-japan", "coin-lockers", "Consignes de la gare"],
    ["contemporary-japan", "street-bench", "Banc au sac oublié"],
    ["contemporary-japan", "traffic-cones", "Cônes de signalisation"],
    ["contemporary-japan", "recycling-bins", "Bacs de tri"],
    ["cyberpunk-japan", "courier-bot", "Chariot de livraison autonome"],
    ["cyberpunk-japan", "holo-planter", "Érable en jardinière lumineuse"],
    ["cyberpunk-japan", "battery-bank", "Batteries au néon"],
    ["cyberpunk-japan", "neon-kiosk", "Borne à la grue de lumière"],
  ],
];

function extract(atlas, column, row) {
  const x = n => Math.round(n * atlas.width / 4);
  const y = n => Math.round(n * atlas.height / 2);
  const cell = new PNG({ width: x(column + 1) - x(column), height: y(row + 1) - y(row) });
  PNG.bitblt(atlas, cell, x(column), y(row), cell.width, cell.height, 0, 0);
  // Écarter les franges presque invisibles qui faussent le contact au sol.
  let left = cell.width, top = cell.height, right = 0, bottom = 0;
  for (let v = 0; v < cell.height; v++) {
    for (let u = 0; u < cell.width; u++) {
      const offset = (v * cell.width + u) * 4;
      if (cell.data[offset + 3] <= 64) {
        cell.data.fill(0, offset, offset + 4);
        continue;
      }
      left = Math.min(left, u);
      top = Math.min(top, v);
      right = Math.max(right, u + 1);
      bottom = Math.max(bottom, v + 1);
    }
  }
  assert(left < right && top < bottom && left > 0 && top > 0
    && right < cell.width && bottom < cell.height, "Case vide ou coupée");
  const w = right - left, h = bottom - top;
  const sprite = new PNG({width: w + 16, height: h + 12, fill: true});
  PNG.bitblt(cell, sprite, left, top, w, h, 8, 8);
  return { sprite, sourceBounds: [left + x(column), top + y(row), right + x(column), bottom + y(row)] };
}

function update(file, json) {
  if (mode === "--write") fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
  else assert.deepEqual(JSON.parse(fs.readFileSync(file)), json, file);
}

const additions = new Map();
for (const sheet of sheets) {
  const source = `${base}/${sheet[0][0]}/props/source/daily-life-imagegen-raw.png`;
  const atlas = PNG.sync.read(fs.readFileSync(source));
  for (const [index, [zone, id, name]] of sheet.entries()) {
    const sourceCell = [index % 4, Math.floor(index / 4)];
    const {sprite, sourceBounds} = extract(atlas, ...sourceCell);
    const file = `${id}.png`;
    const path = `${base}/${zone}/props/${file}`;
    const {width, height} = sprite;
    if (mode === "--write") fs.writeFileSync(path, PNG.sync.write(sprite));
    else {
      const saved = PNG.sync.read(fs.readFileSync(path));
      assert(saved.width === width && saved.height === height && saved.data.equals(sprite.data), path);
    }
    if (!additions.has(zone)) additions.set(zone, []);
    additions.get(zone).push({
      id, name, file, source, sourceCell, sourceBounds, generationTool: "OpenAI ImageGen built-in",
      size: [width, height], alphaBounds: [8, 8, width - 8, height - 4],
      transparentPadding: 8, bottomTransparentPadding: 4, nonEmpty: true,
      alphaMode: "straight-transparent", groundAnchor: [0.5, 1],
      projection: "front-orthographic", depthUsage: "gameplay-plane", contactMode: "opaque-bottom",
    });
  }
}

for (const [zone, entries] of additions) {
  const manifestPath = `${base}/${zone}/props/manifest.json`;
  const manifest = JSON.parse(fs.readFileSync(manifestPath));
  manifest.sprites = manifest.sprites.filter(s => !entries.some(e => e.id === s.id)).concat(entries);
  if ("count" in manifest) manifest.count = manifest.sprites.length;
  update(manifestPath, manifest);
  const packPath = `${base}/${zone}/manifest.json`;
  if (fs.existsSync(packPath)) {
    const pack = JSON.parse(fs.readFileSync(packPath));
    pack.totals.props = manifest.sprites.length;
    update(packPath, pack);
  }
  console.log(zone, entries.map(e => e.id).join(", "));
}

const globalPath = "assets/modular/manifests/environments.json";
const manifest = JSON.parse(fs.readFileSync(globalPath));
for (const [zone, entries] of additions) {
  const {items} = manifest.zones.find(pack => pack.id === zone).props;
  for (const entry of entries) {
    const file = `${base}/${zone}/props/${entry.file}`;
    if (!items.includes(file)) items.push(file);
  }
}
manifest.totals.props = manifest.zones.reduce((n, zone) => n + zone.props.items.length, 0);
update(globalPath, manifest);
