"use strict";

// Parcours du dōjō avec les objectifs et les sceaux réellement enregistrés.
// Les modules sont rechargés entre les actes, seule la sauvegarde est partagée.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const storage = new Map();
function boot() {
  const dom = new Map();
  class HTMLElement {
    dataset = {};
    classList = { add() {}, remove() {} };
    querySelector() { return null; }
    querySelectorAll() { return []; }
    setAttribute() {}
    addEventListener() {}
  }
  const shell = vm.createContext({
    document: {
      body: new HTMLElement(),
      getElementById(id) {
        if (!dom.has(id)) dom.set(id, new HTMLElement());
        return dom.get(id);
      },
      querySelectorAll() { return []; },
    },
    location: { hostname: "yomi-no-kage.vercel.app" },
    HTMLElement,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
    addEventListener() {},
    dispatchEvent() {},
    requestAnimationFrame() {},
    localStorage: {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
  });
  shell.window = shell;
  for (const file of ["asset-runtime.js", "arsenal.js", "save.js", "loadout.js", "level-data.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), "utf8"), shell, { filename: file });
  }
  return { dom, ...shell };
}

const { KageArsenal: catalog, KageSave: save, KageLoadout: dojo, KageLevels: levels, dom } = boot();
const route = catalog.dojoRewards(save.load());
assert.equal(route.length, 50);
assert.deepEqual(
  [...catalog.defaultUnlockedWeapons, ...route.map((item) => item.id)].sort(),
  [...catalog.weapons].map((item) => item.id).sort(),
);
assert.equal(new Set(route.map((item) => item.objectiveId || item.missionId)).size, 33);
assert.ok(route.every((item) => !item.earned && item.label && item.actOrder));

dojo.open();
assert.equal(dom.get("dojo-unlocked-count").textContent, "3");
assert.ok(dojo.selectWeapon("10-mujo"));
assert.match(dom.get("dojo-unlock").textContent, /Acte 7 .*kannushi/i);
assert.equal(dojo.getPending().primary, catalog.defaultLoadout.primary);
assert.match(dom.get("dojo-preview").src, /^https:\/\/raw\.githubusercontent\.com\//);
assert.ok(dom.get("dojo-weapons").innerHTML.includes(dom.get("dojo-preview").src));
dojo.close();
assert.equal(save.load().revision, 0);

// Un contrat déjà réclamé ne doit être ni perdu ni comptabilisé deux fois.
save.unlockWeapon("hira-shuriken");
save.setCampaignObjectiveState("obj-forest-follow-traces", { progress: 1 });
dojo.open();
assert.equal(dom.get("dojo-unlocked-count").textContent, "4");
dojo.close();
const claim = save.load();
claim.secrets[levels.campaignFpsMissions.find((entry) => entry.id === "city-firewatch-vault").secretId] = true;
save.save(claim);
dojo.open();
assert.equal(dom.get("dojo-unlocked-count").textContent, "5");
assert.match(dom.get("dojo-status").textContent, /^1 nouvelle arme /);
assert.ok(save.isWeaponUnlocked("hira-shuriken"));
assert.ok(save.isWeaponUnlocked("tanegashima-teppo"));
dojo.close();
save.reset();

const totals = [];
for (const act of Object.values(levels.campaignActs).sort((a, b) => a.order - b.order)) {
  const { KageSave: run, KageLoadout: ui, dom: view } = boot();
  assert.equal(run.load().unlocks.weapons.length, totals.at(-1) || 3);
  for (const objective of act.objectiveIds) {
    if (objective === "obj-cyber-defeat-shogun-zero") break;
    run.completeCampaignObjective(objective);
  }
  const beforeSeal = run.load();
  const mission = levels.campaignFpsMissions.find((item) => item.actId === act.id);
  if (act.order < 7) {
    const gifts = route.filter((item) => item.missionId === mission.id);
    assert.ok(gifts.length);
    const early = catalog.dojoRewards(beforeSeal);
    assert.ok(!early.some((item) => item.missionId === mission.id && item.earned));
    beforeSeal.secrets[mission.secretId] = true;
    run.save(beforeSeal);
  }
  const previous = run.load();
  assert.ok(ui.open());
  assert.match(view.get("dojo-status").textContent, /débloquée/);
  ui.close();
  const current = run.load();
  assert.equal(current.revision, previous.revision + 1);
  assert.deepEqual(current.currencies, previous.currencies);
  assert.deepEqual(current.loadout, previous.loadout);
  assert.deepEqual(current.campaign, previous.campaign);
  const owned = current.unlocks.weapons;
  for (const item of route) {
    assert.equal(owned.includes(item.id), item.actOrder <= act.order, item.id);
  }
  totals.push(owned.length);
  ui.open();
  assert.equal(run.load().revision, current.revision, "pas de seconde attribution");
  ui.close();
}

assert.deepEqual(totals, [9, 15, 22, 30, 39, 45, 53]);
const resumed = boot();
resumed.KageLoadout.open();
assert.ok(resumed.KageLoadout.selectWeapon("10-mujo"));
assert.ok(resumed.KageLoadout.apply());
assert.equal(boot().KageSave.getLoadout().primary, "10-mujo");
resumed.KageSave.reset();
assert.equal(boot().KageSave.load().unlocks.weapons.length, 3);
console.log("Dōjō — collection cumulée avant le dernier combat", totals.join(" / "));
