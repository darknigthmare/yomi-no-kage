"use strict";

// Calculs du module de rendu qui ne dépendent pas du GPU.
const assert = require("node:assert/strict");
const { create, bakeInterior, emissiveMask, noiseVolume, createGovernor } = require("./rendering.js").KageRendering;
const { create: createWeather } = require("./atmosphere.js").KageAtmosphere;

assert.equal(create(), null, "sans navigateur, le jeu garde son rendu Canvas");

// Deux salles séparées par une cloison avec une ouverture en bas.
const map = ["1111111", "1001001", "1001001", "1000001", "1111111"];
const open = (x, y) => map[y]?.[x] === "0";
const lamp = { x: 1.5, y: 1.5, color: [1, 0.5, 0.25], power: 0.8 };
const bake = (sources, previous) => bakeInterior({ width: 7, height: 5, open, sources, previous });
const room = bake([lamp]);
const at = (map_, x, y) => {
  const i = (Math.floor(y * 8) * map_.width + Math.floor(x * 8)) * 3;
  return [...map_.data.subarray(i, i + 3)];
};
const [r, g, b] = at(room, 1.5, 1.5);
assert.ok(r > 0.7 && r < 1.6, `plein éclairage sous la lampe : ${r}`);
assert.ok(Math.abs(g / r - 0.5) < 0.01 && Math.abs(b / r - 0.25) < 0.01, "teinte conservée par les rebonds");
assert.ok(r > at(room, 2.5, 2.5)[0], "atténuation avec la distance");
const hidden = at(room, 5.5, 1.5)[0];
assert.ok(hidden > 0 && hidden < r * 0.12, `pièce voisine éclairée par rebond seulement : ${hidden}`);
assert.equal(at(room, 3.5, 1.5)[0], 0, "aucune lumière dans un mur");
const both = bake([lamp, { ...lamp, x: 5.5 }]);
assert.ok(Math.abs(at(both, 1.5, 1.5)[0] - r - at(bake([{ ...lamp, x: 5.5 }]), 1.5, 1.5)[0]) < 1e-5, "sources additives");
assert.ok(bake([]).data.every(v => v === 0), "aucune énergie créée sans lampe");
const single = bake([lamp], both);
assert.deepEqual(single, room, "extinction partielle identique à un recalcul complet");
assert.deepEqual(bake([], single), bake([]), "aucun rebond résiduel après la seconde extinction");
const recolored = [{ ...lamp, color: [0.2, 0.6, 1] }];
assert.deepEqual(bake(recolored, single), bake(recolored), "changement de teinte sans déplacement");
map[1] = "1000001";
assert.deepEqual(bake([lamp], single), bake([lamp]), "les rebonds traversent une nouvelle ouverture");

const pixels = new Uint8ClampedArray([
  255, 180, 60, 255,  90, 60, 40, 255,  60, 220, 255, 255,  230, 230, 225, 255,  255, 180, 60, 0,
]);
assert.equal(emissiveMask(pixels), 2, "flamme et néon seulement");
assert.deepEqual([3, 7, 11, 15, 19].map(i => pixels[i]), [255, 0, 255, 0, 0]);

const noise = noiseVolume(16);
assert.equal(noise.length, 16 ** 3 * 2);
assert.deepEqual(noise, noiseVolume(16), "ciel identique d'une session à l'autre");
assert.ok(new Set(noise).size > 100);

// Un écran lent descend d'un palier et s'y tient quand le gain est réel.
function run(cost) {
  const changes = [];
  const governor = createGovernor(tier => changes.push(tier));
  for (let i = 0; i < 1200; i++) governor.sample(cost[governor.tier]);
  return { tier: governor.tier, changes };
}
assert.deepEqual(run({ high: 16.7, medium: 10, low: 5 }), { tier: "high", changes: [] });
assert.deepEqual(run({ high: 30, medium: 17, low: 9 }), { tier: "medium", changes: ["medium"] });
assert.deepEqual(run({ high: 60, medium: 35, low: 18 }), { tier: "low", changes: ["medium", "low"] });
assert.deepEqual(run({ high: 50, medium: 31, low: 30 }), { tier: "medium", changes: ["medium", "low", "medium"] },
  "restaurer l'éclairage si le palier économe n'apporte rien");
