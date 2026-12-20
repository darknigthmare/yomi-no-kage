"use strict";

const assert = require("node:assert/strict");
const { KageLevels } = require("./level-data.js");
const { KageAtmosphere } = require("./atmosphere.js");

const route = KageLevels.campaignRuntime.linearRoute.map(id => KageLevels.areas[id]);
const climates = new Set(route.map(area => area.scenery.weather));
assert.equal(route.length, 28);
assert.equal(climates.size, 12);

function sample(weather, layer, cam = 0) {
  const marks = [];
  let depth = 0;
  weather[layer]({
    save() { depth++; },
    restore() { depth--; },
    fillRect(x, y, w, h) {
      assert.ok([x, y, w, h].every(Number.isFinite));
      assert.ok(this.globalAlpha >= 0 && this.globalAlpha <= 1);
      assert.match(this.fillStyle, /^#[a-f0-9]{6}$/i);
      marks.push([x, y, w, h, this.fillStyle, this.globalAlpha]);
    },
  }, cam);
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
console.log("Météo vérifiée dans 28 zones, 12 ambiances, 3 orages, impacts au sol et signaux de collecte.");
