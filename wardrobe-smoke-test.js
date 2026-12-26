"use strict";

// Tenues, finitions, déblocages et retouche des pixels, sans navigateur.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const storage = new Map();
const shell = vm.createContext({
  location: { hostname: "localhost" },
  localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  addEventListener() {}, dispatchEvent() {},
  CustomEvent: class { constructor(type, init) { Object.assign(this, { type }, init); } },
});
shell.window = shell;
for (const file of ["asset-runtime.js", "arsenal.js", "wardrobe.js", "save.js", "level-data.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, file), "utf8"), shell, { filename: file });
}
const { KageWardrobe: wardrobe, KageSave: save, KageLevels: levels, KageArsenal: arsenal } = shell;
const styles = [...wardrobe.outfits, ...wardrobe.finishes];
assert.equal(new Set(styles.map(item => item.id)).size, styles.length, "Identifiants uniques");

// Chaque clé doit mener à un vrai objectif ou à une vraie mission scellée.
const fresh = save.load();
for (const entry of styles) {
  assert.ok(entry.name && entry.lore, entry.id);
  assert.equal(wardrobe.earned(fresh, entry), !entry.key, `${entry.id} : départ`);
  if (!entry.key) continue;
  assert.match(wardrobe.condition(entry), /^Acte \d/, `${entry.id} : condition`);
  const mission = levels.campaignFpsMissions.find(item => item.id === entry.key);
  const done = mission
    ? { secrets: { [mission.secretId]: true } }
    : { campaign: { completedObjectiveIds: [entry.key] } };
  assert.ok(wardrobe.earned(done, entry), `${entry.id} : gagnée`);
}

// Le choix survit à une sauvegarde et n'altère pas l'armure de combat.
const applied = save.setLoadout({ ...save.getLoadout(), outfit: "yurei", finish: "givre" });
assert.deepEqual([applied.outfit, applied.finish, applied.armor], ["yurei", "givre", "do-maru-voyage"]);
assert.equal(save.getLoadout().outfit, "yurei");
assert.equal(wardrobe.outfit("inconnue").id, "voyage");

// Matières : bleu du tissu, rouge du laçage, visage, laque sombre.
assert.deepEqual([[40, 60, 110], [190, 40, 30], [230, 170, 120], [40, 38, 44]]
  .map(color => wardrobe.material(...color)), [1, 2, 5, 3]);
const pixel = (color, style) => {
  const data = new Uint8ClampedArray([...color, 255]);
  wardrobe.recolor(data, 1, 1, wardrobe.outfit(style));
  return [...data];
};
assert.deepEqual(pixel([40, 60, 110], "voyage"), [40, 60, 110, 255], "Tenue d'origine intacte");
assert.deepEqual(pixel([230, 170, 120], "aka-oni").map(v => Math.round(v / 6)), [230, 170, 120, 255].map(v => Math.round(v / 6)), "Visage intact");
assert.notDeepEqual(pixel([230, 170, 120], "yurei").slice(0, 3), [230, 170, 120], "Peau spectrale");
for (const { id } of wardrobe.outfits.slice(1)) assert.notDeepEqual(pixel([190, 40, 30], id).slice(0, 3), [190, 40, 30], id);

// Le liseré magenta ne disparaît qu'au bord de la silhouette.
const w = 9, sheet = new Uint8ClampedArray(w * w * 4);
for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) sheet.set([170, 40, 170, 255], (y * w + x) * 4);
wardrobe.cleanFringe(sheet, w, w);
assert.ok(sheet[(1 * w + 4) * 4] < 60, "Bord assombri");
assert.equal(sheet[(4 * w + 4) * 4], 170, "Intérieur conservé");

// Agrandissement : aplat exact, diagonale adoucie, taille doublée.
const flat = new Uint8ClampedArray(4 * 4 * 4).fill(200);
assert.ok(wardrobe.upscale(flat, 4, 4).every(value => value === 200));
const stairs = new Uint8ClampedArray(8 * 8 * 4);
for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) stairs.set(x > y ? [255, 255, 255, 255] : [0, 0, 0, 255], (y * 8 + x) * 4);
const smooth = wardrobe.upscale(stairs, 8, 8);
assert.equal(smooth.length, 16 * 16 * 4);
assert.ok(smooth.some((value, i) => i % 4 < 3 && value > 90 && value < 170), "Diagonale adoucie");

// Armes alternatives : dessins existants, prise valide et récompense unique.
const alternates = ["maillet-tambour", "marteau-ganseki", "poutre-kurogane", "ancre-numa", "nodachi-yomi", "porte-metro", "holo-shakujo", "phase-nodachi"];
const rewards = new Set(arsenal.dojoRewards(fresh).map(item => item.id));
for (const id of alternates) {
  const entry = arsenal.weaponById(id);
  assert.ok(entry?.playable && rewards.has(id), id);
  assert.ok(fs.existsSync(path.join(__dirname, entry.sprites.side)), id);
  assert.ok(entry.anchor.every(value => value > 0 && value < 1), id);
}
console.log(`Garde-robe — ${wardrobe.outfits.length} tenues, ${wardrobe.finishes.length} finitions, ${alternates.length} armes alternatives`);
