"use strict";

// node tools/test-campaign-economy.cjs [--60hz]
// Une sauvegarde neuve par parcours. Le pilote lit les positions et les
// attaques. Il subit un coup sans parer à l’entrée et après le foyer de
// chaque zone tant qu’un ennemi est présent. Les deux profils utilisent
// les kunais en FPS, seul le second tire aussi en 2D et achète au refuge.
const assert = require("node:assert/strict");
const { game, levels, debug, walk, chooseDifficulty } = require("./combat-harness.cjs");
const { fightSide } = require("./test-side-walkthrough.cjs");
const { fightFps } = require("./test-fps-campaign-combat.cjs");
const dt = process.argv.includes("--60hz") ? 1 / 60 : 0.033;

async function play(difficulty, ranged) {
  global.KageSave.clear();
  chooseDifficulty(difficulty);
  await game.start();
  const stats = { difficulty, ranged, minHP: 100, wounds: 0, shots: 0, rests: 0, spent: 0, purchases: 0 };
  const save = global.KageSave;
  const rows = [];
  let previous = game.getState();
  function observe(state = game.getState()) {
    stats.minHP = Math.min(stats.minHP, state.health);
    if (state.health < previous.health) stats.wounds++;
    if (state.ammo < previous.ammo) stats.shots++;
    previous = state;
    return state;
  }
  function step(delta = dt) {
    return observe(debug.step(delta));
  }
  function advanceUntil(condition, label) {
    for (let t = 0; t < 50; t += dt) {
      if (condition(previous)) return;
      step();
    }
    assert.fail(previous.sideAreaId + " inaccessible " + label + " x=" + previous.player2d.x);
  }
  function reach(x) {
    const distance = () => x - previous.player2d.x - previous.player2d.w / 2;
    walk(distance() < 0 ? "a" : "d");
    advanceUntil(() => Math.abs(distance()) < 10, x);
    walk(null);
  }
  function cross(id) {
    const portal = debug.areaSnapshot().portals.find(p => p.id === id);
    reach(portal.x);
    assert.equal(previous.nearbyPortal, id);
    game.interact();
    if (game.getState().portalConfirmation) game.interact();
    observe();
    advanceUntil(s => !s.pendingTravel, id);
  }
  function services() {
    assert.ok(game.openCampaign());
    const snapshot = game.campaignSnapshot();
    assert.ok(snapshot.refugeServicesAvailable, previous.sideAreaId);
    for (const q of snapshot.quests.filter(q => q.state.status === "ready")) {
      assert.ok(game.campaignAction("claim-quest", q.id).ok);
    }
    if (previous.health < 95 || previous.contamination > 2) {
      const before = save.load().hub.supplies;
      const result = game.campaignAction("rest");
      if (before) {
        assert.ok(result.ok);
        assert.equal(game.getState().health, 100);
        assert.equal(save.load().hub.supplies, before - 1);
        stats.rests++;
      } else assert.equal(result.reason, "supplies");
    }
    for (const id of ["forge", "infirmary", "shrine", "dojo"]) {
      game.campaignAction("upgrade-facility", id);
    }
    game.campaignAction("upgrade-weapon");
    if (ranged && previous.ammo < 7) {
      const mon = save.load().currencies.mon;
      const cost = (8 - previous.ammo) * 15;
      const result = game.campaignAction("resupply");
      if (mon >= cost) {
        assert.ok(result.ok);
        assert.equal(result.cost, cost);
        assert.equal(game.getState().ammo, 8);
        assert.equal(save.load().currencies.mon, mon - cost);
        stats.spent += result.cost;
        stats.purchases++;
      } else assert.equal(result.reason, "funds");
    }
    game.closeCampaign();
    observe();
  }

  assert.equal(previous.difficulty, difficulty);
  for (const q of game.campaignSnapshot().quests) {
    if (q.state.status === "available") assert.ok(game.campaignAction("accept-quest", q.id).ok);
  }
  let seals = 0;
  let kills = 0;
  for (const [index, id] of levels.campaignRuntime.linearRoute.entries()) {
    const area = levels.areas[id];
    assert.equal(previous.sideAreaId, id);
    assert.equal(previous.status, "playing");
    fightSide(previous, { damage: true, exposeAfterCheckpoint: true, ranged, step });
    kills += area.enemies.length;
    const checkpoint = area.checkpoints[0];
    if (!previous.consumedCheckpoints.includes(checkpoint.id)) reach(checkpoint.x);
    for (const target of area.objectiveTargets || []) cross(target.portalId);
    assert.ok(debug.areaSnapshot().objective.completed, id);
    const mission = levels.campaignFpsMissions.find(m => m.required && m.sourceAreaId === id);
    services();
    if (mission) {
      cross("campaign-fps-" + mission.id);
      fightFps(mission, { difficulty, step });
      observe();
      kills += mission.enemies.length;
      seals++;
    }
    const { currencies, activeWeapon, hub, completion } = game.campaignSnapshot();
    assert.equal(previous.kills, kills);
    assert.equal(completion.story.done, index + 1 + seals);
    assert.ok(Object.values(currencies).every(value => value >= 0));
    assert.equal(save.load().ammo[previous.ammoType], previous.ammo);
    if (mission) rows.push({ act: seals, kills, hp: previous.health.toFixed(1), ammo: previous.ammo,
      wounds: stats.wounds, rests: stats.rests, rank: activeWeapon.upgradeLevel, mon: currencies.mon,
      supplies: hub.supplies, ash: currencies.yomiAsh, steel: currencies.tamahagane });
    cross(area.objectivePortalId);
  }
  assert.equal(previous.status, "ended");
  assert.ok(save.getProgress().completed);
  assert.equal(previous.campaignSeals, 7);
  assert.equal(previous.consumedCheckpoints.length, 28);
  const { completion, activeWeapon, hub, currencies } = game.campaignSnapshot();
  const { guaranteed, contracts, facilityCosts } = debug.progressionSnapshot().budget;
  assert.equal(completion.story.percent, 100);
  assert.equal(activeWeapon.upgradeLevel, 5);
  for (const facility of Object.values(hub.facilities)) assert.equal(facility.level, 5);
  assert.equal(currencies.mon + stats.spent + facilityCosts.mon, guaranteed.mon + contracts.mon);
  assert.equal(hub.supplies + stats.rests, 2 + guaranteed.supplies + contracts.supplies);
  assert.equal(stats.purchases > 0, ranged);
  assert.ok(stats.wounds >= 28 && stats.shots && stats.rests);
  console.table(rows);
  console.log({ ...stats, minHP: +stats.minHP.toFixed(2), parries: previous.perfectParries });
}

(async () => {
  await new Promise(setImmediate);
  assert.ok(debug.assetStatus().roster.ready);
  for (const ranged of [false, true]) {
    for (const difficulty of ["story", "standard", "veteran"]) await play(difficulty, ranged);
  }
})();
