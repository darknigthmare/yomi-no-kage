"use strict";

const assert = require("node:assert/strict");
const { KageLevels } = require("./level-data.js");
const { KageAtmosphere } = require("./atmosphere.js");

const route = KageLevels.campaignRuntime.linearRoute.map(id => KageLevels.areas[id]);
const climates = new Set(route.map(area => area.scenery.weather));
assert.equal(route.length, 28);
assert.equal(climates.size, 12);

function sample(weather, layer, cam = 0, ...args) {
  const marks = [];
  let depth = 0;
  weather[layer]({
    globalAlpha: 1,
    save() { depth++; },
    restore() { depth--; },
    fillRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isFinite));
      assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1);
      assert.match(this.fillStyle, /^#[a-f0-9]{6}$/i);
      marks.push([x, y, w, h, this.fillStyle, this.globalAlpha]);
    },
  }, cam, ...args);
  assert.equal(depth, 0);
  return marks;
}

let storms = 0;
for (const area of route) {
  const { weather } = area.scenery;
  const scene = KageAtmosphere.create(area, 300, 640);
  const sounds = [];
  let bolt = false, impact = false;
  const front = sample(scene, "front");
  assert.ok(front.length, area.id);
  for (let i = 0; i < 250; i++) {
    scene.advance(0.05, (cue, force) => {
      assert.ok(force > 0 && force <= 1);
      sounds.push(cue);
    });
    if (sample(scene, "lightning").length) bolt = true;
    if (scene.wet && i < 25) {
      const roof = area.platforms[0];
      const cam = Math.floor(roof.x - 25);
      const drops = sample(scene, "front", cam);
      impact ||= drops.some(([x, y, w]) => y === roof.y && w >= 2 && x + cam >= roof.x - 8
        && x + cam <= roof.x + roof.w);
    }
  }
  assert.equal(bolt, weather === "storm", area.id);
  if (bolt) storms++;
  assert.equal(sounds.filter(c => c === "thunder").length, Number(bolt));
  if (scene.wet) assert.ok(impact, area.id + " sans rebond sur une plateforme");
  const outside = !area.scenery.panorama || area.scenery.panorama === "clinic";
  assert.equal(scene.sway !== 0, outside, area.id + " vent extérieur");
  const expectedSign = Math.sign(scene.mistShift);
  const surfaces = new Array(area.width).fill(300);
  for (const { x, y, w } of area.platforms) {
    for (let col = x; col < x + w; col++) surfaces[col] = Math.min(surfaces[col], y);
  }
  for (let i = 0; i < 260; i++) {
    const before = scene.mistShift;
    scene.advance(0.1, () => {});
    const shift = scene.mistShift - before;
    assert.ok(shift * expectedSign > 0 && Math.abs(shift) < 3, area.id + " raccord de brume");
    if (outside) assert.equal(Math.sign(scene.sway), expectedSign, area.id + " sens du vent");
    else assert.equal(scene.sway, 0);
    if (i % 5 === 0 && /rain|storm|leak|leaves|ash|dust|snow/.test(weather)) {
      const cam = Math.round((area.width - 640) * i / 260);
      for (const [x, y, w, h] of sample(scene, "front", cam)) {
        if (y >= 300) continue; // Reflets sur la chaussée.
        for (let col = Math.max(0, x + cam); col < Math.min(area.width, x + cam + w); col++) {
          assert.ok(y + h - 1 <= surfaces[col], area.id + " dépassement sous abri à " + col);
        }
      }
    }
  }
  assert.notDeepEqual(front, sample(scene, "front"));
  for (const layer of ["rear", "front"]) {
    const start = sample(scene, layer);
    sample(scene, layer, area.width - 640);
    assert.deepEqual(sample(scene, layer), start, area.id + " après demi-tour en pause");
  }
  scene.signal("landing", 130, 300, 0.75);
  scene.signal("fragment", 280, 245);
  scene.signal("hearth", 220, 300);
  const active = sample(scene, "front");
  assert.ok(active.some(([x, y, , , tint]) => x === 130 && y === 300 && tint));
  assert.ok(active.some(([, , , , tint]) => tint === "#ffd78b"));
  assert.ok(active.some(([, , , , tint]) => tint === "#91ffdc"));
  scene.advance(1, () => {});
  assert.ok(!sample(scene, "front").some(([, , , , tint]) => tint === "#91ffdc"));
}
assert.equal(storms, 3);
// La première goutte tombe à x=1. À hauteur du toit, son inclinaison
// naturelle la pousserait à x=12, à l'intérieur de la plateforme.
const eave = KageAtmosphere.create({
  width: 200, scenery: { weather: "rain" }, props: [], platforms: [{ x: 9, w: 120, y: 210 }],
}, 300, 640);
eave.advance(0.67 * (138 / 228) / (0.78 * 1.25), () => {});
const edgeDrop = sample(eave, "front").find(([, y, w, h]) => y + h === 210 && w === 1 && h === 5);
assert.ok(edgeDrop && edgeDrop[0] < 9, "trajectoire de la goutte devant le débord de toit");
const terrace = {
  width: 640, props: [], platforms: [{ x: 30, w: 100, y: 170 }, { x: 80, w: 140, y: 240 }],
};
const roof = x => x >= 30 && x < 130 ? 170 : x >= 130 && x < 220 ? 240 : 300;
const weatherAt = weather => KageAtmosphere.create({ ...terrace, scenery: { weather } }, 300, 640);
const rain = weatherAt("rain");
let overflow = false;
for (let i = 0; i < 150; i++) {
  rain.advance(0.02, () => {});
  for (const [x, y, w, h] of sample(rain, "front")) {
    for (let col = x; col < x + w; col++) {
      if (col >= 0 && col < 640) assert.ok(y + h - 1 <= roof(col), "goutte sous le toit à " + col);
    }
    if (x === 130 && y > 172 && y < 235 && w === 2) overflow = true;
  }
}
assert.ok(overflow, "ruissellement du toit sur la plateforme inférieure");
for (const climate of ["ash", "dust", "leaves", "snow"]) {
  const scene = weatherAt(climate);
  const deposits = cam => sample(scene, "front", cam).filter(([x, y, , h]) =>
    h === 2 && y === roof(x + cam) - 1);
  const marks = deposits(0);
  for (const [x, y, w] of marks) {
    for (let col = x; col < x + w; col++) assert.equal(y + 1, roof(col), climate);
  }
  assert.deepEqual([...new Set(marks.map(([, y]) => y))].sort(), [169, 239, 299]);
  scene.advance(5.1, () => {});
  assert.deepEqual(deposits(0), marks, climate + " amas immobiles");
  const shifted = deposits(73);
  for (const [x, y, w] of marks.filter(([x]) => x >= 75)) {
    assert.ok(shifted.some(([u, v, size]) => u === x - 73 && v === y && size === w), climate + " ancrage caméra");
  }
}
for (const [climate, file] of [["embers", "brasero-fer"], ["data", "vending-terminal"],
  ["motes", "moss-stone-lantern"], ["spores", "infected-root-cluster"], ["sparks", "damaged-power-relay"]]) {
  const scene = weatherAt(climate);
  const sprite = { width: 78, height: 106 };
  const at = (base, name = file) => sample(scene, "propEffect", name, 292, base, sprite);
  assert.deepEqual(at(300, "décor-inerte"), []);
  const marks = at(300);
  assert.ok(marks.length && marks.every(([x, y]) => Math.abs(x - 292) < 78 && y < 300));
  assert.deepEqual(at(257), marks.map(([x, y, ...rest]) => [x, y - 43, ...rest]));
  scene.advance(0.2, () => {});
  assert.notDeepEqual(at(300), marks);
}
// Points relevés sur les PNG à leur taille de jeu, depuis le coin supérieur gauche.
for (const [file, width, height, anchors] of [
  ["tea-bench", 72, 35, [[51, 7]]],
  ["votive-lanterns", 40, 57, [[8, 24], [33, 25]]],
  ["neon-kiosk", 55, 87, [[27, 37]]],
  ["holo-planter", 52, 47, [[10, 33], [42, 33]]],
  ["battery-bank", 58, 60, [[11, 27], [23, 27], [36, 27]]],
]) {
  const prop = { file, width, x: 120, bottomY: 300 };
  const scene = KageAtmosphere.create({ ...terrace, props: [prop], scenery: { weather: "rain" } }, 300, 640);
  const at = base => sample(scene, "propEffect", file, 120 + width / 2, base, { width, height });
  const marks = at(300);
  assert.ok(marks.length && marks.every(m => m[5] < 0.45), file);
  assert.deepEqual(at(284), marks.map(([x, y, ...rest]) => [x, y - 16, ...rest]));
  const color = marks[0][4];
  const pools = sample(scene, "front", 42).filter(m => m[4] === color);
  assert.equal(pools.length, file === "tea-bench" ? 0 : anchors.length * 7);
  for (const [u, v] of anchors) {
    assert.ok(marks.some(([x, y, w]) => x + (w - 1) / 2 === 120 + u && y === 300 - height + v), file);
    if (pools.length) assert.ok(pools.some(([x, y, w]) => x + (w - 1) / 2 === 120 + u - 42 && y === 300), file);
  }
  scene.advance(0.45, () => {});
  assert.notDeepEqual(at(300), marks, file);
}
// Observer une averse ou une éclaircie complète avant le deuxième passage.
for (const dt of [0.033, 1 / 60]) {
  let clearings = 0, showers = 0;
  for (const area of route) {
    const scene = KageAtmosphere.create(area, 300, 640);
    const wet = scene.wet;
    let changes = 0, water = wet, rain = 0;
    for (let t = 0; t < 83; t += dt) {
      scene.advance(dt, (cue, force) => {
        if (cue === "rain") {
          assert.ok(force > 0 && force <= 1 && scene.climate.rainfall > 0);
          rain++;
        }
      });
      if (water !== scene.wet) { water = scene.wet; changes++; }
    }
    if (changes) {
      assert.equal(changes, 2, area.id);
      assert.equal(scene.wet, wet, area.id);
      assert.ok(rain >= 5);
      if (wet) clearings++;
      else showers++;
    }
  }
  assert.deepEqual([clearings, showers], [6, 7]);
}
const bridge = weatherAt("rain");
bridge.setPlatforms([...terrace.platforms, { x: 290, w: 200, y: 244 }]);
let splash = false;
for (let t = 0; t < 1; t += 0.02) {
  bridge.advance(0.02, () => {});
  for (const [x, y, w, h] of sample(bridge, "front")) {
    if (x >= 290 && x + w < 490) {
      assert.ok(y + h - 1 <= 244, "pluie sous la passerelle");
      splash ||= w > 2 && y === 244;
    }
  }
}
assert.ok(splash);
console.log("Météo vérifiée dans 28 zones, 12 ambiances, 3 orages, 7 averses, 6 éclaircies, reflets et ruissellements.");