assert.deepEqual(run({ high: 33.3, medium: 33.3, low: 33.3 }), { tier: "high", changes: ["medium", "high"] },
  "un écran bridé à 30 Hz garde la qualité élevée");

// Le même front commande la couverture nuageuse, l'averse et les flaques.
const area = weather => ({
  width: 1200, campaignRouteIndex: 2, platforms: [], props: [], scenery: { weather, panorama: null },
});
const storm = createWeather(area("storm"), 300, 640);
const dry = createWeather(area("motes"), 300, 640);
let flash = 0, low = 9, high = 0;
const covers = [];
for (let i = 0; i < 60 * 100; i++) {
  storm.advance(1 / 60, () => {});
  dry.advance(1 / 60, () => {});
  const c = storm.climate;
  flash = Math.max(flash, c.flash);
  low = Math.min(low, c.intensity);
  high = Math.max(high, c.intensity);
  covers.push(c.cover);
  assert.ok(c.cover > 0.44 && c.cover <= 1 && c.puddle >= 0 && c.puddle <= 1);
  if (c.rainfall === 1) assert.ok(c.cover > 0.8);
}
assert.ok(flash > 0.95 && high - low > 0.4);
assert.ok(Math.min(...covers) < 0.62 && Math.max(...covers) > 0.9, "éclaircie puis retour des nuages");
assert.ok(Math.max(...covers.slice(1).map((v, i) => Math.abs(v - covers[i]))) < 0.001, "couverture sans à-coup");
assert.equal(dry.climate.puddle, 0);
assert.equal(dry.climate.flash, 0);
assert.ok(dry.climate.cover < 0.6);

// Cartes d'ombre : mur, corps derrière la lampe, corps le plus gênant.
const { shadowMap, SHADOW_BINS } = require("./postfx.js").KagePostfx;
const hall = (x, y) => x > 0 && y > 0 && x < 6 && y < 6;
const ceiling = [[3, 3, 0.93, 1]];
const ray = (map_, angle) => {
  const i = Math.floor(angle / (2 * Math.PI) * SHADOW_BINS) * 4;
  return [...map_.subarray(i, i + 3)];
};
const walls = new Map();
const shade = shadowMap(ceiling, [[4, 3, 0.15, 0.8], [3, 3.1, 0.3, 0.8]], hall, walls);
assert.ok(Math.abs(ray(shade, 0.01)[2] - 3) < 0.1, "distance du mur");
assert.ok(ray(shade, 0.01)[0] === 1 && Math.abs(ray(shade, 0.01)[1] - 0.8) < 1e-6, "corps à droite");
assert.ok(ray(shade, 6.27)[0] === 1, "silhouette continue de part et d'autre de l'angle nul");
assert.equal(ray(shade, 1.6)[0], 99, "le support de la lampe ne la masque pas");
assert.equal(ray(shade, 3.1)[0], 99, "aucune ombre du côté opposé");
const stacked = [[3.8, 3, 0.15, 0.2], [4.6, 3, 0.15, 0.85]];
assert.equal(ray(shadowMap(ceiling, stacked, hall, walls), 0.01)[0].toFixed(1), "1.6", "le grand corps dépasse la caisse");
assert.deepEqual(shadowMap(ceiling, stacked.reverse(), hall, walls), shadowMap(ceiling, stacked.reverse(), hall), "ordre et cache sans effet");

// Eau vive : gouttières sous l'averse, pas mouillés, bassin permanent.
const spring = createWeather({ ...area("motes"), props: [{ file: "forest-spring-basin", x: 200, width: 80, bottomY: 300 }] }, 300, 640);
spring.advance(1 / 60, () => {});
assert.deepEqual(spring.jets(0, 16).map(j => j.map(Math.round)), [[240, 264, -1, 1]]);
spring.footprint(230, 300, "water", 1, 0.5);
assert.equal(spring.jets(0, 16).length, 2, "un pas dans l'eau projette des gouttes");
assert.equal(spring.jets(900, 16).length, 0, "hors champ");
assert.ok(spring.roofs(0).length === 640 && spring.roofs(0)[5] === 300);
console.log("Rendu validé : radiosité, ombres, eau vive, sources, bruit, paliers de qualité et front météo.");
